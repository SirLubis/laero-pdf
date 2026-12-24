// Memutus hubungan halaman yang diambil dengan halaman lain, sebelum disalin ke PDF baru.
// Tanpa ini, halaman yang dibuang ikut tersimpan di file hasil walau tidak tampil, misalnya karena ada tautan ke sana.
import { PDFArray, PDFDict, PDFName, PDFNull, PDFPageLeaf, PDFRef, PDFStream, type PDFDocument, type PDFObject } from '@cantoo/pdf-lib';
import { text } from './image-usage';

const name = PDFName.of;
/** Bagian yang mencakup seluruh dokumen, jadi tidak boleh ikut lewat satu halaman. */
const WHOLE = new Set(['Page', 'Pages', 'Catalog', 'StructTreeRoot', 'StructElem', 'Outlines'].map(name));
/** Daftar yang sering dipakai bersama banyak halaman, dan isinya bisa memuat isi halaman lain. */
const SHARED = ['XObject', 'Pattern', 'Properties'].map(name);
/** Sifat isian formulir yang bisa tersimpan di induknya. */
const INHERITED = ['FT', 'Ff', 'V', 'DV', 'DA', 'Q', 'MaxLen', 'Opt'].map(name);

const NAME = /\/[^\s\0()<>[\]{}/%]+/g;

/** Semua nama yang disebut di dalam perintah gambar. */
const namesIn = (content: string) => (content.match(NAME) ?? []).map((found) => name(found.slice(1)));

/** Gambar yang menjadi topeng tembus pandang. */
function maskOf(state: PDFObject | undefined): PDFObject | undefined {
  const mask = state instanceof PDFDict ? state.lookup(name('SMask')) : undefined;
  return mask instanceof PDFDict ? mask.lookup(name('G')) : undefined;
}

/** Huruf yang bentuknya digambar sendiri di dalam PDF (Type 3), kalau tidak punya daftar sendiri. */
function glyphsOf(font: PDFObject | undefined, always = false): PDFObject[] {
  const glyphs = font instanceof PDFDict && (always || !font.has(name('Resources'))) ? font.lookup(name('CharProcs')) : undefined;
  return glyphs instanceof PDFDict ? glyphs.keys().flatMap((key) => glyphs.lookup(key) ?? []) : [];
}

const isWidget = (dict: PDFDict) => dict.lookup(name('Subtype')) === name('Widget');

