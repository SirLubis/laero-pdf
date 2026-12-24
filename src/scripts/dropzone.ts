/** Menyambungkan DropZone.astro: `take` dipanggil tiap kali ada file yang dipilih atau dijatuhkan. */
export function onFiles(take: (files: File[]) => void): void {
  const zone = document.querySelector<HTMLElement>('#taruh')!;
  const input = zone.querySelector<HTMLInputElement>('input')!;

  const pick = () => {
    take([...(input.files ?? [])]);
    // Dikosongkan supaya file yang sama bisa dipilih lagi.
    input.value = '';
  };
  input.addEventListener('change', pick);
  // Di internet lambat, file bisa sudah dipilih sebelum skrip ini selesai dimuat.
  if (input.files?.length) setTimeout(pick);

  // Seluruh halaman menerima file. Tanpa ini, file yang jatuh di luar kotak akan dibuka oleh browser.
  const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false;
  window.addEventListener('dragover', (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    zone.classList.add('over');
  });
  window.addEventListener('dragleave', (event) => {
    if (!event.relatedTarget) zone.classList.remove('over');
  });
  window.addEventListener('drop', (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    zone.classList.remove('over');
    take([...(event.dataTransfer?.files ?? [])]);
  });
}
