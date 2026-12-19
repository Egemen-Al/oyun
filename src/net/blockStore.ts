// Yapı modundaki blok değişikliklerinin kalıcı kaydı (bloklar tablosu). Tablo yoksa bu cihazda saklanır.
import { sb } from './supabase';
import { oturum } from './session';
import type { BlockEdit } from '../world/buildMode';

const LOCAL = 'bloklar-yerel';
let tableOk = true;

function localAll(): BlockEdit[] {
  try { return JSON.parse(localStorage.getItem(LOCAL) ?? '[]'); } catch { return []; }
}

export async function loadBlocks(online: boolean): Promise<BlockEdit[]> {
  if (online) {
    const out: BlockEdit[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from('bloklar').select('x, y, z, blok').range(from, from + 999);
      if (error) { tableOk = false; break; }
      out.push(...data.map((r) => ({ x: r.x, y: r.y, z: r.z, b: r.blok })));
      if (data.length < 1000) return out;
    }
  }
  return localAll();
}

export async function saveBlock(e: BlockEdit, me: string | null) {
  if (oturum.bitti) return;
  if (me && tableOk) {
    const { error } = await sb.from('bloklar').upsert({ x: e.x, y: e.y, z: e.z, blok: e.b, oyuncu: me, guncel: new Date().toISOString() });
    if (!error) return;
    tableOk = false;
  }
  const all = localAll().filter((o) => o.x !== e.x || o.y !== e.y || o.z !== e.z);
  all.push(e);
  localStorage.setItem(LOCAL, JSON.stringify(all));
}
