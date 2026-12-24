/**
 * Mengurutkan daftar dengan menyeret gagang tiap baris, dengan tetikus maupun jari.
 * Yang dipindah di layar adalah tetangganya, jadi baris yang sedang dipegang tidak terlepas.
 */
export function makeSortable(list: HTMLElement, grip: string, onDrop: (from: number, to: number) => void): void {
  const middle = (row: Element) => {
    const box = row.getBoundingClientRect();
    return box.top + box.height / 2;
  };

  list.addEventListener('pointerdown', (start) => {
    const row = (start.target as Element).closest(grip)?.closest('li');
    if (!row || start.button !== 0) return;
    start.preventDefault();
    const from = [...list.children].indexOf(row);
    row.classList.add('dragged');

    const move = (event: PointerEvent) => {
      if (event.pointerId !== start.pointerId) return;
      let other = row.previousElementSibling;
      while (other && event.clientY < middle(other)) {
        row.after(other);
        other = row.previousElementSibling;
      }
      other = row.nextElementSibling;
      while (other && event.clientY > middle(other)) {
        row.before(other);
        other = row.nextElementSibling;
      }
      row.scrollIntoView({ block: 'nearest' });
    };
    const end = (event: PointerEvent) => {
      if (event.pointerId !== start.pointerId) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      row.classList.remove('dragged');
      const to = [...list.children].indexOf(row);
      if (to !== from) onDrop(from, to);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  });
}

/**
 * Sama, tapi untuk kartu berjajar yang semuanya sama besar, dan khusus tetikus:
 * di layar sentuh, menyeret kartu dipakai untuk menggulir halaman.
 */
export function makeGridSortable(grid: HTMLElement, grip: string, onDrop: (from: number, to: number) => void): void {
  grid.addEventListener('pointerdown', (start) => {
    const card = [...grid.children].find((child) => child.contains(start.target as Node));
    if (!card || !(start.target as Element).closest(grip)) return;
    if (start.button !== 0 || start.pointerType === 'touch') return;
    start.preventDefault();
    const from = [...grid.children].indexOf(card);
    let { clientX: x, clientY: y } = start;
    let frame = 0;
    card.classList.add('dragged');

    const place = () => {
      // Semua lapisan diperiksa, karena kartu bisa tertutup bilah tombol di bawah layar.
      const under = document.elementsFromPoint(x, y);
      const cards = [...grid.children];
      const to = cards.findIndex((child) => under.includes(child));
      const now = cards.indexOf(card);
      if (to < 0 || to === now) return;
      if (to > now) cards[to].after(card);
      else cards[to].before(card);
    };
    // Dekat tepi atas atau bawah layar, halaman ikut bergulir supaya kartu bisa dibawa jauh.
    const scroll = () => {
      const top = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
      const step = y < top + 50 ? -14 : y > innerHeight - 110 ? 14 : 0;
      if (step) {
        window.scrollBy(0, step);
        place();
      }
      frame = requestAnimationFrame(scroll);
    };
    const move = (event: PointerEvent) => {
      if (event.pointerId !== start.pointerId) return;
      ({ clientX: x, clientY: y } = event);
      if (!frame) frame = requestAnimationFrame(scroll);
      place();
    };
    const end = (event: PointerEvent) => {
      if (event.pointerId !== start.pointerId) return;
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      card.classList.remove('dragged');
      const to = [...grid.children].indexOf(card);
      if (to !== from) onDrop(from, to);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  });
}
