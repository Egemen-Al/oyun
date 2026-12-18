import { describe, it, expect } from 'vitest';
import { istanbulHour, modeHour, sunFactor, sunDirection, moonDirection } from '../../src/env/sky';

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
  it('gün doğumu ve batımı: gece saatinde de güneş ufukta, ışık yarı yarıya', () => {
    const d = new Date('2026-12-17T20:00:00Z'); // 23:00
    for (const m of ['gündoğumu', 'günbatımı'] as const) {
      const f = sunFactor(m, d);
      expect(f).toBeGreaterThan(0.3);
      expect(f).toBeLessThan(0.7);
      expect(Math.abs(sunDirection(modeHour(m, d))[1])).toBeLessThan(0.1);
    }
    expect(sunDirection(modeHour('gündoğumu', d))[0]).toBeGreaterThan(0); // doğuda
    expect(sunDirection(modeHour('günbatımı', d))[0]).toBeLessThan(0); // batıda
  });
});

describe('güneş ve ay', () => {
  it('güneş sabah doğuda, öğlen güneyde yüksekte, akşam batıda; gece ufkun altında', () => {
    const m = sunDirection(8), n = sunDirection(12), e = sunDirection(16), g = sunDirection(22);
    expect(m[0]).toBeGreaterThan(0.3); // doğu +x
    expect(e[0]).toBeLessThan(-0.3);
    expect(n[1]).toBeGreaterThan(m[1]);
    expect(n[2]).toBeGreaterThan(0.3); // güney +z
    expect(g[1]).toBeLessThan(0);
    expect(Math.hypot(...n)).toBeCloseTo(1, 5);
  });
  it('ay gece gökyüzünde', () => {
    expect(moonDirection(23)[1]).toBeGreaterThan(0.3);
    expect(moonDirection(12)[1]).toBeLessThan(0);
  });
});

describe('güneş yayı sürekli', () => {
  it('saat saat ilerlerken yön sıçramaz', () => {
    let prev = sunDirection(0);
    for (let h = 0.25; h <= 24; h += 0.25) {
      const d = sunDirection(h);
      expect(Math.hypot(d[0] - prev[0], d[1] - prev[1], d[2] - prev[2])).toBeLessThan(0.2);
      prev = d;
    }
  });
});
