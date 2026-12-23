import { expect, test } from 'vitest';
import { close, emptyDesk, front, minimize, open, showDesktop, toggle } from '../src/lib/desk';

const two = open(open(emptyDesk, 'alat'), 'aman');

test('jendela yang baru dibuka berada paling depan', () => {
  expect(front(two)).toBe('aman');
  expect(two.tasks).toEqual(['alat', 'aman']);
});

test('membuka jendela yang sudah terbuka memindahkannya ke depan tanpa tombol ganda', () => {
  const desk = open(two, 'alat');
  expect(front(desk)).toBe('alat');
  expect(desk.stack).toEqual(['aman', 'alat']);
  expect(desk.tasks).toEqual(['alat', 'aman']);
});

test('jendela yang dikecilkan hilang dari layar tapi tetap ada di taskbar', () => {
  const desk = minimize(two, 'aman');
  expect(desk.stack).toEqual(['alat']);
  expect(desk.tasks).toEqual(['alat', 'aman']);
});

test('jendela yang ditutup hilang dari layar dan taskbar', () => {
  const desk = close(two, 'aman');
  expect(desk.stack).toEqual(['alat']);
  expect(desk.tasks).toEqual(['alat']);
});

test('tombol taskbar mengecilkan jendela terdepan dan memunculkan yang lain', () => {
  expect(toggle(two, 'aman').stack).toEqual(['alat']);
  expect(front(toggle(two, 'alat'))).toBe('alat');
  expect(front(toggle(minimize(two, 'aman'), 'aman'))).toBe('aman');
});

test('tampilkan desktop mengecilkan semua, lalu mengembalikan urutan semula', () => {
  const arranged = open(two, 'alat');
  const cleared = showDesktop(arranged);
  expect(cleared.stack).toEqual([]);
  expect(cleared.tasks).toEqual(['alat', 'aman']);
  expect(showDesktop(cleared).stack).toEqual(['aman', 'alat']);
});

test('tampilkan desktop tidak memunculkan lagi jendela yang sudah ditutup', () => {
  const desk = close(showDesktop(two), 'aman');
  expect(showDesktop(desk).stack).toEqual(['alat']);
});
