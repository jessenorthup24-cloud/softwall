// G.world — the destructible house. initDestruct(house) builds everything and installs G.world + G.fx.
import * as THREE from 'three';
import { G, clamp } from '../core/ctx.js';
import { U } from '../core/materials.js';
import { LAYER_CAST } from '../core/shadow.js';
import { grain, atlas, stamp, stampRect, fill, sample, last, TX, ATLAS_W } from './mask.js';
import { SkinBuffer, quadIndex, writeQuad, makeMaterials } from './skins.js';
import { RES, buildPanel, emitPanel, emitEdges, resetPanel, cells, islands, settleLines, countCuts, skinSolid, inOpening } from './panels.js';
import { parts as S, generate, buildParts, makePartMesh, updatePartMesh, partMesh, SHOCK, FLAG } from './parts.js';
import {
  W,
  F,
  R,
  buildGrid,
  cast,
  raycast,
  los,
  openness,
  moveCapsule,
  floorAt,
  floorInfo,
  fillHit,
  isEarth,
  vault,
  roomAt,
  blocked,
  partExit,
  lineHit,
} from './query.js';
import { casters, setCasters, touch } from './casters.js';
import * as structure from './structure.js';
import * as rubble from './rubble.js';
import { BoxBatch, boxMats, setGrainV } from '../fx/boxes.js';
import { fx, U_SHOCK, U_SHOCKP } from '../fx/fx.js';
const V = THREE.Vector3,
  rnd = Math.random,
  rs = () => Math.random() * 2 - 1;
void lineHit;
void inOpening;
let vb,
  solidMesh,
  holedMesh,
  castSolid,
  castHoled,
  dyn,
  dynMesh,
  glassMesh,
  glassBuf,
  frame,
  LAY = null,
  SURF = null,
  scene = null,
  idxDirty = true,
  castDirty = true,
  frameDirty = true,
  lx = 1e9,
  ly = 0,
  lz = 0;
const byId = new Map(),
  opens = new Map(),
  slots = [],
  steelSlots = [];
const a_ = new V(),
  b_ = new V(),
  c_ = new V(),
  n_ = new V(),
  UPV = new V(0, 1, 0);
const missing = new Set(),
  layerOf = nm => {
    if (typeof nm === 'number') return nm;
    const i = LAY[nm];
    if (i !== undefined) return i;
    if (!missing.has(nm)) {
      missing.add(nm);
      console.warn('[destruct] no texture layer "' + nm + '"');
    }
    return LAY.plaster ?? 0;
  };
const pt = (p, u, v, w, out) =>
  out.set(
    p.O[0] + p.U[0] * u + p.V[0] * v + p.N[0] * w,
    p.O[1] + p.U[1] * u + p.V[1] * v + p.N[1] * w,
    p.O[2] + p.U[2] * u + p.V[2] * v + p.N[2] * w,
  );
const vec = (a, o) => o.set(a[0], a[1], a[2]);
// ------------------------------------------------------------ change batching
const ch = { on: false, big: false, min: [0, 0, 0], max: [0, 0, 0], t: 0 };
function changed(x0, y0, z0, x1, y1, z1, big) {
  if (!ch.on) {
    ch.on = true;
    ch.big = false;
    ch.min[0] = x0;
    ch.min[1] = y0;
    ch.min[2] = z0;
    ch.max[0] = x1;
    ch.max[1] = y1;
    ch.max[2] = z1;
  } else {
    ch.min[0] = Math.min(ch.min[0], x0);
    ch.min[1] = Math.min(ch.min[1], y0);
    ch.min[2] = Math.min(ch.min[2], z0);
    ch.max[0] = Math.max(ch.max[0], x1);
    ch.max[1] = Math.max(ch.max[1], y1);
    ch.max[2] = Math.max(ch.max[2], z1);
  }
  if (big) ch.big = true;
  world.version++;
}
function changedAt(p, u0, v0, u1, v1, big) {
  pt(p, u0, v0, -p.hw, a_);
  pt(p, u1, v1, p.hw, b_);
  changed(Math.min(a_.x, b_.x), Math.min(a_.y, b_.y), Math.min(a_.z, b_.z), Math.max(a_.x, b_.x), Math.max(a_.y, b_.y), Math.max(a_.z, b_.z), big);
}
// ------------------------------------------------------------ damage primitives
const queue = [],
  jobs = [];
function activate(p) {
  if (p.damaged) return;
  p.damaged = true;
  idxDirty = castDirty = frameDirty = true;
}
function enqueue(p) {
  if (!p.check) {
    p.check = true;
    queue.push(p);
  }
}
function after(p, rem, big) {
  if (last.x1 < last.x0) return;
  if (rem) {
    structure.touched();
    cells(p, last.x0, last.y0, last.x1, last.y1);
    enqueue(p);
    changedAt(p, last.x0 / TX, last.y0 / TX, (last.x1 + 1) / TX, (last.y1 + 1) / TX, big);
    if (p.type !== 'soft' || rem > 40) G.shadow.dirty = true;
  }
}
function hole(p, s, u, v, r, soft, amt, rough, big) {
  if (p.perm) return 0;
  activate(p);
  const rem = stamp(p.s, s, u, v, r, soft, amt, rough);
  after(p, rem, big);
  return rem;
}
const BOARDS = new Set(['wood_floor', 'deck', 'siding', 'wood_panel', 'planks', 'panel', 'board']),
  setGrain = (p, s) => {
    const k = p.skin[s];
    if (k.kind === 'brick' && k.surface === 'brick') grain(1, Math.round((p.O[1] - p.baseY) * 8));
    else if (BOARDS.has(k.mat)) grain(2, 0);
    else grain(0);
  };
const isOpen = (p, u, v) => u > 0 && v > 0 && u < p.w && v < p.h && sample(p.s, 0, u, v) >= 127.5 && sample(p.s, 1, u, v) >= 127.5;
function tryBeam(p, u, v, r, rv) {
  if (!isOpen(p, u, v)) return;
  const s = U.uSunDir.value,
    d = p.N[0] * s.x + p.N[1] * s.y + p.N[2] * s.z;
  if (Math.abs(d) < 0.08) return;
  pt(p, u, v, d > 0 ? -p.hw : p.hw, c_);
  const o = { x: c_.x, y: c_.y, z: c_.z, n: vec(p.N, n_).multiplyScalar(Math.sign(d)), t: p.t };
  if (!traceSun(o)) return;
  fx.beams.addHole(c_, vec(p.U, new V()), vec(p.V, new V()), r, 1, rv, p);
}
// A shaft lives as long as its hole. Open plane at (u, v) of wall p, or of the boards in its opening q; null = not part of it
function openAt(p, q, u, v) {
  if (u <= 0 || v <= 0 || u >= p.w || v >= p.h) return null;
  if (q && u > q.u0 && u < q.u1 && v > q.v0 && v < q.v1) return sample(q.barr.s, 0, u - q.u0, v - q.v0) >= 127.5;
  if (inOpening(p, u, v)) return null;
  return isOpen(p, u, v);
}
// share of the plane just outside a shaft's edge that is open: near 1 when what held the hole is gone
function rimOpen(p, q, u, v, hu, hv, round) {
  let n = 0,
    k = 0;
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8,
      c = Math.cos(a),
      s = Math.sin(a),
      f = round ? 1 : 1 / Math.max(Math.abs(c), Math.abs(s)),
      x = u + c * f * (hu + 0.08),
      y = v + s * f * (hv + 0.08),
      w = q ? null : inOpening(p, x, y), // broken through to a window or a door
      o = w ? !w.barr?.on : openAt(p, q, x, y);
    if (o === null) continue;
    n++;
    if (o) k++;
  }
  return n ? k / n : 1;
}
const FITMAX = 1.5;
// false: the hole is gone. A hole that grew keeps one shaft of its new size
function fitShaft(b) {
  const p = b.p,
    q = b.q;
  if (q && !q.barr.on) return false;
  const x = b.x - p.O[0],
    y = b.y - p.O[1],
    z = b.z - p.O[2];
  let u = x * p.U[0] + y * p.U[1] + z * p.U[2],
    v = x * p.V[0] + y * p.V[1] + z * p.V[2],
    hu = b.hu.length(),
    hv = b.hv.length();
  if (openAt(p, q, u, v) === false) return false;
  const cut = b.r > 0.1 && [1, -1].some(s => openAt(p, q, u + s * hu * 0.7, v) === false || openAt(p, q, u, v + s * hv * 0.7) === false);
  if (!cut && rimOpen(p, q, u, v, hu, hv, b.round) <= 0.5) return true;
  const reach = (du, dv) => {
    let d = 0;
    while (d < FITMAX * 2 && openAt(p, q, u + du * (d + 0.03), v + dv * (d + 0.03))) d += 0.03;
    return d;
  };
  for (let i = 0; i < 2; i++) {
    const a = reach(-1, 0),
      c = reach(1, 0);
    if (openAt(p, q, u + (c - a) / 2, v)) u += (c - a) / 2;
    hu = (a + c) / 2;
    const d = reach(0, -1),
      e = reach(0, 1);
    if (openAt(p, q, u, v + (e - d) / 2)) v += (e - d) / 2;
    hv = (d + e) / 2;
  }
  hu = Math.max(hu, 0.02);
  hv = Math.max(hv, 0.02);
  b.round = q ? 0 : 1;
  if (Math.max(hu, hv) > FITMAX || rimOpen(p, q, u, v, hu, hv, b.round) > 0.6) return false;
  const s = U.uSunDir.value;
  pt(p, u, v, p.N[0] * s.x + p.N[1] * s.y + p.N[2] * s.z > 0 ? -p.hw : p.hw, a_);
  b.x = a_.x;
  b.y = a_.y;
  b.z = a_.z;
  b.r = Math.min(hu, hv);
  vec(p.U, b.hu).multiplyScalar(hu);
  vec(p.V, b.hv).multiplyScalar(hv);
  for (const o of fx.beams.list) {
    if (o === b || o.stat || o.p !== p || o.q !== q) continue;
    const e = o.x - b.x,
      f = o.y - b.y,
      g = o.z - b.z;
    if (
      Math.abs(e * p.U[0] + f * p.U[1] + g * p.U[2]) < hu &&
      Math.abs(e * p.V[0] + f * p.V[1] + g * p.V[2]) < hv
    )
      o.gone = true;
  }
  return true;
}
// length of a shaft starting at b along the sun, 0 when the outside is not lit
function traceSun(b) {
  const s = U.uSunDir.value;
  if (b.hu && !b.stat && b.p && !fitShaft(b)) {
    b.gone = true;
    return 0;
  }
  let n = b.n,
    t = b.t;
  if (!n && b.p) {
    const p = b.p;
    n = vec(p.N, n_).multiplyScalar(p.N[0] * s.x + p.N[1] * s.y + p.N[2] * s.z > 0 ? 1 : -1);
    t = p.t;
  }
  if (!n) return 0;
  const e = t + 0.03;
  if (cast(b.x + n.x * e, b.y + n.y * e, b.z + n.z * e, s.x, s.y, s.z, 60, F.NOGLASS)) return 0;
  if (b.stat && b.op) {
    const o = b.op;
    if (o.barr && o.barr.on) return 0;
    if (rimOpen(o.p, null, (o.u0 + o.u1) / 2, (o.v0 + o.v1) / 2, o.w / 2, o.h / 2, 0) > 0.6) return 0; // the wall around it is gone
  }
  if (!cast(b.x - n.x * 0.02, b.y - n.y * 0.02, b.z - n.z * 0.02, -s.x, -s.y, -s.z, 16, F.NOGLASS)) return 16;
  return R.t;
}
fx.beams.trace = traceSun;
// ------------------------------------------------------------ torn-out pieces with their true outline
function grabSlot() {
  for (const s of slots)
    if (!s.used) {
      s.used = true;
      fill(s.s, 0, 0, 63, 63, 255, 255);
      return s;
    }
  return null;
}
function chunkFrom(p, side, slot, tx0, ty0, x0, y0, x1, y1) {
  // slot texel (0,0) = panel texel (tx0,ty0); bbox in panel texels inclusive
  const k = p.skin[side],
    sg = side ? -1 : 1,
    u0 = x0 / TX,
    v0 = y0 / TX,
    u1 = (x1 + 1) / TX,
    v1 = (y1 + 1) / TX,
    w = sg * (p.hw - k.thick / 2);
  pt(p, (u0 + u1) / 2, (v0 + v1) / 2, w, a_);
  const m = {
    s: slot.s,
    ch: 0,
    layer: k.layer,
    core: k.core,
    back: k.back,
    thick: k.thick,
    uvx: (p.O[0] * p.U[0] + p.O[1] * p.U[1] + p.O[2] * p.U[2] + u0) / 2,
    uvy: ((p.wall ? p.O[1] - p.baseY : p.O[0] * p.V[0] + p.O[1] * p.V[1] + p.O[2] * p.V[2]) + v0) / 2,
    eao: null,
    du: (x0 - tx0) / TX,
    dv: (y0 - ty0) / TX,
    surf: k.surface,
  };
  atlas.touch(slot.s, 0, 0, 63, 63);
  return fx.bodies.chunk(slot, a_.x, a_.y, a_.z, (u1 - u0) / 2, (v1 - v0) / 2, p.U, p.V, p.N, sg, m, G.q.tier === 'low' ? 9 : 16);
}
const snap = new Uint8Array(140 * 140);
// carve with `cut` (a function that stamps), then turn what came off into voronoi pieces of real wall flying along (dx,dy,dz)
function carveTear(p, side, cut, u0, v0, u1, v1, pieces, dx, dy, dz, cu, cv, spd) {
  const x0 = Math.max(0, Math.floor(u0 * TX)),
    y0 = Math.max(0, Math.floor(v0 * TX)),
    x1 = Math.min(p.cols - 1, Math.ceil(u1 * TX), x0 + 139),
    y1 = Math.min(p.rows - 1, Math.ceil(v1 * TX), y0 + 139),
    w = x1 - x0 + 1,
    h = y1 - y0 + 1,
    D = atlas.data;
  activate(p);
  if (w < 1 || h < 1) {
    return cut();
  }
  for (let y = 0, k = 0; y < h; y++) for (let x = 0, i = p.s.off + ((y + y0) * ATLAS_W + x0) * 2 + side; x < w; x++, k++, i += 2) snap[k] = D[i];
  setGrain(p, side);
  const rem = cut();
  grain(0);
  if (rem < 30 || pieces < 1) return rem;
  const step = clamp(Math.sqrt(rem / pieces / 1.5), 6, 30),
    sd = [],
    nx = Math.max(1, Math.round(w / step)),
    ny = Math.max(1, Math.round(h / step));
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++)
      sd.push({
        x: x0 + ((i + 0.5 + rs() * 0.38) * w) / nx,
        y: y0 + ((j + 0.5 + rs() * 0.38) * h) / ny,
        n: 0,
        a: 1e9,
        b: 1e9,
        c: -1,
        d: -1,
        s: null,
      });
  sd.sort(() => rnd() - 0.5);
  let free = pieces;
  for (const s of sd) {
    if (free-- <= 0) break;
    s.s = grabSlot();
    if (!s.s) break;
    s.tx = Math.round(s.x) - 32;
    s.ty = Math.round(s.y) - 32;
  }
  for (let y = 0, k = 0; y < h; y++)
    for (let x = 0, i = p.s.off + ((y + y0) * ATLAS_W + x0) * 2 + side; x < w; x++, k++, i += 2) {
      if (snap[k] >= 128 || D[i] < 128) continue;
      const X = x + x0,
        Y = y + y0;
      let bs = null,
        bd = 1e9;
      for (const s of sd) {
        const ex = X - s.x,
          ey = Y - s.y,
          d = ex * ex + ey * ey;
        if (d < bd) {
          bd = d;
          bs = s;
        }
      }
      if (!bs.s) continue;
      const lx2 = X - bs.tx,
        ly2 = Y - bs.ty;
      if (lx2 < 1 || ly2 < 1 || lx2 > 62 || ly2 > 62) continue;
      D[bs.s.s.off + (ly2 * ATLAS_W + lx2) * 2] = snap[k] >> 1;
      bs.n++;
      if (X < bs.a) bs.a = X;
      if (X > bs.c) bs.c = X;
      if (Y < bs.b) bs.b = Y;
      if (Y > bs.d) bs.d = Y;
    }
  for (const s of sd) {
    if (!s.s) continue;
    if (s.n < 12) {
      s.s.used = false;
      continue;
    }
    const b = chunkFrom(p, side, s.s, s.tx, s.ty, s.a, s.b, s.c, s.d);
    if (!b) continue;
    const ou = s.x / TX - cu,
      ov = s.y / TX - cv,
      k = spd * (0.55 + rnd() * 0.7);
    b.vx = dx * k + (p.U[0] * ou + p.V[0] * ov) * 2.2 + rs() * 0.7;
    b.vy = dy * k + (p.U[1] * ou + p.V[1] * ov) * 2.2 + rnd() * 1.4;
    b.vz = dz * k + (p.U[2] * ou + p.V[2] * ov) * 2.2 + rs() * 0.7;
    b.wx = rs() * 6;
    b.wy = rs() * 6;
    b.wz = rs() * 6;
  }
  return rem;
}
let islandN = 0;
function onIsland(p, side, c) {
  // a piece that lost its last connection
  structure.touched();
  if (++islandN > (G.q.tier === 'low' ? 10 : 18) && c.n < 60) {
    changedAt(p, c.x0 / 16, c.y0 / 16, (c.x1 + 1) / 16, (c.y1 + 1) / 16, false);
    return;
  }
  const gw = c.gw,
    w = c.x1 - c.x0 + 1,
    h = c.y1 - c.y0 + 1,
    D = atlas.data;
  pt(p, (c.x0 + c.x1 + 1) / 32, (c.y0 + c.y1 + 1) / 32, side ? -p.hw : p.hw, c_);
  const cx = c_.x,
    cy = c_.y,
    cz = c_.z;
  const k = p.skin[side];
  if (c.n > 40) frameDirty = true;
  changedAt(p, c.x0 / 16, c.y0 / 16, (c.x1 + 1) / 16, (c.y1 + 1) / 16, c.n > 60);
  const slot = c.n >= 6 && w <= 31 && h <= 31 ? grabSlot() : null;
  if (slot) {
    const tx = c.x0 * 2 - 1,
      ty = c.y0 * 2 - 1;
    for (let i = 0; i < c.n; i++) {
      const q = c.cells[i],
        x = (q % gw) * 2,
        y = ((q / gw) | 0) * 2;
      for (let b = 0; b < 2; b++)
        for (let a = 0; a < 2; a++)
          D[slot.s.off + ((y + b - ty) * ATLAS_W + x + a - tx) * 2] = D[p.s.off + ((y + b) * ATLAS_W + x + a) * 2 + side] >> 1;
    }
    const b = chunkFrom(p, side, slot, tx, ty, c.x0 * 2, c.y0 * 2, c.x1 * 2 + 1, c.y1 * 2 + 1);
    if (b) {
      const s = (side ? -1 : 1) * (p.wall ? 0.5 + rnd() * 0.6 : 0),
        up = p.wall ? 0.4 : -0.6;
      b.vx = p.N[0] * s + rs() * 0.15;
      b.vy = up * rnd() + p.N[1] * s;
      b.vz = p.N[2] * s + rs() * 0.15;
      b.wx = p.U[0] * (side ? -1 : 1) * (0.8 + rnd()) + rs() * 0.5;
      b.wy = rs() * 0.4;
      b.wz = p.U[2] * (side ? -1 : 1) * (0.8 + rnd()) + rs() * 0.5;
    }
  } else {
    const m = Math.min(6, 1 + (c.n >> 3));
    for (let i = 0; i < m; i++)
      fx.bodies.small(cx + (rs() * w) / 40, cy + (rs() * h) / 40, cz + (rs() * w) / 40, rs() * 0.6, 0.3, rs() * 0.6, 0.05, k.core, 1, 6, k.surface);
  }
  c_.set(cx, cy, cz);
  vec(p.N, n_).multiplyScalar(side ? -1 : 1);
  fx.dust(c_, n_, Math.min(5, 1 + c.n / 40), k.kind === 'brick' ? [0.74, 0.44, 0.3] : [0.9, 0.86, 0.8], 0.25, 0.8, 1);
  if (c.n > 60) G.shadow.dirty = true;
}
function onTimber(p, l, a0, a1) {
  const m = (a0 + a1) / 2,
    u = l.ax ? m : l.c,
    v = l.ax ? l.c : m,
    L = (a1 - a0) / 2;
  pt(p, u, v, p.fw, a_);
  const b = fx.bodies.box(a_.x, a_.y, a_.z, l.ax ? L : l.half, l.ax ? l.half : L, p.fh, [...p.U, ...p.V, ...p.N], 0, layerOf('stud'), null, 18);
  b.vx = rs() * 0.5;
  b.vz = rs() * 0.5;
  b.wx = rs() * 1.4;
  b.wz = rs() * 1.4;
  frameDirty = true;
  changedAt(p, u - 0.1, v - 0.1, u + 0.1, v + 0.1, true);
}
function breakSeg(p, l, k, dir, force = 1) {
  if (l.hp[k] <= 0) return;
  l.hp[k] = 0;
  l.alive--;
  frameDirty = true;
  activate(p);
  const m = l.a0 + (k + 0.5) * l.seg,
    u = l.ax ? m : l.c,
    v = l.ax ? l.c : m;
  pt(p, u, v, p.fw, a_);
  const x = a_.x,
    y = a_.y,
    z = a_.z,
    A = l.ax ? p.U : p.V;
  for (const s of [-1, 1]) {
    const L = l.seg * (0.16 + rnd() * 0.12),
      b = fx.bodies.box(
        x + A[0] * s * l.seg * 0.25,
        y + A[1] * s * l.seg * 0.25,
        z + A[2] * s * l.seg * 0.25,
        l.ax ? L : l.half,
        l.ax ? l.half : L,
        p.fh * 0.95,
        [...p.U, ...p.V, ...p.N],
        0,
        layerOf('stud'),
        null,
        12,
      );
    b.jit = 0.12;
    b.vx = (dir ? dir.x * 2.4 : 0) * force + rs() * 0.8;
    b.vy = (dir ? dir.y * 2 : 0) * force + rnd();
    b.vz = (dir ? dir.z * 2.4 : 0) * force + rs() * 0.8;
    b.wx = rs() * 7;
    b.wy = rs() * 7;
    b.wz = rs() * 7;
  }
  countCuts(p);
  enqueue(p);
  changedAt(p, u - 0.2, v - 0.2, u + 0.2, v + 0.2, true);
}
function killTimber(p, test, dir, force, dmg = 9) {
  let n = 0;
  for (const l of p.lines) {
    if (!l.alive) continue;
    for (let k = 0; k < l.n; k++) {
      if (l.hp[k] <= 0) continue;
      const m = l.a0 + (k + 0.5) * l.seg,
        u = l.ax ? m : l.c,
        v = l.ax ? l.c : m,
        q = test(u, v, l.seg / 2, l.ax);
      if (q <= 0) continue;
      l.hp[k] -= dmg * q;
      if (l.hp[k] <= 0) {
        l.hp[k] = 1;
        if (n++ < (G.q.tier === 'low' ? 6 : 14)) breakSeg(p, l, k, dir, force);
        else {
          l.hp[k] = 0;
          l.alive--;
          frameDirty = true;
        }
      }
    }
  }
  if (n) {
    countCuts(p);
    enqueue(p);
  }
  return n;
}
// ------------------------------------------------------------ parts (furniture, trim)
const KDIR = new V();
let quietProps = null;
function partMatter(k) {
  const d = S.def[k];
  let r = null,
    l = S.layer[k];
  if (d.uv) {
    const u = Array.isArray(d.uv) ? d.uv[0] : d.uv;
    if (u.rect) {
      r = [u.rect[0], u.rect[1], u.rect[2] - u.rect[0], u.rect[3] - u.rect[1]];
      if (u.layer) l = layerOf(u.layer);
    }
  }
  mr.l = l;
  mr.r = r;
  return mr;
}
const mr = { l: 0, r: null };
function removePart(k, force) {
  if (!S.alive[k]) return false;
  void force;
  S.alive[k] = 0;
  const p = S.props[S.prop[k]];
  p.alive--;
  partMesh.dirty = true;
  if (S.lod[k] > 0.1) {
    partMesh.sdirty = true;
    if (S.lod[k] > 0.3) G.shadow.dirty = true;
  }
  fx.killPart(k);
  if (S.h[k * 3 + 1] > 0.8) structure.touched();
  const c = k * 3,
    r = S.lod[k] / 2;
  if (S.lod[k] > 0.25) changed(S.c[c] - r, S.c[c + 1] - r, S.c[c + 2] - r, S.c[c] + r, S.c[c + 1] + r, S.c[c + 2] + r, (S.flags[k] & 1) === 1);
  return true;
}
function tellBroken(k) {
  const p = S.props[S.prop[k]],
    d = S.def[k];
  if (d.lamp == null && quietProps) {
    if (quietProps.has(p.i)) return;
    quietProps.add(p.i);
  }
  if (p.def.gen && d.lamp == null) return;
  const c = k * 3;
  G.emit('propBroken', {
    id: p.id,
    type: p.type,
    part: S.pi[k],
    lamp: d.lamp ?? null,
    surface: S.surf[k],
    point: new V(S.c[c], S.c[c + 1], S.c[c + 2]),
  });
}
function orphans(k) {
  const a = S.kids[k];
  if (a) for (const i of a) if (S.alive[i]) dropPart(i);
  const b = S.needBy[k];
  if (b)
    for (const i of b)
      if (S.alive[i]) {
        let n = 0;
        for (const q of S.needs[i]) if (S.alive[q]) n++;
        if (n < S.min[i]) dropPart(i);
      }
}
function dropPart(k) {
  // loses support: falls whole
  if (S.flags[k] & FLAG.PERM || !removePart(k)) return;
  const c = k * 3,
    h = S.h,
    sz = S.lod[k];
  const m = partMatter(k);
  if (sz < 0.09) fx.bodies.small(S.c[c], S.c[c + 1], S.c[c + 2], rs() * 0.3, 0, rs() * 0.3, sz, m.l, 1, 8, S.surf[k]).rect = m.r;
  else {
    const b = fx.bodies.box(S.c[c], S.c[c + 1], S.c[c + 2], h[c], h[c + 1], h[c + 2], S.B, k * 9, m.l, m.r, 26, S.surf[k]);
    b.wx = rs() * 0.9;
    b.wz = rs() * 0.9;
    b.vx = rs() * 0.25;
    b.vz = rs() * 0.25;
  }
  const sf = S.surf[k];
  if (sf === 'electronics' || S.def[k].lamp != null) {
    a_.set(S.c[c], S.c[c + 1], S.c[c + 2]);
    fx.burst('electronics', a_, UPV, { scale: 0.6 });
  }
  tellBroken(k);
  orphans(k);
}
function breakPart(k, dir, force = 2) {
  // destroyed: splits into fragments of itself
  if (S.flags[k] & FLAG.PERM || !removePart(k)) return;
  const c = k * 3,
    b9 = k * 9,
    h = [S.h[c], S.h[c + 1], S.h[c + 2]],
    x = S.c[c],
    y = S.c[c + 1],
    z = S.c[c + 2],
    sf = S.surf[k],
    B = S.B,
    m = partMatter(k),
    ml = m.l,
    mrr = m.r,
    big = Math.max(...h);
  a_.set(x, y, z);
  n_.copy(dir || UPV).negate();
  if (n_.y < 0.1) n_.y = 0.35;
  n_.normalize();
  fx.burst(sf, a_, n_, { scale: clamp(0.7 + big * 1.4, 0.7, 2.2) });
  if (sf === 'glass') {
    for (let i = 0; i < 5; i++) fx.bodies.small(x, y, z, rs() * 1.5, rnd() * 2, rs() * 1.5, 0.05, layerOf('glass'), 1.2, 5, 'glass', 0.12);
  } else {
    const ax = h[0] >= h[1] && h[0] >= h[2] ? 0 : h[1] >= h[2] ? 1 : 2,
      n = big < 0.05 ? 1 : clamp(Math.round(big / 0.16) + 1, 2, G.q.tier === 'low' ? 3 : 5),
      second = [0, 1, 2].filter(i => i !== ax).sort((p, q) => h[q] - h[p])[0],
      two = h[second] > 0.17 ? 2 : 1;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < two; j++) {
        const e = h.slice(),
          l = [0, 0, 0];
        e[ax] /= n;
        l[ax] = ((i + 0.5) / n) * 2 * h[ax] - h[ax];
        e[second] /= two;
        if (two > 1) l[second] = (j - 0.5) * h[second];
        const px = x + B[b9] * l[0] + B[b9 + 3] * l[1] + B[b9 + 6] * l[2],
          py = y + B[b9 + 1] * l[0] + B[b9 + 4] * l[1] + B[b9 + 7] * l[2],
          pz = z + B[b9 + 2] * l[0] + B[b9 + 5] * l[1] + B[b9 + 8] * l[2];
        const o = fx.bodies.box(px, py, pz, e[0] * 0.96, e[1] * 0.96, e[2] * 0.96, B, b9, ml, mrr, 15, sf);
        o.jit = big > 0.05 ? 0.16 : 0;
        const s = force * (0.5 + rnd() * 0.7);
        o.vx = (dir ? dir.x : rs() * 0.4) * s + rs() * 0.9;
        o.vy = (dir ? dir.y : 0) * s + rnd() * 1.5;
        o.vz = (dir ? dir.z : rs() * 0.4) * s + rs() * 0.9;
        o.wx = rs() * 8;
        o.wy = rs() * 8;
        o.wz = rs() * 8;
      }
  }
  tellBroken(k);
  orphans(k);
}
const WET = /toilet|sink|bath|shower|radiator|washer|dishwasher|boiler|tank|tap|vanity|pipes|hydrant/,
  leak = new Map();
