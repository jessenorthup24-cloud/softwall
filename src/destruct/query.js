// Ray, capsule, support, vault and sight queries. Allocation-free inside; returned objects come from small rings (do not keep them across frames).
import * as THREE from 'three';
import { sample, CELL } from './mask.js';
import { skinSolid } from './panels.js';
import { parts as S } from './parts.js';
const V = THREE.Vector3;
export const W = {
  layout: null,
  P: [],
  solids: [],
  holes: [],
  stairs: [],
  rooms: [],
  g: null,
  NP: 0,
  NS: 0,
  NB: 0,
  surfOf: null,
  terrain: 'grass',
  tmin: [0, 0],
  tmax: [0, 0],
};
export const F = { NOGLASS: 1, NOPROPS: 2, BULLET: 4, NOBARR: 8, NOTRIM: 16 };
// ------------------------------------------------ grid (1 m cells, CSR)
export function buildGrid() {
  const mn = [1e9, 1e9, 1e9],
    mx = [-1e9, -1e9, -1e9],
    boxes = [],
    e = 0.09;
  W.NP = W.P.length;
  W.NS = W.solids.length;
  W.NB = W.NP + W.NS;
  for (const p of W.P) boxes.push([p.min[0] - e, p.min[1] - e, p.min[2] - e, p.max[0] + e, p.max[1] + e, p.max[2] + e]);
  for (const s of W.solids) boxes.push([...s.min, ...s.max]);
  for (let k = 0; k < S.n; k++) {
    const b = [];
    for (let c = 0; c < 3; c++) {
      const x = Math.abs(S.B[k * 9 + c]) * S.h[k * 3] + Math.abs(S.B[k * 9 + 3 + c]) * S.h[k * 3 + 1] + Math.abs(S.B[k * 9 + 6 + c]) * S.h[k * 3 + 2];
      b[c] = S.c[k * 3 + c] - x;
      b[c + 3] = S.c[k * 3 + c] + x;
    }
    boxes.push(b);
  }
  for (const b of boxes)
    for (let c = 0; c < 3; c++) {
      mn[c] = Math.min(mn[c], b[c]);
      mx[c] = Math.max(mx[c], b[c + 3]);
    }
  const o = mn.map(x => Math.floor(x) - 0.03),
    n = mx.map((x, c) => Math.ceil(x - o[c]) + 1),
    N = n[0] * n[1] * n[2],
    cnt = new Int32Array(N + 1);
  let data = null;
  const each = (i, fn) => {
    const b = boxes[i],
      p = i < W.NP ? W.P[i] : null,
      a = [0, 1, 2].map(c => Math.max(0, Math.floor(b[c] - o[c]))),
      z = [0, 1, 2].map(c => Math.min(n[c] - 1, Math.floor(b[c + 3] - o[c])));
    for (let y = a[1]; y <= z[1]; y++)
      for (let k = a[2]; k <= z[2]; k++)
        for (let x = a[0]; x <= z[0]; x++) {
          if (p && p.slope) {
            const d = (o[0] + x + 0.5) * p.N[0] + (o[1] + y + 0.5) * p.N[1] + (o[2] + k + 0.5) * p.N[2] - p.dO;
            if (Math.abs(d) > p.hw + 0.1 + 0.5 * (Math.abs(p.N[0]) + Math.abs(p.N[1]) + Math.abs(p.N[2]))) continue;
          }
          fn((y * n[2] + k) * n[0] + x);
        }
  };
  for (let i = 0; i < boxes.length; i++) each(i, c => cnt[c + 1]++);
  for (let i = 0; i < N; i++) cnt[i + 1] += cnt[i];
  data = new Int32Array(cnt[N]);
  const at = cnt.slice(0, N);
  for (let i = 0; i < boxes.length; i++)
    each(i, c => {
      data[at[c]++] = i;
    });
  W.g = { ox: o[0], oy: o[1], oz: o[2], nx: n[0], ny: n[1], nz: n[2], start: cnt, data, stamp: new Int32Array(boxes.length), id: 0 };
}
export function isEarth(x, z) {
  for (let i = 0; i < W.holes.length; i++) {
    const h = W.holes[i];
    if (x > h[0] && z > h[1] && x < h[2] && z < h[3]) return false;
  }
  return true;
}
// ------------------------------------------------ ray
export const R = { t: 0, item: -1, what: 0, side: 0, u: 0, v: 0, nx: 0, ny: 0, nz: 0, o: null, line: null, seg: 0, exit: 0 }; // what: 1 skin 2 timber 3 glass 4 barricade 5 steel 6 part 7 solid 8 earth
let best = 0,
  fl = 0;
