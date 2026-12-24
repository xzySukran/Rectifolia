export type Point = [number, number];
export type Quad = [Point, Point, Point, Point];
/** Piksel RGBA mentah. ImageData memenuhi bentuk ini, di tes cukup objek biasa. */
export type Raster = { data: Uint8ClampedArray; width: number; height: number };
/** Koefisien lengkung halaman: rows meratakan baris, cols menegakkan margin. */
export type Bend = {
  rows: number[];
  cols: number[];
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  sx: number;
  sy: number;
};
/** Semua yang perlu diketahui untuk mengubah foto menjadi halaman lurus. */
export type Geometry = { quad: Quad; found: boolean | null; turn: number; skew: number; bend: Bend | null };

export const FULL: Quad = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];
export const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);
export const raster = (width: number, height: number): Raster => ({
  data: new Uint8ClampedArray(width * height * 4),
  width,
  height,
});

/** Matriks 3x3 yang memetakan persegi satuan ke segi empat q (kiri atas, searah jarum jam). */
export function homography(q: Quad): number[] {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q,
    a1 = x1 - x2,
    a2 = x3 - x2,
    sx = x0 - x1 + x2 - x3,
    b1 = y1 - y2,
    b2 = y3 - y2,
    sy = y0 - y1 + y2 - y3,
    d = a1 * b2 - a2 * b1 || 1e-9,
    g = (sx * b2 - a2 * sy) / d,
    h = (a1 * sy - sx * b1) / d;
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1];
}
export function invert(m: number[]): number[] {
  const [a, b, c, d, e, f, g, h, i] = m;
  return [
    e * i - f * h,
    c * h - b * i,
    b * f - c * e,
    f * g - d * i,
    a * i - c * g,
    c * d - a * f,
    d * h - e * g,
    b * g - a * h,
    a * e - b * d,
  ];
}
export const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Urutkan empat sudut: kiri atas, kanan atas, kanan bawah, kiri bawah. */
export function orderCorners(q: Quad): Quad {
  const cx = q.reduce((s, p) => s + p[0], 0) / 4,
    cy = q.reduce((s, p) => s + p[1], 0) / 4;
  q = [...q].sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx)) as Quad;
  let k = 0;
  q.forEach((p, i) => {
    if (p[0] + p[1] < q[k][0] + q[k][1]) k = i;
  });
  return [0, 1, 2, 3].map((i) => q[(k + i) % 4]) as Quad;
}
export const isConvex = (q: Quad) => {
  for (let i = 0; i < 4; i++) {
    const a = q[i],
      b = q[(i + 1) % 4],
      c = q[(i + 2) % 4];
    if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) <= 0) return false;
  }
  return true;
};
