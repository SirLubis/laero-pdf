// Halaman Gabung PDF: daftar file, urutannya, lalu penggabungannya.
import { downloadBytes, fileSize, isPdf, isTooLarge, moveItem } from '../lib/files';
import { hasForm, loadPdf, mergePdfs, PdfError } from '../lib/pdf';
import { onFiles } from './dropzone';
import { makeSortable } from './sortable';

type Problem = PdfError['kind'] | 'bukan-pdf' | 'hilang';

interface Item {
  file: File;
  row: HTMLElement;
  /** Jumlah halaman. Kosong selama filenya masih dibaca atau kalau bermasalah. */
  pages?: number;
  problem?: Problem;
}

const RESULT = 'gabungan.pdf';
const PROBLEMS: Record<Problem, string> = {
  terkunci: 'Dikunci kata sandi, jadi tidak bisa digabung. Simpan dulu salinannya tanpa kata sandi, lalu pilih salinan itu.',
  rusak: 'File ini rusak atau tidak utuh. Coba unduh atau salin ulang file aslinya.',
  'bukan-pdf': 'Ini bukan file PDF.',
  hilang: 'File ini tidak bisa dibaca lagi, mungkin sudah dipindah atau diubah. Hapus dari daftar, lalu pilih ulang.',
};
const FORM = 'Berisi formulir. Isiannya bisa hilang setelah digabung, jadi periksa lagi hasilnya.';

const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const work = find('kerja');
const list = find('daftar');
const template = find<HTMLTemplateElement>('baris');
const large = find('besar');
const summary = find('ringkasan');
const news = find('pengumuman');
const button = find<HTMLButtonElement>('gabungkan');
const done = find('selesai');
const doneText = find('hasil');
const failed = find('gagal');

let items: Item[] = [];
let busy = false;
let result: Uint8Array | undefined;

const part = (row: HTMLElement, name: string) => row.querySelector<HTMLElement>(`[data-${name}]`)!;
const readable = () => items.filter((item) => item.pages !== undefined);

function show() {
  const ready = readable();
  const reading = items.filter((item) => item.pages === undefined && !item.problem).length;
  const skipped = items.filter((item) => item.problem).length;
  const pages = ready.reduce((total, item) => total + item.pages!, 0);

  work.hidden = items.length === 0;
  large.hidden = !isTooLarge(ready.map((item) => item.file.size));
  button.disabled = busy || reading > 0 || ready.length < 2;
  button.textContent = busy ? 'Menggabungkan…' : 'Gabungkan';

  let text = `${ready.length} file, ${pages} halaman siap digabung.`;
  if (reading > 0) text = `Membaca ${reading} file…`;
  else if (ready.length < 2) text = 'Pilih minimal 2 file PDF yang bisa dibaca.';
  if (reading === 0 && skipped > 0) text += ` ${skipped} file bermasalah tidak ikut.`;
  summary.textContent = text;

  items.forEach((item, index) => {
    part(item.row, 'naik').setAttribute('aria-disabled', String(index === 0));
    part(item.row, 'turun').setAttribute('aria-disabled', String(index === items.length - 1));
  });
}

/** Hasil lama tidak berlaku lagi begitu daftarnya berubah. */
function changed() {
  result = undefined;
  done.hidden = true;
  failed.hidden = true;
  show();
}

function report(item: Item, problem: Problem) {
  item.pages = undefined;
  item.problem = problem;
  item.row.classList.add('bad');
  part(item.row, 'info').textContent = fileSize(item.file.size);
  part(item.row, 'catatan').textContent = PROBLEMS[problem];
}

async function read(item: Item) {
  if (!items.includes(item)) return;
  if (!isPdf(item.file)) return report(item, 'bukan-pdf');
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await item.file.arrayBuffer());
  } catch {
    return report(item, 'hilang');
  }
  try {
    const doc = await loadPdf(bytes);
    if (hasForm(doc)) part(item.row, 'catatan').textContent = FORM;
    item.pages = doc.getPageCount();
    part(item.row, 'info').textContent = `${item.pages} halaman, ${fileSize(item.file.size)}`;
  } catch (error) {
    report(item, error instanceof PdfError ? error.kind : 'rusak');
  }
}

