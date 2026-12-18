// Parça → çizim geometrisi. Görünmeyen yüzler atılır, küp yüzlerine köşe gölgesi (AO) yazılır.
// UV kuralı: atlas dokusu flipY = false ile yüklenir; v ekseni görüntünün üstünden aşağı.
import type { BlockDef } from './blocks';
import { ChunkData, blockAt } from './chunk';

export interface AtlasJson { tile: number; pad: number; cols: number; width: number; height: number; tiles: Record<string, number[]> }
export interface MeshPart { positions: Float32Array; normals: Float32Array; uvs: Float32Array; colors: Float32Array; glow: Float32Array; indices: Uint32Array }
export interface ChunkMesh { opaque: MeshPart; cutout: MeshPart; transparent: MeshPart }
export type Neighbors = { px?: ChunkData; nx?: ChunkData; pz?: ChunkData; nz?: ChunkData };

type Box = [number, number, number, number, number, number];
const AO_CURVE = [0.5, 0.68, 0.84, 1];

class Builder {
  p: number[] = []; n: number[] = []; uv: number[] = []; c: number[] = []; g: number[] = []; i: number[] = [];
  quad(v: number[][], normal: number[], uvs: number[][], ao: number[] = [1, 1, 1, 1], glow = 0) {
    const base = this.p.length / 3;
    for (let k = 0; k < 4; k++) {
      this.p.push(v[k][0], v[k][1], v[k][2]);
      this.n.push(normal[0], normal[1], normal[2]);
      this.uv.push(uvs[k][0], uvs[k][1]);
      this.c.push(ao[k], ao[k], ao[k]);
      this.g.push(glow);
    }
    if (ao[0] + ao[2] < ao[1] + ao[3]) this.i.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
    else this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  build(): MeshPart {
    return { positions: new Float32Array(this.p), normals: new Float32Array(this.n), uvs: new Float32Array(this.uv), colors: new Float32Array(this.c), glow: new Float32Array(this.g), indices: new Uint32Array(this.i) };
  }
}

// Yüz tanımları: [yön, köşe üreticisi, (s,t) yüz içi koordinat üreticisi]
interface FaceDef { d: [number, number, number]; verts: (b: Box) => number[][]; st: (v: number[]) => [number, number]; tex: 'top' | 'side' | 'bottom' }
const FACES: FaceDef[] = [
  { d: [1, 0, 0], verts: ([, y0, z0, x1, y1, z1]) => [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], st: (v) => [1 - v[2], v[1]], tex: 'side' },
  { d: [-1, 0, 0], verts: ([x0, y0, z0, , y1, z1]) => [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], st: (v) => [v[2], v[1]], tex: 'side' },
  { d: [0, 1, 0], verts: ([x0, , z0, x1, y1, z1]) => [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], st: (v) => [v[0], 1 - v[2]], tex: 'top' },
  { d: [0, -1, 0], verts: ([x0, y0, z0, x1, , z1]) => [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], st: (v) => [v[0], v[2]], tex: 'bottom' },
  { d: [0, 0, 1], verts: ([x0, y0, , x1, y1, z1]) => [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], st: (v) => [v[0], v[1]], tex: 'side' },
  { d: [0, 0, -1], verts: ([x0, y0, z0, x1, y1]) => [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], st: (v) => [1 - v[0], v[1]], tex: 'side' },
];


export function meshChunk(c: ChunkData, n: Neighbors, palette: BlockDef[], atlas: AtlasJson): ChunkMesh {
  const out = { opaque: new Builder(), cutout: new Builder(), transparent: new Builder() };
  const AIR = palette[0];

  const idAt = (x: number, y: number, z: number): number => {
    if (y < 0 || y >= c.height) return 0;
    if (x >= 0 && x <= 15 && z >= 0 && z <= 15) return c.blocks[(y * 16 + z) * 16 + x];
    if (x > 15 && z >= 0 && z <= 15) return n.px ? blockAt(n.px, x - 16, y, z) : 0;
    if (x < 0 && z >= 0 && z <= 15) return n.nx ? blockAt(n.nx, x + 16, y, z) : 0;
    if (z > 15 && x >= 0 && x <= 15) return n.pz ? blockAt(n.pz, x, y, z - 16) : 0;
    if (z < 0 && x >= 0 && x <= 15) return n.nz ? blockAt(n.nz, x, y, z + 16) : 0;
    return 0;
  };
  const defAt = (x: number, y: number, z: number) => palette[idAt(x, y, z)] ?? AIR;
  const opaqueCube = (d: BlockDef) => d.shape === 'cube' && !d.transparent && !d.cutout;
  const occ = (x: number, y: number, z: number) => (opaqueCube(defAt(x, y, z)) ? 1 : 0);
  // Blok ışığı (fener, meşale...): parçanın 8 blok çevresini de kapsayan alanda taşma (BFS)
  const M = 8, W = 16 + 2 * M, H = c.height;
  const light = new Uint8Array(W * W * H);
  const li = (x: number, y: number, z: number) => (y * W + (z + M)) * W + (x + M);
  const queue: number[] = [];
  for (let y = 0; y < H; y++) for (let z = -M; z < 16 + M; z++) for (let x = -M; x < 16 + M; x++) {
    const id = idAt(x, y, z);
    if (!id) continue;
    const L = palette[id]?.light ?? 0;
    if (L > 0) { light[li(x, y, z)] = L; queue.push(x, y, z); }
  }
  for (let q = 0; q < queue.length; q += 3) {
    const x = queue[q], y = queue[q + 1], z = queue[q + 2], L = light[li(x, y, z)];
    if (L <= 1) continue;
    for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const nx = x + dx, ny = y + dy, nz = z + dz;
      if (nx < -M || nx >= 16 + M || nz < -M || nz >= 16 + M || ny < 0 || ny >= H) continue;
      const k = li(nx, ny, nz);
      if (light[k] >= L - 1 || opaqueCube(defAt(nx, ny, nz))) continue;
      light[k] = L - 1;
      queue.push(nx, ny, nz);
    }
  }
  const glowAt = (x: number, y: number, z: number) => {
    if (y < 0 || y >= H || x < -M || x >= 16 + M || z < -M || z >= 16 + M) return 0;
    return Math.pow(light[li(x, y, z)] / 15, 1.6);
  };

