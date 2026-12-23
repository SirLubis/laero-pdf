// Menyusun latar situs dari dua foto asli, lalu menambahkan matahari dan gelembung kaca.
//
//   node scripts/latar.mjs <folder foto> [folder hasil]
//
// Folder foto berisi kota.jpg dan langit.jpg (lebar 2400). Asal dan lisensinya ada di docs/kredit-foto.md.
// Cukup dijalankan kalau latarnya mau diubah. Situs memakai gambar jadinya di src/assets.
import path from 'node:path';
import sharp from 'sharp';

const [source, folder = 'src/assets'] = process.argv.slice(2);
if (!source) throw new Error('Tulis folder fotonya: node scripts/latar.mjs <folder foto>');

const W = 1920;
const H = 1080;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a + (b - a) * t;
const read = async (image) => (await image.removeAlpha().raw().toBuffer({ resolveWithObject: true })).data;

/** Menggeser kecerahan, kontras, dan kepekatan warna satu titik (0..1). */
function grade([r, g, b], { gain = 1, gamma = 1, saturation = 1 }) {
  const c = [r, g, b].map((v) => clamp(v * gain) ** gamma);
  const grey = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
  return c.map((v) => clamp(grey + (v - grey) * saturation));
}

// ---------- Langit: bagian kiri-tengah foto, di atas lereng bukit ----------
const SKY = { left: 230, top: 0, width: 1690, height: 735 };
const skyH = Math.round((SKY.height * W) / SKY.width);
const sky = await read(sharp(path.join(source, 'langit.jpg')).extract(SKY).resize(W, skyH, { kernel: 'lanczos3' }));

// ---------- Kota: cari batas gedung dengan menelusuri tiap kolom dari atas ----------
const cityFull = await read(sharp(path.join(source, 'kota.jpg')));
const CW = 2400;
const CH = 1600;
const at = (x, y) => (y * CW + x) * 3;
const tops = [];
for (let x = 0; x < CW; x++) {
  let mean = null;
  let y = 0;
  for (; y < 900; y++) {
    const i = at(x, y);
    const c = [cityFull[i], cityFull[i + 1], cityFull[i + 2]];
    if (mean && Math.abs(c[0] - mean[0]) + Math.abs(c[1] - mean[1]) + Math.abs(c[2] - mean[2]) > 62) break;
    mean = mean ? mean.map((m, k) => m * 0.85 + c[k] * 0.15) : c;
  }
  tops.push(y);
}
// Kolom yang batasnya melompat sendirian adalah salah baca di awan, bukan gedung: ikuti tetangganya.
const mask = Buffer.alloc(CW * CH);
for (let x = 0; x < CW; x++) {
  const around = tops.slice(Math.max(0, x - 7), x + 8).sort((a, b) => a - b);
  const middle = around[around.length >> 1];
  const y = Math.abs(tops[x] - middle) > 30 ? middle : tops[x];
  for (let yy = y; yy < CH; yy++) mask[yy * CW + x] = 255;
}
const cityScale = W / CW;
const cityH = Math.round(CH * cityScale);
const city = await read(sharp(path.join(source, 'kota.jpg')).resize(W, cityH, { kernel: 'lanczos3' }));
const cityMask = (await sharp(mask, { raw: { width: CW, height: CH, channels: 1 } }).resize(W, cityH).blur(0.6).extractChannel(0).raw().toBuffer({ resolveWithObject: true })).data;

// ---------- Padang rumput: bagian bawah foto kota, tanpa jalan dan orang ----------
const LAWN_FROM = Math.round(0.662 * CH);
const lawnW = W;
const lawnH = Math.round((CH - LAWN_FROM) * cityScale);
const cutLawn = () => sharp(path.join(source, 'kota.jpg')).extract({ left: 0, top: LAWN_FROM, width: CW, height: CH - LAWN_FROM }).resize(lawnW, lawnH, { kernel: 'lanczos3' });
const lawn = await read(cutLawn());
// Rumput paling dekat sedikit kabur, seperti di luar fokus lensa.
const lawnSoft = await read(cutLawn().blur(3));
/** Puncak bukit landai di depan kota. */
const crest = (x) => 664 + 40 * smooth(0.42, 0.95, x / W) + 7 * Math.sin((x / W) * Math.PI * 3 + 0.4);

