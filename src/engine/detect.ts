import { clamp, distance, isConvex, orderCorners, type Point, type Quad, type Raster } from './geometry';

/** Cari kertas pada foto kecil (sisi terpanjang sekitar 300 piksel). Hasil 0..1, atau null. */
export function detect({ data: d, width: W, height: H }: Raster): Quad | null {
  const N = W * H,
    ch = [0, 1, 2].map((k) => {
      let a = new Float32Array(N),
        b = new Float32Array(N);
      for (let i = 0; i < N; i++) a[i] = d[i * 4 + k];
      for (let t = 0; t < 2; t++) {
        for (let y = 0; y < H; y++)
          for (let x = 0; x < W; x++) {
            const i = y * W + x;
            b[i] = (a[x ? i - 1 : i] + 2 * a[i] + a[x < W - 1 ? i + 1 : i]) / 4;
          }
        for (let y = 0; y < H; y++)
          for (let x = 0; x < W; x++) {
            const i = y * W + x;
            a[i] = (b[y ? i - W : i] + 2 * b[i] + b[y < H - 1 ? i + W : i]) / 4;
          }
      }
      return a;
    });
  const mag = new Float32Array(N),
    ang = new Float32Array(N);
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      for (const a of ch) {
        const gx = a[i + 1] * 2 - a[i - 1] * 2 + a[i + 1 - W] - a[i - 1 - W] + a[i + 1 + W] - a[i - 1 + W],
          gy = a[i + W] * 2 - a[i - W] * 2 + a[i + W - 1] - a[i - W - 1] + a[i + W + 1] - a[i - W + 1],
          m = Math.hypot(gx, gy);
        if (m > mag[i]) {
          mag[i] = m;
          ang[i] = Math.atan2(gy, gx);
        }
      }
    }
  const thr = clamp(
    [...mag.filter((_, i) => i % 3 === 0)].sort((a, b) => b - a)[Math.floor((N / 3) * 0.13)],
    14,
    36,
  );
  const edge = new Uint8Array(N),
    near = new Uint8Array(N),
    T = 180,
    R = Math.ceil(Math.hypot(W, H)),
    acc = new Float32Array(T * (2 * R + 1)),
    co: number[] = [],
    si: number[] = [];
  for (let t = 0; t < T; t++) {
    co[t] = Math.cos((t * Math.PI) / T);
    si[t] = Math.sin((t * Math.PI) / T);
  }
  for (let y = 2; y < H - 2; y++)
    for (let x = 2; x < W - 2; x++) {
      const i = y * W + x,
        m = mag[i];
      if (m < thr) continue;
      const dx = Math.round(Math.cos(ang[i])),
        dy = Math.round(Math.sin(ang[i]));
      if (m < mag[i + dx + dy * W] || m < mag[i - dx - dy * W]) continue;
      edge[i] = 1;
      for (let b = -2; b < 3; b++) for (let a = -2; a < 3; a++) near[i + a + b * W] = 1;
      const t0 = Math.round((ang[i] * T) / Math.PI);
      for (let k = -6; k <= 6; k++) {
        const t = (((t0 + k) % T) + T) % T;
        acc[t * (2 * R + 1) + Math.round(x * co[t] + y * si[t]) + R] += 1;
      }
    }
  const S = 2 * R + 1,
    lines: number[][] = [];
  for (let n = 0; n < 24; n++) {
    let b = 0,
      bi = 0;
    for (let i = 0; i < acc.length; i++)
      if (acc[i] > b) {
        b = acc[i];
        bi = i;
      }
    if (b < Math.min(W, H) * 0.1) break;
    const t = (bi / S) | 0,
      r = (bi % S) - R;
    lines.push([(t * Math.PI) / T, r, 0]);
    for (let k = -7; k <= 7; k++) {
      let u = t + k,
        q = r;
      if (u < 0) {
        u += T;
        q = -r;
      } else if (u >= T) {
        u -= T;
        q = -r;
      }
      for (let e = -7; e <= 7; e++) {
        const j = q + e + R;
        if (j >= 0 && j < S) acc[u * S + j] = 0;
      }
    }
  }
  lines.push([0, 1, 1], [0, W - 2, 1], [Math.PI / 2, 1, 1], [Math.PI / 2, H - 2, 1]);
  const adiff = (a: number, b: number) => {
      const v = Math.abs(a - b) % Math.PI;
      return Math.min(v, Math.PI - v);
    },
    pairs: number[][][] = [];
  for (let i = 0; i < lines.length; i++)
    for (let j = i + 1; j < lines.length; j++)
      if (adiff(lines[i][0], lines[j][0]) < 0.6) pairs.push([lines[i], lines[j]]);
  const X = (a: number[], b: number[]): Point => {
    const D = Math.cos(a[0]) * Math.sin(b[0]) - Math.sin(a[0]) * Math.cos(b[0]);
    return [
      (a[1] * Math.sin(b[0]) - b[1] * Math.sin(a[0])) / D,
      (b[1] * Math.cos(a[0]) - a[1] * Math.cos(b[0])) / D,
    ];
  };
  const lum = (x: number, y: number) => {
    const i = clamp(Math.round(y), 0, H - 1) * W + clamp(Math.round(x), 0, W - 1);
    return [ch[0][i], ch[1][i], ch[2][i]];
  };
  let best: Quad | null = null,
    bs = 0;
  for (let i = 0; i < pairs.length; i++)
    for (let j = i + 1; j < pairs.length; j++) {
      const [a, b] = pairs[i],
        [p, q] = pairs[j];
      if (
        a === p ||
        a === q ||
        b === p ||
        b === q ||
        adiff(a[0], p[0]) < 0.9 ||
        adiff(b[0], q[0]) < 0.9 ||
        adiff(a[0], q[0]) < 0.9 ||
        adiff(b[0], p[0]) < 0.9
      )
        continue;
      const bd = a[2] + b[2] + p[2] + q[2];
      if (bd > 2) continue;
      let Z: Quad = [X(a, p), X(p, b), X(b, q), X(q, a)];
      if (Z.some((z) => z[0] < -W * 0.22 || z[1] < -H * 0.22 || z[0] > W * 1.22 || z[1] > H * 1.22)) continue;
      Z = orderCorners(Z);
      if (!isConvex(Z)) continue;
      let A = 0;
      for (let k = 0; k < 4; k++) {
        const u = Z[k],
          v = Z[(k + 1) % 4];
        A += u[0] * v[1] - v[0] * u[1];
      }
      A = A / 2 / N;
      if (A < 0.06) continue;
      let tot = 0,
        mn = 1,
        con = 0;
      for (let k = 0; k < 4; k++) {
        const u = Z[k],
          v = Z[(k + 1) % 4],
          L = distance(u, v);
        if (L < 20) {
          mn = 0;
          break;
        }
        let hit = 0,
          ct = 0,
          inn = 0,
          IA: number[][] = [[], [], []],
          OA: number[][] = [[], [], []];
        const nx = (-(v[1] - u[1]) / L) * 5,
          ny = ((v[0] - u[0]) / L) * 5;
        for (let m = 0; m < 30; m++) {
          const f = (m + 0.5) / 30,
            x = u[0] + (v[0] - u[0]) * f,
            y = u[1] + (v[1] - u[1]) * f;
          if (x < 4 || y < 4 || x > W - 5 || y > H - 5) {
            ct++;
            continue;
          }
          if (near[Math.round(y) * W + Math.round(x)]) hit++;
          const I = lum(x + nx, y + ny),
            O = lum(x - nx, y - ny);
          for (let f = 1; f <= 4 && m % 2; f++) {
            const J = lum(x + nx * f, y + ny * f),
              U = lum(x - nx * f, y - ny * f);
            for (let z = 0; z < 3; z++) {
              IA[z].push(J[z]);
              OA[z].push(U[z]);
            }
          }
          inn += clamp((I[0] + I[1] + I[2] - O[0] - O[1] - O[2]) / 90, -1, 1);
        }
        if ((hit + ct * 0.45) / 30 < 0.35) {
          mn = 0;
          break;
        }
        /* bandingkan warna dasar kertas (persentil 88 sampai 20 piksel dari sisi), supaya baris teks tidak dikira tepi */
        const p7 = (a: number[]) => a.sort((x, y) => x - y)[(a.length * 0.88) | 0] || 0,
          cd = Math.max(...[0, 1, 2].map((z) => Math.abs(p7(IA[z]) - p7(OA[z])))),
          v2 = (hit * (cd < (bd ? 18 : 9) ? 0.2 : 1) + ct * 0.45) / 30;
        tot += v2 / 4;
        con += clamp(inn / 30, 0, 1) / 4;
        mn = Math.min(mn, v2);
      }
      if (mn < 0.35) continue;
      const sc = (tot * 0.6 + mn * 0.4) ** 2 * (1 + 0.06 * con) * Math.pow(A, 1) * (1 - 0.06 * bd);
      if (sc > bs) {
        bs = sc;
        best = Z;
      }
    }
  if (!best || bs < 0.03) return null;
  return best.map((z) =>
    [z[0] / W, z[1] / H].map((v) => (Math.abs(v) < 0.012 ? 0 : Math.abs(v - 1) < 0.012 ? 1 : v)),
  ) as Quad;
}

