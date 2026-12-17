// LDraw parçalarını ve resmi setleri oyunun okuduğu dosyalara çevirir.
// Kullanım: node tools/lego/convert.mjs <ldraw klasörü> [set klasörü]
// Çıktı:
//   public/lego/parts/<parça>.bin.gz (48 dilimli yuvarlaklar) ve <parça>.lo.bin.gz (16 dilim)
//   public/lego/parts.json (kutular, üçgen sayıları), public/lego/colors.json (LDConfig renkleri)
//   public/lego/sets.json (mağaza listesi) ve public/lego/sets/<set>.json (yapım sırası ve torbalar)
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { flatten, smooth } from './ldraw.mjs';
import { parseMpd, expandModel, splitBags, partKey } from './sets.mjs';

const LD = process.argv[2];
const SETS_DIR = process.argv[3] ?? 'kaynak/setler';
if (!LD) { console.error('ldraw klasörünü ver'); process.exit(1); }
const OUT = 'public/lego';
mkdirSync(join(OUT, 'parts'), { recursive: true });
mkdirSync(join(OUT, 'sets'), { recursive: true });

// Vitrin ve serbest yapım için temel parçalar
const BASIC = {
  '3005': 'Tuğla 1x1', '3004': 'Tuğla 1x2', '3622': 'Tuğla 1x3', '3010': 'Tuğla 1x4', '3009': 'Tuğla 1x6', '3008': 'Tuğla 1x8',
  '3003': 'Tuğla 2x2', '3002': 'Tuğla 2x3', '3001': 'Tuğla 2x4', '2456': 'Tuğla 2x6',
  '3024': 'Plaka 1x1', '3023': 'Plaka 1x2', '3623': 'Plaka 1x3', '3710': 'Plaka 1x4', '3666': 'Plaka 1x6',
  '3022': 'Plaka 2x2', '3021': 'Plaka 2x3', '3020': 'Plaka 2x4', '3795': 'Plaka 2x6', '3035': 'Plaka 4x8', '3036': 'Plaka 6x8',
  '3070b': 'Karo 1x1', '3069b': 'Karo 1x2', '2431': 'Karo 1x4', '3068b': 'Karo 2x2',
  '3040': 'Eğim 45 2x1', '3039': 'Eğim 45 2x2', '3037': 'Eğim 45 2x4', '3044': 'Çatı tepe 2x1',
  '3062b': 'Yuvarlak tuğla 1x1', '3941': 'Yuvarlak tuğla 2x2', '4073': 'Yuvarlak plaka 1x1', '4032': 'Yuvarlak plaka 2x2',
  '60592': 'Pencere 1x2x2', '60593': 'Pencere 1x2x3', '60594': 'Pencere 1x4x3', '60596': 'Kapı çerçevesi 1x4x6',
};

// Mağazadaki setler: dosya adı → Türkçe ad (LDraw OMR, CC BY)
const SETS = {
  '40776-1': 'Sıcak Çikolata Standı', '40866-1': "Noel Baba'nın Kızağı", '10267-1': 'Zencefilli Kurabiye Evi', '40138-1': 'Noel Treni',
  '60083-1': 'Kar Küreme Kamyonu', '349-1': 'İsviçre Dağ Evi', '4533-1': 'Ray Kar Temizleyici', '30028-1': 'Kapı Çelengi', '561412-1': 'Yılbaşı Ağacı',
  '8123-1': 'Ferrari F1 Yarış Arabaları', '2556-1': 'Ferrari Formula 1 (büyük model)', '6604-1': 'Formula 1 Yarışçısı', '30572-1': 'Yarış Arabası',
  '75892-1': 'McLaren Senna', '75878-1': 'Bugatti Chiron', '75895-1': '1974 Porsche 911 Turbo', '76897-1': '1985 Audi Sport quattro S1',
  '75870-1': 'Chevrolet Corvette Z06', '10248-1': 'Ferrari F40', '10295-1': 'Porsche 911 Turbo ve Targa', '42115-1': 'Lamborghini Sián FKP 37',
};

