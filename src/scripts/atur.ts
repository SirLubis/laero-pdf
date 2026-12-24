// Halaman Atur: urutkan, putar, dan hapus halaman, lalu unduh hasilnya.
import { moveItem } from '../lib/files';
import { organizePdf, type PagePlan } from '../lib/pdf';
import { find } from './dom';
import { grid, onSinglePdf, savePdf } from './single';
import { makeGridSortable } from './sortable';

interface Step {
  /** Nomor halaman di file asli, mulai dari 0. */
  index: number;
  /** Total putaran searah jarum jam. Boleh lebih dari 360, supaya gambarnya tidak berputar balik. */
  turn: number;
}

const template = find<HTMLTemplateElement>('kartu');
const bar = find('aksi');
const summary = find('ringkasan');
const news = find('pengumuman');
const undo = find<HTMLButtonElement>('urungkan');
const restore = find<HTMLButtonElement>('semula');
const save = find<HTMLButtonElement>('unduh');

/** Kartu tiap halaman, sesuai nomor di file asli. */
let cards: HTMLElement[] = [];
let plan: Step[] = [];
/** Susunan sebelumnya, untuk tombol Urungkan. */
let past: Step[][] = [];

const part = (card: HTMLElement, name: string) => card.querySelector<HTMLElement>(`[data-${name}]`)!;
const rotation = (step: Step) => (step.turn % 360) as PagePlan['rotate'];
const original = () => cards.map((_, index): Step => ({ index, turn: 0 }));
const changed = () =>
  plan.length !== cards.length || plan.some((step, i) => step.index !== i || rotation(step) !== 0);

function describe(): string {
  if (plan.length === 0) return 'Semua halaman terhapus. Klik Urungkan untuk mengembalikannya.';
  if (!changed()) return `${plan.length} halaman, belum ada yang diubah.`;
  const removed = cards.length - plan.length;
  const turned = plan.filter((step) => rotation(step) !== 0).length;
  const notes = [removed && `${removed} dihapus`, turned && `${turned} diputar`].filter(Boolean);
  return `Hasilnya ${plan.length} halaman${notes.length ? ` (${notes.join(', ')})` : ''}.`;
}

function show(message?: string) {
  // Kartu yang dipindah di layar kehilangan fokusnya, jadi fokusnya dikembalikan di akhir.
  const focused = document.activeElement as HTMLElement | null;
  const kept = new Set(plan.map((step) => cards[step.index]));
  for (const card of [...grid.children]) if (!kept.has(card as HTMLElement)) card.remove();
  plan.forEach((step, i) => {
    const card = cards[step.index];
    if (grid.children[i] !== card) grid.insertBefore(card, grid.children[i] ?? null);
    part(card, 'page').style.transform = step.turn ? `rotate(${step.turn}deg)` : '';
    part(card, 'nomor').textContent = `Halaman ${i + 1}`;
    part(card, 'asal').textContent = step.index === i ? '' : `tadinya ${step.index + 1}`;
    part(card, 'maju').setAttribute('aria-disabled', String(i === 0));
    part(card, 'mundur').setAttribute('aria-disabled', String(i === plan.length - 1));
    for (const [name, label] of [
      ['maju', 'Majukan'],
      ['mundur', 'Mundurkan'],
      ['putar', 'Putar'],
      ['hapus', 'Hapus'],
    ]) {
      part(card, name).setAttribute('aria-label', `${label} halaman ${i + 1}`);
    }
  });
  if (focused?.isConnected && focused !== document.activeElement) focused.focus({ preventScroll: true });

  summary.textContent = message ?? describe();
  bar.classList.toggle('ok', message !== undefined);
  undo.disabled = past.length === 0;
  restore.disabled = !changed();
  save.disabled = plan.length === 0;
}

function change(next: Step[], text: string) {
  past.push(plan);
  plan = next;
  news.textContent = text;
  show();
}

const place = (index: number) => plan.findIndex((step) => step.index === index);

function move(from: number, to: number) {
  if (to < 0 || to >= plan.length) return;
  change(moveItem(plan, from, to), `Halaman ${from + 1} pindah ke urutan ${to + 1}.`);
}

function rotate(at: number) {
  const next = plan.map((step, i) => (i === at ? { ...step, turn: step.turn + 90 } : step));
  change(next, `Halaman ${at + 1} diputar ${rotation(next[at])} derajat dari aslinya.`);
}

function remove(at: number) {
  change(plan.filter((_, i) => i !== at), `Halaman ${at + 1} dihapus.`);
  const next = plan[Math.min(at, plan.length - 1)];
  (next ? part(cards[next.index], 'hapus') : undo).focus();
}

function card(page: HTMLElement, index: number): HTMLElement {
  const element = (template.content.cloneNode(true) as DocumentFragment).querySelector<HTMLElement>('.cell')!;
  element.prepend(page);
  part(element, 'maju').addEventListener('click', () => move(place(index), place(index) - 1));
  part(element, 'mundur').addEventListener('click', () => move(place(index), place(index) + 1));
  part(element, 'putar').addEventListener('click', () => rotate(place(index)));
  part(element, 'hapus').addEventListener('click', () => remove(place(index)));
  cards.push(element);
  return element;
}

onSinglePdf({
  reset() {
    cards = [];
    past = [];
  },
  wrap: card,
  ready() {
    plan = original();
    show();
  },
});

makeGridSortable(grid, '[data-page]', move);

undo.addEventListener('click', () => {
  plan = past.pop() ?? plan;
  news.textContent = 'Perubahan terakhir diurungkan.';
  show();
});

restore.addEventListener('click', () => change(original(), 'Semua halaman kembali seperti semula.'));

save.addEventListener('click', async () => {
  const steps = plan.map((step): PagePlan => ({ index: step.index, rotate: rotation(step) }));
  show(await savePdf(save, 'diatur.pdf', steps.length, (bytes) => organizePdf(bytes, steps)));
});
