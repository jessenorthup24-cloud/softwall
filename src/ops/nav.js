// G.nav: layered 0.25 m navigation grid with stairs, vaults, drops and blast holes; budgeted A*, cover search, danger map, room graph.
import * as THREE from 'three';
import { G, clamp } from '../core/ctx.js';
const V = THREE.Vector3,
  C = 0.25,
  BIN = 0.25,
  R = 0.26,
  a = new V(),
  b = new V(),
  c = new V(),
  d = new V(),
  wd = new V(),
  UP = new V(0, 1, 0),
  RO = { ignoreProps: true, ignoreGlass: true };
const DX = [1, -1, 0, 0, 1, 1, -1, -1],
  DZ = [0, 0, 1, -1, 1, -1, 1, -1],
  DC = [1, 1, 1, 1, 1.414, 1.414, 1.414, 1.414];
let YARD = null,
  COMP = null,
  L = null,
  nx = 0,
  nz = 0,
  NL = 0,
  N = 0,
  x0 = 0,
  z0 = 0,
  H,
  BL,
  PR,
  EDGE,
  BAR,
  g,
  F,
  from,
  mark,
  closed,
  stamp = 1,
  heap,
  hn = 0,
  W = [],
  byId = {},
  openings = [],
  opById = {},
  links = new Map(),
  levels = [],
  solids = [],
  queue = [],
  job = null,
  probes = [],
  voids = 0;
const danger = { attack: null, defend: null },
  dtime = { attack: null, defend: null };
const cx = i => (i % N) % nx,
  cz = i => ((i % N) / nx) | 0,
  lv = i => (i / N) | 0,
  X = i => x0 + (cx(i) + 0.5) * C,
  Z = i => z0 + (cz(i) + 0.5) * C;
const ok = i => H[i] === H[i] && !BL[i] && !PR[i];
// ---- heap keyed on F
function push(i) {
  let k = hn++;
  while (k > 0) {
    const p = (k - 1) >> 1;
    if (F[heap[p]] <= F[i]) break;
    heap[k] = heap[p];
    k = p;
  }
  heap[k] = i;
}
function pop() {
  const r = heap[0],
    l = heap[--hn];
  let k = 0;
  for (;;) {
    let q = 2 * k + 1;
    if (q >= hn) break;
    if (q + 1 < hn && F[heap[q + 1]] < F[heap[q]]) q++;
    if (F[heap[q]] >= F[l]) break;
    heap[k] = heap[q];
    k = q;
  }
  heap[k] = l;
  return r;
}
function neighbour(i, k) {
  // same layer or the layer whose surface lines up (stairs)
  const x = cx(i) + DX[k],
    z = cz(i) + DZ[k];
  if (x < 0 || z < 0 || x >= nx || z >= nz) return -1;
  const h = H[i],
    j = z * nx + x;
  for (let q = 0; q < NL; q++) {
    const l = q === 0 ? lv(i) : q <= lv(i) ? q - 1 : q,
      n = l * N + j;
    if (H[n] === H[n] && Math.abs(H[n] - h) < 0.36) return n;
  }
  return -1;
}
function colMask(p, k) {
  return p.mask[k];
}
function buildPanels() {
  W = [];
  byId = {};
  openings = [];
  opById = {};
  for (const p of L.panels) {
    const u = p.u,
      v = p.v,
      n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
      q = {
        id: p.id,
        def: p,
        kind: p.kind,
        type: p.type,
        n,
        w: p.w,
        h: p.h,
        t: p.t,
        O: p.origin,
        u,
        v,
        cols: Math.round(p.w / C),
        rows: Math.min(12, Math.round(p.h / BIN)),
        reinforced: false,
        holes: 0,
        ax: Math.abs(u[0]) > 0.5 ? 0 : 2,
      };
    byId[p.id] = q;
    for (const o of p.openings || []) {
      const cu = o.x + o.w / 2,
        cv = p.kind === 'wall' ? o.y : o.y + o.h / 2,
        e = {
          id: o.id,
          kind: o.kind,
          panel: q,
          x: o.x,
          y: o.y,
          w: o.w,
          h: o.h,
          center: new V(p.origin[0] + u[0] * cu + v[0] * cv, p.origin[1] + u[1] * cu + v[1] * cv, p.origin[2] + u[2] * cu + v[2] * cv),
          normal: new V(...n),
          barricaded: false,
          glass: false,
          sides: [],
          rooms: [],
        };
      openings.push(e);
      opById[e.id] = e;
    }
    if (p.kind !== 'wall') continue;
    q.mask = new Uint16Array(q.cols);
    W.push(q);
    intact(q);
  }
  for (const s of L.glass || []) if (opById[s.opening]) opById[s.opening].glass = true;
  openings.forEach((o, i) => {
    (o.panel.ops ||= []).push(i);
  });
}
function intact(q) {
  q.mask.fill((1 << q.rows) - 1);
  q.reinforced = false;
  q.holes = 0;
  for (const o of q.def.openings || [])
    for (let k = Math.round(o.x / C); k < Math.round((o.x + o.w) / C); k++)
      for (let r = Math.max(o.kind === 'window' ? 2 : 0, Math.round(o.y / BIN)); r < Math.round((o.y + o.h) / BIN); r++) q.mask[k] &= ~(1 << r);
}
function walls(i0, j0, i1, j1) {
  // re-derive wall blocking for a cell rectangle on every layer
  for (let l = 0; l < NL; l++)
    for (let z = j0; z <= j1; z++)
      for (let x = i0; x <= i1; x++) {
        const i = l * N + z * nx + x;
        BL[i] = 0;
        BAR[i] = 0;
      }
  for (const p of W) {
    const ox = p.O[0],
      oz = p.O[2],
      ex = ox + p.u[0] * p.w,
      ez = oz + p.u[2] * p.w,
      m = R + p.t / 2;
    if (
      Math.max(ox, ex) + m < x0 + i0 * C ||
      Math.min(ox, ex) - m > x0 + (i1 + 1) * C ||
      Math.max(oz, ez) + m < z0 + j0 * C ||
      Math.min(oz, ez) - m > z0 + (j1 + 1) * C
    )
      continue;
    const hw = p.t / 2;
    for (let k = 0; k < p.cols; k++) {
      const ms = p.mask[k];
      let bar = 0;
      if (p.ops)
        for (const q of p.ops) {
          const o = openings[q];
          if (o.barricaded && (k + 0.5) * C > o.x && (k + 0.5) * C < o.x + o.w) bar = q + 1;
        }
      if (!ms && !bar) continue;
      const u0 = k * C,
        u1 = u0 + C,
        ax = p.ax,
        rx0 = ax ? ox - hw : ox + u0,
        rx1 = ax ? ox + hw : ox + u1,
        rz0 = ax ? oz + u0 : oz - hw,
        rz1 = ax ? oz + u1 : oz + hw;
      const a0 = Math.max(i0, Math.floor((rx0 - R - x0) / C)),
        a1 = Math.min(i1, Math.floor((rx1 + R - x0) / C)),
        b0 = Math.max(j0, Math.floor((rz0 - R - z0) / C)),
        b1 = Math.min(j1, Math.floor((rz1 + R - z0) / C));
      for (let z = b0; z <= b1; z++)
        for (let x = a0; x <= a1; x++) {
          const px = x0 + (x + 0.5) * C,
            pz = z0 + (z + 0.5) * C,
            qx = clamp(px, rx0, rx1) - px,
            qz = clamp(pz, rz0, rz1) - pz;
          if (qx * qx + qz * qz > R * R) continue;
          for (let l = 0; l < NL; l++) {
            const i = l * N + z * nx + x,
              h = H[i];
            if (h !== h || BL[i]) {
              if (h === h && bar && !BAR[i]) BAR[i] = bar;
              continue;
            }
            const lo = Math.floor((h + 0.42 - p.O[1]) / BIN),
              hi = Math.floor((h + 1.4 - p.O[1]) / BIN);
            if (hi < 0 || lo >= p.rows) continue;
            const rng = ((1 << (Math.min(p.rows - 1, hi) + 1)) - 1) & ~((1 << Math.max(0, lo)) - 1);
            if (ms & rng) BL[i] = 1;
            else if (bar) BAR[i] = bar;
          }
        }
    }
  }
}
function floors(i0, j0, i1, j1) {
  const T = L.stairs || [];
  for (let l = 0; l < NL; l++) {
    const y = levels[l].y;
    for (let z = j0; z <= j1; z++)
      for (let x = i0; x <= i1; x++) {
        const i = l * N + z * nx + x,
          px = x0 + (x + 0.5) * C,
          pz = z0 + (z + 0.5) * C;
        let h = G.world.floorAt(px, pz, y + 1.3);
        PR[i] = 0;
        if (isFinite(h) && h > y + 0.4 && !onStair(px, pz, h)) {
          PR[i] = 1;
          h = y;
        } // standing on furniture is not walking
        if (!(h > y - 1.75)) {
          let any = 0;
          for (const [ex, ez] of [
            [0.09, 0.02],
            [-0.09, -0.02],
            [0.02, -0.09],
          ]) {
            const h2 = G.world.floorAt(px + ex, pz + ez, y + 1.3);
            if (h2 > y - 0.3 && h2 < y + 0.3) any++;
          }
          h = any >= 2 ? y : NaN;
        }
        for (const s of T) {
          const r = rampAt(s, px, pz, 0.1);
          if (r !== null && r - h > 0.35 && r - h < 1.85) PR[i] = 1;
        }
        H[i] = h;
      }
  }
}
function rampAt(s, x, z, m = 0) {
  const Q = Math.hypot(s.to[0] - s.from[0], s.to[2] - s.from[2]),
    u = (x - s.from[0]) * s.dir[0] + (z - s.from[2]) * s.dir[1],
    v = Math.abs((x - s.from[0]) * s.dir[1] - (z - s.from[2]) * s.dir[0]);
  return u >= -m && u <= Q + m && v <= s.w / 2 + m ? s.from[1] + (s.to[1] - s.from[1]) * clamp(u / Q, 0, 1) : null;
}
const onStair = (x, z, h) =>
  (L.stairs || []).some(s => {
    const r = rampAt(s, x, z);
    return r !== null && Math.abs(r - h) < 0.4;
  });
