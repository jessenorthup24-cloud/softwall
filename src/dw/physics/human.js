// The physical human: 18 rigid bodies, 17 muscle-driven joints. Pure mechanism – what the muscles should DO lives in ragdoll.js / reflex.js.
// Body frame = skeleton joint origin, rest orientation identity, so body rotation == Pose.wq of the driving joint.
import { S, qmul, qrot, qarc, qaxis } from '../core/pose.js';
import { LAYER } from './world.js';
// ── anatomy ─────────────────────────────────────────────────────────────────
//  name, parent, origin joint, rotation joint, mass kg (person 80 + gear), region
const BODY = [
  ['hips', null, 'hips', 'hips', 15, 'pelvis'],
  ['spine', 'hips', 'spine', 'spine1', 10, 'torso'],
  ['chest', 'spine', 'chest', 'chest', 22, 'torso'],
  ['head', 'chest', 'neck', 'head', 6.2, 'head'],
  ...['L', 'R'].flatMap(s => [
    ['clav' + s, 'chest', 'clav' + s, 'clav' + s, 2.2, 'arm'],
    ['arm' + s, 'clav' + s, 'arm' + s, 'arm' + s, 2.6, 'arm'],
    ['forearm' + s, 'arm' + s, 'forearm' + s, 'forearm' + s, 1.7, 'arm'],
    ['hand' + s, 'forearm' + s, 'hand' + s, 'hand' + s, 0.75, 'hand'],
    ['thigh' + s, 'hips', 'thigh' + s, 'thigh' + s, 9.2, 'leg'],
    ['shin' + s, 'thigh' + s, 'shin' + s, 'shin' + s, 4.2, 'leg'],
    ['foot' + s, 'shin' + s, 'foot' + s, 'foot' + s, 1.5, 'foot'],
  ]),
];
export const NB = BODY.length;
export const BI = {};
BODY.forEach((b, i) => (BI[b[0]] = i));
export const BNAME = BODY.map(b => b[0]),
  BPAR = BODY.map(b => (b[1] ? BI[b[1]] : -1)),
  BMASS = BODY.map(b => b[4]),
  MASS = BMASS.reduce((a, b) => a + b, 0);
const deg = Math.PI / 180;
/** muscles. f: tracking frequency Hz, z: damping ratio, T: torque limit Nm, I: carried inertia kg·m² (limb beyond the joint, straight), fr: limp friction Nm.
 *  flex:[min,max] about hinge axis (deg, + = flexion direction), side, twist: half ranges */
export const MUSCLE = {
  spine: { f: 5.5, z: 1, T: 420, I: 5.2, fr: 7, flex: [-22, 40], side: 20, tw: 34 },
  chest: { f: 6, z: 1, T: 340, I: 3.2, fr: 6, flex: [-22, 30], side: 18, tw: 32 },
  head: { f: 6, z: 0.9, T: 55, I: 0.22, fr: 1.6, flex: [-62, 48], side: 35, tw: 65 },
  clav: { f: 7, z: 1, T: 160, I: 0.9, fr: 3, flex: [-32, 32], side: 32, tw: 40 },
  arm: { f: 7.5, z: 0.9, T: 120, I: 0.55, fr: 2.2, flex: [-105, 105], side: 105, tw: 110 },
  forearm: { f: 9, z: 0.9, T: 85, I: 0.13, fr: 1.3, flex: [-52, 100], side: 16, tw: 95 },
  hand: { f: 10, z: 0.9, T: 32, I: 0.03, fr: 0.5, flex: [-80, 80], side: 45, tw: 115 },
  thigh: { f: 8.5, z: 0.9, T: 420, I: 1.75, fr: 5, flex: [-21, 122], side: 55, tw: 50 },
  shin: { f: 9, z: 0.85, T: 330, I: 0.34, fr: 3.4, flex: [-5, 145], side: 10, tw: 12 },
  foot: { f: 10, z: 0.9, T: 210, I: 0.045, fr: 2, flex: [-48, 34], side: 26, tw: 26 },
};
/** a dead man's joints: no tone is left to stop a limb short of where the bone itself stops, so the soft end of every range goes.
 *  half: half the bend range about the joint's centre (deg), side, tw: half ranges. Elbows and knees keep their hinge and lose their wobble;
 *  the neck, the back and the shoulders stop lolling to the far end of what a living man can just reach. Only ever narrows MUSCLE. */
