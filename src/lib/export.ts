import { zipSync } from 'fflate';
import { engine } from '../engine/client';
import type { Page } from '../types';
import { makeDocx } from './docx';
import { makePdf, type Sheet } from './pdf';

export const PAPERS = { a4: [595.28, 841.89], f4: [609.45, 935.43], letter: [612, 792], fit: null } as const;
export const QUALITIES = { small: [1400, 0.6], medium: [2000, 0.82], sharp: [2800, 0.9] } as const;
export type Format = 'pdf' | 'docx' | 'image';
export type Options = {
  format: Format;
  name: string;
  paper: keyof typeof PAPERS;
  quality: keyof typeof QUALITIES;
  image: 'jpg' | 'png';
  /** Teks per halaman. Bila ada, Word berisi teks, bukan gambar. */
  texts?: string[];
};

const paperFor = (key: Options['paper'], width: number, height: number): [number, number] => {
  const size = PAPERS[key];
  if (!size) {
    const k = 841.89 / Math.max(width, height);
    return [width * k, height * k];
  }
  return width > height ? [size[1], size[0]] : [size[0], size[1]];
};

/** Susun halaman menjadi satu file. `onStep` dipanggil setiap satu halaman selesai. */
export async function buildFile(pages: Page[], o: Options, onStep: (done: number) => void) {
  const [max, quality] = QUALITIES[o.quality];
  const type = o.format === 'image' && o.image === 'png' ? 'image/png' : 'image/jpeg';
  const sheets: Sheet[] = [];
  for (const page of pages) {
    const { blob, width, height } = await engine.encode(page, max, type, quality);
    sheets.push({
      data: new Uint8Array(await blob.arrayBuffer()),
      width,
      height,
      paper: paperFor(o.paper, width, height),
    });
    onStep(sheets.length);
  }
  if (o.format === 'pdf') return { blob: makePdf(sheets, o.name), filename: `${o.name}.pdf` };
  if (o.format === 'docx') return { blob: makeDocx(sheets, o.texts), filename: `${o.name}.docx` };
  if (sheets.length === 1)
    return { blob: new Blob([sheets[0].data as BlobPart], { type }), filename: `${o.name}.${o.image}` };
  const zip = zipSync(Object.fromEntries(sheets.map((s, i) => [`${o.name} ${i + 1}.${o.image}`, s.data])), {
    level: 0,
  });
  return { blob: new Blob([zip as BlobPart], { type: 'application/zip' }), filename: `${o.name}.zip` };
}

const downloads = window.claude?.use('downloads').catch(() => null);

/** Simpan lewat claude.ai bila ada, selain itu lewat unduhan browser biasa. */
export async function saveFile(blob: Blob, filename: string) {
  if (window.claude) {
    const api = await downloads;
    if (!api) throw new Error('Unduhan tidak diizinkan di tampilan ini. Buka lewat akun Anda di claude.ai.');
    await api.save({ filename, data: blob }).catch(() => {
      throw new Error('File belum tersimpan. Tekan tombol simpan untuk mencoba lagi.');
    });
    return;
  }
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: filename }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
