// Egemen'in pack.zip'inden blok dokularını public/textures/egemen/ altına çıkarır.
// Ad kuralı: textures/block/x.png → block/x.png ; textures/block/<klasör>/x.png → <klasör>/x.png
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ZIP = 'kaynak/pack.zip';
const OUT = 'public/textures/egemen';
const PREFIX = 'pack/assets/minecraft/textures/block/';

function entries(buf) {
  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out = [];
  for (let i = 0; i < count; i++) {
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20);
    const nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nlen);
    const lstart = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    out.push({ name, data: () => { const raw = buf.subarray(lstart, lstart + csize); return method === 8 ? zlib.inflateRawSync(raw) : raw; } });
    p += 46 + nlen + xlen + clen;
  }
  return out;
}

fs.rmSync(OUT, { recursive: true, force: true });
let n = 0;
for (const e of entries(fs.readFileSync(ZIP))) {
  if (!e.name.startsWith(PREFIX) || !e.name.endsWith('.png')) continue;
  const rel = e.name.slice(PREFIX.length);
  const target = rel.includes('/') ? rel : 'block/' + rel;
  const dest = path.join(OUT, target);
  if (path.relative(OUT, dest).startsWith('..')) continue;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, e.data());
  n++;
}
console.log('pack dokuları:', n);
