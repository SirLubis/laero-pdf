import { MONTHS } from './date';

/** Sudut jarum jam dalam derajat, dihitung dari angka 12. */
export function handAngles(now: Date) {
  const minutes = now.getMinutes();
  const seconds = now.getSeconds();
  return {
    hour: (now.getHours() % 12) * 30 + minutes * 0.5,
    minute: minutes * 6 + seconds * 0.1,
    second: seconds * 6,
  };
}

const two = (n: number) => String(n).padStart(2, '0');

/** Contoh: 09.05 */
export function timeText(now: Date): string {
  return `${two(now.getHours())}.${two(now.getMinutes())}`;
}

const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

/** Contoh: Kamis, 24 Desember 2026 */
export function todayText(now: Date): string {
  return `${DAYS[now.getDay()]}, ${now.getDate()} ${MONTHS[now.getMonth()]} ${now.getFullYear()}`;
}
