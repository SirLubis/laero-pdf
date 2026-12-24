export type ToolSlug = 'gabung' | 'pisah' | 'atur' | 'jpg-ke-pdf';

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
];

/** Alat yang halamannya sudah jadi. Ditambah satu per satu selama pengerjaan. */
export const ready: ToolSlug[] = ['gabung', 'pisah', 'atur'];
