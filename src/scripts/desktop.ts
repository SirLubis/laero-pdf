// Menghubungkan jendela, taskbar, menu Mulai, dan jam dengan halaman.
// Aturan buka-tutupnya ada di lib/desk.ts, hitungan jamnya di lib/clock.ts.
import { dateParts, handAngles, timeText } from '../lib/clock';
import { close, emptyDesk, front, minimize, open, showDesktop, toggle, type Desk } from '../lib/desk';

const SVG = 'http://www.w3.org/2000/svg';
const windows = new Map(
  [...document.querySelectorAll<HTMLElement>('[data-window]')].map((el) => [el.dataset.window!, el]),
);
const tasks = document.querySelector<HTMLElement>('#daftar-jendela')!;
const menu = document.querySelector<HTMLElement>('#menu-mulai')!;
const wide = matchMedia('(min-width: 1000px)');
const buttons = new Map<string, HTMLButtonElement>();

let desk: Desk = emptyDesk;

function taskButton(id: string): HTMLButtonElement {
  const found = buttons.get(id);
  if (found) return found;
  const { title = '', icon = '' } = windows.get(id)!.dataset;
  const button = document.createElement('button');
  button.type = 'button';
  button.title = title;
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('width', '22');
  svg.setAttribute('height', '22');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVG, 'use');
  use.setAttribute('href', `#ikon-${icon}`);
  svg.append(use);
  const label = document.createElement('span');
  label.textContent = title;
  button.setAttribute('aria-label', title);
  button.append(svg, label);
  button.addEventListener('click', () => {
    show(toggle(desk, id));
    if (front(desk) === id) reveal(id);
  });
  buttons.set(id, button);
  return button;
}

/** Samakan halaman dengan keadaan desktop yang baru. */
function show(next: Desk) {
  desk = next;
  const top = front(desk);
  for (const [id, el] of windows) {
    const layer = desk.stack.indexOf(id);
    el.hidden = layer < 0;
    el.style.zIndex = String(layer + 1);
    el.classList.toggle('inactive', id !== top);
  }
  for (const [id, button] of buttons) if (!desk.tasks.includes(id)) button.remove();
  for (const id of desk.tasks) {
    const button = taskButton(id);
    button.setAttribute('aria-pressed', String(id === top));
    if (!button.isConnected) tasks.append(button);
  }
}

/** Pindahkan fokus ke jendela, dan gulir ke sana kalau sedang di luar layar (di HP). */
function reveal(id: string) {
  const el = windows.get(id)!;
  el.focus({ preventScroll: true });
  const { top } = el.getBoundingClientRect();
  if (top < 0 || top > innerHeight / 2) el.scrollIntoView();
}

function launch(id: string) {
  show(open(desk, id));
  reveal(id);
}

// ---------- jendela ----------
for (const [id, el] of windows) {
  if (!el.hidden) desk = open(desk, id);

  el.addEventListener('pointerdown', () => {
    if (front(desk) !== id) show(open(desk, id));
  });

  const full = el.querySelector<HTMLButtonElement>('[data-act="penuhkan"]')!;
  const maximize = () => {
    const on = el.classList.toggle('full');
    full.setAttribute('aria-pressed', String(on));
  };
  full.addEventListener('click', maximize);

  el.querySelector('[data-act="kecilkan"]')!.addEventListener('click', () => {
    show(minimize(desk, id));
    buttons.get(id)?.focus();
  });
  el.querySelector('[data-act="tutup"]')!.addEventListener('click', () => {
    show(close(desk, id));
    document.querySelector<HTMLElement>(`.shortcuts [data-open="${id}"]`)?.focus();
  });

  // Geser lewat bilah judul. Bilahnya selalu disisakan di layar supaya jendela tidak hilang.
  const bar = el.querySelector<HTMLElement>('.titlebar')!;
  let x = 0;
  let y = 0;
  const place = (nextX: number, nextY: number) => {
    x = nextX;
    y = nextY;
    el.style.setProperty('--dx', `${x}px`);
    el.style.setProperty('--dy', `${y}px`);
  };
  // Ukuran browser berubah: kembalikan ke tempat semula kalau bilah judulnya jadi di luar layar.
  addEventListener('resize', () => {
    const box = el.getBoundingClientRect();
    if (!el.hidden && (box.left > innerWidth - 140 || box.top > innerHeight - 90)) place(0, 0);
  });
  bar.addEventListener('dblclick', (event) => {
    if (wide.matches && !(event.target as Element).closest('button')) maximize();
  });
  bar.addEventListener('pointerdown', (start) => {
    const blocked = !wide.matches || el.classList.contains('full') || (start.target as Element).closest('button');
    if (blocked || start.button !== 0) return;
    const box = el.getBoundingClientRect();
    const [fromX, fromY] = [x, y];
    const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
    bar.setPointerCapture(start.pointerId);
    const move = (event: PointerEvent) => {
      const left = clamp(box.left + event.clientX - start.clientX, 140 - box.width, innerWidth - 140);
      const top = clamp(box.top + event.clientY - start.clientY, 0, innerHeight - 90);
      place(fromX + left - box.left, fromY + top - box.top);
    };
    bar.addEventListener('pointermove', move);
    bar.addEventListener('lostpointercapture', () => bar.removeEventListener('pointermove', move), { once: true });
  });
}

// ---------- pembuka jendela: ikon desktop, menu Mulai, perisai di taskbar ----------
document.addEventListener('click', (event) => {
  const link = (event.target as Element).closest<HTMLElement>('[data-open]');
  const id = link?.dataset.open;
  if (!id || !windows.has(id)) return; // Di halaman lain, tautannya membawa ke beranda.
  event.preventDefault();
  if (menu.matches(':popover-open')) menu.hidePopover();
  launch(id);
});

document.querySelector('#tampilkan-desktop')!.addEventListener('click', () => show(showDesktop(desk)));

// Alamat seperti /#jendela-aman langsung membuka jendelanya.
const asked = () => location.hash.replace('#jendela-', '');
if (windows.has(asked())) desk = open(desk, asked());
show(desk);
addEventListener('hashchange', () => {
  if (windows.has(asked())) launch(asked());
});

// ---------- jam ----------
const hands = [...document.querySelectorAll<SVGElement>('[data-hand]')];
const labels = [...document.querySelectorAll<HTMLElement>('[data-clock]')];

function tick() {
  const now = new Date();
  const angles = handAngles(now);
  const texts = { time: timeText(now), ...dateParts(now) };
  for (const hand of hands) hand.style.transform = `rotate(${angles[hand.dataset.hand as keyof typeof angles]}deg)`;
  for (const label of labels) {
    const text = texts[label.dataset.clock as keyof typeof texts] ?? '';
    if (label.textContent !== text) label.textContent = text;
  }
  setTimeout(tick, 1000 - (Date.now() % 1000));
}
tick();

const clock = document.querySelector<HTMLButtonElement>('#jam');
clock?.addEventListener('click', () => {
  clock.setAttribute('aria-pressed', String(clock.getAttribute('aria-pressed') !== 'true'));
});
