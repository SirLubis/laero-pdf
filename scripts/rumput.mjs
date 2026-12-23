// Membuat gambar rumput dari dekat (latar situs dan spanduk) dan papan kayu dari rumus, tanpa foto milik orang lain.
//
//   node scripts/rumput.mjs            -> gambar final di src/assets/
//   node scripts/rumput.mjs <folder>   -> simpan ke folder lain untuk dilihat dulu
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
const n = (x) => x.toFixed(1);

/** Titik dan arah di sepanjang helai rumput yang melengkung. */
function spine(b, t) {
  const u = 1 - t;
  const x = u * u * b.x0 + 2 * u * t * b.cx + t * t * b.x1;
  const y = u * u * b.y0 + 2 * u * t * b.cy + t * t * b.y1;
  const dx = 2 * u * (b.cx - b.x0) + 2 * t * (b.x1 - b.cx);
  const dy = 2 * u * (b.cy - b.y0) + 2 * t * (b.y1 - b.cy);
  const len = Math.hypot(dx, dy) || 1;
  // Lebar mengecil perlahan, lalu cepat di dekat ujung.
  return { x, y, nx: -dy / len, ny: dx / len, half: (b.w / 2) * (1 - t ** 2.4) * (0.72 + 0.28 * Math.sin(Math.PI * Math.min(1, t * 1.5))) };
}

/** Garis sejajar tulang daun. side -1 = tepi kiri, 0 = tengah, 1 = tepi kanan. */
function along(b, side, from = 0, to = 1, steps = 22) {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const p = spine(b, from + ((to - from) * i) / steps);
    return [p.x + p.nx * p.half * side, p.y + p.ny * p.half * side];
  });
}
const line = (points) => 'M' + points.map(([x, y]) => `${n(x)} ${n(y)}`).join('L');
const shape = (a, c) => `${line(a)}L${c.reverse().map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}Z`;

function blade(b, [light, dark, rib], detail) {
  let out =
    `<path d="${shape(along(b, -1), along(b, 0))}" fill="${light}"/>` +
    `<path d="${shape(along(b, 0), along(b, 1))}" fill="${dark}"/>`;
  if (detail) {
    for (const side of [-0.75, -0.5, -0.25, 0.25, 0.5, 0.75]) {
      out += `<path d="${line(along(b, side, 0, 0.93))}" stroke="${side < 0 ? '#f0ffb0' : '#0f3a06'}" stroke-width="${n(b.w * 0.035)}" opacity=".28" fill="none"/>`;
    }
    out += `<path d="${line(along(b, -0.97, 0.05, 0.97))}" stroke="#f6ffd0" stroke-width="${n(b.w * 0.06)}" opacity=".75" fill="none"/>`;
  }
  return out + `<path d="${line(along(b, 0, 0, 0.97))}" stroke="${rib}" stroke-width="${n(b.w * 0.08)}" opacity=".7" fill="none"/>`;
}

/** Tetes embun: gelap di atas, terang di bawah karena membiaskan cahaya, dengan satu kilau. */
function drop(x, y, r) {
  return (
    `<ellipse cx="${n(x + r * 0.25)}" cy="${n(y + r * 0.5)}" rx="${n(r)}" ry="${n(r * 0.8)}" fill="#0a2a04" opacity=".35"/>` +
    `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="url(#embun)"/>` +
    `<ellipse cx="${n(x + r * 0.1)}" cy="${n(y + r * 0.52)}" rx="${n(r * 0.58)}" ry="${n(r * 0.3)}" fill="#f4ffc4" opacity=".75"/>` +
    `<ellipse cx="${n(x - r * 0.36)}" cy="${n(y - r * 0.4)}" rx="${n(r * 0.26)}" ry="${n(r * 0.19)}" fill="#fff"/>`
  );
}

const TONES = {
  far: [['#8fc52c', '#5b9a1c', '#c5e85a'], ['#b8dd4c', '#7db32a', '#e4f79a'], ['#4d8a18', '#2f6410', '#8fc52c'], ['#d9ef7c', '#a3cf3c', '#f4ffc0']],
  focus: [['#a4dc34', '#56a01a', '#dcf98a'], ['#7cc422', '#357c10', '#c2ee62'], ['#c0ea50', '#6cb422', '#f0ffb0'], ['#5aa81a', '#22600a', '#a4dc34']],
  near: [['#2c6a0c', '#1a4a06', '#4d8a18'], ['#6cb422', '#3c8412', '#a4dc34'], ['#163c06', '#0c2a03', '#2c6a0c']],
};