function leakFrom(k, x, y, z, nx, ny, nz) {
  const pr = S.props[S.prop[k]],
    t = pr.type;
  if (WET.test(t) && !(leak.get(pr.i) > G.time)) {
    leak.set(pr.i, G.time + 5);
    fx.jet(x, y, z, nx, ny, nz, t === 'boiler' || t === 'radiator' ? 'steam' : 'water', 5);
  } else if (S.surf[k] === 'electronics' && !(leak.get(pr.i) > G.time)) {
    leak.set(pr.i, G.time + 4);
    fx.jet(x, y, z, nx, ny, nz, 'zap', 4);
  }
}
function hurtPart(k, dmg, dir, force) {
  if (S.flags[k] & FLAG.PERM || !S.alive[k]) return false;
  S.hp[k] -= dmg;
  if (S.hp[k] <= 0) {
    breakPart(k, dir, force);
    return true;
  }
  return false;
}
// what every free-standing part hangs on
function buildAnchors() {
  for (const p of W.P) p.parts = [];
  const link = (k, p, side, pts) => {
    if (!pts.length) return;
    S.anch[k] = { p, side, pts, n: pts.length / 2 };
    p.parts.push(k);
  };
  const wallPts = (p, u, v, su, sv, m = 0.06) => {
    const out = [];
    for (let i = 0; i <= 4; i++)
      for (let j = 0; j <= 4; j++) {
        const a = u - su / 2 - m + ((su + 2 * m) * i) / 4,
          b = v - sv / 2 - m + ((sv + 2 * m) * j) / 4;
        if (a > 0.01 && b > 0.01 && a < p.w - 0.01 && b < p.h - 0.01 && skinSolid(p, 0, a, b)) out.push(a, b);
      }
    return out;
  };
  for (let k = 0; k < S.n; k++) {
    S.anch[k] = null;
    if (S.parent[k] >= 0 || S.needs[k] || S.flags[k] & FLAG.PERM) continue;
    const d = S.def[k],
      c = k * 3,
      x = S.c[c],
      y = S.c[c + 1],
      z = S.c[c + 2];
    if (d.hold) {
      const p = W.P[d.hold[0]];
      if (!p.perm) {
        let P = wallPts(p, d.hold[1], d.hold[2], d.hold[3], d.hold[4]);
        if (P.length < 4) {
          const o = p.openings.find(o => d.hold[1] >= o.u0 && d.hold[1] <= o.u1 && d.hold[2] >= o.v0 && d.hold[2] <= o.v1);
          if (o) P = wallPts(p, (o.u0 + o.u1) / 2, (o.v0 + o.v1) / 2, o.w, o.h, 0.07);
        }
        link(k, p, -1, P);
      }
      continue;
    }
    if (d.holdAny) {
      const p = d.holdAny.find(p => p && !p.perm);
      if (p) {
        const u = clamp((x - p.O[0]) * p.U[0] + (z - p.O[2]) * p.U[2], 0.12, p.w - 0.12),
          v = y - p.O[1];
        link(k, p, -1, wallPts(p, u, v, 0.12, d.s[1] * 0.8, 0));
      }
      continue;
    }
    const ey = Math.abs(S.B[k * 9 + 1]) * S.h[c] + Math.abs(S.B[k * 9 + 4]) * S.h[c + 1] + Math.abs(S.B[k * 9 + 7]) * S.h[c + 2],
      e = [0, 3, 6].map(q => Math.abs(S.B[k * 9 + q]) * S.h[c + q / 3]),
      ex = e[0] + e[1] + e[2],
      ez = [2, 5, 8].map((q, i) => Math.abs(S.B[k * 9 + q]) * S.h[c + i]).reduce((a, b) => a + b, 0);
    let done = false;
    {
      let on = -1;
      for (let j = 0; j < S.n && on < 0; j++) {
        if (S.prop[j] === S.prop[k] || S.flags[j] & 12 || S.h[j * 3 + 1] < 0.03) continue;
        const q = j * 3,
          top = S.c[q + 1] + S.h[q + 1];
        if (
          Math.abs(top - (y - ey)) < 0.035 &&
          Math.abs(x - S.c[q]) < Math.max(S.h[q], S.h[q + 2]) &&
          Math.abs(z - S.c[q + 2]) < Math.max(S.h[q], S.h[q + 2]) &&
          Math.hypot(x - S.c[q], z - S.c[q + 2]) < Math.hypot(S.h[q], S.h[q + 2])
        )
          on = j;
      }
      if (on >= 0) {
        (S.kids[on] ||= []).push(k);
        continue;
      }
    } // stands on other furniture
    for (const [tf, tw, tc] of [
      [0.07, 0.05, 0.08],
      [0.17, 0.17, 0.2],
      [0.4, 0.34, 0.4],
    ]) {
      if (done || S.anch[k]) break;
      const flat = W.P.find(
        p =>
          p.flat &&
          !p.perm &&
          Math.abs(p.O[1] + p.hw - (y - ey)) < tf &&
          x > p.min[0] - 0.02 &&
          x < p.max[0] + 0.02 &&
          z > p.min[2] - 0.02 &&
          z < p.max[2] + 0.02,
      );
      if (flat && ey < 0.03 && ex * ez > 0.1) {
        const pts = [];
        for (let i = -2; i <= 2; i++)
          for (let j = -2; j <= 2; j++) {
            const c1 = S.B[k * 9],
              s1 = S.B[k * 9 + 2],
              lx2 = i * 0.45 * S.h[c],
              lz2 = j * 0.45 * S.h[c + 2],
              wx = x + c1 * lx2 + S.B[k * 9 + 6] * lz2,
              wz = z + s1 * lx2 + S.B[k * 9 + 8] * lz2;
            for (const q of W.P)
              if (q.flat && !q.perm && Math.abs(q.O[1] + q.hw - (y - ey)) < 0.07) {
                const u = (wx - q.O[0]) * q.U[0] + (wz - q.O[2]) * q.U[2],
                  v = (wx - q.O[0]) * q.V[0] + (wz - q.O[2]) * q.V[2];
                if (u > 0 && v > 0 && u < q.w && v < q.h) {
                  pts.push(q, u, v);
                  break;
                }
              }
          }
        if (pts.length) {
          const T = { rug: true, pts, n: pts.length / 3 };
          S.anch[k] = T;
          for (const q of new Set(pts.filter((_, i) => i % 3 === 0))) q.parts.push(k);
        }
        done = true;
      } else if (flat) {
        const pts = [];
        for (const [i, j] of [
          [0, 0],
          [0.8, 0.8],
          [-0.8, 0.8],
          [0.8, -0.8],
          [-0.8, -0.8],
        ]) {
          const u = (x + ex * i - flat.O[0]) * flat.U[0] + (z + ez * j - flat.O[2]) * flat.U[2],
            v = (x + ex * i - flat.O[0]) * flat.V[0] + (z + ez * j - flat.O[2]) * flat.V[2];
          if (u > -0.03 && v > -0.03 && u < flat.w + 0.03 && v < flat.h + 0.03)
            pts.push(clamp(u, 0.02, flat.w - 0.02), clamp(v, 0.02, flat.h - 0.02));
        }
        link(k, flat, flat.upSide, pts);
        done = true;
      }
      if (done || isGround(x, z, y - ey, tf)) break;
      const wall = W.P.find(
        p =>
          p.wall &&
          !p.perm &&
          y > p.min[1] &&
          y < p.max[1] &&
          (() => {
            const w = (x - p.O[0]) * p.N[0] + (z - p.O[2]) * p.N[2],
              u = (x - p.O[0]) * p.U[0] + (z - p.O[2]) * p.U[2],
              reach = Math.abs(p.N[0]) * ex + Math.abs(p.N[2]) * ez;
            return u > -0.02 && u < p.w + 0.02 && Math.abs(w) < p.hw + reach + tw;
          })(),
      );
      if (wall) {
        const p = wall,
          w = (x - p.O[0]) * p.N[0] + (z - p.O[2]) * p.N[2],
          u = (x - p.O[0]) * p.U[0] + (z - p.O[2]) * p.U[2];
        link(
          k,
          p,
          w > 0 ? 0 : 1,
          wallPts(p, u, y - p.O[1], Math.min(1.2, 2 * (Math.abs(p.U[0]) * ex + Math.abs(p.U[2]) * ez)), Math.min(1.2, ey * 2), 0),
        );
        if (S.anch[k]) break;
      }
      const ceil = W.P.find(
        p =>
          p.flat &&
          !p.perm &&
          Math.abs(p.O[1] - p.hw - (y + ey)) < tc &&
          x > p.min[0] - 0.02 &&
          x < p.max[0] + 0.02 &&
          z > p.min[2] - 0.02 &&
          z < p.max[2] + 0.02,
      );
      if (ceil) {
        const p = ceil,
          u = (x - p.O[0]) * p.U[0] + (z - p.O[2]) * p.U[2],
          v = (x - p.O[0]) * p.V[0] + (z - p.O[2]) * p.V[2];
        link(k, p, 1 - p.upSide, wallPts(p, u, v, 0.1, 0.1, 0.02));
      }
    }
  }
}
const isEarthAt = a => Math.abs(a.y + 0.08) < 0.12 && isEarth(a.x, a.z);
const isGround = (x, z, y, t = 0.08) => {
  const f = floorAt(x, z, y + 0.1);
  return Math.abs(y - f) < t + 0.01 && (floorInfo.item < 0 || floorInfo.item >= W.NP || W.P[floorInfo.item].perm);
};
function checkHang(p) {
  for (const k of p.parts) {
    if (!S.alive[k]) continue;
    const a = S.anch[k];
    let n = 0;
    if (a.rug) {
      for (let i = 0; i < a.pts.length; i += 3) if (skinSolid(a.pts[i], a.pts[i].upSide, a.pts[i + 1], a.pts[i + 2])) n++;
      if (n < a.n * 0.85) breakPart(k, null, 0.4);
      continue;
    }
    for (let i = 0; i < a.pts.length; i += 2) {
      const u = a.pts[i],
        v = a.pts[i + 1];
      if (a.side < 0 ? skinSolid(p, 0, u, v) || skinSolid(p, 1, u, v) : skinSolid(p, a.side, u, v)) n++;
    }
    if (n < a.n * 0.34) dropPart(k);
  }
}
// ------------------------------------------------------------ glass, barricades, steel
const glassG = { hits: 0 };
void glassG;
function shatter(o, dir, pu, pv) {
  const g = o.glass;
  if (!g || !g.on || g.broken) return;
  g.broken = true;
  const s = g.s,
    D = atlas.data,
    c = s.cols,
    r = s.rows,
    T = [0, 1, 2, 3].map(() => {
      const a = new Float32Array(256);
      let i = 0;
      while (i < 256) {
        const w = 4 + ((rnd() * 9) | 0),
          h = rnd() < 0.45 ? 0 : 1 + rnd() * rnd() * 9,
          pk = rnd();
        for (let k = 0; k < w && i + k < 256; k++) {
          const f = k / w;
          a[i + k] = h * (f < pk ? f / pk : (1 - f) / (1 - pk + 1e-3));
        }
        i += w;
      }
      return a;
    });
  for (let y = 0; y < r; y++)
    for (let x = 0; x < c; x++) {
      const q = (v, e) => v > 0 && e < v + 2.6,
        keep = q(T[0][y], x) || q(T[1][y], c - 1 - x) || q(T[2][x], y) || q(T[3][x], r - 1 - y);
      D[s.off + (y * ATLAS_W + x) * 2] = keep ? 78 : 255;
    }
  atlas.touch(s, 0, 0, c - 1, r - 1);
  const p = o.p,
    m = clamp(Math.round(o.w * o.h * 7), 4, G.q.tier === 'low' ? 8 : 16),
    lay = layerOf('glass');
  for (let i = 0; i < m; i++) {
    pt(p, o.u0 + rnd() * o.w, o.v0 + rnd() * o.h, 0, a_);
    const f = dir ? 1.2 + rnd() * 2 : 0.4,
      b = fx.bodies.small(
        a_.x,
        a_.y,
        a_.z,
        (dir ? dir.x : 0) * f + rs() * 0.8,
        rnd() * 0.8,
        (dir ? dir.z : 0) * f + rs() * 0.8,
        0.05 + rnd() * 0.08,
        lay,
        1.5,
        7,
        'glass',
        0.1,
      );
    b.jit = 0.9;
  }
  for (let i = 0; i < 4; i++) {
    pt(p, o.u0 + rnd() * o.w, o.v0 + rnd() * o.h, 0, a_);
    fx.burst('glass', a_, dir || vec(p.N, n_), { scale: 1.1 });
  }
  pt(p, pu ?? (o.u0 + o.u1) / 2, pv ?? (o.v0 + o.v1) / 2, 0, a_);
  G.emit('impact', { point: a_.clone(), normal: vec(p.N, new V()), surface: 'glass', energy: 1.6, dir, shatter: true });
  changedAt(p, o.u0, o.v0, o.u1, o.v1, false);
}
// What structure.js needs from in here
const solidBlock = p => {
  for (let y = 0; y < p.gh; y++)
    for (let x = 0; x < p.gw; x++) {
      const u = (x + 0.5) / 8,
        v = (y + 0.5) / 8;
      p.block[y * p.gw + x] = p.openings.some(o => u > o.u0 && u < o.u1 && v > o.v0 && v < o.v1) ? 0 : 3;
    }
};
// a part of the house that has lost its hold and is not to weigh on the splinters: what is large lies among the rubble
function ruin(k) {
  if (!S.alive[k]) return;
  const c = k * 3,
    big = Math.max(S.h[c], S.h[c + 1], S.h[c + 2]);
  if (big < 0.12) {
    removePart(k);
    orphans(k);
    return;
  }
  const x = S.c[c],
    y = S.c[c + 1],
    z = S.c[c + 2],
    m = partMatter(k);
  if (!removePart(k)) return;
  bq.setFromRotationMatrix(bm.makeBasis(a_.fromArray(S.B, k * 9), b_.fromArray(S.B, k * 9 + 3), c_.fromArray(S.B, k * 9 + 6)));
  rubble.slab(x, y, z, S.h[c], S.h[c + 1], S.h[c + 2], bq, m.l, { surf: S.surf[k], jit: 0, cut: 0, vx: rs() * 0.4, vz: rs() * 0.4, wx: rs(), wz: rs(), wait: rnd() * 0.15 });
  tellBroken(k);
  orphans(k);
}
const bq = new THREE.Quaternion(),
  bm = new THREE.Matrix4();