/** Mengubah `doc`: halaman di `indices` tidak lagi menunjuk ke halaman, isian, atau gambar milik halaman lain. */
export function detachPages(doc: PDFDocument, indices: readonly number[]): void {
  const all = doc.getPages();
  const pages = [...new Set(indices)].map((index) => all[index]);
  const kept = new Set<PDFObject>(pages.map(({ node }) => node));
  const widgets = new Set<PDFObject>();
  const seen = new Set<PDFObject>();

  for (const { node } of pages) {
    // Alur artikel menyambung dari halaman ke halaman, dan hampir tidak pernah dipakai.
    node.delete(name('B'));
    const annotations = node.lookup(name('Annots'));
    for (let i = 0; annotations instanceof PDFArray && i < annotations.size(); i++) {
      const annotation = annotations.lookup(i);
      if (annotation instanceof PDFDict && isWidget(annotation)) {
        separate(annotation);
        widgets.add(annotation);
      }
    }
  }

  /** Isian formulir dilepas dari induknya, karena induknya memegang isian di halaman lain juga. */
  function separate(widget: PDFDict) {
    const passed = new Set<PDFObject>([widget]);
    let parent = widget.lookup(name('Parent'));
    while (parent instanceof PDFDict && !passed.has(parent)) {
      passed.add(parent);
      for (const key of INHERITED) {
        const value = parent.get(key);
        if (value && !widget.has(key)) widget.set(key, value);
      }
      parent = parent.lookup(name('Parent'));
    }
    widget.delete(name('Parent'));
  }

  /** Milik halaman lain atau milik seluruh dokumen. */
  function foreign(object: PDFObject | undefined): boolean {
    if (!(object instanceof PDFDict) || kept.has(object) || widgets.has(object)) return false;
    if (object instanceof PDFPageLeaf || isWidget(object)) return true;
    const type = object.lookup(name('Type'));
    // Isian formulir punya jenis (FT), atau nama (T) dan bagian-bagian (Kids).
    return (type instanceof PDFName && WHOLE.has(type)) || object.has(name('FT')) || (object.has(name('T')) && object.has(name('Kids')));
  }

  /** Tautan ke halaman yang tidak ikut. Tujuannya dihapus, supaya tidak menunjuk ke tempat kosong. */
  function unlink(dict: PDFDict) {
    const action = dict.lookup(name('A'));
    const lost = (target: PDFObject | undefined) => target instanceof PDFArray && target.size() > 0 && foreign(target.lookup(0));
    if (lost(dict.lookup(name('Dest')))) dict.delete(name('Dest'));
    if (action instanceof PDFDict && lost(action.lookup(name('D')))) dict.delete(name('A'));
  }

  /** Membuang gambar dan pola yang tidak disebut di `content`. Daftarnya disalin dulu, karena bisa dipakai bersama. */
  function prune(owner: PDFDict, resources: PDFDict, content: string) {
    const used = new Set(namesIn(content));
    const entry = (category: string, key: PDFName) => {
      const list = resources.lookup(name(category));
      return list instanceof PDFDict ? list.lookup(key) : undefined;
    };
    // Bagian yang tidak punya daftar sendiri memakai daftar ini juga. Set bertambah sambil dibaca.
    for (const key of used) {
      for (const part of [entry('XObject', key), entry('Pattern', key), maskOf(entry('ExtGState', key)), ...glyphsOf(entry('Font', key))]) {
        if (!(part instanceof PDFStream) || part.dict.has(name('Resources')) || part.dict.lookup(name('Subtype')) === name('Image')) continue;
        for (const inner of namesIn(text(part))) used.add(inner);
      }
    }
    const own = resources.clone();
    for (const category of SHARED) {
      const list = own.lookup(category);
      if (!(list instanceof PDFDict) || list.keys().every((key) => used.has(key))) continue;
      const shorter = list.clone();
      for (const key of list.keys()) if (!used.has(key)) shorter.delete(key);
      own.set(category, shorter);
    }
    owner.set(name('Resources'), own);
  }

  function tryPrune(owner: PDFDict, resources: PDFObject | undefined, read: () => string) {
    if (!(resources instanceof PDFDict) || !SHARED.some((key) => resources.has(key))) return;
    try {
      prune(owner, resources, read());
    } catch {
      // Isinya tidak terbaca, jadi tidak bisa dipastikan mana yang dipakai. Lebih baik lengkap daripada halamannya rusak.
    }
  }

  // Memakai daftar tunggu, bukan fungsi yang memanggil dirinya sendiri, supaya PDF yang rumit tidak membuatnya macet.
  const waiting: PDFObject[] = [];
  function visit(object: PDFObject | undefined) {
    if (!object || seen.has(object)) return;
    seen.add(object);
    waiting.push(object);
  }
  const follow = (value: PDFObject) => (value instanceof PDFRef ? doc.context.lookup(value) : value);

  for (const { node } of pages) {
    tryPrune(node, node.Resources(), () => {
      const contents = node.Contents();
      const parts = contents instanceof PDFArray ? contents.asArray().map((_, i) => contents.lookup(i, PDFStream)) : contents ? [contents] : [];
      return parts.map(text).join('\n');
    });
    visit(node);
  }

  for (let object = waiting.pop(); object; object = waiting.pop()) {
    if (object instanceof PDFArray) {
      for (let i = 0; i < object.size(); i++) {
        const value = follow(object.get(i));
        if (foreign(value)) object.set(i, PDFNull);
        else visit(value);
      }
      continue;
    }
    const dict = object instanceof PDFStream ? object.dict : object;
    if (!(dict instanceof PDFDict)) continue;
    if (object instanceof PDFStream) tryPrune(dict, dict.lookup(name('Resources')), () => text(object));
    else if (dict.has(name('CharProcs'))) {
      const read = () => glyphsOf(dict, true).map((glyph) => (glyph instanceof PDFStream ? text(glyph) : '')).join('\n');
      tryPrune(dict, dict.lookup(name('Resources')), read);
    }
    unlink(dict);
    // Tujuan berdasarkan struktur dokumen (PDF 2.0). Tujuan biasanya, yaitu D, tetap ada.
    if (dict.lookup(name('S')) === name('GoTo')) dict.delete(name('SD'));
    for (const [key, entry] of dict.entries()) {
      // Induk halaman memegang semua halaman. Sifat yang diwarisi disalin sendiri oleh pdf-lib.
      if (key === name('Parent') && kept.has(dict)) continue;
      const value = follow(entry);
      if (foreign(value)) dict.delete(key);
      else visit(value);
    }
  }
}
