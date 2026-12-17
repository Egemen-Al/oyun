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
    applyEdits(chunks, origin);
    const c = chunks.get(key(GATE.x0, GATE.z0))!;
    expect(c.blocks[idx(GATE.x0, GATE.y0, GATE.z0)]).toBe(0);
    expect(c.blocks[idx(GATE.x0, GATE.y1, GATE.z0)]).toBe(0);
    expect(c.blocks[idx(GATE.x0, GATE.y1 + 1, GATE.z0)]).toBe(7);
    expect(c.blocks[idx(GATE.x0, GATE.y0 - 1, GATE.z0)]).toBe(7);
  });
  it('yapım alanı köy duvarının dışında ve bölgenin içinde', () => {
    expect(BUILD_AREA.x0).toBeGreaterThan(-168);
    expect(BUILD_AREA.x1).toBeLessThan(-49);
    expect(BUILD_AREA.beams).toHaveLength(2);
  });
});
