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

export type Unit = 'KB' | 'MB';

/** Membaca ukuran yang diketik, misalnya "1,5" MB. Hasilnya dalam byte, atau kosong kalau bukan angka yang masuk akal. */
export function parseSize(text: string, unit: Unit): number | undefined {
  if (!/^\d+([.,]\d+)?$/.test(text.trim())) return;
  const size = Math.round(Number(text.trim().replace(',', '.')) * (unit === 'MB' ? MB : KB));
  return size > 0 ? size : undefined;
}

/** Kebalikan dari `parseSize`: 1536 KB jadi "1,5" MB. */
export function splitSize(bytes: number): { text: string; unit: Unit } {
  const unit = bytes < MB ? 'KB' : 'MB';
  return { text: String(Number((bytes / (unit === 'MB' ? MB : KB)).toFixed(2))).replace('.', ','), unit };
}

/** Ujung-ujung penggeser: dari 2% sampai 95% ukuran aslinya. */
const SLIDER = [0.02, 0.95];

/**
 * Ukuran untuk posisi penggeser 0 sampai 100. Tiap langkah mengubah ukurannya beberapa persen,
 * jadi ukuran kecil pun bisa diatur dengan teliti. Angkanya dibulatkan ke bawah supaya enak dibaca.
 */
export function sliderSize(position: number, original: number): number {
  const size = original * SLIDER[0] * (SLIDER[1] / SLIDER[0]) ** (position / 100);
  if (size < MB) return Math.max(1, Math.floor(size / KB)) * KB;
  const step = size < 10 * MB ? 20 : 10;
  return Math.round((Math.floor((size / MB) * step) / step) * MB);
}

/** Posisi penggeser untuk sebuah ukuran. */
export function sliderPosition(size: number, original: number): number {
  const position = (100 * Math.log(size / original / SLIDER[0])) / Math.log(SLIDER[1] / SLIDER[0]);
  return Math.min(100, Math.max(0, position));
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
