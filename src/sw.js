// Menyimpan situs di perangkat supaya bisa dibuka tanpa internet. Yang disimpan hanya berkas situs,
// bukan file pengguna. VERSION, PACK, dan FILES diisi oleh scripts/tanpa-internet.mjs saat situs dibangun.
const PREFIX = 'laero-pdf-';
const NAME = PREFIX + VERSION;
/** Kalau internet lambat sekali, salinan di perangkat dipakai setelah sekian milidetik. */
const PATIENCE = 3000;

self.addEventListener('install', (event) => {
  event.waitUntil(save());
});

/** Menyimpan semua berkas. Kalau satu saja gagal, versi ini tidak dipakai dan dicoba lagi lain kali. */
async function save() {
  const cache = await caches.open(NAME);
  // Yang isinya tidak berubah disalin dari simpanan lama, tidak diunduh lagi.
  const missing = [];
  await Promise.all(
    FILES.map(async ([url, integrity]) => {
      const old = await caches.match(url, { ignoreVary: true });
      if (old && (await fingerprint(old.clone())) === integrity) await cache.put(url, old);
      else missing.push([url, integrity]);
    }),
  );
  const packed = ([url]) => url.startsWith(new URL('pdfjs/', self.registration.scope).pathname);
  const single = missing.filter((file) => !packed(file));
  await Promise.all(single.map(async (file) => cache.put(file[0], await download(file))));
  if (missing.some(packed)) await unpack(cache);
}

/** `integrity` membuat browser menolak salinan yang lama atau rusak. */
async function download([url, integrity]) {
  // Yang baru saja diunduh halaman dipakai lagi. Kalau salinan itu ternyata lama, ambil yang baru dari server.
  const response = await fetch(url, { integrity }).catch(() => fetch(url, { integrity, cache: 'reload' }));
  if (!response.ok) throw new Error(`${url} gagal diunduh`);
  return response;
}

async function fingerprint(response) {
  const hash = await crypto.subtle.digest('SHA-256', await response.arrayBuffer());
  return `sha256-${btoa(String.fromCharCode(...new Uint8Array(hash)))}`;
}

/** Berkas PDF.js dikirim dalam satu paket, lihat pack() di scripts/tanpa-internet.mjs. */
async function unpack(cache) {
  const data = new Uint8Array(await (await download(PACK)).arrayBuffer());
  let start = data.indexOf(10) + 1;
  for (const [url, length] of JSON.parse(new TextDecoder().decode(data.subarray(0, start)))) {
    const type = url.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream';
    await cache.put(url, new Response(data.slice(start, start + length), { headers: { 'Content-Type': type } }));
    start += length;
  }
}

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
