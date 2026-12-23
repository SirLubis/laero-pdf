// Menyusun latar, spanduk, dan hiasan kepala situs dari foto asli, lalu menambahkan matahari,
// pantulan danau, dan bola kaca.
//
//   node scripts/latar.mjs <folder foto> [folder hasil] [latar|spanduk|kepala|gelembung]
//
// Daftar foto, asal, dan lisensinya ada di docs/kredit-foto.md.
// Cukup dijalankan kalau gambarnya mau diubah. Situs memakai gambar jadinya di src/assets.
import path from 'node:path';
import sharp from 'sharp';

const [source, folder = 'src/assets', only] = process.argv.slice(2);
const wants = (name) => !only || only === name;
if (!source) throw new Error('Tulis folder fotonya: node scripts/latar.mjs <folder foto>');

// ---------- Alat hitung ----------
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** Menggeser kecerahan, kontras, dan kepekatan warna satu titik (0..1). */
function grade([r, g, b], { gain = 1, gamma = 1, saturation = 1 }) {
  const c = [r, g, b].map((v) => clamp(v * gain) ** gamma);
  const grey = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
  return c.map((v) => clamp(grey + (v - grey) * saturation));
}

// ---------- Kanvas dan foto ----------
const canvas = (w, h, fill = [0, 0, 0]) => {
  const data = new Float32Array(w * h * 3);
  for (let i = 0; i < data.length; i++) data[i] = fill[i % 3];
  return { w, h, data };
};
const get = (img, x, y) => {
  const i = (clamp(Math.round(y), 0, img.h - 1) * img.w + clamp(Math.round(x), 0, img.w - 1)) * 3;
  return [img.data[i], img.data[i + 1], img.data[i + 2]];
};
const set = (img, x, y, c) => {
  const i = (y * img.w + x) * 3;
  for (let n = 0; n < 3; n++) img.data[i + n] = c[n];
};

async function photo(name, prepare = (image) => image) {
  const { data, info } = await prepare(sharp(path.join(source, `${name}.jpg`))).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { w: info.width, h: info.height, data: Float32Array.from(data, (v) => v / 255) };
}

/** Memotong objek dari fotonya: `cut` memberi warna dan kepekatan tiap titik, lalu hasilnya diperkecil. */
async function sprite(img, cut, width, prepare = (image) => image) {
  const out = Buffer.alloc(img.w * img.h * 4);
  for (let y = 0; y < img.h; y++) {
    for (let x = 0; x < img.w; x++) {
      const [c, a] = cut(get(img, x, y), x, y);
      const i = (y * img.w + x) * 4;
      for (let n = 0; n < 3; n++) out[i + n] = Math.round(clamp(c[n]) * 255);
      out[i + 3] = Math.round(clamp(a) * 255);
    }
  }
  const image = prepare(sharp(out, { raw: { width: img.w, height: img.h, channels: 4 } }).resize(width, null, { kernel: 'lanczos3' }));
  const { data, info } = await image.raw().toBuffer({ resolveWithObject: true });
  return { w: info.width, h: info.height, data: Float32Array.from(data, (v) => v / 255) };
}

function place(img, s, left, top, { fade = () => 1, colour = (c) => c } = {}) {
  for (let y = 0; y < s.h; y++) {
    for (let x = 0; x < s.w; x++) {
      const px = x + left;
      const py = y + top;
      if (px < 0 || py < 0 || px >= img.w || py >= img.h) continue;
      const i = (y * s.w + x) * 4;
      const a = s.data[i + 3] * fade(px, py);
      if (a > 0) set(img, px, py, mix3(get(img, px, py), colour([s.data[i], s.data[i + 1], s.data[i + 2]], px, py), a));
    }
  }
}

/** Menambah cahaya tanpa pernah melewati putih. */
function light(img, x, y, colour, power) {
  if (x < 0 || y < 0 || x >= img.w || y >= img.h || power <= 0) return;
  const c = get(img, x, y);
  set(img, x, y, c.map((v, n) => 1 - (1 - v) * (1 - clamp(colour[n] * power))));
}

