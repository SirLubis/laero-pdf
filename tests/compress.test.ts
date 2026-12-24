import { decodePDFRawStream, PDFDocument, PDFName, PDFRawStream, PDFRef, StandardFonts } from '@cantoo/pdf-lib';
import { deflateSync } from 'node:zlib';
import { expect, test } from 'vitest';
import { compressPdf, type Encode, type Source } from '../src/lib/compress';

type Dict = Record<string, unknown>;
const noise = (length: number) => Uint8Array.from({ length }, (_, i) => (i * 7919 + (i >> 3) * 104729) % 251);
const never = new AbortController().signal;

/** JPEG tiruan: kepala yang benar, isinya angka acak. */
function jpeg(width: number, height: number, parts: number, size: number, extra: number[] = []): Uint8Array {
  const sof = [0xff, 0xc0, 0, 8 + parts * 3, 8, height >> 8, height & 255, width >> 8, width & 255, parts];
  for (let i = 0; i < parts; i++) sof.push(i + 1, 0x11, 0);
  return Uint8Array.from([0xff, 0xd8, ...extra, ...sof, 0xff, 0xda, 0, 2, ...noise(size).map((n) => n % 200), 0xff, 0xd9]);
}

/** PDF satu halaman berisi satu gambar, tampil selebar 288 x 144 poin (4 x 2 inci), dan satu tulisan. */
async function make(dict: Dict, data: Uint8Array) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([600, 800]);
  page.drawText('Tulisan tetap', { x: 50, y: 500, font: await doc.embedFont(StandardFonts.Helvetica) });
  const { context } = doc;
  const base = { Type: 'XObject', Subtype: 'Image', ColorSpace: 'DeviceRGB', BitsPerComponent: 8 };
  const stream = PDFRawStream.of(context.obj({ ...base, ...dict } as never) as never, data);
  const ref = context.register(stream);
  page.node.setXObject(PDFName.of('Gambar'), ref);
  const content = context.register(context.stream('q 288 0 0 144 10 10 cm /Gambar Do Q'));
  page.node.addContentStream(content);
  return doc.save();
}

/** Pengubah gambar tiruan yang mencatat permintaannya. */
function recorder(size = 500) {
  const calls: { source: Source; width: number; height: number; quality: number }[] = [];
  const encode: Encode = async (source, width, height, quality) => {
    calls.push({ source, width, height, quality });
    return noise(size);
  };
  return { calls, encode };
}

async function image(bytes: Uint8Array) {
  const doc = await PDFDocument.load(bytes);
  const found = doc.context
    .enumerateIndirectObjects()
    .map(([, object]) => object)
    .find((object) => object instanceof PDFRawStream && object.dict.get(PDFName.of('Subtype')) === PDFName.of('Image'));
  const stream = found as PDFRawStream;
  const get = (name: string) => stream.dict.lookup(PDFName.of(name))?.toString();
  return { doc, stream, get };
}

test('JPEG besar dikecilkan sesuai ukuran tampilnya, tulisannya tidak berubah', async () => {
  const pdf = await make({ Width: 2400, Height: 1200, Filter: 'DCTDecode' }, jpeg(2400, 1200, 3, 40_000));
  const { calls, encode } = recorder();
  const result = (await compressPdf(pdf, 'seimbang', encode, never, () => {}))!;
  expect(calls).toMatchObject([{ width: 600, height: 300, quality: 0.75 }]);
  expect(result.length).toBeLessThan(pdf.length / 4);

  const { doc, stream, get } = await image(result);
  expect(['Width', 'Height', 'Filter', 'ColorSpace', 'BitsPerComponent', 'Length'].map(get)).toEqual(['600', '300', '/DCTDecode', '/DeviceRGB', '8', '500']);
  expect(stream.contents).toEqual(noise(500));
  const streams = doc.context.enumerateIndirectObjects().map(([, object]) => object).filter((object) => object instanceof PDFRawStream && object !== stream);
  const text = streams.map((object) => new TextDecoder('latin1').decode(decodePDFRawStream(object as PDFRawStream).decode())).join();
  expect(text).toContain(Buffer.from('Tulisan tetap').toString('hex').toUpperCase());
});

test('Paling kecil memakai 110 dpi', async () => {
  const pdf = await make({ Width: 2400, Height: 1200, Filter: 'DCTDecode' }, jpeg(2400, 1200, 3, 40_000));
  const { calls, encode } = recorder();
  await compressPdf(pdf, 'kecil', encode, never, () => {});
  expect(calls).toMatchObject([{ width: 440, height: 220, quality: 0.65 }]);
});

test('gambar yang sudah kecil tidak pernah diperbesar', async () => {
  const pdf = await make({ Width: 300, Height: 150, Filter: 'DCTDecode' }, jpeg(300, 150, 3, 40_000));
  const { calls, encode } = recorder();
  await compressPdf(pdf, 'seimbang', encode, never, () => {});
  expect(calls).toMatchObject([{ width: 300, height: 150 }]);
});

test('catatan arah EXIF dan profil warna di dalam JPEG dibuang sebelum dibaca', async () => {
  const exif = [0xff, 0xe1, 0, 6, 1, 2, 3, 4];
  const adobe = [0xff, 0xee, 0, 5, 9, 9, 9];
  const pdf = await make({ Width: 900, Height: 450, Filter: ['DCTDecode'] }, jpeg(900, 450, 3, 20_000, [...exif, ...adobe]));
  const { calls, encode } = recorder();
  await compressPdf(pdf, 'seimbang', encode, never, () => {});
  expect((calls[0].source as { jpeg: Uint8Array }).jpeg).toEqual(jpeg(900, 450, 3, 20_000, adobe));
});

