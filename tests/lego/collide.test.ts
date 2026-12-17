import { describe, it, expect } from 'vitest';
import { CellBoxes, placementBox } from '../../src/lego/collide';
import { moveAABB } from '../../src/player/collision';

describe('LEGO çarpışması', () => {
  it('kutu, değdiği her hücreye o hücreye göre kırpılarak yazılır', () => {
    const c = new CellBoxes();
    c.add([0.5, 0, 0.25, 1.5, 0.3, 0.75]);
    expect(c.at(0, 0, 0)).toEqual([[0.5, 0, 0.25, 1, 0.3, 0.75]]);
    expect(c.at(1, 0, 0)).toEqual([[0, 0, 0.25, 0.5, 0.3, 0.75]]);
    expect(c.at(2, 0, 0)).toEqual([]);
  });
  it('90 derece dönen parçanın kutusu da döner', () => {
    const box = [-40, -24, -20, 40, 4, 20]; // 2x4 tuğla, LDU
    const a = placementBox(box, 0.0125, { x: 10, y: 0, z: 10, rotY: 0 });
    const b = placementBox(box, 0.0125, { x: 10, y: 0, z: 10, rotY: Math.PI / 2 });
    expect(a[3] - a[0]).toBeCloseTo(1, 5);
    expect(b[3] - b[0]).toBeCloseTo(0.5, 5);
    expect(a[1]).toBeCloseTo(0, 5); // alt yere değer
    expect(a[4]).toBeCloseTo(0.35, 5);
  });
  it('oyuncu tuğlanın içinden geçemez ama üstüne çıkabilir', () => {
    const c = new CellBoxes();
    c.add([2, 0, -1, 3, 1.2, 1]); // yüksek duvar
    const floor = (x: number, y: number, z: number) => (y === -1 ? [[0, 0, 0, 1, 1, 1] as [number, number, number, number, number, number]] : c.at(x, y, z));
    const r = moveAABB({ x: 0.5, y: 0, z: 0.5 }, { x: 0.6, y: 1.8, z: 0.6 }, { x: 3, y: 0, z: 0 }, floor, true);
    expect(r.pos.x).toBeLessThan(2);
    const low = new CellBoxes();
    low.add([2, 0, -1, 3, 0.35, 1]);
    const f2 = (x: number, y: number, z: number) => (y === -1 ? [[0, 0, 0, 1, 1, 1] as [number, number, number, number, number, number]] : low.at(x, y, z));
    const r2 = moveAABB({ x: 0.5, y: 0, z: 0.5 }, { x: 0.6, y: 1.8, z: 0.6 }, { x: 2, y: 0, z: 0 }, f2, true);
    expect(r2.pos.x).toBeCloseTo(2.5, 5);
    expect(r2.pos.y).toBeCloseTo(0.35, 5);
  });
});

import { matrixBox } from '../../src/lego/collide';
describe('set parçası kutusu', () => {
  it('dönüş matrisiyle kutu döner ve ölçeklenir', () => {
    const box = [-40, -24, -20, 40, 4, 20];
    // y ekseni etrafında 90°: x' = z, z' = -x ; öteleme (0, 24, 0) LDU
    const m = [0, 0, 1, 0, 1, 0, -1, 0, 0, 0, 24, 0];
    const b = matrixBox(box, m, 0.0125, { x: 10, y: 0, z: 5 });
    expect(b[3] - b[0]).toBeCloseTo(0.5, 5);
    expect(b[5] - b[2]).toBeCloseTo(1, 5);
    expect(b[1]).toBeCloseTo(0, 5);
    expect(b[0]).toBeCloseTo(10 - 0.25, 5);
  });
});
