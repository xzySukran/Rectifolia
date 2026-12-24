import { clamp, type Bend, type Raster } from './geometry';
import { clean } from './clean';
import { COL_BASIS, ROW_BASIS, displace, dot, warp, type Placement } from './warp';

/** Tebak arah halaman (kelipatan 90 derajat) dan sisa miring dari arah barisnya. */
export function analyze(
  img: Raster,
  p: Placement & { found: boolean | null },
): { skew: number; turn: number } {
  const o = clean(warp(img, { quad: p.quad }, 1100), 'gray'),
    w = o.width,
    h = o.height,
    D = o.data,
    B = new Uint8Array(w * h),
    K = new Uint8Array(w * h),
    mx = Math.round(w * 0.02),
    my = Math.round(h * 0.02);
  for (let y = my; y < h - my; y++)
    for (let x = mx; x < w - mx; x++) if (D[(y * w + x) * 4] < 150) B[y * w + x] = 1;
  /* buang garis tabel dan bidang gelap: hanya teks yang dihitung */
  const kill = (n: number, m: number, at: (a: number, b: number) => number) => {
    for (let a = 0; a < n; a++)
      for (let b = 0, s = -1; b <= m; b++) {
        const on = b < m && B[at(a, b)];
        if (on && s < 0) s = b;
        else if (!on && s >= 0) {
          if (b - s > 70) for (let k = s; k < b; k++) K[at(a, k)] = 1;
          s = -1;
        }
      }
  };
  kill(h, w, (a, b) => a * w + b);
  kill(w, h, (a, b) => b * w + a);
  let X: number[] = [],
    Y: number[] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (B[y * w + x] && !K[y * w + x]) {
        X.push(x);
        Y.push(y);
      }
  const none = { skew: 0, turn: 0 };
  if (X.length < 400 || X.length > w * h * 0.3) return none;
  const R = Math.ceil(Math.hypot(w, h)),
    prof = (X: number[], Y: number[], a: number, st = 1, bin = 1) => {
      const c = Math.cos(a),
        s = Math.sin(a),
        H = new Float64Array(2 * R + 4);
      for (let i = 0; i < X.length; i += st) H[((Y[i] * c - X[i] * s + R) / bin) | 0]++;
      return H;
    };
  const st = Math.max(1, (X.length / 25000) | 0),
    score = (X: number[], Y: number[], a: number) => {
      const H = prof(X, Y, a, st, 2);
      let t = 0;
      for (let i = 1; i < H.length; i++) t += (H[i] - H[i - 1]) ** 2;
      return t;
    },
    lim = ((p.found === false ? 44 : 7) * Math.PI) / 180,
    D1 = Math.PI / 180;
  const best = (X: number[], Y: number[]) => {
    let b = 0,
      bv = score(X, Y, 0),
      sum = 0,
      n = 0;
    for (let a = -lim; a <= lim + 1e-9; a += D1 / 2) {
      const v = score(X, Y, a);
      sum += v;
      n++;
      if (v > bv) {
        bv = v;
        b = a;
      }
    }
    for (let k = -5, c = b; k <= 5; k++) {
      const v = score(X, Y, c + (k * D1) / 10);
      if (v > bv) {
        bv = v;
        b = c + (k * D1) / 10;
      }
    }
    return { a: b, v: bv, r: bv / (sum / n) };
  };
  const X2 = Y.map((y) => h - 1 - y),
    Y2 = X,
    A = best(X, Y),
    V = best(X2, Y2);
  let ar = 0,
    U = A,
    px = X,
    py = Y;
  if (V.v > A.v * 2.5) {
    ar = 1;
    U = V;
    px = X2;
    py = Y2;
  }
  /* huruf Latin punya lebih banyak bagian di atas badan huruf daripada di bawah */
  const H = prof(px, py, U.a),
    pk = [...H].sort((a, b) => b - a)[Math.floor(R * 0.05)] || 1;
  let up = 0,
    dn = 0,
    n = 0;
  for (let i = 0, s = -1; i < H.length; i++) {
    const on = H[i] > pk * 0.04;
    if (on && s < 0) s = i;
    else if (!on && s >= 0) {
      const L = i - s;
      if (L >= 7 && L < 70) {
        let m = 0;
        for (let k = s; k < i; k++) m = Math.max(m, H[k]);
        let a = s,
          b = i - 1;
        while (H[a] < m * 0.5) a++;
        while (H[b] < m * 0.5) b--;
        let u = 0,
          d = 0;
        for (let k = s; k < a; k++) u += H[k];
        for (let k = b + 1; k < i; k++) d += H[k];
        up += u / m;
        dn += d / m;
        n++;
      }
      s = -1;
    }
  }
  if (n >= 3 && dn > up * 1.2) ar += 2;
  return { skew: U.r > 1.15 && Math.abs(U.a) > 0.002 ? U.a : 0, turn: ar };
}
type Blob2 = {
  id: number;
  c: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  next?: Blob2;
  prev?: Blob2;
  cost?: number;
};
type Group = { pts: number[][]; w: number };
/** Kelompokkan piksel yang bersentuhan. */
function components(M: Uint8Array, w: number, h: number) {
  const Lb = new Int32Array(w * h),
    st = new Int32Array(w * h),
    out: Blob2[] = [];
  for (let s = 0; s < w * h; s++) {
    if (!M[s] || Lb[s]) continue;
    const id = out.length + 1;
    let n = 0,
      c = 0,
      x0 = w,
      x1 = 0,
      y0 = h,
      y1 = 0;
    st[n++] = s;
    Lb[s] = id;
    while (n) {
      const i = st[--n],
        x = i % w,
        y = (i / w) | 0;
      c++;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      for (let b = -1; b < 2; b++)
        for (let a = -1; a < 2; a++) {
          const X = x + a,
            Y = y + b;
          if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
          const j = Y * w + X;
          if (M[j] && !Lb[j]) {
            Lb[j] = id;
            st[n++] = j;
          }
        }
    }
    out.push({ id, c, x0, x1, y0, y1 });
  }
  return { Lb, out };
}
/** Eliminasi Gauss dengan pivot. */
function solve(A: number[][], b: number[]) {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    [A[i], A[p]] = [A[p], A[i]];
    [b[i], b[p]] = [b[p], b[i]];
    for (let r = i + 1; r < n; r++) {
      const f = A[r][i] / A[i][i];
      for (let c = i; c < n; c++) A[r][c] -= f * A[i][c];
      b[r] -= f * b[i];
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    for (let c = i + 1; c < n; c++) b[i] -= A[i][c] * b[c];
    b[i] /= A[i][i];
  }
  return b;
}
/* tiap kelompok titik harus jatuh di satu garis lurus: kuadrat terkecil yang tahan titik menyimpang */
function straightFit(
  groups: Group[],
  basis: (x: number, y: number) => number[],
  ridge: number[],
  tol: number,
): number[] {
  const n = ridge.length;
  let co: number[] | null = null;
  for (let t = 0; t < 6; t++) {
    const A = ridge.map((r, i) => ridge.map((_, j) => (i === j ? r : 0))),
      b = ridge.map(() => 0);
    for (const g of groups) {
      const R = g.pts.map((p) => ({ B: basis(p[0], p[1]), t: p[2], k: 1 }));
      if (co) {
        const v = R.map((r) => r.t + dot(co!, r.B)),
          md = [...v].sort((x, y) => x - y)[v.length >> 1];
        R.forEach((r, i) => (r.k = 1 / (1 + ((v[i] - md) / tol) ** 2)));
      }
      const K = R.reduce((s, r) => s + r.k, 0),
        mB = ridge.map((_, i) => R.reduce((s, r) => s + r.k * r.B[i], 0) / K),
        mt = R.reduce((s, r) => s + r.k * r.t, 0) / K,
        wt = g.w / R.length;
      for (const r of R)
        for (let i = 0; i < n; i++) {
          const di = (r.B[i] - mB[i]) * r.k * wt;
          b[i] -= di * (r.t - mt);
          for (let j = 0; j < n; j++) A[i][j] += di * (r.B[j] - mB[j]);
        }
    }
    co = solve(A, b);
  }
  return co!;
}
/** Hitung lengkung halaman dari baris teks, garis tabel, dan margin. null bila teksnya terlalu sedikit. */
export function dewarp(img: Raster, p: Placement): Bend | null {
  const o = clean(warp(img, { ...p, bend: null }, 1400), 'gray'),
    w = o.width,
    h = o.height,
    D = o.data,
    N = w * h,
    B = new Uint8Array(N),
    RH = new Uint8Array(N),
    RV = new Uint8Array(N),
    mg = Math.round(w * 0.012);
  for (let y = mg; y < h - mg; y++)
    for (let x = mg; x < w - mg; x++) if (D[(y * w + x) * 4] < 140) B[y * w + x] = 1;
  const run = (n: number, m: number, at: (a: number, b: number) => number, M: Uint8Array, L: number) => {
    for (let a = 0; a < n; a++)
      for (let b = 0, s = -1; b <= m; b++) {
        const on = b < m && B[at(a, b)];
        if (on && s < 0) s = b;
        else if (!on && s >= 0) {
          if (b - s >= L) for (let k = s; k < b; k++) M[at(a, k)] = 1;
          s = -1;
        }
      }
  };
  run(h, w, (a, b) => a * w + b, RH, Math.round(w * 0.032));
  run(w, h, (a, b) => b * w + a, RV, Math.round(w * 0.032));
  const nx = (x: number) => (x / w) * 2 - 1,
    ny = (y: number) => (y / h) * 2 - 1,
    rows: Group[] = [],
    cols: Group[] = [],
    ends: { l: number; r: number; y: number; yr: number }[] = [];
  /* garis tabel dan garis bawah */
  const rule = (M: Uint8Array, vert: boolean) => {
    const { Lb, out } = components(M, w, h);
    for (const c of out) {
      const L = vert ? c.y1 - c.y0 + 1 : c.x1 - c.x0 + 1,
        T = c.c / L;
      if (L < w * 0.07 || T > w * 0.008) continue;
      const s = new Float64Array(L),
        n = new Float64Array(L);
      for (let y = c.y0; y <= c.y1; y++)
        for (let x = c.x0; x <= c.x1; x++)
          if (Lb[y * w + x] === c.id) {
            const k = vert ? y - c.y0 : x - c.x0;
            s[k] += vert ? x : y;
            n[k]++;
          }
      const P: number[][] = [];
      for (let k = 2; k < L - 2; k += Math.max(4, (L / 60) | 0))
        if (n[k] && n[k] < w * 0.014) {
          const v = s[k] / n[k];
          P.push(vert ? [nx(v), ny(c.y0 + k), nx(v)] : [nx(c.x0 + k), ny(v), ny(v)]);
        }
      if (P.length > 5) {
        (vert ? cols : rows).push({ pts: P, w: (L / w) * 1.5 });
        if (!vert) {
          const yy = P[0][1],
            ye = P[P.length - 1][1];
          ends.push({ l: c.x0, r: c.x1, y: ((yy + 1) * h) / 2, yr: ((ye + 1) * h) / 2 });
        }
      }
    }
  };
  rule(RH, false);
  rule(RV, true);
  for (let i = 0; i < N; i++) if (RH[i] || RV[i]) B[i] = 0;
  /* huruf dirangkai menjadi baris, garis dasarnya diambil dari bagian bawah huruf */
  let cs = components(B, w, h).out.filter(
    (c) => c.c >= 6 && c.y1 - c.y0 >= w * 0.004 && c.y1 - c.y0 < w * 0.05 && c.x1 - c.x0 < w * 0.12,
  );
  if (cs.length < 40) return null;
  const hs2 = cs.map((c) => c.y1 - c.y0 + 1).sort((a, b) => a - b),
    mh = hs2[(hs2.length * 0.5) | 0];
  cs = cs.filter((c) => c.y1 - c.y0 + 1 >= mh * 0.55 && c.y1 - c.y0 + 1 < mh * 3).sort((a, b) => a.x0 - b.x0);
  for (const c of cs) {
    let bd = 1e9;
    for (const e of cs) {
      if (e === c || e.x0 <= c.x0 || e.x1 <= c.x1) continue;
      const gap = e.x0 - c.x1;
      if (gap > mh * 2.6) break;
      const ov = Math.min(c.y1, e.y1) - Math.max(c.y0, e.y0),
        hm = Math.min(c.y1 - c.y0, e.y1 - e.y0);
      if (ov < hm * 0.55) continue;
      const dd = Math.max(gap, 0) + Math.abs(c.y1 - e.y1) * 1.5;
      if (dd < bd) {
        bd = dd;
        c.next = e;
      }
    }
  }
  for (const c of cs)
    if (c.next) {
      const e = c.next,
        dd = Math.max(e.x0 - c.x1, 0) + Math.abs(c.y1 - e.y1) * 1.5;
      if (!e.prev || dd < e.cost!) {
        e.prev = c;
        e.cost = dd;
      }
    }
  for (const c of cs) {
    if (c.prev?.next === c) continue;
    const L = [c];
    let e = c;
    while (e.next?.prev === e) {
      e = e.next!;
      L.push(e);
    }
    if (L.length < 4) continue;
    const sp = e.x1 - c.x0;
    let P = L.map((z) => [(z.x0 + z.x1) / 2, z.y1]); /* garis dasar: buang huruf berekor seperti g dan y */
    for (let t = 0; t < 6 && P.length > 4; t++) {
      const n = P.length,
        quad = sp > w * 0.3,
        mx = c.x0 + sp / 2,
        A = [
          [0, 0, 0],
          [0, 0, 0],
          [0, 0, quad ? 0 : 1],
        ],
        b = [0, 0, 0];
      for (const [x, y] of P) {
        const X = (x - mx) / sp,
          v = [1, X, quad ? X * X : 0];
        for (let i = 0; i < 3; i++) {
          b[i] += v[i] * y;
          for (let j = 0; j < 3; j++) A[i][j] += v[i] * v[j];
        }
      }
      for (let i = 0; i < 3; i++) A[i][i] += 1e-6;
      const s = solve(A, b),
        r = P.map(([x, y]) => {
          const X = (x - mx) / sp;
          return y - (s[0] + s[1] * X + (quad ? s[2] * X * X : 0));
        }),
        lim = Math.max(1.3, mh * (0.5 - 0.07 * t));
      const Q = P.filter((_, i) => r[i] < lim * 0.8 && r[i] > -lim * 1.3);
      if (Q.length < 4) break;
      P = Q;
    }
    if (L.length >= 6) ends.push({ l: c.x0, r: e.x1, y: (c.y0 + c.y1) / 2, yr: (e.y0 + e.y1) / 2 });
    if (sp > mh * 7 && P.length >= 5) rows.push({ pts: P.map(([x, y]) => [nx(x), ny(y), ny(y)]), w: sp / w });
  }
  const long = rows.filter((r) => r.w > 0.12);
  if (long.length < 5) return null;
  const tolY = (2.2 / h) * 2,
    f = straightFit(rows, ROW_BASIS, [0.0002, 0.002, 0.004, 0.002, 0.004, 0.01, 0.006, 0.01], tolY);
  /* margin kiri dan kanan paragraf */
  const near = (key: 'l' | 'r', yk: 'y' | 'yr') => {
    let pool: number[][] = ends.map((e) => [e[key], e[yk]]);
    for (let n = 0; n < 4; n++) {
      let best: number[][] = [];
      for (let i = 0; i < pool.length; i++)
        for (let j = 0; j < pool.length; j++) {
          const a = pool[i],
            b = pool[j];
          if (b[1] - a[1] < h * 0.06) continue;
          const s = (b[0] - a[0]) / (b[1] - a[1]);
          if (Math.abs(s) > 0.12) continue;
          const inl = pool.filter((c) => Math.abs(c[0] - a[0] - s * (c[1] - a[1])) < mh * 0.17);
          if (inl.length > best.length) best = inl;
        }
      if (best.length < 4) break;
      const ys = best.map((b) => b[1]),
        L = Math.max(...ys) - Math.min(...ys);
      if (L > h * 0.05)
        cols.push({
          pts: best.map((b) => [nx(b[0]), ny(b[1]), nx(b[0])]),
          w: (L / h) * Math.min(2, best.length / 4),
        });
      pool = pool.filter((c) => !best.includes(c));
    }
  };
  near('l', 'y');
  near('r', 'yr');
  const cov = cols.reduce((s, c) => s + c.w, 0),
    g = cov > 0.12 ? straightFit(cols, COL_BASIS, [0.0005, 0.01, 0.02, 0.04], (2.5 / w) * 2) : [0, 0, 0, 0];
  const xs = rows.flatMap((r) => r.pts.map((a) => a[0])),
    ys = rows.flatMap((r) => r.pts.map((a) => a[1])),
    d: Bend = {
      rows: f,
      cols: g,
      sx: 1,
      sy: 1,
      x0: Math.max(-1, Math.min(...xs)),
      x1: Math.min(1, Math.max(...xs)),
      y0: Math.min(...ys),
      y1: Math.max(...ys),
    };
  /* pengaman: semua huruf harus tetap berada di dalam halaman */
  let ex = 0,
    ey = 0;
  for (const c of cs)
    for (const [X, Y] of [
      [c.x0, c.y0],
      [c.x1, c.y1],
    ]) {
      const x = nx(X),
        y = ny(Y),
        b = displace(d, x, y);
      ex = Math.max(ex, Math.abs(x + b[0]));
      ey = Math.max(ey, Math.abs(y + b[1]));
    }
  d.sx = Math.max(1, ex / 0.955);
  d.sy = Math.max(1, ey / 0.98);
  for (let y = -1; y <= 1; y += 0.2)
    for (let x = -1; x <= 1; x += 0.2) {
      const b = displace(d, x, y);
      if (!(Math.abs(b[0]) < 0.16 && Math.abs(b[1]) < 0.16)) return null;
    }
  return d;
}