function props(i0, j0, i1, j1) {
  for (const s of solids) {
    if (!s.alive || s.x1 + R < x0 + i0 * C || s.x0 - R > x0 + (i1 + 1) * C || s.z1 + R < z0 + j0 * C || s.z0 - R > z0 + (j1 + 1) * C) continue;
    const r = R - 0.04,
      a0 = Math.max(i0, Math.floor((s.x0 - r - x0) / C)),
      a1 = Math.min(i1, Math.floor((s.x1 + r - x0) / C)),
      b0 = Math.max(j0, Math.floor((s.z0 - r - z0) / C)),
      b1 = Math.min(j1, Math.floor((s.z1 + r - z0) / C));
    for (let z = b0; z <= b1; z++)
      for (let x = a0; x <= a1; x++) {
        const dx = x0 + (x + 0.5) * C - s.cx,
          dz = z0 + (z + 0.5) * C - s.cz,
          u = dx * s.c - dz * s.s,
          v = dx * s.s + dz * s.c,
          qu = Math.max(0, Math.abs(u) - s.hx),
          qv = Math.max(0, Math.abs(v) - s.hz);
        if (qu * qu + qv * qv > r * r) continue;
        for (let l = 0; l < NL; l++) {
          const i = l * N + z * nx + x,
            h = H[i];
          if (h === h && s.y1 > h + 0.4 && s.y0 < h + 1.45) PR[i] = 1;
        }
      }
  }
}
function edges(i0, j0, i1, j1) {
  for (let l = 0; l < NL; l++)
    for (let z = Math.max(1, j0); z <= Math.min(nz - 2, j1); z++)
      for (let x = Math.max(1, i0); x <= Math.min(nx - 2, i1); x++) {
        const i = l * N + z * nx + x;
        let e = 0;
        for (const o of [1, -1, nx, -nx, nx + 1, nx - 1, -nx + 1, -nx - 1]) {
          const n = i + o;
          if (BL[n] || PR[n]) e = Math.max(e, 1);
          else if (H[n] !== H[n]) e = 2;
        }
        EDGE[i] = e;
      }
}
function rebuild(i0, j0, i1, j1, fl = true) {
  i0 = Math.max(0, i0);
  j0 = Math.max(0, j0);
  i1 = Math.min(nx - 1, i1);
  j1 = Math.min(nz - 1, j1);
  if (fl) floors(i0, j0, i1, j1);
  walls(i0, j0, i1, j1);
  if (fl) props(i0, j0, i1, j1);
  edges(i0 - 1, j0 - 1, i1 + 1, j1 + 1);
  nav.version++;
}
const LK = i => {
    const A = links.get(i),
      B = drops.get(i);
    return A ? (B ? A.concat(B) : A) : B;
  },
  drops = new Map(),
  banned = new Set();
