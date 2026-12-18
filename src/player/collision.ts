// Eksen eksen AABB çarpışması + basamak çıkma.
import type { BlockDef } from '../world/blocks';

export type Box = [number, number, number, number, number, number];
/** Blok koordinatındaki (tam sayı) bloğun yerel çarpışma kutuları (0..1 aralığı, çit 1.5'e kadar). */
export type BoxesAt = (x: number, y: number, z: number) => Box[];
export interface Vec3 { x: number; y: number; z: number }

const FULL: Box[] = [[0, 0, 0, 1, 1, 1]];
const NONE: Box[] = [];

export function collisionBoxes(d: BlockDef | undefined): Box[] {
  if (!d) return NONE;
  const p = d.params ?? {};
  // kar katmanları (ve kapaklar) basamak sayılır; 1/16'lık halı/yaprak döküntüsü sayılmaz
  if (d.shape === 'layer') return (p.height ?? 0) >= 0.125 ? [[0, 0, 0, 1, p.height!, 1]] : NONE;
  if (!d.solid) return NONE;
  switch (d.shape) {
    case 'cube': return FULL;
    case 'slab': return [p.top ? [0, 0.5, 0, 1, 1, 1] : [0, 0, 0, 1, 0.5, 1]];
    case 'stairs': {
      const [y0, y1] = p.top ? [0, 0.5] : [0.5, 1];
      const half: Box[] = [[0.5, y0, 0, 1, y1, 1], [0, y0, 0, 0.5, y1, 1], [0, y0, 0.5, 1, y1, 1], [0, y0, 0, 1, y1, 0.5]];
      return [p.top ? [0, 0.5, 0, 1, 1, 1] : [0, 0, 0, 1, 0.5, 1], half[p.facing ?? 0] ?? half[0]];
    }
    case 'fence': case 'wall': return [[0.3, 0, 0.3, 0.7, 1.5, 0.7]];
    case 'pane': return [[0.4, 0, 0.4, 0.6, 1, 0.6]];
    default: return NONE;
  }
}

const EPS = 1e-7;

function sweep(pos: Vec3, half: Vec3, h: number, axis: 'x' | 'y' | 'z', d: number, boxesAt: BoxesAt): number {
  if (d === 0) return 0;
  const min = { x: pos.x - half.x, y: pos.y, z: pos.z - half.z };
  const max = { x: pos.x + half.x, y: pos.y + h, z: pos.z + half.z };
  const lo = { ...min }, hi = { ...max };
  if (d > 0) hi[axis] += d; else lo[axis] += d;
  const x0 = Math.floor(lo.x), x1 = Math.floor(hi.x - EPS), z0 = Math.floor(lo.z), z1 = Math.floor(hi.z - EPS);
  const y0 = Math.floor(lo.y) - 1, y1 = Math.floor(hi.y - EPS);
  let out = d;
  for (let bx = x0; bx <= x1; bx++) for (let bz = z0; bz <= z1; bz++) for (let by = y0; by <= y1; by++) {
    for (const b of boxesAt(bx, by, bz)) {
      const bmin = { x: bx + b[0], y: by + b[1], z: bz + b[2] }, bmax = { x: bx + b[3], y: by + b[4], z: bz + b[5] };
      // diğer iki eksende örtüşme şart
      let overlap = true;
      for (const a of ['x', 'y', 'z'] as const) if (a !== axis && (max[a] <= bmin[a] + EPS || min[a] >= bmax[a] - EPS)) overlap = false;
      if (!overlap) continue;
      if (d > 0 && bmin[axis] >= max[axis] - EPS) out = Math.min(out, bmin[axis] - max[axis]);
      if (d < 0 && bmax[axis] <= min[axis] + EPS) out = Math.max(out, bmax[axis] - min[axis]);
    }
  }
  return out;
}

function moveRaw(pos: Vec3, size: Vec3, delta: Vec3, boxesAt: BoxesAt) {
  const half = { x: size.x / 2, y: 0, z: size.z / 2 };
  const p = { ...pos };
  const dy = sweep(p, half, size.y, 'y', delta.y, boxesAt); p.y += dy;
  const dx = sweep(p, half, size.y, 'x', delta.x, boxesAt); p.x += dx;
  const dz = sweep(p, half, size.y, 'z', delta.z, boxesAt); p.z += dz;
  return { pos: p, hitX: dx !== delta.x, hitY: dy !== delta.y, hitZ: dz !== delta.z };
}

/** pos = ayak ortası. stepUp verilirse yerdeyken 0.6'ya kadar basamağa çıkar. */
export function moveAABB(pos: Vec3, size: Vec3, delta: Vec3, boxesAt: BoxesAt, stepUp = false): { pos: Vec3; onGround: boolean; hitHead: boolean } {
  const r = moveRaw(pos, size, delta, boxesAt);
  let res = r.pos;
  const onGround = r.hitY && delta.y < 0;
  if (stepUp && (r.hitX || r.hitZ) && delta.y <= 0) {
    const STEP = 0.6;
    const up = moveRaw(pos, size, { x: 0, y: STEP, z: 0 }, boxesAt).pos;
    const side = moveRaw(up, size, { x: delta.x, y: 0, z: delta.z }, boxesAt).pos;
    const down = moveRaw(side, size, { x: 0, y: -(up.y - pos.y) + Math.min(0, delta.y), z: 0 }, boxesAt);
    const gain = (a: Vec3) => (a.x - pos.x) ** 2 + (a.z - pos.z) ** 2;
    if (down.hitY && gain(down.pos) > gain(res) + EPS) return { pos: down.pos, onGround: true, hitHead: false };
  }
  return { pos: res, onGround, hitHead: r.hitY && delta.y > 0 };
}

/** Oyuncunun kutusu (ayak ortası pos) herhangi bir çarpışma kutusunun içine giriyor mu */
export function overlaps(pos: Vec3, size: Vec3, boxesAt: BoxesAt): boolean {
  const min = { x: pos.x - size.x / 2, y: pos.y, z: pos.z - size.z / 2 };
  const max = { x: pos.x + size.x / 2, y: pos.y + size.y, z: pos.z + size.z / 2 };
  for (let bx = Math.floor(min.x); bx <= Math.floor(max.x - EPS); bx++)
    for (let bz = Math.floor(min.z); bz <= Math.floor(max.z - EPS); bz++)
      for (let by = Math.floor(min.y) - 1; by <= Math.floor(max.y - EPS); by++)
        for (const b of boxesAt(bx, by, bz)) {
          if (max.x > bx + b[0] + 1e-4 && min.x < bx + b[3] - 1e-4 && max.y > by + b[1] + 1e-4 && min.y < by + b[4] - 1e-4 && max.z > bz + b[2] + 1e-4 && min.z < bz + b[5] - 1e-4) return true;
        }
  return false;
}