/** Rapatkan tiap sisi ke tepi kertas memakai foto beresolusi lebih tinggi. */
export function refine(img: Raster, q: Quad): Quad {
  const W = img.width,
    H = img.height,
    D = img.data,
    Z = q.map((p): Point => [p[0] * W, p[1] * H]),
    at = (x: number, y: number) => {
      const i = (clamp(Math.round(y), 0, H - 1) * W + clamp(Math.round(x), 0, W - 1)) * 4;
      return [D[i], D[i + 1], D[i + 2]];
    };
  const L = Z.map((u, k) => {
    const v = Z[(k + 1) % 4],
      n = distance(u, v),
      tx = (v[0] - u[0]) / n,
      ty = (v[1] - u[1]) / n,
      nx = -ty,
      ny = tx,
      pts: number[][] = [];
    for (let m = 0; m < 70; m++) {
      const f = 0.04 + (0.92 * m) / 69,
        x = u[0] + (v[0] - u[0]) * f,
        y = u[1] + (v[1] - u[1]) * f;
      if (x < 8 || y < 8 || x > W - 9 || y > H - 9) continue;
      let b = 30,
        bo: number | null = null;
      for (let o = -9; o <= 9; o++) {
        const i1 = at(x + nx * (o + 2), y + ny * (o + 2)),
          i2 = at(x + nx * (o + 4), y + ny * (o + 4)),
          o1 = at(x + nx * (o - 2), y + ny * (o - 2)),
          o2 = at(x + nx * (o - 4), y + ny * (o - 4));
        let g = 0;
        for (let z = 0; z < 3; z++) g = Math.max(g, Math.abs(i1[z] + i2[z] - o1[z] - o2[z]));
        g *= 1 - Math.abs(o) * 0.02;
        if (g > b) {
          b = g;
          bo = o;
        }
      }
      if (bo !== null) pts.push([f * n, bo]);
    }
    const keep = { x: u[0], y: u[1], tx, ty };
    if (pts.length < 25) return keep;
    let P = pts,
      a = 0,
      c = 0;
    for (let t = 0; t < 5; t++) {
      const N = P.length,
        mx = P.reduce((s, p) => s + p[0], 0) / N,
        my = P.reduce((s, p) => s + p[1], 0) / N,
        sx = P.reduce((s, p) => s + (p[0] - mx) ** 2, 0) || 1;
      a = P.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / sx;
      c = my - a * mx;
      const R = pts.map((p) => Math.abs(p[1] - a * p[0] - c)),
        lim = Math.max(1.2, [...R].sort((x, y) => x - y)[R.length >> 1] * 1.5);
      P = pts.filter((_, i) => R[i] <= lim);
      if (P.length < 15) return keep;
    }
    const h = Math.hypot(1, a);
    return { x: u[0] + nx * c, y: u[1] + ny * c, tx: (tx + nx * a) / h, ty: (ty + ny * a) / h };
  });
  const o = L.map((b, k) => {
    const a = L[(k + 3) % 4],
      d = a.tx * b.ty - a.ty * b.tx,
      t = ((b.x - a.x) * b.ty - (b.y - a.y) * b.tx) / d;
    return [(a.x + a.tx * t) / W, (a.y + a.ty * t) / H];
  }) as Quad;
  return o.every((p, i) => Math.hypot((p[0] - q[i][0]) * W, (p[1] - q[i][1]) * H) < 30) && isConvex(o)
    ? o
    : q;
}
