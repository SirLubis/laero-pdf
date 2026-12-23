# Web Alat PDF Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Website alat PDF (gabung, pisah, atur halaman, JPG/PNG ke PDF) bertema Frutiger Aero, seluruhnya berjalan di browser.

**Architecture:** Situs statis Astro multi-halaman. Logika PDF berupa fungsi murni di `src/lib/` (bisa dites di Node). Tiap halaman alat punya satu skrip klien yang menghubungkan UI ke fungsi itu.

**Tech Stack:** Node >= 22.23.4, Astro 7.5.3, @cantoo/pdf-lib 2.11.1, pdfjs-dist 6.5.438, Vitest 5.1.2, GitHub Actions + GitHub Pages.

**Spec:** `2026-12-23-web-alat-pdf-design.md` (baca bersama rencana ini).

## Catatan untuk sesi Claude Code

- Pemilik proyek pemula. Berbicara Bahasa Indonesia, jelaskan tiap bagian dengan bahasa sederhana, tanya lagi kalau jawabannya belum jelas.
- Setelah tiap task, minta dia mencoba hasilnya di browser.
- Masih terutang: **beri opsi nama website** sesuai fungsinya (nama sementara: `NamaSementara`); **ingatkan soal akun dan database** setelah versi pertama.
- Sebelum `npm install`, pastikan nama paket persis seperti di atas. Jangan menambah paket, plugin, atau skill tanpa cek keamanan dan izinnya.
- Jangan push atau menerbitkan tanpa persetujuannya.

## Global Constraints

- File pengguna tidak pernah dikirim lewat jaringan. Tanpa backend, login, iklan, analytics.
- Tanpa CDN: pustaka, font, ikon, gambar ikut di dalam situs.
- Versi paket dikunci persis (tanpa `^`), `package-lock.json` di-commit, `npm audit` sebelum terbit.
- Teks antarmuka Bahasa Indonesia. Janji di beranda, persis: `File kamu tidak ke mana-mana`.
- Laptop prioritas, tetap nyaman di HP (lebar 360 px).
- Nama/isi file ditampilkan hanya lewat `textContent`.
- Total file > 100 MB: peringatan, tetap boleh lanjut.
- Tidak memakai nama, logo, tata letak iLovePDF, atau aset milik Microsoft/Apple.

## Review Focus

1. Foto HP dengan orientasi EXIF: halaman PDF harus tegak, bukan miring (Task 5).
2. PDF terkunci kata sandi atau rusak: pesan jelas, halaman tidak macet (Task 2).
3. Halaman yang sudah punya rotasi lalu diputar lagi: rotasi dijumlahkan, bukan ditimpa (Task 4).
4. PDF ratusan halaman di HP: pratinjau dirender saat terlihat saja (Task 3).
5. PDF berisi formulir: isian bisa hilang saat halaman disalin; tampilkan peringatan (Task 2).

---

### Task 1: Kerangka, tema, beranda

**Files:** Create: `package.json`, `astro.config.mjs`, `src/layouts/Base.astro`, `src/styles/theme.css`, `src/components/ToolCard.astro`, `src/data/tools.ts`, `src/pages/index.astro`, `tests/tools.test.ts`, `.gitignore`

**Interfaces:**
- Produces: `tools: {slug: 'gabung'|'pisah'|'atur'|'jpg-ke-pdf'; title: string; description: string}[]`; `Base.astro` props `{title: string}`; kelas CSS `.glass`, `.btn`, `.panel`.

