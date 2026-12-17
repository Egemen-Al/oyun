import { describe, it, expect } from 'vitest';
import { rayHitsBox, PORTALS } from '../../src/ui/portalMath';

describe('ışınlanma yazısı', () => {
  const box = { c: [0, 2, 0], h: [1.5, 0.4, 0.1] } as const;
  it('bakınca isabet eder, ıskalayınca etmez, uzaktan etmez', () => {
    expect(rayHitsBox([0, 2, 5], [0, 0, -1], box.c, box.h, 8)).toBe(true);
    expect(rayHitsBox([0, 2, 5], [1, 0, -1], box.c, box.h, 8)).toBe(false);
    expect(rayHitsBox([0, 2, 20], [0, 0, -1], box.c, box.h, 8)).toBe(false);
    expect(rayHitsBox([0, 2, 5], [0, 0, 1], box.c, box.h, 8)).toBe(false);
  });
  it('ağacın yanındaki yazı LEGO kapısının önüne, doğuya dönük ışınlar', () => {
    const p = PORTALS[0];
    expect(Math.floor(p.at[0])).toBe(-366);
    expect(Math.floor(p.at[2])).toBe(-152);
    expect(p.to).toEqual({ x: -169.5, y: 0, z: -149.5, yaw: -Math.PI / 2 });
  });
});
