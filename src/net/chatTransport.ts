// Sohbet taşıyıcısı: mesajlar tabloya yazılır (çevrimdışıyken yazılanlar kalır),
// yenileri Realtime ile anında gelir. Kendi mesajımızın kimliği aynı olduğu için iki kez görünmez.
import type { ChatTransport } from '../ui/chat';
import type { ChatMsg } from '../ui/chatLog';
import { sb } from './supabase';

interface Satir { id: string; ad: string; metin: string; at: string }
const toMsg = (r: Satir): ChatMsg => ({ id: r.id, name: r.ad, text: r.metin, at: Date.parse(r.at) });

export class SupabaseTransport implements ChatTransport {
  private cb: ((m: ChatMsg) => void) | null = null;
  private pending: ChatMsg[] = [];

  constructor() {
    sb.channel('sohbet')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'mesajlar' }, (p) => this.emit(toMsg(p.new as Satir)))
      .subscribe();
    // son mesajlar (geçmiş): giriş yapınca eskiler soluk değil, açınca görünür
    sb.from('mesajlar').select('id, ad, metin, at').order('at', { ascending: false }).limit(50).then(({ data }) => {
      for (const r of (data ?? []).reverse()) this.emit(toMsg(r as Satir));
    });
  }

  private emit(m: ChatMsg) { if (this.cb) this.cb(m); else this.pending.push(m); }

  send(m: ChatMsg) {
    sb.from('mesajlar').insert({ id: m.id, metin: m.text }).then(({ error }) => {
      if (error) this.emit({ id: m.id + '-hata', name: 'Sistem', text: 'Mesaj gönderilemedi, bağlantını kontrol et.', at: Date.now() });
    });
  }

  onMessage(cb: (m: ChatMsg) => void) {
    this.cb = cb;
    for (const m of this.pending.splice(0)) cb(m);
  }
}
