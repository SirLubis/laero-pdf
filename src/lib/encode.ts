import type { Encode } from './compress';

/** Mengubah ukuran gambar dan menyimpannya sebagai JPEG, memakai pengolah gambar milik browser. */
export const encodeJpeg: Encode = async (source, width, height, quality) => {
  const image = 'jpeg' in source ? new Blob([source.jpeg], { type: 'image/jpeg' }) : new ImageData(source.rgba, source.width, source.height);
  const canvas = document.createElement('canvas');
  let bitmap: ImageBitmap | undefined;
  try {
    bitmap = await createImageBitmap(image, { colorSpaceConversion: 'none' });
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { alpha: false })!;
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (!blob) throw new Error('Gambar terlalu besar untuk perangkat ini');
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    // Memori gambar besar langsung dilepas, supaya HP tidak kewalahan.
    bitmap?.close();
    canvas.width = canvas.height = 0;
  }
};
