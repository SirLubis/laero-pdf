// Membuat gambar latar (gunung, awan, danau, rumput) dari rumus, tanpa foto milik orang lain.
//
//   node scripts/latar.mjs                    -> kedua gambar final di src/assets/
//   node scripts/latar.mjs --coba <folder>    -> versi kecil untuk melihat hasil dengan cepat
//   tambahkan --hanya lebar atau --hanya tinggi untuk membuat satu saja
//
// Cukup dijalankan kalau pemandangannya mau diubah. Situs memakai gambar jadinya.
import os from 'node:os';
import path from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const VARIANTS = {
  lebar: {
    width: 1920,
    height: 1080,
    fov: 45,
    pitch: 2.6,
    yaw: 0,
    clouds: [
      { u: -27, v: 14.5, w: 15, h: 6.5 },
      { u: -13, v: 8.5, w: 10, h: 4 },
      { u: 5, v: 17, w: 11, h: 5 },
      { u: 33, v: 13, w: 12, h: 6 },
      { u: 20, v: 7.5, w: 12, h: 4 },
      { u: -36, v: 5, w: 13, h: 4 },
    ],
    sun: { x: 0.8333, y: 0.0602 },
    city: { x: -4, z: 222, scale: 1 },
    dandelions: [
      { x: 0.036, y: 0.63, r: 74 },
      { x: 0.082, y: 0.775, r: 48 },
      { x: 0.966, y: 0.6, r: 86 },
      { x: 0.922, y: 0.765, r: 50 },
    ],
  },
  tinggi: {
    width: 828,
    height: 1792,
    fov: 62,
    // Gunung di kanan, langit di kiri: di situlah tulisan beranda berada.
    pitch: 3.4,
    yaw: 2.4,
    clouds: [
      { u: -7, v: 20.5, w: 13, h: 6 },
      { u: -6, v: 9.5, w: 12, h: 5.5 },
      { u: 15, v: 18, w: 8, h: 4 },
      { u: 8, v: 30, w: 8, h: 3 },
    ],
    sun: { x: 0.9, y: 0.05 },
    city: { x: 46, z: 222, scale: 0.62 },
    dandelions: [
      { x: 0.9, y: 0.8, r: 74 },
      { x: 0.1, y: 0.84, r: 56 },
    ],
  },
};

