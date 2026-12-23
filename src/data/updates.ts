export interface Update {
  /** Tahun-bulan-tanggal, misalnya 2026-12-24. */
  date: string;
  text: string;
}

/** Kabar di beranda, yang terbaru di atas. Isi hanya dengan perubahan yang benar-benar terjadi. */
export const updates: Update[] = [
  { date: '2026-12-24', text: 'Tampilan situs diganti ke gaya web tahun 2000-an, lengkap dengan maskot.' },
  { date: '2026-12-23', text: 'Situs mulai dibuat. Beranda jadi lebih dulu, alat-alatnya menyusul satu per satu.' },
];