export function lineHit(p, l, ru, rv, rw, du, dv, dw, lim) {
  // timber run as a box in panel space
  const a = l.ax ? ru : rv,
    da = l.ax ? du : dv,
    c = l.ax ? rv : ru,
    dc = l.ax ? dv : du;
  let t0 = 0,
    t1 = lim,
    ax = -1,
    sg = 1;
  let i, x, y, s;
  if (Math.abs(dc) > 1e-9) {
    i = 1 / dc;
    x = (l.c - l.half - c) * i;
    y = (l.c + l.half - c) * i;
    s = -1;
    if (x > y) {
      const q = x;
      x = y;
      y = q;
      s = 1;
    }
    if (x > t0) {
      t0 = x;
      ax = 0;
      sg = s;
    }
    if (y < t1) t1 = y;
  } else if (c < l.c - l.half || c > l.c + l.half) return -1;
  const w0 = p.fw - p.fh,
    w1 = p.fw + p.fh;
  if (Math.abs(dw) > 1e-9) {
    i = 1 / dw;
    x = (w0 - rw) * i;
    y = (w1 - rw) * i;
    s = -1;
    if (x > y) {
      const q = x;
      x = y;
      y = q;
      s = 1;
    }
    if (x > t0) {
      t0 = x;
      ax = 1;
      sg = s;
    }
    if (y < t1) t1 = y;
  } else if (rw < w0 || rw > w1) return -1;
  if (t0 > t1) return -1;
  if (Math.abs(da) > 1e-9) {
    i = 1 / da;
    x = (l.a0 - a) * i;
    y = (l.a1 - a) * i;
    s = -1;
    if (x > y) {
      const q = x;
      x = y;
      y = q;
      s = 1;
    }
    if (x > t0) {
      t0 = x;
      ax = 2;
      sg = s;
    }
    if (y < t1) t1 = y;
  } else if (a < l.a0 || a > l.a1) return -1;
  if (t0 > t1) return -1;
  // walk the segments between entry and exit
  const k0 = Math.min(l.n - 1, Math.max(0, ((a + da * t0 - l.a0) / l.seg) | 0)),
    k1 = Math.min(l.n - 1, Math.max(0, ((a + da * t1 - l.a0) / l.seg) | 0)),
    st = k1 >= k0 ? 1 : -1;
  for (let k = k0; ; k += st) {
    if (l.hp[k] > 0) {
      let t = t0;
      if (k !== k0) {
        t = (l.a0 + (st > 0 ? k : k + 1) * l.seg - a) / da;
        ax = 2;
        sg = -Math.sign(da);
      }
      lh.k = k;
      lh.ax = ax;
      lh.sg = sg;
      lh.t1 = t1;
      return t;
    }
    if (k === k1) return -1;
  }
}
const lh = { k: 0, ax: 0, sg: 1, t1: 0 };
function rayPanel(i, ox, oy, oz, dx, dy, dz) {
  const p = W.P[i],
    O = p.O,
    N = p.N,
    dw = dx * N[0] + dy * N[1] + dz * N[2],
    rw = ox * N[0] + oy * N[1] + oz * N[2] - p.dO,
    ext = p.hw + 0.07;
  if ((rw > ext && dw >= 0) || (rw < -ext && dw <= 0)) return;
  if (Math.abs(dw) > 1e-9) {
    const te = ((dw > 0 ? -ext : ext) - rw) / dw;
    if (te > best) return;
  }
  const U = p.U,
    V_ = p.V,
    qx = ox - O[0],
    qy = oy - O[1],
    qz = oz - O[2],
    ru = qx * U[0] + qy * U[1] + qz * U[2],
    rv = qx * V_[0] + qy * V_[1] + qz * V_[2],
    du = dx * U[0] + dy * U[1] + dz * U[2],
    dv = dx * V_[0] + dy * V_[1] + dz * V_[2];
  if ((ru < 0 && du <= 0) || (ru > p.w && du >= 0) || (rv < 0 && dv <= 0) || (rv > p.h && dv >= 0)) return;
  if (Math.abs(dw) > 1e-9) {
    const iw = 1 / dw;
    if (p.steel && p.steel.on) {
      const st = p.steel,
        t = (st.w - rw) * iw;
      if (t > 0 && t < best) {
        const u = ru + du * t,
          v = rv + dv * t;
        if (u > st.u0 && v > st.v0 && u < st.u1 && v < st.v0 + (st.v1 - st.v0) * st.k && sample(st.s, 0, u - st.u0, v - st.v0) < 127.5)
          set(i, 5, t, dw > 0 ? 1 : 0, u, v, p, dw, st);
      }
    }
    for (let s = 0; s < 2; s++) {
      const t = ((s ? -p.hw : p.hw) - rw) * iw;
      if (t > 1e-5 && t < best) {
        const u = ru + du * t,
          v = rv + dv * t;
        if (u >= 0 && v >= 0 && u <= p.w && v <= p.h && skinSolid(p, s, u, v)) set(i, 1, t, s, u, v, p, dw, null);
      }
    }
    for (let k = 0; k < p.openings.length; k++) {
      const o = p.openings[k];
      if (o.glass && o.glass.on && !(fl & 1)) {
        const t = -rw * iw;
        if (t > 0 && t < best) {
          const u = ru + du * t,
            v = rv + dv * t;
          if (u > o.u0 && u < o.u1 && v > o.v0 && v < o.v1 && sample(o.glass.s, 0, u - o.u0, v - o.v0) < 127.5)
            set(i, 3, t, dw > 0 ? 1 : 0, u, v, p, dw, o);
        }
      }
      if (o.barr && o.barr.on && !(fl & 8)) {
        const b = o.barr,
          t = (b.w - rw) * iw;
        if (t > 0 && t < best) {
          const u = ru + du * t,
            v = rv + dv * t;
          if (u > o.u0 && u < o.u1 && v > o.v0 && v < o.v1 && sample(b.s, 0, u - o.u0, v - o.v0) < 127.5)
            set(i, 4, t, dw > 0 ? 1 : 0, u, v, p, dw, o);
        }
      }
    }
  }
  if (p.damaged && p.lines.length) {
    // timber matters only through holes or from inside the cavity
    const lim = best;
    let bt = lim,
      bl = null,
      bk = 0,
      ba = 0,
      bs = 1,
      be = 0;
    for (let k = 0; k < p.lines.length; k++) {
      const l = p.lines[k];
      if (!l.alive) continue;
      const t = lineHit(p, l, ru, rv, rw, du, dv, dw, bt);
      if (t > 1e-5 && t < bt) {
        bt = t;
        bl = l;
        bk = lh.k;
        ba = lh.ax;
        bs = lh.sg;
        be = lh.t1;
      }
    }
    if (bl) {
      best = bt;
      R.t = bt;
      R.item = i;
      R.what = 2;
      R.side = dw > 0 ? 1 : 0;
      R.u = ru + du * bt;
      R.v = rv + dv * bt;
      R.line = bl;
      R.seg = bk;
      R.o = null;
      R.exit = be;
      const X = ba === 1 ? N : (ba === 0) === !!bl.ax ? V_ : U;
      R.nx = X[0] * bs;
      R.ny = X[1] * bs;
      R.nz = X[2] * bs;
    }
  }
}
function set(i, what, t, side, u, v, p, dw, o) {
  best = t;
  R.t = t;
  R.item = i;
  R.what = what;
  R.side = side;
  R.u = u;
  R.v = v;
  R.o = o;
  const s = dw > 0 ? -1 : 1;
  R.nx = p.N[0] * s;
  R.ny = p.N[1] * s;
  R.nz = p.N[2] * s;
}
function rayBox(k, ox, oy, oz, dx, dy, dz) {
  // oriented part
  const c = k * 3,
    B = S.B,
    b = k * 9,
    px = ox - S.c[c],
    py = oy - S.c[c + 1],
    pz = oz - S.c[c + 2];
  let t0 = 0,
    t1 = best,
    a = -1,
    sg = 0;
  for (let i = 0, j = b; i < 3; i++, j += 3) {
    const o = px * B[j] + py * B[j + 1] + pz * B[j + 2],
      d = dx * B[j] + dy * B[j + 1] + dz * B[j + 2],
      h = S.h[c + i];
    if (d > 1e-9 || d < -1e-9) {
      const q = 1 / d;
      let x = (-h - o) * q,
        y = (h - o) * q,
        s = -1;
      if (x > y) {
        const z = x;
        x = y;
        y = z;
        s = 1;
      }
      if (x > t0) {
        t0 = x;
        a = i;
        sg = s;
      }
      if (y < t1) t1 = y;
      if (t0 > t1) return;
    } else if (o < -h || o > h) return;
  }
  if (a < 0 || t0 >= best) return;
  best = t0;
  R.t = t0;
  R.item = W.NB + k;
  R.what = 6;
  R.exit = t1;
  R.o = null;
  const j = b + a * 3;
  R.nx = B[j] * sg;
  R.ny = B[j + 1] * sg;
  R.nz = B[j + 2] * sg;
}
export function partExit(k, ox, oy, oz, dx, dy, dz) {
  let t1 = 1e9;
  const c = k * 3,
    B = S.B;
  const px = ox - S.c[c],
    py = oy - S.c[c + 1],
    pz = oz - S.c[c + 2];
  for (let i = 0, j = k * 9; i < 3; i++, j += 3) {
    const o = px * B[j] + py * B[j + 1] + pz * B[j + 2],
      d = dx * B[j] + dy * B[j + 1] + dz * B[j + 2];
    if (Math.abs(d) < 1e-6) continue;
    t1 = Math.min(t1, Math.max((-S.h[c + i] - o) / d, (S.h[c + i] - o) / d));
  }
  return t1;
}
function raySolid(k, ox, oy, oz, dx, dy, dz) {
  const s = W.solids[k],
    a = s.min,
    b = s.max;
  let t0 = 0,
    t1 = best,
    ax = -1;
  for (let i = 0; i < 3; i++) {
    const o = i === 0 ? ox : i === 1 ? oy : oz,
      d = i === 0 ? dx : i === 1 ? dy : dz;
    if (Math.abs(d) < 1e-9) {
      if (o < a[i] || o > b[i]) return;
      continue;
    }
    let x = (a[i] - o) / d,
      y = (b[i] - o) / d;
    if (x > y) {
      const z = x;
      x = y;
      y = z;
    }
    if (x > t0) {
      t0 = x;
      ax = i;
    }
    if (y < t1) t1 = y;
    if (t0 > t1) return;
  }
  if (ax < 0) return;
  best = t0;
  R.t = t0;
  R.item = W.NP + k;
  R.what = 7;
  R.o = s;
  R.nx = ax === 0 ? -Math.sign(dx) : 0;
  R.ny = ax === 1 ? -Math.sign(dy) : 0;
  R.nz = ax === 2 ? -Math.sign(dz) : 0;
}
// core: true when something was hit within max. result in R
export function cast(ox, oy, oz, dx, dy, dz, max, flags = 0) {
  if (!Number.isFinite(ox + oy + oz + dx + dy + dz)) return false; // a broken position must never hang the grid walk below
  best = max;
  fl = flags;
  R.what = 0;
  const g = W.g;
  if (!g) return false;
  if ((dy < 0 && oy > 0) || (dy > 0 && oy < 0)) {
    const t = -oy / dy;
    if (t < best) {
      const x = ox + dx * t,
        z = oz + dz * t;
      if (isEarth(x, z)) {
        best = t;
        R.t = t;
        R.what = 8;
        R.item = -1;
        R.nx = 0;
        R.ny = dy < 0 ? 1 : -1;
        R.nz = 0;
        R.o = null;
      }
    }
  }
  // clip to grid
  let t = 0,
    tx = best;
  const lx = g.ox,
    ly = g.oy,
    lz = g.oz,
    hx = lx + g.nx,
    hy = ly + g.ny,
    hz = lz + g.nz,
    ix = 1 / (dx || 1e-12),
    iy = 1 / (dy || 1e-12),
    iz = 1 / (dz || 1e-12);
  {
    let a = (lx - ox) * ix,
      b = (hx - ox) * ix;
    if (a > b) {
      const q = a;
      a = b;
      b = q;
    }
    if (a > t) t = a;
    if (b < tx) tx = b;
    a = (ly - oy) * iy;
    b = (hy - oy) * iy;
    if (a > b) {
      const q = a;
      a = b;
      b = q;
    }
    if (a > t) t = a;
    if (b < tx) tx = b;
    a = (lz - oz) * iz;
    b = (hz - oz) * iz;
    if (a > b) {
      const q = a;
      a = b;
      b = q;
    }
    if (a > t) t = a;
    if (b < tx) tx = b;
    if (t > tx) return R.what !== 0;
  }
  let x = Math.min(g.nx - 1, Math.max(0, Math.floor(ox + dx * t - lx))),
    y = Math.min(g.ny - 1, Math.max(0, Math.floor(oy + dy * t - ly))),
    z = Math.min(g.nz - 1, Math.max(0, Math.floor(oz + dz * t - lz)));
  const sx = dx > 0 ? 1 : -1,
    sy = dy > 0 ? 1 : -1,
    sz = dz > 0 ? 1 : -1,
    ax = Math.abs(ix),
    ay = Math.abs(iy),
    az = Math.abs(iz);
  let nx = (lx + x + (dx > 0 ? 1 : 0) - ox) * ix,
    ny = (ly + y + (dy > 0 ? 1 : 0) - oy) * iy,
    nz = (lz + z + (dz > 0 ? 1 : 0) - oz) * iz;
  if (dx === 0) nx = Infinity;
  if (dy === 0) ny = Infinity;
  if (dz === 0) nz = Infinity; // axis-aligned rays never step sideways
  const id = ++g.id,
    st = g.stamp,
    start = g.start,
    data = g.data,
    NP = W.NP,
    NB = W.NB;
  for (;;) {
    const c = (y * g.nz + z) * g.nx + x;
    for (let q = start[c], e = start[c + 1]; q < e; q++) {
      const i = data[q];
      if (st[i] === id) continue;
      st[i] = id;
      if (i < NP) rayPanel(i, ox, oy, oz, dx, dy, dz);
      else if (i < NB) raySolid(i - NP, ox, oy, oz, dx, dy, dz);
      else if (!(flags & 2) && S.alive[i - NB] && !(flags & 16 && S.flags[i - NB] & 8)) rayBox(i - NB, ox, oy, oz, dx, dy, dz);
    }
    const nt = nx < ny ? (nx < nz ? nx : nz) : ny < nz ? ny : nz;
    if (nt > best || nt > tx) break;
    if (nx <= ny && nx <= nz) {
      x += sx;
      if (x < 0 || x >= g.nx) break;
      nx += ax;
    } else if (ny <= nz) {
      y += sy;
      if (y < 0 || y >= g.ny) break;
      ny += ay;
    } else {
      z += sz;
      if (z < 0 || z >= g.nz) break;
      nz += az;
    }
  }
  return R.what !== 0;
}
const ring = Array.from({ length: 96 }, () => ({
  dist: 0,
  point: new V(),
  normal: new V(),
  surface: '',
  kind: '',
  panel: null,
  side: null,
  u: 0,
  v: 0,
  prop: null,
  part: -1,
  opening: null,
  _i: -1,
  _w: 0,
  _l: null,
  _s: 0,
}));
let ri = 0;
const KIND = ['', 'panel', 'panel', 'glass', 'barricade', 'panel', 'prop', 'solid', 'ground'];
export function raycast(o, d, max = 100, f) {
  const flags = f ? (f.ignoreGlass ? 1 : 0) | (f.ignoreProps ? 2 : 0) | (f.bullet ? 4 : 0) : 0;
  if (!cast(o.x, o.y, o.z, d.x, d.y, d.z, max, flags)) return null;
  return fillHit(ring[(ri = (ri + 1) % ring.length)], o, d);
}
export function fillHit(h, o, d) {
  h.dist = R.t;
  h.point.set(o.x + d.x * R.t, o.y + d.y * R.t, o.z + d.z * R.t);
  h.normal.set(R.nx, R.ny, R.nz);
  h.kind = KIND[R.what];
  h._i = R.item;
  h._w = R.what;
  h._l = R.line;
  h._s = R.seg;
  h.panel = null;
  h.side = null;
  h.prop = null;
  h.part = -1;
  h.opening = null;
  h.u = R.u;
  h.v = R.v;
  h.timber = R.what === 2;
  h.steel = R.what === 5;
  h.perm = false;
  switch (R.what) {
    case 1: {
      const p = W.P[R.item];
      h.panel = p.def;
      h.side = R.side ? 'B' : 'A';
      h.surface = p.skin[R.side].surface;
      if (p.perm) h.perm = true;
      if (p.type === 'ground') h.kind = 'ground';
      break;
    }
    case 2:
      h.panel = W.P[R.item].def;
      h.side = R.side ? 'B' : 'A';
      h.surface = 'wood';
      break;
    case 5:
      h.panel = W.P[R.item].def;
      h.side = R.side ? 'B' : 'A';
      h.surface = 'metal';
      break;
    case 3:
      h.panel = W.P[R.item].def;
      h.opening = R.o.id;
      h._o = R.o;
      h.surface = 'glass';
      break;
    case 4:
      h.panel = W.P[R.item].def;
      h.opening = R.o.id;
      h._o = R.o;
      h.surface = 'wood';
      break;
    case 6: {
      const k = R.item - W.NB,
        fl2 = S.flags[k];
      h.part = S.pi[k];
      h.prop = S.props[S.prop[k]].def;
      h.surface = S.surf[k];
      if (fl2 & 4) h.kind = 'stair';
      h.perm = !!(fl2 & 2);
      break;
    }
    case 7:
      h.surface = R.o.surface || 'wood';
      h.perm = true;
      break;
    default:
      h.surface = W.terrain;
      h.perm = true;
  }
  return h;
}
// sight: glass is clear
export function los(a, b) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    dz = b.z - a.z,
    L = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (L < 1e-4) return true;
  return !cast(a.x, a.y, a.z, dx / L, dy / L, dz / L, L - 0.01, F.NOGLASS);
}
export function openness(a, b) {
  // 5 rays through a 0.5 m bundle, glass counts as mostly open
  const dx = b.x - a.x,
    dy = b.y - a.y,
    dz = b.z - a.z,
    L = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (L < 1e-3) return 1;
  const h = Math.hypot(dx, dz) || 1e-6,
    sx = (-dz / h) * 0.28,
    sz = (dx / h) * 0.28;
  let n = 0;
  for (let i = 0; i < 5; i++) {
    const ux = i === 1 ? sx : i === 2 ? -sx : 0,
      uz = i === 1 ? sz : i === 2 ? -sz : 0,
      uy = i === 3 ? 0.28 : i === 4 ? -0.28 : 0,
      ex = dx + ux * 0.6,
      ey = dy + uy * 0.6,
      ez = dz + uz * 0.6,
      l = Math.sqrt(ex * ex + ey * ey + ez * ez);
    if (!cast(a.x + ux * 0.4, a.y + uy * 0.4, a.z + uz * 0.4, ex / l, ey / l, ez / l, l - 0.02, F.NOGLASS | F.NOPROPS)) n++;
  }
  return n / 5;
}
// ------------------------------------------------ bodies
const near = new Int32Array(1024);
let nn = 0;
function gather(x0, y0, z0, x1, y1, z1) {
  const g = W.g,
    id = ++g.id;
  nn = 0;
  const a = Math.max(0, Math.floor(x0 - g.ox)),
    b = Math.min(g.nx - 1, Math.floor(x1 - g.ox)),
    c = Math.max(0, Math.floor(y0 - g.oy)),
    d = Math.min(g.ny - 1, Math.floor(y1 - g.oy)),
    e = Math.max(0, Math.floor(z0 - g.oz)),
    f = Math.min(g.nz - 1, Math.floor(z1 - g.oz));
  for (let y = c; y <= d; y++)
    for (let z = e; z <= f; z++)
      for (let x = a; x <= b; x++) {
        const k = (y * g.nz + z) * g.nx + x;
        for (let q = g.start[k], n = g.start[k + 1]; q < n; q++) {
          const i = g.data[q];
          if (g.stamp[i] === id) continue;
          g.stamp[i] = id;
          if (i >= W.NB && !(S.alive[i - W.NB] && S.flags[i - W.NB] & 1 && !(S.flags[i - W.NB] & 4))) continue;
          if (nn < near.length) near[nn++] = i;
        }
      }
}
const gn = [near, 0];
/** indexes of what lies in a box: panels, then solids, then furniture that stops people. The list is reused */
export function gatherNear(x0, y0, z0, x1, y1, z1) {
  gather(x0, y0, z0, x1, y1, z1);
  gn[1] = nn;
  return gn;
}
const sup = { y: -Infinity, surface: null, item: -1 };
function flatSolid(p, u, v) {
  if (u < 0 || v < 0 || u >= p.w || v >= p.h) return false;
  const c = p.block[Math.min(p.gh - 1, (v / CELL) | 0) * p.gw + Math.min(p.gw - 1, (u / CELL) | 0)];
  if (c & (p.upSide ? 2 : 1)) return true;
  if (p.steel && p.steel.on) {
    const s = p.steel;
    if (u > s.u0 && u < s.u1 && v > s.v0 && v < s.v1 && sample(s.s, 0, u - s.u0, v - s.v0) < 127.5) return true;
  }
  if (!p.damaged) return false;
  for (let i = 0; i < p.lines.length; i++) {
    const l = p.lines[i];
    if (!l.alive) continue;
    const a = l.ax ? u : v,
      b = l.ax ? v : u;
    if (Math.abs(b - l.c) < 0.09 && a >= l.a0 && a <= l.a1 && l.hp[Math.min(l.n - 1, ((a - l.a0) / l.seg) | 0)] > 0) return true;
  }
  return false;
}
// highest surface under a disc of radius r with y in [lo,hi]
function support(x, z, r, lo, hi) {
  sup.y = -Infinity;
  sup.surface = null;
  if (lo <= 0 && hi >= 0 && isEarth(x, z)) {
    sup.y = 0;
    sup.surface = W.terrain;
  }
  for (let q = 0; q < nn; q++) {
    const i = near[q];
    if (i < W.NP) {
      const p = W.P[i],
        O = p.O;
      if (!p.wall) {
        const dx = x - O[0],
          dz = z - O[2],
          s = p.upSide ? -1 : 1,
          ny = p.N[1] * s;
        let u, v, y;
        if (p.flat) {
          y = O[1] + p.hw;
          if (y < lo || y > hi || y <= sup.y) continue;
          u = dx * p.U[0] + dz * p.U[2];
          v = dx * p.V[0] + dz * p.V[2];
        } else {
          y = O[1] + p.hw / ny - (dx * p.N[0] + dz * p.N[2]) / p.N[1];
          if (y < lo || y > hi || y <= sup.y) continue;
          const dy = y - O[1];
          u = dx * p.U[0] + dy * p.U[1] + dz * p.U[2];
          v = dx * p.V[0] + dy * p.V[1] + dz * p.V[2];
        }
        if (u < -r || v < -r || u > p.w + r || v > p.h + r) continue;
        const e = r * 0.62;
        if (flatSolid(p, u, v) || (r > 0 && (flatSolid(p, u + e, v) || flatSolid(p, u - e, v) || flatSolid(p, u, v + e) || flatSolid(p, u, v - e)))) {
          sup.y = y;
          sup.surface = p.skin[p.upSide].surface;
          sup.item = i;
        }
      } else {
        const top = O[1] + p.h;
        if (O[1] > hi || top < lo) continue;
        const dx = x - O[0],
          dz = z - O[2],
          u = dx * p.U[0] + dz * p.U[2],
          w = dx * p.N[0] + dz * p.N[2],
          e = r * 0.6;
        if (Math.abs(w) > p.hw + e || u < -e || u > p.w + e) continue;
        const c0 = Math.max(0, Math.floor((u - e) / CELL)),
          c1 = Math.min(p.gw - 1, Math.floor((u + e) / CELL)),
          r1 = Math.min(p.gh - 1, Math.floor((hi - O[1]) / CELL - 1e-4)),
          r0 = Math.max(0, Math.floor((Math.max(lo, sup.y) - O[1]) / CELL - 1));
        for (let k = r1; k >= r0; k--) {
          const y = Math.min(top, O[1] + (k + 1) * CELL);
          if (y > hi || y < lo || y <= sup.y) continue;
          let hit = false;
          for (let c = c0; c <= c1; c++)
            if (p.block[k * p.gw + c] && (k === p.gh - 1 || !p.block[(k + 1) * p.gw + c])) {
              hit = true;
              break;
            }
          if (hit) {
            sup.y = y;
            sup.surface = p.skin[0].kind === 'brick' ? 'brick' : 'wood';
            sup.item = i;
            break;
          }
        }
      }
    } else if (i < W.NB) {
      const s = W.solids[i - W.NP],
        y = s.max[1],
        e = r * 0.6;
      if (y >= lo && y <= hi && y > sup.y && x > s.min[0] - e && x < s.max[0] + e && z > s.min[2] - e && z < s.max[2] + e) {
        sup.y = y;
        sup.surface = s.surface;
        sup.item = i;
      }
    } else {
      const k = i - W.NB,
        c = k * 3,
        B = S.B,
        b = k * 9,
        hy = Math.abs(B[b + 1]) * S.h[c] + Math.abs(B[b + 4]) * S.h[c + 1] + Math.abs(B[b + 7]) * S.h[c + 2],
        y = S.c[c + 1] + hy;
      if (y < lo || y > hi || y <= sup.y) continue;
      const dx = x - S.c[c],
        dz = z - S.c[c + 2],
        e = r * 0.5;
      let hx = S.h[c],
        hz = S.h[c + 2];
      if (B[b + 4] < 0.99) {
        hx = Math.max(hx, S.h[c + 1]);
        hz = Math.max(hz, S.h[c + 1]);
      }
      const l = Math.hypot(B[b], B[b + 2]) || 1,
        cx = B[b] / l,
        cz = B[b + 2] / l,
        a = dx * cx + dz * cz,
        d = -dx * cz + dz * cx;
      if (Math.abs(a) < hx + e && Math.abs(d) < hz + e) {
        sup.y = y;
        sup.surface = S.surf[k];
        sup.item = i;
      }
    }
  }
  for (let i = 0; i < W.stairs.length; i++) {
    const s = W.stairs[i],
      dx = x - s.x,
      dz = z - s.z,
      a = dx * s.dx + dz * s.dz,
      b = -dx * s.dz + dz * s.dx;
    if (a < -0.12 || a > s.len + 0.12 || Math.abs(b) > s.hw + r * 0.5) continue;
    const y = s.y + Math.min(1, Math.max(0, a / s.len)) * s.rise;
    if (y >= lo && y <= hi && y > sup.y) {
      sup.y = y;
      sup.surface = s.surface;
      sup.item = -2;
    }
  }
  return sup.y;
}
const N_ = new V();
let hitW = false,
  cap = null,
  iv = new Float32Array(128),
  ni = 0;
