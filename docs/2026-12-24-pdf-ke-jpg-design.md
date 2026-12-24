# PDF ke JPG: rancangan singkat

Disetujui pemilik proyek pada 24 Desember 2026.

**Tujuan.** Mengubah halaman PDF jadi gambar JPG, misalnya untuk dikirim lewat chat atau ditempel di presentasi.

**Yang dilihat pengguna**

- Memilih satu PDF. Semua halaman langsung tercentang, dan halaman yang tidak perlu tinggal dilepas centangnya.
- Ketajaman: **Biasa** (150 dpi, untuk chat) atau **Tajam** (300 dpi, untuk dicetak). Bawaannya Biasa.
- Satu halaman diunduh sebagai `halaman-01.jpg`. Lebih dari satu dibungkus dalam `halaman-jpg.zip`.
- Selama proses ada tulisan "Halaman 3 dari 12" dan tombol **Batalkan**.
- PDF terkunci atau rusak ditolak dengan pesan yang sama seperti alat lain.
- Ikon 3D baru, kartu di beranda, dan menu. Kartu kelima selebar dua kartu supaya tidak ada ruang kosong.

**Batasan.** Semua aturan di `2026-12-23-web-alat-pdf-design.md` tetap berlaku: tidak ada file yang dikirim, tanpa paket tambahan, tanpa CDN, bisa tanpa internet, nyaman di HP 360 px.

**Bukan tujuan.** PNG, memilih angka dpi sendiri, beberapa PDF sekaligus, menyalin tulisan dari gambar.

**Pilihan yang dipertimbangkan**

| Cara | Untung rugi |
|---|---|
| Satu file ZIP (dipilih) | Satu unduhan yang pasti jalan. Filenya harus dibuka dulu. |
| Unduh gambar satu per satu | Tidak perlu membuka ZIP, tapi browser sering memblokir banyak unduhan, terutama di HP. |

**Diserahkan ke pembuat.** ZIP dibuat tanpa kompresi, karena JPG sudah padat. Halaman raksasa dikecilkan dengan batas yang sama seperti JPG/PNG ke PDF (`shrink`).
