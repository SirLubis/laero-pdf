// Membuat ikon situs sebagai benda 3D mengilap: tiap ikon disusun dari bentuk dasar,
// lalu disorot lampu studio dan dipotret oleh skrip ini. Semua bentuknya buatan sendiri.
//
//   node scripts/ikon.mjs [folder hasil] [nama ikon ...]
//
// Cukup dijalankan kalau ikonnya mau diubah. Situs memakai gambar jadinya di src/assets/ikon.
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const [folder = 'src/assets/ikon', ...only] = process.argv.slice(2);
const SIZE = 192;
const AA = 3;

// ---------- Hitungan ----------
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const norm = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

// ---------- Bentuk datar (x, y) dan bentuk ruang ----------
const box2 = (w, h, r = 0) => (x, y) => {
  const a = Math.abs(x) - w + r;
  const b = Math.abs(y) - h + r;
  return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0)) - r;
};
const circle2 = (r, cx = 0, cy = 0) => (x, y) => Math.hypot(x - cx, y - cy) - r;
const join = (...list) => (...p) => Math.min(...list.map((f) => f(...p)));
const cut = (f, g) => (...p) => Math.max(f(...p), -g(...p));
const poly = (points) => (x, y) => {
  let d = Infinity;
  let s = 1;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[j];
    const ex = bx - ax;
    const ey = by - ay;
    const wx = x - ax;
    const wy = y - ay;
    const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey));
    d = Math.min(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2);
    const c = [y >= ay, y < by, ex * wy > ey * wx];
    if (c.every(Boolean) || !c.some(Boolean)) s = -s;
  }
  return s * Math.sqrt(d);
};
/** Busur tebal dari sudut a ke b (radian, berlawanan jarum jam). */
const arc2 = (R, w, a, b) => {
  const mid = (a + b) / 2;
  const half = (b - a) / 2;
  return (x, y) => {
    const u = x * Math.cos(-mid) - y * Math.sin(-mid);
    const v = Math.abs(x * Math.sin(-mid) + y * Math.cos(-mid));
    if (Math.atan2(v, u) <= half) return Math.abs(Math.hypot(u, v) - R) - w;
    return Math.hypot(u - R * Math.cos(half), v - R * Math.sin(half)) - w;
  };
};
/** Memberi tebal pada bentuk datar, tepinya dibulatkan sebesar r sehingga menggembung seperti gel. */
const puff = (f, h, r) => ([x, y, z]) => {
  const a = f(x, y) + r;
  const b = Math.abs(z) - h;
  return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0)) - r;
};
const ball = (r) => (p) => Math.hypot(p[0], p[1], p[2]) - r;
/** Kerucut terpotong sepanjang sumbu x, dari x=-h (jari-jari r1) ke x=h (jari-jari r2). */
const cone = (h, r1, r2) => ([x, y, z]) => {
  const q = Math.hypot(y, z);
  const k2 = [r2 - r1, 2 * h];
  const ca = [q - Math.min(q, x < 0 ? r1 : r2), Math.abs(x) - h];
  const t = clamp(((r2 - q) * k2[0] + (h - x) * k2[1]) / (k2[0] ** 2 + k2[1] ** 2));
  const cb = [q - r2 + k2[0] * t, x - h + k2[1] * t];
  const s = cb[0] < 0 && ca[1] < 0 ? -1 : 1;
  return s * Math.sqrt(Math.min(ca[0] ** 2 + ca[1] ** 2, cb[0] ** 2 + cb[1] ** 2));
};

