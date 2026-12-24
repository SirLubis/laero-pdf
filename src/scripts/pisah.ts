// Halaman Pisah PDF: pilih halaman dari pratinjau, lalu unduh sebagai PDF baru.
import { extractPages } from '../lib/pdf';
import { find } from './dom';
import { onSinglePdf, savePdf } from './single';

const bar = find('aksi');
const summary = find('ringkasan');
const all = find<HTMLButtonElement>('semua');
const save = find<HTMLButtonElement>('unduh');

let boxes: HTMLInputElement[] = [];
let last = 0;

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

onSinglePdf({
  reset() {
    boxes = [];
    last = 0;
  },
  wrap: cell,
  ready: () => show(),
});

all.addEventListener('click', () => {
  const value = chosen().length < boxes.length;
  for (const box of boxes) box.checked = value;
  show();
});

save.addEventListener('click', async () => {
  const pages = chosen();
  show(await savePdf(save, 'halaman-terpilih.pdf', pages.length, (bytes) => extractPages(bytes, pages)));
});
