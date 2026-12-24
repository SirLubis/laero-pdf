// Memilih halaman lewat kotak centang di pratinjau, dipakai Pisah PDF dan PDF ke JPG.

export function pagePicker(all: HTMLButtonElement, changed: () => void) {
  let boxes: HTMLInputElement[] = [];
  let last = 0;

  /** Nomor halaman yang dicentang, dihitung dari 0. */
  const chosen = () => boxes.flatMap((box, index) => (box.checked ? [index] : []));

  function show() {
    for (const box of boxes) box.closest('.cell')!.classList.toggle('on', box.checked);
    all.textContent = boxes.every((box) => box.checked) ? 'Batal semua' : 'Pilih semua';
    changed();
  }

  function setAll(value: boolean) {
    for (const box of boxes) box.checked = value;
    show();
  }

  function wrap(page: HTMLElement, index: number): HTMLElement {
    const label = document.createElement('label');
    label.className = 'cell';
    const caption = document.createElement('span');
    caption.className = 'caption';
    const box = document.createElement('input');
    box.type = 'checkbox';
    const word = document.createElement('span');
    word.className = 'word';
    word.textContent = 'Halaman ';
    const text = document.createElement('span');
    text.append(word, String(index + 1));
    caption.append(box, text);
    label.append(page, caption);
    boxes.push(box);
    // Shift + klik memilih semua halaman di antara klik sebelumnya dan klik ini.
    box.addEventListener('click', (event) => {
      if (event.shiftKey) {
        for (let i = Math.min(last, index); i <= Math.max(last, index); i++) boxes[i].checked = box.checked;
      }
      last = index;
      show();
    });
    // Shift + klik juga menyorot tulisan di browser, itu tidak diperlukan di sini.
    label.addEventListener('mousedown', (event) => event.shiftKey && event.preventDefault());
    return label;
  }

  all.addEventListener('click', () => setAll(chosen().length < boxes.length));

  return {
    chosen,
    setAll,
    wrap,
    total: () => boxes.length,
    reset() {
      boxes = [];
      last = 0;
    },
  };
}
