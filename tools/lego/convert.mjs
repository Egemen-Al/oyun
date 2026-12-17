// LDraw parçalarını oyunun okuduğu sıkıştırılmış ağlara çevirir.
// Kullanım: node tools/lego/convert.mjs <ldraw klasörü>
// Çıktı: public/lego/parts/<parça>.bin.gz (yüksek: 48 dilimli yuvarlaklar) ve <parça>.lo.bin.gz (16 dilim, uzak/zayıf cihaz),
//        public/lego/parts.json (kutular, üçgen sayıları), public/lego/colors.json (LDConfig renkleri)
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { flatten, smooth } from './ldraw.mjs';

const LD = process.argv[2];
if (!LD) { console.error('ldraw klasörünü ver'); process.exit(1); }
const OUT = 'public/lego';
mkdirSync(join(OUT, 'parts'), { recursive: true });

// İlk koleksiyon: en çok kullanılan tuğla, plaka, karo, eğim ve yuvarlaklar
export const PARTS = {
  '3005': 'Tuğla 1x1', '3004': 'Tuğla 1x2', '3622': 'Tuğla 1x3', '3010': 'Tuğla 1x4', '3009': 'Tuğla 1x6', '3008': 'Tuğla 1x8',
  '3003': 'Tuğla 2x2', '3002': 'Tuğla 2x3', '3001': 'Tuğla 2x4', '2456': 'Tuğla 2x6',
  '3024': 'Plaka 1x1', '3023': 'Plaka 1x2', '3623': 'Plaka 1x3', '3710': 'Plaka 1x4', '3666': 'Plaka 1x6',
  '3022': 'Plaka 2x2', '3021': 'Plaka 2x3', '3020': 'Plaka 2x4', '3795': 'Plaka 2x6', '3035': 'Plaka 4x8', '3036': 'Plaka 6x8',
  '3070b': 'Karo 1x1', '3069b': 'Karo 1x2', '2431': 'Karo 1x4', '3068b': 'Karo 2x2',
  '3040': 'Eğim 45 2x1', '3039': 'Eğim 45 2x2', '3037': 'Eğim 45 2x4', '3044': 'Çatı tepe 2x1',
  '3062b': 'Yuvarlak tuğla 1x1', '3941': 'Yuvarlak tuğla 2x2', '4073': 'Yuvarlak plaka 1x1', '4032': 'Yuvarlak plaka 2x2',
  '60592': 'Pencere 1x2x2', '60593': 'Pencere 1x2x3', '60594': 'Pencere 1x4x3', '60596': 'Kapı çerçevesi 1x4x6',
};

const cache = new Map();
const read = (p) => { if (!cache.has(p)) cache.set(p, existsSync(p) ? readFileSync(p, 'utf8') : null); return cache.get(p); };
const resolve = (n, hires) => {
  const tries = [];
  if (hires) tries.push(join(LD, 'p', '48', n));
  tries.push(join(LD, 'parts', n), join(LD, 'p', n));
  if (!n.endsWith('.dat')) tries.push(join(LD, 'parts', n + '.dat'));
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
for (const [id, name] of Object.entries(PARTS)) {
  const file = id + '.dat';
  if (!resolve(file, false)) { console.warn('yok:', id); continue; }
  const entry = { name };
  for (const [hires, suffix] of [[true, ''], [false, '.lo']]) {
    const f = flatten(file, resolve, { hires });
    if (f.missing.length) console.warn(id, 'eksik alt dosya:', f.missing.join(', '));
    const m = smooth(f.tris, f.colors, 35);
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
  console.log(id.padEnd(7), name.padEnd(22), String(entry.tris).padStart(6), 'üçgen  (uzak:', entry.trisLo + ')');
}
writeFileSync(join(OUT, 'parts.json'), JSON.stringify(manifest, null, 1));

// renkler: LDConfig.ldr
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
console.log(Object.keys(manifest).length, 'parça,', (totalBytes / 1024).toFixed(0), 'KB;', Object.keys(colors).length, 'renk');
