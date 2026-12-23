// Everything that happens on the floor: get-ups (real takes) and the wounded crawl. Both are placed relative to c.root, so corrections the physics makes to the root carry the clip along.
import { qmul, qrot, qaxis, clamp, damp, wrap, smooth } from '../core/pose.js';
import { sample, norm, map, NJ, NF, HP, CT, AL, AR, JI, lib } from './clips.js';
import { S } from '../core/pose.js';
const acc = new Float32Array(NF),
  t = new Float32Array(32),
  sm = x => smooth(0, 1, x);
/** horizontal direction hips → chest of a pose */
export const heading = p => {
  const w = p.wp,
    c = S.J.chest * 3;
  return Math.atan2(w[c] - w[0], w[c + 2] - w[2]);
};
function put(c, l, yaw, hx, hy, hz) {
  const T = c.target,
    q = T.q,
    r = c.root,
    s = Math.sin(yaw),
    k = Math.cos(yaw);
  T.p[0] = r.x + hx * k + hz * s;
  T.p[1] = r.y + hy;
  T.p[2] = r.z - hx * s + hz * k;
  qaxis(t, 0, 0, 1, 0, yaw);
  qmul(q, 0, t, 0, acc, 0);
  for (let j = 1; j < NJ; j++) {
    const m = map[j] * 4,
      o = j * 4;
    q[m] = acc[o];
    q[m + 1] = acc[o + 1];
    q[m + 2] = acc[o + 2];
    q[m + 3] = acc[o + 3];
  }
}
const feet = (c, l, on) => {
  const w = c.target.wp,
    a = S.J.footL * 3,
    b = S.J.footR * 3;
  const F = l.foot;
  F.L[0] = w[a];
  F.L[1] = c.root.y;
  F.L[2] = w[a + 2];
  F.R[0] = w[b];
  F.R[1] = c.root.y;
  F.R[2] = w[b + 2];
  l.contact.L = on ? acc[CT] : 0;
  l.contact.R = on ? acc[CT + 1] : 0;
};

