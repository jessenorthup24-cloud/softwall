// Procedural character rig. All bone transforms are solved in world space (no Object3D graph) and written straight to the bone texture.
import * as THREE from 'three';
import { G, clamp, lerp, damp, smooth, wrapAngle, spring } from '../core/ctx.js';
import { B, NB, REST, LEN } from './skeleton.js';
import { LowPose } from './lowpose.js';
const V = THREE.Vector3,
  Q = THREE.Quaternion,
  X = new V(1, 0, 0),
  Y = new V(0, 1, 0),
  Z = new V(0, 0, 1),
  PI = Math.PI;
const a = new V(),
  b = new V(),
  c = new V(),
  d = new V(),
  e = new V(),
  f = new V(),
  g = new V(),
  h = new V(),
  q = new Q(),
  q2 = new Q(),
  q3 = new Q(),
  qa = new Q(),
  qy = new Q(),
  m = new THREE.Matrix4(),
  eul = new THREE.Euler(0, 0, 0, 'YXZ');
const OFF = REST.map((r, i) => {
  const p = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15][i];
  return p < 0 ? new V() : new V(r[0] - REST[p][0], r[1] - REST[p][1], r[2] - REST[p][2]);
});
const euler = (out, x, y, z) => out.setFromEuler(eul.set(x, y, z, 'YXZ'));
// basis whose -Y runs along `dir` and whose X stays closest to `hinge`
const bx = new V(),
  by = new V(),
  bz = new V();
