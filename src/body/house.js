// The destructible house as solid ground for the physics: floors, walls with their holes, stairs, furniture, boards and steel.
// The whole house is built a little per frame while nobody fights yet, and stays. When something is shot away, that piece is built again from
// what is left, as soon as a body comes near it.
import { G as D } from '../dw/core/ctx.js';
import { LAYER } from '../dw/physics/world.js';
import { W, floorInfo } from '../destruct/query.js';
import { parts as S } from '../destruct/parts.js';
import { sample, CELL } from '../destruct/mask.js';
import { G } from '../core/ctx.js';
const live = new Map(), // key -> { rec, box }
  dirty = new Set(); // pieces that are not as they were when the round began
let stamp = null,
  sid = 0,
  J = null;
export const stats = { n: 0, built: 0 };
// ---------------------------------------------------------------- shapes
const mat3q = (x, y, z) => {
  // rows are the axes of the box in the world
  const m00 = x[0],
    m10 = x[1],
    m20 = x[2],
    m01 = y[0],
    m11 = y[1],
    m21 = y[2],
    m02 = z[0],
    m12 = z[1],
    m22 = z[2],
    tr = m00 + m11 + m22;
  let s;
  if (tr > 0) {
    s = Math.sqrt(tr + 1) * 2;
    return [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4];
  }
  if (m00 > m11 && m00 > m22) {
    s = Math.sqrt(1 + m00 - m11 - m22) * 2;
    return [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s];
  }
  if (m11 > m22) {
    s = Math.sqrt(1 + m11 - m00 - m22) * 2;
    return [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s];
  }
  s = Math.sqrt(1 + m22 - m00 - m11) * 2;
  return [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s];
};
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// boxes: [cx,cy,cz, hx,hy,hz] in a frame at pos/quat
function make(pos, quat, boxes, surface, friction = 0.85) {
  if (!boxes.length) return null;
  const w = D.world,
    one = (h, r) =>
      new J.BoxShapeSettings(
        w.v3(Math.max(h[0], 0.006), Math.max(h[1], 0.006), Math.max(h[2], 0.006)),
        Math.min(r, Math.min(h[0], h[1], h[2]) * 0.4),
      );
  let ss;
  if (boxes.length === 1) {
    const b = boxes[0];
    ss = new J.RotatedTranslatedShapeSettings(w.v3(b[0], b[1], b[2], 1), w.q4(0, 0, 0, 1), one(b.slice(3), 0.01));
  } else {
    ss = new J.StaticCompoundShapeSettings();
    for (const b of boxes) ss.AddShape(w.v3(b[0], b[1], b[2], 1), w.q4(0, 0, 0, 1), one(b.slice(3), 0.01), 0);
  }
  stats.built++;
  return w.makeBody(ss, { pos, quat, mass: 0, friction, layer: LAYER.STATIC, rec: { surface, house: true } });
}
// what is still standing of a panel, as few boxes as possible
const grid = new Uint8Array(4096);
function panel(p) {
  const { gw, gh } = p,
    bit = p.wall ? 3 : p.upSide ? 2 : 1,
    B = [];
  const g = gw * gh > grid.length ? new Uint8Array(gw * gh) : grid;
  for (let i = 0, n = gw * gh; i < n; i++) g[i] = p.block[i] & bit ? 1 : 0;
  if (p.steel?.on) {
    const s = p.steel,
      a = Math.max(0, Math.floor(s.u0 / CELL)),
      b = Math.min(gw, Math.ceil(s.u1 / CELL)),
      c = Math.max(0, Math.floor(s.v0 / CELL)),
      d = Math.min(gh, Math.ceil(s.v1 / CELL));
    for (let y = c; y < d; y++)
      for (let x = a; x < b; x++) {
        const u = (x + 0.5) * CELL - s.u0,
          v = (y + 0.5) * CELL - s.v0;
        if (u > 0 && v > 0 && u < s.u1 - s.u0 && v < s.v1 - s.v0 && sample(s.s, 0, u, v) < 127.5) g[y * gw + x] = 1;
      }
  }
  if (p.damaged)
    for (const l of p.lines)
      if (l.alive)
        for (let k = 0; k < l.n; k++)
          if (l.hp[k] > 0) {
            const a = l.a0 + k * l.seg,
              b = Math.min(l.a1, a + l.seg),
              m = (a + b) / 2,
              h = (b - a) / 2;
            const u = l.ax ? m : l.c,
              v = l.ax ? l.c : m,
              cx = Math.min(gw - 1, (u / CELL) | 0),
              cy = Math.min(gh - 1, (v / CELL) | 0);
            if (!g[cy * gw + cx]) B.push([u, v, 0, l.ax ? h : l.half, l.ax ? l.half : h, p.hw * 0.8]);
          }
  for (let y = 0; y < gh; y++)
    for (let x = 0; x < gw; x++) {
      if (!g[y * gw + x]) continue;
      let w = 1,
        h = 1;
      while (x + w < gw && g[y * gw + x + w]) w++;
      grow: for (; y + h < gh; h++) for (let i = 0; i < w; i++) if (!g[(y + h) * gw + x + i]) break grow;
      for (let j = 0; j < h; j++) g.fill(0, (y + j) * gw + x, (y + j) * gw + x + w);
      const x1 = Math.min(p.w, (x + w) * CELL),
        y1 = Math.min(p.h, (y + h) * CELL),
        x0 = x * CELL,
        y0 = y * CELL;
      if (x1 - x0 > 0.01 && y1 - y0 > 0.01) B.push([(x0 + x1) / 2, (y0 + y1) / 2, 0, (x1 - x0) / 2, (y1 - y0) / 2, p.hw]);
    }
  // boards over a doorway, panes that still stand
  for (const o of p.openings) {
    if (o.barr?.on && !(o.barr.left <= 0 && o.barr.shown >= 1)) B.push(...sheet(o, o.barr.s, o.barr.w, 0.03));
    if (o.glass?.on && !o.glass.broken) B.push(...sheet(o, o.glass.s, 0, 0.012));
  }
  return make(p.O, (p.bq ||= mat3q(p.U, p.V, cross(p.U, p.V))), B, p.skin[p.wall ? 0 : p.upSide].surface);
}
// a thin sheet with holes: strips a quarter metre wide, cut where more than half of the strip is gone
function sheet(o, s, w, h) {
  const n = Math.max(1, Math.round((o.v1 - o.v0) / 0.25)),
    m = Math.max(1, Math.round((o.u1 - o.u0) / 0.25)),
    dv = (o.v1 - o.v0) / n,
    du = (o.u1 - o.u0) / m,
    B = [];
  for (let j = 0; j < n; j++) {
    let a = -1;
    for (let i = 0; i <= m; i++) {
      const on = i < m && sample(s, 0, (i + 0.5) * du, (j + 0.5) * dv) < 127.5;
      if (on && a < 0) a = i;
      if (!on && a >= 0) {
        B.push([o.u0 + ((a + i) / 2) * du, o.v0 + (j + 0.5) * dv, w, ((i - a) * du) / 2, dv / 2, h]);
        a = -1;
      }
    }
  }
  return B;
}
function part(k) {
  const c = k * 3,
    b = k * 9,
    B = S.B;
  return make(
    [S.c[c], S.c[c + 1], S.c[c + 2]],
    mat3q([B[b], B[b + 1], B[b + 2]], [B[b + 3], B[b + 4], B[b + 5]], [B[b + 6], B[b + 7], B[b + 8]]),
    [[0, 0, 0, S.h[c], S.h[c + 1], S.h[c + 2]]],
    S.surf[k],
    0.75,
  );
}
const solid = s =>
  make(
    [(s.min[0] + s.max[0]) / 2, (s.min[1] + s.max[1]) / 2, (s.min[2] + s.max[2]) / 2],
    [0, 0, 0, 1],
    [[0, 0, 0, (s.max[0] - s.min[0]) / 2, (s.max[1] - s.min[1]) / 2, (s.max[2] - s.min[2]) / 2]],
    s.surface,
  );
