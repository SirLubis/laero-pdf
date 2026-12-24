// Halaman yang dibuang harus benar-benar hilang dari file hasil, bukan cuma tidak tampil.
import { decodePDFRawStream, PDFDict, PDFDocument, PDFName, PDFRawStream, PDFRef, PDFString, StandardFonts, type PDFObject, type PDFPage } from '@cantoo/pdf-lib';
import { expect, test } from 'vitest';
import { extractPages, organizePdf } from '../src/lib/pdf';

const name = PDFName.of;
type Change = (doc: PDFDocument, pages: PDFPage[]) => void | Promise<void>;

/** PDF tiga halaman. Halaman 2 berisi rahasia, dan `change` menghubungkannya dengan halaman 1. */
async function pdf(change: Change): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = ['Satu', 'RAHASIA', 'Tiga'].map((text) => {
    const page = doc.addPage([400, 400]);
    page.drawText(text, { x: 40, y: 200, size: 20, font });
    return page;
  });
  await change(doc, pages);
  return doc.save();
}

/** Semua yang tersimpan di dalam file, termasuk yang tidak tampil di halaman mana pun. */
async function everything(bytes: Uint8Array): Promise<string> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const parts = doc.context.enumerateIndirectObjects().map(([, object]) => {
    if (!(object instanceof PDFRawStream)) return object.toString();
    return `${object.dict} ${new TextDecoder('latin1').decode(decodePDFRawStream(object).decode())}`;
  });
  // Tulisan di PDF bisa disimpan sebagai angka heksadesimal.
  return parts.join('\n').replace(/<([\dA-F]{2,})>/gi, (_, hex: string) => hex.replace(/../g, (pair) => String.fromCharCode(parseInt(pair, 16))));
}

function annotate(doc: PDFDocument, page: PDFPage, entries: Record<string, unknown>): PDFRef {
  const ref = doc.context.register(doc.context.obj({ Type: 'Annot', Rect: [0, 0, 50, 50], P: page.ref, ...entries } as never));
  page.node.addAnnot(ref);
  return ref;
}

/** Huruf yang bentuknya digambar sendiri di dalam PDF (Type 3). Hurufnya memakai gambar G1. */
const drawnFont = (doc: PDFDocument, resources?: unknown) =>
  doc.context.obj({
    Type: 'Font', Subtype: 'Type3', FontBBox: [0, 0, 1, 1], FontMatrix: [1, 0, 0, 1, 0, 0], FirstChar: 65, LastChar: 65, Widths: [1],
    CharProcs: { a: doc.context.register(doc.context.stream('/G1 Do')) },
    ...(resources ? { Resources: resources } : {}),
  } as never);

const image = (doc: PDFDocument, text: string) =>
  doc.context.register(doc.context.stream(text, { Type: 'XObject', Subtype: 'Image', Width: 1, Height: 1, ColorSpace: 'DeviceGray', BitsPerComponent: 8 }));

/** Membuang halaman 2 lewat kedua alat, lalu mengembalikan seluruh isi kedua hasilnya. */
async function withoutPage2(bytes: Uint8Array): Promise<string> {
  const picked = await extractPages(bytes, [0, 2]);
  const organized = await organizePdf(bytes, [
    { index: 2, rotate: 0 },
    { index: 0, rotate: 90 },
  ]);
  const found = [await everything(picked), await everything(organized)];
  for (const text of found) {
    expect(text).toContain('Satu');
    expect(text).toContain('Tiga');
  }
  return found.join('\n');
}

