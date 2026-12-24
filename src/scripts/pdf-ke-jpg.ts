// Halaman PDF ke JPG: pilih halaman dan ketajamannya, lalu unduh gambarnya.
import { downloadBytes, fileSize } from '../lib/files';
import type { Sharpness } from '../lib/jpg';
import { PageError, pagesToJpg } from '../lib/pdf-to-jpg';
import { find } from './dom';
import { pagePicker } from './pick';
import { grid, onSinglePdf } from './single';

const bar = find('aksi');
const summary = find('ringkasan');
const failed = find('gagal');
const choice = find<HTMLFieldSetElement>('ketajaman');
const all = find<HTMLButtonElement>('semua');
const save = find<HTMLButtonElement>('unduh');
const cancel = find<HTMLButtonElement>('batal');
const picker = pagePicker(all, () => show());

let bytes: Uint8Array;
/** Proses yang sedang berjalan. */
let job: AbortController | undefined;

function summaryText(): string {
  const pages = picker.chosen();
  if (pages.length === 0) return 'Klik halaman yang mau dijadikan gambar.';
  if (pages.length === 1) return `Halaman ${pages[0] + 1} jadi satu gambar JPG.`;
  return `${pages.length} halaman jadi ${pages.length} gambar dalam satu file ZIP.`;
}

function show(message?: string, done = false) {
  summary.textContent = message ?? summaryText();
  bar.classList.toggle('ok', done);
  save.disabled = picker.chosen().length === 0;
}

function setBusy(busy: boolean) {
  grid.inert = busy;
  choice.disabled = busy;
  all.hidden = save.hidden = busy;
  cancel.hidden = !busy;
}

function stop() {
  job?.abort();
  job = undefined;
  setBusy(false);
}

onSinglePdf({
  // File baru dipilih, jadi hasil dari file lama tidak diperlukan lagi.
  opening: stop,
  reset: picker.reset,
  wrap: picker.wrap,
  ready(content) {
    bytes = content;
    picker.setAll(true);
  },
});

// Pesan "Selesai" tidak berlaku lagi begitu ketajamannya diganti.
choice.addEventListener('change', () => show());

cancel.addEventListener('click', () => {
  stop();
  show('Dibatalkan. Tidak ada yang diunduh.');
  save.focus({ preventScroll: true });
});

save.addEventListener('click', async () => {
  const pages = picker.chosen();
  const sharpness = choice.querySelector<HTMLInputElement>(':checked')!.value as Sharpness;
  const mine = (job = new AbortController());
  failed.hidden = true;
  setBusy(true);
  show('Menyiapkan…');
  cancel.focus({ preventScroll: true });
  let message: string | undefined;
  try {
    const { name, data } = await pagesToJpg(bytes, pages, sharpness, mine.signal, (nth) => {
      if (job === mine) show(`Halaman ${nth} dari ${pages.length}…`);
    });
    if (job !== mine) return;
    downloadBytes(data, name, data.type);
    message = `Selesai. ${name} (${pages.length} gambar, ${fileSize(data.size)}) sedang diunduh.`;
  } catch (error) {
    if (job !== mine) return;
    failed.textContent =
      error instanceof PageError
        ? `Halaman ${error.page} gagal dijadikan gambar. Coba ketajaman Biasa, atau lepas centang halaman itu.`
        : 'Gambarnya gagal dibuat. Coba dengan lebih sedikit halaman.';
    failed.hidden = false;
    failed.scrollIntoView({ block: 'nearest' });
  }
  job = undefined;
  setBusy(false);
  show(message, message !== undefined);
  save.focus({ preventScroll: true });
});
