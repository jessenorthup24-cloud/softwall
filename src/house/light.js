// Light grid: 0.5 m cells whose faces coincide with wall centre lines, so trilinear sampling never leaks through a wall.
// Every cell gathers sky, bounced sun, bounced ambient and lamps along a fixed set of directions. The rays walk precomputed
// step lists over "face openness" (0 = wall, 1 = air), which is only array lookups. Holes change face openness -> light floods in.
import * as THREE from 'three';
import { G } from '../core/ctx.js';
import { U, LIGHT_SCALE } from '../core/materials.js';
import { LAYERS, LAYER_AVG } from './textures.js';
import { keys, keyAt, listKeys } from '../core/keys.js';
const C = 0.5;
// the box of cells is as big as the map asks for: spec.light in src/maps
let spec = null,
  O = [0, 0, 0],
  NX = 0,
  NY = 0,
  NZ = 0,
  NC = 0,
  SY = 0,
  SZ = 0,
  STR = [1, 0, 0],
  DIM = [0, 0, 0],
  LAMP_R = 6.5;
const idx = (x, y, z) => x + y * SY + z * SZ;
let open, // open[a][c]: between cell c and c + STR[a]
  mat, // surface layer seen from the low / high side of the face
  flag, // 1 = has a panel (may open), 2 = permanent
  edge,
  solid,
  inside,
  dirty,
  moving,
  E,
  tgt,
  sunV,
  bytes,
  ALL, // what a cell sends on: E, and with key lamps their direct light too, which E and the texture then leave out
  K = null, // direct light of the key lamps (core/keys.js), per cell
  own, // the four of them that matter most in a cell, and how much
  ownW,
  ids,
  idTex = null;
function allocate(L) {
  spec = L;
  O = L.origin;
  [NX, NY, NZ] = DIM = L.cells;
  NC = NX * NY * NZ;
  SY = NX;
  SZ = NX * NY;
  STR = [1, SY, SZ];
  LAMP_R = L.reach ?? 6.5;
  const u8 = (n = NC) => new Uint8Array(n);
  open = [0, 1, 2].map(() => new Float32Array(NC).fill(1));
  mat = [0, 1, 2].map(() => [u8().fill(255), u8().fill(255)]);
  flag = [0, 1, 2].map(() => u8());
  edge = u8();
  solid = u8();
  inside = u8();
  dirty = u8();
  moving = u8();
  E = new Float32Array(NC * 3);
  tgt = new Float32Array(NC * 3);
  ALL = E;
  K = own = ownW = ids = null;
  idTex?.dispose();
  idTex = null;
  sunV = new Float32Array(NC);
  bytes = u8(NC * 4);
  near = new Int32Array(NC * 2);
  far = new Int32Array(NC * 2);
  NR = near.length;
  act = new Int32Array(NC);
  nh = nt = fh = ft = actN = actI = 0;
  faceQ.length = faceHead = jobs.length = 0;
  changed = null;
  lampOf.clear();
  clean = true;
}
let open0,
  K0,
  E0,
  sun0,
  bytes0,
  clean = true,
  tex,
  lamps = [],
  lampOf = new Map(),
  sunPaths = [],
  dirs = [],
  ready = false;
const sun = new Float32Array(3),
  sunC = new Float32Array(3),
  out = new Float32Array(3);
