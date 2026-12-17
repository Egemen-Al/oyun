// LEGO yapımlarının Supabase'teki kalıcı kaydı (yapimlar tablosu). Tablo yoksa sessizce cihazda kalır.
import { sb } from './supabase';
import type { BuildState } from '../lego/sets';

export interface BuildStore { loadAll(): Promise<BuildState[]>; save(s: BuildState): Promise<void> }

export const supabaseBuildStore: BuildStore = {
  async loadAll() {
    const { data, error } = await sb.from('yapimlar').select('oyuncu, durum');
    if (error || !data) return [];
    return data.map((r) => ({ ...(r.durum as BuildState), id: r.oyuncu as string })).filter((s) => Array.isArray(s.takilan));
  },
  async save(s) {
    const { error } = await sb.from('yapimlar').upsert({ oyuncu: s.id, durum: s, guncel: new Date().toISOString() });
    if (error) console.warn('Yapım buluta yazılamadı', error.message);
  },
};
