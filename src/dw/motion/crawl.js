// The wounded man on the floor. He stays the way the shot has put him down, and draws his pistol like that:
//   on his back   propped up, the pistol out over his boots, the free hand on the floor behind him or on the wound. He turns on his seat and shuffles:
//                 heels take hold, the seat follows
//   on his front  up on one elbow. One arm reaches out, takes hold of the floor and pulls, the other knee comes up and pushes, the bad leg drags behind
// Looking further round than FLIP he lies flat, rolls over along his length and comes up again on the other side.
// One line runs through both: .ax, where his head points. On his front he faces along it, on his back the other way, so rolling over is also looking round.
// Every posture is a frame of a real take (SHOT), and what lies between two of them is mixed joint by joint: nothing here puts a foot somewhere and leaves it
// to the leg to get there, because a man on the floor has no room for that. Only then the whole of him is let down onto the floor, and each leg too.
// He moves only as far as arms and legs carry him (.pull, .go: the game takes its speed from here). His body always comes round to where he looks. What
// neck, back and gun arm can do without it is REACH: past that he cannot look (src/game/player.js) and cannot shoot (src/tps/gun.js), so nobody ever sees
// him fire out of his boots.
// Here: root, trunk, legs. The arms go on in crawlArms (src/dw/physics/ragdoll.js), which knows about the gun: .hand.L/.R say where they are.
import { S, qaxis, qmul, qrot, clamp, damp, wrap, smooth } from '../core/pose.js';
import { bend, setLocal } from '../physics/reflex.js';
import { sample, norm, map, lib, NF, NJ, HP } from './clips.js';
import { heading } from './heading.js';
export const REACH = 1.2, // radians either side of where the body faces that he can aim without turning it
  LOOK = 1.9; // his eyes get a little further than the gun, the body comes after them
const FLIP = 1.6, // looking further round than this he rolls over instead of turning all the way
  D = [0.6, 0.34], // metres he gets on one round: on his front, on his back
  SPEED = [0.42, 0.29], // metres a second
  TAU = Math.PI * 2,
  HOLD = 0.56, // share of the round a hand stays on the floor
  ROLL = 1.05, // seconds to roll over
  SIDES = ['L', 'R'],
  t = new Float32Array(24),
  ease = x => smooth(0, 1, x),
  mix = (a, b, k) => a + (b - a) * k,
  ZX = [0, 1, 2, 3, 4, 5, 10, 11, 12, 13, 6, 7, 8, 9, 18, 19, 20, 21, 14, 15, 16, 17]; // clip joints, left for right
/** how fast he moves at this point of the round, 1 on average: the left arm does more of it, the right one has a gun in it */
const surge = (ph, back) => {
  const s = Math.sin(TAU * ph) ** 2;
  return mix(0.35 + (ph < 0.5 ? 1.55 : 1.05) * s, ph < 0.5 ? 0.45 + 2.2 * s : 0.45, back); // on his back: one push, then feet and hand go for the next
};
// ---- postures out of the takes: take, frame, on his back?, the frame that says which way he lies, [left for right]
const SHOT = {
  out: ['crawl', 24, 0, 24], // on his front, legs long
  knee: ['riseDown2', 19, 0, 0], // on his elbows, the left knee drawn up beside him
  flat: ['riseUp2', 3, 1, 3], // on his back, chin up, about to lift his head
  prop: ['riseUp2', 24, 1, 3], // half up, one leg long, one knee bent
  high: ['riseUp2', 10, 1, 3], // the same further back: aiming high
  sit: ['riseUp', 52, 1, 8], // sitting up, both knees bent, heels close
};
const Q = {};
/** one of them as joint rotations. Slot 0, the pelvis, is what is left of it once direction, lying down and roll are taken off */
function shot(name, flip) {
  const key = name + (flip ? '*' : '');
  if (Q[key]) return Q[key];
  const [clip, f, back, f0] = SHOT[name],
    a = new Float32Array(NF),
    q = new Float32Array(NJ * 4),
    o = [0, 0, 0],
    n = { q, y: 0, back };
  // which way his head lies in the take
  sample(lib.clips[clip], f0, 1, a, false);
  norm(a);
  qrot(o, 0, a, 0, 0, 1, 0);
  const ya = Math.atan2(o[0], o[2]);
  a.fill(0);
  sample(lib.clips[clip], f, 1, a, false);
  norm(a);
  n.y = a[HP + 1];
  lay(t, 8, ya, back ? Math.PI : 0);
  t[8] = -t[8];
  t[9] = -t[9];
  t[10] = -t[10];
  qmul(a, 0, t, 8, a, 0);
  for (let j = 0; j < NJ; j++) {
    const k = (flip ? ZX[j] : j) * 4,
      m = flip ? -1 : 1;
    q[j * 4] = a[k];
    q[j * 4 + 1] = a[k + 1] * m;
    q[j * 4 + 2] = a[k + 2] * m;
    q[j * 4 + 3] = a[k + 3];
  }
  return (Q[key] = n);
}
/** a man lying with his head toward yaw, rolled by r about his length: 0 on his front */
function lay(o, i, yaw, r) {
  qaxis(t, 0, 0, 1, 0, yaw);
  qaxis(t, 4, 1, 0, 0, Math.PI / 2);
  qmul(t, 0, t, 0, t, 4);
  qaxis(t, 4, 0, 1, 0, r);
  qmul(o, i, t, 0, t, 4);
}
const M = new Float32Array(NJ * 4);
let MY = 0,
  MW = 0;