const cases: Record<string, Change> = {
  'daftar isi': (doc, [one, two]) => void annotate(doc, one, { Subtype: 'Link', Dest: [two.ref, 'Fit'] }),
  'tautan berantai': (doc, [one, two]) =>
    void annotate(doc, one, {
      Subtype: 'Link',
      A: { S: 'URI', URI: PDFString.of('https://contoh.test'), Next: [{ S: 'GoTo', D: [two.ref, 'Fit'] }] },
    }),
  'isian yang muncul di dua halaman': (doc, [one, two]) => {
    const field = doc.getForm().createTextField('nama');
    field.addToPage(one);
    field.addToPage(two);
  },
  'isian lain di kelompok yang sama': (doc, [one, two]) => {
    const form = doc.getForm();
    form.createTextField('data.nama').addToPage(one);
    const other = form.createTextField('data.gaji');
    other.setText('RAHASIA');
    other.addToPage(two);
  },
  'tombol yang menyembunyikan isian': (doc, [one, two]) => {
    const field = doc.getForm().createTextField('gaji');
    field.setText('RAHASIA');
    field.addToPage(two);
    annotate(doc, one, { Subtype: 'Link', A: { S: 'Hide', T: [field.ref, field.acroField.getWidgets()[0].dict] } });
  },
  'alur artikel': (doc, [one, two]) => {
    const [first, second] = [doc.context.nextRef(), doc.context.nextRef()];
    doc.context.assign(first, doc.context.obj({ N: second, V: second, P: one.ref, R: [0, 0, 9, 9] }));
    doc.context.assign(second, doc.context.obj({ N: first, V: first, P: two.ref, R: [0, 0, 9, 9] }));
    one.node.set(name('B'), doc.context.obj([first]));
  },
  'struktur dokumen': (doc, [one, two]) => {
    const element = doc.context.register(doc.context.obj({ S: 'P', Pg: two.ref, ActualText: PDFString.of('RAHASIA') } as never));
    annotate(doc, one, { Subtype: 'Link', A: { S: 'GoTo', D: [one.ref, 'Fit'], SD: [element, 'Fit'] } });
  },
  'daftar gambar bersama': (doc, [one, two]) => {
    const shared = one.node.Resources()!;
    shared.lookup(name('XObject'), PDFDict).set(name('G1'), image(doc, 'GAMBAR-1'));
    shared.lookup(name('XObject'), PDFDict).set(name('G2'), image(doc, 'RAHASIA'));
    for (const [key, font] of two.node.Resources()!.lookup(name('Font'), PDFDict).entries()) shared.lookup(name('Font'), PDFDict).set(key, font);
    for (const page of [one, two]) page.node.set(name('Resources'), doc.context.register(shared));
    one.node.addContentStream(doc.context.register(doc.context.flateStream('q 9 0 0 9 0 0 cm /G#31 Do Q')));
    two.node.addContentStream(doc.context.register(doc.context.flateStream('q 9 0 0 9 0 0 cm /G2 Do Q')));
  },
  'daftar gambar bersama di dalam bagian halaman': (doc, [one]) => {
    const shared = doc.context.register(doc.context.obj({ XObject: { G1: image(doc, 'GAMBAR-1'), G2: image(doc, 'RAHASIA') } } as never));
    const part = doc.context.stream('/G1 Do', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 9, 9], Resources: shared });
    one.node.setXObject(name('Bagian'), doc.context.register(part));
    one.node.addContentStream(doc.context.register(doc.context.stream('/Bagian Do')));
  },
  'daftar gambar bersama di dalam huruf': (doc, [one]) => {
    const shared = doc.context.obj({ XObject: { G1: image(doc, 'GAMBAR-1'), G2: image(doc, 'RAHASIA') } } as never);
    one.node.setFontDictionary(name('Huruf'), drawnFont(doc, doc.context.register(shared)));
  },
  'isian tersembunyi': (doc, [one]) => {
    const hidden = doc.context.register(doc.context.obj({ FT: 'Tx', T: PDFString.of('gaji'), V: PDFString.of('RAHASIA') } as never));
    annotate(doc, one, { Subtype: 'Link', A: { S: 'ResetForm', Fields: [hidden] } });
  },
};

test.each(Object.entries(cases))('halaman terbuang tidak tersisa lewat %s', async (_, change) => {
  const bytes = await pdf(change);
  expect(await everything(bytes)).toContain('RAHASIA');
  expect(await withoutPage2(bytes)).not.toContain('RAHASIA');
});

test('gambar yang masih dipakai tidak ikut terbuang', async () => {
  for (const kind of ['daftar gambar bersama', 'daftar gambar bersama di dalam bagian halaman', 'daftar gambar bersama di dalam huruf']) {
    expect((await withoutPage2(await pdf(cases[kind]))).match(/GAMBAR-1/g)).toHaveLength(2);
  }
});

