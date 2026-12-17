import { describe, it, expect } from 'vitest';
import { istanbulHour, sunFactor } from '../../src/env/sky';

describe('gökyüzü saati', () => {
  it('İstanbul saatine göre gün', () => {
    expect(istanbulHour(new Date('2026-12-17T09:00:00Z'))).toBeCloseTo(12, 5);
    expect(sunFactor('otomatik', new Date('2026-12-17T09:00:00Z'))).toBe(1);
    expect(sunFactor('otomatik', new Date('2026-12-17T20:00:00Z'))).toBe(0);
  });
  it('geçiş saatinde arada', () => {
    const f = sunFactor('otomatik', new Date('2026-12-17T04:30:00Z')); // 07:30
    expect(f).toBeGreaterThan(0);
    expect(f).toBeLessThan(1);
  });
  it('elle mod', () => {
    const d = new Date('2026-12-17T20:00:00Z');
    expect(sunFactor('gece', d)).toBe(0);
    expect(sunFactor('gündüz', d)).toBe(1);
  });
});
