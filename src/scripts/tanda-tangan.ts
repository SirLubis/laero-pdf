// Halaman Tanda tangan: buat tanda tangannya, taruh di halaman PDF, lalu unduh.
import { ImageError, normalizeImage, type ImageProblem } from '../lib/images';
import type { Colour } from '../lib/ink';
import { flattenPaper, liftInk, type Scan } from '../lib/ink-photo';
import { signPdf, type Signature } from '../lib/sign';
import { visibleArea } from '../lib/stamp';
import { find } from './dom';
import { drawingPad, paintInk } from './pad';
import { pageSheet } from './sheet';
import { onSinglePdf, savePdf } from './single';

const INKS: Record<string, Colour> = { hitam: [0.05, 0.05, 0.08], biru: [0.05, 0.16, 0.55] };
/** Sisi terpanjang foto yang diolah. Cukup tajam untuk dicetak, dan tetap ringan di HP. */
const PHOTO_SIZE = 1200;
/** Lebar gambar tanda tangan yang dipakai di layar. */
const PICTURE_SIZE = 1000;
const PROBLEMS: Record<ImageProblem, string> = {
  'bukan-gambar': 'Fotonya bukan JPG atau PNG. Kalau ini foto HEIC atau WebP, simpan dulu sebagai JPG.',
  rusak: 'Fotonya rusak atau terlalu besar untuk perangkat ini.',
  hilang: 'Fotonya tidak bisa dibaca, mungkin sudah dipindah. Pilih ulang.',
};

const bar = find('aksi');
const summary = find('ringkasan');
const save = find<HTMLButtonElement>('unduh');
const put = find<HTMLButtonElement>('pasang');
const undo = find<HTMLButtonElement>('urungkan');
const clear = find<HTMLButtonElement>('kosongkan');
const photoInput = find<HTMLInputElement>('pilih-foto');
const photoProblem = find('foto-gagal');
const photoResult = find('hasil-foto');
const clean = find<HTMLInputElement>('kebersihan');
const goTo = find<HTMLInputElement>('ke-halaman');
const previous = find<HTMLButtonElement>('sebelumnya');
const next = find<HTMLButtonElement>('berikutnya');

let count = 0;
/** Foto terakhir yang kertasnya sudah diratakan, siap dipisahkan tintanya. */
let photo: { flat: Uint8ClampedArray; width: number; height: number } | undefined;
let scan: Scan | undefined;
/** Naik tiap ada foto baru, supaya foto lama yang lambat dibaca tidak menimpa yang baru. */
let turn = 0;
let waiting = 0;

const checked = (id: string) => find(id).querySelector<HTMLInputElement>(':checked')!.value;
const drawing = () => checked('cara') === 'gambar';

const pad = drawingPad(find<HTMLCanvasElement>('papan'), () => INKS[checked('tinta')], refresh);
const sheet = pageSheet(find('lembar'), () => show());

/** Menyalakan tombol yang bisa dipakai sekarang. */
function refresh() {
  find('ajakan').hidden = !pad.isEmpty();
  undo.disabled = clear.disabled = pad.isEmpty();
  find('cara-gambar').hidden = !drawing();
  find('cara-foto').hidden = drawing();
  put.disabled = drawing() ? pad.isEmpty() : !scan;
}

function show(message?: string) {
  const spots = sheet.placements();
  const pages = [...new Set(spots.map(({ page }) => page))].sort((a, b) => a - b);
  const named = pages.length > 5 ? `${pages.length} halaman` : `halaman ${pages.join(', ')}`;
  const text = message ?? `${spots.length} tanda tangan di ${named}.`;
  // Dipanggil terus selama digeser. Pembaca layar tidak perlu mendengar kalimat yang sama berulang kali.
  if (summary.textContent !== text) summary.textContent = text;
  bar.classList.toggle('ok', message !== undefined);
  bar.hidden = spots.length === 0;
}

function go(to: number) {
  const number = Math.min(Math.max(Math.round(to) || sheet.number(), 1), count);
  goTo.value = String(number);
  previous.disabled = number === 1;
  next.disabled = number === count;
  if (number !== sheet.number()) sheet.go(number);
}

