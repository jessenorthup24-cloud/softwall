// Room for a gun and for the man who holds it. Nothing in the physics keeps a held gun or the arms on it out of a wall (they used to catch on every
// door frame), so it is settled here, once, for everybody and every camera: how far a wall, a board or a pane makes him draw the gun in and lower or
// raise it (h.tk, h.td: the aim, the trigger and the player's own view go by them), and at the end of every frame a last look at what is about to be
// drawn, in which gun, elbows, head and feet are put back on his side of the wall.
// One rule for holes, corners, sills, furniture and doorways alike: only what is in front of the forward hand may reach through something or past
// it. Hands, arms and the rest of the gun need room of their own (Near.push, `arm`). If there is none he first makes some: a step back or aside when
// he wants to shoot and could from there (h.give, taken by player.js and ops.js); if not, the gun goes down with the butt in his shoulder, or up,
// and with no room at all across his chest (drawIn), all poses arms can do.
import * as THREE from 'three';
import { G, clamp, damp, smooth } from '../core/ctx.js';
import { Near } from '../destruct/near.js';
import { S, ik2 } from '../dw/core/pose.js';
import { v3, q4, qv, qm, set3, cp, ax, nq, nl } from '../dw/weapons/vq.js';
import { HAND } from '../dw/weapons/hand.js';
import { ARM, armIK, reachable } from '../dw/weapons/arms.js';
const EPS = 0.004,
  AWAY = 0.03, // how much further than needed he holds it off while he moves about
  PALM = 0.09, // from the wrist to the end of the hand along the gun
  LOW = { falling: 1, down: 1, crawl: 1, getup: 1, dead: 1 };
const o3 = [0, 0, 0],
  bo = [0, 0, 0],
  t0 = v3(),
  t1 = v3(),
  t2 = v3(),
  p1 = v3(),
  p2 = v3(),
  q0 = q4(),
  q1 = q4(),
  q2 = q4(),
  pole = v3(),
  p0 = v3(),
  qs = q4(),
  ONE = [1, 0, 0],
  FWD = [0, 0, 1],
  D = { d: 0, i: -1 };
/** a gun as a row of balls in its own frame: x y z r, and whether it is behind the end of the forward hand. The first one is where the others hang on */
function balls(g) {
  const m = g.m;
  if (m.balls) return m.balls;
  const L = [],
    z0 = m.bbox[0][2],
    z1 = m.muzzle[2],
    n = Math.ceil((z1 - z0 - 0.03) / 0.05);
  L.push([0, 0.005, 0.02, 0.024]);
  for (let i = 0; i <= n; i++) {
    const z = z0 + 0.016 + ((z1 - z0 - 0.026) * i) / n,
      k = clamp((z - z0) / Math.max(0.05, -z0), 0, 1),
      f = clamp(z / Math.max(0.05, z1), 0, 1);
    L.push([0, z < 0 ? (m.butt?.[1] ?? 0) * (1 - k) + 0.01 * k : 0.01 * (1 - f) + m.muzzle[1] * f, z, z > z1 * 0.72 ? 0.017 : 0.024]);
  }
  const T = g.T,
    b = m.magBox;
  if (b && T) for (const k of [0.15, 0.6]) L.push([0, b[0][1] * (1 - k) + b[1][1] * k + 0.012, (b[0][2] + b[1][2]) / 2, 0.016]);
  if (m.sight) L.push([0, m.sight[1] + 0.012, m.sight[2], 0.018]);
  L.push([0, m.bbox[1][1] - 0.014, m.sight?.[2] ?? 0, 0.012]);
  // the hands on it: about the knuckles
  if (T)
    for (const [w, s] of [
      [T.grip, 'R'],
      [T.sup, 'L'],
    ]) {
      const F = qv(t0, w.q, HAND[s].F),
        x = w.p[0] + F[0] * 0.085,
        y = w.p[1] + F[1] * 0.085,
        z = w.p[2] + F[2] * 0.085,
        N = qv(t1, w.q, HAND[s].N);
      L.push([x + N[0] * 0.012, y + N[1] * 0.012, z + N[2] * 0.012, 0.05]);
    }
  const front = T ? Math.max(T.grip.p[2] + PALM, T.sup.p[2] + PALM) : 0.1;
  m.front = front;
  return (m.balls = L.map(x => Float32Array.from([...x, x[2] < front ? 1 : 0])));
}
/** worst ball of the gun at p,q → D.d, D.i and bo (way out) */
function worst(N, B, p, q, extra, skip) {
  D.d = 0;
  D.i = -1;
  qv(p0, q, B[0]);
  const fx = p0[0] + p[0],
    fy = p0[1] + p[1],
    fz = p0[2] + p[2];
  for (let i = 0; i < B.length; i++) {
    const b = B[i];
    qv(t0, q, b);
    const d = N.push(t0[0] + p[0], t0[1] + p[1], t0[2] + p[2], b[3] + extra, fx, fy, fz, o3, true, skip, b[4] > 0);
    if (d > D.d) {
      D.d = d;
      D.i = i;
      bo[0] = o3[0];
      bo[1] = o3[1];
      bo[2] = o3[2];
    }
  }
  // the arms that hold it: a wall between shoulder and hand is a wall in front of the gun as well
  if (reach.on)
    for (let e = 0; e < 2; e++) {
      const i = B.length - 2 + e,
        s = reach.s[e];
      qv(t0, q, B[i]);
      for (let k = 0; k < 3; k++) t0[k] += p[k];
      for (const f of ARMS) {
        const d = N.push(t0[0] + (s[0] - t0[0]) * f, t0[1] + (s[1] - t0[1]) * f, t0[2] + (s[2] - t0[2]) * f, 0.035 + extra, N.x, N.y, N.z, o3, false, 1, true);
        if (d > D.d) {
          D.d = d;
          D.i = i;
          bo[0] = o3[0];
          bo[1] = o3[1];
          bo[2] = o3[2];
        }
      }
    }
  return D.d;
}
const ARMS = [0.3, 0.6],
  reach = { on: false, s: [v3(), v3()] };
