// Everything outdoors at Villa Dorada that nobody can break: lawns, the drive, walls, palms, the pool's water, the cliff and the sea with the sun going down
// in it, and the cars. What can be shot apart out there (sun beds, lanterns, urns) is furniture like any other: props.js puts it in place.
import * as THREE from 'three';
import { G, rng } from '../../core/ctx.js';
import { litMaterial, U } from '../../core/materials.js';
import { MIRROR_GLSL, mirrorUniforms } from '../../core/mirror.js';
import { LAYER_CAST } from '../../core/shadow.js';
import { LAYERS, LAYER_AVG } from '../../house/textures.js';
import { CUT } from '../../house/layers.js';
import { Geo, skyDome } from '../../house/exterior.js';
import { buildOverlays } from '../../house/overlay.js';
import { cars, edge, hedges, palms, pool } from './layout.js';
import { car } from './cars.js';
const PI = Math.PI,
  SKY = { el0: -0.12, el1: 1.5 },
  SEA_Y = -13;
// ───────────────────────── ground: rectangles laid one over the other, holes where the cellar and the pool are
// [x0, z0, x1, z1, surface, tint, height]
const GROUND = [
  [-31, -29.4, 31, 27.2, 'grass', 1],
  [-220, 27.2, 220, 32.5, 'grass', 0.8],
  [-220, 32.5, 220, 40, 'cobble', 0.62],
  [-220, 40, 220, 220, 'grass', 0.55],
  [-220, -29.4, -31, 27.2, 'grass', 0.7],
  [31, -29.4, 220, 27.2, 'grass', 0.7],
];
const PAVED = [
  [-17, -15, 17, -9, 'travertine', 1.02],
  [-11.4, -26.2, 17, -15, 'travertine', 1.02],
  [-17, -16.9, -11.4, -15, 'travertine', 1.02],
  [-20.6, -11.2, -17, -9.2, 'travertine', 1.0],
  [23.8, -9, 26.4, -1, 'travertine', 1.0],
  [16, -9, 23.8, -7.6, 'travertine', 1.0],
  [-6, 8, 6, 12.2, 'travertine', 1.04],
  [-3.4, 22.6, 3.4, 32.5, 'cobble', 1],
  [6.2, 9.6, 26.4, 14.8, 'cobble', 1],
  [16.8, 8, 25.2, 9.6, 'cobble', 1],
  [26, -9, 31, 12, 'cobble', 0.85],
  [-17.2, -8, -16, 8, 'cobble', 0.8],
  [-24.6, -0.6, -17.2, 1.6, 'travertine', 0.95],
];
const RING = { x: 0, z: 17.2, r: 8.6 };
function flat(g, x0, z0, x1, z1, y, tex, k, holes, step = 0) {
  const xs = [x0, x1],
    zs = [z0, z1];
  for (const h of holes) {
    for (const v of [h.min[0], h.max[0]]) if (v > x0 && v < x1) xs.push(v);
    for (const v of [h.min[1], h.max[1]]) if (v > z0 && v < z1) zs.push(v);
  }
  if (step) {
    for (let x = Math.ceil(x0 / step) * step; x < x1; x += step) xs.push(x);
    for (let z = Math.ceil(z0 / step) * step; z < z1; z += step) zs.push(z);
  }
  const X = [...new Set(xs)].sort((a, b) => a - b),
    Z = [...new Set(zs)].sort((a, b) => a - b);
  for (let i = 0; i + 1 < X.length; i++)
    for (let j = 0; j + 1 < Z.length; j++) {
      const x = (X[i] + X[i + 1]) / 2,
        z = (Z[j] + Z[j + 1]) / 2;
      if (holes.some(h => x > h.min[0] && x < h.max[0] && z > h.min[1] && z < h.max[1])) continue;
      const f = g.p.length / 3,
        // the lawn is cut in stripes
        t = tex === 'grass' && step ? k * (Math.floor(x / 1.5) & 1 ? 1.16 : 0.92) : k;
      for (const [a, b] of [[X[i], Z[j + 1]], [X[i + 1], Z[j + 1]], [X[i + 1], Z[j]], [X[i], Z[j]]]) g.vert(a, y, b, 0, 1, 0, a / 2, -b / 2, LAYERS[tex], tex === 'grass' ? [t * 1.05, t * 1.15, t * 0.9] : [t, t, t]);
      g.i.push(f, f + 1, f + 2, f, f + 2, f + 3);
    }
}
function disc(g, x, z, r0, r1, y, tex, k, n = 72) {
  const f = g.p.length / 3;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * 2 * PI;
    for (const r of [r0, r1]) {
      const px = x + Math.cos(a) * r,
        pz = z + Math.sin(a) * r;
      g.vert(px, y, pz, 0, 1, 0, px / 2, -pz / 2, LAYERS[tex], Array.isArray(k) ? k : [k, k, k]);
    }
  }
  for (let i = 0; i < n; i++) {
    const a = f + i * 2;
    g.i.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
}
// ───────────────────────── plants
// a frond of a royal palm: a strip that bows down, folded along its rib
function frond(g, o, a, L, w, lift, bow, tint, twist) {
  const n = 7,
    f = g.p.length / 3,
    c = Math.cos(a),
    s = Math.sin(a);
  let x = 0,
    y = 0,
    e = lift;
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      up = [-Math.sin(e), Math.cos(e)],
      hw = w * (0.55 + 0.45 * Math.sin(PI * Math.min(1, t * 1.1 + 0.12))),
      fold = 0.32 + 0.25 * t;
    for (const q of [-1, 0, 1]) {
      const side = q * hw,
        dy = -Math.abs(q) * hw * fold + q * hw * twist,
        px = x + up[0] * dy,
        py = y + up[1] * dy,
        nx = up[0] + q * 0.0,
        ny = up[1];
      g.vert(o[0] + px * c - side * s, o[1] + py, o[2] + px * s + side * c, nx * c - q * 0.35 * s, ny, nx * s + q * 0.35 * c, 0.012 + t * 0.975, (q + 1) * 0.125 + (tint[3] ? 0.25 : 0), LAYERS.blade, tint.slice(0, 3));
    }
    x += (Math.cos(e) * L) / n;
    y += (Math.sin(e) * L) / n;
    e -= (bow / n) * (0.6 + t * 1.1);
  }
  for (let i = 0; i < n; i++)
    for (const q of [0, 1]) {
      const p = f + i * 3 + q;
      g.i.push(p, p + 3, p + 1, p + 1, p + 3, p + 4);
    }
}
function palm(trunk, leaves, x, z, h, r, y0 = 0, seg = 14) {
  const lean = [(r() - 0.5) * 0.5, (r() - 0.5) * 0.5],
    k = 6;
  for (let i = 0; i < k; i++) {
    const t0 = i / k,
      t1 = (i + 1) / k,
      R = t => 0.2 - 0.05 * t + 0.045 * Math.exp(-(((t - 0.42) / 0.2) ** 2)) + 0.1 * Math.exp(-t * 14),
      ax = x + lean[0] * t0 * t0,
      az = z + lean[1] * t0 * t0;
    trunk.cyl(ax, y0 + h * t0, az, R(t0), h / k + 0.02, 'bark', { seg, taper: R(t1) / R(t0), tint: [1.05, 1.02, 0.98], cap: false, rot: [((lean[1] * (t1 * t1 - t0 * t0)) / h) * k * 0.98, 0, (-(lean[0] * (t1 * t1 - t0 * t0)) / h) * k * 0.98] });
  }
  const top = [x + lean[0], y0 + h, z + lean[1]];
  trunk.cyl(top[0], top[1] - 0.05, top[2], 0.145, 1.0, 'bark', { seg, taper: 0.55, tint: [0.62, 0.95, 0.5], cap: false }); // the green shaft
  const n = 17;
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + r() * 0.3,
      q = i / n,
      k = 0.82 + r() * 0.22;
    frond(leaves, [top[0], top[1] + 0.92 - q * 0.12, top[2]], a, 2.9 + r() * 0.7, 0.52, 1.25 - q * 1.25, 1.35 + r() * 0.5, [k, k * 1.02, k * 0.86, i & 1], (r() - 0.5) * 0.5);
  }
}
/** bougainvillea: a cloud of twigs with magenta in it. */
function bougain(g, x, y, z, rx, ry, rz, r, n = 60, c = [2.3, 0.28, 1.25]) {
  g.sprays(x, y, z, rx, ry, rz, [0.9, 1, 0.8], r, n, 0.42, -0.6);
  g.tips(x, y, z, rx * 1.06, ry * 1.06, rz * 1.06, c, r, n * 5, 0.13, -0.7);
}
function build(g, b, l) {
  const r = rng(12);
  // ── the wall round the estate: white, a tiled top, piers with a ball on them
  const seg = (x0, z0, x1, z1) => {
    const X = Math.abs(x1 - x0) > Math.abs(z1 - z0),
      L = X ? x1 - x0 : z1 - z0,
      n = Math.round(L / 5),
      s = L / n;
    for (let i = 0; i < n; i++) {
      const m = s * (i + 0.5),
        x = X ? x0 + m : x0,
        z = X ? z0 : z0 + m;
      b.box(x, -0.1, z, X ? s : 0.34, 2.75, X ? 0.34 : s, 'stucco', { skip: 'bottom' });
      b.box(x, 2.65, z, X ? s : 0.56, 0.09, X ? 0.56 : s, 'terracotta');
      b.box(x, 2.74, z, X ? s : 0.32, 0.08, X ? 0.32 : s, 'terracotta');
      b.box(x, 0, z, X ? s : 0.42, 0.35, X ? 0.42 : s, 'travertine', { skip: 'bottom' });
    }
    for (let i = 0; i <= n; i++) {
      const x = X ? x0 + s * i : x0,
        z = X ? z0 : z0 + s * i;
      b.box(x, -0.1, z, 0.62, 3.0, 0.62, 'stucco', { skip: 'bottom' });
      b.box(x, 2.9, z, 0.78, 0.1, 0.78, 'travertine');
      b.cyl(x, 3.0, z, 0.08, 0.08, 'travertine', { seg: 12 });
      b.cyl(x, 3.06, z, 0.2, 0.13, 'travertine', { seg: 14, taper: 1.2 });
      b.cyl(x, 3.19, z, 0.24, 0.17, 'travertine', { seg: 14, taper: 0.45 });
    }
  };
  seg(edge.x0 - 0.2, edge.z0 - 0.2, edge.x0 - 0.2, 27.2);
  seg(31.2, edge.z0 - 0.2, 31.2, 27.2);
  seg(edge.x0 - 0.2, 27.2, -4.1, 27.2);
  seg(4.1, 27.2, 31.2, 27.2);
  for (const s of [-1, 1]) {
    b.box(s * 4.1, 0, 26.3, 0.8, 2.95, 0.8, 'stucco', { skip: 'bottom' });
    b.box(s * 4.1, 2.88, 26.3, 1.02, 0.12, 1.02, 'travertine');
    b.box(s * 4.1, 1.45, 25.885, 0.44, 0.44, 0.03, 'gold', { f: 'crest', bk: 'crest' });
  }
  // ── the balustrade above the cliff, one shape repeated
  for (let i = 0; i < 31; i++) {
    const x = -30 + i * 2;
    b.box(x, 0, -29.2, 2, 0.12, 0.34, 'travertine');
    b.box(x, 0.92, -29.2, 2, 0.13, 0.38, 'travertine');
    b.box(x - 1, 0.1, -29.2, 0.3, 0.84, 0.32, 'travertine');
    for (let k = 0; k < 6; k++) {
      const q = x - 0.72 + k * 0.29;
      b.cyl(q, 0.12, -29.2, 0.05, 0.36, 'travertine', { seg: 8, taper: 1.6, cap: false });
      b.cyl(q, 0.48, -29.2, 0.08, 0.44, 'travertine', { seg: 8, taper: 0.45, cap: false });
    }
  }
  // the cliff
  for (let i = 0; i < 74; i++) {
    const x = -185 + i * 5,
      d = Math.abs(x) < 34 ? 0 : 2 + r() * 5;
    for (let k = 0; k < 4; k++) b.box(x + (r() - 0.5) * 2, -3.6 * (k + 1) - 0.4, -30.2 - k * (0.9 + r() * 0.8) - r() * 0.6 + d * 0.2, 6 + r() * 2.5, 4.2, 3.2 + r() * 1.5, 'stone_wall', { tint: [0.62, 0.55, 0.5], rot: [0.12 * (r() - 0.5), 0.3 * (r() - 0.5), 0.1 * (r() - 0.5)] });
  }
  // ── kerbs: the drive, the round, beds
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * 2 * PI,
      x = RING.x + Math.cos(a) * RING.r,
      z = RING.z + Math.sin(a) * RING.r;
    if ((Math.abs(x) < 3.4 && z > 22) || (z < 12.3 && Math.abs(x) < 6) || (x > 6 && z < 15)) continue;
    b.box(x, -0.02, z, 0.2, 0.09, 0.55, 'travertine', { rot: [0, -a, 0] });
  }
  for (const s of [-1, 1]) b.box(s * 3.5, -0.02, 26.0, 0.2, 0.09, 1.4, 'travertine');
  b.box(16.6, -0.02, 14.9, 18.6, 0.09, 0.2, 'travertine');
  // two steps up to the front door would trip an army: a plinth of darker stone instead
  b.box(0, -0.01, 12.2, 12.2, 0.03, 0.3, 'marble_black');
  for (const x of [-6.05, 6.05]) b.box(x, -0.01, 10.1, 0.3, 0.03, 4.4, 'marble_black');
  // edge of the pool: a coping of pale stone, a hand wide over the water
  const W = pool;
  for (const [x, z, w, d] of [[0, W.z0 - 0.16, 12.9, 0.62], [0, W.z1 + 0.16, 12.9, 0.62], [W.x0 - 0.16, (W.z0 + W.z1) / 2, 0.62, 9.3], [W.x1 + 0.16, (W.z0 + W.z1) / 2, 0.62, 9.3]]) b.box(x, 0.0, z, w, 0.035, d, 'marble', { skip: 'bottom' });
  for (const s of [-1, 1]) {
    for (const o of [0, 0.42]) {
      b.cyl(4.6 + o, -0.5, W.z1 - 0.12, 0.022, 1.15, 'metal', { seg: 8 });
      b.cyl(4.6 + o, -0.1, W.z1 + 0.3, 0.022, 0.75, 'metal', { seg: 8 });
      b.box(4.6 + o, 0.63, W.z1 + 0.09, 0.044, 0.044, 0.46, 'metal');
    }
    void s;
  }
  // ── hedges, roses
  for (const [x, z, L, ax] of hedges) {
    l.hedge(x, z, L, 0.62, 1.2, ax, [0.62, 0.78, 0.56], 3);
    l.tips(x, 0.75, z, ax ? L / 2 : 0.42, 0.52, ax ? 0.42 : L / 2, [0.75, 0.9, 0.62], r, Math.round(L * 24), 0.1, -0.2);
  }
  for (let i = 0; i < 14; i++) {
    const x = -28.6 + (i % 7) * 1.35,
      z = i < 7 ? 6.6 : 11.6;
    if (Math.abs(x + 21) < 0.9) continue;
    l.sprays(x, 0.45, z, 0.42, 0.42, 0.42, [0.72, 0.85, 0.62], r, 16, 0.3);
    l.tips(x, 0.5, z, 0.46, 0.44, 0.46, [[2.6, 0.12, 0.16], [2.5, 1.9, 1.5], [2.4, 0.5, 0.9]][i % 3], r, 34, 0.1, -0.1);
  }
  // flowers climbing the house and the walls
  for (const [x, y, z, a, c, d] of [[-16.5, 1.7, -3.4, 0.35, 1.6, 0.9], [-16.5, 2.5, 6.4, 0.35, 1.2, 0.8], [16.6, 1.6, -5.2, 0.3, 1.5, 0.9], [-30.6, 2.3, -2, 0.5, 0.8, 2.4], [-30.6, 2.4, 15, 0.5, 0.7, 2.8], [30.6, 2.3, 18, 0.5, 0.8, 2.6], [-14, 2.4, 26.6, 2.6, 0.7, 0.5], [15, 2.4, 26.6, 2.8, 0.7, 0.5], [7.7, 1.7, -20.0, 0.35, 1.0, 0.4]]) bougain(l, x, y, z, a, c, d, r, Math.round(26 + (a + d) * 22));
  // beds along the front of the house
  for (const s of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const x = s * (7.3 + i * 1.25);
      if (s > 0 && i > 6) continue;
      l.sprays(x, 0.38, 8.75, 0.5, 0.42, 0.42, [0.7, 0.9, 0.62], r, 14, 0.34);
      if (i % 2) l.tips(x, 0.5, 8.8, 0.5, 0.42, 0.42, [2.4, 1.9, 1.5], r, 30, 0.09, 0);
      else l.tips(x, 0.5, 8.8, 0.5, 0.42, 0.42, [2.2, 0.25, 0.9], r, 30, 0.09, 0);
    }
    b.box(s * 11, -0.01, 9.3, 8.8, 0.12, 0.14, 'travertine');
  }
  // the round about the fountain
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * 2 * PI,
      R = 3.25;
    l.sprays(Math.cos(a) * R, 0.22, RING.z + Math.sin(a) * R, 0.36, 0.26, 0.36, [0.66, 0.84, 0.56], r, 8, 0.26);
    l.tips(Math.cos(a) * R, 0.26, RING.z + Math.sin(a) * R, 0.38, 0.28, 0.38, i % 2 ? [2.5, 2.2, 1.9] : [2.4, 0.16, 0.3], r, 18, 0.085, 0);
  }
  for (const [x, z, h] of palms) palm(b, l, x, z, h, r);
  // ── cars
  const avg = LAYER_AVG[LAYERS.epoxy];
  for (const k of cars) car(b, k, 1 / Math.max(0.03, (avg[0] + avg[1] + avg[2]) / 3));
}
function far(g, l) {
  const r = rng(9);
  // palms and dark hills behind the wall, the lights of a town on them
  for (let i = 0; i < 22; i++) {
    const x = -95 + i * 9 + r() * 5,
      z = 44 + r() * 26;
    palm(g, l, x, z, 8 + r() * 4, r, 0, 7);
  }
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) palm(g, l, s * (37 + r() * 22), -20 + i * 8 + r() * 4, 8 + r() * 3.5, r, 0, 7);
  const ridge = (R, h, a0, a1, tint, seed) => {
    const n = 90,
      f = g.p.length / 3,
      q = rng(seed),
      o = [q() * 9, q() * 9, q() * 9];
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        a = a0 + (a1 - a0) * t,
        k = Math.sin(PI * t) ** 0.6 * h * (0.55 + 0.28 * Math.sin(a * 5 + o[0]) + 0.16 * Math.sin(a * 13 + o[1]) + 0.07 * Math.sin(a * 37 + o[2]));
      for (const y of [-14, k]) g.vert(Math.sin(a) * R, y, Math.cos(a) * R, -Math.sin(a), 0.4, -Math.cos(a), a * 8, y / 9, LAYERS.leaves, tint);
    }
    for (let i = 0; i < n; i++) {
      const p = f + i * 2;
      g.i.push(p, p + 2, p + 1, p + 1, p + 2, p + 3);
    }
    // windows and street lamps on the slope
    for (let i = 0; i < 90; i++) {
      const t = 0.08 + q() * 0.84,
        a = a0 + (a1 - a0) * t,
        y = -8 + q() ** 1.6 * h * 0.42 * Math.sin(PI * t),
        s = R * (0.0011 + q() * 0.0014);
      g.box(Math.sin(a) * (R - 3), y, Math.cos(a) * (R - 3), s, s, s, '#glowwarm', { em: 3 + q() * 4 });
    }
  };
  ridge(330, 46, -1.45, 1.5, [0.3, 0.27, 0.42], 1);
  ridge(260, 26, -1.2, 0.2, [0.26, 0.27, 0.36], 2);
  ridge(420, 34, 1.5, 2.55, [0.34, 0.27, 0.42], 3); // across the bay
  // the boat of the house, at anchor
  const at = new THREE.Matrix4().makeRotationY(0.62).setPosition(38, SEA_Y, -120),
    W = [1.5, 1.45, 1.4],
    o = { at, tint: W };
  g.box(0, -0.6, 0, 7, 3.2, 30, 'stucco', o);
  g.box(0, 1.6, 14.4, 5, 1.0, 9, 'stucco', { ...o, rot: [-0.08, 0, 0] });
  g.box(0, 2.6, -3, 6, 2.2, 19, 'stucco', o);
  g.box(0, 4.8, -4, 5, 2.0, 13, 'stucco', o);
  g.box(0, 6.8, -5, 0.6, 2.6, 2.4, 'stucco', o);
  for (const [y, z, d] of [[3.2, -3, 18], [5.4, -4, 12]]) for (const s of [-1, 1]) g.box(s * (y > 5 ? 2.52 : 3.02), y, z, 0.06, 0.8, d, '#glowwarm', { at, em: 3.4 });
  g.box(0, 9.3, -5, 0.2, 0.3, 0.2, '#snow', { at, em: 9 });
}
export function buildYard(tex, layout) {
  const g = new Geo(),
    b = new Geo(),
    l = new Geo(),
    f = new Geo(),
    fl = new Geo(),
    H = layout.groundHoles.filter(h => h.max[0] < 100);
  for (const [x0, z0, x1, z1, t, k] of GROUND) flat(g, x0, z0, x1, z1, -0.03, t, k, H, t === 'grass' && Math.abs(x0) < 40 ? 1.5 : 0);
  PAVED.forEach(([x0, z0, x1, z1, t, k], i) => flat(g, x0, z0, x1, z1, -0.012 + i * 0.0004, t, k, H));
  disc(g, RING.x, RING.z, 2.7, RING.r, -0.004, 'cobble', 1);
  disc(g, RING.x, RING.z, 2.6, 3.75, 0.0, 'grass', [1, 1.1, 0.85]);
  build(g, b, l);
  far(f, fl);
  const em = { vertexColors: true, mapArray: tex, vertHead: 'attribute float em; varying float vE;', vertBody: 'vE=em;', fragHead: 'varying float vE;' },
    skyOf = { uSky: { value: null } },
    skyGlsl = `vec3 skyAt(vec3 d, float lod){ float el=asin(clamp(d.y,-1.,1.)), u=atan(d.x,d.z)/6.2831853; vec3 c=textureLod(uSky, vec2(u<0.?u+1.:u, clamp((el-(${SKY.el0}))/${SKY.el1 - SKY.el0},.004,.996)), lod).rgb; return c; }`,
    ground = litMaterial({ ...em, gloss: 0.16, fragAlbedo: `emis+=vE; n=normalize(mix(n,gNg,smoothstep(6.,30.,distance(vW,cameraPosition))*.8));` }),
    // paint and glass of the cars show the sky
    solid = litMaterial({
      ...em,
      gloss: 0.14,
      uniforms: skyOf,
      fragHead: `varying float vE; uniform sampler2D uSky; ${skyGlsl}`,
      fragAlbedo: 'emis+=vE;',
      fragLight: `if(abs(vLayer-${LAYERS.epoxy}.)<.5){ vec3 q=normalize(vN), rf=reflect(-V,q); float fr=.045+.955*pow(1.-min(1.,abs(dot(q,V))),5.); vec3 s = rf.y>0. ? skyAt(rf,1.) : vec3(.16,.13,.12); s*=s; bool inG = vW.x>16.&&vW.x<26.&&vW.z>-1.&&vW.z<8.;
        if(inG) s = vec3(.02) + 1.6*smoothstep(.93,.985,rf.y)*vec3(1.,.86,.68) + .5*smoothstep(.75,.95,rf.y)*smoothstep(.2,.9,sin(rf.z*26.))*vec3(1.,.9,.75); c += s*fr*1.5; }`,
    }),
    leaf = litMaterial({
      ...em,
      side: THREE.DoubleSide,
      gloss: 0,
      noSpec: true,
      fragAlbedo: `if(vLayer>${CUT.toFixed(1)}){ float m=max(alb.r,alb.g); if(m<.030) discard; alb.rgb*=clamp(.085/m,1.,1.5); } n=normalize(vN+(n-gNg)*.6); gNg=normalize(vN); emis+=.35*pow(max(dot(normalize(vW-cameraPosition),uSunDir),0.),4.);`,
      vertBody: 'vE=0.; { float s=sin(uTime*.9+position.x*.5+position.z*.7)*.6+sin(uTime*2.1+position.x*2.1+position.y*1.7)*.22; transformed+=vec3(.08,.03,.06)*s*smoothstep(.6,9.,position.y)*2.2 + vec3(.01,.004,.01)*s; }',
    }),
    floor = new THREE.Mesh(g.build(), ground),
    yard = new THREE.Mesh(b.build(), solid),
    leaves = new THREE.Mesh(l.build(), leaf),
    back = new THREE.Mesh(f.build(), solid),
    backLeaves = new THREE.Mesh(fl.build(), leaf),
    sky = skyDome(new URL('../../../assets/estate/sky.jpg', import.meta.url).href, SKY, 'vec3(1.,.62,.3)*(smoothstep(.99955,.99985,s)*1.1+pow(s,900.)*.55+pow(s,40.)*.16)'),
    over = buildOverlays(layout, { halos: [], crisp: true }),
    group = new THREE.Group();
  skyOf.uSky.value = sky.material.uniforms.map.value;
  // ── the sea
  const sea = new THREE.Mesh(
    seaGeo(),
    new THREE.ShaderMaterial({
      uniforms: { uSky: skyOf.uSky, uSunDir: U.uSunDir, uTime: U.uTime, uFlash: U.uFlash },
      vertexShader: 'varying vec3 vW; void main(){ vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 vW; uniform sampler2D uSky; uniform vec3 uSunDir; uniform float uTime, uFlash; ${skyGlsl}
        vec2 wv(vec2 p, vec2 d, float k, float s, float a){ d=normalize(d); return d*cos(dot(p,d)*k+uTime*s)*k*a; }
        void main(){ vec3 V=vW-cameraPosition; float D=length(V); V/=D; vec2 p=vW.xz; vec2 g=vec2(0.);
          p += 2.3*vec2(sin(p.y*.031+uTime*.11), sin(p.x*.027-uTime*.09));
          g+=wv(p,vec2(.3,1.),.19,.62,.34); g+=wv(p,vec2(-.7,1.),.31,.83,.17); g+=wv(p,vec2(.9,.6),.53,1.1,.085); float f1=exp(-D/170.), f2=exp(-D/60.);
          g+=(wv(p,vec2(-.2,1.),1.13,1.7,.034)+wv(p,vec2(.8,-.5),1.71,2.2,.021)+wv(p+g*2.,vec2(.5,.9),2.9,2.9,.011))*(.35+.65*f1);
          g+=(wv(p,vec2(-.9,.4),5.3,3.7,.005)+wv(p+g*1.3,vec2(.3,-1.),8.9,4.9,.0028))*f2;
          vec3 n=normalize(vec3(-g.x,1.,-g.y)); vec3 r=reflect(V,n); r.y=abs(r.y)+.004; r=normalize(r);
          float fr=.02+.98*pow(1.-max(dot(n,-V),0.),5.); fr=mix(fr,min(fr,.72),.6);
          vec3 sk=skyAt(normalize(r+vec3(0.,.03,0.)),2.5);
          vec3 c=mix(vec3(.022,.048,.075), sk, fr);
          float s=max(dot(r,uSunDir),0.); c+=vec3(1.,.55,.24)*(pow(s,420.)*1.5+pow(s,60.)*.32);
          vec3 hz=skyAt(normalize(vec3(V.x,.012,V.z)),2.); c=mix(c,hz*.93,smoothstep(160.,1500.,D)*.92);
          float foam=smoothstep(6.5,0.,-34.-vW.z+1.6*sin(vW.x*.23+uTime*.5)+.9*sin(vW.x*.71-uTime*.8))*step(vW.z,-30.); c=mix(c,vec3(.72,.62,.62),foam*.55*(.5+.5*sin(vW.x*3.+vW.z*5.+uTime*2.)));
          gl_FragColor=vec4(mix(c,vec3(1.),uFlash),1.); }`,
    }),
  );
  // ── water in the pool and the fountain: what it lets through, what it mirrors, light dancing in it
  const water = new THREE.Mesh(
    waterGeo(),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uSky: skyOf.uSky, uSunDir: U.uSunDir, uTime: U.uTime, uFlash: U.uFlash, ...mirrorUniforms },
      vertexShader: 'attribute float kind; varying float vK; varying vec3 vW; varying vec2 vU; void main(){ vK=kind; vU=uv; vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: `varying float vK; varying vec3 vW; varying vec2 vU; uniform sampler2D uSky; uniform vec3 uSunDir; uniform float uTime, uFlash; ${skyGlsl} ${MIRROR_GLSL}
        float caus(vec2 p){ float t=uTime*.55; vec2 q=p; float c=0.; for(int i=0;i<3;i++){ float k=t*(1.-.28*float(i)); q=p+vec2(cos(k-q.x)+sin(k+q.y), sin(k-q.y)+cos(k+q.x)); c+=1./length(vec2(p.x/(sin(q.x+k)/.14),p.y/(cos(q.y+k)/.14))); } c=1.17-pow(c/3.,1.4); return pow(abs(c),7.); }
        void main(){
          if(vK>1.5){ // falling water
            float s=.5+.5*sin(vU.x*88.+3.*sin(vU.x*19.)+sin(vU.y*7.-uTime*9.)); float k=smoothstep(.35,1.,s)*(.55+.45*sin(vU.y*23.-uTime*21.+vU.x*40.)); gl_FragColor=vec4(vec3(.95,.86,.80),.10+.34*k); return; }
          vec3 V=normalize(vW-cameraPosition); vec2 p=vW.xz; float t=uTime;
          vec2 g=vec2(cos(p.x*3.1+p.y*1.7+t*1.3)+.7*cos(p.x*6.3-p.y*2.9-t*1.9)+.4*cos(p.x*11.+p.y*7.+t*3.1), cos(p.y*3.7-p.x*1.3-t*1.1)+.7*cos(p.y*5.9+p.x*3.7+t*1.7)+.4*cos(p.y*12.3-p.x*6.+t*2.7))*(vK>.5?.05:.017);
          vec3 n=normalize(vec3(-g.x,1.,-g.y)), r=reflect(V,n); r.y=abs(r.y)+.01;
          float fr=.025+.975*pow(1.-max(dot(n,-V),0.),5.);
          vec3 rf=skyAt(normalize(r),1.); rf=mirrorAt(gl_FragCoord.xy, g*1.4, rf);
          float s=max(dot(normalize(r),uSunDir),0.); rf+=vec3(1.,.6,.3)*(pow(s,700.)*2.+pow(s,60.)*.2);
          float cs=caus(p*3.1+V.xz*2.)*(vK>.5?.4:1.);
          vec3 body=vec3(.02,.30,.40)+vec3(.30,.75,.75)*cs*.5;
          float a=.15+cs*.10; a=a+(1.-a)*fr; vec3 c=mix(body,rf,fr/max(a,.001));
          gl_FragColor=vec4(mix(c,vec3(1.),uFlash),a); }`,
    }),
  );
  group.name = 'yard';
  yard.layers.enable(LAYER_CAST);
  leaves.layers.enable(LAYER_CAST);
  leaves.userData.shadowMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { mapArr: { value: tex } },
    vertexShader: 'attribute float layer; varying vec2 u; flat varying float l; void main(){ u=uv; l=layer; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform highp sampler2DArray mapArr; varying vec2 u; flat varying float l; void main(){ if(l>${CUT.toFixed(1)}){ vec4 c=texture(mapArr,vec3(u,l)); if(max(c.r,c.g)<.03) discard; } gl_FragColor=vec4(1.); }`,
  });
  floor.renderOrder = 5;
  yard.renderOrder = 4;
  leaves.renderOrder = 6;
  back.renderOrder = 8;
  backLeaves.renderOrder = 8;
  sea.renderOrder = 9;
  sea.frustumCulled = false;
  water.renderOrder = 60;
  water.userData.noMirror = true;
  group.add(floor, yard, leaves, back, backLeaves, sea, water, sky, ...over.meshes);
  for (const m of group.children) {
    m.matrixAutoUpdate = false;
    m.updateMatrix();
  }
  const heard = [],
    on = (t, f) => heard.push([t, G.on(t, f)]);
  on('worldChanged', e => (e.reset ? over.reset() : over.changed(e)));
  return {
    group,
    yard,
    sky,
    over,
    update: dt => over.update(dt),
    restore() {},
    dispose() {
      for (const h of heard) G.off(...h);
      over.reset();
      group.removeFromParent();
      for (const o of group.children) {
        o.dispatchEvent({ type: 'dispose' });
        o.geometry.dispose();
        o.material.dispose();
      }
    },
  };
}
// a fan that starts at the foot of the cliff and runs out to the horizon
function seaGeo() {
  const p = [],
    ix = [],
    R = [0, 14, 34, 70, 130, 240, 480, 1000, 2400, 6000],
    n = 48;
  for (const r of R) for (let i = 0; i <= n; i++) {
    const a = PI * (i / n) - PI;
    p.push(Math.cos(a) * (r + 1) * (r < 200 ? 6 : 1.4), SEA_Y, -30 + Math.sin(a) * r);
  }
  for (let j = 0; j + 1 < R.length; j++)
    for (let i = 0; i < n; i++) {
      const a = j * (n + 1) + i,
        b = a + n + 1;
      ix.push(a, a + 1, b, b, a + 1, b + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(ix);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
  return g;
}
function waterGeo() {
  const p = [],
    k = [],
    u = [],
    ix = [],
    quad = (x0, z0, x1, z1, y) => {
      const f = p.length / 3;
      p.push(x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z0);
      for (let i = 0; i < 4; i++) k.push(0), u.push(0, 0);
      ix.push(f, f + 1, f + 2, f, f + 2, f + 3);
    },
    round = (x, z, r, y) => {
      const f = p.length / 3;
      p.push(x, y, z);
      k.push(1), u.push(0, 0);
      for (let i = 0; i <= 40; i++) p.push(x + Math.cos((i / 40) * 2 * PI) * r, y, z + Math.sin((i / 40) * 2 * PI) * r), k.push(1), u.push(0, 0);
      for (let i = 1; i <= 40; i++) ix.push(f, f + i + 1, f + i);
    },
    // water over the rim of a bowl: it leaves the edge and falls
    fall = (x, z, r0, y0, r1, y1) => {
      const f = p.length / 3,
        m = 6,
        n = 40;
      for (let j = 0; j <= m; j++) {
        const t = j / m,
          r = r0 + (r1 - r0) * Math.sqrt(t),
          y = y0 + (y1 - y0) * t * t;
        for (let i = 0; i <= n; i++) p.push(x + Math.cos((i / n) * 2 * PI) * r, y, z + Math.sin((i / n) * 2 * PI) * r), k.push(2), u.push(i / n, t * (y0 - y1));
      }
      for (let j = 0; j < m; j++)
        for (let i = 0; i < n; i++) {
          const a = f + j * (n + 1) + i,
            b = a + n + 1;
          ix.push(a, b, a + 1, a + 1, b, b + 1, a, a + 1, b, a + 1, b + 1, b);
        }
    };
  quad(pool.x0 + 0.1, pool.z0 + 0.1, pool.x1 - 0.1, pool.z1 - 0.1, pool.water);
  const { x, z } = RING;
  round(x, z, 2.34, 0.46);
  round(x, z, 1.02, 1.44);
  round(x, z, 0.5, 2.18);
  fall(x, z, 1.09, 1.44, 1.4, 0.46);
  fall(x, z, 0.56, 2.18, 0.76, 1.44);
  fall(x, z, 0.05, 2.62, 0.3, 2.18);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  g.setAttribute('kind', new THREE.Float32BufferAttribute(k, 1));
  g.setIndex(ix);
  g.computeBoundingSphere();
  return g;
}
