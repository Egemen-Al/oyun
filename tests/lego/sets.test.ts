import { describe, it, expect } from 'vitest';
// @ts-expect-error düz JS araç modülü
import { parseMpd, expandModel, splitBags, partKey } from '../../tools/lego/sets.mjs';

const MPD = `0 FILE main.ldr
0 Name: main.ldr
1 4 0 0 0 1 0 0 0 1 0 0 0 1 Sub.ldr
0 STEP
1 15 0 -24 0 1 0 0 0 1 0 0 0 1 3001.dat
0 STEP
1 2 100 0 0 0 0 1 0 1 0 -1 0 0 Sub.ldr
0 NOFILE
0 FILE sub.ldr
1 16 10 0 0 1 0 0 0 1 0 0 0 1 3005.dat
0 STEP
1 16 20 0 0 1 0 0 0 1 0 0 0 1 x-sticker.dat
0 FILE x-sticker.dat
3 16 0 0 0 1 0 0 0 0 1
`;

describe('set okuyucu', () => {
  const mpd = parseMpd(MPD);
  const items = expandModel(mpd);
  it('alt modelleri açar, renk 16 üstten gelir, sıra yapım sırasıdır', () => {
    expect(items.map((i: { file: string; color: number }) => i.file + ':' + i.color)).toEqual([
      '3005.dat:4', 'x-sticker.dat:4', '3001.dat:15', '3005.dat:2', 'x-sticker.dat:2',
    ]);
  });
  it('adımlar artar', () => {
    const steps = items.map((i: { step: number }) => i.step);
    for (let k = 1; k < steps.length; k++) expect(steps[k]).toBeGreaterThanOrEqual(steps[k - 1]);
    expect(steps[2]).toBeGreaterThan(steps[0]);
  });
  it('konumlar Y yukarı çevrilir ve alt modelin dönüşü uygulanır', () => {
    const t = (i: number) => items[i].m.slice(9);
    expect(t(2)).toEqual([0, 24, -0]); // LDraw -24 (yukarı) → +24
    // ikinci alt model 90° döndürülmüş ve x=100'e konmuş: 3005 yerel x=10 → dünya z yönüne
    const p = t(3);
    expect(p[0]).toBeCloseTo(100, 6);
    expect(Math.abs(p[2])).toBeCloseTo(10, 6);
  });
  it('gömülü parçalar sete özel ad alır', () => {
    const emb = new Map([['x-sticker.dat', '']]);
    expect(partKey('40776-1', 'x-sticker.dat', emb)).toBe('40776-1_x-sticker');
    expect(partKey('40776-1', '3001.dat', emb)).toBe('3001');
  });
  it('torbalar adım sınırında bölünür, hepsini kapsar', () => {
    const many = Array.from({ length: 130 }, (_, i) => ({ step: Math.floor(i / 7) }));
    const bags = splitBags(many, 40);
    expect(bags[0].from).toBe(0);
    expect(bags[bags.length - 1].to).toBe(130);
    for (let i = 1; i < bags.length; i++) {
      expect(bags[i].from).toBe(bags[i - 1].to);
      expect(many[bags[i].from].step).not.toBe(many[bags[i].from - 1].step);
    }
    expect(bags.length).toBeGreaterThanOrEqual(3);
  });
});
