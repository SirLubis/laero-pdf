// Pratinjau halaman PDF, digambar oleh PDF.js dari Mozilla.
// Versi "legacy" dipakai supaya HP dan browser yang agak lama tetap bisa.
import { getDocument, GlobalWorkerOptions, VerbosityLevel, type PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.min.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { pageUrl } from './url';

GlobalWorkerOptions.workerSrc = workerUrl;

/** Berkas pendukung PDF.js, disalin ke situs sendiri oleh astro.config.mjs. */
const support = (folder: string) => new URL(pageUrl(import.meta.env.BASE_URL, `pdfjs/${folder}`), location.href).href;

/** Cara menghentikan pratinjau yang sedang tampil di sebuah wadah. */
const running = new WeakMap<HTMLElement, () => void>();

/**
 * Mengisi `container` dengan satu elemen `[data-page="<indeks>"]` per halaman.
 * Halaman baru digambar saat mendekati layar, dan gambarnya dibuang lagi saat sudah jauh,
 * jadi PDF ratusan halaman tidak memenuhi memori HP.
 * `wrap` bisa dipakai untuk membungkus tiap halaman, misalnya dengan kotak centang.
 */
export async function renderThumbnails(
  bytes: Uint8Array,
  container: HTMLElement,
  wrap: (page: HTMLElement, index: number) => HTMLElement = (page) => page,
): Promise<void> {
  running.get(container)?.();
  let stopped = false;
  const task = getDocument({
    // Disalin, karena PDF.js mengambil alih data yang diberikan kepadanya.
    data: bytes.slice(),
    cMapUrl: support('cmaps'),
    cMapPacked: true,
    standardFontDataUrl: support('standard_fonts'),
    wasmUrl: support('wasm'),
    iccUrl: support('iccs'),
    verbosity: VerbosityLevel.ERRORS,
  });
  let observer: IntersectionObserver | undefined;
  running.set(container, () => {
    stopped = true;
    observer?.disconnect();
    void task.destroy();
  });

  let doc: PDFDocumentProxy;
  try {
    doc = await task.promise;
  } catch (error) {
    if (stopped) return;
    throw error;
  }
  if (stopped) return;

  /** Halaman di dekat layar yang belum digambar. */
  const waiting = new Set<HTMLElement>();
  const near = new Set<HTMLElement>();
  let drawing = false;

  async function draw() {
    if (drawing) return;
    drawing = true;
    for (const page of waiting) {
      waiting.delete(page);
      try {
        const canvas = await drawPage(doc, Number(page.dataset.page) + 1, page.clientWidth);
        if (stopped) break;
        if (near.has(page)) page.replaceChildren(canvas);
      } catch {
        if (stopped) break;
        page.textContent = 'Pratinjau tidak tersedia';
      }
    }
    drawing = false;
  }

  observer = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        const page = target as HTMLElement;
        if (isIntersecting) {
          near.add(page);
          waiting.add(page);
        } else {
          near.delete(page);
          waiting.delete(page);
          page.replaceChildren();
        }
      }
      void draw();
    },
    { rootMargin: '500px 0px' },
  );

  const pages = Array.from({ length: doc.numPages }, (_, index) => {
    const page = document.createElement('div');
    page.dataset.page = String(index);
    return page;
  });
  container.replaceChildren(...pages.map(wrap));
  for (const page of pages) observer.observe(page);
}

/** Menggambar satu halaman supaya pas di dalam kotak persegi selebar `size`. */
async function drawPage(doc: PDFDocumentProxy, number: number, size: number): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(number);
  const { width, height } = page.getViewport({ scale: 1 });
  const longest = Math.max(width, height);
  const viewport = page.getViewport({ scale: ((size || 160) * Math.min(devicePixelRatio, 2)) / longest });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  canvas.style.width = `${(width / longest) * 100}%`;
  canvas.style.height = `${(height / longest) * 100}%`;
  await page.render({ canvas, viewport }).promise;
  page.cleanup();
  return canvas;
}
