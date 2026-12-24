// Alur bersama alat yang mengolah satu PDF: buka file, tampilkan pratinjau, lalu unduh hasilnya.
import type { PDFDocument } from '@cantoo/pdf-lib';
import type { PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.min.mjs';
import { downloadBytes, fileSize, isTooLarge } from '../lib/files';
import { hasForm, isSigned } from '../lib/pdf';
import { renderThumbnails } from '../lib/thumbnails';
import { find } from './dom';
import { onFiles } from './dropzone';
import { openPdf, PROBLEMS } from './open';

const opening = find('membuka');
const failed = find('gagal');
const work = find('kerja');
export const grid = find('halaman');

let bytes: Uint8Array | undefined;
/** Naik tiap ada file baru, supaya file lama yang lambat dibuka tidak menimpa yang baru. */
let turn = 0;

function fail(text: string) {
  failed.textContent = text;
  failed.hidden = false;
}

interface Steps {
  /** Ditawari file lain selagi alatnya sudah terbuka. Kembalikan `true` kalau filenya sudah dipakai, jadi tidak dibuka sebagai PDF. */
  takeOther?: (file: File) => boolean;
  /** Dipanggil begitu file baru dipilih, sebelum isinya dibaca. */
  opening?: () => void;
  /** Dipanggil sebelum pratinjau dibuat: buang sisa file sebelumnya. */
  reset?: () => void;
  /** Menyiapkan hal lain yang diperlukan `ready`. */
  prepare?: () => Promise<void>;
  /** Membungkus tiap pratinjau, misalnya dengan tombol. Kosongkan kalau alatnya tidak memakai pratinjau. */
  wrap?: (page: HTMLElement, index: number) => HTMLElement;
  /** Dipanggil setelah semua halaman ada di layar, dengan isi filenya. `preview` hanya ada kalau `wrap` diisi. */
  ready: (bytes: Uint8Array, doc: PDFDocument, preview: PDFDocumentProxy | undefined) => void;
}

export function onSinglePdf({ takeOther, opening: started, reset, prepare, wrap, ready }: Steps): void {
  onFiles(async (files) => {
    if (files.length === 0) return;
    if (!work.hidden && takeOther?.(files[0])) return;
    const mine = ++turn;
    const file = files[0];
    failed.hidden = true;
    work.hidden = true;
    bytes = undefined;
    started?.();
    opening.textContent = `Membuka ${file.name}…`;
    opening.hidden = false;

    const opened = await openPdf(file);
    if (mine !== turn) return;
    if (typeof opened === 'string') {
      opening.hidden = true;
      fail(`${file.name}: ${PROBLEMS[opened]}`);
      return;
    }

    find('nama').textContent = file.name;
    find('info').textContent = `${opened.doc.getPageCount()} halaman, ${fileSize(file.size)}`;
    // Hanya salah satunya yang ada, tergantung alatnya.
    find('formulir')?.toggleAttribute('hidden', !hasForm(opened.doc));
    find('tanda')?.toggleAttribute('hidden', !isSigned(opened.doc));
    find('besar').hidden = !isTooLarge([file.size]);
    find('satu').hidden = files.length === 1;
    reset?.();
    work.hidden = false;
    let preview: PDFDocumentProxy | undefined;
    try {
      await prepare?.();
      if (mine !== turn) return;
      if (wrap) preview = await renderThumbnails(opened.bytes, grid, wrap);
    } catch {
      if (mine !== turn) return;
      opening.hidden = true;
      work.hidden = true;
      fail(`${file.name}: ${PROBLEMS.rusak}`);
      return;
    }
    if (mine !== turn) return;
    bytes = opened.bytes;
    opening.hidden = true;
    ready(opened.bytes, opened.doc, preview);
    work.scrollIntoView({ block: 'start' });
  });
}

/** Membuat PDF hasil lalu mengunduhnya. Mengembalikan pesan selesai, atau kosong kalau gagal. */
export async function savePdf(
  button: HTMLButtonElement,
  name: string,
  pages: number,
  make: (bytes: Uint8Array) => Promise<Uint8Array>,
): Promise<string | undefined> {
  if (!bytes) return;
  const mine = turn;
  const label = button.textContent;
  failed.hidden = true;
  work.inert = true;
  button.textContent = 'Menyiapkan…';
  // Beri kesempatan layar menampilkan "Menyiapkan…" sebelum pekerjaan beratnya mulai.
  await new Promise((resolve) => setTimeout(resolve, 50));
  try {
    const result = await make(bytes);
    if (mine !== turn) return;
    downloadBytes(result, name);
    return `Selesai. ${name} (${pages} halaman, ${fileSize(result.length)}) sedang diunduh.`;
  } catch {
    if (mine !== turn) return;
    fail('PDF yang baru gagal dibuat. Kalau filenya besar, coba dengan lebih sedikit halaman.');
    failed.scrollIntoView({ block: 'nearest' });
  } finally {
    work.inert = false;
    button.textContent = label;
    button.focus({ preventScroll: true });
  }
}
