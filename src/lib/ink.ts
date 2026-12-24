// Mengubah coretan jari atau mouse jadi garis tinta. Layar dan PDF memakai garis yang sama.

export interface Point {
  x: number;
  y: number;
  /** Waktu dalam milidetik, untuk menebak cepatnya goresan. */
  time?: number;
  /** Tekanan pena, 0 sampai 1. Kosong untuk jari dan mouse. */
  pressure?: number;
}

/** Sepotong lengkungan kuadratik dengan satu ketebalan. */
export interface Segment {
  from: [x: number, y: number];
  bend: [x: number, y: number];
  to: [x: number, y: number];
  width: number;
}

/** Merah, hijau, biru, tiap bagiannya 0 sampai 1. */
export type Colour = readonly [number, number, number];

export interface Ink {
  kind: 'ink';
  width: number;
  height: number;
  segments: Segment[];
  colour: Colour;
}

/** Lebar kotak gambar dalam satuan coretan. Titik dari layar diubah dulu ke satuan ini. */
export const PAD_WIDTH = 1000;
/** Tebal goresan biasa. */
const PEN = 8;
/** Titik yang lebih dekat dari ini cuma getaran tangan. */
const CLOSE = 3;

function target({ x, y, time = 0, pressure }: Point, before: Point): number {
  if (pressure !== undefined) return PEN * (0.55 + pressure);
  const speed = Math.hypot(x - before.x, y - before.y) / Math.max(1, time - (before.time ?? 0));
  return PEN * Math.max(0.6, 1.25 - speed * 0.16);
}

/** Lengkungannya lewat di tengah tiap pasang titik, jadi sudut patahnya hilang. */
export function strokeSegments(points: readonly Point[]): Segment[] {
  if (points.length === 0) return [];
  const last = points[points.length - 1];
  const kept = [points[0]];
  for (const point of points.slice(1)) {
    const before = kept[kept.length - 1];
    if (Math.hypot(point.x - before.x, point.y - before.y) >= CLOSE) kept.push(point);
  }
  // Goresan selalu berakhir tepat di titik terakhirnya.
  if (kept.length > 1) kept[kept.length - 1] = last;
  // Satu ketukan tetap jadi titik.
  else return [{ from: [last.x, last.y], bend: [last.x, last.y], to: [last.x + 0.1, last.y], width: PEN * 1.3 }];

  const segments: Segment[] = [];
  let from: [number, number] = [kept[0].x, kept[0].y];
  let width = kept[0].pressure === undefined ? PEN : target(kept[0], kept[0]);
  for (let i = 1; i < kept.length; i++) {
    const [point, next] = [kept[i], kept[i + 1]];
    width = width * 0.75 + target(point, kept[i - 1]) * 0.25;
    const to: [number, number] = next ? [(point.x + next.x) / 2, (point.y + next.y) / 2] : [point.x, point.y];
    segments.push({ from, bend: [point.x, point.y], to, width });
    from = to;
  }
  return segments;
}

/** Tanda tangan yang dipotong pas di tepi tintanya, dengan kiri atas di (0, 0). Kosong kalau belum ada coretan. */
export function makeInk(strokes: readonly (readonly Point[])[], colour: Colour): Ink | undefined {
  const segments = strokes.flatMap(strokeSegments);
  if (segments.length === 0) return;
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { from, bend, to, width } of segments) {
    for (const [x, y] of [from, bend, to]) {
      left = Math.min(left, x - width / 2);
      top = Math.min(top, y - width / 2);
      right = Math.max(right, x + width / 2);
      bottom = Math.max(bottom, y + width / 2);
    }
  }
  const move = ([x, y]: [number, number]): [number, number] => [x - left, y - top];
  return {
    kind: 'ink',
    width: right - left,
    height: bottom - top,
    segments: segments.map(({ from, bend, to, width }) => ({ from: move(from), bend: move(bend), to: move(to), width })),
    colour,
  };
}