- [ ] **Step 1:** Pasang proyek Astro + Vitest dengan versi terkunci; `git init`.
- [ ] **Step 2:** Tes gagal di `tests/tools.test.ts`:
```ts
expect(tools.map(t => t.slug)).toEqual(['gabung','pisah','atur','jpg-ke-pdf']);
```
- [ ] **Step 3:** `npx vitest run` → FAIL. Buat `tools.ts` → PASS.
- [ ] **Step 4:** Buat layout, tema, beranda empat kartu. Tema: gradasi langit biru ke hijau, panel kaca, tombol mengilap, gelembung CSS. `.panel` terang dengan kontras teks >= 4.5:1. Di bawah 640 px kurangi blur dan gelembung; `prefers-reduced-motion` mematikan animasi.
- [ ] **Step 5:** CSP lewat `<meta>` di `Base.astro`, hanya saat `import.meta.env.PROD`:
`default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'`
Set `vite.build.assetsInlineLimit: 0` supaya tidak ada skrip inline yang terblokir.
- [ ] **Step 6:** `npm run build && npm run preview` → beranda tampil di 1366 px dan 360 px, konsol tanpa pelanggaran CSP. Commit.

### Task 2: Gabung PDF

**Files:** Create: `src/lib/pdf.ts`, `src/lib/files.ts`, `src/scripts/gabung.ts`, `src/components/DropZone.astro`, `src/pages/gabung.astro`, `tests/pdf.test.ts`

**Interfaces:**
- Produces: `class PdfError extends Error { kind: 'terkunci'|'rusak' }`
- `loadPdf(bytes: Uint8Array): Promise<PDFDocument>`
- `mergePdfs(files: Uint8Array[]): Promise<Uint8Array>`
- `hasForm(doc: PDFDocument): boolean`
- `isTooLarge(sizes: number[]): boolean`; `downloadBytes(bytes: Uint8Array, name: string): void`

- [ ] **Step 1:** Tes gagal (PDF uji dibuat di tes dengan pdf-lib, lebar halaman berbeda sebagai penanda):
  - `merge menjaga urutan`: A(100), B(200,300) → lebar `[100,200,300]`
  - `file rusak`: `loadPdf(new Uint8Array([1,2,3]))` rejects `{kind:'rusak'}`
  - `file terkunci`: PDF terenkripsi buatan tes → rejects `{kind:'terkunci'}`
  - `formulir terdeteksi`: dokumen dengan text field → `hasForm` true
  - `batas`: `isTooLarge([100*1024*1024])` false, `+1` true
- [ ] **Step 2:** `npx vitest run` → FAIL. Tulis fungsi (`copyPages`; jangan pakai `ignoreEncryption`) → PASS.
- [ ] **Step 3:** Halaman: seret/pilih file, urutkan lewat seret dan tombol naik/turun, hapus dari daftar, tombol `Gabungkan` aktif jika >= 2 file, unduh `gabungan.pdf`, peringatan ukuran dan formulir, pesan galat per file, tautan `← Beranda`.
- [ ] **Step 4:** Coba di preview; tab Network: tidak ada permintaan berisi data file. Commit.

### Task 3: Pisah / ambil halaman

**Files:** Create: `src/lib/thumbnails.ts`, `src/components/PageGrid.astro`, `src/scripts/pisah.ts`, `src/pages/pisah.astro`; Modify: `src/lib/pdf.ts`, `tests/pdf.test.ts`

**Interfaces:**
- Consumes: `loadPdf`, `downloadBytes`, `hasForm`
- Produces: `extractPages(bytes: Uint8Array, indices: number[]): Promise<Uint8Array>` (indeks mulai 0, urutan dipertahankan)
- `renderThumbnails(bytes: Uint8Array, container: HTMLElement): Promise<void>`: satu elemen `[data-page="<indeks>"]` per halaman, dirender saat terlihat (IntersectionObserver)

- [ ] **Step 1:** Tes: lebar `[100,200,300]`, `extractPages(b,[2,0])` → `[300,100]`; `[]` dan indeks di luar rentang → throws. FAIL → implement → PASS.
- [ ] **Step 2:** Pratinjau PDF.js: worker dan wasm disajikan dari situs sendiri, `isEvalSupported: false` bila opsinya ada, kirim `bytes.slice()` karena PDF.js memindahkan buffer.
- [ ] **Step 3:** Halaman: klik untuk memilih, `Pilih semua`, unduh `halaman-terpilih.pdf`; tombol mati bila belum ada pilihan.
- [ ] **Step 4:** Coba dengan PDF 200+ halaman di lebar 360 px; bisa digulir tanpa macet. Commit.

