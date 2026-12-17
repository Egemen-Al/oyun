import { describe, it, expect } from 'vitest';
import { resolveBlock } from '../../src/world/blocks';
import { ChunkData, blockAt } from '../../src/world/chunk';
import { meshChunk, AtlasJson } from '../../src/world/mesher';

const PAL = ['minecraft:air', 'minecraft:stone', 'minecraft:glass', 'minecraft:poppy', 'minecraft:snow_layer|height=1', 'minecraft:spruce_leaves', 'minecraft:lantern'];
const DEFS = PAL.map(resolveBlock);
const ATLAS: AtlasJson = { tile: 16, pad: 2, cols: 1, width: 20, height: 20, tiles: new Proxy({}, { get: () => [0, 0, 1, 1], has: () => true }) as Record<string, number[]> };
const H = 8;

function chunk(cells: [number, number, number, number][]): ChunkData {
  const blocks = new Uint16Array(16 * 16 * H);
  for (const [x, y, z, v] of cells) blocks[(y * 16 + z) * 16 + x] = v;
  return { cx: 0, cz: 0, height: H, blocks };
}

describe('mesher', () => {
  it('blockAt dışarısı hava', () => {
    const c = chunk([[0, 0, 0, 1]]);
    expect(blockAt(c, 0, 0, 0)).toBe(1);
    expect(blockAt(c, -1, 0, 0)).toBe(0);
    expect(blockAt(c, 0, H, 0)).toBe(0);
  });

  it('tek küp 6 yüz', () => {
    expect(meshChunk(chunk([[5, 3, 5, 1]]), {}, DEFS, ATLAS).opaque.indices.length).toBe(36);
  });

  it('bitişik iki küp ortak yüzü atar', () => {
    expect(meshChunk(chunk([[5, 3, 5, 1], [6, 3, 5, 1]]), {}, DEFS, ATLAS).opaque.indices.length).toBe(60);
  });

  it('kenar parçasında dış yüzler çizilir', () => {
    expect(meshChunk(chunk([[15, 3, 5, 1]]), {}, DEFS, ATLAS).opaque.indices.length).toBe(36);
  });

  it('komşu parçadaki blok yüzü kapatır', () => {
    const px = chunk([[0, 3, 5, 1]]);
    expect(meshChunk(chunk([[15, 3, 5, 1]]), { px }, DEFS, ATLAS).opaque.indices.length).toBe(30);
  });

  it('cam yanında taş yüzü çizilir', () => {
    const m = meshChunk(chunk([[5, 3, 5, 1], [6, 3, 5, 2]]), {}, DEFS, ATLAS);
    expect(m.opaque.indices.length).toBe(36);
    expect(m.transparent.indices.length).toBe(30);
  });

  it('çiçek çapraz düzlem', () => {
    const m = meshChunk(chunk([[5, 3, 5, 3]]), {}, DEFS, ATLAS);
    expect(m.cutout.indices.length).toBe(2 * 2 * 3 * 2);
    expect(m.opaque.indices.length).toBe(0);
  });

  it('kar katmanı yüksekliği', () => {
    const m = meshChunk(chunk([[5, 3, 5, 4]]), {}, DEFS, ATLAS);
    const ys = new Set<number>();
    for (let i = 1; i < m.opaque.positions.length; i += 3) ys.add(+m.opaque.positions[i].toFixed(4));
    expect([...ys].sort()).toEqual([3, 3.25]);
  });

  it('bitişik yapraklar arası yüz çizilmez', () => {
    expect(meshChunk(chunk([[5, 3, 5, 5], [6, 3, 5, 5]]), {}, DEFS, ATLAS).cutout.indices.length).toBe(60);
  });

  it('köşe gölgesi: duvar dibindeki zemin köşesi koyu', () => {
    const m = meshChunk(chunk([[5, 3, 5, 1], [6, 4, 5, 1]]), {}, DEFS, ATLAS);
    let min = 1;
    for (let i = 0; i < m.opaque.colors.length; i += 3) min = Math.min(min, m.opaque.colors[i]);
    expect(min).toBeLessThan(1);
  });

  it('fener yanındaki zemin parlar, uzaktaki parlamaz', () => {
    const cells: [number, number, number, number][] = [];
    for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) cells.push([x, 0, z, 1]);
    cells.push([2, 1, 2, 6]);
    const m = meshChunk(chunk(cells), {}, DEFS, ATLAS);
    let near = 0, far = 0;
    for (let i = 0; i < m.opaque.positions.length / 3; i++) {
      const x = m.opaque.positions[i * 3], y = m.opaque.positions[i * 3 + 1], z = m.opaque.positions[i * 3 + 2];
      if (y !== 1) continue;
      const g = m.opaque.glow[i];
      if (Math.hypot(x - 2.5, z - 2.5) < 1.5) near = Math.max(near, g);
      if (x >= 14 && z >= 14) far = Math.max(far, g);
    }
    expect(near).toBeGreaterThan(0.5);
    expect(far).toBe(0);
  });

  it('yan yana kar katmanları arası yüz çizilmez', () => {
    // iki katman: her biri üst + 3 dış yan (alt yüz zemine, ortak yan birbirine kapalı) = 2 * 4 quad
    const m = meshChunk(chunk([[5, 0, 5, 1], [6, 0, 5, 1], [5, 1, 5, 4], [6, 1, 5, 4]]), {}, DEFS, ATLAS);
    const stone = 2 * 5 - 0; // iki taş: ortak yan gizli, alt yüzler dünyanın tabanı → çizilmez; üstler katmanla kapalı değil
    expect(m.opaque.indices.length / 6).toBe(8 + stone - 2 + 0);
  });

  it('dünyanın tabanındaki alt yüz çizilmez', () => {
    expect(meshChunk(chunk([[5, 0, 5, 1]]), {}, DEFS, ATLAS).opaque.indices.length).toBe(30);
  });
});
