// What hands do when they are not holding a gun: throw, stick a charge on, nail boards up, plant, defuse, treat, work the tablet. Played on the same
// arms as everything else (dw/weapons/arms.js) for the player and every bot. One-handed jobs leave the gun in the right hand, two-handed ones sling it
// on the back first.
import * as THREE from 'three';
import { G, clamp } from '../core/ctx.js';
import { kit, MODELS } from '../game/boxkit.js';
import { S } from '../dw/core/pose.js';
import { v3, q4, qv, qm, qcm, set3, nl, lp3 } from '../dw/weapons/vq.js';
import { mk, place, CUP, FLAT, PINCH } from '../dw/weapons/anim.js';
import { FIST, HAND, setFingers, RELAX } from '../dw/weapons/hand.js';
import { armIK, fkr } from '../dw/weapons/arms.js';
import { glass } from '../tablet/index.js';
const smooth = x => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const POSE = { flat: FLAT, cup: CUP, pinch: PINCH, fist: FIST, relax: RELAX };
const W = '#6e4527',
  ST = '#6d747c',
  DK = '#25282c',
  OR = '#c4552a';
const TOOLS = {
  hammer: () =>
    kit('w_hammer', [
      [0.024, 0.28, 0.02, 0, 0.05, 0, W],
      [0.028, 0.11, 0.025, 0, -0.04, 0, '#8f3a24'],
      [0.03, 0.034, 0.1, 0, 0.19, 0.012, ST],
    ]),
  det: () =>
    kit('w_det', [
      [0.04, 0.1, 0.028, 0, 0, 0, DK],
      [0.03, 0.02, 0.02, 0, 0.058, 0, OR],
      [0.012, 0.012, 0.006, 0, 0.02, 0.017, '#ff3b22', { emis: 4 }],
    ]),
  tablet: () =>
    kit('w_tab', [
      [0.25, 0.16, 0.016, 0, 0, 0, DK],
      [0.2, 0.125, 0.004, 0, 0, 0.01, '#86b7a8', { emis: 1.2 }],
      [0.02, 0.05, 0.02, -0.11, 0, 0.012, '#3a3e44'],
      [0.02, 0.05, 0.02, 0.11, 0, 0.012, '#3a3e44'],
    ]),
  // the thermal one: a thick frame with grips, and a picture on it
  thermal: op => {
    const m = kit('w_therm', [
      [0.3, 0.206, 0.02, 0, 0, 0, DK],
      [0.278, 0.186, 0.006, 0, 0, 0.0095, '#0b0d10'],
      [0.034, 0.12, 0.03, -0.152, 0, 0.002, '#34393f'],
      [0.034, 0.12, 0.03, 0.152, 0, 0.002, '#34393f'],
      [0.03, 0.03, 0.028, -0.139, 0.092, 0.001, OR],
      [0.03, 0.03, 0.028, 0.139, 0.092, 0.001, OR],
      [0.03, 0.03, 0.028, -0.139, -0.092, 0.001, OR],
      [0.03, 0.03, 0.028, 0.139, -0.092, 0.001, OR],
      [0.06, 0.04, 0.03, 0.05, 0.04, -0.02, '#4a5058'],
      [0.03, 0.026, 0.02, 0.05, 0.04, -0.042, '#15181b'],
    ]);
    m.add(glass(op));
    return m;
  },
  pack: () =>
    kit('w_pack', [
      [0.13, 0.05, 0.09, 0, 0, 0, '#5a6048'],
      [0.05, 0.004, 0.018, 0, 0.026, 0, '#c9c2ae'],
      [0.018, 0.004, 0.05, 0, 0.026, 0, '#c9c2ae'],
    ]),
};
/* keys: [t, palm position (left, up, forward of a standing man, metres), finger direction, palm normal, finger pose]
   free: both hands, the gun goes on the back. tool: what is in the hand (R or L), hands: grip of both on one handle */
