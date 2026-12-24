# Watermark Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Alat kedelapan di LAero PDF yang memberi watermark tulisan.

**Architecture:** Cara menambah isi di atas halaman dipindah dari `numbering.ts` ke `stamp.ts` dan dipakai dua alat. `watermark.ts` menghitung ukuran dan letak tulisan. Pratinjau memakai hitungan yang sama, jadi yang terlihat sama dengan hasilnya.

**Tech Stack:** @cantoo/pdf-lib 2.11.1, pdfjs-dist 6.5.438, Astro 7.5.3, Vitest 5.1.2. Tidak ada paket baru.

**Spec:** `docs/2026-12-24-watermark-design.md`

## Global Constraints

- File pengguna tidak pernah dikirim. Tanpa paket baru, tanpa CDN. Teks antarmuka Bahasa Indonesia, tulisan pengguna dan nama file hanya lewat `textContent`, `value`, atau canvas.
- Nama hasil: nama asli ditambah `-watermark.pdf`. Nyaman di HP 360 px. Jangan push tanpa izin pemilik.

## Review Focus

1. Tulisan 80 huruf di halaman kecil atau mendatar: tetap di dalam halaman (Task 1).
2. Halaman yang diputar atau dipotong: arah dan letaknya benar (Task 1).
3. Emoji, huruf Arab, atau tulisan kosong: ada pesan, tombol unduh mati, tidak gagal diam-diam (Task 1, 2).
4. Watermark kedua dengan kejelasan lain: yang pertama tidak ikut berubah (Task 1).
5. Ratusan halaman dan penggeser digeser cepat: pratinjau tetap lancar (Task 2).

### Task 1: Cap bersama dan watermark

**Files:** Create `src/lib/stamp.ts`, `src/lib/watermark.ts`; Modify `src/lib/numbering.ts`; Test `tests/watermark.test.ts`, `tests/numbering.test.ts` (tidak berubah, harus tetap lulus)

**Interfaces:** Produces
- `visibleArea(page)`, `stampPages(bytes, { from, to }, options, draw): Promise<Uint8Array>`; `draw` memakai titik seperti yang terlihat di layar
- `interface Watermark { text: string; layout: 'miring' | 'tengah' | 'berulang'; opacity: number; colour: 'abu' | 'merah' | 'biru'; from: number; to: number }`
- `arrange(width, height, layout, ratio): { size: number; angle: number; spots: [x, y][] }`; `ratio` = lebar tulisan dibagi ukuran hurufnya
- `textTools(): Promise<{ ratio(text): number; unknown(text): string[] }>`
- `watermarkPdf(bytes, watermark): Promise<Uint8Array>`

- [ ] Step 1: tes gagal, letak dan arahnya dibaca lagi dengan PDF.js. Lalu tulis kodenya. Expected: lulus.

### Task 2: Halaman, pratinjau, ikon, dan kartu

**Files:** Create `src/pages/watermark.astro`, `src/scripts/watermark.ts`, `src/scripts/page-range.ts`, `src/assets/ikon/watermark.webp`; Modify `nomor.ts`, `thumbnails.ts`, `single.ts`, `FileInfo.astro`, `SizePicker.astro`, `alat.css`, `tools.ts`, `updates.ts`, `scripts/ikon.mjs`, `README.md`; Test `tests/tools.test.ts`

- [ ] Step 1: tes daftar alat gagal, lalu buat halaman, ikon, dan kartunya.
- [ ] Step 2: uji browser, termasuk membandingkan contoh besar dengan hasil unduhan. Expected: Review Focus lulus.
- [ ] Step 3: ulangi uji ketujuh alat lama dan tanpa internet. Expected: 0 gagal.
- [ ] Step 4: commit. Jangan push.
