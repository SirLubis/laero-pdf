// Satu halaman PDF ukuran besar, dengan tanda tangan yang bisa digeser dan diubah ukurannya di atasnya.
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.min.mjs';
import { openDocument } from '../lib/pdfjs';
import { heightOf, type Placement, type Signature } from '../lib/sign';
import { drawPart } from '../lib/thumbnails';

interface Size {
  width: number;
  height: number;
}

interface Item extends Placement {
  element: HTMLElement;
}

/** Lebar terkecil tanda tangan, dibanding lebar halaman. */
const SMALLEST = 0.04;
/** Jarak sekali tekan tombol panah, dalam poin. Dengan Shift lebih jauh. */
const [STEP, LEAP] = [2, 20];

/** Jarak dari tepi layar tempat layarnya mulai bergulir saat menggeser, dalam piksel. */
const EDGE = 48;
/** Tinggi kotak Unduh PDF di bawah layar, yang baru muncul setelah ada tanda tangan. */
const BAR = 100;

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), Math.max(low, high));

/** Batas atas dan bawah layar yang tidak tertutup kepala situs dan kotak Unduh PDF. */
const opening = (): [top: number, bottom: number] => [Math.max(0, document.querySelector('.head')!.getBoundingClientRect().bottom), innerHeight - BAR];

