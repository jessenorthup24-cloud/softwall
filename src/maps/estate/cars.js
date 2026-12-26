// The cars of the estate. No make and no badge: the bodies are drawn here. A body is a skin over ribs, close enough together that light runs along it
// in one line; the arches are cut out of it, the wheels are turned and spoked. Everything finer than that (lamps, glass, gaps between the panels, grilles)
// is worked out per pixel from where on the car the pixel is, so it stays sharp however close one stands. The paint has a clear coat over it: what that
// shows is the sky outdoors, and in the garage the garage: its walls, its doors and the honeycomb of light tubes on its ceiling.
import * as THREE from 'three';
import { G } from '../../core/ctx.js';
import { litMaterial } from '../../core/materials.js';
const PI = Math.PI,
  mix = (a, b, t) => a + (b - a) * t,
  clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** the honeycomb on the garage ceiling: side of a cell, a corner of it, how many. props.js hangs the tubes, the paint mirrors them */
export const HEX = { r: 0.62, x: 17.35, z: 0.55, cols: 8, rows: 5, y: 2.68 };
export function hexEdges() {
  const out = new Map(),
    w = HEX.r * 1.5,
    h = HEX.r * Math.sqrt(3);
  for (let i = 0; i < HEX.cols; i++)
    for (let j = 0; j < HEX.rows; j++) {
      const cx = HEX.x + i * w,
        cz = HEX.z + j * h + (i % 2 ? h / 2 : 0);
      if (cz > 7.2) continue;
      for (let k = 0; k < 6; k++) {
        const p = q => [cx + Math.cos((q * PI) / 3) * HEX.r, cz + Math.sin((q * PI) / 3) * HEX.r],
          a = p(k),
          b = p(k + 1),
          m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        out.set(m.map(v => v.toFixed(2)).join(), { x: m[0], z: m[1], a: Math.atan2(-(b[1] - a[1]), b[0] - a[0]) });
      }
    }
  return [...out.values()];
}
// ───────────────────────── shapes. Tables along the car, front first; everything is half a car
const SPEC = {
  super: {
    kind: 0,
    z: [2.31, 2.27, 2.16, 1.95, 1.62, 1.36, 1.0, 0.6, 0.1, -0.4, -0.8, -1.1, -1.36, -1.72, -2.02, -2.2, -2.27],
    W: [0.7, 0.8, 0.895, 0.972, 1.0, 1.0, 0.965, 0.925, 0.912, 0.925, 0.972, 1.01, 1.02, 1.008, 0.97, 0.93, 0.89], // half width at the crease
    sill: [0.165, 0.15, 0.14, 0.135, 0.13, 0.13, 0.13, 0.135, 0.14, 0.14, 0.14, 0.145, 0.15, 0.165, 0.2, 0.235, 0.255],
    crease: [0.36, 0.4, 0.47, 0.62, 0.748, 0.776, 0.715, 0.62, 0.605, 0.65, 0.735, 0.8, 0.818, 0.8, 0.755, 0.722, 0.7],
    cx: [0.5, 0.58, 0.665, 0.72, 0.765, 0.775, 0.76, 0.74, 0.735, 0.75, 0.775, 0.795, 0.8, 0.79, 0.76, 0.73, 0.69], // the crest over the wheels
    cy: [0.43, 0.475, 0.562, 0.712, 0.826, 0.852, 0.812, 0.752, 0.752, 0.815, 0.88, 0.925, 0.94, 0.925, 0.89, 0.86, 0.832],
    mid: [0.435, 0.47, 0.522, 0.595, 0.67, 0.705, 0.74, 0.77, 0.8, 0.83, 0.845, 0.845, 0.842, 0.838, 0.842, 0.85, 0.835],
    tuck: [0, 0, 0.0, 0.0, 0.0, 0.0, 0.04, 0.075, 0.07, 0.05, 0.03, 0, 0, 0.0, 0.01, 0.02, 0.02],
    top: {
      z: [1.1, 0.96, 0.72, 0.42, 0.12, -0.12, -0.4, -0.75, -1.1, -1.5, -1.85, -2.05],
      base: [0.66, 0.7, 0.735, 0.757, 0.768, 0.77, 0.768, 0.752, 0.72, 0.66, 0.58, 0.52],
      roof: [0.62, 0.61, 0.59, 0.555, 0.52, 0.505, 0.5, 0.5, 0.5, 0.48, 0.45, 0.42],
      y: [0.735, 0.785, 0.885, 1.0, 1.09, 1.125, 1.133, 1.105, 1.03, 0.935, 0.87, 0.845],
      foot: [0.69, 0.7, 0.71, 0.715, 0.725, 0.735, 0.755, 0.785, 0.8, 0.81, 0.815, 0.815],
    },
    axle: [1.36, -1.36],
    R: [0.345, 0.36],
    tyre: [0.25, 0.32],
    arch: [0.392, 0.408],
    track: [0.98, 1.0],
    rim: 0.262,
  },
  suv: {
    kind: 1,
    z: [2.5, 2.47, 2.38, 2.2, 1.9, 1.5, 1.05, 0.5, -0.2, -0.9, -1.5, -1.95, -2.25, -2.4, -2.46],
    W: [0.86, 0.93, 0.975, 1.0, 1.01, 1.012, 1.0, 0.992, 0.99, 0.995, 1.01, 1.008, 0.985, 0.95, 0.9],
    sill: [0.44, 0.42, 0.39, 0.37, 0.36, 0.36, 0.36, 0.36, 0.36, 0.36, 0.36, 0.37, 0.4, 0.45, 0.5],
    crease: [0.8, 0.85, 0.9, 0.95, 0.98, 1.0, 1.01, 1.015, 1.02, 1.03, 1.04, 1.045, 1.04, 1.03, 1.0],
    cx: [0.74, 0.8, 0.85, 0.875, 0.9, 0.91, 0.905, 0.9, 0.9, 0.9, 0.9, 0.895, 0.875, 0.85, 0.8],
    cy: [0.95, 1.0, 1.045, 1.085, 1.115, 1.135, 1.145, 1.13, 1.13, 1.135, 1.14, 1.145, 1.14, 1.12, 1.09],
    mid: [0.97, 1.02, 1.065, 1.105, 1.135, 1.155, 1.165, 1.15, 1.15, 1.15, 1.15, 1.15, 1.15, 1.13, 1.1],
    tuck: [0, 0, 0, 0.0, 0.0, 0, 0.025, 0.04, 0.04, 0.035, 0, 0, 0, 0, 0],
    top: {
      z: [1.12, 1.0, 0.72, 0.4, 0.1, -0.3, -0.9, -1.5, -1.95, -2.2, -2.33, -2.42],
      base: [0.84, 0.86, 0.88, 0.885, 0.885, 0.885, 0.885, 0.88, 0.87, 0.85, 0.83, 0.8],
      roof: [0.8, 0.79, 0.765, 0.74, 0.725, 0.72, 0.72, 0.715, 0.71, 0.71, 0.73, 0.75],
      y: [1.13, 1.2, 1.42, 1.64, 1.77, 1.835, 1.86, 1.85, 1.82, 1.77, 1.55, 1.12],
      foot: [1.09, 1.09, 1.09, 1.09, 1.09, 1.09, 1.09, 1.09, 1.09, 1.09, 1.08, 1.05],
    },
    axle: [1.52, -1.5],
    R: [0.405, 0.405],
    tyre: [0.28, 0.28],
    arch: [0.462, 0.462],
    track: [0.985, 0.985],
    rim: 0.29,
  },
};
// a curve through a table: no overshoot (Fritsch and Carlson)
function curve(X, Y) {
  const n = X.length,
    d = [],
    m = [];
  for (let i = 0; i + 1 < n; i++) d.push((Y[i + 1] - Y[i]) / (X[i + 1] - X[i]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]));
  return x => {
    let i = 0;
    while (i < n - 2 && (X[0] > X[1] ? x < X[i + 1] : x > X[i + 1])) i++;
    const h = X[i + 1] - X[i],
      t = clamp((x - X[i]) / h, 0, 1),
      a = t * t,
      b = a * t;
    return (2 * b - 3 * a + 1) * Y[i] + (b - 2 * a + t) * h * m[i] + (3 * a - 2 * b) * Y[i + 1] + (b - a) * h * m[i + 1];
  };
}
// parts, for the shader
const BODY = 0,
  CABIN = 1,
  TYRE = 2,
  RIM = 3,
  TRIM = 4,
  DISC = 5,
  CALIPER = 6,
  LINER = 7,
  PIPE = 8;
