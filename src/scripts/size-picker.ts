// Penggeser ukuran dan kotak angkanya, yang selalu menunjukkan ukuran yang sama.
import { fileSize, parseSize, sliderPosition, sliderSize, splitSize, type Unit } from '../lib/files';
import { find } from './dom';

const START = 60;

const field = find<HTMLFieldSetElement>('ukuran');
const amount = find<HTMLInputElement>('angka');
const unit = find<HTMLSelectElement>('satuan');
const slider = find<HTMLInputElement>('geser');
const wrong = find('ukuran-salah');

export function sizePicker(changed: () => void) {
  let original = 0;
  /** Kosong kalau yang diketik belum benar. */
  let size: number | undefined;

  function moveSlider(position: number) {
    slider.value = String(position);
    slider.style.setProperty('--at', `${slider.value}%`);
    slider.setAttribute('aria-valuetext', size ? fileSize(size) : '');
  }

  function complain(message: string) {
    wrong.textContent = message;
    amount.setAttribute('aria-invalid', String(message !== ''));
  }

  function slide(position: number) {
    size = sliderSize(position, original);
    const shown = splitSize(size);
    amount.value = shown.text;
    unit.value = shown.unit;
    moveSlider(position);
    complain('');
  }

  function typed() {
    const typedSize = parseSize(amount.value, unit.value as Unit);
    size = typedSize !== undefined && typedSize < original ? typedSize : undefined;
    if (typedSize === undefined) complain('Isi dengan angka, misalnya 500 KB atau 1,5 MB.');
    else if (size === undefined) complain(`File aslinya ${fileSize(original)}, jadi sudah lebih kecil dari itu.`);
    else complain('');
    if (typedSize) moveSlider(sliderPosition(typedSize, original));
    changed();
  }

  slider.addEventListener('input', () => {
    slide(slider.valueAsNumber);
    changed();
  });
  amount.addEventListener('input', typed);
  unit.addEventListener('change', typed);

  return {
    /** Menyiapkan penggeser untuk file berukuran `bytes`. */
    start(bytes: number) {
      original = bytes;
      slide(START);
    },
    get size() {
      return size;
    },
    set disabled(value: boolean) {
      field.disabled = value;
    },
  };
}