// ---------- angka acak yang selalu sama ----------
function randomFrom(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LATTICE = new Float32Array(65536);
{
  const r = randomFrom(20261223);
  for (let i = 0; i < LATTICE.length; i++) LATTICE[i] = r();
}

const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

function noise(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  let fx = x - xi;
  let fy = y - yi;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const y0 = (yi & 255) << 8;
  const y1 = ((yi + 1) & 255) << 8;
  const x0 = xi & 255;
  const x1 = (xi + 1) & 255;
  const a = LATTICE[y0 + x0];
  const b = LATTICE[y0 + x1];
  const c = LATTICE[y1 + x0];
  const d = LATTICE[y1 + x1];
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

function fbm(x, y, octaves) {
  let sum = 0;
  let amp = 0.5;
  let total = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise(x, y);
    total += amp;
    amp *= 0.5;
    const nx = 1.6 * x + 1.2 * y;
    y = -1.2 * x + 1.6 * y;
    x = nx;
  }
  return sum / total;
}

function ridged(x, y, octaves) {
  let sum = 0;
  let amp = 0.5;
  let total = 0;
  let prev = 1;
  for (let i = 0; i < octaves; i++) {
    let n = 1 - Math.abs(2 * noise(x, y) - 1);
    n *= n;
    sum += amp * n * prev;
    total += amp;
    prev = mix(0.35, 1, n);
    amp *= 0.5;
    const nx = 1.6 * x + 1.2 * y;
    y = -1.2 * x + 1.6 * y;
    x = nx;
  }
  return sum / total;
}

// ---------- bentuk tanah ----------
const PEAKS = [
  { x: 60, z: 330, h: 84, r: 78 },
  { x: 214, z: 350, h: 86, r: 98 },
  { x: 138, z: 400, h: 78, r: 84 },
  { x: -34, z: 410, h: 48, r: 80 },
  { x: -150, z: 430, h: 54, r: 100 },
  { x: -300, z: 410, h: 74, r: 90 },
  { x: 340, z: 430, h: 88, r: 100 },
];
const HILLS = [
  { x: -95, z: 205, h: 21, rx: 78, rz: 42 },
  { x: 30, z: 240, h: 13, rx: 90, rz: 34 },
  { x: 150, z: 215, h: 19, rx: 70, rz: 40 },
  { x: -74, z: 74, h: 8, rx: 34, rz: 26 },
  { x: 88, z: 70, h: 7, rx: 30, rz: 24 },
  { x: -12, z: 168, h: 5.5, rx: 20, rz: 9 },
];

const forestAt = (x, z) => smooth(0.5, 0.54, fbm(x * 0.06 + 9, z * 0.075, 4));

function height(x, z, octaves) {
  let h = 2.6 + 3.4 * (noise(x * 0.018 + 7, z * 0.018) - 0.4) + 1 * (noise(x * 0.055, z * 0.055) - 0.5);

  const lx = (x - 14) / 118;
  const lz = (z - 122) / 56;
  const lake = lx * lx + lz * lz + (noise(x * 0.028 + 3, z * 0.028 + 9) - 0.5) * 0.7;
  const wet = smooth(1.45, 0.75, lake);
  h = h * (1 - wet) - 3.2 * wet;

  for (const k of HILLS) {
    const dx = (x - k.x) / k.rx;
    const dz = (z - k.z) / k.rz;
    const d = dx * dx + dz * dz;
    if (d < 14) h += k.h * Math.exp(-d) * (0.8 + 0.4 * noise(x * 0.04 + 40, z * 0.04));
  }

  if (z > 225) {
    let best = 0;
    for (const p of PEAKS) {
      const dx = x - p.x;
      const dz = z - p.z;
      const d = Math.sqrt(dx * dx + dz * dz) / p.r;
      const v = p.h * Math.exp(-Math.pow(d, 1.55) * 1.15);
      best = best > v ? best + v * 0.18 : v + best * 0.18;
    }
    const rough = ridged(x * 0.0135 + 5.3, z * 0.0135 + 1.7, octaves);
    h += best * (0.66 + 0.78 * rough) * smooth(225, 275, z);
  }

  if (z > 172 && h > 1.5 && h < 34) {
    // Pucuk pohon membuat hutan tampak bergerombol, bukan rata.
    const tree = forestAt(x, z);
    if (tree > 0) h += tree * smooth(1.5, 5, h) * smooth(34, 24, h) * (1 + 1.5 * noise(x * 0.62, z * 0.62) + 0.7 * noise(x * 1.5, z * 1.5));
  }
  return h;
}

function march(ox, oy, oz, dx, dy, dz, far) {
  let t = 3;
  let last = t;
  for (let i = 0; i < 300 && t < far; i++) {
    const y = oy + dy * t;
    if (dy > 0 && y > 190) return -1;
    const gap = y - height(ox + dx * t, oz + dz * t, 5);
    if (gap < 0.0015 * t) {
      let a = last;
      let b = t;
      for (let k = 0; k < 7; k++) {
        const m = (a + b) / 2;
        if (oy + dy * m - height(ox + dx * m, oz + dz * m, 5) < 0) b = m;
        else a = m;
      }
      return (a + b) / 2;
    }
    last = t;
    t += Math.max(0.1, gap * 0.3) + t * 0.0008;
  }
  return -1;
}

const norm = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l];
};
const LIGHT = norm([0.72, 0.56, -0.34]);

// ---------- langit dan awan ----------
function cloudDensity(u, v, clouds) {
  let env = -1;
  for (const c of clouds) {
    const du = (u - c.u) / c.w;
    const dv = (v - c.v) / (v < c.v ? c.h * 0.42 : c.h);
    const e = 1 - Math.sqrt(du * du + dv * dv);
    if (e > env) env = e;
  }
  if (env < -0.55) return -1;
  const wx = fbm(u * 0.09 + 11, v * 0.09, 3) * 3;
  return env * 1.15 + (fbm(u * 0.2 + wx, v * 0.27 + wx * 0.6, 6) - 0.5) * 1.9 - 0.12;
}

