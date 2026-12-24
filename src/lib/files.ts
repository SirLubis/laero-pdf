const KB = 1024;
const MB = 1024 * KB;
const LARGE = 100 * MB;

/** Di atas 100 MB perangkat bisa lambat. Tetap boleh lanjut, cukup diperingatkan. */
export function isTooLarge(sizes: number[]): boolean {
  return sizes.reduce((total, size) => total + size, 0) > LARGE;
}

/** Contoh: 820 KB atau 1,3 MB */
export function fileSize(bytes: number): string {
  const kb = Math.ceil(bytes / KB);
  return kb < KB ? `${kb} KB` : `${(bytes / MB).toFixed(1).replace('.', ',')} MB`;
}

export function isPdf(file: { name: string; type: string }): boolean {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
}

/** Memindah satu isi daftar dari urutan `from` ke `to`. Daftar aslinya tidak berubah. */
export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  const moved = [...items];
  moved.splice(to, 0, ...moved.splice(from, 1));
  return moved;
}

/** Menyimpan hasil ke perangkat lewat unduhan biasa. Tidak ada yang dikirim ke mana pun. */
export function downloadBytes(bytes: Uint8Array | Blob, name: string, type = 'application/pdf'): void {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // Beri waktu browser mulai menyimpan sebelum alamat sementaranya dihapus.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
