// Menyimpan situs di perangkat supaya bisa dibuka tanpa internet. Yang disimpan hanya berkas situs,
// bukan file pengguna. VERSION dan FILES diisi oleh scripts/tanpa-internet.mjs saat situs dibangun.
const PREFIX = 'laero-pdf-';
const NAME = PREFIX + VERSION;
/** Kalau internet lambat sekali, salinan di perangkat dipakai setelah sekian milidetik. */
const PATIENCE = 3000;

self.addEventListener('install', (event) => {
  // `integrity` membuat browser menolak salinan lama atau rusak. Kalau satu saja gagal, dicoba lagi lain kali.
  const requests = FILES.map(([url, integrity]) => new Request(url, { integrity, cache: 'reload' }));
  event.waitUntil(caches.open(NAME).then((cache) => cache.addAll(requests)));
});

// Versi baru baru menggantikan versi lama setelah semua tab situs ini ditutup,
// jadi berkas yang masih dipakai tab lama tidak hilang di tengah pekerjaan.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const old = (await caches.keys()).filter((name) => name.startsWith(PREFIX) && name !== NAME);
      await Promise.all(old.map((name) => caches.delete(name)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(request.mode === 'navigate' ? page(request) : asset(request));
});

/** Gambar, skrip, dan berkas lain: ambil dari perangkat dulu, baru dari internet. */
async function asset(request) {
  return (await caches.match(request, { ignoreVary: true })) ?? fetch(request);
}

/** Halaman: ambil yang terbaru dari internet. Salinan di perangkat dipakai kalau internet mati atau macet. */
async function page(request) {
  const cache = await caches.open(NAME);
  const saved = await cache.match(request, { ignoreSearch: true, ignoreVary: true });
  // 'no-cache' = tanyakan dulu ke server, supaya rilis baru langsung terlihat.
  const online = fetch(request, { cache: 'no-cache' }).then((response) =>
    saved && !response.ok && response.type !== 'opaqueredirect' ? saved : response,
  );
  if (!saved) return online.catch(async () => (await cache.match(self.registration.scope)) ?? Response.error());
  const slow = new Promise((resolve) => setTimeout(resolve, PATIENCE, saved));
  return Promise.race([online.catch(() => saved), slow]);
}