function addIv(a, b) {
  iv[ni++] = a;
  iv[ni++] = b;
  if (ni > 124) ni = 124;
}
function blockedSurf(s, u, lo, hi) {
  for (let v = lo + 0.05; v < hi; v += 0.13) if (sample(s, 0, u, v) < 127.5) return true;
  return false;
}
function pushWall(p, r, lo, hi) {
  const O = p.O,
    U = p.U,
    N = p.N;
  if (O[1] > hi || O[1] + p.h < lo) return;
  const dx = cap.x - O[0],
    dz = cap.z - O[2],
    cw = dx * N[0] + dz * N[2];
  if (cw > p.hw + r || cw < -p.hw - r) return;
  const cu = dx * U[0] + dz * U[2];
  if (cu < -r || cu > p.w + r) return;
  const v0 = Math.max(0, lo - O[1]),
    v1 = Math.min(p.h, hi - O[1]);
  if (v1 - v0 < 0.02) return;
  const r0 = Math.floor(v0 / CELL + 1e-3),
    r1 = Math.min(p.gh - 1, Math.floor(v1 / CELL - 1e-3)),
    reach = r + 0.35,
    c0 = Math.max(0, Math.floor((cu - reach) / CELL)),
    c1 = Math.min(p.gw - 1, Math.floor((cu + reach) / CELL));
  ni = 0;
  let a = -1;
  for (let c = c0; c <= c1; c++) {
    let bl = 0;
    for (let k = r0; k <= r1; k++)
      if (p.block[k * p.gw + c]) {
        bl = 1;
        break;
      }
    if (!bl && p.openings.length) {
      const u = (c + 0.5) * CELL;
      for (const o of p.openings) {
        if (u < o.u0 || u > o.u1 || v1 < o.v0 || v0 > o.v1) continue;
        const x0 = Math.max(0, v0 - o.v0),
          x1 = Math.min(o.h, v1 - o.v0);
        if (x1 - x0 < 0.05) continue;
        if (o.glass && o.glass.on && !o.glass.broken && blockedSurf(o.glass.s, u - o.u0, x0, x1)) bl = 1;
        else if (o.barr && o.barr.on && blockedSurf(o.barr.s, u - o.u0, x0, x1)) bl = 1;
      }
    }
    if (!bl && p.steel && p.steel.on) {
      const st = p.steel,
        u = (c + 0.5) * CELL;
      if (u > st.u0 && u < st.u1 && blockedSurf(st.s, u - st.u0, Math.max(0, v0 - st.v0), v1 - st.v0)) bl = 1;
    }
    if (bl) {
      if (a < 0) a = c;
    } else if (a >= 0) {
      addIv(a * CELL, c * CELL);
      a = -1;
    }
  }
  if (a >= 0) addIv(a * CELL, Math.min(p.w, (c1 + 1) * CELL));
  if (p.damaged)
    for (const l of p.lines) {
      if (!l.alive) continue;
      if (l.ax === 0) {
        if (l.c < cu - reach || l.c > cu + reach || l.a1 < v0 || l.a0 > v1) continue;
        const k0 = Math.max(0, ((v0 - l.a0) / l.seg) | 0),
          k1 = Math.min(l.n - 1, Math.floor((v1 - l.a0) / l.seg));
        for (let k = k0; k <= k1; k++)
          if (l.hp[k] > 0) {
            addIv(l.c - l.half, l.c + l.half);
            break;
          }
      } else if (l.c > v0 + 0.01 && l.c < v1) {
        for (let k = 0; k < l.n; k++)
          if (l.hp[k] > 0) {
            const x = l.a0 + k * l.seg;
            if (x + l.seg > cu - reach && x < cu + reach) addIv(x, x + l.seg);
          }
      }
    }
  if (!ni) return; // sort (few items) and bridge gaps nobody fits through
  for (let i = 2; i < ni; i += 2) {
    const x = iv[i],
      y = iv[i + 1];
    let j = i - 2;
    while (j >= 0 && iv[j] > x) {
      iv[j + 2] = iv[j];
      iv[j + 3] = iv[j + 1];
      j -= 2;
    }
    iv[j + 2] = x;
    iv[j + 3] = y;
  }
  let m = 0;
  const gap = r * 2 - 0.05;
  for (let i = 2; i < ni; i += 2) {
    if (iv[i] - iv[m + 1] < gap) {
      if (iv[i + 1] > iv[m + 1]) iv[m + 1] = iv[i + 1];
    } else {
      m += 2;
      iv[m] = iv[i];
      iv[m + 1] = iv[i + 1];
    }
  }
  ni = m + 2;
  let u = cu,
    w = cw;
  for (let i = 0; i < ni; i += 2) {
    const A = iv[i],
      B = iv[i + 1],
      qx = u < A ? A : u > B ? B : u,
      qw = w < -p.hw ? -p.hw : w > p.hw ? p.hw : w,
      ex = u - qx,
      ew = w - qw,
      d2 = ex * ex + ew * ew;
    if (d2 >= r * r) continue;
    let nu, nw, pen;
    if (d2 > 1e-8) {
      const d = Math.sqrt(d2);
      nu = ex / d;
      nw = ew / d;
      pen = r - d;
    } else {
      const s = side(p, cw);
      const dW = p.hw + r - s * w,
        dA = u - A + r,
        dB = B - u + r;
      if (dW <= dA && dW <= dB) {
        nu = 0;
        nw = s;
        pen = dW;
      } else if (dA < dB) {
        nu = -1;
        nw = 0;
        pen = dA;
      } else {
        nu = 1;
        nw = 0;
        pen = dB;
      }
    }
    u += nu * pen;
    w += nw * pen;
    shove(U[0] * nu + N[0] * nw, U[2] * nu + N[2] * nw, pen);
  }
}
let prevX = 0,
  prevZ = 0;
