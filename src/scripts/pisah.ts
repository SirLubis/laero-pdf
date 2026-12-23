// Halaman Pisah PDF: pilih halaman dari pratinjau, lalu unduh sebagai PDF baru.
import { downloadBytes, fileSize, isTooLarge } from '../lib/files';
import { extractPages, hasForm } from '../lib/pdf';
import { renderThumbnails } from '../lib/thumbnails';
import { onFiles } from './dropzone';
import { openPdf, PROBLEMS } from './open';

const RESULT = 'halaman-terpilih.pdf';

const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const opening = find('membuka');
const failed = find('gagal');
const work = find('kerja');
const grid = find('halaman');
const bar = find('aksi');
const summary = find('ringkasan');
const all = find<HTMLButtonElement>('semua');
const save = find<HTMLButtonElement>('unduh');

let bytes: Uint8Array | undefined;
let boxes: HTMLInputElement[] = [];
let last = 0;
/** Naik tiap ada file baru, supaya file lama yang lambat dibuka tidak menimpa yang baru. */
let turn = 0;

const chosen = () => boxes.flatMap((box, index) => (box.checked ? [index] : []));

function show(message?: string) {
  const count = chosen().length;
  for (const box of boxes) box.closest('.cell')!.classList.toggle('on', box.checked);
  summary.textContent =
    message ?? (count === 0 ? 'Klik halaman yang mau diambil.' : `${count} dari ${boxes.length} halaman dipilih.`);
  bar.classList.toggle('ok', message !== undefined);
  all.textContent = count === boxes.length ? 'Batal semua' : 'Pilih semua';
  save.disabled = count === 0;
}

function fail(text: string) {
  failed.textContent = text;
  failed.hidden = false;
}

function cell(page: HTMLElement, index: number): HTMLElement {
  const label = document.createElement('label');
  label.className = 'cell';
  const caption = document.createElement('span');
  caption.className = 'caption';
  const box = document.createElement('input');
  box.type = 'checkbox';
  const word = document.createElement('span');
  word.className = 'word';
  word.textContent = 'Halaman ';
  const text = document.createElement('span');
  text.append(word, String(index + 1));
  caption.append(box, text);
  label.append(page, caption);
  boxes.push(box);
  // Shift + klik memilih semua halaman di antara klik sebelumnya dan klik ini.
  box.addEventListener('click', (event) => {
    if (event.shiftKey) {
      for (let i = Math.min(last, index); i <= Math.max(last, index); i++) boxes[i].checked = box.checked;
    }
    last = index;
    show();
  });
  // Shift + klik juga menyorot tulisan di browser, itu tidak diperlukan di sini.
  label.addEventListener('mousedown', (event) => event.shiftKey && event.preventDefault());
  return label;
}

onFiles(async (files) => {
  if (files.length === 0) return;
  const mine = ++turn;
  const file = files[0];
  failed.hidden = true;
  work.hidden = true;
  bytes = undefined;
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
  find('formulir').hidden = !hasForm(opened.doc);
  find('besar').hidden = !isTooLarge([file.size]);
  find('satu').hidden = files.length === 1;
  boxes = [];
  last = 0;
  work.hidden = false;
  try {
    await renderThumbnails(opened.bytes, grid, cell);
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
  show();
  work.scrollIntoView({ block: 'start' });
});

all.addEventListener('click', () => {
  const value = chosen().length < boxes.length;
  for (const box of boxes) box.checked = value;
  show();
});

save.addEventListener('click', async () => {
  if (!bytes) return;
  const mine = turn;
  const pages = chosen();
  failed.hidden = true;
  grid.inert = all.disabled = save.disabled = true;
  save.textContent = 'Menyiapkan…';
  let message: string | undefined;
  // Beri kesempatan layar menampilkan "Menyiapkan…" sebelum pekerjaan beratnya mulai.
  await new Promise((resolve) => setTimeout(resolve, 50));
  try {
    const result = await extractPages(bytes, pages);
    if (mine === turn) {
      downloadBytes(result, RESULT);
      message = `Selesai. ${RESULT} (${pages.length} halaman, ${fileSize(result.length)}) sedang diunduh.`;
    }
  } catch {
    if (mine === turn) {
      fail('Halamannya gagal diambil. Kalau filenya besar, coba pilih lebih sedikit halaman.');
      failed.scrollIntoView({ block: 'nearest' });
    }
  } finally {
    grid.inert = all.disabled = false;
    save.textContent = 'Unduh PDF';
    show(message);
  }
});