  const tile = (name: string) => atlas.tiles[name] ?? atlas.tiles['eksik'] ?? [0, 0, 1, 1];

  let lastY = -1;
  const hides = (self: number, sd: BlockDef, x: number, y: number, z: number) => {
    if (y < 0) return true; // dünyanın tabanı hiç görünmez
    const nid = idAt(x, y, z), nd = palette[nid] ?? AIR;
    if (opaqueCube(nd)) return true;
    if (sd.shape === 'layer' && nd.shape === 'layer' && y === lastY && (nd.params?.height ?? 0) >= (sd.params?.height ?? 0)) return true;
    if (nid === self && (sd.shape === 'cube' || sd.shape === 'liquid')) return true;
    return false;
  };

  const target = (d: BlockDef) => (d.transparent || d.shape === 'liquid' ? out.transparent : d.cutout ? out.cutout : out.opaque);

  const emitBox = (bx: number, by: number, bz: number, box: Box, d: BlockDef, id: number, withAO: boolean) => {
    const b = target(d);
    for (const f of FACES) {
      const [dx, dy, dz] = f.d;
      const onEdge = (dx === 1 && box[3] === 1) || (dx === -1 && box[0] === 0) || (dy === 1 && box[4] === 1) || (dy === -1 && box[1] === 0) || (dz === 1 && box[5] === 1) || (dz === -1 && box[2] === 0);
      lastY = by;
      if (onEdge && hides(id, d, bx + dx, by + dy, bz + dz)) continue;
      const local = f.verts(box);
      const t = tile(d.tex[f.tex]);
      const uvs = local.map((v) => { const [s, tt] = f.st(v); return [t[0] + s * (t[2] - t[0]), t[1] + (1 - tt) * (t[3] - t[1])]; });
      let ao = [1, 1, 1, 1];
      if (withAO) {
        ao = local.map((v) => {
          // yüzün dışındaki katmanda köşenin iki yanı ve çaprazı
          const ox = bx + dx, oy = by + dy, oz = bz + dz;
          const sx = dx !== 0 ? 0 : v[0] > 0.5 ? 1 : -1;
          const sy = dy !== 0 ? 0 : v[1] > 0.5 ? 1 : -1;
          const sz = dz !== 0 ? 0 : v[2] > 0.5 ? 1 : -1;
          const axes: [number, number, number][] = [];
          if (sx) axes.push([sx, 0, 0]);
          if (sy) axes.push([0, sy, 0]);
          if (sz) axes.push([0, 0, sz]);
          const s1 = occ(ox + axes[0][0], oy + axes[0][1], oz + axes[0][2]);
          const s2 = occ(ox + axes[1][0], oy + axes[1][1], oz + axes[1][2]);
          const cr = occ(ox + sx, oy + sy, oz + sz);
          return AO_CURVE[s1 && s2 ? 0 : 3 - (s1 + s2 + cr)];
        });
      }
      const glow = d.light > 0 ? 1 : glowAt(bx + dx, by + dy, bz + dz);
      b.quad(local.map((v) => [bx + v[0], by + v[1], bz + v[2]]), f.d, uvs, ao, glow);
    }
  };