const clear = () => {
  M.fill(0);
  MY = MW = 0;
};
/** a share of one posture. legs: only from the hips down */
function add(s, w) {
  if (w <= 0.001) return;
  const q = s.q;
  for (let j = 0; j < NJ; j++) {
    const k = j * 4,
      g = M[k] * q[k] + M[k + 1] * q[k + 1] + M[k + 2] * q[k + 2] + M[k + 3] * q[k + 3] < 0 ? -w : w;
    for (let n = 0; n < 4; n++) M[k + n] += q[k + n] * g;
  }
  MY += s.y * w;
  MW += w;
}
// what touches the floor, and how thick it is there
const FLOOR = [
    ['hips', 0.125],
    ['chest', 0.115],
    ['head', 0.1],
    ['shinL', 0.06],
    ['shinR', 0.06],
    ['footL', 0.055],
    ['footR', 0.055],
    ['toeL', 0.018],
    ['toeR', 0.018],
  ],
  LEG = { L: [3, 5, 7], R: [4, 6, 8] };
export class Crawl {
  constructor(c, l) {
    this.c = c;
    this.l = l;
    const r = c.root,
      v = c.body?.vitals?.leg;
    r.x = c.pose.p[0];
    r.z = c.pose.p[2];
    this.back = c.body && c.body.faceY > 0 ? 1 : 0;
    this.want = this.back;
    this.ax = heading(c.pose);
    r.yaw = this.face();
    r.vx = r.vz = 0;
    this.good = v && Math.abs(v.L - v.R) > 0.1 ? (v.L > v.R ? 'L' : 'R') : (c.seed | 0) & 1 ? 'R' : 'L'; // the leg that still pushes
    this.dir = (c.seed | 0) & 2 ? 1 : -1; // over which shoulder he rolls
    this.ph = 0.5;
    this.pull = 1;
    this.rate = this.yawV = this.mov = this.up = this.look = this.pit = this.off = this.spin = this.sore = 0;
    this.stopT = this.fireT = this.scoot = 0;
    this.go = SPEED[this.back];
    this.turning = false;
    this.b = (c.seed || 0) * 1.7;
    this.tail = this.ax;
    this.sink = 0;
    this.hand = {};
    for (const s of SIDES) {
      this.hand[s] = { x: 0, y: 0, z: 0, fx: 0, fz: 0, air: 0, on: false, new: true, sore: 0 };
    }
    l.from(c.pose, 0.5);
    this.update(0);
  }
  /** where he faces, as c.root.yaw: ahead of his head, or over his boots */
  face() {
    return wrap(this.ax + (this.back > 0.5 ? Math.PI : 0));
  }
  /** rolling over: no gun, no limits for his eyes */
  get over() {
    return Math.abs(this.back - this.want) > 0.02;
  }
  update(dt) {
    const { c, l } = this,
      J = S.J,
      r = c.root,
      i = c.intent,
      p = c.target,
      d = c.drive,
      mx = (this.mx = d?.wx ?? i.mx), // the way he is going, without what his body does on the spot
      mz = (this.mz = d?.wz ?? i.mz),
      m = Math.hypot(mx, mz);
    this.choose(dt, m);
    this.step(dt, m);
    const ph = this.ph,
      mv = this.mov,
      u = this.back, // 0 front, 1 back. In between: lies flat, rolls, comes up
      rho = smooth(0.12, 0.72, u), // the roll itself
      B = rho,
      ax = Math.sin(this.ax),
      az = Math.cos(this.ax),
      s1 = Math.sin(TAU * ph), // + while the left arm pulls
      heave = clamp((this.pull - 0.3) / 1.5, 0, 1) * mv,
      gun = i.ready || i.aiming || i.fire,
      mid = smooth(0, 0.25, u) * (1 - smooth(0.7, 1, u)); // flat out
    r.yaw = this.face();
    this.up = damp(this.up, gun && !this.over ? Math.max(this.fireT > 0 ? 1 : 0, 1 - mv * (1 - B)) : 0, this.fireT > 0 ? 12 : 6, dt || 1);
    this.b += dt * (2.1 + mv);
    if (d) {
      // the game moves him: stay with that point
      const k = 1 - Math.exp(-7 * dt);
      r.x += d.dx + (d.x - r.x - d.dx) * k;
      r.z += d.dz + (d.z - r.z - d.dz) * k;
      r.vx = i.mx;
      r.vz = i.mz;
    } else {
      const v = m > 0.1 ? this.go * this.pull : 0;
      r.vx = Math.sin(r.yaw) * v;
      r.vz = Math.cos(r.yaw) * v;
      r.x += r.vx * dt;
      r.z += r.vz * dt;
    }
    l.v = m;
    l.phase = ph;
    // ---- where he looks and aims
    const a = i.look && !gun ? i.look : i.aim,
      dx = a[0] - r.x - ax * 0.45,
      dz = a[2] - r.z - az * 0.45,
      far = Math.hypot(dx, dz),
      see = far > 0.2 && !this.over;
    this.look = damp(this.look, see ? clamp(wrap(Math.atan2(dx, dz) - r.yaw), -REACH - 0.1, REACH + 0.1) : 0, 9, dt || 1);
    this.pit = damp(this.pit, see ? clamp(Math.atan2(a[1] - r.y - 0.5, far), -0.6, 1) : 0, 9, dt || 1);
    this.spin = damp(this.spin, clamp(Math.abs(this.yawV) / 1.6, 0, 1) * B, 6, dt || 1);
    const br = Math.sin(this.b) * 0.02,
      up = this.up,
      high = this.pit,
      L = this.good === 'L', // the knee that comes up is his left one in the take
      F = (1 - rho) * (1 - mid),
      K = rho * (1 - mid);
    // ---- the whole of him: so much of this posture, so much of that
    clear();
    if (mid > 0) {
      add(shot('out', !L), mid * (1 - rho));
      add(shot('flat', L), mid * rho);
    }
    if (F > 0) {
      // the good leg comes up while the left arm pulls and pushes while the right one does; the other one helps a little
      const draw = q => (q < 0.5 ? ease(q * 2) : 1 - ease(q * 2 - 1)),
        q = L ? ph : (ph + 0) % 1,
        a = mix(0.3 + 0.25 * up, 0.06 + 0.78 * draw(q), mv),
        b = 0.24 * draw((q + 0.5) % 1) * mv;
      add(shot('out', !L), F * (1 - a - b));
      add(shot('knee', !L), F * a);
      add(shot('knee', L), F * b);
    }
    if (K > 0) {
      const pullIn = ph < 0.5 ? ease(ph * 2) : 1 - ease(ph * 2 - 1),
        a = clamp(Math.max(this.spin * 0.85, mv * (0.1 + 0.6 * pullIn)), 0, 1),
        b = clamp(high * 0.9, 0, 0.7) * (1 - a);
      add(shot('sit', L), K * a);
      add(shot('high', L), K * b);
      add(shot('prop', L), K * (1 - a - b));
    }
    lay(t, 8, this.ax + (0.08 * s1 * mv - this.yawV * 0.08) * (L ? 1 : -1) * (1 - rho), Math.PI * rho * this.dir - 0.1 * s1 * mv * (1 - rho));
    for (let j = 0; j < NJ; j++) {
      const k = j * 4,
        m = map[j] * 4,
        n = Math.hypot(M[k], M[k + 1], M[k + 2], M[k + 3]) || 1;
      for (let e = 0; e < 4; e++) p.q[m + e] = M[k + e] / n;
    }
    qmul(p.q, 0, t, 8, p.q, 0);
    p.p[0] = r.x;
    p.p[1] = r.y + MY / (MW || 1);
    p.p[2] = r.z;
    // breath, the heave of every pull, and the chest further up to aim high
    const own = (j, x, y, z) => {
      qaxis(t, 12, 1, 0, 0, x);
      qaxis(t, 16, 0, 1, 0, y);
      qmul(t, 12, t, 12, t, 16);
      qaxis(t, 16, 0, 0, 1, z);
      qmul(t, 12, t, 12, t, 16);
      qmul(p.q, j * 4, p.q, j * 4, t, 12);
    };
    const sway = 0.1 * s1 * mv * (1 - rho),
      ext = (0.05 * heave + 0.2 * Math.max(0, high)) * F + 0.06 * up * F;
    own(J.spine, 0, 0, sway * 0.5);
    own(J.spine1, -ext * 0.5, sway * 0.5, sway * 0.6);
    own(J.chest, -ext * 0.5 - br, sway * 0.7, sway * 0.3);
    p.fk();
    // the eyes are level with what he looks at, as far as a neck goes
    if (!this.over) {
      qrot(t, 20, p.wq, J.head * 4, 0, 0, 1);
      const e = clamp(high - Math.asin(clamp(t[21], -1, 1)), -0.5, rho > 0.5 ? 0.5 : 0.2);
      own(J.neck, -e * 0.45, 0, 0);
      own(J.head, -e * 0.4, 0, 0);
    }
    for (const s of SIDES) {
      setLocal(p, J['clav' + s], 0, 0, 0);
      // on his front the feet lie on their insteps, or he would stand on his toecaps
      if (rho < 1) {
        const f = J['foot' + s] * 4,
          q = p.q;
        qaxis(t, 12, 1, 0, 0, 1.08);
        const k = 1 - rho,
          g = q[f] * t[12] + q[f + 3] * t[15] < 0 ? -k : k;
        let n = 0;
        for (let e = 0; e < 4; e++) n += (q[f + e] = q[f + e] * rho + t[12 + e] * g) ** 2;
        n = Math.sqrt(n) || 1;
        for (let e = 0; e < 4; e++) q[f + e] /= n;
      }
    }
    p.fk();
    // back, neck and head share the way to where he looks; the rest is for the arm
    const lk = this.look,
      w = 0.4 + 0.6 * up;
    bend(p, J.spine1, 0, 1, 0, lk * 0.14 * w);
    bend(p, J.chest, 0, 1, 0, lk * 0.18 * w);
    bend(p, J.neck, 0, 1, 0, lk * 0.3);
    bend(p, J.head, 0, 1, 0, lk * 0.28);
    p.fk();
    this.settle(dt, rho);
    this.arms(dt, ax, az, rho, mid);
    l.publish(dt);
    const W = p.wp,
      E = l.foot;
    for (const s of SIDES) {
      const j = J['foot' + s] * 3;
      E[s][0] = W[j];
      E[s][1] = r.y;
      E[s][2] = W[j + 2];
      l.contact[s] = 0;
    }
    return true;
  }
  /** front or back */
  choose(dt, m) {
    const i = this.c.intent,
      F = this.face(),
      moving = m > 0.05;
    this.fireT = i.fire || i.aiming ? 1.1 : Math.max(0, this.fireT - dt);
    this.stopT = moving ? 0 : this.stopT + dt;
    if (!this.over) {
      const e = wrap(i.yaw - F);
      if (Math.abs(e) > FLIP) {
        this.want ^= 1;
        this.dir = e > 0 ? 1 : -1; // over the shoulder on the side he looks to
      }
    }
    this.back = clamp(this.back + Math.sign(this.want - this.back) * (dt / ROLL), Math.min(this.back, this.want), Math.max(this.back, this.want));
  }
  /** round and turning */
  step(dt, m) {
    const { c, back } = this,
      i = c.intent,
      moving = m > 0.05;
    let want = i.yaw;
    if (!c.drive && moving) want = Math.atan2(i.mx, i.mz);
    this.off = wrap(want - this.face()); // what the gun has to make up for
    const e = wrap(want + (this.want ? Math.PI : 0) - this.ax),
      dead = this.over ? 0.1 : moving ? 0.15 : 0.42;
    if (Math.abs(e) > dead) this.turning = true;
    else if (Math.abs(e) < 0.08) this.turning = false;
    const arm = c.body?.vitals?.arm,
      str = arm ? 0.7 + 0.3 * Math.max(arm.L, arm.R) : 1,
      max = Math.min(mix(1.9, 2.8, back), 0.7 + Math.abs(e) * mix(0.9, 1.5, back)) * str * (this.over ? 0.35 : 1),
      w = this.turning ? clamp(e * 3.4, -max, max) : 0;
    this.yawV += clamp(w - this.yawV, -9 * dt, 9 * dt);
    this.ax = wrap(this.ax + this.yawV * dt * (0.7 + 0.3 * this.pull));
    // the round goes on as fast as he really gets along, and never stops with a hand in the air
    const v = m / Math.max(0.3, this.pull) + Math.abs(this.yawV) * mix(0.42, 0.24, back);
    let rate = Math.min(1.3, v / mix(D[0], D[1], back));
    if (rate < 0.06) rate = this.hand.L.air > 0 || this.hand.R.air > 0 ? 0.6 : 0;
    this.rate = damp(this.rate, rate, 10, dt);
    if (rate === 0 && this.rate < 0.05) this.rate = 0;
    this.ph = (this.ph + this.rate * dt) % 1;
    this.pull = surge(this.ph, back);
    this.mov = damp(this.mov, clamp(v / 0.24, 0, 1), 6, dt);
    this.go = this.over ? 0.08 : SPEED[this.want];
    // left in peace he holds the wound
    this.sore = damp(this.sore, back > 0.98 && !moving && Math.abs(this.yawV) < 0.2 && this.stopT > 1 ? 1 : 0, 4, dt);
  }
  /** the floor under every part of him: he may lie over a kerb, on stairs, half in a doorway */
  ground(w) {
    const y = this.c.root.y,
      f = this.fl;
    for (let n = f ? 3 : FLOOR.length; n--; ) {
      const i = (this.fi = ((this.fi || 0) + 1) % FLOOR.length),
        j = S.J[FLOOR[i][0]] * 3;
      this.fl ||= new Float32Array(FLOOR.length).fill(y);
      this.fl[i] = this.under(w[j], w[j + 2]);
    }
  }
  under(x, z) {
    const y = this.c.root.y,
      f = this.c.floorAt?.(x, z, y + 0.35);
    return f === undefined || f < y - 0.45 ? y : f; // over an edge: as if it went on
  }
  /** down onto the floor: all of him, then each leg by itself. p: this pose, or one on the way to it */
  settle(dt, rho, p = this.c.target) {
    const J = S.J,
      w = p.wp,
      own = p === this.c.target,
      side = Math.sin(Math.PI * rho) * 0.05; // on his side he is wider than he is deep
    if (own) this.ground(w);
    const fl = this.fl;
    // trunk and head carry him; the legs come along
    let gap = 9;
    for (let i = 0; i < 3; i++) gap = Math.min(gap, w[J[FLOOR[i][0]] * 3 + 1] - fl[i] - FLOOR[i][1] - (i < 2 ? side + 0.065 * (1 - rho) : 0)); // pouches and plates in front
    if (own) {
      this.sink = dt ? damp(this.sink, gap, 25, dt) : gap;
      p.p[1] -= this.sink;
      p.fk();
    }
    for (const s of SIDES) {
      const h = J['thigh' + s] * 3;
      for (let go = 0; go < 2; go++) {
        let best = 9,
          at = 0;
        for (const i of LEG[s]) {
          const k = J[FLOOR[i][0]] * 3,
            v = w[k + 1] - fl[i] - FLOOR[i][1];
          if (v < best) {
            best = v;
            at = k;
          }
        }
        const x = w[at] - w[h],
          z = w[at + 2] - w[h + 2],
          d = Math.hypot(x, z);
        if (d < 0.15 || Math.abs(best) < 0.004) break;
        bend(p, J['thigh' + s], z / d, 0, -x / d, clamp(best / d, -0.35, 0.35));
        p.fk();
      }
      // the lower leg down as well, the two ways there are: a bent leg turns in the hip, a straight one stretches the knee
      const k = J['shin' + s] * 3,
        f = J['foot' + s] * 3,
        i = LEG[s][1],
        up = () => Math.min(w[f + 1] - fl[i] - FLOOR[i][1], w[J['toe' + s] * 3 + 1] - fl[i + 2] - FLOOR[i + 2][1] - 0.05);
      let v = up();
      if (v > 0.01) {
        let ax = w[k] - w[h],
          ay = w[k + 1] - w[h + 1],
          az = w[k + 2] - w[h + 2];
        const l = Math.hypot(ax, ay, az) || 1,
          vx = w[f] - w[k],
          vz = w[f + 2] - w[k + 2];
        ax /= l;
        ay /= l;
        az /= l;
        const r = az * vx - ax * vz; // how much the foot rises when the thigh turns about itself
        if (Math.abs(r) > 0.1) {
          bend(p, J['thigh' + s], ax, ay, az, clamp(-v / r, -0.6, 0.6));
          p.fk();
          v = up();
        }
        if (v > 0.01 && rho < 0.5) {
          const m = J['shin' + s] * 4;
          qaxis(t, 12, 1, 0, 0, -clamp(v / 0.42, 0, Math.max(0, 2 * Math.asin(clamp(p.q[m], -1, 1)) - 0.06)));
          qmul(p.q, m, p.q, m, t, 12);
          p.fk();
        }
      }
    }
  }
  /** the spots on the floor his hands go to */
  arms(dt, ax, az, B, mid) {
    const { c, ph } = this,
      p = c.target,
      J = S.J,
      r = c.root,
      mv = this.mov,
      ya = this.ax + clamp(this.yawV * 0.42, -0.6, 0.6), // turning, the hand goes to where he will be
      hx = Math.sin(ya),
      hz = Math.cos(ya);
    qrot(t, 0, p.wq, J.chest * 4, 1, 0, 0);
    const low = smooth(0.17, 0.3, p.wp[J.chest * 3 + 1] - r.y), // flat on his back his hands are beside his hips, sitting up behind him
      n = Math.hypot(t[0], t[2]) || 1,
      lx = t[0] / n,
      lz = t[2] / n;
    for (const s of SIDES) {
      const g = s === 'L' ? 1 : -1,
        H = this.hand[s],
        j = J['arm' + s] * 3,
        // front: out ahead of the shoulder. Back: on the floor behind it
        out = mix(mv < 0.15 ? 0.3 - 0.02 * this.up : s === 'L' ? 0.47 : 0.4, mix(-0.3, 0.03, low), B),
        side = mix(mv < 0.15 ? 0.02 - 0.12 * (s === 'L' ? this.up : 0) : 0.05, 0.2, B),
        X = p.wp[j] + hx * out + lx * g * side,
        Z = p.wp[j + 2] + hz * out + lz * g * side,
        q = (ph + (s === 'L' ? 0 : 0.5)) % 1;
      if (H.new) {
        H.x = X;
        H.z = Z;
        H.on = true;
        H.new = false;
      } else if (this.over) {
        const k = 1 - Math.exp(-10 * dt);
        H.x += (X - H.x) * k;
        H.z += (Z - H.z) * k;
        H.on = true;
        H.air = 0;
        H.y = r.y;
        continue;
      } else if (q < HOLD || this.rate === 0) {
        H.on = true;
        H.air = 0;
      } else {
        if (H.on) {
          H.on = false;
          H.ox = H.x;
          H.oz = H.z;
          H.q0 = q;
        }
        const u = clamp((q - H.q0) / Math.max(0.05, 1 - H.q0), 0, 1),
          k = ease(u);
        H.x = H.ox + (X - H.ox) * k;
        H.z = H.oz + (Z - H.oz) * k;
        H.air = Math.sin(Math.PI * u);
      }
      // fingers: ahead on his front, out to the side and back on his seat
      H.fx = mix(hx, lx * g * 0.8 + hx * 0.6, B);
      H.fz = mix(hz, lz * g * 0.8 + hz * 0.6, B);
      // an arm is only so long, and he does not pull past his own ribs
      const x = H.x - p.wp[j],
        z = H.z - p.wp[j + 2],
        f = x * ax + z * az,
        o = (x * lx + z * lz) * g,
        f1 = clamp(f, mix(0.1, -0.36, B), mix(0.52, 0.28, B)),
        o1 = clamp(o, mix(-0.2, 0.05, B), 0.34);
      if (f1 !== f || o1 !== o) {
        const k = 1 - Math.exp(-14 * dt);
        H.x += (p.wp[j] + ax * f1 + lx * g * o1 - H.x) * k;
        H.z += (p.wp[j + 2] + az * f1 + lz * g * o1 - H.z) * k;
      }
      if (!H.on || H.gy === undefined) H.gy = this.under(H.x, H.z);
      H.y = H.gy + H.air * 0.075;
    }
  }
}
