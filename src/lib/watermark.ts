// Memberi watermark tulisan di atas isi halaman.
import { PDFDocument, StandardFonts, type PDFFont } from '@cantoo/pdf-lib';
import { short, stampPages, type PageRange } from './stamp';

export type Layout = 'miring' | 'tengah' | 'berulang';

/** Warna watermark, tiap bagiannya 0 sampai 1. */
export const COLOURS = {
  abu: [0.35, 0.35, 0.35],
  merah: [0.82, 0.05, 0.05],
  biru: [0.04, 0.33, 0.68],
} as const;

export interface Watermark extends PageRange {
  text: string;
  layout: Layout;
  /** Di atas 0 sampai 1. Makin kecil makin samar. */
  opacity: number;
  colour: keyof typeof COLOURS;
}

export const MAX_LENGTH = 80;
/** Bagian halaman yang boleh dipakai satu tulisan besar, supaya tidak menyentuh tepi. */
const ROOM = 0.88;
/** Tinggi huruf besar dibanding ukuran hurufnya. */
const CAPITAL = 0.72;
/** Ukuran terbesar dibanding sisi pendek halaman, supaya tulisan pendek tidak menutupi semuanya. */
const BIGGEST = 0.25;

/** Susunan berulang: ukuran huruf dibanding sisi pendek halaman, kemiringan, dan jaraknya dalam ukuran huruf. */
const TILE = { size: 0.028, angle: Math.PI / 6, gap: 3, line: 4 };

/**
 * Ukuran, kemiringan (radian), dan titik awal tiap tulisan, dihitung dari kiri bawah halaman yang terlihat.
 * `ratio` = lebar tulisan dibagi ukuran hurufnya.
 */
export function arrange(width: number, height: number, layout: Layout, ratio: number): { size: number; angle: number; spots: [x: number, y: number][] } {
  const side = Math.min(width, height);
  if (layout === 'berulang') {
    const size = side * TILE.size;
    return { size, angle: TILE.angle, spots: tiles(width, height, size, ratio) };
  }
  const angle = layout === 'tengah' ? 0 : Math.atan2(height, width);
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  // Lebar dan tinggi kotak yang membungkus tulisan miring berukuran 1.
  const across = ratio * cos + CAPITAL * sin;
  const up = ratio * sin + CAPITAL * cos;
  const size = Math.min((width * ROOM) / across, (height * ROOM) / up, side * BIGGEST);
  return { size, angle, spots: [startFrom(width / 2, height / 2, size, angle, ratio)] };
}

/** Titik awal tulisan yang tengahnya ada di (x, y). */
function startFrom(x: number, y: number, size: number, angle: number, ratio: number): [number, number] {
  const [half, rise] = [(ratio * size) / 2, (CAPITAL * size) / 2];
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return [x - half * cos + rise * sin, y - half * sin - rise * cos];
}

function tiles(width: number, height: number, size: number, ratio: number): [number, number][] {
  const [cos, sin] = [Math.cos(TILE.angle), Math.sin(TILE.angle)];
  const stepAlong = (ratio + TILE.gap) * size;
  const stepUp = TILE.line * size;
  // Seberapa jauh barisnya perlu dibuat, supaya halaman tetap tertutup setelah dimiringkan.
  const along = (width * cos + height * sin) / 2;
  const up = (width * sin + height * cos) / 2;
  const rows = Math.ceil(up / stepUp);
  const columns = Math.ceil(along / stepAlong) + 1;
  // Di luar jarak ini tulisannya pasti tidak kelihatan.
  const reachX = width / 2 + (ratio * size * cos + size * sin) / 2;
  const reachY = height / 2 + (ratio * size * sin + size * cos) / 2;
  const spots: [number, number][] = [];
  for (let row = -rows; row <= rows; row++) {
    for (let column = -columns; column <= columns; column++) {
      // Baris berselang digeser setengah langkah, seperti susunan bata.
      const a = (column + (row % 2 === 0 ? 0 : 0.5)) * stepAlong;
      const b = row * stepUp;
      const [x, y] = [a * cos - b * sin, a * sin + b * cos];
      if (Math.abs(x) < reachX && Math.abs(y) < reachY) spots.push(startFrom(width / 2 + x, height / 2 + y, size, TILE.angle, ratio));
    }
  }
  return spots;
}

const ratioOf = (font: PDFFont, text: string) => font.widthOfTextAtSize(text, 1000) / 1000;

function unknownIn(font: PDFFont, text: string): string[] {
  const known = new Set(font.getCharacterSet());
  return [...new Set(text)].filter((letter) => !known.has(letter.codePointAt(0)!));
}

/** Alat ukur tulisan untuk pratinjau, memakai huruf yang sama dengan hasilnya. */
export async function textTools() {
  const font = await (await PDFDocument.create()).embedFont(StandardFonts.HelveticaBold);
  return {
    ratio: (text: string) => ratioOf(font, text),
    /** Huruf yang tidak bisa ditulis, misalnya emoji. */
    unknown: (text: string) => unknownIn(font, text),
  };
}

export async function watermarkPdf(bytes: Uint8Array, watermark: Watermark): Promise<Uint8Array> {
  const { layout, opacity, colour } = watermark;
  const text = watermark.text.trim();
  if (text === '' || text.length > MAX_LENGTH || !(opacity > 0 && opacity <= 1)) throw new RangeError('Watermark tidak masuk akal');
  return stampPages(bytes, watermark, { font: StandardFonts.HelveticaBold, opacity }, ({ width, height }, font, fontName) => {
    if (unknownIn(font, text).length > 0) throw new RangeError('Ada huruf yang tidak didukung');
    const { size, angle, spots } = arrange(width, height, layout, ratioOf(font, text));
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const letters = font.encodeText(text);
    const lines = spots.map(([x, y]) => `${short(cos, sin, -sin, cos, x, y)} Tm ${letters} Tj`);
    // "Artifact" memberi tahu pembaca layar bahwa ini bukan isi dokumen.
    return `/Artifact BMC BT ${short(...COLOURS[colour])} rg /${fontName} ${short(size)} Tf ${lines.join('\n')} ET EMC`;
  });
}