function sky(dx, dy, dz, clouds) {
  const el = (Math.asin(clamp(dy, -1, 1)) * 180) / Math.PI;
  const az = (Math.atan2(dx, dz) * 180) / Math.PI;
  const k = clamp(el / 25);
  let col =
    k < 0.4
      ? mix3([0.87, 0.975, 1], [0.55, 0.855, 0.985], smooth(0, 1, k / 0.4))
      : mix3([0.55, 0.855, 0.985], [0.3, 0.7, 0.96], smooth(0, 1, (k - 0.4) / 0.6));

  // Awan tipis jauh di atas.
  const wisp = smooth(0.54, 0.86, fbm(az * 0.05 + el * 0.05 + 20, el * 0.2 - az * 0.03, 6)) * smooth(4, 12, el);
  col = mix3(col, [1, 1, 1], wisp * 0.5);

  const d = cloudDensity(az, el, clouds);
  if (d > 0) {
    let shade = 0;
    for (let i = 1; i <= 6; i++) shade += Math.max(0, cloudDensity(az + i * 0.62, el + i * 0.78, clouds));
    const lit = Math.exp(-shade * 0.36);
    const body = mix3([0.7, 0.835, 0.95], [1, 1, 1], smooth(0.12, 0.85, lit));
    col = mix3(col, body, smooth(0, 0.42, d) * smooth(-1, 3, el));
  }
  return col;
}

// ---------- warna permukaan ----------
const HAZE = [0.74, 0.915, 1];

function land(px, pz, t) {
  const e = 0.04 + t * 0.0016;
  const oct = t > 200 ? 8 : 5;
  const h = height(px, pz, oct);
  const n = norm([
    height(px - e, pz, oct) - height(px + e, pz, oct),
    2 * e,
    height(px, pz - e, oct) - height(px, pz + e, oct),
  ]);
  const facing = clamp(n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);

  let shadow = 1;
  if (pz > 225) {
    for (let i = 1, s = 3; i < 16; i++, s *= 1.28) {
      const clear = h + LIGHT[1] * s - height(px + LIGHT[0] * s, pz + LIGHT[2] * s, 4);
      shadow = Math.min(shadow, clamp(0.5 + (clear * 7) / s));
      if (shadow <= 0) break;
    }
  }
  const lit = facing * shadow;

  // Rumput: bercak terang dan gelap, makin halus di dekat kamera.
  const patch = fbm(px * 0.05, pz * 0.05, 4);
  const fine = fbm(px * 2.6, pz * 0.8, 5);
  let col = mix3([0.24, 0.6, 0.2], [0.7, 0.88, 0.32], clamp(patch * 1.25 - 0.18 + (fine - 0.5) * 1.1));
  col = mix3(col, [0.83, 0.95, 0.34], smooth(0.55, 0.95, facing) * 0.35);
  let rgb = mix3([col[0] * 0.42, col[1] * 0.58, col[2] * 0.62], col, smooth(0.05, 0.75, lit));

  if (pz > 175) {
    // Hutan di kaki gunung.
    const tuft = noise(px * 0.62, pz * 0.62);
    const forest = forestAt(px, pz) * smooth(2, 4, h) * smooth(38, 27, h);
    rgb = mix3(rgb, mix3([0.08, 0.33, 0.24], [0.4, 0.7, 0.26], tuft * 0.45 + lit * 0.6), forest);

    // Batu dan salju.
    const rock = smooth(20, 40, h + (1 - n[1]) * 26 + (patch - 0.5) * 22) * (1 - forest) * smooth(16, 28, h);
    const grain = fbm(px * 0.16, pz * 0.16 + h * 0.2, 5);
    const stone = mix3([0.27, 0.4, 0.6], [0.74, 0.78, 0.82], clamp(lit * 1.15 + (grain - 0.5) * 0.5));
    rgb = mix3(rgb, stone, rock);
    const line = 44 + (fbm(px * 0.03, pz * 0.03, 4) - 0.5) * 34;
    const snow = smooth(line, line + 9, h) * smooth(0.3, 0.52, n[1] + (grain - 0.5) * 0.35);
    rgb = mix3(rgb, mix3([0.58, 0.76, 0.97], [1, 1, 1], smooth(0.05, 0.6, lit)), snow);
  }
  if (h < 0.55 && pz < 225) rgb = mix3(rgb, [0.86, 0.93, 0.62], smooth(0.55, 0.05, h) * 0.75);

  const haze = 1 - Math.exp(-Math.pow(t / 620, 1.55));
  return mix3(rgb, HAZE, haze);
}

