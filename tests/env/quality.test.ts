import { describe, it, expect } from 'vitest';
import { profileFor, initialProfile, AutoQuality } from '../../src/env/quality';

describe('kalite', () => {
  it('telefon varsayılanları', () => {
    const p = initialProfile('otomatik', { touch: true, minSide: 390, dpr: 3 });
    expect(p.shadows).toBe(false);
    expect(p.post).toBe(false);
    expect(p.pixelRatio).toBeLessThanOrEqual(1.5);
  });
  it('masaüstü varsayılanı', () => {
    expect(initialProfile('otomatik', { touch: false, minSide: 1080, dpr: 1 })).toEqual(profileFor('orta'));
  });
  it('elle seçilen profil', () => {
    expect(initialProfile('yüksek', { touch: true, minSide: 390, dpr: 3 }).pixelRatio).toBe(2);
    expect(profileFor('düşük')).toEqual({ pixelRatio: 1, viewChunks: 6, shadows: false, shadowMapSize: 0, post: false, snowBudget: 1500, standardMaterial: false });
  });
  it('yavaş karelerde düşer', () => {
    const start = profileFor('orta');
    const a = new AutoQuality(start);
    let changed = null;
    for (let t = 0; t < 2000 && !changed; t += 40) changed = a.sample(40);
    expect(changed).not.toBeNull();
    expect(changed!.pixelRatio).toBeLessThan(start.pixelRatio);
  });
  it('hızlı karelerde 10 sn sonra yükselir, yüksek profilin üstüne çıkmaz', () => {
    const a = new AutoQuality(profileFor('düşük'));
    let changed = null;
    for (let t = 0; t < 9000; t += 10) { const c = a.sample(10); if (c) changed = c; }
    expect(changed).toBeNull();
    for (let t = 0; t < 2000; t += 10) { const c = a.sample(10); if (c) changed = c; }
    expect(changed).not.toBeNull();
    let p = changed!;
    for (let t = 0; t < 600000; t += 10) { const c = a.sample(10); if (c) p = c; }
    const hi = profileFor('yüksek');
    expect(p.pixelRatio).toBeLessThanOrEqual(hi.pixelRatio);
    expect(p.viewChunks).toBeLessThanOrEqual(hi.viewChunks);
  });
});
