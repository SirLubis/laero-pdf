// Kotak untuk menggambar tanda tangan dengan jari, mouse, atau pena.
import { makeInk, PAD_WIDTH, strokeSegments, type Colour, type Ink, type Point, type Segment } from '../lib/ink';

/** Menggambar garis tinta di layar, diperbesar `scale` kali. */
export function paintInk(context: CanvasRenderingContext2D, segments: readonly Segment[], colour: Colour, scale: number) {
  context.strokeStyle = `rgb(${colour.map((part) => Math.round(part * 255)).join(' ')})`;
  context.lineCap = context.lineJoin = 'round';
  context.setTransform(scale, 0, 0, scale, 0, 0);
  for (const { from, bend, to, width } of segments) {
    context.lineWidth = width;
    context.beginPath();
    context.moveTo(...from);
    context.quadraticCurveTo(...bend, ...to);
    context.stroke();
  }
  context.resetTransform();
}

export function drawingPad(canvas: HTMLCanvasElement, colour: () => Colour, changed: () => void) {
  let strokes: Point[][] = [];
  /** Jari atau mouse yang sedang menggores. Sentuhan lain, misalnya telapak tangan, diabaikan. */
  let pointer: number | undefined;
  let waiting = 0;

  function paint() {
    waiting = 0;
    const scale = Math.min(Math.max(devicePixelRatio, 1), 3);
    const width = Math.round(canvas.clientWidth * scale);
    if (width === 0) return;
    // Mengganti ukuran sekaligus mengosongkan kanvasnya.
    canvas.width = width;
    canvas.height = Math.round(canvas.clientHeight * scale);
    paintInk(canvas.getContext('2d')!, strokes.flatMap(strokeSegments), colour(), width / PAD_WIDTH);
  }
  const repaint = () => {
    waiting ||= requestAnimationFrame(paint);
  };

  function add(event: PointerEvent) {
    const box = canvas.getBoundingClientRect();
    const scale = PAD_WIDTH / box.width;
    const all = event.getCoalescedEvents?.() ?? [];
    for (const { clientX, clientY, timeStamp, pressure, pointerType } of all.length > 0 ? all : [event]) {
      strokes[strokes.length - 1].push({
        x: (clientX - box.left) * scale,
        y: (clientY - box.top) * scale,
        time: timeStamp,
        pressure: pointerType === 'pen' && pressure > 0 ? pressure : undefined,
      });
    }
    repaint();
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (pointer !== undefined || event.button !== 0) return;
    event.preventDefault();
    pointer = event.pointerId;
    canvas.setPointerCapture(pointer);
    strokes.push([]);
    add(event);
    changed();
  });
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerId === pointer) add(event);
  });
  for (const type of ['pointerup', 'pointercancel'] as const) {
    canvas.addEventListener(type, (event) => {
      if (event.pointerId !== pointer) return;
      pointer = undefined;
      changed();
    });
  }
  new ResizeObserver(repaint).observe(canvas);

  return {
    repaint,
    ink: (): Ink | undefined => makeInk(strokes, colour()),
    isEmpty: () => strokes.length === 0,
    undo() {
      strokes.pop();
      repaint();
      changed();
    },
    clear() {
      strokes = [];
      repaint();
      changed();
    },
  };
}
