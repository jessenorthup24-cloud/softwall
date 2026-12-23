// The downed body: targets that the rig blends into its own standing solution, so limbs keep their length on the way down and up.
// Still: on his left side, propped on the left forearm, top knee drawn up, pistol in the right hand. Moving: a low crawl, opposite arm and leg.
import * as THREE from 'three';
import { clamp, lerp, damp, smooth, wrapAngle } from '../core/ctx.js';
const V = THREE.Vector3,
  Q = THREE.Quaternion,
  X = new V(1, 0, 0),
  Y = new V(0, 1, 0),
  TAU = Math.PI * 2;
const F = new V(),
  R = new V(),
  t = new V(),
  q = new Q(),
  q1 = new Q(),
  eul = new THREE.Euler(0, 0, 0, 'YXZ'),
  // left hand flat on the floor, fingers pointing where the arm points
  PALM = new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V(0, -1, 0), new V(0, 0, 1), new V(-1, 0, 0)));
// one limb over a crawl cycle: planted 0..DUTY sliding back at body speed, then lifted forward. Returns 1 = reached out, 0 = pulled in
const DUTY = 0.62,
  sweep = p => (p < DUTY ? 1 - p / DUTY : smooth((p - DUTY) / (1 - DUTY))),
  lift = p => (p < DUTY ? 0 : Math.sin((Math.PI * (p - DUTY)) / (1 - DUTY)));
