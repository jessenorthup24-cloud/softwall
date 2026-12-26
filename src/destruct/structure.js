// What holds the building up. Two questions, asked again whenever enough has been shot or blown away:
//  1. Is it still joined to the ground at all? Every piece of wall, floor and roof is a neighbour of others; what cannot be reached from the ground any
//     more, going from one to the next, hangs in the air and falls (float).
//  2. Is what is left under it enough? Every floor, roof and upper wall knows how much wall and column stood near enough to carry it when the house was
//     whole. Below a third of that it creaks, and comes down (weigh). What stood on it goes next, and what it lands on carries more than before.
// What falls becomes slabs (rubble.js). No map is mentioned here: all of it is worked out from the panels.
import * as THREE from 'three';
import { G, clamp } from '../core/ctx.js';
import { W, isEarth, floorAt } from './query.js';
import { atlas, fill, TX, CELL, ATLAS_W } from './mask.js';
import { skinSolid, OUTER } from './panels.js';
import * as rubble from './rubble.js';
const V = THREE.Vector3,
  a = new V(),
  b = new V(),
  rnd = Math.random,
  rs = () => rnd() * 2 - 1,
  hyp = Math.hypot;
export const RULE = {
  low: 0.34, // so much of what carried it is left: it falls
  creak: 0.45, // and it is heard from here on
  reach: 3.2, // metres: how fast a wall counts for less the further off it stands
  far: 13, // and beyond this not at all
  pile: 0.75, // so much of a floor's own area dropped on it from above, and it goes too
};
let K = null, // what index.js lends us
  bear = [], // { p, k: first cell column, w, x, z, top, on, posts }: what carries, a metre of wall or a column at a time
  loads = [], // { p, s: [[bear, share]], s0, near: [loads beside it], pile, state }
  byP = new Map(),
  touch = [], // p.i -> [u, v, other panel, its u, its v] ...
  earth = [], // p.i -> stands on the ground itself
  dirty = false,
  t = 0,
  job = null,
  queue = [], // { l, at: when }
  hurt = [], // { t, min, max, y, sure }: somebody may be under it
  rumble = 0,
  quiet = false;
