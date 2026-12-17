import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { moveAABB, collisionBoxes, type BoxesAt } from '../../src/player/collision';
import { resolveBlock } from '../../src/world/blocks';

const SIZE = { x: 0.6, y: 1.8, z: 0.6 };
const full = [[0, 0, 0, 1, 1, 1]] as [number, number, number, number, number, number][];

function worldOf(cells: Record<string, [number, number, number, number, number, number][]>, floor = true): BoxesAt {
  return (x, y, z) => cells[`${x},${y},${z}`] ?? (floor && y === 0 ? full : []);
}

describe('çarpışma', () => {
  it('duvardan geçilmez', () => {
    const w = worldOf({ '2,1,0': full, '2,2,0': full });
    const r = moveAABB({ x: 0.5, y: 1, z: 0.5 }, SIZE, { x: 1.5, y: 0, z: 0 }, w);
    expect(r.pos.x).toBeCloseTo(2 - 0.3, 5);
  });

  it('yere iner', () => {
    const w = worldOf({});
    let pos = { x: 0.5, y: 3, z: 0.5 }, onGround = false;
    for (let i = 0; i < 20; i++) ({ pos, onGround } = moveAABB(pos, SIZE, { x: 0, y: -0.3, z: 0 }, w));
    expect(onGround).toBe(true);
    expect(pos.y).toBeCloseTo(1, 5);
  });

  it('yarım bloğa çıkar', () => {
    const slab = collisionBoxes(resolveBlock('minecraft:andesite_slab|minecraft:vertical_half=bottom'));
    const w = worldOf({ '2,1,0': slab, '3,1,0': slab });
    let pos = { x: 0.5, y: 1, z: 0.5 };
    for (let i = 0; i < 30; i++) pos = moveAABB(pos, SIZE, { x: 0.1, y: -0.05, z: 0 }, w, true).pos;
    expect(pos.x).toBeGreaterThan(3);
    expect(pos.y).toBeCloseTo(1.5, 5);
  });

  it('kar katmanı basamak: içinden geçilmez, üstüne çıkılır', () => {
    const half = collisionBoxes(resolveBlock('minecraft:snow_layer|height=3'));
    expect(half).toEqual([[0, 0, 0, 1, 0.5, 1]]);
    const w = worldOf({ '2,1,0': half, '3,1,0': half });
    let pos = { x: 0.5, y: 1, z: 0.5 };
    for (let i = 0; i < 30; i++) pos = moveAABB(pos, SIZE, { x: 0.1, y: -0.05, z: 0 }, w, true).pos;
    expect(pos.x).toBeGreaterThan(3);
    expect(pos.y).toBeCloseTo(1.5, 5);
  });

  it('tam bloğa kendiliğinden çıkmaz', () => {
    const w = worldOf({ '2,1,0': full });
    let pos = { x: 0.5, y: 1, z: 0.5 };
    for (let i = 0; i < 30; i++) pos = moveAABB(pos, SIZE, { x: 0.1, y: -0.05, z: 0 }, w, true).pos;
    expect(pos.x).toBeCloseTo(1.7, 5);
  });

  it('doğma noktası boş', () => {
    const region = JSON.parse(readFileSync('public/world/region.json', 'utf8'));
    const defs = (region.palette as string[]).map(resolveBlock);
    const [ox, oy, oz] = region.origin, H = region.size[1];
    const cache = new Map<string, Uint16Array>();
    const boxesAt: BoxesAt = (x, y, z) => {
      const lx = x - ox, ly = y - oy, lz = z - oz;
      if (ly < 0 || ly >= H) return [];
      const key = `${lx >> 4}_${lz >> 4}`;
      if (!cache.has(key)) { const b = gunzipSync(readFileSync(`public/world/chunks/c_${key}.bin.gz`)); cache.set(key, new Uint16Array(b.buffer, b.byteOffset, b.byteLength / 2)); }
      return collisionBoxes(defs[cache.get(key)![(ly * 16 + (lz & 15)) * 16 + (lx & 15)]]);
    };
    const [sx, sy, sz] = region.spawn;
    const r = moveAABB({ x: sx + 0.5, y: sy, z: sz + 0.5 }, SIZE, { x: 0, y: 0, z: 0 }, boxesAt);
    expect(r.pos).toEqual({ x: sx + 0.5, y: sy, z: sz + 0.5 });
    const down = moveAABB({ x: sx + 0.5, y: sy, z: sz + 0.5 }, SIZE, { x: 0, y: -1.5, z: 0 }, boxesAt);
    expect(down.onGround).toBe(true);
  });
});
