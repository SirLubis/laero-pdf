import { expect, test } from 'vitest';
import { fileSize, isPdf, isTooLarge, moveItem } from '../src/lib/files';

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
