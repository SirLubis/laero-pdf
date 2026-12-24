import { degrees, EncryptedPDFError, PDFDocument, PDFName, PDFNumber } from '@cantoo/pdf-lib';
import { detachPages } from './detach';

/** Alasan sebuah PDF tidak bisa diolah. */
export type PdfProblem = 'terkunci' | 'rusak';

export class PdfError extends Error {
  constructor(readonly kind: PdfProblem) {
    super(`PDF ${kind}`);
    this.name = 'PdfError';
  }
}

/** Membuka PDF. File terkunci dan file rusak ditolak dengan PdfError. */
export async function loadPdf(bytes: Uint8Array): Promise<PDFDocument> {
  try {
    const doc = await PDFDocument.load(bytes, { updateMetadata: false });
    // Sebagian file rusak baru ketahuan saat daftar halamannya dibaca.
    if (doc.getPages().length === 0) throw new PdfError('rusak');
    return doc;
  } catch (error) {
    if (error instanceof PdfError) throw error;
    throw new PdfError(error instanceof EncryptedPDFError ? 'terkunci' : 'rusak');
  }
}

/** Menyatukan semua halaman, sesuai urutan file yang diberikan. */
export async function mergePdfs(files: Uint8Array[]): Promise<Uint8Array> {
  const merged = await PDFDocument.create();
  for (const bytes of files) {
    const doc = await loadPdf(bytes);
    for (const page of await merged.copyPages(doc, doc.getPageIndices())) merged.addPage(page);
  }
  return merged.save();
}

/** Mengambil halaman tertentu saja. Nomornya mulai dari 0, urutannya dipertahankan. */
export async function extractPages(bytes: Uint8Array, indices: number[]): Promise<Uint8Array> {
  return (await copySelected(bytes, indices)).save();
}

/** Satu halaman hasil: halaman asli ke berapa (mulai dari 0) dan diputar berapa derajat lagi. */
export interface PagePlan {
  index: number;
  rotate: 0 | 90 | 180 | 270;
}

/** Menyusun ulang halaman. Urutan `plan` = urutan hasil, halaman yang tidak disebut terhapus. */
export async function organizePdf(bytes: Uint8Array, plan: readonly PagePlan[]): Promise<Uint8Array> {
  const result = await copySelected(bytes, plan.map(({ index }) => index));
  result.getPages().forEach((page, i) => {
    // Halaman bisa sudah berputar dari sananya, jadi putarannya dijumlahkan. +360 karena bisa bernilai minus.
    page.setRotation(degrees((((page.getRotation().angle + plan[i].rotate) % 360) + 360) % 360));
  });
  return result.save();
}

async function copySelected(bytes: Uint8Array, indices: number[]): Promise<PDFDocument> {
  const doc = await loadPdf(bytes);
  const count = doc.getPageCount();
  if (indices.length === 0) throw new RangeError('Belum ada halaman yang dipilih');
  if (!indices.every((index) => Number.isInteger(index) && index >= 0 && index < count)) {
    throw new RangeError('Halaman tidak ada di dalam file');
  }
  detachPages(doc, indices);
  const result = await PDFDocument.create();
  for (const page of await result.copyPages(doc, indices)) result.addPage(page);
  return result;
}

/** Isian formulir bisa hilang saat halaman disalin, jadi pengguna perlu diberi tahu. */
export function hasForm(doc: PDFDocument): boolean {
  return (doc.catalog.getAcroForm()?.getAllFields().length ?? 0) > 0;
}

/** Tanda tangan digital tidak berlaku lagi begitu isi filenya berubah. */
export function isSigned(doc: PDFDocument): boolean {
  const flags = doc.catalog.getAcroForm()?.dict.lookup(PDFName.of('SigFlags'));
  return flags instanceof PDFNumber && (flags.asNumber() & 1) === 1;
}
