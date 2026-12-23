import { defineConfig } from 'astro/config';

export default defineConfig({
  vite: {
    build: {
      // Jangan selipkan skrip ke dalam HTML: aturan keamanan (CSP) akan memblokirnya.
      assetsInlineLimit: 0,
    },
  },
});
