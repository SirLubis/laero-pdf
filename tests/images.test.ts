import { decodePDFRawStream, PDFArray, PDFDocument, PDFRawStream, type PDFPage } from '@cantoo/pdf-lib';
import { expect, test } from 'vitest';
import { imagesToPdf, imageType, shrink } from '../src/lib/images';

const file = (base64: string) => new Uint8Array(Buffer.from(base64, 'base64'));

// Gambar uji sungguhan, ukurannya cuma beberapa titik.
const wide = {
  type: 'image/png',
  bytes: file(
    'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAD0lEQVQImWO4q6R0V0kJAAlkAkPiwYx2AAAAAElFTkSuQmCC',
  ),
} as const;
const tall = {
  type: 'image/png',
  bytes: file(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAACCAIAAAAW4yFwAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEElEQVQImWO4q6TEcFdJCQAKhgJDP7emgAAAAABJRU5ErkJggg==',
  ),
} as const;
const square = {
  type: 'image/jpeg',
  bytes: file(
    '/9j/2wBDABsSFBcUERsXFhceHBsgKEIrKCUlKFE6PTBCYFVlZF9VXVtqeJmBanGQc1tdhbWGkJ6jq62rZ4C8ybqmx5moq6T/2wBDARweHigjKE4rK06kbl1upKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKT/wAARCAADAAMDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAT/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCQAZbf/9k=',
  ),
} as const;

const pages = async (bytes: Uint8Array) => (await PDFDocument.load(bytes)).getPages();

/** Letak gambar di halaman, dibaca dari perintah gambar di dalam PDF-nya. */
function placed(page: PDFPage) {
  const contents = page.node.Contents();
  const streams = contents instanceof PDFArray ? contents.asArray().map((ref) => page.doc.context.lookup(ref)) : [contents];
  const text = streams
    .map((stream) => Buffer.from(decodePDFRawStream(stream as PDFRawStream).decode()).toString('latin1'))
    .join('\n');
  let [width, height, x, y] = [1, 1, 0, 0];
  for (const [, a, b, c, d, e, f] of text.matchAll(/(\S+) (\S+) (\S+) (\S+) (\S+) (\S+) cm/g)) {
    expect([Number(b), Number(c)]).toEqual([0, 0]);
    x += Number(e) * width;
    y += Number(f) * height;
    width *= Number(a);
    height *= Number(d);
  }
  return { x, y, width, height };
}

test('seukuran gambar: halaman sama persis dengan gambarnya', async () => {
  const [page] = await pages(await imagesToPdf([wide], 'gambar'));
  expect(page.getSize()).toEqual({ width: 2, height: 1 });
  expect(placed(page)).toEqual({ x: 0, y: 0, width: 2, height: 1 });
});

test('A4: halaman tegak atau mendatar mengikuti gambarnya', async () => {
  const sizes = (await pages(await imagesToPdf([tall, wide, square], 'a4'))).map((page) => page.getSize());
  expect(sizes).toEqual([
    { width: 595.28, height: 841.89 },
    { width: 841.89, height: 595.28 },
    { width: 595.28, height: 841.89 },
  ]);
});

test('A4: gambar sebesar mungkin, di tengah, tidak gepeng', async () => {
  for (const [image, ratio] of [
    [tall, 0.5],
    [wide, 2],
    [square, 1],
  ] as const) {
    const [page] = await pages(await imagesToPdf([image], 'a4'));
    const { x, y, width, height } = placed(page);
    expect(width / height).toBeCloseTo(ratio, 4);
    expect(x * 2 + width).toBeCloseTo(page.getWidth(), 2);
    expect(y * 2 + height).toBeCloseTo(page.getHeight(), 2);
    expect(Math.min(x, y)).toBeCloseTo(0, 2);
    expect(Math.max(x, y)).toBeGreaterThanOrEqual(0);
  }
});

test('urutan halaman mengikuti urutan gambar', async () => {
  const result = await pages(await imagesToPdf([square, tall, wide], 'gambar'));
  expect(result.map((page) => page.getWidth())).toEqual([3, 1, 2]);
});

test('daftar kosong ditolak', async () => {
  await expect(imagesToPdf([], 'a4')).rejects.toThrow(RangeError);
});

test('jenis gambar dikenali dari isinya, bukan dari namanya', () => {
  expect(imageType(square.bytes)).toBe('image/jpeg');
  expect(imageType(wide.bytes)).toBe('image/png');
  expect(imageType(new TextEncoder().encode('RIFF....WEBPVP8 '))).toBeUndefined();
  expect(imageType(new TextEncoder().encode('%PDF-1.7'))).toBeUndefined();
  expect(imageType(new Uint8Array())).toBeUndefined();
});

test('gambar raksasa dikecilkan tanpa mengubah bentuknya, yang biasa dibiarkan', () => {
  expect(shrink(4000, 3000)).toEqual({ width: 4000, height: 3000 });
  const photo = shrink(16000, 12000);
  expect(photo.width * photo.height).toBeLessThanOrEqual(16_777_216);
  expect(photo.width).toBeGreaterThan(4500);
  expect(photo.width / photo.height).toBeCloseTo(4 / 3, 2);
  // Halaman PDF paling panjang 14.400 titik.
  expect(shrink(28800, 200)).toEqual({ width: 14400, height: 100 });
  expect(shrink(40000, 1)).toEqual({ width: 14400, height: 1 });
});