// ---------- kota kaca ----------
// Tiap baris: geser x, geser z, lebar, tinggi, bulat (1) atau kotak (0), warna.
const TOWERS = [
  [-37, 4, 8, 17, 0, 1],
  [-29, -5, 8, 27, 0, 0],
  [-21, 7, 9, 21, 1, 2],
  [-13, -3, 7.5, 39, 0, 1],
  [-4, 9, 10, 29, 0, 0],
  [5, -6, 8, 22, 1, 1],
  [12, 5, 8.5, 35, 0, 2],
  [21, -2, 9, 24, 0, 0],
  [30, 6, 8, 30, 1, 1],
  [38, 0, 8, 16, 0, 2],
  [-24, 19, 9, 35, 0, 2],
  [1, 21, 9, 45, 1, 0],
  [25, 19, 8.5, 39, 0, 1],
];
const TINTS = [
  [0.3, 0.72, 0.95],
  [0.42, 0.88, 0.92],
  [0.38, 0.66, 0.95],
];

function buildCity({ x, z, scale }) {
  return TOWERS.map(([dx, dz, w, h, round, tint]) => {
    const cx = x + dx * scale;
    const cz = z + dz * scale;
    const ground = height(cx, cz, 4);
    return { x: cx, z: cz, half: (w * scale) / 2, base: ground - 4, top: ground + h * scale, round, tint: TINTS[tint], scale };
  });
}

function hitTower(ox, oy, oz, dx, dy, dz, towers) {
  let best = null;
  for (const b of towers) {
    const cx = ox - b.x;
    const cz = oz - b.z;
    let t;
    let n;
    let u;
    if (b.round) {
      const A = dx * dx + dz * dz;
      const B = cx * dx + cz * dz;
      const D = B * B - A * (cx * cx + cz * cz - b.half * b.half);
      if (D < 0) continue;
      t = (-B - Math.sqrt(D)) / A;
      n = [(cx + dx * t) / b.half, 0, (cz + dz * t) / b.half];
      u = Math.atan2(n[0], -n[2]) * b.half;
    } else {
      const x1 = (-b.half * Math.sign(dx || 1) - cx) / (dx || 1e-9);
      const x2 = (b.half * Math.sign(dx || 1) - cx) / (dx || 1e-9);
      const z1 = (-b.half * Math.sign(dz || 1) - cz) / (dz || 1e-9);
      const z2 = (b.half * Math.sign(dz || 1) - cz) / (dz || 1e-9);
      t = Math.max(x1, z1);
      if (t > Math.min(x2, z2)) continue;
      n = x1 > z1 ? [-Math.sign(dx), 0, 0] : [0, 0, -Math.sign(dz)];
      u = x1 > z1 ? cz + dz * t : cx + dx * t;
    }
    if (t <= 0 || (best && t > best.t)) continue;
    const y = oy + dy * t;
    if (y > b.top || y < b.base) continue;
    best = { t, b, n, u, y };
  }
  return best;
}

function glass({ b, n, u, y }, oy, dx, dy, dz, distance) {
  const k = 2 * (dx * n[0] + dz * n[2]);
  const up = dy;
  const side = dx - k * n[0];
  const lit = clamp(n[0] * LIGHT[0] + n[2] * LIGHT[2]);
  // Kaca memantulkan langit dan awan.
  let col = mix3([0.88, 0.98, 1], [0.24, 0.62, 0.93], clamp((y - b.base) / (b.top - b.base)) * 0.55 + clamp(up * 2) * 0.35 + 0.05);
  const cloud = smooth(0.46, 0.66, fbm(u * 0.11 + b.x + side * 2, y * 0.085 + b.z, 4));
  col = mix3(col, [1, 1, 1], cloud * 0.6);
  col = mix3(col, b.tint, 0.36);
  col = mix3([col[0] * 0.62, col[1] * 0.76, col[2] * 0.88], col, clamp(0.35 + lit * 1.1));
  const s = b.scale;
  const floor = ((y / (1.7 * s)) % 1 + 1) % 1;
  const post = ((u / (1.5 * s)) % 1 + 1) % 1;
  if (floor < 0.2) col = mix3(col, [0.93, 0.99, 1], 0.6);
  else if (post < 0.13) col = mix3(col, [0.9, 0.98, 1], 0.4);
  if (y > b.top - 1.1 * s) col = mix3(col, [1, 1, 1], 0.75);
  return mix3(col, HAZE, 1 - Math.exp(-Math.pow(distance / 640, 1.55)));
}

