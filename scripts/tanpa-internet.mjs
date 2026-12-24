// Membuat dist/sw.js setelah situs selesai dibangun: skrip yang menyimpan situs di perangkat pengunjung.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Tidak perlu disimpan: teks lisensi, dan cadangan untuk browser tanpa WebAssembly. */
const SKIP = /(^sw\.js|\.pack|\/LICENSE[^/]*|_nowasm_fallback\.js)$/;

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

/**
 * Menggabung ratusan berkas kecil PDF.js jadi satu paket, supaya kunjungan pertama tidak kena batas
 * jumlah permintaan GitHub Pages. Baris pertamanya daftar [alamat, panjang], sisanya isi berkas berurutan.
 * @param {string} dir
 * @param {string} base
 * @param {[string, string][]} files
 */
export function pack(dir, base, files) {
  const entries = files
    .filter(([url]) => url.startsWith(`${base}/pdfjs/`))
    .map(([url]) => /** @type {const} */ ([url, readFileSync(join(dir, url.slice(base.length)))]));
  const list = entries.map(([url, data]) => [url, data.length]);
  return Buffer.concat([Buffer.from(`${JSON.stringify(list)}\n`), ...entries.map(([, data]) => data)]);
}

/** Bagian yang dipasang di astro.config.mjs. */
export function tanpaInternet(base) {
  return {
    name: 'tanpa-internet',
    hooks: {
      'astro:build:done'({ dir }) {
        const out = fileURLToPath(dir);
        const { version, files } = offlineFiles(out, base);
        const packed = pack(out, base, files);
        const hash = sha256(packed);
        const name = `pdfjs-${hash.replace(/\W/g, '').slice(0, 8)}.pack`;
        writeFileSync(join(out, name), packed);
        const values = { VERSION: version, PACK: [`${base}/${name}`, `sha256-${hash}`], FILES: files };
        const code = readFileSync(new URL('../src/sw.js', import.meta.url), 'utf8');
        const constants = Object.entries(values).map(([key, value]) => `const ${key} = ${JSON.stringify(value)};\n`);
        writeFileSync(join(out, 'sw.js'), constants.join('') + code);
      },
    },
  };
}