async function scene({ width: W, height: H, seed, unit, bright, file, folder }) {
  const r = randomFrom(seed);
  const between = (a, b) => a + (b - a) * r();
  const pick = (list) => list[Math.floor(r() * list.length)];
  const svg = (blur, body) =>
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>` +
        `<filter id="b" filterUnits="userSpaceOnUse" x="${-W * 0.2}" y="${-H * 0.2}" width="${W * 1.4}" height="${H * 1.4}" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="${n(blur * unit)}"/></filter>` +
        '<radialGradient id="embun" cx=".5" cy=".3" r=".75"><stop offset="0" stop-color="#1f5c08" stop-opacity=".85"/><stop offset=".55" stop-color="#6fb82a" stop-opacity=".7"/><stop offset="1" stop-color="#eaffb0" stop-opacity=".95"/></radialGradient>' +
        `</defs>${blur ? `<g filter="url(#b)">${body}</g>` : body}</svg>`,
    );
  // Helai tumbuh dari bawah layar, condong ke satu arah seperti tertiup angin.
  const grow = (count, w, tall, tones, lean) =>
    Array.from({ length: count }, () => {
      const x0 = between(-0.25, 1.1) * W;
      const y0 = H * between(1.02, 1.2);
      const height = between(...tall) * H;
      const push = between(...lean) * height;
      const width = between(...w) * unit;
      return {
        b: { x0, y0, x1: x0 + push, y1: y0 - height, cx: x0 + push * between(0.05, 0.3), cy: y0 - height * between(0.5, 0.75), w: width },
        tone: pick(tones),
      };
    });
  const draw = (list, detail) => list.map(({ b, tone }) => blade(b, tone, detail)).join('');

  let blobs = `<rect width="${W}" height="${H}" fill="${bright ? '#a9d640' : '#5c961c'}"/>`;
  const colours = bright
    ? ['#e9f9a6', '#cdec6c', '#b4dd48', '#8fc52c', '#f6ffd2', '#dff58c']
    : ['#1d4a04', '#2f7a08', '#76bd18', '#b4e236', '#e6fb86', '#0f2f03', '#489a0c', '#92d422'];
  for (let i = 0; i < 46; i++) {
    blobs += `<ellipse cx="${n(r() * W)}" cy="${n(r() * H)}" rx="${n(between(90, 330) * unit)}" ry="${n(between(70, 240) * unit)}" fill="${pick(colours)}" opacity="${between(0.35, 0.8).toFixed(2)}"/>`;
  }
  // Bintik cahaya kabur di kejauhan.
  let glints = '';
  for (let i = 0; i < 26; i++) {
    glints += `<circle cx="${n(r() * W)}" cy="${n(between(0, 0.7) * H)}" r="${n(between(12, 40) * unit)}" fill="#f8ffd8" opacity="${between(0.12, 0.4).toFixed(2)}"/>`;
  }

  const focus = grow(bright ? 34 : 84, bright ? [13, 30] : [15, 42], [0.45, 1.2], TONES.focus, [-0.25, 0.75]);
  let dew = '';
  for (const { b } of focus) {
    for (let k = 0; k < 3; k++) {
      if (r() > 0.42) continue;
      const p = spine(b, between(0.3, 0.88));
      dew += drop(p.x + p.nx * p.half * between(-0.3, 0.3), p.y, Math.min(p.half * 0.8, between(4, 11) * unit));
    }
  }

  const layers = [
    svg(60, blobs),
    svg(9, glints),
    svg(20, draw(grow(70, [26, 60], [0.5, 1.2], TONES.far, [-0.4, 0.8]))),
    svg(6, draw(grow(70, [16, 34], [0.4, 1.1], [...TONES.far, ...TONES.focus], [-0.35, 0.8]))),
    svg(0, draw(focus, true) + dew),
    svg(26, draw(grow(bright ? 3 : 9, [60, 120], [0.35, 0.8], TONES.near, [-0.3, 0.7]))),
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><radialGradient id="c" cx=".78" cy=".05" r=".8"><stop offset="0" stop-color="#f2ff9c" stop-opacity=".5"/><stop offset="1" stop-color="#f2ff9c" stop-opacity="0"/></radialGradient><radialGradient id="g" cx=".5" cy=".45" r=".8"><stop offset=".55" stop-color="#061a02" stop-opacity="0"/><stop offset="1" stop-color="#061a02" stop-opacity="${bright ? 0.12 : 0.5}"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#c)"/><rect width="100%" height="100%" fill="url(#g)"/></svg>`,
    ),
  ];
  const target = path.join(folder, file);
  const info = await sharp(layers[0])
    .composite(layers.slice(1).map((input) => ({ input })))
    .flatten({ background: '#5c961c' })
    .webp({ quality: 78, effort: 6, smartSubsample: true })
    .toFile(target);
  console.log(`${target}: ${info.width}x${info.height}, ${Math.round(info.size / 1024)} KB`);
}

/** Papan kayu: serat memanjang dari derau, lalu diberi warna cokelat. */
async function wood(folder) {
  const target = path.join(folder, 'kayu.webp');
  const image = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="96"><defs>
<filter id="serat" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".0035 .16" numOctaves="4" seed="8"/><feColorMatrix values=".55 0 0 0 .43  .5 0 0 0 .24  .38 0 0 0 .06  0 0 0 0 1"/></filter>
<linearGradient id="sisi" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe9bd" stop-opacity=".9"/><stop offset=".05" stop-color="#ffe9bd" stop-opacity=".25"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#2a1200" stop-opacity=".5"/></linearGradient></defs>
<rect width="1000" height="96" filter="url(#serat)"/><rect width="1000" height="96" fill="url(#sisi)"/></svg>`,
  );
  const info = await sharp(image).webp({ quality: 74, effort: 6 }).toFile(target);
  console.log(`${target}: ${info.width}x${info.height}, ${Math.round(info.size / 1024)} KB`);
}

const folder = process.argv[2] ?? 'src/assets';
await Promise.all([
  scene({ width: 1920, height: 1080, seed: 63, unit: 1, bright: false, file: 'rumput.webp', folder }),
  scene({ width: 1000, height: 300, seed: 7, unit: 0.6, bright: true, file: 'spanduk.webp', folder }),
  wood(folder),
]);
