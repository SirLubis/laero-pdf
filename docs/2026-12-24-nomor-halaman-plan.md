# Nomor halaman Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Alat ketujuh di LAero PDF yang memberi nomor halaman.

**Architecture:** `src/lib/numbering.ts` menentukan tulisan dan letak nomor, lalu menambahkannya di dokumen yang sama tanpa menyentuh isi lama. Pratinjau memakai fungsi letak yang sama, jadi yang terlihat sama dengan hasilnya.

**Tech Stack:** @cantoo/pdf-lib 2.11.1, pdfjs-dist 6.5.438, Astro 7.5.3, Vitest 5.1.2. Tidak ada paket baru.

**Spec:** `docs/2026-12-24-nomor-halaman-design.md`

## Global Constraints

- File pengguna tidak pernah dikirim. Tanpa paket baru, tanpa CDN. Teks antarmuka Bahasa Indonesia, nama file lewat `textContent`.
- Helvetica 11 poin, jarak tepi 36 poin. Nama hasil: nama asli ditambah `-bernomor.pdf`. Nyaman di HP 360 px. Jangan push tanpa izin pemilik.

## Review Focus

1. Halaman yang diputar 90, 180, atau 270 derajat: nomor tegak dan di sisi yang dipilih (Task 1, 2).
2. Halaman yang dipotong (CropBox) atau tidak mulai dari titik 0: nomor tetap di bagian yang terlihat (Task 1).
3. Isi lama yang mengubah skala tanpa mengembalikannya: nomor tidak ikut berubah (Task 1).
4. Diberi nomor dua kali untuk bagian depan dan isi: keduanya muncul (Task 1, 2).
5. Angka kosong, terbalik, atau melebihi jumlah halaman: ada pesan, tombol unduh mati (Task 2).

### Task 1: Penomoran

**Files:** Create `src/lib/numbering.ts`; Test `tests/numbering.test.ts`

**Interfaces:** Produces
- `type Position = 'atas-kiri' | 'atas-tengah' | 'atas-kanan' | 'bawah-kiri' | 'bawah-tengah' | 'bawah-kanan'`
- `type Style = 'angka' | 'romawi' | 'kata' | 'dari'`
- `interface Numbering { position: Position; style: Style; from: number; to: number; first: number }`, halaman dihitung dari 1
- `labelFor(page: number, numbering): string | undefined`
- `labelSpot(width, height, position): { size: number; x: number; y: number; align: 0 | 0.5 | 1 }`, dari kiri bawah halaman yang terlihat
- `numberPdf(bytes, numbering): Promise<Uint8Array>`

- [ ] Step 1: tes gagal. Letaknya dibaca lagi dengan PDF.js, bukan dari kode sendiri.
- [ ] Step 2: `npx vitest run`, lihat gagal, tulis kodenya, jalankan lagi. Expected: lulus.

### Task 2: Halaman, pratinjau, ikon, dan kartu

**Files:** Create `src/pages/nomor.astro`, `src/scripts/nomor.ts`, `src/components/PositionPicker.astro`, `src/assets/ikon/nomor.webp`; Modify `thumbnails.ts` (mengembalikan dokumen PDF.js), `single.ts`, `alat.css` (`.field`), `tools.ts`, `updates.ts`, `scripts/ikon.mjs`, `README.md`; Test `tests/tools.test.ts`

- [ ] Step 1: tes daftar alat gagal, lalu buat halaman, ikon, dan kartunya.
- [ ] Step 2: uji browser, termasuk membandingkan contoh besar dengan hasil unduhan. Expected: Review Focus lulus.
- [ ] Step 3: ulangi uji keenam alat lama dan tanpa internet. Expected: 0 gagal.
- [ ] Step 4: commit. Jangan push.
