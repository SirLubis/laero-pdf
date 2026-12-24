import { PDFDocument, PDFName, type PDFRef } from '@cantoo/pdf-lib';
import { expect, test } from 'vitest';
import { imageSizes } from '../src/lib/image-usage';

async function setup() {
  const doc = await PDFDocument.create();
  const { context } = doc;
  const stream = (content: string, dict = {}) => context.register(context.stream(content, dict));
  const image = () => stream('x', { Type: 'XObject', Subtype: 'Image', Width: 1, Height: 1 });
  const page = (content: string, xobjects: Record<string, PDFRef>) => {
    const added = doc.addPage([600, 800]);
    added.node.set(PDFName.of('Resources'), context.obj({ XObject: xobjects }));
    added.node.set(PDFName.of('Contents'), stream(content));
    return added;
  };
  const size = (ref: PDFRef) => {
    const found = imageSizes(doc).get(ref);
    return found && [Math.round(found.width), Math.round(found.height)];
  };
  return { doc, context, stream, image, page, size };
}

test('ukuran tampil mengikuti cm yang bertumpuk, dan Q mengembalikannya', async () => {
  const { image, page, size } = await setup();
  const [a, b] = [image(), image()];
  page('q 2 0 0 2 0 0 cm q 100 0 0 50 10 10 cm /A Do Q Q 0 30 -40 0 0 0 cm /B Do', { A: a, B: b });
  expect(size(a)).toEqual([200, 100]);
  expect(size(b)).toEqual([30, 40]);
});

test('gambar di dalam Form ikut dihitung, lengkap dengan Matrix-nya', async () => {
  const { context, stream, image, page, size } = await setup();
  const a = image();
  const form = stream('100 0 0 100 0 0 cm /A Do', {
    Subtype: 'Form',
    Matrix: [0.5, 0, 0, 0.5, 0, 0],
    Resources: context.obj({ XObject: { A: a } }),
  });
  page('3 0 0 3 0 0 cm /F Do', { F: form });
  expect(size(a)).toEqual([150, 150]);
});

test('gambar yang dipakai berkali-kali memakai ukuran terbesarnya', async () => {
  const { image, page, size } = await setup();
  const a = image();
  page('q 20 0 0 20 0 0 cm /A Do Q q 300 0 0 200 0 0 cm /A Do Q', { A: a });
  page('50 0 0 50 0 0 cm /A Do', { A: a });
  expect(size(a)).toEqual([300, 200]);
});

test('gambar panjang yang dipotong ke dua halaman tidak dianggap seukuran halaman', async () => {
  const { image, page, size } = await setup();
  const a = image();
  page('600 0 0 1600 0 -800 cm /A Do', { A: a });
  page('600 0 0 1600 0 0 cm /A Do', { A: a });
  expect(size(a)).toEqual([600, 1600]);
});

test('tulisan, komentar, dan gambar sebaris tidak dikira perintah', async () => {
  const { image, page, size } = await setup();
  const a = image();
  page(
    '% 9 0 0 9 0 0 cm\nBT (9 0 0 9 0 0 cm \\) (Q) /A Do) Tj ET BI /W 1 /H 1 ID \x01 9 0 0 9 0 0 cm\x02 EI\n40 0 0 40 0 0 cm /A Do',
    { A: a },
  );
  expect(size(a)).toEqual([40, 40]);
});

test('halaman dengan UserUnit dihitung lebih besar', async () => {
  const { context, image, page, size } = await setup();
  const a = image();
  page('100 0 0 100 0 0 cm /A Do', { A: a }).node.set(PDFName.of('UserUnit'), context.obj(2));
  expect(size(a)).toEqual([200, 200]);
});

test('isi halaman yang tidak terbaca membuat semua gambar dianggap besar', async () => {
  const { context, image, page, size } = await setup();
  const a = image();
  page('100 0 0 100 0 0 cm /A Do', { A: a });
  const broken = page('', {});
  broken.node.set(PDFName.of('Contents'), context.register(context.stream('x', { Filter: 'JPXDecode' })));
  expect(size(a)).toEqual([Infinity, Infinity]);
});

test('Form yang memanggil dirinya sendiri tidak membuat macet', async () => {
  const { context, stream, image, page, size } = await setup();
  const a = image();
  const resources = context.obj({ XObject: { A: a } });
  const form = stream('/A Do /F Do', { Subtype: 'Form', Resources: resources });
  resources.lookup(PDFName.of('XObject'), Object.getPrototypeOf(resources).constructor).set(PDFName.of('F'), form);
  page('70 0 0 70 0 0 cm /F Do', { F: form });
  expect(size(a)).toEqual([70, 70]);
});
