import { describe, it, expect } from 'vitest';
import { loginOf, emailOf } from '../../src/net/login';

describe('loginOf', () => {
  it('Türkçe harfleri sadeleştirir, boşluk ve işaretleri atar', () => {
    expect(loginOf('Şükrü Öğe')).toBe('sukruoge');
    expect(loginOf('  EGEMEN ')).toBe('egemen');
    expect(loginOf('İpek Çağ')).toBe('ipekcag');
    expect(loginOf('Işıl')).toBe('isil');
    expect(loginOf('!!')).toBe('');
  });
  it('e-posta üretir', () => expect(emailOf('egemen')).toBe('egemen@oyuncu.oyun.local'));
});
