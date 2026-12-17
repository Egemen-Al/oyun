// Işınlanma yazılarının yerleri ve nişan alma hesabı (saf, test edilebilir).

export interface Portal { text: string; at: [number, number, number]; to: { x: number; y: number; z: number; yaw: number } }

export const PORTALS: Portal[] = [
  // Egemen'in seçtiği yer: ana ağacın gövdesinin önü → köy duvarındaki LEGO kapısının hemen içi, doğuya bakarak
  { text: 'LEGO alanına git', at: [-365.5, 2.6, -151.5], to: { x: -169.5, y: 0, z: -149.5, yaw: -Math.PI / 2 } },
];

/** Işın, merkezi c, yarı boyutları h olan kutuya maxDist içinde değiyor mu (slab yöntemi) */
export function rayHitsBox(o: readonly number[], d: readonly number[], c: readonly number[], h: readonly number[], maxDist: number): boolean {
  const len = Math.hypot(d[0], d[1], d[2]) || 1;
  let t0 = 0, t1 = maxDist;
  for (let i = 0; i < 3; i++) {
    const di = d[i] / len, lo = c[i] - h[i] - o[i], hi = c[i] + h[i] - o[i];
    if (Math.abs(di) < 1e-9) { if (lo > 0 || hi < 0) return false; continue; }
    let a = lo / di, b = hi / di;
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
    if (t0 > t1) return false;
  }
  return true;
}
