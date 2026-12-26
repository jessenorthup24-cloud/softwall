// The player's own eyes. His body, his gun and what his hands do stay where they are for everybody else (src/body, src/dw): this draws a second
// pair of the same soldier's arms and the same gun in front of the camera, in a pass of its own (G.vmScene), so nothing in a narrow room cuts into
// them. The hands follow what the real ones do on the gun (reload, bolt, throw, plant); where the gun sits in the picture is decided here.
import * as THREE from 'three';
import { G, clamp, damp, lerp, smooth, spring } from '../core/ctx.js';
import { S, Pose } from '../dw/core/pose.js';
import { v3, q4, qv, qm, set3, cp } from '../dw/weapons/vq.js';
import { ARM, armIK, fkr } from '../dw/weapons/arms.js';
import { setFingers } from '../dw/weapons/hand.js';
import { handQ } from '../dw/physics/reflex.js';
import { makeView } from '../dw/body/index.js';
import { store, HeldGun } from './guns.js';
import { room, tip, TIP } from '../body/room.js';
import { Reticle } from './sight.js';
import { glass } from './glass.js';
import { feelOf } from './feel.js';
import { heft, flow } from '../core/weight.js';
import { EXTRA } from '../arsenal/families/index.js';
import { settings } from '../ui/settings.js';
const V3 = THREE.Vector3,
  Q4 = THREE.Quaternion,
  D = Math.PI / 180,
  Z1 = new V3(0, 0, -1),
  HALF = new Q4(0, 1, 0, 0); // the soldier looks along +z with +x to his left, the camera along -z
const a = new V3(),
  b = new V3(),
  c = new V3(),
  d3 = new V3(),
  qa = new Q4(),
  qb = new Q4(),
  qc = new Q4(),
  eu = new THREE.Euler(0, 0, 0, 'YXZ'),
  ma = new THREE.Matrix4();
const VMFOV = 54;
// where the grip is while he does not aim, by family: x y z, pitch yaw roll (camera space)
const HIP = {
  ar: [0.112, -0.172, -0.33, 0.055, 0.105, -0.085],
  bullpup: [0.104, -0.158, -0.31, 0.05, 0.1, -0.08],
  ak: [0.116, -0.176, -0.335, 0.065, 0.12, -0.11],
  br: [0.116, -0.176, -0.335, 0.055, 0.1, -0.085],
  smg: [0.102, -0.162, -0.325, 0.05, 0.11, -0.08],
  pdw: [0.102, -0.16, -0.32, 0.05, 0.11, -0.08],
  lmg: [0.124, -0.19, -0.335, 0.055, 0.095, -0.08],
  pump: [0.11, -0.164, -0.335, 0.055, 0.11, -0.09],
  breakaction: [0.112, -0.15, -0.335, 0.085, 0.13, -0.12],
  lever: [0.112, -0.156, -0.335, 0.08, 0.125, -0.12],
  sniper: [0.116, -0.176, -0.335, 0.05, 0.095, -0.075],
  amr: [0.13, -0.196, -0.35, 0.055, 0.09, -0.06],
  pistol: [0.07, -0.114, -0.375, 0.03, 0.13, -0.04],
  revolver: [0.072, -0.116, -0.375, 0.03, 0.13, -0.04],
};
for (const id in EXTRA) HIP[id] = EXTRA[id].hip;
// how each class punches: z back, y lift, r pitch, s side roll, f stiffness, d damping
const PUNCH = {
  smg: { z: 0.72, y: 0.7, r: 0.72, s: 1.25, f: 1.35, d: 1.15 },
  rifle: { z: 1, y: 1, r: 1, s: 1, f: 1, d: 1 },
  dmr: { z: 1.25, y: 1.35, r: 1.35, s: 0.8, f: 0.82, d: 0.92 },
  lmg: { z: 1.15, y: 0.55, r: 0.62, s: 1.5, f: 1.1, d: 0.9 },
  shotgun: { z: 1.2, y: 1.6, r: 1.5, s: 0.8, f: 0.62, d: 0.85 },
  sniper: { z: 1.35, y: 1.5, r: 1.45, s: 0.7, f: 0.55, d: 0.85 },
  pistol: { z: 0.75, y: 1.1, r: 1.1, s: 0.9, f: 1.15, d: 1 },
};
// a reload brings the gun up and turns the side he works on towards him: x y z, pitch yaw roll on top of HIP
const LOAD = {
  mag: [-0.032, 0.036, 0.022, 0.3, 0.17, -0.46],
  belt: [0.0, 0.0, -0.07, 0.1, 0.14, -0.26],
  pump: [-0.028, 0.035, 0.018, 0.24, 0.14, 0.3],
  lever: [-0.028, 0.035, 0.018, 0.2, 0.14, -0.3],
  revolver: [0.0, 0.0, -0.14, -0.08, 0.2, -0.3],
  break: [-0.03, 0.0, -0.08, -0.05, 0.16, -0.16],
};
/* What the gun does while the hands work on it, on top of LOAD: [time, x, y, z, pitch, yaw, roll]. It gives when the magazine is pulled, is held up to be
   looked into, takes the push of the new one, and turns over for the hand that goes to the bolt */
