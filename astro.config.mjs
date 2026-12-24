import { cpSync, rmSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import { tanpaInternet } from './scripts/tanpa-internet.mjs';

const base = '/laero-pdf';

/** Menyalin berkas pendukung PDF.js ke dalam situs, supaya tidak perlu diambil dari situs lain. */
const pdfjsFiles = {
  name: 'berkas-pdfjs',
  hooks: {
    'astro:config:setup'() {
      const from = new URL('./node_modules/pdfjs-dist/', import.meta.url);
      const to = new URL('./public/pdfjs/', import.meta.url);
      rmSync(to, { recursive: true, force: true });
      for (const folder of ['cmaps', 'iccs', 'standard_fonts', 'wasm']) {
        cpSync(new URL(`${folder}/`, from), new URL(`${folder}/`, to), {
          recursive: true,
          // QuickJS hanya untuk menjalankan skrip di dalam PDF, dan itu tidak dipakai di sini.
          filter: (path) => !/quickjs/i.test(path),
        });
      }
    },
  },
};

export default defineConfig({
  // Alamat situsnya: https://sirlubis.github.io/laero-pdf/
  site: 'https://sirlubis.github.io',
  base,
  integrations: [pdfjsFiles, tanpaInternet(base)],
  vite: {
    build: {
      // Jangan selipkan skrip ke dalam HTML: aturan keamanan (CSP) akan memblokirnya.
      assetsInlineLimit: 0,
    },
  },
});