/** Hasil: warna, dan apakah titik itu tanah/air (1) atau langit (0). */
function shadeRay(ox, oy, oz, dx, dy, dz, clouds, towers) {
  const t = march(ox, oy, oz, dx, dy, dz, 640);
  const tower = hitTower(ox, oy, oz, dx, dy, dz, towers);
  if (tower && (t < 0 || tower.t < t)) return [...glass(tower, oy, dx, dy, dz, tower.t), 1];
  const tw = dy < 0 ? -oy / dy : Infinity;
  if (tw < 640 && (t < 0 || tw < t)) {
    const px = ox + dx * tw;
    const pz = oz + dz * tw;
    const depth = -height(px, pz, 3);
    const ripple = 0.045 * smooth(20, 150, tw) + 0.03;
    const nx = (fbm(px * 0.55, pz * 1.7, 4) - 0.5) * ripple;
    const nz = (fbm(px * 0.55 + 31, pz * 1.7, 4) - 0.5) * ripple;
    const r = norm([dx + nx * 2, Math.max(0.004, -dy + nz), dz]);
    const rt = march(px, 0.05, pz, r[0], r[1], r[2], 520);
    const twin = hitTower(px, 0.05, pz, r[0], r[1], r[2], towers);
    const mirror = twin && (rt < 0 || twin.t < rt) ? glass(twin, 0.05, r[0], r[1], r[2], tw + twin.t) : rt > 0 ? land(px + r[0] * rt, pz + r[2] * rt, tw + rt) : sky(r[0], r[1], r[2], clouds);
    const body = mix3([0.45, 0.93, 0.86], [0.03, 0.55, 0.78], smooth(0, 2.4, depth));
    const fresnel = 0.24 + 0.62 * Math.pow(1 - clamp(-dy), 7);
    let col = mix3(body, mirror, fresnel);
    const glint = smooth(0.7, 0.86, noise(px * 1.3, pz * 5.2)) * smooth(0.45, 0.75, noise(px * 0.05 + 4, pz * 0.09));
    col = mix3(col, [1, 1, 1], glint * 0.6);
    col = mix3(col, [1, 1, 1], smooth(0.35, 0, depth) * 0.45);
    return [...mix3(col, HAZE, 1 - Math.exp(-Math.pow(tw / 700, 1.6))), 1];
  }
  if (t < 0) return [...sky(dx, dy, dz, clouds), 0];
  return [...land(ox + dx * t, oz + dz * t, t), 1];
}

function renderRows({ variant, width, height: rows, from, to }) {
  const v = VARIANTS[variant];
  const out = new Uint8Array((to - from) * width * 4);
  const f = Math.tan((v.fov * Math.PI) / 360);
  const aspect = width / rows;
  const cp = Math.cos((v.pitch * Math.PI) / 180);
  const sp = Math.sin((v.pitch * Math.PI) / 180);
  const cy = Math.cos((v.yaw * Math.PI) / 180);
  const sy = Math.sin((v.yaw * Math.PI) / 180);
  const eye = 16.5;
  const towers = buildCity(v.city);
  let i = 0;
  for (let y = from; y < to; y++) {
    for (let x = 0; x < width; x++) {
      const sx = ((x + 0.5) / width - 0.5) * 2 * f * aspect;
      const sv = (0.5 - (y + 0.5) / rows) * 2 * f;
      const d = norm([sx, sv * cp + sp, cp - sv * sp]);
      const c = shadeRay(0, eye, 0, d[0] * cy + d[2] * sy, d[1], -d[0] * sy + d[2] * cy, v.clouds, towers);
      for (let k = 0; k < 4; k++) out[i++] = clamp(c[k]) * 255 + 0.5;
    }
  }
  return out;
}

