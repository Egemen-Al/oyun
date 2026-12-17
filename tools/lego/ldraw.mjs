// LDraw okuyucu: .dat dosyalarını alt dosyalarıyla birlikte düz üçgen listesine çevirir (BFC yönleriyle),
// sonra kırılma açısına göre yumuşak/keskin normaller üretir. Çıktı Y yukarı (LDraw'da -Y yukarı).
// Kaynak: LDraw dosya biçimi https://www.ldraw.org/article/218.html , BFC https://www.ldraw.org/article/415.html

/**
 * @param {string} name kök dosya
 * @param {(name: string, hires: boolean) => string | null} resolve dosya metnini verir
 * @param {{ hires: boolean }} opts hires: p/48 ilkellerini tercih et (yuvarlak yüzeyler 48 dilim)
 * @returns {{ tris: number[], colors: number[], missing: string[] }}
 */
export function flatten(name, resolve, opts) {
  const tris = [], colors = [], missing = new Set();
  const cache = new Map();
  const parsed = (n) => {
    const k = n.toLowerCase().replace(/\\/g, '/');
    if (!cache.has(k)) {
      const txt = resolve(k, opts.hires);
      cache.set(k, txt == null ? null : txt.split(/\r?\n/));
    }
    return cache.get(k);
  };
  const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];

  // m: 3x3 (satır öncelikli), t: öteleme; invert: yüz yönü ters mi; color: üstten gelen renk
  const walk = (n, m, t, invert, color, depth) => {
    const lines = parsed(n);
    if (!lines) { missing.add(n); return; }
    if (depth > 40) return;
    let ccw = true, certified = false, invertNext = false;
    const tp = (x, y, z) => [
      m[0] * x + m[1] * y + m[2] * z + t[0],
      m[3] * x + m[4] * y + m[5] * z + t[1],
      m[6] * x + m[7] * y + m[8] * z + t[2],
    ];
    const col = (c) => (c === 16 ? color : c === 24 ? color : c);
    const emit = (pts, c) => {
      // LDraw → Y yukarı: (x, -y, -z) bir dönmedir, sarım yönü korunur
      const out = pts.map(([x, y, z]) => [x, -y, -z]);
      const flip = !ccw !== invert;
      const push = (a, b, d) => {
        if (flip) tris.push(...a, ...d, ...b); else tris.push(...a, ...b, ...d);
        colors.push(c);
        if (!certified) { // sertifikasız: iki yüz de çizilsin
          if (flip) tris.push(...a, ...b, ...d); else tris.push(...a, ...d, ...b);
          colors.push(c);
        }
      };
      push(out[0], out[1], out[2]);
      if (out.length === 4) push(out[0], out[2], out[3]);
    };
    for (const raw of lines) {
      const p = raw.trim().split(/\s+/);
      if (!p[0]) continue;
      const type = p[0];
      if (type === '0') {
        if (p[1] === 'BFC') {
          const rest = p.slice(2);
          if (rest.includes('CERTIFY')) certified = !rest.includes('NOCERTIFY');
          if (rest.includes('CW')) ccw = false;
          if (rest.includes('CCW')) ccw = true;
          if (rest.includes('INVERTNEXT')) invertNext = true;
        }
        continue;
      }
      const c = col(parseInt(p[1], 10));
      if (type === '1') {
        const v = p.slice(2, 14).map(Number);
        const sub = p.slice(14).join(' ');
        const lm = [v[3], v[4], v[5], v[6], v[7], v[8], v[9], v[10], v[11]];
        const nm = [
          m[0] * lm[0] + m[1] * lm[3] + m[2] * lm[6], m[0] * lm[1] + m[1] * lm[4] + m[2] * lm[7], m[0] * lm[2] + m[1] * lm[5] + m[2] * lm[8],
          m[3] * lm[0] + m[4] * lm[3] + m[5] * lm[6], m[3] * lm[1] + m[4] * lm[4] + m[5] * lm[7], m[3] * lm[2] + m[4] * lm[5] + m[5] * lm[8],
          m[6] * lm[0] + m[7] * lm[3] + m[8] * lm[6], m[6] * lm[1] + m[7] * lm[4] + m[8] * lm[7], m[6] * lm[2] + m[7] * lm[5] + m[8] * lm[8],
        ];
        const nt = tp(v[0], v[1], v[2]);
        const det = lm[0] * (lm[4] * lm[8] - lm[5] * lm[7]) - lm[1] * (lm[3] * lm[8] - lm[5] * lm[6]) + lm[2] * (lm[3] * lm[7] - lm[4] * lm[6]);
        walk(sub, nm, nt, invert !== invertNext !== (det < 0), c, depth + 1);
        invertNext = false;
      } else if (type === '3' || type === '4') {
        const k = type === '3' ? 3 : 4;
        const pts = [];
        for (let i = 0; i < k; i++) pts.push(tp(+p[2 + i * 3], +p[3 + i * 3], +p[4 + i * 3]));
        emit(pts, c);
      }
    }
  };
  walk(name, I, [0, 0, 0], false, 16, 0);
  return { tris, colors, missing: [...missing] };
}

