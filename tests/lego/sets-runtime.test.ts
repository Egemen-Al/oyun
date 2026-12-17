import { describe, it, expect } from 'vitest';
import { bagOf, bagParts, setPlacements, plotOrigin, finishedEntries, type SetData } from '../../src/lego/sets';
import { BUILD_AREA } from '../../src/world/edits';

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
  it('kaçıncı parçada hangi torba açık', () => {
    expect(bagOf(S, 0)).toBe(0);
    expect(bagOf(S, 2)).toBe(0);
    expect(bagOf(S, 3)).toBe(1);
    expect(bagOf(S, 5)).toBe(-1); // bitti
  });
  it('torbadaki parçalar renk renk sayılır, takılanlar düşülür', () => {
    expect(bagParts(S, 0, 0)).toEqual([
      { part: '3001', color: 4, left: 2, total: 2 },
      { part: '3005', color: 15, left: 1, total: 1 },
    ]);
    expect(bagParts(S, 0, 2)).toEqual([
      { part: '3001', color: 4, left: 0, total: 2 },
      { part: '3005', color: 15, left: 1, total: 1 },
    ]);
  });
  it('takılanlar dolu, sıradaki torba hayalet', () => {
    const o = { x: 10, y: 0, z: 20 };
    const p = setPlacements(S, 2, o);
    expect(p.filter((q) => !q.ghost).length).toBe(2);
    expect(p.filter((q) => q.ghost).length).toBe(1); // torba 1'in kalanı
    expect(p[0]).toMatchObject({ part: '3001', color: 4, x: 10, y: 0, z: 20 });
    expect(p[0].m).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]);
  });
  it('arsalar yapım alanının içinde ve birbirinden ayrı', () => {
    const a = plotOrigin(0), b = plotOrigin(1);
    for (const p of [a, b]) {
      expect(p.x).toBeGreaterThan(BUILD_AREA.x0);
      expect(p.x).toBeLessThan(BUILD_AREA.x1);
      expect(p.z).toBeGreaterThan(BUILD_AREA.z0);
      expect(p.z).toBeLessThan(BUILD_AREA.z1);
    }
    expect(Math.abs(a.x - b.x)).toBeGreaterThan(15);
  });
  it('birleştirme: bitenler bitiş sırasıyla, herkesinki tek sırada', () => {
    const e = finishedEntries([
      { id: 'a', num: '1-1', placed: 5, doneAt: 200, bitenler: [{ num: '3-1', at: 50 }] },
      { id: 'b', num: '2-1', placed: 3, doneAt: 0 },
      { id: 'c', num: '3-1', placed: 9, doneAt: 100 },
    ]);
    expect(e.map((x) => x.key)).toEqual(['a#0', 'c#now', 'a#now']);
    expect(e.map((x) => x.num)).toEqual(['3-1', '3-1', '1-1']);
  });
});
