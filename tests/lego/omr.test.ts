import { describe, it, expect } from 'vitest';
// @ts-expect-error: araç dosyası düz JS
import { parseListPage, search } from '../../tools/lego/omr.mjs';

const cell = (id: number, col: string, v: string) =>
  `<td wire:key="x.table.record.${id}.column.${col}" class="c"><a href="https://library.ldraw.org/omr/sets/${id}" class="fi-ta-col"\n>\n  ${v}  \n</a></td>`;

describe('OMR set arama aracı', () => {
  it('liste sayfasındaki satırları okur', () => {
    const html = cell(7, 'image', '<img>') + cell(7, 'number', '6374-1') + cell(7, 'name', 'Holiday Home &amp; Car') + cell(7, 'theme.name', 'Town') + cell(7, 'year', '1983')
      + cell(9, 'number', '40776-1') + cell(9, 'name', 'Hot Chocolate Stand');
    expect(parseListPage(html)).toEqual([
      { id: 7, num: '6374-1', name: 'Holiday Home & Car', theme: 'Town', year: 1983 },
      { id: 9, num: '40776-1', name: 'Hot Chocolate Stand', theme: '', year: 0 },
    ]);
  });
  it('bütün kelimeler ad, tema, numara ya da yılda geçmeli; büyük küçük harf fark etmez', () => {
    const list = [
      { id: 1, num: '6374-1', name: 'Holiday Home', theme: 'Town', year: 1983 },
      { id: 2, num: '40776-1', name: 'Hot Chocolate Stand', theme: 'Seasonal > Christmas', year: 2025 },
    ];
    expect(search(list, ['christmas']).map((r: { num: string }) => r.num)).toEqual(['40776-1']);
    expect(search(list, ['HOLIDAY', '1983']).map((r: { num: string }) => r.num)).toEqual(['6374-1']);
    expect(search(list, ['holiday', 'christmas'])).toEqual([]);
  });
});
