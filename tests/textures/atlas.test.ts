import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { texturesUsed } from '../../src/world/blocks';

const region = JSON.parse(readFileSync('public/world/region.json', 'utf8')) as { palette: string[] };
const atlas = JSON.parse(readFileSync('public/textures/atlas.json', 'utf8')) as { tiles: Record<string, number[]> };
const approvals = JSON.parse(readFileSync('public/textures/approvals.json', 'utf8')) as Record<string, { by: string; approved: boolean }>;

describe('doku atlası', () => {
  it('atlas her dokuyu içerir', () => {
    const missing = [...texturesUsed(region.palette)].filter((t) => !(t in atlas.tiles));
    expect(missing).toEqual([]);
  });

  it('onay listesi tam', () => {
    const claude = Object.keys(atlas.tiles).filter((t) => t.startsWith('c/'));
    expect(claude.length).toBeGreaterThan(0);
    expect(claude.filter((t) => !(t in approvals))).toEqual([]);
  });
});
