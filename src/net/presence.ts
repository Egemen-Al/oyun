// Canlı dünya kanalı: kim çevrimiçi (presence) ve konumlar (broadcast, saniyede ~10).
import type { RealtimeChannel } from '@supabase/supabase-js';
import { sb, type Oyuncu } from './supabase';
import { oturum, oturumuBitir } from './session';
import type { BuildState } from '../lego/sets';
import type { BlockEdit } from '../world/buildMode';
import type { SesMesaj } from './voice';

export interface Konum { id: string; x: number; y: number; z: number; yaw: number; uc?: boolean; k?: 'kiz' | 'erkek' }
export interface Kisi { id: string; ad: string; renk: string }

export class DunyaKanali {
  private ch: RealtimeChannel;
  private lastSent = 0;
  private last = { x: 0, y: 0, z: 0, yaw: 0 };
  onKonum: (k: Konum) => void = () => {};
  onKatildi: (k: Kisi) => void = () => {};
  onAyrildi: (id: string) => void = () => {};
  /** LEGO yapımı: hangi set, kaç parça takıldı */
  onYapim: (s: BuildState) => void = () => {};
  private yapim: BuildState | null = null;
  /** yapı modu: konulan/kırılan blok */
  onBlok: (e: BlockEdit) => void = () => {};
  /** yönetici haritayı sıfırladı */
  onSifirla: (ne: string) => void = () => {};
  /** müzik: ortak liste daveti, birlikte dinle */
  onMuzik: (m: import('../music/music').MuzikMesaj) => void = () => {};
  /** biri kanala katıldı (ortak liste duyurusu tekrar gitsin diye) */
  onYeniGelen: () => void = () => {};
  /** sesli sohbet kurulum mesajı */
  onSes: (m: SesMesaj) => void = () => {};
  /** benim sunucuya gecikmem (ms) ve öbürlerinin kendi bildirdiği gecikme */
  sunucuPing: number | null = null;
  pingler = new Map<string, number>();

