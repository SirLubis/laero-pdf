// Halaman Watermark: atur tulisannya, lihat pratinjaunya, lalu unduh.
import type { PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.min.mjs';
import { visibleArea } from '../lib/stamp';
import { drawPart } from '../lib/thumbnails';
import { arrange, COLOURS, textTools, watermarkPdf, type Layout, type Watermark } from '../lib/watermark';
import { find } from './dom';
import { pageRange } from './page-range';
import { onSinglePdf, savePdf } from './single';

/** Sisi terpanjang gambar watermark untuk pratinjau kecil, dalam piksel. */
const MARK_SIZE = 400;

const bar = find('aksi');
const summary = find('ringkasan');
const wrong = find('salah');
const save = find<HTMLButtonElement>('unduh');
const text = find<HTMLInputElement>('tulisan');
const strength = find<HTMLInputElement>('jelas');
const sample = find('contoh');
const caption = sample.querySelector('figcaption')!;
const frame = sample.querySelector<HTMLElement>('.sample')!;
const range = pageRange();
const markSheet = new CSSStyleSheet();
document.adoptedStyleSheets.push(markSheet);

let tools: Awaited<ReturnType<typeof textTools>>;
let marks: HTMLElement[] = [];
/** Ukuran tiap halaman seperti yang terlihat di layar. */
let sizes: { width: number; height: number }[] = [];
/** Bentuk halaman yang berbeda-beda. Letak watermark hanya bergantung pada perbandingan sisinya, bukan ukurannya. */
let shapes = new Map<string, { width: number; height: number }>();
/** Tulisan, susunan, dan warna yang sedang terpasang di pratinjau kecil. */
let painted = '';
let preview: PDFDocumentProxy | undefined;
/** Halaman contoh yang sudah digambar, tanpa watermark. */
let drawn: { key: string; canvas: HTMLCanvasElement } | undefined;
/** Naik tiap contoh diminta, supaya gambar yang terlambat jadi tidak dipakai. */
let turn = 0;
let waiting = 0;

const checked = (id: string) => find(id).querySelector<HTMLInputElement>(':checked')!.value;

function read(): Watermark {
  return {
    text: text.value.trim(),
    layout: checked('susunan') as Layout,
    colour: checked('warna') as Watermark['colour'],
    opacity: strength.valueAsNumber / 100,
    ...range.read(),
  };
}

function problem(watermark: Watermark): string {
  if (watermark.text === '') return 'Isi dulu tulisannya.';
  const unknown = tools.unknown(watermark.text);
  if (unknown.length > 0) return `Belum bisa memakai ${unknown.slice(0, 5).join(' ')}. Pakai huruf Latin, angka, atau tanda baca biasa.`;
  return range.problem();
}

/** Menggambar watermark untuk halaman selebar `width` poin, diperbesar `scale` kali. */
function paint(context: CanvasRenderingContext2D, { width, height }: { width: number; height: number }, scale: number, watermark: Watermark) {
  const ratio = tools.ratio(watermark.text);
  const { size, angle, spots } = arrange(width, height, watermark.layout, ratio);
  context.font = 'bold 100px Helvetica, Arial, sans-serif';
  context.fillStyle = `rgb(${COLOURS[watermark.colour].map((part) => Math.round(part * 255)).join(' ')})`;
  context.globalAlpha = watermark.opacity;
  const up = (size * scale) / 100;
  // Huruf di perangkat ini bisa sedikit lebih lebar atau sempit, jadi disamakan dengan huruf di PDF.
  const across = (up * ratio * 100) / context.measureText(watermark.text).width;
  for (const [x, y] of spots) {
    context.setTransform(Math.cos(angle) * across, -Math.sin(angle) * across, Math.sin(angle) * up, Math.cos(angle) * up, x * scale, (height - y) * scale);
    context.fillText(watermark.text, 0, 0);
  }
  context.resetTransform();
}

function newCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

/**
 * Halaman yang bentuknya sama memakai satu gambar watermark lewat lembar gaya, dan kejelasannya diatur terpisah.
 * Jadi menggeser kejelasan tetap ringan walau halamannya ratusan.
 */
function placeMarks(watermark: Watermark | undefined) {
  for (const [index, mark] of marks.entries()) mark.hidden = !watermark || index + 1 < watermark.from || index + 1 > watermark.to;
  if (!watermark) return;
  find('kerja').style.setProperty('--strength', String(watermark.opacity));
  const design = [watermark.layout, watermark.colour, watermark.text].join();
  if (design === painted) return;
  painted = design;
  const rules = [...shapes.values()].map((size, shape) => {
    const scale = MARK_SIZE / Math.max(size.width, size.height);
    const canvas = newCanvas(size.width * scale, size.height * scale);
    paint(canvas.getContext('2d')!, size, scale, { ...watermark, opacity: 1 });
    return `.mark[data-shape="${shape}"] { background-image: url(${canvas.toDataURL()}); }`;
  });
  markSheet.replaceSync(rules.join('\n'));
}

/** Contoh besar: halaman pertama yang diberi watermark, digambar seperti hasilnya. */
async function drawSample(watermark: Watermark) {
  const mine = ++turn;
  const size = sizes[watermark.from - 1];
  const zoom = Math.min(frame.clientWidth / size.width, frame.clientHeight / size.height);
  if (!preview || !(zoom > 0)) return;
  caption.textContent = `Contoh di halaman ${watermark.from}`;
  const scale = zoom * Math.min(Math.max(devicePixelRatio, 1), 2);
  const key = `${watermark.from} ${scale}`;
  if (drawn?.key !== key) {
    try {
      const canvas = await drawPart(preview, watermark.from, size.width, { left: 0, top: 0, ...size }, scale);
      if (mine !== turn) return;
      drawn = { key, canvas };
    } catch {
      if (mine === turn) frame.textContent = 'Contoh tidak tersedia';
      return;
    }
  }
  const canvas = newCanvas(drawn.canvas.width, drawn.canvas.height);
  canvas.style.width = `${size.width * zoom}px`;
  const context = canvas.getContext('2d')!;
  context.drawImage(drawn.canvas, 0, 0);
  paint(context, size, scale, watermark);
  canvas.role = 'img';
  canvas.ariaLabel = `Halaman ${watermark.from} dengan watermark "${watermark.text}"`;
  frame.replaceChildren(canvas);
}

function show(message?: string) {
  const watermark = read();
  const error = problem(watermark);
  wrong.textContent = error;
  text.setAttribute('aria-invalid', String(error !== '' && error !== range.problem()));
  strength.style.setProperty('--at', `${((strength.valueAsNumber - 10) / 60) * 100}%`);
  strength.setAttribute('aria-valuetext', `${strength.value}%`);
  save.disabled = error !== '';
  bar.classList.toggle('ok', message !== undefined);
  summary.textContent = message ?? (error ? 'Betulkan dulu isiannya.' : `${watermark.to - watermark.from + 1} dari ${sizes.length} halaman diberi watermark.`);
  // Penggeser bisa mengirim puluhan perubahan per detik, jadi pratinjaunya cukup digambar sekali per bingkai layar.
  cancelAnimationFrame(waiting);
  waiting = requestAnimationFrame(() => {
    placeMarks(error ? undefined : watermark);
    if (!error) return void drawSample(watermark);
    turn++;
    frame.replaceChildren();
    caption.textContent = 'Contoh';
  });
}

function wrap(page: HTMLElement, index: number): HTMLElement {
  const cell = document.createElement('div');
  cell.className = 'cell';
  const sheet = document.createElement('div');
  sheet.className = 'sheet';
  const mark = document.createElement('div');
  mark.className = 'mark';
  mark.hidden = true;
  marks.push(mark);
  const label = document.createElement('span');
  label.className = 'caption';
  label.textContent = `Halaman ${index + 1}`;
  sheet.append(page, mark);
  cell.append(sheet, label);
  return cell;
}

onSinglePdf({
  opening() {
    turn++;
    cancelAnimationFrame(waiting);
    preview = undefined;
    drawn = undefined;
    frame.replaceChildren();
  },
  reset() {
    marks = [];
  },
  async prepare() {
    tools ??= await textTools();
  },
  wrap,
  ready(_, doc, pages) {
    preview = pages;
    sizes = doc.getPages().map(visibleArea);
    shapes = new Map();
    painted = '';
    for (const [index, { width, height }] of sizes.entries()) {
      // Hasil scan sering berbeda sedikit-sedikit ukurannya. Dibulatkan, supaya gambarnya tetap bisa dipakai bersama.
      const shape = (width / height).toFixed(2);
      if (!shapes.has(shape)) shapes.set(shape, { width, height });
      marks[index].dataset.shape = String([...shapes.keys()].indexOf(shape));
      // Halamannya di tengah kotak persegi yang sisinya sepanjang sisi terpanjang halaman.
      const longest = Math.max(width, height);
      marks[index].style.inset = `${50 - (height / longest) * 50}% ${50 - (width / longest) * 50}%`;
    }
    range.start(sizes.length);
    show();
  },
});

for (const id of ['tulisan', 'susunan', 'warna', 'jelas', 'dari', 'sampai']) find(id).addEventListener('input', () => show());
find('cepat').addEventListener('click', (event) => {
  const button = (event.target as Element).closest('button');
  if (!button) return;
  text.value = button.textContent!;
  show();
});

// Lebar layar berubah, misalnya HP diputar.
let width = 0;
new ResizeObserver(() => {
  if (frame.clientWidth === width || frame.clientWidth === 0) return;
  width = frame.clientWidth;
  if (preview && !problem(read())) void drawSample(read());
}).observe(frame);

save.addEventListener('click', async () => {
  const watermark = read();
  const name = `${find('nama').textContent!.replace(/\.pdf$/i, '')}-watermark.pdf`;
  show(await savePdf(save, name, sizes.length, (bytes) => watermarkPdf(bytes, watermark)));
});
