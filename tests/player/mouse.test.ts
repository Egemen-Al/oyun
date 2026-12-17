import { describe, it, expect } from 'vitest';
import { MouseFilter, DoubleTap } from '../../src/player/mouse';

describe('fare süzgeci', () => {
  it('normal hareketleri geçirir, ani sıçramayı atar', () => {
    const f = new MouseFilter();
    for (let i = 0; i < 20; i++) expect(f.accept(8, -3)).toBe(true);
    expect(f.accept(900, 400)).toBe(false);
    expect(f.accept(9, -2)).toBe(true);
  });
  it('hızlı ama tutarlı dönüşü atmaz', () => {
    const f = new MouseFilter();
    let ok = 0;
    for (let i = 0; i < 30; i++) if (f.accept(60 + i * 4, 0)) ok++;
    expect(ok).toBe(30);
  });
});

describe('çift basış', () => {
  it('0.3 sn içinde ikinci basış', () => {
    const d = new DoubleTap(300);
    expect(d.press(1000)).toBe(false);
    expect(d.press(1200)).toBe(true);
    expect(d.press(2000)).toBe(false);
    expect(d.press(2500)).toBe(false);
  });
});
