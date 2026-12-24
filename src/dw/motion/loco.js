// Locomotion: a phase-synchronised blend space over real strides (see clips.js / tools/motion_build.py).
//  * the root moves by a person-like velocity controller; the stride phase advances at exactly the rate at which the blended stride covers that ground,
//    so feet stick by construction. A foot lock removes what is left (turning, changing blends, slopes).
//  * hips/legs follow the travel direction, the trunk twists on top of them towards intent.yaw / intent.aim, the head towards intent.look.
import { G } from '../core/ctx.js';
import { S } from '../core/pose.js';
import { qmul, qrot, qaxis, qarc, clamp, damp, wrap, smooth } from '../core/pose.js';
import { lib, sample, norm, mirror, map, OFFS, PARENT, NJ, NF, FQ, HP, AL, AR, CT, JI } from './clips.js';
const D2R = Math.PI / 180,
  H0 = 0.075,
  L1 = () => Math.hypot(OFFS[JI.shinL * 3], OFFS[JI.shinL * 3 + 1], OFFS[JI.shinL * 3 + 2]),
  L2 = () => Math.hypot(OFFS[JI.footL * 3], OFFS[JI.footL * 3 + 1], OFFS[JI.footL * 3 + 2]);
const acc = new Float32Array(NF),
  W = new Float32Array(NJ * 4),
  P = new Float32Array(NJ * 3),
  t = new Float32Array(64);
const DOWN = [0, -1, 0],
  RO = [0, 0, 0],
  ROPT = { ignore: null, guns: false };
export let C = null; // clip handles
export function prepare() {
  if (lib.clips.crouchR === undefined) mirror('crouchL', 'crouchR');
  if (!lib.clips.limpL) mirror('limpR', 'limpL');
  if (!lib.clips.dragL) mirror('dragR', 'dragL');
  if (!lib.clips.turnR) mirror('turnL', 'turnR');
  C = lib.clips;
  NAMES.length = 0;
  fingers();
  for (const n in C)
    if (C[n].kind === 'cyc') {
      C[n].wi = NAMES.length;
      NAMES.push(n);
    }
  legA = L1();
  legB = L2();
}
const FING = []; // relaxed finger curl [quat index, x, y, z, w]…; the weapon hold overrides it
function fingers() {
  FING.length = 0;
  const v = (a, b) => [S.pos[b * 3] - S.pos[a * 3], S.pos[b * 3 + 1] - S.pos[a * 3 + 1], S.pos[b * 3 + 2] - S.pos[a * 3 + 2]],
    cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  for (const s of ['L', 'R']) {
    const h = S.J['hand' + s],
      ix = S.J['index1' + s],
      pk = S.J['pinky1' + s],
      mid = S.J['middle1' + s];
    let ax = v(pk, ix);
    if (s === 'R') ax = ax.map(x => -x);
    const n = cr(ax, v(h, mid));
    if (n[1] > 0) ax = ax.map(x => -x); // curling must move the fingertips towards the palm (down/in at rest)
    ['index', 'middle', 'ring', 'pinky'].forEach((f, k) =>
      [0.28, 0.42, 0.3].forEach((a, i) => {
        qaxis(t, 0, ax[0], ax[1], ax[2], a * (1 + k * 0.12));
        FING.push(S.J[f + (i + 1) + s] * 4, t[0], t[1], t[2], t[3]);
      }),
    );
    [0.12, 0.18, 0.2].forEach((a, i) => {
      qaxis(t, 0, ax[0], ax[1], ax[2], a);
      FING.push(S.J['thumb' + (i + 1) + s] * 4, t[0], t[1], t[2], t[3]);
    });
  }
}
const NAMES = [];
let legA = 0.44,
  legB = 0.457;