/** Warna langit di satu titik: lebih pekat di atas. */
function skyAt(x, y) {
  const s = (clamp(y, 0, skyH - 1) * W + x) * 3;
  const c = grade([sky[s] / 255, sky[s + 1] / 255, sky[s + 2] / 255], { gain: 1.12, gamma: 0.93, saturation: 1.2 });
  const depth = 0.34 * (1 - smooth(0, 420, y));
  return [mix(c[0], c[0] * 0.45, depth), mix(c[1], c[1] * 0.78, depth), c[2]];
}

const px = new Float32Array(W * H * 3);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 3;
    // Langit dengan kabut cerah menjelang cakrawala.
    let c = skyAt(x, y);
    const haze = 0.62 * smooth(360, 690, y);
    c = [mix(c[0], 0.8, haze), mix(c[1], 0.94, haze), mix(c[2], 1, haze)];

    // Gedung, dibiruakan tipis karena jauh.
    if (y < cityH) {
      const k = cityMask[y * W + x] / 255;
      if (k > 0) {
        const i = (y * W + x) * 3;
        const g = grade([city[i] / 255, city[i + 1] / 255, city[i + 2] / 255], { gain: 1.1, gamma: 0.92, saturation: 0.85 });
        const far = 0.27;
        const b = [mix(g[0], 0.5, far), mix(g[1], 0.78, far), mix(g[2], 0.98, far)];
        c = c.map((v, n) => mix(v, b[n], k));
      }
    }

    // Rumput di depan.
    const edge = crest(x);
    const near = smooth(edge - 1.5, edge + 1.5, y);
    if (near > 0) {
      const ly = clamp(Math.round(y - edge), 0, lawnH - 1);
      const i = (ly * W + x) * 3;
      const blur = smooth(790, 1000, y);
      const g = grade([0, 1, 2].map((n) => mix(lawn[i + n], lawnSoft[i + n], blur) / 255), { gain: 1.2, gamma: 0.84, saturation: 1.18 });
      const rim = 0.3 * (1 - smooth(0, 90, y - edge));
      const l = [mix(g[0] * 0.9, 0.78, rim), mix(g[1] * 1.04, 0.95, rim), mix(g[2] * 0.95, 0.5, rim)];
      c = c.map((v, n) => mix(v, clamp(l[n]), near));
    }
    px[o] = c[0];
    px[o + 1] = c[1];
    px[o + 2] = c[2];
  }
}

const light = (x, y, colour, power) => {
  if (x < 0 || y < 0 || x >= W || y >= H || power <= 0) return;
  const i = (y * W + x) * 3;
  for (let n = 0; n < 3; n++) px[i + n] = 1 - (1 - px[i + n]) * (1 - colour[n] * power);
};

// ---------- Matahari di kanan atas ----------
const SUN = { x: 1735, y: 70 };
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const dx = x - SUN.x;
    const dy = y - SUN.y;
    const d = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    const rays = 0.5 + 0.5 * Math.cos(angle * 8 + 0.6) * Math.cos(angle * 5 - 0.9);
    const power = Math.exp(-d / 34) + 0.55 * Math.exp(-d / 150) + 0.2 * Math.exp(-d / 460) + 0.22 * rays ** 3 * Math.exp(-d / 210);
    light(x, y, [1, 0.99, 0.93], clamp(power));
  }
}