function windows(r, part = 3) {
  // vault links straight across every window-like gap in the walls, including ones the players make. r = [i0,j0,i1,j1] limits the work
  if (!r) {
    links.clear();
    drops.clear();
    banned.clear();
    r = [2, 2, nx - 3, nz - 3];
    for (const p of W) p.lk = [];
  }
  const ax = x0 + r[0] * C - 0.6,
    az = z0 + r[1] * C - 0.6,
    bx2 = x0 + (r[2] + 1) * C + 0.6,
    bz = z0 + (r[3] + 1) * C + 0.6;
  if (part & 1)
    for (const p of W) {
      const ex = p.O[0] + p.u[0] * p.w,
        ez = p.O[2] + p.u[2] * p.w;
      if (Math.max(p.O[0], ex) < ax || Math.min(p.O[0], ex) > bx2 || Math.max(p.O[2], ez) < az || Math.min(p.O[2], ez) > bz) continue;
      for (const [i, l] of p.lk) {
        const A = links.get(i);
        if (A) {
          const k = A.indexOf(l);
          if (k >= 0) A.splice(k, 1);
          if (!A.length) links.delete(i);
        }
      }
      p.lk = [];
      const flat = k => {
        if (k >= p.cols) return 0;
        const m = p.mask[k];
        let s = 0;
        while (s < p.rows && (m >> s) & 1) s++;
        if (s < 2 || s > 5) return 0;
        for (let q = s; q < Math.min(p.rows, s + 4); q++) if ((m >> q) & 1) return 0;
        return s;
      };
      let run = -1;
      const add = (i, j, cost, o, top) => {
        const l = { to: j, cost, kind: 'vault', o, top };
        if (!links.has(i)) links.set(i, []);
        links.get(i).push(l);
        p.lk.push([i, l]);
      };
      for (let k = 0; k <= p.cols; k++) {
        const s = flat(k);
        if (s && run < 0) run = k;
        if (!s && run >= 0) {
          if (k - run >= 3)
            for (let m = run + 1; m < k - 1; m += 2) {
              const u = (m + 0.5) * C,
                sill = flat(m) * BIN,
                px = p.O[0] + p.u[0] * u,
                pz = p.O[2] + p.u[2] * u,
                D = p.t / 2 + 0.5,
                o = openings.find(q => q.panel === p && u > q.x && u < q.x + q.w) || null,
                fy = p.O[1];
              if (!levels.some(l => Math.abs(l.y - fy) < 0.3)) continue;
              const A = nav.cell(a.set(px + p.n[0] * D, fy, pz + p.n[2] * D), 1),
                Bc = nav.cell(b.set(px - p.n[0] * D, fy, pz - p.n[2] * D), 1);
              if (A < 0 || Bc < 0 || Math.abs(H[A] - fy) > 0.5 || Math.abs(H[Bc] - fy) > 0.5) continue;
              const cost = 7 + sill * 4 + (o?.glass ? 3 : 0) + (o?.barricaded ? 9 : 0);
              add(A, Bc, cost, o, fy + sill);
              add(Bc, A, cost, o, fy + sill);
            }
          run = -1;
        }
      }
    }
  if (!(part & 2)) return;
  const i0 = Math.max(2, r[0] - 2),
    j0 = Math.max(2, r[1] - 2),
    i1 = Math.min(nx - 3, r[2] + 2),
    j1 = Math.min(nz - 3, r[3] + 2);
  if (drops.size) for (const k of [...drops.keys()]) if (cx(k) >= i0 && cx(k) <= i1 && cz(k) >= j0 && cz(k) <= j1) drops.delete(k);
  for (let l = 1; l < NL; l++)
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const n = l * N + j * nx + i;
        if (H[n] === H[n]) continue;
        const lo = n - N;
        if (!ok(lo) || H[lo] > levels[l - 1].y + 0.4) continue;
        let v = 0;
        for (const o of [1, -1, nx, -nx]) if (H[n + o] !== H[n + o]) v++;
        if (v < 3) continue;
        for (const o of [2, -2, 2 * nx, -2 * nx]) {
          const s = n + o;
          if (!ok(s) || Math.abs(H[s] - levels[l].y) > 0.2 || banned.has(s * 16 + (o > 0 ? 1 : 0) + (Math.abs(o) > 2 ? 2 : 0))) continue;
          let free = true;
          for (const y of [0.45, 0.95]) {
            a.set(X(s), H[s] + y, Z(s));
            b.set(X(n) - a.x, 0, Z(n) - a.z);
            const D = b.length();
            if (G.world.raycast(a, b.divideScalar(D), D + 0.2, { ignoreGlass: true })) {
              free = false;
              break;
            }
          }
          if (!free) continue;
          if (!drops.has(s)) drops.set(s, []);
          drops.get(s).push({ to: lo, cost: 7, kind: 'drop', o: null, top: 0, ban: s * 16 + (o > 0 ? 1 : 0) + (Math.abs(o) > 2 ? 2 : 0) });
        }
      }
}
function sampleColumn(p, k) {
  // look through the wall with rays: which 25 cm bins of this column are really open?
  const u = (k + 0.5) * C,
    D = p.t / 2 + 0.06,
    S = Math.min(p.rows, 8);
  let m = p.mask[k] & ~((1 << S) - 1);
  for (let r = 0; r < S; r++) {
    const w = (r + 0.5) * BIN;
    a.set(p.O[0] + p.u[0] * u + p.n[0] * D, p.O[1] + w, p.O[2] + p.u[2] * u + p.n[2] * D);
    b.set(-p.n[0], 0, -p.n[2]);
    const h = G.world.raycast(a, b, D * 2, RO);
    if (h && h.kind !== 'barricade' && h.kind !== 'glass' && !(h.kind === 'prop')) m |= 1 << r;
  }
  if (m & 1) for (const o of p.def.openings || []) if (o.kind === 'window' && u > o.x && u < o.x + o.w) m |= 2;
  return m;
}
function probeOpening(o) {
  const p = o.panel;
  if (p.kind !== 'wall') return;
  let n = 0,
    gl = 0,
    t = 0;
  const top = Math.min(o.h - 0.1, 1.75 - Math.min(o.y, 0.5));
  for (const fu of [0.3, 0.7])
    for (const fv of [0.08, 0.24, 0.4, 0.56, 0.72, 0.9]) {
      const u = o.x + o.w * fu,
        v = o.y + top * fv,
        D = p.t / 2 + 0.15;
      a.set(p.O[0] + p.u[0] * u + p.n[0] * D, p.O[1] + v, p.O[2] + p.u[2] * u + p.n[2] * D);
      b.set(-p.n[0], 0, -p.n[2]);
      const h = G.world.raycast(a, b, D * 2, { ignoreProps: true });
      t++;
      if (h?.kind === 'barricade') n++;
      if (h?.kind === 'glass') gl++;
    }
  const B = n >= 1,
    Gl = gl >= 3;
  if (B !== o.barricaded || Gl !== o.glass) {
    o.barricaded = B;
    o.glass = Gl;
    return true;
  }
  return false;
}

