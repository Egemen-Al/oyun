import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  base: './',
  build: {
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