// ---------- Benda ----------
/** Benda = bentuk + bahan + letak. `turn` dalam derajat: [x, y, z]. */
function thing(shape, colour, { at = [0, 0, 0], turn = [0, 0, 0], gloss = 1, metal = 0, glow = 0.55, bend = 0, sheen } = {}) {
  const [a, b, c] = turn.map((v) => (-v * Math.PI) / 180);
  const [ca, sa, cb, sb, cc, sc] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(c), Math.sin(c)];
  const local = (p) => {
    let x = p[0] - at[0];
    let y = p[1] - at[1];
    let z = p[2] - at[2];
    [y, z] = [y * ca - z * sa, y * sa + z * ca];
    [x, z] = [x * cb + z * sb, -x * sb + z * cb];
    [x, y] = [x * cc - y * sc, x * sc + y * cc];
    return [x, y, z - bend * (x * x + 0.6 * x * y)];
  };
  // Bola pembungkus: titik yang jauh dari benda ini tidak perlu dihitung teliti.
  let reach = 0;
  for (let i = 0; i < 14 ** 3; i++) {
    const p = [i % 14, Math.floor(i / 14) % 14, Math.floor(i / 196)].map((v) => (v / 13 - 0.5) * 3.6);
    if (shape([p[0], p[1], p[2] - bend * (p[0] * p[0] + 0.6 * p[0] * p[1])]) < 0.2) reach = Math.max(reach, Math.hypot(...p));
  }
  return {
    d: (p) => shape(local(p)),
    far: (p) => Math.hypot(p[0] - at[0], p[1] - at[1], p[2] - at[2]) - reach - 0.1,
    colour: typeof colour === 'function' ? (p) => colour(local(p)) : () => colour,
    sheen: sheen ? (p) => sheen(local(p)) : () => 0,
    gloss,
    metal,
    glow,
  };
}

/** Kilap khas gel: separuh atas muka benda lebih terang, berhenti tajam di garis melengkung setinggi `line`. */
const gel = (line, top, power = 0.5) => ([x, y]) => {
  const edge = line - 0.1 * x * x + 0.06 * x;
  return smooth(edge - 0.012, edge + 0.012, y) * mix(power * 0.42, power, clamp((y - edge) / (top - edge)));
};

/** Gambar datar yang ditempel di muka benda. w dan h = setengah ukuran benda. */
async function skin(svg, w, h) {
  const { data, info } = await sharp(Buffer.from(svg)).resize(360).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return ([x, y]) => {
    const u = clamp(x / w / 2 + 0.5) * (info.width - 1);
    const v = clamp(0.5 - y / h / 2) * (info.height - 1);
    const i = (Math.round(v) * info.width + Math.round(u)) * 3;
    return [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255];
  };
}

// ---------- Lampu studio ----------
const KEY = norm([-0.45, 0.85, 0.62]);
/** Yang dipantulkan benda: kotak lampu putih di atas dengan tepi tajam, langit biru, dan lantai terang. */
function studio(d) {
  const sky = mix3([0.5, 0.74, 0.95], [0.86, 0.95, 1], smooth(0, 0.9, d[1]));
  const floor = mix3([0.24, 0.42, 0.6], [0.62, 0.84, 0.98], smooth(0, -0.9, d[1]));
  let c = mix3(floor, sky, smooth(-0.03, 0.03, d[1]));
  const lamp = smooth(0.4, 0.45, d[1] + 0.12 * d[0]) * smooth(-0.55, -0.35, d[2]);
  c = mix3(c, [1.25, 1.27, 1.3], lamp);
  const side = smooth(0.8, 0.88, d[0]) * smooth(-0.5, 0.3, d[1]);
  return mix3(c, [1.1, 1.15, 1.2], side * 0.7);
}

const EYE = [0.25, 1.35, 7.2];
const VIEW = (() => {
  const f = norm([-EYE[0], -EYE[1] + 0.02, -EYE[2]]);
  const r = norm([-f[2], 0, f[0]]);
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  return { f, r, u };
})();
const FLOOR = -1.22;