const hash = (s, k) => {
  const x = Math.sin(s * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
// facing-relative travel angle → how far the pelvis turns into the direction of travel (degrees)
const HX = [0, 45, 70, 90, 110, 135, 160, 180],
  HY = [0, 32, 34, 16, -14, -28, -14, 0];
const lut = (X, Y, x) => {
  let i = 1;
  while (i < X.length - 1 && x > X[i]) i++;
  return Y[i - 1] + (Y[i] - Y[i - 1]) * clamp((x - X[i - 1]) / (X[i] - X[i - 1]), 0, 1);
};

export class Loco {
  constructor(c) {
    this.c = c;
    const s = c.seed;
    this.w = new Float32Array(NAMES.length);
    this.goal = new Float32Array(NAMES.length);
    this.phase = hash(s, 1);
    this.n = Math.floor(hash(s, 2) * 12);
    this.g = 0;
    this.moving = false;
    this.idleT = hash(s, 3) * 20;
    this.v = 0;
    this.ax = 0;
    this.az = 0;
    this.w0 = 0;
    this.yawV = 0;
    this.contact = { L: 1, R: 1 };
    this.var = {
      cad: 1 + (hash(s, 4) - 0.5) * 0.08,
      lean: (hash(s, 5) - 0.5) * 3 * D2R,
      wide: 0.008 + hash(s, 6) * 0.02,
      sway: 0.8 + hash(s, 7) * 0.5,
      drop: hash(s, 8) * 0.012,
      arm: 0.8 + hash(s, 9) * 0.4,
      idle: hash(s, 10),
      head: (hash(s, 11) - 0.5) * 4 * D2R,
      asym: (hash(s, 12) - 0.5) * 0.04,
    };
    this.feet = { L: mkFoot(), R: mkFoot() };
    this.foot = { L: [0, 0, 0], R: [0, 0, 0] };
    this.land = { L: [0, 0, 0], R: [0, 0, 0] };
    this.crouch = 0;
    this.ready = 0;
    this.aim = 0;
    this.stand = 0;
    this.twist = 0;
    this.pitch = 0;
    this.hyaw = 0;
    this.hpitch = 0;
    this.leanX = 0;
    this.leanZ = 0;
    this.drop = 0;
    this.effort = 0;
    this.breath = hash(s, 13) * 6;
    this.settle = 0;
    this.gy = c.root.y;
    this.scale = 1;
    this.turnW = 0;
    this.first = true;
    this.still = 0;
    this.stopK = 0;
    this.flX = 0;
    this.flZ = 0;
    this.limp = [0, 0];
    this.noise = hash(s, 14) * 100;
    this.inDur = 0;
    this.inT = 0;
    this.inNew = false;
  }
  /** forget foot plants (after teleports / get-ups): feet are taken from the given ankle positions */
  replant(ankL, yawL, ankR, yawR) {
    for (const [k, a, y] of [
      ['L', ankL, yawL],
      ['R', ankR, yawR],
    ]) {
      const f = this.feet[k];
      f.lock = true;
      f.x = a[0];
      f.z = a[2];
      f.yaw = y;
      f.ox = f.oz = f.oyaw = 0;
      f.gy = f.y0 = this.c.root.y;
      f.oy = a[1] - this.c.root.y - H0;
    }
    this.moving = false;
    this.g = 0;
    this.first = false;
    this.pelOk = false;
  }
  // ---------------------------------------------------------------- root controller
  control(dt) {
    if (this.c.drive) this.driven(dt);
    else this.free(dt);
  }
  /** somebody else walks him about (the game's own movement): the root follows that point, the gait covers exactly the ground it covers */
  driven(dt) {
    const c = this.c,
      r = c.root,
      i = c.intent,
      d = c.drive,
      lp = c.body?.limp,
      L = this.limp;
    L[0] = damp(L[0], lp ? clamp(lp.L || 0, 0, 1) : d.limpL || 0, 4, dt);
    L[1] = damp(L[1], lp ? clamp(lp.R || 0, 0, 1) : d.limpR || 0, 4, dt);
    this.crouch = damp(this.crouch, i.crouch ? 1 : 0, 7, dt);
    this.aim = damp(this.aim, i.aiming ? 1 : 0, 7, dt);
    this.ready = damp(this.ready, i.aiming || i.ready ? 1 : 0, 5, dt);
    const vx = d.vx,
      vz = d.vz,
      m = Math.hypot(i.mx, i.mz);
    this.ax = damp(this.ax, clamp((vx - r.vx) / dt, -9, 9), 9, dt);
    this.az = damp(this.az, clamp((vz - r.vz) / dt, -9, 9), 9, dt);
    r.vx = vx;
    r.vz = vz;
    // follow the point itself, and give back whatever the body had to give
    const k = 1 - Math.exp(-(c.state === 'up' ? 9 : 0) * dt);
    r.x += d.dx + (d.x - r.x - d.dx) * k;
    r.z += d.dz + (d.z - r.z - d.dz) * k;
    this.v = Math.hypot(vx, vz);
    this.head_(dt, m < 0.12 ? 0 : m, i.mx, i.mz, 1.7);
  }
  free(dt) {
    const c = this.c,
      r = c.root,
      i = c.intent,
      lp = c.body?.limp,
      la = lp ? clamp(lp.L || 0, 0, 1) : 0,
      lb = lp ? clamp(lp.R || 0, 0, 1) : 0;
    const L = this.limp;
    L[0] = damp(L[0], la, 4, dt);
    L[1] = damp(L[1], lb, 4, dt);
    const worst = Math.max(L[0], L[1]),
      both = Math.min(L[0], L[1]);
    this.crouch = damp(this.crouch, i.crouch ? 1 : 0, 5.5, dt);
    this.aim = damp(this.aim, i.aiming ? 1 : 0, 7, dt);
    this.ready = damp(this.ready, i.aiming || i.ready ? 1 : 0, 5, dt);
    let mx = i.mx,
      mz = i.mz,
      m = Math.hypot(mx, mz);
    let cap = i.sprint ? 5.2 : 3.4;
    cap = Math.min(cap, 5.2 + (1.25 - 5.2) * this.crouch);
    if (worst > 0.05) cap = Math.min(cap, 2.2 + (0.9 - 2.2) * smooth(0.05, 0.5, worst));
    if (both > 0.1) cap = Math.min(cap, 0.9 + (0.48 - 0.9) * smooth(0.1, 0.5, both));
    // sideways / backwards are slower than forwards
    if (m > 0.05) {
      const th = Math.abs(wrap(Math.atan2(mx, mz) - i.yaw));
      const free = Math.min(1, th / 1.2);
      cap = Math.min(cap, 5.2 - free * 2.9 + (th > 2 ? -0.35 : 0));
    }
    if (m < 0.12) {
      mx = mz = m = 0;
    } else if (m > cap) {
      mx *= cap / m;
      mz *= cap / m;
      m = cap;
    }
    // people brake before they change direction: aim for less speed while the velocity still points elsewhere
    const v = Math.hypot(r.vx, r.vz);
    if (v > 0.6 && m > 0) {
      const co = (r.vx * mx + r.vz * mz) / (v * m);
      const k = clamp(0.62 + 0.38 * co, 0.15, 1);
      mx *= k;
      mz *= k;
    }
    let dx = mx - r.vx,
      dz = mz - r.vz;
    const d = Math.hypot(dx, dz),
      up = m > v;
    let A = up ? (i.sprint ? 4.2 : 2.6 + this.ready * 0.5) : 3.4 + v * 0.35;
    A *= 1 - worst * 0.45;
    const need = Math.min(d / dt, A * Math.min(1, d / 0.35 + 0.12));
    const gx = d > 1e-5 ? (dx / d) * need : 0,
      gz = d > 1e-5 ? (dz / d) * need : 0;
    this.ax = damp(this.ax, gx, 14, dt);
    this.az = damp(this.az, gz, 14, dt);
    if (m === 0 && v < 0.05) {
      r.vx *= 0.8;
      r.vz *= 0.8;
      this.ax *= 0.8;
      this.az *= 0.8;
    }
    r.vx += this.ax * dt;
    r.vz += this.az * dt;
    r.x += r.vx * dt;
    r.z += r.vz * dt;
    this.v = Math.hypot(r.vx, r.vz);
    this.head_(dt, m, mx, mz, 1);
  }
  /** pelvis heading */
  head_(dt, m, mx, mz, fast) {
    const c = this.c,
      r = c.root,
      i = c.intent;
    const vy = this.v > 0.25 ? Math.atan2(r.vx, r.vz) : m > 0.25 ? Math.atan2(mx, mz) : null;
    let goal = i.yaw,
      rate = 3.2;
    if (vy !== null) {
      const th = wrap(vy - i.yaw) / D2R,
        s = th < 0 ? -1 : 1;
      if (this.side === undefined || Math.abs(th) < 150) this.side = s;
      goal = i.yaw + lut(HX, HY, Math.abs(th)) * (Math.abs(th) > 150 ? this.side : s) * D2R;
      rate = 3.4 + this.ready * 0.8;
      this.pivot = false;
    } else {
      const e = Math.abs(wrap(i.yaw - r.yaw));
      this.off = (this.off || 0) + (e > 0.3 ? dt : -dt * 2);
      this.off = clamp(this.off, 0, 2);
      if (e > 0.85 || this.off > 1.2) this.pivot = true;
      else if (e < 0.06) this.pivot = false;
      if (!this.pivot) goal = r.yaw;
      rate = 2.5;
    }
    rate *= fast;
    const e = wrap(goal - r.yaw),
      wv = clamp(e * 5.5, -rate, rate);
    this.yawV += clamp(wv - this.yawV, -16 * fast * dt, 16 * fast * dt);
    if (Math.abs(e) < 0.01 && Math.abs(this.yawV) < 0.1) this.yawV *= 0.7;
    r.yaw = wrap(r.yaw + this.yawV * dt);
    this.effort = damp(this.effort, clamp((this.v - 1.6) / 3.2, 0, 1), this.v > 1.6 ? 0.12 : 0.045, dt);
    this.want = m;
  }
  // ---------------------------------------------------------------- blend weights
  weights(dt) {
    const r = this.c.root,
      g = this.goal,
      s = Math.sin(r.yaw),
      c = Math.cos(r.yaw),
      lx = r.vx * c - r.vz * s,
      lz = r.vx * s + r.vz * c,
      v = this.v;
    g.fill(0);
    GOAL = g;
    if (v > 0.08) this.dir = Math.atan2(lx, lz);
    const dir = this.dir || 0;
    const spin = Math.abs(this.yawV);
    this.turnW = damp(this.turnW, C.turnL ? smooth(0.5, 1.6, spin) * (1 - smooth(0.15, 0.7, v)) : 0, 9, dt);
    const tw = this.turnW,
      mv = 1 - tw;
    if (tw > 0.001) add(this.yawV > 0 ? 'turnL' : 'turnR', tw);
    const L = this.limp,
      lt = clamp(L[0] + L[1], 0, 1),
      hurt = C.limpL ? smooth(0.04, 0.45, Math.max(L[0], L[1])) : 0;
    if (hurt > 0) {
      const f = L[0] / (L[0] + L[1]),
        dl = smooth(0.55, 0.95, L[0]),
        dr = smooth(0.55, 0.95, L[1]);
      add('limpL', hurt * f * mv * (1 - dl));
      add('dragL', hurt * f * mv * dl);
      add('limpR', hurt * (1 - f) * mv * (1 - dr));
      add('dragR', hurt * (1 - f) * mv * dr);
    }
    const ok = (1 - hurt) * mv,
      cr = this.crouch * ok,
      st = (1 - this.crouch) * ok;
    if (cr > 0.001) this.ring(CR, dir, cr, 0);
    if (st > 0.001) this.ring(ST, dir, st, v);
    const w = this.w;
    let sum = 0;
    const k = this.first ? 1 : 1 - Math.exp(-11 * dt);
    for (let j = 0; j < w.length; j++) {
      w[j] += (g[j] - w[j]) * k;
      if (w[j] < 0.002 && g[j] === 0) w[j] = 0;
      sum += w[j];
    }
    this.sum = sum || 1;
    this.lx = lx;
    this.lz = lz;
  }
  ring(R, dir, w, v) {
    // two neighbouring directions, weighted so that the blended stride points along dir
    let a = R[R.length - 1],
      b = R[0],
      x = dir;
    for (let i = 0; i < R.length - 1; i++)
      if (x >= C[R[i]].dir && x <= C[R[i + 1]].dir) {
        a = R[i];
        b = R[i + 1];
        break;
      }
    const A = C[a],
      B = C[b];
    const sp = (B.dir - A.dir + 4 * Math.PI) % (2 * Math.PI),
      pp = (x - A.dir + 4 * Math.PI) % (2 * Math.PI);
    let wa = Math.max(0, B.stride * Math.sin(sp - pp)),
      wb = Math.max(0, A.stride * Math.sin(pp));
    if (sp > 3.1) {
      wa = 1 - pp / sp;
      wb = pp / sp;
    }
    const s = wa + wb || 1;
    this.fwd(a, (w * wa) / s, v);
    this.fwd(b, (w * wb) / s, v);
  }
  fwd(n, w, v) {
    if (n !== 'walkF' || w <= 0) {
      add(n, w);
      return;
    } // speed axis of the forward direction
    let i = 0;
    while (i < SP.length - 2 && v > SP[i + 1][1]) i++;
    let u = clamp((v - SP[i][1]) / (SP[i + 1][1] - SP[i][1]), 0, 1);
    if (SP[i][0] === 'briskF') u = smooth(0.1, 0.85, u);
    add(SP[i][0], w * (1 - u));
    add(SP[i + 1][0], w * u);
  }
  // ---------------------------------------------------------------- one tick
  update(dt) {
    const c = this.c,
      r = c.root;
    this.control(dt);
    this.weights(dt);
    this.ground(dt);
    const V = this.var,
      w = this.w,
      half = this.phase < 0.5;
    let Dx = 0,
      Dz = 0,
      T = 0,
      dy = 0,
      pR = 0;
    for (let j = 0; j < w.length; j++)
      if (w[j] > 0) {
        const k = C[NAMES[j]],
          q = w[j] / this.sum,
          f = 2 * (half ? k.pR : 1 - k.pR);
        Dx += k.D[0] * q * f;
        Dz += k.D[1] * q * f;
        T += k.T * q;
        dy += k.dyaw * q * f;
        pR += k.pR * q;
      }
    const f2 = 2 * (half ? pR : 1 - pR) || 1,
      stride = Math.hypot(Dx, Dz),
      v = this.v,
      v0 = stride / f2 / (T || 1); // natural speed of this blend
    const wantFeet = this.replantNeeded();
    const go = v > 0.12 || this.want > 0 || Math.abs(this.yawV) > 0.35 || wantFeet;
    if (go && !this.moving) this.begin();
    this.g = damp(this.g, this.moving ? 1 : 0, this.moving ? 9 : 6, dt);
    this.still = this.moving ? 0 : this.still + dt;
    // stride scale: slow people take shorter steps, at a lower cadence
    let sc = v0 > 0.05 ? clamp(Math.pow(Math.max(v, 0.02) / v0, 0.55), 0.24, 1.16) : 1;
    if (v0 <= 0.05 || this.turnW > 0.5) sc = 1;
    else sc *= (1 + 0.018 * Math.sin(this.noise * 0.83) + 0.012 * Math.sin(this.noise * 2.1)) / V.cad;
    this.scale = damp(this.scale, sc, 12, dt);
    if (this.moving) {
      const nat = this.var.cad / (T || 1) / f2;
      let rate = stride > 0.05 ? v / (stride * this.scale) : 0;
      if (Math.abs(dy) > 0.05) rate = Math.max(rate, Math.abs(this.yawV) / Math.abs(dy));
      rate = clamp(rate, nat * (v < 0.5 ? 1.2 - v * 0.96 : 0.72), nat * (1.6 + this.turnW));
      const p0 = this.phase;
      this.phase += rate * dt;
      if (this.phase >= 1) {
        this.phase -= 1;
        this.n++;
      }
      if (!go) {
        const p = this.phase,
          dbl = (p > 0.03 && p < 0.14) || (p > 0.53 && p < 0.64);
        if (dbl && this.feet.L.lock && this.feet.R.lock && this.settled()) this.moving = false;
      }
      this.rate = rate;
    } else this.rate = 0;
    this.pose(dt);
  }
  begin() {
    // gait initiation: swing the foot that is further behind / on the side we are going to
    const F = this.feet,
      r = this.c.root,
      s = Math.sin(r.yaw),
      c = Math.cos(r.yaw),
      i = this.c.intent,
      m = this.want;
    let score;
    if (m > 0) {
      const ux = i.mx / m,
        uz = i.mz / m;
      score = -((F.L.x - F.R.x) * ux + (F.L.z - F.R.z) * uz) + 0.8 * (ux * c - uz * s) * 0.3;
    } else if (Math.abs(this.yawV) > 0.2) score = this.yawV;
    else score = this.err(F.L, 'L') - this.err(F.R, 'R');
    this.moving = true;
    if (this.g > 0.25) return;
    this.phase = score > 0 ? 0.6 : 0.1;
    if (m > 0) {
      const s2 = Math.sin(r.yaw),
        c2 = Math.cos(r.yaw);
      this.dir = Math.atan2(i.mx * c2 - i.mz * s2, i.mx * s2 + i.mz * c2);
    }
    if (this.g < 0.05) {
      this.weights(0);
      for (let j = 0; j < this.w.length; j++) this.w[j] = this.goal[j];
      this.sum = 0;
      for (const x of this.w) this.sum += x;
      this.sum ||= 1;
      this.scale = 0.4;
    }
  }
  settled() {
    return this.err(this.feet.L, 'L') < 0.13 && this.err(this.feet.R, 'R') < 0.13;
  }
  err(f, k) {
    const i = this.idleFoot[k];
    return i ? Math.hypot(f.x - i[0], f.z - i[1]) + Math.abs(wrap(f.yaw - i[2])) * 0.25 : 0;
  }
  replantNeeded() {
    if (!this.idleFoot) return false;
    if (this.moving || this.still < 0) return false;
    return (
      (this.still > 0.35 && (this.err(this.feet.L, 'L') > 0.2 || this.err(this.feet.R, 'R') > 0.2)) ||
      this.err(this.feet.L, 'L') > 0.42 ||
      this.err(this.feet.R, 'R') > 0.42
    );
  }
  flinch(dir, a) {
    const r = this.c.root,
      sy = Math.sin(r.yaw),
      cy = Math.cos(r.yaw);
    this.fl = { x: (dir[0] * cy - dir[2] * sy) * a, z: (dir[0] * sy + dir[2] * cy) * a, t: 0 };
  }
  /** height of the ground at x,z near the character (one ray); remembers the slope in this.gn */
  probe(x, z, f) {
    const W = G.world,
      r = this.c.root;
    if (G.floor) {
      // a step up or down is a step; anything deeper is not where he puts his foot
      const b = this.c.drive ? this.c.drive.y : r.y,
        y = G.floor(x, z, b + 0.48, b);
      f.gy = y > b - 0.5 ? y : b;
      f.nx = f.nz = 0;
      return;
    }
    if (!W?.raycast) return;
    RO[0] = x;
    RO[1] = r.y + 0.62;
    RO[2] = z;
    ROPT.ignore = this.c;
    const h = W.raycast(RO, DOWN, 1.3, ROPT);
    if (h && !h.char && h.point) {
      f.gy = h.point[1];
      const n = h.normal;
      if (n && n[1] > 0.7) {
        f.nx = n[0];
        f.nz = n[2];
      } else f.nx = f.nz = 0;
    } else f.gy = r.y;
  }
  ground(dt) {
    // the root rides on the ground between the feet; each foot has its own ground height, looked up where it is going to land
    const r = this.c.root,
      F = this.feet,
      d = this.c.drive;
    if (d?.air) {
      // in the air: no floor to look for, feet and all go with him
      const k = Math.min(1, dt * 30);
      r.y += (d.y - r.y) * k;
      for (let n = 0; n < 2; n++) {
        const f = F[LR[n]];
        f.gy = f.y0 = r.y;
        f.sx = f.sz = 0;
      }
      this.inAir = true;
      return;
    }
    if (this.inAir) {
      this.inAir = false;
      this.first = true;
      this.moving = false;
      this.g = 0;
    }
    if (this.first) {
      this.probe(r.x, r.z, F.L);
      F.R.gy = F.L.gy;
      r.y = F.L.gy;
      for (let n = 0; n < 2; n++) {
        const f = F[LR[n]];
        f.y0 = f.gy;
        f.nx = f.nz = 0;
        f.sx = f.sz = 0;
      }
    }
    for (let n = 0; n < 2; n++) {
      const K = LR[n],
        f = F[K];
      if (!f.lock && (G.tick + n * 3) % 5 === 0) {
        const L = this.land[K];
        this.probe(L[0], L[2], f);
      }
      const k = f.lock ? 1 : f.u;
      f.y0 += (f.gy - f.y0) * Math.min(1, (f.lock ? 40 : 14) * dt);
      f.sx = damp(f.sx, f.nx * k, 14, dt);
      f.sz = damp(f.sz, f.nz * k, 14, dt);
    }
    const lo = Math.min(F.L.gy, F.R.gy),
      hi = Math.max(F.L.gy, F.R.gy);
    let y = lo + (hi - lo) * 0.4;
    if (d) y = clamp(y, d.y - 0.2, d.y + 0.2); // the game knows how high he stands; the feet only say the rest
    r.y = damp(r.y, y, this.moving ? 5 + this.v * 3 : 7, dt);
    if (d) r.y = clamp(r.y, d.y - 0.3, d.y + 0.3);
  }
  pose(dt) {
    const c = this.c,
      r = c.root,
      g = this.g,
      w = this.w,
      V = this.var,
      i = c.intent;
    acc.fill(0);
    // idle layer
    this.idleT += dt;
    const it = this.idleT,
      wi = 1 - g,
      cr = this.crouch,
      rd = this.ready * (1 - cr),
      am = this.aim * rd;
    const slow = 1 - g * smooth(0.5, 1.3, this.v); // amount of standing posture mixed in at very low speed
    const wIdle = Math.max(wi, this.turnW > 0.3 ? 0.15 : 0, (1 - this.scale) * 0.45 * (1 - this.limp[0]) * (1 - this.limp[1])),
      wm = 1 - wIdle;
    const base = (1 - cr) * (1 - rd),
      ab = smooth(0.35, 0.65, 0.5 + 0.5 * Math.sin(it * 0.11 + V.idle * 6));
    idl('idleA', base * ab, wIdle, it);
    idl('idleB', base * (1 - ab), wIdle, it);
    idl('idleReady', rd - am, wIdle, it);
    idl('idleAim', am, wIdle, it);
    idl('idleCrouch', cr, wIdle, it);
    let q;
    for (let k = 0; k < 9; k++) IDL[k] = acc[HP + k] / wIdle;
    for (let k = HP; k < NF; k++) acc[k] = 0;
    const ph = this.phase,
      n = this.n;
    for (let j = 0; j < w.length; j++)
      if (w[j] > 0.001) {
        q = C[NAMES[j]];
        sample(q, (((n + j * 5) % q.K) + ph) * lib.sps, (w[j] / this.sum) * wm, acc);
      }
    if (wm > 0) for (let k = HP; k < NF; k++) acc[k] /= wm;
    norm(acc); // positions of the moving layer only
    // stride scaling of the moving layer about its neutral stance, then mix with the idle layer by g
    const s = this.scale;
    for (let k = 0; k < 9; k++) MEAN[k] = 0;
    for (let j = 0; j < w.length; j++)
      if (w[j] > 0.001) {
        const m = C[NAMES[j]].mean,
          a = w[j] / this.sum;
        for (let k = 0; k < 9; k++) MEAN[k] += m[k] * a;
      }
    const lift = Math.min(1, 0.45 + 0.55 * s);
    for (let k = 0; k < 9; k++) {
      const a = k % 3,
        m = MEAN[k],
        x = acc[HP + k];
      MOV[k] = a === 1 ? (k === 1 ? m + (x - m) * lift : H0 + (x - H0) * lift) : m + (x - m) * s;
    }
    this.stopK = damp(this.stopK, this.want > 0 ? 0 : 1 - smooth(0.1, 0.7, this.v), 10, dt);
    const fk = 0.3 + 0.7 * Math.min(1, s + 0.1);
    if (fk < 1)
      for (let k = FQ; k < HP; k += 4) {
        qrot(t, 0, acc, k, 1, 0, 0);
        qaxis(t, 4, 0, 1, 0, Math.atan2(-t[2], t[0]));
        if (t[4] * acc[k] + t[5] * acc[k + 1] + t[6] * acc[k + 2] + t[7] * acc[k + 3] < 0) for (let a = 4; a < 8; a++) t[a] = -t[a];
        let l = 0;
        for (let a = 0; a < 4; a++) {
          acc[k + a] = t[4 + a] + (acc[k + a] - t[4 + a]) * fk;
          l += acc[k + a] ** 2;
        }
        l = 1 / Math.sqrt(l);
        for (let a = 0; a < 4; a++) acc[k + a] *= l;
        const o = (k - FQ ? JI.toeR : JI.toeL) * 4;
        acc[o] *= fk;
        acc[o + 3] = Math.sqrt(Math.max(0, 1 - acc[o] ** 2 - acc[o + 1] ** 2 - acc[o + 2] ** 2));
      }
    const gg = g * g * (3 - 2 * g),
      sy = Math.sin(r.yaw),
      cy = Math.cos(r.yaw);
    // pelvis
    let hx = IDL[0] + (MOV[0] - IDL[0]) * gg,
      hy = IDL[1] + (MOV[1] - IDL[1]) * gg,
      hz = IDL[2] + (MOV[2] - IDL[2]) * gg;
    hy -= V.drop + 0.035 * rd * gg + 0.03 * this.effort * 0;
    this.feetPass(dt, gg, sy, cy);
    this.finish(dt, hx, hy, hz, sy, cy, gg);
  }
  // foot targets in the world, with plant locking
  feetPass(dt, gg, sy, cy) {
    const c = this.c,
      r = c.root,
      V = this.var;
    this.idleFoot ||= { L: [0, 0, 0], R: [0, 0, 0] };
    for (let k = 0; k < 2; k++) {
      const K = k ? 'R' : 'L',
        f = this.feet[K],
        o = 3 + k * 3,
        fq = FQ + k * 4,
        wide = (k ? -1 : 1) * (V.wide + 0.012 * this.ready),
        I = this.idleFoot[K];
      // The clip's ankle position + foot pitch are reduced to the spot G where the ankle would be if the foot were flat (pivot = heel when the toe is up, ball when the heel is up).
      // G stands still in the world during the whole contact, from heel strike to toe-off, so G is what gets locked.
      qrot(t, 0, acc, fq, 0, 0, 1);
      const fwdY = t[1],
        pv = t[1] > 0 ? HEEL : BALL;
      qrot(t, 0, acc, fq, 1, 0, 0);
      const fy = Math.atan2(-t[2], t[0]);
      qaxis(t, 4, 0, 1, 0, fy);
      qrot(t, 8, t, 4, 0, pv[1], pv[2]);
      qrot(t, 12, acc, fq, 0, pv[1], pv[2]);
      const ex = t[8] - t[12],
        ey = t[9] - t[13],
        ez = t[10] - t[14];
      const mx = MOV[o] - ex + wide,
        mz = MOV[o + 2] - ez,
        my = Math.max(H0 - 0.01, MOV[o + 1] - ey),
        ix = IDL[o],
        iz = IDL[o + 2];
      I[0] = r.x + ix * cy + iz * sy;
      I[1] = r.z - ix * sy + iz * cy;
      if (this.g < 0.25 || I[2] === undefined) I[3] = fy;
      I[2] = r.yaw + (I[3] || 0);
      const mvg = this.moving,
        con = mvg ? acc[CT + k] > 0.5 : true;
      const lx = mvg ? mx + (ix - mx) * this.stopK : ix,
        lz = mvg ? mz + (iz - mz) * this.stopK : iz;
      let x = r.x + lx * cy + lz * sy,
        z = r.z - lx * sy + lz * cy,
        yaw = r.yaw + fy,
        y = mvg ? H0 + (my - H0) * gg : H0;
      if (this.first) {
        f.x = x;
        f.z = z;
        f.yaw = yaw;
        f.lock = true;
        f.ox = f.oz = f.oyaw = 0;
      }
      if (!con) f.skip = false;
      if (con && !f.lock && !f.skip) {
        f.lock = true;
        f.x = x + f.ox * (1 - f.u);
        f.z = z + f.oz * (1 - f.u);
        f.yaw = yaw + f.oyaw * (1 - f.u);
        f.oy = y - H0 + f.oy * (1 - f.u);
        f.t = 0;
        this.probe(f.x, f.z, f);
      } else if (
        f.lock &&
        mvg &&
        (!con || Math.hypot(f.x - x, f.z - z) > 0.26 || Math.abs(wrap(f.yaw - yaw)) > 1 || (f.over > 0.012 && this.feet[k ? 'L' : 'R'].lock))
      ) {
        f.over = 0;
        f.lock = false;
        f.skip = con;
        f.ox = f.x - x;
        f.oz = f.z - z;
        f.oyaw = wrap(f.yaw - yaw);
        f.oy = H0 + f.oy - y;
        f.p = 0;
        f.u = 0;
      }
      if (f.lock) {
        f.t += dt;
        f.oy *= Math.exp(-25 * dt);
        x = f.x;
        z = f.z;
        yaw = f.yaw;
        y = H0 + f.oy;
      } else {
        f.p += this.rate * dt;
        f.u = smooth(0, 0.3, f.p);
        const q = 1 - f.u;
        x += f.ox * q;
        z += f.oz * q;
        y += f.oy * q;
        yaw += f.oyaw * q;
        if (f.skip) y += Math.sin(Math.PI * clamp(f.p / 0.3, 0, 1)) * 0.05;
      }
      // toes stay flat on the floor while the heel is up, and relax during the swing
      const o4 = (k ? JI.toeR : JI.toeL) * 4,
        clipToe = 2 * Math.atan2(acc[o4], acc[o4 + 3]);
      if (f.lock) f.toe0 = f.toe += ((fwdY < 0 ? -Math.min(1.1, Math.asin(-fwdY)) : clipToe) - f.toe) * (f.t > 0.12 ? 1 : 0.45);
      else f.toe = f.toe0 + (clipToe - f.toe0) * f.u;
      acc[o4] = Math.sin(f.toe / 2);
      acc[o4 + 1] = acc[o4 + 2] = 0;
      acc[o4 + 3] = Math.cos(f.toe / 2);
      if (!f.lock) {
        // swing clearance: no part of the sole may scrape
        qrot(t, 16, acc, fq, 0, HEEL[1], HEEL[2]);
        qrot(t, 20, acc, fq, 0, BALL[1], BALL[2]);
        qmul(t, 24, acc, fq, acc, o4);
        qrot(t, 28, t, 24, 0, -0.031, 0.066);
        const lowest = y + ey + Math.min(t[17], t[21] - 0.031, t[21] + t[29]),
          want = 0.012 * smooth(0, 0.12, f.p);
        if (lowest < want) y += want - lowest;
      }
      // back from G to the ankle
      const dy = wrap(yaw - r.yaw - fy);
      f.dy = dy;
      const cd = Math.cos(r.yaw + dy),
        sd = Math.sin(r.yaw + dy);
      f.tx = x + ex * cd + ez * sd;
      f.tz = z - ex * sd + ez * cd;
      f.ty = y + ey + f.y0 - r.y;
      f.tyaw = yaw;
      const ct = mvg ? acc[CT + k] : 1;
      this.contact[K] = f.lock ? Math.max(ct, 0.51) : f.skip ? 0 : ct;
      const F = this.foot[K];
      F[0] = x;
      F[1] = f.y0 + y - H0;
      F[2] = z;
      // where this foot will come down next: neutral spot + half a stance ahead of the predicted root position
      const Ld = this.land[K];
      if (f.lock) {
        Ld[0] = x;
        Ld[1] = f.gy;
        Ld[2] = z;
      } else {
        const left = k ? (this.phase < 0.5 ? 0.5 - this.phase : 1.5 - this.phase) : 1 - this.phase,
          tm = this.rate > 0 ? left / this.rate : 0,
          hs = ((0.5 * this.v) / Math.max(this.rate, 0.5)) * 0.55,
          vx = this.v > 0.01 ? r.vx / this.v : 0,
          vz = this.v > 0.01 ? r.vz / this.v : 0;
        const nx = MEAN[o] + wide,
          nz = MEAN[o + 2];
        Ld[0] = r.x + nx * cy + nz * sy + r.vx * tm + vx * hs;
        Ld[1] = f.gy;
        Ld[2] = r.z - nx * sy + nz * cy + r.vz * tm + vz * hs;
      }
    }
    this.first = false;
  }
  finish(dt, hx, hy, hz, sy, cy, gg) {
    const c = this.c,
      r = c.root,
      i = c.intent,
      V = this.var,
      F = this.feet,
      tg = c.target;
    // lean into acceleration and into turns (centripetal), smoothed
    const axl = this.ax * cy - this.az * sy,
      azl = this.ax * sy + this.az * cy,
      cen = this.yawV * this.v;
    this.leanX = damp(this.leanX, clamp((axl + cen * 0.55) * 0.022, -0.16, 0.16), 7, dt);
    this.leanZ = damp(this.leanZ, clamp(azl * 0.028, -0.12, 0.2), 7, dt);
    this.fk(r, hx, hy, hz, sy, cy, gg);
    // trunk: chest should face intent.yaw, pelvis stays with the travel direction
    this.noise += dt;
    const N = this.noise;
    const facing = this.ready > 0.02 || Math.abs(wrap(i.yaw - r.yaw)) > 0.02;
    let tw = clamp(wrap(i.yaw - r.yaw), -0.6 - 0.65 * this.ready, 0.6 + 0.65 * this.ready);
    this.twist = damp(this.twist, tw, 4.5 + this.ready * 9.5, dt);
    qrot(t, 0, W, JI.chest * 4, 0, 0, 1);
    const chestYaw = wrap(Math.atan2(t[0], t[2]) - r.yaw); // how far the mocap already turns the chest
    const keep = 1 - 0.72 * this.ready,
      need = this.twist - chestYaw * (1 - keep);
    let ap = 0;
    if (this.ready > 0.01) {
      const dx = i.aim[0] - r.x,
        dz = i.aim[2] - r.z,
        dh = i.aim[1] - (r.y + 1.45 - 0.55 * this.crouch);
      ap = clamp(-Math.atan2(dh, Math.max(0.5, Math.hypot(dx, dz))), -0.7, 0.7) * this.ready;
    }
    this.pitch = damp(this.pitch, ap, 10, dt);
    // keep the trunk's own pitch steadier when a weapon is up
    const br = this.breathe(dt);
    let lean = V.lean + 0.025 + this.leanZ + this.pitch * 0.5 + 0.03 * this.ready * gg + br * 0.012 * (1 + this.effort * 2),
      roll = -this.leanX + Math.sin(N * 0.53) * 0.006 * V.sway;
    if (this.fl) {
      const f = this.fl;
      f.t += dt;
      const e = Math.min(1, f.t / 0.06) * Math.exp(-f.t / 0.22);
      lean += f.z * e;
      roll -= f.x * e;
      if (f.t > 1.2) this.fl = null;
    }
    this.bend(JI.spine, need * 0.22, lean * 0.3, roll * 0.4, sy, cy);
    this.bend(JI.spine1, need * 0.36, lean * 0.4, roll * 0.3, sy, cy);
    this.bend(JI.chest, need * 0.42, lean * 0.3, roll * 0.3, sy, cy);
    // shoulders rise a little with each breath
    // head: look target, or along the aim/facing; stabilised against trunk motion like people do
    let ly = i.yaw,
      lpitch = this.pitch * 0.9 + 0.02 + V.head;
    if (i.look) {
      const dx = i.look[0] - r.x,
        dz = i.look[2] - r.z;
      ly = Math.atan2(dx, dz);
      lpitch = -Math.atan2(i.look[1] - (r.y + 1.65), Math.max(0.4, Math.hypot(dx, dz)));
    } else if (this.ready < 0.5) {
      ly += (Math.sin(N * 0.37 + V.idle * 9) * 0.16 + Math.sin(N * 0.9) * 0.05) * (1 - gg * 0.6);
      lpitch += Math.sin(N * 0.29) * 0.04;
    }
    this.hyaw = damp(this.hyaw, clamp(wrap(ly - r.yaw), -1.5, 1.5), 7, dt);
    this.hpitch = damp(this.hpitch, clamp(lpitch, -0.8, 0.8), 7, dt);
    this.head(this.hyaw + r.yaw, this.hpitch, 0.75 + 0.2 * this.ready);
    // legs
    let low = 0;
    for (let k = 0; k < 2; k++) {
      const f = this.feet[k ? 'R' : 'L'],
        a = (k ? JI.thighR : JI.thighL) * 3,
        h2 = (f.tx - P[a]) ** 2 + (f.tz - P[a + 2]) ** 2,
        m = (legA + legB) * 0.985,
        dn = P[a + 1] - (r.y + f.ty) - Math.sqrt(Math.max(0.05, m * m - h2));
      if (f.lock && dn > low) low = dn;
    }
    const dr = damp(this.drop, Math.min(low, 0.14), 16, dt);
    for (let j = 0; j < NJ; j++) P[j * 3 + 1] -= dr;
    this.drop = dr;
    this.leg(0, sy, cy);
    this.leg(1, sy, cy);
    this.write();
  }
  breathe(dt) {
    const hurt = 1 - (this.c.body?.vitals?.hp ?? 1);
    this.breath += dt * (1.45 + this.effort * 2.6 + hurt * 1.6);
    return Math.sin(this.breath) * (0.8 + this.effort * 1.4 + hurt);
  }
  fk(r, hx, hy, hz, sy, cy, gg) {
    const rq = t;
    qaxis(rq, 40, 0, 1, 0, r.yaw);
    qmul(W, 0, rq, 40, acc, 0); // lean of the whole body over the feet
    qaxis(rq, 44, cy, 0, -sy, this.leanZ * 0.6);
    qmul(W, 0, rq, 44, W, 0);
    qaxis(rq, 44, sy, 0, cy, -this.leanX * 0.7);
    qmul(W, 0, rq, 44, W, 0);
    P[0] = r.x + hx * cy + hz * sy + (cy * this.leanX + sy * this.leanZ) * 0.25;
    P[1] = r.y + hy;
    P[2] = r.z - hx * sy + hz * cy + (-sy * this.leanX + cy * this.leanZ) * 0.25;
    this.soften(r);
    for (let j = 1; j < NJ; j++) {
      const p = PARENT[j];
      qmul(W, j * 4, W, p * 4, acc, j * 4);
      qrot(P, j * 3, W, p * 4, OFFS[j * 3], OFFS[j * 3 + 1], OFFS[j * 3 + 2]);
      P[j * 3] += P[p * 3];
      P[j * 3 + 1] += P[p * 3 + 1];
      P[j * 3 + 2] += P[p * 3 + 2];
    }
  }
  /** nobody can move his own pelvis with more than a fraction of g: follows the blended pelvis exactly in steady motion, but limits its acceleration when blends, starts and stops would jerk it */
  soften(r) {
    const s = (this.pel ||= new Float32Array(12)),
      dt = 1 / 60,
      x = P[0] - r.x,
      y = P[1] - r.y,
      z = P[2] - r.z; // s: pos(3) vel(3) goal(3) goalVel(3), relative to the root
    if (this.first || !this.pelOk) {
      this.pelOk = true;
      s[0] = s[6] = x;
      s[1] = s[7] = y;
      s[2] = s[8] = z;
      s[3] = s[4] = s[5] = s[9] = s[10] = s[11] = 0;
      return;
    }
    const gx = (x - s[6]) / dt,
      gy = (y - s[7]) / dt,
      gz = (z - s[8]) / dt;
    let ax = (gx - s[9]) / dt + 180 * (x - s[0] - s[3] * dt) + 26 * (gx - s[3]),
      ay = (gy - s[10]) / dt + 260 * (y - s[1] - s[4] * dt) + 32 * (gy - s[4]),
      az = (gz - s[11]) / dt + 180 * (z - s[2] - s[5] * dt) + 26 * (gz - s[5]);
    const A = 3 + 3 * this.v,
      B = 8 + 7 * this.v,
      l = Math.hypot(ax, az);
    if (l > A) {
      ax *= A / l;
      az *= A / l;
    }
    ay = clamp(ay, -B, B);
    s[6] = x;
    s[7] = y;
    s[8] = z;
    s[9] = gx;
    s[10] = gy;
    s[11] = gz;
    s[3] += ax * dt;
    s[4] += ay * dt;
    s[5] += az * dt;
    s[0] += s[3] * dt;
    s[1] += s[4] * dt;
    s[2] += s[5] * dt;
    P[0] = r.x + s[0];
    P[1] = r.y + s[1];
    P[2] = r.z + s[2];
  }
  /** world-space yaw / pitch (about the root's right) / roll added at joint j, carrying everything above it */
  bend(j, yaw, pitch, roll, sy, cy) {
    qaxis(t, 0, 0, 1, 0, yaw);
    qaxis(t, 4, cy, 0, -sy, pitch);
    qaxis(t, 8, sy, 0, cy, roll);
    qmul(t, 0, t, 0, t, 4);
    qmul(t, 0, t, 0, t, 8);
    this.carry(j, 14);
  }
  carry(j, end) {
    qmul(W, j * 4, t, 0, W, j * 4);
    for (let k = j + 1; k < end; k++) {
      const p = PARENT[k];
      if (p < j) continue;
      qmul(W, k * 4, W, p * 4, acc, k * 4);
      qrot(P, k * 3, W, p * 4, OFFS[k * 3], OFFS[k * 3 + 1], OFFS[k * 3 + 2]);
      P[k * 3] += P[p * 3];
      P[k * 3 + 1] += P[p * 3 + 1];
      P[k * 3 + 2] += P[p * 3 + 2];
    }
    const p = PARENT[j];
    if (p >= 0) {
      t[0] = -W[p * 4];
      t[1] = -W[p * 4 + 1];
      t[2] = -W[p * 4 + 2];
      t[3] = W[p * 4 + 3];
      qmul(acc, j * 4, t, 0, W, j * 4);
    }
  }
  head(yaw, pitch, k) {
    const j = JI.head;
    qaxis(t, 16, 0, 1, 0, yaw);
    qaxis(t, 20, 1, 0, 0, pitch);
    qmul(t, 16, t, 16, t, 20);
    const H = j * 4;
    t[12] = -W[H];
    t[13] = -W[H + 1];
    t[14] = -W[H + 2];
    t[15] = W[H + 3];
    qmul(t, 24, t, 16, t, 12);
    if (t[27] < 0) {
      t[24] *= -1;
      t[25] *= -1;
      t[26] *= -1;
      t[27] *= -1;
    }
    const a = 2 * Math.acos(Math.min(1, t[27])),
      l = Math.hypot(t[24], t[25], t[26]) || 1,
      mx = Math.min(a * k, 1.3);
    qaxis(t, 0, t[24] / l, t[25] / l, t[26] / l, mx * 0.4);
    const ax = t[24] / l,
      ay = t[25] / l,
      az = t[26] / l;
    this.carry(JI.neck, 6);
    qaxis(t, 0, ax, ay, az, mx * 0.6);
    this.carry(JI.head, 6);
  }
  leg(k, sy, cy) {
    const K = k ? 'R' : 'L',
      f = this.feet[K],
      a = k ? JI.thighR : JI.thighL,
      b = a + 1,
      c = a + 2,
      o = a + 3,
      r = this.c.root;
    const A = a * 3,
      B = b * 3,
      E = c * 3;
    // foot orientation: mocap pitch/roll, planted yaw
    qaxis(t, 0, 0, 1, 0, r.yaw + f.dy);
    qmul(t, 4, t, 0, acc, FQ + k * 4);
    if (f.sx || f.sz) {
      qarc(t, 0, 0, 1, 0, f.sx, 1, f.sz);
      qmul(t, 4, t, 0, t, 4);
    }
    const tx = f.tx,
      tz = f.tz,
      ty = r.y + f.ty;
    let vx = tx - P[A],
      vy = ty - P[A + 1],
      vz = tz - P[A + 2],
      d = Math.hypot(vx, vy, vz);
    const mx = legA + legB,
      ds = mx * 0.985,
      sf = mx * 0.0145;
    let q = d > ds ? ds + sf * (1 - Math.exp(-(d - ds) / sf)) : d;
    q = Math.max(q, 0.3);
    f.over = f.lock ? d - q : 0;
    if (f.over > (this.over || 0)) this.over = f.over;
    vx /= d;
    vy /= d;
    vz /= d;
    // knee pole from the blended pose; thigh forward + toe direction keep it stable when nearly straight
    let kx = P[B] - P[A],
      ky = P[B + 1] - P[A + 1],
      kz = P[B + 2] - P[A + 2];
    const ux = P[E] - P[A],
      uy = P[E + 1] - P[A + 1],
      uz = P[E + 2] - P[A + 2],
      ul = Math.hypot(ux, uy, uz),
      du = (kx * ux + ky * uy + kz * uz) / (ul * ul);
    let px = (kx - ux * du) * 6,
      py = (ky - uy * du) * 6,
      pz = (kz - uz * du) * 6;
    qrot(t, 8, W, a * 4, 0, 0, 0.35);
    qrot(t, 12, t, 4, 0, 0, 0.3);
    px += t[8] + t[12];
    py += t[9] + t[13];
    pz += t[10] + t[14];
    let e = px * vx + py * vy + pz * vz;
    px -= e * vx;
    py -= e * vy;
    pz -= e * vz;
    e = Math.hypot(px, py, pz) || 1;
    px /= e;
    py /= e;
    pz /= e;
    const ca = clamp((legA * legA + q * q - legB * legB) / (2 * legA * q), -1, 1),
      sa = Math.sqrt(1 - ca * ca),
      nx = (vx * ca + px * sa) * legA,
      ny = (vy * ca + py * sa) * legA,
      nz = (vz * ca + pz * sa) * legA;
    const sx = P[E] - P[B],
      s_y = P[E + 1] - P[B + 1],
      sz = P[E + 2] - P[B + 2];
    qarc(t, 16, kx, ky, kz, nx, ny, nz);
    qrot(t, 24, t, 16, sx, s_y, sz);
    qmul(W, a * 4, t, 16, W, a * 4);
    qmul(W, b * 4, t, 16, W, b * 4);
    qarc(t, 20, t[24], t[25], t[26], vx * q - nx, vy * q - ny, vz * q - nz);
    qmul(W, b * 4, t, 20, W, b * 4);
    P[B] = P[A] + nx;
    P[B + 1] = P[A + 1] + ny;
    P[B + 2] = P[A + 2] + nz;
    P[E] = P[A] + vx * q;
    P[E + 1] = P[A + 1] + vy * q;
    P[E + 2] = P[A + 2] + vz * q;
    for (let n = 0; n < 4; n++) W[c * 4 + n] = t[4 + n];
    qmul(W, o * 4, W, c * 4, acc, o * 4);
  }
  /** world quats → locals of c.target */
  write() {
    const T = this.c.target,
      q = T.q;
    T.p[0] = P[0];
    T.p[1] = P[1];
    T.p[2] = P[2];
    for (let j = 0; j < NJ; j++) {
      const p = PARENT[j],
        m = map[j] * 4;
      if (p < 0) {
        q[m] = W[0];
        q[m + 1] = W[1];
        q[m + 2] = W[2];
        q[m + 3] = W[3];
        continue;
      }
      t[0] = -W[p * 4];
      t[1] = -W[p * 4 + 1];
      t[2] = -W[p * 4 + 2];
      t[3] = W[p * 4 + 3];
      qmul(q, m, t, 0, W, j * 4);
    }
    this.publish(1 / 60);
  }
  // ---------------------------------------------------------------- continuity between modes: the pose difference at a switch is carried over and faded out
  carryOver(dur) {
    this.inDur = dur;
    this.inT = 0;
    this.inNew = true;
  }
  publish(dt) {
    const T = this.c.target,
      q = T.q,
      r = this.c.root,
      O = (this.off_ ||= new Float32Array(NJ * 4)),
      H = (this.hipOff ||= new Float32Array(3)),
      L = (this.last ||= new Float32Array(NJ * 4)),
      LP = (this.lastP ||= new Float32Array(3));
    if (this.inNew) {
      this.inNew = false;
      for (let j = 0; j < NJ; j++) {
        const m = map[j] * 4;
        t[0] = -q[m];
        t[1] = -q[m + 1];
        t[2] = -q[m + 2];
        t[3] = q[m + 3];
        qmul(O, j * 4, L, j * 4, t, 0);
        if (O[j * 4 + 3] < 0) for (let a = 0; a < 4; a++) O[j * 4 + a] *= -1;
      }
      for (let a = 0; a < 3; a++) H[a] = LP[a] + (a === 1 ? r.y : a ? r.z : r.x) - T.p[a];
    }
    if (this.inT < this.inDur) {
      this.inT += dt;
      const k = 1 - smooth(0, this.inDur, this.inT);
      for (let j = 0; j < NJ; j++) {
        const m = map[j] * 4,
          o = j * 4;
        const x = O[o] * k,
          y = O[o + 1] * k,
          z = O[o + 2] * k,
          w = 1 - k + O[o + 3] * k,
          l = 1 / Math.sqrt(x * x + y * y + z * z + w * w);
        t[0] = x * l;
        t[1] = y * l;
        t[2] = z * l;
        t[3] = w * l;
        qmul(q, m, t, 0, q, m);
      }
      for (let a = 0; a < 3; a++) T.p[a] += H[a] * k;
    }
    for (let j = 0; j < NJ; j++) {
      const m = map[j] * 4;
      for (let a = 0; a < 4; a++) L[j * 4 + a] = q[m + a];
    }
    LP[0] = T.p[0] - r.x;
    LP[1] = T.p[1] - r.y;
    LP[2] = T.p[2] - r.z;
    for (let k = 0; k < FING.length; k += 5) {
      const m = FING[k];
      q[m] = FING[k + 1];
      q[m + 1] = FING[k + 2];
      q[m + 2] = FING[k + 3];
      q[m + 3] = FING[k + 4];
    }
    T.fk();
  }
  /** start from an arbitrary pose (ragdoll): the next publish() fades from it */
  from(pose, dur) {
    const r = this.c.root,
      L = (this.last ||= new Float32Array(NJ * 4)),
      LP = (this.lastP ||= new Float32Array(3));
    for (let j = 0; j < NJ; j++) for (let a = 0; a < 4; a++) L[j * 4 + a] = pose.q[map[j] * 4 + a];
    LP[0] = pose.p[0] - r.x;
    LP[1] = pose.p[1] - r.y;
    LP[2] = pose.p[2] - r.z;
    this.carryOver(dur);
  }
}
const HEEL = [0, -0.07512, -0.058],
  BALL = [0, -0.04403, 0.15109];
let GOAL = null;
const add = (n, w) => {
  const k = C[n];
  if (k && w > 0) GOAL[k.wi] += w;
};
const idl = (n, k, w, it) => {
  const q = C[n];
  if (k > 0.002) sample(q, it * q.fps, k * w, acc);
};
const LR = ['L', 'R'];
const mkFoot = () => ({
  over: 0,
  toe: 0,
  toe0: 0,
  gy: 0,
  y0: 0,
  nx: 0,
  nz: 0,
  sx: 0,
  sz: 0,
  lock: true,
  skip: false,
  oy: 0,
  x: 0,
  z: 0,
  yaw: 0,
  ox: 0,
  oz: 0,
  oyaw: 0,
  u: 0,
  p: 0,
  t: 0,
  tx: 0,
  ty: H0,
  tz: 0,
  tyaw: 0,
  dy: 0,
});
const IDL = new Float32Array(9),
  MOV = new Float32Array(9),
  MEAN = new Float32Array(9);
const SP = [
  ['slowF', 0.92],
  ['walkF', 1.41],
  ['briskF', 1.84],
  ['jogF', 3.25],
  ['runF', 4.41],
];
const ST = ['strafeR', 'diagFR', 'walkF', 'diagFL', 'strafeL', 'walkB'],
  CR = ['crouchR', 'crouchF', 'crouchL', 'crouchB'];