  const emitCross = (bx: number, by: number, bz: number, d: BlockDef) => {
    const b = out.cutout, t = tile(d.tex.side), glow = d.light > 0 ? 1 : glowAt(bx, by, bz);
    const uv = [[t[0], t[3]], [t[2], t[3]], [t[2], t[1]], [t[0], t[1]]];
    const lo = 0.1875, hi = 0.8125;
    const planes = [[[lo, 0, lo], [hi, 0, hi], [hi, 1, hi], [lo, 1, lo]], [[lo, 0, hi], [hi, 0, lo], [hi, 1, lo], [lo, 1, hi]]];
    for (const pl of planes) {
      const v = pl.map((p) => [bx + p[0], by + p[1], bz + p[2]]);
      const nx = pl[1][2] - pl[0][2], nz = -(pl[1][0] - pl[0][0]);
      b.quad(v, [nx * 0.7, 0, nz * 0.7], uv, undefined, glow);
      b.quad([v[1], v[0], v[3], v[2]], [-nx * 0.7, 0, -nz * 0.7], [uv[1], uv[0], uv[3], uv[2]], undefined, glow);
    }
  };

  const connects = (x: number, y: number, z: number) => {
    const d = defAt(x, y, z);
    return d.shape === 'fence' || d.shape === 'wall' || d.shape === 'pane' || (d.shape === 'cube' && d.solid);
  };

