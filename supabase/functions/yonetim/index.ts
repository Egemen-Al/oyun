// Oyuncu hesaplarını yönetir. Hesap açmak ve şifre vermek sadece yöneticiye (Egemen) açık.
// İlk yönetici, henüz hiç yönetici yokken "kurulum" ile bir kez açılır.
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const TR: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };
export function loginOf(ad: string): string {
  return ad.trim().toLocaleLowerCase('tr').replace(/[çğıöşüâîû]/g, (c) => TR[c] ?? c).replace(/[^a-z0-9]/g, '');
}
const emailOf = (login: string) => `${login}@oyuncu.oyun.local`;
const RENKLER = ['#e8b04a', '#e0607e', '#5aa9e6', '#7bc47f', '#b07be0', '#f08a4b'];

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function hesapAc(ad: string, sifre: string, yonetici: boolean) {
  ad = ad.trim().replace(/\s+/g, ' ');
  const login = loginOf(ad);
  if (!login || ad.length > 24) return json({ hata: 'Ad 1-24 harf olmalı.' }, 400);
  if (typeof sifre !== 'string' || sifre.length < 6) return json({ hata: 'Şifre en az 6 karakter olmalı.' }, 400);
  const { count } = await admin.from('oyuncular').select('id', { count: 'exact', head: true });
  await admin.rpc('davet_ekle', { e: emailOf(login) });
  const { data, error } = await admin.auth.admin.createUser({
    email: emailOf(login), password: sifre, email_confirm: true, app_metadata: { oyun: 'evet' },
  });
  if (error || !data.user) {
    const var_ = /already|registered|exists/i.test(error?.message ?? '');
    return json({ hata: var_ ? 'Bu adla bir oyuncu zaten var.' : 'Hesap açılamadı: ' + (error?.message ?? '') }, 400);
  }
  const { error: e2 } = await admin.from('oyuncular').insert({
    id: data.user.id, login, ad, yonetici, renk: RENKLER[(count ?? 0) % RENKLER.length],
  });
  if (e2) { await admin.auth.admin.deleteUser(data.user.id); return json({ hata: 'Hesap açılamadı: ' + e2.message }, 400); }
  return json({ tamam: true, id: data.user.id, login });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ hata: 'POST' }, 405);
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ hata: 'Geçersiz istek' }, 400); }
  const islem = String(body.islem ?? '');

  const { count: yoneticiSayisi } = await admin.from('oyuncular').select('id', { count: 'exact', head: true }).eq('yonetici', true);
  if (islem === 'durum') return json({ kurulmus: (yoneticiSayisi ?? 0) > 0 });
  if (islem === 'kurulum') {
    if ((yoneticiSayisi ?? 0) > 0) return json({ hata: 'Yönetici zaten var.' }, 403);
    return hesapAc(String(body.ad ?? ''), String(body.sifre ?? ''), true);
  }

  // Buradan sonrası sadece yönetici
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: u } = await admin.auth.getUser(token);
  if (!u?.user) return json({ hata: 'Giriş gerekli' }, 401);
  const { data: ben } = await admin.from('oyuncular').select('id, yonetici').eq('id', u.user.id).maybeSingle();
  if (!ben?.yonetici) return json({ hata: 'Bu sadece yöneticiye açık.' }, 403);

  if (islem === 'liste') {
    const { data } = await admin.from('oyuncular').select('id, login, ad, yonetici, renk, created_at').order('created_at');
    return json({ oyuncular: data ?? [] });
  }
  if (islem === 'ekle') return hesapAc(String(body.ad ?? ''), String(body.sifre ?? ''), false);
  if (islem === 'sifre') {
    const sifre = String(body.sifre ?? '');
    if (sifre.length < 6) return json({ hata: 'Şifre en az 6 karakter olmalı.' }, 400);
    const { error } = await admin.auth.admin.updateUserById(String(body.id), { password: sifre });
    return error ? json({ hata: error.message }, 400) : json({ tamam: true });
  }
  if (islem === 'sil') {
    if (body.id === ben.id) return json({ hata: 'Kendi hesabını silemezsin.' }, 400);
    const { error } = await admin.auth.admin.deleteUser(String(body.id));
    return error ? json({ hata: error.message }, 400) : json({ tamam: true });
  }
  if (islem === 'sifirla') {
    // Haritayı sıfırla: 'lego' bütün LEGO yapımlarını, 'blok' yapı modundaki bütün blokları, 'hepsi' ikisini.
    const ne = String(body.ne ?? '');
    if (!['lego', 'blok', 'hepsi'].includes(ne)) return json({ hata: 'Neyi sıfırlayacağımı seç.' }, 400);
    const t = Date.now();
    if (ne === 'lego' || ne === 'hepsi') {
      const { data: rows, error } = await admin.from('yapimlar').select('oyuncu');
      if (error) return json({ hata: error.message }, 400);
      for (const r of rows ?? []) {
        const durum = { id: r.oyuncu, num: '', takilan: [], origin: null, doneAt: 0, bitenler: [], sifir: t };
        const { error: e } = await admin.from('yapimlar').update({ durum, guncel: new Date(t).toISOString() }).eq('oyuncu', r.oyuncu);
        if (e) return json({ hata: e.message }, 400);
      }
    }
    if (ne === 'blok' || ne === 'hepsi') {
      const { error } = await admin.from('bloklar').delete().gte('x', -2147483648);
      if (error) return json({ hata: error.message }, 400);
    }
    return json({ tamam: true, sifir: t });
  }
  return json({ hata: 'Bilinmeyen işlem' }, 400);
});