// ---------- hiasan depan: rumput, bunga, pita cahaya, kilau ----------
function overlay(variant) {
  const { width: W, height: H, sun } = VARIANTS[variant];
  const r = randomFrom(variant === 'lebar' ? 77 : 78);
  const unit = Math.min(W, H) / 1080;
  const between = (a, b) => a + (b - a) * r();
  const n = (x) => x.toFixed(1);
  const sx = sun.x * W;
  const sy = sun.y * H;
  const parts = [];

  // Pita cahaya yang melengkung di langit.
  const ribbon = (y0, y1, y2, thick, op, fill) =>
    `<path d="M${n(-0.05 * W)} ${n(y0 * H)}C${n(0.3 * W)} ${n(y1 * H)} ${n(0.62 * W)} ${n(y1 * H + 0.16 * H)} ${n(1.05 * W)} ${n(y2 * H)}` +
    `C${n(0.62 * W)} ${n(y1 * H + (0.16 + thick) * H)} ${n(0.3 * W)} ${n(y1 * H + thick * 1.5 * H)} ${n(-0.05 * W)} ${n((y0 + thick * 0.5) * H)}Z" fill="url(#${fill})" opacity="${op}"/>`;
  const ribbons =
    `<g filter="url(#lembut)">${ribbon(0.44, 0.1, 0.02, 0.07, 0.55, 'pita')}${ribbon(0.5, 0.16, 0.1, 0.035, 0.6, 'pita-hijau')}${ribbon(0.36, 0.05, -0.06, 0.03, 0.5, 'pita')}</g>`;

  // Matahari dan pantulan lensa.
  parts.push(`<circle cx="${Math.round(sx)}" cy="${Math.round(sy)}" r="${Math.round(620 * unit)}" fill="url(#surya)"/>`);
  const tx = 0.4 * W - sx;
  const ty = 0.78 * H - sy;
  for (const [k, size, id, op] of [
    [0.3, 26, 'lensa-a', 0.5],
    [0.44, 58, 'lensa-b', 0.36],
    [0.62, 20, 'lensa-a', 0.5],
    [0.8, 92, 'lensa-b', 0.26],
  ]) {
    parts.push(`<circle cx="${n(sx + tx * k)}" cy="${n(sy + ty * k)}" r="${n(size * unit)}" fill="url(#${id})" opacity="${op}"/>`);
  }

  // Rumput berlapis, dari jauh ke dekat.
  const layers = [
    { count: 900, base: 0.915, spread: 0.05, len: [26, 52], w: [1.6, 3], fills: ['r1', 'r2'] },
    { count: 950, base: 0.975, spread: 0.05, len: [50, 96], w: [2.4, 4.6], fills: ['r2', 'r3', 'r1'] },
    { count: 620, base: 1.05, spread: 0.04, len: [96, 176], w: [4, 8], fills: ['r3', 'r4', 'r2'] },
  ];
  layers.forEach((layer, li) => {
    const count = Math.round((layer.count * W) / 1920 / Math.max(unit, 0.6));
    const blades = [];
    for (let i = 0; i < count; i++) {
      const x = between(-0.02, 1.02) * W;
      const wave = 0.018 * Math.sin((x / W) * 7 + li * 1.9) + 0.01 * Math.sin((x / W) * 17 + li);
      const y = (layer.base + wave + between(-0.5, 0.5) * layer.spread) * H;
      const len = between(...layer.len) * unit;
      const w = between(...layer.w) * unit;
      const lean = between(-0.55, 0.75) * len;
      const tipX = x + lean;
      const tipY = y - len;
      const mx = x + lean * 0.2;
      const my = y - len * 0.62;
      const fill = layer.fills[Math.floor(r() * layer.fills.length)];
      blades.push({
        y,
        svg: `<path d="M${n(x - w)} ${n(y)}Q${n(mx - w * 0.7)} ${n(my)} ${n(tipX)} ${n(tipY)}Q${n(mx + w * 0.7)} ${n(my)} ${n(x + w)} ${n(y)}Z" fill="url(#${fill})"/>`,
      });
    }
    blades.sort((a, b) => a.y - b.y);
    parts.push(...blades.map((b) => b.svg));

    // Bunga putih kecil di sela rumput.
    const flowers = Math.round(([34, 24, 0][li] * W) / 1920);
    for (let i = 0; i < flowers; i++) {
      const s = [7, 13, 0][li] * unit * between(0.85, 1.2);
      const x = between(0.02, 0.98) * W;
      const y = (layer.base - [0.028, 0.055, 0][li] + between(-0.02, 0.015)) * H;
      const tilt = between(-20, 20);
      const [petal, heart] = [
        ['#fff', '#ffc928'],
        ['#fff', '#ffc928'],
        ['#ff9ad0', '#fff3a8'],
        ['#ffe14d', '#f08c1a'],
        ['#c3a6ff', '#fff3a8'],
      ][Math.floor(r() * 5)];
      let petals = '';
      for (let p = 0; p < 11; p++) {
        petals += `<ellipse cx="0" cy="${n(-s * 0.72)}" rx="${n(s * 0.2)}" ry="${n(s * 0.46)}" transform="rotate(${n((p * 360) / 11)})" fill="${petal}"/>`;
      }
      parts.push(
        `<path d="M${n(x)} ${n(y)}q${n(between(-6, 6) * unit)} ${n(s * 2)} 0 ${n(s * 5)}" stroke="#3f9a24" stroke-width="${n(s * 0.18)}" fill="none"/>` +
          `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(tilt)}) scale(1 .74)">${petals}<circle r="${n(s * 0.34)}" fill="${heart}"/></g>`,
      );
    }
  });

  // Dandelion tinggi di tepi, tempat yang tidak tertutup kartu.
  for (const d of VARIANTS[variant].dandelions) {
    const R = d.r * unit;
    const cx = d.x * W;
    const cy = d.y * H;
    const bend = (d.x < 0.5 ? -1 : 1) * 26 * unit;
    let fluff = '';
    const seeds = 120;
    for (let i = 0; i < seeds; i++) {
      // Titik tersebar rata di permukaan bola, lalu dilihat dari depan.
      const h = 1 - (2 * (i + 0.5)) / seeds;
      const a = i * 2.39996;
      const q = Math.sqrt(1 - h * h);
      const px = q * Math.cos(a);
      const py = h;
      const near = 0.55 + 0.45 * q * Math.sin(a);
      const ex = cx + px * R * 0.82;
      const ey = cy + py * R * 0.82;
      fluff += `<path d="M${n(cx + px * R * 0.14)} ${n(cy + py * R * 0.14)}L${n(ex)} ${n(ey)}" opacity="${(near * 0.6).toFixed(2)}"/>`;
      let tuft = '';
      for (let k = 0; k < 7; k++) {
        const t = (k / 6 - 0.5) * 2.5;
        const c = Math.cos(t);
        const v = Math.sin(t);
        tuft += `M${n(ex)} ${n(ey)}l${n((px * c - py * v) * R * 0.2)} ${n((px * v + py * c) * R * 0.2)}`;
      }
      fluff += `<path d="${tuft}" opacity="${near.toFixed(2)}"/>`;
    }
    parts.push(
      `<path d="M${n(cx)} ${n(cy)}Q${n(cx + bend * 0.2)} ${n((cy + H) / 2)} ${n(cx + bend)} ${n(H + 10)}" stroke="#7fae3f" stroke-width="${n(5 * unit)}" fill="none"/>` +
        `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(R)}" fill="url(#bulu)"/>` +
        `<g stroke="#fff" stroke-width="${n(1.5 * unit)}" stroke-linecap="round" fill="none">${fluff}</g>` +
        `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(R * 0.1)}" fill="#a58a4c"/>`,
    );
  }

  // Titik embun dan bulatan cahaya kabur.
  for (let i = 0; i < Math.round((46 * W) / 1920); i++) {
    const x = r() * W;
    const y = between(0.88, 0.995) * H;
    parts.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(between(2, 5.5) * unit)}" fill="url(#embun)"/>`);
  }
  for (let i = 0; i < Math.round((26 * W) / 1920) + 4; i++) {
    const x = r() * W;
    const y = between(0.7, 1) * H;
    parts.push(
      `<circle cx="${n(x)}" cy="${n(y)}" r="${n(between(10, 44) * unit)}" fill="url(#bokeh)" opacity="${between(0.12, 0.42).toFixed(2)}"/>`,
    );
  }

  const stops = (...list) => list.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('');
  const blade = (id, tip, body, root) =>
    `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops([0, tip], [0.45, body], [1, root])}</linearGradient>`;
  const svg = (body) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>
<filter id="lembut" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="${n(5 * unit)}"/></filter>
<linearGradient id="pita" x1="0" y1="0" x2="1" y2="0">${stops([0, '#fff', 0], [0.35, '#fff', 0.75], [0.75, '#e6fbff', 0.6], [1, '#fff', 0.1])}</linearGradient>
<linearGradient id="pita-hijau" x1="0" y1="0" x2="1" y2="0">${stops([0, '#d9ff9a', 0], [0.4, '#d5ffb0', 0.7], [0.8, '#b8fff0', 0.55], [1, '#fff', 0])}</linearGradient>
<radialGradient id="surya">${stops([0, '#fff', 1], [0.09, '#fff', 0.92], [0.24, '#fffbe2', 0.5], [0.55, '#fffbe2', 0.16], [1, '#fff', 0])}</radialGradient>
<radialGradient id="lensa-a">${stops([0, '#fff', 0.5], [0.8, '#d8fbff', 0.7], [1, '#d8fbff', 0])}</radialGradient>
<radialGradient id="lensa-b">${stops([0, '#eaffc0', 0.25], [0.86, '#c9f7ff', 0.65], [1, '#c9f7ff', 0])}</radialGradient>
<radialGradient id="embun" cx=".35" cy=".3">${stops([0, '#fff', 1], [0.5, '#e9fff0', 0.75], [1, '#bdf0a0', 0.15])}</radialGradient>
<radialGradient id="bulu">${stops([0, '#fff', 0.5], [0.75, '#fff', 0.22], [1, '#fff', 0])}</radialGradient>
<radialGradient id="bokeh">${stops([0, '#fdffe0', 0.7], [0.82, '#f4ffd0', 0.85], [1, '#fff', 0])}</radialGradient>
${blade('r1', '#d6f56a', '#8fd62f', '#4aa51f')}${blade('r2', '#b8ee4c', '#62bd25', '#2f8c1c')}${blade('r3', '#e4fb8c', '#57b51f', '#1f7a1c')}${blade('r4', '#9fe23c', '#3b9e1c', '#14621a')}
</defs>${body}</svg>`);
  return { ribbons: svg(ribbons), front: svg(parts.join('')) };
}

// ---------- pembagian kerja ----------
async function main() {
  const { default: sharp } = await import('sharp');
  const trial = process.argv.indexOf('--coba');
  const draft = trial > -1;
  const folder = draft ? process.argv[trial + 1] : 'src/assets';
  const cores = Math.max(1, os.cpus().length - 1);

  const only = process.argv.indexOf('--hanya');
  for (const variant of only > -1 ? [process.argv[only + 1]] : Object.keys(VARIANTS)) {
    const start = Date.now();
    const { width: W, height: H } = VARIANTS[variant];
    const k = draft ? 0.5 : 1.5; // final digambar 1,5x lebih besar lalu dikecilkan, supaya tepinya halus
    const width = Math.round(W * k);
    const rows = Math.round(H * k);
    const chunk = 12;
    const pixels = Buffer.alloc(width * rows * 4);
    let next = 0;
    await Promise.all(
      Array.from({ length: cores }, () => {
        const worker = new Worker(new URL(import.meta.url), { workerData: { variant, width, height: rows } });
        return new Promise((resolve, reject) => {
          const give = () => {
            if (next >= rows) return worker.terminate().then(resolve);
            const from = next;
            next = Math.min(rows, next + chunk);
            worker.postMessage({ from, to: next });
          };
          worker.on('message', ({ from, data }) => {
            pixels.set(data, from * width * 4);
            give();
          });
          worker.on('error', reject);
          give();
        });
      }),
    );
    const raw = { raw: { width, height: rows, channels: 4 } };
    const ground = await sharp(pixels, raw).resize(W, H).png().toBuffer();
    const solid = Buffer.from(pixels);
    for (let i = 3; i < solid.length; i += 4) solid[i] = 255;
    const base = await sharp(solid, raw).resize(W, H).png().toBuffer();
    const { ribbons, front } = overlay(variant);
    const file = path.join(folder, `latar-${variant}.webp`);
    const info = await sharp(base)
      .composite([{ input: ribbons }, { input: ground }, { input: front }])
      .webp({ quality: 80, effort: 6, smartSubsample: true })
      .toFile(file);
    console.log(`${file}: ${info.width}x${info.height}, ${Math.round(info.size / 1024)} KB, ${((Date.now() - start) / 1000).toFixed(1)} detik`);
  }
}

if (isMainThread) {
  await main();
} else {
  parentPort.on('message', ({ from, to }) => {
    parentPort.postMessage({ from, data: renderRows({ ...workerData, from, to }) });
  });
}
