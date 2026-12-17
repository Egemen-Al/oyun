// Egemen'in pack'inde olmayan bloklar için 16x16 dokular çizer.
// Tarz rehberi: Egemen'in pack'i — yumuşak pastel tonlar, düşük kontrast, kardaki gibi hafif çapraz parlama.
// Belirlenimli: her doku adından türetilen sabit tohum. Çıktı: public/textures/claude/<ad>.png + approvals.json
import { PNG } from 'pngjs';
import fs from 'node:fs';
import path from 'node:path';

const OUT = 'public/textures/claude';
const N = 16;

// ---------- yardımcılar ----------
function hash(s) { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { let a = seed; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const shade = (c, f) => c.map((v) => Math.max(0, Math.min(255, Math.round(f >= 0 ? v + (255 - v) * f : v * (1 + f)))));
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

class Tex {
  constructor(name) { this.name = name; this.px = new Array(N * N).fill(null).map(() => [0, 0, 0, 0]); this.r = rng(hash(name)); }
  set(x, y, c, a = 255) { if (x < 0 || y < 0 || x >= N || y >= N) return; this.px[y * N + x] = [c[0], c[1], c[2], a]; }
  get(x, y) { return this.px[y * N + x]; }
  fill(c, a = 255) { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) this.set(x, y, c, a); return this; }
  // düşük kontrastlı gürültü (Egemen'in kar ve toprak dokularındaki gibi)
  noise(amount = 0.06) { for (const p of this.px) { if (!p[3]) continue; const f = (this.r() - 0.5) * 2 * amount; const s = shade(p, f); p[0] = s[0]; p[1] = s[1]; p[2] = s[2]; } return this; }
  // kar dokusundaki çapraz parlama
  sheen(amount = 0.07) { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const p = this.get(x, y); if (!p[3]) continue; const d = (x + y) % 11; if (d === 0 || d === 1) { const s = shade(p, amount); p[0] = s[0]; p[1] = s[1]; p[2] = s[2]; } } return this; }
  rect(x0, y0, w, h, c, a = 255) { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) this.set(x, y, c, a); return this; }
  frame(c, a = 255) { for (let i = 0; i < N; i++) { this.set(i, 0, c, a); this.set(i, N - 1, c, a); this.set(0, i, c, a); this.set(N - 1, i, c, a); } return this; }
  bevel(f = 0.12) { for (let i = 0; i < N; i++) { const t = this.get(i, 0), l = this.get(0, i), b = this.get(i, N - 1), r = this.get(N - 1, i); for (const [p, k] of [[t, f], [l, f], [b, -f], [r, -f]]) { const s = shade(p, k); p[0] = s[0]; p[1] = s[1]; p[2] = s[2]; } } return this; }
  png() { const png = new PNG({ width: N, height: N }); this.px.forEach((p, i) => { png.data[i * 4] = p[0]; png.data[i * 4 + 1] = p[1]; png.data[i * 4 + 2] = p[2]; png.data[i * 4 + 3] = p[3]; }); return PNG.sync.write(png); }
}

// ---------- aileler ----------
function flat(name, base, amt = 0.05) { return new Tex(name).fill(hex(base)).noise(amt).sheen(0.04); }

function stone(name, base, { speck = null, amt = 0.08 } = {}) {
  const t = new Tex(name).fill(hex(base)).noise(amt);
  // yumuşak lekeler
  for (let i = 0; i < 9; i++) { const x = (t.r() * N) | 0, y = (t.r() * N) | 0, c = shade(hex(base), t.r() < 0.5 ? -0.12 : 0.1); t.set(x, y, c); t.set(x + 1, y, c); }
  if (speck) for (let i = 0; i < 10; i++) t.set((t.r() * N) | 0, (t.r() * N) | 0, hex(speck));
  return t.sheen(0.04);
}

