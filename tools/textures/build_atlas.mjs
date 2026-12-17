// Egemen'in ve Claude'un dokularını tek atlas'ta toplar: public/textures/atlas.png + atlas.json
import { PNG } from 'pngjs';
import fs from 'node:fs';
import path from 'node:path';

const TILE = 16, PAD = 2, CELL = TILE + PAD * 2, COLS = 20;

function walk(d) { return fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.png') ? [path.join(d, e.name)] : []) : []; }

const tiles = [];
for (const f of walk('public/textures/egemen')) {
  const png = PNG.sync.read(fs.readFileSync(f));
  if (png.width !== 16 || png.height !== 16) continue;
  tiles.push(['e/' + path.relative('public/textures/egemen', f).replace(/\\/g, '/').replace(/\.png$/, ''), png]);
}
for (const f of walk('public/textures/claude')) tiles.push(['c/' + path.basename(f, '.png'), PNG.sync.read(fs.readFileSync(f))]);
const eksik = new PNG({ width: 16, height: 16 });
for (let i = 0; i < 256; i++) { const on = ((i % 16) < 8) !== ((i >> 4) < 8); eksik.data.set(on ? [255, 0, 255, 255] : [0, 0, 0, 255], i * 4); }
tiles.push(['eksik', eksik]);
tiles.sort((a, b) => a[0].localeCompare(b[0]));

const rows = Math.ceil(tiles.length / COLS);
const W = COLS * CELL, H = rows * CELL;
const out = new PNG({ width: W, height: H });
const map = {};
tiles.forEach(([name, png], i) => {
  const cx = (i % COLS) * CELL, cy = Math.floor(i / COLS) * CELL;
  for (let y = -PAD; y < TILE + PAD; y++) for (let x = -PAD; x < TILE + PAD; x++) {
    const sx = Math.min(TILE - 1, Math.max(0, x)), sy = Math.min(TILE - 1, Math.max(0, y));
    const si = (sy * TILE + sx) * 4, di = ((cy + PAD + y) * W + cx + PAD + x) * 4;
    for (let k = 0; k < 4; k++) out.data[di + k] = png.data[si + k];
  }
  map[name] = [(cx + PAD) / W, (cy + PAD) / H, (cx + PAD + TILE) / W, (cy + PAD + TILE) / H];
});
fs.writeFileSync('public/textures/atlas.png', PNG.sync.write(out));
fs.writeFileSync('public/textures/atlas.json', JSON.stringify({ tile: TILE, pad: PAD, cols: COLS, width: W, height: H, tiles: map }));
console.log('atlas:', tiles.length, 'doku,', W + 'x' + H);