/** where his shoulders are: right, left. Only while both hands are on the gun of a man on his feet */
function shoulders(h, o) {
  reach.on = !!o && h.lw > 0.5 && h.rw > 0.5 && !h.rl;
  if (reach.on)
    for (let e = 0; e < 2; e++) {
      const j = S.J[e ? 'armL' : 'armR'] * 3;
      set3(reach.s[e], o.wp[j], o.wp[j + 1], o.wp[j + 2]);
    }
}
/** nudge the gun out of what it touches, as a stiff rod that is moved and turned a little. True if that was enough */
function nudge(N, B, p, q, extra, skip, n, maxT, maxR) {
  let T = 0,
    R = 0;
  for (let k = 0; k < n; k++) {
    const d = worst(N, B, p, q, extra, skip);
    if (d < EPS) return true;
    const b = B[D.i];
    qv(t1, q, b); // arm from the grip
    const nx = bo[0] / d,
      ny = bo[1] / d,
      nz = bo[2] / d,
      cx = t1[1] * nz - t1[2] * ny,
      cy = t1[2] * nx - t1[0] * nz,
      cz = t1[0] * ny - t1[1] * nx,
      I = 0.12,
      w = 1 + (cx * cx + cy * cy + cz * cz) / I,
      l = (d + 0.001) / w,
      a = (Math.hypot(cx, cy, cz) * l) / I;
    T += l;
    R += a;
    if (T > maxT || R > maxR) return false;
    p[0] += nx * l;
    p[1] += ny * l;
    p[2] += nz * l;
    if (a > 1e-5) {
      ax(q0, cx, cy, cz, a);
      qm(q, q0, q);
      nq(q);
    }
  }
  return worst(N, B, p, q, extra, skip) < EPS * 2;
}
const barrel = q => (qv(t2, q, FWD), Math.asin(clamp(t2[1], -1, 1)));
// ── how he holds it where there is little room. In the frame of the chest, like the stances in hold.js: right wrist, muzzle direction (left, up, forward), roll
const CLOSE = {
    // found by trying thousands of them on every gun for the least strain in both arms (all wrists, forearms and elbows inside what they can do)
    long: [
      [[-0.24, 1.26, 0.21], [0.92, -0.62, -0.1], 0.55], // across his chest, muzzle low on the left
      [[-0.185, 1.035, 0.2], [0.96, 1, -0.05], 0.42], // muzzle high
    ],
    short: [
      [[0.005, 1.32, 0.232], [0.19, -1.1, -0.3], -0.38],
      [[-0.02, 1.2, 0.23], [0.2, 0.9, 0.25], 0],
    ],
    in: [[-0.043, 1.334, 0.25], [0, 0, 1], 0.15], // a handgun taken in to the chest, still on its line
  },
  Kd = { p: v3(), q: q4() },
  Ku = { p: v3(), q: q4() },
  Ki = { p: v3(), q: q4() },
  cc = v3(),
  butt = v3();
/** those places for this man and gun as he stands in pose o. Before any drawIn() */
function close(h, o) {
  const j = S.J.chest,
    C = h.long ? CLOSE.long : CLOSE.short,
    q = o.wq.subarray(j * 4, j * 4 + 4);
  set3(cc, o.wp[j * 3], o.wp[j * 3 + 1], o.wp[j * 3 + 2]);
  h.carry(C[0], Kd.p, Kd.q, q, cc);
  h.carry(C[1], Ku.p, Ku.q, q, cc);
  if (!h.long) h.carry(CLOSE.in, Ki.p, Ki.q, q, cc);
  const m = h.gun.m;
  set3(butt, 0, m.butt?.[1] ?? 0, h.long ? h.pull_(m) : 0);
}
/** the gun held closer by k (0..1), dir 1 muzzle down, -1 up, between them on its way from one to the other. First the arms bend a little, then it turns about the shoulder it rests in, at last he
 *  has it across his chest */
