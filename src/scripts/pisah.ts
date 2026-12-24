// Halaman Pisah PDF: pilih halaman dari pratinjau, lalu unduh sebagai PDF baru.
import { extractPages } from '../lib/pdf';
import { find } from './dom';
import { pagePicker } from './pick';
import { onSinglePdf, savePdf } from './single';

const bar = find('aksi');
const summary = find('ringkasan');
const save = find<HTMLButtonElement>('unduh');
const picker = pagePicker(find<HTMLButtonElement>('semua'), () => show());

function show(message?: string) {
  const count = picker.chosen().length;
  summary.textContent =
    message ?? (count === 0 ? 'Klik halaman yang mau diambil.' : `${count} dari ${picker.total()} halaman dipilih.`);
  bar.classList.toggle('ok', message !== undefined);
  save.disabled = count === 0;
}

onSinglePdf({
  reset: picker.reset,
  wrap: picker.wrap,
  ready: () => picker.setAll(false),
});

save.addEventListener('click', async () => {
  const pages = picker.chosen();
  show(await savePdf(save, 'halaman-terpilih.pdf', pages.length, (bytes) => extractPages(bytes, pages)));
});
