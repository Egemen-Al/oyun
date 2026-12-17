import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolveBlock, blockState } from '../../src/world/blocks';

const region = JSON.parse(readFileSync('public/world/region.json', 'utf8')) as { palette: string[] };

describe('blok kayıtları', () => {
  it('bilinmeyen blok eksik dokuya düşer', () => {
    const b = resolveBlock('minecraft:yok_boyle');
    expect(b.shape).toBe('cube');
    expect(b.tex.side).toBe('eksik');
  });

  it('kar katmanı yüksekliği', () => {
    expect(blockState('minecraft:snow_layer|height=3').height).toBe('3');
  });

  it('paletteki her blok kayıtlı', () => {
    const missing = region.palette.filter((e) => resolveBlock(e).tex.side === 'eksik');
    expect(missing).toEqual([]);
  });

  it('hava çizilmez', () => {
    expect(resolveBlock('minecraft:air').shape).toBe('none');
  });

  it('kar Egemen dokusunu kullanır', () => {
    expect(resolveBlock('minecraft:snow').tex.top.startsWith('e/')).toBe(true);
    expect(resolveBlock('minecraft:spruce_leaves').tex.side.startsWith('e/')).toBe(true);
  });

  it('şekiller', () => {
    expect(resolveBlock('minecraft:andesite_slab|minecraft:vertical_half=bottom').shape).toBe('slab');
    expect(resolveBlock('minecraft:andesite_double_slab').shape).toBe('cube');
    expect(resolveBlock('minecraft:spruce_stairs|upside_down_bit=0,weirdo_direction=1').shape).toBe('stairs');
    expect(resolveBlock('minecraft:poppy').shape).toBe('cross');
    expect(resolveBlock('minecraft:snow_layer|height=0').shape).toBe('layer');
    expect(resolveBlock('minecraft:glass').transparent).toBe(true);
    expect(resolveBlock('minecraft:lantern').light).toBeGreaterThan(0);
  });
});