const kit = {
  layer: layerOf,
  alive: k => S.alive[k] === 1,
  S,
  ruin,
  isGround,
  waiting: () => queue.length > 0 || jobs.length > 0,
  columns() {
    const L = [];
    for (const p of S.props) {
      if (p.type !== 'column' && p.type !== 'post') continue;
      let best = -1,
        h = 0.8,
        top = -1e9;
      for (let k = p.first; k < p.first + p.count; k++) {
        if (S.h[k * 3 + 1] > h) {
          h = S.h[k * 3 + 1];
          best = k;
        }
        top = Math.max(top, S.c[k * 3 + 1] + S.h[k * 3 + 1]);
      }
      if (best >= 0) L.push({ k: best, x: S.c[best * 3], z: S.c[best * 3 + 2], top });
    }
    return L;
  },
  // all of it is gone
  wipe(p) {
    activate(p);
    p.gone = true;
    p.block.fill(0);
    p.version++;
    if (!p.perm) {
      fill(p.s, 0, 0, p.cols - 1, p.rows - 1, 255, 255);
      for (const l of p.lines) {
        l.hp.fill(0);
        l.alive = 0;
      }
    }
    const i = steels.indexOf(p);
    if (i >= 0) {
      for (const q of p.steel.quads) dyn.release(q);
      p.steel.slot.used = false;
      p.steel.s.cols = p.steel.slot.cw;
      p.steel.s.rows = p.steel.slot.ch;
      p.steel = null;
      steels.splice(i, 1);
    }
    for (const o of p.openings) {
      if (o.glass?.on) {
        if (!o.glass.broken) shatter(o, null);
        o.glass.bars = false;
        fill(o.glass.s, 0, 0, o.glass.s.cols - 1, o.glass.s.rows - 1, 255, 255);
      }
      if (o.barr?.on) clearBarr(o);
    }
    for (const k of p.parts) if (S.alive[k]) ruin(k);
    idxDirty = castDirty = frameDirty = true;
    G.shadow.dirty = true;
    changedAt(p, 0, 0, p.w, p.h, true);
  },
  // cells x0..x1, y0..y1 have lost pieces
  trimmed(p, x0, y0, x1, y1) {
    const a = x0 * 4,
      b = y0 * 4,
      c = Math.min(p.cols - 1, x1 * 4 + 3),
      d = Math.min(p.rows - 1, y1 * 4 + 3);
    atlas.touch(p.s, a, b, c, d);
    cells(p, a, b, c, d);
    countCuts(p);
    frameDirty = true;
    G.shadow.dirty = true;
    changedAt(p, x0 / 8, y0 / 8, (x1 + 1) / 8, (y1 + 1) / 8, true);
    if (p.openings.length) paneRim(p);
    if (p.parts.length) jobs.push(() => checkHang(p));
  },
};
// The teeth of a broken pane sit in the frame. Where the wall beside them is gone they fall out
function paneRim(p) {
  for (const o of p.openings) {
    const g = o.glass;
    if (!g?.on || (g.broken && !g.bars && !g.rim)) continue;
    const s = g.s,
      n = 14,
      bad = [];
    for (let e = 0; e < 4; e++) {
      const side = e < 2,
        L = side ? o.h : o.w,
        m = Math.max(2, Math.round(L / 0.2));
      for (let i = 0; i < m; i++) {
        const f = ((i + 0.5) / m) * L,
          u = side ? (e ? o.u1 + 0.06 : o.u0 - 0.06) : o.u0 + f,
          v = side ? o.v0 + f : e === 3 ? o.v1 + 0.06 : o.v0 - 0.06;
        if (u < 0.01 || v < 0.01 || u > p.w - 0.01 || v > p.h - 0.01) {
          if (!p.gone) continue;
        } else if (skinSolid(p, 0, u, v) || skinSolid(p, 1, u, v)) continue;
        bad.push([e, i, m]);
      }
    }
    if (!bad.length) continue;
    if (!g.broken) {
      if (bad.length < 4) continue;
      shatter(o, null);
    }
    for (const [e, i, m] of bad) {
      const side = e < 2,
        N = side ? s.rows : s.cols,
        a = Math.floor((i * N) / m),
        b = Math.ceil(((i + 1) * N) / m);
      if (side) fill(s, e ? s.cols - n : 0, a, e ? s.cols - 1 : n - 1, b, 255, 255);
      else fill(s, a, e === 3 ? s.rows - n : 0, b, e === 3 ? s.rows - 1 : n - 1, 255, 255);
    }
  }
}
const boardH = 0.22;
function placeBarricade(o, side, now) {
  if (o.barr.on && o.barr.left > 2) return false;
  const b = o.barr,
    p = o.p,
    sg = side ? -1 : 1;
  b.w = sg * (p.hw - 0.03);
  b.side = side;
  b.on = true;
  b.N = Math.max(3, Math.round(o.h / boardH));
  b.hp = Array.from({ length: b.N }, () => 100);
  b.shown = 0;
  b.t = 0;
  b.left = b.N;
  fill(b.s, 0, 0, b.s.cols - 1, b.s.rows - 1, 255, 255);
  if (b.quad < 0) b.quad = dyn.alloc();
  if (b.quad < 0) return false;
  const l = layerOf('boards');
  writeQuad(
    dyn,
    b.quad,
    p.O,
    p.U,
    p.V,
    p.N,
    b.w + sg * 0.018,
    sg,
    o.u0,
    o.v0,
    o.u1,
    o.v1,
    { s: b.s, ch: 0, layer: l, core: layerOf('stud'), back: l, thick: 0.036, uvx: rnd() > 0.5 ? 0.5 : 0, uvy: 0, eao: null, du: -o.u0, dv: -o.v0 },
    0,
    0,
  );
  if (now) {
    b.shown = b.N;
    for (let i = 0; i < b.N; i++) showBoard(o, i, 0);
  } else build.push(o);
  fx.beams.setOn(o.id, false);
  G.shadow.dirty = true;
  if (now) {
    // one small box each instead of one round the whole house
    pt(p, o.u0, o.v0, -p.hw, a_);
    pt(p, o.u1, o.v1, p.hw, b_);
    G.emit('worldChanged', { min: a_.clone().min(b_).toArray(), max: a_.clone().max(b_).toArray(), big: true, seal: true });
  } else changedAt(p, o.u0, o.v0, o.u1, o.v1, true);
  return true;
}
const build = [];
function showBoard(o, i, a) {
  const b = o.barr,
    r = b.s.rows,
    y0 = Math.round((i * r) / b.N),
    y1 = Math.round(((i + 1) * r) / b.N) - 1,
    x0 = rnd() < 0.3 ? 1 : 0,
    x1 = b.s.cols - 1 - (rnd() < 0.3 ? 1 : 0);
  fill(b.s, x0, y0, x1, y1 - (rnd() < 0.6 ? 1 : 0), a, a);
}
function breakBoard(o, i, dir, force = 2) {
  const b = o.barr;
  if (!b.on || b.hp[i] <= 0) return;
  b.hp[i] = 0;
  b.left--;
  const r = b.s.rows,
    y0 = Math.round((i * r) / b.N),
    y1 = Math.round(((i + 1) * r) / b.N) - 1,
    p = o.p;
  fill(b.s, 0, y0, b.s.cols - 1, y1, 255, 255);
  const v = o.v0 + (y0 + y1 + 1) / 2 / TX,
    n = 2;
  for (let k = 0; k < n; k++) {
    pt(p, o.u0 + (o.w * (k + 0.5)) / n, v, b.w, a_);
    const q = fx.bodies.box(
      a_.x,
      a_.y,
      a_.z,
      (o.w / n / 2) * 0.95,
      (y1 - y0 + 1) / TX / 2,
      0.018,
      [...p.U, ...p.V, ...p.N],
      0,
      layerOf('boards'),
      null,
      14,
    );
    q.jit = 0.08;
    q.vx = (dir ? dir.x : 0) * force + rs() * 0.7;
    q.vy = rnd() * 1.4;
    q.vz = (dir ? dir.z : 0) * force + rs() * 0.7;
    q.wx = rs() * 5;
    q.wy = rs() * 5;
    q.wz = rs() * 5;
  }
  pt(p, (o.u0 + o.u1) / 2, v, b.w, a_);
  fx.burst('wood', a_, dir || UPV, { scale: 1.5 });
  changedAt(p, o.u0, o.v0, o.u1, o.v1, b.left < 3);
  G.shadow.dirty = true;
  if (b.left <= 0) clearBarr(o);
  else world.barrBeam(o, (o.u0 + o.u1) / 2, v); // the sun through the gap
}
function clearBarr(o) {
  const b = o.barr;
  b.on = false;
  b.left = 0;
  dyn.release(b.quad);
  b.quad = -1;
  const i = build.indexOf(o);
  if (i >= 0) build.splice(i, 1);
  fx.beams.setOn(o.id, true);
  fx.beams.touch(o.p.min, o.p.max);
  G.shadow.dirty = true;
  world.version++;
}
function smashBarr(o, dir, count, atV, force = 3) {
  const b = o.barr;
  if (!b || !b.on) return;
  const c = b.hp
    .map((h, i) => i)
    .filter(i => b.hp[i] > 0)
    .sort((x, y) => Math.abs(x - atV) - Math.abs(y - atV));
  for (let i = 0; i < Math.min(count, c.length); i++) breakBoard(o, c[i], dir, force);
  if (b.on && b.left <= 1) for (let i = 0; i < b.N; i++) if (b.hp[i] > 0) breakBoard(o, i, dir, force);
}
function addSteel(p, side, u0, v0, u1, v1, hatch) {
  const sl = steelSlots.find(s => !s.used);
  if (!sl) return false;
  sl.used = true;
  const s = sl.s;
  s.cols = Math.min(sl.cw, Math.round((u1 - u0) * TX));
  s.rows = Math.min(sl.ch, Math.ceil((v1 - v0) * TX - 1e-6));
  fill(s, 0, 0, s.cols - 1, s.rows - 1, 0, 0);
  const sg = side ? -1 : 1;
  p.steel = { on: true, slot: sl, s, side, w: sg * (p.hw + 0.03), u0, v0, u1, v1, k: 0.02, t: 0, quads: [], hatch, hits: 0 };
  const n = hatch ? 1 : 3;
  for (let i = 0; i < n; i++) p.steel.quads.push(dyn.alloc());
  steels.push(p);
  poseSteel(p);
  for (const k of p.parts) if (!hatch && S.alive[k] && !(S.flags[k] & FLAG.GEN) && S.anch[k].side === side && !S.anch[k].rug) dropPart(k); // pictures and shelves come off the wall
  frameDirty = true;
  changedAt(p, u0, v0, u1, v1, true);
  return true;
}
const steels = [],
  scars = [],
  XV = new V(1, 0, 0),
  tq = new V();
const dentAt = (st, u, v) => {
  const b = st.bent;
  if (!b) return 0;
  const x = u - b.u,
    y = v - b.v,
    r = Math.hypot(x, y),
    e = Math.min(1, Math.min(u - st.u0, st.u1 - u, v - st.v0, st.v1 - v) / 0.22 + 0.12);
  return b.d * Math.exp((-r * r) / (b.r * b.r)) * Math.max(0, e) * (1 + 0.34 * Math.sin(Math.atan2(y, x) * 5 + b.u * 7) * Math.min(1, r * 3));
};
function poseSteel(p) {
  const st = p.steel,
    n = st.quads.length,
    H = (st.v1 - st.v0) / n,
    sg = st.side ? -1 : 1,
    l = layerOf('steel_reinforce'),
    md = layerOf('metal_dark'); // plates telescope out of the bottom one
  for (let i = 0; i < n; i++) {
    const q = st.quads[i];
    if (q < 0) continue;
    const top = clamp(st.k * n - i, 0, 1),
      dy = i === 0 ? 0 : (1 - top) * -H * Math.min(1, i),
      a = st.v0 + i * H;
    const O = p.O.map((x, c) => x + p.V[c] * dy);
    if (n === 1 && st.k < 1) {
      const f = st.k;
      writeQuad(
        dyn,
        q,
        p.O,
        p.U,
        p.V,
        p.N,
        st.w,
        sg,
        st.u0,
        st.v0,
        st.u1,
        st.v0 + (st.v1 - st.v0) * f,
        { s: st.s, ch: 0, layer: l, core: md, back: md, thick: 0.035, uvx: -st.u0 / 2, uvy: -st.v0 / 2, eao: null, du: -st.u0, dv: -st.v0 },
        0,
        0,
      );
      continue;
    }
    writeQuad(
      dyn,
      q,
      O,
      p.U,
      p.V,
      p.N,
      st.w + sg * (n - i) * 0.003,
      sg,
      st.u0,
      a,
      st.u1,
      a + H,
      { s: st.s, ch: 0, layer: l, core: md, back: md, thick: 0.035, uvx: -st.u0 / 2, uvy: -st.v0 / 2, eao: null, du: -st.u0, dv: -st.v0 },
      0,
      0,
    );
  }
}
// ------------------------------------------------------------ meshes
function setIndex(attr, list, n) {
  attr.clearUpdateRanges();
  attr.addUpdateRange(0, n);
  attr.needsUpdate = true;
  void list;
}
const ordP = [],
  keyP = [];
const wq = (I, o, q) => {
  const v = q * 4;
  I[o] = v;
  I[o + 1] = v + 1;
  I[o + 2] = v + 2;
  I[o + 3] = v;
  I[o + 4] = v + 2;
  I[o + 5] = v + 3;
  return o + 6;
};
// The far side of a wall is left out. The list is made anew every 0.6 m, one picture late, so this margin has to be wider than that plus the longest
// step of a sprint on a slow phone: 0.75 let a wall blink out for one picture as he ran through its doorway
const BEHIND = 1.2;
function updatePanelIndex(c) {
  if (castDirty) {
    castDirty = false;
    touch();
    const A = castSolid.geometry.index,
      B = castHoled.geometry.index,
      s = U.uSunDir.value;
    let a = 0,
      b = 0;
    for (const p of W.P) {
      if (p.type === 'ground' || p.gone) continue;
      if (!p.damaged) {
        for (const q of p.q[0]) a = wq(A.array, a, q);
        for (const q of p.q[1]) a = wq(A.array, a, q);
      } else {
        const side = p.N[0] * s.x + p.N[1] * s.y + p.N[2] * s.z > 0 ? 1 : 0;
        for (const q of p.q[side]) b = wq(B.array, b, q);
      }
    }
    castSolid.geometry.setDrawRange(0, a);
    castHoled.geometry.setDrawRange(0, b);
    setIndex(A, null, a);
    setIndex(B, null, b);
    castHoled.visible = b > 0;
    G.shadow.dirty = true;
  }
  const dx = c.x - lx,
    dy = c.y - ly,
    dz = c.z - lz;
  if (!idxDirty && dx * dx + dy * dy + dz * dz < 0.36) return;
  idxDirty = false;
  lx = c.x;
  ly = c.y;
  lz = c.z;
  for (const p of W.P) {
    const a = Math.max(p.min[0] - c.x, c.x - p.max[0], 0),
      b = Math.max(p.min[1] - c.y, c.y - p.max[1], 0),
      d = Math.max(p.min[2] - c.z, c.z - p.max[2], 0);
    keyP[p.i] = a * a + b * b + d * d;
  }
  ordP.sort((a, b) => keyP[a] - keyP[b]);
  const A = solidMesh.geometry.index,
    B = holedMesh.geometry.index;
  let a = 0,
    b = 0;
  for (const i of ordP) {
    const p = W.P[i],
      d = c.x * p.N[0] + c.y * p.N[1] + c.z * p.N[2] - p.dO;
    if (p.gone) continue;
    if (p.damaged) {
      for (const q of p.q[0]) b = wq(B.array, b, q);
      for (const q of p.q[1]) b = wq(B.array, b, q);
      for (const q of p.q[2]) b = wq(B.array, b, q);
    } else {
      for (const q of p.q[2]) a = wq(A.array, a, q);
      if (d > p.hw - BEHIND) for (const q of p.q[0]) a = wq(A.array, a, q);
      if (d < BEHIND - p.hw) for (const q of p.q[1]) a = wq(A.array, a, q);
    }
  }
  solidMesh.geometry.setDrawRange(0, a);
  holedMesh.geometry.setDrawRange(0, b);
  holedMesh.visible = b > 0;
  if (a) setIndex(A, null, a);
  if (b) setIndex(B, null, b);
}
function updateFrame() {
  // visible timber, splintered ends, insulation, steel frames
  if (!frameDirty) return;
  frameDirty = false;
  const B = frame,
    st = layerOf('stud'),
    ins = layerOf('insulation'),
    md = layerOf('metal_dark');
  B.n = 0;
  const bx = (p, u, v, w, su, sv, sw, l, tint, jit, sd) => {
    pt(p, u, v, w, a_);
    const q = p.quat;
    B.push(a_.x, a_.y, a_.z, su, sv, sw, q.x, q.y, q.z, q.w, l, tint, jit, sd, 0, null);
  };
  for (const p of W.P) {
    if (!p.damaged) continue;
    if (!p.quat)
      p.quat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(vec(p.U, new V()), vec(p.V, new V()), vec(p.N, new V())));
    let li = 0;
    for (const l of p.lines) {
      li++;
      let i = 0;
      while (i < l.n) {
        if (l.hp[i] <= 0) {
          i++;
          continue;
        }
        let j = i;
        while (j + 1 < l.n && l.hp[j + 1] > 0) j++;
        const a = l.a0 + i * l.seg + (i > 0 ? -0.0 : 0),
          b = l.a0 + (j + 1) * l.seg,
          m = (a + b) / 2,
          L = b - a,
          sd = (li * 0.137 + p.i * 0.31) % 1,
          w = l.half * 2;
        bx(p, l.ax ? m : l.c, l.ax ? l.c : m, p.fw, l.ax ? L : w, l.ax ? w : L, p.fh * 2, st, 0.92 + sd * 0.16, 0, sd);
        for (const [e, s, br] of [
          [a, -1, i > 0],
          [b, 1, j < l.n - 1],
        ])
          if (br)
            for (let k = 0; k < 3; k++) {
              const h = 0.05 + ((sd * 97 + k * 0.37) % 1) * 0.12,
                o = e + s * h * 0.38,
                off = (k - 1) * w * 0.3,
                dw = p.fh * (((k * 0.61 + sd * 3) % 1) - 0.5);
              bx(
                p,
                l.ax ? o : l.c + off,
                l.ax ? l.c + off : o,
                p.fw + dw,
                l.ax ? h : w * 0.4,
                l.ax ? w * 0.4 : h,
                p.fh * 0.8,
                st,
                1.12,
                0.75,
                (sd + k * 0.21) % 1,
              );
            }
        if (p.type === 'exterior' && l.ax === 0 && L > 0.3) {
          const s = li & 1 ? 1 : -1;
          bx(p, l.c + s * 0.075, m, p.fw, 0.1, L * 0.96, p.fh * 1.5, ins, 0.95, 0.35, sd);
        }
        i = j + 1;
      }
    }
  }
  for (const p of steels) {
    const q = p.steel;
    if (!p.quat)
      p.quat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(vec(p.U, new V()), vec(p.V, new V()), vec(p.N, new V())));
    const sg = q.side ? -1 : 1,
      w = q.w + sg * 0.012,
      W2 = q.u1 - q.u0,
      H = (q.v1 - q.v0) * Math.min(1, q.k),
      um = (q.u0 + q.u1) / 2,
      vm = q.v0 + H / 2,
      open = (u, v) => sample(q.s, 0, u - q.u0, v - q.v0) >= 127.5,
      bar = (u0, v0, u1, v1, th) => {
        const n = Math.max(1, Math.round(Math.max(u1 - u0, v1 - v0) / 0.4));
        for (let i = 0; i < n; i++) {
          const a = u0 + ((u1 - u0) * i) / n,
            b = v0 + ((v1 - v0) * i) / n,
            c = u0 + ((u1 - u0) * (i + 1)) / n,
            d = v0 + ((v1 - v0) * (i + 1)) / n;
          if (q.holed && open((a + c) / 2, (b + d) / 2)) continue;
          bx(p, (a + c) / 2, (b + d) / 2, w + dentAt(q, (a + c) / 2, (b + d) / 2), Math.max(th, c - a), Math.max(th, d - b), 0.05, md, 1.25, 0, 0.3);
        }
      },
      e = 0.035;
    bar(q.u0 + e, q.v0, q.u0 + e, q.v0 + H, 0.07);
    bar(q.u1 - e, q.v0, q.u1 - e, q.v0 + H, 0.07);
    bar(q.u0, q.v0 + H - e, q.u1, q.v0 + H - e, 0.07);
    bar(q.u0, q.v0 + e, q.u1, q.v0 + e, 0.07);
    if (!q.hatch) {
      bar(q.u0, vm, q.u1, vm, 0.05);
      if (W2 > 1.6) for (let i = 1, n = Math.round(W2 / 1); i < n; i++) bar(q.u0 + (W2 * i) / n, q.v0, q.u0 + (W2 * i) / n, q.v0 + H, 0.05);
    }
    void um;
  }
  for (const c of scars) B.push(...c);
  B.commit();
}
// ------------------------------------------------------------ the public object
const thru = { p: null, s: 0, f: -1 };
let melHit = null;
const DEFBULLET = { stop: true, loss: 1, advance: 0.02 },
  rI = { stop: false, loss: 0, advance: 0.02 };
