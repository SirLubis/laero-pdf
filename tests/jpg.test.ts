import { expect, test } from 'vitest';
import { jpgName, jpgSize } from '../src/lib/jpg';

test('kertas A4: Biasa 150 dpi, Tajam 300 dpi', () => {
  expect(jpgSize(595.28, 841.89, 'biasa')).toEqual({ width: 1240, height: 1753 });
  expect(jpgSize(595.28, 841.89, 'tajam')).toEqual({ width: 2480, height: 3507 });
});

test('halaman raksasa dikecilkan supaya HP sanggup, bentuknya tetap', () => {
  const { width, height } = jpgSize(3370, 2384, 'tajam');
  expect(width * height).toBeLessThanOrEqual(4096 * 4096);
  expect(width / height).toBeCloseTo(3370 / 2384, 2);
});

test('nomor di nama file sama panjang, supaya urutannya benar di folder', () => {
  expect(jpgName(0, 12)).toBe('halaman-01.jpg');
  expect(jpgName(0, 1)).toBe('halaman-01.jpg');
  expect(jpgName(6, 300)).toBe('halaman-007.jpg');
});
