// The wounded man on the floor. He stays the way the shot has put him down, and draws his pistol like that:
//   on his back   propped up, the pistol out over his boots, the free hand on the floor behind him or on the wound. He turns on his seat and shuffles a
//                 short way: heels and hand push, he slides after them
//   on his front  up on one elbow. One arm reaches out, takes hold of the floor and pulls, the other knee comes up and pushes, the bad leg drags behind
// He rolls over when he has to look behind him, and from his back to his front when he has some way to go.
// One line runs through both: .ax, where his head points. On his front he faces along it, on his back the other way, so rolling over is also looking round.
// Hands and boots stay on the spot where they took hold of the floor, and he moves only as far as they carry him (.pull, .go: the game takes its speed
// from here). His body always comes round to where he looks. What neck, back and gun arm can do without it is REACH: past that he cannot look
// (src/game/player.js) and cannot shoot (src/tps/gun.js), so nobody ever sees him fire out of his boots.
// Here: root, trunk, legs. The arms go on in crawlArms (src/dw/physics/ragdoll.js), which knows about the gun: .hand.L/.R say where they are.
import { S, qaxis, qmul, qrot, clamp, damp, wrap, smooth } from '../core/pose.js';
import { G } from '../core/ctx.js';
import { bend, setLocal, kneeTo } from '../physics/reflex.js';
import { heading } from './heading.js';
export const REACH = 1.2, // radians either side of where the body faces that he can aim without turning it
  LOOK = 1.9; // his eyes get a little further than the gun, the body comes after them
const FLIP = 1.6, // looking further round than this he rolls over instead of turning all the way
  D = [0.62, 0.34], // metres he gets on one round: on his front, on his back
  SPEED = [0.44, 0.27], // metres a second
  TAU = Math.PI * 2,
  HOLD = 0.56, // share of the round a hand stays on the floor
  ROLL = 0.62, // seconds to roll over
  SIDES = ['L', 'R'],
  t = new Float32Array(20),
  ease = x => smooth(0, 1, x),
  mix = (a, b, k) => a + (b - a) * k;
