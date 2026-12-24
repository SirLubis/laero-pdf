// Menambah tulisan atau gambar di atas halaman PDF tanpa mengubah isi lamanya.
// Dipakai Nomor halaman, Watermark, dan Tanda tangan.
import { PDFArray, PDFDict, PDFName, PDFNumber, type PDFDocument, type PDFFont, type PDFPage, type PDFRef, type StandardFonts } from '@cantoo/pdf-lib';
import { loadPdf } from './pdf';

/** Halaman pertama dan terakhir yang diolah, dihitung dari 1. */
export interface PageRange {
  from: number;
  to: number;
}

/** Bagian halaman yang terlihat, putarannya, dan ukuran satuannya. */
export function visibleArea(page: PDFPage) {
  const media = page.getMediaBox();
  const crop = page.getCropBox();
  const left = Math.max(media.x, crop.x);
  const bottom = Math.max(media.y, crop.y);
  const right = Math.min(media.x + media.width, crop.x + crop.width);
  const top = Math.min(media.y + media.height, crop.y + crop.height);
  const box = right > left && top > bottom ? { x: left, y: bottom, width: right - left, height: top - bottom } : media;
  const turn = ((page.getRotation().angle % 360) + 360) % 360;
  const unit = page.node.lookupMaybe(PDFName.of('UserUnit'), PDFNumber)?.asNumber() ?? 1;
  const [width, height] = turn % 180 === 0 ? [box.width, box.height] : [box.height, box.width];
  /** `width` dan `height` seperti yang terlihat, setelah diputar. */
  return { box, turn, unit, width: width * unit, height: height * unit };
}

/** Angka yang ditulis ke PDF, tanpa ekor desimal yang panjang. */
export const short = (...values: number[]) => values.map((value) => Number(value.toFixed(4))).join(' ');

/** Mengubah titik seperti yang terlihat di layar jadi titik di halaman aslinya. */
function toPage({ box, turn, unit }: ReturnType<typeof visibleArea>): string {
  const one = 1 / unit;
  if (turn === 90) return short(0, one, -one, 0, box.x + box.width, box.y);
  if (turn === 180) return short(-one, 0, 0, -one, box.x + box.width, box.y + box.height);
  if (turn === 270) return short(0, -one, one, 0, box.x, box.y + box.height);
  return short(one, 0, 0, one, box.x, box.y);
}

/**
 * Mendaftarkan huruf, efek, atau gambar untuk halaman ini, lalu mengembalikan namanya.
 * Daftarnya sering dipakai bersama banyak halaman, jadi benda yang sama cukup didaftarkan sekali.
 * Nama yang sudah dipakai benda lain, misalnya hasil alat ini sebelumnya, tidak pernah ditimpa.
 */
export function addResource({ node, doc: { context } }: PDFPage, kind: 'Font' | 'ExtGState' | 'XObject', name: string, value: PDFRef): string {
  let resources = node.Resources();
  if (!resources) node.set(PDFName.of('Resources'), (resources = context.obj({})));
  let list = resources.lookupMaybe(PDFName.of(kind), PDFDict);
  if (!list) resources.set(PDFName.of(kind), (list = context.obj({})));
  for (let i = 1; ; i++) {
    const free = `${name}${i}`;
    const taken = list.get(PDFName.of(free));
    if (!taken) list.set(PDFName.of(free), value);
    if (!taken || taken === value) return free;
  }
}

/** Alat untuk menambah perintah gambar di atas halaman. Titiknya seperti yang terlihat di layar, dihitung dari kiri bawah. */
export function stamper({ context }: PDFDocument) {
  const [before, after] = [context.register(context.stream('q')), context.register(context.stream('Q'))];
  /** Halaman yang ukurannya sama sering berisi cap yang sama persis, jadi cukup disimpan sekali. */
  const stamps = new Map<string, PDFRef>();
  return (page: PDFPage, drawing: string) => {
    const content = `q ${toPage(visibleArea(page))} cm ${drawing} Q`;
    let stamp = stamps.get(content);
    if (!stamp) stamps.set(content, (stamp = context.register(context.flateStream(content))));
    const old = page.node.Contents();
    const oldRef = page.node.get(PDFName.of('Contents'));
    // Isi lama diapit q dan Q, supaya skala dan warnanya tidak terbawa ke cap.
    const contents = old instanceof PDFArray ? old.asArray() : old && oldRef ? [oldRef] : [];
    page.node.set(PDFName.of('Contents'), context.obj([before, ...contents, after, stamp]));
  };
}

interface Style {
  font: StandardFonts;
  /** 1 = tidak tembus pandang. */
  opacity?: number;
}

/**
 * `draw` mengembalikan perintah gambar untuk satu halaman, atau kosong kalau halaman itu dilewati.
 * Titiknya seperti yang terlihat di layar, dihitung dari kiri bawah. Hurufnya bernama `fontName`.
 */
export async function stampPages(
  bytes: Uint8Array,
  { from, to }: PageRange,
  { font: fontType, opacity = 1 }: Style,
  draw: (page: { number: number; width: number; height: number }, font: PDFFont, fontName: string) => string,
): Promise<Uint8Array> {
  const doc = await loadPdf(bytes);
  if (![from, to].every(Number.isInteger) || from < 1 || to < from || to > doc.getPageCount()) {
    throw new RangeError('Halamannya tidak masuk akal');
  }
  const { context } = doc;
  const font = await doc.embedFont(fontType);
  const effect = context.register(context.obj({ Type: 'ExtGState', ca: opacity }));
  const stamp = stamper(doc);
  for (const [index, page] of doc.getPages().entries()) {
    if (index + 1 < from || index + 1 > to) continue;
    const { width, height } = visibleArea(page);
    const fontName = addResource(page, 'Font', 'LAeroHuruf', font.ref);
    const faint = opacity < 1 ? `/${addResource(page, 'ExtGState', 'LAeroSamar', effect)} gs ` : '';
    stamp(page, faint + draw({ number: index + 1, width, height }, font, fontName));
  }
  return doc.save({ rewrite: true, updateFieldAppearances: false });
}