export const stats = { falls: 0, floats: 0, ms: 0, max: 0 };
export const busy = () => queue.length > 0;
const pt = (p, u, v, w, o) => o.set(p.O[0] + p.U[0] * u + p.V[0] * v + p.N[0] * w, p.O[1] + p.U[1] * u + p.V[1] * v + p.N[1] * w, p.O[2] + p.U[2] * u + p.V[2] * v + p.N[2] * w);
const ground = p => p.perm && p.max[1] <= 0.25; // cellar, street level and everything poured into the earth
// ---------------------------------------------------------------- learning the building, once
export function init(kit) {
  K = kit;
  bear = [];
  loads = [];
  byP = new Map();
  touch = W.P.map(() => []);
  earth = W.P.map(() => false);
  queue = [];
  hurt = [];
  dirty = false;
  job = null;
  contacts();
  carriers();
  aloft();
  for (const p of W.P) p.gone = false;
}
// who touches whom: every quarter of a metre along the edges of a panel, just outside it, is there another one?
function contacts() {
  const P = W.P,
    grid = new Map(),
    G2 = 2,
    kk = (x, z) => x * 1000 + z;
  for (const p of P)
    for (let x = Math.floor((p.min[0] - 0.2) / G2); x <= Math.floor((p.max[0] + 0.2) / G2); x++)
      for (let z = Math.floor((p.min[2] - 0.2) / G2); z <= Math.floor((p.max[2] + 0.2) / G2); z++) {
        const k = kk(x, z);
        (grid.get(k) || grid.set(k, []).get(k)).push(p);
      }
  const E = 0.09,
    at = (p, u, v, w) => {
      pt(p, u, v, w, a);
      for (const q of grid.get(kk(Math.floor(a.x / G2), Math.floor(a.z / G2))) || []) {
        if (q === p || a.x < q.min[0] - E || a.x > q.max[0] + E || a.y < q.min[1] - E || a.y > q.max[1] + E || a.z < q.min[2] - E || a.z > q.max[2] + E) continue;
        const x = a.x - q.O[0],
          y = a.y - q.O[1],
          z = a.z - q.O[2],
          s = x * q.N[0] + y * q.N[1] + z * q.N[2];
        if (Math.abs(s) > q.hw + E) continue;
        const U = x * q.U[0] + y * q.U[1] + z * q.U[2],
          T = x * q.V[0] + y * q.V[1] + z * q.V[2];
        if (U < -E || T < -E || U > q.w + E || T > q.h + E) continue;
        const u1 = clamp(U, 0.03, q.w - 0.03),
          v1 = clamp(T, 0.03, q.h - 0.03),
          u0 = clamp(u, 0.03, p.w - 0.03),
          v0 = clamp(v, 0.03, p.h - 0.03);
        touch[p.i].push(u0, v0, q, u1, v1);
        touch[q.i].push(u1, v1, p, u0, v0);
      }
      return a;
    };
  for (const p of P) {
    if (ground(p)) continue;
    const n = Math.max(1, Math.round(p.w / 0.25)),
      m = Math.max(1, Math.round(p.h / 0.25));
    for (let i = 0; i < n; i++) {
      const u = ((i + 0.5) / n) * p.w;
      at(p, u, -0.07, 0);
      if (p.wall && Math.abs(p.O[1]) < 0.3 && isEarth(p.O[0] + p.U[0] * u, p.O[2] + p.U[2] * u)) earth[p.i] = true;
      at(p, u, p.h + 0.07, 0);
      if (p.wall) for (const s of [-1, 1]) at(p, u, 0.02, s * (p.hw + 0.06));
    }
    for (let i = 0; i < m; i++) {
      const v = ((i + 0.5) / m) * p.h;
      at(p, -0.07, v, 0);
      at(p, p.w + 0.07, v, 0);
    }
  }
}
// what carries, and what is carried
function carriers() {
  const L = 0.5;
  for (const p of W.P) {
    if (!p.wall || p.h < 1.6 || (p.perm && !ground(p))) continue;
    const n = Math.max(1, Math.round(p.w / L));
    for (let i = 0; i < n; i++) {
      const c = { p, a: Math.round((i / n) * p.gw), b: Math.round(((i + 1) / n) * p.gw), w: 0, x: 0, z: 0, top: p.max[1], v: -1, on: 0 };
      pt(p, ((i + 0.5) / n) * p.w, 0, 0, a);
      c.x = a.x;
      c.z = a.z;
      c.w = (p.w / n) * (p.perm ? 2 : p.type === 'exterior' ? 1.5 : 0.8);
      c.full = whole(c);
      if (c.full < 0.15) continue; // a doorway
      c.on = 1;
      bear.push(c);
    }
  }
  for (const k of K.columns()) bear.push({ part: k.k, w: 1.1, x: k.x, z: k.z, top: k.top, on: 1, full: 1 });
  for (const p of W.P) {
    if (ground(p) || (p.wall && p.min[1] < 1) || (!p.wall && p.max[1] < 1)) continue;
    const y = p.min[1],
      l = { p, s: [], s0: 0, pile: 0, state: 0, near: [], area: p.w * p.h };
    for (const c of bear) {
      if (c.p === p || c.top < y - 0.85 || c.top > y + 0.4) continue;
      // to the nearest point of it
      const x = clamp(c.x, p.min[0], p.max[0]),
        z = clamp(c.z, p.min[2], p.max[2]),
        d = hyp(c.x - x, c.z - z);
      if (d > RULE.far) continue;
      const s = c.w / (1 + (d / RULE.reach) ** 2);
      l.s.push(c, s);
      l.s0 += s * c.full;
    }
    if (l.s0 <= 0) continue; // it hangs on its neighbours alone: question 1 is enough for it
    loads.push(l);
    byP.set(p, l);
  }
  for (const l of loads) {
    const T = touch[l.p.i],
      s = new Set();
    for (let i = 2; i < T.length; i += 5) {
      const q = byP.get(T[i]);
      if (q && q.p.wall === l.p.wall) s.add(q);
    }
    l.near = [...s];
  }
}
// Steel, pipes, lamps, trim, chimneys: whatever is up there and is not one of the panels. Each knows which panels and which others of its kind it touches
let high = [];
function aloft() {
  high = [];
  const S = K.S,
    R = [],
    box = (k, m) => {
      const c = k * 3,
        e = [0, 1, 2].map(i => Math.abs(S.B[k * 9 + i]) * S.h[c] + Math.abs(S.B[k * 9 + 3 + i]) * S.h[c + 1] + Math.abs(S.B[k * 9 + 6 + i]) * S.h[c + 2] + m);
      return [S.c[c] - e[0], S.c[c + 1] - e[1], S.c[c + 2] - e[2], S.c[c] + e[0], S.c[c + 1] + e[1], S.c[c + 2] + e[2]];
    },
    hit = (x, y) => x[0] < y[3] && x[3] > y[0] && x[1] < y[4] && x[4] > y[1] && x[2] < y[5] && x[5] > y[2];
  for (let k = 0; k < S.n; k++) if (!(S.parent[k] >= 0) && !S.needs[k]) R.push({ k, b: box(k, 0.07), P: [], N: [], base: false });
  for (const r of R) {
    // a pier is a pile of parts, each standing on the one before it
    if (r.b[1] < 0.35 && r.b[4] < 2) {
      const u = r.b.slice(),
        add = (k, n) => {
          for (const c of S.kids[k] || []) {
            box(c, 0.07).forEach((v, i) => (u[i] = i < 3 ? Math.min(u[i], v) : Math.max(u[i], v)));
            if (n < 12) add(c, n + 1);
          }
        };
      add(r.k, 0);
      if (u[4] > 2.4 && Math.min(u[3] - u[0], u[5] - u[2]) < 0.9) r.b = u;
    }
    r.base = r.b[1] < 0.35 && K.isGround(S.c[r.k * 3], S.c[r.k * 3 + 2], r.b[1] + 0.07, 0.25);
    if (r.b[1] < 0.45 && r.b[4] < 1.2) r.base = true; // furniture down here is looked after by what it stands on
    r.tall = r.base && r.b[4] - r.b[1] > 2.2; // a pier or a column: nothing but what it is built against keeps it upright
    if (r.base && !r.tall) continue;
    const w = [r.b[0] - 0.12, r.b[1] - 0.12, r.b[2] - 0.12, r.b[3] + 0.12, r.b[4] + 0.12, r.b[5] + 0.12];
    for (const p of W.P) if (hit(w, [...p.min, ...p.max])) r.P.push(p);
    for (const q of R) if (q !== r && S.prop[q.k] !== -1 && hit(r.b, q.b)) r.N.push(q);
    if (r.tall) {
      r.P = r.P.filter(p => !ground(p));
      if (r.P.length) high.push(r);
      else r.tall = false;
      continue;
    }
    // whole things made of several parts: their other parts reach further than the first one
    if (!r.P.length) {
      for (const c of S.kids[r.k] || []) {
        const e = box(c, 0.2);
        for (const p of W.P) if (!r.P.includes(p) && hit(e, [...p.min, ...p.max])) r.P.push(p);
      }
    }
    if (!r.P.length && !r.N.length) {
      // hangs by a chain nobody drew, or stands a little off the wall: the nearest panel answers for it. Out in the yard there is none
      let q = null,
        qd = 3;
      for (const p of W.P) {
        if (p.max[1] < 1) continue;
        const d = hyp(Math.max(p.min[0] - r.b[3], r.b[0] - p.max[0], 0), Math.max(p.min[1] - r.b[4], r.b[1] - p.max[1], 0), Math.max(p.min[2] - r.b[5], r.b[2] - p.max[2], 0));
        if (d < qd) {
          qd = d;
          q = p;
        }
      }
      if (q) r.P.push(q);
      r.far = !!q;
    }
    r.own = r.P.length > 0 || r.N.length > 0;
    high.push(r);
  }
}
const holds = (p, r) => {
  if (p.gone) return false;
  if (!p.damaged || p.perm) return true;
  let u0 = 1e9,
    v0 = 1e9,
    u1 = -1e9,
    v1 = -1e9;
  for (const x of [r.b[0], r.b[3]])
    for (const y of [r.b[1], r.b[4]])
      for (const z of [r.b[2], r.b[5]]) {
        const X = x - p.O[0],
          Y = y - p.O[1],
          Z = z - p.O[2],
          u = X * p.U[0] + Y * p.U[1] + Z * p.U[2],
          v = X * p.V[0] + Y * p.V[1] + Z * p.V[2];
        u0 = Math.min(u0, u);
        u1 = Math.max(u1, u);
        v0 = Math.min(v0, v);
        v1 = Math.max(v1, v);
      }
  const a0 = Math.max(0, ((u0 - 0.15) / CELL) | 0),
    a1 = Math.min(p.gw - 1, ((u1 + 0.15) / CELL) | 0),
    b0 = Math.max(0, ((v0 - 0.15) / CELL) | 0),
    b1 = Math.min(p.gh - 1, ((v1 + 0.15) / CELL) | 0);
  for (let y = b0; y <= b1; y++) for (let x = a0; x <= a1; x++) if (firm(p, y * p.gw + x)) return true;
  return false;
};
function dropAloft() {
  const ok = new Set(),
    todo = [];
  for (const r of high)
    if (r.tall && K.alive(r.k)) {
      let n = 0;
      // the lower half of it against a stump of wall is not enough
      const half = { b: [...r.b] };
      half.b[1] = (r.b[1] + r.b[4]) / 2;
      const P = r.P.filter(p => p.max[1] > half.b[1]);
      for (const p of P) if (holds(p, half)) n++;
      if (P.length && n < P.length * 0.35) K.ruin(r.k);
    }
  for (const r of high) {
    r.sure = false;
    if (!K.alive(r.k)) continue;
    if (r.tall || !r.own || r.P.some(p => (r.far ? !p.gone : holds(p, r))) || r.N.some(q => q.base && K.alive(q.k) && (q.tall || !r.P.length))) {
      ok.add(r);
      todo.push(r);
      r.sure = true;
    }
  }
  while (todo.length) {
    const r = todo.pop();
    for (const q of r.N)
      // a run of trim goes from corner to corner: a piece whose own wall is gone is held by the next one, but not by a whole row of them
      if (!q.base && !ok.has(q) && K.alive(q.k) && (!q.P.length || r.sure)) {
        ok.add(q);
        todo.push(q);
      }
  }
  let n = 0;
  for (const r of high)
    if (K.alive(r.k) && !ok.has(r)) {
      if (n++ > 40) return true; // the rest next time
      K.ruin(r.k);
    }
  return false;
}
// how much of a stretch of wall still goes through from top to bottom
function whole(c) {
  const p = c.p,
    B = p.block,
    gw = p.gw;
  let n = 0;
  for (let x = c.a; x < c.b; x++) {
    let gap = 0,
      worst = 0;
    for (let y = 0; y < p.gh; y++) {
      if (B[y * gw + x]) gap = 0;
      else if (++gap > worst) worst = gap;
    }
    if (worst < 3) n++; // a hole of a hand's breadth does not count
  }
  return n / Math.max(1, c.b - c.a);
}
// ---------------------------------------------------------------- question 2
function weigh() {
  for (const c of bear) {
    if (c.part !== undefined) c.on = K.alive(c.part) ? 1 : 0;
    else if (c.p.gone) c.on = 0;
    else if (c.p.damaged && c.v !== c.p.version) {
      c.v = c.p.version;
      c.on = Math.min(1, whole(c) / c.full);
    } else if (!c.p.damaged) c.on = 1;
  }
  const down = [];
  let creak = null;
  for (const l of loads) {
    if (l.state || l.p.gone) continue;
    let s = 0;
    for (let i = 0; i < l.s.length; i += 2) {
      const c = l.s[i];
      if (c.on > 0) s += l.s[i + 1] * c.on * c.full;
    }
    let r = s / l.s0;
    // the ones beside it held it as well
    if (l.near.length) {
      let n = 0;
      for (const q of l.near) if (!q.state && !q.p.gone) n++;
      r *= 0.72 + (0.28 * n) / l.near.length;
    }
    r *= 1 - Math.min(0.75, (l.pile / l.area) * 0.6);
    l.r = r;
    if (r < RULE.low || (!l.p.wall && l.pile > l.area * RULE.pile && l.p.min[1] > 1)) down.push(l);
    else if (r < RULE.creak && !l.told) creak = l;
  }
  shear();
  if (creak) {
    creak.told = true;
    groan(creak.p, 0.5);
  }
  if (!down.length) return false;
  // the weakest first, the others after it as far as they are from there
  down.sort((x, y) => x.r - y.r);
  const c0 = down[0].p.C,
    first = !queue.length,
    lead = first ? 0.75 : 0.12;
  if (first) groan(down[0].p, 1);
  for (const l of down) {
    l.state = 1;
    queue.push({ l, at: G.time + lead + Math.min(l.r < 0.15 ? 0.7 : 1.6, hyp(l.p.C[0] - c0[0], l.p.C[2] - c0[2]) * 0.07) + (l.p.wall ? 0.12 : 0) + rnd() * 0.22 });
  }
  queue.sort((x, y) => x.at - y.at);
  return true;
}
// A wall cut through along its foot: what is left above the cut, a strip of bricks from one end to the other, does not stay up there
function shear() {
  const by = new Map();
  for (const c of bear)
    if (c.p && !c.p.gone) {
      const q = by.get(c.p) || by.set(c.p, { on: 0, all: 0 }).get(c.p);
      q.on += c.on * c.full;
      q.all += c.full;
    }
  const cut = p => {
    const q = by.get(p);
    return !q || q.on / q.all;
  };
  for (const [p, q] of by) {
    if (!p.damaged || p.perm || q.on / q.all > 0.2 || p.shearV === p.version) continue;
    p.shearV = p.version;
    // the walls that go on beside it could still carry it
    const T = touch[p.i],
      N = new Set();
    for (let i = 2; i < T.length; i += 5) if (T[i].wall && !T[i].gone && by.has(T[i]) && Math.abs(T[i].O[1] - p.O[1]) < 0.3) N.add(T[i]);
    let s = 0;
    for (const n of N) s += cut(n);
    if (N.size && s / N.size > 0.55 && q.on / q.all > 0.05) continue;
    const m = new Uint8Array(p.gw * p.gh),
      todo = [];
    for (let x = 0; x < p.gw; x++)
      if (firm(p, x)) {
        m[x] = 1;
        todo.push(x);
      }
    while (todo.length) {
      const k = todo.pop(),
        x = k % p.gw,
        y = (k / p.gw) | 0;
      for (const z of [x > 0 ? k - 1 : -1, x < p.gw - 1 ? k + 1 : -1, y < p.gh - 1 ? k + p.gw : -1, y > 0 ? k - p.gw : -1])
        if (z >= 0 && !m[z] && firm(p, z)) {
          m[z] = 1;
          todo.push(z);
        }
    }
    if (loose(p, m)) dirty = true;
  }
}
function groan(p, k) {
  a.set(...p.C);
  G.audio.play?.('bigExplosion', { pos: a.clone(), vol: 0.35 * k, rate: 0.42 });
  G.emit('shake', { amount: 0.25 * k });
  for (let i = 0; i < 6 * k; i++) {
    pt(p, rnd() * p.w, rnd() * p.h, p.wall ? 0 : -p.hw * (p.N[1] > 0 ? 1 : -1) * 1.1, b);
    G.fx.grit?.(b.x, b.y, b.z, 4);
    G.fx.dust?.(b, a.set(0, -1, 0), 2, undefined, 0.3, 1.2, 1.4);
  }
}
// ---------------------------------------------------------------- it comes down
const Q = new THREE.Quaternion(),
  M = new THREE.Matrix4();