const evs = Array.from({ length: 24 }, () => ({
  point: new V(),
  normal: new V(),
  surface: '',
  energy: 0,
  dir: null,
  own: false,
  shooter: null,
  kind: '',
}));
let ei = 0;
function say(h, o, surface) {
  const e = evs[(ei = (ei + 1) % evs.length)];
  e.point.copy(h.point);
  e.normal.copy(h.normal);
  e.surface = surface || h.surface;
  e.energy = o.energy ?? 1;
  e.dir = o.dir;
  e.own = !!o.own;
  e.shooter = o.shooter || null;
  e.kind = h.kind;
  G.emit('impact', e);
}
const ret = (stop, loss, advance) => {
  rI.stop = stop;
  rI.loss = loss;
  rI.advance = advance;
  return rI;
};
const resolve = x => (x == null ? null : typeof x === 'string' ? byId.get(x) || null : x.def ? x : byId.get(x.id) || null);
const aimOut = {
  type: 'wall',
  panel: null,
  opening: null,
  u: 0,
  v: 0,
  point: new V(),
  normal: new V(),
  dist: 0,
  side: 0,
  reinforced: false,
  barricaded: false,
  canReinforce: false,
  canBarricade: false,
  canBreach: false,
  inOpening: false,
};
const chOut = {
    point: new V(),
    hit: new V(),
    normal: new V(),
    flat: 'wall',
    panel: null,
    prop: null,
    part: -1,
    solid: null,
    stair: false,
    opening: null,
    surface: 'drywall',
    reinforced: false,
    barricaded: false,
    w: 1.2,
    h: 2.15,
    breaks: 'open',
    u: 0,
    v: 0,
    side: 0,
    dist: 0,
    _k: -1,
  },
  chHit = { point: new V(), normal: new V() },
  cd_ = new V(),
  FAN = [];
for (const r of [0.14, 0.3, 0.55, 0.9]) for (let i = 0; i < 8; i++) FAN.push([Math.cos(i * 0.785) * r, Math.sin(i * 0.785) * r]);
const lastAim = { id: null, side: 0, t: -9 };
const canSteel = p =>
  p.wall && !p.perm && !p.steel && !p.openings.length && p.w >= 0.75 && p.h >= 2 && p.type !== 'roof' && !/garage_door|shutter/.test(p.def.matA);