// ---------- Gelembung: hampir bening, pinggirnya memantulkan langit dan berwarna pelangi tipis ----------
const bubbles = [
  [150, 868, 112], [318, 640, 40], [66, 566, 58], [262, 412, 27], [92, 246, 40], [342, 214, 15], [40, 706, 20],
  [1768, 826, 92], [1622, 606, 34], [1872, 604, 46], [1650, 330, 24], [1846, 372, 60], [1598, 930, 30], [1700, 470, 14],
  [470, 118, 20], [1240, 96, 15], [900, 52, 11],
];
function drawBubbles(img, width, height, list) {
  for (const [cx, cy, R] of list) {
    const under = img.slice();
    for (let y = Math.floor(cy - R - 1); y <= cy + R + 1; y++) {
      for (let x = Math.floor(cx - R - 1); x <= cx + R + 1; x++) {
        if (x < 0 || y < 0 || x >= width || y >= height) continue;
        const u = (x - cx) / R;
        const v = (y - cy) / R;
        const d = Math.hypot(u, v);
        const cover = smooth(1 + 0.8 / R, 1 - 0.8 / R, d);
        if (cover <= 0) continue;
        const z = Math.sqrt(Math.max(0, 1 - d * d));
        const fresnel = (1 - z) ** 2.6;
        // Sedikit pembiasan di dekat pinggir.
        const bend = 1 - 0.07 * d ** 4;
        const bx = clamp(Math.round(cx + u * R * bend), 0, width - 1);
        const by = clamp(Math.round(cy + v * R * bend), 0, height - 1);
        const b = (by * width + bx) * 3;
        // Selaput tipis: tiap warna menguat di sudut yang berbeda.
        const film = 5.2 + 3.2 * (1 - z) + 1.1 * Math.sin(3 * v + 1.4 * u);
        const tint = [0, 1, 2].map((n) => 0.72 + 0.28 * Math.cos(film * [1, 1.22, 1.48][n] * 2.1));
        const envTop = 0.55 + 0.45 * clamp(0.5 - v);
        const spot = (sx, sy, rx, ry, tilt) => {
          const p = (u - sx) * Math.cos(tilt) + (v - sy) * Math.sin(tilt);
          const q = -(u - sx) * Math.sin(tilt) + (v - sy) * Math.cos(tilt);
          return smooth(1, 0.35, Math.hypot(p / rx, q / ry));
        };
        const shine = 0.95 * spot(0.5, -0.56, 0.2, 0.085, 0.82) + 0.45 * spot(-0.52, 0.58, 0.17, 0.05, 0.8);
        const i = (y * width + x) * 3;
        for (let n = 0; n < 3; n++) {
          const base = under[b + n] * (1 - 0.1 * fresnel);
          const reflect = clamp(fresnel * 1.05 * envTop) * tint[n] + 0.035;
          const value = 1 - (1 - base) * (1 - clamp(reflect)) * (1 - clamp(shine));
          img[i + n] = mix(under[i + n], value, cover);
        }
      }
    }
  }
}
drawBubbles(px, W, H, bubbles);

// ---------- Keluaran ----------
const save = async (img, width, height, name, quality) => {
  const out = Buffer.alloc(img.length);
  for (let i = 0; i < img.length; i++) out[i] = Math.round(clamp(img[i]) * 255);
  const target = path.join(folder, name);
  const info = await sharp(out, { raw: { width, height, channels: 3 } }).webp({ quality, effort: 6, smartSubsample: true }).toFile(target);
  console.log(`${target}: ${info.width}x${info.height}, ${Math.round(info.size / 1024)} KB`);
};
await save(px, W, H, 'latar.webp', 74);

// Spanduk beranda: langit dan awan saja, supaya tulisannya tidak terganggu.
const BW = 1180;
const BH = 256;
const banner = new Float32Array(BW * BH * 3);
for (let y = 0; y < BH; y++) for (let x = 0; x < BW; x++) banner.set(skyAt(W - BW + x, 312 + y), (y * BW + x) * 3);
drawBubbles(banner, BW, BH, [[1108, 62, 38], [706, 48, 17], [1010, 206, 24], [812, 214, 11]]);
await save(banner, BW, BH, 'spanduk.webp', 84);