// ---------- Bahan ----------
const skyPhoto = await photo('langit', (i) => i.extract({ left: 230, top: 0, width: 1690, height: 735 }).resize(1920, null, { kernel: 'lanczos3' }));
function skyAt(x, y) {
  const c = grade(get(skyPhoto, x, y), { gain: 1.12, gamma: 0.93, saturation: 1.22 });
  const depth = 0.4 * (1 - smooth(0, 420, y));
  return [mix(c[0], c[0] * 0.4, depth), mix(c[1], c[1] * 0.76, depth), c[2]];
}

// Gedung kaca. Langit dan awan berubah halus, tepi gedung tajam: jadi langit "dituang" dari atas
// dan berhenti di tepi tajam pertama. Yang tersisa dan tersambung sampai bawah adalah gedung.
const cutTowers = (i) => i.extract({ left: 0, top: 0, width: 2400, height: 1330 });
const towersPhoto = await photo('gedung', cutTowers);
const calm = await photo('gedung', (i) => cutTowers(i).blur(0.8));
function pour(w, h, start, passes) {
  const seen = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let end = 0;
  for (let x = 0; x < w; x++) {
    seen[start * w + x] = 1;
    queue[end++] = start * w + x;
  }
  for (let n = 0; n < end; n++) {
    const p = queue[n];
    const x = p % w;
    for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) {
      if (q < 0 || q >= w * h || seen[q] || !passes(p, q)) continue;
      seen[q] = 1;
      queue[end++] = q;
    }
  }
  return seen;
}
const open = pour(calm.w, calm.h, 0, (p, q) => {
  const d = calm.data;
  const step = Math.abs(d[p * 3] - d[q * 3]) + Math.abs(d[p * 3 + 1] - d[q * 3 + 1]) + Math.abs(d[p * 3 + 2] - d[q * 3 + 2]);
  return step <= 0.051 && d[q * 3 + 2] >= d[q * 3] - 0.024;
});
const solid = pour(calm.w, calm.h, calm.h - 1, (p, q) => !open[q] && q >= 138 * calm.w);
const towers = await sprite(towersPhoto, (c, x, y) => [grade(c, { gain: 1.16, gamma: 0.86, saturation: 1.12 }), solid[y * calm.w + x]], 1075);

// Padang rumput: bagian bawah foto kota, tanpa jalan dan orang.
const cutLawn = (i) => i.extract({ left: 0, top: 1059, width: 2400, height: 541 }).resize(1920, null, { kernel: 'lanczos3' });
const lawn = await photo('kota', cutLawn);
const lawnSoft = await photo('kota', (i) => cutLawn(i).blur(3));

const treePhoto = await photo('pohon', (i) => i.extract({ left: 170, top: 1150, width: 440, height: 300 }));
const tree = await sprite(
  treePhoto,
  (c, x, y) => {
    const luma = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
    return [grade([c[0] * 0.92, c[1] * 1.12, c[2] * 0.72], { gain: 1.75, gamma: 0.8, saturation: 1.35 }), (1 - smooth(0.42, 0.62, luma)) * (1 - smooth(270, 286, y))];
  },
  400,
);

const palmPhoto = await photo('palem');
const cutPalm = (c) => {
  const a = 1 - smooth(0.06, 0.2, c[2] - c[0]);
  return [grade([c[0], c[1] * 1.06, Math.min(c[2], c[1] * 0.75)], { gain: 1.22, gamma: 0.8, saturation: 1.2 }), a];
};
const palmTop = await sprite(palmPhoto, cutPalm, 540, (i) => i.flip());

const fishPhoto = await photo('ikan', (i) => i.extract({ left: 320, top: 20, width: 990, height: 990 }));
const fish = await sprite(
  fishPhoto,
  (c, x, y) => {
    const key = c[0] - 1.1 * Math.max(0, c[2] - c[0]);
    const eye = Math.hypot(x - 857, y - 515) < 40;
    return [grade(c, { gain: 1.2, gamma: 0.85, saturation: 1.12 }), eye ? 1 : smooth(0.13, 0.36, key)];
  },
  420,
);
const fishAt = (s, u, v, flip) => {
  const x = Math.round((flip ? 0.5 - u : u + 0.5) * (s.w - 1));
  const y = Math.round((v + 0.5) * (s.h - 1));
  if (x < 0 || y < 0 || x >= s.w || y >= s.h) return null;
  const i = (y * s.w + x) * 4;
  return [[s.data[i], s.data[i + 1], s.data[i + 2]], s.data[i + 3]];
};