const A = {
  throw: {
    tool: 'item',
    in: 'L',
    drop: 0.4,
    L: [
      [0, [0.2, 1.2, 0.3], [-0.6, 0.2, 0.7], [-0.6, 0, -0.4], 'fist'],
      [0.24, [0.34, 1.6, -0.12], [0.1, 0.95, -0.25], [-0.1, 0.25, 0.95], 'cup'],
      [0.4, [0.16, 1.72, 0.44], [-0.1, 0.55, 0.8], [0, -0.75, 0.6], 'flat'],
      [0.62, [-0.02, 1.2, 0.5], [-0.4, -0.5, 0.75], [-0.2, -0.75, -0.5], 'flat'],
      [1, [0.16, 1.15, 0.3], [-0.5, 0.2, 0.8], [-0.5, 0.3, 0], 'relax'],
    ],
  },
  place: {
    tool: 'item',
    in: 'L',
    drop: 0.86,
    L: [
      [0, [0.14, 1.15, 0.24], [-0.5, 0.5, 0.6], [-0.2, 0.2, 0.9], 'cup'],
      [0.3, [0.12, 1.36, 0.46], [-0.1, 0.95, 0.1], [0, 0.05, 1], 'flat'],
      [0.6, [0.1, 1.38, 0.52], [-0.1, 0.95, 0.1], [0, 0.05, 1], 'flat'],
      [0.72, [0.1, 1.36, 0.49], [-0.1, 0.95, 0.1], [0, 0.05, 1], 'flat'],
      [0.86, [0.1, 1.38, 0.53], [-0.1, 0.95, 0.1], [0, 0.05, 1], 'flat'],
      [1, [0.16, 1.15, 0.3], [-0.5, 0.2, 0.8], [-0.5, 0.3, 0], 'relax'],
    ],
  },
  detonate: {
    tool: 'det',
    in: 'L',
    L: [
      [0, [0.18, 1.1, 0.2], [-0.6, 0.3, 0.6], [-0.5, 0.2, -0.4], 'fist'],
      [0.3, [0.13, 1.32, 0.34], [-0.75, 0.55, 0.2], [-0.45, -0.3, -0.8], 'fist'],
      [0.75, [0.13, 1.31, 0.34], [-0.75, 0.55, 0.2], [-0.45, -0.3, -0.8], 'fist'],
      [1, [0.18, 1.12, 0.24], [-0.6, 0.3, 0.6], [-0.5, 0.2, -0.4], 'relax'],
    ],
  },
  heal: {
    tool: 'pack',
    in: 'L',
    loop: 1.1,
    L: [
      [0, [0.02, 1.16, 0.19], [-0.8, 0.25, -0.1], [0, 0.1, -1], 'flat'],
      [0.5, [-0.05, 1.22, 0.18], [-0.8, 0.35, -0.1], [0, 0.1, -1], 'flat'],
      [1, [0.02, 1.16, 0.19], [-0.8, 0.25, -0.1], [0, 0.1, -1], 'flat'],
    ],
  },
  plate: {
    L: [
      [0, [0.14, 1.05, 0.24], [-0.7, 0.4, 0.2], [0, 0, -1], 'cup'],
      [0.4, [0.02, 1.36, 0.24], [-0.6, -0.7, 0], [0, 0, -1], 'flat'],
      [0.8, [0.02, 1.24, 0.2], [-0.6, -0.7, 0], [0, 0, -1], 'flat'],
      [1, [0.02, 1.2, 0.2], [-0.6, -0.7, 0], [0, 0, -1], 'flat'],
    ],
    loop: 1.2,
  },
  resupply: {
    L: [
      [0, [0.12, 0.98, 0.42], [-0.2, -0.3, 0.9], [0, -0.95, -0.2], 'pinch'],
      [0.35, [0.1, 0.86, 0.5], [-0.2, -0.5, 0.8], [0, -0.9, -0.3], 'cup'],
      [0.75, [0.1, 1.06, 0.18], [-0.5, -0.8, 0], [0, 0, -1], 'pinch'],
      [1, [0.12, 0.98, 0.42], [-0.2, -0.3, 0.9], [0, -0.95, -0.2], 'pinch'],
    ],
    loop: 0.9,
  },
  drone: {
    tool: 'tablet',
    in: 'L',
    free: true,
    L: [
      [0, [0.115, 1.26, 0.45], [-0.25, 0.5, 0.75], [-0.75, 0.4, -0.3], 'cup'],
      [1, [0.115, 1.26, 0.45], [-0.25, 0.5, 0.75], [-0.75, 0.4, -0.3], 'cup'],
    ],
    R: [
      [0, [-0.115, 1.26, 0.45], [0.25, 0.5, 0.75], [0.75, 0.4, -0.3], 'cup'],
      [0.5, [-0.113, 1.265, 0.45], [0.25, 0.5, 0.75], [0.75, 0.4, -0.3], 'cup'],
      [1, [-0.115, 1.26, 0.45], [0.25, 0.5, 0.75], [0.75, 0.4, -0.3], 'cup'],
    ],
    loop: 0.6,
    head: [0, 1.1, 0.45],
  },
  scan: {
    tool: 'thermal',
    in: 'L',
    free: true,
    loop: 2.6,
    L: [
      [0, [0.158, 1.28, 0.42], [-0.12, 0.62, 0.7], [-0.86, 0.1, -0.3], 'cup'],
      [0.5, [0.157, 1.284, 0.421], [-0.12, 0.62, 0.7], [-0.86, 0.1, -0.3], 'cup'],
      [1, [0.158, 1.28, 0.42], [-0.12, 0.62, 0.7], [-0.86, 0.1, -0.3], 'cup'],
    ],
    R: [
      [0, [-0.158, 1.28, 0.42], [0.12, 0.62, 0.7], [0.86, 0.1, -0.3], 'cup'],
      [0.45, [-0.157, 1.283, 0.42], [0.12, 0.62, 0.7], [0.86, 0.1, -0.3], 'cup'],
      [1, [-0.158, 1.28, 0.42], [0.12, 0.62, 0.7], [0.86, 0.1, -0.3], 'cup'],
    ],
    head: [0, 1.3, 0.6],
  },
  plant: {
    free: true,
    loop: 1.3,
    L: [
      [0, [0.13, 0.98, 0.5], [-0.35, -0.45, 0.8], [0, -0.9, -0.4], 'pinch'],
      [0.4, [0.1, 0.94, 0.54], [-0.45, -0.45, 0.75], [0, -0.9, -0.4], 'pinch'],
      [1, [0.13, 0.98, 0.5], [-0.35, -0.45, 0.8], [0, -0.9, -0.4], 'pinch'],
    ],
    R: [
      [0, [-0.12, 0.95, 0.52], [0.35, -0.45, 0.8], [0, -0.9, -0.4], 'pinch'],
      [0.25, [-0.09, 0.93, 0.55], [0.4, -0.5, 0.75], [0, -0.9, -0.4], 'pinch'],
      [0.6, [-0.13, 0.97, 0.5], [0.35, -0.45, 0.8], [0, -0.9, -0.4], 'pinch'],
      [1, [-0.12, 0.95, 0.52], [0.35, -0.45, 0.8], [0, -0.9, -0.4], 'pinch'],
    ],
    head: [0, 0.6, 0.7],
    low: 1,
  },
  revive: {
    free: true,
    loop: 0.62,
    L: [
      [0, [0.05, 0.94, 0.5], [-0.35, -0.3, 0.8], [0, -1, 0], 'flat'],
      [0.45, [0.05, 0.86, 0.51], [-0.35, -0.3, 0.8], [0, -1, 0], 'flat'],
      [1, [0.05, 0.94, 0.5], [-0.35, -0.3, 0.8], [0, -1, 0], 'flat'],
    ],
    R: [
      [0, [-0.05, 0.97, 0.5], [0.35, -0.3, 0.8], [0, -1, 0], 'flat'],
      [0.45, [-0.05, 0.89, 0.51], [0.35, -0.3, 0.8], [0, -1, 0], 'flat'],
      [1, [-0.05, 0.97, 0.5], [0.35, -0.3, 0.8], [0, -1, 0], 'flat'],
    ],
    head: [0, 0.6, 0.6],
    low: 1,
  },
  floor: {
    free: true,
    L: [
      [0, [0.2, 1.0, 0.35], [-0.2, -0.2, 0.9], [-0.4, -0.8, 0], 'cup'],
      [0.6, [0.3, 0.82, 0.56], [-0.1, -0.5, 0.8], [-0.3, -0.85, 0], 'cup'],
      [1, [0.34, 0.86, 0.5], [-0.1, -0.4, 0.8], [-0.3, -0.85, 0], 'flat'],
    ],
    R: [
      [0, [-0.2, 1.0, 0.35], [0.2, -0.2, 0.9], [0.4, -0.8, 0], 'cup'],
      [0.6, [-0.3, 0.82, 0.56], [0.1, -0.5, 0.8], [0.3, -0.85, 0], 'cup'],
      [1, [-0.34, 0.86, 0.5], [0.1, -0.4, 0.8], [0.3, -0.85, 0], 'flat'],
    ],
    head: [0, 0.4, 0.9],
    low: 1,
  },
  hammer: {
    free: true,
    loop: 0.42,
    tool: 'hammer',
    in: 'R',
    R: [
      [0, [-0.3, 1.56, 0.22], [0.1, 0.75, 0.5], [0.95, 0, 0], 'fist'],
      [0.35, [-0.31, 1.62, 0.14], [0.1, 0.9, 0.2], [0.95, 0, 0], 'fist'],
      [0.62, [-0.2, 1.42, 0.48], [0.15, 0.25, 0.95], [0.95, 0, 0], 'fist'],
      [0.72, [-0.2, 1.43, 0.46], [0.15, 0.3, 0.95], [0.95, 0, 0], 'fist'],
      [1, [-0.3, 1.56, 0.22], [0.1, 0.75, 0.5], [0.95, 0, 0], 'fist'],
    ],
    L: [
      [0, [0.14, 1.34, 0.5], [-0.15, 0.95, 0.1], [0, 0, 1], 'flat'],
      [1, [0.14, 1.34, 0.5], [-0.15, 0.95, 0.1], [0, 0, 1], 'flat'],
    ],
  },
  // boards off a door or window with bare hands: take hold of one, lean back
  rip: {
    free: true,
    loop: 0.5,
    L: [
      [0, [0.17, 1.38, 0.5], [-0.35, 0.8, 0.35], [-0.1, -0.25, 0.95], 'cup'],
      [0.4, [0.17, 1.4, 0.53], [-0.35, 0.8, 0.35], [-0.1, -0.25, 0.95], 'cup'],
      [0.72, [0.21, 1.27, 0.3], [-0.3, 0.7, 0.55], [-0.1, -0.4, 0.9], 'fist'],
      [1, [0.17, 1.38, 0.5], [-0.35, 0.8, 0.35], [-0.1, -0.25, 0.95], 'cup'],
    ],
    R: [
      [0, [-0.17, 1.3, 0.5], [0.35, 0.8, 0.35], [0.1, -0.25, 0.95], 'cup'],
      [0.4, [-0.17, 1.32, 0.53], [0.35, 0.8, 0.35], [0.1, -0.25, 0.95], 'cup'],
      [0.7, [-0.21, 1.2, 0.3], [0.3, 0.7, 0.55], [0.1, -0.4, 0.9], 'fist'],
      [1, [-0.17, 1.3, 0.5], [0.35, 0.8, 0.35], [0.1, -0.25, 0.95], 'cup'],
    ],
  },
  melee: { gun: true },
};
const poses = new Map();
function key(side, k) {
  let o = poses.get(k);
  if (!o) {
    o = place(mk(Float32Array.from(POSE[k[4]])), side, k[1], k[2], k[3], [0.09, 0.03, 0]);
    poses.set(k, o);
  }
  return o;
}
const cur = mk(new Float32Array(21)),
  wp = v3(),
  wq = q4(),
  t0 = v3(),
  q0 = q4(),
  pole = v3();