export const nav = {
  version: 0,
  danger,
  get openings() {
    return openings;
  },
  get panels() {
    return byId;
  },
  get walls() {
    return W;
  },
  opening: id => opById[id],
  stats: { paths: 0, ms: 0, fail: 0, expand: 0 },
  init(layout) {
    L = layout;
    levels = [...L.levels].sort((p, q) => p.y - q.y);
    NL = levels.length;
    x0 = L.bounds.min[0];
    z0 = L.bounds.min[2];
    nx = Math.round((L.bounds.max[0] - x0) / C);
    nz = Math.round((L.bounds.max[2] - z0) / C);
    N = nx * nz;
    const T = N * NL;
    H = new Float32Array(T);
    BL = new Uint8Array(T);
    PR = new Uint8Array(T);
    EDGE = new Uint8Array(T);
    COMP = new Uint8Array(T);
    YARD = new Uint8Array(T);
    BAR = new Uint8Array(T);
    g = new Float32Array(T);
    F = new Float32Array(T);
    from = new Int32Array(T);
    mark = new Int32Array(T);
    closed = new Int32Array(T);
    heap = new Int32Array(T * 2);
    for (const t of ['attack', 'defend']) {
      danger[t] = new Float32Array(T);
      dtime[t] = new Float32Array(T);
    }
    solids = [];
    const box = (cX, cZ, hx, hz, y0, y1, yaw, x) => {
      const s = Math.sin(yaw),
        c2 = Math.cos(yaw),
        ex = Math.abs(c2) * hx + Math.abs(s) * hz,
        ez = Math.abs(s) * hx + Math.abs(c2) * hz;
      solids.push({ cx: cX, cz: cZ, hx, hz, y0, y1, s, c: c2, x0: cX - ex, x1: cX + ex, z0: cZ - ez, z1: cZ + ez, alive: true, ...x });
    };
    for (const s of L.solids || [])
      box((s.min[0] + s.max[0]) / 2, (s.min[2] + s.max[2]) / 2, (s.max[0] - s.min[0]) / 2, (s.max[2] - s.min[2]) / 2, s.min[1], s.max[1], 0, {
        fixed: 1,
      });
    for (const p of L.props || []) {
      const s = Math.sin(p.yaw || 0),
        c2 = Math.cos(p.yaw || 0);
      p.parts.forEach((t, i) => {
        if (t.solid === false || (t.solid === undefined && Math.max(...t.s) < 0.3)) return;
        box(
          p.pos[0] + t.p[0] * c2 + t.p[2] * s,
          p.pos[2] - t.p[0] * s + t.p[2] * c2,
          t.s[0] / 2,
          t.s[2] / 2,
          p.pos[1] + t.p[1] - t.s[1] / 2,
          p.pos[1] + t.p[1] + t.s[1] / 2,
          (p.yaw || 0) + (t.rot?.[1] || 0),
          { prop: p.id, part: i },
        );
      });
    }
    buildPanels();
    this.reset();
    this.semantics();
    return this;
  },
  /** every door and window on the outside of the house nailed shut, from inside. Once the round is being recorded: a replay starts from the bare house.
     reset(true) has planned with them before that */
  seal() {
    if (!L) return;
    for (const o of openings) if (outer(o)) G.world.barricade(o.id, o.sides[(r => (r && !r.outdoor ? 0 : 1))(o.rooms[0] && this.roomById(o.rooms[0]))], true);
  },
  reset(sealed) {
    if (!L) return;
    for (const p of W) intact(p);
    for (const s of solids) s.alive = true;
    for (const o of openings) {
      o.barricaded = !!sealed && outer(o);
      o.glass = false;
    }
    for (const s of L.glass || []) if (opById[s.opening]) opById[s.opening].glass = true;
    for (const t of ['attack', 'defend']) danger[t].fill(0);
    queue.length = 0;
    job = null;
    probes.length = 0;
    dr = null;
    strip = null;
    rebuild(0, 0, nx - 1, nz - 1);
    windows();
    this.flood();
  },
  // main connected area: pockets between furniture are walkable but useless as goals
  flood() {
    COMP.fill(0);
    const s = L.spawns.attack[0].pos,
      i0 = this.cell(a.set(s[0], s[1], s[2]), 4);
    if (i0 < 0) return;
    hn = 0;
    let top = 0;
    heap[top++] = i0;
    COMP[i0] = 1;
    while (top) {
      const i = heap[--top];
      for (let k = 0; k < 4; k++) {
        const j = neighbour(i, k);
        if (j >= 0 && !COMP[j] && ok(j)) {
          COMP[j] = 1;
          heap[top++] = j;
        }
      }
      const K = LK(i);
      if (K)
        for (const l of K)
          if (!COMP[l.to] && ok(l.to)) {
            COMP[l.to] = 1;
            heap[top++] = l.to;
          }
    }
  },
  semantics() {
    // which rooms does each opening and wall join?
    const at = p => this.room(p),
      T = new V();
    for (const o of openings) {
      const p = o.panel;
      for (const s of [1, -1]) {
        T.copy(o.center).addScaledVector(o.normal, s * (p.kind === 'wall' ? p.t / 2 + 0.55 : 0.6));
        if (p.kind === 'wall') T.y = p.O[1] + 0.1;
        o.sides.push(T.clone());
        o.rooms.push(at(T)?.id || null);
      }
      o.outside = !p.def.openings.find(q => q.id === o.id).high && (o.rooms.includes(null) || o.rooms.some(r => this.roomById(r)?.outdoor));
    }
    for (const p of W) {
      p.rooms = [1, -1].map(s => {
        T.set(p.O[0] + (p.u[0] * p.w) / 2 + p.n[0] * s * 0.6, p.O[1] + 0.5, p.O[2] + (p.u[2] * p.w) / 2 + p.n[2] * s * 0.6);
        return at(T)?.id || null;
      });
      p.center = new V(p.O[0] + (p.u[0] * p.w) / 2, p.O[1], p.O[2] + (p.u[2] * p.w) / 2);
    }
    this.inside = L.rooms.filter(r => !r.outdoor && !r.bare); // bare: nothing to stand on, the air of a tall hall
    for (let i = 0; i < YARD.length; i++)
      if (H[i] === H[i]) {
        const r = at(this.pos(i, T).setY(H[i] + 0.1));
        YARD[i] = !r || r.outdoor ? 1 : 0;
      }
  },
  room(p) {
    for (const r of L.rooms)
      if (p.x >= r.min[0] && p.x < r.max[0] && p.z >= r.min[2] && p.z < r.max[2] && p.y >= r.min[1] - 0.5 && p.y < r.max[1] - 0.2) return r;
    return null;
  },
  roomById(id) {
    return L.rooms.find(r => r.id === id);
  },
  // nearest walkable cell. rad in cells
  cell(p, rad = 3, main = false) {
    if (!L) return -1;
    const x = Math.floor((p.x - x0) / C),
      z = Math.floor((p.z - z0) / C);
    let best = -1,
      bd = 1e9;
    for (let r = 0; r <= rad; r++) {
      for (let dz = -r; dz <= r; dz++)
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const i = x + dx,
            j = z + dz;
          if (i < 0 || j < 0 || i >= nx || j >= nz) continue;
          for (let l = 0; l < NL; l++) {
            const n = l * N + j * nx + i;
            if (!ok(n) || (main && !COMP[n])) continue;
            const D = Math.hypot(X(n) - p.x, Z(n) - p.z) + Math.abs(H[n] - p.y) * 2.5;
            if (D < bd && Math.abs(H[n] - p.y) < 1.4) {
              bd = D;
              best = n;
            }
          }
        }
      if (best >= 0 && bd < (r + 1) * C) break;
    }
    return best;
  },
  pos(i, out = new V()) {
    return out.set(X(i), H[i], Z(i));
  },
  edge(i) {
    return EDGE[i];
  },
  walkable(p) {
    const i = this.cell(p, 0);
    return i >= 0;
  },
  addDanger(team, p, amount, rad = 1.5) {
    const c0 = this.cell(p, 2);
    if (c0 < 0) return;
    const D = danger[team],
      T = dtime[team],
      q = Math.ceil(rad / C),
      l = lv(c0) * N;
    for (let dz = -q; dz <= q; dz++)
      for (let dx = -q; dx <= q; dx++) {
        const x = cx(c0) + dx,
          z = cz(c0) + dz;
        if (x < 0 || z < 0 || x >= nx || z >= nz) continue;
        const dd = Math.hypot(dx, dz) * C;
        if (dd > rad) continue;
        const i = l + z * nx + x;
        D[i] = Math.min(9, D[i] * Math.exp((T[i] - G.time) / 12) + amount * (1 - dd / rad));
        T[i] = G.time;
      }
  },
  // fan of cheap grid rays: everything a known enemy can see gets expensive to walk through
  addSight(team, p, yaw, amount = 1.4, half = 0.8, range = 11) {
    const c0 = this.cell(p, 2);
    if (c0 < 0) return;
    const D = danger[team],
      T = dtime[team],
      l = lv(c0) * N;
    for (let r = -9; r <= 9; r++) {
      const y = yaw + (r / 9) * half,
        dx = -Math.sin(y) * C,
        dz = -Math.cos(y) * C;
      let x = p.x,
        z = p.z;
      for (let s = 1; s < range / C; s++) {
        x += dx;
        z += dz;
        const i = Math.floor((x - x0) / C),
          j = Math.floor((z - z0) / C);
        if (i < 0 || j < 0 || i >= nx || j >= nz) break;
        const n = l + j * nx + i;
        if (BL[n] === 1 || H[n] !== H[n]) break;
        D[n] = Math.min(6, Math.max(D[n] * Math.exp((T[n] - G.time) / 12), amount));
        T[n] = G.time;
      }
    }
  },
  dangerAt(team, p) {
    const i = this.cell(p, 1);
    return i < 0 ? 0 : danger[team][i] * Math.exp((dtime[team][i] - G.time) / 12);
  },
  start(q) {
    let s = this.cell(q.from, 5, true),
      e = this.cell(q.to, 6, true);
    if (s < 0) s = this.cell(q.from, 4);
    if (e < 0) e = this.cell(q.to, 6);
    if (s < 0 || e < 0) {
      q.done = true;
      q.path = null;
      this.stats.fail++;
      return null;
    }
    stamp++;
    hn = 0;
    g[s] = 0;
    from[s] = -1;
    mark[s] = stamp;
    F[s] = 0;
    push(s);
    q.s = s;
    q.e = e;
    q.near = s;
    q.nd = 1e9;
    q.n = 0;
    return q;
  },
  run(q, budget) {
    const e = q.e,
      ex = X(e),
      ez = Z(e),
      eh = H[e],
      D = danger[q.team || 'attack'],
      T = dtime[q.team || 'attack'],
      dk = q.danger ?? 1,
      bc = q.barr ?? 7,
      now = G.time,
      noVault = q.noVault,
      yc = q.yard || 0;
    while (hn && budget-- > 0) {
      const i = pop();
      if (closed[i] === stamp) continue;
      closed[i] = stamp;
      q.n++;
      if (i === e) {
        q.found = e;
        return true;
      }
      const gi = g[i],
        hd = Math.abs(ex - X(i)) + Math.abs(ez - Z(i)) + Math.abs(eh - H[i]) * 2;
      if (hd < q.nd) {
        q.nd = hd;
        q.near = i;
      }
      const relax = (n, w, l) => {
        if (closed[n] === stamp) return;
        const ng = gi + w;
        if (mark[n] !== stamp || ng < g[n] - 1e-5) {
          mark[n] = stamp;
          g[n] = ng;
          from[n] = i;
          const dx = Math.abs(ex - X(n)),
            dz = Math.abs(ez - Z(n)),
            dh = Math.abs(eh - H[n]);
          F[n] = ng + (Math.max(dx, dz) + 0.414 * Math.min(dx, dz) + (dh > 0.4 ? dh * 1.6 : 0)) * 1.08;
          push(n);
          void l;
        }
      };
      for (let k = 0; k < 8; k++) {
        const n = neighbour(i, k);
        if (n < 0 || BL[n] || PR[n]) continue;
        if (k > 3) {
          const p1 = neighbour(i, DX[k] > 0 ? 0 : 1),
            p2 = neighbour(i, DZ[k] > 0 ? 2 : 3);
          if (p1 < 0 || p2 < 0 || BL[p1] || PR[p1] || BL[p2] || PR[p2]) continue;
        }
        let w = 1;
        if (EDGE[n]) w += 0.55;
        const dg = D[n];
        if (dg > 0.05) w += dk * dg * Math.exp((T[n] - now) / 12);
        if (BAR[n]) w += bc;
        if (yc && YARD[n]) w += yc;
        relax(n, DC[k] * C * w);
      }
      if (!noVault) {
        const K = LK(i);
        if (K)
          for (const l of K) {
            if (!ok(l.to)) continue;
            const w = l.cost * (l.kind === 'vault' ? (q.vault ?? 1) : (q.drop ?? 1)) * 0.5;
            relax(l.to, w, l);
          }
      }
    }
    if (!hn) {
      q.found = q.partial === false ? -1 : q.near;
      q.incomplete = true;
      return true;
    }
    return false;
  },
  finish(q) {
    q.done = true;
    this.stats.paths++;
    this.stats.expand += q.n || 0;
    if (q.found === undefined || q.found < 0 || (q.incomplete && q.found === q.s)) {
      q.path = null;
      this.stats.fail++;
      return null;
    }
    const seq = [];
    let i = q.found;
    q.cost = g[i];
    while (i >= 0) {
      seq.push(i);
      i = from[i];
    }
    seq.reverse();
    const out = [],
      add = (n, kind, l) => {
        const p = this.pos(n);
        p.kind = kind || 'walk';
        if (l) {
          p.opening = l.o;
          p.top = l.top;
          p.ban = l.ban;
        }
        const br = BAR[n] ? openings[BAR[n] - 1] : null;
        if (br) {
          p.kind = 'break';
          p.opening = br;
        }
        out.push(p);
      };
    let k = 0;
    add(seq[0]);
    while (k < seq.length - 1) {
      const l = LK(seq[k])?.find(z => z.to === seq[k + 1]);
      const adj =
        Math.abs(cx(seq[k]) - cx(seq[k + 1])) <= 1 && Math.abs(cz(seq[k]) - cz(seq[k + 1])) <= 1 && Math.abs(H[seq[k]] - H[seq[k + 1]]) < 0.4;
      if (l && !adj) {
        add(seq[k + 1], l.kind, l);
        k++;
        continue;
      }
      let j = k + 1;
      const lim = Math.min(seq.length - 1, k + 48);
      for (let m = k + 2; m <= lim; m++) {
        const s = seq[m - 1],
          t = seq[m];
        if (BAR[t] || (LK(s)?.some(z => z.to === t) && (Math.abs(cx(s) - cx(t)) > 1 || Math.abs(cz(s) - cz(t)) > 1 || Math.abs(H[s] - H[t]) > 0.4)))
          break;
        if (this.clear(seq[k], t, q)) j = m;
        else if (m - j > 6) break;
      }
      add(seq[j]);
      k = j;
    }
    q.path = out;
    return out;
  },
  clear(i, j, q) {
    const ax = X(i),
      az = Z(i),
      bx2 = X(j),
      bz = Z(j),
      Dd = Math.hypot(bx2 - ax, bz - az),
      n = Math.ceil(Dd / 0.12);
    let h = H[i],
      l = lv(i);
    const D = q && danger[q.team || 'attack'],
      T = q && dtime[q.team || 'attack'];
    for (let s = 1; s <= n; s++) {
      const x = Math.floor((ax + ((bx2 - ax) * s) / n - x0) / C),
        z = Math.floor((az + ((bz - az) * s) / n - z0) / C);
      let c2 = l * N + z * nx + x;
      if (!(Math.abs(H[c2] - h) < 0.36)) {
        let f2 = -1;
        for (let m = 0; m < NL; m++) {
          const t = m * N + z * nx + x;
          if (Math.abs(H[t] - h) < 0.36) {
            f2 = t;
            l = m;
            break;
          }
        }
        if (f2 < 0) return false;
        c2 = f2;
      }
      if (BL[c2] || PR[c2] || BAR[c2]) return false;
      if (D && D[c2] > 1 && D[c2] * Math.exp((T[c2] - G.time) / 12) > 1) return false;
      h = H[c2];
    }
    return true;
  },
  path(p, t, o = {}) {
    const save = job;
    if (save) {
      queue.unshift(save);
      save.s = undefined;
      job = null;
    }
    const q = { from: p, to: t, ...o };
    if (!this.start(q)) return null;
    while (!this.run(q, 1e6));
    return this.finish(q);
  },
  request(p, t, o = {}) {
    const q = { from: p.clone(), to: t.clone(), ...o, at: G.time };
    queue.push(q);
    if (queue.length > 24) {
      const x = queue.shift();
      x.done = true;
      x.path = null;
    }
    return q;
  },
  cancel(q) {
    if (!q) return;
    q.done = true;
    q.path = null;
    q.dead = true;
    const i = queue.indexOf(q);
    if (i >= 0) queue.splice(i, 1);
    if (job === q) job = null;
  },
  straight(p, t) {
    const i = this.cell(p, 1),
      j = this.cell(t, 1);
    return i >= 0 && j >= 0 && this.clear(i, j, null);
  },
  random(room, n = 12) {
    const r = typeof room === 'string' ? this.roomById(room) : room;
    for (let k = 0; k < n; k++) {
      const p = new V(
          r.min[0] + 0.4 + Math.random() * (r.max[0] - r.min[0] - 0.8),
          r.min[1],
          r.min[2] + 0.4 + Math.random() * (r.max[2] - r.min[2] - 0.8),
        ),
        i = this.cell(p, 2, true);
      if (i >= 0 && this.room(this.pos(i, c))?.id === r.id) return this.pos(i);
    }
    return null;
  },
  // cover: near me, hidden from the threat at crouch height, preferably with a cell beside it that can see the threat
  cover(p, threat, { rad = 6, n = 26, team = 'attack', peek = true, avoid } = {}) {
    const s = this.cell(p, 3);
    if (s < 0) return null;
    let best = null,
      bs = -1e9;
    const te = d.copy(threat);
    if (te.y - H[s] < 0.8 || te.y - H[s] > 2.4) te.y += 1.45;
    const e = new V(),
      f = new V(),
      res = { pos: null, peek: null, low: false };
    for (let k = 0; k < n; k++) {
      const an = Math.random() * 6.283,
        r = 0.5 + Math.sqrt(Math.random()) * rad,
        i = this.cell(a.set(p.x + Math.cos(an) * r, p.y, p.z + Math.sin(an) * r), 1, true);
      if (i < 0 || Math.abs(H[i] - p.y) > 1) continue;
      this.pos(i, e);
      f.copy(e).y += 1.0;
      if (G.world.los(te, f)) continue;
      const tx = te.z - f.z,
        tz = f.x - te.x,
        tl = 0.24 / (Math.hypot(tx, tz) || 1);
      let bare = false;
      for (const w of [tl, -tl]) if (G.world.los(te, wd.set(f.x + tx * w, f.y - 0.2, f.z + tz * w))) bare = true;
      if (bare) continue;
      f.y += 0.6;
      const hiHid = !G.world.los(te, f);
      let sc = 4 + (hiHid ? 2 : 0.8) - e.distanceTo(p) * 0.55 - this.dangerAt(team, e) * 0.8 + (EDGE[i] ? 1 : 0);
      const td = e.distanceTo(threat);
      if (td < 2.5) sc -= 3;
      if (avoid) for (const o of avoid) if (o.distanceTo(e) < 1.1) sc -= 3;
      let pk = null;
      if (peek && sc > bs - 2) {
        if (!hiHid) {
          pk = e.clone();
        } else
          for (let q = 0; q < 4 && !pk; q++) {
            const m = i + [2, -2, 2 * nx, -2 * nx][q];
            if (m > 0 && m < H.length && ok(m)) {
              this.pos(m, f);
              f.y += 1.55;
              if (G.world.los(te, f)) pk = this.pos(m);
            }
          }
        sc += pk ? 2.4 : 0;
      }
      if (sc > bs) {
        bs = sc;
        best = e.clone();
        res.peek = pk;
        res.low = !hiHid;
      }
    }
    if (!best) return null;
    res.pos = best;
    res.score = bs;
    return res;
  },
  // a spot in `room` with a good, not too close view of `target` (a doorway, a planted bomb…), tucked near a wall
  hold(room, target, { n = 22, min = 2.2, max = 9, taken = [], team = 'defend' } = {}) {
    let best = null,
      bs = -1e9;
    const t = new V(target.x, target.y + 1.1, target.z),
      e = new V();
    for (let k = 0; k < n; k++) {
      const p = this.random(room, 3);
      if (!p) continue;
      const D = Math.hypot(p.x - target.x, p.z - target.z);
      if (D < min || D > max) continue;
      e.copy(p).y += 1.35;
      if (!G.world.los(e, t)) continue;
      const i = this.cell(p, 0);
      let door = 0;
      for (const o of openings)
        if (
          o.panel.kind === 'wall' &&
          Math.abs(o.center.y - o.y - p.y + (o.kind === 'window' ? 0 : 0)) < 1.6 &&
          o.kind !== 'window' &&
          Math.hypot(o.center.x - p.x, o.center.z - p.z) < 1.05
        )
          door = 4;
      let sc = -door + (i >= 0 && EDGE[i] ? 1.6 : 0) + Math.min(D, 6) * 0.28 - this.dangerAt(team, p) * 0.4 + Math.random() * 0.8;
      for (const q of taken) {
        const w = q.distanceTo(p);
        if (w < 1.8) sc -= 3 - w;
      }
      if (sc > bs) {
        bs = sc;
        best = p;
      }
    }
    return best;
  },
  doorNear(p, r) {
    for (const o of openings)
      if (o.panel.kind === 'wall' && o.kind !== 'window' && Math.abs(o.center.y - p.y) < 1.2 && Math.hypot(o.center.x - p.x, o.center.z - p.z) < r)
        return o;
    return null;
  },
  barricadedAt(p) {
    const i = this.cell(p, 1);
    return i >= 0 && BAR[i] ? openings[BAR[i] - 1] : null;
  },
  setReinforced(id) {
    const p = byId[id];
    if (p) p.reinforced = true;
  },
  ban(k) {
    if (k === undefined) return;
    banned.add(k);
    for (const [i, A] of drops) {
      const j = A.findIndex(l => l.ban === k);
      if (j >= 0) {
        A.splice(j, 1);
        if (!A.length) drops.delete(i);
        break;
      }
    }
    this.version++;
  },
  touchOpening(o) {
    probes.push({ o, t: G.time + 0.1 }, { o, t: G.time + 1.2 });
  },
  update() {
    if (!L) return;
    const t0 = performance.now(),
      lim = G.q?.tier === 'low' ? 0.9 : 1.3;
    let n = 0;
    if (probes.length) {
      let cols = 0;
      for (let k = 0; k < probes.length && cols < 8; k++) {
        const q = probes[k];
        if (q.t > G.time) continue;
        probes.splice(k--, 1);
        if (q.o) {
          if (probeOpening(q.o)) {
            const p = q.o.panel;
            dirty(p.center.x - p.w / 2 - 0.5, p.center.z - p.w / 2 - 0.5, p.center.x + p.w / 2 + 0.5, p.center.z + p.w / 2 + 0.5);
          }
          cols += 2;
        } else {
          const m = sampleColumn(q.p, q.k);
          cols++;
          if (m !== q.p.mask[q.k]) {
            q.p.mask[q.k] = m;
            q.p.holes++;
            const ux = q.p.O[0] + q.p.u[0] * q.k * C,
              uz = q.p.O[2] + q.p.u[2] * q.k * C;
            dirty(ux - 0.6, uz - 0.6, ux + 0.85, uz + 0.85);
          }
        }
      }
    }
    if (!strip && dr && !probes.some(q => !q.o)) {
      const r = dr;
      dr = null;
      strip = {
        r: [
          Math.max(0, Math.floor((r[0] - x0) / C)),
          Math.max(0, Math.floor((r[1] - z0) / C)),
          Math.min(nx - 1, Math.ceil((r[2] - x0) / C)),
          Math.min(nz - 1, Math.ceil((r[3] - z0) / C)),
        ],
        fl: !!r[4],
        j: 0,
        st: 0,
      };
      strip.j = strip.r[1];
    }
    while (strip && performance.now() - t0 < lim * 0.75) {
      // a few rows at a time: each strip is left consistent, so searches may run in between
      n = 1;
      const s = strip,
        r = s.r;
      if (s.st === 0) {
        const e = Math.min(r[3], s.j + (s.fl ? 1 : 3));
        rebuild(r[0], s.j, r[2], e, s.fl);
        s.j = e + 1;
        if (s.j > r[3]) {
          s.st = 1;
          s.j = r[1];
        }
      } else if (s.st === 1) {
        windows(r, 1);
        s.st = s.fl ? 2 : 3;
      } else if (s.st === 2) {
        const e = Math.min(r[3], s.j + 3);
        windows([r[0], s.j, r[2], e], 2);
        s.j = e + 1;
        if (s.j > r[3]) s.st = 3;
      } else {
        strip = null;
        if (job) {
          queue.unshift(job);
          job = null;
        }
      }
    }
    if (!n)
      while (performance.now() - t0 < lim) {
        if (!job) {
          job = queue.shift() || null;
          if (!job) break;
          if (job.dead || !this.start(job)) {
            job = null;
            continue;
          }
        }
        if (this.run(job, 350)) {
          const j = job;
          job = null;
          this.finish(j);
        }
      }
    this.stats.ms += performance.now() - t0;
  },
};
const outer = o => !!o.outside && o.panel.kind === 'wall' && o.kind !== 'arch';
let dr = null,
  strip = null;
