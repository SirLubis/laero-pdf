export interface Update {
  /** Tahun-bulan-tanggal, misalnya 2026-12-24. */
  date: string;
  text: string;
}

/** Kabar di beranda, yang terbaru di atas. Isi hanya dengan perubahan yang benar-benar terjadi. */
export const updates: Update[] = [
  {
    date: '2026-12-24',
    text: 'Perbaikan: halaman yang dibuang lewat Atur halaman dan Pisah PDF bisa masih tersimpan di dalam file hasil. Sekarang benar-benar hilang. Kalau pernah membuang halaman rahasia, buka lagi file hasilnya di Atur halaman lalu unduh ulang.',
  },
  { date: '2026-12-24', text: 'Alat kesembilan jadi: Tanda tangan. Gambar sendiri atau ambil dari foto, lalu taruh di PDF.' },
  { date: '2026-12-24', text: 'Alat kedelapan jadi: Watermark. Cocok untuk menandai draf atau salinan KTP.' },
  { date: '2026-12-24', text: 'Alat ketujuh jadi: Nomor halaman. Letak, gaya, dan halaman mulainya bisa diatur.' },
  { date: '2026-12-24', text: 'Alat keenam jadi: Kompres PDF. Ukuran hasilnya bisa kamu atur sendiri.' },
  { date: '2026-12-24', text: 'Alat kelima jadi: PDF ke JPG. Pilih halamannya, lalu unduh sebagai gambar.' },
  { date: '2026-12-24', text: 'Sekarang bisa dipakai tanpa internet, setelah situs ini pernah dibuka sekali.' },
  { date: '2026-12-24', text: 'Situs ini sekarang punya nama: LAero PDF.' },
  { date: '2026-12-24', text: 'Alat keempat jadi: JPG/PNG ke PDF. Foto dari HP otomatis tegak, dan catatan lokasinya ikut dibuang.' },
  { date: '2026-12-24', text: 'Alat ketiga jadi: Atur halaman. Bisa mengurutkan, memutar, dan menghapus halaman.' },
  { date: '2026-12-24', text: 'Alat kedua jadi: Pisah PDF, lengkap dengan gambar tiap halamannya.' },
  { date: '2026-12-24', text: 'Alat pertama jadi: Gabung PDF.' },
  { date: '2026-12-24', text: 'Semua ikon diganti jadi ikon 3D mengilap. Ada juga jam di atas dan bagian Tanya Jawab.' },
  { date: '2026-12-24', text: 'Tampilan situs diganti ke gaya Frutiger Aero, lengkap dengan danau, gedung kaca, dan ikan di dalam gelembung.' },
  { date: '2026-12-23', text: 'Situs mulai dibuat. Beranda jadi lebih dulu, alat-alatnya menyusul satu per satu.' },
];
