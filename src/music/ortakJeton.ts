// Spotify jetonu Supabase'de tek satırda durur: bir kez bağlanınca bütün cihazlar ve
// öbür oyuncu aynı hesapla, yeniden giriş yapmadan açılır. Tabloyu yalnızca giriş yapmış
// oyuncular okuyup yazabilir (RLS).
import { sb } from '../net/supabase';
import type { OrtakJetonDeposu, Token } from './spotifyAuth';

const T = 'spotify_ortak';

export const supabaseJetonDeposu: OrtakJetonDeposu = {
  async oku() {
    const { data, error } = await sb.from(T).select('access, refresh, expires, scope').eq('id', 1).maybeSingle();
    if (error || !data) return null;
    return { access: data.access, refresh: data.refresh, expires: Number(data.expires), scope: data.scope ?? '' } as Token;
  },
  async yaz(t, eski) {
    const { data: u } = await sb.auth.getUser();
    const satir = { access: t.access, refresh: t.refresh, expires: t.expires, scope: t.scope, yazan: u.user?.id ?? null, guncel: new Date().toISOString() };
    if (eski === undefined) {
      const { error } = await sb.from(T).upsert({ id: 1, ...satir });
      return !error;
    }
    const { data, error } = await sb.from(T).update(satir).eq('id', 1).eq('refresh', eski).select('id');
    if (error) return true; // tablo yoksa ya da ağ hatasıysa yarış sayma, kendi jetonumla devam
    return (data?.length ?? 0) > 0;
  },
  async sil() {
    await sb.from(T).delete().eq('id', 1);
  },
};
