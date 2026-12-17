// Egemen'in haritasına yükleme sırasında yapılan küçük düzenlemeler (dosyanın kendisine dokunulmaz).
import type { ChunkData } from './chunk';

/** Doğu duvarında yapım alanına açılan kapı (dünya koordinatı, uçlar dahil). */
export const GATE = { x0: -168, x1: -168, y0: 0, y1: 4, z0: -152, z1: -149 };

/** LEGO birleştirme alanı: köy duvarının doğusundaki düzlük. Giriş kapının önünde, iki yanında ışık sütunu. */
export const BUILD_AREA = {
  x0: -160, x1: -64, z0: -198, z1: -102, groundY: 0,
  beams: [
    { x: -164.5, z: -154.5, color: '#9fd8ff' },
    { x: -164.5, z: -146.5, color: '#ffd6a0' },
  ],
};

export function applyEdits(chunks: Map<string, ChunkData>, origin: [number, number, number]): void {
  const [ox, oy, oz] = origin;
  for (let x = GATE.x0; x <= GATE.x1; x++) for (let z = GATE.z0; z <= GATE.z1; z++) {
    const lx = x - ox, lz = z - oz;
    const c = chunks.get(`${lx >> 4},${lz >> 4}`);
    if (!c) continue;
    for (let y = GATE.y0; y <= GATE.y1; y++) {
      const ly = y - oy;
      if (ly >= 0 && ly < c.height) c.blocks[(ly * 16 + (lz & 15)) * 16 + (lx & 15)] = 0;
    }
  }
}

/** Egemen'in seçtiği doğma noktası (blok koordinatı, ekranın sol üstünde görünen değerler). null ise dünya dosyasındaki kullanılır. */
export const SPAWN_OVERRIDE: { x: number; y: number; z: number; yaw?: number } | null =
  // Egemen'in seçtiği kare: kemerli kapıdan meydana bakan yol, batıya dönük (2026-12-17)
  { x: -360, y: 0, z: -149, yaw: Math.PI / 2 };