export const LIMP = {
  spine: { half: 26, side: 14, tw: 14 },
  chest: { half: 24, side: 12, tw: 16 },
  head: { half: 38, side: 28, tw: 42 },
  clav: { half: 14, side: 14, tw: 10 },
  arm: { half: 85, side: 80, tw: 60 },
  forearm: { half: 74, side: 4, tw: 70 },
  hand: { half: 60, side: 22, tw: 40 },
  thigh: { half: 62, side: 26, tw: 28 },
  shin: { half: 74, side: 3, tw: 6 },
  foot: { half: 32, side: 16, tw: 10 },
};
const base = n => n.replace(/[LR]$/, '');
const ARMI = BNAME.map(n => /^(clav|arm|forearm|hand)/.test(n));
const X = [1, 0, 0];
const V = (a, b) => [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
  nrm = a => {
    const l = Math.hypot(...a) || 1;
    return a.map(x => x / l);
  },
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const P = n => {
    const j = S.J[n] * 3;
    return [S.pos[j], S.pos[j + 1], S.pos[j + 2]];
  },
  tail = n => {
    const j = S.J[n] * 3;
    return [S.tail[j], S.tail[j + 1], S.tail[j + 2]];
  };
const rot = (q, v) => {
  const o = [0, 0, 0];
  qrot(o, 0, q, 0, ...v);
  return o;
};

/** rest-space joint frames: twist axis (bone), hinge axis, centre rotation of the asymmetric range */
function frame(name) {
  const m = MUSCLE[base(name)],
    b = base(name),
    sd = name.endsWith('R') ? -1 : 1;
  let tw,
    hinge,
    centre = [0, 0, 0, 1];
  const L = s => s + (sd > 0 ? 'L' : 'R');
  if (b === 'spine' || b === 'chest' || b === 'head') {
    tw = [0, 1, 0];
    hinge = X;
  } // + about X bends forward
  else if (b === 'clav') {
    tw = nrm(V(P(name), P(L('arm'))));
    hinge = [0, 1, 0];
  } else if (b === 'arm') {
    tw = nrm(V(P(name), P(L('forearm'))));
    hinge = [0, 1, 0];
    const c = nrm([0.62 * sd, -0.42, 0.66]);
    qarc(centre, 0, ...tw, ...c);
  } else if (b === 'forearm') {
    tw = nrm(V(P(name), P(L('hand'))));
    hinge = nrm(cross(V(P(L('arm')), P(name)), tw));
  } else if (b === 'hand') {
    tw = nrm(V(P(name), tail(name)));
    hinge = [0, 1, 0];
  } else if (b === 'thigh') {
    tw = nrm(V(P(name), P(L('shin'))));
    hinge = [-1, 0, 0];
  } // flexion = knee forward
  else if (b === 'shin') {
    tw = nrm(V(P(name), P(L('foot'))));
    hinge = X;
  } else {
    tw = [0, -1, 0];
    hinge = [-1, 0, 0];
  } // + = dorsiflexion
  const k = dot(hinge, tw);
  hinge = nrm(hinge.map((h, i) => h - k * tw[i]));
  const half = (m.flex[1] - m.flex[0]) / 2,
    mid = (m.flex[1] + m.flex[0]) / 2;
  if (b !== 'arm') qaxis(centre, 0, ...hinge, mid * deg);
  return { tw, hinge, tw1: rot(centre, tw), hinge1: rot(centre, hinge), half: half * deg, side: m.side * deg, twist: m.tw * deg };
}
const TMP = new Float32Array(16);
const local = (n, w) => V(P(BODY[BI[n]][2]), w);
function capsule(J, W, n, a, b, r1, r2) {
  const l = Math.hypot(...V(a, b)),
    d = V(a, b),
    q = [0, 0, 0, 1];
  qarc(q, 0, 0, 1, 0, ...d);
  const c = local(n, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]),
    h = l / 2;
  const s = Math.abs(r1 - r2) < 0.003 ? new J.CapsuleShapeSettings(h, r1) : new J.TaperedCapsuleShapeSettings(h, r2, r1);
  return new J.RotatedTranslatedShapeSettings(W.v3(...c), W.q4(...q), s);
}
function box(J, W, n, c, h, r) {
  return new J.RotatedTranslatedShapeSettings(W.v3(...local(n, c)), W.q4(0, 0, 0, 1), new J.BoxShapeSettings(W.v3(...h, 1), r));
}
const lerp = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
export const SOLE = { heel: -0.075, ball: 0.165, toe: 0.25, w: 0.043 }; // boot outline, metres from the ankle's z, on the ground plane
function shapeFor(J, W, n) {
  const b = base(n),
    s = n.endsWith('R') ? 'R' : 'L',
    sd = s === 'R' ? -1 : 1;
  switch (b) {
    case 'hips':
      return box(J, W, n, [0, 0.985, 0.012], [0.158, 0.1, 0.108], 0.06);
    case 'spine':
      return box(J, W, n, [0, 1.2, 0.018], [0.142, 0.1, 0.1], 0.06);
    case 'chest':
      return box(J, W, n, [0, 1.43, 0.012], [0.165, 0.135, 0.13], 0.06);
    case 'head':
      return capsule(J, W, n, [0, 1.675, 0.035], [0, 1.735, 0.022], 0.092, 0.108);
    case 'clav':
      return capsule(J, W, n, lerp(P(n), P('arm' + s), 0.5), lerp(P(n), P('arm' + s), 0.97), 0.058, 0.06);
    case 'arm':
      return capsule(J, W, n, lerp(P(n), P('forearm' + s), 0.12), lerp(P(n), P('forearm' + s), 0.97), 0.054, 0.045);
    case 'forearm':
      return capsule(J, W, n, lerp(P(n), P('hand' + s), 0.06), lerp(P(n), P('hand' + s), 0.9), 0.046, 0.034);
    case 'hand': {
      const d = nrm(V(P(n), tail(n))),
        p = P(n);
      return capsule(
        J,
        W,
        n,
        p.map((x, i) => x + d[i] * 0.035),
        p.map((x, i) => x + d[i] * 0.125),
        0.034,
        0.03,
      );
    }
    case 'thigh':
      return capsule(J, W, n, lerp(P(n), P('shin' + s), 0.1), lerp(P(n), P('shin' + s), 0.96), 0.085, 0.062);
    case 'shin':
      return capsule(J, W, n, lerp(P(n), P('foot' + s), 0.06), lerp(P(n), P('foot' + s), 0.93), 0.06, 0.048);
    default: {
      const h = new J.ConvexHullShapeSettings(),
        a = P(n),
        w = SOLE.w,
        add = (x, y, z) => h.mPoints.push_back(W.v3(x, y - a[1], z));
      for (const k of [-1, 1]) {
        add(k * w * 0.85, 0.004, SOLE.heel);
        add(k * w * 0.85, 0.05, SOLE.heel - 0.012);
        add(k * w * 1.1, 0, SOLE.ball - 0.035);
        add(k * w * 0.95, 0.03, SOLE.toe - 0.03);
        add(k * w * 0.6, 0.045, SOLE.toe);
        add(k * w * 0.6, 0.06, SOLE.toe - 0.02);
        add(k * w * 0.8, 0.115, 0.03);
        add(k * w * 0.8, 0.115, -0.055);
      }
      h.mMaxConvexRadius = 0.006;
      return h;
    }
  }
}
let filter = null;
function groupFilter(J) {
  if (filter) return filter;
  const f = (filter = new J.GroupFilterTable(NB + 1));
  f.AddRef?.();
  const off = (a, b) => f.DisableCollision(BI[a] ?? NB, BI[b] ?? NB);
  for (let i = 0; i < NB; i++) {
    f.DisableCollision(i, NB);
    if (BPAR[i] >= 0) {
      f.DisableCollision(i, BPAR[i]);
      const g = BPAR[BPAR[i]];
      if (g >= 0 && !/^(hand|foot)/.test(BNAME[i])) f.DisableCollision(i, g);
    }
  }
  for (const s of ['L', 'R']) {
    off('arm' + s, 'chest');
    off('arm' + s, 'head');
    off('clav' + s, 'head');
    off('clav' + s, 'spine');
    off('thigh' + s, 'spine');
    off('arm' + s, 'spine');
  }
  off('clavL', 'clavR');
  off('thighL', 'thighR');
  off('clavL', 'armR');
  off('clavR', 'armL');
  off('footL', 'footR');
  off('shinL', 'footR');
  off('shinR', 'footL'); // healthy gait brushes ankles
  return f;
}
const helmetAt = (x, y, z) => (y > 0.155 || (y > 0.1 && z < 0.0) ? 'helmet' : 'flesh'),
  plateAt = (x, y, z, n) => (Math.abs(n[2]) > 0.6 && Math.abs(x) < 0.14 && y > -0.03 && y < 0.2 ? 'plate' : 'flesh');

