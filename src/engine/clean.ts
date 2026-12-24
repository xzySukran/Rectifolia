import { clamp, type Raster } from './geometry';

export type Mode = 'original' | 'document' | 'color' | 'light' | 'gray' | 'mono';

/** Ratakan cahaya, putihkan kertas, dan tebalkan tulisan sesuai filter. Mengubah raster di tempat. */
export function clean(o: Raster, mode: Mode, br = 0): Raster {
  const w = o.width,
    h = o.height,
    D = o.data,
    add = br * 1.2;
  if (mode === 'original') {
    for (let i = 3; i < D.length; i += 4) if (!D[i]) D[i - 1] = D[i - 2] = D[i - 3] = D[i] = 255;
    if (br)
      for (let i = 0; i < D.length; i += 4) {
        D[i] += add;
        D[i + 1] += add;
        D[i + 2] += add;
      }
    return o;
  }
  const cell = Math.max(8, Math.max(w, h) / 50),
    gw = Math.ceil(w / cell) + 1,
    gh = Math.ceil(h / cell) + 1,
    bg = [0, 1, 2].map(() => new Float32Array(gw * gh)),
    tmp = new Float32Array(gw * gh);
  for (let gy = 0; gy < gh; gy++)
    for (let gx = 0; gx < gw; gx++) {
      const s: number[][] = [[], [], []];
      for (let a = 0; a < 9; a++)
        for (let b = 0; b < 9; b++) {
          const x = clamp(((gx - 0.5 + (b + 0.5) / 9) * cell) | 0, 0, w - 1),
            y = clamp(((gy - 0.5 + (a + 0.5) / 9) * cell) | 0, 0, h - 1),
            i = (y * w + x) * 4;
          s[0].push(D[i]);
          s[1].push(D[i + 1]);
          s[2].push(D[i + 2]);
        }
      for (let k = 0; k < 3; k++) bg[k][gy * gw + gx] = s[k].sort((a, b) => a - b)[66];
    }
  for (const b of bg) {
    const at = (a: Float32Array, x: number, y: number) => a[clamp(y, 0, gh - 1) * gw + clamp(x, 0, gw - 1)];
    const top = [...b].sort((x, y) => x - y)[Math.floor(b.length * 0.9)];
    for (let y = 0; y < gh; y++)
      for (let x = 0; x < gw; x++) {
        let m = 0;
        for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) m = Math.max(m, at(b, x + p, y + q));
        {
          const v = at(b, x, y);
          tmp[y * gw + x] = Math.max(v < m * 0.72 ? m : v * 0.75 + m * 0.25, top * 0.4, 30);
        }
      }
    for (let t = 0; t < 2; t++) {
      for (let y = 0; y < gh; y++)
        for (let x = 0; x < gw; x++) {
          let m = 0;
          for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) m += at(tmp, x + p, y + q);
          b[y * gw + x] = m / 9;
        }
      tmp.set(b);
    }
  }
  for (let y = 0, j = 0; y < h; y++) {
    const Y = y / cell,
      yi = Y | 0,
      fy = Y - yi;
    for (let x = 0; x < w; x++, j += 4) {
      const X = x / cell,
        xi = X | 0,
        fx = X - xi,
        i = yi * gw + xi,
        i2 = Math.min(yi + 1, gh - 1) * gw + xi,
        n = xi + 1 < gw ? 1 : 0;
      let r = [0, 0, 0];
      for (let k = 0; k < 3; k++) {
        const b = bg[k],
          B = (b[i] * (1 - fx) + b[i + n] * fx) * (1 - fy) + (b[i2] * (1 - fx) + b[i2 + n] * fx) * fy;
        r[k] = (D[j + k] / B) * 255;
      }
      D[j] = r[0];
      D[j + 1] = r[1];
      D[j + 2] = r[2];
    }
  }
  /* titik hitam dari isi halaman, ketajaman dari selisih dengan versi kabur */
  const N = w * h,
    l = new Float32Array(N),
    hs = new Uint32Array(256);
  let dk = 0;
  for (let i = 0, j = 0; i < N; i++, j += 4) {
    const v = D[j] * 0.3 + D[j + 1] * 0.59 + D[j + 2] * 0.11;
    l[i] = v;
    if (v < 205) {
      hs[v | 0]++;
      dk++;
    }
  }
  let acc = 0,
    lo = 0;
  while (lo < 204 && (acc += hs[lo]) < dk * 0.12) lo++;
  lo = clamp(lo, 20, 150);
  const soft = mode === 'light',
    hi = soft ? 246 : 232,
    lo2 = soft ? lo * 0.4 : mode === 'mono' ? lo : lo * 0.92,
    gain = 255 / (hi - lo2),
    am = soft ? 0.3 : 0.9,
    H2 = hi - (hi - lo2) * 0.36;
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) {
      const j = i * 4;
      if (!D[j + 3]) {
        D[j] = D[j + 1] = D[j + 2] = D[j + 3] = 255;
        continue;
      }
      const a = x ? i - 1 : i,
        b = x < w - 1 ? i + 1 : i,
        c = y ? i - w : i,
        d = y < h - 1 ? i + w : i,
        sh = ((l[i] * 4 - l[a] - l[b] - l[c] - l[d]) / 4) * am;
      if (mode === 'mono') {
        D[j] = D[j + 1] = D[j + 2] = (l[i] + sh - H2 + br * 0.8) * 5 + 128;
        continue;
      }
      if (mode === 'document') {
        const mn = Math.min(D[j], D[j + 1], D[j + 2]),
          lv = l[i] * 0.45 + mn * 0.55,
          b0 = lo + (208 - lo) * 0.3;
        let t = clamp((lv + sh + br * 0.8 - b0) / (208 - b0), 0, 1);
        t = t * t * (3 - 2 * t);
        const v = t * 255,
          c = (1 - t) * 0.55;
        for (let k = 0; k < 3; k++) D[j + k] = v + (D[j + k] - l[i]) * c;
        continue;
      }
      if (mode === 'gray') {
        D[j] = D[j + 1] = D[j + 2] = (l[i] + sh - lo2) * gain + add;
        continue;
      }
      const t = soft ? 1.05 : 1.2;
      for (let k = 0; k < 3; k++) D[j + k] = (l[i] + (D[j + k] - l[i]) * t + sh - lo2) * gain + add;
    }
  return o;
}
