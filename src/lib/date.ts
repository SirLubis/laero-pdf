export const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

/** '2026-12-24' menjadi '24 Desember 2026'. Tanggal yang tidak ada ditolak. */
export function dateText(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso) {
    throw new Error(`Tanggal tidak dikenal: ${iso}`);
  }
  return `${day} ${MONTHS[month - 1]} ${year}`;
}
