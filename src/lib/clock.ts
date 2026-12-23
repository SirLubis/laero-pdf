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
const MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

/** Bagian tanggal untuk kalender dan taskbar. */
export function dateParts(now: Date) {
  return {
    weekday: DAYS[now.getDay()],
    day: String(now.getDate()),
    month: `${MONTHS[now.getMonth()]} ${now.getFullYear()}`,
    short: `${two(now.getDate())}/${two(now.getMonth() + 1)}/${now.getFullYear()}`,
  };
}
