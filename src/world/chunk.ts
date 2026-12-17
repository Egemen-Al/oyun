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
  const b = new Uint8Array(buf);
  if (b.length >= 2 && b[0] === 0x1f && b[1] === 0x8b) {
    const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Uint16Array(await new Response(stream).arrayBuffer());
  }
  return new Uint16Array(buf);
}

export async function loadChunk(url: string, cx: number, cz: number, height: number): Promise<ChunkData> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`parça yüklenemedi: ${url}`);
  return { cx, cz, height, blocks: await decodeChunkBytes(await res.arrayBuffer()) };
}