function bricks(name, base, mortar, { rows = 4, cols = 2, amt = 0.07 } = {}) {
  const t = new Tex(name).fill(hex(base)).noise(amt);
  const m = hex(mortar), h = N / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * h + h - 1;
    for (let x = 0; x < N; x++) t.set(x, y, m);
    const off = r % 2 ? N / cols / 2 : 0;
    for (let k = 0; k < cols; k++) { const x = (off + k * (N / cols)) % N; for (let yy = r * h; yy < r * h + h - 1; yy++) t.set(x, yy, m); }
    // tuğla üst kenarı hafif açık
    for (let x = 0; x < N; x++) { const p = t.get(x, r * h); if (p[0] !== m[0] || p[1] !== m[1]) { const s = shade(p, 0.08); p[0] = s[0]; p[1] = s[1]; p[2] = s[2]; } }
  }
  return t.sheen(0.03);
}

function tiles(name, base, line, size = 8) {
  const t = new Tex(name).fill(hex(base)).noise(0.06); const l = hex(line);
  for (let i = 0; i < N; i++) for (let k = size - 1; k < N; k += size) { t.set(i, k, l); t.set(k, i, l); }
  return t.sheen(0.04);
}

function planks(name, base) {
  const t = new Tex(name).fill(hex(base)).noise(0.05); const dark = shade(hex(base), -0.25);
  for (let r = 0; r < 4; r++) {
    const y = r * 4 + 3; for (let x = 0; x < N; x++) t.set(x, y, dark);
    const cut = (r * 7 + 3) % N; for (let yy = r * 4; yy < r * 4 + 3; yy++) t.set(cut, yy, dark);
    for (let i = 0; i < 3; i++) { const gx = (t.r() * N) | 0; t.set(gx, r * 4 + 1, shade(hex(base), -0.1)); t.set(gx + 1, r * 4 + 1, shade(hex(base), -0.1)); }
  }
  return t.sheen(0.03);
}

function logSide(name, base) {
  const t = new Tex(name).fill(hex(base)).noise(0.05); const dark = shade(hex(base), -0.25), light = shade(hex(base), 0.1);
  for (let x = 0; x < N; x += 3) { const off = (t.r() * 4) | 0; for (let y = 0; y < N; y++) if ((y + off) % 7 !== 0) t.set(x, y, dark); }
  for (let i = 0; i < 6; i++) t.set((t.r() * N) | 0, (t.r() * N) | 0, light);
  return t;
}

function logTop(name, bark, wood) {
  const t = new Tex(name).fill(hex(wood)).noise(0.04); const ring = shade(hex(wood), -0.15);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); if (d > 6.5) t.set(x, y, hex(bark)); else if ((Math.round(d) % 3) === 0) t.set(x, y, ring); }
  return t;
}

function wool(name, base) {
  const t = new Tex(name).fill(hex(base)).noise(0.04); const d = shade(hex(base), -0.08), l = shade(hex(base), 0.06);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if ((x + 2 * y) % 4 === 0) t.set(x, y, d); else if ((x + 2 * y) % 4 === 2) t.set(x, y, l);
  return t;
}

function concrete(name, base) { return new Tex(name).fill(hex(base)).noise(0.025).sheen(0.03); }

function terracotta(name, base) {
  const t = new Tex(name).fill(hex(base)).noise(0.05);
  for (let i = 0; i < 14; i++) { const x = (t.r() * N) | 0, y = (t.r() * N) | 0; t.set(x, y, shade(hex(base), t.r() < 0.5 ? -0.1 : 0.08)); }
  return t;
}

function glazed(name, base, accent) {
  const t = new Tex(name).fill(hex(base)).noise(0.03); const a = hex(accent), w = shade(hex(base), 0.35);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const on = (x === y) || (x + y === 7 && x > 2) || (x < 2 && y < 2) || (x === 4 && y > 3);
    const c = on ? a : (((x * 3 + y) % 9 === 0) ? w : null);
    if (!c) continue;
    t.set(x, y, c); t.set(15 - x, y, c); t.set(x, 15 - y, c); t.set(15 - x, 15 - y, c);
  }
  return t;
}

function glass(name, tint, alpha = 70) {
  const c = hex(tint); const t = new Tex(name).fill(c, alpha);
  t.frame(shade(c, -0.15), 230);
  for (let i = 0; i < 4; i++) { t.set(3 + i, 2 + i, shade(c, 0.5), 200); t.set(9 + i, 8 + i, shade(c, 0.5), 160); }
  return t;
}