// Foto aslinya terbalik (kutub selatan di atas), jadi diputar.
const earth = await photo('bumi', (i) => i.extract({ left: 276, top: 55, width: 912, height: 912 }).rotate(180).resize(460));

// ---------- Bola kaca ----------
/** Isi bola: ikan yang berenang, atau bumi. Keluarannya warna dan kepekatan di titik (u, v), -1..1. */
const inside = {
  fish: (flip) => (u, v) => fishAt(fish, u / 1.5, (v + 0.03) / 1.5, flip),
  earth: () => (u, v) => {
    const c = get(earth, (u * 0.985 * 0.5 + 0.5) * earth.w, (v * 0.985 * 0.5 + 0.5) * earth.h);
    const cloud = smooth(0.46, 0.82, Math.min(...c));
    const land = smooth(0.02, 0.1, c[0] - c[2]);
    const sea = mix3([0.02, 0.3, 0.78], [0.16, 0.66, 0.98], smooth(0.05, 0.45, c[1]));
    return [mix3(mix3(sea, [0.36, 0.72, 0.2], land), [1, 1, 1], cloud), 1];
  },
};

function orb(img, cx, cy, R, { fill, body = 0, rim = 1 } = {}) {
  const left = Math.max(0, Math.floor(cx - R - 2));
  const top = Math.max(0, Math.floor(cy - R - 2));
  const copy = canvas(Math.min(img.w, Math.ceil(cx + R + 2)) - left, Math.min(img.h, Math.ceil(cy + R + 2)) - top);
  for (let y = 0; y < copy.h; y++) copy.data.set(img.data.subarray(((y + top) * img.w + left) * 3, ((y + top) * img.w + left + copy.w) * 3), y * copy.w * 3);
  const under = (x, y) => get(copy, x - left, y - top);
  for (let y = Math.max(0, Math.floor(cy - R - 1)); y <= Math.min(img.h - 1, cy + R + 1); y++) {
    for (let x = Math.max(0, Math.floor(cx - R - 1)); x <= Math.min(img.w - 1, cx + R + 1); x++) {
      const u = (x - cx) / R;
      const v = (y - cy) / R;
      const d = Math.hypot(u, v);
      const cover = smooth(1 + 0.8 / R, 1 - 0.8 / R, d);
      if (cover <= 0) continue;
      const z = Math.sqrt(Math.max(0, 1 - d * d));
      // Yang di belakang bola terlihat sedikit membesar.
      const bend = 0.86 + 0.14 * z - 0.05 * d ** 6;
      let c = under(cx + u * R * bend, cy + v * R * bend);
      if (body) c = mix3(c, [0.45, 0.82, 1], body * (0.45 + 0.55 * (1 - z)));

      const item = fill?.(u, v);
      if (item) c = mix3(c, item[0].map((k) => k * (0.8 + 0.28 * z - 0.12 * v)), item[1]);

      // Pinggir kaca: gelap tipis, lalu pantulan langit dengan warna pelangi.
      const f = (1 - z) ** 2.1;
      c = mix3(c, [0.02, 0.3, 0.66], 0.3 * rim * smooth(0.8, 0.97, d) * (1 - smooth(0.97, 1, d)));
      const film = 4.6 + 4.4 * (1 - z) + 1.3 * Math.sin(2.6 * v + 1.7 * u);
      const tint = [0, 1, 2].map((n) => 0.66 + 0.34 * Math.cos(film * [1, 1.2, 1.45][n] * 2));
      const side = 0.5 + 0.5 * clamp(0.6 - 0.9 * v + 0.5 * Math.abs(u));
      let glow = tint.map((t) => clamp(0.92 * rim * f * side) * t);

      // Kilap besar melengkung di atas, khas tombol dan bola Aero.
      const capY = (v + 0.5) / 0.43;
      const capX = u / 0.74;
      const cap = smooth(1.04, 0.94, Math.hypot(capX, capY)) * mix(0.82, 0.1, smooth(-0.93, -0.08, v));
      // Cahaya yang tembus dan berkumpul di bawah.
      const pool = 0.55 * smooth(0.55, 0.96, d) * smooth(0.1, 0.95, v) * (1 - smooth(0.965, 1, d));
      const dot = (sx, sy, r) => smooth(r, r * 0.35, Math.hypot(u - sx, v - sy));
      const white = clamp(cap * 0.92 + 0.95 * dot(-0.46, -0.6, 0.1) + 0.7 * dot(-0.27, -0.72, 0.045) + 0.5 * dot(0.55, 0.62, 0.07));
      glow = glow.map((g, n) => 1 - (1 - g) * (1 - white) * (1 - pool * [0.6, 0.95, 1][n]));
      c = c.map((k, n) => 1 - (1 - k) * (1 - glow[n]));
      set(img, x, y, mix3(under(x, y), c, cover));
    }
  }
}

