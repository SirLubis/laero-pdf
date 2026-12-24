// Menaruh gambar tanda tangan di atas halaman PDF.
import type { PDFContext, PDFRef } from '@cantoo/pdf-lib';
import type { Ink } from './ink';
import type { Scan } from './ink-photo';
import { loadPdf } from './pdf';
import { addResource, short, stamper, visibleArea } from './stamp';

export type Signature = Ink | Scan;

export interface Placement {
  /** Dihitung dari 1. */
  page: number;
  /** Titik kiri atas dan lebarnya, dalam poin dari kiri atas halaman seperti yang terlihat. */
  x: number;
  y: number;
  width: number;
  signature: Signature;
}

/** Tinggi tanda tangan kalau lebarnya `width`. */
export const heightOf = ({ width, signature }: Pick<Placement, 'width' | 'signature'>) => (width * signature.height) / signature.width;

function inkObject(context: PDFContext, { width, height, segments, colour }: Ink): PDFRef {
  const lines = segments.map(({ from: [x0, y0], bend: [bx, by], to: [x1, y1], width: thick }) => {
    // PDF hanya mengenal lengkungan kubik, jadi satu titik tariknya dipecah dua.
    const curve = [x0 + ((bx - x0) * 2) / 3, y0 + ((by - y0) * 2) / 3, x1 + ((bx - x1) * 2) / 3, y1 + ((by - y1) * 2) / 3, x1, y1];
    return `${thick.toFixed(2)} w ${x0.toFixed(2)} ${y0.toFixed(2)} m ${curve.map((value) => value.toFixed(2)).join(' ')} c S`;
  });
  return context.register(
    context.flateStream(`1 J 1 j ${short(...colour)} RG\n${lines.join('\n')}`, {
      Type: 'XObject',
      Subtype: 'Form',
      BBox: [0, 0, width, height],
      Resources: {},
    }),
  );
}

function scanObject(context: PDFContext, { width, height, rgba }: Scan): PDFRef {
  const colour = new Uint8Array(width * height * 3);
  const alpha = new Uint8Array(width * height);
  for (let i = 0; i < alpha.length; i++) {
    alpha[i] = rgba[i * 4 + 3];
    colour.set(rgba.subarray(i * 4, i * 4 + 3), i * 3);
  }
  const image = { Type: 'XObject', Subtype: 'Image', Width: width, Height: height, BitsPerComponent: 8 };
  const mask = context.register(context.flateStream(alpha, { ...image, ColorSpace: 'DeviceGray' }));
  return context.register(context.flateStream(colour, { ...image, ColorSpace: 'DeviceRGB', SMask: mask }));
}

export async function signPdf(bytes: Uint8Array, placements: readonly Placement[]): Promise<Uint8Array> {
  if (placements.length === 0) throw new RangeError('Belum ada tanda tangan');
  const doc = await loadPdf(bytes);
  const { context } = doc;
  const pages = doc.getPages();
  const stamp = stamper(doc);
  /** Tanda tangan yang sama cukup disimpan sekali. */
  const objects = new Map<Signature, PDFRef>();
  const drawings = new Map<number, string[]>();

  for (const placement of placements) {
    const { page: number, x, y, width, signature } = placement;
    const page = pages[number - 1];
    if (!page) throw new RangeError('Halamannya tidak ada');
    const area = visibleArea(page);
    const height = heightOf(placement);
    const visible = width > 0 && x < area.width && y < area.height && x + width > 0 && y + height > 0;
    if (!visible) throw new RangeError('Letak tanda tangannya tidak masuk akal');

    let object = objects.get(signature);
    if (!object) objects.set(signature, (object = signature.kind === 'ink' ? inkObject(context, signature) : scanObject(context, signature)));
    const name = addResource(page, 'XObject', 'LAeroTtd', object);
    // Gambar foto berukuran 1 × 1 dengan titik nol di kiri bawah. Coretan memakai satuannya sendiri dari kiri atas.
    const bottom = area.height - y - height;
    const scale = width / signature.width;
    const place = signature.kind === 'ink' ? short(scale, 0, 0, -scale, x, bottom + height) : short(width, 0, 0, height, x, bottom);
    const list = drawings.get(number) ?? [];
    list.push(`q ${place} cm /${name} Do Q`);
    drawings.set(number, list);
  }
  for (const [number, list] of drawings) stamp(pages[number - 1], list.join('\n'));
  return doc.save({ rewrite: true, updateFieldAppearances: false });
}
