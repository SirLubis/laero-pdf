import { expect, test } from 'vitest';
import { fileSize, isPdf, isTooLarge, moveItem, parseSize, sliderPosition, sliderSize, splitSize } from '../src/lib/files';

const MB = 1024 * 1024;

test('peringatan muncul kalau total file lebih dari 100 MB', () => {
  expect(isTooLarge([100 * MB])).toBe(false);
  expect(isTooLarge([100 * MB + 1])).toBe(true);
  expect(isTooLarge([60 * MB, 40 * MB, 1])).toBe(true);
  expect(isTooLarge([])).toBe(false);
});

test('ukuran file ditulis dengan koma', () => {
  expect(fileSize(0)).toBe('0 KB');
  expect(fileSize(1)).toBe('1 KB');
  expect(fileSize(820 * 1024)).toBe('820 KB');
  expect(fileSize(1.25 * MB)).toBe('1,3 MB');
  expect(fileSize(1024 * 1023.8)).toBe('1,0 MB');
});

test('PDF dikenali dari jenisnya atau dari akhiran namanya', () => {
  expect(isPdf({ name: 'tugas.pdf', type: '' })).toBe(true);
  expect(isPdf({ name: 'TUGAS.PDF', type: '' })).toBe(true);
  expect(isPdf({ name: 'tanpa-akhiran', type: 'application/pdf' })).toBe(true);
  expect(isPdf({ name: 'foto.jpg', type: 'image/jpeg' })).toBe(false);
  expect(isPdf({ name: 'pdf', type: '' })).toBe(false);
});

test('memindah satu isi daftar tidak mengubah daftar aslinya', () => {
  const list = ['a', 'b', 'c', 'd'];
  expect(moveItem(list, 0, 2)).toEqual(['b', 'c', 'a', 'd']);
  expect(moveItem(list, 3, 0)).toEqual(['d', 'a', 'b', 'c']);
  expect(moveItem(list, 1, 1)).toEqual(['a', 'b', 'c', 'd']);
  expect(moveItem(list, 0, 9)).toEqual(['b', 'c', 'd', 'a']);
  expect(list).toEqual(['a', 'b', 'c', 'd']);
});

test('ukuran yang diketik dibaca dengan koma maupun titik', () => {
  expect(parseSize('1,5', 'MB')).toBe(1.5 * 1024 * 1024);
  expect(parseSize(' 500 ', 'KB')).toBe(500 * 1024);
  expect(parseSize('0.25', 'MB')).toBe(0.25 * 1024 * 1024);
  for (const text of ['', '0', '-3', 'dua', '1,2,3', '1e3']) expect(parseSize(text, 'MB')).toBeUndefined();
});

test('penggeser menghasilkan ukuran bulat, dari kecil sampai hampir sebesar aslinya', () => {
  const original = 30 * 1024 * 1024;
  const sizes = Array.from({ length: 101 }, (_, i) => sliderSize(i, original));
  expect(sizes[0]).toBeLessThan(original * 0.03);
  expect(sizes[100]).toBeLessThan(original);
  expect(sizes[100]).toBeGreaterThan(original * 0.9);
  expect([...sizes].sort((a, b) => a - b)).toEqual(sizes);
  // Angka di kotaknya persis sama dengan ukuran yang dikejar.
  for (const size of sizes) {
    const { text, unit } = splitSize(size);
    expect(parseSize(text, unit)).toBe(size);
  }
  expect(sliderPosition(sizes[40], original)).toBeCloseTo(40, 0);
  expect(sliderPosition(1, original)).toBe(0);
  expect(sliderPosition(original * 2, original)).toBe(100);
});

test('penggeser tetap masuk akal untuk file yang sangat kecil', () => {
  const sizes = Array.from({ length: 101 }, (_, i) => sliderSize(i, 11_000));
  expect(sizes[0]).toBeGreaterThan(0);
  expect(sizes[100]).toBeLessThan(11_000);
  expect([...sizes].sort((a, b) => a - b)).toEqual(sizes);
});
