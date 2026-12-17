import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { showcase, WINTER_COLORS } from '../../src/lego/showcase';
import { LDU } from '../../src/lego/partData';
import { BUILD_AREA, GATE } from '../../src/world/edits';

const parts = JSON.parse(readFileSync('public/lego/parts.json', 'utf8'));

describe('vitrin', () => {
  const list = showcase(parts);
  const rect = (p: (typeof list)[number]) => {
    const b = parts[p.part].box;
    return { x0: p.x + b[0] * LDU, x1: p.x + b[3] * LDU, z0: p.z + b[2] * LDU, z1: p.z + b[5] * LDU };
  };
  it('her parçayı kış renklerinin hepsinde gösterir', () => {
    expect(list.length).toBe(Object.keys(parts).filter((k) => parts[k].basic).length * WINTER_COLORS.length);
  });
  it('parçalar üst üste binmez ve yapım alanının içinde, kapı yolunu kapatmaz', () => {
    const rs = list.map(rect);
    for (const r of rs) {
      expect(r.x0).toBeGreaterThan(BUILD_AREA.x0);
      expect(r.x1).toBeLessThan(BUILD_AREA.x1);
      expect(r.z0).toBeGreaterThan(GATE.z1 + 2);
      expect(r.z1).toBeLessThan(BUILD_AREA.z1);
    }
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i], b = rs[j];
      const overlap = a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;
      expect(overlap).toBe(false);
    }
  });
});
