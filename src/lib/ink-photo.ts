// Mengambil tinta tanda tangan dari foto kertas: kertas dan bayangannya dihilangkan, warna tintanya tetap.

export interface Scan {
  kind: 'scan';
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
}

/** Bagian foto yang jauh lebih gelap dari kertasnya dianggap meja, bukan kertas. */
const DARK = 0.3;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/**
 * Meratakan terangnya foto, sehingga kertas jadi putih walau ada bayangan.
 * Terang kertas diukur per petak: 85% titik di petak itu lebih gelap atau sama.
 */
export function flattenPaper(rgba: Uint8ClampedArray, width: number, height: number): Uint8ClampedArray {
  const tile = Math.max(8, Math.round(Math.min(width, height) / 12));
  const [columns, rows] = [Math.ceil(width / tile), Math.ceil(height / tile)];
  const paper = new Float32Array(columns * rows * 3);
  const counts = new Uint32Array(256);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const [x0, y0] = [column * tile, row * tile];
      const [x1, y1] = [Math.min(width, x0 + tile), Math.min(height, y0 + tile)];
      for (let part = 0; part < 3; part++) {
        counts.fill(0);
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) counts[rgba[(y * width + x) * 4 + part]]++;
        let left = (x1 - x0) * (y1 - y0) * 0.15;
        let level = 255;
        while (level > 1 && (left -= counts[level]) > 0) level--;
        paper[(row * columns + column) * 3 + part] = level;
      }
    }
  }
  const light = (index: number) => paper[index * 3] + paper[index * 3 + 1] + paper[index * 3 + 2];
  let brightest = 0;
  for (let i = 0; i < columns * rows; i++) brightest = Math.max(brightest, light(i));

  const flat = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let y = 0; y < height; y++) {
    const v = clamp((y + 0.5) / tile - 0.5, 0, rows - 1);
    const row = Math.min(Math.floor(v), Math.max(0, rows - 2));
    const down = rows > 1 ? columns : 0;
    for (let x = 0; x < width; x++) {
      if (light(Math.floor(y / tile) * columns + Math.floor(x / tile)) < brightest * DARK) continue;
      const u = clamp((x + 0.5) / tile - 0.5, 0, columns - 1);
      const column = Math.min(Math.floor(u), Math.max(0, columns - 2));
      const right = columns > 1 ? 1 : 0;
      const [a, b] = [u - column, v - row];
      const corner = row * columns + column;
      for (let part = 0; part < 3; part++) {
        const level =
          (paper[corner * 3 + part] * (1 - a) + paper[(corner + right) * 3 + part] * a) * (1 - b) +
          (paper[(corner + down) * 3 + part] * (1 - a) + paper[(corner + down + right) * 3 + part] * a) * b;
        flat[(y * width + x) * 4 + part] = (rgba[(y * width + x) * 4 + part] * 255) / level;
      }
    }
  }
  return flat;
}

/**
 * Memisahkan tinta dari foto yang sudah diratakan. `clean` 0 sampai 100: makin besar, makin banyak bagian pucat yang dibuang.
 * Kosong kalau tidak ada tinta yang terlihat.
 */
export function liftInk(flat: Uint8ClampedArray, width: number, height: number, clean: number): Scan | undefined {
  const start = 0.08 + clean * 0.0035;
  const alpha = new Uint8ClampedArray(width * height);
  for (let i = 0; i < alpha.length; i++) {
    const [r, g, b] = [flat[i * 4], flat[i * 4 + 1], flat[i * 4 + 2]];
    // Bagian tergelap ikut dihitung, supaya tinta biru dan merah dianggap sama pekatnya dengan hitam.
    const dark = 1 - (Math.min(r, g, b) + 0.3 * r + 0.59 * g + 0.11 * b) / 510;
    const t = clamp((dark - start) / 0.18, 0, 1);
    alpha[i] = t * t * (3 - 2 * t) * 255;
  }
  const box = keepInk(alpha, width, height);
  if (!box) return;

  const [w, h] = [box.right - box.left + 1, box.bottom - box.top + 1];
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const from = (y + box.top) * width + x + box.left;
      const a = alpha[from] / 255;
      if (a === 0) continue;
      // Tepi tinta bercampur putihnya kertas. Putihnya dikeluarkan, supaya tidak ada pinggiran pucat.
      for (let part = 0; part < 3; part++) rgba[(y * w + x) * 4 + part] = (flat[from * 4 + part] - 255 * (1 - a)) / a;
      rgba[(y * w + x) * 4 + 3] = alpha[from];
    }
  }
  return { kind: 'scan', width: w, height: h, rgba };
}

interface Blob {
  cells: number[];
  edge: boolean;
}

/** Membuang bintik dan tepi meja dari `alpha`, lalu mengembalikan kotak yang membungkus sisanya. */
function keepInk(alpha: Uint8ClampedArray, width: number, height: number) {
  const seen = new Uint8Array(alpha.length);
  const blobs: Blob[] = [];
  for (let first = 0; first < alpha.length; first++) {
    if (seen[first] || alpha[first] < 40) continue;
    seen[first] = 1;
    const blob: Blob = { cells: [first], edge: false };
    // Daftarnya bertambah selagi dibaca, jadi semua titik yang bersentuhan ikut terkumpul.
    for (let i = 0; i < blob.cells.length; i++) {
      const cell = blob.cells[i];
      const [x, y] = [cell % width, Math.floor(cell / width)];
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) blob.edge = true;
      for (let ny = Math.max(0, y - 1); ny <= Math.min(height - 1, y + 1); ny++) {
        for (let nx = Math.max(0, x - 1); nx <= Math.min(width - 1, x + 1); nx++) {
          const next = ny * width + nx;
          if (seen[next] || alpha[next] < 40) continue;
          seen[next] = 1;
          blob.cells.push(next);
        }
      }
    }
    blobs.push(blob);
  }

  const speck = Math.max(8, alpha.length / 50_000);
  const large = blobs.filter(({ cells }) => cells.length >= speck);
  const area = (list: Blob[]) => list.reduce((sum, { cells }) => sum + cells.length, 0);
  // Yang menempel di tepi foto biasanya pinggir kertas atau meja. Dibuang hanya kalau masih ada tinta lain,
  // karena foto yang dipotong terlalu mepet bisa saja memotong tanda tangannya.
  const inside = large.filter(({ edge }) => !edge);
  const kept = area(inside) >= area(large) * 0.1 ? inside : large;
  if (kept.length === 0) return;

  const keep = new Uint8Array(alpha.length);
  let [left, top, right, bottom] = [width, height, 0, 0];
  for (const { cells } of kept) {
    for (const cell of cells) {
      const [x, y] = [cell % width, Math.floor(cell / width)];
      [left, top, right, bottom] = [Math.min(left, x), Math.min(top, y), Math.max(right, x), Math.max(bottom, y)];
      keep[cell] = 1;
    }
  }
  for (let i = 0; i < alpha.length; i++) if (!keep[i]) alpha[i] = 0;
  return { left, top, right, bottom };
}
