// Mengecilkan PDF dengan mengecilkan gambar di dalamnya. Tulisan, tautan, dan formulirnya tidak disentuh.
import {
  decodePDFRawStream,
  PDFArray,
  PDFBool,
  PDFDict,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFStream,
  type PDFObject,
} from '@cantoo/pdf-lib';
import { imageSizes } from './image-usage';
import { shrink } from './images';
import { loadPdf } from './pdf';

export type Level = 'seimbang' | 'kecil';

/** `dpi` = titik per inci saat gambarnya tampil di halaman. */
const LEVELS: Record<Level, { dpi: number; quality: number }> = {
  seimbang: { dpi: 150, quality: 0.75 },
  kecil: { dpi: 110, quality: 0.65 },
};
const POINTS = 72;
/** Gambar baru dipakai kalau paling besar segini dari aslinya. Kalau tidak, mutunya turun tanpa hasil berarti. */
const WORTH = 0.9;
/** Sama, tapi untuk seluruh filenya. */
const WORTH_FILE = 0.97;

/** Gambar yang siap dibaca: JPEG utuh, atau titik-titik warnanya. */
export type Source = { jpeg: Uint8Array<ArrayBuffer> } | { rgba: Uint8ClampedArray<ArrayBuffer>; width: number; height: number };
/** Mengubah gambar jadi JPEG dengan ukuran dan mutu tertentu. */
export type Encode = (source: Source, width: number, height: number, quality: number) => Promise<Uint8Array>;

const name = (text: string) => PDFName.of(text);
const number = (dict: PDFDict, key: string) => {
  const value = dict.lookup(name(key));
  return value instanceof PDFNumber ? value.asNumber() : undefined;
};

/** Jumlah warna per titik: 1 = abu-abu, 3 = RGB. Susunan warna lain tidak didukung. */
function colours(space: PDFObject | undefined): 1 | 3 | undefined {
  if (space === name('DeviceGray')) return 1;
  if (space === name('DeviceRGB')) return 3;
  if (!(space instanceof PDFArray)) return;
  const kind = space.lookup(0);
  if (kind === name('CalGray')) return 1;
  if (kind === name('CalRGB')) return 3;
  const profile = kind === name('ICCBased') && space.lookup(1);
  const count = profile instanceof PDFStream && number(profile.dict, 'N');
  return count === 1 || count === 3 ? count : undefined;
}

/** Nama cara pemadatannya, misalnya ['FlateDecode']. */
function filters(dict: PDFDict): string[] {
  const filter = dict.lookup(name('Filter'));
  const list = filter instanceof PDFArray ? filter.asArray().map((_, i) => filter.lookup(i)) : filter ? [filter] : [];
  return list.map((item) => (item instanceof PDFName ? item.decodeText() : ''));
}

/**
 * Membuang catatan EXIF dan profil warna dari JPEG. Pembaca PDF mengabaikan keduanya,
 * sedangkan browser memakainya, jadi gambarnya bisa ikut berputar.
 * Hasilnya kosong kalau ukuran atau jumlah warnanya tidak sama dengan catatan di PDF.
 */
function plainJpeg(data: Uint8Array, width: number, height: number, count: number): Uint8Array<ArrayBuffer> | undefined {
  const kept: Uint8Array[] = [data.subarray(0, 2)];
  let matches = false;
  let at = 2;
  while (at + 4 <= data.length && data[at] === 0xff && data[at + 1] !== 0xda) {
    const marker = data[at + 1];
    const end = at + 2 + ((data[at + 2] << 8) | data[at + 3]);
    // SOF: bagian yang mencatat ukuran gambar. C4, C8, dan CC di rentang yang sama bukan SOF.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      const [h, w] = [(data[at + 5] << 8) | data[at + 6], (data[at + 7] << 8) | data[at + 8]];
      matches = w === width && h === height && data[at + 9] === count;
    }
    if (marker !== 0xe1 && marker !== 0xe2) kept.push(data.subarray(at, end));
    at = end;
  }
  if (!matches) return;
  kept.push(data.subarray(at));
  const result = new Uint8Array(kept.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of kept) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

/** Mengembalikan titik warna yang disimpan sebagai selisih dengan titik tetangganya, seperti di PNG. */
function undoPredictor(data: Uint8Array, row: number, count: number): Uint8Array {
  const rows = Math.floor(data.length / (row + 1));
  const result = new Uint8Array(rows * row);
  for (let y = 0; y < rows; y++) {
    const from = y * (row + 1);
    const to = y * row;
    const kind = data[from];
    for (let x = 0; x < row; x++) {
      const left = x < count ? 0 : result[to + x - count];
      const up = y === 0 ? 0 : result[to + x - row];
      let guess = 0;
      if (kind === 1) guess = left;
      else if (kind === 2) guess = up;
      else if (kind === 3) guess = (left + up) >> 1;
      else if (kind === 4) {
        const corner = x < count || y === 0 ? 0 : result[to + x - row - count];
        const [a, b, c] = [Math.abs(up - corner), Math.abs(left - corner), Math.abs(left + up - 2 * corner)];
        guess = a <= b && a <= c ? left : b <= c ? up : corner;
      }
      result[to + x] = data[from + 1 + x] + guess;
    }
  }
  return result;
}

