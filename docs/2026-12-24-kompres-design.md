# Kompres PDF: rancangan singkat

Disetujui pemilik proyek pada 24 Desember 2026.

**Tujuan.** Mengecilkan PDF yang ditolak formulir atau terlalu besar untuk dikirim.

**Yang dilihat pengguna**

- Memilih satu PDF, lalu memilih **Seimbang** (bawaan) atau **Paling kecil**, lalu menekan **Kompres**.
- Hasilnya ditampilkan dulu, misalnya "8,2 MB jadi 1,9 MB, lebih kecil 77%", baru diunduh lewat **Unduh PDF**.
- Kalau tidak bisa lebih kecil: "File ini sudah ringkas", tanpa file unduhan.
- Selama proses ada tulisan kemajuan dan tombol **Batalkan**.
- Ikon 3D baru dan kartu keenam di beranda.

**Batasan.** Semua aturan di `2026-12-23-web-alat-pdf-design.md` tetap berlaku.

**Bukan tujuan.** Target ukuran seperti "maksimal 2 MB", beberapa file sekaligus, pratinjau mutu.

**Pilihan yang dipertimbangkan**

| Cara | Untung rugi |
|---|---|
| Kecilkan gambar di dalam PDF (dipilih) | Tulisan tetap tajam dan bisa disalin. Jenis gambarnya bermacam-macam. |
| Ubah tiap halaman jadi gambar | Mudah, tapi tulisan hilang dan PDF tulisan membengkak (518 KB jadi 50 MB). |

**Diserahkan ke pembuat**

- Seimbang = 150 dpi, mutu JPEG 0,75. Paling kecil = 110 dpi, mutu 0,65. Dpi dihitung dari ukuran gambar saat tampil di halaman, bukan dari ukuran halamannya.
- Dibiarkan apa adanya: CMYK, warna indeks, hitam putih 1 bit, JPEG 2000, JBIG2, topeng, dan gambar yang tidak jadi lebih kecil minimal 10%.
- PDF bertanda tangan digital diberi peringatan.

## Perubahan setelah dicoba pemilik (24 Desember 2026)

Pemilik minta ukuran hasilnya bisa diatur bebas dengan penggeser, seperti di 11zon. Ini menggantikan pilihan Seimbang dan Paling kecil, dan target ukuran tidak lagi termasuk "Bukan tujuan".

- Penggeser menunjukkan ukuran jadinya (KB atau MB), bukan persen, dan angkanya bisa diketik.
- Hasilnya tidak pernah lebih besar dari angka itu. Mutu gambar dipilih setinggi mungkin yang masih muat.
- Kalau angkanya terlalu kecil: diberi tahu, dan yang ditawarkan adalah hasil terkecil yang bisa dibuat.
- Kalau gambarnya jadi di bawah 100 dpi: diberi tahu bahwa gambarnya bisa buram.
- Cara kerja: tiap gambar diukur sekali pada enam tingkat mutu (50 sampai 300 dpi), lalu dicari tingkat yang pas. Ukurannya diingat, jadi mencoba angka lain lebih cepat.