const dirty = (ax, az, bx2, bz, fl) => {
  if (!dr) dr = [ax, az, bx2, bz, fl];
  else {
    dr[0] = Math.min(dr[0], ax);
    dr[1] = Math.min(dr[1], az);
    dr[2] = Math.max(dr[2], bx2);
    dr[3] = Math.max(dr[3], bz);
    dr[4] ||= fl;
  }
};
G.on('worldChanged', e => {
  if (!L || e.reset || e.seal) return; // sealed: reset() has planned with it
  const [ax, ay, az] = e.min,
    [bx2, by, bz] = e.max;
  for (const p of W) {
    const ox = p.O[0],
      oz = p.O[2],
      ex = ox + p.u[0] * p.w,
      ez = oz + p.u[2] * p.w;
    if (
      Math.max(ox, ex) < ax - 0.2 ||
      Math.min(ox, ex) > bx2 + 0.2 ||
      Math.max(oz, ez) < az - 0.2 ||
      Math.min(oz, ez) > bz + 0.2 ||
      p.O[1] > by ||
      p.O[1] + p.h < ay
    )
      continue;
    const s0 = p.ax ? az - oz : ax - ox,
      s1 = p.ax ? bz - oz : bx2 - ox;
    for (let k = Math.max(0, Math.floor(s0 / C)); k < Math.min(p.cols, Math.ceil(s1 / C)); k++)
      if (!probes.some(q => q.p === p && q.k === k)) probes.push({ p, k, t: G.time });
  }
  for (const o of openings) {
    const q = o.center;
    if (q.x > ax - 1.2 && q.x < bx2 + 1.2 && q.z > az - 1.2 && q.z < bz + 1.2 && q.y > ay - 2.6 && q.y < by + 1 && !probes.some(z => z.o === o))
      probes.push({ o, t: G.time });
  }
  let fl = false;
  for (const l of levels) if (l.y > ay - 0.3 && l.y < by + 0.3 && l.y > levels[0].y) fl = true;
  if (fl) dirty(ax - 0.3, az - 0.3, bx2 + 0.3, bz + 0.3, fl);
});
G.on('propBroken', e => {
  let hit = false;
  for (const s of solids)
    if (s.prop === e.id && (e.part === undefined || s.part === e.part || s.part === e.part?.i) && s.alive) {
      s.alive = false;
      hit = true;
      dirty(s.x0 - 0.4, s.z0 - 0.4, s.x1 + 0.4, s.z1 + 0.4, true);
    }
  void hit;
});
void UP;
void colMask;
