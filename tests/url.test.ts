import { expect, test } from 'vitest';
import { pageUrl } from '../src/lib/url';

test('di akar situs, alamat halaman diawali satu garis miring', () => {
  expect(pageUrl('/', 'gabung')).toBe('/gabung/');
});

test('di dalam folder repositori, nama folder ikut di alamat', () => {
  expect(pageUrl('/nama-repo', 'gabung')).toBe('/nama-repo/gabung/');
  expect(pageUrl('/nama-repo/', 'gabung')).toBe('/nama-repo/gabung/');
});

test('tanpa nama halaman, hasilnya alamat beranda', () => {
  expect(pageUrl('/nama-repo', '')).toBe('/nama-repo/');
  expect(pageUrl('/', '')).toBe('/');
});
