import { gunzip } from '../gunzip';
// Parça verisi: 16 x H x 16 blok, indeks (y*16 + z)*16 + x, değer = palet indeksi.

export interface ChunkData {
  cx: number;
  cz: number;
  height: number;
  blocks: Uint16Array;
}

export function blockAt(c: ChunkData, x: number, y: number, z: number): number {
  if (x < 0 || x > 15 || z < 0 || z > 15 || y < 0 || y >= c.height) return 0;
  return c.blocks[(y * 16 + z) * 16 + x];
}

/** Gzip'li ise açar (ilk iki bayt 1f 8b); sunucu Content-Encoding ile zaten açtıysa olduğu gibi kullanır. */
export async function decodeChunkBytes(buf: ArrayBuffer): Promise<Uint16Array> {
  return new Uint16Array(await gunzip(buf));
}

export async function loadChunk(url: string, cx: number, cz: number, height: number): Promise<ChunkData> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`parça yüklenemedi: ${url}`);
  return { cx, cz, height, blocks: await decodeChunkBytes(await res.arrayBuffer()) };
}
