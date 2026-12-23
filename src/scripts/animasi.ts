// Tombol "Jeda animasi" di bagian bawah halaman.
// Pilihannya disimpan di browser ini saja supaya berlaku di semua halaman.
const KEY = 'jeda-animasi';
const button = document.querySelector<HTMLButtonElement>('#jeda-animasi');

function show(paused: boolean) {
  document.documentElement.toggleAttribute('data-jeda', paused);
  if (button) button.textContent = paused ? 'Jalankan animasi' : 'Jeda animasi';
}

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === 'ya';
  } catch {
    return false; // Penyimpanan dimatikan di browser: tombol tetap berfungsi, hanya tidak diingat.
  }
}

let paused = read();
show(paused);

if (button) {
  button.hidden = false;
  button.addEventListener('click', () => {
    paused = !paused;
    show(paused);
    try {
      localStorage.setItem(KEY, paused ? 'ya' : 'tidak');
    } catch {
      // Lihat catatan di read().
    }
  });
}