/**
 * Kaynaklı köşe birleştirme + kırılma açısına göre normal. Renge göre gruplanmış indeksli ağ döner.
 * @param {number[]} tris düz üçgen koordinatları (9 sayı / üçgen)
 * @param {number[]} colors üçgen başına renk kodu
 * @param {number} creaseDeg bu açıdan keskin kenarlar sert kalır
 */
export function smooth(tris, colors, creaseDeg) {
  const nT = tris.length / 9;
  const cosT = Math.cos((creaseDeg * Math.PI) / 180);
  const weld = new Map(), wpos = [];
  const corner = new Int32Array(nT * 3);
  const fn = new Float64Array(nT * 3), fa = new Float64Array(nT);
  const q = (v) => Math.round(v * 100);
  for (let t = 0; t < nT; t++) {
    const o = t * 9;
    for (let k = 0; k < 3; k++) {
      const x = tris[o + k * 3], y = tris[o + k * 3 + 1], z = tris[o + k * 3 + 2];
      const key = q(x) + ',' + q(y) + ',' + q(z);
      let id = weld.get(key);
      if (id === undefined) { id = wpos.length / 3; weld.set(key, id); wpos.push(x, y, z); }
      corner[t * 3 + k] = id;
    }
    const ux = tris[o + 3] - tris[o], uy = tris[o + 4] - tris[o + 1], uz = tris[o + 5] - tris[o + 2];
    const vx = tris[o + 6] - tris[o], vy = tris[o + 7] - tris[o + 1], vz = tris[o + 8] - tris[o + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    fa[t] = l / 2;
    if (l > 0) { fn[t * 3] = nx / l; fn[t * 3 + 1] = ny / l; fn[t * 3 + 2] = nz / l; }
  }
  const inc = Array.from({ length: wpos.length / 3 }, () => []);
  for (let t = 0; t < nT; t++) if (fa[t] > 1e-9) for (let k = 0; k < 3; k++) inc[corner[t * 3 + k]].push(t);

  const order = [...Array(nT).keys()].filter((t) => fa[t] > 1e-9).sort((a, b) => colors[a] - colors[b]);
  const vmap = new Map(), pos = [], nrm = [], idx = [], groups = [];
  for (const t of order) {
    const c = colors[t];
    const g = groups[groups.length - 1];
    if (!g || g.color !== c) groups.push({ color: c, start: idx.length, count: 0 });
    for (let k = 0; k < 3; k++) {
      const w = corner[t * 3 + k];
      let nx = 0, ny = 0, nz = 0;
      for (const f of inc[w]) {
        const d = fn[t * 3] * fn[f * 3] + fn[t * 3 + 1] * fn[f * 3 + 1] + fn[t * 3 + 2] * fn[f * 3 + 2];
        if (d >= cosT) { nx += fn[f * 3] * fa[f]; ny += fn[f * 3 + 1] * fa[f]; nz += fn[f * 3 + 2] * fa[f]; }
      }
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
      const key = w + ':' + Math.round(nx * 127) + ',' + Math.round(ny * 127) + ',' + Math.round(nz * 127);
      let id = vmap.get(key);
      if (id === undefined) { id = pos.length / 3; vmap.set(key, id); pos.push(wpos[w * 3], wpos[w * 3 + 1], wpos[w * 3 + 2]); nrm.push(nx, ny, nz); }
      idx.push(id);
    }
    groups[groups.length - 1].count += 3;
  }
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), idx: new Uint32Array(idx), groups };
}
