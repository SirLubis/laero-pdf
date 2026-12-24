// Membungkus beberapa berkas jadi satu ZIP. Isinya tidak dipadatkan lagi, karena JPG memang sudah padat.

export interface ZipFile {
  name: string;
  data: Blob;
}

/** Batas format ZIP biasa. */
const MAX_FILES = 0xffff;
const MAX_BYTES = 0xffffffff;

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});

/** Angka pemeriksa di dalam ZIP, supaya kerusakan file ketahuan saat dibuka. */
function crc32(bytes: Uint8Array): number {
  let crc = -1;
  for (const byte of bytes) crc = TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return ~crc >>> 0;
}

/** Deretan angka jadi byte. Tiap angka ditulis sebagai [nilai, jumlah byte]. */
function pack(...fields: [value: number, size: 2 | 4][]): Uint8Array<ArrayBuffer> {
  const view = new DataView(new ArrayBuffer(fields.reduce((total, [, size]) => total + size, 0)));
  let at = 0;
  for (const [value, size] of fields) {
    if (size === 2) view.setUint16(at, value, true);
    else view.setUint32(at, value, true);
    at += size;
  }
  return new Uint8Array(view.buffer);
}

export async function zip(files: readonly ZipFile[], date = new Date()): Promise<Blob> {
  if (files.length > MAX_FILES) throw new RangeError('Terlalu banyak berkas untuk satu ZIP');
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  const day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();

  const contents: BlobPart[] = [];
  const list: BlobPart[] = [];
  let offset = 0;
  let listSize = 0;
  for (const { name, data } of files) {
    const label = new TextEncoder().encode(name);
    // Dibaca satu per satu, supaya memori hanya memuat satu gambar.
    const crc = crc32(new Uint8Array(await data.arrayBuffer()));
    // Versi 2.0, nama UTF-8, tanpa pemadatan, jam, tanggal, sidik, ukuran, panjang nama, tanpa tambahan.
    const head = pack([20, 2], [0x0800, 2], [0, 2], [time, 2], [day, 2], [crc, 4], [data.size, 4], [data.size, 4], [label.length, 2], [0, 2]);
    contents.push(pack([0x04034b50, 4]), head, label, data);
    // Tanpa komentar, di disk pertama, tanpa atribut khusus.
    list.push(pack([0x02014b50, 4], [20, 2]), head, pack([0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]), label);
    offset += 30 + label.length + data.size;
    listSize += 46 + label.length;
    if (offset + listSize > MAX_BYTES) throw new RangeError('Terlalu besar untuk satu ZIP');
  }
  const end = pack([0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [listSize, 4], [offset, 4], [0, 2]);
  return new Blob([...contents, ...list, end], { type: 'application/zip' });
}
