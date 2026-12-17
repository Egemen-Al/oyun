import { describe, it, expect } from 'vitest';
import { resolveBlock } from '../../src/world/blocks';
import { meshChunk, packPart, type AtlasJson } from '../../src/world/mesher';

const DEFS = ['minecraft:air', 'minecraft:stone', 'minecraft:snow_layer|height=1', 'minecraft:poppy'].map(resolveBlock);
const ATLAS: AtlasJson = { tile: 16, pad: 2, cols: 1, width: 20, height: 20, tiles: new Proxy({}, { get: () => [0.1, 0.2, 0.9, 0.8], has: () => true }) as Record<string, number[]> };

describe('sıkıştırılmış geometri', () => {
  it('konumlar 1/16 hassasiyetle korunur, küçük parçada 16 bit indeks', () => {
    const blocks = new Uint16Array(16 * 16 * 4);
    blocks[(0 * 16 + 5) * 16 + 5] = 1; blocks[(1 * 16 + 5) * 16 + 5] = 2; blocks[(0 * 16 + 9) * 16 + 9] = 3;
    const m = meshChunk({ cx: 0, cz: 0, height: 4, blocks }, {}, DEFS, ATLAS);
    for (const part of [m.opaque, m.cutout]) {
      const p = packPart(part);
      expect(p.indices).toBeInstanceOf(Uint16Array);
      expect(Array.from(p.positions, (v) => v / 16)).toEqual(Array.from(part.positions));
      expect(p.uvs[0] / 65535).toBeCloseTo(part.uvs[0], 4);
      expect(p.colors[0]).toBe(Math.round(part.colors[0] * 255));
      expect(p.normals.length).toBe(part.normals.length);
      expect(p.positions.byteLength + p.normals.byteLength + p.uvs.byteLength + p.colors.byteLength + p.glow.byteLength)
        .toBeLessThan((part.positions.byteLength + part.normals.byteLength + part.uvs.byteLength + part.colors.byteLength + part.glow.byteLength) / 2.5);
    }
  });
});
