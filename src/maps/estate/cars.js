// The cars of the estate: a skin drawn over ribs, so that light runs along it the way it does on a real one. No make, no badge.
import * as THREE from 'three';
import { LAYERS } from '../../house/textures.js';
const PI = Math.PI;
// a rib: [z along the car, half width at the waist, sill, waist, crown, half width of the crown, how far it is rounded]
const BODY = {
  super: [
    [2.24, 0.62, 0.24, 0.4, 0.47, 0.5],
    [2.18, 0.8, 0.17, 0.44, 0.53, 0.62],
    [1.95, 0.93, 0.14, 0.5, 0.6, 0.72],
    [1.5, 0.98, 0.14, 0.58, 0.69, 0.76],
    [1.0, 0.97, 0.15, 0.62, 0.755, 0.74],
    [0.5, 0.94, 0.15, 0.64, 0.8, 0.72],
    [-0.2, 0.93, 0.15, 0.66, 0.83, 0.72],
    [-0.8, 0.97, 0.15, 0.72, 0.86, 0.74],
    [-1.3, 1.01, 0.16, 0.76, 0.9, 0.78],
    [-1.8, 0.99, 0.2, 0.75, 0.88, 0.8],
    [-2.12, 0.92, 0.28, 0.72, 0.85, 0.78],
    [-2.22, 0.84, 0.36, 0.66, 0.78, 0.7],
  ],
  suv: [
    [2.42, 0.72, 0.42, 0.7, 0.86, 0.6],
    [2.34, 0.9, 0.36, 0.86, 1.0, 0.74],
    [2.1, 0.97, 0.34, 0.95, 1.07, 0.82],
    [1.5, 1.0, 0.34, 1.0, 1.12, 0.84],
    [0.95, 1.0, 0.34, 1.03, 1.16, 0.84],
    [0.2, 1.0, 0.34, 1.05, 1.18, 0.84],
    [-0.8, 1.0, 0.34, 1.06, 1.19, 0.84],
    [-1.6, 1.0, 0.34, 1.07, 1.2, 0.84],
    [-2.2, 0.98, 0.36, 1.06, 1.19, 0.82],
    [-2.4, 0.93, 0.4, 1.0, 1.1, 0.76],
    [-2.46, 0.86, 0.46, 0.9, 1.0, 0.7],
  ],
};
// the glasshouse: [z, half width below, half width above, top]
const TOP = {
  super: [[0.98, 0.7, 0.66, 0.745], [0.72, 0.72, 0.62, 0.88], [0.32, 0.74, 0.56, 1.06], [0.0, 0.75, 0.54, 1.12], [-0.4, 0.76, 0.54, 1.13], [-0.8, 0.76, 0.54, 1.08], [-1.3, 0.72, 0.55, 0.97], [-1.75, 0.66, 0.58, 0.865]],
  suv: [[1.02, 0.84, 0.8, 1.13], [0.8, 0.85, 0.77, 1.36], [0.42, 0.86, 0.73, 1.7], [0.1, 0.86, 0.72, 1.8], [-0.8, 0.86, 0.72, 1.83], [-1.7, 0.86, 0.72, 1.81], [-2.15, 0.85, 0.72, 1.74], [-2.36, 0.83, 0.76, 1.16]],
};
const AXLE = { super: [1.36, -1.32, 0.345, 0.25], suv: [1.5, -1.5, 0.4, 0.27] };
export function car(g, k, gain) {
  const c = Math.cos(k.yaw),
    s = Math.sin(k.yaw),
    M = new THREE.Matrix4().makeRotationY(k.yaw).setPosition(k.x, 0, k.z),
    paint = k.c.map(v => v * gain),
    P = (x, y, z) => [k.x + x * c + z * s, y, k.z - x * s + z * c],
    N = (x, y, z) => {
      const l = Math.hypot(x, y, z) || 1;
      return [(x * c + z * s) / l, y / l, (-x * s + z * c) / l];
    };
  // rings of points -> a smooth skin
  const skin = (R, col, layer, em, pick) => {
    const n = R[0].length,
      base = g.p.length / 3,
      nn = R.map((r, i) =>
        r.map((p, j) => {
          const a = R[Math.max(0, i - 1)][j],
            b = R[Math.min(R.length - 1, i + 1)][j],
            d = r[Math.max(0, j - 1)],
            e = r[Math.min(n - 1, j + 1)],
            u = b.map((v, q) => v - a[q]),
            w = e.map((v, q) => v - d[q]);
          const m = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
          return Math.hypot(...m) < 2e-3 ? [Math.sign(p[0]), 0.1, 0] : m; // squeezed flat above a wheel
        }),
      );
    R.forEach((r, i) =>
      r.forEach((p, j) => {
        const cc = (pick && pick(i, j, p)) || col;
        g.vert(...P(...p), ...N(...nn[i][j]), p[2] / 2, p[1] / 2 + p[0] / 2, layer, cc, cc[3] || em);
      }),
    );
    for (let i = 0; i + 1 < R.length; i++)
      for (let j = 0; j + 1 < n; j++) {
        const a = base + i * n + j;
        g.i.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
      }
  };
  const smooth = (T, t) => {
    // between the ribs a curve, not an edge
    const i = Math.min(T.length - 2, Math.floor(t)),
      f = t - i,
      a = T[Math.max(0, i - 1)],
      b = T[i],
      d = T[i + 1],
      e = T[Math.min(T.length - 1, i + 2)];
    return b.map((v, q) => 0.5 * (2 * v + (d[q] - a[q]) * f + (2 * a[q] - 5 * v + 4 * d[q] - e[q]) * f * f + (3 * v - a[q] - 3 * d[q] + e[q]) * f * f * f));
  };
  const LP = LAYERS.epoxy,
    B = BODY[k.kind],
    [zf, zr, rw, tw] = AXLE[k.kind],
    rings = [];
  for (let t = 0; t <= B.length - 1 + 1e-6; t += 0.125) {
    const [z, w, y0, y1, y2, cw] = smooth(B, Math.min(t, B.length - 1.0001)),
      half = [];
    // the arches over the wheels: the sill rises round them
    let lift = y0;
    for (const a of [zf, zr]) {
      const d = Math.abs(z - a);
      if (d < rw * 1.2) lift = Math.max(lift, rw + Math.sqrt(Math.max(0, (rw * 1.2) ** 2 - d * d)) - 0.02);
    }
    const m = Math.max(lift, y0),
      mid = (Math.max(m, y0) + y1) / 2;
    half.push([w * 0.93, m, z], [w * 0.985, Math.max(m + 0.01, y0 + (y1 - y0) * 0.35), z], [w, Math.max(m + 0.02, mid), z], [w * 0.985, Math.max(m + 0.03, y1 - 0.05), z], [w * 0.95, Math.max(m + 0.035, y1), z], [cw + (w - cw) * 0.45, y1 + (y2 - y1) * 0.62, z], [cw, y1 + (y2 - y1) * 0.88, z], [cw * 0.5, y2 - 0.005, z], [0, y2, z]);
    rings.push([...half, ...half.slice(0, -1).reverse().map(([x, y, q]) => [-x, y, q])]);
  }
  // lamps, vents and glass are painted into the skin, so they follow its curves
  const BLK = [0.03, 0.03, 0.033],
    lit = [3.2, 3.0, 2.6, 2.2],
    red = [4, 0.12, 0.08, 2.4],
    hide = (i, j, [, y, z]) => {
      const q = j > 8 ? 16 - j : j; // 0 the sill .. 8 the middle of the bonnet
      if (k.kind === 'super') {
        if (z > 1.72 && z < 2.02 && q === 5) return lit;
        if (z > 1.6 && z < 2.1 && (q === 4 || q === 6)) return BLK;
        if (z > 2.12 && q < 3) return BLK;
        if (z < -0.42 && z > -1.0 && (q === 2 || q === 3)) return BLK;
        if (z < -2.14 && q > 3) return q === 5 || q === 4 ? red : BLK;
        if (q < 1) return BLK;
      } else {
        if (z > 2.2 && z < 2.38 && q === 4) return lit;
        if (z > 2.36 && q > 5) return BLK;
        if (z < -2.38 && q > 2 && q < 6) return red;
        if (q < 1) return BLK;
      }
      return null;
    };
  skin(rings, paint, LP, 0, hide);
  // nose and tail closed
  for (const [r, d] of [[rings[0], 1], [rings.at(-1), -1]]) {
    const f = g.p.length / 3,
      my = (r[0][1] + r[8][1]) / 2;
    g.vert(...P(0, my, r[0][2] + d * 0.02), ...N(0, 0, d), 0, 0, LP, k.kind === 'suv' ? [0.05, 0.05, 0.05] : paint);
    for (const p of r) g.vert(...P(...p), ...N(p[0] * 0.3, (p[1] - my) * 0.5, d), p[0] / 2, p[1] / 2, LP, k.kind === 'suv' ? [0.05, 0.05, 0.05] : paint);
    for (let j = 1; j < r.length; j++) d > 0 ? g.i.push(f, f + j, f + j + 1) : g.i.push(f, f + j + 1, f + j);
  }
  // glass and roof
  const T = TOP[k.kind],
    tr = [],
    sup = k.kind === 'super';
  for (let t = 0; t <= T.length - 1 + 1e-6; t += 0.25) {
    const [z, w0, w1, y] = smooth(T, Math.min(t, T.length - 1.0001)),
      yb = sup ? 0.74 : 1.12,
      h = [[w0, Math.min(yb, y - 0.004), z], [w0 * 0.55 + w1 * 0.45, yb + (y - yb) * 0.5, z], [w1 * 1.02, yb + (y - yb) * 0.86, z], [w1 * 0.92, y - (y - yb) * 0.05, z], [w1 * 0.5, y, z], [0, y + 0.012, z]];
    tr.push([...h, ...h.slice(0, -1).reverse().map(([x, a, q]) => [-x, a, q])]);
  }
  const dark = [0.05, 0.055, 0.065],
    nT = tr.length,
    pillar = i => i < 4 || i > nT - 5;
  skin(tr, dark, LP, 0, (i, j) => (j > 2 && j < 8 && !pillar(i) && (!sup || i > 9) ? paint : null));
  if (!sup) for (const z of [-0.35, -1.35]) for (const x of [-1, 1]) g_box(x * 0.83, 1.13, z, 0.09, 0.62, 0.09, paint);
  function g_box(x, y, z, w, h, d, col, em = 0, layer = LP, tilt = 0) {
    g.box(x, y, z, w, h, d, layer === LP ? 'epoxy' : layer, { at: M, rot: [tilt, 0, 0], tint: col, em });
  }
  // wheels: tyre, a rim with spokes, brake
  for (const z of [zf, zr])
    for (const x of [-1, 1]) {
      const cx = x * ((sup ? 0.985 : 0.99) - tw / 2),
        n = 28,
        ring = (r0, x0, r1, x1, col, layer, flat) => {
          const f = g.p.length / 3;
          for (let i = 0; i <= n; i++) {
            const a = (i / n) * 2 * PI,
              C = Math.cos(a),
              Z = Math.sin(a),
              nx = flat ? x : (x1 - x0 ? 0 : x);
            for (const [r, xx] of [[r0, x0], [r1, x1]]) g.vert(...P(cx + xx * x, rw + C * r, z + Z * r), ...N(nx, flat || !(x1 - x0) ? 0 : C, flat || !(x1 - x0) ? 0 : Z), i / 8, r, layer, col);
          }
          for (let i = 0; i < n; i++) {
            const a = f + i * 2;
            x > 0 ? g.i.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) : g.i.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
          }
        },
        RB = LAYERS.plastic_dark,
        ty = [0.5, 0.5, 0.52];
      ring(rw, tw / 2 - 0.02, rw, -tw / 2, ty, RB); // tread
      ring(rw * 0.74, tw / 2, rw, tw / 2 - 0.02, ty, RB, true); // side
      ring(rw * 0.7, tw / 2 - 0.09, rw * 0.74, tw / 2, [1.1, 0.95, 0.7], LAYERS.gold, true);
      ring(0.0, tw / 2 - 0.1, rw * 0.72, tw / 2 - 0.1, [0.06, 0.06, 0.065], LP, true);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * 2 * PI;
        g.raw([cx + (tw / 2 - 0.035) * x, rw + Math.cos(a) * rw * 0.36, z + Math.sin(a) * rw * 0.36], [0.035, rw * 0.68, 0.045], 'metal', () => null, { at: M, rot: [a, 0, 0], tint: sup ? [0.16, 0.16, 0.17] : [0.9, 0.9, 0.92] });
      }
      // the dark of the arch
      ring(rw * 1.18, tw / 2 - 0.13, rw * 1.18, -tw / 2 - 0.05, [0.02, 0.02, 0.02], RB);
    }
  // mirrors, wing, grille
  for (const x of [-1, 1])
    if (sup) {
      g_box(x * 0.3, 0.33, -2.2, 0.13, 0.1, 0.12, [0.3, 0.3, 0.32], 0, 'metal');
      g_box(x * 0.92, 0.85, 0.62, 0.2, 0.012, 0.03, BLK);
      g_box(x * 1.03, 0.82, 0.6, 0.11, 0.1, 0.13, paint);
      g_box(x * 0.94, 0.13, -0.02, 0.08, 0.04, 1.8, BLK);
    } else {
      g_box(x * 1.06, 1.12, 0.78, 0.22, 0.17, 0.12, paint);
      g_box(x * 1.0, 0.36, 0, 0.12, 0.06, 2.0, [0.3, 0.3, 0.32], 0, 'metal');
      g_box(x * 0.66, 1.83, -0.85, 0.04, 0.05, 2.2, [0.3, 0.3, 0.32], 0, 'metal');
    }
  if (sup) {
    g_box(0, 0.965, -2.02, 1.7, 0.035, 0.3, [0.02, 0.02, 0.02]);
    for (const x of [-0.6, 0.6]) g_box(x, 0.84, -2.02, 0.03, 0.14, 0.18, [0.02, 0.02, 0.02]);
  } else {
    g_box(0, 0.6, 2.4, 1.0, 0.3, 0.06, [0.02, 0.02, 0.02]);
    for (let i = 0; i < 5; i++) g_box(0, 0.63 + i * 0.055, 2.425, 0.94, 0.016, 0.04, [0.5, 0.5, 0.52], 0, 'metal');
    g_box(0, 0.36, 2.36, 1.8, 0.13, 0.14, [0.25, 0.25, 0.27], 0, 'metal');
    g_box(0, 0.36, -2.42, 1.8, 0.13, 0.12, [0.25, 0.25, 0.27], 0, 'metal');
  }
}
