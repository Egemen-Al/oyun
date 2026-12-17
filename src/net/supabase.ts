// Supabase istemcisi. Adres ve yayınlanabilir anahtar sitede herkese açık durabilir;
// veriler satır düzeyi güvenlikle (RLS) sadece giriş yapmış oyunculara açık.
import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL = 'https://khoinykohtbsykntrswi.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_urDR9KF7PYE6nXgqHOtheA_jTFT67Ip';

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'kis-oturum' },
  realtime: { params: { eventsPerSecond: 20 } },
});

export interface Oyuncu { id: string; login: string; ad: string; yonetici: boolean; renk: string }

/** Yönetim fonksiyonunu çağırır (hesap aç, şifre ver…). */
export async function yonetim<T = Record<string, unknown>>(body: Record<string, unknown>): Promise<T & { hata?: string }> {
  const { data: s } = await sb.auth.getSession();
  const r = await fetch(`${SUPABASE_URL}/functions/v1/yonetim`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, 'content-type': 'application/json', ...(s.session ? { Authorization: `Bearer ${s.session.access_token}` } : {}) },
    body: JSON.stringify(body),
  });
  try { return await r.json(); } catch { return { hata: `Sunucu hatası (${r.status})` } as T & { hata: string }; }
}

export async function benKimim(): Promise<Oyuncu | null> {
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return null;
  const { data } = await sb.from('oyuncular').select('id, login, ad, yonetici, renk').eq('id', u.user.id).maybeSingle();
  return (data as Oyuncu) ?? null;
}
