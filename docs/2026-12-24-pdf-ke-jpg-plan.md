# PDF ke JPG Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Alat kelima di LAero PDF yang mengubah halaman PDF pilihan jadi JPG.

**Architecture:** Hitungan murni (ukuran, nama, ZIP) ada di `src/lib/` dan dites dengan Vitest. Penggambaran halaman memakai PDF.js yang sudah ada. Pilihan halaman dari alat Pisah dipindah ke bagian bersama supaya dipakai dua alat.

**Tech Stack:** Astro 7.5.3, pdfjs-dist 6.5.438, Vitest 5.1.2. Tidak ada paket baru.

**Spec:** `docs/2026-12-24-pdf-ke-jpg-design.md`

## Global Constraints

- File pengguna tidak pernah dikirim lewat jaringan. Tanpa paket baru, tanpa CDN.
- Teks antarmuka Bahasa Indonesia. Nama dan isi file hanya lewat `textContent`.
- Biasa = 150 dpi, Tajam = 300 dpi. Nama hasil `halaman-01.jpg` dan `halaman-jpg.zip`.
- Nyaman di HP 360 px. Jangan push tanpa izin pemilik.

## Review Focus

1. Pindah tab saat proses berjalan: proses tetap lanjut, karena PDF.js memakai `requestAnimationFrame` yang berhenti di tab tersembunyi (Task 2).
2. File baru dipilih saat proses lama berjalan, termasuk file baru yang rusak: hasil lama tidak ikut terunduh (Task 3).
3. PDF ratusan halaman di HP: hanya satu kanvas yang hidup, dan bisa dibatalkan di tengah (Task 2, 3).
4. PDF berformulir: isiannya ikut tergambar, dan peringatan "isian bisa hilang" tidak muncul (Task 3).
5. Halaman raksasa, diputar, atau transparan: tetap jadi JPG berlatar putih dengan arah yang benar (Task 1, 2).

### Task 1: Hitungan ukuran, nama, dan ZIP

**Files:** Create `src/lib/zip.ts`, `src/lib/jpg.ts`; Test `tests/zip.test.ts`, `tests/jpg.test.ts`

**Interfaces:** Produces
- `zip(files: { name: string; data: Blob }[], date?: Date): Promise<Blob>`
- `type Sharpness = 'biasa' | 'tajam'`, `jpgSize(width: number, height: number, sharpness: Sharpness): { width: number; height: number }` (masukan dalam poin PDF), `jpgName(index: number, total: number): string`

- [ ] Step 1: tes gagal: CRC cocok dengan `node:zlib`, isi dan posisi tiap berkas benar, ZIP lebih dari 65.535 berkas ditolak; A4 Biasa 1240 x 1753 dan Tajam 2480 x 3507; halaman raksasa tidak lebih dari 4096 x 4096 piksel; nama `halaman-01.jpg` dari 12 dan `halaman-007.jpg` dari 300.
- [ ] Step 2: `npx vitest run`. Expected: tes baru gagal karena modulnya belum ada.
- [ ] Step 3: tulis kodenya. ZIP tanpa kompresi, nama UTF-8.
- [ ] Step 4: `npx vitest run`. Expected: semua lulus.
- [ ] Step 5: commit.

### Task 2: Halaman PDF jadi JPG

**Files:** Create `src/lib/pdfjs.ts` (dipindah dari `thumbnails.ts`), `src/lib/pdf-to-jpg.ts`; Modify `src/lib/thumbnails.ts`, `src/lib/files.ts` (`downloadBytes` juga menerima Blob)

**Interfaces:** Consumes Task 1. Produces
- `openDocument(bytes: Uint8Array): PDFDocumentLoadingTask`
- `pagesToJpg(bytes, pages: number[], sharpness, signal: AbortSignal, progress: (nth: number) => void): Promise<{ name: string; data: Blob }>`; galat halaman berupa `PageError` dengan `page: number`

- [ ] Step 1: pindahkan pembuka PDF.js, lalu tulis `pagesToJpg` dengan satu kanvas yang dipakai ulang. Selama proses, `requestAnimationFrame` diganti `MessageChannel`, lalu dikembalikan.
- [ ] Step 2: perilakunya dites di browser sungguhan pada Task 3, karena Node tidak punya kanvas.

### Task 3: Halaman, ikon, dan kartu

**Files:** Create `src/pages/pdf-ke-jpg.astro`, `src/scripts/pdf-ke-jpg.ts`, `src/scripts/pick.ts`, `src/components/PagePicker.astro`, `src/components/Choice.astro`, `src/assets/ikon/pdf-ke-jpg.webp`; Modify `pisah.astro`, `pisah.ts`, `jpg-ke-pdf.astro`, `single.ts`, `FileInfo.astro`, `tools.ts`, `updates.ts`, `index.astro`, `Base.astro`, `scripts/ikon.mjs`, `README.md`; Test `tests/tools.test.ts`

- [ ] Step 1: tes gagal: daftar alat `['gabung', 'pisah', 'atur', 'jpg-ke-pdf', 'pdf-ke-jpg']`, dan uji browser alat baru gagal karena halamannya belum ada.
- [ ] Step 2: buat bagian bersama, halaman, ikon, dan kartunya.
- [ ] Step 3: uji browser. Expected: semua Review Focus lulus, hasil ZIP bisa dibuka `unzip` dan Windows, HP 360 px rapi.
- [ ] Step 4: ulangi uji Gabung, Pisah, Atur, JPG/PNG, dan tanpa internet. Expected: 0 gagal.
- [ ] Step 5: commit. Jangan push.
