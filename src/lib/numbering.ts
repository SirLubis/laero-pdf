// Memberi nomor halaman. Isi lama halamannya tidak diubah, nomornya ditambahkan di atasnya.
import { PDFArray, PDFDict, PDFName, PDFNumber, StandardFonts, type PDFPage, type PDFRef } from '@cantoo/pdf-lib';
import { loadPdf } from './pdf';

export type Position = `${'atas' | 'bawah'}-${'kiri' | 'tengah' | 'kanan'}`;
export type Style = 'angka' | 'romawi' | 'kata' | 'dari';

export interface Numbering {
  position: Position;
  style: Style;
  /** Halaman pertama dan terakhir yang diberi nomor, dihitung dari 1. */
  from: number;
  to: number;
  /** Nomor untuk halaman `from`. */
  first: number;
}

const SIZE = 11;
const MARGIN = 36;
/** Sisi pendek kertas A3. Halaman yang lebih besar memakai nomor yang ikut membesar. */
const LARGE = 842;
/** Tinggi angka dibanding ukuran hurufnya. */
const DIGIT = 0.72;

const ROMAN: [number, string][] = [
  [1000, 'm'],
  [900, 'cm'],
  [500, 'd'],
  [400, 'cd'],
  [100, 'c'],
  [90, 'xc'],
  [50, 'l'],
  [40, 'xl'],
  [10, 'x'],
  [9, 'ix'],
  [5, 'v'],
  [4, 'iv'],
  [1, 'i'],
];

/** Angka romawi hanya ada sampai 3999, setelah itu memakai angka biasa. */
function roman(value: number): string {
  if (value > 3999) return String(value);
  let text = '';
  for (const [amount, letters] of ROMAN) {
    while (value >= amount) {
      text += letters;
      value -= amount;
    }
  }
  return text;
}

/** Tulisan untuk satu halaman, dihitung dari 1. Kosong kalau halaman itu tidak diberi nomor. */
export function labelFor(page: number, { style, from, to, first }: Numbering): string | undefined {
  if (page < from || page > to) return;
  const value = first + page - from;
  if (style === 'romawi') return roman(value);
  if (style === 'kata') return `Halaman ${value}`;
  if (style === 'dari') return `${value} dari ${first + to - from}`;
  return String(value);
}

/**
 * Letak nomor di halaman selebar `width` dan setinggi `height` seperti yang terlihat di layar.
 * `x` dan `y` dihitung dari kiri bawah. `align`: bagian tulisan yang menempel di `x`, 0 = awal, 1 = akhir.
 */
export function labelSpot(width: number, height: number, position: Position): { size: number; x: number; y: number; align: 0 | 0.5 | 1 } {
  const short = Math.min(width, height);
  const scale = Math.max(1, short / LARGE);
  const size = SIZE * scale;
  const margin = Math.min(MARGIN * scale, short * 0.06);
  const [edge, side] = position.split('-');
  const align = side === 'kiri' ? 0 : side === 'kanan' ? 1 : 0.5;
  return {
    size,
    x: margin + (width - 2 * margin) * align,
    y: edge === 'bawah' ? margin : height - margin - size * DIGIT,
    align,
  };
}

/** Bagian halaman yang terlihat, putarannya, dan ukuran satuannya. */
export function visibleArea(page: PDFPage) {
  const media = page.getMediaBox();
  const crop = page.getCropBox();
  const left = Math.max(media.x, crop.x);
  const bottom = Math.max(media.y, crop.y);
  const right = Math.min(media.x + media.width, crop.x + crop.width);
  const top = Math.min(media.y + media.height, crop.y + crop.height);
  const box = right > left && top > bottom ? { x: left, y: bottom, width: right - left, height: top - bottom } : media;
  const turn = ((page.getRotation().angle % 360) + 360) % 360;
  const unit = page.node.lookupMaybe(PDFName.of('UserUnit'), PDFNumber)?.asNumber() ?? 1;
  const [width, height] = turn % 180 === 0 ? [box.width, box.height] : [box.height, box.width];
  /** `width` dan `height` seperti yang terlihat, setelah diputar. */
  return { box, turn, unit, width: width * unit, height: height * unit };
}

/** Mengubah titik yang terlihat di layar jadi titik di halaman aslinya, beserta arah tulisannya. */
function toPage({ box, turn, unit }: ReturnType<typeof visibleArea>, x: number, y: number): number[] {
  const [right, up] = [x / unit, y / unit];
  if (turn === 90) return [0, 1, -1, 0, box.x + box.width - up, box.y + right];
  if (turn === 180) return [-1, 0, 0, -1, box.x + box.width - right, box.y + box.height - up];
  if (turn === 270) return [0, -1, 1, 0, box.x + up, box.y + box.height - right];
  return [1, 0, 0, 1, box.x + right, box.y + up];
}

/** Nama huruf di dalam PDF, dibuat khas supaya tidak bentrok dengan huruf milik filenya. */
const FONT = PDFName.of('LAeroNomor');

/** Mendaftarkan huruf untuk halaman ini. Daftarnya sering dipakai bersama oleh banyak halaman, jadi cukup ditambah sekali. */
function addFont({ node, doc: { context } }: PDFPage, font: PDFRef) {
  let resources = node.Resources();
  if (!resources) node.set(PDFName.of('Resources'), (resources = context.obj({})));
  let fonts = resources.lookupMaybe(PDFName.of('Font'), PDFDict);
  if (!fonts) resources.set(PDFName.of('Font'), (fonts = context.obj({})));
  if (!fonts.has(FONT)) fonts.set(FONT, font);
}

export async function numberPdf(bytes: Uint8Array, numbering: Numbering): Promise<Uint8Array> {
  const doc = await loadPdf(bytes);
  const { from, to, first, position } = numbering;
  if (![from, to, first].every(Number.isInteger) || from < 1 || to < from || to > doc.getPageCount() || first < 1) {
    throw new RangeError('Halaman atau angkanya tidak masuk akal');
  }
  const { context } = doc;
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const [before, after] = [context.register(context.stream('q')), context.register(context.stream('Q'))];

  for (const [index, page] of doc.getPages().entries()) {
    const label = labelFor(index + 1, numbering);
    if (!label) continue;
    const area = visibleArea(page);
    const { size, x, y, align } = labelSpot(area.width, area.height, position);
    const matrix = toPage(area, x - font.widthOfTextAtSize(label, size) * align, y).map((n) => Number(n.toFixed(3)));
    const text = `q BT 0 g ${FONT} ${Number((size / area.unit).toFixed(3))} Tf ${matrix.join(' ')} Tm ${font.encodeText(label)} Tj ET Q`;

    addFont(page, font.ref);
    const old = page.node.Contents();
    const oldRef = page.node.get(PDFName.of('Contents'));
    // Isi lama diapit q dan Q, supaya skala dan warnanya tidak terbawa ke nomor.
    const contents = old instanceof PDFArray ? old.asArray() : old && oldRef ? [oldRef] : [];
    page.node.set(PDFName.of('Contents'), context.obj([before, ...contents, after, context.register(context.stream(text))]));
  }
  return doc.save({ rewrite: true, updateFieldAppearances: false });
}
