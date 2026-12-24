import { expect, test } from 'vitest';
import { makeInk, strokeSegments, type Point } from '../src/lib/ink';
import { flattenPaper, liftInk } from '../src/lib/ink-photo';

const BLACK = [0, 0, 0] as const;
const wave: Point[] = Array.from({ length: 60 }, (_, i) => ({ x: 100 + i * 10, y: 200 + Math.sin(i / 5) * 80, time: i * 8 }));

test('coretan jadi garis menyambung dari titik pertama sampai terakhir', () => {
  const segments = strokeSegments(wave);
  expect(segments[0].from).toEqual([wave[0].x, wave[0].y]);
  expect(segments.at(-1)!.to).toEqual([wave[59].x, wave[59].y]);
  for (let i = 1; i < segments.length; i++) {
    expect(segments[i].from).toEqual(segments[i - 1].to);
    // Tebalnya berubah pelan, supaya tidak tampak bertangga.
    expect(Math.abs(segments[i].width - segments[i - 1].width)).toBeLessThan(1.5);
  }
});

test('goresan cepat lebih tipis dari goresan pelan, tekanan pena menebalkan', () => {
  const average = (points: Point[]) => {
    const list = strokeSegments(points);
    return list.reduce((sum, { width }) => sum + width, 0) / list.length;
  };
  const slow = wave.map((point, i) => ({ ...point, time: i * 60 }));
  const fast = wave.map((point, i) => ({ ...point, time: i * 3 }));
  expect(average(slow)).toBeGreaterThan(average(fast) * 1.2);
  const press = (pressure: number) => wave.map((point) => ({ ...point, pressure }));
  expect(average(press(0.9))).toBeGreaterThan(average(press(0.2)) * 1.3);
});

test('tanda tangan dipotong pas di tepi tintanya, titik pun terlihat', () => {
  const ink = makeInk([wave, [{ x: 400, y: 330 }]], BLACK)!;
  for (const { from, bend, to, width } of ink.segments) {
    for (const [x, y] of [from, to]) {
      expect(x - width / 2).toBeGreaterThanOrEqual(-0.01);
      expect(y - width / 2).toBeGreaterThanOrEqual(-0.01);
      expect(x + width / 2).toBeLessThanOrEqual(ink.width + 0.01);
      expect(y + width / 2).toBeLessThanOrEqual(ink.height + 0.01);
    }
    expect(bend.every(Number.isFinite)).toBe(true);
  }
  expect(ink.width).toBeLessThan(610);
  expect(makeInk([[{ x: 5, y: 5 }]], BLACK)!.width).toBeGreaterThan(4);
  expect(makeInk([], BLACK)).toBeUndefined();
  expect(makeInk([[]], BLACK)).toBeUndefined();
});

/** Foto buatan: kertas dengan bayangan dan bintik halus, garis tinta, dan sedikit meja gelap di kiri. */
function photo(ink: readonly number[] | undefined, desk = 0) {
  const [width, height] = [400, 240];
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const light = 0.95 - 0.5 * (x / width) - 0.1 * (y / height) + (((x * 7919 + y * 104729) % 13) / 13 - 0.5) * 0.03;
      const onInk = ink && x >= 120 && x < 300 && Math.abs(y - 120 - 40 * Math.sin((x - 120) / 25)) < 4;
      const base = x < desk ? [60, 40, 30] : onInk ? ink : [250, 240, 220];
      rgba.set([...base.map((part) => part * light), 255], (y * width + x) * 4);
    }
  }
  return { rgba, width, height };
}

test('foto berbayang: kertas hilang, warna tinta tetap, dipotong pas', () => {
  const { rgba, width, height } = photo([30, 50, 170]);
  const scan = liftInk(flattenPaper(rgba, width, height), width, height, 35)!;
  expect(scan.width).toBeGreaterThan(178);
  expect(scan.width).toBeLessThan(200);
  expect(scan.height).toBeGreaterThan(85);
  expect(scan.height).toBeLessThan(105);
  let [solid, clear, blue] = [0, 0, 0];
  for (let i = 0; i < scan.rgba.length; i += 4) {
    if (scan.rgba[i + 3] < 10) clear++;
    if (scan.rgba[i + 3] < 245) continue;
    solid++;
    if (scan.rgba[i + 2] > scan.rgba[i] + 60) blue++;
  }
  const all = scan.width * scan.height;
  expect(solid / all).toBeGreaterThan(0.05);
  expect(clear / all).toBeGreaterThan(0.75);
  expect(blue / solid).toBeGreaterThan(0.95);
});

test('kertas kosong tidak menghasilkan tanda tangan, dan meja di pinggir foto tidak ikut besar', () => {
  const blank = photo(undefined);
  expect(liftInk(flattenPaper(blank.rgba, blank.width, blank.height), blank.width, blank.height, 35)).toBeUndefined();
  const { rgba, width, height } = photo([20, 20, 20], 60);
  const scan = liftInk(flattenPaper(rgba, width, height), width, height, 35)!;
  expect(scan.width).toBeLessThan(200);
});
