import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync, readdirSync } from 'node:fs';

// Veri dosyaları değişince adresleri değişsin (GitHub Pages 10 dk önbellek tutar)
const h = createHash('sha1');
for (const f of ['public/world/region.json', 'public/textures/atlas.json', 'public/textures/approvals.json', 'public/lego/parts.json', 'public/lego/colors.json', 'public/lego/sets.json', ...(existsSync('public/lego/sets') ? readdirSync('public/lego/sets').filter((f) => f.endsWith('.json')).map((f) => 'public/lego/sets/' + f) : [])]) if (existsSync(f)) h.update(readFileSync(f));
const VERI = h.digest('hex').slice(0, 10);

export default defineConfig({
  base: './',
  define: { __VERI__: JSON.stringify(VERI) },
  build: {
    // eski iPad'ler (iPadOS 15) de açabilsin
    target: ['es2020', 'safari15'],
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        galeri: resolve(__dirname, 'galeri.html'),
      },
    },
  },
  test: { environment: 'node' },
});