function metal(name, base) { return new Tex(name).fill(hex(base)).noise(0.03).bevel(0.15).sheen(0.08); }

function lamp(name, base, glow) {
  const t = new Tex(name).fill(hex(base)).noise(0.04);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const d = Math.hypot(x - 7.5, y - 7.5); if (d < 6) { const p = mix(t.get(x, y), hex(glow), 1 - d / 6); t.set(x, y, p); } }
  return t.bevel(0.1);
}

function ice(name, base, alpha = 220) {
  const t = new Tex(name).fill(hex(base), alpha).noise(0.04);
  const cr = shade(hex(base), 0.4); let x = 3, y = 0;
  while (y < N) { t.set(x, y, cr, alpha); y++; x += t.r() < 0.5 ? 1 : 0; }
  return t.sheen(0.1);
}

// sprite (çapraz düzlem) bitkileri ve küçük nesneler: şeffaf arka plan
function sprite(name, draw) { const t = new Tex(name); draw(t, t.r); return t; }
function stem(t, x, y0, y1, c) { for (let y = y0; y <= y1; y++) t.set(x, y, c); }

// ---------- malzeme listesi ----------
const COLOR = {
  white: '#eef0f2', light_gray: '#a7abb0', gray: '#5f6469', black: '#2b2d33', brown: '#7a5638', red: '#b5413b', orange: '#e0813a',
  yellow: '#efc84a', lime: '#8cc152', green: '#5a7a3a', cyan: '#3f8f96', light_blue: '#6fb4dc', blue: '#3f56a3', purple: '#7a4aa8',
  magenta: '#b552b0', pink: '#e79bb5',
};
const TERRA = {
  white: '#d8c3b5', light_gray: '#9a8781', gray: '#5d4c46', black: '#3a2a24', brown: '#6e4e3a', red: '#9a4c3d', orange: '#a8653a',
  yellow: '#b98a3b', lime: '#7a8846', green: '#5d6a3d', cyan: '#5f6667', light_blue: '#7c7891', blue: '#5c4c6a', purple: '#7a5468',
  magenta: '#9a5c72', pink: '#a76664',
};
const WOOD = {
  oak: ['#b08d57', '#6d553a', '#c4a46d'], spruce: ['#7a5a3a', '#4d3826', '#8e6c48'], birch: ['#d4c28a', '#e6e2d6', '#d8c995'],
  dark_oak: ['#5a3f26', '#3c2a1a', '#6b4c30'], mangrove: ['#7a3832', '#56403a', '#8a4a40'], cherry: ['#e4b4ae', '#3a2430', '#e8c0b8'],
  pale_oak: ['#e6dcd2', '#7a7068', '#ece4dc'], acacia: ['#b06a3a', '#6a645c', '#c07a48'], jungle: ['#a8784c', '#5a4a2a', '#b88858'],
  bamboo: ['#d6c25e', '#8a8a3a', '#e0cc6a'], crimson: ['#7a3a56', '#5a2a3a', '#8a4a66'], warped: ['#3a8a80', '#3a3a5a', '#4a9a90'],
};

const M = {};
const add = (n, f) => { M[n] = f; };

