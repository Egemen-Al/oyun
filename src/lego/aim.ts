// Bakılan yeri bulma: ışın, dünya blokları ve LEGO parça kutuları.
import type { Box } from '../player/collision';

export interface RayHit { t: number; n: [number, number, number] }

/** Slab yöntemi: kutuya giriş uzaklığı ve giriş yüzünün normali (içerden başlarsa t=0) */
export function rayBox(o: readonly number[], d: readonly number[], b: readonly number[]): RayHit | null {
  let t0 = -Infinity, t1 = Infinity, axis = -1;
  for (let k = 0; k < 3; k++) {
    if (Math.abs(d[k]) < 1e-12) { if (o[k] < b[k] || o[k] > b[k + 3]) return null; continue; }
    let a = (b[k] - o[k]) / d[k], c = (b[k + 3] - o[k]) / d[k];
    if (a > c) [a, c] = [c, a];
    if (a > t0) { t0 = a; axis = k; }
    t1 = Math.min(t1, c);
    if (t0 > t1) return null;
  }
  if (t1 < 0) return null;
  const n: [number, number, number] = [0, 0, 0];
  if (axis >= 0 && t0 >= 0) n[axis] = d[axis] > 0 ? -1 : 1;
  return { t: Math.max(0, t0), n };
}

export interface CastHit { t: number; point: [number, number, number]; normal: [number, number, number]; box: Box; lego: number }

/**
 * En yakın vuruş. worldAt(x,y,z) o bloğun hücreye göre (0..1) kutularını verir;
 * lego: dünya koordinatında parça kutuları (sırası `lego` alanında döner, blok için -1).
 */
export function castRay(o: readonly number[], d: readonly number[], max: number, worldAt: (x: number, y: number, z: number) => Box[], lego: readonly Box[]): CastHit | null {
  let best = null as CastHit | null;
  const take = (b: Box, li: number) => {
    const h = rayBox(o, d, b);
    if (!h || h.t > max || (best && h.t >= best.t)) return;
    best = { t: h.t, normal: h.n, box: b, lego: li, point: [o[0] + d[0] * h.t, o[1] + d[1] * h.t, o[2] + d[2] * h.t] };
  };
  lego.forEach((b, i) => take(b, i));
  const seen = new Set<string>();
  for (let s = 0; s <= max; s += 0.1) {
    if (best && s > best.t + 1.8) break;
    const x = Math.floor(o[0] + d[0] * s), y = Math.floor(o[1] + d[1] * s), z = Math.floor(o[2] + d[2] * s);
    const k = x + ',' + y + ',' + z;
    if (seen.has(k)) continue;
    seen.add(k);
    for (const b of worldAt(x, y, z)) take([b[0] + x, b[1] + y, b[2] + z, b[3] + x, b[4] + y, b[5] + z], -1);
  }
  return best;
}

/** 1 tıkırtı = 0.25 blok; parçalar yarım tıkırtı adımlarla oturur */
export function snapStud(v: number): number {
  return Math.round(v / 0.125) * 0.125;
}
