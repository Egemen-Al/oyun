import { describe, it, expect } from 'vitest';
import { searchSets, norm, type KatalogSatir } from '../../src/lego/setSearch';

const L: KatalogSatir[] = [
  ['6374-1', 'Holiday Home', 'Town', 1983],
  ['40776-1', 'Hot Chocolate Stand', 'Seasonal > Christmas', 2025],
  ['10267-1', 'Gingerbread House', 'Creator Expert', 2019],
  ['4533-1', 'Christmas Train Snowplough', 'Train', 2003],
];

describe('mağazada set arama', () => {
  it('set numarasıyla bulur, numara başı eşleşmesi öne gelir', () => {
    expect(searchSets(L, '4077').map((r) => r[0])).toEqual(['40776-1']);
    expect(searchSets(L, '10267-1')[0][0]).toBe('10267-1');
  });
  it('adla ve Türkçe kelimelerle bulur', () => {
    expect(searchSets(L, 'gingerbread').map((r) => r[0])).toEqual(['10267-1']);
    expect(searchSets(L, 'noel').map((r) => r[0]).sort()).toEqual(['40776-1', '4533-1', '6374-1']);
    expect(searchSets(L, 'Noel tren').map((r) => r[0])).toEqual(['4533-1']);
    expect(searchSets(L, 'ev').map((r) => r[0]).sort()).toEqual(['10267-1', '6374-1']);
  });
  it('boş arama sonuç vermez; Türkçe harfler sadeleşir', () => {
    expect(searchSets(L, '  ')).toEqual([]);
    expect(norm('Yılbaşı Ağacı')).toBe('yilbasi agaci');
  });
});
