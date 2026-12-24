# Rancangan: website alat PDF bertema Frutiger Aero

Tanggal: 23 Desember 2026. Status: disetujui.
Nama situs: **LAero PDF** (dipilih pemilik proyek, 24 Desember 2026).

## 1. Untuk apa

Alat PDF untuk kebutuhan nyata, seperti mengurus PDF tugas, dipakai sendiri dan teman, lalu dipublikasikan atau dipajang di portofolio. Privasi dan keamanan adalah prioritas utama: **file tidak pernah keluar dari perangkat pengguna.**

## 2. Sasaran

**Dikerjakan di versi pertama**
- Beranda dengan empat kartu alat
- Gabung PDF
- Pisah / ambil halaman
- Atur halaman (urutkan, putar, hapus)
- JPG/PNG ke PDF
- Nyaman di laptop (prioritas) dan HP
- Antarmuka Bahasa Indonesia
- Online di GitHub Pages

**Menyusul**
- Bisa dipakai tanpa internet (setelah empat alat jalan)
- Bahasa Inggris (saat masuk portofolio)
- Kompres PDF
- Akun dan database (pemilik proyek minta diingatkan)

**Bukan sasaran:** login, pembayaran, iklan, pelacak pengunjung, unggah file ke server, konversi Word/Excel, OCR.

**Dianggap gagal kalau:** ada file yang terkirim ke server, hasil PDF rusak, teks susah dibaca karena hiasan, patah-patah di HP, atau terlihat seperti salinan iLovePDF (nama, logo, atau tata letaknya).

## 3. Batasan

- Biaya nol. Akun GitHub gratis berarti repositori publik.
- GitHub Pages tidak mendukung *custom headers*.
- Secepatnya, tanpa tanggal pasti.
- Claude menulis kode sambil menjelaskan, pemilik proyek mencoba dan memberi masukan.

## 4. Pendekatan yang dipertimbangkan

| Cara | Kelebihan | Kekurangan |
|---|---|---|
| A. HTML/CSS/JS biasa | Paling mudah dipahami | Menu dan tema diulang di tiap halaman |
| **B. Astro (dipilih)** | Bagian bersama dibuat sekali, ringan, mudah menambah alat | Ada langkah pemasangan |
| C. Next.js (React) | Populer di industri | Terlalu besar, lebih banyak ketergantungan |

B dipilih karena tema yang penuh hiasan dipakai berulang dan alatnya akan bertambah.

## 5. Halaman dan alur

Halaman: Beranda, Gabung, Pisah, Atur Halaman, JPG ke PDF.

Beranda: nama, janji "File kamu tidak ke mana-mana", empat kartu alat.

Alur tiap alat: pilih atau seret file → pratinjau → atur → proses → unduh. Selalu ada tombol kembali ke beranda.

| Alat | Masukan | Yang bisa diatur | Hasil |
|---|---|---|---|
| Gabung | 2 PDF atau lebih | Urutan file | 1 PDF |
| Pisah | 1 PDF | Pilih halaman | 1 PDF berisi halaman terpilih |
| Atur halaman | 1 PDF | Urutkan, putar, hapus | 1 PDF |
| JPG/PNG ke PDF | 1 gambar atau lebih | Urutan, ukuran A4 atau seukuran gambar | 1 PDF |

Mengurutkan harus bisa lewat seret (laptop) dan tombol naik/turun (HP dan keyboard).

## 6. Tampilan

Frutiger Aero penuh nostalgia: langit biru, hijau segar, panel kaca, tombol mengilap, gelembung. Semua gambar dan ikon buatan sendiri atau berlisensi bebas.

Aturan agar tetap seimbang:
- Area kerja file memakai panel terang dengan kontras teks yang cukup.
- Di HP, efek buram dan gelembung dikurangi.
- Animasi dimatikan kalau pengguna memilih "kurangi gerakan" di perangkatnya.

## 7. Teknis dan keamanan

- Astro, dibangun dan diterbitkan otomatis lewat GitHub Actions.
- PDF diolah dengan `@cantoo/pdf-lib` (turunan pdf-lib yang masih dirilis). Pratinjau dengan PDF.js dari Mozilla, evaluasi skrip dimatikan.
- Semua pustaka, font, dan ikon ikut di dalam situs, tanpa CDN.
- *Content Security Policy* lewat tag meta yang melarang koneksi ke situs lain.
- Versi pustaka dikunci, dicek dengan `npm audit` sebelum terbit.
- Nama file dan isi file tidak pernah ditampilkan sebagai HTML.
- File rusak atau terkunci kata sandi ditolak dengan pesan yang jelas.
- File total di atas 100 MB diberi peringatan bahwa perangkat bisa lambat.

## 8. Urutan pengerjaan dan cara mengecek

1. Beranda dan tema
2. Gabung
3. Pisah
4. Atur halaman
5. JPG/PNG ke PDF
6. Terbit ke GitHub Pages
7. Mode tanpa internet

Tiap alat dianggap selesai kalau: hasil unduhan terbuka dengan benar, jumlah dan urutan halaman sesuai, berjalan di layar laptop dan HP, dan tidak ada data file yang terkirim lewat jaringan.

## 9. Diserahkan ke pembuat

Susunan folder, bentuk komponen, palet warna persis, cara membuat gelembung, dan teks tombol.