const side = (p, cw) => {
  const w = (prevX - p.O[0]) * p.N[0] + (prevZ - p.O[2]) * p.N[2];
  return Math.abs(w) > 0.02 ? Math.sign(w) : cw < 0 ? -1 : 1;
};
function shove(nx, nz, pen) {
  cap.x += nx * pen;
  cap.z += nz * pen;
  hitW = true;
  N_.x += nx * pen;
  N_.z += nz * pen;
  lastPen = Math.max(lastPen, pen);
  if (vel_) {
    const d = vel_.x * nx + vel_.z * nz;
    if (d < 0) {
      vel_.x -= nx * d;
      vel_.z -= nz * d;
    }
  }
}
let vel_ = null,
  lastPen = 0;
function pushRect(cx, cz, ax, az, hx, hz, r) {
  // rect centre, unit axis of its x, half sizes
  const dx = cap.x - cx,
    dz = cap.z - cz,
    a = dx * ax + dz * az,
    b = -dx * az + dz * ax;
  if (Math.abs(a) >= hx + r || Math.abs(b) >= hz + r) return;
  const qa = a < -hx ? -hx : a > hx ? hx : a,
    qb = b < -hz ? -hz : b > hz ? hz : b,
    ea = a - qa,
    eb = b - qb,
    d2 = ea * ea + eb * eb;
  if (d2 >= r * r) return;
  let na, nb, pen;
  if (d2 > 1e-8) {
    const d = Math.sqrt(d2);
    na = ea / d;
    nb = eb / d;
    pen = r - d;
  } else {
    const pa = hx + r - Math.abs(a),
      pb = hz + r - Math.abs(b);
    if (pa < pb) {
      na = a < 0 ? -1 : 1;
      nb = 0;
      pen = pa;
    } else {
      na = 0;
      nb = b < 0 ? -1 : 1;
      pen = pb;
    }
  }
  shove(ax * na - az * nb, az * na + ax * nb, pen);
}
function pushAll(r, lo, hi) {
  for (let q = 0; q < nn; q++) {
    const i = near[q];
    if (i < W.NP) {
      const p = W.P[i];
      if (p.wall) pushWall(p, r, lo, hi);
      else if (p.slope) {
        // eaves: keep the head out of the roof plane
        const y = hi - 0.12,
          dx = cap.x - p.O[0],
          dy = y - p.O[1],
          dz = cap.z - p.O[2],
          d = dx * p.N[0] + dy * p.N[1] + dz * p.N[2];
        const s = p.N[1] > 0 ? 1 : -1;
        if (d * s > 0.1 || d * s < -(p.hw + 0.12)) continue;
        const u = dx * p.U[0] + dy * p.U[1] + dz * p.U[2],
          v = dx * p.V[0] + dy * p.V[1] + dz * p.V[2];
        if (u < 0 || v < 0 || u > p.w || v > p.h || !p.block[Math.min(p.gh - 1, (v / CELL) | 0) * p.gw + Math.min(p.gw - 1, (u / CELL) | 0)])
          continue;
        const h = Math.hypot(p.N[0], p.N[2]);
        if (h > 0.05) shove((-p.N[0] * s) / h, (-p.N[2] * s) / h, (d * s + p.hw + 0.12) / h);
      }
    } else if (i < W.NB) {
      const s = W.solids[i - W.NP];
      if (s.min[1] < hi && s.max[1] > lo)
        pushRect((s.min[0] + s.max[0]) / 2, (s.min[2] + s.max[2]) / 2, 1, 0, (s.max[0] - s.min[0]) / 2, (s.max[2] - s.min[2]) / 2, r);
    } else {
      const k = i - W.NB,
        c = k * 3,
        B = S.B,
        b = k * 9,
        hy = Math.abs(B[b + 1]) * S.h[c] + Math.abs(B[b + 4]) * S.h[c + 1] + Math.abs(B[b + 7]) * S.h[c + 2];
      if (S.c[c + 1] - hy > hi || S.c[c + 1] + hy < lo) continue;
      let hx = S.h[c],
        hz = S.h[c + 2];
      if (B[b + 4] < 0.99) {
        hx = Math.max(Math.min(hx, 3), S.h[c + 1] * 0.7);
        hz = Math.max(hz, S.h[c + 1] * 0.7);
      }
      const l = Math.hypot(B[b], B[b + 2]) || 1;
      pushRect(S.c[c], S.c[c + 2], B[b] / l, B[b + 2] / l, hx, hz, r);
    }
  }
  for (let i = 0; i < W.stairs.length; i++) {
    const s = W.stairs[i],
      dx = cap.x - s.x,
      dz = cap.z - s.z,
      a = dx * s.dx + dz * s.dz,
      b = -dx * s.dz + dz * s.dx;
    if (a < -r || a > s.len + r || Math.abs(b) >= s.hw + r) continue;
    const k = s.rise / s.len,
      y = s.y + Math.min(1, Math.max(0, a / s.len)) * s.rise;
    if (y <= lo || y - 0.3 >= hi || y < s.y + 0.4) continue;
    const ps = s.hw + r - Math.abs(b),
      pf = (y - lo) / k,
      pb = (hi + 0.3 - y) / k,
      fits = s.y + s.rise - 0.3 > hi;
    const sg = b < 0 ? -1 : 1;
    if (ps <= pf && (ps <= pb || !fits)) shove(-s.dz * sg, s.dx * sg, ps);
    else if (fits && pb < pf) shove(s.dx, s.dz, Math.min(pb, 0.2));
    else shove(-s.dx, -s.dz, Math.min(pf, 0.2));
  }
}
const res = { grounded: false, wall: null, ceiling: false, surface: null },
  wallN = new V();