const WORK = {
  mag: [
    [0, 0, 0, 0, 0, 0, 0],
    [0.14, 0.004, 0.004, 0, 0.03, 0, 0.03],
    [0.2, 0, 0.006, 0, 0.05, 0, -0.03],
    [0.28, 0.004, -0.02, 0.004, -0.09, 0.03, -0.12],
    [0.47, -0.008, -0.012, 0.008, 0.05, 0.06, -0.2],
    [0.66, -0.004, -0.008, 0.002, 0.05, 0.03, -0.12],
    [0.76, 0, 0.016, -0.002, 0.11, 0, -0.03],
    [0.86, 0, 0, 0, 0.02, -0.02, 0.05],
    [1, 0, 0, 0, 0, 0, 0],
  ],
  magc: [
    [0, 0, 0, 0, 0, 0, 0],
    [0.11, 0.004, 0.004, 0, 0.03, 0, 0.03],
    [0.16, 0, 0.006, 0, 0.05, 0, -0.03],
    [0.23, 0.004, -0.02, 0.004, -0.09, 0.03, -0.12],
    [0.4, -0.008, -0.012, 0.008, 0.05, 0.06, -0.2],
    [0.55, -0.004, -0.008, 0.002, 0.05, 0.03, -0.12],
    [0.64, 0, 0.016, -0.002, 0.11, 0, -0.03],
    [0.79, 0.012, -0.012, 0.01, -0.06, -0.06, 0.34],
    [0.87, 0.012, -0.012, 0.028, -0.02, -0.08, 0.38],
    [0.92, 0.006, -0.006, -0.008, -0.05, -0.04, 0.26],
    [1, 0, 0, 0, 0, 0, 0],
  ],
  magr: [
    [0, 0, 0, 0, 0, 0, 0],
    [0.11, 0.004, 0.004, 0, 0.03, 0, 0.03],
    [0.16, 0, 0.006, 0, 0.05, 0, -0.03],
    [0.24, 0.004, -0.02, 0.004, -0.09, 0.03, -0.12],
    [0.45, -0.008, -0.012, 0.008, 0.05, 0.06, -0.2],
    [0.62, -0.004, -0.008, 0.002, 0.05, 0.03, -0.12],
    [0.72, 0, 0.016, -0.002, 0.11, 0, -0.03],
    [0.85, 0, 0.004, 0, 0.05, -0.01, 0.02],
    [0.89, 0, 0.002, 0.002, 0.03, -0.02, 0.05],
    [0.92, 0, -0.004, -0.008, -0.05, -0.01, 0.04],
    [1, 0, 0, 0, 0, 0, 0],
  ],
  belt: [
    [0, 0, 0, 0, 0, 0, 0],
    [0.12, 0, -0.004, 0.004, 0.04, 0, 0.02],
    [0.3, 0.004, -0.014, 0.004, -0.05, 0.02, -0.05],
    [0.5, -0.004, -0.01, 0.006, 0.03, 0.03, -0.08],
    [0.68, 0, 0.01, 0, 0.06, 0, -0.02],
    [0.88, 0, -0.012, 0, -0.05, 0, 0.02],
    [0.95, 0.004, -0.004, 0.02, 0, -0.02, 0.05],
    [1, 0, 0, 0, 0, 0, 0],
  ],
  shell: [
    [0, 0, 0, 0, 0, 0, 0],
    [0.36, 0, -0.007, 0.002, -0.035, 0.01, -0.03],
    [0.78, 0, 0.001, 0, 0.012, 0, 0.012],
    [0.92, 0.001, 0.01, -0.004, 0.055, 0, 0.03],
    [1, 0, 0, 0, 0, 0, 0],
  ],
  rev: [
    [0, 0, 0, 0, 0, 0, 0],
    [0.12, 0, 0.006, 0, 0.06, 0, -0.1],
    [0.27, 0.004, 0.03, 0.01, 0.5, 0.03, -0.12],
    [0.4, 0, 0.004, 0.004, 0.05, 0.04, -0.08],
    [0.72, 0, -0.004, 0, -0.12, 0.02, -0.05],
    [0.88, -0.004, 0.004, 0, 0.03, 0, 0.16],
    [1, 0, 0, 0, 0, 0, 0],
  ],
  brk: [
    [0, 0, 0, 0, 0, 0, 0],
    [0.16, 0, -0.008, 0.004, -0.06, 0.02, -0.03],
    [0.3, 0, 0.012, 0.012, 0.1, 0.03, -0.06],
    [0.6, 0, -0.004, 0, 0, 0.02, -0.05],
    [0.86, 0, 0.02, -0.002, 0.12, 0, 0.02],
    [1, 0, 0, 0, 0, 0, 0],
  ],
};
// he looks his gun over: one side, the other, and back into the shoulder
const OVER = {
  dur: 4.2,
  long: [
    [0, 0, 0, 0, 0, 0, 0],
    [0.07, 0.006, -0.012, 0.006, -0.05, -0.05, 0.05],
    [0.2, -0.05, 0.052, -0.05, 0.3, 0.86, -0.3],
    [0.3, -0.054, 0.06, -0.05, 0.36, 0.95, -0.42],
    [0.4, -0.05, 0.056, -0.052, 0.3, 0.9, -0.34],
    [0.55, -0.1, 0.06, -0.06, 0.3, -0.72, 0.52],
    [0.67, -0.104, 0.068, -0.06, 0.38, -0.84, 0.64],
    [0.78, -0.1, 0.062, -0.06, 0.3, -0.76, 0.54],
    [0.9, 0.004, -0.014, 0.01, -0.08, 0.05, -0.06],
    [1, 0, 0, 0, 0, 0, 0],
  ],
  pistol: [
    [0, 0, 0, 0, 0, 0, 0],
    [0.07, 0.004, -0.01, 0.006, -0.05, -0.05, 0.05],
    [0.2, -0.05, 0.03, 0.09, 0.3, 1.0, -0.2],
    [0.3, -0.05, 0.036, 0.09, 0.4, 1.1, -0.35],
    [0.4, -0.05, 0.032, 0.09, 0.32, 1.04, -0.25],
    [0.55, -0.07, 0.036, 0.08, 0.36, -0.75, 0.6],
    [0.67, -0.072, 0.042, 0.08, 0.44, -0.86, 0.75],
    [0.78, -0.07, 0.038, 0.08, 0.36, -0.78, 0.62],
    [0.9, 0.004, -0.012, 0.01, -0.08, 0.05, -0.06],
    [1, 0, 0, 0, 0, 0, 0],
  ],
};
/* A blow with the gun: it is drawn back over the shoulder, the stock comes round and through, stops dead in what it hits (src/tps/acts.js holds the clock)
   and is pulled home. A pistol comes down from above */
const BLOW = {
  long: [
    [0, 0, 0, 0, 0, 0, 0],
    [0.12, 0.04, -0.01, 0.03, 0.08, -0.14, 0.12],
    [0.25, 0.09, -0.02, 0.07, 0.16, -0.32, 0.24],
    [0.345, 0.05, 0.085, -0.21, 0.16, 1.62, 0.3],
    [0.44, -0.08, 0.075, -0.24, 0.1, 2.0, 0.26],
    [0.62, -0.07, -0.02, -0.06, 0.02, 0.9, 0.12],
    [0.84, 0.004, -0.02, 0.014, -0.08, -0.05, -0.04],
    [1, 0, 0, 0, 0, 0, 0],
  ],
  pistol: [
    [0, 0, 0, 0, 0, 0, 0],
    [0.13, 0.03, 0.05, 0.05, 0.5, -0.1, 0.1],
    [0.25, 0.05, 0.11, 0.09, 1.05, -0.15, 0.2],
    [0.345, -0.07, -0.005, -0.16, -0.32, 0.34, 0.42],
    [0.44, -0.13, -0.07, -0.13, -0.5, 0.5, 0.55],
    [0.62, -0.05, -0.05, 0, -0.1, 0.2, 0.2],
    [0.84, 0.004, -0.012, 0.01, 0.05, -0.03, -0.03],
    [1, 0, 0, 0, 0, 0, 0],
  ],
};
const F0 = [0, 0, 0, 0, 0, 0],
  F1 = [0, 0, 0, 0, 0, 0],
  F2 = [0, 0, 0, 0, 0, 0],
  NIL = [0, 0, 0, 0, 0, 0];