export class Human {
  constructor(W, c) {
    this.W = W;
    this.c = c;
    const J = W.Jolt;
    this.group = { filter: groupFilter(J), id: W.groupId++ };
    this.recs = {};
    this.R = [];
    this.jt = [];
    this.org = new Int16Array(NB);
    this.rj = new Int16Array(NB);
    this.x = new Float32Array(NB * 3);
    this.q = new Float32Array(NB * 4);
    this.v = new Float32Array(NB * 3);
    this.w = new Float32Array(NB * 3);
    this.o = new Float32Array(NB * 3); // com pos, quat, vel, ang vel, body origin
    this.com = [0, 1, 0];
    this.vel = [0, 0, 0];
    this.m = new Float32Array(NB).fill(1);
    this.damp = new Float32Array(NB).fill(1);
    this.armDamp = 1; /* arms holding something out in front need far more damping than empty ones */ // muscle tone per joint (index = child body); damping multiplier
    this.rel = new Float32Array(NB * 4);
    this.prel = new Float32Array(NB * 4);
    this.base = [];
    this.fresh = true;
    this.pron = [0, 0];
    this.wri = [0, 0];
    this.fax = ['L', 'R'].map(s => nrm(V(P('forearm' + s), P('hand' + s))));
    this.dead = false;
    BODY.forEach(([n, par, oj, rj, mass, region], i) => {
      this.org[i] = S.J[oj];
      this.rj[i] = S.J[rj];
      const p = P(oj),
        foot = n.startsWith('foot');
      const rec = W.makeBody(shapeFor(J, W, n), {
        pos: [p[0] + c.root.x, p[1], p[2] + c.root.z],
        mass,
        friction: foot ? 1.3 : n.startsWith('hand') ? 1.0 : 0.7,
        inertia: /hand/.test(n) ? 3 : /foot|forearm|clav/.test(n) ? 1.8 : 1.15,
        linDamp: 0.03,
        angDamp: 0.25,
        maxVel: 15,
        layer: LAYER.HUMAN,
        group: { filter: this.group.filter, id: this.group.id, sub: i },
        rec: {
          char: c,
          joint: rj === 'spine1' ? 'spine1' : rj,
          bname: n,
          bi: i,
          region,
          side: /[LR]$/.test(n) ? n.slice(-1) : null,
          surface: 'flesh',
          surfaceAt: n === 'head' ? helmetAt : n === 'chest' ? plateAt : null,
        },
      });
      this.recs[n] = rec;
      this.R.push(rec);
      this.prel[i * 4 + 3] = this.rel[i * 4 + 3] = 1;
    });
    BODY.forEach(([n, par], i) => {
      if (!par) {
        this.jt.push(null);
        this.base.push(null);
        return;
      }
      const f = frame(n),
        s = new J.SwingTwistConstraintSettings(),
        a = this.recs[par],
        b = this.R[i],
        pv = P(BODY[i][2]),
        pa = P(BODY[BI[par]][2]);
      s.mSpace = J.EConstraintSpace_LocalToBodyCOM;
      s.mPosition1 = W.v3(pv[0] - pa[0] - a.com[0], pv[1] - pa[1] - a.com[1], pv[2] - pa[2] - a.com[2]);
      s.mPosition2 = W.v3(-b.com[0], -b.com[1], -b.com[2], 1);
      s.mTwistAxis1 = W.v3(...f.tw1);
      s.mPlaneAxis1 = W.v3(...f.hinge1);
      s.mTwistAxis2 = W.v3(...f.tw);
      s.mPlaneAxis2 = W.v3(...f.hinge);
      s.mSwingType = J.ESwingType_Pyramid;
      s.mNormalHalfConeAngle = f.half;
      s.mPlaneHalfConeAngle = f.side;
      s.mTwistMinAngle = -f.twist;
      s.mTwistMaxAngle = f.twist;
      const c0 = s.Create(a.body, b.body),
        k = J.castObject(c0, J.SwingTwistConstraint);
      k.AddRef();
      J.destroy(s);
      W.sys.AddConstraint(k);
      const m = MUSCLE[base(n)],
        K = m.I * (2 * Math.PI * m.f) ** 2;
      for (const mt of [k.GetSwingMotorSettings(), k.GetTwistMotorSettings()]) mt.mSpringSettings.mMode = J.ESpringMode_StiffnessAndDamping;
      k.SetSwingMotorState(J.EMotorState_Position);
      k.SetTwistMotorState(J.EMotorState_Position);
      this.jt.push({
        c: k,
        ptr: J.getPointer(k),
        sw: J.getPointer(k.GetSwingMotorSettings()) >> 2,
        tw: J.getPointer(k.GetTwistMotorSettings()) >> 2,
        off: false,
      });
      this.base.push({ K, C: 2 * m.z * Math.sqrt(K * m.I), T: m.T, fr: m.fr, lead: (2 * m.z) / (2 * Math.PI * m.f) });
    });
    this.setBS = J._emscripten_bind_SwingTwistConstraint_SetTargetOrientationBS_1;
    this.setP = J._emscripten_bind_SixDOFConstraint_SetTargetPositionCS_1;
    this.setQ = J._emscripten_bind_SixDOFConstraint_SetTargetOrientationCS_1;
    this.setM = J._emscripten_bind_SixDOFConstraint_SetMotorState_2;
    // bounded guides to the world (solved implicitly by Jolt, so they never jitter): how balance is applied
    this.guides = ['hips', 'chest', 'footL', 'footR'].map(n => this._guide(this.recs[n]));
    for (const r of this.R) r.body.SetAllowSleeping(false);
    this.on = true;
  }
  _guide(rec) {
    const W = this.W,
      J = W.Jolt,
      s = new J.SixDOFConstraintSettings();
    s.mSpace = J.EConstraintSpace_LocalToBodyCOM;
    s.mPosition1 = W.v3(0, 0, 0);
    s.mPosition2 = W.v3(-rec.com[0], -rec.com[1], -rec.com[2], 1);
    s.mAxisX1 = s.mAxisX2 = W.v3(1, 0, 0, 2);
    s.mAxisY1 = s.mAxisY2 = W.v3(0, 1, 0, 3);
    for (let i = 0; i < 6; i++) s.MakeFreeAxis(i);
    const c = J.castObject(s.Create(J.JoltInterface.prototype.sGetFixedToWorldBody(), rec.body), J.SixDOFConstraint);
    c.AddRef();
    J.destroy(s);
    W.sys.AddConstraint(c);
    const m = [];
    for (let i = 0; i < 6; i++) {
      const k = c.GetMotorSettings(i);
      k.mSpringSettings.mMode = J.ESpringMode_StiffnessAndDamping;
      m.push(J.getPointer(k) >> 2);
    }
    return { c, ptr: J.getPointer(c), m, pos: false, rot: false };
  }
  /** pull guide g's body origin to a world point. K N/m, C N·s/m, force limits: horizontal, up, down */
  pull(g, x, y, z, K, C, Fh, Fu, Fd = Fu) {
    const t = this.guides[g],
      H = this.W.Jolt.HEAPF32,
      Q = this.W.vp[0];
    const on = Fh > 1 || Fu > 1;
    if (on !== t.pos) {
      t.pos = on;
      for (let i = 0; i < 3; i++) this.setM(t.ptr, i, on ? 2 : 0);
    }
    if (!on) return;
    H[Q] = x;
    H[Q + 1] = y;
    H[Q + 2] = z;
    H[Q + 3] = z;
    this.setP(t.ptr, Q << 2);
    for (let i = 0; i < 3; i++) {
      const p = t.m[i];
      H[p + 1] = K;
      H[p + 2] = C;
      H[p + 3] = i === 1 ? -Math.max(0.01, Fd) : -Math.max(0.01, Fh);
      H[p + 4] = Math.max(0.01, i === 1 ? Fu : Fh);
    }
  }
  /** turn guide g's body to a world orientation. K Nm/rad, C Nms/rad, T limit */
  turn(g, x, y, z, w, K, C, T) {
    const t = this.guides[g],
      H = this.W.Jolt.HEAPF32,
      Q = this.W.qp,
      on = T > 0.5;
    if (on !== t.rot) {
      t.rot = on;
      for (let i = 3; i < 6; i++) this.setM(t.ptr, i, on ? 2 : 0);
    }
    if (!on) return;
    H[Q] = x;
    H[Q + 1] = y;
    H[Q + 2] = z;
    H[Q + 3] = w;
    this.setQ(t.ptr, Q << 2);
    for (let i = 3; i < 6; i++) {
      const p = t.m[i];
      H[p + 1] = K;
      H[p + 2] = C;
      H[p + 5] = -T;
      H[p + 6] = T;
    }
  }
  /** shoe grip */
  grip(s, f) {
    const i = s === 'L' ? BI.footL : BI.footR;
    if (this.mu?.[i] === f) return;
    (this.mu ||= {})[i] = f;
    this.R[i].body.SetFriction(f);
  }
  slack() {
    this.grip('L', 1);
    this.grip('R', 1);
    for (let g = 0; g < 4; g++) {
      this.pull(g, 0, 0, 0, 1, 1, 0, 0);
      this.turn(g, 0, 0, 0, 1, 1, 1, 0);
    }
  }
  /** uniform acceleration on every body (no strain in the joints), m/s² */
  lift(ax, ay, az) {
    const H = this.W.Jolt.HEAPF32;
    for (let i = 0; i < NB; i++) {
      const M = this.R[i].M,
        m = BMASS[i];
      H[M + 16] += ax * m;
      H[M + 17] += ay * m;
      H[M + 18] += az * m;
    }
  }
  /** in or out of the simulation. Out: nothing collides, nothing is solved, nothing costs */
  active(on) {
    if (this.on === on) return;
    this.on = on;
    const { bi, Jolt: J } = this.W;
    for (const r of this.R) on ? bi.AddBody(r.body.GetID(), J.EActivation_Activate) : bi.RemoveBody(r.body.GetID());
    for (const j of this.jt) j?.c.SetEnabled(on);
    for (const g of this.guides) g.c.SetEnabled(on);
  }
  /** snap everything onto a pose (spawn only) */
  place(pose, vx = 0, vz = 0) {
    const { W } = this,
      J = W.Jolt;
    this.pron[0] = this.pron[1] = this.wri[0] = this.wri[1] = 0;
    for (let i = 0; i < 14; i++) this.goals(pose);
    const fq = new Float32Array(NB * 4);
    for (let i = 0; i < NB; i++) for (let a = 0; a < 4; a++) fq[i * 4 + a] = pose.wq[this.rj[i] * 4 + a];
    for (let n = 0; n < 2; n++) {
      const k = BI[n ? 'forearmR' : 'forearmL'] * 4,
        a = this.fax[n];
      qaxis(TMP, 0, a[0], a[1], a[2], this.pron[n]);
      qmul(TMP, 4, fq, k, TMP, 0);
      for (let c = 0; c < 4; c++) fq[k + c] = TMP[4 + c];
    }
    for (let i = 0; i < NB; i++) {
      const j = this.org[i],
        b = this.R[i].body;
      W.R.Set(pose.wp[j * 3], pose.wp[j * 3 + 1], pose.wp[j * 3 + 2]);
      W.bi.SetPositionAndRotation(b.GetID(), W.R, W.q4(fq[i * 4], fq[i * 4 + 1], fq[i * 4 + 2], fq[i * 4 + 3]), J.EActivation_Activate);
      b.SetLinearVelocity(W.v3(vx, 0, vz));
      b.SetAngularVelocity(W.v3(0, 0, 0));
    }
    this.goals(pose);
    this.prel.set(this.rel);
    this.read();
  }
  /** physics → arrays */
  read() {
    const H = this.W.Jolt.HEAPF32,
      { x, q, v, w, o, R, com, vel } = this;
    let cx = 0,
      cy = 0,
      cz = 0,
      vx = 0,
      vy = 0,
      vz = 0;
    for (let i = 0; i < NB; i++) {
      const r = R[i],
        B = r.B,
        M = r.M,
        a = i * 3,
        b = i * 4,
        m = BMASS[i],
        c = r.com;
      x[a] = H[B];
      x[a + 1] = H[B + 1];
      x[a + 2] = H[B + 2];
      q[b] = H[B + 4];
      q[b + 1] = H[B + 5];
      q[b + 2] = H[B + 6];
      q[b + 3] = H[B + 7];
      v[a] = H[M];
      v[a + 1] = H[M + 1];
      v[a + 2] = H[M + 2];
      w[a] = H[M + 4];
      w[a + 1] = H[M + 5];
      w[a + 2] = H[M + 6];
      qrot(o, a, q, b, c[0], c[1], c[2]);
      o[a] = x[a] - o[a];
      o[a + 1] = x[a + 1] - o[a + 1];
      o[a + 2] = x[a + 2] - o[a + 2];
      cx += x[a] * m;
      cy += x[a + 1] * m;
      cz += x[a + 2] * m;
      vx += v[a] * m;
      vy += v[a + 1] * m;
      vz += v[a + 2] * m;
    }
    com[0] = cx / MASS;
    com[1] = cy / MASS;
    com[2] = cz / MASS;
    vel[0] = vx / MASS;
    vel[1] = vy / MASS;
    vel[2] = vz / MASS;
  }
  /** pose → relative goals per joint */
  goals(pose) {
    const { rel, rj } = this,
      wq = pose.wq;
    for (let i = 1; i < NB; i++) {
      const a = rj[BPAR[i]] * 4,
        b = rj[i] * 4;
      TMP[0] = -wq[a];
      TMP[1] = -wq[a + 1];
      TMP[2] = -wq[a + 2];
      TMP[3] = wq[a + 3];
      qmul(rel, i * 4, TMP, 0, wq, b);
    }
    // the skeleton keeps all pronation in the hand; a real forearm carries half of it → share the twist so the wrist stays inside its limits
    for (let n = 0; n < 2; n++) {
      const f = BI[n ? 'forearmR' : 'forearmL'],
        k = f * 4,
        l = k + 4,
        a = this.fax[n];
      let th = 2 * Math.atan2(rel[l] * a[0] + rel[l + 1] * a[1] + rel[l + 2] * a[2], rel[l + 3]);
      const was = this.pron[n] / 0.5;
      while (th - was > Math.PI) th -= 2 * Math.PI;
      while (th - was < -Math.PI) th += 2 * Math.PI;
      if (th > 3.5) th -= 2 * Math.PI;
      else if (th < -3.5) th += 2 * Math.PI;
      const g = Math.max(-1.6, Math.min(1.6, th * 0.5));
      this.pron[n] += Math.max(-0.2, Math.min(0.2, g - this.pron[n]));
      // the wrist's own share is slewed on the number line too, so it always comes back the way it went and never jumps across the anatomical gap
      const wg = Math.max(-1.9, Math.min(1.9, th - this.pron[n]));
      this.wri[n] += Math.max(-0.3, Math.min(0.3, wg - this.wri[n]));
      qaxis(TMP, 0, a[0], a[1], a[2], this.pron[n]);
      qmul(TMP, 4, rel, k, TMP, 0);
      for (let c = 0; c < 4; c++) rel[k + c] = TMP[4 + c];
      qaxis(TMP, 0, a[0], a[1], a[2], this.wri[n] - th);
      qmul(TMP, 4, TMP, 0, rel, l);
      for (let c = 0; c < 4; c++) rel[l + c] = TMP[4 + c];
    }
  }
  /** push goals + tone into the motors */
  drive(dt) {
    const J = this.W.Jolt,
      H = J.HEAPF32,
      Q = this.W.qp,
      qptr = Q << 2,
      { rel, prel, m, damp } = this;
    const idt = 1 / dt;
    for (let i = 1; i < NB; i++) {
      const j = this.jt[i],
        b = this.base[i],
        k = i * 4;
      if (j.off) continue;
      // lead the goal by the damper's lag so a moving target is tracked without delay
      let ax = -prel[k],
        ay = -prel[k + 1],
        az = -prel[k + 2],
        aw = prel[k + 3],
        bx = rel[k],
        by = rel[k + 1],
        bz = rel[k + 2],
        bw = rel[k + 3];
      let dx = aw * bx + ax * bw + ay * bz - az * by,
        dy = aw * by - ax * bz + ay * bw + az * bx,
        dz = aw * bz + ax * by - ay * bx + az * bw,
        dw = aw * bw - ax * bx - ay * by - az * bz;
      let s = (dw < 0 ? -1 : 1) * b.lead * idt * m[i];
      dx *= s;
      dy *= s;
      dz *= s;
      const l = Math.hypot(dx, dy, dz);
      if (l > 0.35) {
        s = 0.35 / l;
        dx *= s;
        dy *= s;
        dz *= s;
      }
      let ox = bw * dx + bx + by * dz - bz * dy,
        oy = bw * dy - bx * dz + by + bz * dx,
        oz = bw * dz + bx * dy - by * dx + bz,
        ow = bw - bx * dx - by * dy - bz * dz;
      const n = 1 / Math.sqrt(ox * ox + oy * oy + oz * oz + ow * ow);
      H[Q] = ox * n;
      H[Q + 1] = oy * n;
      H[Q + 2] = oz * n;
      H[Q + 3] = ow * n;
      this.setBS(j.ptr, qptr);
      const g = Math.max(0.004, m[i]),
        K = b.K * g,
        C = b.C * Math.max(0.05, Math.sqrt(g)) * damp[i] * (ARMI[i] ? this.armDamp : 1),
        T = b.T * Math.max(0.02, Math.min(1.25, g));
      for (const p of [j.sw, j.tw]) {
        H[p + 1] = K;
        H[p + 2] = C;
        H[p + 5] = -T;
        H[p + 6] = T;
      }
    }
    prel.set(rel);
  }
  addForce(i, x, y, z) {
    const H = this.W.Jolt.HEAPF32,
      M = this.R[i].M;
    H[M + 16] += x;
    H[M + 17] += y;
    H[M + 18] += z;
  }
  addTorque(i, x, y, z) {
    const H = this.W.Jolt.HEAPF32,
      M = this.R[i].M;
    H[M + 19] += x;
    H[M + 20] += y;
    H[M + 21] += z;
  }
  impulseAt(i, x, y, z, px, py, pz) {
    const W = this.W;
    W.R.Set(px, py, pz);
    this.R[i].body.AddImpulse(W.v3(x, y, z), W.R);
    W.bi.ActivateBody(this.R[i].body.GetID());
  }
  addVel(i, x, y, z) {
    const H = this.W.Jolt.HEAPF32,
      M = this.R[i].M;
    H[M] += x;
    H[M + 1] += y;
    H[M + 2] += z;
  }
  addSpin(i, x, y, z) {
    const H = this.W.Jolt.HEAPF32,
      M = this.R[i].M;
    H[M + 4] += x;
    H[M + 5] += y;
    H[M + 6] += z;
  }
  /** cut the strings: motors off, only fleshy friction remains */
  cut(i, fr = 1) {
    const j = this.jt[i],
      J = this.W.Jolt;
    if (!j || j.off) return;
    j.off = true;
    j.c.SetSwingMotorState(J.EMotorState_Off);
    j.c.SetTwistMotorState(J.EMotorState_Off);
    j.c.SetMaxFrictionTorque(this.base[i].fr * fr);
    this.R[i].body.GetMotionProperties().SetAngularDamping(0.3);
  }
  /** dead: the joints close in on LIMP and the solver works the limits harder, so a falling body cannot be wrung past them */
  stiffen() {
    if (this.lim) return;
    this.lim = this.jt.map((j, i) => {
      if (!j) return null;
      j.c.SetNumVelocityStepsOverride(10);
      j.c.SetNumPositionStepsOverride(4);
      const m = MUSCLE[base(BNAME[i])],
        l = LIMP[base(BNAME[i])];
      return {
        cur: [((m.flex[1] - m.flex[0]) / 2) * deg, m.side * deg, m.tw * deg],
        to: [Math.min(l.half, (m.flex[1] - m.flex[0]) / 2) * deg, Math.min(l.side, m.side) * deg, Math.min(l.tw, m.tw) * deg],
      };
    });
    this.limOpen = true;
  }
  /** every tick until they are there: a limit follows the limb in, and past that closes no faster than a slow ligament pull,
   *  so a joint caught bent beyond the new range is eased back into it instead of flung */
  narrow(dt) {
    if (!this.limOpen) return;
    const J = this.W.Jolt,
      H = J.HEAPF32,
      a = [0, 0, 0];
    let open = false;
    for (let i = 1; i < NB; i++) {
      const j = this.jt[i],
        L = this.lim[i];
      if (!j || !L) continue;
      const r = j.c.GetRotationInConstraintSpace(),
        p = J.getPointer(r) >> 2;
      let x = H[p],
        y = H[p + 1],
        z = H[p + 2],
        w = H[p + 3];
      if (w < 0) {
        x = -x;
        y = -y;
        z = -z;
        w = -w;
      }
      // swing-twist about the bone (constraint x): twist, then the swing about the normal (side) and about the hinge (bend)
      const tl = Math.hypot(x, w) || 1,
        tx = x / tl,
        tw = w / tl,
        sy = y * tw - z * tx,
        sz = z * tw + y * tx,
        sw = w * tw + x * tx;
      a[0] = Math.abs(2 * Math.atan2(sz, sw));
      a[1] = Math.abs(2 * Math.atan2(sy, sw));
      a[2] = Math.abs(2 * Math.atan2(tx, tw));
      for (let k = 0; k < 3; k++) {
        const want = Math.max(L.to[k], Math.min(L.cur[k], Math.max(a[k] + 0.03, L.cur[k] - 0.45 * dt)));
        if (want < L.cur[k] - 1e-4) {
          L.cur[k] = want;
          if (want < a[k]) this.W.bi.ActivateBody(this.R[i].body.GetID());
          if (k === 0) j.c.SetNormalHalfConeAngle(want);
          else if (k === 1) j.c.SetPlaneHalfConeAngle(want);
          else {
            j.c.SetTwistMinAngle(-want);
            j.c.SetTwistMaxAngle(want);
          }
        }
        if (L.cur[k] > L.to[k] + 1e-4) open = true;
      }
    }
    this.limOpen = open;
  }
  /** simulated bodies → pose; joints without a body keep the target's locals */
  write(pose, target) {
    const { o } = this,
      P = pose.q,
      q = (this.qw ||= new Float32Array(NB * 4));
    q.set(this.q);
    for (let n = 0; n < 2; n++) {
      const k = BI[n ? 'forearmR' : 'forearmL'] * 4,
        a = this.fax[n];
      qaxis(TMP, 0, a[0], a[1], a[2], -this.pron[n]);
      qmul(TMP, 4, q, k, TMP, 0);
      for (let c = 0; c < 4; c++) q[k + c] = TMP[4 + c];
    }
    P.set(target.q);
    pose.p[0] = o[0];
    pose.p[1] = o[1];
    pose.p[2] = o[2];
    const J = S.J;
    P[0] = q[0];
    P[1] = q[1];
    P[2] = q[2];
    P[3] = q[3];
    for (let i = 1; i < NB; i++) {
      const a = BPAR[i] * 4,
        b = i * 4,
        j = this.rj[i];
      TMP[0] = -q[a];
      TMP[1] = -q[a + 1];
      TMP[2] = -q[a + 2];
      TMP[3] = q[a + 3];
      qmul(TMP, 4, TMP, 0, q, b);
      if (i === 1 || i === 3) {
        // two skeleton joints share this body: keep the goal's split, spread the difference evenly
        const j0 = S.parent[j] * 4,
          j1 = j * 4,
          t = target.q;
        qmul(TMP, 8, t, j0, t, j1);
        TMP[8] = -TMP[8];
        TMP[9] = -TMP[9];
        TMP[10] = -TMP[10];
        qmul(TMP, 12, TMP, 4, TMP, 8);
        const w = TMP[15] < 0 ? -1 : 1;
        let hx = TMP[12] * w,
          hy = TMP[13] * w,
          hz = TMP[14] * w,
          hw = TMP[15] * w + 1;
        const n = 1 / Math.sqrt(hx * hx + hy * hy + hz * hz + hw * hw);
        TMP[12] = hx * n;
        TMP[13] = hy * n;
        TMP[14] = hz * n;
        TMP[15] = hw * n;
        qmul(P, j0, TMP, 12, t, j0);
        TMP[8] = -P[j0];
        TMP[9] = -P[j0 + 1];
        TMP[10] = -P[j0 + 2];
        TMP[11] = P[j0 + 3];
        qmul(P, j1, TMP, 8, TMP, 4);
        continue;
      }
      P[j * 4] = TMP[4];
      P[j * 4 + 1] = TMP[5];
      P[j * 4 + 2] = TMP[6];
      P[j * 4 + 3] = TMP[7];
    }
    pose.fk();
  }
  dispose() {
    const W = this.W;
    this.active(true);
    W.dropAll(this.c);
    for (const g of this.guides) {
      W.sys.RemoveConstraint(g.c);
      g.c.Release();
    }
    for (const j of this.jt)
      if (j) {
        W.sys.RemoveConstraint(j.c);
        j.c.Release();
      }
    for (const r of this.R) W.freeBody(r);
    this.R.length = 0;
  }
}
export { base };