// a slope through the middle of the treads: shins do not trip on risers, and whoever falls slides and tumbles down it
function stairs(s) {
  const l = Math.hypot(s.len, s.rise),
    f = [(s.dx * s.len) / l, s.rise / l, (s.dz * s.len) / l],
    r = [s.dz, 0, -s.dx],
    u = cross(f, r),
    t = 0.12,
    k = s.rise / Math.max(2, Math.round(s.rise / 0.1875)) / 2; // half a tread up
  return make([s.x + u[0] * -t, s.y + k + u[1] * -t, s.z + u[2] * -t], mat3q(r, u, f), [[0, 0, l / 2, s.hw, t, l / 2]], s.surface, 0.62);
}
// the lawn, with the cellar cut out of it
let earth = null;
function ground() {
  const E = 60,
    xs = [-E, E],
    zs = [-E, E];
  for (const h of W.holes) {
    xs.push(h[0], h[2]);
    zs.push(h[1], h[3]);
  }
  const u = a => [...new Set(a.map(x => +x.toFixed(3)))].sort((p, q) => p - q),
    X = u(xs),
    Z = u(zs),
    B = [];
  for (let j = 0; j < Z.length - 1; j++) {
    let a = -1;
    for (let i = 0; i < X.length; i++) {
      const cx = (X[i] + X[i + 1]) / 2,
        cz = (Z[j] + Z[j + 1]) / 2,
        on = i < X.length - 1 && !W.holes.some(h => cx > h[0] && cx < h[2] && cz > h[1] && cz < h[3]);
      if (on && a < 0) a = i;
      if (!on && a >= 0) {
        B.push([(X[a] + X[i]) / 2, -0.5, cz, (X[i] - X[a]) / 2, 0.5, (Z[j + 1] - Z[j]) / 2]);
        a = -1;
      }
    }
  }
  return make([0, 0, 0], [0, 0, 0, 1], B, W.terrain, 0.95);
}
// ---------------------------------------------------------------- keeping up with the bodies
export function init() {
  J = D.world.Jolt;
  D.world.ground?.remove();
  D.world.ground = null;
  reset();
  G.on('worldChanged', e => {
    if (e.reset) return reset();
    const a = e.min,
      b = e.max,
      m = 0.15;
    changed = performance.now();
    for (const [k, q] of live) {
      const x = q.box;
      if (!x || x[0] > b[0] + m || x[3] < a[0] - m || x[1] > b[1] + m || x[4] < a[1] - m || x[2] > b[2] + m || x[5] < a[2] - m) continue;
      drop(k, q);
    }
  });
}
/** another map: all of it goes, the ground and the stairs too. To be called once the new one stands */
export function rebuild() {
  if (!D.world) return;
  for (const q of live.values()) if (q.rec) D.world.freeBody(q.rec);
  live.clear();
  dirty.clear();
  if (earth) D.world.freeBody(earth);
  earth = stamp = null;
  sid = 0;
  sorted = false;
  reset();
}
function drop(k, q) {
  if (q.rec) {
    const r = q.rec;
    D.world.freeBody(r);
  }
  live.delete(k);
  dirty.add(k);
  next = Math.min(next, k); // so that the quiet frames build it again
}
export function reset() {
  if (!W.g || !D.world) return;
  next = 0;
  if (earth) {
    // a new round in the same house: only what was changed has to go
    for (const k of dirty) if (live.has(k)) drop(k, live.get(k));
    dirty.clear();
    return;
  }
  earth = ground();
  for (const s of W.stairs) live.set(s, { rec: stairs(s), box: null });
}
let next = 0,
  changed = 0,
  sorted = false;
