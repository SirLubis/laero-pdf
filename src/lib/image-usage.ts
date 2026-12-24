// Mencari seberapa besar tiap gambar tampil di halaman, dengan membaca perintah gambar di dalam PDF.
import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFStream,
  type PDFDocument,
} from '@cantoo/pdf-lib';

/** Posisi dan skala, seperti di PDF: [a b c d e f]. */
type Matrix = readonly number[];
interface Drawing {
  image: PDFRef;
  matrix: Matrix;
}

const START: Matrix = [1, 0, 0, 1, 0, 0];
/** Pengaman untuk file yang sengaja dibuat rumit. */
const MAX_DRAWINGS = 50_000;

const TOKEN = /%[^\r\n]*|\(|<<|>>|<[\da-fA-F\s]*>|[[\]{}<>)]|\/[^\s\0()<>[\]{}/%]*|[^\s\0()<>[\]{}/%]+/g;
/** Akhir gambar sebaris. Isinya acak, jadi setelah EI harus ada tulisan biasa. */
const INLINE_END = /[\s\0]EI(?=[\s\0](?:[\t\n\r\x20-\x7e]{10}|[\t\n\r\x20-\x7e]*$)|$)/g;

function multiply(m: Matrix, n: Matrix): Matrix {
  return [
    m[0] * n[0] + m[1] * n[2],
    m[0] * n[1] + m[1] * n[3],
    m[2] * n[0] + m[3] * n[2],
    m[2] * n[1] + m[3] * n[3],
    m[4] * n[0] + m[5] * n[2] + n[4],
    m[4] * n[1] + m[5] * n[3] + n[5],
  ];
}

/** Melompati tulisan dalam kurung, yang bisa berisi kurung lagi. */
function skipText(content: string, at: number): number {
  for (let depth = 1; at < content.length && depth > 0; at++) {
    const letter = content[at];
    if (letter === '\\') at++;
    else if (letter === '(') depth++;
    else if (letter === ')') depth--;
  }
  return at;
}

/** Memanggil `draw` untuk tiap perintah gambar, dengan posisinya saat itu. */
function readContent(content: string, draw: (name: string, matrix: Matrix) => void): void {
  let matrix = START;
  const saved: Matrix[] = [];
  let numbers: number[] = [];
  let name = '';
  // Dibuat baru tiap kali, karena `draw` bisa membaca isi Form lebih dulu sebelum kembali ke sini.
  const tokens = new RegExp(TOKEN);
  for (let match = tokens.exec(content); match; match = tokens.exec(content)) {
    const token = match[0];
    const value = Number(token);
    if (!Number.isNaN(value)) {
      numbers.push(value);
      continue;
    }
    if (token[0] === '/') {
      name = token.slice(1);
      continue;
    }
    if (token === '(') tokens.lastIndex = skipText(content, tokens.lastIndex);
    else if (token === 'q') saved.push(matrix);
    else if (token === 'Q') matrix = saved.pop() ?? matrix;
    else if (token === 'cm' && numbers.length >= 6) matrix = multiply(numbers.slice(-6), matrix);
    else if (token === 'Do') draw(name, matrix);
    else if (token === 'ID') {
      INLINE_END.lastIndex = tokens.lastIndex;
      if (!INLINE_END.test(content)) return;
      tokens.lastIndex = INLINE_END.lastIndex;
    }
    numbers = [];
  }
}

export function text(stream: PDFStream): string {
  const bytes = stream instanceof PDFRawStream ? decodePDFRawStream(stream).decode() : stream.getContents();
  return new TextDecoder('latin1').decode(bytes);
}

/** Ukuran terbesar tiap gambar dalam poin PDF (72 poin = 1 inci). Gambar yang tidak dipakai di halaman tidak ada di sini. */
export function imageSizes(doc: PDFDocument): Map<PDFRef, { width: number; height: number }> {
  const forms = new Map<PDFStream, Drawing[]>();
  const sizes = new Map<PDFRef, { width: number; height: number }>();
  let readable = true;

  function collect(content: string, resources: PDFDict | undefined): Drawing[] {
    const drawings: Drawing[] = [];
    const objects = resources?.lookupMaybe(PDFName.of('XObject'), PDFDict);
    readContent(content, (name, matrix) => {
      const key = PDFName.of(name);
      const ref = objects?.get(key);
      const object = objects?.lookup(key);
      if (!(object instanceof PDFStream)) return;
      const type = object.dict.lookup(PDFName.of('Subtype'));
      if (type === PDFName.of('Image') && ref instanceof PDFRef) drawings.push({ image: ref, matrix });
      if (type === PDFName.of('Form')) {
        for (const inner of formDrawings(object, resources)) {
          drawings.push({ image: inner.image, matrix: multiply(inner.matrix, matrix) });
        }
      }
      if (drawings.length > MAX_DRAWINGS) throw new RangeError('Isi halaman terlalu rumit');
    });
    return drawings;
  }

  function formDrawings(form: PDFStream, parent: PDFDict | undefined): Drawing[] {
    const known = forms.get(form);
    if (known) return known;
    // Diisi kosong dulu, supaya Form yang memanggil dirinya sendiri tidak berputar terus.
    forms.set(form, []);
    const own = form.dict.lookupMaybe(PDFName.of('Matrix'), PDFArray);
    const matrix = own ? own.asArray().map((_, i) => own.lookup(i, PDFNumber).asNumber()) : START;
    const inside = collect(text(form), form.dict.lookupMaybe(PDFName.of('Resources'), PDFDict) ?? parent);
    const drawings = inside.map((item) => ({ image: item.image, matrix: multiply(item.matrix, matrix) }));
    forms.set(form, drawings);
    return drawings;
  }

  for (const { node } of doc.getPages()) {
    try {
      const contents = node.Contents();
      const parts = contents instanceof PDFArray ? contents.asArray().map((_, i) => contents.lookup(i, PDFStream)) : contents ? [contents] : [];
      const unit = node.lookupMaybe(PDFName.of('UserUnit'), PDFNumber)?.asNumber() ?? 1;
      for (const { image, matrix } of collect(parts.map(text).join('\n'), node.Resources())) {
        const [a, b, c, d] = matrix;
        const before = sizes.get(image);
        sizes.set(image, {
          width: Math.max(before?.width ?? 0, Math.hypot(a, b) * unit),
          height: Math.max(before?.height ?? 0, Math.hypot(c, d) * unit),
        });
      }
    } catch {
      readable = false;
    }
  }
  // Ada halaman yang tidak terbaca, jadi tidak ada ukuran yang bisa dipercaya.
  if (!readable) for (const image of sizes.keys()) sizes.set(image, { width: Infinity, height: Infinity });
  return sizes;
}