function limbQ(out, dir, hinge) {
  by.copy(dir).negate().normalize();
  bx.copy(hinge).addScaledVector(by, -hinge.dot(by));
  if (bx.lengthSq() < 1e-6) bx.set(1, 0, 0).addScaledVector(by, -by.x);
  bx.normalize();
  bz.crossVectors(bx, by);
  return out.setFromRotationMatrix(m.makeBasis(bx, by, bz));
}
export class SkinRig extends THREE.Skeleton {
  // three only needs .bones.length, boneMatrices and boneTexture
  constructor() {
    super(Array.from({ length: NB }, () => new THREE.Bone()));
    this.dirty = true;
  }
  calculateInverses() {
    this.boneInverses = this.bones.map(() => new THREE.Matrix4());
  }
  update() {
    if (this.dirty && this.boneTexture) {
      this.boneTexture.needsUpdate = true;
      this.dirty = false;
    }
  }
}
const GRIP = { R: new V(-0.02, -0.062, 0), L: new V(0.02, -0.062, 0) };
const JOBS = { plant: 1, defuse: 1, revive: 1 };
export class Rig {
  constructor() {
    this.P = Array.from({ length: NB }, () => new V());
    this.Q = Array.from({ length: NB }, () => new Q());
    this.skel = null;
    this.root = new V();
    this.t = Math.random() * 10;
    this.phase = Math.random();
    this.feet = [0, 1].map(i => ({
      s: i ? -1 : 1,
      pos: new V(),
      from: new V(),
      to: new V(),
      t: 1,
      dur: 0.3,
      swing: false,
      yaw: 0,
      y0: 0,
      y1: 0,
      lift: 0,
      pitch: 0,
      gy: 0,
    }));
    this.gunPos = new V();
    this.gunQ = new Q();
    this.hand = [new V(), new V()];
    this.vel = new V();
    this.acc = new V();
    this.hipYaw = 0;
    this.hipH = 0.93;
    this.aimYaw = 0;
    this.aimPitch = 0;
    this.w = {
      aim: 0,
      ads: 0,
      sprint: 0,
      crouch: 0,
      lean: 0,
      stun: 0,
      job: 0,
      ham: 0,
      stow: 0,
      air: 0,
      reload: 0,
      ready: 0,
      high: 0,
      hurt: 0,
      flinch: 0,
      brake: 0,
    };
    this.act = null;
    this.rec = { x: 0, v: 0 };
    this.recY = { x: 0, v: 0 };
    this.fl = { p: { x: 0, v: 0 }, y: { x: 0, v: 0 }, r: { x: 0, v: 0 }, h: { x: 0, v: 0 }, head: { x: 0, v: 0 } };
    this.land = { x: 0, v: 0 };
    this.look = { y: 0, p: 0, ty: 0, tp: 0 };
    this.sock = { r: new V(0, 0, 0), l: new V(0, 0.0, -0.3), sight: 0.1, stock: 0.3, len: 0.6, pistol: false, mag: new V(0, -0.1, -0.08) };
    this.tw = 0;
    this.lean3 = { x: 0, v: 0 };
    this.roll3 = { x: 0, v: 0 };
    this.magT = 0;
    this.moving = false;
    this.dead = null;
    this.scale = 1;
    this.dn = 0; // 0 standing .. 1 on the floor
    this.low = null;
  }
  place(pos, yaw) {
    this.root.copy(pos);
    this.hipYaw = this.aimYaw = yaw;
    this.vel.set(0, 0, 0);
    this.acc.set(0, 0, 0);
    this.dead = null;
    this.act = null;
    this.moving = false;
    this.dn = 0;
    for (const k in this.w) this.w[k] = 0;
    for (const k in this.fl) this.fl[k].x = this.fl[k].v = 0;
    for (const F of this.feet) {
      this.home(F, F.pos, pos, 0.16);
      F.swing = false;
      F.t = 1;
      F.yaw = yaw;
      F.gy = pos.y;
      F.lift = 0;
      F.pitch = 0;
    }
  }
  home(F, out, pos, spread) {
    const s = Math.sin(this.hipYaw),
      k = Math.cos(this.hipYaw),
      x = F.s * spread * 0.72,
      z = F.s * 0.035;
    return out.set(pos.x + k * x + s * z, pos.y, pos.z - s * x + k * z);
  }
  // ---- one-shot reactions
  fire(k = 1) {
    this.rec.v += 3.2 * k;
    this.recY.v += (Math.random() - 0.5) * 2.4 * k;
  }
  play(kind, dur) {
    this.act = { kind, dur, t: 0 };
  }
  flinch(zone, dir, amount) {
    const k = clamp(amount / 34, 0.35, 2),
      s = Math.sin(this.aimYaw),
      co = Math.cos(this.aimYaw),
      fx = -(dir.x * -s + dir.z * -co),
      rx = dir.x * co - dir.z * s; // fx>0: hit from the front, rx>0: pushed right
    const F = this.fl;
    if (zone === 'head') {
      F.head.v += fx * 11 * k;
      F.p.v += fx * 3 * k;
      F.r.v -= rx * 5 * k;
    } else if (zone === 'leg') {
      F.h.v -= 1.7 * k;
      F.p.v -= 3.5 * k;
      F.r.v -= rx * 3 * k;
    } else if (zone === 'arm') {
      F.y.v += (rx > 0 ? -7 : 7) * k;
      F.r.v -= rx * 3 * k;
    } else {
      F.p.v += fx * 6.5 * k;
      F.r.v -= rx * 5 * k;
      F.y.v -= rx * 4 * k;
      F.h.v -= 0.5 * k;
      F.head.v -= fx * 4 * k;
    }
  }
  /* i: {pos, vel, yaw, pitch, crouch, lean, aim(0..1 weapon up), ads, sprint, stun, grounded, job:'plant'|'defuse'|'hammer'|null, floor(x,z,y)->y} */
  update(dt, i) {
    const w = this.w,
      P = this.P,
      QQ = this.Q;
    this.t += dt;
    const T = this.t;
    if (dt <= 0) dt = 1e-4;
    // ---- smoothed inputs
    a.copy(i.vel);
    a.y = 0;
    b.copy(a).sub(this.vel).divideScalar(dt);
    this.vel.lerp(a, 1 - Math.exp(-14 * dt));
    this.acc.lerp(b.clampLength(0, 25), 1 - Math.exp(-6 * dt));
    const sp = this.vel.length(),
      jump = this.root.distanceToSquared(i.pos) > 4;
    if (jump) this.place(i.pos, i.yaw);
    this.root.copy(i.pos);
    // on the way down he drops fast, getting back up takes longer
    this.dn = i.down ? Math.min(1, this.dn + dt / 0.62) : Math.max(0, this.dn - dt / 1.15);
    const low = this.dn > 0 ? (this.low ||= new LowPose()) : null;
    const k = (n, v, r = 10) => (w[n] = damp(w[n], v, r, dt));
    k('crouch', i.crouch || 0, 11);
    k('lean', i.lean || 0, 10);
    k('ads', i.ads || 0, 11);
    k('sprint', i.sprint ? clamp((sp - 2.6) / 1.6, 0, 1) : 0, 8);
    k('aim', (i.aim ?? 1) * (1 - w.sprint), 9);
    k('stun', i.stun ? 1 : 0, i.stun ? 14 : 4);
    k('job', JOBS[i.job] ? 1 : 0, 7);
    k('ham', i.job === 'hammer' ? 1 : 0, 9);
    k('air', i.grounded === false ? 1 : 0, 10);
    const A = this.act;
    let at = 0;
    if (A) {
      A.t += dt / A.dur;
      at = Math.min(1, A.t);
      if (A.t >= 1) this.act = null;
    }
    const act = this.act ? A.kind : null;
    k('stow', w.ham > 0.3 || w.job > 0.3 || act === 'throw' ? 1 : 0, 12);
    k('reload', act === 'reload' ? 1 : 0, 13);
    k('high', i.high && !i.stun ? 1 : 0, 8);
    k('hurt', i.hurt ? 1 : 0, 3);
    k('flinch', i.duck ? 1 : 0, 14);
    this.aimYaw = i.yaw;
    this.aimPitch = damp(this.aimPitch, i.pitch || 0, 24, dt);
    spring(this.rec, 0, 420, 26, dt);
    spring(this.recY, 0, 380, 24, dt);
    for (const n in this.fl) spring(this.fl[n], 0, n === 'h' ? 120 : 150, n === 'h' ? 13 : 12.5, dt);
    spring(this.land, 0, 150, 15, dt);
    const FL = this.fl;
    // ---- hips: bladed stance when still, follow the direction of travel when moving
    const moving = sp > (this.moving ? 0.22 : 0.35);
    let rel = 0;
    if (moving) rel = wrapAngle(Math.atan2(-this.vel.x, -this.vel.z) - i.yaw);
    let back = false;
    if (Math.abs(rel) > 1.9) {
      back = true;
      rel = wrapAngle(rel + PI);
    }
    const PS = this.sock.pistol,
      blade = (PS ? -0.12 : lerp(-0.55, -0.3, clamp(sp / 3, 0, 1))) * Math.max(w.aim, 0.35);
    let want = i.yaw + (moving ? clamp(rel, -1.2, 1.2) * lerp(0.46, 0.9, w.sprint) : blade) + (moving ? blade * 0.5 : 0);
    const off = wrapAngle(want - this.hipYaw);
    if (moving || Math.abs(off) > 0.5 || this.turning) {
      this.turning = Math.abs(off) > 0.06;
      this.hipYaw += off * (1 - Math.exp(-(moving ? 7.5 : 6) * dt));
    }
    const lim = wrapAngle(i.yaw - this.hipYaw);
    if (Math.abs(lim) > 1.05) this.hipYaw = i.yaw - Math.sign(lim) * 1.05;
    // ---- feet: stance feet are nailed to the ground in world space, swing feet fly to where the body will be
    const cr = w.crouch,
      run = clamp((sp - 2.2) / 3, 0, 1),
      stride = lerp(lerp(0.8, 1.16, clamp(sp / 3.2, 0, 1)), 2.05, run) * lerp(1, 0.76, cr),
      duty = lerp(lerp(0.62, 0.5, clamp(sp / 2.6, 0, 1)), 0.27, run),
      cyc = sp / stride;
    const spread = lerp(0.17, 0.12, clamp(sp / 4, 0, 1)) + cr * 0.05 + w.stun * 0.05;
    if (moving && !this.moving) {
      const u = this.vel;
      let best = 0,
        bv = 1e9;
      this.feet.forEach((F, n) => {
        const v = (F.pos.x - i.pos.x) * u.x + (F.pos.z - i.pos.z) * u.z;
        if (v < bv) {
          bv = v;
          best = n;
        }
      });
      this.phase = (duty - best * 0.5 + 1) % 1;
    }
    this.moving = moving;
    if (moving) this.phase = (this.phase + cyc * dt) % 1;
    const limp = w.hurt * clamp(sp, 0, 1);
    const air = w.air > 0.5;
    let other = this.feet[1];
    for (let n = 0; n < 2; n++) {
      const F = this.feet[n];
      other = this.feet[1 - n];
      if (air) {
        this.home(F, a, i.pos, spread);
        a.y += 0.12 + n * 0.1;
        F.pos.lerp(a, 1 - Math.exp(-16 * dt));
        F.lift = 0;
        F.pitch = damp(F.pitch, -0.5, 10, dt);
        F.swing = false;
        F.t = 1;
        F.gy = i.pos.y;
        F.yaw = this.hipYaw;
        continue;
      }
      if (moving) {
        const p = (this.phase + n * 0.5) % 1,
          sw = p >= duty;
        if (sw && !F.swing) {
          F.from.copy(F.pos);
          F.from.y = F.gy;
          F.y0 = F.yaw;
          F.probe = 0;
        }
        if (!sw && F.swing) {
          F.gy = F.to.y;
          F.pos.copy(F.to);
          this.step = n + 1;
        }
        F.swing = sw;
        if (sw) {
          const s = (p - duty) / (1 - duty),
            rest = cyc > 0.01 ? (1 - p + duty * 0.5) / cyc : 0;
          this.home(F, F.to, i.pos, spread);
          F.to.x += this.vel.x * rest;
          F.to.z += this.vel.z * rest;
          if (i.floor && (F.probe += dt) > 0.06) {
            F.probe = 0;
            const y = i.floor(F.to.x, F.to.z, i.pos.y + 0.5);
            F.gh = y > i.pos.y - 0.5 ? y : i.pos.y;
          }
          F.to.y = i.floor ? (F.gh ?? i.pos.y) : i.pos.y;
          const es = s * s * (3 - 2 * s);
          F.pos.lerpVectors(F.from, F.to, es);
          F.lift =
            Math.sin(PI * Math.min(1, s * 1.05)) * lerp(lerp(0.07, 0.11, clamp(sp / 3, 0, 1)), 0.27, run) +
            run * 0.2 * Math.sin(PI * Math.min(1, s * 1.7)) * (s < 0.59 ? 1 : 0);
          F.pitch = back ? lerp(0.35, -0.2, s) : lerp(-0.85 - run * 0.5, 0.38, smooth(s * 1.15));
          F.yaw = F.y0 + wrapAngle(this.hipYaw - F.y0) * es;
        } else {
          const s = p / duty;
          F.lift = 0;
          F.pitch = back
            ? lerp(-0.2, 0.1, smooth(s * 2.5))
            : s < 0.22
              ? lerp(0.38, 0, s / 0.22) * (1 - run * 0.7)
              : s > 0.6
                ? -smooth((s - 0.6) / 0.4) * (0.75 + run * 0.4)
                : 0;
        }
      } else {
        this.home(F, a, i.pos, spread);
        if (F.swing) {
          F.swing = false;
          F.from.copy(F.pos);
          F.from.y = F.gy;
          F.y0 = F.yaw;
          F.t = 0;
          F.dur = 0.22;
          F.to.copy(a);
        }
        if (F.t >= 1) {
          const dd = Math.hypot(F.pos.x - a.x, F.pos.z - a.z),
            dy = Math.abs(wrapAngle(F.yaw - this.hipYaw));
          if ((dd > 0.13 || dy > 0.5) && other.t >= 1) {
            F.t = 0;
            F.from.copy(F.pos);
            F.from.y = F.gy;
            F.y0 = F.yaw;
            F.dur = 0.26;
            if (i.floor) {
              const y = i.floor(a.x, a.z, i.pos.y + 0.5);
              F.gh = y > i.pos.y - 0.5 ? y : i.pos.y;
            } else F.gh = i.pos.y;
          }
          F.pitch = damp(F.pitch, 0, 14, dt);
          F.lift = damp(F.lift, 0, 20, dt);
        }
        if (F.t < 1) {
          F.t = Math.min(1, F.t + dt / F.dur);
          F.to.copy(a);
          F.to.y = F.gh ?? i.pos.y;
          const s = smooth(F.t);
          F.pos.lerpVectors(F.from, F.to, s);
          F.lift = Math.sin(PI * F.t) * 0.075;
          F.pitch = -Math.sin(PI * F.t) * 0.25;
          F.yaw = F.y0 + wrapAngle(this.hipYaw - F.y0) * s;
          if (F.t >= 1) {
            F.gy = F.to.y;
            F.yaw = this.hipYaw;
          }
        }
      }
    }
    // ---- pelvis
    const bobA = lerp(0.018, 0.042, run) * clamp(sp / 1.2, 0, 1),
      ph = this.phase * PI * 4,
      kneel = w.job,
      breathe = Math.sin(T * 1.7) * 0.004 * (1 - clamp(sp, 0, 1));
    let hh = lerp(lerp(0.885, 0.85, w.aim), 0.83, run * 0.5 + w.stun * 0.5);
    hh = lerp(hh, 0.53, cr * (1 - kneel * 0.2));
    hh = lerp(hh, 0.47, kneel);
    hh +=
      Math.cos(ph - 0.6) * -bobA -
      limp * 0.05 * Math.max(0, Math.sin(this.phase * PI * 2)) +
      breathe +
      this.land.x +
      clamp(FL.h.x, -0.3, 0.06) -
      Math.abs(w.lean) * 0.03;
    const sy = Math.sin(this.hipYaw),
      cy = Math.cos(this.hipYaw),
      sway = Math.sin(this.phase * PI * 2) * 0.022 * clamp(sp / 1.5, 0, 1),
      lx = Math.cos(i.yaw),
      lz = -Math.sin(i.yaw),
      stm = w.stun * Math.sin(T * 3.1) * 0.05;
    const hip = P[0].set(i.pos.x + cy * (sway + stm) + lx * w.lean * 0.13, i.pos.y + hh, i.pos.z - sy * (sway + stm) + lz * w.lean * 0.13);
    // the pelvis may only be as high as both legs can reach. Swing feet join the limit gradually, so touchdown never yanks the hips.
    const reach = LEN.ul + LEN.ll - 0.01;
    let top = 9;
    this.feet.forEach((F, n) => {
      let slack = 0;
      if (moving && !air) {
        const p = (this.phase + n * 0.5) % 1;
        if (p >= duty) {
          const s = (p - duty) / (1 - duty);
          slack = Math.sin(Math.PI * s) * 0.5;
        }
      } else if (F.t < 1) slack = Math.min(F.t, 1 - F.t);
      const hx = hip.x + cy * F.s * 0.106,
        hz = hip.z - sy * F.s * 0.106,
        dx = F.pos.x - hx,
        dz = F.pos.z - hz,
        dy2 = reach * reach - dx * dx - dz * dz,
        lift = Math.max(0, -F.pitch) * 0.1;
      if (!air)
        top = Math.min(
          top,
          (F.swing || F.t < 1 ? Math.min(F.pos.y, F.gy + 0.3) : F.pos.y) + lift + 0.09 + Math.sqrt(Math.max(0.05, dy2)) + 0.03 + slack,
        );
    });
    if (hip.y > top) hip.y = Math.max(top, i.pos.y + 0.4);
    const rel0 = hip.y - i.pos.y;
    this.hipR = this.hipR === undefined || jump ? rel0 : damp(this.hipR, rel0, 22, dt);
    this.stairY = this.stairY === undefined || jump || Math.abs(this.stairY - i.pos.y) > 0.5 ? i.pos.y : damp(this.stairY, i.pos.y, 15, dt);
    hip.y = Math.min(this.stairY + this.hipR, Math.max(top, i.pos.y + 0.4) + 0.004);
    // ---- spine chain
    const s2 = Math.sin(i.yaw),
      c2 = Math.cos(i.yaw),
      af = -(this.acc.x * s2 + this.acc.z * c2),
      ar = this.acc.x * c2 - this.acc.z * s2,
      vf = -(this.vel.x * s2 + this.vel.z * c2); // forward / right accel in the aim frame
    // body lean is a spring driven by acceleration, so starts dig in and stops rock back before settling
    const cyc2 = Math.sin(this.phase * PI * 2),
      sf = clamp(sp / 2.2, 0, 1);
    spring(this.lean3, clamp(af * 0.017, -0.2, 0.24), 95, 13, dt);
    spring(this.roll3, clamp(-ar * 0.013, -0.15, 0.15), 95, 13, dt);
    const hurt = w.hurt * (1 - w.aim * 0.6),
      leanF =
        clamp(vf * 0.03, -0.09, 0.13) +
        w.sprint * 0.17 +
        this.lean3.x +
        w.aim * (PS ? 0.07 : 0.15) +
        cr * 0.24 +
        kneel * 0.5 +
        w.stun * 0.34 +
        w.ham * 0.05 +
        w.flinch * 0.3 +
        hurt * 0.2,
      rollB = this.roll3.x,
      pit = this.aimPitch * (1 - kneel * 0.8);
    // pelvis: drops on the swing side, rotates with the stride; the ribcage counter-rotates so the shoulders oppose the hips
    const hipRot = Math.cos(this.phase * PI * 2) * lerp(0.09, 0.2, run) * sf * (back ? -0.6 : 1),
      hipDrop = cyc2 * lerp(0.05, 0.075, run) * sf;
    euler(QQ[0], -leanF * 0.32 + FL.p.x * 0.2, this.hipYaw + hipRot, rollB * 0.5 - w.lean * 0.1 + FL.r.x * 0.25 + hipDrop + hurt * 0.05);
    const twist = wrapAngle(i.yaw - this.hipYaw),
      rifle = 1 - (PS ? 1 : 0),
      shT =
        lerp(-0.3, -0.5 + w.ads * 0.1, Math.max(w.aim, w.ready)) * rifle * (1 - w.sprint) * (1 - w.job) -
        w.sprint * 0.3 -
        hipRot * lerp(0.5, 1.5, w.sprint),
      act2 =
        act === 'throw'
          ? at < 0.42
            ? -smooth(at / 0.42) * 0.8
            : lerp(-0.8, 0.55, smooth((at - 0.42) / 0.2)) * (1 - smooth((at - 0.66) / 0.34))
          : act === 'melee'
            ? at < 0.3
              ? -smooth(at / 0.3) * 0.4
              : lerp(-0.4, 0.85, smooth((at - 0.3) / 0.2)) * (1 - smooth((at - 0.55) / 0.45))
            : 0,
      shoulder = (this.tw = damp(this.tw, shT, 16, dt));
    euler(
      QQ[1],
      -leanF * 0.7 + pit * 0.28 + FL.p.x * 0.6,
      this.hipYaw + twist * 0.5 + shoulder * 0.45 + act2 * 0.4 + FL.y.x * 0.5,
      rollB - w.lean * 0.24 + FL.r.x * 0.6 - hipDrop * 0.5,
    );
    euler(QQ[2], -leanF + pit * 0.55 + FL.p.x + breathe * 2, i.yaw + shoulder + act2 + FL.y.x, rollB - w.lean * 0.4 + FL.r.x - hipDrop * 0.6);
    this.look.y = damp(this.look.y, this.look.ty * (1 - w.aim * 0.75), 7, dt);
    this.look.p = damp(this.look.p, this.look.tp, 7, dt);
    const weld = w.aim * rifle * lerp(0.45, 1, w.ads);
    euler(
      QQ[4],
      pit * 0.92 -
        weld * 0.1 +
        this.look.p -
        w.stun * 0.5 -
        kneel * 0.55 -
        w.flinch * 0.3 -
        hurt * 0.12 +
        FL.head.x +
        w.stun * Math.sin(T * 5) * 0.06 +
        Math.cos(ph) * -0.018 * sf,
      i.yaw + this.look.y + weld * 0.06 + w.stun * Math.sin(T * 2.3) * 0.3 + FL.y.x * 0.3,
      -w.lean * 0.24 - weld * 0.2 + FL.r.x * 0.8,
    );
    if (low) low.body(this, dt, i);
    QQ[3].slerpQuaternions(QQ[2], QQ[4], 0.5);
    this.fk(1);
    this.fk(2);
    this.fk(3);
    this.fk(4);
    // ---- weapon: placed from the eye line, then both hands are solved onto it
    euler(qa, this.aimPitch * (1 - w.stow * 0.8), i.yaw, -w.lean * 0.3);
    const eye = h.set(0, 0.115, -0.09).applyQuaternion(QQ[4]).add(P[4]);
    const S = this.sock,
      sw = clamp(sp / 4, 0, 1),
      swx = Math.sin(this.phase * PI * 2) * 0.012 * sw,
      swy = Math.abs(Math.cos(this.phase * PI * 2)) * 0.014 * sw;
    const up = Math.max(w.aim, 0.0001),
      pk = f
        .set(PS ? 0.02 : 0.135, 0.15, -0.1)
        .applyQuaternion(QQ[2])
        .add(P[2])
        .sub(eye)
        .applyQuaternion(q3.copy(qa).invert()); // pocket seen from the eye, in the aim frame
    if (PS) {
      c.set(0.03, -0.2, -0.3);
      d.set(0.012, -S.sight - 0.006, -0.36);
      c.lerp(d, w.ads);
      g.set(0.05, -0.42, -0.2);
    } // isosceles: both arms out, slight elbow bend
    else {
      const gz = Math.min(pk.z - S.stock + 0.035, -0.13);
      c.set(lerp(pk.x, 0.05, 0.35), pk.y - 0.02, gz);
      d.set(0.026, Math.max(-S.sight - 0.008, pk.y - 0.02), gz + 0.012);
      c.lerp(d, w.ads);
      g.set(pk.x * 0.8, pk.y - 0.1, gz + 0.02);
    } // g = low ready: butt stays in the pocket, muzzle drops
    const ns = 1 - w.sprint,
      lowr = (1 - w.aim) * w.ready * ns,
      carry = (1 - w.aim) * (1 - w.ready) * ns;
    c.lerp(g, lowr);
    d.set(0.07, -0.45, -0.2);
    c.lerp(d, carry);
    c.y += w.high * 0.03 * w.aim;
    d.set(-0.02, -0.31, -0.19);
    c.lerp(d, w.sprint);
    void up;
    const pump = Math.sin(this.phase * PI * 2) * w.sprint;
    c.x += swx * (1 - w.ads * 0.6) + pump * 0.035;
    c.y -= swy * (1 - w.aim * 0.4) + Math.abs(pump) * 0.012;
    c.z += this.rec.x * 0.05 * (1 + w.aim);
    c.y += FL.p.x * 0.05;
    let gp = this.rec.x * 0.12,
      gy = this.recY.x * 0.05,
      gr = 0;
    gp += -0.62 * lowr - 0.5 * carry + w.high * 0.5 * (1 - w.ads) * (1 - w.sprint) + w.sprint * 0.5;
    gy += 0.12 * lowr + 0.62 * carry + w.sprint * (0.95 + pump * 0.12);
    gr += 0.1 * lowr + 0.2 * carry + w.sprint * 0.35 - w.lean * 0.22 * w.aim + w.aim * (1 - w.ads) * -0.05;
    const rl = w.reload;
    if (rl > 0.01) {
      c.x -= 0.02 * rl;
      c.y += 0.03 * rl;
      c.z += 0.02 * rl;
      gp += 0.32 * rl;
      gr -= 0.5 * rl;
      gy += 0.14 * rl;
      if (act === 'reload') {
        const tap = Math.exp(-(((at - 0.62) / 0.03) ** 2)) + 0.8 * Math.exp(-(((at - 0.84) / 0.035) ** 2));
        c.y += tap * 0.02;
        gp += tap * 0.07;
      }
    }
    if (act === 'melee') {
      const s = Math.sin(at * PI);
      c.z -= 0.3 * s;
      c.y += 0.05 * s;
      gy += 1.1 * s;
      gr += 0.5 * s;
    }
    if (w.stow > 0.01) {
      d.set(-0.16, -0.5, -0.06);
      c.lerp(d, w.stow);
      gp -= 0.75 * w.stow;
      gy -= 0.5 * w.stow;
    }
    if (w.stun > 0.01) {
      d.set(0.12, -0.6, -0.12);
      c.lerp(d, w.stun);
      gp -= 0.8 * w.stun;
      gy += 0.5 * w.stun;
    }
    this.gunPos.copy(c).applyQuaternion(qa).add(eye);
    this.gunQ.copy(qa).multiply(euler(q, gp, gy, gr));
    if (low) low.gun(this, i, eye);
    // ---- hands
    const hr = this.hand[0].copy(S.r).applyQuaternion(this.gunQ).add(this.gunPos),
      hl = this.hand[1].copy(S.l).applyQuaternion(this.gunQ).add(this.gunPos);
    const qr = q2.copy(this.gunQ).multiply(euler(q, PI / 2 + 0.12, 0, -0.12)),
      ql = q3.copy(this.gunQ).multiply(euler(q, PI / 2 - 0.2, 0.15, 1.05));
    const local = (out, bone, x, y, z) => out.set(x, y, z).applyQuaternion(QQ[bone]).add(P[bone]);
    if (PS) {
      hl.set(-0.03, -0.022, -0.012).applyQuaternion(this.gunQ).add(hr);
      ql.copy(this.gunQ).multiply(euler(q, PI / 2 + 0.1, 0.35, 0.5));
    }
    if (hurt > 0.05 && act !== 'reload') {
      local(e, 1, 0.1, 0.06, -0.2);
      hl.lerp(e, hurt);
      ql.slerp(q.copy(QQ[2]).multiply(euler(qy, 1.5, 1.1, 0)), hurt);
    }
    if (act === 'reload') {
      local(e, 2, -0.14, -0.12, -0.2);
      f.copy(S.mag).applyQuaternion(this.gunQ).add(this.gunPos);
      g.set(-0.03, 0.07, -0.02).applyQuaternion(this.gunQ).add(this.gunPos);
      const s = (x, y) => smooth((at - x) / (y - x));
      hl.lerp(f, s(0.06, 0.2));
      hl.lerp(e, s(0.26, 0.4));
      hl.lerp(f, s(0.46, 0.6));
      hl.lerp(g, s(0.68, 0.78) * (1 - s(0.88, 1)));
      if (at > 0.88) hl.lerp(a.copy(S.l).applyQuaternion(this.gunQ).add(this.gunPos), s(0.88, 1));
      ql.slerp(euler(q, 0.4 + this.aimPitch, i.yaw - 0.5, 0.3), 0.55 * rl);
      const was = this.magT;
      this.magT = at > 0.2 && at < 0.3 ? 1 : at > 0.38 && at < 0.62 ? 2 : 0;
      if (was === 1 && this.magT !== 1) this.magDrop = true;
      this.magPos = (this.magPos || new V()).copy(hl);
      this.magQ = (this.magQ || new Q()).copy(this.gunQ).slerp(q.copy(QQ[2]), smooth((at - 0.24) / 0.1) * (1 - smooth((at - 0.46) / 0.1)));
    } else this.magT = 0;
    if (act === 'throw') {
      local(e, 2, 0.27, 0.3, 0.16);
      local(f, 2, 0.1, 0.26, -0.52);
      const o = 1 - smooth((at - 0.72) / 0.28);
      at < 0.45
        ? hr.lerp(e, smooth(at / 0.3))
        : hr
            .copy(e)
            .lerp(f, smooth((at - 0.45) / 0.22))
            .lerp(this.hand[0].copy(S.r).applyQuaternion(this.gunQ).add(this.gunPos), 1 - o);
      qr.slerp(euler(q, 2.2 - at * 1.4, i.yaw, 0), o);
    }
    if (w.ham > 0.01) {
      const s = (T * 2.35) % 1,
        up = s < 0.62 ? smooth(s / 0.62) : 1 - smooth((s - 0.62) / 0.16);
      this.hamHit = s > 0.78 && this.hamS <= 0.78;
      this.hamS = s;
      local(e, 2, 0.16, lerp(0.1, 0.36, up), lerp(-0.46, -0.18, up));
      hr.lerp(e, w.ham);
      qr.slerp(q.copy(QQ[2]).multiply(euler(qy, lerp(1.2, 2.5, up), 0, 0)), w.ham);
      local(e, 2, -0.12, 0.1, -0.44);
      hl.lerp(e, w.ham);
      ql.slerp(q.copy(QQ[2]).multiply(euler(qy, 2.6, 0, 0)), w.ham);
    }
    if (w.job > 0.01) {
      const u = Math.sin(T * 6.1) * 0.035,
        v = Math.cos(T * 4.7) * 0.03,
        fwd = a.set(-Math.sin(i.yaw), 0, -Math.cos(i.yaw));
      e.copy(i.pos).addScaledVector(fwd, 0.44 + u);
      e.x += lx * (0.09 + v);
      e.z += lz * (0.09 + v);
      e.y += (i.job === 'revive' ? 0.27 : 0.2) + Math.abs(v);
      hr.lerp(e, w.job);
      e.copy(i.pos).addScaledVector(fwd, 0.46 - v);
      e.x -= lx * (0.08 + u);
      e.z -= lz * (0.08 + u);
      e.y += (i.job === 'revive' ? 0.26 : 0.19) + Math.abs(u);
      hl.lerp(e, w.job);
      euler(q, 0.75, i.yaw, 0);
      qr.slerp(q, w.job);
      ql.slerp(q, w.job);
    }
    if (w.stun > 0.01) {
      local(e, 4, 0.075, 0.1, -0.15);
      local(f, 4, -0.075, 0.13, -0.155);
      hr.lerp(e, w.stun);
      hl.lerp(f, w.stun);
      euler(q, 2.35, i.yaw, 0.5);
      qr.slerp(q, w.stun);
      euler(q, 2.35, i.yaw, -0.5);
      ql.slerp(q, w.stun);
    }
    if (low) low.hand(this, hl, ql);
    this.arm(5, hr, qr, 1);
    this.arm(8, hl, ql, -1);
    // ---- legs
    for (const F of this.feet) this.leg(F, F.s > 0 ? 11 : 14, kneel, cr);
    if ((this.toolOn = w.ham > 0.4)) {
    }
  }
  fk(n) {
    const p = [-1, 0, 1, 2, 3][n];
    this.P[n].copy(OFF[n]).applyQuaternion(this.Q[p]).add(this.P[p]);
  }
  arm(n, target, hq, s) {
    const P = this.P,
      QQ = this.Q;
    P[n].copy(OFF[n]).applyQuaternion(QQ[2]).add(P[2]);
    QQ[n + 2].copy(hq);
    const wr = d
      .copy(s > 0 ? GRIP.R : GRIP.L)
      .applyQuaternion(hq)
      .negate()
      .add(target); // wrist
    const L1 = LEN.ua,
      L2 = LEN.la;
    c.copy(wr).sub(P[n]);
    let D = c.length();
    const max = L1 + L2 - 0.006;
    if (D > max) {
      const pull = Math.min(0.11, D - max);
      P[n].addScaledVector(c, pull / D);
      c.copy(wr).sub(P[n]);
      D = c.length();
    }
    if (D > max) {
      wr.copy(P[n]).addScaledVector(c, max / D);
      D = max;
      c.copy(wr).sub(P[n]);
    }
    if (D < 0.09) D = 0.09;
    c.divideScalar(D);
    const x = clamp((L1 * L1 - L2 * L2 + D * D) / (2 * D), -L1, L1),
      y = Math.sqrt(Math.max(0, L1 * L1 - x * x));
    e.set(s > 0 ? lerp(0.62, 0.5, this.w.ads) : -0.36, -1, s > 0 ? 0.3 : 0.05).applyQuaternion(QQ[2]);
    const lo = this.dn > 0 ? this.low : null;
    if (lo) e.normalize().lerp(lo.elbow[s > 0 ? 0 : 1], lo.k);
    e.addScaledVector(c, -e.dot(c)).normalize();
    const el = P[n + 1].copy(P[n]).addScaledVector(c, x).addScaledVector(e, y);
    f.crossVectors(c, e).normalize();
    f.negate();
    g.copy(X).applyQuaternion(QQ[2]);
    if (!lo && f.dot(g) < 0) f.negate();
    a.copy(el).sub(P[n]);
    limbQ(QQ[n], a, f);
    a.copy(wr).sub(el);
    limbQ(QQ[n + 1], a, f);
    P[n + 2].copy(wr);
  }
  leg(F, n, kneel, cr) {
    const P = this.P,
      QQ = this.Q;
    P[n].copy(OFF[n]).applyQuaternion(QQ[0]).add(P[0]);
    euler(qy, 0, F.yaw - F.s * 0.13, 0);
    const pit = F.pitch; // roll over the toe / heel so the sole keeps contact
    a.set(0, 0.09, 0);
    if (pit < 0) {
      b.set(0, 0, -0.1);
      a.sub(b).applyAxisAngle(X, pit).add(b);
    } else if (pit > 0) {
      b.set(0, 0, 0.08);
      a.sub(b).applyAxisAngle(X, pit).add(b);
    }
    a.applyQuaternion(qy);
    const an = d.copy(F.pos).add(a);
    an.y += F.lift;
    const kn = kneel * (F.s > 0 ? 1 : 0);
    if (kn > 0.01) {
      e.set(0, 0.1, 0.34).applyQuaternion(qy).add(F.pos);
      an.lerp(e, kn);
    }
    const lo = this.dn > 0 ? this.low : null,
      li = F.s > 0 ? 0 : 1;
    if (lo) an.lerp(lo.ankle[li], lo.k);
    const L1 = LEN.ul,
      L2 = LEN.ll;
    c.copy(an).sub(P[n]);
    let D = c.length();
    const max = L1 + L2 - 0.004;
    if (D > max) {
      an.copy(P[n]).addScaledVector(c, max / D);
      D = max;
      c.copy(an).sub(P[n]);
    }
    D = Math.max(D, 0.12);
    c.divideScalar(D);
    const x = clamp((L1 * L1 - L2 * L2 + D * D) / (2 * D), -L1, L1),
      y = Math.sqrt(Math.max(0, L1 * L1 - x * x));
    e.set(F.s * (0.02 + cr * 0.2), 0.1 - kn * 1.2, -1).applyQuaternion(qy);
    if (lo) e.normalize().lerp(lo.knee[li], lo.k);
    e.addScaledVector(c, -e.dot(c)).normalize();
    const k = P[n + 1].copy(P[n]).addScaledVector(c, x).addScaledVector(e, y);
    f.crossVectors(c, e).normalize();
    g.copy(X).applyQuaternion(qy);
    if (!lo && f.dot(g) < 0) f.negate();
    a.copy(k).sub(P[n]);
    limbQ(QQ[n], a, f);
    a.copy(an).sub(k);
    limbQ(QQ[n + 1], a, f);
    P[n + 2].copy(an);
    QQ[n + 2].copy(qy).multiply(q.setFromAxisAngle(X, pit - kn * 1.25));
    if (lo) QQ[n + 2].slerp(q2.copy(QQ[n + 1]).multiply(q.setFromAxisAngle(X, -0.95)), lo.k); // toes trail behind
  }
  write() {
    const o = this.skel.boneMatrices;
    for (let n = 0; n < NB; n++) {
      m.compose(this.P[n], this.Q[n], ONE);
      const r = REST[n],
        t = m.elements,
        k = n * 16;
      for (let j = 0; j < 12; j++) o[k + j] = t[j];
      for (let j = 0; j < 3; j++) o[k + 12 + j] = t[12 + j] - t[j] * r[0] - t[4 + j] * r[1] - t[8 + j] * r[2];
      o[k + 15] = 1;
    }
    this.skel.dirty = true;
  }
}
const ONE = new V(1, 1, 1);