test('gambar di bagian halaman yang memakai daftar gambar milik halamannya tidak ikut terbuang', async () => {
  const bytes = await pdf((doc, [one]) => {
    const part = doc.context.stream('/G1 Do', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 9, 9] });
    one.node.setXObject(name('G1'), image(doc, 'GAMBAR-1'));
    one.node.setXObject(name('Bagian'), doc.context.register(part));
    one.node.addContentStream(doc.context.register(doc.context.stream('/Bagian Do')));
  });
  expect((await withoutPage2(bytes)).match(/GAMBAR-1/g)).toHaveLength(2);
});

test('gambar yang hanya dipakai oleh huruf, pola, atau topeng tidak ikut terbuang', async () => {
  const bytes = await pdf((doc, [one]) => {
    const { context } = doc;
    const list = (entries: Record<string, unknown>) => context.obj(entries as never);
    one.node.setXObject(name('G1'), image(doc, 'GAMBAR-1'));
    one.node.setXObject(name('G2'), image(doc, 'GAMBAR-2'));
    one.node.setXObject(name('G3'), image(doc, 'GAMBAR-3'));
    one.node.setFontDictionary(name('Huruf'), drawnFont(doc));
    const pattern = context.stream('/G2 Do', { Type: 'Pattern', PatternType: 1, PaintType: 1, TilingType: 1, BBox: [0, 0, 9, 9], XStep: 9, YStep: 9 });
    one.node.Resources()!.set(name('Pattern'), list({ Pola: context.register(pattern) }));
    const mask = context.stream('/G3 Do', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 9, 9] });
    one.node.setExtGState(name('Topeng'), context.register(list({ SMask: { S: 'Alpha', G: context.register(mask) } })));
    one.node.addContentStream(context.register(context.stream('/Topeng gs /Pattern cs /Pola scn 0 0 9 9 re f BT /Huruf 9 Tf (A) Tj ET')));
  });
  const found = await withoutPage2(bytes);
  for (const text of ['GAMBAR-1', 'GAMBAR-2', 'GAMBAR-3']) expect(found.split(text)).toHaveLength(3);
});

test('tautan ke situs, tautan ke halaman yang ikut, dan isi formulir tetap ada', async () => {
  const bytes = await pdf((doc, [one, two, three]) => {
    annotate(doc, one, { Subtype: 'Link', A: { S: 'URI', URI: PDFString.of('https://contoh.test') } });
    annotate(doc, one, { Subtype: 'Link', Dest: [three.ref, 'Fit'] });
    const field = doc.getForm().createTextField('nama');
    field.setText('Budi');
    field.addToPage(one);
    field.addToPage(two);
  });
  const result = await PDFDocument.load(await extractPages(bytes, [0, 2]));
  const annotations = result.getPages()[0].node.Annots()!;
  const [site, inside, field] = annotations.asArray().map((_, i) => annotations.lookup(i, PDFDict));
  expect(site.toString()).toContain('https://contoh.test');
  expect(inside.lookup(name('Dest'))!.toString()).toMatch(/^\[ \d+ 0 R \/Fit \]$/);
  // Jenis dan isinya tadinya tersimpan di induk formulirnya, yang tidak ikut disalin.
  expect(field.lookup(name('FT'))).toBe(name('Tx'));
  expect((field.lookup(name('V')) as PDFObject & { decodeText(): string }).decodeText()).toBe('Budi');
  expect(field.has(name('AP'))).toBe(true);
});

test('hasil lama yang telanjur memuat halaman terbuang jadi bersih kalau diolah lagi', async () => {
  const bytes = await pdf((doc, [one, two]) => {
    annotate(doc, one, { Subtype: 'Link', Dest: [two.ref, 'Fit'] });
    // Halaman 2 dikeluarkan dari daftar halaman saja, seperti hasil Atur halaman yang dulu.
    doc.catalog.Pages().Kids().remove(1);
    doc.catalog.Pages().set(name('Count'), doc.context.obj(2));
  });
  expect(await everything(bytes)).toContain('RAHASIA');
  expect(await everything(await extractPages(bytes, [0, 1]))).not.toContain('RAHASIA');
});

test('daftar tautan yang rusak tidak membuat halamannya gagal diambil', async () => {
  const bytes = await pdf((doc, [one]) => one.node.set(name('Annots'), doc.context.obj(5)));
  expect((await PDFDocument.load(await extractPages(bytes, [0]))).getPageCount()).toBe(1);
});