const openFrac = p => {
  let n = 0;
  for (let i = 0; i < p.block.length; i++) if (!p.block[i]) n++;
  return n / p.block.length;
};
export const world = {
  version: 0,
  layout: null,
  panels: W.P,
  opens,
  fx,
  stats: {},
  parts: S,
  W,
  raycast,
  casters,
  los,
  openness,
  moveCapsule,
  vault,
  roomAt,
  floorAt: (x, z, y) => floorAt(x, z, y),
  blocked: (pos, r, h) => blocked(pos.x, pos.y, pos.z, r, h),
  panel: id => byId.get(id),
  opening: id => opens.get(id),
  /** everything this map put into the scene and into memory goes, so that another can be built */
  clear() {
    if (!this.ready) return;
    this.reset(); // steel, boards, rubble and marks back where they belong
    this.ready = false;
    const M = this.meshes;
    for (const m of [solidMesh, holedMesh, castSolid, castHoled, dynMesh, glassMesh, frame.mesh, M.parts, M.rubble, partMesh.shadow]) {
      m.removeFromParent();
      m.geometry.dispose();
    }
    partMesh.mesh = null;
    partMesh.mat.dispose();
    partMesh.shadow.userData.shadowMat.dispose();
    byId.clear();
    opens.clear();
    ordP.length = keyP.length = 0;
    missing.clear();
    fx.beams.drop(() => true);
    W.g = null;
    lx = 1e9;
  },
  init(layout, tex, LAYERS, LAYER_SURFACE) {
    this.layout = W.layout = layout;
    W.terrain = layout.terrain || 'grass';
    LAY = LAYERS;
    SURF = LAYER_SURFACE || {};
    scene = G.scene;
    const surfOf = n => SURF[n],
      levelY = {};
    for (const l of layout.levels || []) levelY[l.id] = l.y;
    W.surfOf = surfOf;
    fx.layerOf = layerOf;
    atlas.begin();
    W.P.length = 0;
    for (const d of layout.panels) {
      const p = buildPanel(d, W.P.length, layerOf, surfOf, levelY);
      W.P.push(p);
      byId.set(p.id, p);
      ordP.push(p.i);
      for (const o of p.openings) opens.set(o.id, o);
    }
    W.solids = layout.solids || [];
    W.rooms = layout.rooms || [];
    W.stairs = (layout.stairs || []).map(s => {
      const len = Math.hypot(s.to[0] - s.from[0], s.to[2] - s.from[2]);
      return {
        x: s.from[0],
        y: s.from[1],
        z: s.from[2],
        dx: (s.to[0] - s.from[0]) / len,
        dz: (s.to[2] - s.from[2]) / len,
        len,
        rise: s.to[1] - s.from[1],
        hw: s.w / 2,
        surface: /concrete/.test(s.mat || '') ? 'concrete' : 'wood',
      };
    });
    // hatches over stairs stay open; walls with nothing above them have a free top
    for (const p of W.P) {
      for (const o of p.openings)
        if (o.kind === 'hatch') {
          pt(p, (o.u0 + o.u1) / 2, (o.v0 + o.v1) / 2, 0, a_);
          if (
            o.def.open ||
            W.stairs.some(s => {
              const a = (a_.x - s.x) * s.dx + (a_.z - s.z) * s.dz,
                b = -(a_.x - s.x) * s.dz + (a_.z - s.z) * s.dx;
              return a > -0.3 && a < s.len + 0.3 && Math.abs(b) < s.hw + 0.3 && a_.y > s.y && a_.y < s.y + s.rise + 0.3;
            })
          )
            o.covered = false;
        }
      if (p.wall) {
        const y = p.O[1] + p.h;
        p.topFree = !W.P.some(
          q =>
            q !== p &&
            p.C[0] > q.min[0] - 0.05 &&
            p.C[0] < q.max[0] + 0.05 &&
            p.C[2] > q.min[2] - 0.05 &&
            p.C[2] < q.max[2] + 0.05 &&
            q.min[1] < y + 0.14 &&
            q.max[1] > y + 0.02,
        );
      }
    }
    // solid earth: everywhere at y=0 except over the holes
    if (layout.groundHoles)
      W.holes = layout.groundHoles.map(h => [h.min[0], h.min.length > 2 ? h.min[2] : h.min[1], h.max[0], h.max.length > 2 ? h.max[2] : h.max[1]]);
    else
      W.holes = W.P.filter(p => p.flat && Math.abs(p.O[1] + p.hw) < 0.05 && p.type !== 'ground').map(p => [p.min[0], p.min[2], p.max[0], p.max[2]]);
    for (const p of W.P)
      for (const o of p.openings)
        if (o.kind !== 'hatch') {
          o.barr = {
            on: false,
            s: atlas.surf(Math.round(o.w * TX), Math.round(o.h * TX)),
            w: 0,
            quad: -1,
            N: 0,
            hp: [],
            shown: 0,
            t: 0,
            left: 0,
            side: 0,
          };
        }
    for (const g of layout.glass || []) {
      const o = opens.get(g.opening);
      if (o) o.glass = { on: true, broken: false, hits: 0, bars: true, s: atlas.surf(Math.round(o.w * TX), Math.round(o.h * TX)), quad: -1 };
    }
    slots.length = 0;
    for (let i = 0; i < 64; i++) slots.push({ used: false, s: atlas.surf(64, 64) });
    steelSlots.length = 0;
    for (let i = 0; i < 12; i++) steelSlots.push({ used: false, cw: 128, ch: 100, s: atlas.surf(128, 100) });
    atlas.pack();
    const M = makeMaterials(tex);
    boxMats(tex);
    setGrainV(layerOf('stud'), layerOf('rafter'));
    const nq = W.P.length * 16 + 320;
    vb = new SkinBuffer(nq);
    for (const p of W.P) emitPanel(p, vb, W.P);
    const earth = (x, z) => layout.groundHoles && !W.holes.some(h => x > h[0] && x < h[2] && z > h[1] && z < h[3]);
    for (const p of W.P) emitEdges(p, vb, W.P, layerOf, earth);
    dyn = new SkinBuffer(64 + 70 + 40 + 220, true);
    glassBuf = new SkinBuffer(80, true);
    for (let i = 0; i < dyn.cap; i++) {}
    const mesh = (b, m, ord, full) => {
      const x = quadIndex(b.cap);
      if (!full) x.array.fill(0);
      x.setUsage(THREE.DynamicDrawUsage);
      const h = new THREE.Mesh(b.geometry(x), m);
      h.frustumCulled = false;
      h.renderOrder = ord;
      scene.add(h);
      return h;
    };
    solidMesh = mesh(vb, M.solid, 0);
    holedMesh = mesh(vb, M.holed, 3);
    castSolid = mesh(vb, M.solid, 0);
    castSolid.layers.set(LAYER_CAST);
    castSolid.userData.shadowMat = M.plainShadow;
    castHoled = mesh(vb, M.holed, 0);
    castHoled.layers.set(LAYER_CAST);
    castHoled.userData.shadowMat = M.bothShadow;
    dynMesh = mesh(dyn, M.holed, 4, true);
    dynMesh.layers.enable(LAYER_CAST);
    dynMesh.userData.shadowMat = M.holedShadow;
    glassMesh = mesh(glassBuf, M.glass, 15, true);
    this.meshes = { solidMesh, holedMesh, dynMesh, glassMesh };
    {
      const a = dyn.a;
      for (let i = 0; i < dyn.cap * 4; i++) a[i * 27 + 1] = -500;
      const b = glassBuf.a;
      for (let i = 0; i < glassBuf.cap * 4; i++) b[i * 27 + 1] = -500;
    }
    for (const o of opens.values())
      if (o.glass) {
        const p = o.p,
          l = layerOf('glass');
        o.glass.quad = glassBuf.alloc();
        if (o.glass.quad >= 0)
          writeQuad(
            glassBuf,
            o.glass.quad,
            p.O,
            p.U,
            p.V,
            p.N,
            0,
            1,
            o.u0,
            o.v0,
            o.u1,
            o.v1,
            { s: o.glass.s, ch: 0, layer: l, core: l, back: l, thick: 0.01, uvx: 0, uvy: 0, eao: null, du: -o.u0, dv: -o.v0 },
            0,
            0,
          );
      }
    const has = n => LAY[n] !== undefined,
      props = [...(layout.props || []), ...generate(layout, W.P, has)];
    SHOCK.pos = U_SHOCK;
    SHOCK.par = U_SHOCKP;
    const pvb = buildParts(props, layerOf, surfOf),
      pm = makePartMesh(pvb, tex);
    scene.add(pm.mesh, pm.shadow);
    this.meshes.parts = pm.mesh;
    frame = new BoxBatch(2600, true);
    frame.mesh.renderOrder = 2;
    scene.add(frame.mesh);
    this.meshes.frame = frame.mesh;
    setCasters({ vb, dyn: dynMesh, frame: frame.mesh });
    fx.meshes ? fx.rebind(dyn, slots) : fx.init(scene, dyn, slots);
    for (const p of W.P) {
      if (p.perm) {
        solidBlock(p);
      } else resetPanel(p);
    }
    buildGrid();
    buildAnchors();
    this.buildSupport();
    rubble.init(scene);
    this.meshes.rubble = rubble.mesh();
    structure.init(kit);
    this.sunWindows();
    atlas.flush();
    this.ready = true;
    try {
      this.warm();
    } catch (e) {
      console.warn('[destruct] warm-up', e);
    }
    this.stats = { panels: W.P.length, parts: S.n, props: S.props.length, atlas: atlas.h, quads: vb.n };
    return this;
  },
  // run every heavy path once behind the loading screen so the first real breach does not stutter on cold JIT
  warm() {
    structure.hush(true);
    const em = G.emit,
      fl = G.lights.flash;
    G.emit = () => {};
    G.lights.flash = () => ({});
    try {
      const w = W.P.filter(p => p.wall && !p.perm && !p.openings.length && p.w > 1.5 && p.h > 2).slice(0, 3),
        f = W.P.filter(p => p.flat && !p.perm).slice(0, 2),
        o = new V(),
        d = new V();
      for (const p of [...w, ...f]) {
        const h = p.h / 2;
        vec(p.N, d);
        pt(p, p.w / 2, p.wall ? 1.1 : h, p.hw + 0.1, o);
        d.negate();
        for (let i = 0; i < 12; i++) {
          o.x += 0.01;
          G.ballistics?.fire?.call({}, { origin: o, dir: d, stats: { damage: 30, pen: 1 }, own: false });
        }
        this.explode(o.clone(), { shape: 'breach', panel: p, w: 1.2, h: p.wall ? 2.15 : 1.2, dir: d.clone() });
        for (let i = 0; i < 5; i++) {
          this.update(1 / 30);
          fx.update(1 / 30);
        }
        this.explode(o.clone().addScaledVector(d, -0.2), { radius: 1.2 });
        for (let i = 0; i < 6; i++) {
          this.update(1 / 30);
          fx.update(1 / 30);
        }
      }
      for (const r of W.rooms.slice(0, 40))
        if (r.level === 0 || r.level === 1) {
          this.explode(o.set((r.min[0] + r.max[0]) / 2, r.min[1] + 0.3, (r.min[2] + r.max[2]) / 2).clone(), { radius: 1.1, power: 1 });
          for (let i = 0; i < 4; i++) {
            this.update(1 / 30);
            fx.update(1 / 30);
          }
        }
      for (let i = 0; i < 400 && jobs.length + queue.length; i++) this.update(1 / 30);
      const v0 = new V(1, -0.5, 0.5);
      for (let i = 0; i < 60; i++) {
        pt(w[0] || f[0], 0.5, 0, 0.6, o);
        moveCapsule(o, 0.3, 1.7, v0.set(1, -0.5, 0.5), 1 / 60, null);
      }
    } finally {
      G.emit = em;
      G.lights.flash = fl;
    }
    quietProps = null;
    this.reset();
    structure.hush(false);
  },
  // shafts through every window/door the sun can reach
  sunWindows() {
    fx.beams.drop(() => true);
    const s = U.uSunDir.value;
    for (const o of opens.values()) {
      const p = o.p;
      if (o.kind === 'hatch' || p.type !== 'exterior') continue;
      const d = p.N[0] * s.x + p.N[1] * s.y + p.N[2] * s.z;
      if (Math.abs(d) < 0.1) continue;
      const n = vec(p.N, new V()).multiplyScalar(Math.sign(d));
      const e = 0.08;
      pt(p, (o.u0 + o.u1) / 2, (o.v0 + o.v1) / 2, d > 0 ? -p.hw : p.hw, a_);
      const b = fx.beams.addRect(o.id, a_, vec(p.U, new V()).multiplyScalar(o.w / 2 - e), vec(p.V, new V()).multiplyScalar(o.h / 2 - e), 1);
      b.n = n;
      b.t = p.t;
      b.op = o;
      fx.beams.solve(b);
    }
  },
  reset() {
    if (!this.ready) return;
    queue.length = 0;
    jobs.length = 0;
    build.length = 0;
    scars.length = 0;
    leak.clear();
    for (const p of steels) {
      for (const q of p.steel.quads) dyn.release(q);
      p.steel.slot.used = false;
      p.steel.s.cols = p.steel.slot.cw;
      p.steel.s.rows = p.steel.slot.ch;
      p.steel = null;
    }
    steels.length = 0;
    for (const o of opens.values()) {
      if (o.barr && o.barr.on) {
        o.barr.on = false;
        dyn.release(o.barr.quad);
        o.barr.quad = -1;
      }
      if (o.glass && (o.glass.broken || o.glass.hits || !o.glass.bars)) {
        o.glass.broken = false;
        o.glass.hits = 0;
        o.glass.bars = true;
        fill(o.glass.s, 0, 0, o.glass.s.cols - 1, o.glass.s.rows - 1, 0, 0);
      }
    }
    for (const p of W.P) {
      if (p.gone && p.perm) {
        solidBlock(p);
        p.damaged = false;
      }
      p.gone = false;
      if (p.damaged) resetPanel(p);
    }
    structure.reset();
    S.alive.fill(1);
    S.hp.set(S.hp0);
    for (const p of S.props) p.alive = p.count;
    partMesh.dirty = partMesh.sdirty = true;
    idxDirty = castDirty = frameDirty = true;
    fx.reset();
    for (const b of fx.beams.list) fx.beams.solve(b);
    G.shadow.dirty = true;
    ch.on = false;
    atlas.flush();
    this.version++;
    const b = this.layout.bounds;
    G.emit('worldChanged', { min: b.min.slice(), max: b.max.slice(), big: true, reset: true });
  },
  update(dt) {
    if (!this.ready) return;
    const t0 = performance.now();
    let guard = 6;
    while (queue.length && guard-- > 0 && performance.now() - t0 < 3) {
      const p = queue.shift();
      p.check = false;
      this.settle(p);
    }
    while (jobs.length && performance.now() - t0 < 4) jobs.shift()();
    structure.update(dt);
    for (let i = build.length - 1; i >= 0; i--) {
      const o = build[i],
        b = o.barr;
      b.t += dt;
      const want = Math.min(b.N, Math.floor(b.t / 0.075) + 1);
      while (b.shown < want) {
        if (b.hp[b.shown] > 0) {
          showBoard(o, b.shown, 0);
          pt(o.p, o.u0 + 0.1, o.v0 + ((b.shown + 0.5) * o.h) / b.N, b.w, a_);
          if (b.shown % 3 === 0) {
            n_.set(o.p.N[0], 0, o.p.N[2]).multiplyScalar(b.side ? -1 : 1);
            fx.burst('wood', a_, n_, { scale: 0.5 });
            G.emit('impact', { point: a_.clone(), normal: n_.clone(), surface: 'wood', energy: 0.5, dir: null, build: true });
          }
        }
        b.shown++;
      }
      if (b.shown >= b.N) {
        build.splice(i, 1);
        changedAt(o.p, o.u0, o.v0, o.u1, o.v1, true);
        G.shadow.dirty = true;
      }
    }
    for (const p of steels) {
      const s = p.steel;
      if (s.k >= 1 || s.bent) continue;
      s.t += dt;
      const t = clamp(s.t / 0.85, 0, 1),
        n = s.quads.length,
        e = t < 1 ? t * n : n,
        f = e % 1,
        k = (Math.floor(e) + (f < 0.75 ? 1 - (1 - f / 0.75) ** 3 : 1)) / n;
      const old = Math.floor(s.k * n + 1e-3);
      s.k = t >= 1 ? 1 : Math.min(1, k);
      poseSteel(p);
      frameDirty = true;
      if (Math.floor(s.k * n + 1e-3) !== old || t >= 1) {
        for (const u of [s.u0 + 0.1, s.u1 - 0.1]) {
          pt(p, u, s.v0 + (s.v1 - s.v0) * s.k - 0.05, s.w, a_);
          vec(p.N, n_).multiplyScalar(s.side ? -1 : 1);
          fx.burst('metal', a_, n_, { scale: 0.8 });
        }
        if (t >= 1) {
          changedAt(p, s.u0, s.v0, s.u1, s.v1, true);
          G.shadow.dirty = true;
        }
      }
    }
    // people crash through window glass
    const pl = G.player,
      ops = G.ops?.list;
    for (const o of opens.values()) {
      const g = o.glass;
      if (!g || (g.broken && !g.bars)) continue;
      let who = pl && pl.alive && this.throughGlass(o, pl.pos) ? pl : null;
      if (!who && ops)
        for (const q of ops)
          if (q.alive && q.pos && !q.isPlayer && this.throughGlass(o, q.pos)) {
            who = q;
            break;
          }
      if (who) {
        const d = who.vel ? new V().copy(who.vel).setY(0.01).normalize() : null;
        shatter(o, d);
        g.bars = false;
        const t = S.props.find(q => q.def.opening === o.id);
        if (t) for (let k = t.first; k < t.first + t.count; k++) if (S.alive[k] && S.def[k].edge) breakPart(k, d, 2.5);
      }
    }
    const cam = G.camera.position;
    updatePanelIndex(cam);
    updatePartMesh(cam);
    updateFrame();
    atlas.flush();
    ch.t -= dt;
    if (ch.on && ch.t <= 0) {
      ch.on = false;
      ch.t = structure.busy() ? 0.35 : 0.1; // a building coming down changes everything at once: tell the others in larger bites
      rubble.wake(ch.min, ch.max);
      fx.beams.touch(ch.min, ch.max);
      fx.bodies.wake(ch.min, ch.max);
      G.emit('worldChanged', { min: ch.min.slice(), max: ch.max.slice(), big: ch.big });
    }
    this.ms = performance.now() - t0;
  },
  throughGlass(o, q) {
    const p = o.p,
      x = q.x - p.C[0],
      y = q.y + 1 - p.C[1],
      z = q.z - p.C[2];
    if (x * x + y * y + z * z > 9) return false;
    const w = (q.x - p.O[0]) * p.N[0] + (q.z - p.O[2]) * p.N[2];
    if (Math.abs(w) > 0.22) return false;
    const u = (q.x - p.O[0]) * p.U[0] + (q.z - p.O[2]) * p.U[2],
      v = q.y - p.O[1];
    return u > o.u0 && u < o.u1 && v + 1.1 > o.v0 && v < o.v1;
  },
  /** bring a wall, a floor or a roof down as it is */
  fell: id => {
    const p = resolve(id);
    return p ? structure.fall(p) : 0;
  },
  structure,
  rubble,
  // a triangle of bricks along z, not one of the panels: it goes the same way
  crumble(x, y, z, run, rise) {
    bq.setFromAxisAngle(a_.set(0, 0, 1), Math.PI / 2);
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 2; j++) {
        const f = (i + 0.5) / 5,
          h = rise * (1 - f);
        if (h < 0.35 && j) continue;
        const k = h > 0.9 ? 2 : 1;
        if (j >= k) continue;
        rubble.slab(x, y + (h * (j + 0.5)) / k, z + run * f, h / k / 2, 0.12, run / 11, bq, layerOf('brick'), { vx: rs() * 1.2, vz: rs() * 0.4, wz: rs() * 1.5, wx: rs() * 0.6, surf: 'brick', wait: rnd() * 0.3 });
      }
  },
  // what each wall stands on: a wall right below it or the floor beside its foot. Lost over ~60 % of its length, the wall comes down
  buildSupport() {
    for (const p of W.P) {
      p.feet = null;
      p.carries = [];
    }
    for (const p of W.P) {
      if (!p.wall || p.perm) continue;
      const F = [];
      let ok = true;
      for (let u = 0.125; u < p.w; u += 0.25) {
        let g = null;
        for (const e of [0, 1, -1]) {
          pt(p, u, -0.08, e * (p.hw + 0.09), a_);
          for (const q of W.P) {
            if (
              q === p ||
              a_.x < q.min[0] - 0.01 ||
              a_.x > q.max[0] + 0.01 ||
              a_.y < q.min[1] - 0.06 ||
              a_.y > q.max[1] + 0.01 ||
              a_.z < q.min[2] - 0.01 ||
              a_.z > q.max[2] + 0.01 ||
              (e && q.wall)
            )
              continue;
            const x = a_.x - q.O[0],
              y = a_.y - q.O[1],
              z = a_.z - q.O[2];
            g = g || [];
            g.push(q, clamp(x * q.U[0] + y * q.U[1] + z * q.U[2], 0.02, q.w - 0.02), clamp(x * q.V[0] + y * q.V[1] + z * q.V[2], 0.02, q.h - 0.02));
          }
        }
        if (!g) {
          if (isEarthAt(a_)) {
            ok = false;
            break;
          }
        } else F.push(g);
      }
      if (!ok || !F.length) continue;
      if (
        F.some(g => {
          for (let i = 0; i < g.length; i += 3) if (g[i].perm) return true;
          return false;
        })
      ) {
        const n = F.filter(g => {
          for (let i = 0; i < g.length; i += 3) if (g[i].perm) return true;
        }).length;
        if (n > F.length * 0.4) continue;
      }
      p.feet = F;
      for (const g of F) for (let i = 0; i < g.length; i += 3) if (!g[i].carries.includes(p)) g[i].carries.push(p);
    }
  },
  footing(p) {
    let n = 0;
    for (const g of p.feet)
      for (let i = 0; i < g.length; i += 3) {
        const q = g[i];
        if (q.perm || !q.damaged || skinSolid(q, 0, g[i + 1], g[i + 2]) || skinSolid(q, 1, g[i + 1], g[i + 2])) {
          n++;
          break;
        }
      }
    return n / p.feet.length;
  },
  collapse(p) {
    p.baseSup = false;
    p.topSup = false;
    activate(p);
    enqueue(p);
    pt(p, p.w / 2, 0.3, 0, a_);
    const at = a_.clone();
    jobs.push(() => {
      fx.haze(at, 1.4, G.q.tier === 'low' ? 6 : 12, 7);
      for (const e of [-1, 1]) fx.dust(at, vec(p.N, n_).multiplyScalar(e).setY(0.3), 5, undefined, 0.7, 2.6, 2);
    });
    G.emit('shake', { amount: 0.35 });
  },
  settle(p) {
    if (p.gone) return;
    countCuts(p);
    for (const q of p.carries || []) if (q.baseSup && this.footing(q) < 0.42) jobs.push(() => q.baseSup && this.collapse(q));
    let any = false;
    for (let i = 0; i < 2; i++)
      if (!settleLines(p, onTimber)) break;
      else {
        any = true;
        countCuts(p);
      }
    let n = 0;
    islandN = 0;
    for (let s = 0; s < 2; s++) n += islands(p, s, onIsland);
    if (p.openings.length) paneRim(p);
    if (p.parts.length) jobs.push(() => checkHang(p));
    if (n + (any ? 1 : 0) > 0) {
      G.shadow.dirty = true;
      if (!p.wall && !p.topSup && !p.fell) {
        p.fell = true;
        pt(p, p.w / 2, p.h / 2, 0, a_);
        fx.haze(a_, 1.6, 12, 7);
        a_.y -= 0.3;
        fx.dust(a_, n_.set(0, -1, 0), 10, undefined, 0.8, 2, 2);
        G.emit('shake', { amount: 0.4 });
      }
    }
  },
  // ------------------------------------------------ bullets
  impact(h, o) {
    const dir = o.dir,
      E = o.energy ?? 1,
      dmg = o.damage ?? 35,
      cal = clamp(o.caliber ?? 1, 0.45, 3),
      i = h._i,
      w = h._w;
    if (!w) return DEFBULLET;
    if (w === 1) {
      const p = W.P[i],
        s = h.side === 'B' ? 1 : 0,
        k = p.skin[s],
        r = k.res,
        out = (s ? -1 : 1) * (dir.x * p.N[0] + dir.y * p.N[1] + dir.z * p.N[2]) > 0,
        u = h.u,
        v = h.v;
      if (!out) say(h, o);
      if (p.perm) {
        fx.burst(k.surface, h.point, h.normal, { scale: 0.9 });
        fx.decal('concrete', h.point, h.normal, 0.045 + cal * 0.012);
        return ret(true, 1, 0.02);
      }
      if (r.wear) {
        const hit = r.wear * (0.35 + dmg / 55) * (0.5 + E * 0.5) * (cal > 1.6 ? 1.6 : 1),
          was = sample(p.s, s, u, v);
        hole(p, s, u, v, 0, r.soft * (0.8 + cal * 0.2), hit, 0.02);
        if (r === RES.brick) {
          hole(p, s, u, v, 0, 0.045, 12, 0.012);
          if (!out) fx.decal('crater', h.point, h.normal, 0.04 + rnd() * 0.015, { tint: [0.95, 0.62, 0.45] });
        } else if (!out) fx.decal('wood', h.point, h.normal, 0.024);
        if (r === RES.brick && was >= 30 && was < 128 && E * dmg > 14) (stamp(p.s, s, u, v, 0.012, 0.03, 70, 0.006), after(p, last.removed, false));
        if (r === RES.siding && was < 128 && dmg * E > 26 && rnd() < 0.4)
          (stamp(p.s, s, u, v, 0.013, 0.03, 70, 0.006), after(p, last.removed, false));
        const now = sample(p.s, s, u, v);
        fx.burst(k.surface, h.point, out ? dir : h.normal, { scale: 0.9 + cal * 0.2 });
        if (now < 128) {
          fx.debris(h.point, a_.copy(h.normal).multiplyScalar(1.6), { layer: k.core, size: 0.03, count: 1, life: 4, surface: k.surface });
          return ret(true, 1, 0.02);
        }
        if (was < 128 && r !== RES.brick) {
          hole(p, s, u, v, 0.03, 0.06, 60, 0.03);
          fx.debris(h.point, a_.copy(h.normal).multiplyScalar(2), { layer: k.core, size: 0.07, count: 5, surface: k.surface });
        }
        thru.p = p;
        thru.s = s;
        thru.f = G.frame;
        tryBeam(p, u, v, 0.05);
        if (out) this.slantBeam(p, s, u, v);
        return ret(E - r.loss < 0.05, r.loss, 0.03);
      }
      const e = clamp(E, 0.3, 1.4),
        rad = (out ? r.x * (0.75 + rnd() * 0.6) : r.r) * (0.6 + 0.4 * cal),
        rem = hole(
          p,
          s,
          u,
          v,
          rad,
          r.soft * (out ? 1.15 : 0.9) * (0.7 + cal * 0.3),
          r.amt * (0.5 + 0.5 * e) * (0.7 + dmg / 110) * (out ? 1.25 : 1),
          out ? 0.02 : r.rough,
        );
      if (out) {
        fx.burst(k.surface === 'fabric' ? 'wood' : k.surface, h.point, dir, { scale: 1.15 });
        if (rem > 4 && rnd() < 0.75)
          fx.debris(h.point, a_.copy(dir).multiplyScalar(2.6), {
            layer: k.core,
            size: 0.045,
            count: 1 + (cal > 1.3 ? 1 : 0),
            life: 5,
            surface: k.surface,
          });
      } else {
        fx.burst(k.surface, h.point, h.normal, { scale: 0.95 });
      }
      if (!out) {
        thru.p = p;
        thru.s = s;
        thru.f = G.frame;
      } else this.slantBeam(p, s, u, v);
      tryBeam(p, u, v, Math.max(0.018, r.r * 0.6 + 0.4 * r.x));
      if (out && p.skin[1 - s].res.wear) return ret(false, r.loss, 0.012);
      return ret(E - r.loss < 0.03, r.loss, 0.02);
    }
    if (w === 2) {
      const p = W.P[i],
        l = h._l,
        k = h._s;
      say(h, o, 'wood');
      fx.burst('wood', h.point, h.normal, { scale: 0.9 });
      l.hp[k] -= (dmg / 62) * (0.5 + E * 0.5) * (cal > 1.6 ? 1.7 : 1);
      if (l.hp[k] <= 0) {
        l.hp[k] = 0.01;
        breakSeg(p, l, k, dir, 0.8);
      }
      return ret(E < 0.42, 0.3, Math.min(0.2, l.half * 2 + 0.02));
    }
    if (w === 5) {
      const st = W.P[i].steel;
      if (st.bent) h.point.addScaledVector(vec(W.P[i].N, n_), dentAt(st, h.u, h.v));
      say(h, o, 'metal');
      fx.burst('metal', h.point, h.normal, { scale: 1.1 });
      fx.decal('metal', h.point, h.normal, 0.032);
      a_.copy(dir).addScaledVector(h.normal, -2 * dir.dot(h.normal));
      fx.sparks(h.point, a_, 5, 9);
      st.hits++;
      return ret(true, 1, 0.02);
    }
    if (w === 3) {
      const q = h._o,
        g = q.glass;
      say(h, o, 'glass');
      g.hits++;
      fx.burst('glass', h.point, dir, { scale: 0.7 });
      if (g.broken) {
        stamp(g.s, 0, h.u - q.u0, h.v - q.v0, 0.05, 0.03, 200, 0.02);
      } else if (g.hits > 1 || cal > 1.5) shatter(q, dir, h.u, h.v);
      else {
        stamp(g.s, 0, h.u - q.u0, h.v - q.v0, 0.025, 0.5, 105, 0.03);
        stamp(g.s, 0, h.u - q.u0, h.v - q.v0, 0, 0.16, 60, 0.02);
      }
      return ret(false, 0.03, 0.02);
    }
    if (w === 4) {
      const q = h._o,
        b = q.barr,
        u = h.u - q.u0,
        v = h.v - q.v0;
      say(h, o, 'wood');
      fx.burst('wood', h.point, h.normal, { scale: 1 });
      fx.burst('wood', h.point, dir, { scale: 0.8 });
      stamp(b.s, 0, u, v, 0.022 * (0.7 + cal * 0.3), 0.05, 45, 0.012);
      const row = clamp(Math.floor((v / q.h) * b.N), 0, b.N - 1);
      b.hp[row] -= dmg * 0.34;
      if (b.hp[row] <= 0) {
        b.hp[row] = 1;
        breakBoard(q, row, dir, 2.2);
      } else {
        changedAt(q.p, h.u - 0.05, h.v - 0.05, h.u + 0.05, h.v + 0.05, false);
        G.shadow.dirty = true;
        this.barrBeam(q, h.u, h.v);
      }
      return ret(E < 0.12, 0.1, 0.02);
    }
    if (w === 6) {
      const k = i - W.NB,
        sf = h.surface;
      say(h, o);
      if (h.perm) {
        fx.burst(sf, h.point, h.normal, { scale: 0.9 });
        fx.decal(sf === 'wood' ? 'wood' : 'concrete', h.point, h.normal, 0.03);
        return ret(E < 0.5, 0.45, 0.35);
      }
      fx.burst(sf, h.point, h.normal, { scale: 0.95 });
      const th = Math.max(0.005, partExit(k, h.point.x, h.point.y, h.point.z, dir.x, dir.y, dir.z)),
        dens =
          sf === 'metal'
            ? 2.6
            : sf === 'electronics'
              ? 1.1
              : sf === 'wood'
                ? 1.1
                : sf === 'glass'
                  ? 0.2
                  : sf === 'fabric' || sf === 'paper'
                    ? 0.45
                    : 0.8;
      KDIR.copy(dir);
      leakFrom(k, h.point.x, h.point.y, h.point.z, h.normal.x, h.normal.y, h.normal.z);
      if (!hurtPart(k, dmg * (0.6 + E * 0.4), KDIR, 2.2)) fx.decal(sf === 'metal' || sf === 'glass' ? sf : 'wood', h.point, h.normal, (sf === 'glass' ? 0.1 : 0.026) * (0.7 + cal * 0.3));
      const loss = Math.min(0.9, 0.03 + th * dens);
      return ret(E - loss < 0.06, loss, th + 0.012);
    }
    if (w === 7) {
      say(h, o);
      fx.burst(h.surface, h.point, h.normal, { scale: 1 });
      if (h.surface !== 'grass') fx.decal(h.surface === 'metal' ? 'metal' : h.surface === 'wood' ? 'wood' : 'concrete', h.point, h.normal, 0.035);
      const s = R.o;
      void s;
      return ret(true, 1, 0.02);
    }
    say(h, o);
    fx.burst(h.surface === 'grass' ? 'grass' : 'dirt', h.point, h.normal, { scale: 1.1 });
    return ret(true, 1, 0.02);
  },
  // a slanted shot leaves holes that do not line up; a pinhole opposite the exit lets the sun follow it straight in
  slantBeam(p, s, u, v) {
    if (thru.p !== p || thru.s === s || thru.f !== G.frame) return;
    const c = U.uSunDir.value,
      d = p.N[0] * c.x + p.N[1] * c.y + p.N[2] * c.z;
    if (Math.abs(d) < 0.08) return;
    const lit = d > 0 ? 0 : 1;
    const o = lit === s ? s : 1 - s;
    if (sample(p.s, o, u, v) < 127.5) {
      pt(p, u, v, d > 0 ? -p.hw : p.hw, c_);
      if (!traceSun({ x: c_.x, y: c_.y, z: c_.z, n: vec(p.N, new V()).multiplyScalar(Math.sign(d)), t: p.t })) return;
      stamp(p.s, o, u, v, 0.013, 0.02, 60, 0.004);
      after(p, last.removed, false);
      G.shadow.dirty = true;
    }
  },
  barrBeam(q, u, v) {
    const p = q.p,
      s = U.uSunDir.value,
      d = p.N[0] * s.x + p.N[1] * s.y + p.N[2] * s.z;
    if (Math.abs(d) < 0.08) return;
    const n = vec(p.N, new V()).multiplyScalar(Math.sign(d));
    pt(p, u, v, d > 0 ? -p.hw : p.hw, c_);
    const o = { x: c_.x, y: c_.y, z: c_.z, n, t: p.t };
    if (!traceSun(o)) return;
    fx.beams.addHole(c_, vec(p.U, new V()), vec(p.V, new V()), 0.028, 1, 0, p, q);
  },
  // ------------------------------------------------ explosives
  explode(pos, o = {}) {
    const rad = o.radius ?? 1.2,
      pow = o.power ?? 1,
      breach = o.shape === 'breach',
      dir = o.dir ? new V(o.dir.x, o.dir.y, o.dir.z).normalize() : null;
    pos = new V(pos.x, pos.y, pos.z);
    const low = G.q.tier === 'low';
    quietProps = new Set();
    const maxP = low ? 4 : G.q.tier === 'med' ? 7 : 11;
    if (breach) this.breach(pos, o, pow, dir, low, maxP);
    else {
      fx.explosion(pos, rad);
      const list = [];
      for (const p of W.P) {
        if (p.perm) continue;
        const r = rad * Math.sqrt(pow);
        if (
          pos.x < p.min[0] - r * 1.3 ||
          pos.y < p.min[1] - r * 1.3 ||
          pos.z < p.min[2] - r * 1.3 ||
          pos.x > p.max[0] + r * 1.3 ||
          pos.y > p.max[1] + r * 1.3 ||
          pos.z > p.max[2] + r * 1.3
        ) {
          if (!p.openings.length) continue;
          const d2 = (p.C[0] - pos.x) ** 2 + (p.C[1] - pos.y) ** 2 + (p.C[2] - pos.z) ** 2;
          if (d2 < (r * 2.6 + 1.5) ** 2) list.push({ p, d: 1e3 + d2, far: true });
          continue;
        }
        const x = pos.x - p.O[0],
          y = pos.y - p.O[1],
          z = pos.z - p.O[2];
        const w = x * p.N[0] + y * p.N[1] + z * p.N[2];
        list.push({ p, d: Math.abs(w), w, u: x * p.U[0] + y * p.U[1] + z * p.U[2], v: x * p.V[0] + y * p.V[1] + z * p.V[2] });
      }
      list.sort((a, b) => a.d - b.d);
      let piecesLeft = maxP * 2,
        first = true;
      const doPanel = q => {
        const p = q.p,
          R0 = rad * Math.sqrt(pow);
        if (!q.far) {
          const face = q.w > 0 ? 0 : 1,
            wd = Math.max(0, Math.abs(q.w) - p.hw),
            nd = q.w > 0 ? -1 : 1,
            steel = p.steel && p.steel.on && !p.steel.hatch;
          const near = Math.hypot(clamp(q.u, 0, p.w) - q.u, clamp(q.v, 0, p.h) - q.v, wd);
          if (near < R0 && !steel) {
            let occ = 1;
            pt(p, clamp(q.u, 0.05, p.w - 0.05), clamp(q.v, 0.05, p.h - 0.05), (q.w > 0 ? 1 : -1) * (p.hw + 0.05), a_);
            const L = a_.distanceTo(pos);
            if (L > 0.12) {
              a_.sub(pos).divideScalar(L);
              if (cast(pos.x, pos.y, pos.z, a_.x, a_.y, a_.z, L - 0.06, F.NOGLASS | F.NOPROPS)) occ = 0.5;
            }
            for (const s of [face, 1 - face]) {
              const r0 = R0 * p.skin[s].res.blast * occ * (s === face ? 1 : 0.92),
                c2 = r0 * r0 - wd * wd * 0.8;
              if (c2 <= 0.01) continue;
              const r = Math.sqrt(c2),
                pc = Math.min(piecesLeft, Math.round(maxP * (s === face ? 0.4 : 0.9)));
              piecesLeft -= pc;
              const wA = s === face ? 0.3 : 1;
              carveTear(
                p,
                s,
                () => {
                  const n = stamp(p.s, s, q.u, q.v, r * 0.86, r * 0.42 + 0.12, 112, 0.05 + r * 0.13);
                  after(p, n, true);
                  return n;
                },
                q.u - r * 1.25,
                q.v - r * 1.25,
                q.u + r * 1.25,
                q.v + r * 1.25,
                pc,
                p.N[0] * nd * wA,
                p.N[1] * nd * wA,
                p.N[2] * nd * wA,
                q.u,
                q.v,
                4.6,
              );
              if (s === face) {
                pt(p, clamp(q.u, 0.02, p.w - 0.02), clamp(q.v, 0.02, p.h - 0.02), (face ? -1 : 1) * p.hw, a_);
                fx.decal('scorch', a_, vec(p.N, n_).multiplyScalar(face ? -1 : 1), Math.min(1.25, r * 1.35), { force: true });
              }
              if (s !== face) tryBeam(p, clamp(q.u, 0.05, p.w - 0.05), clamp(q.v, 0.05, p.h - 0.05), r * 0.7);
            }
            const kr = Math.sqrt(Math.max(0, (R0 * Math.min(p.skin[0].res.blast, p.skin[1].res.blast) * occ) ** 2 - wd * wd * 0.8));
            if (kr > 0.15)
              killTimber(
                p,
                (x, y, hl) => {
                  const e = Math.max(0, Math.hypot(x - q.u, y - q.v) - hl * 0.5);
                  return e < kr * 0.8 ? 1 : e < kr * 1.15 ? 0.05 : 0;
                },
                n_.set(p.N[0] * nd, p.N[1] * nd, p.N[2] * nd).clone(),
                1.5,
              );
            if (first) {
              first = false;
              fx.dust(pos, n_.set(p.N[0] * nd, p.N[1] * nd, p.N[2] * nd), 8, undefined, 0.7, 4, 1.8);
            }
          }
        }
        for (const g of p.openings) {
          pt(p, (g.u0 + g.u1) / 2, (g.v0 + g.v1) / 2, 0, a_);
          const d = a_.distanceTo(pos);
          if (g.glass && !g.glass.broken && d < R0 * 3 + 0.8) shatter(g, a_.sub(pos).normalize().clone());
          if (g.barr && g.barr.on && d < R0 * 1.4 + 0.5)
            smashBarr(g, a_.sub(pos).normalize().clone(), Math.ceil(g.barr.N * clamp(1.6 - d / (R0 * 1.4 + 0.5), 0.2, 1)), g.barr.N / 2, 4);
        }
      };
      for (let i = 0; i < list.length; i++)
        if (i < 1) doPanel(list[i]);
        else {
          const q = list[i];
          jobs.push(() => doPanel(q));
        }
      jobs.push(() => this.blastProps(pos, rad * 2.1 + 0.4, 130 * pow, null, false));
      jobs.push(() => fx.haze(pos, rad, low ? 5 : 11, 6));
      this.shakeCeiling(pos, rad * 3.2);
      fx.debris(pos, a_.set(0, 3, 0), { layer: 'gypsum', size: 0.06, count: low ? 6 : 14, life: 8 });
    }
    fx.bodies.kick(pos, rad * 2 + 0.6, 2.2 * pow);
    rubble.kick(pos, rad * 2 + 0.6, 2 * pow);
    fx.shock?.(pos, rad, pow);
    G.shadow.dirty = true;
    G.emit('explosion', { pos: pos.clone(), radius: rad, power: pow, breach });
    jobs.push(() => {
      quietProps = null;
    });
  },
  clearPath(pos, p, w, h, dir) {
    // nothing solid may be left standing in the doorway we just made
    const hh = p.wall ? 1.25 : w / 2,
      d = dir || UPV;
    let n = 0;
    for (const pr of S.props) {
      if (!pr.alive || pr.type === 'stair' || pr.type === 'post' || Math.hypot(pr.x - pos.x, pr.y - pos.y, pr.z - pos.z) > pr.r + 1.8) continue;
      for (let k = pr.first; k < pr.first + pr.count; k++) {
        if (!S.alive[k] || !(S.flags[k] & 1) || S.flags[k] & FLAG.PERM) continue;
        const c = k * 3,
          x = S.c[c] - pos.x,
          y = S.c[c + 1] - pos.y,
          z = S.c[c + 2] - pos.z,
          ex = i => Math.abs(S.B[k * 9 + i]) * S.h[c] + Math.abs(S.B[k * 9 + 3 + i]) * S.h[c + 1] + Math.abs(S.B[k * 9 + 6 + i]) * S.h[c + 2],
          rN = Math.abs(p.N[0]) * ex(0) + Math.abs(p.N[1]) * ex(1) + Math.abs(p.N[2]) * ex(2),
          rU = Math.abs(p.U[0]) * ex(0) + Math.abs(p.U[1]) * ex(1) + Math.abs(p.U[2]) * ex(2),
          rV = Math.abs(p.V[0]) * ex(0) + Math.abs(p.V[1]) * ex(1) + Math.abs(p.V[2]) * ex(2);
        if (
          Math.abs(x * p.N[0] + y * p.N[1] + z * p.N[2]) - rN > 0.55 ||
          Math.abs(x * p.U[0] + y * p.U[1] + z * p.U[2]) - rU > w / 2 - 0.12 ||
          Math.abs(x * p.V[0] + y * p.V[1] + z * p.V[2]) - rV > hh
        )
          continue;
        if (n++ < 14) breakPart(k, d, 5);
        else if (removePart(k)) {
          tellBroken(k);
          orphans(k);
        }
      }
    }
  },
  // a placed charge. o.target = clone of a chargeTarget() result; without it the surface is found from o.panel / pos / dir
  breach(pos, o, pow, dir, low, maxP) {
    let T = o.target || null;
    if (!T && !o.panel) {
      const d = dir || UPV;
      b_.copy(pos).addScaledVector(d, -0.25);
      T = this.chargeTarget(b_.clone(), d.clone(), 1.2);
      if (T) T = { ...T, point: T.point.clone(), normal: T.normal.clone() };
    }
    let p = resolve(T ? T.panel : o.panel);
    const dd = dir || (T ? T.normal.clone().negate() : p ? vec(p.N, new V()).negate() : new V(0, -1, 0)),
      w = T?.w ?? o.w ?? 1.2,
      h = T?.h ?? o.h ?? 2.15,
      op = p && T && T.opening ? opens.get(T.opening.id) : null;
    if (T && o.useTargetPoint !== false && T.point.distanceTo(pos) > 0.6) T = { ...T, u: undefined, v: undefined };
    const finish = (r = 1.9, dmg = 170) => {
      fx.explosion(pos, 0.95, dd);
      jobs.push(() => this.blastProps(pos, r, dmg * pow, dir, true));
      this.shakeCeiling(pos, 4.5);
    };
    // ---- things that are not a wall or floor
    if (T && !p) {
      const n = T.normal;
      if (T.prop) {
        const pr = S.props.find(q => q.def === T.prop || q.id === T.prop.id);
        if (pr) {
          const L = [];
          for (let k = pr.first; k < pr.first + pr.count; k++)
            if (S.alive[k] && !(S.flags[k] & FLAG.PERM)) {
              const c = k * 3,
                e = Math.hypot(S.c[c] - pos.x, S.c[c + 1] - pos.y, S.c[c + 2] - pos.z) - S.lod[k] / 2;
              if (e < 1.3) L.push([e, k]);
            }
          L.sort((a, b) => a[0] - b[0]);
          let i = 0;
          const go = () => {
            for (let m = 0; m < 5 && i < L.length; i++) {
              const k = L[i][1];
              if (!S.alive[k]) continue;
              m++;
              const c = k * 3;
              KDIR.set(S.c[c] - pos.x + dd.x * 0.6, S.c[c + 1] - pos.y + 0.35, S.c[c + 2] - pos.z + dd.z * 0.6).normalize();
              breakPart(k, KDIR, 6);
            }
            if (i < L.length) jobs.push(go);
          };
          go();
        }
        const back =
          Math.abs(dd.y) < 0.7 &&
          cast(pos.x, pos.y, pos.z, dd.x, 0, dd.z, 1.0, F.NOPROPS) &&
          (R.what === 1 || R.what === 5) &&
          !W.P[R.item].perm &&
          W.P[R.item].wall
            ? W.P[R.item]
            : null;
        if (back) {
          const at = pos.clone().addScaledVector(dd, R.t);
          jobs.push(() => this.breach(at, { ...o, target: undefined, panel: back, w: 1.2, h: 2.15, u: undefined, v: undefined }, pow, dd, low, maxP));
        } // furniture against a wall: both go
        finish(1.7, 210);
        if (!back) jobs.push(() => this.blastWalls(pos, 0.55, pow, maxP));
        jobs.push(() => fx.haze(pos.clone(), 0.8, low ? 4 : 8, 5));
        return;
      }
      const sf = T.surface;
      if (T.stair) this.stairHit(pos, dd);
      this.crater(pos, n, sf, T.solid ? (sf === 'grass' ? 0.5 : 0.62) : 0.7, T.stair || T.solid);
      finish(1.9, 190);
      jobs.push(() => fx.haze(pos.clone(), 0.8, low ? 4 : 8, 6, sf === 'grass' || sf === 'dirt' ? [0.5, 0.42, 0.32] : undefined));
      jobs.push(() => this.blastWalls(pos, 0.5, pow, maxP));
      return;
    }
    // ---- cover in an opening: clear it
    if (!p) {
      for (const q of opens.values())
        if (q.barr && q.barr.on) {
          pt(q.p, (q.u0 + q.u1) / 2, (q.v0 + q.v1) / 2, 0, a_);
          if (a_.distanceTo(pos) < 1.5) {
            smashBarr(q, dd, 99, 0, 6);
            if (q.glass) shatter(q, dd.clone());
            break;
          }
        }
      finish();
      return;
    }
    if (op && op.kind !== 'hatch') {
      this.clearOpening(op, dd);
      for (let i = 0; i < 6; i++) {
        pt(p, op.u0 + rnd() * op.w, op.v0 + rnd() * op.h, 0, a_);
        fx.dust(a_, dd, 1.5, [0.75, 0.62, 0.45], 0.6, 6, 1.5);
      }
      finish();
      return;
    }
    // ---- permanent masonry: a deep scar
    if (p.perm) {
      this.crater(pos, T ? T.normal : dd.clone().negate(), p.skin[T ? (T.side ?? 0) : 0].surface, 0.75, false);
      finish();
      jobs.push(() => fx.haze(pos.clone().addScaledVector(dd, -0.5), 0.9, low ? 4 : 9, 6, [0.7, 0.68, 0.64]));
      return;
    }
    const qx = pos.x - p.O[0],
      qy = pos.y - p.O[1],
      qz = pos.z - p.O[2];
    let u = T?.u ?? o.u ?? qx * p.U[0] + qy * p.U[1] + qz * p.U[2],
      v = T?.v ?? o.v ?? qx * p.V[0] + qy * p.V[1] + qz * p.V[2];
    let v0 = v - h / 2,
      v1 = v + h / 2,
      u0 = u - w / 2,
      u1 = u + w / 2;
    if (p.wall) {
      if (v0 < 0.45) {
        v1 = Math.min(Math.max(v1, h), p.topFree ? p.h + 0.2 : p.h - 0.12);
        v0 = -0.12;
      }
    }
    const hop = op || p.openings.find(q => q.kind === 'hatch' && u > q.u0 - 0.15 && u < q.u1 + 0.15 && v > q.v0 - 0.15 && v < q.v1 + 0.15);
    if (hop && hop.kind === 'hatch') {
      u = (hop.u0 + hop.u1) / 2;
      u0 = hop.u0 - 0.02;
      u1 = hop.u1 + 0.02;
      v0 = hop.v0 - 0.02;
      v1 = hop.v1 + 0.02;
    }
    const list = this.coplanar(p);
    let steelP = null;
    for (const c of list) {
      const s = c.q.steel;
      if (s && s.on && !s.holed) {
        const r = c.map(u0, v0, u1, v1);
        if (r[2] > s.u0 && r[0] < s.u1 && r[3] > s.v0 && r[1] < s.v1) {
          steelP = c.q;
          break;
        }
      }
    }
    const hard = o.hard || (steelP && steelP.steel.bent),
      buckle = steelP && !hard;
    if (buckle) this.bendSteel(steelP, pos, dd);
    if (buckle) {
      const q = steelP,
        st = q.steel,
        b = st.bent,
        side = st.side,
        into = (b.d > 0 ? 1 : 0) === side;
      if (into && !st.hatch) {
        hole(q, side, b.u, b.v, 1.14, 0.06, 80, 0.02, true);
        hole(q, 1 - side, b.u, b.v, 0, 0.75, 100, 0.12, false);
        killTimber(q, (x, y, hl) => (Math.hypot(x - b.u, y - b.v) - hl * 0.6 < 0.9 ? 1 : 0), dd, 0.6);
      }
    }
    if (hop && !buckle) for (const k of this.hatchParts(hop)) breakPart(k, dd, 5);
    // a charge beside a door or window takes the strip of wall between them with it
    if (p.wall)
      for (const c of list)
        for (const g of c.q.openings) {
          const [a, b2] = c.back(g.u0, g.u1),
            [e, f] = c.backV(g.v0, g.v1);
          if (f < v0 + 0.3 || e > v1 - 0.3) continue;
          if (a >= u1 && a - u1 < 0.42) u1 = a + 0.03;
          else if (b2 <= u0 && u0 - b2 < 0.42) u0 = b2 - 0.03;
          else if (a > u1 || b2 < u0) continue;
          if (!buckle && Math.min(b2, u1) - Math.max(a, u0) > -0.05) {
            if (g.barr && g.barr.on) smashBarr(g, dd, 99, 0, 6);
            if (g.glass) shatter(g, dd.clone());
            jobs.push(() => this.cutTrim(c, u0, v0, u1, v1, dd));
          }
        }
    const run = c => {
      const q = c.q;
      let [a, cc, b, d] = c.map(u0, v0, u1, v1);
      if (q.perm || b < 0.02 || a > q.w - 0.02 || d < 0.02 || cc > q.h - 0.02) return;
      const st = q.steel && q.steel.on && !(q.steel.hatch && !hop) ? q.steel : null,
        blockd = st && !hard && !st.holed,
        front = dd.x * q.N[0] + dd.y * q.N[1] + dd.z * q.N[2] > 0 ? 1 : 0;
      for (const s of [front, 1 - front]) {
        if (blockd && s !== (st.side === front ? 1 - front : front)) continue;
        const g = s === front ? 0 : 0.09,
          share = (Math.min(b, q.w) - Math.max(a, 0)) / (b - a),
          cut = () =>
            carveTear(
              q,
              s,
              () => {
                const r = stampRect(q.s, s, a - g, cc - g, b + g, d + g, 0.17, 98, 0.075);
                after(q, r, true);
                return r;
              },
              a - 0.25,
              cc - 0.25,
              b + 0.25,
              d + 0.25,
              Math.round(maxP * share * (s === front ? 0.5 : 1)),
              dd.x,
              dd.y,
              dd.z,
              (a + b) / 2,
              (cc + d) / 2,
              5.2,
            );
        cut();
      }
      if (!blockd)
        killTimber(
          q,
          (x, y, hl, ax) =>
            x > a - (ax ? hl * 0.6 : 0.03) && x < b + (ax ? hl * 0.6 : 0.03) && y > cc - (ax ? 0.03 : hl * 0.6) && y < d + (ax ? 0.03 : hl * 0.6)
              ? 1
              : 0,
          dd,
          1.8,
        );
      if (st && hard && !st.holed) {
        st.holed = true;
        stampRect(st.s, 0, a - st.u0, cc - st.v0, b - st.u0, d - st.v0, 0.12, 90, 0.045);
        frameDirty = true;
        for (let i = 0; i < (low ? 5 : 9); i++) {
          pt(q, clamp(a + rnd() * (b - a), 0, q.w), Math.max(0.1, cc) + rnd() * (d - Math.max(0.1, cc)), st.w, a_);
          const z = fx.bodies.small(
            a_.x,
            a_.y,
            a_.z,
            dd.x * 6 * rnd() + rs(),
            rnd() * 2,
            dd.z * 6 * rnd() + rs(),
            0.16,
            layerOf('metal_dark'),
            1,
            16,
            'metal',
            0.15,
          );
          z.hot = 1;
        }
        for (let i = 0; i < 6; i++) {
          const e = i / 6;
          pt(q, a + (b - a) * e, d, st.w, a_);
          fx.sparks(a_, dd, 7, 7, true);
          pt(q, i & 1 ? a : b, cc + (d - cc) * e, st.w, a_);
          fx.sparks(a_, dd, 7, 7, true);
        }
      }
      if (!blockd)
        tryBeam(
          q,
          clamp((a + b) / 2, 0.05, q.w - 0.05),
          clamp((cc + d) / 2, 0.05, q.h - 0.05),
          (Math.min(b, q.w) - Math.max(a, 0)) / 2 - 0.03,
          (Math.min(d, q.h) - Math.max(cc, 0)) / 2 - 0.03,
        );
    };
    list.sort((a, b) => (b.q === p) - (a.q === p));
    for (const c of list) run(c);
    // blast out of both faces, dust that hangs in the light
    const uw = u1 - u0;
    for (let i = 0; i < (low ? 7 : 12); i++) {
      pt(p, u0 + rnd() * uw, v0 + rnd() * (v1 - v0), 0, a_);
      if (!buckle) fx.dust(a_, dd, 1.6, undefined, 0.75, 6.5, 1.9);
      if (buckle || i % 3 === 0) fx.dust(a_, n_.copy(dd).negate(), 1, undefined, 0.5, 3, 1.3);
    }
    const inn = buckle ? -1.1 : 1.3;
    jobs.push(() => fx.haze(pos.clone().addScaledVector(dd, inn), 1.1, low ? 7 : 13, 8, undefined, buckle ? null : dd));
    fx.debris(pos, a_.copy(dd).multiplyScalar(buckle ? -3 : 5), {
      layer: p.skin[0].core,
      size: 0.07,
      count: low ? 9 : 20,
      life: 14,
      surface: p.skin[0].surface,
    });
    fx.flutter(pos, dd, low ? 7 : 14, 'paper');
    if (p.type === 'exterior') fx.flutter(pos, dd, low ? 5 : 9, 'wool');
    if (p.wall)
      for (const s of [1, -1])
        jobs.push(() => {
          const x = pos.x + p.N[0] * s * (0.75 + rnd() * 0.3),
            z = pos.z + p.N[2] * s * (0.75 + rnd() * 0.3),
            y = floorAt(x, z, pos.y);
          if (y > -99)
            for (let i = 0; i < 2; i++) fx.decal('dust', a_.set(x + rs() * 0.4, y, z + rs() * 0.4), UPV, 0.6 + rnd() * 0.3, { alpha: 0.8 });
        });
    if (!buckle) this.clearPath(pos, p, uw, h, dd);
    finish();
  },
  // every panel continuing p's plane, with maps between their coordinates
  coplanar(p) {
    const out = [];
    for (const q of W.P) {
      if ((q.perm && q !== p) || Math.abs(q.N[0] * p.N[0] + q.N[1] * p.N[1] + q.N[2] * p.N[2]) < 0.99) continue;
      const dx = q.O[0] - p.O[0],
        dy = q.O[1] - p.O[1],
        dz = q.O[2] - p.O[2];
      if (Math.abs(dx * p.N[0] + dy * p.N[1] + dz * p.N[2]) > 0.12) continue;
      if (Math.hypot(q.C[0] - p.C[0], q.C[1] - p.C[1], q.C[2] - p.C[2]) > q.rad + p.rad + 1.5) continue;
      const ou = dx * p.U[0] + dy * p.U[1] + dz * p.U[2],
        ov = dx * p.V[0] + dy * p.V[1] + dz * p.V[2],
        su = q.U[0] * p.U[0] + q.U[1] * p.U[1] + q.U[2] * p.U[2],
        sv = q.V[0] * p.V[0] + q.V[1] * p.V[1] + q.V[2] * p.V[2];
      if (Math.abs(su) < 0.9) continue;
      const S2 = (a, b) => (a < b ? [a, b] : [b, a]);
      out.push({
        q,
        map: (u0, v0, u1, v1) => {
          const [a, b] = S2((u0 - ou) * su, (u1 - ou) * su),
            [c, d] = S2((v0 - ov) * sv, (v1 - ov) * sv);
          return [a, c, b, d];
        },
        back: (a, b) => S2(ou + a * su, ou + b * su),
        backV: (a, b) => S2(ov + a * sv, ov + b * sv),
      });
    }
    return out;
  },
  clearOpening(op, dd) {
    if (op.barr && op.barr.on) smashBarr(op, dd, 99, 0, 6);
    if (op.glass) {
      shatter(op, dd.clone());
      op.glass.bars = false;
      const s = op.glass.s;
      fill(s, 0, 0, s.cols - 1, s.rows - 1, 255, 255);
    }
    const t = S.props.find(q => q.def.opening === op.id && q.type === 'trim');
    if (t) for (let k = t.first; k < t.first + t.count; k++) if (S.alive[k] && (S.def[k].edge || rnd() < 0.35)) breakPart(k, dd, 4);
  },
  // trim pieces whose wall strip is being blown away
  cutTrim(c, u0, v0, u1, v1, dd) {
    const q = c.q,
      [a, b, e, f] = c.map(u0, v0, u1, v1);
    for (const k of q.parts) {
      const H = S.def[k].hold;
      if (!S.alive[k] || !H) continue;
      const x0 = Math.max(a, H[1] - H[3] / 2),
        x1 = Math.min(e, H[1] + H[3] / 2),
        y0 = Math.max(b, H[2] - H[4] / 2),
        y1 = Math.min(f, H[2] + H[4] / 2);
      if (x1 <= x0 || y1 <= y0) continue;
      if ((x1 - x0) * (y1 - y0) > 0.3 * H[3] * H[4]) breakPart(k, dd, 4.5);
    }
  },
  blastWalls(pos, r, pow, maxP) {
    for (const p of W.P) {
      if (p.perm || (p.steel && p.steel.on)) continue;
      const x = pos.x - p.O[0],
        y = pos.y - p.O[1],
        z = pos.z - p.O[2],
        w = x * p.N[0] + y * p.N[1] + z * p.N[2],
        u = x * p.U[0] + y * p.U[1] + z * p.U[2],
        v = x * p.V[0] + y * p.V[1] + z * p.V[2],
        d = Math.max(0, Math.abs(w) - p.hw);
      if (d > r * 1.3 || u < -r || v < -r || u > p.w + r || v > p.h + r) continue;
      const f = w > 0 ? 0 : 1,
        nd = w > 0 ? -1 : 1;
      for (const s of [f, 1 - f]) {
        const R0 = r * 1.3 * p.skin[s].res.blast * (s === f ? 1 : 0.85),
          c2 = R0 * R0 - d * d;
        if (c2 <= 0.01) continue;
        const q = Math.sqrt(c2);
        carveTear(
          p,
          s,
          () => {
            const n = stamp(p.s, s, u, v, q * 0.8, q * 0.5 + 0.12, 112, 0.07);
            after(p, n, true);
            return n;
          },
          u - q * 1.4,
          v - q * 1.4,
          u + q * 1.4,
          v + q * 1.4,
          Math.round(maxP * 0.4),
          p.N[0] * nd,
          p.N[1] * nd,
          p.N[2] * nd,
          u,
          v,
          4,
        );
      }
    }
  },
  // lasting scar on something that never opens: scorch, broken rim, exposed rebar or soil. Boxes live in the timber batch.
  crater(pos, n, surface, size, smallOnes) {
    const low = G.q.tier === 'low',
      leafy = surface === 'grass' && smallOnes,
      L =
        {
          concrete: 'concrete',
          grass: 'dirt',
          dirt: 'dirt',
          brick: 'brick_core',
          wood: 'stud',
          metal: 'metal_dark',
          tile: 'concrete',
          drywall: 'gypsum',
        }[surface] || 'concrete',
      lay = layerOf(L),
      kind = surface === 'grass' ? 'dirt' : surface;
    if (cast(pos.x + n.x * 0.35, pos.y + n.y * 0.35, pos.z + n.z * 0.35, -n.x, -n.y, -n.z, 0.9, F.NOGLASS))
      a_.set(pos.x + n.x * (0.35 - R.t), pos.y + n.y * (0.35 - R.t), pos.z + n.z * (0.35 - R.t));
    else a_.copy(pos);
    const X = a_.x,
      Y = a_.y,
      Z = a_.z,
      at = new V(X, Y, Z),
      t1 = new V(),
      t2 = new V();
    if (Math.abs(n.y) > 0.9) t1.set(1, 0, 0);
    else t1.set(-n.z, 0, n.x).normalize();
    t2.copy(n).cross(t1);
    for (let i = 0; i < 3; i++) fx.burst(kind, at, n, { scale: 2.4 });
    if (leafy) {
      for (let i = 0; i < 4; i++) fx.burst('grass', at, n, { scale: 2.6 });
      fx.debris(at, n.clone().multiplyScalar(4), { layer: 'leaves', size: 0.09, count: low ? 8 : 16, life: 14 });
      return;
    }
    fx.decal('scorch', at, n, size * 1.25, { force: true });
    if (surface !== 'metal')
      fx.decal('pit', at, n, size * 0.85, {
        force: true,
        tint:
          surface === 'grass' || surface === 'dirt'
            ? [0.36, 0.25, 0.16]
            : surface === 'brick'
              ? [0.62, 0.3, 0.2]
              : surface === 'wood'
                ? [0.75, 0.52, 0.3]
                : [0.72, 0.69, 0.64],
      });
    const q = new THREE.Quaternion(),
      e = new THREE.Euler();
    const put = (x, y, z, sx, sy, sz, l, tint, jit) => {
      if (scars.length > 230) scars.shift();
      q.setFromEuler(e);
      scars.push([x, y, z, sx, sy, sz, q.x, q.y, q.z, q.w, l, tint, jit, rnd(), 0, null]);
    };
    const m = surface === 'metal' ? 0 : low ? 9 : 15;
    for (let i = 0; i < m; i++) {
      const a = (i / m) * 6.283 + rs() * 0.25,
        r = size * (0.46 + rnd() * 0.2),
        g = 0.05 + rnd() * 0.085;
      e.set(rs() * 3, rs() * 3, rs() * 3);
      const cx = X + (t1.x * Math.cos(a) + t2.x * Math.sin(a)) * r,
        cy = Y + (t1.y * Math.cos(a) + t2.y * Math.sin(a)) * r,
        cz = Z + (t1.z * Math.cos(a) + t2.z * Math.sin(a)) * r;
      if (!cast(cx + n.x * 0.2, cy + n.y * 0.2, cz + n.z * 0.2, -n.x, -n.y, -n.z, 0.3, F.NOGLASS)) continue;
      put(cx + n.x * g * 0.18, cy + n.y * g * 0.18, cz + n.z * g * 0.18, g * 1.5, g, g * 1.1, lay, 0.8 + rnd() * 0.35, 0.6);
    }
    if (surface === 'concrete' || surface === 'tile')
      for (let i = 0; i < 5; i++) {
        const ax = i < 3 ? t1 : t2,
          o = i < 3 ? (i - 1) * 0.17 : (i - 3.5) * 0.24,
          ot = i < 3 ? t2 : t1;
        q.setFromUnitVectors(
          XV,
          tq
            .copy(ax)
            .addScaledVector(n, rs() * 0.12)
            .normalize(),
        );
        if (scars.length > 230) scars.shift();
        scars.push([
          X + ot.x * o + n.x * 0.02,
          Y + ot.y * o + n.y * 0.02,
          Z + ot.z * o + n.z * 0.02,
          size * (0.62 + rnd() * 0.25),
          0.017,
          0.017,
          q.x,
          q.y,
          q.z,
          q.w,
          layerOf('metal_dark'),
          1.5,
          0,
          rnd(),
          0,
          null,
        ]);
      }
    fx.debris(at.addScaledVector(n, 0.08), t1.copy(n).multiplyScalar(4.5), { layer: L, size: 0.08, count: low ? 8 : 16, life: 20, surface });
    frameDirty = true;
  },
  stairHit(pos, dd) {
    for (const pr of S.props) {
      if (pr.type !== 'stair' || Math.hypot(pr.x - pos.x, pr.y - pos.y, pr.z - pos.z) > pr.r + 1) continue;
      for (let k = pr.first; k < pr.first + pr.count; k++) {
        if (!S.alive[k] || S.surf[k] === 'concrete' || S.def[k].rot) continue;
        const c = k * 3;
        if (
          Math.abs(S.c[c + 1] - pos.y) > 0.42 ||
          Math.hypot(clamp(pos.x, S.c[c] - S.h[c], S.c[c] + S.h[c]) - pos.x, clamp(pos.z, S.c[c + 2] - S.h[c + 2], S.c[c + 2] + S.h[c + 2]) - pos.z) >
            0.34
        )
          continue;
        removePart(k, true);
        const ax = S.h[c] > S.h[c + 2] ? 0 : 2,
          H = S.h[c + ax],
          P0 = ax ? pos.z : pos.x; // jagged stubs stay at both ends, the ramp stays walkable
        for (const s of [-1, 1]) {
          const end = S.c[c + ax] + s * H,
            L = Math.max(0.08, (end - P0) * s - 0.3 - rnd() * 0.2),
            b = [S.c[c], S.c[c + 1], S.c[c + 2]];
          if (L > H * 2) continue;
          b[ax] = end - (s * L) / 2;
          const z = [S.h[c] * 2, S.h[c + 1] * 2, S.h[c + 2] * 2];
          z[ax] = L;
          scars.push([b[0], b[1], b[2], z[0], z[1], z[2], 0, 0, 0, 1, S.layer[k], 0.95, 0, rnd(), 0, null]);
          b[ax] = end - s * (L + 0.04);
          z[ax] = 0.12;
          for (let i = 0; i < 2; i++) {
            const y = b.slice(),
              g = z.slice();
            g[ax ? 0 : 2] *= 0.4;
            y[ax ? 0 : 2] += (i - 0.5) * z[ax ? 0 : 2] * 0.5;
            scars.push([y[0], y[1], y[2], g[0], g[1] * 0.8, g[2], 0, 0, 0, 1, layerOf('stud'), 1.05, 0.7, rnd(), 0, null]);
          }
        }
        a_.set(S.c[c], S.c[c + 1], S.c[c + 2]);
        a_.setComponent(ax, P0);
        fx.debris(a_, b_.set(-dd.x * 2, 3, -dd.z * 2), { layer: S.layer[k], size: 0.12, count: 2, life: 16, surface: 'wood' });
      }
    }
    frameDirty = true;
  },
  // first ordinary charge on steel: the plate bows in, welds pop. The next one opens it
  bendSteel(p, pos, dd) {
    const st = p.steel,
      x = pos.x - p.O[0],
      y = pos.y - p.O[1],
      z = pos.z - p.O[2],
      u = clamp(x * p.U[0] + y * p.U[1] + z * p.U[2], st.u0 + 0.3, st.u1 - 0.3),
      v = clamp(x * p.V[0] + y * p.V[1] + z * p.V[2], st.v0 + 0.3, st.v1 - 0.3),
      sg = dd.x * p.N[0] + dd.y * p.N[1] + dd.z * p.N[2] > 0 ? 1 : -1;
    st.k = 1;
    st.t = 9;
    st.bent = { u, v, r: st.hatch ? 0.4 : 0.56, d: 0.215 * sg };
    for (const q of st.quads) dyn.release(q);
    st.quads.length = 0;
    const nx = Math.min(9, Math.max(4, Math.round((st.u1 - st.u0) / 0.32))),
      ny = st.hatch ? 4 : 8;
    for (let i = 0; i < nx * ny; i++) st.quads.push(dyn.alloc());
    st.nx = nx;
    st.ny = ny;
    this.poseBent(p);
    stamp(st.s, 0, u - st.u0, v - st.v0, 0, 0.75, 60, 0.12);
    for (let i = 0; i < 4; i++) stamp(st.s, 0, u - st.u0 + rs() * 0.1, v - st.v0 + (i - 1.5) * 0.11, 0.012 + rnd() * 0.02, 0.05, 60, 0.02);
    pt(p, u, v, st.w, a_);
    vec(p.N, n_).multiplyScalar(-sg);
    const at = a_.clone(),
      nn2 = n_.clone();
    fx.sparks(at, nn2, 26, 9, true);
    fx.burst('metal', at, nn2, { scale: 2.6 });
    fx.decal('scorch', b_.copy(at).addScaledVector(nn2, 0.01), nn2, 0.85, { force: true });
    fx.decal('crack', b_, nn2, 0.42, { force: true });
    for (let i = 0; i < 4; i++) {
      pt(p, u + rs() * 0.6, v + rs() * 0.7, st.w, a_);
      fx.sparks(a_, nn2, 7, 7);
    }
    fx.debris(at, nn2.multiplyScalar(4), { layer: 'metal_dark', size: 0.045, count: 6, life: 16, surface: 'metal' });
    frameDirty = true;
    G.shadow.dirty = true;
    world.version++;
    G.emit('impact', { point: at, normal: vec(p.N, new V()), surface: 'metal', energy: 3, dir: dd, clang: true });
    changedAt(p, st.u0, st.v0, st.u1, st.v1, true);
  },
  poseBent(p) {
    const st = p.steel,
      sg = st.side ? -1 : 1,
      l = layerOf('steel_reinforce'),
      md = layerOf('metal_dark'),
      W2 = st.u1 - st.u0,
      H = st.v1 - st.v0,
      A = dyn.a,
      nrm = new V(),
      m = { s: st.s, ch: 0, layer: l, core: md, back: md, thick: 0.035, uvx: -st.u0 / 2, uvy: -st.v0 / 2, eao: null, du: -st.u0, dv: -st.v0 };
    for (let j = 0; j < st.ny; j++)
      for (let i = 0; i < st.nx; i++) {
        const q = st.quads[j * st.nx + i];
        if (q < 0) continue;
        const a = st.u0 + (W2 * i) / st.nx,
          b = st.u0 + (W2 * (i + 1)) / st.nx,
          c = st.v0 + (H * j) / st.ny,
          d = st.v0 + (H * (j + 1)) / st.ny;
        writeQuad(dyn, q, p.O, p.U, p.V, p.N, st.w, sg, a, c, b, d, m, 0, 0);
        const us = sg > 0 ? [a, b, b, a] : [b, a, a, b],
          vs = [c, c, d, d];
        for (let k = 0; k < 4; k++) {
          const o = (q * 4 + k) * 27,
            w = dentAt(st, us[k], vs[k]),
            gu = (dentAt(st, us[k] + 0.03, vs[k]) - dentAt(st, us[k] - 0.03, vs[k])) / 0.06,
            gv = (dentAt(st, us[k], vs[k] + 0.03) - dentAt(st, us[k], vs[k] - 0.03)) / 0.06;
          for (let e = 0; e < 3; e++) A[o + e] += p.N[e] * w;
          nrm
            .set(p.N[0] - p.U[0] * gu - p.V[0] * gv, p.N[1] - p.U[1] * gu - p.V[1] * gv, p.N[2] - p.U[2] * gu - p.V[2] * gv)
            .normalize()
            .multiplyScalar(sg);
          {
            const f = Math.max(0.02, Math.min(1.75, (w / st.bent.d) * 1.9 - 0.12)),
              e = -Math.log(f) / 5;
            A[o + 9] = e;
            A[o + 10] = A[o + 11] = A[o + 12] = 9;
          }
          A[o + 3] = nrm.x;
          A[o + 4] = nrm.y;
          A[o + 5] = nrm.z;
        }
        dyn.touch(q);
      }
  },
  hatchParts(op) {
    const pr = S.props.find(p => p.def.opening === op.id && p.type === 'hatch'),
      out = [];
    if (pr) for (let k = pr.first; k < pr.first + pr.count; k++) if (S.alive[k] && S.def[k].hatch) out.push(k);
    return out;
  },
  blastProps(pos, r, dmg, dir, breach) {
    // furniture and trim take the blast by distance, shielded by walls that still stand
    const hit = [];
    for (const p of S.props) {
      if (!p.alive) continue;
      const d = Math.hypot(p.x - pos.x, p.y - pos.y, p.z - pos.z);
      if (d > r + p.r) continue;
      let sh = 1;
      if (
        !breach &&
        d > 0.3 &&
        cast(pos.x, pos.y, pos.z, (p.x - pos.x) / d, (p.y - pos.y) / d, (p.z - pos.z) / d, Math.max(0.05, d - p.r * 0.8), F.NOPROPS | F.NOGLASS)
      )
        sh = 0.35;
      for (let k = p.first; k < p.first + p.count; k++) {
        if (!S.alive[k] || S.flags[k] & FLAG.PERM) continue;
        const c = k * 3;
        let x = S.c[c] - pos.x,
          y = S.c[c + 1] - pos.y,
          z = S.c[c + 2] - pos.z;
        let e = Math.hypot(x, y, z) || 0.01;
        const q = Math.max(0, e - S.lod[k] * 0.35);
        if (q > r) continue;
        hit.push({ k, d: q, x: x / e, y: y / e, z: z / e, dmg: dmg * (1 - q / r) * sh });
      }
    }
    hit.sort((a, b) => a.d - b.d);
    let budget = G.q.tier === 'low' ? 14 : 30,
      i = 0;
    const quiet = quietProps,
      batch = () => {
        const keep = quietProps;
        quietProps = quiet;
        for (let m = 0; m < 5 && i < hit.length; i++) {
          const h = hit[i];
          if (!S.alive[h.k]) continue;
          S.hp[h.k] -= h.dmg;
          if (S.hp[h.k] > 0) continue;
          m++;
          if (budget-- > 0) breakPart(h.k, KDIR.set(h.x, h.y * 0.6 + 0.25, h.z), 3 + 3 * (1 - h.d / r));
          else if (removePart(h.k)) {
            tellBroken(h.k);
            orphans(h.k);
          }
        }
        quietProps = keep;
        if (i < hit.length) jobs.push(batch);
      };
    batch(); // a few per slice: a kitchen is 200 parts
  },
  shakeCeiling(pos, r) {
    const n = G.q.tier === 'low' ? 5 : 10;
    for (let i = 0; i < n; i++) {
      const x = pos.x + rs() * r,
        z = pos.z + rs() * r;
      if (cast(x, pos.y + 0.3, z, 0, 1, 0, 3.4, F.NOPROPS) && R.what === 1) {
        const y = pos.y + 0.3 + R.t - 0.03;
        fx.grit(x, y, z, 5);
      }
    }
  },
  // ------------------------------------------------ hands and hammers
  // boards: only a blow at boards counts (there is a hole where he looks, and planks still around it)
  melee(o, dir, power = 1, boards = false) {
    const h = raycast(o, dir, 2.1),
      pane = h?._w === 3 && h._o.barr?.on ? h._o : null; // glass with boards right behind it: one blow does for both
    for (const q of opens.values()) {
      if (!q.barr || !q.barr.on) continue;
      const p = q.p,
        dn = dir.x * p.N[0] + dir.y * p.N[1] + dir.z * p.N[2];
      if (Math.abs(dn) < 0.1) continue;
      const k = (q.barr.w - (o.x * p.N[0] + o.y * p.N[1] + o.z * p.N[2] - p.dO)) / dn;
      if (k <= 0 || k > (h && q !== pane ? h.dist : 2.1)) continue;
      const x = o.x + dir.x * k - p.O[0],
        y = o.y + dir.y * k - p.O[1],
        z = o.z + dir.z * k - p.O[2],
        a = x * p.U[0] + y * p.U[1] + z * p.U[2],
        b = x * p.V[0] + y * p.V[1] + z * p.V[2];
      if (a > q.u0 && a < q.u1 && b > q.v0 && b < q.v1) {
        // swing lands on the barricade even where a board is already gone
        if (q === pane) shatter(pane, dir, h.u, h.v);
        const m = (q !== pane && h) || (melHit ||= { point: new V(), normal: new V() });
        m.dist = k;
        m.point.copy(o).addScaledVector(dir, k);
        m.normal.copy(dir).negate();
        m.kind = 'barricade';
        m.surface = 'wood';
        m._w = 4;
        m._o = q;
        m.v = b;
        m.u = a;
        m.panel = p.def;
        m.opening = q.id;
        say(m, { dir, energy: 1 });
        smashBarr(q, dir, Math.ceil(q.barr.N / 3) * (power > 2 ? 2 : 1), ((b - q.v0) / q.h) * q.barr.N, 3);
        return m;
      }
    }
    if (!h || boards) return null;
    const q = h._w,
      info = { dir, energy: 0.8 + power * 0.3 };
    if (q !== 1 || power < 2) say(h, info);
    if (q === 4) {
      const op = h._o;
      smashBarr(op, dir, Math.ceil(op.barr.N / 3) * (power > 2 ? 2 : 1), ((h.v - op.v0) / op.h) * op.barr.N, 3);
      return h;
    }
    if (q === 3) {
      shatter(h._o, dir, h.u, h.v);
      return h;
    }
    if (q === 6) {
      hurtPart(h._i - W.NB, 45 * power + 15, KDIR.copy(dir), 3 + power);
      fx.burst(h.surface, h.point, h.normal, { scale: 1.2 });
      return h;
    }
    if (q === 5) {
      fx.burst('metal', h.point, h.normal, { scale: 1.4 });
      return h;
    }
    if (q === 2) {
      const l = h._l;
      l.hp[h._s] -= 0.4 * power;
      if (l.hp[h._s] <= 0) {
        l.hp[h._s] = 0.01;
        breakSeg(W.P[h._i], l, h._s, dir, 1.4);
      }
      fx.burst('wood', h.point, h.normal, { scale: 1.3 });
      if (power < 2) return h;
    }
    if (q === 7 || q === 8) {
      fx.burst(h.surface, h.point, h.normal, { scale: 1.2 });
      return h;
    }
    const p = W.P[h._i];
    if (p.perm) {
      fx.burst('concrete', h.point, h.normal, { scale: 1.2 });
      return h;
    }
    const s = h.side === 'B' ? 1 : 0,
      k = p.skin[s],
      heavy = power >= 2;
    say(h, info);
    const D = dir,
      bash = (si, r, pc) => {
        const m = p.skin[si];
        if (m.res.wear) {
          const a = m.kind === 'brick' ? 62 : 95;
          return hole(p, si, h.u, h.v, 0, 0.3, (a * power) / 2, 0.05, true);
        }
        return carveTear(
          p,
          si,
          () => {
            const n = stamp(p.s, si, h.u, h.v, r, 0.12, 100, 0.05);
            after(p, n, heavy);
            return n;
          },
          h.u - r - 0.1,
          h.v - r - 0.1,
          h.u + r + 0.1,
          h.v + r + 0.1,
          pc,
          D.x,
          D.y,
          D.z,
          h.u,
          h.v,
          3.2,
        );
      };
    if (heavy) {
      bash(s, 0.2, 2);
      if (!(p.steel && p.steel.on)) {
        if (sample(p.s, s, clamp(h.u, 0, p.w), clamp(h.v, 0, p.h)) >= 127) {
          bash(1 - s, 0.21, 3);
          killTimber(p, (x, y, hl) => (Math.abs(x - h.u) < 0.2 && Math.abs(y - h.v) < hl + 0.12 ? 1 : 0), dir, 1.6, 0.6);
        }
      }
      fx.dust(h.point, dir, 5, k.kind === 'brick' ? [0.74, 0.44, 0.3] : undefined, 0.45, 3, 1.3);
      fx.dust(h.point, h.normal, 3, undefined, 0.3, 1.6, 1);
      fx.debris(h.point, a_.copy(dir).multiplyScalar(3), { layer: k.core, size: 0.055, count: 5, surface: k.surface });
      tryBeam(p, h.u, h.v, 0.17);
    } else {
      if (k.res.wear) fx.burst(k.surface, h.point, h.normal, { scale: 1 });
      else {
        hole(p, s, h.u, h.v, 0.055 * power, 0.13, 92, 0.03);
        fx.burst(k.surface, h.point, h.normal, { scale: 1.5 });
      }
    }
    return h;
  },
  // ------------------------------------------------ fortification
  aimTarget(o, dir, max = 2.3) {
    if (!this.ready) return null;
    let hit = cast(o.x, o.y, o.z, dir.x, dir.y, dir.z, max, 0);
    if (hit && R.what === 6) {
      const q = S.props[S.prop[R.item - W.NB]];
      if (!(q.def.gen && q.def.opening)) hit = cast(o.x, o.y, o.z, dir.x, dir.y, dir.z, max, 2);
    }
    const T = aimOut;
    let lim = hit ? R.t : max,
      p = null,
      u = 0,
      v = 0,
      side = 0,
      op = null,
      t = lim;
    const what = hit ? R.what : 0,
      item = R.item;
    if (what === 1 || what === 2 || what === 5 || what === 3 || what === 4) {
      p = W.P[item];
      u = R.u;
      v = R.v;
      side = R.side;
      if (what === 3 || what === 4) {
        op = R.o;
      }
    } else if (what === 6) {
      const pr = S.props[S.prop[item - W.NB]];
      if (pr.def.gen && pr.def.opening) {
        op = opens.get(pr.def.opening);
        p = op.p;
      } else if (pr.type !== 'post') return null;
    } else if (what > 6) return null;
    if (!op)
      for (const q of opens.values()) {
        // looking through an empty frame
        const P_ = q.p,
          dn = dir.x * P_.N[0] + dir.y * P_.N[1] + dir.z * P_.N[2];
        if (Math.abs(dn) < 0.12) continue;
        const w = o.x * P_.N[0] + o.y * P_.N[1] + o.z * P_.N[2] - P_.dO,
          k = -w / dn;
        if (k <= 0 || k > lim) continue;
        const x = o.x + dir.x * k - P_.O[0],
          y = o.y + dir.y * k - P_.O[1],
          z = o.z + dir.z * k - P_.O[2],
          a = x * P_.U[0] + y * P_.U[1] + z * P_.U[2],
          b = x * P_.V[0] + y * P_.V[1] + z * P_.V[2];
        if (a > q.u0 && a < q.u1 && b > q.v0 && b < q.v1) {
          lim = k;
          t = k;
          op = q;
          p = P_;
        }
      }
    if (!p) return null;
    const dn = dir.x * p.N[0] + dir.y * p.N[1] + dir.z * p.N[2];
    side = dn < 0 ? 0 : 1;
    if (op && what !== 1) {
      const w = o.x * p.N[0] + o.y * p.N[1] + o.z * p.N[2] - p.dO;
      t = Math.abs(dn) > 0.05 ? clamp(-w / dn, 0, max) : t;
    }
    T.point.set(o.x + dir.x * t, o.y + dir.y * t, o.z + dir.z * t);
    const x = T.point.x - p.O[0],
      y = T.point.y - p.O[1],
      z = T.point.z - p.O[2];
    u = x * p.U[0] + y * p.U[1] + z * p.U[2];
    v = x * p.V[0] + y * p.V[1] + z * p.V[2];
    T.normal.set(p.N[0], p.N[1], p.N[2]).multiplyScalar(side ? -1 : 1);
    T.panel = p.def;
    T.opening = op ? op.def : null;
    T.u = u;
    T.v = v;
    T.dist = t;
    T.side = side;
    T.barricaded = !!(op && op.barr && op.barr.on);
    T.reinforced = !!(p.steel && p.steel.on);
    T.inOpening = !!op;
    T.type = op ? (op.kind === 'window' ? 'window' : op.kind === 'hatch' ? 'hatch' : 'door') : p.wall ? 'wall' : 'floor';
    if (op) T.panel = op.kind === 'hatch' || !T.barricaded ? p.def : null;
    T.canReinforce = op ? op.kind === 'hatch' && !p.steel && op.covered && this.hatchParts(op).length > 2 : canSteel(p) && openFrac(p) < 0.4;
    T.canBarricade = !!(op && op.barr && !op.barr.on && op.kind !== 'hatch');
    T.canBreach = op && op.kind !== 'hatch' ? T.barricaded : !p.perm && !T.reinforced;
    lastAim.id = p.id;
    lastAim.side = side;
    lastAim.t = G.time;
    return T;
  },
  // where a breaching charge would sit. Always finds something when any surface is in reach. Reused object: clone what you keep.
  chargeTarget(o, dir, max = 2.4) {
    if (!this.ready) return null;
    const T = chOut,
      d = cd_.copy(dir).normalize();
    let ok = cast(o.x, o.y, o.z, d.x, d.y, d.z, max, 0),
      k = 0; // straight ahead first, then a widening fan
    if (!ok) {
      n_.set(-d.z, 0, d.x);
      if (n_.lengthSq() < 1e-4) n_.set(1, 0, 0);
      n_.normalize();
      b_.copy(n_).cross(d);
      for (; k < FAN.length && !ok; k++) {
        d.copy(dir).normalize().addScaledVector(n_, FAN[k][0]).addScaledVector(b_, FAN[k][1]).normalize();
        ok = cast(o.x, o.y, o.z, d.x, d.y, d.z, max, 0);
      }
      if (!ok) return null;
    }
    const t = R.t;
    let w = R.what,
      item = R.item,
      side = R.side,
      u = R.u,
      v = R.v,
      op = R.o;
    T.hit.set(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t);
    T.point.copy(T.hit);
    T.normal.set(R.nx, R.ny, R.nz);
    T.dist = t;
    T.panel = T.prop = T.solid = T.opening = null;
    T.part = -1;
    T.stair = false;
    T.reinforced = false;
    T.barricaded = false;
    T.u = u;
    T.v = v;
    T.breaks = 'open';
    T.surface = fillHit(chHit, o, d).surface;
    T.w = 1.2;
    T.h = 2.15;
    let p = null,
      solid = w === 7 ? op : null;
    if (w !== 3 && w !== 4) op = null;
    if (w === 6) {
      const i = item - W.NB,
        pr = S.props[S.prop[i]],
        g = pr.def;
      if (S.flags[i] & FLAG.STAIR) T.stair = true;
      else if (g.gen && g.opening) {
        op = opens.get(g.opening);
        p = op.p;
      } else if (g.gen && S.anch[i]) p = S.anch[i].p;
      if (
        !p &&
        !T.stair &&
        cast(T.hit.x, T.hit.y, T.hit.z, d.x, d.y, d.z, 0.28, F.NOPROPS) &&
        (R.what === 1 || R.what === 5) &&
        W.P[R.item].wall &&
        !W.P[R.item].perm
      ) {
        p = W.P[R.item];
        T.hit.addScaledVector(d, R.t);
      }
      /* a picture, plant or shelf on a wall means the wall */ if (!p && !T.stair) {
        T.prop = g;
        T.part = S.pi[i];
        T._k = i;
      }
    } else if (w === 1 || w === 2 || w === 5) p = W.P[item];
    else if (w === 3 || w === 4) p = W.P[item];
    if (p) {
      // a wall, floor, ceiling, roof or something set into one
      const q = o.x * p.N[0] + o.y * p.N[1] + o.z * p.N[2] - p.dO;
      side = q > 0 ? 0 : 1;
      const x = T.hit.x - p.O[0],
        y = T.hit.y - p.O[1],
        z = T.hit.z - p.O[2];
      u = x * p.U[0] + y * p.U[1] + z * p.U[2];
      v = x * p.V[0] + y * p.V[1] + z * p.V[2];
      T.panel = p.def;
      T.surface = p.skin[side].surface;
      T.reinforced = !!(p.steel && p.steel.on && !p.steel.holed);
      const cov =
        op && (op.kind === 'hatch' ? op.covered && this.hatchParts(op).length > 0 : (op.barr && op.barr.on) || (op.glass && !op.glass.broken));
      let off = p.hw;
      if (cov) {
        u = (op.u0 + op.u1) / 2;
        v = (op.v0 + op.v1) / 2;
        T.opening = op.def;
        T.barricaded = !!(op.barr && op.barr.on);
        T.w = Math.min(1.25, op.w);
        T.h = Math.min(2.15, op.h);
        if (op.kind === 'hatch' && !T.reinforced) T.surface = 'wood';
        else if (T.barricaded) {
          T.surface = 'wood';
          off = Math.max(0.05, (side ? -1 : 1) * op.barr.w + 0.04);
        } else if (op.glass) {
          T.surface = 'glass';
          off = 0.05;
        }
        if (op.kind !== 'hatch' && op.h > 2.15) v = Math.max(op.v0 + 1.08, Math.min(op.v1 - 1.08, T.hit.y - p.O[1]));
      } else if (p.wall) {
        const f0 = floorAt(T.hit.x + T.normal.x * 0.3, T.hit.z + T.normal.z * 0.3, o.y - 0.2),
          base = floorInfo.item >= W.NP ? 0 : Math.max(0, f0 - p.O[1]),
          top = this.runTop(p, u, side);
        T.h = Math.min(2.15, Math.max(0.5, top - base));
        T.w = 1.2;
        let b = base;
        if (T.hit.y - p.O[1] > base + 2.35) b = clamp(v - T.h / 2, 0, Math.max(0, top - T.h));
        v = b + T.h / 2;
        u = this.runClamp(p, 0, u, T.w / 2 + 0.02);
      } else {
        T.w = T.h = 1.25;
        if (p.w < 1.3) T.w = p.w;
        if (p.h < 1.3) T.h = p.h;
        u = this.runClamp(p, 0, u, T.w / 2 + 0.03);
        v = this.runClamp(p, 1, v, T.h / 2 + 0.03);
        if (op && op.kind === 'hatch' && T.reinforced) {
          u = (op.u0 + op.u1) / 2;
          v = (op.v0 + op.v1) / 2;
          T.opening = op.def;
        }
      }
      if (T.reinforced && p.steel.side === side) off = p.hw + 0.05;
      pt(p, u, v, (side ? -1 : 1) * off, T.point);
      T.normal.set(p.N[0], p.N[1], p.N[2]).multiplyScalar(side ? -1 : 1);
      T.u = u;
      T.v = v;
      T.side = side;
      T.flat = p.wall ? 'wall' : T.normal.y > 0 ? 'floor' : 'ceiling';
      if (p.slope) T.flat = T.normal.y > 0 ? 'floor' : 'ceiling';
      T.breaks = p.perm ? (T.opening ? 'open' : 'scorch') : T.reinforced ? (p.steel.bent ? 'open' : 'dent') : 'open';
      if (T.reinforced) T.surface = 'metal';
      return T;
    }
    const n = T.normal,
      flat = Math.abs(n.y) > 0.7 ? (n.y > 0 ? 'floor' : 'ceiling') : 'wall';
    if (T.prop) {
      const i = T._k,
        c = i * 3;
      let ext = 0;
      for (let a = 0; a < 3; a++) ext = Math.max(ext, S.h[c + a] * 2);
      T.flat = 'prop';
      T.w = T.h = clamp(ext * 0.8, 0.3, 0.9);
      if (flat === 'wall') {
        const pr = S.props[S.prop[i]];
        T.h = clamp(pr.r * 1.2, 0.3, 1.2);
      }
      T.breaks = 'open';
      return T;
    }
    if (solid) {
      T.solid = solid;
      T.flat = flat;
      const a = Math.abs(n.x) > 0.5 ? 2 : 0;
      T.w = clamp(solid.max[a] - solid.min[a] - 0.05, 0.3, 1.2);
      T.h = clamp(flat === 'wall' ? solid.max[1] - solid.min[1] - 0.05 : solid.max[2] - solid.min[2], 0.3, flat === 'wall' ? 1.6 : 1.25);
      if (flat === 'wall') T.point.y = clamp(T.point.y, solid.min[1] + T.h / 2, Math.max(solid.min[1] + T.h / 2, solid.max[1] - T.h / 2));
      T.point.setComponent(a, clamp(T.point.getComponent(a), solid.min[a] + T.w / 2, Math.max(solid.min[a] + T.w / 2, solid.max[a] - T.w / 2)));
      T.breaks = 'dent';
      return T;
    }
    T.flat = flat;
    T.w = T.h = T.stair ? 0.9 : 1.1;
    T.breaks = T.stair ? 'dent' : 'scorch';
    return T;
  },
  // height of solid wall above u, following a wall panel stacked right on top of a low one (garage door + lintel)
  runTop(p, u) {
    let top = p.h;
    if (p.h >= 2.1) return top;
    pt(p, u, p.h + 0.1, 0, a_);
    for (const q of W.P)
      if (
        q !== p &&
        q.wall &&
        !q.perm &&
        Math.abs(q.N[0] * p.N[0] + q.N[2] * p.N[2]) > 0.99 &&
        Math.abs(a_.x * q.N[0] + a_.z * q.N[2] - (q.O[0] * q.N[0] + q.O[2] * q.N[2])) < 0.2 &&
        a_.x > q.min[0] - 0.01 &&
        a_.x < q.max[0] + 0.01 &&
        a_.z > q.min[2] - 0.01 &&
        a_.z < q.max[2] + 0.01 &&
        q.min[1] < a_.y &&
        q.max[1] > a_.y
      )
        top += q.h;
    return top;
  },
  // keep a charge of half size `half` off the real end of a wall/floor; neighbours in the same plane count as more of the same surface
  runClamp(p, ax, c, half) {
    const L = ax ? p.h : p.w,
      cont = e => {
        pt(p, ax ? p.w / 2 : e, ax ? e : p.h / 2, 0, a_);
        for (const q of W.P) {
          if (q === p || q.perm || Math.abs(q.N[0] * p.N[0] + q.N[1] * p.N[1] + q.N[2] * p.N[2]) < 0.99) continue;
          const x = a_.x - q.O[0],
            y = a_.y - q.O[1],
            z = a_.z - q.O[2];
          if (Math.abs(x * q.N[0] + y * q.N[1] + z * q.N[2]) > 0.12) continue;
          const u = x * q.U[0] + y * q.U[1] + z * q.U[2],
            v = x * q.V[0] + y * q.V[1] + z * q.V[2];
          if (u > -0.02 && v > -0.02 && u < q.w + 0.02 && v < q.h + 0.02) return true;
        }
        return false;
      };
    const lo = cont(-0.15) ? 0 : half,
      hi = cont(L + 0.15) ? L : L - half;
    return lo > hi ? L / 2 : clamp(c, lo, hi);
  },
  sideFor(p, pos) {
    const s = (x, y, z) => ((x - p.O[0]) * p.N[0] + (y - p.O[1]) * p.N[1] + (z - p.O[2]) * p.N[2] > 0 ? 0 : 1);
    if (!p.wall) return p.upSide;
    if (pos) return s(pos.x, pos.y, pos.z);
    if (p.type === 'exterior') return ['brick', 'siding'].includes(p.def.matA) ? 1 : 0;
    if (lastAim.id === p.id && G.time - lastAim.t < 4) return lastAim.side;
    let b = 0,
      bd = 16;
    for (const q of G.ops?.list || []) {
      if (!q.alive || q.team !== 'defend') continue;
      const d = (q.pos.x - p.C[0]) ** 2 + (q.pos.y + 1 - p.C[1]) ** 2 + (q.pos.z - p.C[2]) ** 2;
      if (d < bd) {
        bd = d;
        b = s(q.pos.x, q.pos.y + 1, q.pos.z);
      }
    }
    return b;
  },
  reinforce(x, pos) {
    if (x && typeof x === 'object' && x.hatch) {
      const o = opens.get(x.hatch?.id ?? x.hatch);
      if (!o || o.kind !== 'hatch' || o.p.steel) return false;
      return addSteel(o.p, o.p.upSide, o.u0 - 0.05, o.v0 - 0.05, o.u1 + 0.05, o.v1 + 0.05, true);
    }
    const p = resolve(x);
    if (!p || !canSteel(p)) return false;
    return addSteel(p, this.sideFor(p, pos), 0.01, 0.01, p.w - 0.01, Math.min(p.h - 0.01, p.type === 'exterior' ? 2.74 : p.h - 0.01), false);
  },
  /** now: without the nailing, it was done before anybody looked */
  barricade(id, pos, now) {
    const o = opens.get(id?.id ?? id);
    if (!o || !o.barr || o.kind === 'hatch') return false;
    return placeBarricade(o, this.sideFor(o.p, pos), now);
  },
  removeBarricade(id) {
    const o = opens.get(id?.id ?? id);
    if (!o || !o.barr || !o.barr.on) return false;
    smashBarr(o, null, 99, 0, 0.6);
    return true;
  },
  /** one board out, the one at height y: a hole to look through. -> height of its middle, or null */
  peekHole(id, y, dir) {
    const o = opens.get(id?.id ?? id),
      b = o?.barr;
    if (!b?.on || b.left < Math.max(3, b.N - 2)) return null;
    const i = Math.max(0, Math.min(b.N - 1, Math.floor(((y - o.p.O[1] - o.v0) / o.h) * b.N)));
    if (b.hp[i] > 0) breakBoard(o, i, dir, 1.2);
    return o.p.O[1] + o.v0 + ((i + 0.5) / b.N) * o.h;
  },
  isBarricaded: id => !!opens.get(id)?.barr?.on,
  isReinforced: id => !!byId.get(id)?.steel?.on,
  // damage a part or drop a prop from outside code
  hurtProp(id, part, dmg, dir) {
    const p = S.props.find(q => q.id === id);
    if (p) hurtPart(p.first + part, dmg, dir || UPV, 2);
  },
  breakGlass(id, dir) {
    const o = opens.get(id);
    if (o) shatter(o, dir || null);
  },
  dropPart,
  breakPart,
};
// what the replay (src/replay) needs to show another moment of the round: the drawn state, not the simulation
world.rec = {
  get dyn() {
    return dyn;
  },
  get frame() {
    return frame;
  },
  steels,
  scars,
  slots,
  steelSlots,
  dirty(walls, timber, props) {
    if (walls) idxDirty = castDirty = true;
    if (walls || timber) frameDirty = true;
    if (props) partMesh.dirty = partMesh.sdirty = true;
  },
  draw(cam) {
    updatePanelIndex(cam);
    updatePartMesh(cam);
    updateFrame();
  },
};
export async function initDestruct(map) {
  if (!map?.layout) throw new Error('initDestruct: no layout');
  world.init(map.layout, map.textures, map.LAYERS, map.LAYER_SURFACE);
  G.world = world;
  G.fx = fx;
  return world;
}
