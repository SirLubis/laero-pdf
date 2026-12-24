// Halaman Nomor halaman: atur nomornya, lihat pratinjaunya, lalu unduh.
import type { PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.min.mjs';
import { labelFor, labelSpot, numberPdf, visibleArea, type Numbering, type Position, type Style } from '../lib/numbering';
import { isSigned } from '../lib/pdf';
import { find } from './dom';
import { onSinglePdf, savePdf } from './single';

/** Tinggi potongan halaman di contoh besar, dalam poin untuk halaman A4. */
const SAMPLE_HEIGHT = 120;

const bar = find('aksi');
const summary = find('ringkasan');
const wrong = find('salah');
const save = find<HTMLButtonElement>('unduh');
const from = find<HTMLInputElement>('dari');
const to = find<HTMLInputElement>('sampai');
const first = find<HTMLInputElement>('awal');
const sample = find('contoh');
const caption = sample.querySelector('figcaption')!;
const frame = sample.querySelector<HTMLElement>('.sample')!;

let spots: HTMLElement[] = [];
/** Ukuran tiap halaman seperti yang terlihat di layar. */
let sizes: { width: number; height: number }[] = [];
let preview: PDFDocumentProxy | undefined;
/** Potongan halaman yang sudah digambar, tanpa nomor. */
let drawn: { key: string; canvas: HTMLCanvasElement } | undefined;
/** Naik tiap contoh diminta, supaya gambar yang terlambat jadi tidak dipakai. */
let turn = 0;

const checked = (id: string) => find(id).querySelector<HTMLInputElement>(':checked')!.value;

function read(): Numbering {
  return {
    position: checked('letak') as Position,
    style: checked('gaya') as Style,
    from: from.valueAsNumber,
    to: to.valueAsNumber,
    first: first.valueAsNumber,
  };
}

function problem(numbering: Numbering): string {
  const count = sizes.length;
  if (!from.checkValidity() || !to.checkValidity()) return `Isi nomor halaman dari 1 sampai ${count}.`;
  if (numbering.from > numbering.to) return 'Halaman awalnya lebih besar dari halaman akhirnya.';
  if (!first.checkValidity()) return 'Isi angka mulainya dengan 1 sampai 99999.';
  return '';
}

function placeSpots(numbering: Numbering | undefined) {
  for (const [index, spot] of spots.entries()) {
    const label = numbering && labelFor(index + 1, numbering);
    spot.hidden = !label;
    if (!label) continue;
    const { width, height } = sizes[index];
    const { x, y, align } = labelSpot(width, height, numbering.position);
    // Halamannya di tengah kotak persegi yang sisinya sepanjang sisi terpanjang halaman.
    const longest = Math.max(width, height);
    const top = numbering.position.startsWith('atas');
    spot.textContent = label;
    spot.style.left = `${50 + ((x - width / 2) / longest) * 100}%`;
    spot.style.top = `${50 + ((height / 2 - y) / longest) * 100}%`;
    spot.style.transform = `translate(${-align * 100}%, ${top ? -60 : -80}%)`;
  }
}

/** Contoh besar: potongan halaman pertama yang diberi nomor, digambar persis seperti hasilnya. */
async function drawSample(numbering: Numbering) {
  const mine = ++turn;
  const label = labelFor(numbering.from, numbering)!;
  const { width, height } = sizes[numbering.from - 1];
  const spot = labelSpot(width, height, numbering.position);
  const room = frame.clientWidth;
  if (!preview || room === 0) return;
  // Sekecil-kecilnya seukuran aslinya. Kalau layarnya sempit, cukup bagian di sekitar nomornya.
  const zoom = Math.max(room / width, 11 / spot.size);
  const shownHeight = Math.min(height, (SAMPLE_HEIGHT * spot.size) / 11);
  const left = Math.min(Math.max(0, spot.x - room / zoom / 2), Math.max(0, width - room / zoom));
  const top = numbering.position.startsWith('atas') ? 0 : height - shownHeight;
  const scale = zoom * Math.min(Math.max(devicePixelRatio, 1), 2);
  const key = [numbering.from, room, left, top].join();
  // Tempatnya disiapkan sebelum gambarnya jadi, supaya tombol di bawahnya tidak melompat saat mau diklik.
  caption.textContent = `Contoh di halaman ${numbering.from}`;
  frame.style.height = `${Math.round(shownHeight * zoom) + 2}px`;
  try {
    if (drawn?.key !== key) {
      const page = await preview.getPage(numbering.from);
      const natural = page.getViewport({ scale: 1 }).width;
      const canvas = document.createElement('canvas');
      canvas.width = Math.round((room / zoom) * scale);
      canvas.height = Math.round(shownHeight * scale);
      const viewport = page.getViewport({ scale: (scale * width) / natural, offsetX: -left * scale, offsetY: -top * scale });
      await page.render({ canvas, viewport }).promise;
      if (mine !== turn) return;
      drawn = { key, canvas };
    }
  } catch {
    if (mine === turn) sample.hidden = true;
    return;
  }
  const canvas = document.createElement('canvas');
  canvas.width = drawn.canvas.width;
  canvas.height = drawn.canvas.height;
  const context = canvas.getContext('2d')!;
  context.drawImage(drawn.canvas, 0, 0);
  context.font = `${spot.size * scale}px Helvetica, Arial, sans-serif`;
  context.textAlign = spot.align === 0 ? 'left' : spot.align === 1 ? 'right' : 'center';
  context.fillText(label, (spot.x - left) * scale, (height - spot.y - top) * scale);
  canvas.role = 'img';
  canvas.ariaLabel = `Potongan halaman ${numbering.from} dengan nomor "${label}"`;
  frame.replaceChildren(canvas);
}

function show(message?: string) {
  const numbering = read();
  const error = problem(numbering);
  wrong.textContent = error;
  save.disabled = error !== '';
  bar.classList.toggle('ok', message !== undefined);
  const count = numbering.to - numbering.from + 1;
  summary.textContent = message ?? (error ? 'Betulkan dulu angkanya.' : `${count} dari ${sizes.length} halaman diberi nomor.`);
  placeSpots(error ? undefined : numbering);
  if (error) {
    turn++;
    sample.hidden = true;
  } else {
    sample.hidden = false;
    void drawSample(numbering);
  }
}

function wrap(page: HTMLElement, index: number): HTMLElement {
  const cell = document.createElement('div');
  cell.className = 'cell';
  const sheet = document.createElement('div');
  sheet.className = 'sheet';
  const spot = document.createElement('span');
  spot.className = 'spot';
  spot.hidden = true;
  spots.push(spot);
  const text = document.createElement('span');
  text.className = 'caption';
  text.textContent = `Halaman ${index + 1}`;
  sheet.append(page, spot);
  cell.append(sheet, text);
  return cell;
}

onSinglePdf({
  opening() {
    turn++;
    preview = undefined;
    drawn = undefined;
    frame.replaceChildren();
  },
  reset() {
    spots = [];
  },
  wrap,
  ready(_, doc, pages) {
    preview = pages;
    sizes = doc.getPages().map(visibleArea);
    find('tanda').hidden = !isSigned(doc);
    from.max = to.max = String(sizes.length);
    from.value = first.value = '1';
    to.value = String(sizes.length);
    show();
  },
});

for (const id of ['letak', 'gaya', 'dari', 'sampai', 'awal']) find(id).addEventListener('input', () => show());

// Lebar layar berubah, misalnya HP diputar.
let width = 0;
new ResizeObserver(() => {
  if (frame.clientWidth === width || frame.clientWidth === 0) return;
  width = frame.clientWidth;
  if (preview && !problem(read())) void drawSample(read());
}).observe(frame);

save.addEventListener('click', async () => {
  const numbering = read();
  const name = `${find('nama').textContent!.replace(/\.pdf$/i, '')}-bernomor.pdf`;
  show(await savePdf(save, name, sizes.length, (bytes) => numberPdf(bytes, numbering)));
});
