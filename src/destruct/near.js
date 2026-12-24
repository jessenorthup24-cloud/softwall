// How deep something sits in the house and the shortest way out: walls, floors, boards, glass, steel, furniture, earth, as they are at this moment,
// holes included. Asked by src/body/room.js for guns and limbs, which no physics keeps out of a wall. Nothing here allocates once it has run a while.
import { sample } from './mask.js';
import { parts as S } from './parts.js';
import { W, gatherNear, isEarth } from './query.js';
const SHEET = 0.03, // half a layer of boards
  PANE = 0.012,
  WALL = 0,
  BARR = 1,
  GLASS = 2,
  STEEL = 3;
const RING = [];
for (let i = 0; i < 8; i++) RING.push([Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)]);
const STEPS = [0.025, 0.05, 0.085, 0.13, 0.19];
const c3 = [0, 0, 0],
  lat = [0, 0, 0]; // way out along the wall: u, v, length
let hard = false; // asked for a hand or an arm: a hole too small for an arm at work is as good as none
/** is there something at u,v of this layer? */
const solid = (s, u, v) => there(s, u, v) || (hard && inside(s, u, v) && !wide(s, u, v));
/** in the wall, the boards or the pane itself, not in a doorway or beside the window */
function inside(s, u, v) {
  const p = s.p;
  if (s.k !== WALL) return u > s.o.u0 && u < s.o.u1 && v > s.o.v0 && v < s.o.v1;
  if (!p.wall || u < 0 || v < 0 || u > p.w || v > p.h) return false;
  for (let i = 0; i < p.openings.length; i++) {
    const o = p.openings[i];
    if (u > o.u0 && u < o.u1 && v > o.v0 && v < o.v1) return false;
  }
  return true;
}
/** room for an arm: a round gap 2 × ARM_R across somewhere about here */
const ARM_R = 0.3;
function wide(s, u, v) {
  const w = s.k !== WALL;
  for (let k = -1; k < 8; k++) {
    const x = k < 0 ? u : u + RING[k][0] * 0.15,
      y = k < 0 ? v : v + RING[k][1] * 0.15;
    let ok = true;
    for (let i = 0; i < 8 && ok; i++) {
      const a = x + RING[i][0] * ARM_R,
        b = y + RING[i][1] * ARM_R;
      ok = !there(s, a, b) && (!w || inside(s, a, b));
    }
    if (ok) return true;
  }
  return false;
}
function there(s, u, v) {
  const p = s.p;
  if (s.k === WALL) {
    if (u < 0 || v < 0 || u > p.w || v > p.h) return false;
    for (let i = 0; i < p.openings.length; i++) {
      const o = p.openings[i];
      if (u > o.u0 && u < o.u1 && v > o.v0 && v < o.v1) return false;
    }
    if (!p.damaged) return true;
    if (sample(p.s, 0, u, v) < 127.5 || sample(p.s, 1, u, v) < 127.5) return true;
    for (let i = 0; i < p.lines.length; i++) {
      const l = p.lines[i];
      if (!l.alive) continue;
      const a = l.ax ? u : v,
        b = l.ax ? v : u;
      if (Math.abs(b - l.c) < l.half && a >= l.a0 && a <= l.a1 && l.hp[Math.min(l.n - 1, ((a - l.a0) / l.seg) | 0)] > 0) return true;
    }
    return false;
  }
  const o = s.o;
  if (u <= o.u0 || u >= o.u1 || v <= o.v0 || v >= o.v1) return false;
  return sample(s.s, 0, u - o.u0, v - o.v0) < 127.5;
}
/** a round thing of radius r at u,v: does it touch? */
function disc(s, u, v, r) {
  if (solid(s, u, v)) return true;
  if (r < 0.004) return false;
  for (let i = 0; i < 8; i++) if (solid(s, u + RING[i][0] * r, v + RING[i][1] * r)) return true;
  return false;
}
export class Near {
  constructor() {
    this.L = []; // layers
    this.n = 0;
    this.B = new Int32Array(160); // furniture
    this.nb = 0;
    this.A = []; // boxes that never move
    this.x = this.y = this.z = 0;
    this.earth = false;
    this.kind = 0; // what the last push() found worst: 0 wall or floor, 1 boards, 2 glass, 3 steel, 4 something else
  }
  /** what is around x y z, seen by somebody who stands there: that is the side of every wall things are pushed back to */
  take(x, y, z, r, stuff = true) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.n = this.nb = 0;
    this.A.length = 0;
    if (!W.g) return this;
    const [near, nn] = gatherNear(x - r, y - r, z - r, x + r, y + r, z + r);
    for (let q = 0; q < nn; q++) {
      const i = near[q];
      if (i >= W.NB) {
        if (stuff && this.nb < this.B.length) this.B[this.nb++] = i - W.NB;
        continue;
      }
      if (i >= W.NP) {
        this.A.push(W.solids[i - W.NP]);
        continue;
      }
      const p = W.P[i],
        w = x * p.N[0] + y * p.N[1] + z * p.N[2] - p.dO;
      if (Math.abs(w) > r + p.hw + 0.05) continue;
      this.add(p, WALL, 0, p.hw, w, null, null);
      for (const o of p.openings) {
        const b = o.barr,
          g = o.glass;
        if (b?.on) this.add(p, BARR, b.w, SHEET, w, o, b.s);
        if (g?.on && !g.broken) this.add(p, GLASS, 0, PANE, w, o, g.s);
      }
      const t = p.steel;
      if (t?.on) this.add(p, STEEL, t.w, 0.02, w, t, t.s);
    }
    this.earth = y > 0 && y - r < 0;
    return this;
  }
  add(p, k, wc, t, w, o, s) {
    const e = (this.L[this.n] ||= { p: null, k: 0, wc: 0, t: 0, side: 1, g: 1, in: false, o: null, s: null });
    this.n++;
    e.p = p;
    e.k = k;
    e.wc = wc;
    e.t = t;
    e.o = o;
    e.s = s;
    e.side = e.g = w - wc >= 0 ? 1 : -1;
  }
  /** a long thing starts at x y z: from which side does it come to each wall? Usually his own, unless he has already put it through a hole */
  from(x, y, z) {
    for (let i = 0; i < this.n; i++) {
      const s = this.L[i],
        N = s.p.N,
        w = x * N[0] + y * N[1] + z * N[2] - s.p.dO - s.wc;
      s.g = s.side;
      s.in = false;
      hard = true;
      if (w * s.side < 0) {
        s.in = this.cross(s, this.x, this.y, this.z, x, y, z, 0.03); // it begins behind the wall: all of it has to come back
        if (!s.in) s.g = -s.side;
      }
    }
    hard = false;
  }
  /** does the way from a to b go through something of this layer? */
  cross(s, ax, ay, az, bx, by, bz, r) {
    const p = s.p,
      N = p.N,
      wa = ax * N[0] + ay * N[1] + az * N[2] - p.dO - s.wc,
      wb = bx * N[0] + by * N[1] + bz * N[2] - p.dO - s.wc;
    if (wa * wb >= 0) return false;
    const t = wa / (wa - wb),
      x = ax + (bx - ax) * t - p.O[0],
      y = ay + (by - ay) * t - p.O[1],
      z = az + (bz - az) * t - p.O[2];
    return disc(s, x * p.U[0] + y * p.U[1] + z * p.U[2], x * p.V[0] + y * p.V[1] + z * p.V[2], r);
  }
  /** nearest free place for the round thing in the plane of the wall → lat */
  side(s, u, v, r, max) {
    lat[2] = max;
    const p = s.p,
      m = r + 0.004;
    if (s.k === WALL) {
      for (let i = 0; i < p.openings.length; i++) {
        const o = p.openings[i];
        if (o.u1 - o.u0 < 2 * m || o.v1 - o.v0 < 2 * m) continue;
        this.try(s, Math.max(o.u0 + m, Math.min(o.u1 - m, u)) - u, Math.max(o.v0 + m, Math.min(o.v1 - m, v)) - v, u, v, r, false);
      }
      // past the end of the wall, if nothing else begins there
      this.try(s, -m - u, 0, u, v, r, true);
      this.try(s, p.w + m - u, 0, u, v, r, true);
      this.try(s, 0, -m - v, u, v, r, true);
      this.try(s, 0, p.h + m - v, u, v, r, true);
      if (!p.damaged) return;
    } else {
      // boards and glass end where the opening ends, and there is the wall
    }
    for (let k = 0; k < STEPS.length && STEPS[k] < lat[2]; k++)
      for (let i = 0; i < 8; i++) {
        const a = RING[i][0] * STEPS[k],
          b = RING[i][1] * STEPS[k];
        if (!disc(s, u + a, v + b, r)) this.try(s, a, b, u, v, r, true);
      }
  }
  try(s, du, dv, u, v, r, look) {
    const l = Math.hypot(du, dv);
    if (l >= lat[2] || l > 0.3) return;
    if (look) {
      // not into the next wall
      const p = s.p;
      for (let k = 0; k < 3; k++) c3[k] = p.O[k] + p.U[k] * (u + du) + p.V[k] * (v + dv) + p.N[k] * s.wc;
      for (let i = 0; i < this.n; i++) {
        const q = this.L[i],
          P = q.p;
        if (q === s) continue;
        const x = c3[0] - P.O[0],
          y = c3[1] - P.O[1],
          z = c3[2] - P.O[2];
        if (Math.abs(x * P.N[0] + y * P.N[1] + z * P.N[2] - q.wc) < q.t + r * 0.7 && solid(q, x * P.U[0] + y * P.U[1] + z * P.U[2], x * P.V[0] + y * P.V[1] + z * P.V[2])) return;
      }
    }
    lat[0] = du;
    lat[1] = dv;
    lat[2] = l;
  }
  /** a ball at x y z that hangs on fx fy fz. Returns how deep it is in the worst thing, o: the way out of it (length = depth).
   *  gun: sides as from() found them. skip: 1 no furniture, 2 no floors, 4 no walls. arm: a hand, an arm or what is behind the hand: not through a small hole */
  push(x, y, z, r, fx, fy, fz, o, gun = false, skip = 0, arm = false) {
    let best = 0;
    hard = arm;
    for (let i = 0; i < this.n; i++) {
      const s = this.L[i],
        p = s.p,
        N = p.N;
      if ((skip & 2 && p.flat) || (skip & 4 && !p.flat)) continue;
      const sd = gun ? s.g : s.side,
        qx = x - p.O[0],
        qy = y - p.O[1],
        qz = z - p.O[2],
        ws = (qx * N[0] + qy * N[1] + qz * N[2] - s.wc) * sd;
      if (ws >= s.t + r) continue;
      if (ws <= -(s.t + r)) {
        // on the other side altogether
        const d = s.t + r - ws;
        if (d <= best || !((gun && s.in) || this.cross(s, fx, fy, fz, x, y, z, r * 0.8))) continue;
        best = d;
        this.kind = s.k;
        o[0] = N[0] * sd * d;
        o[1] = N[1] * sd * d;
        o[2] = N[2] * sd * d;
        continue;
      }
      const u = qx * p.U[0] + qy * p.U[1] + qz * p.U[2],
        v = qx * p.V[0] + qy * p.V[1] + qz * p.V[2],
        e = Math.abs(ws) - s.t,
        rr = e > 0 ? Math.sqrt(r * r - e * e) : r;
      if (!disc(s, u, v, rr)) continue;
      const far = ws < 0 && !(gun && s.in) && !this.cross(s, fx, fy, fz, x, y, z, r * 0.8),
        n = far ? -sd : sd;
      let d = far ? s.t + r + ws : s.t + r - ws;
      if (d <= best) continue;
      this.side(s, u, v, rr, d);
      if (lat[2] < d) {
        d = lat[2];
        if (d <= best) continue;
        for (let k = 0; k < 3; k++) o[k] = p.U[k] * lat[0] + p.V[k] * lat[1];
      } else {
        o[0] = N[0] * n * d;
        o[1] = N[1] * n * d;
        o[2] = N[2] * n * d;
      }
      best = d;
      this.kind = s.k;
    }
    hard = false;
    for (let i = 0; i < this.A.length; i++) {
      if (skip & 4) break;
      const b = this.A[i];
      let d = 9,
        ax = 0,
        sg = 1;
      for (let k = 0; k < 3; k++) {
        const c = k === 0 ? x : k === 1 ? y : z,
          a = c - b.min[k] + r,
          e = b.max[k] - c + r;
        if (a < d) {
          d = a;
          ax = k;
          sg = -1;
        }
        if (e < d) {
          d = e;
          ax = k;
          sg = 1;
        }
      }
      if (d > best) {
        best = d;
        o[0] = o[1] = o[2] = 0;
        o[ax] = sg * d;
      }
    }
    if (!(skip & 1))
      for (let i = 0; i < this.nb; i++) {
        const k = this.B[i],
          j = k * 3,
          m = k * 9,
          a = x - S.c[j],
          b = y - S.c[j + 1],
          c = z - S.c[j + 2];
        let d = 9,
          ax = 0,
          sg = 1;
        for (let q = 0; q < 3; q++) {
          const l = a * S.B[m + q * 3] + b * S.B[m + q * 3 + 1] + c * S.B[m + q * 3 + 2],
            e = S.h[j + q] + r - Math.abs(l);
          if (e < d) {
            d = e;
            ax = q;
            sg = l < 0 ? -1 : 1;
            if (d <= best) break;
          }
        }
        if (d > best && S.alive[k]) {
          best = d;
          this.kind = 4;
          for (let q = 0; q < 3; q++) o[q] = S.B[m + ax * 3 + q] * sg * d;
        }
      }
    if (this.earth && !(skip & 2) && r - y > best && isEarth(x, z)) {
      best = r - y;
      o[0] = o[2] = 0;
      o[1] = best;
    }
    return best;
  }
}
