// Halaman JPG/PNG ke PDF: kumpulkan gambar, urutkan, pilih ukuran halaman, lalu unduh.
import { downloadBytes, fileSize, isTooLarge, moveItem } from '../lib/files';
import { ImageError, imagesToPdf, normalizeImage, type ImageProblem, type PageSize, type Picture } from '../lib/images';
import { find } from './dom';
import { onFiles } from './dropzone';
import { makeGridSortable } from './sortable';

interface Item extends Picture {
  name: string;
  /** Ukuran file aslinya. */
  size: number;
  card: HTMLElement;
}

const RESULT = 'gambar.pdf';
const PROBLEMS: Record<ImageProblem, string> = {
  'bukan-gambar': 'bukan JPG atau PNG. Kalau ini foto HEIC atau WebP, simpan dulu sebagai JPG.',
  rusak: 'gambarnya rusak atau terlalu besar untuk perangkat ini.',
  hilang: 'tidak bisa dibaca, mungkin sudah dipindah. Pilih ulang filenya.',
};

const work = find('kerja');
const grid = find('halaman');
const template = find<HTMLTemplateElement>('kartu');
const opening = find('membuka');
const failed = find('gagal');
const large = find('besar');
const bar = find('aksi');
const summary = find('ringkasan');
const news = find('pengumuman');
const save = find<HTMLButtonElement>('unduh');

let items: Item[] = [];
/** Gambar yang masih antre dibaca. */
let waiting = 0;
let busy = false;

const part = (card: HTMLElement, name: string) => card.querySelector<HTMLElement>(`[data-${name}]`)!;

function show(message?: string) {
  // Kartu yang dipindah di layar kehilangan fokusnya, jadi fokusnya dikembalikan di akhir.
  const focused = document.activeElement as HTMLElement | null;
  items.forEach(({ card, name }, i) => {
    if (grid.children[i] !== card) grid.insertBefore(card, grid.children[i] ?? null);
    part(card, 'nomor').textContent = `${i + 1}.`;
    part(card, 'maju').setAttribute('aria-disabled', String(i === 0));
    part(card, 'mundur').setAttribute('aria-disabled', String(i === items.length - 1));
    for (const [button, label] of [
      ['maju', 'Majukan'],
      ['mundur', 'Mundurkan'],
      ['hapus', 'Hapus'],
    ]) {
      part(card, button).setAttribute('aria-label', `${label} gambar ${i + 1}, ${name}`);
    }
  });
  if (focused?.isConnected && focused !== document.activeElement) focused.focus({ preventScroll: true });

  work.hidden = items.length === 0;
  opening.hidden = waiting === 0;
  opening.textContent = `Membaca gambar, tinggal ${waiting} lagi…`;
  large.hidden = !isTooLarge(items.map((item) => item.size));
  summary.textContent = message ?? `${items.length} gambar jadi ${items.length} halaman.`;
  bar.classList.toggle('ok', message !== undefined);
  save.disabled = busy || waiting > 0 || items.length === 0;
}

function move(from: number, to: number) {
  if (to < 0 || to >= items.length) return;
  items = moveItem(items, from, to);
  news.textContent = `Gambar ${from + 1} pindah ke urutan ${to + 1}.`;
  show();
}

function remove(item: Item) {
  const at = items.indexOf(item);
  items = items.filter((other) => other !== item);
  item.card.remove();
  news.textContent = `${item.name} dihapus.`;
  show();
  const next = items[Math.min(at, items.length - 1)];
  (next ? part(next.card, 'hapus') : find('pilih-file')).focus();
}

function fail(text: string) {
  // Beberapa file bisa bermasalah sekaligus, jadi alasannya ditulis satu per baris.
  failed.textContent = failed.hidden ? text : `${failed.textContent}\n${text}`;
  failed.hidden = false;
}

async function read(file: File) {
  const card = (template.content.cloneNode(true) as DocumentFragment).querySelector<HTMLElement>('.cell')!;
  try {
    const picture = await normalizeImage(file, card.querySelector('canvas')!);
    const item: Item = { ...picture, name: file.name, size: file.size, card };
    part(card, 'nama').textContent = file.name;
    part(card, 'nama').title = file.name;
    part(card, 'maju').addEventListener('click', () => move(items.indexOf(item), items.indexOf(item) - 1));
    part(card, 'mundur').addEventListener('click', () => move(items.indexOf(item), items.indexOf(item) + 1));
    part(card, 'hapus').addEventListener('click', () => remove(item));
    items.push(item);
    // Langsung ditaruh di ujung, supaya kartu lain yang sedang diseret tidak terganggu.
    grid.append(card);
    if (items.length === 1) {
      show();
      work.scrollIntoView({ block: 'start' });
    }
  } catch (error) {
    fail(`${file.name}: ${PROBLEMS[error instanceof ImageError ? error.kind : 'rusak']}`);
  }
}

// Dibaca bergiliran, supaya memori tidak penuh kalau fotonya banyak.
let queue = Promise.resolve();
onFiles((files) => {
  if (busy || files.length === 0) return;
  failed.hidden = true;
  waiting += files.length;
  show();
  for (const file of files) {
    queue = queue
      .then(() => read(file))
      .then(() => {
        waiting--;
        show();
        // Tulisan masalahnya ada di atas gambar, jadi dibawa ke layar supaya tidak terlewat.
        if (waiting === 0 && !failed.hidden) failed.scrollIntoView({ block: 'nearest' });
      });
  }
});

makeGridSortable(grid, '[data-gambar]', move);

// Pesan "Selesai" tidak berlaku lagi begitu ukurannya diganti.
for (const choice of document.querySelectorAll('[name="ukuran"]')) choice.addEventListener('change', () => show());

save.addEventListener('click', async () => {
  const size = document.querySelector<HTMLInputElement>('[name="ukuran"]:checked')!.value as PageSize;
  const label = save.textContent;
  let message: string | undefined;
  busy = true;
  failed.hidden = true;
  work.inert = true;
  save.textContent = 'Menyiapkan…';
  // Beri kesempatan layar menampilkan "Menyiapkan…" sebelum pekerjaan beratnya mulai.
  await new Promise((resolve) => setTimeout(resolve, 50));
  try {
    const result = await imagesToPdf(items, size);
    downloadBytes(result, RESULT);
    message = `Selesai. ${RESULT} (${items.length} halaman, ${fileSize(result.length)}) sedang diunduh.`;
  } catch {
    fail('PDF gagal dibuat. Coba dengan lebih sedikit gambar.');
    failed.scrollIntoView({ block: 'nearest' });
  } finally {
    busy = false;
    work.inert = false;
    save.textContent = label;
    show(message);
    save.focus({ preventScroll: true });
  }
});
