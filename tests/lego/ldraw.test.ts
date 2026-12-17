import { describe, it, expect } from 'vitest';
// @ts-expect-error düz JS araç modülü
import { flatten, smooth } from '../../tools/lego/ldraw.mjs';

const files: Record<string, string> = {
  'quad.dat': '0 BFC CERTIFY CCW\n4 16 0 0 0 1 0 0 1 0 1 0 0 1\n',
  'top.dat': '0 BFC CERTIFY CCW\n1 4 0 0 0 1 0 0 0 1 0 0 0 1 quad.dat\n0 BFC INVERTNEXT\n1 16 0 0 0 1 0 0 0 1 0 0 0 1 quad.dat\n1 16 0 0 0 -1 0 0 0 1 0 0 0 1 quad.dat\n',
  'cw.dat': '0 BFC CERTIFY CW\n3 16 0 0 0 1 0 0 0 0 1\n',
  'p/cyl.dat': '0 BFC CERTIFY CCW\n3 16 0 0 0 1 0 0 0 0 1\n',
  'p/48/cyl.dat': '0 BFC CERTIFY CCW\n3 16 0 0 0 1 0 0 0 0 1\n3 16 0 0 0 0 0 1 -1 0 0\n',
  'usescyl.dat': '0 BFC CERTIFY CCW\n1 16 0 0 0 1 0 0 0 1 0 0 0 1 cyl.dat\n',
};
const resolve = (n: string, hires: boolean) => {
  const k = n.toLowerCase().replace(/\\/g, '/');
  if (hires && files['p/48/' + k]) return files['p/48/' + k];
  return files[k] ?? files['p/' + k] ?? null;
};
// LDraw'da -Y yukarı; çıktı Y yukarı (y ve z ters çevrilir). Normalin yönü üçgen sırasından bulunur.
const normalOf = (t: number[]) => {
  const [ax, ay, az, bx, by, bz, cx, cy, cz] = t;
  const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
  return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
};

describe('LDraw okuyucu', () => {
  it('dörtgeni iki üçgene böler, renk 16 üst rengi alır', () => {
    const r = flatten('top.dat', resolve, { hires: false });
    expect(r.tris.length / 9).toBe(6);
    expect(r.colors.slice(0, 2)).toEqual([4, 4]);
    expect(r.colors.slice(2)).toEqual([16, 16, 16, 16]);
  });
  it('INVERTNEXT ve aynalı matris yüzü ters çevirir', () => {
    const r = flatten('top.dat', resolve, { hires: false });
    const n0 = normalOf(r.tris.slice(0, 9));
    const n1 = normalOf(r.tris.slice(18, 27)); // ters çevrilmiş
    const n2 = normalOf(r.tris.slice(36, 45)); // aynalanmış: tekrar ters → x aynası, yön korunur
    expect(Math.sign(n0[1])).toBe(-Math.sign(n1[1]));
    expect(Math.sign(n2[1])).toBe(Math.sign(n0[1]));
  });
  it('CW dosyada sıra ters okunur', () => {
    const a = flatten('cw.dat', resolve, { hires: false }), b = flatten('p/cyl.dat', resolve, { hires: false });
    expect(Math.sign(normalOf(a.tris)[1])).toBe(-Math.sign(normalOf(b.tris)[1]));
  });
  it('yüksek çözünürlükte p/48 ilkelleri kullanılır', () => {
    expect(flatten('usescyl.dat', resolve, { hires: true }).tris.length / 9).toBe(2);
    expect(flatten('usescyl.dat', resolve, { hires: false }).tris.length / 9).toBe(1);
  });
  it('küpün köşeleri keskin kalır, ince silindir yumuşar', () => {
    const cube: number[] = [];
    const f = (a: number[], b: number[], c: number[], d: number[]) => cube.push(...a, ...b, ...c, ...a, ...c, ...d);
    f([0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]); f([1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]);
    f([1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]); f([0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]);
    f([0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]); f([0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]);
    const m = smooth(cube, new Array(12).fill(16), 35);
    expect(m.pos.length / 3).toBe(24);
    const cyl: number[] = [], N = 48;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2, b = ((i + 1) / N) * Math.PI * 2;
      const p = (t: number, y: number) => [Math.cos(t), y, Math.sin(t)];
      cyl.push(...p(a, 0), ...p(b, 1), ...p(b, 0), ...p(a, 0), ...p(a, 1), ...p(b, 1));
    }
    const s = smooth(cyl, new Array(N * 2).fill(16), 35);
    expect(s.pos.length / 3).toBe(N * 2);
    // yan normal yatay ve dışa doğru
    expect(Math.abs(s.nrm[1])).toBeLessThan(0.01);
  });
});