function piece(m) {
  let rec, box;
  if (m < W.NP) {
    const p = W.P[m];
    rec = panel(p);
    box = [...p.min, ...p.max];
  } else if (m < W.NB) {
    const s = W.solids[m - W.NP];
    rec = solid(s);
    box = [...s.min, ...s.max];
  } else {
    const t = m - W.NB,
      fl = S.flags[t];
    if (!S.alive[t] || !(fl & 1) || fl & 4) return;
    const l = t * 3,
      R = S.h[l] + S.h[l + 1] + S.h[l + 2];
    rec = part(t);
    box = [S.c[l] - R, S.c[l + 1] - R, S.c[l + 2] - R, S.c[l] + R, S.c[l + 1] + R, S.c[l + 2] + R];
  }
  live.set(m, { rec, box });
}
/** build ahead for so many milliseconds. True while there is more to do */
export function warm(ms) {
  const N = W.NB + S.n;
  if (!W.g || next >= N) return false;
  const t = performance.now();
  if (sorted && t - changed < 400) return true; // still coming down
  while (next < N) {
    if (!live.has(next)) {
      piece(next);
      if (performance.now() - t > ms) {
        next++;
        break;
      }
    }
    next++;
  }
  if (next >= N && !sorted) {
    sorted = true;
    D.world.sys.OptimizeBroadPhase?.();
  }
  stats.n = live.size;
  return next < N;
}
/** make sure everything solid within r of the point exists. Cheap when it does */
export function need(x, y, z, r, up = 1.2, dn = 1.3) {
  const g = W.g;
  if (!g) return;
  if (!stamp || stamp.length < W.NB + S.n) stamp = new Int32Array(W.NB + S.n + 64);
  const id = ++sid,
    a = Math.max(0, Math.floor(x - r - g.ox)),
    b = Math.min(g.nx - 1, Math.floor(x + r - g.ox)),
    c = Math.max(0, Math.floor(y - dn - g.oy)),
    d = Math.min(g.ny - 1, Math.floor(y + up - g.oy)),
    e = Math.max(0, Math.floor(z - r - g.oz)),
    f = Math.min(g.nz - 1, Math.floor(z + r - g.oz));
  for (let j = c; j <= d; j++)
    for (let k = e; k <= f; k++)
      for (let i = a; i <= b; i++) {
        const o = (j * g.nz + k) * g.nx + i;
        for (let q = g.start[o], n = g.start[o + 1]; q < n; q++) {
          const m = g.data[q];
          if (stamp[m] === id) continue;
          stamp[m] = id;
          if (!live.has(m)) piece(m);
        }
      }
}
/** the walkable height, with real treads where the game only knows a slope */
export function floor(x, z, y, ref) {
  const f = G.world.floorAt(x, z, y);
  if (!Number.isFinite(f) || f < ref - 3.4) return ref;
  if (floorInfo.item === -2)
    for (const s of W.stairs) {
      const dx = x - s.x,
        dz = z - s.z,
        a = dx * s.dx + dz * s.dz,
        b = -dx * s.dz + dz * s.dx;
      if (a < 0 || a > s.len || Math.abs(b) > s.hw) continue;
      const n = Math.max(2, Math.round(s.rise / 0.1875)),
        t = s.y + (Math.floor((a / s.len) * n) + 1) * (s.rise / n);
      if (Math.abs(t - f) < 0.2) return t;
    }
  return f;
}
/** for tests: pieces that no longer match the house */
export function audit() {
  const out = { pieces: live.size, ghosts: 0, missing: 0, panels: [] };
  for (let t = 0; t < S.n; t++) {
    const on = S.alive[t] && S.flags[t] & 1 && !(S.flags[t] & 4),
      q = live.get(W.NB + t);
    if (q && !on) out.ghosts++;
    if (!q && on) out.missing++;
  }
  const mk = D.world.makeBody;
  for (let m = 0; m < W.NP; m++) {
    const q = live.get(m);
    if (!q?.rec) continue;
    let s = null;
    D.world.makeBody = ss => ((s = ss.Create().Get()), null);
    panel(W.P[m]);
    D.world.makeBody = mk;
    const a = s?.GetVolume() ?? 0,
      b = q.rec.body.GetShape().GetVolume();
    if (Math.abs(a - b) > 1e-3) out.panels.push([m, +a.toFixed(3), +b.toFixed(3)]);
  }
  return out;
}