function move(from: number, to: number) {
  if (to < 0 || to >= items.length) return;
  items = moveItem(items, from, to);
  // Baris yang dipindah tetap di tempatnya, tetangganya yang bergeser, supaya fokus tombolnya tidak hilang.
  const { row, file } = items[to];
  for (const item of items.slice(0, to)) row.before(item.row);
  for (const item of items.slice(to + 1).reverse()) row.after(item.row);
  news.textContent = `${file.name} sekarang urutan ${to + 1} dari ${items.length}.`;
  changed();
}

function remove(item: Item) {
  const index = items.indexOf(item);
  items = items.filter((other) => other !== item);
  item.row.remove();
  news.textContent = `${item.file.name} dihapus dari daftar.`;
  changed();
  const next = items[Math.min(index, items.length - 1)];
  (next ? part(next.row, 'hapus') : find('pilih-file')).focus();
}

function newItem(file: File): Item {
  const row = (template.content.cloneNode(true) as DocumentFragment).querySelector<HTMLElement>('li')!;
  const item: Item = { file, row };
  part(row, 'nama').textContent = file.name;
  part(row, 'info').textContent = 'Membaca…';
  const actions: [string, string, () => void][] = [
    ['naik', 'Naikkan', () => move(items.indexOf(item), items.indexOf(item) - 1)],
    ['turun', 'Turunkan', () => move(items.indexOf(item), items.indexOf(item) + 1)],
    ['hapus', 'Hapus dari daftar:', () => remove(item)],
  ];
  for (const [name, label, act] of actions) {
    part(row, name).setAttribute('aria-label', `${label} ${file.name}`);
    part(row, name).addEventListener('click', act);
  }
  return item;
}

// Dibaca bergiliran, supaya memori tidak penuh kalau filenya banyak.
let queue = Promise.resolve();
onFiles((files) => {
  if (busy || files.length === 0) return;
  const added = files.map(newItem);
  items.push(...added);
  list.append(...added.map((item) => item.row));
  changed();
  for (const item of added) queue = queue.then(() => read(item)).then(show);
});

makeSortable(list, '[data-gagang]', move);

button.addEventListener('click', async () => {
  busy = true;
  changed();
  work.inert = true;
  // Beri kesempatan layar menampilkan "Menggabungkan…" sebelum pekerjaan beratnya mulai.
  await new Promise((resolve) => setTimeout(resolve, 50));
  try {
    const chosen = readable();
    const pages = chosen.reduce((total, item) => total + item.pages!, 0);
    const parts: Uint8Array[] = [];
    for (const item of chosen) {
      try {
        parts.push(new Uint8Array(await item.file.arrayBuffer()));
      } catch {
        report(item, 'hilang');
      }
    }
    if (parts.length < chosen.length) {
      failed.textContent = 'Belum digabung, karena ada file yang tidak bisa dibaca lagi. Lihat catatannya di daftar.';
      failed.hidden = false;
      return;
    }
    result = await mergePdfs(parts);
    downloadBytes(result, RESULT);
    doneText.textContent = `Selesai. ${RESULT} (${pages} halaman, ${fileSize(result.length)}) sudah jadi dan sedang diunduh.`;
    done.hidden = false;
    done.scrollIntoView({ block: 'nearest' });
  } catch {
    failed.textContent = 'File-file ini gagal digabung. Kalau ukurannya besar, coba gabungkan sebagian dulu.';
    failed.hidden = false;
  } finally {
    busy = false;
    work.inert = false;
    show();
  }
});

find('unduh-lagi').addEventListener('click', () => {
  if (result) downloadBytes(result, RESULT);
});
