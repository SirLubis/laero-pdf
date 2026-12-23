/** Keadaan jendela di desktop. Tidak menyentuh halaman, jadi mudah diuji. */
export interface Desk {
  /** Jendela yang punya tombol di taskbar, urut dari yang pertama dibuka. */
  tasks: string[];
  /** Jendela yang terlihat, dari paling belakang ke paling depan. */
  stack: string[];
  /** Urutan sebelum "tampilkan desktop" ditekan. */
  before: string[];
}

export const emptyDesk: Desk = { tasks: [], stack: [], before: [] };

const without = (list: string[], id: string) => list.filter((item) => item !== id);

export const front = (desk: Desk) => desk.stack.at(-1);

export function open(desk: Desk, id: string): Desk {
  return {
    tasks: desk.tasks.includes(id) ? desk.tasks : [...desk.tasks, id],
    stack: [...without(desk.stack, id), id],
    before: [],
  };
}

export function minimize(desk: Desk, id: string): Desk {
  return { ...desk, stack: without(desk.stack, id) };
}

export function close(desk: Desk, id: string): Desk {
  return {
    tasks: without(desk.tasks, id),
    stack: without(desk.stack, id),
    before: without(desk.before, id),
  };
}

/** Tombol taskbar ditekan. */
export function toggle(desk: Desk, id: string): Desk {
  return front(desk) === id ? minimize(desk, id) : open(desk, id);
}

/** Kecilkan semua; tekan sekali lagi untuk mengembalikan. */
export function showDesktop(desk: Desk): Desk {
  if (desk.stack.length > 0) return { ...desk, stack: [], before: desk.stack };
  return { ...desk, stack: desk.before.length > 0 ? desk.before : desk.tasks, before: [] };
}
