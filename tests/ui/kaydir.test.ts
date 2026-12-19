import { describe, it, expect } from 'vitest';
import { kaydirmaKarari } from '../../src/ui/kaydir';

describe('şarkı satırını kaydırma', () => {
  it('yeterince sağa kaydırınca sıraya ekler', () => {
    expect(kaydirmaKarari(90, 300)).toBe('sag');
  });
  it('az kaydırınca bir şey yapmaz', () => {
    expect(kaydirmaKarari(40, 300)).toBeNull();
  });
  it('sola kaydırınca öbür işlem', () => {
    expect(kaydirmaKarari(-95, 300)).toBe('sol');
  });
  it('dar satırda eşik genişliğin üçte biri kadar', () => {
    expect(kaydirmaKarari(70, 180)).toBe('sag');
    expect(kaydirmaKarari(55, 180)).toBeNull();
  });
});
