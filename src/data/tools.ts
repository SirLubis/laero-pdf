export type ToolSlug = 'gabung' | 'pisah' | 'atur' | 'jpg-ke-pdf' | 'pdf-ke-jpg' | 'kompres' | 'nomor' | 'watermark' | 'tanda-tangan';

export interface Tool {
  slug: ToolSlug;
  title: string;
  description: string;
}

/** Daftar alat di beranda. Urutan di sini = urutan kartu. */
export const tools: Tool[] = [
  {
    slug: 'gabung',
    title: 'Gabung PDF',
    description: 'Satukan beberapa PDF jadi satu file.',
  },
  {
    slug: 'pisah',
    title: 'Pisah PDF',
    description: 'Ambil halaman yang kamu perlukan saja.',
  },
  {
    slug: 'atur',
    title: 'Atur halaman',
    description: 'Urutkan, putar, atau hapus halaman.',
  },
  {
    slug: 'jpg-ke-pdf',
    title: 'JPG/PNG ke PDF',
    description: 'Ubah foto atau gambar jadi PDF.',
  },
  {
    slug: 'pdf-ke-jpg',
    title: 'PDF ke JPG',
    description: 'Ubah halaman PDF jadi gambar.',
  },
  {
    slug: 'kompres',
    title: 'Kompres PDF',
    description: 'Kecilkan ukuran PDF yang terlalu besar.',
  },
  {
    slug: 'nomor',
    title: 'Nomor halaman',
    description: 'Beri nomor di tiap halaman PDF.',
  },
  {
    slug: 'watermark',
    title: 'Watermark',
    description: 'Beri tulisan samar seperti DRAF di PDF.',
  },
  {
    slug: 'tanda-tangan',
    title: 'Tanda tangan',
    description: 'Tanda tangani PDF dengan jari, mouse, atau foto.',
  },
];