const nx = new Float32Array(3);
// ---------------------------------------------------------------- directions: step lists as packed ints (axis | sign<<2)
function path(d, o = [0, 0, 0], len = 30) {
  const p = [C / 2 + o[0], C / 2 + o[1], C / 2 + o[2]],
    t = [0, 0, 0],
    dt = [0, 0, 0],
    list = [];
  for (let a = 0; a < 3; a++) {
    dt[a] = Math.abs(d[a]) < 1e-6 ? 1e9 : C / Math.abs(d[a]);
    t[a] = Math.abs(d[a]) < 1e-6 ? 1e9 : (d[a] > 0 ? C - p[a] : p[a]) / Math.abs(d[a]);
  }
  for (let i = 0; i < 90; i++) {
    const a = t[0] < t[1] ? (t[0] < t[2] ? 0 : 2) : t[1] < t[2] ? 1 : 2;
    if (t[a] > len) break;
    list.push(a | (d[a] < 0 ? 4 : 0));
    t[a] += dt[a];
  }
  return Uint8Array.from(list);
}
function setupDirs() {
  const n = 44;
  dirs = [];
  for (let i = 0; i < n; i++) {
    const y = 1 - ((i + 0.5) / n) * 2,
      r = Math.sqrt(1 - y * y),
      a = i * 2.399963 + 0.35,
      d = [Math.cos(a) * r, y, Math.sin(a) * r];
    dirs.push({ d, p: path(d), s: spec.sky(d, sun) });
  }
  sunPaths = [
    [0, 0, 0],
    [0.16, 0.16, -0.16],
    [-0.16, -0.16, 0.16],
    [0.16, -0.16, 0.16],
    [-0.16, 0.16, -0.16],
  ].map(o => path([...sun], o));
}
function sunVis(c0) {
  let s = 0;
  for (const p of sunPaths) {
    let c = c0,
      T = 1;
    for (let i = 0; i < p.length; i++) {
      if (edge[c]) break;
      const k = p[i],
        a = k & 3;
      if (k & 4) {
        c -= STR[a];
        T *= open[a][c];
      } else {
        T *= open[a][c];
        c += STR[a];
      }
      if (T < 0.02) {
        T = 0;
        break;
      }
    }
    s += T;
  }
  return s / sunPaths.length;
}
// gather one cell into out[]
function gather(c0, bounce) {
  let r = 0.012,
    g = 0.013,
    b = 0.02;
  const nd = dirs.length,
    inv = 1 / nd;
  for (let j = 0; j < nd; j++) {
    const D = dirs[j],
      p = D.p;
    let c = c0,
      T = 1;
    for (let i = 0; i < p.length; i++) {
      if (edge[c]) break;
      const k = p[i],
        a = k & 3,
        neg = k & 4,
        f = neg ? c - STR[a] : c,
        o = open[a][f];
      if (o < 0.995) {
        const w = T * (1 - o) * inv,
          m = mat[a][neg ? 1 : 0][f],
          A = m === 255 ? DEF : LAYER_AVG[m],
          nl = neg ? sun[a] : -sun[a],
          sv = nl > 0 ? sunV[c] * nl : 0,
          q = c * 3,
          bo = bounce;
        r += w * A[0] * (ALL[q] * bo + sunC[0] * sv);
        g += w * A[1] * (ALL[q + 1] * bo + sunC[1] * sv);
        b += w * A[2] * (ALL[q + 2] * bo + sunC[2] * sv);
        T *= o;
        if (T < 0.02) {
          T = 0;
          break;
        }
      }
      c = neg ? c - STR[a] : c + STR[a];
    }
    if (T > 0) {
      T *= inv;
      r += D.s[0] * T;
      g += D.s[1] * T;
      b += D.s[2] * T;
    }
  }
  const x = O[0] + ((c0 % NX) + 0.5) * C,
    y = O[1] + ((((c0 / SY) | 0) % NY) + 0.5) * C,
    z = O[2] + (((c0 / SZ) | 0) + 0.5) * C;
  for (let i = 0; i < lamps.length; i++) {
    const l = lamps[i];
    if (!l.on) continue;
    const dx = l.x - x,
      dy = l.y - y,
      dz = l.z - z,
      d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > LAMP_R * LAMP_R) continue;
    const v = walk(c0, x, y, z, dx, dy, dz);
    if (v <= 0) continue;
    const f = 1 - d2 / (LAMP_R * LAMP_R),
      k = (v * l.p * f * f * 1.15) / (0.55 + d2 * 0.62);
    r += l.c[0] * k;
    g += l.c[1] * k;
    b += l.c[2] * k;
  }
  out[0] = r;
  out[1] = g;
  out[2] = b;
  if (K) direct(c0, x, y, z);
}
// the lamps of core/keys.js: how much of each gets here, and which four matter
const LW = new Float32Array(5),
  LI = new Uint8Array(5);
