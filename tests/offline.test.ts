import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { offlineFiles, pack } from '../scripts/tanpa-internet.mjs';

let dir: string;
const put = (name: string, text: string) => {
  mkdirSync(dirname(join(dir, name)), { recursive: true });
  writeFileSync(join(dir, name), text);
};
const urls = () => offlineFiles(dir, '/laero-pdf').files.map(([url]) => url);

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'laero-'));
  put('index.html', 'beranda');
  put('gabung/index.html', 'gabung');
  put('_astro/a.js', 'skrip');
});
afterEach(() => rmSync(dir, { recursive: true }));

test('semua berkas masuk daftar, halaman dicatat dengan alamat foldernya', () => {
  expect(urls()).toEqual(['/laero-pdf/', '/laero-pdf/_astro/a.js', '/laero-pdf/gabung/']);
});

test('lisensi, cadangan tanpa WebAssembly, dan sw.js sendiri tidak ikut disimpan', () => {
  put('sw.js', 'lama');
  put('pdfjs/wasm/LICENSE_JBIG2', 'lisensi');
  put('pdfjs/wasm/jbig2_nowasm_fallback.js', 'cadangan');
  put('pdfjs/wasm/jbig2.wasm', 'wasm');
  expect(urls()).toContain('/laero-pdf/pdfjs/wasm/jbig2.wasm');
  expect(urls()).toHaveLength(4);
});

test('tiap berkas punya sidik isi, supaya salinan yang salah ditolak browser', () => {
  const [, hash] = offlineFiles(dir, '/laero-pdf').files[1];
  expect(hash).toBe(`sha256-${createHash('sha256').update('skrip').digest('base64')}`);
});

test('nama versi hanya berubah kalau isi situs berubah', () => {
  const first = offlineFiles(dir, '/laero-pdf').version;
  expect(offlineFiles(dir, '/laero-pdf').version).toBe(first);
  put('gabung/index.html', 'gabung baru');
  expect(offlineFiles(dir, '/laero-pdf').version).not.toBe(first);
});

test('berkas PDF.js digabung jadi satu paket, supaya kunjungan pertama tidak mengunduh ratusan berkas', () => {
  put('pdfjs/cmaps/a.bcmap', 'huruf');
  put('pdfjs/wasm/b.wasm', 'mesin é');
  const packed = Buffer.from(pack(dir, '/laero-pdf', offlineFiles(dir, '/laero-pdf').files));
  const end = packed.indexOf('\n');
  expect(JSON.parse(packed.subarray(0, end).toString())).toEqual([
    ['/laero-pdf/pdfjs/cmaps/a.bcmap', 5],
    ['/laero-pdf/pdfjs/wasm/b.wasm', 8],
  ]);
  expect(packed.subarray(end + 1).toString()).toBe('hurufmesin é');
});