export class GetUp {
  constructor(c, l, face) {
    this.c = c;
    this.l = l;
    const C = lib.clips,
      v = [c.seed, 0];
    const alt = Math.random() < 0.4;
    this.clip = face === 'up' ? (alt ? C.riseUp2 : C.riseUp) : alt ? C.riseDown2 : C.riseDown;
    this.t = 0;
    this.face = face;
    this.yaw = wrap(heading(c.pose) - this.clip.yaw);
    const d = this.clip.data;
    this.hx = d[HP];
    this.hz = d[HP + 2];
    const e = (this.clip.n - 1) * NF;
    this.ex = d[e + HP];
    this.ez = d[e + HP + 2];
    const r = c.root;
    r.x = c.pose.p[0];
    r.z = c.pose.p[2];
    r.yaw = this.yaw;
    r.vx = r.vz = 0;
    this.px = this.hx;
    this.pz = this.hz;
    this.turn = 0;
    l.from(c.pose, 0.4);
    this.update(0);
  }
  get T() {
    return clamp(this.t / this.clip.T, 0, 1);
  }
  update(dt) {
    const { c, l, clip } = this,
      r = c.root,
      lp = c.body?.limp,
      hurt = lp ? Math.max(lp.L, lp.R) : 0;
    this.t += dt * (c.rise ? clip.T / c.rise : c.isPlayer ? 1.45 : 1.12) * (1 - 0.3 * hurt);
    const u = this.T;
    // the root glides from under the pelvis to the spot he will stand on
    const k = 1 - sm((u - 0.1) / 0.75),
      px = this.hx * k + this.ex * (1 - k),
      pz = this.hz * k + this.ez * (1 - k);
    const s = Math.sin(this.yaw + this.turn),
      q = Math.cos(this.yaw + this.turn),
      dx = px - this.px,
      dz = pz - this.pz;
    r.x += dx * q + dz * s;
    r.z += -dx * s + dz * q;
    this.px = px;
    this.pz = pz;
    // while pushing up he already swings round towards what he wants to face
    const want = clamp(wrap(c.intent.yaw - this.yaw), -0.7, 0.7);
    this.turn += clamp(want - this.turn, -0.5 * dt, 0.5 * dt) * smooth(0.3, 0.5, u);
    const yaw = this.yaw + this.turn;
    r.yaw = wrap(yaw);
    acc.fill(0);
    sample(clip, this.t * clip.fps, 1, acc, false);
    norm(acc);
    put(c, l, yaw, acc[HP] - px, acc[HP + 1], acc[HP + 2] - pz);
    l.publish(dt);
    feet(c, l, true);
    return u < 1;
  }
}
export class Crawl {
  constructor(c, l) {
    this.c = c;
    this.l = l;
    this.v = 0;
    this.n = (c.seed | 0) % 3;
    this.ph = 0.55;
    this.yawV = 0;
    const r = c.root;
    r.x = c.pose.p[0];
    r.z = c.pose.p[2];
    r.yaw = heading(c.pose);
    r.vx = r.vz = 0;
    this.hy = 0;
    this.b = 0;
    l.from(c.pose, 0.5);
    this.update(0);
  }
  update(dt) {
    const { c, l } = this,
      clip = lib.clips.crawl,
      r = c.root,
      i = c.intent,
      m = Math.hypot(i.mx, i.mz),
      a = c.body?.vitals?.arm,
      str = a ? 0.35 + 0.65 * Math.max(a.L, a.R) : 1;
    let e = 0,
      go = 0;
    if (m > 0.1) {
      e = wrap(Math.atan2(i.mx, i.mz) - r.yaw);
      go = Math.min(c.drive ? 0.75 : 0.34, m) * Math.max(0, Math.cos(e)) * str;
    }
    const w = clamp(e * (c.drive ? 3 : 1.2), -0.65 * (c.drive ? 3 : 1), 0.65 * (c.drive ? 3 : 1)) * (m > 0.1 ? 1 : 0);
    this.yawV = damp(this.yawV, w, 5, dt);
    r.yaw = wrap(r.yaw + this.yawV * dt * (0.6 + 0.4 * Math.sin(this.ph * 12.57)));
    this.v = damp(this.v, Math.max(go, Math.abs(this.yawV) * 0.22), 4, dt);
    const D = clip.D[1];
    let rate = this.v / D;
    if (rate < 0.02) rate = 0;
    const surge = 1 + 0.5 * Math.sin(this.ph * 4 * Math.PI + 0.4);
    this.ph += rate * surge * dt;
    if (this.ph >= 1) {
      this.ph -= 1;
      this.n++;
    }
    const adv = go > 0 ? rate * surge * D : 0;
    r.vx = Math.sin(r.yaw) * adv;
    r.vz = Math.cos(r.yaw) * adv;
    if (c.drive) {
      // the game moves him: stay with that point
      const d = c.drive,
        k = 1 - Math.exp(-6 * dt);
      r.x += d.dx + (d.x - r.x - d.dx) * k;
      r.z += d.dz + (d.z - r.z - d.dz) * k;
    } else {
      r.x += r.vx * dt;
      r.z += r.vz * dt;
    }
    l.v = adv;
    l.phase = this.ph;
    this.b += dt * 2.6;
    acc.fill(0);
    sample(clip, ((this.n % clip.K) + this.ph) * lib.sps, 1, acc);
    norm(acc);
    const br = Math.sin(this.b) * 0.018;
    qaxis(t, 4, 1, 0, 0, br);
    qmul(acc, JI.spine1 * 4, acc, JI.spine1 * 4, t, 4);
    let ly = i.look || i.aim;
    if (ly) {
      const y = clamp(wrap(Math.atan2(ly[0] - r.x, ly[2] - r.z) - r.yaw), -0.9, 0.9);
      this.hy = damp(this.hy, y, 5, dt);
      qaxis(t, 4, 0, 1, 0, this.hy * 0.5); // turn neck and head about the world's up axis (the trunk is horizontal)
      for (const j of [JI.neck, JI.head]) {
        let p = 0;
        t[8] = 0;
        t[9] = 0;
        t[10] = 0;
        t[11] = 1;
        for (const a of CH) {
          if (a === j) break;
          qmul(t, 8, t, 8, acc, a * 4);
        }
        t[12] = -t[8];
        t[13] = -t[9];
        t[14] = -t[10];
        t[15] = t[11];
        qmul(t, 16, t, 12, t, 4);
        qmul(t, 16, t, 16, t, 8);
        qmul(acc, j * 4, t, 16, acc, j * 4);
      }
    }
    put(c, l, r.yaw, acc[HP], acc[HP + 1], acc[HP + 2]);
    l.publish(dt);
    feet(c, l, false);
    return true;
  }
}
const CH = [0, 1, 2, 3, 4, 5];