/** a value that is brought somewhere by hand: k stiffness, z how much of it swings (1 = not at all) */
const ease = (s, to, k, z, dt) => spring(s, to, k, 2 * z * Math.sqrt(k), dt);
const KIND = { dot: 1, holo: 2, prism: 3, scope: 4, mil: 5 };
// Where the eye is while the hands do something else, in the frame of a standing man (up, forward): he looks down at work on the floor, and
// the animations of src/tps/acts.js are made for his whole body, so each is brought to where it can be seen
const LOOK = {
  throw: [1.6, 0.02],
  place: [1.52, 0.02],
  detonate: [1.5, -0.04],
  heal: [1.4, -0.2],
  plate: [1.42, -0.2],
  resupply: [1.1, -0.02],
  plant: [1.1, 0.06],
  revive: [1.14, 0.04],
  floor: [1.1, 0.04],
  hammer: [1.55, 0.02],
  rip: [1.5, 0.0],
  drone: [1.44, 0.0],
  scan: [1.325, 0.0],
};
const EYE = [1.63, 0.0]; // up, forward of his eyes over his shoulders
const relief = (s, cls) =>
  s.kind === 'irons'
    ? cls === 'pistol'
      ? 0.4
      : s.long
        ? 0.43
        : s.far || Math.max(s.iron === 'ring' ? 0.16 : 0.24, (s.back || 0) - s.pos.z + 0.05)
    : s.zoom >= 2.2
      ? s.r[0] / 0.205
      : cls === 'pistol'
        ? 0.34
        : s.zoom > 1.6
          ? 0.13
          : 0.185;
const mk = () => ({ x: 0, v: 0 }),
  K = { px: mk(), py: mk(), pz: mk(), rx: mk(), ry: mk(), rz: mk(), lx: mk(), ly: mk(), land: mk(), tilt: mk(), run: mk(), safe: mk(), one: mk(), work: mk(), hop: mk(), low: mk(), back: mk(), out: mk(), look: mk(), tuck: mk(), roll: mk() };
let on = false,
  view = null, // his arms
  who = null, // whose
  held = null, // the gun in them
  hid = '',
  info = null, // how this gun is aimed
  ret = null,
  V = null, // arms in front of the camera
  W = null, // the same in the world
  L = null, // what he sees of himself when he looks down
  sprintE = 0,
  safeE = 0,
  vE = 0,
  oneE = 0,
  workE = 0,
  crouchE = 0,
  breath = 0,
  over = null, // he looks his gun over: how far, 0..1
  seated = false,
  wallE = 0,
  eyeH = [...EYE],
  lastYaw = 0,
  lastPitch = 0,
  wasGround = true,
  lastCr = false,
  lastAds = false,
  fade = 1,
  showing = null;
const cam = new Q4(),
  rp = v3(),
  rq = q4(),
  t0 = v3(),
  t1 = v3(),
  ch = v3(),
  q0 = q4(),
  qw = q4(),
  pole = v3();
