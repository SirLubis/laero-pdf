// Halaman Kompres PDF: pilih tingkatnya, lihat hasilnya, lalu unduh.
import { compressPdf, type Level } from '../lib/compress';
import { encodeJpeg } from '../lib/encode';
import { downloadBytes, fileSize } from '../lib/files';
import { isSigned } from '../lib/pdf';
import { find } from './dom';
import { onSinglePdf } from './single';

const bar = find('aksi');
const summary = find('ringkasan');
const failed = find('gagal');
const choice = find<HTMLFieldSetElement>('tingkat');
const start = find<HTMLButtonElement>('kompres');
const cancel = find<HTMLButtonElement>('batal');
const save = find<HTMLButtonElement>('unduh');

let bytes: Uint8Array;
let result: Uint8Array | undefined;
/** Proses yang sedang berjalan. */
let job: AbortController | undefined;

const level = () => choice.querySelector<HTMLInputElement>(':checked')!.value as Level;

function show(message: string) {
  summary.textContent = message;
  bar.classList.toggle('ok', result !== undefined);
  choice.disabled = job !== undefined;
  cancel.hidden = job === undefined;
  start.hidden = job !== undefined || result !== undefined;
  save.hidden = result === undefined;
}

function reset(message = 'Pilih hasilnya, lalu tekan Kompres.') {
  job?.abort();
  job = undefined;
  result = undefined;
  show(message);
}

onSinglePdf({
  opening: reset,
  ready(content, doc) {
    bytes = content;
    find('tanda').hidden = !isSigned(doc);
  },
});

choice.addEventListener('change', () => reset());

cancel.addEventListener('click', () => {
  reset('Dibatalkan.');
  start.focus({ preventScroll: true });
});

start.addEventListener('click', async () => {
  const mine = (job = new AbortController());
  const picked = level();
  failed.hidden = true;
  show('Membaca isi PDF…');
  cancel.focus({ preventScroll: true });
  // Beri kesempatan layar menampilkan tulisannya sebelum pekerjaan beratnya mulai.
  await new Promise((resolve) => setTimeout(resolve, 50));
  let message = '';
  let images = false;
  try {
    const smaller = await compressPdf(bytes, picked, encodeJpeg, mine.signal, (nth, total) => {
      images = true;
      if (job === mine) show(`Gambar ${nth} dari ${total}…`);
    });
    if (job !== mine) return;
    result = smaller;
    if (result) {
      const percent = Math.floor((1 - result.length / bytes.length) * 100);
      message = `${fileSize(bytes.length)} jadi ${fileSize(result.length)}, lebih kecil ${percent}%.`;
    } else if (!images) {
      message = 'File ini tidak berisi gambar, jadi sudah ringkas dan tidak perlu dikompres.';
    } else {
      message = `File ini sudah ringkas, jadi tidak ada yang perlu diunduh.${picked === 'seimbang' ? ' Kamu bisa mencoba Paling kecil.' : ''}`;
    }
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
