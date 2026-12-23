import { expect, test } from 'vitest';
import { dateParts, handAngles, timeText } from '../src/lib/clock';

test('jarum jam menunjuk sudut yang benar pada pukul tiga tepat', () => {
  expect(handAngles(new Date(2026, 11, 24, 3, 0, 0))).toEqual({ hour: 90, minute: 0, second: 0 });
});

test('jarum jam bergeser pelan mengikuti menit dan detik', () => {
  expect(handAngles(new Date(2026, 11, 24, 18, 30, 15))).toEqual({ hour: 195, minute: 181.5, second: 90 });
});

test('waktu ditulis dua angka dengan titik', () => {
  expect(timeText(new Date(2026, 11, 24, 9, 5))).toBe('09.05');
});

test('tanggal ditulis dalam Bahasa Indonesia', () => {
  expect(dateParts(new Date(2026, 11, 24))).toEqual({
    weekday: 'Kamis',
    day: '24',
    month: 'Desember 2026',
    short: '24/12/2026',
  });
});
