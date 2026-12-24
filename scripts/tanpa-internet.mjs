// Membuat dist/sw.js setelah situs selesai dibangun: skrip yang menyimpan situs di perangkat pengunjung.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Tidak perlu disimpan: teks lisensi, dan cadangan untuk browser tanpa WebAssembly. */
const SKIP = /(^sw\.js|\/LICENSE[^/]*|_nowasm_fallback\.js)$/;

const sha256 = (data) => createHash('sha256').update(data).digest('base64');

/**
 * Daftar [alamat, sidik isi] semua berkas situs, dan nama versi yang berubah kalau isinya berubah.
 * @param {string} dir
 * @param {string} base
 * @returns {{ version: string, files: [string, string][] }}
 */
export function offlineFiles(dir, base) {
  const files = readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .map((path) => [path, path.slice(join(dir, '/').length).replaceAll('\\', '/')])
    .filter(([, name]) => !SKIP.test(name))
    .map(([path, name]) => [
      `${base}/${name.replace(/(^|\/)index\.html$/, '$1')}`,
      `sha256-${sha256(readFileSync(path))}`,
    ])
    .sort(([a], [b]) => (a < b ? -1 : 1));
  return { version: sha256(JSON.stringify(files)).replace(/\W/g, '').slice(0, 12), files };
}

/** Bagian yang dipasang di astro.config.mjs. */
export function tanpaInternet(base) {
  return {
    name: 'tanpa-internet',
    hooks: {
      'astro:build:done'({ dir }) {
        const out = fileURLToPath(dir);
        const { version, files } = offlineFiles(out, base);
        const code = readFileSync(new URL('../src/sw.js', import.meta.url), 'utf8');
        writeFileSync(join(out, 'sw.js'), `const VERSION = '${version}';\nconst FILES = ${JSON.stringify(files)};\n${code}`);
      },
    },
  };
}