  for (let y = 0; y < c.height; y++) for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
    const id = c.blocks[(y * 16 + z) * 16 + x];
    if (!id) continue;
    const d = palette[id];
    if (!d || d.shape === 'none') continue;
    const p = d.params ?? {};
    switch (d.shape) {
      case 'cube': emitBox(x, y, z, [0, 0, 0, 1, 1, 1], d, id, !d.transparent); break;
      case 'cross': case 'lantern': case 'torch': case 'campfire': emitCross(x, y, z, d); break;
      case 'layer': emitBox(x, y, z, [0, 0, 0, 1, p.height ?? 0.125, 1], d, id, false); break;
      case 'slab': emitBox(x, y, z, p.top ? [0, 0.5, 0, 1, 1, 1] : [0, 0, 0, 1, 0.5, 1], d, id, false); break;
      case 'stairs': {
        emitBox(x, y, z, p.top ? [0, 0.5, 0, 1, 1, 1] : [0, 0, 0, 1, 0.5, 1], d, id, false);
        const [y0, y1] = p.top ? [0, 0.5] : [0.5, 1];
        const half: Box[] = [[0.5, y0, 0, 1, y1, 1], [0, y0, 0, 0.5, y1, 1], [0, y0, 0.5, 1, y1, 1], [0, y0, 0, 1, y1, 0.5]];
        emitBox(x, y, z, half[p.facing ?? 0] ?? half[0], d, id, false);
        break;
      }
      case 'fence': case 'wall': case 'pane': {
        const r = d.shape === 'wall' ? 0.25 : d.shape === 'pane' ? 0.0625 : 0.125;
        const h = d.shape === 'wall' ? 0.8125 : 1;
        emitBox(x, y, z, [0.5 - r, 0, 0.5 - r, 0.5 + r, 1, 0.5 + r], d, id, false);
        const a = d.shape === 'pane' ? r : r * 0.6;
        const bars: [boolean, Box][] = [
          [connects(x + 1, y, z), [0.5 + r, 0, 0.5 - a, 1, h, 0.5 + a]],
          [connects(x - 1, y, z), [0, 0, 0.5 - a, 0.5 - r, h, 0.5 + a]],
          [connects(x, y, z + 1), [0.5 - a, 0, 0.5 + r, 0.5 + a, h, 1]],
          [connects(x, y, z - 1), [0.5 - a, 0, 0, 0.5 + a, h, 0.5 - r]],
        ];
        for (const [on, box] of bars) {
          if (!on) continue;
          if (d.shape === 'fence') {
            // çit: iki ince yatay çıta, arası boş
            emitBox(x, y, z, [box[0], 0.375, box[2], box[3], 0.5625, box[5]], d, id, false);
            emitBox(x, y, z, [box[0], 0.75, box[2], box[3], 0.9375, box[5]], d, id, false);
          } else emitBox(x, y, z, box, d, id, false);
        }
        break;
      }
      case 'door': emitBox(x, y, z, [0, 0, 0, 1, 1, 0.1875], d, id, false); break;
      case 'liquid': {
        const top = defAt(x, y + 1, z).shape === 'liquid' ? 1 : 0.875;
        emitBox(x, y, z, [0, 0, 0, 1, top, 1], d, id, false);
        break;
      }
    }
  }
  return { opaque: out.opaque.build(), cutout: out.cutout.build(), transparent: out.transparent.build() };
}

/** GPU'ya gidecek sıkı biçim: konum ×16 (Uint16), normal Int8, uv Uint16 normalize, renk/parlama Uint8 normalize. */
export interface PackedPart { positions: Uint16Array; normals: Int8Array; uvs: Uint16Array; colors: Uint8Array; glow: Uint8Array; indices: Uint16Array | Uint32Array }
export interface PackedMesh { opaque: PackedPart; cutout: PackedPart; transparent: PackedPart }

export function packPart(p: MeshPart): PackedPart {
  const positions = new Uint16Array(p.positions.length);
  for (let i = 0; i < positions.length; i++) positions[i] = Math.round(p.positions[i] * 16);
  const normals = new Int8Array(p.normals.length);
  for (let i = 0; i < normals.length; i++) normals[i] = Math.round(p.normals[i] * 127);
  const uvs = new Uint16Array(p.uvs.length);
  for (let i = 0; i < uvs.length; i++) uvs[i] = Math.round(p.uvs[i] * 65535);
  const colors = new Uint8Array(p.colors.length);
  for (let i = 0; i < colors.length; i++) colors[i] = Math.round(p.colors[i] * 255);
  const glow = new Uint8Array(p.glow.length);
  for (let i = 0; i < glow.length; i++) glow[i] = Math.round(p.glow[i] * 255);
  const indices = positions.length / 3 <= 65535 ? Uint16Array.from(p.indices) : p.indices;
  return { positions, normals, uvs, colors, glow, indices };
}

export function packMesh(m: ChunkMesh): PackedMesh {
  return { opaque: packPart(m.opaque), cutout: packPart(m.cutout), transparent: packPart(m.transparent) };
}