const cache = new Map();
const read = (p) => { if (!cache.has(p)) cache.set(p, existsSync(p) ? readFileSync(p, 'utf8') : null); return cache.get(p); };
let embedded = new Map(); // setin içine gömülü parçalar (çıkartmalı/desenli)
const resolve = (n, hires) => {
  const k = n.toLowerCase().replace(/\\/g, '/');
  if (embedded.has(k)) return embedded.get(k);
  const tries = [];
  if (hires) tries.push(join(LD, 'p', '48', k));
  tries.push(join(LD, 'parts', k), join(LD, 'p', k));
  for (const t of tries) { const s = read(t); if (s != null) return s; }
  return null;
};

function pack(m) {
  const nv = m.pos.length / 3, ni = m.idx.length, ng = m.groups.length;
  const big = nv > 65535;
  const head = 16 + ng * 12;
  const posB = nv * 12, nrmB = nv * 4, idxB = ni * (big ? 4 : 2);
  const buf = new ArrayBuffer(head + posB + nrmB + idxB + 4);
  const dv = new DataView(buf);
  dv.setUint32(0, 0x4c45474f, true); // 'LEGO'
  dv.setUint32(4, nv, true); dv.setUint32(8, ni, true); dv.setUint32(12, ng | (big ? 0x80000000 : 0), true);
  m.groups.forEach((g, i) => { dv.setInt32(16 + i * 12, g.color, true); dv.setUint32(20 + i * 12, g.start, true); dv.setUint32(24 + i * 12, g.count, true); });
  new Float32Array(buf, head, nv * 3).set(m.pos);
  const n8 = new Int8Array(buf, head + posB, nv * 4);
  for (let i = 0; i < nv; i++) { n8[i * 4] = Math.round(m.nrm[i * 3] * 127); n8[i * 4 + 1] = Math.round(m.nrm[i * 3 + 1] * 127); n8[i * 4 + 2] = Math.round(m.nrm[i * 3 + 2] * 127); }
  const io = head + posB + nrmB;
  if (big) new Uint32Array(buf, io, ni).set(m.idx); else new Uint16Array(buf, io, ni).set(m.idx);
  return gzipSync(Buffer.from(buf), { level: 9 });
}

const manifest = {};
let totalBytes = 0;
const warned = new Set();
// LDraw açıklamasını (ilk satır) kısa Türkçe ada çevir: "Plate  2 x  4" → "Plaka 2x4"
const WORDS = [
  [/^~?Brick/i, 'Tuğla'], [/^~?Plate/i, 'Plaka'], [/^~?Tile/i, 'Karo'], [/^~?Slope/i, 'Eğim'], [/^~?Wedge/i, 'Kama'], [/^~?Window/i, 'Pencere'],
  [/^~?Door/i, 'Kapı'], [/^~?Wheel/i, 'Tekerlek'], [/^~?Tyre|^~?Tire/i, 'Lastik'], [/^~?Minifig/i, 'Figür'], [/^~?Technic/i, 'Teknik'],
  [/^~?Bar/i, 'Çubuk'], [/^~?Panel/i, 'Panel'], [/^~?Hinge/i, 'Menteşe'], [/^~?Cylinder/i, 'Silindir'], [/^~?Cone/i, 'Koni'], [/^~?Arch/i, 'Kemer'],
  [/^~?Bracket/i, 'Köşebent'], [/^~?Windscreen/i, 'Ön cam'], [/^~?Vehicle/i, 'Araç'], [/^~?Flag/i, 'Bayrak'], [/^~?Plant/i, 'Bitki'], [/^~?Dish/i, 'Çanak'],
];
function trName(file, fallback) {
  const src = resolve(file, false);
  const first = src?.split(/\r?\n/).find((l) => l.trim().startsWith('0 '))?.replace(/^0\s+/, '').trim();
  if (!first) return fallback;
  let t = first.replace(/\s+/g, ' ').replace(/(\d) x (\d)/g, '$1x$2').replace(/(\d) x (\d)/g, '$1x$2');
  for (const [re, w] of WORDS) if (re.test(t)) { t = t.replace(re, w); break; }
  t = t.replace(/^~/, '').replace(/ with /gi, ', ').replace(/\bRound\b/gi, 'yuvarlak').replace(/\bCurved\b/gi, 'kavisli').replace(/\bInverted\b/gi, 'ters')
    .replace(/\bModified\b/gi, 'özel').replace(/\bCorner\b/gi, 'köşe').replace(/\bHole(s)?\b/gi, 'delikli').replace(/\bStuds?\b/gi, 'tıkırtı').replace(/\bPattern\b/gi, 'desenli');
  return t.length > 42 ? t.slice(0, 40) + '…' : t;
}