function direct(c, x, y, z) {
  let r = 0,
    g = 0,
    b = 0;
  LW.fill(0);
  LI.fill(0);
  for (const l of keys.list) {
    if (l.dead) continue;
    const dx = l.pos.x - x,
      dy = l.pos.y - y,
      dz = l.pos.z - z,
      d2 = dx * dx + dy * dy + dz * dz,
      a = keyAt(l, dx, dy, dz, d2);
    if (a <= 0.0004) continue;
    const k = a * walk(c, x, y, z, dx, dy, dz);
    if (k <= 0) continue;
    r += l.col[0] * k;
    g += l.col[1] * k;
    b += l.col[2] * k;
    let i = 4;
    if (k <= LW[3]) continue;
    for (i = 3; i > 0 && LW[i - 1] < k; i--) {
      LW[i] = LW[i - 1];
      LI[i] = LI[i - 1];
    }
    LW[i] = k;
    LI[i] = l.n;
  }
  const q = c * 3,
    o = c * 4;
  K[q] = r;
  K[q + 1] = g;
  K[q + 2] = b;
  for (let i = 0; i < 4; i++) {
    own[o + i] = LI[i];
    ownW[o + i] = LW[i];
  }
}
// a lamp may reach a corner of a cell and not its middle: every cell knows the lamps of its neighbours too
function encodeIds(c) {
  LW.fill(0);
  LI.fill(0);
  for (let n = -1; n < 6; n++) {
    const e = n < 0 ? c : c + (n & 1 ? STR[n >> 1] : -STR[n >> 1]);
    if (e < 0 || e >= NC) continue;
    for (let j = e * 4, m = n < 0 ? 1 : 0.5, h = j + 4; j < h; j++) {
      const id = own[j],
        k = ownW[j] * m;
      if (!id) break;
      if (k <= LW[3]) continue;
      let i = 0;
      while (i < 4 && LI[i] !== id) i++;
      if (i < 4 && LW[i] >= k) continue;
      if (i > 3) i = 3;
      for (; i > 0 && LW[i - 1] < k; i--) {
        LW[i] = LW[i - 1];
        LI[i] = LI[i - 1];
      }
      LW[i] = k;
      LI[i] = id;
    }
  }
  const o = c * 4;
  ids[o] = LI[0];
  ids[o + 1] = LI[1];
  ids[o + 2] = LI[2];
  ids[o + 3] = LI[3];
}
const sum = c => {
  if (!K) return;
  const q = c * 3;
  ALL[q] = E[q] + K[q];
  ALL[q + 1] = E[q + 1] + K[q + 1];
  ALL[q + 2] = E[q + 2] + K[q + 2];
};
const DEF = [0.22, 0.2, 0.15];
function walk(c, x, y, z, dx, dy, dz) {
  // transmittance along a free segment
  let cx = c % NX,
    cy = ((c / SY) | 0) % NY,
    cz = (c / SZ) | 0;
  const sx = dx > 0 ? 1 : -1,
    sy = dy > 0 ? 1 : -1,
    sz = dz > 0 ? 1 : -1,
    ax = Math.abs(dx) + 1e-9,
    ay = Math.abs(dy) + 1e-9,
    az = Math.abs(dz) + 1e-9;
  let tx = C / 2 / ax,
    ty = C / 2 / ay,
    tz = C / 2 / az,
    T = 1;
  const ex = C / ax,
    ey = C / ay,
    ez = C / az;
  for (let i = 0; i < 48; i++) {
    if (tx <= ty && tx <= tz) {
      if (tx > 1) return T;
      T *= sx > 0 ? open[0][c] : open[0][c - 1];
      c += sx;
      cx += sx;
      tx += ex;
      if (cx < 0 || cx >= NX) return 0;
    } else if (ty <= tz) {
      if (ty > 1) return T;
      T *= sy > 0 ? open[1][c] : open[1][c - SY];
      c += sy * SY;
      cy += sy;
      ty += ey;
      if (cy < 0 || cy >= NY) return 0;
    } else {
      if (tz > 1) return T;
      T *= sz > 0 ? open[2][c] : open[2][c - SZ];
      c += sz * SZ;
      cz += sz;
      tz += ez;
      if (cz < 0 || cz >= NZ) return 0;
    }
    if (T < 0.02) return 0;
  }
  return T;
}
// ---------------------------------------------------------------- setup
function rasterise(layout) {
  for (let z = 0; z < NZ; z++)
    for (let y = 0; y < NY; y++)
      for (let x = 0; x < NX; x++) if (!x || !z || !y || x === NX - 1 || y === NY - 1 || z === NZ - 1) edge[idx(x, y, z)] = 1;
  const sub = [
      [-0.125, -0.125],
      [0.125, -0.125],
      [-0.125, 0.125],
      [0.125, 0.125],
    ],
    cc = [0, 0, 0],
    P = [0, 0, 0];
  const glazed = new Set((layout.glass || []).map(g => g.opening));
  for (const p of layout.panels) {
    const n = [p.u[1] * p.v[2] - p.u[2] * p.v[1], p.u[2] * p.v[0] - p.u[0] * p.v[2], p.u[0] * p.v[1] - p.u[1] * p.v[0]],
      q = [0, 1, 2].map(i => p.origin[i] + p.u[i] * p.w + p.v[i] * p.h),
      lo = [0, 1, 2].map(i => Math.max(0, Math.floor((Math.min(p.origin[i], q[i]) - O[i]) / C - 1))),
      hi = [0, 1, 2].map(i => Math.min(DIM[i] - 1, Math.ceil((Math.max(p.origin[i], q[i]) - O[i]) / C + 1)));
    for (let a = 0; a < 3; a++) {
      if (Math.abs(n[a]) < 0.05) continue;
      const b = (a + 1) % 3,
        e = (a + 2) % 3;
      for (cc[2] = lo[2]; cc[2] <= hi[2]; cc[2]++)
        for (cc[1] = lo[1]; cc[1] <= hi[1]; cc[1]++)
          for (cc[0] = lo[0]; cc[0] <= hi[0]; cc[0]++) {
            if (cc[a] >= DIM[a] - 1) continue;
            let bl = 0,
              hit = 0;
            for (const s of sub) {
              for (let i = 0; i < 3; i++) P[i] = O[i] + (cc[i] + 0.5) * C - p.origin[i];
              P[b] += s[0];
              P[e] += s[1];
              const d0 = P[0] * n[0] + P[1] * n[1] + P[2] * n[2],
                t = -d0 / (n[a] * C);
              if (t < -1e-6 || t >= 1 - 1e-6) continue;
              P[a] += t * C;
              const u = P[0] * p.u[0] + P[1] * p.u[1] + P[2] * p.u[2],
                v = P[0] * p.v[0] + P[1] * p.v[1] + P[2] * p.v[2];
              if (u < 0 || v < 0 || u > p.w || v > p.h) continue;
              hit = 1;
              const o = p.openings.find(o => o.kind !== 'hatch' && u > o.x && u < o.x + o.w && v > o.y && v < o.y + o.h);
              bl += o ? (glazed.has(o.id) ? 0.12 : 0) : 1;
            }
            if (hit) {
              const c = idx(...cc);
              open[a][c] *= 1 - bl / 4;
              flag[a][c] |= p.type === 'ground' || p.type === 'concrete' ? 3 : 1;
              const low = n[a] < 0 ? p.matA : p.matB,
                high = n[a] < 0 ? p.matB : p.matA;
              mat[a][0][c] = LAYERS[low] ?? 255;
              mat[a][1][c] = LAYERS[high] ?? 255;
            }
          }
    }
  }
  // the earth around the basement, and the fixed gable triangles
  const y0 = Math.round((0 - O[1]) / C),
    hole = (x, z) => layout.groundHoles.some(h => x > h.min[0] && x < h.max[0] && z > h.min[1] && z < h.max[1]),
    foot = (x, z) => layout.rooms.some(r => r.level === 0 && x > r.min[0] && x < r.max[0] && z > r.min[2] && z < r.max[2]);
  for (let z = 0; z < NZ; z++)
    for (let x = 0; x < NX; x++) {
      const wx = O[0] + (x + 0.5) * C,
        wz = O[2] + (z + 0.5) * C;
      if (!hole(wx, wz)) {
        for (let y = 0; y < y0; y++) solid[idx(x, y, z)] = 1;
        const c = idx(x, y0 - 1, z);
        open[1][c] = 0;
        flag[1][c] = 3;
        if (!foot(wx, wz)) mat[1][1][c] = LAYERS[spec.ground || 'grass'];
      }
      if (foot(wx, wz) || hole(wx, wz)) for (let y = 0; y < NY; y++) inside[idx(x, y, z)] = 1;
    }
  // what no panel stands for: the gable triangles of a pitched roof. shut(axis, x, y, z, layer) closes the face on the high side of a cell for good
  spec.extra?.({
    O,
    C,
    DIM,
    shut(a, x, y, z, layer) {
      const c = idx(x, y, z);
      open[a][c] = 0;
      flag[a][c] = 3;
      mat[a][0][c] = mat[a][1][c] = LAYERS[layer];
    },
  });
}
function encode(c) {
  // neighbour blur across open faces, then sqrt encode
  const F = keys.on ? E : ALL; // lamps that light by themselves are not in the grid
  let r = F[c * 3] * 2,
    g = F[c * 3 + 1] * 2,
    b = F[c * 3 + 2] * 2,
    w = 2;
  const x = c % NX,
    y = ((c / SY) | 0) % NY,
    z = (c / SZ) | 0;
  if (solid[c]) w = r = g = b = 1e-6;
  const add = (q, o) => {
    if (solid[q] && !solid[c]) return;
    if (solid[c]) {
      if (solid[q]) return;
      o = 1;
    }
    r += F[q * 3] * o;
    g += F[q * 3 + 1] * o;
    b += F[q * 3 + 2] * o;
    w += o;
  };
  if (x) add(c - 1, open[0][c - 1]);
  if (x < NX - 1) add(c + 1, open[0][c]);
  if (y) add(c - SY, open[1][c - SY]);
  if (y < NY - 1) add(c + SY, open[1][c]);
  if (z) add(c - SZ, open[2][c - SZ]);
  if (z < NZ - 1) add(c + SZ, open[2][c]);
  const s = 1 / (w * LIGHT_SCALE),
    q = c * 4;
  bytes[q] = Math.min(255, Math.sqrt(r * s) * 255 + 0.5);
  bytes[q + 1] = Math.min(255, Math.sqrt(g * s) * 255 + 0.5);
  bytes[q + 2] = Math.min(255, Math.sqrt(b * s) * 255 + 0.5);
  if (K) bytes[q + 3] = keys.on ? Math.min(255, Math.sqrt((K[c * 3] * 0.33 + K[c * 3 + 1] * 0.5 + K[c * 3 + 2] * 0.17) / LIGHT_SCALE) * 255) : 0; // for smoke and dust, see gridAll()
}
// ---------------------------------------------------------------- queues (time-sliced)
let near = null,
  far = null,
  NR = 0,
  nh = 0,
  nt = 0,
  fh = 0,
  ft = 0;
