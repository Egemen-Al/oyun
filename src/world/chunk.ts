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

export async function loadChunk(url: string, cx: number, cz: number, height: number): Promise<ChunkData> {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`parça yüklenemedi: ${url}`);
  const stream = res.body.pipeThrough(new DecompressionStream('gzip'));
  const buf = await new Response(stream).arrayBuffer();
  return { cx, cz, height, blocks: new Uint16Array(buf) };
}