export function moveCapsule(pos, r, h, vel, dt, o) {
  const step = o?.step ?? 0.35;
  res.wall = null;
  res.ceiling = false;
  res.surface = null;
  res.grounded = false;
  N_.set(0, 0, 0);
  hitW = false;
  if (!W.g) {
    pos.addScaledVector(vel, dt);
    return res;
  }
  const dist = Math.hypot(vel.x, vel.z) * dt,
    n = Math.min(12, Math.max(1, Math.ceil(dist / Math.min(0.1, r * 0.45)))),
    sdt = dt / n,
    m = r + dist + 0.4,
    fall = Math.max(0, -vel.y * dt);
  gather(pos.x - m, pos.y - fall - step - 0.2, pos.z - m, pos.x + m, pos.y + h + Math.max(0, vel.y * dt) + 0.1, pos.z + m);
  cap = pos;
  vel_ = vel;
  for (let i = 0; i < n; i++) {
    prevX = pos.x;
    prevZ = pos.z;
    const y0 = pos.y,
      st = vel.y > 0.5 ? 0.05 : step;
    pos.x += vel.x * sdt;
    pos.z += vel.z * sdt;
    let ok = false;
    for (let k = 0; k < 4; k++) {
      lastPen = 0;
      pushAll(r, y0 + st + 0.012, y0 + h);
      if (lastPen < 0.002) {
        ok = true;
        break;
      }
    }
    if (!ok && lastPen > 0.03) {
      pos.x = prevX;
      pos.z = prevZ;
      vel.x *= 0.2;
      vel.z *= 0.2;
    }
    // vertical
    let ny = y0 + vel.y * sdt;
    if (vel.y > 0) {
      const g = W.g.id;
      void g;
      const f = y0 + h * 0.6;
      if (cast(pos.x, f, pos.z, 0, 1, 0, ny + h - f + 0.02)) {
        ny = Math.min(ny, f + R.t - h - 0.02);
        vel.y = 0;
        res.ceiling = true;
      }
      gather(pos.x - m, pos.y - fall - step - 0.2, pos.z - m, pos.x + m, pos.y + h + 0.3, pos.z + m);
    }
    const s = support(
      pos.x,
      pos.z,
      r,
      Math.min(ny, y0) - (vel.y <= 0 && o?.snap !== false ? ((res.grounded || i === 0) && vel.y > -1.2 ? step * 0.95 : 0.02) : 0),
      y0 + st,
    );
    if (s > -Infinity && vel.y <= 0.5 && s >= ny - (vel.y > -1.2 ? step * 0.95 : 0.03)) {
      const d = s - y0;
      if (d > 0.02) pos.y = Math.min(s, y0 + Math.max(d * Math.min(1, sdt * 16), sdt * 2.6));
      else if (d < -0.02 && vel.y > -1.2) pos.y = Math.max(s, y0 + Math.min(d * Math.min(1, sdt * 18), -sdt * 2.6));
      else pos.y = s;
      if (vel.y < 0) vel.y = 0;
      res.grounded = true;
      res.surface = sup.surface;
    } else {
      pos.y = ny;
      res.grounded = false;
    }
  }
  if (hitW && N_.lengthSq() > 1e-10) {
    res.wall = wallN.copy(N_).setY(0).normalize();
  }
  return res;
}
export function blocked(x, y, z, r, h) {
  gather(x - r - 0.1, y, z - r - 0.1, x + r + 0.1, y + h, z + r + 0.1);
  cap = tmpC;
  cap.set(x, y, z);
  vel_ = null;
  prevX = x;
  prevZ = z;
  lastPen = 0;
  pushAll(r, y, y + h);
  if (lastPen > 0.012) return true;
  for (let q = 0; q < nn; q++) {
    const p = near[q] < W.NP ? W.P[near[q]] : null;
    if (!p || !p.flat) continue;
    const yb = p.O[1] - p.hw,
      yt = p.O[1] + p.hw;
    if (yt <= y + 0.02 || yb >= y + h) continue;
    const u = (x - p.O[0]) * p.U[0] + (z - p.O[2]) * p.U[2],
      v = (x - p.O[0]) * p.V[0] + (z - p.O[2]) * p.V[2];
    if (flatSolid(p, u, v)) return true;
  }
  return false;
}
const tmpC = new V();
export function floorAt(x, z, yMax = 100, r = 0) {
  gather(x - 0.05 - r, W.g.oy, z - 0.05 - r, x + 0.05 + r, yMax + 0.2, z + 0.05 + r);
  return support(x, z, r, -1e4, yMax);
}
export const floorInfo = sup;
const vout = { to: new V(), top: 0, kind: 'vault', opening: null, panel: null };
export function vault(pos, yaw, height = 1.74) {
  const fx = -Math.sin(yaw),
    fz = -Math.cos(yaw);
  let top = -Infinity,
    td = 0,
    it = -1;
  for (let d = 0.38; d <= 0.86; d += 0.12) {
    const x = pos.x + fx * d,
      z = pos.z + fz * d;
    gather(x - 0.3, pos.y, z - 0.3, x + 0.3, pos.y + 2.4, z + 0.3);
    const y = support(x, z, 0.1, pos.y + 0.4, pos.y + 1.32);
    if (y > -Infinity && sup.item !== -2) {
      top = y;
      td = d;
      it = sup.item;
      break;
    }
  }
  if (top === -Infinity) {
    // almost floor-length window with the pane still in: step through it
    gather(pos.x - 1.2, pos.y + 0.3, pos.z - 1.2, pos.x + 1.2, pos.y + 1.6, pos.z + 1.2);
    for (let q = 0; q < nn; q++) {
      const p = near[q] < W.NP ? W.P[near[q]] : null;
      if (!p || !p.wall) continue;
      const dn = fx * p.N[0] + fz * p.N[2];
      if (Math.abs(dn) < 0.35) continue;
      const t = -((pos.x - p.O[0]) * p.N[0] + (pos.z - p.O[2]) * p.N[2]) / dn;
      if (t < 0.1 || t > 0.95) continue;
      const u = (pos.x + fx * t - p.O[0]) * p.U[0] + (pos.z + fz * t - p.O[2]) * p.U[2],
        b = pos.y - p.O[1];
      for (const o of p.openings) {
        if (
          !o.glass ||
          o.glass.broken ||
          u < o.u0 + 0.2 ||
          u > o.u1 - 0.2 ||
          o.v0 - b > 0.42 ||
          o.v0 - b < -0.05 ||
          o.v1 - b < 1.6 ||
          (o.barr && o.barr.on)
        )
          continue;
        const x = pos.x + fx * (t + p.hw + 0.5),
          z = pos.z + fz * (t + p.hw + 0.5),
          f = floorAt(x, z, pos.y + 0.6, 0.2);
        if (blocked(x, Math.max(f, pos.y - 0.4) + 0.42, z, 0.26, 0.9)) continue;
        vout.to.set(x, Math.max(f, pos.y - 1), z);
        vout.top = p.O[1] + o.v0;
        vout.kind = 'window';
        vout.panel = p.def;
        vout.opening = o.id;
        return vout;
      }
    }
    return null;
  }
  // room above the obstacle (glass does not count: it breaks)
  const X = pos.x + fx * (td + 0.12),
    Z = pos.z + fz * (td + 0.12);
  for (let k = 0; k < 3; k++) {
    const y = top + 0.12 + k * 0.4;
    if (cast(pos.x, y, pos.z, fx, 0, fz, td + 0.45, F.NOGLASS | F.NOTRIM)) return null;
  }
  if (cast(X, top + 0.06, Z, 0, 1, 0, 0.85, F.NOGLASS | F.NOTRIM)) return null;
  for (let d = td + 0.35; d <= td + 1.75; d += 0.15) {
    const x = pos.x + fx * d,
      z = pos.z + fz * d;
    const f = floorAt(x, z, top + 0.05, 0.2);
    if (f === -Infinity || (f > top - 0.3 && f > pos.y + 0.3)) {
      if (f > top - 0.12 && d > td + 1.2 && !blocked(x, f + 0.05, z, 0.24, 1.05)) {
        vout.to.set(x, f, z);
        return done(it, top, pos, fx, fz, td);
      }
      continue;
    }
    if (blocked(x, Math.max(f, pos.y - 0.2) + 0.4, z, 0.26, 0.8)) continue;
    if (f < pos.y - 1.2) {
      vout.to.set(x, Math.max(f, top - 1.1), z);
      return done(it, top, pos, fx, fz, td);
    }
    vout.to.set(x, f, z);
    return done(it, top, pos, fx, fz, td);
  }
  return null;
}
function done(it, top, pos, fx, fz, td) {
  vout.top = top;
  vout.kind = 'vault';
  vout.opening = null;
  vout.panel = null;
  if (it >= 0 && it < W.NP && W.P[it].wall) {
    const p = W.P[it],
      u = (pos.x + fx * (td + 0.1) - p.O[0]) * p.U[0] + (pos.z + fz * (td + 0.1) - p.O[2]) * p.U[2],
      v = top + 0.3 - p.O[1];
    vout.panel = p.def;
    const o = p.openings.find(o => u > o.u0 - 0.1 && u < o.u1 + 0.1 && v > o.v0 && v < o.v1);
    if (o) {
      vout.kind = 'window';
      vout.opening = o.id;
    } else if (v < p.h) vout.kind = 'hole';
  }
  return vout;
}
export function roomAt(p) {
  for (let i = 0; i < W.rooms.length; i++) {
    const r = W.rooms[i],
      a = r.min,
      b = r.max;
    if (p.x >= a[0] && p.x <= b[0] && p.z >= a[2] && p.z <= b[2] && p.y >= a[1] - 0.3 && p.y <= b[1] + 0.2) return r;
  }
  return null;
}