  constructor(private ben: Oyuncu) {
    sb.realtime.onHeartbeat((s, ms) => { if (s === 'ok' && typeof ms === 'number' && ms >= 0) this.sunucuPing = ms; });
    this.ch = sb.channel('dunya', { config: { private: true, presence: { key: ben.id }, broadcast: { self: false } } });
    this.ch
      .on('broadcast', { event: 'konum' }, ({ payload }) => {
        const k = payload as Konum;
        if (k && k.id !== ben.id && [k.x, k.y, k.z, k.yaw].every(Number.isFinite)) this.onKonum(k);
      })
      .on('broadcast', { event: 'yapim' }, ({ payload }) => {
        const s = payload as BuildState;
        if (s && s.id !== ben.id && typeof s.num === 'string' && Array.isArray(s.takilan)) this.onYapim(s);
      })
      .on('broadcast', { event: 'ses' }, ({ payload }) => {
        const m = payload as SesMesaj;
        if (m && typeof m.from === 'string' && m.from !== ben.id && typeof m.t === 'string') this.onSes(m);
      })
      .on('broadcast', { event: 'oturum' }, ({ payload }) => {
        const o = payload as { id?: string; sid?: string; at?: number };
        // yeni açılan cihaz bunu yalnız ilk bağlanışında gönderir: geldiyse yeni olan odur
        if (o?.id === ben.id && typeof o.sid === 'string' && o.sid !== oturum.sid) this.kapat();
      })
      .on('broadcast', { event: 'muzik' }, ({ payload }) => {
        const m = payload as import('../music/music').MuzikMesaj;
        if (m && typeof m.from === 'string' && m.from !== ben.id && ['liste', 'calan', 'durum', 'istek', 'yanit'].includes(m.t)) this.onMuzik(m);
      })
      .on('broadcast', { event: 'ping' }, ({ payload }) => {
        const p = payload as { from?: string; t?: number };
        if (typeof p?.from === 'string' && p.from !== ben.id && typeof p.t === 'number')
          this.ch.send({ type: 'broadcast', event: 'pong', payload: { from: ben.id, to: p.from, t: p.t, s: this.sunucuPing } });
      })
      .on('broadcast', { event: 'pong' }, ({ payload }) => {
        const p = payload as { from?: string; to?: string; t?: number; s?: number | null };
        if (p?.to !== ben.id || typeof p.from !== 'string' || typeof p.t !== 'number') return;
        // öbürünün kendi sunucu gecikmesi biliniyorsa o, yoksa bizden ona gidip gelme süresi
        this.pingler.set(p.from, typeof p.s === 'number' ? p.s : Date.now() - p.t);
      })
      .on('broadcast', { event: 'sifirla' }, ({ payload }) => {
        const ne = (payload as { ne?: unknown })?.ne;
        if (ne === 'lego' || ne === 'blok' || ne === 'hepsi') this.onSifirla(ne);
      })
      .on('broadcast', { event: 'blok' }, ({ payload }) => {
        const e = payload as BlockEdit;
        if (e && [e.x, e.y, e.z].every(Number.isInteger) && typeof e.b === 'string') this.onBlok(e);
      })
      .on('presence', { event: 'join' }, ({ newPresences }) => {
        for (const p of newPresences as unknown as (Kisi & { sid?: string; at?: number })[]) {
          if (p.id !== ben.id) this.onKatildi(p);
          // bağlantım koptu ve geri geldi: bu arada aynı hesapla başka cihaz açılmışsa ben eskiyim
          else if (this.yenidenBaglandim && typeof p.sid === 'string' && p.sid !== oturum.sid) { this.kapat(); return; }
        }
        if (this.yapim) this.yapimGonder(this.yapim); // yeni gelen bizim yapımı da görsün
        this.onYeniGelen();
      })
      .on('presence', { event: 'leave' }, ({ leftPresences }) => {
        for (const p of leftPresences as unknown as Kisi[]) if (p.id !== ben.id) this.onAyrildi(p.id);
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          if (oturum.bitti) return;
          this.ch.track({ id: ben.id, ad: ben.ad, renk: ben.renk, sid: oturum.sid, at: oturum.at });
          // aynı hesapla açık eski cihaz varsa dursun (yalnız ilk bağlanışta; kopup gelince değil)
          if (!this.baglandi) this.ch.send({ type: 'broadcast', event: 'oturum', payload: { id: ben.id, sid: oturum.sid, at: oturum.at } });
          else this.yenidenBaglandim = true;
          this.baglandi = true;
          this.lastSent = 0; // yeni katılan bizi hemen görsün
          if (this.yapim) this.yapimGonder(this.yapim);
        }
      });
  }

  /** Her karede çağrılır; değiştiyse saniyede 10 kez, durursa 2 saniyede bir gönderir. */
  /** benim karakterim (hesap panelinden seçilir) */
  karakter: 'kiz' | 'erkek' = 'erkek';

  private baglandi = false;
  private yenidenBaglandim = false;

  /** başka cihazdan girildi: kanaldan çık, ekranı kapat */
  kapat() {
    if (oturum.bitti) return;
    oturumuBitir();
    void this.ch.untrack().finally(() => void sb.removeChannel(this.ch));
  }

  konumGonder(now: number, x: number, y: number, z: number, yaw: number, uc: boolean) {
    const l = this.last;
    const moved = Math.abs(l.x - x) + Math.abs(l.y - y) + Math.abs(l.z - z) > 0.02 || Math.abs(l.yaw - yaw) > 0.02;
    if (now - this.lastSent < (moved ? 100 : 2000)) return;
    this.lastSent = now;
    this.last = { x, y, z, yaw };
    const r = (v: number) => Math.round(v * 100) / 100;
    this.ch.send({ type: 'broadcast', event: 'konum', payload: { id: this.ben.id, x: r(x), y: r(y), z: r(z), yaw: r(yaw), uc, k: this.karakter } });
  }

  yapimGonder(s: BuildState) {
    this.yapim = s;
    this.ch.send({ type: 'broadcast', event: 'yapim', payload: s });
  }

  sesGonder(m: SesMesaj) {
    this.ch.send({ type: 'broadcast', event: 'ses', payload: m });
  }

  sifirlaGonder(ne: string) {
    return this.ch.send({ type: 'broadcast', event: 'sifirla', payload: { ne } });
  }

  /** gecikmeleri ölç: sunucuya bir yokla, öbürlerine ping gönder */
  pingOlc() {
    void sb.realtime.sendHeartbeat();
    this.ch.send({ type: 'broadcast', event: 'ping', payload: { from: this.ben.id, t: Date.now() } });
  }

  muzikGonder(m: import('../music/music').MuzikMesaj) {
    this.ch.send({ type: 'broadcast', event: 'muzik', payload: m });
  }

  blokGonder(e: BlockEdit) {
    this.ch.send({ type: 'broadcast', event: 'blok', payload: e });
  }
}
