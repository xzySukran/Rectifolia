import {
  FULL,
  clamp,
  distance,
  homography,
  raster,
  type Bend,
  type Point,
  type Quad,
  type Raster,
} from './geometry';

/** Bagian geometri yang dibutuhkan warp. Yang kosong dianggap tidak ada koreksi. */
export type Placement = { quad: Quad; turn?: number; skew?: number; bend?: Bend | null };

/* ukuran hasil setelah potong, putar 90 derajat, dan putar halus */
function layout(img: Raster, p: Placement) {
  const W = img.width,
    H = img.height,
    quad = p.quad,
    q = quad.map((a) => [a[0] * (W - 1), a[1] * (H - 1)]) as Quad,
    free = quad.some((a, i) => a[0] !== FULL[i][0] || a[1] !== FULL[i][1]);
  let w = Math.max(distance(q[0], q[1]), distance(q[3], q[2])),
    h = Math.max(distance(q[0], q[3]), distance(q[1], q[2]));
  if (free) {
    const r = Math.max(w, h) / Math.min(w, h);
    if (Math.abs(r / 1.4142 - 1) < 0.06) {
      if (h > w) w = h / 1.4142;
      else h = w / 1.4142;
    }
  }
  const odd = (p.turn ?? 0) % 2,
    w2 = odd ? h : w,
    h2 = odd ? w : h,
    a = p.skew ?? 0,
    C = Math.abs(Math.cos(a)),
    S = Math.abs(Math.sin(a));
  return { q, free, w2, h2, a, w3: w2 * C + h2 * S, h3: w2 * S + h2 * C };
}
/* medan lengkung: f meluruskan baris, g meluruskan margin. x dan y dalam -1..1 */
export const ROW_BASIS = (x: number, y: number) => [
  x,
  x * y,
  x * y * y,
  x * x,
  x * x * y,
  x * x * y * y,
  x * x * x,
  x * x * x * y,
];
export const COL_BASIS = (x: number, y: number) => [y, y * x, y * y, y * y * x];
export const dot = (a: number[], b: number[]) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};
/** Pergeseran [x, y] di satu titik halaman, koordinat -1..1. */
export const displace = (d: Bend, x: number, y: number): Point => {
  const Y = clamp(y, d.y0, d.y1),
    X = clamp(x, d.x0, d.x1);
  return [
    dot(d.cols, COL_BASIS(X, y)),
    dot(d.rows, ROW_BASIS(X, Y)) +
      ((x - X) * (dot(d.rows, ROW_BASIS(X, Y)) - dot(d.rows, ROW_BASIS(X - Math.sign(x) * 0.05, Y)))) /
        (Math.sign(x) * 0.05 || 1),
  ];
};
/* satu kali pengambilan piksel dari foto ke hasil akhir, supaya teks tidak kabur */
export function warp(img: Raster, p: Placement, max: number, sharp = false): Raster {
  const { q, free, w2, h2, a, w3, h3 } = layout(img, p),
    W = img.width,
    H = img.height,
    D = img.data,
    k = Math.min(sharp ? 1.7 : 1, max / Math.max(w3, h3)),
    w = Math.max(8, Math.round(w3 * k)),
    h = Math.max(8, Math.round(h3 * k)),
    m = homography(q),
    e = free ? 0.003 : 0,
    ca = Math.cos(a),
    sa = Math.sin(a),
    n = p.turn ?? 0,
    d = p.bend,
    S = 8,
    gw = Math.ceil(w / S) + 1,
    gh = Math.ceil(h / S) + 1,
    G = new Float32Array(gw * gh * 4);
  for (let j = 0, i = 0; j < gh; j++)
    for (let c = 0; c < gw; c++, i += 4) {
      const X = (((c * S + 0.5) / w) * 2 - 1) * (d ? d.sx : 1),
        Y = (((j * S + 0.5) / h) * 2 - 1) * (d ? d.sy : 1);
      let x = X,
        y = Y;
      if (d)
        for (let t = 0; t < 4; t++) {
          const b = displace(d, x, y);
          x = X - b[0];
          y = Y - b[1];
        }
      const cx = (x * w3) / 2,
        cy = (y * h3) / 2,
        u2 = (cx * ca - cy * sa) / w2 + 0.5,
        v2 = (cx * sa + cy * ca) / h2 + 0.5;
      let [u, v] = n === 1 ? [v2, 1 - u2] : n === 2 ? [1 - u2, 1 - v2] : n === 3 ? [1 - v2, u2] : [u2, v2];
      G[i + 2] = u;
      G[i + 3] = v;
      u = e + (1 - 2 * e) * u;
      v = e + (1 - 2 * e) * v;
      const z = m[6] * u + m[7] * v + 1;
      G[i] = (m[0] * u + m[1] * v + m[2]) / z;
      G[i + 1] = (m[3] * u + m[4] * v + m[5]) / z;
    }
  const o = raster(w, h),
    O = o.data,
    K = (t: number) => [
      ((-0.5 * t + 1) * t - 0.5) * t,
      (1.5 * t - 2.5) * t * t + 1,
      ((-1.5 * t + 2) * t + 0.5) * t,
      (0.5 * t - 0.5) * t * t,
    ],
    L: number[][] = [];
  for (let i = 0; i <= 64; i++) L.push(K(i / 64));
  for (let y = 0, j = 0; y < h; y++) {
    const gy = (y / S) | 0,
      fy = (y % S) / S;
    for (let x = 0; x < w; x++, j += 4) {
      const gx = (x / S) | 0,
        fx = (x % S) / S,
        i = (gy * gw + gx) * 4,
        r = i + gw * 4,
        A = (1 - fx) * (1 - fy),
        B = fx * (1 - fy),
        C = (1 - fx) * fy,
        E = fx * fy,
        X0 = G[i] * A + G[i + 4] * B + G[r] * C + G[r + 4] * E,
        Y0 = G[i + 1] * A + G[i + 5] * B + G[r + 1] * C + G[r + 5] * E,
        U = G[i + 2] * A + G[i + 6] * B + G[r + 2] * C + G[r + 6] * E,
        V = G[i + 3] * A + G[i + 7] * B + G[r + 3] * C + G[r + 7] * E;
      if (X0 < -1 || Y0 < -1 || X0 > W || Y0 > H || U < -0.001 || V < -0.001 || U > 1.001 || V > 1.001)
        continue;
      const X = clamp(X0, 0, W - 1.001),
        Y = clamp(Y0, 0, H - 1.001),
        xi = X | 0,
        yi = Y | 0,
        tx = X - xi,
        ty = Y - yi;
      O[j + 3] = 255;
      if (sharp && xi > 0 && yi > 0 && xi < W - 2 && yi < H - 2) {
        const kx = L[(tx * 64 + 0.5) | 0],
          ky = L[(ty * 64 + 0.5) | 0];
        let s0 = 0,
          s1 = 0,
          s2 = 0;
        for (let b = 0; b < 4; b++) {
          let z = ((yi + b - 1) * W + xi - 1) * 4;
          for (let c = 0; c < 4; c++, z += 4) {
            const g = kx[c] * ky[b];
            s0 += D[z] * g;
            s1 += D[z + 1] * g;
            s2 += D[z + 2] * g;
          }
        }
        O[j] = s0;
        O[j + 1] = s1;
        O[j + 2] = s2;
        continue;
      }
      const z = (yi * W + xi) * 4,
        s = z + W * 4,
        a1 = (1 - tx) * (1 - ty),
        b1 = tx * (1 - ty),
        c1 = (1 - tx) * ty,
        d1 = tx * ty;
      O[j] = D[z] * a1 + D[z + 4] * b1 + D[s] * c1 + D[s + 4] * d1;
      O[j + 1] = D[z + 1] * a1 + D[z + 5] * b1 + D[s + 1] * c1 + D[s + 5] * d1;
      O[j + 2] = D[z + 2] * a1 + D[z + 6] * b1 + D[s + 2] * c1 + D[s + 6] * d1;
    }
  }
  return o;
}
