import { describe, it, expect } from 'vitest';
import {
  openBag, bagParts, solidPlacements, itemMatrix, itemBox, originFor, targetFor, finishedEntries, type SetData,
} from '../../src/lego/sets';

// 3001: 2x4 tuğla, kutu LDU [-40,-24,-20, 40,4,20] (Y yukarı: altı -24... burada basit tutuyoruz)
const BOX = [-40, 0, -20, 40, 28, 20];
const S: SetData = {
  num: '1-1', name: 'Deneme', parts: 5,
  bags: [{ n: 1, from: 0, to: 3 }, { n: 2, from: 3, to: 5 }],
  items: [
    ['3001', 4, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
    ['3001', 4, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 80, 0, 0],
    ['3005', 15, 1, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 24, 0],
    ['3005', 15, 2, 1, 0, 0, 0, 1, 0, 0, 0, 1, 20, 24, 0],
    ['3001', 2, 2, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 48, 0],
  ],
};

describe('set yapımı', () => {
  it('açık torba: içinde takılmamış parça olan ilk torba', () => {
    expect(openBag(S, new Set())).toBe(0);
    expect(openBag(S, new Set([0, 1, 2]))).toBe(1);
    expect(openBag(S, new Set([0, 2]))).toBe(0);
    expect(openBag(S, new Set([0, 1, 2, 3, 4]))).toBe(-1);
  });
  it('torbadaki parçalar renk renk sayılır, takılanlar düşülür, sırası ilk geleninki', () => {
    expect(bagParts(S, 0, new Set([1]))).toEqual([
      { part: '3001', color: 4, left: 1, total: 2 },
      { part: '3005', color: 15, left: 1, total: 1 },
    ]);
  });
  it('seçilen parçanın gideceği yer: torbadaki ilk takılmamış eşi', () => {
    expect(targetFor(S, new Set(), '3001', 4)).toBe(0);
    expect(targetFor(S, new Set([0]), '3001', 4)).toBe(1);
    expect(targetFor(S, new Set([0, 1]), '3001', 4)).toBe(-1); // torbada kalmadı
    expect(targetFor(S, new Set([0, 1, 2]), '3001', 2)).toBe(4); // 2. torbada
    expect(targetFor(S, new Set(), '3001', 2)).toBe(-1); // torba açılmadı
  });
  it('yalnızca takılanlar çizilir', () => {
    const p = solidPlacements(S, new Set([0, 2]), { x: 10, y: 0, z: 20, r: 0 });
    expect(p.map((q) => q.part)).toEqual(['3001', '3005']);
    expect(p.every((q) => !q.ghost)).toBe(true);
  });
  it('set 90° döndürülünce parçanın yeri de döner', () => {
    const m = itemMatrix(S, 1, 1);
    expect(m.slice(9).map((v) => Math.round(v) + 0)).toEqual([0, 0, -80]); // (80,0,0) → (0,0,-80)
  });
  it('ilk parça baktığın noktaya oturur: altının ortası orada', () => {
    const o = originFor(BOX, S, 1, 0, { x: 5, y: 2, z: 7 }, 0.0125);
    const b = itemBox(BOX, S, 1, o, 0.0125);
    expect((b[0] + b[3]) / 2).toBeCloseTo(5, 6);
    expect(b[1]).toBeCloseTo(2, 6);
    expect((b[2] + b[5]) / 2).toBeCloseTo(7, 6);
  });
  it('birleştirme: bitenler bitiş sırasıyla, herkesinki tek sırada', () => {
    const e = finishedEntries([
      { id: 'a', num: '1-1', takilan: [], origin: null, doneAt: 200, bitenler: [{ num: '3-1', at: 50, origin: { x: 0, y: 0, z: 0, r: 0 } }] },
      { id: 'b', num: '2-1', takilan: [], origin: null, doneAt: 0 },
      { id: 'c', num: '3-1', takilan: [], origin: null, doneAt: 100 },
    ]);
    expect(e.map((x) => x.key)).toEqual(['a#0', 'c#now', 'a#now']);
  });
});
