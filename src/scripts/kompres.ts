// Halaman Kompres PDF: tentukan ukurannya, lihat hasilnya, lalu unduh.
import { createCompressor, type Compress, type Outcome } from '../lib/compress';
import { openImage } from '../lib/encode';
import { downloadBytes, fileSize } from '../lib/files';
import { isSigned } from '../lib/pdf';
import { find } from './dom';
import { onSinglePdf } from './single';
import { sizePicker } from './size-picker';

const bar = find('aksi');
const summary = find('ringkasan');
const failed = find('gagal');
const start = find<HTMLButtonElement>('kompres');
const cancel = find<HTMLButtonElement>('batal');
const save = find<HTMLButtonElement>('unduh');

let original = 0;
let compress: Compress;
let result: Uint8Array | undefined;
/** Proses yang sedang berjalan. */
let job: AbortController | undefined;

const picker = sizePicker(() => reset());

function show(message: string) {
  summary.textContent = message;
  bar.classList.toggle('ok', result !== undefined);
  picker.disabled = job !== undefined;
  cancel.hidden = job === undefined;
  start.hidden = job !== undefined || result !== undefined;
  start.disabled = picker.size === undefined;
  save.hidden = result === undefined;
}

function reset(message = 'Atur ukurannya, lalu tekan Kompres.') {
  job?.abort();
  job = undefined;
  result = undefined;
  show(message);
}

onSinglePdf({
  opening: reset,
  ready(bytes, doc) {
    original = bytes.length;
    compress = createCompressor(bytes, openImage);
    picker.start(original);
    find('tanda').hidden = !isSigned(doc);
    reset();
  },
});

function describe({ bytes, reached, blurry, images }: Outcome, target: number): string {
  if (!images) return 'File ini tidak berisi gambar, jadi sudah ringkas dan tidak perlu dikompres.';
  if (!bytes) return 'File ini sudah ringkas, jadi tidak bisa dibuat lebih kecil lagi.';
  const percent = Math.floor((1 - bytes.length / original) * 100);
  const parts = [`${fileSize(original)} jadi ${fileSize(bytes.length)}, lebih kecil ${percent}%.`];
  if (!reached) parts.push(`Ini yang paling kecil, belum bisa sampai ${fileSize(target)}.`);
  if (blurry) parts.push('Gambarnya mungkin buram, jadi periksa dulu hasilnya.');
  return parts.join(' ');
}

cancel.addEventListener('click', () => {
  reset('Dibatalkan.');
  start.focus({ preventScroll: true });
});

start.addEventListener('click', async () => {
  const target = picker.size;
  if (!target) return;
  const mine = (job = new AbortController());
  failed.hidden = true;
  show('Membaca isi PDF…');
  cancel.focus({ preventScroll: true });
  // Beri kesempatan layar menampilkan tulisannya sebelum pekerjaan beratnya mulai.
  await new Promise((resolve) => setTimeout(resolve, 50));
  let message = '';
  try {
    const outcome = await compress(target, mine.signal, (step, nth, total) => {
      if (job === mine) show(`${step === 'ukur' ? 'Mengukur' : 'Mengecilkan'} gambar ${nth} dari ${total}…`);
    });
    if (job !== mine) return;
    result = outcome.images ? outcome.bytes : undefined;
    message = describe(outcome, target);
  } catch {
    if (job !== mine) return;
    message = 'Belum ada hasil.';
    failed.textContent = 'PDF ini gagal dikompres. Kalau filenya besar, coba tutup tab lain dulu.';
    failed.hidden = false;
    failed.scrollIntoView({ block: 'nearest' });
  }
  job = undefined;
  show(message);
  (result ? save : start).focus({ preventScroll: true });
});

save.addEventListener('click', () => {
  if (result) downloadBytes(result, `${find('nama').textContent!.replace(/\.pdf$/i, '')}-kecil.pdf`);
});
