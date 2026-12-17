import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { decodePart, LDU } from '../../src/lego/partData';

const load = (f: string) => { const b = gunzipSync(readFileSync('public/lego/parts/' + f)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };

describe('parça verisi', () => {
  it('2x4 tuğlayı çözer: boyutlar LDraw ölçüsünde, studlar yukarıda', () => {
    const p = decodePart(load('3001.bin.gz'));
    expect(p.index.length % 3).toBe(0);
    let minY = Infinity, maxY = -Infinity, minX = Infinity, maxX = -Infinity;
    for (let i = 0; i < p.position.length; i += 3) {
      minX = Math.min(minX, p.position[i]); maxX = Math.max(maxX, p.position[i]);
      minY = Math.min(minY, p.position[i + 1]); maxY = Math.max(maxY, p.position[i + 1]);
    }
    expect(maxX - minX).toBeCloseTo(80, 0);
    expect(minY).toBeCloseTo(-24, 0); // gövde altta
    expect(maxY).toBeCloseTo(4, 0); // stud üstte
    expect(p.groups.reduce((s, g) => s + g.count, 0)).toBe(p.index.length);
    expect(p.groups.some((g) => g.color === 16)).toBe(true);
  });
  it('normaller birim uzunlukta', () => {
    const p = decodePart(load('3005.bin.gz'));
    for (let i = 0; i < p.normal.length; i += 4) {
      const l = Math.hypot(p.normal[i], p.normal[i + 1], p.normal[i + 2]) / 127;
      expect(Math.abs(l - 1)).toBeLessThan(0.03);
    }
  });
  it('bir stud aralığı 0.25 blok', () => {
    expect(20 * LDU).toBeCloseTo(0.25, 6);
  });
});
