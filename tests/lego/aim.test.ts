import { describe, it, expect } from 'vitest';
import { rayBox, castRay, snapStud } from '../../src/lego/aim';

describe('nişan', () => {
  it('ışın kutuya girdiği yüzü ve uzaklığı bulur', () => {
    const h = rayBox([0, 0.5, 0.5], [1, 0, 0], [2, 0, 0, 3, 1, 1])!;
    expect(h.t).toBeCloseTo(2, 6);
    expect(h.n).toEqual([-1, 0, 0]);
    expect(rayBox([0, 5, 0.5], [1, 0, 0], [2, 0, 0, 3, 1, 1])).toBeNull();
  });
  it('en yakın bloğu ya da parçayı seçer', () => {
    const world = (x: number, y: number, z: number) => (x === 5 && y === 0 && z === 0 ? [[0, 0, 0, 1, 1, 1] as [number, number, number, number, number, number]] : []);
    const lego = [[3, 0, 0, 3.5, 0.3, 1] as [number, number, number, number, number, number]];
    const h = castRay([0, 0.1, 0.5], [1, 0, 0], 8, world, lego)!;
    expect(h.lego).toBe(0);
    expect(h.point[0]).toBeCloseTo(3, 6);
    const h2 = castRay([0, 0.6, 0.5], [1, 0, 0], 8, world, lego)!;
    expect(h2.lego).toBe(-1);
    expect(h2.box).toEqual([5, 0, 0, 6, 1, 1]);
  });
  it('menzil dışını görmez', () => {
    const world = () => [];
    expect(castRay([0, 1, 0], [1, 0, 0], 8, world, [])).toBeNull();
  });
  it('yatay konum yarım tıkırtılık ızgaraya oturur', () => {
    expect(snapStud(1.13)).toBeCloseTo(1.125, 6);
    expect(snapStud(-0.3)).toBeCloseTo(-0.25, 6);
  });
});
