import { degrees, PDFDocument, PDFName } from '@cantoo/pdf-lib';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { expect, test } from 'vitest';
import { makeInk } from '../src/lib/ink';
import { signPdf, type Placement, type Signature } from '../src/lib/sign';

const ink = makeInk([Array.from({ length: 40 }, (_, i) => ({ x: i * 10, y: 100 + Math.sin(i / 4) * 60, time: i * 8 }))], [0, 0, 0])!;
const scan: Signature = { kind: 'scan', width: 40, height: 20, rgba: new Uint8ClampedArray(40 * 20 * 4).fill(120) };

type Matrix = number[];
const times = (m: Matrix, n: Matrix) => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];

/** Kotak tiap tanda tangan seperti yang terlihat di layar (kiri, atas, lebar, tinggi), dibaca dengan PDF.js. */
async function look(bytes: Uint8Array, number = 1) {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  const page = await (await task.promise).getPage(number);
  const view = page.getViewport({ scale: 1 }).transform as Matrix;
  const { fnArray, argsArray } = await page.getOperatorList();
  const boxes: { kind: string; box: number[]; upright: boolean }[] = [];
  let now: Matrix = view;
  const saved: Matrix[] = [];
  const add = (kind: string, m: Matrix, [x0, y0, x1, y1]: number[]) => {
    const points = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]);
    const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
    const [left, top] = [Math.min(...xs), Math.min(...ys)];
    // Tegak = arah kanan tetap ke kanan. Untuk gambar, baris atasnya juga harus tetap di atas.
    boxes.push({ kind, box: [left, top, Math.max(...xs) - left, Math.max(...ys) - top], upright: m[0] > 0 && Math.abs(m[1]) < 1e-3 && (kind === 'ink' ? m[3] > 0 : m[3] < 0) });
  };
  fnArray.forEach((fn, i) => {
    const args = argsArray[i];
    if (fn === OPS.save) saved.push(now);
    else if (fn === OPS.restore) now = saved.pop()!;
    else if (fn === OPS.transform) now = times(now, args);
    else if (fn === OPS.paintFormXObjectBegin) {
      saved.push(now);
      now = args[0] ? times(now, [...args[0]]) : now;
      add('ink', now, [...args[1]]);
    } else if (fn === OPS.paintFormXObjectEnd) now = saved.pop()!;
    else if (fn === OPS.paintImageXObject) add('scan', now, [0, 0, 1, 1]);
  });
  const text = (await page.getTextContent()).items.map((item) => ('str' in item ? item.str : '')).join('');
  await task.destroy();
  return { boxes, text };
}

async function make(count = 1) {
  const doc = await PDFDocument.create();
  for (let i = 1; i <= count; i++) doc.addPage([595, 842]).drawText(`Isi ${i}`, { x: 50, y: 700 });
  return doc;
}
const at = (change: Partial<Placement> = {}): Placement => ({ page: 1, x: 100, y: 300, width: 150, signature: ink, ...change });

function expectBox(box: number[], { x, y, width, signature }: Placement) {
  [x, y, width, (width * signature.height) / signature.width].forEach((value, i) => expect(box[i]).toBeCloseTo(value, 1));
}

test.each([0, 90, 180, 270])('letaknya sama dengan di layar pada halaman yang diputar %i derajat', async (turn) => {
  const doc = await make();
  doc.getPage(0).setRotation(degrees(turn));
  const spots = [at(), at({ signature: scan, x: 20, y: 400, width: 80 })];
  const { boxes, text } = await look(await signPdf(await doc.save(), spots));
  expect(boxes.map(({ kind, upright }) => [kind, upright])).toEqual([['ink', true], ['scan', true]]);
  boxes.forEach(({ box }, i) => expectBox(box, spots[i]));
  expect(text).toBe('Isi 1');
});

test('mengikuti bagian halaman yang terlihat dan satuannya', async () => {
  const doc = await make();
  doc.getPage(0).setCropBox(50, 300, 300, 400);
  doc.getPage(0).node.set(PDFName.of('UserUnit'), doc.context.obj(2));
  const spot = at({ x: 200, y: 500, width: 300 });
  const { boxes } = await look(await signPdf(await doc.save(), [spot]));
  const { getDocument: open } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  // PDF.js sudah menghitung satuan halamannya sendiri atau belum, tergantung versinya. Yang penting perbandingannya.
  const page = await (await open({ data: await doc.save(), verbosity: 0 }).promise).getPage(1);
  const scale = page.getViewport({ scale: 1 }).width / 600;
  expectBox(boxes[0].box.map((value) => value / scale), spot);
});

test('ditandatangani dua kali: yang lama tidak berubah', async () => {
  const first = await signPdf(await (await make(2)).save(), [at(), at({ page: 2 })]);
  const later = at({ signature: scan, x: 300, y: 600, width: 90 });
  const other = at({ signature: makeInk([[{ x: 0, y: 0 }, { x: 300, y: 20 }]], [0, 0, 1])!, y: 700 });
  const { boxes } = await look(await signPdf(first, [later, other]));
  expect(boxes).toHaveLength(3);
  [at(), later, other].forEach((spot, i) => expectBox(boxes[i].box, spot));
});

test('tanda tangan yang sama di banyak halaman cukup disimpan sekali', async () => {
  const bytes = await (await make(100)).save();
  const big: Signature = { kind: 'scan', width: 300, height: 100, rgba: Uint8ClampedArray.from({ length: 120_000 }, (_, i) => (i * 7919 * (i % 97)) % 256) };
  const one = await signPdf(bytes, [at({ signature: big })]);
  const all = await signPdf(bytes, Array.from({ length: 100 }, (_, i) => at({ page: i + 1, signature: big })));
  expect(all.length - one.length).toBeLessThan(40_000);
  expect((await look(all, 100)).boxes).toHaveLength(1);
});

test('formulir tetap ada, dan letak yang tidak masuk akal ditolak', async () => {
  const doc = await make();
  doc.getForm().createTextField('nama').setText('Isian');
  const bytes = await doc.save();
  const signed = await PDFDocument.load(await signPdf(bytes, [at()]));
  expect(signed.getForm().getTextField('nama').getText()).toBe('Isian');
  for (const spots of [[], [at({ page: 2 })], [at({ page: 0 })], [at({ width: 0 })], [at({ x: NaN })], [at({ x: 595 })], [at({ y: -100 })]]) {
    await expect(signPdf(bytes, spots)).rejects.toThrow(RangeError);
  }
});
