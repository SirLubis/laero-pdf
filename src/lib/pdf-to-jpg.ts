// Mengubah halaman PDF jadi gambar JPG.
import type { PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.min.mjs';
import { jpgName, jpgSize, type Sharpness } from './jpg';
import { openDocument } from './pdfjs';
import { zip, type ZipFile } from './zip';

/** Halaman tertentu gagal digambar. `page` dihitung dari 1. */
export class PageError extends Error {
  constructor(readonly page: number) {
    super(`Halaman ${page} gagal digambar`);
    this.name = 'PageError';
  }
}

/**
 * PDF.js menggambar sedikit demi sedikit lewat requestAnimationFrame, yang berhenti kalau pengguna pindah tab.
 * Selama ada pekerjaan, gilirannya diatur lewat pesan biasa supaya prosesnya tetap lanjut.
 */
let jobs = 0;
const frame = window.requestAnimationFrame.bind(window);
const { port1, port2 } = new MessageChannel();
const turns: FrameRequestCallback[] = [];
port1.onmessage = () => turns.shift()?.(performance.now());
window.requestAnimationFrame = (run) => {
  if (jobs === 0) return frame(run);
  turns.push(run);
  port2.postMessage(null);
  return 0;
};

async function drawPage(
  doc: PDFDocumentProxy,
  index: number,
  sharpness: Sharpness,
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
): Promise<Blob> {
  const page = await doc.getPage(index + 1);
  const { width: points, height } = page.getViewport({ scale: 1 });
  Object.assign(canvas, jpgSize(points, height, sharpness));
  signal.throwIfAborted();
  const drawing = page.render({ canvas, viewport: page.getViewport({ scale: canvas.width / points }) });
  const stop = () => drawing.cancel();
  signal.addEventListener('abort', stop);
  try {
    await drawing.promise;
  } finally {
    signal.removeEventListener('abort', stop);
  }
  page.cleanup();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
  if (!blob) throw new PageError(index + 1);
  return blob;
}

/**
 * Satu halaman jadi satu JPG, lebih dari satu dibungkus jadi ZIP.
 * `progress` dipanggil sebelum tiap halaman, dengan urutannya dihitung dari 1.
 */
export async function pagesToJpg(
  bytes: Uint8Array,
  pages: readonly number[],
  sharpness: Sharpness,
  signal: AbortSignal,
  progress: (nth: number) => void,
): Promise<ZipFile> {
  if (pages.length === 0) throw new RangeError('Belum ada halaman yang dipilih');
  const task = openDocument(bytes);
  // Satu kanvas dipakai bergantian, supaya memori HP tidak penuh.
  const canvas = document.createElement('canvas');
  jobs++;
  try {
    const doc = await task.promise;
    const files: ZipFile[] = [];
    for (const index of pages) {
      signal.throwIfAborted();
      progress(files.length + 1);
      try {
        files.push({ name: jpgName(index, doc.numPages), data: await drawPage(doc, index, sharpness, canvas, signal) });
      } catch {
        signal.throwIfAborted();
        throw new PageError(index + 1);
      }
    }
    if (files.length === 1) return files[0];
    const data = await zip(files);
    signal.throwIfAborted();
    return { name: 'halaman-jpg.zip', data };
  } finally {
    jobs--;
    canvas.width = canvas.height = 0;
    void task.destroy();
  }
}
