import { expect, test } from 'vitest';
import { tools } from '../src/data/tools';

test('beranda menampilkan delapan alat dengan urutan tetap', () => {
  expect(tools.map((t) => t.slug)).toEqual(['gabung', 'pisah', 'atur', 'jpg-ke-pdf', 'pdf-ke-jpg', 'kompres', 'nomor', 'watermark']);
});
