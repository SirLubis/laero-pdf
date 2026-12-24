import { PageSizes, PDFDocument } from '@cantoo/pdf-lib';

export type ImageType = 'image/jpeg' | 'image/png';

export interface Picture {
  bytes: Uint8Array;
  type: ImageType;
}

/** 'a4' = kertas A4, 'gambar' = halaman seukuran gambarnya. */
export type PageSize = 'a4' | 'gambar';

/** Alasan sebuah gambar tidak bisa dipakai. */
export type ImageProblem = 'bukan-gambar' | 'rusak' | 'hilang';

export class ImageError extends Error {
  constructor(readonly kind: ImageProblem) {
    super(`Gambar ${kind}`);
    this.name = 'ImageError';
  }
}

/** Satu gambar jadi satu halaman, sesuai urutan yang diberikan. */
export async function imagesToPdf(images: readonly Picture[], size: PageSize): Promise<Uint8Array> {
  if (images.length === 0) throw new RangeError('Belum ada gambar yang dipilih');
  const doc = await PDFDocument.create();
  for (const { bytes, type } of images) {
    const image = await (type === 'image/png' ? doc.embedPng(bytes) : doc.embedJpg(bytes));
    let page: [number, number] = [image.width, image.height];
    if (size === 'a4') {
      const [short, long] = PageSizes.A4;
      page = image.width > image.height ? [long, short] : [short, long];
    }
    const scale = Math.min(page[0] / image.width, page[1] / image.height);
    const [width, height] = [image.width * scale, image.height * scale];
    doc.addPage(page).drawImage(image, { x: (page[0] - width) / 2, y: (page[1] - height) / 2, width, height });
  }
  return doc.save();
}

/** Mengenali JPG dan PNG dari isinya, karena nama file bisa saja salah. */
export function imageType(bytes: Uint8Array): ImageType | undefined {
  const starts = (...signature: number[]) => signature.every((byte, i) => bytes[i] === byte);
  if (starts(0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
}

/** Safari di iPhone tidak sanggup menggambar lebih dari ini. */
const MAX_PIXELS = 4096 * 4096;
/** Halaman PDF tidak boleh lebih panjang dari ini. */
const MAX_SIDE = 14_400;

/** Ukuran gambar setelah dikecilkan kalau terlalu besar. Bentuknya tetap. */
export function shrink(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, Math.sqrt(MAX_PIXELS / (width * height)), MAX_SIDE / Math.max(width, height));
  const side = (length: number) => Math.max(1, Math.floor(length * scale));
  return { width: side(width), height: side(height) };
}

/** Sisi terpanjang gambar kecil untuk pratinjau. */
const PREVIEW = 360;

function draw(canvas: HTMLCanvasElement, bitmap: ImageBitmap, width: number, height: number): void {
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new ImageError('rusak');
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, width, height);
}

/**
 * Menggambar ulang fotonya. Foto HP jadi tegak sesuai catatan arah di dalam filenya,
 * dan catatan lain seperti lokasi pengambilan ikut terbuang.
 * Kalau `preview` diisi, versi kecilnya digambar di sana.
 */
export async function normalizeImage(file: File, preview?: HTMLCanvasElement): Promise<Picture> {
  const head = await file
    .slice(0, 8)
    .arrayBuffer()
    .catch(() => {
      throw new ImageError('hilang');
    });
  const type = imageType(new Uint8Array(head));
  if (!type) throw new ImageError('bukan-gambar');

  const canvas = document.createElement('canvas');
  let bitmap: ImageBitmap | undefined;
  try {
    bitmap = await createImageBitmap(file.slice(0, file.size, type), { imageOrientation: 'from-image' });
    const { width, height } = shrink(bitmap.width, bitmap.height);
    draw(canvas, bitmap, width, height);
    if (preview) {
      const scale = Math.min(1, PREVIEW / Math.max(width, height));
      draw(preview, bitmap, Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
    }
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.92));
    if (!blob) throw new ImageError('rusak');
    return { bytes: new Uint8Array(await blob.arrayBuffer()), type };
  } catch {
    throw new ImageError('rusak');
  } finally {
    // Memori gambar besar langsung dilepas, supaya HP tidak kewalahan.
    bitmap?.close();
    canvas.width = canvas.height = 0;
  }
}
