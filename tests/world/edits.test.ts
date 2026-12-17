import { describe, it, expect } from 'vitest';
import { applyEdits, BUILD_AREA, GATE } from '../../src/world/edits';
import type { ChunkData } from '../../src/world/chunk';

describe('dünya düzenlemeleri', () => {
  it('kapı açıklığını havaya çevirir, başka yere dokunmaz', () => {
    const origin: [number, number, number] = [-560, -19, -360];
    const H = 90;
    const chunks = new Map<string, ChunkData>();
    const key = (x: number, z: number) => `${(x - origin[0]) >> 4},${(z - origin[2]) >> 4}`;
    const idx = (x: number, y: number, z: number) => ((y - origin[1]) * 16 + ((z - origin[2]) & 15)) * 16 + ((x - origin[0]) & 15);
    for (const [x, z] of [[GATE.x0, GATE.z0], [GATE.x1, GATE.z1]]) {
      const k = key(x, z);
      if (!chunks.has(k)) { const [cx, cz] = k.split(',').map(Number); chunks.set(k, { cx, cz, height: H, blocks: new Uint16Array(16 * 16 * H).fill(7) }); }
    }
    applyEdits(chunks, origin, ['minecraft:air', 'minecraft:snow']);
    const c = chunks.get(key(GATE.x0, GATE.z0))!;
    expect(c.blocks[idx(GATE.x0, GATE.y0, GATE.z0)]).toBe(0);
    expect(c.blocks[idx(GATE.x0, GATE.y1, GATE.z0)]).toBe(0);
    expect(c.blocks[idx(GATE.x0, GATE.y1 + 1, GATE.z0)]).toBe(7);
    expect(c.blocks[idx(GATE.x0, GATE.y0 - 1, GATE.z0)]).toBe(7);
  });
  it('yapım alanını düzler: zemin kar bloğu, üstü tamamen boş', () => {
    const origin: [number, number, number] = [-560, -19, -360];
    const H = 90;
    const chunks = new Map<string, ChunkData>();
    const key = (x: number, z: number) => `${(x - origin[0]) >> 4},${(z - origin[2]) >> 4}`;
    const idx = (x: number, y: number, z: number) => ((y - origin[1]) * 16 + ((z - origin[2]) & 15)) * 16 + ((x - origin[0]) & 15);
    const pts = [[BUILD_AREA.x0, BUILD_AREA.z0], [BUILD_AREA.x1, BUILD_AREA.z1], [BUILD_AREA.x0 - 20, BUILD_AREA.z0]];
    for (const [x, z] of pts) {
      const k = key(x, z);
      if (!chunks.has(k)) { const [cx, cz] = k.split(',').map(Number); chunks.set(k, { cx, cz, height: H, blocks: new Uint16Array(16 * 16 * H).fill(7) }); }
    }
    const pal = ['minecraft:air', 'minecraft:grass_block', 'minecraft:snow'];
    applyEdits(chunks, origin, pal);
    for (const [x, z] of pts.slice(0, 2)) {
      const c = chunks.get(key(x, z))!;
      expect(c.blocks[idx(x, -1, z)]).toBe(2);
      expect(c.blocks[idx(x, -2, z)]).toBe(7);
      for (let y = 0; y < 40; y++) expect(c.blocks[idx(x, y, z)]).toBe(0);
    }
    const out = chunks.get(key(pts[2][0], pts[2][1]))!;
    expect(out.blocks[idx(pts[2][0], 3, pts[2][1])]).toBe(7);
  });

  it("yapım alanı Egemen'in evine ve ağacına değmez", () => {
    // ev x -152..-137 z -192..-178, ağaç z -174..-166
    expect(BUILD_AREA.z0).toBeGreaterThan(-166);
  });

  it('yapım alanı köy duvarının dışında ve bölgenin içinde', () => {
    expect(BUILD_AREA.x0).toBeGreaterThan(-168);
    expect(BUILD_AREA.x1).toBeLessThan(-49);
    expect(BUILD_AREA.beams).toHaveLength(2);
  });
});
