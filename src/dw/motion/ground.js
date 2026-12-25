// Getting up from the floor (real takes), placed relative to c.root, so corrections the physics makes to the root carry the clip along. The crawl: crawl.js.
import { qmul, qaxis, clamp, wrap, smooth } from '../core/pose.js';
import { sample, norm, map, NJ, NF, HP, CT, AL, AR, lib } from './clips.js';
import { S } from '../core/pose.js';
import { heading } from './heading.js';
export { Crawl } from './crawl.js';
const acc = new Float32Array(NF),
  t = new Float32Array(32),
  sm = x => smooth(0, 1, x);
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
