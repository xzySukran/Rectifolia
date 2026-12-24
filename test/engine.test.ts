import { unzipSync, strFromU8 } from 'fflate';
import { expect, test } from 'vitest';
import { detect } from '../src/engine/detect';
import { homography, invert, raster, type Quad } from '../src/engine/geometry';
import { warp } from '../src/engine/warp';
import { makeDocx } from '../src/lib/docx';
import { makePdf } from '../src/lib/pdf';

/** Meja cokelat dengan kertas putih miring dan beberapa baris teks. */
function photo(quad: Quad, W = 240, H = 300) {
  const r = raster(W, H);
  const m = invert(homography(quad.map(([x, y]) => [x * W, y * H]) as Quad));
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const z = m[6] * x + m[7] * y + m[8];
      const u = (m[0] * x + m[1] * y + m[2]) / z;
      const v = (m[3] * x + m[4] * y + m[5]) / z;
      const paper = u >= 0 && v >= 0 && u <= 1 && v <= 1;
      const ink =
        paper && u > 0.15 && u < 0.85 && v > 0.1 && v < 0.8 && (v * 20) % 1 < 0.35 && (u * 40) % 1 < 0.7;
      r.data.set(
        ink ? [30, 30, 30, 255] : paper ? [245, 244, 240, 255] : [120, 82, 50, 255],
        (y * W + x) * 4,
      );
    }
  return r;
}
const TILTED: Quad = [
  [0.2, 0.14],
  [0.86, 0.2],
  [0.8, 0.88],
  [0.12, 0.8],
];

test('kertas miring ketemu dengan selisih di bawah 1,5 persen', () => {
  const found = detect(photo(TILTED))!;
  found.forEach((p, i) => p.forEach((v, k) => expect(Math.abs(v - TILTED[i][k])).toBeLessThan(0.015)));
});

test('foto polos tidak menghasilkan kertas palsu', () => {
  const r = raster(240, 300);
  r.data.fill(200);
  expect(detect(r)).toBeNull();
});

test('hasil warp berisi kertas, bukan meja', () => {
  const flat = warp(photo(TILTED), { quad: TILTED }, 200);
  for (const [x, y] of [
    [4, 4],
    [flat.width - 5, 4],
    [4, flat.height - 5],
    [flat.width - 5, flat.height - 5],
  ])
    expect(flat.data[(y * flat.width + x) * 4 + 2]).toBeGreaterThan(200);
});

const sheet = {
  data: new Uint8Array([255, 216, 255, 217]),
  width: 10,
  height: 14,
  paper: [595.28, 841.89] as [number, number],
};

test('setiap offset xref PDF menunjuk objek yang benar', async () => {
  const text = new TextDecoder('latin1').decode(await makePdf([sheet, sheet], 'Surat é').arrayBuffer());
  const rows = [...text.matchAll(/^(\d{10}) 00000 n /gm)];
  expect(rows).toHaveLength(9);
  rows.forEach(([, offset], i) => expect(text.slice(+offset)).toMatch(new RegExp(`^${i + 1} 0 obj`)));
});

test('docx memuat gambar per halaman, atau teks yang aman dari markup', async () => {
  const open = async (b: Blob) => unzipSync(new Uint8Array(await b.arrayBuffer()));
  expect(Object.keys(await open(makeDocx([sheet, sheet])))).toContain('word/media/1.jpg');
  const files = await open(makeDocx([sheet], ['a < b & c\nbaris dua']));
  expect(strFromU8(files['word/document.xml'])).toContain('a &#60; b &#38; c');
  expect(Object.keys(files)).not.toContain('word/media/0.jpg');
});