function convertPart(file, id, name) {
  if (manifest[id]) return true;
  if (!resolve(file, false)) { if (!warned.has(file)) console.warn('yok:', file); warned.add(file); return false; }
  const entry = { name };
  for (const [hires, suffix] of [[true, ''], [false, '.lo']]) {
    const f = flatten(file, resolve, { hires });
    for (const ms of f.missing) if (!warned.has(ms)) { warned.add(ms); console.warn(id, 'eksik alt dosya:', ms); }
    const m = smooth(f.tris, f.colors, 35);
    if (!m.idx.length) return false;
    const gz = pack(m);
    totalBytes += gz.length;
    writeFileSync(join(OUT, 'parts', id + suffix + '.bin.gz'), gz);
    entry[hires ? 'tris' : 'trisLo'] = m.idx.length / 3;
    if (hires) {
      const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (let i = 0; i < m.pos.length; i += 3) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], m.pos[i + k]); b[k + 3] = Math.max(b[k + 3], m.pos[i + k]); }
      entry.box = b.map((v) => Math.round(v * 100) / 100);
    }
  }
  manifest[id] = entry;
  return true;
}

for (const [id, name] of Object.entries(BASIC)) if (convertPart(id + '.dat', id, name)) manifest[id].basic = true;

// Setler
const shop = [];
for (const [num, name] of Object.entries(SETS)) {
  const path = join(SETS_DIR, num + '.mpd');
  if (!existsSync(path)) { console.warn('set yok:', num); continue; }
  const mpd = parseMpd(readFileSync(path, 'utf8'));
  embedded = new Map([...mpd.files].filter(([k]) => k.endsWith('.dat')).map(([k, v]) => [k, v.join('\n')]));
  const items = expandModel(mpd).filter((it) => convertPart(it.file, partKey(num, it.file, embedded), trName(it.file, it.file.replace(/\.dat$/, ''))));
  for (const it of items) it.part = partKey(num, it.file, embedded);
  const bags = splitBags(items);
  const out = {
    num, name, parts: items.length,
    bags: bags.map((b, i) => ({ n: i + 1, from: b.from, to: b.to })),
    // [parça, renk, adım, m00..m22 (Y yukarı), tx, ty, tz (LDU)]
    items: items.map((it) => [it.part, it.color, it.step, ...it.m.map((v) => Math.round(v * 1e4) / 1e4)]),
  };
  writeFileSync(join(OUT, 'sets', num + '.json'), JSON.stringify(out));
  const img = join(SETS_DIR, num + '.png');
  if (existsSync(img)) copyFileSync(img, join(OUT, 'sets', num + '.png'));
  shop.push({ num, name, parts: items.length, bags: bags.length, image: existsSync(img) ? `sets/${num}.png` : null });
  console.log(num.padEnd(9), name.padEnd(24), String(items.length).padStart(4), 'parça,', bags.length, 'torba');
}
writeFileSync(join(OUT, 'sets.json'), JSON.stringify(shop, null, 1));
writeFileSync(join(OUT, 'parts.json'), JSON.stringify(manifest));

const colors = {};
for (const line of readFileSync(join(LD, 'LDConfig.ldr'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/!COLOUR\s+(\S+)\s+CODE\s+(\d+)\s+VALUE\s+#([0-9A-Fa-f]{6})\s+EDGE\s+#?([0-9A-Fa-f]{6})?(.*)$/);
  if (!m) continue;
  const rest = m[5];
  const alpha = rest.match(/ALPHA\s+(\d+)/);
  const finish = /CHROME/.test(rest) ? 'krom' : /PEARLESCENT/.test(rest) ? 'inci' : /METAL/.test(rest) ? 'metal' : /RUBBER/.test(rest) ? 'lastik' : /GLITTER|SPECKLE/.test(rest) ? 'simli' : alpha ? 'seffaf' : 'parlak';
  colors[m[2]] = { name: m[1].replace(/_/g, ' '), hex: '#' + m[3].toLowerCase(), ...(alpha ? { alpha: +alpha[1] / 255 } : {}), finish };
}
writeFileSync(join(OUT, 'colors.json'), JSON.stringify(colors));
console.log(Object.keys(manifest).length, 'parça,', (totalBytes / 1024 / 1024).toFixed(1), 'MB;', Object.keys(colors).length, 'renk');
void readdirSync;
