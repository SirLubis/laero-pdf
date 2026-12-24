import { shrink } from './images';

/** 'biasa' untuk chat, 'tajam' untuk dicetak. */
export type Sharpness = 'biasa' | 'tajam';

/** Titik per inci. */
const DPI: Record<Sharpness, number> = { biasa: 150, tajam: 300 };
/** Satuan ukuran di dalam PDF: 72 poin = 1 inci. */
const POINTS = 72;

/** Ukuran gambar untuk satu halaman. Halaman raksasa dikecilkan supaya HP sanggup menggambarnya. */
export function jpgSize(width: number, height: number, sharpness: Sharpness): { width: number; height: number } {
  const scale = DPI[sharpness] / POINTS;
  return shrink(width * scale, height * scale);
}

/** Contoh: halaman-01.jpg. Panjang nomornya disamakan supaya urutannya benar di folder. */
export function jpgName(index: number, total: number): string {
  return `halaman-${String(index + 1).padStart(Math.max(2, String(total).length), '0')}.jpg`;
}
