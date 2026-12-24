import { crc32 } from 'node:zlib';
import { expect, test } from 'vitest';
import { zip } from '../src/lib/zip';

const file = (name: string, text: string) => ({ name, data: new Blob([text]) });
const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

test('tiap berkas di dalam ZIP bisa ditemukan lagi, lengkap dengan sidiknya', async () => {
  const files = [file('halaman-01.jpg', 'isi pertama'), file('halaman-02.jpg', 'isi kedua, é'), file('kosong.jpg', '')];
  const bytes = new Uint8Array(await (await zip(files, new Date(2026, 11, 24, 13, 45, 30))).arrayBuffer());
  const view = new DataView(bytes.buffer);
  const end = bytes.length - 22;
  expect(view.getUint32(end, true)).toBe(0x06054b50);
  expect(view.getUint16(end + 10, true)).toBe(3);

  let at = view.getUint32(end + 16, true);
  expect(at + view.getUint32(end + 12, true)).toBe(end);
  for (const { name, data } of files) {
    const content = new Uint8Array(await data.arrayBuffer());
    const start = view.getUint32(at + 42, true);
    // Kepala tiap berkas ditulis dua kali: di depan isinya dan di daftar akhir. Isinya harus sama.
    expect(view.getUint32(at, true)).toBe(0x02014b50);
    expect(view.getUint32(start, true)).toBe(0x04034b50);
    expect(bytes.slice(start + 4, start + 30)).toEqual(bytes.slice(at + 6, at + 32));
    expect(view.getUint16(at + 12, true)).toBe((13 << 11) | (45 << 5) | 15);
    expect(view.getUint16(at + 14, true)).toBe((46 << 9) | (12 << 5) | 24);
    expect(view.getUint32(at + 16, true)).toBe(crc32(content));
    expect(view.getUint32(at + 20, true)).toBe(content.length);
    expect(text(bytes.slice(start + 30, start + 30 + name.length))).toBe(name);
    expect(bytes.slice(start + 30 + name.length, start + 30 + name.length + content.length)).toEqual(content);
    expect(text(bytes.slice(at + 46, at + 46 + name.length))).toBe(name);
    at += 46 + name.length;
  }
  expect(at).toBe(end);
});

test('menolak jumlah berkas yang tidak muat di format ZIP biasa', async () => {
  await expect(zip(Array.from({ length: 65_536 }, () => file('a', '')))).rejects.toThrow(RangeError);
});
