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

/** Tingkat mutu dari yang paling kecil. `dpi` = titik per inci saat gambarnya tampil di halaman. */
const LEVELS = [
  { dpi: 50, quality: 0.35 },
  { dpi: 75, quality: 0.5 },
  { dpi: 110, quality: 0.65 },
  { dpi: 150, quality: 0.75 },
  { dpi: 200, quality: 0.82 },
  { dpi: 300, quality: 0.9 },
];
/** Di bawah ini tulisan di hasil scan mulai sulit dibaca. */
const CLEAR_DPI = 100;
const POINTS = 72;
/** Gambar baru dipakai kalau paling besar segini dari aslinya. Kalau tidak, mutunya turun tanpa hasil berarti. */
const WORTH = 0.9;
/** Sama, tapi untuk seluruh filenya. */
const WORTH_FILE = 0.97;
/** Hasil sebesar ini dari ukuran yang diminta sudah dianggap pas. */
const CLOSE = 0.9;
const MAX_TRIES = 4;

/** Gambar yang siap dibaca: JPEG utuh, atau titik-titik warnanya. */
export type Source = { jpeg: Uint8Array<ArrayBuffer> } | { rgba: Uint8ClampedArray<ArrayBuffer>; width: number; height: number };
/** Membuka gambar sekali, lalu bisa dijadikan JPEG berkali-kali dengan ukuran dan mutu berbeda. */
export type OpenImage = (source: Source) => Promise<{
  encode: (width: number, height: number, quality: number) => Promise<Uint8Array>;
  close: () => void;
}>;

export interface Outcome {
  /** Kosong kalau file ini tidak bisa dibuat lebih kecil. */
  bytes?: Uint8Array;
  /** Ukuran yang diminta tercapai. Kalau tidak, `bytes` adalah hasil terkecil yang bisa dibuat. */
  reached: boolean;
  /** Ada gambar yang mungkin jadi buram. */
  blurry: boolean;
  /** PDF ini berisi gambar. */
  images: boolean;
}
/** Dipanggil sebelum tiap gambar, dengan urutannya dihitung dari 1. */
export type Progress = (step: 'ukur' | 'kecilkan', nth: number, total: number) => void;
export type Compress = (target: number, signal: AbortSignal, progress: Progress) => Promise<Outcome>;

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

interface Item {
  ref: PDFRef;
  stream: PDFRawStream;
  shown: { width: number; height: number };
}

/** Tingkat di antara dua tingkat LEVELS, misalnya 2,5. */
function levelAt(position: number): { dpi: number; quality: number } {
  const low = LEVELS[Math.floor(position)];
  const high = LEVELS[Math.ceil(position)];
  const part = position % 1;
  return { dpi: low.dpi * (high.dpi / low.dpi) ** part, quality: low.quality + (high.quality - low.quality) * part };
}

/**
 * Menyiapkan satu PDF untuk dikecilkan sampai ukuran tertentu, dalam byte.
 * Ukuran gambarnya diingat, jadi mencoba ukuran lain untuk file yang sama lebih cepat.
 */
