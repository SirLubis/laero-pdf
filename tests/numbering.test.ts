import { degrees, PDFArray, PDFDocument, PDFName, PDFString } from '@cantoo/pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { expect, test } from 'vitest';
import { labelFor, numberPdf, type Numbering } from '../src/lib/numbering';

const all: Numbering = { position: 'bawah-tengah', style: 'angka', from: 1, to: 1, first: 1 };

/** Membaca hasilnya dengan PDF.js: tulisan apa, di mana di layar, dan apakah tegak. Titik 0 di kiri atas. */
async function look(bytes: Uint8Array, number = 1) {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  const page = await (await task.promise).getPage(number);
  const { width, height, transform: t } = page.getViewport({ scale: 1 });
  const items = (await page.getTextContent()).items.flatMap((item) => {
    if (!('str' in item) || item.str.trim() === '') return [];
    const [a, b, , , e, f] = item.transform as number[];
    const [right, down] = [t[0] * a + t[2] * b, t[1] * a + t[3] * b];
    const left = t[0] * e + t[2] * f + t[4];
    return [{ text: item.str, left, middle: left + item.width / 2, end: left + item.width, y: t[1] * e + t[3] * f + t[5], size: right, upright: Math.abs(down) < 0.01 && right > 0 }];
  });
  await task.destroy();
  return { width, height, items };
}

async function make(count = 1, size: [number, number] = [595, 842]) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < count; i++) doc.addPage(size);
  return doc;
}

test('tulisan nomor untuk tiap gaya', () => {
  const at = (page: number, change: Partial<Numbering>) => labelFor(page, { ...all, from: 2, to: 11, ...change });
  expect(at(1, {})).toBeUndefined();
  expect(at(12, {})).toBeUndefined();
  expect(at(2, {})).toBe('1');
  expect(at(11, { first: 5 })).toBe('14');
  expect(at(5, { style: 'romawi' })).toBe('iv');
  expect(at(10, { style: 'romawi' })).toBe('ix');
  expect(at(2, { style: 'romawi', first: 1994 })).toBe('mcmxciv');
  expect(at(2, { style: 'romawi', first: 4000 })).toBe('4000');
  expect(at(3, { style: 'kata' })).toBe('Halaman 2');
  expect(at(2, { style: 'dari' })).toBe('1 dari 10');
  expect(at(2, { style: 'dari', first: 5 })).toBe('5 dari 14');
});

test.each([0, 90, 180, 270])('nomornya tegak dan di tempatnya pada halaman yang diputar %i derajat', async (turn) => {
  const doc = await make();
  doc.getPage(0).setRotation(degrees(turn));
  const bytes = await doc.save();
  const spot = async (position: Numbering['position']) => {
    const { items, width, height } = await look(await numberPdf(bytes, { ...all, position, style: 'kata' }));
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ text: 'Halaman 1', upright: true });
    expect(items[0].size).toBeCloseTo(11, 1);
    return { ...items[0], width, height };
  };
  const bottom = await spot('bawah-tengah');
  expect(bottom.middle).toBeCloseTo(bottom.width / 2, 0);
  expect(bottom.height - bottom.y).toBeCloseTo(35.7, 0);
  const left = await spot('atas-kiri');
  expect(left.left).toBeCloseTo(35.7, 0);
  expect(left.y).toBeCloseTo(35.7 + 8, 0);
  const right = await spot('bawah-kanan');
  expect(right.width - right.end).toBeCloseTo(35.7, 0);
});

test('mengikuti bagian halaman yang terlihat, bukan kertas aslinya', async () => {
  const doc = await make();
  doc.getPage(0).setMediaBox(-100, -50, 800, 1000);
  doc.getPage(0).setCropBox(0, 100, 400, 500);
  const { items, width, height } = await look(await numberPdf(await doc.save(), all));
  expect([width, height]).toEqual([400, 500]);
  expect(items[0].middle).toBeCloseTo(200, 0);
  expect(height - items[0].y).toBeCloseTo(24, 0);
});

test('halaman raksasa memakai nomor yang lebih besar, UserUnit ikut dihitung', async () => {
  const doc = await make(1, [3368, 4000]);
  expect((await look(await numberPdf(await doc.save(), all))).items[0].size).toBeCloseTo(44, 0);
  const scaled = await make();
  scaled.getPage(0).node.set(PDFName.of('UserUnit'), scaled.context.obj(2));
  const { items, width } = await look(await numberPdf(await scaled.save(), all));
  // Sisi pendeknya 1190 poin, jadi perbandingan nomor dan halamannya sama dengan 11 poin di A3.
  expect(items[0].size / width).toBeCloseTo(11 / 842, 4);
});

test('isi lama yang mengubah skala tidak menggeser nomornya', async () => {
  const doc = await make();
  const page = doc.getPage(0);
  page.node.set(PDFName.of('Contents'), doc.context.register(doc.context.stream('0.1 0 0 0.1 50 50 cm 1 0 0 rg')));
  const { items } = await look(await numberPdf(await doc.save(), all));
  expect(items[0].middle).toBeCloseTo(297.5, 0);
  expect(items[0].size).toBeCloseTo(11, 1);
});

test('halaman yang memakai isi dan sumber daya bersama tetap punya nomor masing-masing', async () => {
  const doc = await make(3);
  const { context } = doc;
  const shared = context.register(context.obj([context.register(context.stream('q Q'))]));
  const resources = context.register(context.obj({}));
  for (const { node } of doc.getPages()) {
    node.set(PDFName.of('Contents'), shared);
    node.set(PDFName.of('Resources'), resources);
  }
  const result = await numberPdf(await doc.save(), { ...all, to: 3 });
  for (const page of [1, 2, 3]) expect((await look(result, page)).items.map(({ text }) => text)).toEqual([String(page)]);
});

test('hanya halaman yang dipilih yang diberi nomor, dan bisa dinomori dua kali', async () => {
  const front = await numberPdf(await (await make(5)).save(), { ...all, style: 'romawi', from: 2, to: 3 });
  const both = await numberPdf(front, { ...all, position: 'atas-kanan', from: 4, to: 5 });
  const texts = [];
  for (let page = 1; page <= 5; page++) texts.push((await look(both, page)).items.map(({ text }) => text).join());
  expect(texts).toEqual(['', 'i', 'ii', '1', '2']);
});

test('tulisan, tautan, dan formulir tetap ada', async () => {
  const doc = await make();
  const page = doc.getPage(0);
  page.drawText('Isi lama', { x: 100, y: 400 });
  const link = doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [0, 0, 9, 9], A: { S: 'URI', URI: PDFString.of('https://contoh.id') } }));
  page.node.addAnnot(link);
  doc.getForm().createTextField('nama').addToPage(page, { x: 50, y: 600 });
  doc.getForm().getTextField('nama').setText('Isian');
  const result = await numberPdf(await doc.save(), all);
  expect((await look(result)).items.map(({ text }) => text)).toEqual(['Isi lama', '1']);
  const after = await PDFDocument.load(result);
  expect(after.getForm().getTextField('nama').getText()).toBe('Isian');
  expect(after.getPage(0).node.lookup(PDFName.of('Annots'), PDFArray).size()).toBe(2);
});

test('rentang yang tidak masuk akal ditolak', async () => {
  const bytes = await (await make(3)).save();
  for (const change of [{ from: 0 }, { from: 3, to: 2 }, { to: 4 }, { to: 3, first: 0 }, { to: 2.5 }, { from: NaN }]) {
    await expect(numberPdf(bytes, { ...all, ...change })).rejects.toThrow(RangeError);
  }
});