/** Bayangan lembut di rumput dengan titik cahaya di tengahnya, seperti di bawah kelereng. */
function shadow(img, cx, cy, R) {
  for (let y = Math.floor(cy - R * 0.4); y < cy + R * 0.4; y++) {
    for (let x = Math.floor(cx - R * 1.4); x < cx + R * 1.4; x++) {
      if (x < 0 || y < 0 || x >= img.w || y >= img.h) continue;
      const d = Math.hypot((x - cx) / (R * 1.35), (y - cy) / (R * 0.34));
      set(img, x, y, mix3(get(img, x, y), [0.02, 0.2, 0.08], 0.55 * (1 - smooth(0.2, 1, d))));
      light(img, x, y, [0.8, 1, 0.7], 0.4 * (1 - smooth(0, 0.42, d)));
    }
  }
}

/** Kilau bintang bersinar empat. */
function star(img, cx, cy, size, power = 1) {
  for (let y = Math.floor(cy - size); y <= cy + size; y++) {
    for (let x = Math.floor(cx - size); x <= cx + size; x++) {
      const dx = Math.abs(x - cx) / size;
      const dy = Math.abs(y - cy) / size;
      const arm = Math.exp(-dx * 5 - dy * 60) + Math.exp(-dy * 5 - dx * 60);
      light(img, x, y, [1, 1, 1], power * (arm + Math.exp(-Math.hypot(dx, dy) * 14)) * (1 - smooth(0.7, 1, Math.max(dx, dy))));
    }
  }
}

function sun(img, sx, sy, scale = 1) {
  for (let y = 0; y < img.h; y++) {
    for (let x = 0; x < img.w; x++) {
      const dx = x - sx;
      const dy = y - sy;
      const d = Math.hypot(dx, dy) / scale;
      const angle = Math.atan2(dy, dx);
      const rays = 0.5 + 0.5 * Math.cos(angle * 8 + 0.6) * Math.cos(angle * 5 - 0.9);
      light(img, x, y, [1, 0.99, 0.93], Math.exp(-d / 36) * 1.3 + 0.62 * Math.exp(-d / 150) + 0.24 * Math.exp(-d / 480) + 0.36 * rays ** 3 * Math.exp(-d / 260));
    }
  }
}

/** Pantulan lensa: cincin dan bulatan berwarna di garis dari matahari ke tengah gambar. */
function flare(img, sx, sy, tx, ty, list) {
  for (const [t, r, colour, power, ring] of list) {
    const cx = mix(sx, tx, t);
    const cy = mix(sy, ty, t);
    for (let y = Math.floor(cy - r); y <= cy + r; y++) {
      for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        const d = Math.hypot(x - cx, y - cy) / r;
        light(img, x, y, colour, power * (ring ? smooth(0.7, 0.95, d) * smooth(1, 0.96, d) : smooth(1, 0.88, d) * (0.5 + 0.5 * d)));
      }
    }
  }
}