export function createCompressor(bytes: Uint8Array, open: OpenImage): Compress {
  let prepared: ReturnType<typeof prepare> | undefined;
  /** Ukuran file di tiap tingkat yang sudah pernah dicoba, urut dari tingkat terkecil. */
  let known: { position: number; size: number }[] = [];

  async function prepare() {
    const doc = await loadPdf(bytes);
    const items: Item[] = [];
    const sizes = imageSizes(doc);
    for (const [ref, shown] of sizes) {
      const stream = doc.context.lookup(ref);
      if (stream instanceof PDFRawStream) items.push({ ref, stream, shown });
    }
    // Tanpa `rewrite`, perubahannya bisa ditempelkan di belakang file asli, jadi malah lebih besar.
    const save = () => doc.save({ rewrite: true, updateFieldAppearances: false });
    return { doc, items, save, plain: (await save()).length, images: sizes.size > 0 };
  }

  /** Mengerjakan `use` untuk tiap gambar yang bisa dibaca. Gambar lain dikeluarkan dari daftar. */
  async function eachImage(
    items: Item[],
    signal: AbortSignal,
    step: (nth: number, total: number) => void,
    use: (item: Item, count: 1 | 3, encode: (level: { dpi: number; quality: number }) => Promise<{ jpeg: Uint8Array; width: number; height: number }>) => Promise<void>,
  ) {
    const all = [...items];
    for (const [index, item] of all.entries()) {
      signal.throwIfAborted();
      step(index + 1, all.length);
      let opened: Awaited<ReturnType<OpenImage>> | undefined;
      try {
        const image = readImage(item.stream);
        if (!image) throw new Error('Jenis gambar ini dibiarkan');
        opened = await open(image.source);
        const { encode } = opened;
        await use(item, image.count, async ({ dpi, quality }) => {
          signal.throwIfAborted();
          const { shown } = item;
          const scale = Math.min(1, Math.max((shown.width * dpi) / POINTS / image.width, (shown.height * dpi) / POINTS / image.height));
          const size = shrink(Math.max(1, Math.round(image.width * scale)), Math.max(1, Math.round(image.height * scale)));
          return { ...size, jpeg: await encode(size.width, size.height, quality) };
        });
      } catch {
        signal.throwIfAborted();
        // Tidak bisa dibaca browser, jadi dibiarkan seperti aslinya.
        items.splice(items.indexOf(item), 1);
      } finally {
        opened?.close();
      }
    }
    signal.throwIfAborted();
  }

  async function measure(items: Item[], plain: number, signal: AbortSignal, progress: Progress) {
    const totals = LEVELS.map(() => plain);
    await eachImage(items, signal, (...at) => progress('ukur', ...at), async ({ stream }, _, encode) => {
      const saved = LEVELS.map(() => 0);
      for (const [index, level] of LEVELS.entries()) {
        const { jpeg } = await encode(level);
        // Tingkat di atasnya pasti lebih besar lagi, jadi gambar aslinya yang dipakai.
        if (jpeg.length > stream.contents.length * WORTH) break;
        saved[index] = stream.contents.length - jpeg.length;
      }
      saved.forEach((amount, index) => (totals[index] -= amount));
    });
    known = totals.map((size, position) => ({ position, size }));
  }

  /** Perkiraan tingkat tertinggi yang masih muat, dari dua tingkat terdekat yang sudah diketahui. */
  function guess(target: number): number {
    const above = known.findIndex(({ size }) => size > target);
    if (above === -1) return known.at(-1)!.position;
    if (above === 0) return 0;
    const [low, high] = [known[above - 1], known[above]];
    const part = Math.log(target / low.size) / Math.log(high.size / low.size);
    return low.position + (high.position - low.position) * Math.min(0.98, part);
  }

  return async (target, signal, progress) => {
    prepared ??= prepare();
    // Yang gagal, misalnya karena memori penuh, boleh dicoba lagi.
    prepared.catch(() => (prepared = undefined));
    const { doc, items, save, plain, images } = await prepared;
    signal.throwIfAborted();
    const outcome = (result: Uint8Array | undefined, blurry: boolean): Outcome => {
      const smaller = result && result.length < bytes.length * WORTH_FILE ? result : undefined;
      return { bytes: smaller, reached: smaller !== undefined && smaller.length <= target, blurry: smaller !== undefined && blurry, images };
    };
    const restore = () => items.forEach(({ ref, stream }) => doc.context.assign(ref, stream));
    if (plain <= target || !images) {
      restore();
      return outcome(await save(), false);
    }
    if (known.length === 0) await measure(items, plain, signal, progress);

    let best: { result: Uint8Array; blurry: boolean } | undefined;
    let position = guess(target * 0.98);
    for (let tries = 1; ; tries++) {
      const level = levelAt(position);
      let blurry = false;
      restore();
      await eachImage(items, signal, (...at) => progress('kecilkan', ...at), async ({ ref, stream }, count, encode) => {
        const { jpeg, width, height } = await encode(level);
        if (jpeg.length > stream.contents.length * WORTH) return;
        const dict = stream.dict.clone(doc.context);
        blurry ||= level.dpi < CLEAR_DPI && width < number(dict, 'Width')!;
        dict.set(name('Width'), PDFNumber.of(width));
        dict.set(name('Height'), PDFNumber.of(height));
        dict.set(name('Filter'), name('DCTDecode'));
        dict.delete(name('DecodeParms'));
        // JPEG hasil browser selalu berisi tiga warna, juga untuk gambar abu-abu.
        if (count === 1) dict.set(name('ColorSpace'), name('DeviceRGB'));
        doc.context.assign(ref, PDFRawStream.of(dict, jpeg));
      });
      const result = await save();
      signal.throwIfAborted();
      const fits = result.length <= target;
      if (position === 0 || (fits && result.length > (best?.result.length ?? 0))) best = { result, blurry };
      const full = position === LEVELS.length - 1;
      if (position === 0 || (fits && (full || result.length >= target * CLOSE)) || (tries >= MAX_TRIES && best)) break;

      known = [...known.filter((item) => item.position !== position), { position, size: result.length }].sort((a, b) => a.position - b.position);
      // Kehabisan percobaan: pakai tingkat di bawahnya yang sudah pasti muat.
      const sure = known.filter(({ size }) => size <= target).at(-1)?.position ?? 0;
      position = tries >= MAX_TRIES ? sure : guess(target * 0.96);
      if (tries > MAX_TRIES) position = 0;
    }
    return outcome(best!.result, best!.blurry);
  };
}
