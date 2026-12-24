# Kompres PDF Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Alat keenam di LAero PDF yang mengecilkan gambar di dalam PDF.

**Architecture:** Pembaca isi halaman mencari ukuran tampil tiap gambar. Pengompres mengganti gambar yang layak dengan JPEG yang lebih kecil di dokumen yang sama, jadi tautan, formulir, dan daftar isi tidak hilang. Pengubah gambarnya dititipkan sebagai fungsi, supaya logikanya bisa dites di Node.

**Tech Stack:** @cantoo/pdf-lib 2.11.1, Astro 7.5.3, Vitest 5.1.2. Tidak ada paket baru.

**Spec:** `docs/2026-12-24-kompres-design.md`

## Global Constraints

- File pengguna tidak pernah dikirim. Tanpa paket baru, tanpa CDN. Teks antarmuka Bahasa Indonesia, nama file lewat `textContent`.
- Seimbang = 150 dpi dan 0,75. Paling kecil = 110 dpi dan 0,65. Gambar diganti hanya kalau lebih kecil minimal 10%.
- Nama hasil: nama asli ditambah `-kecil.pdf`. Nyaman di HP 360 px. Jangan push tanpa izin pemilik.

## Review Focus

1. Satu gambar panjang dipotong ke beberapa halaman: tetap setajam 150 dpi, tidak dikecilkan seukuran halaman (Task 1).
2. Logo transparan, gambar abu-abu, dan PNG dengan predictor: warna dan transparansinya tetap (Task 2, 3).
3. JPEG dari HP dengan catatan arah EXIF: tidak ikut berputar, karena pembaca PDF mengabaikan catatan itu (Task 2, 3).
4. File baru dipilih atau dibatalkan di tengah proses: hasil lama tidak muncul (Task 3).
5. Isi halaman yang tidak bisa dibaca: gambarnya tidak dikecilkan ukurannya, dan file tetap utuh (Task 1).

### Task 1: Ukuran tampil gambar

**Files:** Create `src/lib/image-usage.ts`; Test `tests/image-usage.test.ts`

**Interfaces:** Produces `imageSizes(doc: PDFDocument): Map<PDFRef, { width: number; height: number }>` dalam poin, ukuran terbesar kalau dipakai berkali-kali, `Infinity` kalau ada isi halaman yang tidak terbaca.

- [ ] Step 1: tes gagal untuk `cm` bersarang, Form dengan Matrix, gambar bersama, gambar panjang di dua halaman, tulisan berisi "Do", gambar sebaris, `UserUnit`, dan isi rusak.
- [ ] Step 2: `npx vitest run`. Expected: gagal karena modulnya belum ada.
- [ ] Step 3: tulis kodenya, lalu `npx vitest run`. Expected: lulus.

### Task 2: Pengompres

**Files:** Create `src/lib/compress.ts`, `src/lib/encode.ts`; Modify `src/lib/pdf.ts` (`isSigned(doc): boolean`); Test `tests/compress.test.ts`

**Interfaces:** Consumes Task 1. Produces
- `type Level = 'seimbang' | 'kecil'`
- `type Source = { jpeg: Uint8Array } | { rgba: Uint8ClampedArray<ArrayBuffer>; width: number; height: number }`
- `type Encode = (source: Source, width: number, height: number, quality: number) => Promise<Uint8Array>`
- `compressPdf(bytes, level, encode, signal, progress: (nth: number, total: number) => void): Promise<Uint8Array | undefined>`; `undefined` = tidak bisa lebih kecil
- `encodeJpeg: Encode` (browser)

- [ ] Step 1: tes gagal: JPEG besar dikecilkan sesuai dpi, PNG berpredictor terurai benar, jenis yang harus dibiarkan tidak berubah, tulisan dan tautan tetap, EXIF dibuang sebelum dibaca, pembatalan.
- [ ] Step 2: jalankan, lihat gagal, tulis kodenya, jalankan lagi. Expected: lulus.

### Task 3: Halaman, ikon, dan kartu

**Files:** Create `src/pages/kompres.astro`, `src/scripts/kompres.ts`, `src/assets/ikon/kompres.webp`; Modify `single.ts` (pratinjau opsional), `tools.ts`, `updates.ts`, `scripts/ikon.mjs`, `README.md`; Test `tests/tools.test.ts`

- [ ] Step 1: tes daftar alat gagal, lalu buat halaman, ikon, dan kartunya.
- [ ] Step 2: uji browser. Hasil digambar lagi dengan PDF.js dan dibandingkan dengan aslinya. Expected: Review Focus lulus.
- [ ] Step 3: ulangi uji kelima alat lama dan tanpa internet. Expected: 0 gagal.
- [ ] Step 4: commit. Jangan push.