for (const [c, h] of Object.entries(COLOR)) {
  add('wool_' + c, (n) => wool(n, h));
  add('concrete_' + c, (n) => concrete(n, h));
  add('glass_' + c, (n) => glass(n, h, 110));
  add('terracotta_' + c, (n) => terracotta(n, TERRA[c]));
  add('glazed_' + c, (n) => glazed(n, h, COLOR[c === 'white' ? 'light_blue' : 'white']));
}
for (const [w, [plank, bark, inner]] of Object.entries(WOOD)) {
  add('planks_' + w, (n) => planks(n, plank));
  add('log_' + w, (n) => logSide(n, bark));
  add('stripped_' + w, (n) => logSide(n, inner));
  add('logtop_' + w, (n) => logTop(n, bark, inner));
}
const S = {
  stone: ['#8c8f94'], andesite: ['#9a9c9e', '#7c7f82'], polished_andesite: ['#a2a4a6'], diorite: ['#d6d4d0', '#9a9894'],
  polished_diorite: ['#dcdad6'], granite: ['#a87a66', '#c79a88'], polished_granite: ['#b08472'], tuff: ['#6e6f66', '#8a8a80'],
  smooth_stone: ['#a5a7aa'], cobbled_deepslate: ['#4e4f55'], polished_deepslate: ['#55565c'], polished_blackstone: ['#3d3a42'],
  sandstone: ['#e2d6a8'], red_sandstone: ['#c07a3e'], sand: ['#e4dab0'], mud: ['#4a4144'], packed_mud: ['#9a7a5e'],
  bedrock: ['#4a4a4a', '#2a2a2a'], obsidian: ['#1f1a2a', '#3a2a5a'], magma: ['#8a3a1a', '#f0a030'], dripstone: ['#8a6c5c'],
  dried_kelp: ['#3a4a2c'], moss: ['#6a8a3c'], slime: ['#7ac06a'], nether_wart: ['#8a1e1e'], mushroom_red: ['#c23a36', '#f0e8e0'],
  coral_blue: ['#3a5ad0'], coral_dead: ['#8a827c'], dark_prismarine: ['#3a5a4a', '#5a7a6a'], terracotta: ['#a06a52'],
  coal_block: ['#2a2a2c'], redstone_block: ['#a8241c'], lapis_block: ['#2a4a9a'], smooth_quartz: ['#ece6dc'], quartz_block: ['#ece6dc'],
  dirt_path_top: ['#9a7a4a'], leaf_litter: ['#a8783a'],
};
for (const [k, [b, sp]] of Object.entries(S)) add(k, (n) => stone(n, b, { speck: sp ?? null }));
add('cobblestone', (n) => tiles(n, '#8a8d92', '#5e6166', 5));
add('mossy_cobblestone', (n) => { const t = tiles(n, '#848a80', '#5e6166', 5); for (let i = 0; i < 18; i++) t.set((t.r() * N) | 0, (t.r() * N) | 0, hex('#6a8a3c')); return t; });
add('stone_bricks', (n) => bricks(n, '#8e9196', '#6a6d72', { rows: 2, cols: 2 }));
add('chiseled_stone_bricks', (n) => { const t = bricks(n, '#8e9196', '#6a6d72', { rows: 2, cols: 1 }); t.rect(5, 2, 6, 4, hex('#7a7d82')); t.rect(5, 10, 6, 4, hex('#7a7d82')); return t; });
add('bricks', (n) => bricks(n, '#a8564a', '#c8beb4'));
add('mud_bricks', (n) => bricks(n, '#a88a6a', '#7e6650'));
add('nether_bricks', (n) => bricks(n, '#3a1e22', '#22121a', { rows: 4, cols: 3 }));
add('red_nether_bricks', (n) => bricks(n, '#5a1a1c', '#3a0e10', { rows: 4, cols: 3 }));
add('polished_blackstone_bricks', (n) => bricks(n, '#3d3a42', '#2a272e', { rows: 4, cols: 2 }));
add('deepslate_bricks', (n) => bricks(n, '#55565c', '#3a3b40', { rows: 4, cols: 2 }));
add('deepslate_tiles', (n) => tiles(n, '#4a4b50', '#333438', 4));
add('iron_block', (n) => metal(n, '#d8d8da')); add('gold_block', (n) => metal(n, '#f0cc4a')); add('diamond_block', (n) => metal(n, '#6ad8d0'));
add('emerald_block', (n) => metal(n, '#3ac86a')); add('netherite_block', (n) => metal(n, '#4a4446'));
add('copper', (n) => metal(n, '#c8704a')); add('copper_exposed', (n) => metal(n, '#a8806a')); add('copper_weathered', (n) => metal(n, '#6a9a7a'));
add('copper_oxidized', (n) => metal(n, '#5aa890'));
add('sea_lantern', (n) => lamp(n, '#b8d4cc', '#f4fffc')); add('ochre_froglight', (n) => lamp(n, '#e8d08a', '#fff8d8'));
add('pearlescent_froglight', (n) => lamp(n, '#e8d0e0', '#fff4fa')); add('verdant_froglight', (n) => lamp(n, '#cce4b0', '#f8fff0'));
add('shroomlight', (n) => lamp(n, '#e89a4a', '#fff0c0')); add('redstone_lamp', (n) => lamp(n, '#6a3a2a', '#8a4a3a'));
add('redstone_lamp_lit', (n) => lamp(n, '#b07a4a', '#fff0c0'));
add('ice', (n) => ice(n, '#a8c8f0', 200)); add('packed_ice', (n) => ice(n, '#9cbce8', 255)); add('blue_ice', (n) => ice(n, '#78a4e8', 255));
add('glass', (n) => glass(n, '#e4f2f8', 40)); add('tinted_glass', (n) => glass(n, '#3a3040', 200));
add('water', (n) => { const t = new Tex(n).fill(hex('#4a7ac8'), 170).noise(0.05); for (let y = 2; y < N; y += 5) for (let x = 0; x < N; x++) if ((x + y) % 6 < 3) t.set(x, y, hex('#7aa4e0'), 170); return t; });
add('hay', (n) => { const t = new Tex(n).fill(hex('#c8a83a')).noise(0.06); for (let x = 0; x < N; x += 2) for (let y = 0; y < N; y++) if (t.r() < 0.4) t.set(x, y, hex('#a88a2a')); t.rect(0, 3, N, 1, hex('#7a5a2a')); t.rect(0, 12, N, 1, hex('#7a5a2a')); return t; });
add('hay_top', (n) => { const t = new Tex(n).fill(hex('#c8a83a')).noise(0.08); t.frame(hex('#a88a2a')); return t; });
add('pumpkin_top', (n) => { const t = stone(n, '#d8822e'); t.rect(7, 6, 2, 3, hex('#5a6a2a')); return t; });
const pumpkinFace = (n, eye) => { const t = new Tex(n).fill(hex('#d8822e')).noise(0.05); for (let x = 0; x < N; x += 4) for (let y = 0; y < N; y++) t.set(x, y, hex('#b8661e')); const e = hex(eye); t.rect(3, 5, 3, 3, e); t.rect(10, 5, 3, 3, e); t.rect(3, 10, 10, 2, e); t.rect(5, 12, 2, 1, e); t.rect(9, 12, 2, 1, e); return t; };
add('pumpkin_face', (n) => pumpkinFace(n, '#3a2410')); add('pumpkin_face_lit', (n) => pumpkinFace(n, '#ffe07a'));
add('crafting_table', (n) => { const t = planks(n, '#a8804a'); t.rect(2, 3, 4, 5, hex('#6a4a2a')); t.rect(9, 4, 5, 2, hex('#8a8a90')); t.rect(10, 6, 1, 4, hex('#6a4a2a')); return t; });
add('crafting_table_top', (n) => { const t = planks(n, '#b08d57'); t.frame(hex('#6a4a2a')); t.rect(4, 4, 8, 8, hex('#c4a46d')); for (let i = 4; i < 12; i += 3) { t.rect(i, 4, 1, 8, hex('#8a6a3a')); t.rect(4, i, 8, 1, hex('#8a6a3a')); } return t; });
add('furnace', (n) => { const t = stone(n, '#8a8d92'); t.frame(hex('#6a6d72')); t.rect(4, 8, 8, 5, hex('#2a2a2c')); t.rect(5, 11, 6, 1, hex('#e07a2a')); t.rect(4, 3, 8, 2, hex('#6a6d72')); return t; });
add('furnace_top', (n) => { const t = stone(n, '#8a8d92'); t.frame(hex('#6a6d72')); return t; });
add('barrel', (n) => { const t = planks(n, '#8a6a42'); t.rect(0, 2, N, 1, hex('#4a4a4e')); t.rect(0, 13, N, 1, hex('#4a4a4e')); return t; });
add('barrel_top', (n) => { const t = planks(n, '#8a6a42'); t.frame(hex('#5a4228')); t.rect(6, 6, 4, 4, hex('#3a2a1a')); return t; });
add('chest', (n) => { const t = planks(n, '#a8783a'); t.frame(hex('#5a3a1a')); t.rect(0, 5, N, 1, hex('#5a3a1a')); t.rect(7, 4, 2, 3, hex('#d8d8da')); return t; });
add('bookshelf', (n) => { const t = planks(n, '#b08d57'); const cols = ['#a8413b', '#3f56a3', '#5a7a3a', '#c8a83a', '#7a4aa8', '#6a4a2a']; for (const y0 of [1, 9]) { let x = 1; while (x < 15) { const w = 1 + ((t.r() * 2) | 0); t.rect(x, y0, w, 6, hex(cols[(t.r() * cols.length) | 0])); x += w; } } return t; });
add('jukebox_top', (n) => { const t = planks(n, '#5a3f26'); t.rect(4, 7, 8, 2, hex('#1a1a1a')); return t; });
add('lodestone', (n) => { const t = bricks(n, '#9a9a9e', '#6a6a70', { rows: 2, cols: 2 }); return t; });
add('lodestone_top', (n) => { const t = stone(n, '#9a9a9e'); t.frame(hex('#6a6a70')); t.rect(5, 5, 6, 6, hex('#5a5a60')); return t; });
add('target', (n) => { const t = new Tex(n).fill(hex('#e8e0d0')); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const d = Math.hypot(x - 7.5, y - 7.5); if (d < 2 || (d > 3.5 && d < 5.5)) t.set(x, y, hex('#c83a36')); } return t.noise(0.04); });
add('scaffolding', (n) => { const t = new Tex(n); t.frame(hex('#c8a85a')); for (let i = 0; i < N; i++) t.set(i, i, hex('#b0904a')); return t; });
add('ladder', (n) => { const t = new Tex(n); t.rect(2, 0, 2, N, hex('#8a6a42')); t.rect(12, 0, 2, N, hex('#8a6a42')); for (let y = 2; y < N; y += 4) t.rect(2, y, 12, 1, hex('#a8804a')); return t; });
add('iron_bars', (n) => { const t = new Tex(n); for (let x = 1; x < N; x += 4) t.rect(x, 0, 1, N, hex('#8a8c90')); t.rect(0, 0, N, 1, hex('#8a8c90')); t.rect(0, 15, N, 1, hex('#8a8c90')); return t; });
add('chain', (n) => sprite(n, (t) => { for (let y = 0; y < N; y += 4) { t.rect(7, y, 2, 3, hex('#5a5c66')); t.set(6, y + 1, hex('#3a3c46')); t.set(9, y + 1, hex('#3a3c46')); } }));
add('chain_copper', (n) => sprite(n, (t) => { for (let y = 0; y < N; y += 4) t.rect(7, y, 2, 3, hex('#c8704a')); }));
add('chain_copper_oxidized', (n) => sprite(n, (t) => { for (let y = 0; y < N; y += 4) t.rect(7, y, 2, 3, hex('#5aa890')); }));
add('lantern', (n) => sprite(n, (t) => { t.rect(5, 6, 6, 8, hex('#3a3a44')); t.rect(6, 7, 4, 6, hex('#ffd27a')); t.rect(7, 8, 2, 3, hex('#fff4d0')); t.rect(6, 4, 4, 2, hex('#3a3a44')); t.rect(7, 2, 2, 2, hex('#5a5a66')); }));
add('lantern_soul', (n) => sprite(n, (t) => { t.rect(5, 6, 6, 8, hex('#3a3a44')); t.rect(6, 7, 4, 6, hex('#7ae0f0')); t.rect(6, 4, 4, 2, hex('#3a3a44')); }));
add('torch', (n) => sprite(n, (t) => { t.rect(7, 6, 2, 10, hex('#8a6a42')); t.rect(7, 4, 2, 2, hex('#ffd27a')); t.set(7, 3, hex('#fff4d0')); t.set(8, 5, hex('#ff9a3a')); }));
add('campfire', (n) => sprite(n, (t) => { t.rect(1, 13, 14, 2, hex('#6a4a2a')); t.rect(3, 11, 10, 2, hex('#7a5a36')); for (let i = 0; i < 9; i++) { const x = 4 + ((t.r() * 8) | 0), y = 4 + ((t.r() * 7) | 0); t.set(x, y, hex(i % 3 ? '#ff9a3a' : '#ffe07a')); t.set(x, y + 1, hex('#ff7a2a')); } t.rect(6, 7, 4, 4, hex('#ffb84a')); }));
const plant = (n, stemC, headC, heads = 1) => sprite(n, (t) => { stem(t, 7, 6, 15, hex(stemC)); t.set(6, 11, hex(stemC)); t.set(8, 9, hex(stemC)); for (let i = 0; i < heads; i++) { const x = 5 + i * 3, y = 3 + (i % 2) * 2; t.rect(x, y, 3, 3, hex(headC)); t.set(x + 1, y + 1, shade(hex(headC), 0.3)); } });
add('bush', (n) => sprite(n, (t) => { for (let i = 0; i < 70; i++) { const x = 1 + ((t.r() * 14) | 0), y = 4 + ((t.r() * 12) | 0); t.set(x, y, shade(hex('#5a6a3a'), (t.r() - 0.5) * 0.3)); } }));
add('firefly_bush', (n) => { const t = M.bush(n); for (let i = 0; i < 4; i++) t.set(2 + ((t.r() * 12) | 0), 4 + ((t.r() * 10) | 0), hex('#fff08a')); return t; });
add('sweet_berry_bush', (n) => { const t = M.bush(n); for (let i = 0; i < 5; i++) t.set(2 + ((t.r() * 12) | 0), 5 + ((t.r() * 10) | 0), hex('#c83a46')); return t; });
add('deadbush', (n) => sprite(n, (t) => { const c = hex('#8a6a42'); stem(t, 7, 8, 15, c); for (let i = 0; i < 5; i++) { t.set(7 - i, 8 - i, c); t.set(8 + i, 9 - i, c); t.set(5, 11 - i % 2, c); } }));
add('torchflower', (n) => plant(n, '#5a7a3a', '#e8823a'));
add('brown_mushroom', (n) => sprite(n, (t) => { t.rect(7, 10, 2, 5, hex('#e8dcc8')); t.rect(4, 7, 8, 3, hex('#9a6a4a')); }));
add('red_mushroom', (n) => sprite(n, (t) => { t.rect(7, 10, 2, 5, hex('#e8dcc8')); t.rect(4, 6, 8, 4, hex('#c83a36')); t.set(6, 7, hex('#f0e8e0')); t.set(9, 8, hex('#f0e8e0')); }));
add('seagrass', (n) => sprite(n, (t) => { for (const x of [4, 7, 11]) stem(t, x, 3 + (x % 3), 15, hex('#3a8a4a')); }));
add('spore_blossom', (n) => plant(n, '#5a8a3a', '#e070a8', 3));
add('weeping_vines', (n) => sprite(n, (t) => { for (const x of [5, 9]) stem(t, x, 0, 12, hex('#a8242a')); }));
add('resin_clump', (n) => sprite(n, (t) => { t.rect(5, 8, 6, 5, hex('#e07a2a')); t.set(6, 9, hex('#ffb85a')); }));
add('sculk_vein', (n) => sprite(n, (t) => { for (let i = 0; i < 14; i++) t.set((t.r() * N) | 0, (t.r() * N) | 0, hex('#1a3a4a')); }));
add('pink_petals', (n) => sprite(n, (t) => { for (let i = 0; i < 16; i++) t.set((t.r() * N) | 0, (t.r() * N) | 0, hex(i % 2 ? '#f0a8c8' : '#e88ab4')); }));

export const MATERIALS = M;

// ---------- çalıştır ----------
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve('tools/textures/draw.mjs')) {
  fs.mkdirSync(OUT, { recursive: true });
  const approvalsPath = 'public/textures/approvals.json';
  const old = fs.existsSync(approvalsPath) ? JSON.parse(fs.readFileSync(approvalsPath, 'utf8')) : {};
  const approvals = {};
  for (const [name, f] of Object.entries(M)) {
    fs.writeFileSync(path.join(OUT, name + '.png'), f(name).png());
    approvals['c/' + name] = old['c/' + name] ?? { by: 'claude', approved: false, note: '' };
  }
  fs.writeFileSync(approvalsPath, JSON.stringify(approvals, null, 1));
  console.log('çizildi:', Object.keys(M).length);
}