const layerFor = p => (p.wall ? p.skin.find(k => OUTER.has(k.mat)) || p.skin[0] : p.type === 'roof' ? p.skin[p.upSide] : rnd() < 0.6 ? p.skin[p.upSide] : p.skin[1 - p.upSide]);
export function fall(p, how = {}) {
  if (p.gone || ground(p)) return 0;
  stats.falls++;
  // its slabs, cut where it is still whole. They carry their turn from the panel: thin axis along its normal
  const low = G.q.tier === 'low',
    S = (low ? 1.9 : G.q.tier === 'med' ? 1.5 : 1.25) * (1 + Math.min(0.7, queue.length / 90)), // a whole building at once: larger pieces, not more of them
    nu = Math.max(1, Math.round(p.w / S)),
    nv = Math.max(1, Math.round(p.h / S)),
    thin = Math.max(0.03, p.hw * 0.92);
  M.makeBasis(b.set(...p.U), a.set(...p.N), new V(-p.V[0], -p.V[1], -p.V[2]));
  Q.setFromRotationMatrix(M);
  const out = how.dir || 0;
  let made = 0;
  // uneven cuts, or it looks like tiles
  const cu = [0],
    cv = [0];
  for (let i = 1; i < nu; i++) cu.push(((i + rs() * 0.25) / nu) * p.w);
  for (let i = 1; i < nv; i++) cv.push(((i + rs() * 0.25) / nv) * p.h);
  cu.push(p.w);
  cv.push(p.h);
  const side = p.wall ? (out || (rnd() < 0.5 ? -1 : 1)) : 0,
    wob = [rs() * 0.5, rs() * 0.4];
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const x0 = Math.floor(cu[i] / CELL),
        x1 = Math.min(p.gw, Math.ceil(cu[i + 1] / CELL)),
        y0 = Math.floor(cv[j] / CELL),
        y1 = Math.min(p.gh, Math.ceil(cv[j + 1] / CELL));
      let n = 0,
        sx = 0,
        sy = 0;
      for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++)
          if (p.block[y * p.gw + x]) {
            n++;
            sx += x + 0.5;
            sy += y + 0.5;
          }
      const all = (x1 - x0) * (y1 - y0),
        f = n / all;
      if (n < 3 || f < 0.08) continue;
      const k = Math.sqrt(Math.min(1, f * 1.05)),
        hu = ((cu[i + 1] - cu[i]) / 2) * k * 0.97,
        hv = ((cv[j + 1] - cv[j]) / 2) * k * 0.97;
      pt(p, clamp((sx / n) * CELL, hu, p.w - hu), clamp((sy / n) * CELL, hv, p.h - hv), 0, a);
      const l = layerFor(p),
        up = cv[j] / p.h;
      made += hu * hv * 4;
      if (p.wall) {
        // it leans over on its foot: the higher, the faster outwards
        const z = side * (0.5 + up * 1.8) * (0.8 + rnd() * 0.5);
        rubble.slab(a.x, a.y, a.z, hu, thin, hv, Q, l.layer, {
          vx: p.N[0] * z + rs() * 0.3,
          vz: p.N[2] * z + rs() * 0.3,
          vy: 0,
          wx: p.U[0] * side * (p.N[2] ? 1 : 1) * (0.5 + up) + rs() * 0.4,
          wy: rs() * 0.4,
          wz: p.U[2] * side * (0.5 + up) + rs() * 0.4,
          surf: l.surface,
          wait: (1 - up) * 0.1 + rnd() * 0.12,
          cut: low ? 0 : 1,
        });
      } else
        rubble.slab(a.x, a.y, a.z, hu, thin, hv, Q, l.layer, {
          vx: rs() * 0.4 + p.N[0] * 0.3,
          vz: rs() * 0.4 + p.N[2] * 0.3,
          vy: -rnd() * 0.5,
          wx: wob[0] + rs() * 0.9,
          wy: rs() * 0.3,
          wz: wob[1] + rs() * 0.9,
          surf: l.surface,
          wait: hyp(i / nu - 0.5, j / nv - 0.5) * 0.25 + rnd() * 0.1,
          cut: low ? 0 : 1,
        });
    }
  // beams
  if (p.lines.length && made > 1.5) {
    const n = low ? 1 : 3,
      st = K.layer('stud');
    for (let i = 0; i < n; i++) {
      const l = p.lines[(rnd() * p.lines.length) | 0];
      if (!l.alive) continue;
      const len = Math.min(1.5, (l.a1 - l.a0) * 0.45);
      pt(p, l.ax ? (l.a0 + l.a1) / 2 : l.c, l.ax ? l.c : (l.a0 + l.a1) / 2, p.fw, a);
      const B = l.ax ? p.U : p.V;
      Q.setFromUnitVectors(b.set(1, 0, 0), new V(...B));
      rubble.slab(a.x, a.y, a.z, len, 0.05, 0.035, Q, st, { wx: rs() * 2, wz: rs() * 2, vx: rs(), vz: rs(), surf: 'wood', cut: 0, wait: rnd() * 0.3 });
    }
  }
  pt(p, p.w / 2, p.h / 2, 0, a);
  const at = a.clone();
  if (made > 0.8) {
    G.fx.haze?.(at, Math.min(2.4, p.rad), low ? 3 : 8, 7);
    if (!p.wall) G.fx.dust?.(at, b.set(0, -1, 0), 6, undefined, 0.8, 2.2, 2);
    if (G.time - rumble > 0.35) {
      rumble = G.time;
      G.audio.play?.('bigExplosion', { pos: at, vol: 0.55, rate: 0.5 + rnd() * 0.18 });
      G.emit('shake', { amount: 0.5 });
      G.emit('noise', { pos: at, loud: 1.6, team: null });
    }
  }
  if (made > 0.5) {
    const drop = Math.max(0.1, at.y - floorAt(at.x, at.z, at.y - 0.4));
    hurt.push({ t: G.time + 0.1 + Math.sqrt((2 * Math.min(6, Math.max(0.2, drop - 1.4))) / 11.5), p, min: p.min, max: p.max, y: at.y, out: p.wall ? p.h * 0.75 : 0.1, side });
  }
  K.wipe(p);
  // what it lands on
  if (!p.wall || p.min[1] > 2.5) {
    let best = null,
      by = -1e9;
    for (const l of loads) {
      if (l.p.wall || l.p.gone || l.state || l.p.max[1] > at.y - 1 || l.p.max[1] < by) continue;
      if (at.x < l.p.min[0] || at.x > l.p.max[0] || at.z < l.p.min[2] || at.z > l.p.max[2]) continue;
      best = l;
      by = l.p.max[1];
    }
    if (best) best.pile += made * (p.wall ? 0.5 : 0.8);
  }
  dirty = true;
  t = Math.min(t, 0.12);
  return made;
}
// ---------------------------------------------------------------- question 1
let mark = null; // p.i -> Uint8Array of its cells, or 1
/* From the ground up, over everything that still touches. A whole panel is one step, a broken one is walked cell by cell (12.5 cm) */
function* flood() {
  const P = W.P,
    seen = (mark = new Array(P.length).fill(0)),
    todo = [];
  const enter = (p, u, v) => {
    if (p.gone || seen[p.i] === 1) return;
    if ((!p.damaged || p.perm) && !seen[p.i]) {
      seen[p.i] = 1;
      todo.push(p, -1);
      return;
    }
    const m = (seen[p.i] ||= new Uint8Array(p.gw * p.gh)),
      x = Math.min(p.gw - 1, (u / CELL) | 0),
      y = Math.min(p.gh - 1, (v / CELL) | 0);
    // the cell itself or one next to it
    for (let j = Math.max(0, y - 1); j <= Math.min(p.gh - 1, y + 1); j++)
      for (let i = Math.max(0, x - 1); i <= Math.min(p.gw - 1, x + 1); i++) {
        const k = j * p.gw + i;
        if (!m[k] && firm(p, k)) {
          m[k] = 1;
          todo.push(p, k);
        }
      }
  };
  for (const p of P) {
    if (ground(p)) enter(p, 0, 0);
    else if (earth[p.i]) {
      if (!p.damaged || p.perm) enter(p, 0, 0);
      else for (let u = 0.06; u < p.w; u += 0.125) enter(p, u, 0.03);
    }
  }
  let n = 0;
  while (todo.length) {
    const k = todo.pop(),
      p = todo.pop(),
      T = touch[p.i];
    if (k < 0) for (let i = 0; i < T.length; i += 5) enter(T[i + 2], T[i + 3], T[i + 4]);
    else {
      const gw = p.gw,
        x = k % gw,
        y = (k / gw) | 0,
        m = seen[p.i];
      if (m === 1) continue;
      for (const q of [x > 0 ? k - 1 : -1, x < gw - 1 ? k + 1 : -1, y > 0 ? k - gw : -1, y < p.gh - 1 ? k + gw : -1])
        if (q >= 0 && !m[q] && firm(p, q)) {
          m[q] = 1;
          todo.push(p, q);
        }
      const C = cellsOf(p).get(k);
      if (C) for (const i of C) enter(T[i + 2], T[i + 3], T[i + 4]);
    }
    if (++n % 600 === 0) yield;
  }
  // everything nobody came to
  for (const p of P) {
    if (p.gone || ground(p)) continue;
    const m = seen[p.i];
    if (m === 1) continue;
    if (!p.damaged || p.perm) {
      if (!queue.some(q => q.l.p === p)) queue.push({ l: byP.get(p) || { p, state: 1 }, at: G.time + rnd() * 0.25 });
      stats.floats++;
      yield;
      continue;
    }
    if (loose(p, m)) stats.floats++;
    yield;
  }
  if (dropAloft()) dirty = true;
}
const cellsOf = p => {
  if (p.cellT) return p.cellT;
  const T = touch[p.i],
    m = (p.cellT = new Map());
  for (let i = 0; i < T.length; i += 5) {
    const k = Math.min(p.gh - 1, (T[i + 1] / CELL) | 0) * p.gw + Math.min(p.gw - 1, (T[i] / CELL) | 0);
    (m.get(k) || m.set(k, []).get(k)).push(i);
  }
  return m;
};
// anything of substance in that cell: skin on either side, or a timber through it
const firm = (p, k) => p.block[k] || timber(p, k);
function timber(p, k) {
  if (p.timV !== p.version) {
    p.timV = p.version;
    const m = (p.tim ||= new Uint8Array(p.gw * p.gh));
    m.fill(0);
    for (const l of p.lines) {
      if (!l.alive) continue;
      const c = Math.min((l.ax ? p.gh : p.gw) - 1, (l.c / CELL) | 0);
      for (let s = 0; s < l.n; s++) {
        if (l.hp[s] <= 0) continue;
        const e = Math.min((l.ax ? p.gw : p.gh) - 1, ((l.a0 + (s + 1) * l.seg) / CELL) | 0);
        for (let i = Math.max(0, ((l.a0 + s * l.seg) / CELL) | 0); i <= e; i++) m[l.ax ? c * p.gw + i : i * p.gw + c] = 1;
      }
    }
  }
  return p.tim[k];
}
// takes away what is not held, as slabs where it is large, and with it every sliver too small to count as a cell
function loose(p, m) {
  const gw = p.gw,
    gh = p.gh,
    held = k => m && m[k],
    list = [];
  let any = 0,
    kept = 0;
  for (let k = 0; k < gw * gh; k++) {
    if (held(k)) kept++;
    else if (firm(p, k)) any++;
  }
  if (!kept) {
    fall(p);
    return true;
  }
  const near = (x, y) => {
    for (let j = Math.max(0, y - 1); j <= Math.min(gh - 1, y + 1); j++) for (let i = Math.max(0, x - 1); i <= Math.min(gw - 1, x + 1); i++) if (held(j * gw + i)) return true;
    return false;
  };
  const D = atlas.data,
    W2 = ATLAS_W * 2;
  let cut = false,
    x0 = 1e9,
    y0 = 1e9,
    x1 = -1,
    y1 = -1;
  for (let y = 0; y < gh; y++)
    for (let x = 0; x < gw; x++) {
      const k = y * gw + x;
      if (held(k)) continue;
      const f = firm(p, k);
      if (!f && near(x, y)) continue; // the ragged edge of what stays
      let some = false;
      for (let j = y * 4; j < Math.min(p.rows, y * 4 + 4); j++)
        for (let i = x * 4, o = p.s.off + j * W2 + i * 2; i < Math.min(p.cols, x * 4 + 4); i++, o += 2)
          if (D[o] < 128 || D[o + 1] < 128) {
            some = true;
            D[o] = D[o + 1] = 255;
          }
      if (!some && !f) continue;
      cut = true;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      if (f) list.push(k);
    }
  if (!cut) return false;
  // timbers in it
  for (const l of p.lines) {
    if (!l.alive) continue;
    const c = Math.min((l.ax ? gh : gw) - 1, (l.c / CELL) | 0);
    for (let s = 0; s < l.n; s++) {
      if (l.hp[s] <= 0) continue;
      const i = Math.min((l.ax ? gw : gh) - 1, ((l.a0 + (s + 0.5) * l.seg) / CELL) | 0);
      if (held(l.ax ? c * gw + i : i * gw + c)) continue;
      l.hp[s] = 0;
      l.alive--;
    }
  }
  const L = new Set(list),
    l = layerFor(p);
  M.makeBasis(b.set(...p.U), a.set(...p.N), new V(-p.V[0], -p.V[1], -p.V[2]));
  const q = new THREE.Quaternion().setFromRotationMatrix(M);
  let n = 0;
  for (const k of list) {
    if (!L.has(k)) continue;
    // as large a rectangle as there is from here
    const x = k % gw,
      y = (k / gw) | 0;
    let w = 1,
      h = 1;
    while (w < 9 && x + w < gw && L.has(k + w)) w++;
    for (; h < 9 && y + h < gh; h++) {
      let ok = true;
      for (let i = 0; i < w && ok; i++) ok = L.has(k + h * gw + i);
      if (!ok) break;
    }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) L.delete(k + j * gw + i);
    if (w * h < 2 || n++ > 40) continue;
    pt(p, (x + w / 2) * CELL, (y + h / 2) * CELL, 0, a);
    rubble.slab(a.x, a.y, a.z, (w * CELL) / 2, Math.max(0.03, p.hw * 0.8), (h * CELL) / 2, q, l.layer, { vx: rs() * 0.4, vz: rs() * 0.4, wx: rs() * 1.5, wy: rs() * 0.6, wz: rs() * 1.5, surf: l.surface, jit: 0.2, wait: rnd() * 0.12 });
  }
  K.trimmed(p, x0, y0, x1, y1);
  return true;
}
// ---------------------------------------------------------------- every frame, from index.js
/** something of p has been taken away */
export function touched() {
  if (quiet || !K) return;
  dirty = true;
}
export function hush(on) {
  quiet = on;
  dirty = false;
  queue.length = 0;
  job = null;
}
export function update(dt) {
  if (!K) return;
  const t0 = performance.now();
  t -= dt;
  while (queue.length && queue[0].at <= G.time && performance.now() - t0 < 3) {
    const { l } = queue.shift();
    l.state = 2;
    fall(l.p);
  }
  for (let i = hurt.length - 1; i >= 0; i--) if (G.time >= hurt[i].t) under(hurt.splice(i, 1)[0]);
  if (job) {
    while (performance.now() - t0 < 2.2)
      if (job.next().done) {
        job = null;
        queue.sort((x, y) => x.at - y.at);
        break;
      }
  } else if (dirty && t <= 0 && !K.waiting()) {
    dirty = false;
    t = 0.3;
    weigh();
    job = flood();
  }
  rubble.update(dt);
  stats.ms = performance.now() - t0;
  stats.max = Math.max(stats.max, stats.ms);
}
// whoever stood below
function under(h) {
  const o2 = h.out,
    nx = Math.abs(h.p.N[0]) * o2,
    nz = Math.abs(h.p.N[2]) * o2;
  for (const o of G.ops?.list || []) {
    if (!o.alive || o.pos.y > h.y - 0.9 || o.pos.y < h.y - 6.5) continue;
    if (o.pos.x < h.min[0] - nx - 0.15 || o.pos.x > h.max[0] + nx + 0.15 || o.pos.z < h.min[2] - nz - 0.15 || o.pos.z > h.max[2] + nz + 0.15) continue;
    if (h.out > 0.2 && ((o.pos.x - h.p.C[0]) * h.p.N[0] + (o.pos.z - h.p.C[2]) * h.p.N[2]) * h.side < -0.4) continue;
    if (G.world.los && floorAt(o.pos.x, o.pos.z, h.y - 0.3) > o.pos.y + 1.2) continue; // another floor in between
    G.ops.damage(o, {
      amount: 55 + rnd() * 80,
      zone: 'torso',
      dir: new V(0, -1, 0),
      point: o.pos.clone().setY(o.pos.y + 1.5),
      shooter: null,
      stats: { name: 'Falling wall' },
      blast: true,
    });
  }
}
export function reset() {
  queue.length = 0;
  hurt.length = 0;
  job = null;
  dirty = false;
  t = 0;
  stats.falls = stats.floats = stats.max = 0;
  for (const l of loads) {
    l.state = 0;
    l.pile = 0;
    l.told = false;
  }
  for (const c of bear) {
    c.v = -1;
    c.on = 1;
  }
  rubble.reset();
}
export const peek = () => ({ bear, loads, byP, touch, queue, earth });
void skinSolid;
void TX;
void fill;