function readPixels(stream: PDFRawStream, width: number, height: number, count: number): Source | undefined {
  const parms = stream.dict.lookup(name('DecodeParms'));
  const settings = parms instanceof PDFArray ? parms.lookup(parms.size() - 1) : parms;
  const predictor = settings instanceof PDFDict ? (number(settings, 'Predictor') ?? 1) : 1;
  if (predictor !== 1 && predictor < 10) return;
  if (predictor >= 10) {
    const dict = settings as PDFDict;
    if ((number(dict, 'Colors') ?? 1) !== count || number(dict, 'Columns') !== width || (number(dict, 'BitsPerComponent') ?? 8) !== 8) return;
  }
  let data = decodePDFRawStream(stream).decode();
  if (predictor >= 10) data = undoPredictor(data, width * count, count);
  const dots = width * height;
  if (data.length < dots * count) return;
  const rgba = new Uint8ClampedArray(dots * 4);
  for (let i = 0; i < dots; i++) {
    for (let c = 0; c < 3; c++) rgba[i * 4 + c] = data[i * count + (count === 1 ? 0 : c)];
    rgba[i * 4 + 3] = 255;
  }
  return { rgba, width, height };
}

/** Membaca gambar yang aman untuk dikecilkan. Yang lain dibiarkan apa adanya. */
function readImage(stream: PDFRawStream): { source: Source; width: number; height: number; count: 1 | 3 } | undefined {
  const { dict } = stream;
  const count = colours(dict.lookup(name('ColorSpace')));
  const [width, height] = [number(dict, 'Width'), number(dict, 'Height')];
  if (!count || !width || !height || number(dict, 'BitsPerComponent') !== 8) return;
  if (dict.lookup(name('ImageMask')) === PDFBool.True || dict.has(name('Decode'))) return;
  // Transparansi berdasarkan warna persis akan rusak, karena JPEG sedikit mengubah warnanya.
  if (dict.lookup(name('Mask')) instanceof PDFArray) return;
  const soft = dict.lookup(name('SMask'));
  if (soft instanceof PDFStream && soft.dict.has(name('Matte'))) return;

  const kinds = filters(dict);
  if (kinds.at(-1) === 'DCTDecode') {
    if (kinds.length > 1 || dict.has(name('DecodeParms'))) return;
    const jpeg = plainJpeg(stream.contents, width, height, count);
    return jpeg && { source: { jpeg }, width, height, count };
  }
  if (kinds.some((kind) => !['FlateDecode', 'LZWDecode', 'RunLengthDecode', 'ASCII85Decode', 'ASCIIHexDecode'].includes(kind))) return;
  const source = readPixels(stream, width, height, count);
  return source && { source, width, height, count };
}

/**
 * Hasilnya kosong kalau file ini tidak bisa dibuat lebih kecil.
 * `progress` dipanggil sebelum tiap gambar, dengan urutannya dihitung dari 1.
 */
export async function compressPdf(
  bytes: Uint8Array,
  level: Level,
  encode: Encode,
  signal: AbortSignal,
  progress: (nth: number, total: number) => void,
): Promise<Uint8Array | undefined> {
  const { dpi, quality } = LEVELS[level];
  const doc = await loadPdf(bytes);
  const images = [...imageSizes(doc)];
  let changed = false;
  for (const [index, [ref, shown]] of images.entries()) {
    signal.throwIfAborted();
    progress(index + 1, images.length);
    try {
      changed = (await replaceImage(ref, shown)) || changed;
    } catch {
      // Gambar ini tidak bisa dibaca browser, jadi dibiarkan seperti aslinya.
      signal.throwIfAborted();
    }
  }
  signal.throwIfAborted();
  if (!changed) return;
  // Tanpa `rewrite`, perubahannya bisa ditempelkan di belakang file asli, jadi malah lebih besar.
  const result = await doc.save({ rewrite: true, updateFieldAppearances: false });
  signal.throwIfAborted();
  return result.length < bytes.length * WORTH_FILE ? result : undefined;

  async function replaceImage(ref: PDFRef, shown: { width: number; height: number }): Promise<boolean> {
    const stream = doc.context.lookup(ref);
    if (!(stream instanceof PDFRawStream)) return false;
    const image = readImage(stream);
    if (!image) return false;
    const scale = Math.min(1, Math.max((shown.width * dpi) / POINTS / image.width, (shown.height * dpi) / POINTS / image.height));
    const { width, height } = shrink(Math.round(image.width * scale), Math.round(image.height * scale));
    const jpeg = await encode(image.source, width, height, quality);
    if (jpeg.length > stream.contents.length * WORTH) return false;

    const dict = stream.dict.clone(doc.context);
    dict.set(name('Width'), PDFNumber.of(width));
    dict.set(name('Height'), PDFNumber.of(height));
    dict.set(name('Filter'), name('DCTDecode'));
    dict.delete(name('DecodeParms'));
    // JPEG hasil browser selalu berisi tiga warna, juga untuk gambar abu-abu.
    if (image.count === 1) dict.set(name('ColorSpace'), name('DeviceRGB'));
    doc.context.assign(ref, PDFRawStream.of(dict, jpeg));
    return true;
  }
}