function grass(img, crest, { from = 0, blurFrom = 1e9 } = {}) {
  for (let x = 0; x < img.w; x++) {
    const top = crest(x);
    for (let y = Math.max(0, Math.floor(top - 2)); y < img.h; y++) {
      const depth = y - top;
      const gx = x + from;
      const c = mix3(get(lawn, gx, clamp(depth, 0, lawn.h - 1)), get(lawnSoft, gx, clamp(depth, 0, lawn.h - 1)), smooth(blurFrom, blurFrom + 200, y));
      const g = grade(c, { gain: 1.2, gamma: 0.82, saturation: 1.2 });
      const rim = 0.34 * (1 - smooth(0, 80, depth));
      const lit = [mix(g[0] * 0.88, 0.78, rim), mix(g[1] * 1.05, 0.96, rim), mix(g[2] * 0.9, 0.46, rim)];
      set(img, x, y, mix3(get(img, x, y), lit.map((v) => clamp(v)), smooth(-1.5, 1.5, depth)));
    }
  }
}

function lake(img, line, bottom) {
  const above = { ...img, data: img.data.slice() };
  for (let y = line; y < Math.min(bottom, img.h); y++) {
    const t = (y - line) / (bottom - line);
    const f = 1 / (0.06 + t);
    for (let x = 0; x < img.w; x++) {
      const w = Math.sin(y * 0.5 * f * 0.35 + 2.2 * Math.sin(x * 0.011) + x * 0.004) + 0.6 * Math.sin(y * 0.9 * f * 0.35 - x * 0.021 + 1.3) + 0.4 * Math.sin(x * 0.06 + y * 0.7);
      const c = get(above, x + w * (1.5 + 9 * t), line - (y - line) * 1.5 - 3 + w * (1 + 7 * t));
      const deep = mix3([0.3, 0.78, 0.98], [0.02, 0.44, 0.84], t);
      let r = mix3(grade(c, { gain: 1.02, gamma: 1, saturation: 1.1 }), deep, 0.34 + 0.2 * t);
      const spark = smooth(1.35, 1.95, w) * (0.35 + 0.4 * Math.sin(x * 0.37 + y * 1.7) ** 2);
      r = r.map((v) => 1 - (1 - v) * (1 - spark));
      set(img, x, y, mix3(r, [0.9, 0.98, 1], 0.6 * (1 - smooth(0, 5, y - line))));
    }
  }
}

const far = (c, haze) => mix3(c, [0.55, 0.84, 1], haze);

async function save(image, name, quality) {
  const target = path.join(folder, name);
  const info = await image.webp({ quality, effort: 5, smartSubsample: true }).toFile(target);
  console.log(`${target}: ${info.width}x${info.height}, ${Math.round(info.size / 1024)} KB`);
}
const flat = (img) => sharp(Buffer.from(img.data.map((v) => Math.round(clamp(v) * 255))), { raw: { width: img.w, height: img.h, channels: 3 } });

// ---------- Latar halaman ----------
if (wants('latar')) {
  const W = 1920;
  const H = 1080;
  const page = canvas(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) set(page, x, y, mix3(skyAt(x, y), [0.8, 0.95, 1], 0.6 * smooth(330, 660, y)));
  const CITY = 122;
  const cityColour = (c, x, y) => far(c, 0.1 + 0.3 * smooth(430, 660, y));
  place(page, towers, 845, CITY, { colour: cityColour, fade: (x) => smooth(879, 881, x) });
  place(page, towers, -225, CITY, { colour: cityColour, fade: (x) => 1 - smooth(818, 821, x) });
  sun(page, 1735, 78);
  flare(page, 1735, 78, 960, 560, [
    [0.11, 26, [0.5, 1, 0.8], 0.2],
    [0.2, 54, [0.5, 0.8, 1], 0.17, true],
    [0.2, 15, [1, 0.8, 0.5], 0.28],
    [-0.12, 40, [0.7, 0.9, 1], 0.16],
  ]);
  lake(page, 652, 840);
  const crest = (x) => 812 - 128 * smooth(0.1, 0.62, x / W) - 34 * smooth(0.66, 0.92, x / W) + 6 * Math.sin((x / W) * 11);
  place(page, tree, 1560, Math.round(crest(1765)) - 252);
  grass(page, crest, { blurFrom: 850 });
  place(page, palmTop, -30, -62);
  shadow(page, 1712, 972, 98);
  orb(page, 1712, 878, 98, { fill: inside.earth(), rim: 1.1 });
  orb(page, 158, 838, 124, { fill: inside.fish(false), body: 0.34 });
  orb(page, 1838, 330, 66, { body: 0.16 });
  for (const [x, y, r] of [
    [318, 640, 44], [58, 612, 50], [292, 392, 30], [64, 380, 40], [332, 250, 16], [24, 716, 20], [302, 962, 34], [40, 1010, 26],
    [1606, 560, 38], [1884, 560, 40], [1622, 268, 30], [1716, 410, 20], [1580, 806, 24], [1862, 1000, 44], [1590, 1016, 18], [1892, 188, 16],
    [470, 118, 20], [1240, 96, 16], [900, 52, 12], [760, 560, 34], [1010, 830, 52], [620, 780, 26],
  ]) orb(page, x, y, r, { body: 0.1 });
  star(page, 118, 774, 40, 0.9);
  star(page, 1666, 818, 36, 0.9);
  star(page, 1812, 290, 24, 0.8);
  await save(flat(page), 'latar.webp', 76);
}