export function drawIn(p, q, k, dir, long) {
  if (k <= 0) return;
  const e = barrel(q);
  if (long) {
    const b = (butt[2] < -0.24 ? 0.05 : 0.015) * smooth(clamp(k / 0.25, 0, 1)); // short stocks have the elbow bent as it is
    for (let i = 0; i < 3; i++) p[i] -= t2[i] * b;
  } else {
    const b = smooth(clamp(k / 0.5, 0, 1));
    for (let i = 0; i < 3; i++) p[i] += (Ki.p[i] - p[i]) * b;
  }
  const a = tip(k, dir, e);
  if (Math.abs(a) > 1e-4) {
    qv(t0, q, butt);
    for (let i = 0; i < 3; i++) p[i] += t0[i];
    qv(t1, q, ONE);
    ax(q0, t1[0], t1[1], t1[2], a);
    qm(q, q0, q);
    qv(t0, q, butt);
    for (let i = 0; i < 3; i++) p[i] -= t0[i];
  }
  const c = smooth(clamp((k - 0.4) / 0.5, 0, 1));
  if (c > 0) {
    const u = (1 - dir) / 2;
    nl(q0, Kd.q, Ku.q, u);
    for (let i = 0; i < 3; i++) p[i] += (Kd.p[i] + (Ku.p[i] - Kd.p[i]) * u - p[i]) * c;
    nl(q, q, q0, c);
  }
}
/** as far as it is tipped with the butt in the shoulder (radians from level). Further than this wrists do not go: then it comes across the chest */
export const TIP = 0.9;
/** how far it is tipped at k, starting from a barrel at pitch e. Also what the player's own view does (src/tps/eyes.js) */
export const tip = (k, dir, e) => ((1 + dir) * Math.max(0, TIP + e) - (1 - dir) * Math.max(0, TIP - e)) * 0.5 * smooth(clamp((k - 0.22) / 0.6, 0, 1));
/** smallest k that gives it room, 1.x if there is none */
function least(N, B, p, q, dir, long, extra, skip) {
  let lo = 0,
    hi = -1;
  for (let k = 0.16; k < 1.05; k += 0.14) {
    cp(p1, p);
    cp(q1, q);
    drawIn(p1, q1, Math.min(1, k), dir, long);
    if (nudge(N, B, p1, q1, extra, skip, 4, 0.06, 0.16)) {
      hi = Math.min(1, k);
      break;
    }
    lo = k;
  }
  if (hi < 0) return 1 + D.d;
  for (let i = 0; i < 3; i++) {
    const k = (lo + hi) / 2;
    cp(p1, p);
    cp(q1, q);
    drawIn(p1, q1, k, dir, long);
    if (nudge(N, B, p1, q1, extra, skip, 4, 0.06, 0.16)) hi = k;
    else lo = k;
  }
  return hi;
}
const near = c => (c.room ||= new Near());
function look(c, x, y, z, r) {
  const N = near(c),
    e = c.roomAt || (c.roomAt = [9e9, 0, 0, -1]);
  // the same few walls until he has moved or something has changed
  if (e[3] === changed && Math.abs(e[0] - x) + Math.abs(e[1] - y) + Math.abs(e[2] - z) < 0.03 && ++c.roomN < 6) return N;
  c.roomN = 0;
  e[0] = x;
  e[1] = y;
  e[2] = z;
  e[3] = changed;
  return N.take(x, y, z, r);
}
let changed = 0;
export const room = {
  init() {
    for (const n of ['worldChanged', 'phase', 'barricade', 'glass']) G.on(n, () => changed++);
  },
  /** where he is for certain, on his own side of every wall: the middle of the capsule he walks in, his hips once he is down */
  at(c, P) {
    const op = c.op,
      w = P.wp;
    if (LOW[c.state] || !op?.alive) return look(c, w[0], w[1] + 0.12, w[2], 1.35);
    const h = clamp(w[1] + 0.25, op.pos.y + 0.5, op.pos.y + 1.4);
    return look(c, op.pos.x, h, op.pos.z, 1.35);
  },
  /** called with the place the gun is meant to go to, every tick: works out h.tk and h.td and draws the goal in. dt since the last one */
  goal(h, p, q, dt, stow) {
    const c = h.c,
      low = LOW[c.state];
    if (!h.gun || !c.op || stow > 0.6 || low || h.slung) {
      h.tk = damp(h.tk, 0, 8, dt);
      h.give = null;
      return;
    }
    close(h, c.target);
    cp(keepP, p);
    cp(keepQ, q);
    const f = (h.off ||= [0, 0]), // held to the right, held higher
      g = (h.offT ||= [0, 0, 0]),
      N = this.at(c, c.target),
      B = balls(h.gun),
      n = (h.beat = (h.beat || 0) + 1);
    shoulders(h, c.target);
    qv(t1, q, FWD);
    const l = Math.hypot(t1[0], t1[2]) || 1,
      rx = -t1[2] / l,
      rz = t1[0] / l,
      held = o => {
        cp(p1, keepP);
        cp(q1, keepQ);
        p1[0] += rx * o[0];
        p1[2] += rz * o[0];
        p1[1] += o[1];
        N.from(p1[0], p1[1], p1[2]);
        return nudge(N, B, p1, q1, AWAY, 0, 4, 0.06, 0.16);
      };
    if (h.up < 0.5) {
      g[0] = g[1] = 0;
      h.hole = 0;
    } else if (h.hole > 0 && n % 8 === 0) {
      // through a hole a little beside the line: is it still needed, is it still there?
      if (held(NIL) || !held(g)) g[0] = g[1] = h.hole = 0;
    }
    f[0] = damp(f[0], g[0], 9, dt);
    f[1] = damp(f[1], g[1], 9, dt);
    if (Math.abs(f[0]) + Math.abs(f[1]) > 0.001) {
      p[0] += rx * f[0];
      p[2] += rz * f[0];
      p[1] += f[1];
    }
    h.stay = Math.max(0, (h.stay || 0) - dt);
    let want = 0;
    if (!(N.n || N.nb || N.A.length)) h.give = null;
    const yw = Math.atan2(t1[0], t1[2]),
      dy = Math.atan2(Math.sin(yw - (h.yw ?? yw)), Math.cos(yw - (h.yw ?? yw)));
    h.yw = yw;
    h.yr = damp(h.yr || 0, clamp(dy / dt, -7, 7), 18, dt); // how fast he swings it round
    if (N.n || N.nb || N.A.length) {
      const ex = AWAY * (h.tk > 0.02 ? 1.4 : 1); // a little further than where it began, so it does not flutter at the edge
      cp(p2, p);
      cp(q2, q);
      N.from(p2[0], p2[1], p2[2]);
      cp(p1, p2);
      cp(q1, q2);
      const ok = nudge(N, B, p1, q1, ex, 0, 4, 0.06, 0.16);
      if (ok) {
        // only brushing past: give way by that little
        cp(p, p1);
        cp(q, q1);
      } else {
        h.why = N.kind;
        // a hole or an open window just above or beside the barrel, and his eyes on it: he holds the gun to it
        if (h.up > 0.5 && h.sees !== false && !(h.hole > 0) && n % 5 === 0)
          for (const o of OFFS)
            if (held(o)) {
              g[0] = o[0];
              g[1] = o[1];
              h.hole = 1;
              break;
            }
        N.from(p2[0], p2[1], p2[2]);
        want = this.need(h, N, B, p2, q2, ex);
      }
      this.make(h, N, B, p2, q2, ex, ok, rx, rz);
      // where it will be in a moment, walking or turning: a door frame should not have to throw it aside
      const vx = c.root.vx || 0,
        vz = c.root.vz || 0,
        turn = Math.abs(h.yr) > 0.5 ? h.yr * 0.1 : 0;
      if (want < 0.95 && ((vx * vx + vz * vz > 0.25 && !h.stop) || turn)) {
        const w = c.target.wp;
        ax(q0, 0, 1, 0, turn);
        set3(t1, p2[0] - w[0], 0, p2[2] - w[2]);
        qv(t1, q0, t1);
        p2[0] = w[0] + t1[0] + vx * 0.1;
        p2[2] = w[2] + t1[2] + vz * 0.1;
        qm(q2, q0, q2);
        cp(p1, p2);
        cp(q1, q2);
        N.from(p2[0], p2[1], p2[2]);
        if (!nudge(N, B, p1, q1, 0.01, 0, 4, 0.06, 0.16)) want = Math.max(want, this.need(h, N, B, p2, q2, 0.01) * 0.9);
      }
    }
    if (want > h.tk) {
      h.tk += (want - h.tk) * (1 - Math.exp(-dt * 26));
      h.stay = 0.09;
    } else if (h.stay <= 0 && !(want > h.tk - 0.08 && want > 0.05)) h.tk = damp(h.tk, want, want > 0 ? 6 : 7.5, dt);
    if (h.tk < 0.004) h.tk = 0;
    h.dd = damp(h.dd ?? 1, h.td || 1, h.tk > 0.05 ? 11 : 30, dt);
    drawIn(p, q, h.tk, h.dd, h.long);
    if (!(Math.abs(p[0] + p[1] + p[2] + q[0] + q[3]) < 1e5)) {
      cp(p, keepP);
      cp(q, keepQ);
      h.tk = 0;
    }
  },
  /** he wants to shoot and the gun has no room here: is there some a step back, or aside? Then he takes it (h.give: way in metres), and as long as he
   *  aims he does not walk back into it (h.stop: no further that way). ok: it fits as it is */
  make(h, N, B, p, q, ex, ok, rx, rz) {
    const c = h.c,
      op = c.op,
      I = c.intent,
      wish = h.up > 0.5 && !c.drive.air && (op.isPlayer ? h.wish : I.aiming || I.fire);
    if (!wish) {
      h.give = h.stop = null;
      return;
    }
    if ((h.beat + op.id) % 3 || (I.aiming && h.ads < 0.85)) return; // the gun comes up first
    // only where he could not walk on anyway: at a window, boards, a sofa, the end of a wall. In a doorway or on the stairs the gun gives way, not he
    const X = op.pos.x + rz * 0.55,
      Z = op.pos.z - rx * 0.55,
      up = k => G.world.floorAt(op.pos.x + rz * k, op.pos.z - rx * k, op.pos.y + 0.75) - op.pos.y,
      go = Math.hypot(op.vel.x, op.vel.z) > 0.6;
    if ((up(0.55) < 0.6 && up(0.28) > 0.05 && up(0.55) > up(0.28) + 0.05) || !G.world.blocked(va.set(X, op.pos.y + 0.32, Z), 0.22, 0.9)) {
      h.give = h.stop = null;
      return;
    }
    const at = (a, b) => {
        cp(p1, p);
        cp(q1, q);
        p1[0] += rx * a + rz * b;
        p1[2] += rz * a - rx * b;
        N.from(p1[0], p1[1], p1[2]);
        return nudge(N, B, p1, q1, ex, 0, 4, 0.05, 0.12);
      },
      eye = op.eye,
      sees = (a, b) => {
        va.set(eye.x + rx * a + rz * b, eye.y, eye.z + rz * a - rx * b);
        vb.set(I.exact ? I.exact[0] : I.aim[0], I.exact ? I.exact[1] : I.aim[1], I.exact ? I.exact[2] : I.aim[2]).sub(va);
        // glass is no reason not to: he shoots it out from here
        const w = G.world.raycast(va, vb.normalize(), 1.4, { bullet: true });
        return !w || w.surface === 'glass';
      };
    if (ok) {
      h.give = null;
      h.stop = at(0, 0.04 + 0.11 * Math.max(0, (c.root.vx || 0) * rz - (c.root.vz || 0) * rx)) ? null : (h.stop ||= [0, 0]);
      if (h.stop) {
        h.stop[0] = rz;
        h.stop[1] = -rx;
      }
      return;
    }
    let g = null;
    for (const w of STEPS)
      if ((!go || !w[0]) && at(w[0], w[1]) && sees(w[0], w[1])) {
        g = w;
        break;
      }
    h.stop = null;
    if (!g) h.give = null;
    else {
      h.give ||= [0, 0];
      h.give[0] = rx * g[0] + rz * g[1];
      h.give[1] = rz * g[0] - rx * g[1];
    }
  },
  /** his own feet: v is the way he is about to go this moment (m/s), room for the gun comes first while he aims */
  step(op, v) {
    const h = op.human?.hold;
    if (!h) return;
    const s = h.stop,
      g = h.give;
    if (s) {
      const k = v.x * s[0] + v.z * s[1];
      if (k > 0) {
        v.x -= s[0] * k;
        v.z -= s[1] * k;
      }
    }
    if (g) {
      const l = Math.hypot(g[0], g[1]) || 1,
        x = g[0] / l,
        z = g[1] / l,
        w = Math.min(1.5, 0.35 + l * 7),
        k = v.x * x + v.z * z;
      if (k < w) {
        v.x += x * (w - k);
        v.z += z * (w - k);
      }
    }
  },
  /** how far it has to come in at p,q, and which way it tips */
  need(h, N, B, p, q, ex) {
    const hard = h.tk > 0.1;
    let dir = h.td || 1,
      want = least(N, B, p, q, dir, h.long, ex, 0);
    if (!hard || want > 1) {
      const other = least(N, B, p, q, -dir, h.long, ex, 0),
        bias = 0.22, // down is the habit, up only over something low
        a = want + (dir > 0 ? 0 : bias),
        b = other + (dir > 0 ? bias : 0);
      if (hard ? other < want - 0.15 : b < a) {
        dir = -dir;
        want = other;
      }
    }
    h.td = dir;
    return Math.min(1, want);
  },
  /** the gun is about to be drawn at p,q: whatever is still in a wall comes out of it */
  gun(h, p, q, dt) {
    const c = h.c,
      low = LOW[c.state];
    if (h.slung) return;
    const N = this.at(c, c.out),
      B = balls(h.gun);
    if (!low) close(h, c.out);
    const was = h.kx || 0;
    h.kx = was < 0.01 ? 0 : damp(was, 0, 9, dt);
    if (!(N.n || N.nb || N.A.length || N.earth)) return;
    shoulders(h, low ? null : c.out);
    if (low) {
      N.from(c.out.wp[0], c.out.wp[1] + 0.12, c.out.wp[2]);
      if (worst(N, B, p, q, 0.002, 0) > EPS) nudge(N, B, p, q, 0.015, 0, 16, 0.8, 3);
      return;
    }
    N.from(p[0], p[1], p[2]);
    cp(t3, p);
    cp(qs, q);
    const dd = h.dd ?? 1;
    const at = k => {
      cp(p, t3);
      cp(q, qs);
      drawIn(p, q, k, dd, h.long);
      return nudge(N, B, p, q, 0.002, 0, 6, 0.07, 0.2);
    };
    if (at(h.kx)) return;
    if (was > h.kx && at(was)) {
      h.kx = was; // no closer yet
      return;
    }
    cp(p, t3);
    cp(q, qs);
    h.kx = Math.min(1, was + 0.3, least(N, B, p, q, dd, h.long, 0.002, 0));
    if (at(h.kx)) return;
    cp(p, t3);
    cp(q, qs);
    drawIn(p, q, h.kx, dd, h.long);
    // whatever it takes. Furniture may have to give way to the wall
    if (!nudge(N, B, p, q, 0.004, 0, 26, 1, 3)) nudge(N, B, p, q, 0.004, 1, 14, 1, 3);
  },
  /** may he fire? Not while a wall keeps the barrel off his line. A little slower to say yes again than to say no */
  mind(h) {
    const k = Math.max(h.tk, h.kx || 0);
    h.shut = k > (h.shut ? 0.22 : 0.33);
  },
  /** how far it is drawn in and tipped as he is drawn: [k, dir] → what his own view shows (src/tps/eyes.js) */
  held(h) {
    return h ? Math.min(1, Math.max(h.tk, h.kx || 0)) : 0;
  },
  /** his eyes can see it and the muzzle, lower and off to one side, can not: a sill, the back of a sofa, the edge of a wall. He holds the gun
   *  higher or closer in, as far as arms allow. e: his eye, p: what he wants to hit, m: the muzzle now. True if the way is free as it is */
  line(h, e, p, m, dt) {
    const f = (h.off ||= [0, 0]),
      g = (h.offT ||= [0, 0, 0]);
    const x = p.x - e.x,
      z = p.z - e.z,
      l = Math.hypot(x, z) || 1,
      rx = -z / l,
      rz = x / l,
      free = (a, b) => {
        va.set(m.x + rx * (a - f[0]), m.y + b - f[1], m.z + rz * (a - f[0]));
        vb.copy(p).sub(va);
        const L = vb.length();
        if (L < 0.5) return true;
        const w = G.world.raycast(va, vb.divideScalar(L), Math.min(L - 0.22, 2.2), { bullet: true });
        return !w;
      };
    const now = free(f[0], f[1]);
    g[2] -= dt;
    if (g[2] <= 0 && !(h.hole > 0)) {
      g[2] = 0.12;
      h.sees = true;
      if (free(0, 0)) g[0] = g[1] = 0;
      else {
        vb.copy(p).sub(e);
        const L = vb.length(),
          w = L > 0.5 && G.world.raycast(e, vb.divideScalar(L), Math.min(L - 0.22, 2.2), { bullet: true });
        h.sees = !w;
        if (!w)
          for (const o of OFFS)
            if (free(o[0], o[1])) {
              g[0] = o[0];
              g[1] = o[1];
              g[2] = 0.4;
              break;
            }
      }
    }
    return now || h.sees === false; // what is in the way of both he means to shoot through
  },
  /** head, chest and hips: the whole man steps back by what one of them is in the wall */
  trunk(c, o) {
    const N = this.at(c, o),
      w = o.wp;
    if (!(N.n || N.A.length || N.earth)) return;
    const low = LOW[c.state] || !c.op.alive,
      skip = low ? 1 : 3;
    let mx = 0,
      my = 0,
      mz = 0;
    for (let k = 0; k < 7; k++) {
      let best = 0;
      for (const b of TRUNK) {
        const j = S.J[b[0]] * 3;
        qv(t0, o.wq.subarray((j / 3) * 4, (j / 3) * 4 + 4), b[1]);
        if (b[3] && low) continue;
        const d = N.push(w[j] + t0[0] + mx, w[j + 1] + t0[1] + my, w[j + 2] + t0[2] + mz, b[2] + (low ? 0.02 : 0.012), N.x, N.y, N.z, o3, false, b[3] || skip);
        if (d > best) {
          best = d;
          bo[0] = o3[0];
          bo[1] = o3[1];
          bo[2] = o3[2];
        }
      }
      if (best < EPS) break;
      mx += bo[0];
      my += bo[1];
      mz += bo[2];
    }
    const l = Math.hypot(mx, my, mz);
    if (l < 1e-4) return;
    const f = Math.min(1, 0.35 / l);
    shift(o, mx * f, my * f, mz * f);
  },
  /** elbows and knees swing round, hands and feet come out. held: which hands are on the gun and stay there */
  limbs(c, o, held) {
    const N = this.at(c, o),
      w = o.wp;
    if (!(N.n || N.A.length || N.earth)) return;
    const low = LOW[c.state] || !c.op.alive;
    let leg = 0;
    for (const s of SIDES) {
      const A = ARM[s],
        H = A.h * 3;
      // the hand, if it holds nothing
      let moved = false;
      set3(t2, w[H], w[H + 1], w[H + 2]);
      if (!held[s]) {
        for (let k = 0; k < 3; k++) {
          // wrist and knuckles
          let d = N.push(t2[0], t2[1], t2[2], 0.042, N.x, N.y, N.z, o3, false, 1, true);
          const f = S.J['middle3' + s] * 3;
          cp(t0, o3);
          const e = N.push(w[f] + t2[0] - w[H], w[f + 1] + t2[1] - w[H + 1], w[f + 2] + t2[2] - w[H + 2], 0.03, N.x, N.y, N.z, o3, false, 1);
          if (e > d) {
            d = e;
            cp(t0, o3);
          }
          if (d < EPS) break;
          moved = true;
          for (let i = 0; i < 3; i++) t2[i] += t0[i];
        }
      }
      const F = A.f * 3,
        a = A.a * 3;
      if (!moved && !this.tight(N, w, a, F, H, 0.065, 0.055)) {
        c.elb && (c.elb[s] *= 0.8);
        continue;
      }
      this.swing(c, o, N, s, a, F, H, t2);
    }
    for (let e = 0; e < 4; e++) {
      const s = SIDES[e & 1];
      if (e > 1 && !(leg & (1 << (e & 1)))) continue;
      const T = S.J['thigh' + s] * 3,
        K = S.J['shin' + s] * 3,
        A = S.J['foot' + s] * 3,
        E = S.J['toe' + s] * 3;
      const kr = c.stance?.low > 0.3 && !low ? 0.08 : 0.098; // a knee that comes down is down on its pad
      let mx = 0,
        my = 0,
        mz = 0,
        any = false;
      for (let k = 0; k < 3; k++) {
        let best = 0;
        for (let i = 0; i < 3; i++) {
          const j = i ? E : A,
            f = i === 2 ? 0.07 : 0;
          qv(t0, o.wq.subarray(((i === 2 ? E : A) / 3) * 4, ((i === 2 ? E : A) / 3) * 4 + 4), [0, 0, f]); // toes bend
          const d = N.push(w[j] + mx + t0[0], w[j + 1] + my + t0[1] + (i ? 0.012 : 0), w[j + 2] + mz + t0[2], i ? 0.034 : 0.062, N.x, N.y, N.z, o3, false, 1);
          if (d > best) {
            best = d;
            cp(bo, o3);
          }
        }
        if (best < EPS) break;
        any = true;
        mx += bo[0];
        my += bo[1];
        mz += bo[2];
      }
      if (!any && this.shank(N, w, T, w[K], w[K + 1], w[K + 2], w[A], w[A + 1], w[A + 2], kr) < EPS) continue;
      leg |= 1 << (e & 1); // and once more, now that it has bent
      const l = Math.hypot(mx, my, mz),
        f = l > 0.4 ? 0.4 / l : 1;
      set3(t2, w[A] + mx * f, w[A + 1] + my * f, w[A + 2] + mz * f);
      // the knee can go round the line from hip to ankle: outwards, when there is a wall in front of a crouching man
      let x = t2[0] - w[T],
        y = t2[1] - w[T + 1],
        z = t2[2] - w[T + 2];
      const L1 = S.len2 || (S.len2 = [dist(S.pos, T, K), dist(S.pos, K, A)]),
        d = Math.hypot(x, y, z) || 1,
        rr = Math.min(d, (L1[0] + L1[1]) * 0.995);
      x /= d;
      y /= d;
      z /= d;
      const ca = clamp((L1[0] * L1[0] + rr * rr - L1[1] * L1[1]) / (2 * L1[0] * rr), -1, 1),
        sa = Math.sqrt(1 - ca * ca) * L1[0];
      for (let i = 0; i < 3; i++) t1[i] = w[K + i] - (w[T + i] + t2[i]) / 2;
      const k = t1[0] * x + t1[1] * y + t1[2] * z;
      set3(t1, t1[0] - k * x, t1[1] - k * y, t1[2] - k * z);
      const pl = Math.hypot(t1[0], t1[1], t1[2]) || 1;
      for (let i = 0; i < 3; i++) t1[i] /= pl;
      const cx = y * t1[2] - z * t1[1],
        cy = z * t1[0] - x * t1[2],
        cz = x * t1[1] - y * t1[0];
      let bd = 9;
      for (let i = 0; i < 19; i++) {
        const g = (i & 1 ? 1 : -1) * Math.ceil(i / 2) * 0.17,
          cs = Math.cos(g),
          sn = Math.sin(g),
          px = t1[0] * cs + cx * sn,
          py = t1[1] * cs + cy * sn,
          pz = t1[2] * cs + cz * sn,
          q = this.shank(N, w, T, w[T] + x * ca * L1[0] + px * sa, w[T + 1] + y * ca * L1[0] + py * sa, w[T + 2] + z * ca * L1[0] + pz * sa, t2[0], t2[1], t2[2], kr) + Math.abs(g) * 0.006;
        if (q < bd) {
          bd = q;
          set3(pole, px, py, pz);
          if (q < 0.004) break;
        }
      }
      ik2(o, T / 3, K / 3, A / 3, t2, pole, cp(q0, o.wq.subarray((A / 3) * 4, (A / 3) * 4 + 4)), 1);
    }
  },
  /** a leg with its knee there and its ankle there: how deep */
  shank(N, w, T, kx, ky, kz, ax, ay, az, r = 0.098) {
    return Math.max(
      N.push(kx, ky, kz, 0.098, N.x, N.y, N.z, o3, false, r < 0.098 ? 3 : 1),
      r < 0.098 ? N.push(kx, ky, kz, r, N.x, N.y, N.z, o3, false, 1) : 0, // nearer to the floor only
      N.push((kx + w[T]) / 2, (ky + w[T + 1]) / 2, (kz + w[T + 2]) / 2, 0.09, N.x, N.y, N.z, o3, false, 1),
      N.push((kx + ax) / 2, (ky + ay) / 2, (kz + az) / 2, 0.065, N.x, N.y, N.z, o3, false, 1),
    );
  },
  tight(N, w, a, F, H, r1, r2) {
    if (N.push(w[F], w[F + 1], w[F + 2], r1, N.x, N.y, N.z, o3, false, 1, true) > EPS) return true;
    for (const k of [0.33, 0.68])
      if (N.push(w[F] + (w[H] - w[F]) * k, w[F + 1] + (w[H + 1] - w[F + 1]) * k, w[F + 2] + (w[H + 2] - w[F + 2]) * k, r2, N.x, N.y, N.z, o3, false, 1, true) > EPS) return true;
    return N.push((w[F] + w[a]) / 2, (w[F + 1] + w[a + 1]) / 2, (w[F + 2] + w[a + 2]) / 2, r1, N.x, N.y, N.z, o3, false, 1, true) > EPS;
  },
  /** the elbow round the line from shoulder to wrist until it is free, where the joints still allow it, starting from where it was put last */
  swing(c, o, N, s, a, F, H, to) {
    const w = o.wp,
      h = cp(q1, o.wq.subarray((H / 3) * 4, (H / 3) * 4 + 4));
    for (let i = 0; i < 3; i++) pole[i] = w[F + i] - (w[a + i] + to[i]) / 2;
    reachable(
      o,
      s,
      to,
      h,
      pole,
      (c.elb ||= { L: 0, R: 0 }),
      (e, t) =>
        30 *
        Math.max(
          N.push(e[0], e[1], e[2], 0.065, N.x, N.y, N.z, o3, false, 1, true),
          N.push(e[0] + (t[0] - e[0]) * 0.4, e[1] + (t[1] - e[1]) * 0.4, e[2] + (t[2] - e[2]) * 0.4, 0.055, N.x, N.y, N.z, o3, false, 1, true),
          N.push((e[0] + w[a]) / 2, (e[1] + w[a + 1]) / 2, (e[2] + w[a + 2]) / 2, 0.065, N.x, N.y, N.z, o3, false, 1, true),
        ),
      0.5,
    );
    armIK(o, s, to, h, pole, 1);
  },
};
const NIL = [0, 0];
const va = new THREE.Vector3(),
  vb = new THREE.Vector3(),
  OFFS = [
    [0, 0.06],
    [-0.08, 0.02],
    [0, 0.12],
    [-0.1, 0.08],
    [0.07, 0.04],
  ],
  // right, forward: where he would step to
  STEPS = [
    [0, -0.08],
    [0, -0.16],
    [-0.1, 0],
    [0.1, 0],
    [0, -0.26],
    [-0.1, -0.14],
    [0.1, -0.14],
    [-0.2, -0.05],
    [0.2, -0.05],
    [0, -0.4],
    [0, -0.55],
    [0, -0.75],
  ];