function at(side, K, t) {
  let i = 0;
  while (i < K.length - 2 && t > K[i + 1][0]) i++;
  const p = key(side, K[i]),
    n = key(side, K[i + 1]),
    u = smooth((t - K[i][0]) / (K[i + 1][0] - K[i][0] || 1));
  lp3(cur.p, p.p, n.p, u);
  nl(cur.q, p.q, n.q, u);
  for (let j = 0; j < 21; j++) cur.a[j] = p.a[j] + (n.a[j] - p.a[j]) * u;
}
class Act {
  constructor(op, name, dur, o) {
    this.op = op;
    this.name = name;
    this.A = A[name];
    this.dur = Math.max(0.2, dur);
    this.t = 0;
    this.w = 0;
    this.end = false;
    this.loop = !!o.loop || !!o.job;
    this.job = o.job;
    this.ev = (o.ev || []).map(e => [...e]);
    this.wl = 0;
    this.free = !!this.A.free;
    this.id = o.id;
    this.mesh = null;
    const T = this.A.tool;
    if (T && G.scene) {
      const m = T === 'item' ? (MODELS[o.id] ? MODELS[o.id]() : null) : TOOLS[T](op);
      if (m) {
        this.mesh = m;
        m.frustumCulled = false;
        m.visible = false;
        if (T === 'item' && ['breach', 'hard', 'hatchcharge', 'shield', 'wire'].includes(o.id)) m.scale.setScalar(0.28);
        G.scene.add(m);
      }
    }
  }
  get k() {
    const l = this.A.loop;
    return l && this.loop ? (this.t / l) % 1 : clamp(this.t / this.dur, 0, 1);
  }
  /** what he hit stops his arms dead for a moment */
  jam(s) {
    this.stuck = s;
  }
  tick(h, dt) {
    if (this.stuck > 0) dt *= (this.stuck -= dt) > 0 ? 0.04 : 1;
    this.t += dt;
    while (this.ev.length && this.t >= this.ev[0][0] * this.dur) this.ev.shift()[1]();
    if (!this.loop && this.t >= this.dur) this.end = true;
    const ready = !this.free || h.slung;
    this.w = clamp(this.w + (this.end ? -dt / 0.16 : ready ? dt / 0.13 : 0), 0, 1);
    this.wl = this.A.gun ? 0 : Math.max(this.w, this.free ? 0 : this.end ? 0 : 0.6);
    if (this.A.gun) {
      // the gun itself is the club: drawn back over the shoulder, then the stock comes round. The springs of the hold do the rest
      const k = this.k;
      if (k < 0.24) {
        h.v[2] -= 34 * dt;
        h.v[1] += 9 * dt;
        h.w[0] -= 26 * dt;
        h.w[1] -= 22 * dt;
      } else if (!this.hitGun) {
        this.hitGun = true;
        h.v[2] += 9.5;
        h.v[1] += 1.6;
        h.w[1] += 13;
        h.w[0] -= 8;
      }
    }
    return this.end && this.w <= 0;
  }
  /** after the hold has posed the arms. q, C: orientation and place of the chest */
  apply(h, tg, q, C) {
    if (this.w <= 0 || this.A.gun) return;
    const w = smooth(this.w),
      k = this.k,
      c = S.pos.subarray(S.J.chest * 3, S.J.chest * 3 + 3),
      f = [2 * (q[0] * q[2] + q[3] * q[1]), 1 - 2 * (q[0] * q[0] + q[1] * q[1])],
      fl = Math.hypot(f[0], f[1]) || 1,
      yaw = Math.atan2(f[0] / fl, f[1] / fl);
    // hands work in front of the hips, upright, whatever the chest does
    set3(q0, 0, Math.sin(yaw / 2), 0);
    q0[3] = Math.cos(yaw / 2);
    for (const s of ['L', 'R']) {
      const K = this.A[s];
      if (!K) continue;
      at(s, K, k);
      set3(t0, cur.p[0] - c[0], cur.p[1] - c[1], cur.p[2] - c[2]);
      qv(wp, q0, t0);
      for (let i = 0; i < 3; i++) wp[i] += C[i];
      qm(wq, q0, cur.q);
      const sx = s === 'L' ? 1 : -1;
      qv(pole, q0, set3(t0, 0.6 * sx, -0.7, -0.35));
      armIK(tg, s, wp, wq, pole, w);
      setFingers(tg.q, s, cur.a);
      fkr(tg, S.J['thumb1' + s], S.J['pinky3' + s]);
    }
  }
  /** the thing in the hand follows the drawn hand */
  draw(o, vis) {
    const m = this.mesh;
    if (!m) return;
    const s = this.A.in,
      H = HAND[s],
      j = H.h,
      on = vis && this.w > 0.4 && !(this.A.drop && !this.loop && this.k > this.A.drop) && !(this.A.drop && this.end);
    m.visible = on;
    if (!on) return;
    const flat = this.A.tool === 'tablet' || this.A.tool === 'thermal',
      n = flat ? 0.03 : 0.045;
    set3(t0, H.F[0] * 0.095 + H.N[0] * n, H.F[1] * 0.095 + H.N[1] * n, H.F[2] * 0.095 + H.N[2] * n);
    qv(wp, o.wq.subarray(j * 4, j * 4 + 4), t0);
    m.position.set(o.wp[j * 3] + wp[0], o.wp[j * 3 + 1] + wp[1], o.wp[j * 3 + 2] + wp[2]);
    m.quaternion.set(o.wq[j * 4], o.wq[j * 4 + 1], o.wq[j * 4 + 2], o.wq[j * 4 + 3]);
    // handle along the fist: tool y = towards the index finger, tool z = out of the knuckles
    X.fromArray(H.K);
    Y.fromArray(H.F);
    if (flat) {
      // held between both hands, screen to the face
      const r = HAND.R.h;
      m.position.set((o.wp[j * 3] + o.wp[r * 3]) / 2, (o.wp[j * 3 + 1] + o.wp[r * 3 + 1]) / 2 + 0.05, (o.wp[j * 3 + 2] + o.wp[r * 3 + 2]) / 2);
      const hd = S.J.head * 3;
      m.position.y += 0.02;
      X.set(o.wp[hd], o.wp[hd + 1] + 0.1, o.wp[hd + 2])
        .sub(m.position)
        .normalize();
      m.position.addScaledVector(X, 0.03);
      m.lookAt(X.add(m.position));
    } else {
      const Zv = new THREE.Vector3().crossVectors(new THREE.Vector3().crossVectors(X, Y).normalize(), X).normalize();
      M.makeBasis(new THREE.Vector3().crossVectors(X, Zv), X, Zv);
      Q.setFromRotationMatrix(M);
      m.quaternion.multiply(Q);
    }
  }
  dispose() {
    this.mesh?.removeFromParent();
    this.mesh = null;
  }
}
const X = new THREE.Vector3(),
  Y = new THREE.Vector3(),
  M = new THREE.Matrix4(),
  Q = new THREE.Quaternion();
export const acts = {
  /** one of every tool, for the shader warm-up */
  warm: () => Object.values(TOOLS).map(f => f()),
  has: n => !!A[n],
  play(op, name, dur, o = {}) {
    const h = op?.human?.hold;
    if (!h || !A[name]) return null;
    h.over?.dispose();
    const was = h.over;
    h.over = new Act(op, name, dur, o);
    if (was && was.w > 0.5 && !h.over.free) h.over.w = 0.5;
    if (h.rl) h.stopReload();
    return h.over;
  },
  /** let go of whatever it was; soft: ease out */
  stop(op) {
    const h = op?.human?.hold;
    if (h?.over) h.over.end = true;
  },
  busy(op) {
    const h = op?.human?.hold;
    return !!h && (!!(h.over && !h.over.end) || h.slung || h.sl > 0.3);
  },
  now: op => (op?.human?.hold?.over && !op.human.hold.over.end ? op.human.hold.over.name : null),
};
void qcm;
