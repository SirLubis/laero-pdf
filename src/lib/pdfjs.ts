// Pintu masuk ke PDF.js dari Mozilla, dipakai pratinjau dan PDF ke JPG.
// Versi "legacy" dipakai supaya HP dan browser yang agak lama tetap bisa.
import { getDocument, GlobalWorkerOptions, VerbosityLevel, type PDFDocumentLoadingTask } from 'pdfjs-dist/legacy/build/pdf.min.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { pageUrl } from './url';

GlobalWorkerOptions.workerSrc = workerUrl;

/** Berkas pendukung PDF.js, disalin ke situs sendiri oleh astro.config.mjs. */
const support = (folder: string) => new URL(pageUrl(import.meta.env.BASE_URL, `pdfjs/${folder}`), location.href).href;

/** Setelah selesai, panggil `destroy()` supaya memorinya dilepas. */
export function openDocument(bytes: Uint8Array): PDFDocumentLoadingTask {
  return getDocument({
    // Disalin, karena PDF.js mengambil alih data yang diberikan kepadanya.
    data: bytes.slice(),
    cMapUrl: support('cmaps'),
    cMapPacked: true,
    standardFontDataUrl: support('standard_fonts'),
    wasmUrl: support('wasm'),
    iccUrl: support('iccs'),
    verbosity: VerbosityLevel.ERRORS,
  });
}
