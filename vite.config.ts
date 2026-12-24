import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { defineConfig, type Plugin } from 'vite';

/** Tanam ikon tab ke dalam HTML supaya tetap tampil saat file dibuka langsung dari disk. */
const inlineIcon = (): Plugin => ({
  name: 'inline-icon',
  transformIndexHtml: (html) =>
    html.replace(
      './favicon.svg',
      () => `data:image/svg+xml,${encodeURIComponent(readFileSync('public/favicon.svg', 'utf8').trim())}`,
    ),
});

// Hasil build satu index.html yang memuat semuanya: font, gaya, kode, dan worker.
export default defineConfig({ base: './', plugins: [react(), inlineIcon(), viteSingleFile()] });