### Task 4: Atur halaman

**Files:** Create: `src/scripts/atur.ts`, `src/pages/atur.astro`; Modify: `src/lib/pdf.ts`, `tests/pdf.test.ts`

**Interfaces:**
- Consumes: `renderThumbnails`, `loadPdf`, `downloadBytes`
- Produces: `organizePdf(bytes: Uint8Array, plan: {index: number; rotate: 0|90|180|270}[]): Promise<Uint8Array>` (urutan `plan` = urutan hasil; halaman yang tidak disebut terhapus)

- [ ] **Step 1:** Tes: urutan `[2,0]` menghasilkan `[300,100]`; halaman berotasi 90 + `rotate:90` → 180; `270 + 180` → 90; `plan` kosong → throws. FAIL → implement → PASS.
- [ ] **Step 2:** Halaman: seret dan tombol geser untuk urutan, tombol putar (pratinjau ikut berputar), hapus, `Kembalikan semula`, unduh `diatur.pdf`.
- [ ] **Step 3:** Coba dengan keyboard saja dan di 360 px. Commit.

### Task 5: JPG/PNG ke PDF

**Files:** Create: `src/lib/images.ts`, `src/scripts/jpg-ke-pdf.ts`, `src/pages/jpg-ke-pdf.astro`, `tests/images.test.ts`

**Interfaces:**
- Produces: `imagesToPdf(images: {bytes: Uint8Array; type: 'image/jpeg'|'image/png'}[], size: 'a4'|'gambar'): Promise<Uint8Array>`
- `normalizeImage(file: File): Promise<{bytes: Uint8Array; type: 'image/jpeg'|'image/png'}>`

- [ ] **Step 1:** Tes: PNG 2x1 ukuran `gambar` → halaman 2x1; ukuran `a4` → 595.28x841.89 (lanskap dibalik untuk gambar melebar), gambar muat tanpa terdistorsi; daftar kosong → throws. FAIL → implement → PASS.
- [ ] **Step 2:** `normalizeImage`: gambar ulang ke canvas dengan `createImageBitmap(file, {imageOrientation: 'from-image'})` supaya orientasi EXIF diterapkan dan metadata (termasuk lokasi) terbuang.
- [ ] **Step 3:** Halaman: banyak gambar, pratinjau, urutkan, pilih ukuran, unduh `gambar.pdf`. File bukan JPG/PNG ditolak dengan pesan.
- [ ] **Step 4:** Coba dengan foto HP posisi tegak → halaman tegak. Commit.

### Task 6: Terbit ke GitHub Pages

**Files:** Create: `.github/workflows/deploy.yml`, `README.md`; Modify: `astro.config.mjs`

- [ ] **Step 1:** Set `site` dan `base` sesuai username dan nama repositori (tanyakan); semua tautan dan aset memakai `import.meta.env.BASE_URL`.
- [ ] **Step 2:** Workflow: `npm ci`, `npx vitest run`, `npm audit --audit-level=high`, build, deploy Pages. Action resmi, dikunci ke commit SHA.
- [ ] **Step 3:** Minta izin, lalu buat repositori publik dan push. Buka alamat live, ulangi cek keempat alat. Commit.

### Task 7: Bisa dipakai tanpa internet

**Files:** Create: `src/pages/sw.js.ts`, `src/scripts/register-sw.ts`; Modify: `src/layouts/Base.astro`

**Interfaces:** Produces: service worker yang menyimpan semua halaman dan aset hasil build, nama cache berubah tiap rilis, cache lama dihapus; hanya melayani permintaan GET dari origin sendiri.

- [ ] **Step 1:** Implement dan daftarkan (hanya PROD).
- [ ] **Step 2:** Buka situs sekali, matikan internet: keempat alat (termasuk pratinjau) tetap jalan. Rilis ulang: versi baru muncul setelah muat ulang. Commit.
