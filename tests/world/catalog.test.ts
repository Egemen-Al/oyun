import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ALL_ITEMS, TABS, trName } from '../../src/world/blockCatalog';
import { resolveBlock } from '../../src/world/blocks';

const atlas = JSON.parse(readFileSync('public/textures/atlas.json', 'utf8')) as { tiles: Record<string, number[]> };

describe('yapı modu kataloğu', () => {
  it('çok sayıda blok içerir', () => {
    expect(ALL_ITEMS.length).toBeGreaterThan(350);
    expect(TABS.map((t) => t.id)).toEqual(['yapi', 'renk', 'doga', 'bitki', 'isik']);
  });
  it('her bloğun dokusu atlasta var ve eksik dokusu yok', () => {
    const bad: string[] = [];
    for (const n of ALL_ITEMS) {
      const d = resolveBlock(n);
      for (const t of [d.tex.top, d.tex.side, d.tex.bottom]) if (t === 'eksik' || !atlas.tiles[t] || d.shape === 'none') bad.push(`${n} → ${t}`);
    }
    expect(bad).toEqual([]);
  });
  it('her bloğun Türkçe adı var', () => {
    const bad = ALL_ITEMS.filter((n) => trName(n).includes('_') || trName(n) === n.replace('minecraft:', '').replace(/_/g, ' '));
    expect(bad).toEqual([]);
  });
  it('adları birleştirir', () => {
    expect(trName('minecraft:red_wool')).toBe('Kırmızı yün');
    expect(trName('minecraft:stripped_spruce_log')).toBe('Soyulmuş ladin kütük');
    expect(trName('minecraft:stone_brick_stairs')).toBe('Taş tuğla merdiven');
    expect(trName('minecraft:deepslate_diamond_ore')).toBe('Elmas madeni (derin)');
  });
});
