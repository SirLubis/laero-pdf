import { expect, it } from 'vitest';
import { updates } from '../src/data/updates';
import { dateText } from '../src/lib/date';

it('menulis tanggal lengkap dalam Bahasa Indonesia', () => {
  expect(dateText('2026-12-24')).toBe('24 Desember 2026');
  expect(dateText('2027-01-05')).toBe('5 Januari 2027');
});

it('menolak tanggal yang tidak ada', () => {
  expect(() => dateText('2026-02-30')).toThrow();
  expect(() => dateText('24-12-2026')).toThrow();
});

it('kabar situs urut dari yang terbaru', () => {
  const dates = updates.map((u) => u.date);
  expect(dates.length).toBeGreaterThan(0);
  expect(dates).toEqual([...dates].sort().reverse());
});