const parts = ['jacket', 'gloveL', 'gloveR', 'knuckleL', 'knuckleR'].map(n => '+' + n);
/** which of a body's pixels are drawn: 0 all, 1 only below the shoulders and no arms, 2 only the arms */
const mask = (m, k) => {
  const u = m?.material.userData.u?.uPart;
  if (u) u.value = k;
};
function build(human) {
  view?.dispose();
  view = null;
  who = human;
  if (!human?.view) return;
  const f = { id: 'eyes', seed: human.seed, dress: human.dress && { ...human.dress, sets: parts }, parent: G.vmScene, out: human.out, state: 'up' };
  view = makeView(f);
  const m = view.object,
    u = m.material.uniforms,
    r = human.view.object.material.uniforms;
  for (const k of ['uW', 'uD', 'uG', 'uN']) if (r[k]) u[k] = r[k]; // the same holes and blood on the sleeves
  m.renderOrder = 1;
  view.setLod(0);
  mask(m, 2);
}
function arm(id) {
  const d = store.ready(id);
  if (!d || (hid === id && held && held.stamp === (d.stamp || 0))) return;
  store.mine(d);
  held?.dispose();
  held = new HeldGun(d, true);
  hid = id;
  G.vmScene.add(held.object);
  held.mesh.frustumCulled = false;
  const U = held.U,
    s = U.sight,
    st = U.stats,
    r = relief(s, st.cls),
    q = new Q4().setFromUnitVectors(s.dir, Z1);
  info = {
    s,
    st,
    r,
    q,
    qi: q.clone().invert(),
    p: s.pos.clone().applyQuaternion(q).negate().add(b.set(0, 0, -r)).clone(),
    fov: s.kind === 'irons' ? (st.cls === 'pistol' ? 38 : 34) : s.zoom >= 2.2 ? 36 : st.cls === 'pistol' ? 44 : 40,
    hip: HIP[U.spec.family] || HIP.ar,
    pistol: st.cls === 'pistol',
    fam: U.spec.family,
  };
  U.mat.uniforms.uVm.value = 0.7;
}
/** a shot: back, then up and round, the first one harder. Springs bring it home */
function punch(st, first, ads) {
  const Q = PUNCH[st.cls] || PUNCH.rifle,
    F = feelOf(st),
    k = Math.min(3.4, st.kick) * (first ? 1.28 : 1) * (0.88 + Math.random() * 0.24),
    A = lerp(1, st.zoom >= 2.2 ? 0.42 : 0.62, ads),
    s = Math.random() < 0.5 ? -1 : 1;
  K.pz.v += (0.8 + Math.random() * 0.14) * k * Q.z * F.z * lerp(1, 0.88, ads);
  K.py.v += 0.11 * k * A * Q.y;
  K.rx.v += (st.cls === 'pistol' ? 7.4 : 2.7) * Math.min(k, 2.6) * A * Q.r * F.r;
  K.rz.v += s * (1.4 + Math.random() * 1.5) * Math.min(k, 2) * A * Q.s * F.s;
  K.ry.v += (Math.random() - 0.5) * 1.9 * Math.min(k, 2) * A * Q.s * F.s;
  K.px.v += (Math.random() - 0.5) * 0.07 * k * A * Q.s;
}
const wanted = () => {
  const P = G.player;
  return (
    P.alive && P.view === 'player' && !!P.op?.human?.view && !G.replay?.active && G.match.phase !== 'menu' // whenever src/tps/camera.js looks through them
  );
};
/** his real body and gun: in the picture as a whole (for others' cameras), only what he sees below him, or not at all. The shadow is always whole */
function own(k) {
  const h = G.player.op?.human,
    m = h?.view?.object,
    g = h?.hold?.model?.mesh,
    t = h?.hold?.over?.mesh;
  if (!m) return;
  if (k === 'all') {
    m.layers.enable(0);
    mask(m, 0);
  } else {
    if (k !== 'none') m.layers.enable(0);
    else m.layers.disable(0);
    mask(m, k === 'sat' ? 1.4 : 1);
  }
  if (g) k === 'all' ? g.layers.enable(0) : g.layers.disable(0);
  if (t && t.parent !== (k === 'all' ? G.scene : G.vmScene)) (k === 'all' ? G.scene : G.vmScene).add(t);
}
export const eyes = {
  get on() {
    return on;
  },
  /** how far the gun is still away from where it could be fired: carried on the run, being looked at */
  get away() {
    return on ? Math.max(sprintE, K.look.x) : 0;
  },
  /** the gun has met something that did not give way. x: how hard */
  jar(x) {
    K.pz.v += 1.5 * x;
    K.rx.v -= 5 * x;
    K.rz.v += 6 * x;
    K.py.v += 0.35 * x;
  },
  /** look the gun over. false: leave it */
  look(go = true) {
    if (!go) over = null;
    else if (over == null) over = 0;
    return over != null;
  },
  /** the frame is ready, the camera is where it belongs */
  update(dt) {
    const go = wanted();
    if (go !== on) {
      on = go;
      if (!go) {
        own('all');
        if (G.player.op?.human?.view) G.humans.show(G.player.op);
        G.vmVisible = false;
      }
    }
    if (!on) return;
    const P = G.player,
      op = P.op,
      h = op.human.hold;
    if (who !== op.human) build(op.human);
    if (!view) return;
    if (!V) {
      V = new Pose();
      W = new Pose();
      L = new Pose();
      ret = new Reticle();
      glass.init();
      glass.out = ret.u.uPic;
      ret.mesh.renderOrder = 20;
      G.vmScene.add(ret.mesh);
    }
    if (!h.gun) return void (G.vmVisible = false); // nothing in his hands: between two guns, or he has just lost it
    arm(h.gun.id);
    if (G.sandbox?.on || held.object.userData.shell) G.sandbox.dress(h.gun.id);
    G.vmVisible = true;
    this.gun(dt, P, h);
    this.arms(dt, P, h);
    this.self();
  },
  /** where the gun is in the picture */
  gun(dt, P, h) {
    const ae = G.gun.ads || 0,
      yaw = P.viewYaw,
      pit = P.viewPitch,
      I = info;
    let dy = yaw - lastYaw,
      dp = pit - lastPitch;
    lastYaw = yaw;
    lastPitch = pit;
    if (Math.abs(dy) > 1 || !I) dy = dp = 0;
    if (!I) return;
    const pr = I.pistol ? 1 : 0,
      z = I.st.zoom,
      il = 1 - ae * 0.78,
      Q = PUNCH[I.st.cls] || PUNCH.rifle,
      H = heft(I.st), // a heavy gun trails further behind and takes longer to come to rest
      m = settings.reduceMotion ? 0.35 : 1;
    // ---- what moves it: turning, steps, starting and stopping, landing, the shot
    K.lx.v += clamp(dy, -0.12, 0.12) * (11 + 4 * H);
    K.ly.v += clamp(dp, -0.12, 0.12) * (11 + 4 * H);
    ease(K.lx, 0, 98 / H, 0.62, dt);
    ease(K.ly, 0, 98 / H, 0.66, dt);
    const Lx = clamp(K.lx.x, -0.17, 0.17) * il,
      Ly = clamp(K.ly.x, -0.17, 0.17) * il;
    // his body goes, the gun wants to stay where it was
    ease(K.back, clamp(P.accF || 0, -13, 13) * m, 74 / H, 0.55, dt);
    ease(K.out, clamp(P.accR || 0, -13, 13) * m, 74 / H, 0.55, dt);
    if (P.grounded !== wasGround) {
      wasGround = P.grounded;
      K.land.v += P.grounded ? (-clamp(-(P.vel.y || -3) * 0.14, 0.3, 1.2) - 0.2) * Math.sqrt(H) : 0.3;
      if (P.grounded) K.rz.v += 0.9;
    }
    if (P.tread) {
      // a boot comes down
      K.land.v -= 0.17 * P.tread * m * il;
      P.tread = 0;
    }
    const cr = (P.crouch || 0) > 0.5;
    if (cr !== lastCr) {
      lastCr = cr;
      K.land.v += (cr ? -0.42 : 0.3) * il;
      K.rz.v += (cr ? -0.8 : 0.5) * il;
    }
    const aim = !!G.input.toggles?.ads && G.gun.free;
    if (aim !== lastAds) {
      lastAds = aim;
      K.rz.v += aim ? 0.7 : -0.6;
      seated = seated && aim;
      if (!aim) K.rx.v -= 0.5;
    }
    if (!seated && aim && ae > 0.93) {
      // it comes to rest against his cheek
      seated = true;
      K.pz.v += 0.075 * H;
      K.py.v -= 0.07 * H;
      K.rx.v -= 0.55 * H;
      K.rz.v -= 0.4;
    }
    ease(K.land, 0, 96 / H, 0.5, dt);
    ease(K.tilt, clamp((P.vel.x * Math.cos(yaw) - P.vel.z * Math.sin(yaw)) / 3.5, -1, 1), 58, 0.7, dt);
    spring(K.pz, 0, 420 * Q.f, 30 * Q.d, dt);
    spring(K.py, 0, 260, 26, dt);
    spring(K.px, 0, 260, 24, dt);
    spring(K.rx, 0, (pr ? 250 : 300) * Q.f, (pr ? 22 : 25) * Q.d, dt);
    spring(K.ry, 0, 260, 21, dt);
    spring(K.rz, 0, 210, 15, dt);
    K.pz.x = Math.min(K.pz.x, 0.1);
    const O = h.over && !h.over.end ? h.over : null,
      two = O?.free || h.slung,
      melee = O?.A.gun ? O.k : -1,
      loading = h.rl ? 1 : 0;
    // nothing snaps into place: it is lifted, carried down, brought up, and swings a little when it gets there
    sprintE = ease(K.run, P.sprint && !two ? 1 - 0.65 * loading : 0, P.sprint ? 58 / H : 104 / H, 0.74, dt);
    crouchE = P.crouch || 0;
    safeE = ease(K.safe, P.safe && !O ? 1 : 0, P.safe ? 44 / H : 80 / H, 0.8, dt);
    vE = ease(K.hop, P.vaulting ? 1 : 0, P.vaulting ? 130 : 70 / H, 0.75, dt);
    oneE = ease(K.one, O && !two && melee < 0 ? 1 : 0, 82, 0.8, dt); // the left hand is busy: the gun waits lower
    workE = clamp(ease(K.work, two ? 1 : 0, two ? 150 : 84, 0.88, dt), 0, 1.02);
    if (over != null && (P.sprint || P.safe || P.vaulting || O || two || h.rl || h.sw || h.cyc >= 0 || h.wish || !P.op.alive || P.downed || (over += dt / OVER.dur) >= 1)) over = null;
    const lk = ease(K.look, over != null ? 1 : 0, over != null ? 90 : 120, 0.95, dt),
      ov = lk > 0.002 ? flow(pr ? OVER.pistol : OVER.long, over ?? this.o0 ?? 0, F2) : NIL;
    if (over != null) this.o0 = over;
    ease(K.tuck, clamp(P.leanV || 0, -5, 5), 90, 0.7, dt);
    breath += dt * (1.45 + 2.9 * (P.effort || 0) - 0.35 * crouchE);
    const t = G.time,
      hip = I.hip,
      bt = (P.bobT || 0) - 0.3 * H, // the gun comes a little after the step
      bob = (P.bob || 0) * m,
      pant = 1 + 3.2 * (P.effort || 0),
      sw = I.st.sway * lerp(1, 0.22, ae) * (1 - 0.3 * crouchE),
      br = (Math.sin(breath) + 0.22 * Math.sin(breath * 2 + 0.7)) * 0.0023 * sw * pant,
      bs = (Math.sin(t * 0.83 + 1.1) + 0.5 * Math.sin(t * 1.37)) * 0.0014 * sw,
      sb = Math.sin(bt),
      up2 = 0.5 - 0.5 * Math.cos(2 * bt),
      bx = sb * bob,
      by = (up2 - 1) * bob,
      bq = Math.cos(2 * bt - 0.7) * bob, // the muzzle nods after the grip
      se = sprintE * (1 - ae),
      bw = 1 - 0.4 * se,
      ha = K.back.x * il, // how hard he starts or stops
      hs = K.out.x * il,
      lv = K.tuck.x * il,
      fa = safeE * (1 - ae),
      ln = (P.lean || 0) * (1 - ae * 0.7),
      dn = P.low * P.low * (3 - 2 * P.low),
      // on the floor (src/dw/motion/crawl.js): the pistol goes along with elbow and shoulder, and down while he rolls over
      FL = P.downed ? h.c?.anim?.act : null,
      cw = FL?.hand ? (1 - FL.back) * FL.mov * il : 0,
      cs = cw && Math.sin(FL.ph * 6.2832),
      lo = ease(K.roll, P.downed && P.beyond > 0 ? 1 : 0, 70, 0.8, dt);
    // reload: up into the picture and over to the working hand. The hold says how far
    const ct = h.cant || 0,
      act = h.gun?.act,
      load = h.gun?.family === 'LMG' ? LOAD.belt : LOAD[act] || LOAD.mag,
      cyc = h.cyc >= 0 ? Math.sin(Math.PI * clamp(h.cyc, 0, 1)) : 0,
      wk = h.rl && WORK[h.rl.kind] ? flow(WORK[h.rl.kind], clamp(h.rl.t, 0, 1), F0) : NIL,
      mw = melee < 0 ? NIL : flow(pr ? BLOW.pistol : BLOW.long, clamp(melee, 0, 1), F1);
    // swap: down with one, up with the other
    const s0 = h.sw ? h.sw.t / h.sw.dur : -1,
      sk = s0 < 0 ? 0 : s0 < 0.45 ? smooth(s0 / 0.45) : 1 - smooth((s0 - 0.45) / 0.55);
    const px =
        hip[0] +
        bx * 0.0135 * bw +
        bs -
        Lx * 0.12 -
        K.tilt.x * 0.006 -
        hs * 0.00115 +
        ln * 0.014 -
        lv * 0.0042 +
        se * (pr ? 0.03 + sb * 0.013 : -0.058 + sb * 0.032) +
        vE * 0.02 +
        fa * (pr ? -0.03 : -0.026) +
        ct * load[0] +
        wk[0] +
        oneE * 0.03 +
        mw[0] +
        ov[0] * lk +
        dn * 0.02 +
        cs * 0.022 * cw -
        lo * 0.03,
      py =
        hip[1] +
        by * 0.0125 +
        br -
        Ly * 0.11 +
        K.land.x * 0.075 -
        crouchE * 0.006 -
        Math.abs(ln) * 0.008 +
        ha * 0.0004 +
        se * (pr ? -0.055 + up2 * 0.024 : -0.034 + up2 * 0.03) -
        vE * 0.1 +
        fa * (pr ? -0.05 : -0.044) +
        ct * load[1] +
        wk[1] -
        sk * 0.28 -
        oneE * 0.055 -
        workE * 0.42 +
        mw[1] +
        ov[1] * lk -
        (0.02 + cs * 0.02) * cw -
        lo * 0.13,
      pz =
        hip[2] +
        ha * 0.0016 +
        se * (pr ? 0.055 - sb * 0.03 : 0.05 - sb * 0.022) +
        vE * 0.05 +
        fa * (pr ? 0.075 : 0.04) +
        ct * load[2] +
        wk[2] +
        sk * 0.08 +
        mw[2] +
        ov[2] * lk;
    const rx =
        hip[3] +
        Ly * 0.66 +
        K.land.x * 0.17 +
        br * 2.4 -
        bq * 0.013 +
        ha * 0.0044 +
        se * (pr ? 0.62 + sb * 0.1 : -0.17 - up2 * 0.08) -
        vE * 0.5 +
        fa * (pr ? -0.62 : -0.46) +
        ct * load[3] +
        wk[3] -
        sk * 0.7 -
        oneE * 0.12 -
        workE * 0.6 +
        cyc * 0.05 * (1 - ae) +
        mw[3] +
        ov[3] * lk -
        cs * 0.07 * cw -
        lo * 0.75,
      ry =
        hip[4] +
        Lx * 0.66 +
        bx * 0.02 +
        hs * 0.0022 +
        se * (pr ? -0.05 + sb * 0.05 : 0.8 + sb * 0.12) +
        vE * 0.5 +
        fa * (pr ? 0.42 : 0.5) +
        ct * load[4] +
        wk[4] -
        sk * 0.2 +
        mw[4] +
        ov[4] * lk,
      rz =
        hip[5] +
        Lx * 0.46 -
        K.tilt.x * 0.07 -
        hs * 0.0052 -
        ln * 0.1 +
        lv * 0.017 +
        bx * 0.034 +
        se * (pr ? 0.1 + sb * 0.06 : 0.2 + sb * 0.11) +
        vE * 0.25 +
        fa * (pr ? -0.1 : -0.16) +
        ct * load[5] +
        wk[5] +
        sk * 0.4 +
        cyc * (act === 'bolt' ? -0.1 : 0.05) +
        mw[5] +
        ov[5] * lk +
        dn * 0.12 +
        cs * 0.16 * cw +
        lo * 0.35;
    a.set(px, py, pz);
    qa.setFromEuler(eu.set(rx, ry, rz, 'YXZ'));
    // ---- sights: the line of the eye goes exactly through the middle of the picture, with only a little life on top
    b.copy(I.p);
    b.x += bs * 0.55 + bx * 0.0042 - Lx * 0.014 - hs * 0.0006;
    b.y += br * 0.5 + (by + 0.5 * bob) * 0.0044 - Ly * 0.014 + K.land.x * 0.022;
    b.z += cyc * 0.02 + ha * 0.0012;
    qb.setFromEuler(eu.set(Ly * 0.05 + br * 0.6 + cyc * 0.03, Lx * 0.05 + bs * 0.6, Lx * 0.2 - K.tilt.x * 0.024 - hs * 0.004 + lv * 0.02 + cyc * 0.06, 'YXZ')).multiply(I.q);
    const arc = Math.sin(ae * Math.PI);
    // the stock comes up into the shoulder first, the eye finds the sight last
    a.lerp(b, ae);
    a.y -= arc * 0.011 * H;
    a.z += arc * 0.016;
    qa.slerp(qb, 1 - Math.pow(1 - ae, 1.3));
    qa.multiply(qb.setFromEuler(eu.set(arc * 0.045, 0, -arc * 0.13 * (aim ? 1 : 0.6), 'YXZ')));
    // ---- a wall in front: the same as his body does with the real one, drawn in and then lowered or raised
    wallE = damp(wallE, two || melee >= 0 ? 0 : room.held(h), 24, dt);
    if (wallE > 0.003) {
      const dd = h.dd ?? 1, // 1 down, -1 up
        w = smooth(wallE / 0.55),
        g = (d, k) => ((Math.min(1, Math.abs(tip(wallE, d, P.viewPitch)) / TIP) * (1 + d * dd)) / 2) * k * (1 - se * 0.8),
        f = g(1, 1),
        r = g(-1, 1);
      a.z += (pr ? 0.05 : 0.035) * w + 0.02 * f;
      a.y -= 0.01 * w + (pr ? 0.01 : 0.028) * f + (pr ? 0.03 : 0.085) * r;
      a.x += -0.022 * f + 0.018 * r;
      qa.premultiply(qb.setFromEuler(eu.set((pr ? -0.75 : -0.56) * f + (pr ? 0.95 : 0.8) * r, (pr ? 0.3 : 0.52) * f + 0.16 * r, 0, 'YXZ')));
      qa.multiply(qb.setFromEuler(eu.set(0, 0, -0.16 * f + 0.2 * r, 'YXZ')));
    }
    // ---- the shot turns it about the shoulder side of the grip
    const zk = lerp(1, z >= 2.2 ? 0.55 : 0.8, ae),
      pv = c.set(0, pr ? -0.02 : 0.03, ae > 0.5 ? 0 : pr ? 0.02 : 0.1);
    if (ae > 0) pv.lerp(I.s.pos, ae);
    qb.setFromEuler(eu.set(K.rx.x * 0.115 * zk, K.ry.x * 0.1 * zk, K.rz.x * 0.085 * zk, 'YXZ'));
    a.add(d3.copy(pv).applyQuaternion(qa));
    qa.multiply(qb);
    a.sub(d3.copy(pv).applyQuaternion(qa));
    a.x += K.px.x * zk;
    a.y += K.py.x * lerp(1, 0.35, ae);
    a.z += K.pz.x * lerp(1, 0.74, ae);
    // ---- into the picture
    const C = G.camera,
      A = C.aspect,
      tall = A < 1 ? Math.min(1.75, 0.92 / A) : 1,
      vf = lerp(VMFOV, I.fov, ae);
    G.vmCamera.fov = (2 * Math.atan(Math.tan((vf * D) / 2) * tall)) / D;
    G.vmCamera.updateProjectionMatrix();
    cam.copy(C.quaternion);
    const g = held.object;
    b.copy(held.U.grip).applyQuaternion(qa);
    b.subVectors(a, b); // where the gun's own origin is
    qc.copy(qa).multiply(HALF);
    // the same in the soldier's way round, for the hands
    set3(rp, -b.x, b.y, -b.z);
    qb.copy(HALF).multiply(qc);
    qb.toArray(rq);
    g.position.copy(b).applyQuaternion(cam).add(C.position);
    g.quaternion.copy(cam).multiply(qc);
    g.visible = workE < 0.9;
    held.U.mat.uniforms.uGlow.value.copy(h.model?.U.mat.uniforms.uGlow.value || held.U.mat.uniforms.uGlow.value);
    h.parts(held);
    // the end of the stock melts away close to the eye, further out over iron sights
    {
      const f = held.U.mat.uniforms.uFade.value,
        ir = I.s.kind === 'irons' && !pr,
        e = I.s.long || I.s.far ? (I.fam === 'ak' ? 0.235 : 0.165) : ir ? I.r * 0.8 : z >= 2.2 ? I.r * 0.84 : 0.12;
      f.y = lerp(0.135, e, ae);
      f.x = f.y - 0.01;
      fade = damp(fade, loading || melee >= 0 ? 0 : 1, 14, dt);
      f.z = pr ? 0 : fade;
    }
    this.sight(ae, z);
  },
  /** the glass: a hole through the gun to look through, and the reticle in it */
  sight(ae, z) {
    const s = info.s,
      U = held.U.mat.uniforms,
      M = ret.mesh,
      g = held.object,
      C = G.camera,
      vis = !!s.r && s.kind !== 'irons' && g.visible;
    M.visible = vis;
    qb.copy(qa).multiply(info.qi); // the way it looks, camera space
    const world = v => v.applyQuaternion(cam).add(C.position);
    if (!vis) {
      if (s.iron === 'ring' && ae > 0.3) {
        U.uLensD.value = 0.034;
        U.uLensR.value.set(0.0052, 0.0052, 0, 1);
        world(d3.copy(s.pos).setZ(s.pos.z + 0.014).applyQuaternion(qa).add(a));
        U.uLensC.value.copy(d3);
        U.uLensN.value.set(0, 0, -1).applyQuaternion(qb).applyQuaternion(cam);
      } else U.uLensR.value.w = 0;
      return;
    }
    U.uLensD.value = 9;
    d3.copy(s.pos).applyMatrix4(U.uB.value[s.bone] || ma.identity()).applyQuaternion(qa).add(a);
    const wide = z >= 2.2,
      r = s.r,
      k = 2;
    M.scale.set(r[0] * k, r[1] * k, 1);
    M.quaternion.copy(cam).multiply(qb);
    ret.u.uAx.value.set(1, 0, 0).applyQuaternion(M.quaternion);
    ret.u.uAy.value.set(0, 1, 0).applyQuaternion(M.quaternion);
    ret.u.uTube.value.set(s.fr?.[0] || r[0], s.fr?.[1] || r[1], clamp(s.len || 0.03, 0.004, wide ? 0.07 : 0.12), wide ? 1 : 0);
    ret.u.uL.value.set(r[0], r[1], s.rect ? 1 : 0, 0);
    const th = Math.tan((G.vmCamera.fov * D) / 2);
    c.copy(Z1).applyQuaternion(qb);
    ret.u.uOff.value.set((c.x / th) * lerp(1, 0.1, ae), (c.y / th) * lerp(1, 0.1, ae));
    ret.u.uM.value.set(KIND[s.kind] || 1, s.mag ? ae : 0.3 + 0.7 * ae, th, 0);
    // coated glass until he brings it to his eye, clear well before the sight is in the middle. While dark, the gun in front of it covers it
    ret.u.uDark.value = 1 - (z >= 2.2 ? smooth((ae - 0.3) / 0.45) : smooth((ae - 0.1) / 0.45)); // a scope clears as its own picture comes up
    ret.mat.depthTest = ae < (z >= 2.2 ? 0.75 : 0.55);
    // through the glass things are larger, round it they are not
    const show = 1 - ret.u.uDark.value;
    if (show > 0.01 && ae > 0.05) {
      const dz = Math.max(0.02, -d3.z) * th,
        reach = Math.hypot(d3.x, d3.y) / dz + Math.max(r[0], r[1]) / dz,
        w = glass.ask(reach, lerp(1, z, smooth((ae - 0.15) / 0.7)));
      ret.u.uPicK.value.set(0.5 / w, show, 0, info.st.nv ? 1 : 0);
      ret.u.uSh.value.set(clamp((K.lx.x * 1.6 + K.ry.x * 0.10) * 1.2 - d3.x / r[0] * 0.25, -0.3, 0.3), clamp((-K.ly.x * 1.6 - K.rx.x * 0.05) * 1.2 - d3.y / r[1] * 0.25, -0.3, 0.3));
    } else ret.u.uPicK.value.y = 0;
    if (info.st.nv) ret.u.uRet.value.set(0.25, 1, 0.35);
    else ret.u.uRet.value.set(1, 0.07, 0.03);
    U.uLensR.value.set(r[0] * 0.97, r[1] * 0.97, s.rect ? 1 : 0, 1);
    world(d3);
    M.position.copy(d3);
    U.uLensC.value.copy(d3);
    U.uLensN.value.copy(Z1).applyQuaternion(M.quaternion);
    U.uLensU.value.set(0, 1, 0).applyQuaternion(M.quaternion);
  },
  /** his arms: shoulders under the camera, hands on the gun or on whatever they are doing */
  arms(dt, P, h) {
    const m = view.object;
    if (!info) {
      m.visible = false;
      return;
    }
    m.visible = true;
    const O = h.over,
      e = (O && !O.A.gun && LOOK[O.name]) || EYE,
      J = S.J,
      w = O && !O.A.gun ? smooth(O.w) : 0;
    eyeH[0] = damp(eyeH[0], e[0], 16, dt);
    eyeH[1] = damp(eyeH[1], e[1], 16, dt);
    // a man at rest, upright, his eyes in the origin
    V.q.fill(0);
    for (let i = 3; i < V.q.length; i += 4) V.q[i] = 1;
    set3(V.p, S.pos[0], S.pos[1] - EYE[0], S.pos[2] - EYE[1]);
    V.fk();
    const lw = h.lw > 0.02 && !P.downed ? smooth(h.lw) : 0,
      long = !info.pistol;
    // ---- right: the grip, the bolt, or let go
    const R = h.Rv.w > 0 && h.cyc >= 0 ? h.Rv : h.T?.grip;
    if (R && !(h.slung || workE > 0.9)) {
      this.hand('R', R, long ? set3(pole, -0.62, -0.78, -0.1) : set3(pole, -0.5, -0.86, -0.15));
      setFingers(V.q, 'R', h.Rv.w > 0 && h.cyc >= 0 ? R.a : h.fr);
      fkr(V, J.thumb1R, J.pinky3R);
    } else this.rest('R');
    if (lw > 0.02 && h.L) {
      this.hand('L', h.L, long ? set3(pole, 0.42, -0.9, 0.0) : set3(pole, 0.5, -0.86, -0.15));
      setFingers(V.q, 'L', h.fa);
      fkr(V, J.thumb1L, J.pinky3L);
      if (lw < 1) this.stray('L', 1 - lw);
    } else if (!this.floor(P, h)) this.rest('L');
    // ---- other work, on the same arms
    if (w > 0) {
      // the work is brought up to where he can see it, the shoulders stay below the lens
      const cj = J.chest * 3;
      cp(q0, UNIT);
      O.apply(h, V, q0, set3(ch, V.wp[cj], V.wp[cj + 1] + EYE[0] - eyeH[0], V.wp[cj + 2] + EYE[1] - eyeH[1]));
    }
    // ---- out into the world
    const C = G.camera;
    qb.copy(cam).multiply(HALF).toArray(qw);
    W.q.set(V.q);
    for (let j = 0; j < S.N; j++) {
      qv(t0, qw, V.wp.subarray(j * 3, j * 3 + 3));
      W.wp[j * 3] = t0[0] + C.position.x;
      W.wp[j * 3 + 1] = t0[1] + C.position.y;
      W.wp[j * 3 + 2] = t0[2] + C.position.z;
      qm(q0, qw, V.wq.subarray(j * 4, j * 4 + 4));
      W.wq.set(q0, j * 4);
    }
    view.update(W, 0);
    if (O?.mesh) {
      own(showing || 'legs');
      O.draw(W, true);
    }
  },
  /** wrist onto a place on the gun. A shoulder that cannot reach comes along, it is out of the picture anyway */
  hand(s, T, pole) {
    qv(t0, rq, T.p);
    for (let i = 0; i < 3; i++) t0[i] += rp[i];
    if (info.s.kind === 'irons' && !info.pistol) {
      // a thumb over the stock would stand in the line of an open sight
      const k = G.gun.ads || 0;
      if (s === 'L') t0[1] -= (info.s.long ? 0.034 : 0.016) * k;
      else if (info.s.long || info.fam === 'lever') {
        t0[1] -= 0.052 * k;
        t0[0] -= 0.024 * k;
      }
    }
    qm(q0, rq, T.q);
    this.reach(s, t0);
    armIK(V, s, t0, q0, pole, 1);
  },
  reach(s, t) {
    const A = ARM[s],
      j = A.a * 3;
    set3(t1, t[0] - V.wp[j], t[1] - V.wp[j + 1], t[2] - V.wp[j + 2]);
    const l = Math.hypot(t1[0], t1[1], t1[2]),
      ex = l - A.len * 0.93;
    if (ex <= 0) return;
    const k = S.J['clav' + s] * 3;
    for (let i = 0; i < 3; i++) V.wp[k + i] += (t1[i] / l) * ex;
    fkr(V, A.a, A.end);
  },
  /** crawling: the free hand goes out ahead, takes hold and comes back under him, where his body really has it */
  floor(P, h) {
    const A = P.downed ? h.c?.anim?.act : null,
      k = A?.hand ? smooth(clamp(A.mov * 1.4 - 0.2, 0, 1)) * (1 - smooth(clamp(A.back * 2, 0, 1))) : 0;
    if (k < 0.02) return false;
    const H = A.hand.L,
      C = G.camera,
      w = P.op.human.root.yaw,
      out = 0.24; // so that he sees it: his eyes are a little further on than the hands are
    a.set(H.x + Math.sin(w) * out, H.y + 0.05 + H.air * 0.1 - (1 - k) * 0.4, H.z + Math.cos(w) * out).sub(C.position);
    qb.copy(C.quaternion).invert();
    a.applyQuaternion(qb);
    b.set(H.fx, -0.5 * H.air, H.fz).applyQuaternion(qb);
    c.set(0, -1, 0).applyQuaternion(qb);
    handQ(q0, 'L', -b.x, b.y, -b.z, -c.x, c.y, -c.z);
    set3(t0, -a.x, a.y, -a.z);
    this.reach('L', t0);
    armIK(V, 'L', t0, q0, set3(pole, 0.8, -0.5, -0.3), 1);
    setFingers(V.q, 'L', h.fa);
    fkr(V, S.J.thumb1L, S.J.pinky3L);
    return true;
  },
  /** arm down and out of the picture */
  rest(s) {
    const x = s === 'L' ? 1 : -1;
    set3(t0, 0.26 * x, -0.62, 0.12);
    armIK(V, s, t0, null, set3(pole, 0.6 * x, -0.4, -0.6), 1);
  },
  stray(s, k) {
    // on its way there or back
    const j = ARM[s].h * 3;
    set3(t0, V.wp[j], V.wp[j + 1] - 0.5 * k, V.wp[j + 2] - 0.1 * k);
    cp(q0, V.wq.subarray((j / 3) * 4, (j / 3) * 4 + 4));
    armIK(V, s, t0, q0, set3(pole, s === 'L' ? 0.5 : -0.5, -0.86, -0.15), 1);
  },
  /** his own legs, when he looks down: the real ones, moved so that his back stays behind the lens */
  self() {
    const P = G.player,
      h = P.op.human,
      A = h.anim.act,
      sat = P.downed && A?.hand && A.back > 0.94, // on his back his legs are right in front of him
      up = h.state === 'up' && P.low < 0.05 && !P.vaulting,
      C = G.camera;
    own((showing = sat ? 'sat' : up && P.viewPitch < -0.45 ? 'legs' : 'none'));
    if (showing === 'none') return void (h.view.dirty = false);
    const o = h.out,
      J = S.J;
    L.copy(o);
    // the small of his back just behind the lens: what is above it is not drawn anyway
    const n = (sat ? J.head : J.spine1) * 3,
      f = sat ? 0.02 : 0.2,
      dx = C.position.x + Math.sin(P.viewYaw) * f - L.wp[n],
      dz = C.position.z + Math.cos(P.viewYaw) * f - L.wp[n + 2];
    for (let j = 0; j < S.N; j++) {
      L.wp[j * 3] += dx;
      L.wp[j * 3 + 2] += dz;
    }
    h.view.update(L, 0);
    h.view.dirty = true;
  },
  /** the gun in the picture, for what is hung onto it */
  get gunObject() {
    return held?.object || null;
  },
  /** a point on the gun (its own frame, as src/dw has it) where it seems to be in the world. The gun is drawn with a narrower lens than the house */
  point(p, out) {
    if (!on || !info) return null;
    qv(t0, rq, p);
    const k = Math.tan((G.camera.fov * D) / 2) / Math.tan((G.vmCamera.fov * D) / 2);
    return out
      .set(-(t0[0] + rp[0]) * k, (t0[1] + rp[1]) * k, -(t0[2] + rp[2]))
      .applyQuaternion(G.camera.quaternion)
      .add(G.camera.position);
  },
  /** where its muzzle seems to be */
  muzzle(out) {
    const g = G.player.op?.human?.hold?.gun;
    return g ? this.point(g.m.muzzle, out) : null;
  },
  init() {
    G.on('shot', e => e.own && on && punch(e.stats, G.time - (this.last || -9) > 0.22, G.gun.ads || 0) === undefined && (this.last = G.time));
    G.on('dw:mech', e => {
      if (!on || !e.op?.isPlayer) return;
      const k = e.kind;
      if (k === 'magin' || k === 'slap' || k === 'cover' || k === 'shells') {
        K.py.v += 0.3;
        K.rx.v += 1.1;
      } else if (k === 'magout') {
        K.py.v -= 0.16;
        K.rz.v += 0.8;
      } else if (k === 'rack' || k === 'bolt') {
        K.pz.v += k === 'rack' ? 0.35 : -0.3;
        K.rx.v += k === 'rack' ? 0.6 : -0.8;
      } else if (/[12]$/.test(k)) K.pz.v += k.endsWith('1') ? 0.22 : -0.22;
    });
    G.on('playerHurt', () => (over = null));
    G.on('phase', () => {
      over = null;
      for (const k in K) K[k].x = K[k].v = 0;
    });
  },
};
const UNIT = [0, 0, 0, 1];
