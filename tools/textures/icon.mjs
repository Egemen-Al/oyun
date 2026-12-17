// Ana ekran simgesi: lacivert zemin üstünde 16x16 piksel kar tanesi.
import { PNG } from 'pngjs';
import fs from 'node:fs';
const P = [
  '................', '.......##.......', '....#..##..#....', '.....#.##.#.....', '......####......', '.#.....##.....#.',
  '..#...####...#..', '.##############.', '.##############.', '..#...####...#..', '.#.....##.....#.', '......####......',
  '.....#.##.#.....', '....#..##..#....', '.......##.......', '................',
];
for (const size of [192, 512]) {
  const png = new PNG({ width: size, height: size });
  const s = size / 20;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const px = Math.floor(x / s) - 2, py = Math.floor(y / s) - 2;
    const on = px >= 0 && py >= 0 && px < 16 && py < 16 && P[py][px] === '#';
    const t = y / size;
    const bg = [Math.round(20 + 20 * t), Math.round(26 + 30 * t), Math.round(46 + 50 * t)];
    png.data.set(on ? [238, 244, 255, 255] : [...bg, 255], (y * size + x) * 4);
  }
  fs.writeFileSync(`public/simge-${size}.png`, PNG.sync.write(png));
}
fs.writeFileSync('public/manifest.webmanifest', JSON.stringify({
  name: 'Kış', short_name: 'Kış', start_url: './', scope: './', display: 'fullscreen', background_color: '#151a2e', theme_color: '#151a2e',
  icons: [{ src: 'simge-192.png', sizes: '192x192', type: 'image/png' }, { src: 'simge-512.png', sizes: '512x512', type: 'image/png' }],
}, null, 1));
