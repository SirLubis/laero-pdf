import { degrees, PDFDocument } from '@cantoo/pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { expect, test } from 'vitest';
import { arrange, textTools, watermarkPdf, type Watermark } from '../src/lib/watermark';

const draft: Watermark = { text: 'DRAF', layout: 'miring', opacity: 0.25, colour: 'abu', from: 1, to: 1 };
const LONG = 'Hanya untuk keperluan lamaran kerja di PT Maju Bersama Sejahtera, 24 Des 2026 ok';

/** Membaca hasilnya dengan PDF.js: keempat sudut tiap tulisan seperti terlihat di layar, dan kemiringannya. */
async function look(bytes: Uint8Array, number = 1) {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  const page = await (await task.promise).getPage(number);
  const { width, height, transform: t } = page.getViewport({ scale: 1 });
  const move = (x: number, y: number) => [t[0] * x + t[2] * y, t[1] * x + t[3] * y];
  const items = (await page.getTextContent()).items.flatMap((item) => {
    if (!('str' in item) || item.str.trim() === '') return [];
    const [a, b, c, d, e, f] = item.transform as number[];
    const size = Math.hypot(a, b);
    const [ux, uy] = move((a / size) * item.width, (b / size) * item.width);
    const [vx, vy] = move(c * 0.72, d * 0.72);
    const [x, y] = [move(e, f)[0] + t[4], move(e, f)[1] + t[5]];
    const corners = [[x, y], [x + ux, y + uy], [x + vx, y + vy], [x + ux + vx, y + uy + vy]];
    const middle = [x + (ux + vx) / 2, y + (uy + vy) / 2];
    return [{ text: item.str, angle: (Math.atan2(-uy, ux) * 180) / Math.PI, corners, middle, size }];
  });
  const { fnArray, argsArray } = await page.getOperatorList();
  const alphas = argsArray.flatMap((args, i) => (fnArray[i] === 9 ? args[0].filter(([key]: [string]) => key === 'ca').map(([, value]: [string, number]) => value) : []));
  await task.destroy();
  return { width, height, items, alphas };
}

async function make(size: [number, number] = [595, 842], count = 1) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < count; i++) doc.addPage(size);
  return doc;
}

test.each([0, 90, 180, 270])('tulisan panjang tetap utuh di tengah halaman yang diputar %i derajat', async (turn) => {
  const doc = await make();
  doc.getPage(0).setRotation(degrees(turn));
  const bytes = await doc.save();
  for (const layout of ['miring', 'tengah'] as const) {
    for (const text of ['DRAF', LONG]) {
      const { items, width, height } = await look(await watermarkPdf(bytes, { ...draft, text, layout }));
      expect(items).toHaveLength(1);
      const [{ corners, middle, angle }] = items;
      for (const [x, y] of corners) {
        expect(x).toBeGreaterThan(width * 0.03);
        expect(x).toBeLessThan(width * 0.97);
        expect(y).toBeGreaterThan(height * 0.03);
        expect(y).toBeLessThan(height * 0.97);
      }
      expect(middle[0]).toBeCloseTo(width / 2, -0.5);
      expect(middle[1]).toBeCloseTo(height / 2, -0.5);
      expect(angle).toBeCloseTo(layout === 'tengah' ? 0 : (Math.atan2(height, width) * 180) / Math.PI, 0);
    }
  }
});

test('mengikuti bagian halaman yang terlihat', async () => {
  const doc = await make([700, 900]);
  doc.getPage(0).setCropBox(50, 300, 400, 500);
  const { items } = await look(await watermarkPdf(await doc.save(), draft));
  expect(items[0].middle[0]).toBeCloseTo(200, -0.5);
  expect(items[0].middle[1]).toBeCloseTo(250, -0.5);
});

test('susunan berulang menutupi seluruh halaman', () => {
  for (const [width, height] of [[595, 842], [842, 595], [240, 150], [3000, 2000]]) {
    for (const ratio of [0.7, 3, 45]) {
      const { size, angle, spots } = arrange(width, height, 'berulang', ratio);
      expect(spots.length).toBeLessThan(600);
      // Tiap titik di halaman paling jauh beberapa huruf dari sebuah tulisan.
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      for (let i = 0; i <= 10; i++) {
        for (let j = 0; j <= 10; j++) {
          const [x, y] = [(width * i) / 10, (height * j) / 10];
          const near = Math.min(
            ...spots.map(([sx, sy]) => {
              const along = (x - sx) * cos + (y - sy) * sin;
              const across = -(x - sx) * sin + (y - sy) * cos;
              return Math.hypot(Math.max(0, -along, along - ratio * size), across);
            }),
          );
          // Di pojok, tulisan terdekat berikutnya bisa jatuh di luar kertas, jadi jaraknya sedikit lebih jauh.
          expect(near).toBeLessThan(size * 6);
        }
      }
    }
  }
});

test('hanya halaman yang dipilih, dan watermark kedua tidak mengubah yang pertama', async () => {
  const first = await watermarkPdf(await (await make([595, 842], 4)).save(), { ...draft, from: 2, to: 3 });
  const both = await watermarkPdf(first, { ...draft, text: 'SALINAN', opacity: 0.6, layout: 'tengah', from: 3, to: 4 });
  const pages = await Promise.all([1, 2, 3, 4].map((page) => look(both, page)));
  expect(pages.map(({ items }) => items.map(({ text }) => text).join())).toEqual(['', 'DRAF', 'DRAF,SALINAN', 'SALINAN']);
  expect(pages.map(({ alphas }) => alphas.join())).toEqual(['', '0.25', '0.25,0.6', '0.6']);
});

test('ratusan halaman berukuran sama memakai satu watermark bersama', async () => {
  const bytes = await (await make([595, 842], 300)).save();
  const result = await watermarkPdf(bytes, { ...draft, layout: 'berulang', to: 300 });
  expect(result.length - bytes.length).toBeLessThan(40_000);
});

test('huruf yang tidak didukung dikenali, dan ditolak saat membuat PDF', async () => {
  const { unknown, ratio } = await textTools();
  expect(unknown('Hanya untuk KTP – “asli” é 100%')).toEqual([]);
  expect(unknown('Draf 😀 سري 😀')).toEqual(['😀', 'س', 'ر', 'ي']);
  expect(ratio('DRAF')).toBeGreaterThan(2);
  const bytes = await (await make()).save();
  for (const change of [{ text: '😀' }, { text: '   ' }, { text: 'x'.repeat(81) }, { from: 2, to: 2 }, { opacity: 0 }]) {
    await expect(watermarkPdf(bytes, { ...draft, ...change })).rejects.toThrow(RangeError);
  }
});
