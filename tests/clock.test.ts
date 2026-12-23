import { expect, test } from 'vitest';
import { handAngles, timeText, todayText } from '../src/lib/clock';

test('jarum jam menunjuk sudut yang benar pada pukul tiga tepat', () => {
  expect(handAngles(new Date(2026, 11, 24, 3, 0, 0))).toEqual({ hour: 90, minute: 0, second: 0 });
});

test('jarum jam bergeser pelan mengikuti menit dan detik', () => {
  expect(handAngles(new Date(2026, 11, 24, 18, 30, 15))).toEqual({ hour: 195, minute: 181.5, second: 90 });
});

test('waktu ditulis dua angka dengan titik', () => {
  expect(timeText(new Date(2026, 11, 24, 9, 5))).toBe('09.05');
});

test('tanggal hari ini ditulis lengkap dengan nama harinya', () => {
  expect(todayText(new Date(2026, 11, 24, 0, 30))).toBe('Kamis, 24 Desember 2026');
  expect(todayText(new Date(2027, 0, 3, 23, 59))).toBe('Minggu, 3 Januari 2027');
});
