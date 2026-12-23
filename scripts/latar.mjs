// Membuat latar dan spanduk bergaya Aero: pita cahaya di atas biru langit. Dihitung per titik, tanpa gambar orang lain.
//
//   node scripts/latar.mjs            -> gambar final di src/assets/
//   node scripts/latar.mjs <folder>   -> simpan ke folder lain untuk dilihat dulu
//
// Cukup dijalankan kalau gambarnya mau diubah. Situs memakai gambar jadinya.
import path from 'node:path';
import sharp from 'sharp';

function randomFrom(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TAU = Math.PI * 2;
const clamp = (v) => Math.min(1, Math.max(0, v));
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

/** Warna di antara beberapa titik [posisi, warna]. */
function ramp(stops, t) {
  let i = 1;
  while (i < stops.length - 1 && t > stops[i][0]) i++;
  const [a, from] = stops[i - 1];
  const [b, to] = stops[i];
  const k = smooth(a, b, t);
  return from.map((v, c) => v + (to[c] - v) * k);
}

async function scene({ width: W, height: H, seed, base, glows, veils, bundles, bokeh, file, folder }) {
  const r = randomFrom(seed);
  const px = new Float32Array(W * H * 3);
  // Menambah cahaya tanpa pernah melewati putih.
  const light = (x, y, colour, power) => {
    if (x < 0 || y < 0 || x >= W || y >= H || power <= 0) return;
    const i = (y * W + x) * 3;
    for (let c = 0; c < 3; c++) px[i + c] = 1 - (1 - px[i + c]) * (1 - colour[c] * power);
  };

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const v = y / H;
      const colour = base(u, v);
      const i = (y * W + x) * 3;
      px[i] = colour[0];
      px[i + 1] = colour[1];
      px[i + 2] = colour[2];
      for (const g of glows) {
        const d = Math.hypot((u - g.x) / g.rx, (v - g.y) / g.ry);
        if (d < 1) light(x, y, g.colour, g.power * (1 - smooth(0, 1, d)));
      }
    }
  }

  const height = (curve, u) => curve.y + curve.slope * u + curve.waves.reduce((sum, [amp, freq, phase]) => sum + amp * Math.sin(TAU * (freq * u + phase)), 0);
  const steep = (curve, u) => Math.hypot(1, ((height(curve, u + 0.001) - height(curve, u - 0.001)) / 0.002) * (H / W));

  // Tirai cahaya: satu tepi tajam, lalu memudar lembut ke sisi lainnya.
  for (const veil of veils) {
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const edge = height(veil.curve, u) * H;
      const k = steep(veil.curve, u);
      const along = smooth(veil.from - veil.fade, veil.from + veil.fade, u) * (1 - smooth(veil.to - veil.fade, veil.to + veil.fade, u));
      if (along <= 0) continue;
      const depth = veil.depth * H * k * (0.55 + 0.45 * Math.sin(TAU * (veil.breath * u + veil.shift)));
      const dir = veil.up ? -1 : 1;
      for (let s = -4; s < depth * 3.2; s++) {
        const y = Math.round(edge + dir * s);
        const d = ((y - edge) * dir) / depth;
        const rim = 1 - smooth(-2.2 * k, 1.2 * k, -(y - edge) * dir);
        const body = Math.exp(-2.1 * Math.max(0, d)) * rim;
        const line = Math.exp(-(((y - edge) / (1.6 * k)) ** 2)) * veil.line;
        light(x, y, veil.colour, along * (veil.power * body + line));
      }
    }
  }

  // Berkas garis halus yang memilin di antara dua lengkungan.
  for (const b of bundles) {
    for (let n = 0; n < b.count; n++) {
      const t = n / (b.count - 1);
      const strength = b.power * (0.35 + 0.65 * r());
      for (let x = 0; x < W; x++) {
        const u = x / W;
        const along = smooth(b.from - b.fade, b.from + b.fade, u) * (1 - smooth(b.to - b.fade, b.to + b.fade, u));
        if (along <= 0) continue;
        const at = (uu) => (height(b.a, uu) * (1 - t) + height(b.b, uu) * t) * H;
        const y0 = at(u);
        const k = Math.hypot(1, ((at(u + 0.001) - at(u - 0.001)) / 0.002) / W);
        for (let y = Math.floor(y0 - 3 * k); y <= y0 + 3 * k; y++) {
          light(x, y, b.colour, along * strength * Math.exp(-(((y - y0) / (0.95 * k)) ** 2)));
        }
      }
    }
  }

  // Bulatan cahaya di luar fokus, seperti lampu yang kabur di foto.
  for (let n = 0; n < bokeh.count; n++) {
    const cx = (bokeh.x + (r() - 0.5) * bokeh.spreadX) * W;
    const cy = (bokeh.y + (r() - 0.5) * bokeh.spreadY) * H;
    const radius = (0.012 + 0.045 * r() ** 2) * W;
    const power = bokeh.power * (0.35 + 0.65 * r());
    const soft = 0.05 + 0.25 * r();
    for (let y = Math.floor(cy - radius); y <= cy + radius; y++) {
      for (let x = Math.floor(cx - radius); x <= cx + radius; x++) {
        const d = Math.hypot(x - cx, y - cy) / radius;
        if (d < 1) light(x, y, [1, 1, 1], power * (1 - smooth(1 - soft, 1, d)) * (0.6 + 0.4 * d ** 3));
      }
    }
  }

  // Derau tipis supaya gradasinya mulus, tidak bergaris.
  const out = Buffer.alloc(px.length);
  for (let i = 0; i < px.length; i++) out[i] = Math.round(clamp(px[i] + (r() + r() - 1) / 255) * 255);
  const target = path.join(folder, file);
  const info = await sharp(out, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 88, effort: 6, smartSubsample: true }).toFile(target);
  console.log(`${target}: ${info.width}x${info.height}, ${Math.round(info.size / 1024)} KB`);
}