const keepP = v3(),
  keepQ = q4();
const t3 = v3(),
  SIDES = ['L', 'R'],
  // his outline with all he wears: joint, offset, radius
  TRUNK = [
    ['chest', [0, -0.05, 0.12], 0.165],
    ['chest', [0.11, -0.05, 0.11], 0.135],
    ['chest', [-0.11, -0.05, 0.11], 0.135],
    ['chest', [0.14, 0.08, 0], 0.13],
    ['chest', [-0.14, 0.08, 0], 0.13],
    ['head', [0, 0.09, 0.01], 0.14],
    ['head', [0, 0.16, 0.09], 0.105],
    ['spine1', [0.05, 0.05, 0.01], 0.145],
    ['spine1', [-0.05, 0.05, 0.01], 0.145],
    ['hips', [0.09, -0.03, 0.03], 0.14],
    ['hips', [-0.09, -0.03, 0.03], 0.14],
    // kneeling he kneels on the floor, not in it
    ['shinL', [0, 0, 0.0], 0.07, 5],
    ['shinR', [0, 0, 0.0], 0.07, 5],
  ];
const dist = (p, a, b) => Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2]);
function shift(o, x, y, z) {
  const w = o.wp;
  o.p[0] += x;
  o.p[1] += y;
  o.p[2] += z;
  for (let i = 0; i < w.length; i += 3) {
    w[i] += x;
    w[i + 1] += y;
    w[i + 2] += z;
  }
}