export function pageSheet(paper: HTMLElement, changed: () => void) {
  let sizes: Size[] = [];
  let items: Item[] = [];
  let number = 1;
  let task: PDFDocumentLoadingTask | undefined;
  let doc: PDFDocumentProxy | undefined;
  /** Naik tiap halaman diganti, supaya gambar yang terlambat jadi tidak dipakai. */
  let turn = 0;
  const page = document.createElement('div');
  page.className = 'page';
  paper.replaceChildren(page);

  const size = () => sizes[number - 1];
  /** Poin halaman per piksel layar. */
  const perPixel = () => size().width / paper.clientWidth;

  async function draw() {
    const mine = ++turn;
    if (!doc || paper.clientWidth === 0) return;
    const { width, height } = size();
    const scale = (paper.clientWidth / width) * Math.min(Math.max(devicePixelRatio, 1), 2);
    try {
      const canvas = await drawPart(doc, number, width, { left: 0, top: 0, width, height }, scale);
      if (mine === turn) page.replaceChildren(canvas);
    } catch {
      if (mine === turn) page.textContent = 'Halaman ini tidak bisa ditampilkan';
    }
  }

  function place(item: Item) {
    const { width, height } = size();
    const { style } = item.element;
    style.left = `${(item.x / width) * 100}%`;
    style.top = `${(item.y / height) * 100}%`;
    style.width = `${(item.width / width) * 100}%`;
    style.height = `${(heightOf(item) / height) * 100}%`;
  }

  /** Memindah atau mengubah ukuran, tapi selalu utuh di dalam halaman. */
  function put(item: Item, x: number, y: number, width = item.width) {
    const { width: right, height: bottom } = size();
    const shape = item.signature.width / item.signature.height;
    item.width = clamp(width, right * SMALLEST, Math.min(right, bottom * shape));
    item.x = clamp(x, 0, right - item.width);
    item.y = clamp(y, 0, bottom - heightOf(item));
    place(item);
    changed();
  }

  function choose(item?: Item) {
    for (const { element } of items) element.classList.toggle('on', element === item?.element);
  }

  function remove(item: Item) {
    items = items.filter((other) => other !== item);
    item.element.remove();
    changed();
    paper.focus({ preventScroll: true });
  }

  /** Mengikuti jari atau mouse sampai dilepas. `move` menerima jarak dari titik awal, dalam poin. */
  function follow(handle: HTMLElement, item: Item, move: (start: { x: number; y: number; width: number }, dx: number, dy: number) => void) {
    handle.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      // Tombol hapus dan pegangan ada di dalam tanda tangan, jadi jangan sampai keduanya jalan bersamaan.
      event.stopPropagation();
      event.preventDefault();
      choose(item);
      item.element.focus({ preventScroll: true });
      const start = { x: item.x, y: item.y, width: item.width };
      const scale = perPixel();
      const stop = new AbortController();
      const { signal } = stop;
      // Dihitung dari letak halamannya, supaya tetap pas walau layarnya ikut bergulir.
      const from = event.clientY - paper.getBoundingClientRect().top;
      let last = event;
      const update = () => move(start, (last.clientX - event.clientX) * scale, (last.clientY - paper.getBoundingClientRect().top - from) * scale);
      /** Tanda tangan sering di bawah halaman, jadi layarnya bergulir saat jari mendekati tepi. */
      const roll = () => {
        if (signal.aborted) return;
        requestAnimationFrame(roll);
        const [top, bottom] = opening();
        const over = last.clientY < top + EDGE ? last.clientY - top - EDGE : Math.max(0, last.clientY - bottom + EDGE);
        // Baru bergulir kalau jarinya memang sudah digeser ke sana.
        if (over === 0 || Math.sign(over) !== Math.sign(last.clientY - event.clientY)) return;
        // Berhenti begitu ujung halaman PDF-nya sudah kelihatan.
        const sheet = paper.getBoundingClientRect();
        if (over > 0 ? sheet.bottom <= bottom : sheet.top >= top) return;
        scrollBy({ top: Math.sign(over) * Math.min(14, 2 + Math.abs(over) / 5), behavior: 'instant' });
        update();
      };
      handle.setPointerCapture(event.pointerId);
      handle.addEventListener(
        'pointermove',
        (now) => {
          if (now.pointerId !== event.pointerId) return;
          last = now;
          update();
        },
        { signal },
      );
      const end = (now: PointerEvent) => {
        if (now.pointerId === event.pointerId) stop.abort();
      };
      handle.addEventListener('pointerup', end, { signal });
      handle.addEventListener('pointercancel', end, { signal });
      requestAnimationFrame(roll);
    });
  }

  function build(placement: Placement, picture: string): Item {
    const element = document.createElement('div');
    element.className = 'placed';
    element.tabIndex = 0;
    element.role = 'group';
    element.ariaLabel = 'Tanda tangan. Panah untuk menggeser, tambah dan kurang untuk mengubah ukuran, Delete untuk menghapus.';
    const image = document.createElement('img');
    image.src = picture;
    image.alt = '';
    image.draggable = false;
    const grip = document.createElement('span');
    grip.className = 'grip';
    const cross = document.createElement('button');
    cross.type = 'button';
    cross.className = 'cross';
    cross.ariaLabel = 'Hapus tanda tangan ini';
    element.append(image, grip, cross);

    const item: Item = { ...placement, element };
    follow(element, item, (start, dx, dy) => put(item, start.x + dx, start.y + dy));
    follow(grip, item, (start, dx, dy) => {
      // Ditarik ke kanan atau ke bawah sama-sama membesarkan. Bentuknya tetap.
      const wider = Math.max(dx, (dy * item.signature.width) / item.signature.height);
      const { width: right, height: bottom } = size();
      const room = Math.min(right - start.x, ((bottom - start.y) * item.signature.width) / item.signature.height);
      put(item, start.x, start.y, Math.min(room, start.width + wider));
    });
    cross.addEventListener('pointerdown', (event) => event.stopPropagation());
    cross.addEventListener('click', () => remove(item));
    element.addEventListener('focus', () => choose(item));
    element.addEventListener('keydown', (event) => {
      if (event.target !== element || event.ctrlKey || event.metaKey || event.altKey) return;
      const step = event.shiftKey ? LEAP : STEP;
      const { x, y, width } = item;
      const actions: Record<string, () => void> = {
        ArrowLeft: () => put(item, x - step, y),
        ArrowRight: () => put(item, x + step, y),
        ArrowUp: () => put(item, x, y - step),
        ArrowDown: () => put(item, x, y + step),
        '+': () => put(item, x, y, width * 1.05),
        '=': () => put(item, x, y, width * 1.05),
        '-': () => put(item, x, y, width / 1.05),
        Delete: () => remove(item),
        Backspace: () => remove(item),
      };
      const action = actions[event.key];
      if (!action) return;
      event.preventDefault();
      action();
      element.scrollIntoView({ block: 'nearest' });
    });
    return item;
  }

  /** Tengah bagian halaman yang sedang terlihat di layar, atau kosong kalau hampir tidak terlihat. */
  function middle(): number | undefined {
    const { top, bottom } = paper.getBoundingClientRect();
    const [start, end] = opening();
    const [from, to] = [Math.max(top, start), Math.min(bottom, end)];
    if (to - from < 120) return;
    return ((from + to) / 2 - top) * perPixel();
  }

  paper.addEventListener('pointerdown', () => choose());
  let shown = 0;
  new ResizeObserver(() => {
    if (paper.clientWidth === shown) return;
    shown = paper.clientWidth;
    void draw();
  }).observe(paper);

  return {
    /** Menutup file sebelumnya beserta tanda tangan yang sudah ditaruh. */
    close() {
      turn++;
      void task?.destroy();
      task = doc = undefined;
      items = [];
      page.replaceChildren();
      paper.replaceChildren(page);
    },
    async open(bytes: Uint8Array, pages: Size[]) {
      sizes = pages;
      const mine = openDocument(bytes);
      task = mine;
      this.go(1);
      try {
        const opened = await mine.promise;
        if (task !== mine) return;
        doc = opened;
        await draw();
      } catch {
        if (task === mine) page.textContent = 'Halaman ini tidak bisa ditampilkan';
      }
    },
    go(to: number) {
      number = to;
      page.replaceChildren();
      paper.style.aspectRatio = `${size().width} / ${size().height}`;
      paper.replaceChildren(page, ...items.filter((item) => item.page === to).map(({ element }) => element));
      choose();
      void draw();
    },
    /** Menaruh tanda tangan di tengah bagian halaman yang terlihat. */
    add(signature: Signature, picture: string) {
      const { width, height } = size();
      const shape = signature.width / signature.height;
      const wide = Math.min(width * 0.28, height * 0.12 * shape);
      const item = build({ page: number, x: 0, y: 0, width: wide, signature }, picture);
      const at = middle();
      let [x, y] = [(width - wide) / 2, (at ?? height * 0.75) - heightOf(item) / 2];
      // Digeser sedikit kalau di situ sudah ada tanda tangan, supaya tidak dikira cuma satu.
      while (items.some((other) => other.page === number && Math.hypot(other.x - x, other.y - y) < 4)) {
        x += width * 0.03;
        y += width * 0.03;
        if (y + heightOf(item) > height || x + wide > width) break;
      }
      items.push(item);
      paper.append(item.element);
      put(item, x, y);
      choose(item);
      item.element.focus({ preventScroll: true });
      if (at === undefined) item.element.scrollIntoView({ block: 'center' });
    },
    number: () => number,
    placements: (): Placement[] => items.map(({ page, x, y, width, signature }) => ({ page, x, y, width, signature })),
  };
}