const white = [1, 1, 1];
const ice = rgb('#d8f6ff');
const aqua = rgb('#7fe6ff');
const lime = rgb('#c6f58a');

const folder = process.argv[2] ?? 'src/assets';
const sky = [
  [0, rgb('#0a5cb4')],
  [0.42, rgb('#1f97dd')],
  [0.76, rgb('#62cbf1')],
  [1, rgb('#b5ecf8')],
];
const deep = [
  [0, rgb('#04315f')],
  [0.42, rgb('#075a94')],
  [0.74, rgb('#0b93b4')],
  [1, rgb('#3fbf9a')],
];

await Promise.all([
  scene({
    width: 1920,
    height: 1080,
    seed: 11,
    base: (u, v) => ramp(sky, clamp(v + 0.1 * (u - 0.5))),
    glows: [
      { x: 0.86, y: 0.7, rx: 0.62, ry: 0.72, colour: ice, power: 0.75 },
      { x: 0.02, y: 0.16, rx: 0.5, ry: 0.5, colour: rgb('#36c4ff'), power: 0.4 },
      { x: 0.1, y: 1.05, rx: 0.5, ry: 0.5, colour: lime, power: 0.7 },
    ],
    veils: [
      { curve: { y: 0.66, slope: -0.42, waves: [[0.13, 0.75, 0.1], [0.03, 1.9, 0.3]] }, from: -0.2, to: 1.2, fade: 0.2, depth: 0.2, breath: 0.8, shift: 0.1, colour: ice, power: 0.5, line: 0.5 },
      { curve: { y: 0.86, slope: -0.5, waves: [[0.15, 0.7, 0.02], [0.02, 2.2, 0.6]] }, from: -0.2, to: 1.1, fade: 0.25, depth: 0.16, breath: 0.6, shift: 0.5, colour: aqua, power: 0.5, line: 0.35 },
      { curve: { y: 0.98, slope: -0.3, waves: [[0.12, 0.8, 0.86]] }, from: -0.2, to: 0.75, fade: 0.25, depth: 0.2, breath: 0.7, shift: 0.2, colour: lime, power: 0.45, line: 0.3 },
      { curve: { y: 0.5, slope: -0.34, waves: [[0.11, 0.8, 0.18]] }, from: 0.35, to: 1.2, fade: 0.25, depth: 0.13, breath: 0.9, shift: 0, colour: white, power: 0.3, line: 0.3, up: true },
    ],
    bundles: [
      { a: { y: 0.52, slope: -0.3, waves: [[0.16, 0.75, 0.12]] }, b: { y: 1.0, slope: -0.62, waves: [[0.13, 0.8, 0.98]] }, count: 34, from: -0.1, to: 1.1, fade: 0.2, colour: white, power: 0.3 },
      { a: { y: 0.74, slope: -0.1, waves: [[0.12, 0.9, 0.8]] }, b: { y: 0.92, slope: -0.62, waves: [[0.1, 0.7, 0.1]] }, count: 22, from: 0.68, to: 1.2, fade: 0.18, colour: ice, power: 0.22 },
    ],
    bokeh: { count: 26, x: 0.78, y: 0.55, spreadX: 0.55, spreadY: 0.8, power: 0.16 },
    file: 'latar.webp',
    folder,
  }),
  scene({
    width: 1200,
    height: 280,
    seed: 5,
    base: (u, v) => ramp(deep, clamp(u + 0.12 * (v - 0.5))),
    glows: [
      { x: 0.93, y: 1.1, rx: 0.4, ry: 1.2, colour: rgb('#d9ff9c'), power: 0.75 },
      { x: 0.68, y: -0.2, rx: 0.36, ry: 0.9, colour: rgb('#5fe9ff'), power: 0.55 },
    ],
    veils: [
      { curve: { y: 1.02, slope: -0.75, waves: [[0.2, 0.8, 0.1]] }, from: 0.68, to: 1.3, fade: 0.14, depth: 0.42, breath: 0.8, shift: 0.1, colour: rgb('#a9f7ff'), power: 0.45, line: 0.5 },
      { curve: { y: 1.3, slope: -0.8, waves: [[0.24, 0.7, 0.05]] }, from: 0.68, to: 1.3, fade: 0.14, depth: 0.3, breath: 0.7, shift: 0.4, colour: lime, power: 0.4, line: 0.35 },
    ],
    bundles: [
      { a: { y: 0.8, slope: -0.4, waves: [[0.24, 0.8, 0.15]] }, b: { y: 1.5, slope: -1.1, waves: [[0.2, 0.8, 0.98]] }, count: 26, from: 0.7, to: 1.3, fade: 0.14, colour: white, power: 0.28 },
    ],
    bokeh: { count: 12, x: 0.85, y: 0.4, spreadX: 0.3, spreadY: 1, power: 0.16 },
    file: 'spanduk.webp',
    folder,
  }),
]);