function render(things) {
  const near = (p) => {
    let d = Infinity;
    let hit = null;
    for (const t of things) {
      if (t.far(p) > d) continue;
      const v = t.d(p);
      if (v < d) [d, hit] = [v, t];
    }
    return [d, hit];
  };
  const dist = (p) => {
    let d = Infinity;
    for (const t of things) if (t.far(p) < d) d = Math.min(d, t.d(p));
    return d;
  };
  const along = (o, d, t) => [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
  function march(o, d, from, to) {
    let t = from;
    for (let i = 0; i < 90 && t < to; i++) {
      const [s, hit] = near(along(o, d, t));
      if (s < 0.0012) return [t, hit];
      t += s * 0.82;
    }
    return null;
  }
  function shade(o, l) {
    let k = 1;
    for (let i = 0, t = 0.04; i < 18 && t < 2.6; i++) {
      const s = dist(along(o, l, t));
      if (s < 0.001) return 0;
      k = Math.min(k, (7 * s) / t);
      t += clamp(s, 0.04, 0.3);
    }
    return clamp(k);
  }
  function light(p, hit, v, depth) {
    const e = 0.0015;
    const n = norm([0, 1, 2].map((i) => {
      const a = [...p];
      const b = [...p];
      a[i] += e;
      b[i] -= e;
      return hit.d(a) - hit.d(b);
    }));
    const base = hit.colour(p);
    const off = along(p, n, 0.01);
    const facing = clamp(-dot(n, v));
    const open = clamp(0.35 + dist(along(p, n, 0.16)) * 4.1);
    const key = clamp(dot(n, KEY)) * (depth ? 1 : mix(0.4, 1, shade(off, KEY)));
    const amount = 0.66 + 0.18 * n[1] + 0.6 * key;
    let c = base.map((k) => k * amount * mix(0.7, 1, open));
    // Tepi sedikit lebih gelap, bagian bawah menyala seolah cahaya menembus gel.
    c = c.map((k) => k * (1 - 0.32 * (1 - facing) ** 2));
    const under = hit.glow * smooth(0.15, -0.95, n[1]) * open;
    c = c.map((k, i) => k + under * (0.25 + base[i]) * 0.75);

    const r = v.map((k, i) => k - 2 * dot(v, n) * n[i]);
    const f = clamp((0.09 + 0.8 * (1 - facing) ** 4) * hit.gloss + hit.metal * 0.62);
    let mirror = studio(r);
    if (!depth && f > 0.05) {
      const again = march(off, r, 0.03, 3);
      if (again) mirror = light(along(off, r, again[0]), again[1], r, 1);
    }
    const tint = hit.metal ? mix3([1, 1, 1], base, 0.55) : [1, 1, 1];
    // Kotak lampu dibuat lebih kuat dari pantulan biasa: kilap patah khas ikon lama.
    const lamp = clamp((mirror[0] - 1) * 4) * 0.5 * hit.gloss * open;
    c = c.map((k, i) => mix(k, mirror[i] * tint[i], f));
    const face = depth ? 0 : hit.sheen(p) * smooth(0.55, 0.85, facing);
    c = c.map((k) => 1 - (1 - clamp(k)) * (1 - lamp) * (1 - face));
    const spark = clamp(dot(r, KEY)) ** 160 * hit.gloss;
    return c.map((k) => clamp(k + spark));
  }

  const N = SIZE * AA;
  const out = Buffer.alloc(SIZE * SIZE * 4);
  for (let py = 0; py < SIZE; py++) {
    for (let px = 0; px < SIZE; px++) {
      const sum = [0, 0, 0, 0];
      for (let s = 0; s < AA * AA; s++) {
        const x = ((px * AA + (s % AA) + 0.5) / N) * 2 - 1;
        const y = 1 - ((py * AA + Math.floor(s / AA) + 0.5) / N) * 2;
        const k = 0.204;
        const d = norm([0, 1, 2].map((i) => VIEW.f[i] + VIEW.r[i] * x * k + VIEW.u[i] * y * k));
        const hit = march(EYE, d, 5, 10);
        if (hit) {
          const c = light(along(EYE, d, hit[0]), hit[1], d, 0);
          for (let i = 0; i < 3; i++) sum[i] += c[i];
          sum[3] += 1;
        } else if (d[1] < 0) {
          const p = along(EYE, d, (FLOOR - EYE[1]) / d[1]);
          const a = 0.62 * (1 - smooth(0, 0.62, dist([p[0], p[1], p[2]]))) ** 1.6 * smooth(1.8, 1.1, Math.hypot(p[0], p[2] * 0.8));
          sum[1] += 0.1 * a;
          sum[2] += 0.22 * a;
          sum[3] += a;
        }
      }
      const i = (py * SIZE + px) * 4;
      const a = sum[3] / (AA * AA);
      for (let n = 0; n < 3; n++) out[i + n] = Math.round(clamp(sum[3] ? sum[n] / sum[3] : 0) * 255);
      out[i + 3] = Math.round(a * 255);
    }
  }
  return out;
}

// ---------- Bahan dan potongan yang dipakai berulang ----------
const GREEN = hex('#37b30b');
const BLUE = hex('#0a7be6');
const RED = hex('#e81c0e');
const ORANGE = hex('#ff8c00');
const STEEL = hex('#b9c6d2');
const WHITE = [0.97, 0.98, 1];

const text = (rows) =>
  rows.map(([y, w, c = '#8ea6bd', h = 9]) => `<rect x="34" y="${y}" width="${w}" height="${h}" rx="3" fill="${c}"/>`).join('');
const page = (inside) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"><defs><linearGradient id="k" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#dce9f5"/></linearGradient><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6cc0f6"/><stop offset="1" stop-color="#1268ba"/></linearGradient><linearGradient id="m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff6b57"/><stop offset="1" stop-color="#b80d04"/></linearGradient></defs><rect width="300" height="400" fill="url(#k)"/>${inside}<path d="M210 0v90h90z" fill="#b7cde2"/><path d="M210 0v90h90L214 4z" fill="#8fb0cf" opacity=".55"/></svg>`;
const lines = text([[112, 232], [140, 206], [168, 232], [196, 170], [240, 232], [268, 214], [296, 232], [324, 120]]);
const title = '<rect x="34" y="40" width="140" height="42" rx="6" fill="url(#b)"/>';
const W = 0.8;
const H = 1.06;
const sheetShape = puff(cut(box2(W, H, 0.05), poly([[W - 0.47, H + 0.1], [W + 0.1, H + 0.1], [W + 0.1, H - 0.47]])), 0.012, 0.028);
const face = await skin(page(title + lines), W, H);
const paper = (colour, place) => thing(sheetShape, colour, { gloss: 0.75, glow: 0.1, bend: 0.1, ...place });
const arrowHead = (size) => poly([[-size, 0], [size, 0], [0, size * 1.05]]);

/** Foto pemandangan kecil, digambar sendiri. */
const PW = 0.92;
const PH = 0.72;
const photo = await skin(
  '<svg xmlns="http://www.w3.org/2000/svg" width="368" height="288"><defs><linearGradient id="l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b6fd0"/><stop offset="1" stop-color="#c8f0ff"/></linearGradient><linearGradient id="r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a5e22e"/><stop offset="1" stop-color="#2f8a0c"/></linearGradient></defs><rect width="368" height="288" fill="#fff"/><rect x="22" y="22" width="324" height="244" fill="url(#l)"/><circle cx="92" cy="80" r="30" fill="#fff3a0"/><circle cx="92" cy="80" r="21" fill="#ffd21f"/><ellipse cx="230" cy="86" rx="52" ry="17" fill="#fff"/><ellipse cx="206" cy="76" rx="26" ry="17" fill="#fff"/><path d="M22 214q86-74 170-22t154-26v100H22z" fill="url(#r)"/><path d="M22 236q110-40 190-6t134-10v46H22z" fill="#1f7a08" opacity=".45"/></svg>',
  PW,
  PH,
);
const pdfFace = await skin(
  page(`${text([[40, 150, '#8ea6bd'], [68, 130]])}<rect x="0" y="112" width="300" height="112" fill="url(#m)"/><text x="150" y="196" text-anchor="middle" font-size="82" font-weight="700" fill="#fff" font-family="Segoe UI, Arial, sans-serif">PDF</text>${text([[250, 232], [278, 206], [306, 232], [334, 150]])}`),
  W,
  H,
);
const print = (place) => thing(puff(box2(PW, PH, 0.04), 0.03, 0.03), photo, { glow: 0.05, ...place });

// ---------- Ikon ----------
const icons = {
  async gabung() {
    const plus = join(box2(0.56, 0.19, 0.06), box2(0.19, 0.56, 0.06));
    return [
      paper(face, { at: [-0.5, 0.18, -0.35], turn: [-6, 16, 9] }),
      paper(face, { at: [0.52, 0.14, 0], turn: [-6, -14, -8] }),
      thing(puff(plus, 0.08, 0.13), GREEN, { at: [0, -0.56, 0.85], turn: [-8, 8, 0], sheen: gel(0, 0.6, 0.62) }),
    ];
  },
  async pisah() {
    const half = (side) => puff((x, y) => Math.max(box2(W, H, 0.05)(x, y), side * x + 0.02, x + y - (W + H - 0.47)), 0.012, 0.028);
    const ring = cut(circle2(0.33), circle2(0.17));
    const blade = poly([[-0.09, -0.1], [0.1, -0.16], [0.13, 0.5], [0.02, 1.3], [-0.05, 1.1]]);
    const arm = (s) => ({ at: [0.12, -0.12, 0.72 + s * 0.05], turn: [-8, 0, s * 21] });
    return [
      thing(half(1), face, { at: [-0.24, 0.1, -0.2], turn: [-6, 14, 7], gloss: 0.75, glow: 0.1 }),
      thing(half(-1), face, { at: [0.3, 0.1, -0.2], turn: [-6, -14, -7], gloss: 0.75, glow: 0.1 }),
      thing(puff(blade, 0.012, 0.03), STEEL, { ...arm(1), metal: 0.8, glow: 0.1 }),
      thing(puff((x, y) => blade(-x, y), 0.012, 0.03), STEEL, { ...arm(-1), metal: 0.8, glow: 0.1 }),
      thing(puff((x, y) => Math.min(ring(x - 0.06, (y + 0.62) * 0.82), box2(0.09, 0.2, 0.05)(x - 0.02, y + 0.22)), 0.04, 0.075), RED, arm(1)),
      thing(puff((x, y) => Math.min(ring(x + 0.06, (y + 0.62) * 0.82), box2(0.09, 0.2, 0.05)(x + 0.02, y + 0.22)), 0.04, 0.075), RED, arm(-1)),
      thing(ball(0.08), STEEL, { at: [0.12, -0.12, 0.86], metal: 0.8 }),
    ];
  },
  async atur() {
    const R = 0.92;
    const head = (x, y) => {
      const a = 2.5;
      const u = x - R * Math.cos(a);
      const v = y - R * Math.sin(a);
      const t = a + Math.PI / 2 - Math.PI / 2;
      return arrowHead(0.42)(u * Math.cos(-t) - v * Math.sin(-t), u * Math.sin(-t) + v * Math.cos(-t));
    };
    const curl = join(arc2(R, 0.15, 0.75, 2.5), head);
    const spin = { at: [0, -0.04, 0.55], turn: [-14, 0, 0] };
    return [
      paper(face, { at: [0.1, 0.22, -0.35], turn: [-6, -12, -7] }),
      paper(face, { at: [-0.06, 0.02, -0.02], turn: [-6, 8, 4] }),
      thing(puff(curl, 0.05, 0.11), BLUE, spin),
      thing(puff((x, y) => curl(-x, -y), 0.05, 0.11), BLUE, spin),
    ];
  },
  async 'jpg-ke-pdf'() {
    return [
      paper(pdfFace, { at: [0.42, 0.24, -0.35], turn: [-6, -14, -8] }),
      print({ at: [-0.32, -0.42, 0.55], turn: [-10, 14, 8] }),
    ];
  },
  async 'pdf-ke-jpg'() {
    const arrow = join(box2(0.17, 0.34, 0.04), (x, y) => arrowHead(0.42)(x, -y - 0.12));
    return [
      paper(pdfFace, { at: [-0.46, 0.27, -0.35], turn: [-6, 14, 8] }),
      print({ at: [0.32, -0.41, 0.5], turn: [-10, -14, -5] }),
      thing(puff(arrow, 0.06, 0.12), GREEN, { at: [0.74, 0.66, 0.2], turn: [-6, -14, 0], sheen: gel(-0.05, 0.4, 0.6) }),
    ];
  },
  async kompres() {
    const push = join(box2(0.2, 0.3, 0.04), (x, y) => arrowHead(0.46)(x, -y - 0.12));
    const arrow = (at, side) => thing(puff((x, y) => push(y * side, -x * side), 0.07, 0.13), ORANGE, { at, turn: [-6, 0, 0], sheen: gel(0.02, 0.42, 0.6) });
    return [
      paper(pdfFace, { at: [0, 0.12, -0.2], turn: [-6, 0, 0] }),
      arrow([-0.78, -0.42, 0.45], 1),
      arrow([0.78, -0.42, 0.45], -1),
    ];
  },
  async nomor() {
    const badge = async (digit, light, dark) =>
      skin(
        `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></linearGradient></defs><rect width="200" height="200" fill="url(#g)"/><text x="100" y="150" text-anchor="middle" font-size="142" font-weight="700" fill="#fff" font-family="Segoe UI, Arial, sans-serif">${digit}</text></svg>`,
        0.4,
        0.4,
      );
    const button = (colour, x) => thing(puff(circle2(0.4), 0.08, 0.11), colour, { at: [x, -0.56, 0.6], turn: [-8, 0, 0], sheen: gel(0.08, 0.4, 0.5) });
    return [
      paper(face, { at: [0, 0.16, -0.25], turn: [-6, 0, 0] }),
      button(await badge(1, '#59c722', '#1f7d05'), -0.84),
      button(await badge(2, '#2f9bf5', '#0757ac'), 0),
      button(await badge(3, '#ffa526', '#d96400'), 0.84),
    ];
  },
  async watermark() {
    const marked = await skin(
      page(`${lines}<text x="150" y="250" text-anchor="middle" font-size="96" font-weight="700" fill="#e02a1c" opacity=".8" font-family="Segoe UI, Arial, sans-serif" transform="rotate(-35 150 218)">DRAF</text>`),
      W,
      H,
    );
    // Stempel karet: alas merah, leher, dan gagang bulat.
    const place = { at: [0.72, -0.5, 0.65], turn: [-8, 0, -14] };
    const part = (f, y) => (p) => f([p[0], p[1] - y, p[2]]);
    const neck = cone(0.24, 0.2, 0.1);
    return [
      paper(marked, { at: [-0.18, 0.12, -0.25], turn: [-6, 8, 5] }),
      thing(part(puff(box2(0.46, 0.13, 0.06), 0.16, 0.06), -0.36), RED, { ...place, sheen: gel(-0.34, -0.22, 0.4) }),
      thing(part(([x, y, z]) => neck([y, x, z]), -0.02), STEEL, { ...place, metal: 0.7, glow: 0.1 }),
      thing(part(ball(0.25), 0.36), RED, place),
    ];
  },
  async 'tanda-tangan'() {
    const signed = await skin(
      page(`${title}${text([[112, 232], [140, 206], [168, 150]])}<path d="M52 292c22-58 48-78 52-58s-26 74-14 74 28-56 42-56-6 48 8 48 20-40 34-40 2 36 16 36 22-18 50-22" fill="none" stroke="#0b3fae" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/><path d="M44 340h212" stroke="#8ea6bd" stroke-width="6"/>`),
      W,
      H,
    );
    // Pena: badan biru, cincin perak, dan mata pena emas. Sumbunya x, ujungnya di kiri.
    const place = { at: [0.62, 0.16, 0.55], turn: [0, -14, 52] };
    const slide = (f, x) => (p) => f([p[0] - x, p[1], p[2]]);
    const shine = ([x, y]) => 0.55 * smooth(0.01, 0.05, y) * smooth(0.11, 0.07, y) * smooth(-0.5, -0.4, x);
    return [
      paper(signed, { at: [-0.2, 0.06, -0.25], turn: [-6, 10, 4] }),
      thing(join(slide(cone(0.52, 0.13, 0.15), 0.2), slide(ball(0.15), 0.72)), BLUE, { ...place, sheen: shine }),
      thing(slide(cone(0.05, 0.14, 0.145), -0.35), STEEL, { ...place, metal: 0.8, glow: 0.1 }),
      thing(slide(cone(0.17, 0.018, 0.11), -0.56), hex('#f2b21b'), { ...place, metal: 0.5, glow: 0.3 }),
    ];
  },
  async berkas() {
    const pdf = await skin(
      page(`${text([[52, 140], [80, 120]])}<rect x="0" y="130" width="300" height="130" fill="url(#m)"/><text x="150" y="226" text-anchor="middle" font-size="92" font-weight="700" fill="#fff" font-family="Segoe UI, Arial, sans-serif">PDF</text>${text([[292, 232], [320, 180]])}`),
      W,
      H,
    );
    return [paper(pdf, { turn: [-6, 12, 4] })];
  },
  async rumah() {
    const wall = await skin(
      '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="280"><rect width="400" height="280" fill="#fff4d2"/><rect x="60" y="92" width="96" height="88" fill="#fff"/><rect x="70" y="102" width="76" height="68" fill="#5cc4ff"/><path d="M70 170l76-68v68z" fill="#1d86d8"/><path d="M106 100h5v72h-5zM68 134h80v5H68z" fill="#fff"/><rect x="226" y="82" width="104" height="198" fill="#8a4311"/><rect x="236" y="92" width="84" height="188" fill="#c86a1c"/><circle cx="306" cy="190" r="9" fill="#ffe27a"/></svg>',
      0.82,
      0.58,
    );
    const roof = poly([[-1.22, 0], [0, 1.02], [1.22, 0], [1.02, -0.2], [0, 0.66], [-1.02, -0.2]]);
    const turn = [0, 24, 0];
    return [
      thing(puff((x, y) => join(box2(0.82, 0.58, 0.02), poly([[-0.8, 0.4], [0.8, 0.4], [0, 1.2]]))(x, y), 0.58, 0.03), (p) => (p[2] > 0.55 && p[1] < 0.57 ? wall(p) : [1, 0.95, 0.8]), { at: [0, -0.55, 0], turn, gloss: 0.5, glow: 0.1 }),
      thing(puff(roof, 0.7, 0.09), RED, { at: [0, 0.14, 0], turn, sheen: gel(0.32, 1, 0.5) }),
      thing(puff(box2(0.15, 0.36, 0.02), 0.13, 0.03), hex('#c8502c'), { at: [0.66, 0.62, -0.32], turn, gloss: 0.5 }),
    ];
  },
  async panduan() {
    const mark = await skin(
      '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="#0f78d6"/><text x="150" y="240" text-anchor="middle" font-size="262" font-weight="700" fill="#fff" stroke="#fff" stroke-width="8" font-family="Segoe UI, Arial, sans-serif">?</text></svg>',
      1,
      1,
    );
    return [thing(ball(1.14), (p) => (p[2] > 0 ? mark(p) : BLUE), { turn: [-12, 0, 0], glow: 0.9, sheen: ([x, y]) => smooth(1, 0.97, Math.hypot(x / 0.92, (y - 0.56) / 0.52)) * mix(0.12, 0.72, smooth(0, 1, y)) })];
  },
  async kabar() {
    const turn = [0, -28, 14];
    const inner = cone(0.7, 0.16, 0.74);
    return [
      thing((p) => Math.max(cone(0.74, 0.26, 0.86)(p), -inner([p[0] - 0.1, p[1], p[2]])) - 0.03, ORANGE, { at: [0.12, 0.16, 0], turn }),
      thing((p) => Math.hypot(Math.hypot(p[1], p[2]) - 0.84, p[0] - 0.76) - 0.085, WHITE, { at: [0.12, 0.16, 0], turn, glow: 0.3 }),
      thing(ball(0.2), hex('#ffd21f'), { at: [0.5, 0.22, 0.22], turn, glow: 0.8 }),
      thing((p) => cone(0.2, 0.24, 0.28)(p) - 0.04, WHITE, { at: [-0.8, -0.08, -0.46], turn, glow: 0.3 }),
      thing(puff(box2(0.13, 0.42, 0.06), 0.07, 0.07), hex('#3b5a78'), { at: [-0.32, -0.72, -0.2], turn: [0, -28, 20] }),
    ];
  },
  async aman() {
    const half = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      half.push([0.98 * Math.cos(t * 1.5) ** 0.8, 0.62 - 1.78 * t ** 1.25]);
    }
    const shield = poly([[0, 1.14], [0.42, 0.93], [0.98, 0.82], ...half, ...half.slice(0, -1).reverse().map(([x, y]) => [-x, y]), [-0.98, 0.82], [-0.42, 0.93]]);
    const tick = poly([[-0.58, 0.06], [-0.38, 0.26], [-0.12, -0.04], [0.42, 0.62], [0.62, 0.44], [-0.1, -0.46]]);
    const turn = [-6, -16, 0];
    return [
      thing(puff(shield, 0.06, 0.09), STEEL, { turn, metal: 0.8, glow: 0.1 }),
      thing(puff((x, y) => shield(x, y) + 0.14, 0.08, 0.17), GREEN, { at: [-0.03, 0, 0.1], turn, sheen: gel(0.12, 0.95, 0.55) }),
      thing(puff((x, y) => tick(x, y), 0.05, 0.06), WHITE, { at: [-0.1, 0.02, 0.33], turn, glow: 0.4 }),
    ];
  },
  async tanya() {
    const bubble = (w, h, tail) => join(box2(w, h, h * 0.8), poly(tail));
    const mark = await skin(
      '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="220"><rect width="300" height="220" fill="#0f78d6"/><text x="150" y="182" text-anchor="middle" font-size="200" font-weight="700" fill="#fff" stroke="#fff" stroke-width="6" font-family="Segoe UI, Arial, sans-serif">?</text></svg>',
      0.98,
      0.7,
    );
    return [
      thing(puff(bubble(0.78, 0.5, [[0.1, -0.3], [0.62, -0.3], [0.7, -0.86]]), 0.06, 0.2), GREEN, { at: [0.42, -0.36, -0.3], turn: [-4, -16, 0], sheen: gel(0.06, 0.5, 0.5) }),
      thing(puff(bubble(0.94, 0.66, [[-0.62, -0.4], [-0.06, -0.4], [-0.62, -1.06]]), 0.07, 0.22), mark, { at: [-0.2, 0.36, 0.3], turn: [-4, 12, 0], glow: 0.7, sheen: gel(0.08, 0.66, 0.6) }),
    ];
  },
  async folder() {
    const yellow = hex('#ffbe1a');
    const back = join(box2(1.06, 0.76, 0.07), (x, y) => box2(0.4, 0.2, 0.08)(x + 0.6, y - 0.76));
    return [
      thing(puff(back, 0.02, 0.05), hex('#e99a08'), { at: [0, -0.18, -0.35], turn: [-6, 14, 0] }),
      paper(face, { at: [-0.12, 0.18, -0.12], turn: [-8, 14, 5] }),
      paper(face, { at: [0.3, 0.12, 0.02], turn: [-8, 14, -7] }),
      thing(puff(box2(1.1, 0.66, 0.09), 0.02, 0.07), yellow, { at: [0.04, -0.42, 0.42], turn: [-20, 14, 0], sheen: gel(0.02, 0.66, 0.6) }),
    ];
  },
  async pensil() {
    const lead = { at: [0.34, 0, 0.62], turn: [0, 0, 52] };
    const body = ([x, y, z]) => {
      const a = Math.abs(y);
      const b = Math.abs(z);
      return Math.max(Math.max(a * 0.866 + b * 0.5, b) - 0.17, Math.abs(x - 0.1) - 0.78) - 0.02;
    };
    return [
      paper(face, { at: [-0.18, 0.02, -0.2], turn: [-6, 14, 5] }),
      thing(body, hex('#ffbe00'), lead),
      thing((p) => cone(0.24, 0.03, 0.18)([p[0] + 0.9, p[1], p[2]]) - 0.01, (p) => (p[0] < -1.02 ? [0.12, 0.16, 0.22] : [0.98, 0.84, 0.62]), { ...lead, gloss: 0.5, glow: 0.2 }),
      thing((p) => cone(0.09, 0.19, 0.19)([p[0] - 0.97, p[1], p[2]]) - 0.015, STEEL, { ...lead, metal: 0.8, glow: 0.1 }),
      thing((p) => cone(0.09, 0.16, 0.16)([p[0] - 1.13, p[1], p[2]]) - 0.04, hex('#f0607c'), lead),
    ];
  },
  async unduh() {
    const arrow = join(box2(0.24, 0.5, 0.04), (x, y) => arrowHead(0.62)(x, -y - 0.24));
    const tray = cut(box2(1.08, 0.3, 0.1), (x, y) => box2(0.86, 0.3, 0.04)(x, y - 0.2));
    return [
      thing(puff((x, y) => tray(x, y), 0.46, 0.05), hex('#c3d4e4'), { at: [0, -0.84, 0], turn: [6, -14, 0], metal: 0.35, glow: 0.2 }),
      thing(ball(0.075), hex('#4fe01a'), { at: [0.78, -0.98, 0.72], glow: 1 }),
      thing(puff(arrow, 0.08, 0.15), GREEN, { at: [0, 0.32, 0.1], turn: [-6, -14, 0], sheen: gel(-0.05, 0.5, 0.55) }),
    ];
  },
};

mkdirSync(folder, { recursive: true });
for (const name of only.length ? only : Object.keys(icons)) {
  const image = render(await icons[name]());
  const target = path.join(folder, `${name}.webp`);
  const info = await sharp(image, { raw: { width: SIZE, height: SIZE, channels: 4 } }).webp({ quality: 88, alphaQuality: 90, effort: 5 }).toFile(target);
  console.log(`${name}: ${(info.size / 1024).toFixed(1)} KB`);
}
