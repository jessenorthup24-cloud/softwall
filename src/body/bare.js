// The bare head and the plain shirt of somebody who is no soldier. The head in the body file is only finished as far as a helmet leaves it open: no crown, no
// eyes behind the lids. This makes a copy that is whole: crown, hair with some body to it, eyes, a closed mouth. Skin, brows, lips and hair
// colour are painted in skin.js (BARE). uv.y says how far inside a hollow
// (nostril, mouth, socket) a point is.
import { SHIRT } from './shirt.js';
const TAU = Math.PI * 2,
  CY = 1.72,
  CZ = 0.05,
  CROWN = 1.822,
  EYE = [0.0328, 1.7042, 0.1352, 0.0124];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  lerp = (a, b, k) => a + (b - a) * k,
  smooth = (a, b, x) => ((x = clamp((x - a) / (b - a), 0, 1)), x * x * (3 - 2 * x));
// hairline: angle from the front in degrees, height
const LINE = [
  [0, 1.7655],
  [14, 1.7675],
  [28, 1.7735],
  [40, 1.769],
  [50, 1.756],
  [57, 1.744],
  [61, 1.708],
  [66, 1.7035],
  [74, 1.704],
  [79, 1.714],
  [84, 1.742],
  [100, 1.742],
  [112, 1.728],
  [122, 1.672],
  [138, 1.644],
  [180, 1.636],
];
const line = deg => LINE.reduce((y, q, i) => (i ? y + (q[1] - LINE[i - 1][1]) * smooth(LINE[i - 1][0], q[0], deg) : q[1]), 0);
/** the same line for the shader; a: degrees from the front */
export const LINE_GLSL = LINE.map((q, i) => (i ? `${(q[1] - LINE[i - 1][1]).toFixed(5)}*smoothstep(${LINE[i - 1][0]}.,${q[0]}.,a)` : q[1].toFixed(4))).join('+').replace(/\+-/g, '-');
const field = (x, y, z) => y - line((Math.abs(Math.atan2(x, z - CZ)) * 360) / TAU);
/** how far the hair stands off the head here */
function lift(x, y, z) {
  if (Math.abs(x) > 0.088 && y < 1.745) return 0; // ears
  const k = smooth(-0.001, 0.014, field(x, y, z)),
    top = smooth(1.735, 1.812, y),
    front = smooth(0.09, 0.14, z) * top,
    lock = Math.sin(x * 330 + z * 60 + 1.3 * Math.sin(z * 70)) * 0.5 + Math.sin(x * 150 - z * 95 + 2) * 0.5;
  return k * (lerp(0.0055, 0.0185, top) + front * 0.004 + lock * lerp(0.0006, 0.0024, top));
}
const push = (p, x, y, z) => {
  const t = lift(x, y, z),
    dx = x,
    dy = Math.max(0, y - CY) * 1.2,
    dz = z - CZ,
    l = Math.hypot(dx, dy, dz) || 1;
  p[0] = x + (dx / l) * t;
  p[1] = y + (dy / l) * t;
  p[2] = z + (dz / l) * t;
};
/** a helmet wants a square head: the jaw and the temples come in a little, and the foot of the neck stays under the shirt when the arms go up */
const slim = (x, y, z) => x * (1 - 0.085 * smooth(1.7, 1.635, y) * smooth(1.575, 1.61, y) * smooth(0.02, 0.09, z) - 0.05 * smooth(1.725, 1.775, y) - 0.34 * smooth(1.572, 1.537, y));
/** lips that were modelled apart are brought together */
const mouth = (x, y, z) => {
  if (z < 0.145) return y;
  const k = 1 - smooth(0.02, 0.034, Math.abs(x));
  if (y > 1.6296 && y < 1.65) return y - 0.0019 * k * (1 - smooth(1.634, 1.65, y));
  if (y <= 1.6296 && y > 1.612) return y + 0.0014 * k * smooth(1.612, 1.624, y);
  return y;
};
const hollow = (x, y, z) => {
  const a = Math.abs(x);
  if (z < 0.09) return 0;
  if (y > 1.688 && y < 1.722 && a > 0.0185 && a < 0.054) return smooth(0.004, 0.009, 0.1505 - Math.max(0, a - 0.03) * 0.75 - z);
  if (y > 1.612 && y < 1.652 && a < 0.032) return smooth(0.002, 0.007, 0.1612 - a * 0.18 - z);
  if (y > 1.654 && y < 1.673 && a < 0.0125) return smooth(0, 0.005, 0.16 - z);
  return 0;
};
/** adds the part 'bare' in both levels of detail; d: the arrays of the body file, returned longer */
export function addBare(d) {
  const P = [],
    N = [],
    M = [],
    U = [],
    J = [],
    W = [],
    n0 = d.pos.length / 3,
    made = [];
  const add = (p, n, m, u, v, s) => {
    P.push(p[0], p[1], p[2]);
    N.push(n[0], n[1], n[2]);
    M.push(m);
    U.push(u, v);
    for (let k = 0; k < 4; k++) {
      J.push(d.j[s * 4 + k]);
      W.push(d.w[s * 4 + k]);
    }
    return M.length - 1;
  };
  for (const part of d.parts.filter(p => p.name === 'face')) {
    const first = M.length,
      ix = [],
      map = new Map(),
      weld = new Map(),
      id = [],
      p = [0, 0, 0],
      key = (x, y, z) => `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`;
    let crown = 0;
    for (const v of part.idx) {
      if (!map.has(v)) {
        const x = d.pos[v * 3],
          y = d.pos[v * 3 + 1],
          z = d.pos[v * 3 + 2],
          k = key(x, y, z);
        push(p, slim(x, y, z), mouth(x, y, z), z);
        const i = add(p, [0, 1, 2].map(q => d.nor[v * 4 + q] / 127), 7, field(x, y, z) > 0 ? 1 : 0, hollow(x, y, z), v);
        map.set(v, i);
        if (!weld.has(k)) weld.set(k, { i, x, y, z });
        id[i] = k;
        if (y > d.pos[crown * 3 + 1]) crown = v;
      }
      ix.push(map.get(v));
    }
    // the open rim, in order round the head
    const edge = new Map();
    for (let i = 0; i < ix.length; i += 3)
      for (let k = 0; k < 3; k++) {
        const a = id[ix[i + k]],
          b = id[ix[i + ((k + 1) % 3)]];
        if (a === b) continue;
        if (!edge.delete(b + '|' + a)) edge.set(a + '|' + b, [a, b]);
      }
    const rim = [...new Set([...edge.values()].flat())]
      .map(k => weld.get(k))
      .filter(q => q.y > 1.7)
      .map(q => ({ ...q, a: Math.atan2(q.x, q.z - CZ) }))
      .sort((a, b) => a.a - b.a);
    const R = part.lod ? 4 : 11,
      n = rim.length,
      ring = [];
    for (let r = 0; r <= R; r++) {
      const s = r / R,
        h = Math.sin((s * Math.PI) / 2),
        w = r === R ? 0 : Math.sqrt(Math.max(0, 1 - 0.42 * h - 0.58 * h * h)),
        z0 = CZ - 0.004 * h;
      ring[r] = [];
      for (let k = 0; k < (r === R ? 1 : n); k++) {
        const q = rim[k],
          x = slim(q.x, 1.78, q.z) * w,
          y = lerp(q.y, CROWN, h),
          z = z0 + (q.z - CZ) * w;
        push(p, x, y, z);
        ring[r].push(add(p, [0, 1, 0], 7, 1, 0, crown));
        id[ring[r][k]] = r ? 'c' + r + '.' + k : key(q.x, q.y, q.z);
      }
      if (!r) continue;
      for (let k = 0; k < n; k++) {
        const m = (k + 1) % n,
          a = ring[r - 1][k],
          b = ring[r - 1][m];
        if (r === R) ix.push(a, b, ring[r][0]);
        else ix.push(a, b, ring[r][m], a, ring[r][m], ring[r][k]);
      }
    }
    // smooth normals where the shape is new
    const sum = new Map();
    for (let i = 0; i < ix.length; i += 3) {
      const [a, b, c] = [ix[i] * 3, ix[i + 1] * 3, ix[i + 2] * 3],
        ux = P[b] - P[a],
        uy = P[b + 1] - P[a + 1],
        uz = P[b + 2] - P[a + 2],
        vx = P[c] - P[a],
        vy = P[c + 1] - P[a + 1],
        vz = P[c + 2] - P[a + 2],
        f = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      for (let k = 0; k < 3; k++) {
        const g = sum.get(id[ix[i + k]]) || [0, 0, 0];
        for (let q = 0; q < 3; q++) g[q] += f[q];
        sum.set(id[ix[i + k]], g);
      }
    }
    for (let i = first; i < M.length; i++) {
      const g = sum.get(id[i]);
      if (!g || !U[i * 2]) continue;
      const l = Math.hypot(...g) || 1;
      for (let q = 0; q < 3; q++) N[i * 3 + q] = g[q] / l;
    }
    // eyes: the front half of a ball each, looking a little outwards like everybody's
    const E = part.lod ? 6 : 14,
      C = part.lod ? 3 : 7;
    for (const s of [-1, 1]) {
      const grid = [];
      for (let r = 0; r <= C; r++)
        for (let k = 0; k < E; k++) {
          const t = (r / C) * 1.5,
            a = (k / E) * TAU,
            v = [Math.sin(t) * Math.cos(a), Math.sin(t) * Math.sin(a), Math.cos(t)];
          grid.push(add([s * EYE[0] + v[0] * EYE[3], EYE[1] + v[1] * EYE[3], EYE[2] + v[2] * EYE[3]], v, 8, clamp(v[0] * 0.5 + 0.5, 0, 1), clamp(v[1] * 0.5 + 0.5, 0, 1), crown));
        }
      for (let r = 1; r <= C; r++)
        for (let k = 0; k < E; k++) {
          const m = (k + 1) % E,
            o = (r - 1) * E;
          ix.push(grid[o + k], grid[o + E + k], grid[o + E + m], grid[o + k], grid[o + E + m], grid[o + m]);
        }
    }
    made.push({ name: 'bare', set: 'bare', lod: part.lod, count: ix.length, idx: Uint16Array.from(ix, i => i + n0) });
  }
  // the shirt where the armour was
  SHIRT.forEach((s, lod) => {
    const b = Uint8Array.from(atob(s), c => c.charCodeAt(0)),
      v = new DataView(b.buffer),
      n = v.getUint16(0, true),
      m = v.getUint16(2, true),
      c = v.getUint16(4, true),
      first = M.length + n0,
      jacket = d.parts.find(p => p.name === 'jacket' && p.lod === lod).idx,
      tris = 6 + n * 17,
      swap = tris + m * 2,
      bits = swap + c * 2,
      now = new Map(),
      ix = [];
    for (let i = 0; i < c; i++) now.set(v.getUint16(swap + i * 2, true), first + n - c + i);
    for (let i = 0; i < jacket.length; i++) {
      const t = (i / 3) | 0;
      if (!((b[bits + (t >> 3)] >> (t & 7)) & 1)) ix.push(now.get(jacket[i]) ?? jacket[i]);
    }
    for (let i = 0; i < n; i++) {
      const o = 6 + i * 9,
        q = 6 + n * 9 + i * 8;
      for (let k = 0; k < 3; k++) {
        P.push(v.getInt16(o + k * 2, true) / 1e4);
        N.push(v.getInt8(o + 6 + k) / 127);
      }
      for (let k = 0; k < 4; k++) {
        J.push(b[q + k]);
        W.push(b[q + 4 + k]);
      }
      const old = i < n - c ? -1 : v.getUint16(swap + (i - n + c) * 2, true); // jacket stays jacket
      M.push(old < 0 ? 9 : 0);
      U.push(...(old < 0 ? [0, 0] : [d.uv[old * 2] / 65535, d.uv[old * 2 + 1] / 65535]));
    }
    for (let i = 0; i < m; i++) ix.push(first + v.getUint16(tris + i * 2, true));
    made.push({ name: 'shirt', set: 'bare', lod, count: ix.length, idx: Uint16Array.from(ix) });
  });
  const grow = (T, a, b) => {
      const o = new T(a.length + b.length);
      o.set(a);
      o.set(b, a.length);
      return o;
    },
    nr = [];
  for (let i = 0; i < M.length; i++) nr.push(Math.round(N[i * 3] * 127), Math.round(N[i * 3 + 1] * 127), Math.round(N[i * 3 + 2] * 127), 0);
  return {
    pos: grow(Float32Array, d.pos, P),
    nor: grow(Int8Array, d.nor, nr),
    mat: grow(Uint8Array, d.mat, M),
    uv: grow(Uint16Array, d.uv, U.map(u => Math.round(clamp(u, 0, 1) * 65535))),
    j: grow(Uint8Array, d.j, J),
    w: grow(Uint8Array, d.w, W),
    parts: [...d.parts, ...made],
  };
}
