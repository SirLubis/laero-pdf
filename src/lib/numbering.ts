// Memberi nomor halaman. Isi lama halamannya tidak diubah, nomornya ditambahkan di atasnya.
import { StandardFonts } from '@cantoo/pdf-lib';
import { short, stampPages, type PageRange } from './stamp';

export type Position = `${'atas' | 'bawah'}-${'kiri' | 'tengah' | 'kanan'}`;
export type Style = 'angka' | 'romawi' | 'kata' | 'dari';

export interface Numbering extends PageRange {
  position: Position;
  style: Style;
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
  const side = Math.min(width, height);
  const scale = Math.max(1, side / LARGE);
  const size = SIZE * scale;
  const margin = Math.min(MARGIN * scale, side * 0.06);
  const [edge, end] = position.split('-');
  const align = end === 'kiri' ? 0 : end === 'kanan' ? 1 : 0.5;
  return {
    size,
    x: margin + (width - 2 * margin) * align,
    y: edge === 'bawah' ? margin : height - margin - size * DIGIT,
    align,
  };
}

export async function numberPdf(bytes: Uint8Array, numbering: Numbering): Promise<Uint8Array> {
  if (!Number.isInteger(numbering.first) || numbering.first < 1) throw new RangeError('Angka mulainya tidak masuk akal');
  return stampPages(bytes, numbering, { font: StandardFonts.Helvetica }, ({ number, width, height }, font, fontName) => {
    const label = labelFor(number, numbering)!;
    const { size, x, y, align } = labelSpot(width, height, numbering.position);
    const start = x - font.widthOfTextAtSize(label, size) * align;
    return `BT 0 g /${fontName} ${short(size)} Tf ${short(start, y)} Td ${font.encodeText(label)} Tj ET`;
  });
}
