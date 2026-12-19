import { describe, it, expect } from 'vitest';
import { pingSinifi, pingYazi, sirala } from '../../src/ui/oyuncuListesi';

describe('Tab oyuncu listesi', () => {
  it('ping rengi: iyi, orta, kötü', () => {
    expect(pingSinifi(45)).toBe('iyi');
    expect(pingSinifi(120)).toBe('orta');
    expect(pingSinifi(300)).toBe('kotu');
    expect(pingSinifi(null)).toBe('yok');
  });
  it('ping yazısı', () => {
    expect(pingYazi(44.6)).toBe('45 ms');
    expect(pingYazi(null)).toBe('…');
  });
  it('önce ben, sonra ada göre', () => {
    const l = sirala([{ id: 'b', ad: 'Tinay', ben: false }, { id: 'a', ad: 'Ali', ben: false }, { id: 'e', ad: 'Egemen', ben: true }]);
    expect(l.map((x) => x.ad)).toEqual(['Egemen', 'Ali', 'Tinay']);
  });
});