test('gambar PNG diurai benar untuk kelima cara penyaringannya', async () => {
  // Lebar 40, tinggi 25, tiap baris memakai penyaring yang berbeda-beda.
  const [w, h, n] = [40, 25, 3];
  const pixels = noise(w * h * n);
  const at = (x: number, y: number) => (x < 0 || y < 0 ? 0 : pixels[y * w * n + x]);
  const rows: number[] = [];
  for (let y = 0; y < h; y++) {
    const kind = y % 5;
    rows.push(kind);
    for (let x = 0; x < w * n; x++) {
      const [left, up, corner] = [at(x - n, y), at(x, y - 1), x < n ? 0 : at(x - n, y - 1)];
      const p = left + up - corner;
      const [pa, pb, pc] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - corner)];
      const paeth = pa <= pb && pa <= pc ? left : pb <= pc ? up : corner;
      rows.push((at(x, y) - [0, left, up, (left + up) >> 1, paeth][kind]) & 255);
    }
  }
  const pdf = await make(
    { Width: w, Height: h, Filter: 'FlateDecode', DecodeParms: { Predictor: 15, Colors: n, Columns: w } },
    deflateSync(Uint8Array.from(rows)),
  );
  const { calls, encode } = recorder(100);
  await compressPdf(pdf, 'seimbang', encode, never, () => {});
  const { rgba, width, height } = calls[0].source as Extract<Source, { rgba: unknown }>;
  expect([width, height]).toEqual([w, h]);
  expect([...rgba].filter((_, i) => i % 4 < 3)).toEqual([...pixels]);
  expect([...rgba].filter((_, i) => i % 4 === 3).every((a) => a === 255)).toBe(true);
});

test('gambar abu-abu jadi RGB, dan topeng transparansinya tetap terpasang', async () => {
  const pixels = noise(100 * 50);
  const pdf = await make({ Width: 100, Height: 50, ColorSpace: 'DeviceGray', Filter: 'FlateDecode', SMask: PDFRef.of(1) }, deflateSync(pixels));
  const { calls, encode } = recorder(100);
  const result = (await compressPdf(pdf, 'seimbang', encode, never, () => {}))!;
  const { rgba } = calls[0].source as Extract<Source, { rgba: unknown }>;
  expect([...rgba.slice(0, 8)]).toEqual([pixels[0], pixels[0], pixels[0], 255, pixels[1], pixels[1], pixels[1], 255]);
  const { stream, get } = await image(result);
  expect(get('ColorSpace')).toBe('/DeviceRGB');
  expect(stream.dict.get(PDFName.of('SMask'))).toBe(PDFRef.of(1));
});

test.each<[string, Dict, Uint8Array]>([
  ['CMYK', { ColorSpace: 'DeviceCMYK', Filter: 'DCTDecode' }, jpeg(900, 450, 4, 20_000)],
  ['JPEG yang jumlah warnanya tidak cocok', { Filter: 'DCTDecode' }, jpeg(900, 450, 1, 20_000)],
  ['JPEG dengan warna dibalik', { Filter: 'DCTDecode', Decode: [1, 0, 1, 0, 1, 0] }, jpeg(900, 450, 3, 20_000)],
  ['warna indeks', { ColorSpace: ['Indexed', 'DeviceRGB', 1, 'abcdef'], Filter: 'FlateDecode' }, deflateSync(noise(900 * 450))],
  ['hitam putih 1 bit', { ColorSpace: 'DeviceGray', BitsPerComponent: 1, Filter: 'FlateDecode' }, deflateSync(noise(113 * 450))],
  ['cap satu warna', { ImageMask: true, BitsPerComponent: 1, Filter: 'FlateDecode' }, deflateSync(noise(113 * 450))],
  ['transparansi berdasarkan warna', { Mask: [0, 0, 0, 0, 0, 0], Filter: 'DCTDecode' }, jpeg(900, 450, 3, 20_000)],
  ['JPEG 2000', { Filter: 'JPXDecode' }, noise(20_000)],
  ['data yang kurang panjang', { Filter: 'FlateDecode' }, deflateSync(noise(5000))],
])('dibiarkan: %s', async (_, dict, data) => {
  const { calls, encode } = recorder();
  expect(await compressPdf(await make({ Width: 900, Height: 450, ...dict }, data), 'kecil', encode, never, () => {})).toBeUndefined();
  expect(calls).toEqual([]);
});

test('hasil yang tidak lebih kecil atau gagal dibuat tidak dipakai', async () => {
  const pdf = await make({ Width: 2400, Height: 1200, Filter: 'DCTDecode' }, jpeg(2400, 1200, 3, 40_000));
  expect(await compressPdf(pdf, 'seimbang', recorder(39_000).encode, never, () => {})).toBeUndefined();
  const failing: Encode = () => Promise.reject(new Error('gambar rusak'));
  expect(await compressPdf(pdf, 'seimbang', failing, never, () => {})).toBeUndefined();
});

test('melaporkan kemajuan, dan berhenti saat dibatalkan', async () => {
  const pdf = await make({ Width: 2400, Height: 1200, Filter: 'DCTDecode' }, jpeg(2400, 1200, 3, 40_000));
  const seen: number[][] = [];
  await compressPdf(pdf, 'seimbang', recorder().encode, never, (...step) => seen.push(step));
  expect(seen).toEqual([[1, 1]]);
  const job = new AbortController();
  await expect(compressPdf(pdf, 'seimbang', recorder().encode, job.signal, () => job.abort())).rejects.toThrow();
});
