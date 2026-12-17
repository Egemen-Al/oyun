import { describe, it, expect } from 'vitest';
import { loadSettings, saveSettings } from '../../src/ui/settings';

class Mem implements Storage {
  m = new Map<string, string>();
  get length() { return this.m.size; }
  clear() { this.m.clear(); }
  getItem(k: string) { return this.m.get(k) ?? null; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  removeItem(k: string) { this.m.delete(k); }
  setItem(k: string, v: string) { this.m.set(k, v); }
}

describe('ayarlar', () => {
  it('varsayılanlar', () => {
    expect(loadSettings(new Mem())).toEqual({ day: 'otomatik', snow: 'hafif', quality: 'otomatik', showFps: false, sensitivity: 1, fov: 75 });
  });
  it('ayarlar kalıcı', () => {
    const s = new Mem();
    saveSettings(s, { day: 'gece', snow: 'yoğun', quality: 'düşük', showFps: true, sensitivity: 1.6, fov: 90 });
    expect(loadSettings(s)).toEqual({ day: 'gece', snow: 'yoğun', quality: 'düşük', showFps: true, sensitivity: 1.6, fov: 90 });
  });
  it('bozuk JSON → varsayılanlar', () => {
    const s = new Mem();
    s.setItem('kis-ayarlar', '{bozuk');
    expect(loadSettings(s).day).toBe('otomatik');
    s.setItem('kis-ayarlar', JSON.stringify({ day: 'öğle', snow: 'yoğun' }));
    expect(loadSettings(s)).toEqual({ day: 'otomatik', snow: 'yoğun', quality: 'otomatik', showFps: false, sensitivity: 1, fov: 75 });
    s.setItem('kis-ayarlar', JSON.stringify({ sensitivity: 50, fov: 'x' }));
    expect(loadSettings(s)).toMatchObject({ sensitivity: 3, fov: 75 });
  });
});
