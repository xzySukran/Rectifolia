import type { Page, Source } from '../types';
import { clean } from './clean';
import { detect, refine } from './detect';
import { FULL, type Geometry, type Quad, type Raster } from './geometry';
import { analyze, dewarp } from './straighten';
import { warp } from './warp';

const WORK = 1300; // sisi terpanjang untuk pratinjau dan analisis
const cache = new Map<string, Raster>();

function paint(image: ImageBitmap | OffscreenCanvas, max: number) {
  const k = Math.min(1, max / Math.max(image.width, image.height));
  const canvas = new OffscreenCanvas(
    Math.max(1, Math.round(image.width * k)),
    Math.max(1, Math.round(image.height * k)),
  );
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  g.fillStyle = '#fff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}
const pixels = (c: OffscreenCanvas): Raster => c.getContext('2d')!.getImageData(0, 0, c.width, c.height);

async function read({ id, blob }: Source, max: number): Promise<Raster> {
  const key = `${id}:${max}`;
  let hit = cache.get(key);
  if (!hit) {
    const bitmap = await createImageBitmap(blob);
    hit = pixels(paint(bitmap, max));
    bitmap.close();
  }
  if (max <= WORK) {
    cache.delete(key);
    cache.set(key, hit);
    if (cache.size > 8) cache.delete(cache.keys().next().value!);
  }
  return hit;
}

function locate(raster: Raster, small: Raster) {
  const quad = detect(small);
  return { quad: quad ? refine(raster, quad) : FULL, found: !!quad };
}

function measure(raster: Raster, { quad, found }: Pick<Geometry, 'quad' | 'found'>) {
  const { turn, skew } = analyze(raster, { quad, found });
  // Miring kecil diserahkan ke dewarp, supaya tepi halaman tidak ikut terputar.
  const rough = Math.abs(skew) < 0.07 ? 0 : skew;
  const bend = dewarp(raster, { quad, turn, skew: rough });
  return { turn, bend, skew: bend ? rough : skew };
}

const toSmall = (r: Raster) => {
  const c = new OffscreenCanvas(r.width, r.height);
  c.getContext('2d')!.putImageData(
    new ImageData(r.data as Uint8ClampedArray<ArrayBuffer>, r.width, r.height),
    0,
    0,
  );
  return pixels(paint(c, 300));
};

async function develop(page: Page, max: number, sharp: boolean) {
  const raster = await read(page, sharp ? Math.min(3600, max * 1.4) : max < 300 ? 600 : WORK);
  const { data, width, height } = clean(warp(raster, page, max, sharp), page.mode, page.bright);
  const flat = new OffscreenCanvas(width, height);
  flat
    .getContext('2d')!
    .putImageData(new ImageData(data as Uint8ClampedArray<ArrayBuffer>, width, height), 0, 0);
  if (!page.rotate) return flat;
  const side = page.rotate % 2;
  const out = new OffscreenCanvas(side ? height : width, side ? width : height);
  const g = out.getContext('2d')!;
  g.translate(out.width / 2, out.height / 2);
  g.rotate((page.rotate * Math.PI) / 2);
  g.drawImage(flat, -width / 2, -height / 2);
  return out;
}

const api = {
  /** Foto mentah menjadi sumber tersimpan beserta geometri halamannya. */
  async open(id: string, photo: ImageBitmap) {
    const canvas = paint(photo, 3600);
    photo.close();
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.93 });
    const raster = pixels(paint(canvas, WORK));
    cache.set(`${id}:${WORK}`, raster);
    const edge = locate(raster, pixels(paint(canvas, 300)));
    return { id, blob, width: canvas.width, height: canvas.height, ...edge, ...measure(raster, edge) };
  },
  /** Cari ulang tepi kertas pada halaman yang sudah ada. */
  async locate(source: Source) {
    const raster = await read(source, WORK);
    return locate(raster, toSmall(raster));
  },
  /** Hitung ulang arah dan lengkung setelah sudut diubah. */
  measure: async (source: Source, edge: Pick<Geometry, 'quad' | 'found'>) =>
    measure(await read(source, WORK), edge),
  /** Pratinjau siap gambar. */
  async render(page: Page, max: number) {
    return (await develop(page, max, false)).transferToImageBitmap();
  },
  /** Halaman siap ekspor. */
  async encode(page: Page, max: number, type: 'image/jpeg' | 'image/png', quality: number) {
    const canvas = await develop(page, max, true);
    return {
      blob: await canvas.convertToBlob({ type, quality }),
      width: canvas.width,
      height: canvas.height,
    };
  },
  /** Deteksi cepat untuk bingkai kamera. */
  async spot(frame: ImageBitmap): Promise<Quad | null> {
    const small = pixels(paint(frame, 300));
    frame.close();
    return detect(small);
  },
};
export type EngineApi = typeof api;
export type Problem = { type: 'engine/failed'; title: string; detail: string };

self.onmessage = async ({ data: { id, method, args } }) => {
  try {
    const result = await (api[method as keyof EngineApi] as (...a: unknown[]) => unknown)(...args);
    self.postMessage({ id, result }, { transfer: result instanceof ImageBitmap ? [result] : [] });
  } catch (error) {
    const problem: Problem = {
      type: 'engine/failed',
      title: `Gagal menjalankan ${method}`,
      detail: String(error),
    };
    self.postMessage({ id, problem });
  }
};