/** Gambar tanda tangan untuk layar. */
function picture(signature: Signature): string {
  const canvas = document.createElement('canvas');
  if (signature.kind === 'scan') {
    canvas.width = signature.width;
    canvas.height = signature.height;
    canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(signature.rgba), signature.width, signature.height), 0, 0);
  } else {
    const scale = PICTURE_SIZE / Math.max(signature.width, signature.height);
    canvas.width = Math.ceil(signature.width * scale);
    canvas.height = Math.ceil(signature.height * scale);
    paintInk(canvas.getContext('2d')!, signature.segments, signature.colour, scale);
  }
  return canvas.toDataURL();
}

function lift() {
  clean.style.setProperty('--at', `${clean.value}%`);
  if (!photo) return;
  scan = liftInk(photo.flat, photo.width, photo.height, clean.valueAsNumber);
  photoResult.replaceChildren();
  if (scan) {
    const image = document.createElement('img');
    image.src = picture(scan);
    image.alt = 'Tanda tangan dari foto, tanpa kertasnya';
    photoResult.append(image);
  }
  photoProblem.textContent = scan ? '' : 'Tintanya tidak kelihatan. Geser ke kiri, atau foto ulang di tempat yang lebih terang.';
  refresh();
}

async function takePhoto(file: File) {
  const mine = ++turn;
  photo = scan = undefined;
  photoResult.replaceChildren();
  photoProblem.textContent = '';
  find('rapikan').hidden = true;
  find('foto-proses').hidden = false;
  refresh();
  try {
    const { bytes, type } = await normalizeImage(file);
    const bitmap = await createImageBitmap(new Blob([bytes as BlobPart], { type }));
    const scale = Math.min(1, PHOTO_SIZE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    // PNG yang sudah tembus pandang dianggap berada di atas kertas putih.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    if (mine !== turn) return;
    const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
    photo = { flat: flattenPaper(data, width, height), width, height };
    find('rapikan').hidden = false;
    lift();
  } catch (error) {
    if (mine === turn) photoProblem.textContent = PROBLEMS[error instanceof ImageError ? error.kind : 'rusak'];
  } finally {
    if (mine === turn) find('foto-proses').hidden = true;
  }
}

onSinglePdf({
  // Foto yang dijatuhkan selagi PDF-nya terbuka jelas tanda tangannya, bukan file baru.
  takeOther(file) {
    if (!/^image\//.test(file.type)) return false;
    find('cara').querySelector<HTMLInputElement>('[value="foto"]')!.checked = true;
    void takePhoto(file);
    find('cara').scrollIntoView({ block: 'nearest' });
    return true;
  },
  opening: () => sheet.close(),
  ready(bytes, doc) {
    const sizes = doc.getPages().map(visibleArea);
    count = sizes.length;
    void sheet.open(bytes, sizes);
    goTo.max = String(count);
    find('jumlah').textContent = String(count);
    find('pindah').hidden = count === 1;
    go(1);
    refresh();
    show();
  },
});

find('cara').addEventListener('input', refresh);
find('tinta').addEventListener('input', pad.repaint);
undo.addEventListener('click', pad.undo);
clear.addEventListener('click', pad.clear);
photoInput.addEventListener('change', () => {
  const file = photoInput.files?.[0];
  if (file) void takePhoto(file);
  photoInput.value = '';
});
clean.addEventListener('input', () => {
  cancelAnimationFrame(waiting);
  waiting = requestAnimationFrame(lift);
});
previous.addEventListener('click', () => go(sheet.number() - 1));
next.addEventListener('click', () => go(sheet.number() + 1));
goTo.addEventListener('change', () => go(goTo.valueAsNumber));

put.addEventListener('click', () => {
  const signature = drawing() ? pad.ink() : scan;
  if (signature) sheet.add(signature, picture(signature));
});

save.addEventListener('click', async () => {
  const placements = sheet.placements();
  const name = `${find('nama').textContent!.replace(/\.pdf$/i, '')}-ttd.pdf`;
  show(await savePdf(save, name, count, (bytes) => signPdf(bytes, placements)));
});

refresh();