/** how fast he moves at this point of the round, 1 on average: the left arm does more of it, the right one has a gun in it */
const surge = (ph, back) => {
  const s = Math.sin(TAU * ph) ** 2;
  return mix(0.35 + (ph < 0.5 ? 1.55 : 1.05) * s, ph < 0.5 ? 0.45 + 2.2 * s : 0.45, back); // on his back: one push, then feet and hand go for the next
};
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
    this.wayT = this.stopT = this.fireT = 0;
    this.go = SPEED[this.back];
    this.turning = false;
    this.half = false; // rolling over and going half way round with it, to end up facing the same way: not done before both are
    this.b = (c.seed || 0) * 1.7;
    this.tail = this.ax;
    this.room = 1.2;
    this.roomT = 0;
    this.hand = {};
    this.foot = {};
    for (const s of SIDES) {
      this.hand[s] = { x: 0, y: 0, z: 0, fx: 0, fz: 0, air: 0, on: false, new: true, sore: 0 };
      this.foot[s] = { x: 0, z: 0, new: true };
    }
    l.from(c.pose, 0.5);
    this.update(0);
  }
  /** where he faces, as c.root.yaw: ahead of his head, or over his boots */
  face() {
    return wrap(this.ax + (this.back > 0.5 ? Math.PI : 0));
  }
  /** rolling over, or half way round: no gun, no limits for his eyes */
  get over() {
    return this.half || Math.abs(this.back - this.want) > 0.02;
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
      B = ease(this.back), // 0 front, 1 back
      ax = Math.sin(this.ax),
      az = Math.cos(this.ax),
      s1 = Math.sin(TAU * ph), // + while the left arm pulls
      heave = clamp((this.pull - 0.3) / 1.5, 0, 1) * mv,
      gun = i.ready || i.aiming || i.fire,
      mid = 4 * B * (1 - B); // half way over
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
    this.space(dt, ax, az);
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
      flip = (this.good === 'L' ? 1 : -1) * (1 - B);
    // ---- trunk
    // front: hips on the floor, chest off it; it rolls away from the arm that reaches, sinks when nobody pulls and comes up with the heave
    // back: on his seat, leaning on a hand; further up when he turns or pushes, and back when he aims high
    const sit = B * (0.62 + 0.3 * this.spin + 0.16 * heave - 0.32 * Math.max(0, high) - 0.12 * Math.min(0, high)) + mid * 0.16;
    p.p[0] = r.x;
    p.p[1] = r.y + mix(0.135 + 0.018 * heave + 0.02 * up, 0.115 + 0.03 * heave, B) + 0.05 * mid;
    p.p[2] = r.z;
    qaxis(t, 0, 0, 1, 0, this.ax + (0.1 * s1 * mv - this.yawV * 0.1) * flip);
    qaxis(t, 4, 1, 0, 0, Math.PI / 2 - (0.07 + 0.05 * heave) * (1 - B));
    qmul(t, 8, t, 0, t, 4);
    qaxis(t, 4, 0, 1, 0, Math.PI * B * this.dir - 0.17 * s1 * mv * (1 - B) + 0.12 * up * flip);
    qmul(t, 0, t, 8, t, 4);
    qaxis(t, 4, 1, 0, 0, sit);
    qmul(p.q, 0, t, 0, t, 4);
    const ext = (0.36 + 0.1 * heave + 0.17 * up + 0.32 * Math.max(0, high) * up) * (1 - B),
      flex = B * (0.5 - 0.1 * heave - 0.3 * Math.max(0, high) + 0.1 * this.spin) + mid * 0.3,
      sway = 0.11 * s1 * mv * (1 - B);
    setLocal(p, J.spine, -ext * 0.26 + flex * 0.36, 0, sway * 0.5);
    setLocal(p, J.spine1, -ext * 0.34 + flex * 0.38, sway * 0.5, sway * 0.6);
    setLocal(p, J.chest, -ext * 0.4 + flex * 0.26 - br, sway * 0.8, sway * 0.3);
    // front: the neck does what the back cannot. On his back his chin is on his chest until the trunk is up
    const nod = mix(-0.42 + 0.05 * (1 - heave) * mv - 0.1 * high, 0.24 - 0.12 * this.spin - 0.42 * high, B);
    setLocal(p, J.neck, nod, 0, -sway * 0.5);
    setLocal(p, J.head, nod * 0.95, 0, -sway * 0.7);
    for (const s of SIDES) setLocal(p, J['clav' + s], 0, 0, 0);
    p.fk();
    // back, neck and head share the way to where he looks; the rest is for the arm
    const lk = this.look,
      w = 0.4 + 0.6 * up;
    bend(p, J.spine1, 0, 1, 0, lk * 0.14 * w);
    bend(p, J.chest, 0, 1, 0, lk * 0.18 * w);
    bend(p, J.neck, 0, 1, 0, lk * 0.3);
    bend(p, J.head, 0, 1, 0, lk * 0.28);
    p.fk();
    this.legs(dt, ax, az, B, mid);
    this.arms(dt, ax, az, B, mid);
    p.fk();
    l.publish(dt);
    const W = p.wp,
      F = l.foot;
    for (const s of SIDES) {
      const j = J['foot' + s] * 3;
      F[s][0] = W[j];
      F[s][1] = r.y;
      F[s][2] = W[j + 2];
      l.contact[s] = 0;
    }
    return true;
  }
  /** front or back */
  choose(dt, m) {
    const i = this.c.intent,
      F = this.face(),
      moving = m > 0.05,
      ahead = moving && Math.cos(Math.atan2(this.mx, this.mz) - i.yaw) > 0.5;
    this.fireT = i.fire || i.aiming ? 1.1 : Math.max(0, this.fireT - dt);
    this.wayT = ahead && !this.fireT ? this.wayT + dt : Math.max(0, this.wayT - 3 * dt);
    this.stopT = moving ? 0 : this.stopT + dt;
    if (!this.over) {
      if (Math.abs(wrap(i.yaw - F)) > FLIP) this.want ^= 1;
      else if (this.want && this.wayT > 0.9) {
        this.want = 0;
        this.half = true;
      }
      if (this.over) {
        // the shorter way round: over the shoulder on the side he looks to
        const e = wrap(i.yaw - this.ax - (this.want ? Math.PI : 0));
        this.dir = e > 0 ? 1 : -1;
      }
    }
    this.back = clamp(this.back + Math.sign(this.want - this.back) * (dt / (this.half ? 1.05 : ROLL)), Math.min(this.back, this.want), Math.max(this.back, this.want));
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
    if (this.half && Math.abs(e) < 0.45 && this.back === this.want) this.half = false;
    if (Math.abs(e) > dead) this.turning = true;
    else if (Math.abs(e) < 0.08) this.turning = false;
    const arm = c.body?.vitals?.arm,
      str = arm ? 0.7 + 0.3 * Math.max(arm.L, arm.R) : 1,
      max = this.half ? 3.4 : Math.min(mix(2.2, 3.4, back), 0.8 + Math.abs(e) * mix(1, 1.7, back)) * str,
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
    this.go = this.over ? 0.16 : SPEED[this.want];
    // left in peace he holds the wound
    this.sore = damp(this.sore, back > 0.98 && !moving && Math.abs(this.yawV) < 0.2 && this.stopT > 1 ? 1 : 0, 4, dt);
  }
  /** how much floor there is for his legs */
  space(dt, ax, az) {
    if ((this.roomT -= dt) > 0) return;
    this.roomT = 0.12;
    const r = this.c.root,
      k = G.world?.raycast?.([r.x, r.y + 0.22, r.z], [-ax, 0, -az], 1.1, { ignore: this.c, humans: false });
    this.room = k ? Math.hypot(k.point[0] - r.x, k.point[2] - r.z) - 0.1 : 1.2;
  }
  legs(dt, ax, az, B, mid) {
    const { c, ph } = this,
      p = c.target,
      J = S.J,
      r = c.root,
      mv = this.mov;
    // his legs come after him when he turns
    this.tail += wrap(this.ax - this.tail) * (1 - Math.exp(-mix(5, 9, B) * dt));
    const lag = clamp(wrap(this.tail - this.ax), -0.7, 0.7),
      bx = -Math.sin(this.ax + lag),
      bz = -Math.cos(this.ax + lag);
    // his left and his front, wherever the roll has got to
    qrot(t, 0, p.wq, 0, 1, 0, 0);
    qrot(t, 4, p.wq, 0, 0, 0, 1);
    const lx = t[0],
      ly = t[1],
      lz = t[2],
      nx = t[4],
      ny = t[5],
      nz = t[6];
    for (const s of SIDES) {
      const g = s === 'L' ? 1 : -1,
        F = this.foot[s],
        th = J['thigh' + s] * 3,
        good = s === this.good,
        // on his front the good leg pushes while the right arm, the one with the gun, is the only one on the floor. On his back both do it together
        q = (ph + (good ? 0.5 * (1 - Math.round(B)) : 0)) % 1,
        amp = (good ? 1 : mix(0.3, 0.55, B)) * mv,
        rest = mix(good ? 0.66 - 0.1 * this.up : 0.79, good ? 0.6 : 0.78, B),
        near = Math.min(rest + (mix(0.44, good ? 0.5 : 0.62, B) - rest) * amp - 0.2 * mid, Math.max(0.3, this.room)),
        side = mix(good ? 0.17 + 0.12 * amp + 0.06 * this.up : 0.1, good ? 0.2 : 0.17, B),
        hx = p.wp[th],
        hy = p.wp[th + 1],
        hz = p.wp[th + 2],
        // shuffling he puts his boots down ahead of where he wants to go
        ox = B * mv * this.mx * 0.25,
        oz = B * mv * this.mz * 0.25,
        X = hx + bx * near + lx * g * side + ox,
        Z = hz + bz * near + lz * g * side + oz,
        push = q < 0.5 && mv > 0.15 && amp > 0.1 && !this.over;
      let lift = 0;
      if (F.new) {
        F.x = X;
        F.z = Z;
        F.new = false;
      } else if (!push) {
        const u = mv > 0.15 && !this.over ? clamp((q - 0.5) / 0.5, 0, 1) : 1,
          k = 1 - Math.exp(-(this.over ? 9 : mv > 0.15 ? 3 + 9 * u : 5) * dt);
        F.x += (X - F.x) * k;
        F.z += (Z - F.z) * k;
        lift = Math.sin(Math.PI * u) * mix(0.035, 0.05, B) * amp;
      }
      // never further than the leg is long
      const x = F.x - hx,
        z = F.z - hz,
        d = Math.hypot(x, z) || 1,
        y = hy - r.y - 0.075,
        L = Math.sqrt(Math.max(0.01, ((S.len[J['thigh' + s]] + S.len[J['shin' + s]]) * 0.975) ** 2 - y * y)),
        k = d > L ? L / d : d < 0.28 ? 0.28 / d : 1;
      if (k !== 1) {
        F.x = hx + x * k;
        F.z = hz + z * k;
      }
      const far = Math.min(d * k, L) / L, // 1: stretched out
        out = mix(good ? 1 : 0.45, good ? 0.5 : 0.55, B),
        fr = mix(good ? 0.02 : 0.5, 1, B);
      kneeTo(
        p,
        s,
        F.x,
        r.y + 0.075 + lift + 0.03 * mid,
        F.z,
        lx * g * out + ax * 0.5 * (1 - B) + nx * fr,
        ly * g * out + ny * fr,
        lz * g * out + az * 0.5 * (1 - B) + nz * fr,
      );
      setLocal(p, J['foot' + s], mix(good ? 0.55 - 0.45 * (push ? 1 : 0.4) * amp : 0.75, 0.62 * (1 - far) * 1.6 + 0.12, B), 0, g * mix(0.15, -0.12, B));
    }
    p.fk();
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
    const n = Math.hypot(t[0], t[2]) || 1,
      lx = t[0] / n,
      lz = t[2] / n;
    for (const s of SIDES) {
      const g = s === 'L' ? 1 : -1,
        H = this.hand[s],
        j = J['arm' + s] * 3,
        // front: out ahead of the shoulder. Back: on the floor behind it
        out = mix(mv < 0.15 ? 0.3 - 0.02 * this.up : s === 'L' ? 0.47 : 0.4, 0.06, B),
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
        f1 = clamp(f, mix(0.1, -0.2, B), mix(0.52, 0.28, B)),
        o1 = clamp(o, mix(-0.2, 0.05, B), 0.34);
      if (f1 !== f || o1 !== o) {
        const k = 1 - Math.exp(-14 * dt);
        H.x += (p.wp[j] + ax * f1 + lx * g * o1 - H.x) * k;
        H.z += (p.wp[j + 2] + az * f1 + lz * g * o1 - H.z) * k;
      }
      H.y = r.y + H.air * 0.075;
    }
  }
}