// ---------- Spanduk beranda: tulisan di kiri, pemandangan di kanan ----------
if (wants('spanduk')) {
  const BW = 1180;
  const BH = 256;
  const banner = canvas(BW, BH);
  for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) set(banner, x, y, mix3(skyAt(1900 - x, y * 0.55), [0.75, 0.93, 1], 0.5 * smooth(70, 230, y)));
  const smallTowers = await sharp(Buffer.from(towers.data.map((v) => v * 255)), { raw: { width: towers.w, height: towers.h, channels: 4 } }).resize(560).raw().toBuffer({ resolveWithObject: true });
  place(banner, { w: smallTowers.info.width, h: smallTowers.info.height, data: Float32Array.from(smallTowers.data, (v) => v / 255) }, 664, -14, { colour: (c, x, y) => far(c, 0.08 + 0.25 * smooth(120, 230, y)) });
  sun(banner, 1150, 6, 0.5);
  lake(banner, 206, 262);
  grass(banner, (x) => 252 - 26 * smooth(0.55, 1, x / BW), { from: 300 });
  orb(banner, 1066, 118, 74, { fill: inside.fish(true), body: 0.28 });
  orb(banner, 962, 200, 40, { fill: inside.earth(), rim: 1.1 });
  for (const [x, y, r] of [[978, 62, 20], [1150, 212, 22], [850, 70, 15], [884, 30, 9], [1026, 224, 12], [796, 128, 11]]) orb(banner, x, y, r, { body: 0.12 });
  star(banner, 1036, 78, 26, 0.9);
  await save(flat(banner), 'spanduk.webp', 84);
}

// ---------- Gelembung tembus pandang ----------
/** Digambar di atas hitam dan di atas putih; selisihnya menunjukkan bagian yang tembus pandang. */
function clear(w, h, draw) {
  const [onBlack, onWhite] = [[0, 0, 0], [1, 1, 1]].map((fill) => {
    const img = canvas(w, h, fill);
    draw(img);
    return img.data;
  });
  const out = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const through = [0, 1, 2].reduce((sum, n) => sum + onWhite[i * 3 + n] - onBlack[i * 3 + n], 0) / 3;
    const a = clamp(1 - through);
    for (let n = 0; n < 3; n++) out[i * 4 + n] = Math.round(clamp(a > 0.004 ? onBlack[i * 3 + n] / a : 0) * 255);
    out[i * 4 + 3] = Math.round(a * 255);
  }
  return sharp(out, { raw: { width: w, height: h, channels: 4 } });
}

if (wants('kepala')) {
  const list = [[486, 118, 84], [330, 146, 52], [386, 48, 24], [594, 58, 30], [226, 82, 24], [598, 186, 22], [150, 160, 32], [98, 70, 13], [262, 34, 10], [44, 140, 17], [404, 190, 14]];
  const image = clear(640, 224, (img) => {
    for (const [x, y, r] of list) orb(img, x, y, r, { body: 0.14 });
  });
  await save(image, 'kepala.webp', 84);
}

if (wants('gelembung')) await save(clear(160, 160, (img) => orb(img, 80, 80, 78, { body: 0.12 })), 'gelembung.webp', 84);