const faceQ = [];
let faceHead = 0,
  changed = null,
  act = null,
  actN = 0,
  actI = 0,
  upT = 0,
  dirtyTex = false;
const va = new THREE.Vector3(),
  vb = new THREE.Vector3();
function touch(c, first, n = 2) {
  if (solid[c] || edge[c]) return;
  if (!dirty[c]) {
    if (first) {
      near[nt] = c;
      nt = (nt + 1) % NR;
    } else {
      far[ft] = c;
      ft = (ft + 1) % NR;
    }
  }
  dirty[c] = Math.max(dirty[c], n);
}
const jobs = []; // rings of cells still to be queued, nearest first
function region(x, y, z, R, core, n) {
  jobs.push({ c: [x, y, z].map((v, i) => Math.floor((v - O[i]) / C)), r: Math.ceil(R / C), k: Math.ceil(core / C), n, s: 0 });
}
function ring() {
  const J = jobs[0],
    { c, r, k, n } = J,
    s = J.s++;
  if (s >= r) jobs.shift();
  {
    for (let dz = -s; dz <= s; dz++)
      for (let dy = -Math.min(s, 7); dy <= Math.min(s, 7); dy++) {
        const full = Math.abs(dz) === s || Math.abs(dy) === s;
        for (let dx = -s; dx <= s; dx += full ? 1 : 2 * s || 1) {
          const X = c[0] + dx,
            Y = c[1] + dy,
            Z = c[2] + dz;
          if (X < 0 || Y < 0 || Z < 0 || X >= NX || Y >= NY || Z >= NZ) continue;
          const i = idx(X, Y, Z);
          if (inside[i] || s < 4) touch(i, s <= k, s <= k + 2 ? n : 1);
        }
      }
  }
}
function work(budget) {
  const t0 = performance.now();
  let k = 0;
  while (faceHead < faceQ.length) {
    const f = faceQ[faceHead++],
      a = f % 3,
      c = (f - a) / 3,
      x = c % NX,
      y = ((c / SY) | 0) % NY,
      z = (c / SZ) | 0;
    va.set(O[0] + (x + 0.5) * C, O[1] + (y + 0.5) * C, O[2] + (z + 0.5) * C);
    vb.copy(va);
    vb.setComponent(a, vb.getComponent(a) + C);
    const o = G.world.openness(va, vb),
      old = open[a][c];
    flag[a][c] &= ~4;
    if (Math.abs(o - old) > 0.05) {
      open[a][c] = o;
      const px = va.x + (a === 0 ? 0.25 : 0),
        py = va.y + (a === 1 ? 0.25 : 0),
        pz = va.z + (a === 2 ? 0.25 : 0),
        w = Math.abs(o - old);
      if (!changed) changed = { x: 0, y: 0, z: 0, w: 0, n: 0 };
      changed.x += px * w;
      changed.y += py * w;
      changed.z += pz * w;
      changed.w += w;
      changed.n++;
    }
    if (faceHead >= faceQ.length) {
      faceQ.length = faceHead = 0;
      if (changed) {
        const q = changed,
          s = Math.min(1, q.w / 4);
        changed = null;
        sunDirtyAround(q.x / q.w, q.y / q.w, q.z / q.w);
        region(q.x / q.w, q.y / q.w, q.z / q.w, 4 + s * 4.5, 2.5, 2);
      }
      break;
    }
    if (performance.now() - t0 > budget) return;
  }
  while (jobs.length) {
    ring();
    if (performance.now() - t0 > budget) return;
  }
  while (nh !== nt || fh !== ft) {
    let c;
    if (nh !== nt) {
      c = near[nh];
      nh = (nh + 1) % NR;
    } else {
      c = far[fh];
      fh = (fh + 1) % NR;
    }
    const n = dirty[c];
    dirty[c] = 0;
    sunV[c] = sunVis(c);
    gather(c, 0.85);
    tgt[c * 3] = out[0];
    tgt[c * 3 + 1] = out[1];
    tgt[c * 3 + 2] = out[2];
    if (K) {
      sum(c);
      encodeIds(c);
      for (const s of STR) {
        encodeIds(c - s);
        encodeIds(c + s);
      }
      idTex.needsUpdate = true;
    }
    if (!moving[c]) {
      moving[c] = 1;
      act[actN++] = c;
    }
    if (n > 1) {
      dirty[c] = 0;
      touch(c, false, n - 1);
    }
    if ((++k & 3) === 0 && performance.now() - t0 > budget) return;
  }
}
function sunDirtyAround(x, y, z) {
  // follow the sun ray from the new hole into the house so the lit patch bounces right away
  for (let i = 0; i < 24; i++) {
    const X = Math.floor((x - sun[0] * i * 0.45 - O[0]) / C),
      Y = Math.floor((y - sun[1] * i * 0.45 - O[1]) / C),
      Z = Math.floor((z - sun[2] * i * 0.45 - O[2]) / C);
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++)
        for (let e = -1; e <= 1; e++) {
          const p = X + a,
            q = Y + b,
            r = Z + e;
          if (p > 0 && q > 0 && r > 0 && p < NX - 1 && q < NY - 1 && r < NZ - 1) {
            const c = idx(p, q, r);
            sunV[c] = sunVis(c);
          }
        }
  }
}
export const light = {
  tex: null,
  layout: null,
  lamps,
  get cells() {
    return [NX, NY, NZ];
  },
  // everything the baked file depends on; a stale file is ignored and the light is computed at load instead (~0.4 s)
  key(layout) {
    let h = 2166136261;
    const s = JSON.stringify([
      layout.panels.map(p => [p.origin, p.w, p.h, p.type, p.matA, p.matB, p.openings]),
      layout.lamps.map(l => [l.pos, l.color, l.power, ...(l.key ? [l.key] : [])]),
      [...sun],
      [...sunC],
      dirs.length,
      LAMP_R,
      LAYER_AVG.map(a => a.map(v => v.toFixed(2))),
      [O, DIM, spec.sky.toString().length, C],
      4,
    ]);
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return h >>> 0;
  },
  bake() {
    const o = new Uint8Array(4 + NC * 4);
    new DataView(o.buffer).setUint32(0, this.key(this.layout));
    for (let c = 0; c < NC; c++) {
      for (let j = 0; j < 3; j++) o[4 + c * 4 + j] = Math.min(255, Math.sqrt(E[c * 3 + j] / 6) * 255 + 0.5);
      o[4 + c * 4 + 3] = sunV[c] * 255 + 0.5;
    }
    return o;
  },
  /** L: the box and the sky of this map, baked: what tools/bake.mjs worked out for it, or null */
  init(layout, L, baked) {
    this.layout = layout;
    allocate(L);
    const S = U.uSunDir.value,
      SC = U.uSunCol.value;
    sun.set([S.x, S.y, S.z]);
    sunC.set([SC.r, SC.g, SC.b]);
    setupDirs();
    rasterise(layout);
    listKeys(layout);
    if (keys.list.length) {
      ALL = new Float32Array(NC * 3);
      K = new Float32Array(NC * 3);
      own = new Uint8Array(NC * 4);
      ownW = new Float32Array(NC * 4);
      ids = new Uint8Array(NC * 4);
    }
    lamps = this.lamps = layout.lamps.map(l => ({ id: l.id, x: l.pos[0], y: l.pos[1], z: l.pos[2], c: l.color, p: l.power, on: true }));
    for (const p of layout.props)
      p.parts.forEach((q, i) => {
        if (q.lamp) lampOf.set(p.id + '|' + i, q.lamp);
      });
    const t0 = performance.now(),
      hit = (this.baked = !!baked && baked.length === 4 + NC * 4 && new DataView(baked.buffer, baked.byteOffset).getUint32(0) === this.key(layout));
    if (hit) {
      for (let c = 0; c < NC; c++) {
        for (let j = 0; j < 3; j++) {
          const v = baked[4 + c * 4 + j] / 255;
          E[c * 3 + j] = v * v * 6;
        }
        sunV[c] = baked[7 + c * 4] / 255;
      }
      tgt.set(E);
    } else for (let c = 0; c < NC; c++) if (!solid[c]) sunV[c] = sunVis(c);
    if (!hit)
      for (let pass = 0; pass < 2; pass++) {
        for (let c = 0; c < NC; c++) {
          if (solid[c]) continue;
          if (!inside[c] && pass) continue;
          gather(c, pass ? 0.85 : 0.5);
          const q = c * 3;
          tgt[q] = out[0];
          tgt[q + 1] = out[1];
          tgt[q + 2] = out[2];
        }
        E.set(tgt);
        if (K) for (let c = 0; c < NC; c++) sum(c);
      }
    else if (K)
      for (let c = 0; c < NC; c++) {
        if (solid[c]) continue;
        direct(c, O[0] + ((c % NX) + 0.5) * C, O[1] + ((((c / SY) | 0) % NY) + 0.5) * C, O[2] + (((c / SZ) | 0) + 0.5) * C);
        sum(c);
      }
    if (K) for (let c = 0; c < NC; c++) encodeIds(c);
    keys.setup();
    for (let c = 0; c < NC; c++) encode(c);
    this.ms = performance.now() - t0;
    tex?.dispose();
    tex = this.tex = new THREE.Data3DTexture(bytes, NX, NY, NZ);
    tex.format = THREE.RGBAFormat;
    tex.type = THREE.UnsignedByteType;
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    tex.wrapS = tex.wrapT = tex.wrapR = THREE.ClampToEdgeWrapping;
    tex.unpackAlignment = 4;
    tex.needsUpdate = true;
    U.uLightTex.value = tex;
    if (K) {
      idTex = new THREE.Data3DTexture(ids, NX, NY, NZ);
      idTex.unpackAlignment = 4;
      idTex.needsUpdate = true;
      U.uKeyIds.value = idTex;
    }
    U.uLightMin.value.set(...O);
    U.uLightInv.value.set(1 / (NX * C), 1 / (NY * C), 1 / (NZ * C));
    U.uLightBias.value = 0.3;
    open0 = open.map(a => a.slice());
    E0 = E.slice();
    sun0 = sunV.slice();
    bytes0 = bytes.slice();
    if (K) K0 = [ALL, K, own, ownW, ids].map(a => a.slice());
    ready = true;
    return this;
  },
  // re-reads the openness of every wall face in the box from the world, then re-lights what it affects
  relight(min, max) {
    if (!ready || G.world?.stub) return;
    clean = false;
    const lo = [0, 1, 2].map(i => Math.max(0, Math.floor((min[i] - O[i]) / C) - 1)),
      hi = [0, 1, 2].map(i => Math.min(DIM[i] - 2, Math.floor((max[i] - O[i]) / C)));
    for (let z = lo[2]; z <= hi[2]; z++)
      for (let y = lo[1]; y <= hi[1]; y++)
        for (let x = lo[0]; x <= hi[0]; x++) {
          const c = idx(x, y, z);
          for (let a = 0; a < 3; a++)
            if (flag[a][c] === 1) {
              flag[a][c] = 5;
              faceQ.push(c * 3 + a);
            }
        }
  },
  killLamp(id) {
    const l = lamps.find(q => q.id === id);
    if (!l || !l.on) return;
    l.on = false;
    clean = false;
    keys.kill(id);
    region(l.x, l.y, l.z, LAMP_R, 3.5, 2);
  },
  setLamp(id, on) {
    const l = lamps.find(q => q.id === id);
    if (l && l.on !== on) {
      l.on = on;
      clean = false;
      region(l.x, l.y, l.z, LAMP_R, 3.5, 2);
    }
  },
  reset() {
    if (!ready || clean) return;
    for (let a = 0; a < 3; a++) {
      open[a].set(open0[a]);
      for (let c = 0; c < NC; c++) flag[a][c] &= 3;
    }
    E.set(E0);
    tgt.set(E0);
    sunV.set(sun0);
    dirty.fill(0);
    moving.fill(0);
    nh = nt = fh = ft = actN = 0;
    faceQ.length = faceHead = 0;
    changed = null;
    jobs.length = 0;
    for (const l of lamps) l.on = true;
    bytes.set(bytes0);
    if (K) {
      [ALL, K, own, ownW, ids].forEach((a, i) => a.set(K0[i]));
      idTex.needsUpdate = true;
    }
    tex.needsUpdate = true;
    clean = true;
  },
  /** how bright it is at a place, 0 black .. about 1 by day. Only what the house gives, no gun lamps */
  at(x, y, z) {
    if (!E) return 0.3;
    const i = Math.floor((x - O[0]) / C),
      j = Math.floor((y - O[1]) / C),
      k = Math.floor((z - O[2]) / C);
    if (i < 0 || j < 0 || k < 0 || i >= NX || j >= NY || k >= NZ) return 0.3;
    const c = idx(i, j, k) * 3;
    return ALL[c] * 0.3 + ALL[c + 1] * 0.55 + ALL[c + 2] * 0.15;
  },
  sample(p, o = {}) {
    const x = Math.floor((p.x - O[0]) / C),
      y = Math.floor((p.y - O[1]) / C),
      z = Math.floor((p.z - O[2]) / C),
      c = idx(Math.min(NX - 1, Math.max(0, x)), Math.min(NY - 1, Math.max(0, y)), Math.min(NZ - 1, Math.max(0, z)));
    o.r = ALL[c * 3];
    o.g = ALL[c * 3 + 1];
    o.b = ALL[c * 3 + 2];
    return o;
  },
  _prof: { region, work, sunDirtyAround, queued: () => [nt - nh, ft - fh, faceQ.length - faceHead, actN] },
  busy: () => faceQ.length > 0 || jobs.length > 0 || nh !== nt || fh !== ft || actN > 0,
  update(dt) {
    G.yard?.update(dt);
    if (!ready) return;
    if (faceQ.length || jobs.length || nh !== nt || fh !== ft) work(this.budget ?? (G.q?.tier === 'low' ? 1.1 : 1.4));
    if (!actN) return; // blend towards the new light; a slice of the moving cells per frame, nearest-first order is kept
    const N = Math.min(actN, G.q?.tier === 'low' ? 500 : 1100),
      k = 1 - Math.exp(-dt * 7 * Math.max(1, actN / N));
    let w = 0;
    if (actI >= actN) actI = 0;
    for (let s = 0; s < N && actN; s++) {
      if (actI >= actN) actI = 0;
      const c = act[actI],
        q = c * 3;
      let d = 0;
      for (let j = 0; j < 3; j++) {
        const e = tgt[q + j] - E[q + j];
        E[q + j] += e * k;
        d += Math.abs(e);
      }
      if (d < 0.004) {
        E[q] = tgt[q];
        E[q + 1] = tgt[q + 1];
        E[q + 2] = tgt[q + 2];
        moving[c] = 0;
        act[actI] = act[--actN];
      } else actI++;
      sum(c);
      encode(c);
      w++;
    }
    upT += dt;
    if (upT > (G.q?.tier === 'low' ? 0.066 : 0.033) || !actN) {
      upT = 0;
      tex.needsUpdate = true;
    }
  },
};
// another quality: the same light, but the lamps move from the grid to the points or back. core/keys.js has heard of it first
G.on('quality', () => {
  if (!ready || !K) return;
  for (let c = 0; c < NC; c++) encode(c);
  bytes0.set(bytes); // the menu alone changes the quality, nothing is broken then
  tex.needsUpdate = true;
});
G.on('worldChanged', e => {
  if (e.reset) light.reset();
  else light.relight(e.min, e.max);
});
G.on('propBroken', e => {
  const pi = typeof e.part === 'number' ? e.part : (e.part?.pi ?? e.part?.index),
    id = lampOf.get(e.id + '|' + pi);
  if (id) light.killLamp(id);
});
