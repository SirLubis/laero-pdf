import type { OpenImage } from './compress';

/** Membuka gambar dengan pengolah gambar milik browser, lalu menyimpannya sebagai JPEG. */
export const openImage: OpenImage = async (source) => {
  const image = 'jpeg' in source ? new Blob([source.jpeg], { type: 'image/jpeg' }) : new ImageData(source.rgba, source.width, source.height);
  const bitmap = await createImageBitmap(image, { colorSpaceConversion: 'none' });
  const canvas = document.createElement('canvas');
  return {
    async encode(width, height, quality) {
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d', { alpha: false })!;
      context.imageSmoothingQuality = 'high';
      context.drawImage(bitmap, 0, 0, width, height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (!blob) throw new Error('Gambar terlalu besar untuk perangkat ini');
      return new Uint8Array(await blob.arrayBuffer());
    },
    // Memori gambar besar langsung dilepas, supaya HP tidak kewalahan.
    close() {
      bitmap.close();
      canvas.width = canvas.height = 0;
    },
  };
};
