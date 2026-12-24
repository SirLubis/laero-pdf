// Menyalakan mode tanpa internet. Dipasang setelah halaman selesai dimuat, supaya kunjungan pertama tidak melambat.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    // Boleh gagal, misalnya di mode penyamaran: situsnya tetap jalan selama ada internet.
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL.replace(/\/$/, '')}/sw.js`).catch(() => {});
  });
}
