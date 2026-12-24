// Isian "Dari halaman … sampai …", dipakai Nomor halaman dan Watermark.
import type { PageRange } from '../lib/stamp';
import { find } from './dom';

export function pageRange() {
  const from = find<HTMLInputElement>('dari');
  const to = find<HTMLInputElement>('sampai');
  let count = 0;
  return {
    /** Menyiapkan isian untuk file dengan `pages` halaman: awalnya semua halaman. */
    start(pages: number) {
      count = pages;
      from.max = to.max = to.value = String(pages);
      from.value = '1';
    },
    read: (): PageRange => ({ from: from.valueAsNumber, to: to.valueAsNumber }),
    /** Pesan kalau isiannya salah, atau kosong kalau sudah benar. */
    problem(): string {
      if (!from.checkValidity() || !to.checkValidity()) return `Isi nomor halaman dari 1 sampai ${count}.`;
      return from.valueAsNumber > to.valueAsNumber ? 'Halaman awalnya lebih besar dari halaman akhirnya.' : '';
    },
  };
}