class Shell {
  constructor() {
    this.p = [];
    this.n = [];
    this.l = []; // where on the car, and how far up its rib
    this.k = []; // part, kind
    this.c = [];
    this.i = [];
  }
  /** a grid of points [x, y, z, s] with normals from its neighbours; hole(i, j): leave this square out */
  grid(R, part, o = {}) {
    const m = R.length,
      n = R[0].length,
      f = this.p.length / 3,
      at = (i, j) => R[clamp(i, 0, m - 1)][o.ring ? (j + n - 1) % (n - 1) : clamp(j, 0, n - 1)];
    for (let i = 0; i < m; i++)
      for (let j = 0; j < n; j++) {
        const a = at(i - 1, j),
          b = at(i + 1, j),
          c = at(i, j - 1),
          d = at(i, j + 1),
          u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
          v = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
        let q = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const l = Math.hypot(...q);
        q = l < 1e-9 ? o.up || [0, 1, 0] : q.map(w => ((o.flip ? -1 : 1) * w) / l);
        const P = R[i][j];
        if (P.n) q = P.n;
        this.point(P, q, part, o.c);
      }
    for (let i = 0; i + 1 < m; i++)
      for (let j = 0; j + 1 < n; j++) {
        if (o.hole?.(i, j)) continue;
        const a = f + i * n + j,
          b = a + n;
        o.flip ? this.i.push(a, a + 1, b, a + 1, b + 1, b) : this.i.push(a, b, a + 1, a + 1, b, b + 1);
      }
  }
  point(P, q, part, c) {
    this.p.push(P[0], P[1], P[2]);
    this.n.push(...q);
    this.l.push(P[0], P[1], P[2], P[3] || 0);
    this.k.push(part, this.kind);
    this.c.push(...(c || this.paint));
    return this.p.length / 3 - 1;
  }
  /** a flat piece with thickness: outline [[x, z]...] at height y, h thick */
  slab(L, y, h, part) {
    const n = L.length,
      top = L.map(([x, z]) => this.point([x, y + h, z], [0, 1, 0], part)),
      low = L.map(([x, z]) => this.point([x, y, z], [0, -1, 0], part));
    for (const T of THREE.ShapeUtils.triangulateShape(L.map(q => new THREE.Vector2(...q)), [])) {
      const A = L[T[0]], B = L[T[1]], C = L[T[2]],
        up = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) < 0;
      this.i.push(top[T[0]], top[T[up ? 1 : 2]], top[T[up ? 2 : 1]], low[T[0]], low[T[up ? 2 : 1]], low[T[up ? 1 : 2]]);
    }
    let area = 0;
    for (let i = 0; i < n; i++) area += L[i][0] * L[(i + 1) % n][1] - L[(i + 1) % n][0] * L[i][1];
    for (let i = 0; i < n; i++) {
      const a = L[i],
        b = L[(i + 1) % n],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
        s = area > 0 ? 1 : -1,
        q = [(s * (b[1] - a[1])) / l, 0, (-s * (b[0] - a[0])) / l],
        f = [[a, y], [b, y], [b, y + h], [a, y + h]].map(([p, v]) => this.point([p[0], v, p[1]], q, part));
      s > 0 ? this.i.push(f[0], f[2], f[1], f[0], f[3], f[2]) : this.i.push(f[0], f[1], f[2], f[0], f[2], f[3]);
    }
  }
  /** a body turned about the axis x through (y, z): L = [[distance along x, radius]...] */
  turn(x0, y, z, side, L, part, seg, c) {
    const R = L.map(([x, r]) =>
      Array.from({ length: seg + 1 }, (_, j) => {
        const a = (j / seg) * 2 * PI;
        return [x0 + side * x, y + Math.cos(a) * r, z + Math.sin(a) * r, r];
      }),
    );
    this.grid(R, part, { ring: true, flip: side < 0, c });
  }
  box(cx, cy, cz, w, h, d, part, rot = 0, c) {
    // turned about x
    const C = Math.cos(rot),
      S = Math.sin(rot);
    for (const [ax, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) {
      const u = (ax + 1) % 3,
        v = (ax + 2) % 3,
        H = [w / 2, h / 2, d / 2],
        nn = [0, 0, 0];
      nn[ax] = s;
      const f = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
        const q = [0, 0, 0];
        q[ax] = s * H[ax];
        q[u] = a * H[u];
        q[v] = b * H[v];
        return this.point([cx + q[0], cy + q[1] * C - q[2] * S, cz + q[1] * S + q[2] * C], [nn[0], nn[1] * C - nn[2] * S, nn[1] * S + nn[2] * C], part, c);
      });
      s > 0 ? this.i.push(f[0], f[1], f[2], f[0], f[2], f[3]) : this.i.push(f[0], f[2], f[1], f[0], f[3], f[2]);
    }
  }
}
// points of a rib, smooth between them
function rib(P, n) {
  const out = [],
    m = P.length - 1;
  for (let k = 0; k <= n; k++) {
    const t = (k / n) * m,
      i = Math.min(m - 1, Math.floor(t)),
      f = t - i,
      a = P[Math.max(0, i - 1)],
      b = P[i],
      c = P[i + 1],
      d = P[Math.min(m, i + 2)],
      q = u => 0.5 * (2 * b[u] + (c[u] - a[u]) * f + (2 * a[u] - 5 * b[u] + 4 * c[u] - d[u]) * f * f + (3 * b[u] - a[u] - 3 * c[u] + d[u]) * f * f * f);
    out.push([Math.max(0, q(0)), q(1), k / n]);
  }
  return out;
}
function model(S, k, fine) {
  const Q = SPEC[k.kind],
    kind = Q.kind,
    F = {};
  S.kind = kind;
  S.paint = k.c;
  for (const q of ['W', 'sill', 'crease', 'cx', 'cy', 'mid', 'tuck']) F[q] = curve(Q.z, Q[q]);
  const T = {};
  for (const q of ['base', 'roof', 'y', 'foot']) T[q] = curve(Q.top.z, Q.top[q]);
  const N = [16, 22, 32][fine],
    section = z => {
      const W = F.W(z),
        y0 = F.sill(z),
        y1 = F.crease(z),
        X = F.cx(z),
        Y = F.cy(z),
        t = F.tuck(z);
      return rib(
        [
          [W * 0.88, y0 + 0.002],
          [W * 0.95 - t * 0.2, y0 + 0.018],
          [W * 0.968 - t * 0.9, mix(y0, y1, 0.36)],
          [W * 0.988 - t * 0.75, mix(y0, y1, 0.7)],
          [W * 0.999, y1 - 0.03],
          [W * 0.994, y1 + 0.014],
          [mix(W, X, 0.42), mix(y1, Y, 0.66)],
          [X, Y],
          [X * 0.72, mix(Y, F.mid(z), 0.55)],
          [X * 0.36, mix(Y, F.mid(z), 0.94)],
          [0, F.mid(z)],
        ],
        N,
      );
    },
    z0 = Q.z[0],
    z1 = Q.z.at(-1),
    step = [0.085, 0.06, 0.036][fine],
    Z = [];
  // close together where it bends: at both ends
  for (let z = z0; z > z1; z -= z > z0 - 0.3 || z < z1 + 0.25 ? step * 0.45 : step) Z.push(z);
  Z.push(z1);
  const wheels = Q.axle.map((z, i) => ({ z, y: Q.R[i], r: Q.arch[i] })),
    inArch = (y, z) => wheels.find(w => Math.hypot(z - w.z, y - w.y) < w.r - 1e-4),
    ribs = Z.map(section);
  // how wide the body is at a height
  const wide = (z, y) => {
    const r = section(z);
    for (let i = 1; i < r.length; i++) if (r[i][1] >= y) return mix(r[i - 1][0], r[i][0], clamp((y - r[i - 1][1]) / (r[i][1] - r[i - 1][1] || 1), 0, 1));
    return 0;
  };
  for (const side of [1, -1]) {
    const cut = ribs.map((r, i) => r.map(p => (p[2] < 0.72 ? !!inArch(p[1], Z[i]) : false))),
      // how the uncut body lies there: the edge of an arch must not bend what is mirrored in it
      normal = (i, j) => {
        const A = ribs[Math.max(0, i - 1)][j],
          B = ribs[Math.min(ribs.length - 1, i + 1)][j],
          C = ribs[i][Math.max(0, j - 1)],
          D = ribs[i][Math.min(N, j + 1)],
          u = [B[0] - A[0], B[1] - A[1], Z[Math.min(ribs.length - 1, i + 1)] - Z[Math.max(0, i - 1)]],
          v = [D[0] - C[0], D[1] - C[1], 0],
          q = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
          l = -Math.hypot(...q) || 1;
        return [(side * -q[0]) / l, -q[1] / l, -q[2] / l].map(k => -k);
      },
      R = ribs.map((r, i) =>
        r.map(([x, y, s], j) => {
          let z = Z[i];
          const n = normal(i, j);
          if (cut[i][j]) {
            const w = inArch(y, z),
              d = Math.hypot(z - w.z, y - w.y) || 1;
            z = w.z + ((z - w.z) / d) * w.r;
            y = w.y + ((y - w.y) / d) * w.r;
            x = wide(z, y);
          }
          const P = [side * x, y, z, s];
          P.n = n;
          return P;
        }),
      );
    S.grid(R, BODY, { flip: side > 0, hole: (i, j) => cut[i][j] && cut[i + 1][j] && cut[i][j + 1] && cut[i + 1][j + 1] });
    for (const [i, w] of wheels.entries()) {
      // lip and liner of the arch
      const n = [14, 20, 36][fine],
        A = [];
      for (let q = 0; q <= n; q++) {
        const a = mix(-0.24, PI + 0.24, q / n),
          z = w.z + Math.cos(a) * w.r,
          y = w.y + Math.sin(a) * w.r,
          x = wide(z, y);
        A.push([[x - 0.003, w.r + 0.004], [x + 0.005, w.r - 0.002], [x + 0.003, w.r - 0.011], [x - 0.028, w.r - 0.014], [x - 0.42, w.r - 0.014], [x - 0.42, 0.06]].map(([u, r]) => [side * u, w.y + Math.sin(a) * r, w.z + Math.cos(a) * r, 0]));
      }
      S.grid(A.map(r => r.slice(0, 3)), kind ? TRIM : BODY, { flip: side > 0 });
      S.grid(A.map(r => r.slice(2)), LINER, { flip: side > 0 });
      // ── the wheel
      const t = Q.tyre[i],
        rr = Q.R[i],
        rm = Q.rim + (i ? 0.012 : 0),
        x0 = side * (Q.track[i] - t),
        seg = [18, 24, 40][fine];
      S.turn(x0, w.y, w.z, side, [[0.01, rm - 0.01], [0.0, rm + 0.02], [0.004, rr - 0.03], [0.022, rr - 0.007], [0.05, rr], [t - 0.05, rr], [t - 0.022, rr - 0.007], [t - 0.004, rr - 0.03], [t, rm + 0.034], [t - 0.004, rm + 0.012], [t - 0.012, rm]], TYRE, seg);
      S.turn(x0, w.y, w.z, side, [[t - 0.012, rm + 0.002], [t - 0.002, rm - 0.001], [t - 0.004, rm - 0.012], [t - 0.03, rm - 0.02], [t - 0.12, rm - 0.032], [0.03, rm - 0.03]], RIM, seg);
      // the disc and what grips it
      S.turn(x0, w.y, w.z, side, [[t - 0.135, 0.0], [t - 0.135, 0.075], [t - 0.12, 0.08], [t - 0.12, rm - 0.055], [t - 0.15, rm - 0.054]], DISC, seg);
      for (const a of [0.5, 0.75, 1.0]) S.box(x0 + side * (t - 0.118), w.y + Math.sin(a) * (rm - 0.085), w.z - Math.cos(a) * (rm - 0.085) * (i ? -1 : 1), 0.055, 0.075, 0.1, CALIPER, i ? a - PI / 2 + PI : -(a - PI / 2), k.brake);
      // spokes: five pairs that split towards the rim. The face lies deeper in the middle
      const L0 = [3, 5, 8][fine],
        arms = kind ? 6 : 5;
      for (let q = 0; q < arms; q++)
        for (const s of [-1, 1]) {
          const a = (q / arms) * 2 * PI + 0.3,
            L = L0,
            G1 = [];
          for (let j = 0; j <= L; j++) {
            const f = j / L,
              r = mix(0.035, rm - 0.012, f),
              g = a + s * mix(0.05, kind ? 0.2 : 0.235, f ** 1.15),
              hw = mix(0.021, 0.0125, f) * (kind ? 1.35 : 1),
              dx = t - 0.012 - 0.052 * Math.cos((f * PI) / 2) ** 1.3 - 0.004,
              c = Math.cos(g),
              n1 = Math.sin(g),
              pt = (u, x) => [x0 + side * x, w.y + c * r - n1 * u, w.z + n1 * r + c * u, r];
            G1.push([pt(-hw * 1.15, dx - 0.045), pt(-hw, dx - 0.006), pt(-hw * 0.8, dx), pt(hw * 0.8, dx), pt(hw, dx - 0.006), pt(hw * 1.15, dx - 0.045)]);
          }
          S.grid(G1, RIM, { flip: side > 0 });
        }
      S.turn(x0, w.y, w.z, side, [[t - 0.075, 0.062], [t - 0.062, 0.056], [t - 0.056, 0.034], [t - 0.046, 0.03], [t - 0.043, 0.0]], RIM, 20);
    }
    // ── the cabin
    const TZ = [];
    for (let z = Q.top.z[0]; z > Q.top.z.at(-1); z -= step) TZ.push(z);
    TZ.push(Q.top.z.at(-1));
    S.grid(
      TZ.map(z => {
        const b = T.base(z),
          r = T.roof(z),
          y = T.y(z),
          f = T.foot(z),
          h = Math.max(0.001, y - f);
        return rib([[b * 1.01, f], [mix(b, r, 0.2), f + h * 0.3], [mix(b, r, 0.52), f + h * 0.62], [mix(b, r, 0.9), f + h * 0.88], [r * 0.93, f + h * 0.962], [r * 0.62, f + h * 0.99], [0, y + 0.004]], [12, 16, 26][fine]).map(([x, v, s]) => [side * x, v, z, s]);
      }),
      CABIN,
      { flip: side > 0 },
    );
  }
  // nose and tail are closed with a flat face, the shader puts grille and lamps on it
  for (const [z, d] of [[z0, 1], [z1, -1]]) {
    const L = section(z),
      ring = [...L.map(([x, y]) => [x, y]), ...L.slice(0, -1).reverse().map(([x, y]) => [-x, y])],
      f = S.point([0, (L[0][1] + L.at(-1)[1]) / 2, z + d * 0.004, 0.5], [0, 0, d], BODY);
    ring.forEach(([x, y]) => S.point([x, y, z, 0.5], [0, 0, d], BODY));
    for (let i = 1; i < ring.length; i++) d > 0 ? S.i.push(f, f + i, f + i + 1) : S.i.push(f, f + i + 1, f + i);
    d > 0 ? S.i.push(f, f + ring.length, f + 1) : S.i.push(f, f + 1, f + ring.length); // along the bottom
  }
  // the floor of the car, so that nobody looks through it
  S.slab([[-0.86, z0 - 0.35], [0.86, z0 - 0.35], [0.88, z1 + 0.3], [-0.88, z1 + 0.3]], kind ? 0.4 : 0.15, 0.02, LINER);
  const both = L => [...L, ...L.slice().reverse().map(([x, z]) => [-x, z])];
  if (!kind) {
    // blade under the nose, skirts, the diffuser with its fins, two pipes
    const edge = (a, b, o, n) => Array.from({ length: n + 1 }, (_, i) => { const z = mix(a, b, i / n); return [F.W(z) + o, z]; });
    S.slab(both([[0.36, z0 + 0.045], [0.68, z0 + 0.022], ...edge(z0 - 0.03, 1.79, 0.016, 9), [0.8, 1.79]]), 0.112, 0.016, TRIM);
    for (const s of [1, -1]) {
      S.slab([...edge(0.93, -0.92, 0.012, 14).map(([x, z]) => [s * x, z]), [s * 0.8, -0.92], [s * 0.8, 0.93]], 0.105, 0.03, TRIM);
      for (const x of [0.16, 0.36, 0.56]) S.box(s * x, 0.195, z1 + 0.13, 0.01, 0.12, 0.28, TRIM);
      // mirror: a stalk and a teardrop
      S.box(s * 0.84, 0.862, 0.56, 0.2, 0.012, 0.045, TRIM);
      const M = [];
      for (let i = 0; i <= 10; i++) {
        const a = (i / 10) * PI,
          r = Math.sin(a) ** 0.75;
        M.push(Array.from({ length: 17 }, (_, j) => [s * (1.0 + Math.cos((j / 16) * 2 * PI) * 0.1 * r), 0.905 + Math.sin((j / 16) * 2 * PI) * 0.055 * r, 0.565 - Math.cos(a) * (i < 5 ? -0.1 : 0.045) * -1, 0]));
      }
      S.grid(M, BODY, { ring: true, flip: s < 0 });
      const E = [];
      for (const [z, r] of [[z1 - 0.055, 0.052], [z1 - 0.06, 0.058], [z1 - 0.05, 0.062], [z1 + 0.12, 0.062]]) E.push(Array.from({ length: 21 }, (_, j) => [s * 0.1 + Math.cos((j / 20) * 2 * PI) * r, 0.375 + Math.sin((j / 20) * 2 * PI) * r, z, 0]));
      S.grid(E, PIPE, { ring: true, flip: true });
      S.grid(E.map((q, i) => q.map(([x, y, , w]) => [s * 0.1 + (x - s * 0.1) * 0.9, 0.375 + (y - 0.375) * 0.9, z1 - 0.055 + i * 0.05, w])), LINER, { ring: true });
    }
    S.slab([[-0.74, z1 - 0.012], [0.74, z1 - 0.012], [0.8, z1 + 0.34], [-0.8, z1 + 0.34]], 0.242, 0.014, TRIM);
    if (k.wing) {
      const n = 12,
        prof = [[0.0, 0.0], [0.06, 0.022], [0.16, 0.03], [0.28, 0.018], [0.34, 0.036], [0.28, 0.004], [0.14, 0.0], [0.0, 0.0]],
        RR = [];
      for (let i = 0; i <= n; i++) {
        const x = mix(-0.86, 0.86, i / n);
        RR.push(prof.map(([z, y]) => [x, 1.085 + y + 0.02 * (1 - (x / 0.86) ** 2), -1.93 - z, 0]));
      }
      S.grid(RR, TRIM, { flip: true });
      for (const s of [-1, 1]) {
        S.box(s * 0.86, 1.09, -2.1, 0.014, 0.13, 0.4, TRIM);
        S.box(s * 0.44, 0.97, -2.0, 0.016, 0.25, 0.1, TRIM, 0.35);
      }
    }
  } else {
    for (const s of [1, -1]) {
      S.box(s * 1.0, 0.36, 0.0, 0.16, 0.035, 2.0, TRIM); // running board
      S.box(s * 0.68, 1.885, -0.85, 0.035, 0.035, 2.1, TRIM);
      for (const z of [0.1, -0.85, -1.8]) S.box(s * 0.68, 1.86, z, 0.035, 0.05, 0.06, TRIM);
      S.box(s * 1.03, 1.17, 0.86, 0.12, 0.03, 0.05, TRIM);
      const M = [];
      for (let i = 0; i <= 8; i++) {
        const a = (i / 8) * PI,
          r = Math.sin(a) ** 0.4;
        M.push(Array.from({ length: 17 }, (_, j) => {
          const g = (j / 16) * 2 * PI,
            q = v => Math.sign(v) * Math.abs(v) ** 0.55;
          return [s * (1.14 + q(Math.cos(g)) * 0.09 * r), 1.24 + q(Math.sin(g)) * 0.1 * r, 0.86 + Math.cos(a) * 0.055, 0];
        }));
      }
      S.grid(M, BODY, { ring: true, flip: s > 0 });
    }
    S.box(0, 0.5, z1 + 0.02, 1.7, 0.16, 0.1, TRIM);
    S.slab(both([[0.4, z0 + 0.07], [0.8, z0 + 0.03], [0.96, z0 - 0.12], [0.94, z0 - 0.3]]), 0.4, 0.075, TRIM);
  }
}
const GLSL = /* glsl */ `
varying vec4 vCl; varying vec2 vCk; varying vec3 vCc; uniform sampler2D uSky; uniform vec4 uHex;
float coat, tubes;
float aa(float d){ return clamp(.5 - d/max(fwidth(d), 1e-5), 0., 1.); }
float rbox(vec2 p, vec2 h, float r){ vec2 q = abs(p)-h+r; return min(max(q.x,q.y),0.)+length(max(q,0.))-r; }
float seg(vec2 p, vec2 a, vec2 b, out float t){ vec2 u = b-a; t = clamp(dot(p-a,u)/dot(u,u),0.,1.); return length(p-a-u*t); }
float seg(vec2 p, vec2 a, vec2 b){ float t; return seg(p,a,b,t); }
float poly4(vec2 p, vec2 a, vec2 b, vec2 c, vec2 d){ vec2 v[4]; v[0]=a; v[1]=b; v[2]=c; v[3]=d; float m = dot(p-a,p-a), s = 1.; for(int i=0,j=3;i<4;j=i,i++){ vec2 e=v[j]-v[i], w=p-v[i]; vec2 q=w-e*clamp(dot(w,e)/dot(e,e),0.,1.); m=min(m,dot(q,q)); bvec3 k=bvec3(p.y>=v[i].y, p.y<v[j].y, e.x*w.y>e.y*w.x); if(all(k)||all(not(k))) s=-s; } return s*sqrt(m); }
// distance to the nearest edge of a honeycomb with cells of side 1
float comb(vec2 p){ const vec2 s = vec2(3., 1.7320508); vec2 a = mod(p, s)-s*.5, b = mod(p-s*.5, s)-s*.5; vec2 g = dot(a,a)<dot(b,b) ? a : b; g = abs(g); return .8660254 - max(g.y, dot(g, vec2(.8660254,.5))); }
vec3 skyAt(vec3 d, float lod){ float el=asin(clamp(d.y,-1.,1.)), u=atan(d.x,d.z)/6.2831853; return textureLod(uSky, vec2(u<0.?u+1.:u, clamp((el+.12)/1.62,.004,.996)), lod).rgb; }
// what stands round the car where a mirror would show it
vec3 around(vec3 p, vec3 r, float rough){
  bool in_ = p.x>16. && p.x<26. && p.z>-1. && p.z<8. && p.y<2.9;
  if(!in_){
    if(r.y > -.02){ vec3 s = skyAt(normalize(vec3(r.x,max(r.y,.004),r.z)), .5+rough*5.); s *= s;
      // the house stands to the north of the drive, white, its lamps lit
      float t = (8.-p.z)/min(r.z,-1e-4); if(r.z<0. && t>0.){ vec3 q=p+r*t; float w = smoothstep(.3,-.3,abs(q.x)-16.)*smoothstep(.2,-.2,q.y-6.6); vec3 c = vec3(.20,.15,.105)*(.55+.9*exp(-abs(q.y-1.6)*.9)); vec2 g=vec2(mod(q.x+1.4,2.75)-1.37, mod(q.y,3.)-1.4); c = mix(c, vec3(.75,.45,.2), aa(rbox(g,vec2(.7,.8),.02)-.0)*.8); s = mix(s,c,w); }
      return s; }
    float t = p.y/max(-r.y,.02); vec3 q = p+r*min(t,40.); return vec3(.07,.06,.055)*(.6+.4*sin(q.x*9.)*sin(q.z*9.));
  }
  vec3 lo = vec3(16.1,0.,-.9), hi = vec3(25.9,2.75,7.9), t3 = max((lo-p)/r, (hi-p)/r); float t = min(t3.x,min(t3.y,t3.z)); vec3 q = p+r*t;
  float up = q.y/2.75; vec3 c;
  if(t==t3.y){
    if(r.y>0.){ c = vec3(.105,.10,.092); vec2 h = (q.xz-uHex.xy)/uHex.z; float d = comb(h+vec2(1.5,.8660254))*uHex.z, fw = min(length(fwidth(q.xz)),.6), e = max(max(q.x-24.55, 16.75-q.x), max(q.z-7.0, .02-q.z)); d = max(d, e);
      tubes = smoothstep(.034+rough*.1+fw*.7,.012-fw*.7,d)*(.03/(.03+fw*.8)); c += vec3(1.,.93,.84)*(3.4*tubes + .34*exp(-max(d,0.)*7.)); }
    else c = vec3(.045,.047,.05)+.03*exp(-length(q.xz-p.xz));
  } else if(t==t3.z && r.z>0.){ c = vec3(.028,.021,.015)*(.7+.6*smoothstep(.2,.8,fract(q.y*6.))); c = mix(c, vec3(.11,.095,.07), step(abs(abs(q.x-21.)-2.25),2.25)<.5?1.:0.); }
  else { c = vec3(.20,.165,.115)*(.35+.75*up); if(t==t3.z) c = mix(c, vec3(.012), aa(rbox(q.xy-vec2(23.,1.35),vec2(1.6,.62),.02))); }
  return c;
}
`;
const ALBEDO = /* glsl */ `
  float P = vCk.x, K = vCk.y; vec3 L = vCl.xyz; float s = vCl.w, ax = abs(L.x); vec3 N = normalize(vN); vec2 side = vec2(L.z, L.y), plan = vec2(ax, L.z), face = vec2(ax, L.y);
  vec3 lamp = vec3(0.); coat = 1.; gloss = .2; gNg = N; gMetal = 0.; float shade = 1.;
  vec3 dark = vec3(.006); alb.rgb = vCc;
  float wall = smoothstep(.25,.45,abs(N.x)*(1.-smoothstep(.2,.6,abs(N.z)))), lidd = smoothstep(.35,.6,N.y); // which way this bit of the skin looks
  if(P < .5){
    if(K < .5){
      // doors, bonnet, engine lid, fuel cap: 4 mm of nothing between the panels
      float door = rbox(side-vec2(.09,.50), vec2(.585,.33), .09); float g = 0.;
      if(s < .62) g = max(g, aa(abs(door)-.0028));
      float hx = .40+.20*smoothstep(1.1,1.95,L.z)-.10*smoothstep(1.7,2.05,L.z);
      if(L.z>.98 && s>.5){ g = max(g, aa(abs(ax-hx)-.0026)*step(L.z,1.98)); g = max(g, aa(abs(L.z-1.98+.10*ax*ax)-.0026)*step(ax,hx)); }
      if(L.z<-1.72 && s>.5) g = max(g, aa(abs(ax-.60)-.0026));
      if(s>.45 && s<.8 && L.x>0.) g = max(g, aa(abs(length(vec2(L.z+1.02,(L.y-.80)*1.4))-.062)-.0022));
      alb.rgb = mix(alb.rgb, dark, g*.95); coat *= 1.-g*.9;
      // the scoop behind the door, slats in it
      float sc = poly4(side, vec2(-.60,.64), vec2(-.92,.665), vec2(-.955,.40), vec2(-.74,.33));
      if(s<.6){ float m = aa(sc), rim = aa(abs(sc)-.006); float sl = smoothstep(.35,.65,fract((L.y+L.z*.18)*21.)); alb.rgb = mix(alb.rgb, vec3(.012+.02*sl), m); coat *= 1.-m*.93; alb.rgb = mix(alb.rgb, vec3(.03), rim*.8); }
      // nose: three mouths with a honeycomb in them
      if(L.z>1.90 && N.z>.10){
        float a = poly4(face, vec2(.44,.185), vec2(.845,.195), vec2(.86,.385), vec2(.55,.315)), b = poly4(face, vec2(-.38,.18), vec2(.38,.18), vec2(.29,.275), vec2(-.29,.275)); float m = min(a,b), w = aa(m);
        float c = smoothstep(.10,.22,comb(face*62.)); alb.rgb = mix(alb.rgb, vec3(.020)*(1.-c)+.002, w); coat *= 1.-w*.92; alb.rgb = mix(alb.rgb, vec3(.01), aa(abs(m)-.005)); }
      // head lamps: a blade of glass, a line of light in its lower edge, three lenses
      if(L.z>1.45 && L.z<2.2 && s>.36){
        float t; float d = seg(plan, vec2(.885,1.60), vec2(.60,2.075), t) - mix(.030,.058,t)*(1.-.35*t*t); float w = aa(d);
        alb.rgb = mix(alb.rgb, vec3(.012), w); 
        float u; float e = seg(plan, vec2(.905,1.665), vec2(.655,2.085), u) - .0075; lamp += vec3(1.,.96,.9)*aa(e)*w*7.; lamp += vec3(1.,.95,.88)*exp(-max(e,0.)*70.)*w*.5;
        for(int i=0;i<3;i++){ vec2 q = mix(vec2(.80,1.735), vec2(.645,1.985), float(i)*.5); float r = length((plan-q)*vec2(1.,.92)); lamp += vec3(.9,.95,1.)*(smoothstep(.020,.012,r)*2.4)*w; alb.rgb = mix(alb.rgb, vec3(.35), aa(abs(r-.024)-.002)*w); }
      }
      // tail: dark panel, a red line right across it that thickens outwards
      if(L.z<-2.12){
        float pn = rbox(face-vec2(0.,.575), vec2(.80,.115), .05), w = aa(pn)*smoothstep(.2,.4,-N.z); float c = smoothstep(.10,.22,comb(face*58.)); alb.rgb = mix(alb.rgb, vec3(.022)*(1.-c)+.003, w); coat *= 1.-w*.9;
        float low = aa(L.y-.455)*smoothstep(.2,.4,-N.z); alb.rgb = mix(alb.rgb, vec3(.012), low); coat *= 1.-low*.7;
        float t; float d = seg(face, vec2(.0,.648), vec2(.80,.655), t)-mix(.004,.017,smoothstep(.45,.75,t)); lamp += vec3(1.,.035,.02)*aa(d)*5.5; lamp += vec3(1.,.03,.02)*exp(-max(d,0.)*38.)*.35*w;
        float hk = seg(face, vec2(.80,.655), vec2(.815,.575))-.015; lamp += vec3(1.,.035,.02)*aa(hk)*5.; }
    } else {
      float d1 = rbox(side-vec2(.50,.78), vec2(.50,.42), .08), d2 = rbox(side-vec2(-.53,.78), vec2(.50,.42), .08); float g = 0.;
      if(s<.66) g = max(aa(abs(d1)-.003), aa(abs(d2)-.003));
      if(L.z>1.08 && s>.6) g = max(g, aa(abs(ax-.80+.04*(L.z-1.))-.003));
      alb.rgb = mix(alb.rgb, dark, g); coat *= 1.-g*.9;
      if(s<.6){ float h = min(rbox(side-vec2(.12,1.0),vec2(.085,.013),.012), rbox(side-vec2(-.90,1.0),vec2(.085,.013),.012)); float w = aa(h); alb.rgb = mix(alb.rgb,vec3(.30),w); }
      if(L.z>2.05 && N.z>.12){ // grille of bright bars, lamps on both sides
        float gr = rbox(face-vec2(0.,.80), vec2(.50,.15), .05), w = aa(gr); float br = smoothstep(.30,.42,abs(fract(L.y*17.)-.5)*1.); alb.rgb = mix(alb.rgb, mix(vec3(.10,.10,.105),vec3(.003),br), w); coat = mix(coat,1.-br*.9,w); alb.rgb = mix(alb.rgb, vec3(.14), aa(abs(gr)-.009));
        float hl = rbox(face-vec2(.74,.845), vec2(.17,.062), .02), v = aa(hl); alb.rgb = mix(alb.rgb, vec3(.02), v); lamp += vec3(1.,.96,.9)*v*(aa(abs(L.y-.802)-.006)*6. + (smoothstep(.034,.022,length(face-vec2(.68,.853)))+smoothstep(.034,.022,length(face-vec2(.79,.853))))*2.2);
        float lo = aa(rbox(face-vec2(0.,.52), vec2(.74,.06), .03)); alb.rgb = mix(alb.rgb, vec3(.006), lo); coat *= 1.-lo; }
      if(L.z<-2.25){ float tl = rbox(face-vec2(.90,.88), vec2(.085,.17), .02), w = aa(tl); alb.rgb = mix(alb.rgb,vec3(.10,.002,.002),w); lamp += vec3(1.,.04,.02)*w*(1.2+3.*step(.5,fract(L.y*24.))); float bar = aa(rbox(face-vec2(0.,.98),vec2(.82,.012),.01)); lamp += vec3(1.,.04,.02)*bar*3.; }
      if(L.y<.47){ alb.rgb = vec3(.012); coat = .25; }
    }
  } else if(P < 1.5){ // glass, pillars, roof
    float w;
    if(K < .5){
      float A = L.z - mix(1.00,-.02,smoothstep(.70,1.09,L.y)); // the screen ends here on the side
      float sw = poly4(side, vec2(.90,.770), vec2(.10,1.075), vec2(-.42,1.075), vec2(-1.02,.865)); w = aa(sw)*step(s,.64);
      float ws = max(.665-s, max(-.10-L.z+.05*ax, L.z-1.05)); float rg = max(.70-s, max(L.z+.62, -1.72-L.z)); float sc = aa(ws); w = max(w, sc);
      float vis = aa(max(.06-L.z-.35*(1.09-L.y), .02-s)); w = max(w, vis*aa(.77+(.90-min(L.z,.9))*.0495-L.y)); // one dark visor from door to door
      float lv = aa(rg); float sl = smoothstep(.30,.5,fract(L.z*8.5)); // slats over the engine
      alb.rgb = mix(alb.rgb, vec3(.012), max(w,0.)); alb.rgb = mix(alb.rgb, vec3(.018)*sl+.002, lv); coat = mix(1.,.35+.65*sl,lv);
      float roof = aa(max(.665-s, max(L.z+.12, -.60-L.z))); alb.rgb = mix(alb.rgb, vec3(.012), roof);
      float ed = min(abs(sw)+step(.62,s), min(abs(ws),abs(rg))); alb.rgb = mix(alb.rgb, vec3(.004), aa(ed-.007)); 
    } else {
      float sw = poly4(side, vec2(.80,1.17), vec2(.22,1.70), vec2(-1.92,1.70), vec2(-2.08,1.17)); w = aa(sw)*step(s,.70); float post = min(min(abs(L.z+.02)-.035, abs(L.z+1.06)-.03), 1.); w *= 1.-aa(post);
      float ws = max(.70-s, max(.22-L.z, L.z-1.07)); float rw = max(.62-s, L.z+2.20); w = max(w, max(aa(ws), aa(max(rw, 1.18-L.y))));
      float sr = rbox(vec2(ax,L.z+.55), vec2(.46,.55), .08); w = max(w, aa(max(sr,.75-s)));
      alb.rgb = mix(alb.rgb, vec3(.010), w);
      alb.rgb = mix(alb.rgb, vec3(.32), aa(abs(sw)-.006)*step(s,.70));
    }
  } else if(P < 2.5){ alb.rgb = vec3(.016); gloss = .16; coat = .12; float r = s; float ang = atan(L.y-.35, L.z-(L.z>0.?1.36:-1.36)); alb.rgb *= 1.+.5*smoothstep(.4,.5,abs(fract(r*46.)-.5))*step(abs(N.x),1.1)*abs(N.x); if(abs(N.x)<.35){ float tr = min(abs(fract(L.x*17.)-.5), abs(fract(ang*26.+abs(L.x)*5.)-.5)); alb.rgb *= .35+.65*smoothstep(.05,.12,tr); } }
  else if(P < 3.5){ alb.rgb = K<.5 ? vec3(.020,.020,.022) : vec3(.14,.14,.15); gMetal = K<.5 ? 0. : .4; gloss = .3; coat = K<.5 ? .9 : .7; float fc = smoothstep(.75,.95,abs(N.x)); alb.rgb = mix(alb.rgb, K<.5 ? vec3(.055,.05,.045) : vec3(.40,.39,.37), fc); }
  else if(P < 4.5){ float cb = .5+.5*sin(L.x*900.)*sin(L.z*900.)*exp(-length(vW-cameraPosition)*.7); alb.rgb = vec3(.007+.007*cb); gloss = .15; coat = .22; }
  else if(P < 5.5){ alb.rgb = vec3(.32,.31,.30)*(.8+.2*sin(s*900.)); gMetal = .7; gloss = .55; coat = .5; float a = atan(L.y-.35,L.z-(L.z>0.?1.36:-1.36)); float ho = length(vec2(fract(a*5.7+s*18.)-.5, fract(s*26.)-.5)); alb.rgb *= smoothstep(.12,.2,ho); if(s<.085) alb.rgb = vec3(.03); }
  else if(P < 6.5){ alb.rgb = vCc; coat = .8; }
  else if(P < 7.5){ alb.rgb = vec3(.004); gloss = .02; coat = 0.; }
  else { alb.rgb = vec3(.42,.41,.40); gMetal = .8; gloss = .75; coat = 1.; }
  ao = mix(1., smoothstep(-.02,.45,L.y), .55);
  // a little metal in the paint, only where light grazes it does it show
  if(P<.5) alb.rgb *= 1.+.5*pow(1.-max(dot(N,normalize(cameraPosition-vW)),0.),2.);
  carLamp = lamp;
`;
const LIGHT = /* glsl */ `
  { vec3 q = normalize(vN); if(dot(q,V)<0.) q = -q; tubes = 0.; vec3 rf = reflect(-V, q); float c0 = max(dot(q,V),0.), f = .04+.96*pow(1.-c0,5.); float rough = 1.-gloss; bool met = gMetal>.3; vec3 F = met ? mix(vec3(.35), vec3(1.), pow(1.-c0,5.)) : vec3(f);
    vec3 e = around(vW, rf, vCk.x>2.5&&vCk.x<6. ? .5 : 0.); c = c*(1.-f*coat) + e*F*coat*(vCl.y<.2?.6:1.); c += carLamp; }
`;
/** one mesh for each car, all of the same paint shop. sky: the picture of the sky */
export function buildCars(list, sky) {
  const near = G.q?.tier !== 'low';
  const mat = litMaterial({
    gloss: 0.5,
    side: THREE.DoubleSide,
    uniforms: { uSky: { value: sky }, uHex: { value: new THREE.Vector4(HEX.x, HEX.z, HEX.r, 0) } },
    vertHead: 'attribute vec4 cl; attribute vec2 ck; attribute vec3 cc; varying vec4 vCl; varying vec2 vCk; varying vec3 vCc;',
    vertBody: 'vCl = cl; vCk = ck; vCc = cc;',
    fragHead: GLSL + 'vec3 carLamp;',
    fragAlbedo: ALBEDO,
    fragLight: LIGHT,
  });
  return list.map(k => {
    const S = new Shell(),
      A = (n, a, s) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), s)),
      g = new THREE.BufferGeometry(),
      m = new THREE.Matrix4().makeRotationY(k.yaw).setPosition(k.x, 0, k.z),
      v = new THREE.Vector3();
    model(S, k, (near ? 1 : 0) + (k.kind === 'super' && near ? 1 : 0));
    for (let i = 0; i < S.p.length / 3; i++) {
      v.fromArray(S.p, i * 3).applyMatrix4(m).toArray(S.p, i * 3);
      v.fromArray(S.n, i * 3).transformDirection(m).toArray(S.n, i * 3);
    }
    A('position', S.p, 3);
    A('normal', S.n, 3);
    A('uv', new Float32Array((S.p.length / 3) * 2), 2);
    A('cl', S.l, 4);
    A('ck', S.k, 2);
    A('cc', S.c, 3);
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(S.i), 1));
    g.computeBoundingSphere();
    return new THREE.Mesh(g, mat);
  });
}
/** the dark under them */
export function carShade(list) {
  const p = [],
    u = [],
    ix = [];
  for (const k of list) {
    const c = Math.cos(k.yaw),
      s = Math.sin(k.yaw),
      f = p.length / 3;
    for (const [x, z] of [[-1.45, -2.9], [1.45, -2.9], [1.45, 2.9], [-1.45, 2.9]]) p.push(k.x + x * c + z * s, 0.012, k.z - x * s + z * c), u.push(x, z);
    ix.push(f, f + 2, f + 1, f, f + 3, f + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  g.setIndex(ix);
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 u; void main(){ vec2 q=abs(u)-vec2(.62,1.85); float d=length(max(q,0.))+min(max(q.x,q.y),0.); gl_FragColor=vec4(0.,0.,0.,.80*pow(smoothstep(.85,-.25,d),1.6)); }',
    }),
  );
  m.renderOrder = 7;
  return m;
}
