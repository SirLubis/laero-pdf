import { degrees, PDFDocument, PDFName } from '@cantoo/pdf-lib';
import { expect, test } from 'vitest';
import { extractPages, hasForm, isSigned, loadPdf, mergePdfs, organizePdf } from '../src/lib/pdf';

/** PDF uji: lebar tiap halaman dibuat berbeda supaya urutannya bisa dikenali. */
async function pdf(...widths: number[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (const width of widths) doc.addPage([width, 400]);
  return doc.save();
}

async function locked(options: { userPassword?: string; ownerPassword?: string }): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.addPage([100, 400]);
  doc.encrypt(options);
  return doc.save();
}

const widths = async (bytes: Uint8Array) => (await PDFDocument.load(bytes)).getPages().map((page) => page.getWidth());

test('merge menjaga urutan file dan halaman', async () => {
  const [a, b] = [await pdf(100), await pdf(200, 300)];
  expect(await widths(await mergePdfs([a, b]))).toEqual([100, 200, 300]);
  expect(await widths(await mergePdfs([b, a]))).toEqual([200, 300, 100]);
});

test('halaman yang diputar tetap diputar setelah digabung', async () => {
  const doc = await PDFDocument.create();
  doc.addPage([100, 400]).setRotation(degrees(90));
  const merged = await PDFDocument.load(await mergePdfs([await doc.save(), await pdf(200)]));
  expect(merged.getPages().map((page) => page.getRotation().angle)).toEqual([90, 0]);
});

test('file rusak ditolak', async () => {
  await expect(loadPdf(new Uint8Array([1, 2, 3]))).rejects.toMatchObject({ kind: 'rusak' });
  await expect(loadPdf(new Uint8Array())).rejects.toMatchObject({ kind: 'rusak' });
});

test('file yang terpotong di tengah ditolak, bukan digabung diam-diam', async () => {
  const whole = await pdf(100, 200);
  await expect(loadPdf(whole.slice(0, 60))).rejects.toMatchObject({ kind: 'rusak' });
});

test('file terkunci ditolak, baik kata sandi buka maupun kata sandi pemilik', async () => {
  await expect(loadPdf(await locked({ userPassword: 'rahasia' }))).rejects.toMatchObject({ kind: 'terkunci' });
  await expect(loadPdf(await locked({ ownerPassword: 'rahasia' }))).rejects.toMatchObject({ kind: 'terkunci' });
});

test('formulir terdeteksi', async () => {
  const doc = await PDFDocument.create();
  doc.getForm().createTextField('nama').addToPage(doc.addPage());
  expect(hasForm(await loadPdf(await doc.save()))).toBe(true);
  expect(hasForm(await loadPdf(await pdf(100)))).toBe(false);
});

test('mengambil halaman sesuai urutan yang diminta', async () => {
  const doc = await pdf(100, 200, 300);
  expect(await widths(await extractPages(doc, [2, 0]))).toEqual([300, 100]);
  expect(await widths(await extractPages(doc, [1]))).toEqual([200]);
});

test('pilihan kosong atau halaman yang tidak ada ditolak', async () => {
  const doc = await pdf(100, 200, 300);
  for (const indices of [[], [3], [-1], [0, 1.5]]) {
    await expect(extractPages(doc, indices)).rejects.toThrow(RangeError);
  }
});

/** PDF uji yang tiap halamannya sudah punya putaran sendiri. */
async function rotated(...angles: number[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (const angle of angles) doc.addPage([100, 400]).setRotation(degrees(angle));
  return doc.save();
}

const angles = async (bytes: Uint8Array) =>
  (await PDFDocument.load(bytes)).getPages().map((page) => page.getRotation().angle);

test('mengatur ulang: urutan mengikuti rencana, halaman yang tidak disebut terhapus', async () => {
  const doc = await pdf(100, 200, 300);
  const plan = [
    { index: 2, rotate: 0 },
    { index: 0, rotate: 0 },
  ] as const;
  expect(await widths(await organizePdf(doc, plan))).toEqual([300, 100]);
});

test('putaran baru ditambahkan ke putaran lama, bukan menimpanya', async () => {
  const doc = await rotated(90, 270, 0, -90);
  const plan = [
    { index: 0, rotate: 90 },
    { index: 1, rotate: 180 },
    { index: 2, rotate: 270 },
    { index: 3, rotate: 0 },
  ] as const;
  expect(await angles(await organizePdf(doc, plan))).toEqual([180, 90, 270, 270]);
});

test('rencana kosong atau halaman yang tidak ada ditolak', async () => {
  const doc = await pdf(100, 200);
  await expect(organizePdf(doc, [])).rejects.toThrow(RangeError);
  await expect(organizePdf(doc, [{ index: 2, rotate: 0 }])).rejects.toThrow(RangeError);
});

test('PDF yang ditandatangani secara digital dikenali', async () => {
  const doc = await PDFDocument.create();
  doc.addPage();
  expect(isSigned(doc)).toBe(false);
  doc.getForm().acroForm.dict.set(PDFName.of('SigFlags'), doc.context.obj(3));
  expect(isSigned(doc)).toBe(true);
});
