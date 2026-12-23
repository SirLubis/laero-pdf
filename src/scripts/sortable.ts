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
