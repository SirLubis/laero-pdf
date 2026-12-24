# Tanda tangan Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Alat kesembilan di LAero PDF yang menaruh gambar tanda tangan di halaman PDF.

**Architecture:** `ink.ts` mengubah coretan jadi potongan garis, `ink-photo.ts` memisahkan tinta dari foto kertas, `sign.ts` menaruh keduanya di PDF. Cara menambah isi di atas halaman dipakai bersama lewat `stamp.ts`. Layar dan PDF memakai potongan garis yang sama.

**Tech Stack:** @cantoo/pdf-lib 2.11.1, pdfjs-dist 6.5.438, Astro 7.5.3, Vitest 5.1.2. Tidak ada paket baru.

**Spec:** `docs/2026-12-24-tanda-tangan-design.md`

## Global Constraints

- File dan tanda tangan tidak pernah dikirim atau disimpan. Tanpa paket baru, tanpa CDN. Teks antarmuka Bahasa Indonesia, nama file hanya lewat `textContent`.
- Nama hasil: nama asli ditambah `-ttd.pdf`. Nyaman di HP 360 px dengan jari. Jangan push tanpa izin pemilik.

## Review Focus

1. Halaman diputar, dipotong, atau berskala lain: letak di hasil sama dengan di layar (Task 1).
2. File yang sudah ditandatangani dengan alat ini ditandatangani lagi: yang lama tidak berubah (Task 1).
3. Foto berbayang, tinta biru, atau tepi meja ikut terfoto: kertas hilang, tinta tetap (Task 1).
4. Di HP, menggambar dan menggeser tanda tangan tidak ikut menggulir halaman (Task 2).
5. Foto dijatuhkan ke halaman saat PDF terbuka: jadi tanda tangan, pekerjaan tidak hilang (Task 2).

### Task 1: Coretan, foto, dan PDF

**Files:** Create `src/lib/ink.ts`, `src/lib/ink-photo.ts`, `src/lib/sign.ts`; Modify `src/lib/stamp.ts`; Test `tests/ink.test.ts`, `tests/sign.test.ts`

**Interfaces:** Produces
- `Point { x; y; time?; pressure? }`, `Segment { from: [x,y]; bend: [x,y]; to: [x,y]; width }`
- `strokeSegments(points): Segment[]`; `makeInk(strokes, colour): Ink | undefined`, `Ink { kind: 'ink'; width; height; segments; colour }`, kiri atas = (0, 0)
- `flattenPaper(rgba, width, height): Uint8ClampedArray`; `liftInk(flat, width, height, clean): Scan | undefined`, `Scan { kind: 'scan'; width; height; rgba }`, `clean` 0 sampai 100
- `signPdf(bytes, placements): Promise<Uint8Array>`, `Placement { page; x; y; width; signature }`, titik dari kiri atas halaman yang terlihat, `page` dari 1

- [ ] Step 1: tes gagal, letaknya dibaca lagi dengan PDF.js. Lalu tulis kodenya. Expected: lulus, termasuk semua tes lama.

### Task 2: Halaman, ikon, dan kartu

**Files:** Create `src/pages/tanda-tangan.astro`, `src/scripts/tanda-tangan.ts`, `src/scripts/pad.ts`, `src/scripts/sheet.ts`, `src/assets/ikon/tanda-tangan.webp`; Modify `single.ts`, `alat.css`, `watermark.astro`, `tools.ts`, `updates.ts`, `scripts/ikon.mjs`, `README.md`; Test `tests/tools.test.ts`

- [ ] Step 1: tes daftar alat gagal, lalu buat halaman, ikon, dan kartunya.
- [ ] Step 2: uji browser dengan mouse dan sentuhan, termasuk membandingkan letak di layar dengan hasil unduhan. Expected: Review Focus lulus.
- [ ] Step 3: ulangi uji kedelapan alat lama dan tanpa internet. Expected: 0 gagal.
- [ ] Step 4: commit. Jangan push.
