# LAero PDF

Alat PDF bertema Frutiger Aero yang bekerja langsung di browser: https://sirlubis.github.io/laero-pdf/

**File kamu tidak ke mana-mana.** Semua file diolah di perangkatmu sendiri. Situs ini tidak punya server yang menerima file, akun, iklan, atau pelacak.

## Alatnya

- **Gabung PDF**: satukan beberapa PDF jadi satu file.
- **Pisah PDF**: ambil halaman yang diperlukan saja.
- **Atur halaman**: urutkan, putar, atau hapus halaman.
- **JPG/PNG ke PDF**: ubah foto atau gambar jadi PDF.
- **PDF ke JPG**: ubah halaman PDF jadi gambar.
- **Kompres PDF**: kecilkan ukuran PDF dengan mengecilkan gambar di dalamnya.
- **Nomor halaman**: beri nomor di tiap halaman PDF.
- **Watermark**: beri tulisan samar di atas halaman PDF.
- **Tanda tangan**: gambar tanda tangan atau ambil dari foto, lalu taruh di PDF.

PDF yang dikunci kata sandi belum bisa diolah. Setelah pernah dibuka sekali, situsnya bisa dipakai tanpa internet.

## Menjalankan di komputer sendiri

Butuh [Node.js](https://nodejs.org/) versi 22.23.4 atau lebih baru.

```sh
npm ci --ignore-scripts
npm run build
npm run preview
```

Lalu buka http://localhost:4321/laero-pdf/. Untuk menjalankan tesnya: `npm test`.

## Susunan folder

| Folder | Isi |
|---|---|
| `src/pages` | Satu berkas untuk tiap halaman |
| `src/scripts` | Yang terjadi saat tombol ditekan atau file dijatuhkan |
| `src/lib` | Pengolah PDF dan gambar |
| `src/data` | Daftar alat dan kabar terbaru |
| `tests` | Tes otomatis |
| `scripts` | Pembuat latar, ikon, dan daftar berkas untuk mode tanpa internet |
| `docs` | Rancangan, rencana, dan kredit foto |

## Dibuat dengan

[Astro](https://astro.build/), [@cantoo/pdf-lib](https://www.npmjs.com/package/@cantoo/pdf-lib), dan [PDF.js](https://mozilla.github.io/pdf.js/). Fotonya dari Unsplash, daftarnya ada di [docs/kredit-foto.md](docs/kredit-foto.md). Kodenya ditulis dengan bantuan Claude.