export class LowPose {
  constructor() {
    this.k = 0;
    this.yaw = null; // which way the body points; the head and pistol can turn away from it
    this.ph = Math.random();
    this.m = 0; // 1 = crawling
    this.a = 0; // 1 = pistol up
    this.t = Math.random() * 9;
    this.probe = 0;
    this.gh = this.gf = 0; // floor under the hips / the chest, relative to pos.y
    this.th = this.tf = 0;
    this.elbow = [new V(), new V()];
    this.knee = [new V(), new V()];
    this.ankle = [new V(), new V()];
    this.back = 1.2; // free floor behind him
    this.gp = new V();
    this.gq = new Q();
    this.hl = new V();
    this.ql = new Q();
  }
  axes() {
    const s = Math.sin(this.yaw),
      c = Math.cos(this.yaw);
    F.set(-s, 0, -c);
    R.set(c, 0, -s);
  }
  at(out, pos, f, r, y) {
    return out.set(pos.x + F.x * f + R.x * r, pos.y + y, pos.z + F.z * f + R.z * r);
  }
  body(rig, dt, i) {
    const P = rig.P,
      QQ = rig.Q,
      sp = rig.vel.length(),
      fresh = this.yaw === null || (i.down && !this.was);
    this.was = i.down;
    this.t += dt;
    const T = this.t;
    if (fresh) {
      this.yaw = i.lie ?? i.yaw;
      this.m = this.a = 0;
      this.turn = false;
      this.probe = 0;
    }
    // heading: along the crawl, otherwise lazily after the aim
    const mov = sp > 0.14 && i.down;
    let d = wrapAngle((mov ? Math.atan2(-rig.vel.x, -rig.vel.z) : i.yaw) - this.yaw),
      dir = 1;
    if (mov && Math.abs(d) > 1.9) {
      d = wrapAngle(d + Math.PI);
      dir = -1;
    }
    if (mov || this.turn || Math.abs(d) > 1.05) {
      this.turn = Math.abs(d) > 0.2;
      this.yaw = wrapAngle(this.yaw + clamp(d * (1 - Math.exp(-5 * dt)), -2.4 * dt, 2.4 * dt));
    }
    this.m = damp(this.m, mov ? 1 : 0, 6, dt);
    this.a = damp(this.a, (i.down && !i.held ? (i.aim ?? 1) : 0) * (mov ? 0 : 1), 9, dt);
    if (mov) this.ph = (this.ph + (dir * sp * dt * DUTY) / 0.34 + 1) % 1;
    this.axes();
    const pos = i.pos,
      m = this.m,
      s = 1 - m,
      ph = this.ph;
    if (i.floor && (this.probe -= dt) <= 0) {
      this.probe = 0.12;
      const f = (k, y) => {
        this.at(t, pos, k, 0, 0);
        y = i.floor(t.x, t.z, pos.y + 0.45) - pos.y;
        return y > -0.5 && y < 0.5 ? y : 0;
      };
      this.th = f(-0.5);
      this.tf = f(0.25);
      this.back = i.back ? i.back(pos, F) : 1.2;
    }
    this.gh = damp(this.gh, this.th, 9, dt);
    this.gf = damp(this.gf, this.tf, 9, dt);
    const slope = Math.atan2(this.gf - this.gh, 0.75),
      breath = Math.sin(T * 2.6) * 0.006,
      tw = clamp(wrapAngle(i.yaw - this.yaw), -1.1, 1.1),
      wag = Math.sin(ph * TAU) * m,
      // blend: the hips fall first, the torso tips after them
      u = rig.dn,
      kh = i.down ? smooth(u * u * 0.35 + u * 0.75) : smooth(u),
      kt = smooth(clamp((u - 0.1) / 0.86, 0, 1));
    this.k = smooth(clamp(u * 1.12, 0, 1));
    this.at(t, pos, -0.37, wag * 0.03, this.gh + lerp(0.125, 0.15, s) + breath * 0.5);
    P[0].lerp(t, kh);
    const lay = (n, pit, yaw, about) =>
      QQ[n].slerp(q.setFromEuler(eul.set(pit + slope, this.yaw + yaw, 0)).multiply(q1.setFromAxisAngle(Y, about)), kt);
    lay(0, -1.46, wag * 0.16, lerp(wag * 0.22, -0.95, s));
    lay(1, lerp(-1.3, -1.24, s), tw * 0.25 * s, lerp(-wag * 0.05, -0.8, s));
    lay(2, lerp(-1.12, -0.98, s) + breath * 3, tw * 0.55 * s - wag * 0.14, lerp(-wag * 0.2, -0.62, s));
    // head: up when he aims or crawls, sinks when he waits
    const up = Math.max(this.a, m * 0.75);
    QQ[4].slerp(
      q.setFromEuler(
        eul.set(
          lerp(-0.62 + Math.sin(T * 1.1) * 0.06, clamp((i.pitch || 0) * 0.9 - 0.06, -0.8, 0.7), up),
          this.yaw + lerp(-0.25 + Math.sin(T * 0.43) * 0.2, tw * 1.1, up) + rig.look.y * 0.5,
          lerp(0.28, 0.08, up) * s,
        ),
      ),
      kt,
    );
    // legs. Lying: bottom leg nearly straight, top knee drawn up. Crawling: knees push out to the side in turn.
    const lim = clamp(this.back - 0.42, 0.3, 0.8),
      gy = this.gh;
    for (let n = 0; n < 2; n++) {
      const sd = n ? -1 : 1,
        p = (ph + (n ? 0.5 : 0)) % 1,
        w = sweep(p), // 1 = knee drawn up
        bk = Math.min(lerp(0.7, 0.44, w), lim),
        lf = lift(p) * 0.035;
      this.at(
        this.ankle[n],
        pos,
        -0.37 - lerp(bk, Math.min(n ? 0.66 : 0.34, lim), s),
        lerp(sd * lerp(0.13, 0.26, w), n ? 0.1 : 0.36, s),
        gy + 0.07 + lf * m,
      );
      this.knee[n]
        .copy(R)
        .multiplyScalar(lerp(sd, n ? 0.75 : 0.62, s))
        .addScaledVector(F, lerp(0.25, n ? 0.45 : 0.8, s));
      this.knee[n].y = lerp(-0.08, n ? -0.25 : 0.12, s);
      this.knee[n].normalize();
    }
    // elbows
    this.elbow[0].copy(R).multiplyScalar(0.85);
    this.elbow[0].y = -0.5;
    this.elbow[1].copy(R).multiplyScalar(-0.8);
    this.elbow[1].y = -0.6;
    this.elbow[0].normalize();
    this.elbow[1].normalize();
  }
  // pistol: on the eye line, resting on the floor, or carried in the pulling hand
  gun(rig, i, eye) {
    const pos = i.pos,
      m = this.m,
      p = (this.ph + 0.5) % 1;
    this.axes();
    this.at(this.gp, pos, lerp(0.4, lerp(0.2, 0.54, sweep(p)), m), lerp(0.2, 0.22, m), this.gf + 0.055 + lift(p) * 0.09 * m);
    this.gq.setFromEuler(eul.set(lerp(0, -0.12, m), this.yaw + lerp(0.35, 0.1, m), 1.3));
    if (this.a > 0.01) {
      q1.setFromEuler(eul.set(rig.aimPitch, i.yaw, 0.12));
      t.set(0.055, -0.085, -0.4 + rig.rec.x * 0.05)
        .applyQuaternion(q1)
        .add(eye);
      t.y = Math.max(t.y, pos.y + 0.1);
      this.gp.lerp(t, this.a);
      q1.multiply(q.setFromAxisAngle(X, rig.rec.x * 0.16));
      this.gq.slerp(q1, this.a);
    }
    rig.gunPos.lerp(this.gp, this.k);
    rig.gunQ.slerp(this.gq, this.k);
  }
  // left hand: props him up, pulls when crawling. During a reload it is free to work the magazine.
  hand(rig, hl, ql) {
    const m = this.m,
      w = this.k * (1 - rig.w.reload),
      p = this.ph;
    if (w < 0.01) return;
    this.axes();
    this.at(this.hl, rig.root, lerp(0.36, lerp(0.2, 0.55, sweep(p)), m), lerp(-0.08, -0.22, m), this.gf + 0.03 + lift(p) * 0.1 * m);
    this.ql.setFromAxisAngle(Y, this.yaw + lerp(-0.5, -0.12, m)).multiply(PALM);
    hl.lerp(this.hl, w);
    ql.slerp(this.ql, w);
  }
}
