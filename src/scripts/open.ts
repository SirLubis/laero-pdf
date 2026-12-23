// Membuka file PDF pilihan pengguna, dipakai semua alat yang mengolah PDF.
import type { PDFDocument } from '@cantoo/pdf-lib';
import { isPdf } from '../lib/files';
import { loadPdf, PdfError, type PdfProblem } from '../lib/pdf';

export type Problem = PdfProblem | 'bukan-pdf' | 'hilang';

export const PROBLEMS: Record<Problem, string> = {
  terkunci: 'Dikunci kata sandi, jadi belum bisa diolah. Simpan dulu salinannya tanpa kata sandi, lalu pilih salinan itu.',
  rusak: 'File ini rusak atau tidak utuh. Coba unduh atau salin ulang file aslinya.',
  'bukan-pdf': 'Ini bukan file PDF.',
  hilang: 'File ini tidak bisa dibaca lagi, mungkin sudah dipindah atau diubah. Pilih ulang filenya.',
};

/** Hasilnya isi file, atau alasan kenapa filenya tidak bisa dipakai. */
export async function openPdf(file: File): Promise<{ bytes: Uint8Array; doc: PDFDocument } | Problem> {
  if (!isPdf(file)) return 'bukan-pdf';
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    return 'hilang';
  }
  try {
    return { bytes, doc: await loadPdf(bytes) };
  } catch (error) {
    return error instanceof PdfError ? error.kind : 'rusak';
  }
}
