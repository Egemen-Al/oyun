// Resmi set dosyalarını (LDraw MPD) yapım sırasına göre parça listesine çevirir ve torbalara böler.

/** MPD'yi FILE bölümlerine ayırır. İlk dosya ana modeldir. */
export function parseMpd(text) {
  const files = new Map();
  let cur = null, first = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const m = line.match(/^0\s+FILE\s+(.+)$/);
    if (m) { cur = m[1].trim().toLowerCase().replace(/\\/g, '/'); files.set(cur, []); first ??= cur; continue; }
    if (/^0\s+NOFILE/.test(line)) { cur = null; continue; }
    if (cur) files.get(cur).push(line);
  }
  if (!first) { files.set('main', text.split(/\r?\n/)); first = 'main'; }
  return { main: first, files };
}

const mul = (a, b) => [
  a[0] * b[0] + a[1] * b[3] + a[2] * b[6], a[0] * b[1] + a[1] * b[4] + a[2] * b[7], a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
  a[3] * b[0] + a[4] * b[3] + a[5] * b[6], a[3] * b[1] + a[4] * b[4] + a[5] * b[7], a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
  a[6] * b[0] + a[7] * b[3] + a[8] * b[6], a[6] * b[1] + a[7] * b[4] + a[8] * b[7], a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
];

/**
 * Ana modeli alt modelleriyle açar. Her parça: { file, color, step, m }
 * m: 12 sayı — Y yukarı (LDraw'ın -Y'si) 3x3 dönüş (satır öncelikli) + öteleme, LDU.
 */
export function expandModel(mpd) {
  const out = [];
  let step = 0;
  const walk = (name, R, t, color, depth) => {
    const lines = mpd.files.get(name);
    if (!lines || depth > 30) return;
    for (const line of lines) {
      const p = line.split(/\s+/);
      if (p[0] === '0') { if (p[1] === 'STEP' || p[1] === 'ROTSTEP') step++; continue; }
      if (p[0] !== '1') continue;
      let c = parseInt(p[1], 10);
      if (c === 16 || c === 24) c = color;
      const v = p.slice(2, 14).map(Number);
      const sub = p.slice(14).join(' ').toLowerCase().replace(/\\/g, '/');
      const lr = [v[3], v[4], v[5], v[6], v[7], v[8], v[9], v[10], v[11]];
      const nR = mul(R, lr);
      const nt = [
        R[0] * v[0] + R[1] * v[1] + R[2] * v[2] + t[0],
        R[3] * v[0] + R[4] * v[1] + R[5] * v[2] + t[1],
        R[6] * v[0] + R[7] * v[1] + R[8] * v[2] + t[2],
      ];
      if (mpd.files.has(sub) && !sub.endsWith('.dat')) { walk(sub, nR, nt, c, depth + 1); continue; }
      // LDraw → Y yukarı: F·R·F ve F·t, F = diag(1,-1,-1)
      const F = [1, -1, -1];
      const m = [];
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) m.push(F[i] * nR[i * 3 + j] * F[j]);
      m.push(nt[0], -nt[1], -nt[2]);
      out.push({ file: sub, color: c, step, m });
    }
  };
  walk(mpd.main, [1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 0, 0], 16, 0);
  // -0'ları düzelt değil: testler toEqual ile -0 kabul ediyor; JSON'da zaten 0 yazılır
  return out;
}

/** Sete gömülü (çıkartmalı, desenli) parçalar başka setlerle karışmasın diye set numarasını alır */
export function partKey(num, file, embedded) {
  const base = file.replace(/\.dat$/, '').replace(/[^a-z0-9._-]+/gi, '_');
  return embedded.has(file) ? `${num}_${base}` : base;
}

/** Parçaları yaklaşık `target` parçalık torbalara, adım sınırlarında böler */
export function splitBags(items, target = 45) {
  const bags = [];
  let from = 0;
  for (let i = 1; i <= items.length; i++) {
    const boundary = i === items.length || items[i].step !== items[i - 1].step;
    const size = i - from;
    const noSteps = items.length && items[0].step === items[items.length - 1].step;
    if (i === items.length || (boundary && size >= target) || (noSteps && size >= target)) {
      bags.push({ from, to: i });
      from = i;
    }
  }
  // son torba çok küçükse bir öncekiyle birleşir
  if (bags.length > 1 && bags[bags.length - 1].to - bags[bags.length - 1].from < target / 4) {
    const last = bags.pop();
    bags[bags.length - 1].to = last.to;
  }
  return bags;
}