// ---------------------------------------------------------------- ragdoll: 14 verlet points on the joints
const PT = { pel: 0, hR: 1, hL: 2, kR: 3, kL: 4, fR: 5, fL: 6, sR: 7, sL: 8, eR: 9, eL: 10, wR: 11, wL: 12, head: 13 },
  RAD = [0.13, 0.1, 0.1, 0.07, 0.07, 0.06, 0.06, 0.1, 0.1, 0.055, 0.055, 0.05, 0.05, 0.115];
const BONEPT = [
  [0, 0],
  [1, 11],
  [2, 14],
  [3, 12],
  [4, 15],
  [5, 13],
  [6, 16],
  [7, 5],
  [8, 8],
  [9, 6],
  [10, 9],
  [11, 7],
  [12, 10],
];
const LINK = [
  [1, 2],
  [1, 7],
  [2, 8],
  [1, 8],
  [2, 7],
  [7, 8],
  [0, 1],
  [0, 2],
  [0, 7],
  [0, 8],
  [1, 3],
  [3, 5],
  [2, 4],
  [4, 6],
  [7, 9],
  [9, 11],
  [8, 10],
  [10, 12],
  [13, 7],
  [13, 8],
  [13, 0],
];
const TONE = [
  [11, 7],
  [12, 8],
  [5, 1],
  [6, 2],
  [11, 12],
  [3, 4],
  [13, 1],
  [13, 2],
  [9, 0],
  [10, 0],
  [5, 6],
  [3, 7],
  [4, 8],
];
const MASS = [1.6, 1.4, 1.4, 0.8, 0.8, 0.55, 0.55, 1.4, 1.4, 0.5, 0.5, 0.4, 0.4, 0.9];
const MIN = [
  [13, 1, 0.5],
  [13, 2, 0.5],
  [3, 4, 0.14],
  [5, 6, 0.12],
  [1, 5, 0.34],
  [2, 6, 0.34],
  [11, 0, 0.2],
  [12, 0, 0.2],
  [3, 7, 0.3],
  [4, 8, 0.3],
  [7, 11, 0.18],
  [8, 12, 0.18],
];
export class Ragdoll {
  constructor(rig, vel, hit) {
    this.rig = rig;
    this.p = RAD.map(() => new V());
    this.o = RAD.map(() => new V());
    this.age = 0;
    this.still = 0;
    this.asleep = false;
    this.acc = 0;
    for (const [i, n] of BONEPT) this.p[i].copy(rig.P[n]);
    this.p[13].set(0, 0.13, -0.01).applyQuaternion(rig.Q[4]).add(rig.P[4]);
    const L = LEN;
    this.len = LINK.map(([i, j]) => this.p[i].distanceTo(this.p[j]));
    const set = (i, j, v) => {
      const k = LINK.findIndex(l => l[0] === i && l[1] === j);
      this.len[k] = v;
    };
    set(1, 3, L.ul);
    set(3, 5, L.ll);
    set(2, 4, L.ul);
    set(4, 6, L.ll);
    set(7, 9, L.ua);
    set(9, 11, L.la);
    set(8, 10, L.ua);
    set(10, 12, L.la);
    this.tone = TONE.map(([i, j]) => this.p[i].distanceTo(this.p[j]));
    this.limp = hit?.head ? 0.16 : hit?.wide ? 0.3 : 0.55;
    this.fwd = new V(0, 0, -1).applyQuaternion(rig.Q[0]);
    this.hin = [new V(1, 0, 0).applyQuaternion(rig.Q[0]), new V(1, 0, 0).applyQuaternion(rig.Q[0])];
    const h0 = 1 / 60;
    for (let i = 0; i < 14; i++) {
      a.copy(vel).multiplyScalar(0.85);
      a.x += (Math.random() - 0.5) * 0.3;
      a.z += (Math.random() - 0.5) * 0.3;
      this.o[i].copy(this.p[i]).addScaledVector(a, -h0);
    }
    if (hit) {
      const k = hit.power;
      for (let i = 0; i < 14; i++) {
        const dd = this.p[i].distanceTo(hit.point),
          f2 = Math.exp(-dd * dd * (hit.wide ? 1.2 : 5)) * k;
        this.o[i].addScaledVector(hit.dir, -f2 * h0);
        if (hit.wide) this.o[i].y -= f2 * h0 * 0.45;
      }
    } // knees give way first
    if (!hit?.low) for (const i of [3, 4]) this.o[i].addScaledVector(this.fwd, -1.6 * h0);
  }
  push(point, dir, power) {
    this.asleep = false;
    this.still = 0;
    for (let i = 0; i < 14; i++) {
      const dd = this.p[i].distanceToSquared(point);
      this.o[i].addScaledVector(dir, (-Math.exp(-dd * 6) * power) / 60);
    }
  }
  wake() {
    this.asleep = false;
    this.still = 0;
  }
  update(dt) {
    if (this.asleep) return false;
    this.acc = Math.min(this.acc + dt, 0.06);
    const hh = 1 / 60;
    while (this.acc >= hh) {
      this.acc -= hh;
      this.stepOnce(hh);
    }
    this.age += dt;
    this.solve();
    if (this.still > 0.5 || this.age > 9) this.asleep = true;
    return true;
  }
  stepOnce(hh) {
    const p = this.p,
      o = this.o,
      W = G.world;
    let mv = 0;
    for (let i = 0; i < 14; i++) {
      a.copy(p[i])
        .sub(o[i])
        .multiplyScalar((i > 2 && i < 7) || (i > 8 && i < 13) ? 0.972 : 0.984);
      a.clampLength(0, 0.22);
      o[i].copy(p[i]);
      p[i].add(a);
      p[i].y -= 13 * hh * hh;
    }
    this.st = (this.st || 0) + hh;
    const tn = Math.max(0, 1 - this.st / this.limp) * 0.3;
    for (let it = 0; it < 7; it++) {
      for (let k = 0; k < LINK.length; k++) {
        const A = p[LINK[k][0]],
          C = p[LINK[k][1]];
        b.copy(C).sub(A);
        const D = b.length() || 1e-4;
        const mi = MASS[LINK[k][0]],
          mj = MASS[LINK[k][1]],
          im = 1 / (mi + mj);
        b.multiplyScalar((D - this.len[k]) / D);
        A.addScaledVector(b, mj * im);
        C.addScaledVector(b, -mi * im);
      }
      if (tn > 0)
        for (let k = 0; k < TONE.length; k++) {
          const A = p[TONE[k][0]],
            C = p[TONE[k][1]];
          b.copy(C).sub(A);
          const D = b.length() || 1e-4;
          b.multiplyScalar(((D - this.tone[k]) / D) * 0.5 * tn);
          A.add(b);
          C.sub(b);
        }
      for (const [i, j, mn] of MIN) {
        b.copy(p[j]).sub(p[i]);
        const D = b.length() || 1e-4;
        if (D < mn) {
          b.multiplyScalar(((D - mn) / D) * 0.5);
          p[i].add(b);
          p[j].sub(b);
        }
      }
      // knees bend forward, elbows bend back (soft hinge limits)
      const F = this.fwd;
      for (const [r, k, ft, s] of [
        [1, 3, 5, 1],
        [2, 4, 6, 1],
        [7, 9, 11, -1],
        [8, 10, 12, -1],
      ]) {
        b.copy(p[r]).add(p[ft]).multiplyScalar(0.5);
        c.copy(p[k]).sub(b);
        const v = c.dot(F) * s;
        if (v < 0) {
          p[k].addScaledVector(F, -v * s * 0.3);
          p[r].addScaledVector(F, v * s * 0.15);
          p[ft].addScaledVector(F, v * s * 0.15);
        }
      }
    }
    for (let i = 0; i < 14; i++) {
      // collide the step segment, then keep the sphere off the surface
      a.copy(p[i]).sub(o[i]);
      const D = a.length();
      if (D > 1e-5) {
        a.divideScalar(D);
        const t = W.raycast(o[i], a, D + RAD[i], NOP);
        if (t) {
          const n = t.normal,
            dn = a.dot(n);
          if (dn < 0) {
            b.copy(t.point).addScaledVector(n, RAD[i]);
            const pen = c.copy(b).sub(p[i]).dot(n);
            if (pen > 0) {
              p[i].addScaledVector(n, pen);
              a.copy(p[i]).sub(o[i]);
              const vn = a.dot(n);
              a.addScaledVector(n, -vn);
              o[i].addScaledVector(a, n.y > 0.5 ? 0.5 : 0.2);
            }
          }
        }
      }
      if ((this.tick = (this.tick | 0) + 1) % 3 === i % 3) {
        const t = W.raycast(p[i], DOWN, RAD[i] + 0.02, NOP);
        if (t && t.dist < RAD[i]) {
          p[i].y += RAD[i] - t.dist;
          a.copy(p[i]).sub(o[i]);
          a.y = 0;
          o[i].addScaledVector(a, 0.5);
        }
      }
      if (p[i].y < -14) {
        p[i].y = -14;
      }
      mv = Math.max(mv, p[i].distanceToSquared(o[i]));
    }
    if (mv < 1.6e-5 * 4) this.still += hh;
    else this.still = Math.max(0, this.still - hh * 0.5);
  }
  solve() {
    const p = this.p,
      R = this.rig,
      P = R.P,
      QQ = R.Q;
    a.copy(p[1]).sub(p[2]).normalize();
    b.copy(p[7]).add(p[8]).multiplyScalar(0.5);
    c.copy(p[1]).add(p[2]).multiplyScalar(0.5);
    d.copy(c).sub(b);
    limbQ(QQ[0], d, a);
    e.copy(p[7]).sub(p[8]).normalize();
    limbQ(QQ[2], d, e);
    QQ[1].slerpQuaternions(QQ[0], QQ[2], 0.5);
    this.fwd.set(0, 0, -1).applyQuaternion(QQ[0]);
    P[0].copy(c).addScaledVector(d, -0.03 / (d.length() || 1));
    R.fk(1);
    R.fk(2);
    f.set(0, 0.19, 0).applyQuaternion(QQ[2]).add(P[2]).lerp(b, 0.5);
    R.fk(3);
    e.set(1, 0, 0).applyQuaternion(QQ[2]);
    a.copy(P[3]).sub(p[13]);
    limbQ(QQ[4], a, e);
    QQ[3].slerpQuaternions(QQ[2], QQ[4], 0.5);
    R.fk(4);
    const L = (u, l, t, r, k, w, base, s) => {
      P[u].copy(p[r]);
      P[l].copy(p[k]);
      P[t].copy(p[w]);
      a.copy(p[k]).sub(p[r]);
      b.copy(p[w]).sub(p[k]);
      g.crossVectors(b, a);
      h.set(1, 0, 0).applyQuaternion(QQ[base]);
      if (g.lengthSq() > 1e-5) {
        g.normalize();
        if (g.dot(h) < 0) g.negate();
        h.lerp(g, 0.6);
      }
      limbQ(QQ[u], a, h);
      limbQ(QQ[l], b, h);
      if (s) QQ[t].copy(QQ[l]).multiply(q.setFromAxisAngle(X, -0.45));
      else QQ[t].copy(QQ[l]).multiply(q.setFromAxisAngle(X, 0.35));
    };
    L(11, 12, 13, 1, 3, 5, 0, 1);
    L(14, 15, 16, 2, 4, 6, 0, 1);
    L(5, 6, 7, 7, 9, 11, 2, 0);
    L(8, 9, 10, 8, 10, 12, 2, 0);
  }
}
const NOP = {},
  DOWN = new V(0, -1, 0);
