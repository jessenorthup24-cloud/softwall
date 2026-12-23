// The old stick rig's face for the rest of the game: 17 joints in Softwall's order and rest pose, read from the real body once per drawn frame.
import * as THREE from 'three';
import { S } from '../dw/core/pose.js';
const V = THREE.Vector3,
  Q = THREE.Quaternion;
const NAMES = [
  'hips',
  'spine',
  'chest',
  'neck',
  'head',
  'armR',
  'forearmR',
  'handR',
  'armL',
  'forearmL',
  'handL',
  'thighR',
  'shinR',
  'footR',
  'thighL',
  'shinL',
  'footL',
];
const TAIL = { 5: 'forearmR', 6: 'handR', 7: 'middle1R', 8: 'forearmL', 9: 'handL', 10: 'middle1L' };
let J = null,
  REL = null;
const HALF = new Q(0, 1, 0, 0),
  q = new Q(),
  v = new V(),
  DN = new V(0, -1, 0);
function init() {
  J = NAMES.map(n => S.J[n]);
  // rest of theirs -> rest of ours: turned round to face -Z, arms hanging instead of held out
  REL = NAMES.map((n, i) => {
    if (!TAIL[i]) return HALF.clone();
    const a = J[i] * 3,
      b = S.J[TAIL[i]] * 3;
    v.set(S.pos[b] - S.pos[a], S.pos[b + 1] - S.pos[a + 1], S.pos[b + 2] - S.pos[a + 2]).normalize();
    return new Q().setFromUnitVectors(DN, v).multiply(HALF);
  });
}
export class HumanRig {
  constructor(op) {
    if (!J) init();
    this.op = op;
    this.P = NAMES.map(() => new V());
    this.Q = NAMES.map(() => new Q());
    this.gunPos = new V();
    this.gunQ = new Q();
    this.sock = { r: new V(), l: new V(0, 0, -0.3), sight: 0.1, stock: 0.3, len: 0.6, pistol: false, mag: new V(0, -0.1, -0.08) };
    this.look = { y: 0, p: 0, ty: 0, tp: 0 };
    this.w = { ready: 0 };
    this.land = { x: 0, v: 0 };
    this.fl = {};
    this.dn = 0;
    this.act = null;
    this.magT = 0;
    this.magPos = new V();
    this.magQ = new Q();
  }
  read(pose) {
    const { wp, wq } = pose;
    for (let i = 0; i < 17; i++) {
      const j = J[i];
      this.P[i].set(wp[j * 3], wp[j * 3 + 1], wp[j * 3 + 2]);
      this.Q[i].set(wq[j * 4], wq[j * 4 + 1], wq[j * 4 + 2], wq[j * 4 + 3]).multiply(REL[i]);
    }
    const h = this.op.human?.hold;
    if (h?.gun) {
      const p = h.rp || h.op,
        o = h.rq || h.oq;
      this.gunPos.set(p[0], p[1], p[2]);
      this.gunQ.set(o[0], o[1], o[2], o[3]).multiply(HALF);
      this.sock.pistol = !h.long;
    } else {
      this.gunPos.copy(this.P[7]);
      this.gunQ.copy(this.Q[7]);
    }
  }
  play(kind, dur) {
    this.act = { kind, dur, t: 0 };
    const h = this.op.human?.hold;
    if (kind === 'reload') {
      if (!h?.gun || h.rl) return;
      h.gun.reserve = 999;
      h.gun.ammo = Math.min(h.gun.ammo, 1);
      if (h.reload()) h.rl.dur = Math.max(0.8, dur || h.rl.dur);
    } else G_.act?.(this.op, kind, dur);
  }
  fire(k = 1) {
    G_.kick?.(this.op, k);
  }
  flinch() {}
  place() {}
  write() {}
  update() {}
}
export const G_ = { act: null, kick: null }; // filled by the bridge
void q;
