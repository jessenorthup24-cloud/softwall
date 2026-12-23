// G.gun: the weapon in the player's hands. View model, animation, recoil, firing, reloading.
import * as THREE from 'three';
import { G, clamp, lerp, damp, smooth, spring } from '../core/ctx.js';
import { kit } from '../game/boxkit.js';
import { buildGun, gunMaterial } from './build.js';
import { Arms, solveGrip, gripCapsules, POSES } from './hands.js';
import { CLIPS, sample, handAt, spline, step1, ramp } from './clips.js';
import { TWO, PROPS, poseArr } from './tools2h.js';
import { Overlay, Flash, Smoke, Casings, Drops, Beam, partGeometry } from './vfx.js';
import { FAMILIES } from './data.js';
import { assets } from './assets.js';
import { validate, defaultSpec } from './rules.js';
const V3 = THREE.Vector3,
  Q4 = THREE.Quaternion,
  M4 = THREE.Matrix4,
  E3 = THREE.Euler,
  D = Math.PI / 180;
const a = new V3(),
  b = new V3(),
  c = new V3(),
  d3 = new V3(),
  qa = new Q4(),
  qb = new Q4(),
  eu = new E3(0, 0, 0, 'YXZ'),
  ma = new M4(),
  six = [0, 0, 0, 0, 0, 0],
  tr6 = [0, 0, 0, 0, 0, 0],
  Z1 = new V3(0, 0, -1);
const VMFOV = 54,
  sg = x => (x < 0 ? -1 : 1);
// hip position of the pistol grip, by class
const HIP = {
  // [x,y,z, pitch,yaw,roll] of the pistol grip at rest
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
  pistol: [0.07, -0.112, -0.33, 0.03, 0.13, -0.04],
  revolver: [0.072, -0.114, -0.335, 0.03, 0.13, -0.04],
};
const relief = (S, cls) =>
  S.kind === 'irons'
    ? cls === 'pistol'
      ? 0.4
      : S.long
        ? 0.43
        : S.far || 0.0
          ? S.far
          : Math.max(S.iron === 'ring' ? 0.16 : 0.24, (S.back || 0) - S.pos.z + 0.05)
    : S.zoom >= 2.2
      ? S.r[0] / 0.235
      : cls === 'pistol'
        ? 0.34
        : S.zoom > 1.6
          ? 0.13
          : 0.185;
const KIND = { dot: 1, holo: 2, prism: 3, scope: 4, mil: 5 };
// how each class punches: z back, y lift, r pitch, s side roll, f stiffness, d damping, fov pop, shake
const PUNCH = {
  smg: { z: 0.72, y: 0.7, r: 0.72, s: 1.25, f: 1.35, d: 1.15, fov: 0.006, k: 0.75 },
  rifle: { z: 1, y: 1, r: 1, s: 1, f: 1, d: 1, fov: 0.01, k: 1 },
  dmr: { z: 1.25, y: 1.35, r: 1.35, s: 0.8, f: 0.82, d: 0.92, fov: 0.018, k: 1.25 },
  lmg: { z: 1.15, y: 0.55, r: 0.62, s: 1.5, f: 1.1, d: 0.9, fov: 0.01, k: 1.15 },
  shotgun: { z: 1.2, y: 1.6, r: 1.5, s: 0.8, f: 0.62, d: 0.85, fov: 0.03, k: 1.2 },
  sniper: { z: 1.35, y: 1.5, r: 1.45, s: 0.7, f: 0.55, d: 0.85, fov: 0.034, k: 1.3 },
  pistol: { z: 0.75, y: 1.1, r: 1.1, s: 0.9, f: 1.15, d: 1, fov: 0.007, k: 0.8 },
};
const FS = Array.from({ length: 6 }, () => ({ x: 0, v: 0 })),
  fovK = { x: 0, v: 0 };
let safeE = 0,
  wasSafe = false,
  hideE = 0,
  hideOffT = -9,
  altCool = 0,
  lastCr = false,
  runL = 0;
let arms,
  rig,
  gunG,
  over,
  flash,
  smoke,
  cas,
  drops,
  beam,
  knock,
  sledge,
  hammer,
  shellMesh = null,
  prop = null;
const slots = { primary: null, secondary: null };
const S = {
  px: { x: 0, v: 0 },
  py: { x: 0, v: 0 },
  pz: { x: 0, v: 0 },
  rx: { x: 0, v: 0 },
  ry: { x: 0, v: 0 },
  rz: { x: 0, v: 0 },
  lx: { x: 0, v: 0 },
  ly: { x: 0, v: 0 },
  land: { x: 0, v: 0 },
  tilt: { x: 0, v: 0 },
};
let queueAlt = 0,
  act = null,
  queue = null,
  cool = 0,
  shotN = 0,
  lastShot = -9,
  prev = false,
  buf = 0,
  holdT = 0,
  burstLeft = 0,
  heat = 0,
  bloom = 0,
  adsT = 0,
  adsE = 0,
  sprintE = 0,
  sprintOut = 0,
  lastYaw = 0,
  lastPitch = 0,
  vaultT = 0,
  hidden = false,
  trig = 0,
  boltT = 9,
  idleT = 0,
  held = null,
  needCycle = false,
  shellK = 0,
  token = 0,
  wasGround = true,
  lightOn = false,
  crouchE = 0,
  lastAds = false;
const swayA = { x: 0, y: 0 };
const mkH = () => ({ p: new V3(), q: new Q4(), pose: new Float32Array(20), e: new V3() }),
  hp = [mkH(), mkH()],
  hA = mkH(),
  hB = mkH(),
  el0 = new V3(),
  poseT = new Float32Array(20);
export const gun = {
  spec: null,
  stats: {},
  slot: 'primary',
  ammo: { mag: 0, reserve: 0 },
  ads: 0,
  busy: false,
  spread: 0.03,
  zoom: 1.2,
  get rig() {
    return rig;
  },
  get current() {
    return cur();
  },
  get hitch() {
    return heat;
  },
  async init() {
    rig = new THREE.Group();
    rig.name = 'fp';
    G.vmCamera.add(rig);
    gunG = new THREE.Group();
    rig.add(gunG);
    arms = new Arms();
    rig.add(arms.group);
    over = new Overlay();
    rig.add(over.mesh);
    flash = new Flash(gunG);
    smoke = new Smoke(rig);
    cas = new Casings();
    drops = new Drops();
    beam = new Beam();
    const W = '#8a5a34',
      ST = '#767d86',
      DK = '#33363c',
      OR = '#d9622b';
    sledge = kit('fp_sledge', [
      [0.034, 0.6, 0.03, 0, 0.06, 0, W],
      [0.036, 0.2, 0.032, 0, -0.2, 0, DK],
      [0.038, 0.02, 0.034, 0, -0.1, 0, OR],
      [0.072, 0.068, 0.19, 0, 0.375, 0, ST],
      [0.08, 0.076, 0.03, 0, 0.375, -0.095, '#9aa1aa'],
      [0.08, 0.076, 0.03, 0, 0.375, 0.095, '#9aa1aa'],
      [0.076, 0.022, 0.06, 0, 0.375, 0, OR],
    ]);
    hammer = kit('fp_hammer', [
      [0.024, 0.24, 0.02, 0, 0.02, 0, W],
      [0.028, 0.11, 0.025, 0, -0.055, 0, '#b8452a'],
      [0.03, 0.034, 0.075, 0, 0.15, -0.022, ST],
      [0.036, 0.04, 0.02, 0, 0.15, -0.064, '#9aa1aa'],
      [0.028, 0.016, 0.07, 0, 0.158, 0.045, ST],
    ]);
    for (const m of [sledge, hammer]) {
      m.visible = false;
      m.frustumCulled = false;
      rig.add(m);
    }
    knock = kit('fp_det', [
      [0.04, 0.1, 0.028, 0, 0, 0, DK],
      [0.03, 0.02, 0.02, 0, 0.058, 0, OR],
      [0.012, 0.012, 0.006, 0, 0.02, 0.017, '#ff3b22', { emis: 4 }],
    ]);
    knock.visible = false;
    rig.add(knock);
    G.on('phase', e => {
      if (arms) arms.setTeam(e.side || G.match.side);
    });
    G.on('quality', () => {});
    return this;
  },
  async setLoadout(p, s) {
    const t = ++token,
      P = validate(p || defaultSpec('ar')),
      Q = validate(s && s.family ? s : defaultSpec('pistol'));
    const [A, B] = await Promise.all([make(P), make(Q)]);
    if (t !== token) {
      A.dispose();
      B.dispose();
      return;
    }
    slots.primary?.dispose();
    slots.secondary?.dispose();
    slots.primary = A;
    slots.secondary = B;
    arms.setTeam(G.match.side || 'attack');
    this.reset();
    this.equip('primary', true, true);
  },
  reset() {
    act = queue = null;
    cool = 0;
    heat = bloom = shotN = 0;
    adsT = adsE = sprintE = 0;
    burstLeft = 0;
    needCycle = false;
    cas?.clear();
    drops?.clear();
    for (const k of ['primary', 'secondary']) {
      const g = slots[k];
      if (g) {
        g.mag = g.st.mag;
        g.reserve = g.st.reserve;
        g.alt = g.launcher ? 2 : 0;
        g.fresh = true;
        g.slideLock = false;
        g.needCycle = false;
      }
    }
    setHeld(null);
    for (const k in S) S[k].x = S[k].v = 0;
    vaultT = 0;
    hidden = false;
    G.vmVisible = true;
  },
  equip(k, instant = false, first = false) {
    const g = slots[k];
    if (!g) return;
    if (!instant && k === this.slot && this.spec) return;
    const go = () => {
      for (const o of Object.values(slots)) if (o) ((o.root.visible = o === g), o.root.parent !== gunG && gunG.add(o.root));
      this.slot = k;
      this.spec = g.spec;
      this.stats = g.st;
      this.zoom = g.st.zoom;
      needCycle = g.needCycle;
      cas.set(g.spec.family, FAMILIES[g.spec.family].casing || 'Round_357_Spent');
      prop = null;
      setHeld(null);
      g.snap = true;
      const hasBolt = g.drawBolt && (first || g.fresh);
      g.fresh = false;
      play(
        hasBolt ? CLIPS.drawFirst({ bone: g.drawBolt, travel: g.travel, right: g.boltRight }) : CLIPS.draw({}),
        hasBolt ? 0.95 : g.pistol ? 0.36 : 0.48,
        'draw',
      );
      G.emit('equip', { spec: g.spec, slot: k, own: true });
    };
    if (instant || !this.spec) go();
    else {
      cancel();
      play(CLIPS.holster(), g.pistol ? 0.16 : 0.2, 'holster', go);
      G.audio.play('swap', { own: true, vol: 0.5 });
    }
  },
  reload() {
    const g = cur();
    if (!g || busy() || G.player.safe || g.reserve <= 0 || g.mag >= g.st.mag) return false;
    startReload(g);
    return true;
  },
  melee() {
    const g = cur();
    if (!g || G.player.safe || (act && !act.soft && act.name !== 'reload')) return;
    cancel();
    play(g.pistol ? CLIPS.meleeP() : CLIPS.melee(), 0.56, 'melee');
  },
  inspect() {
    if (!busy() && cur()) play(CLIPS.inspect(), 3.4, 'inspect');
  },
  toggleLight() {
    lightOn = !lightOn;
    G.audio.play('click', { own: true, vol: 0.4 });
    return lightOn;
  },
  get lightOn() {
    return lightOn;
  },
  cycleMode() {
    const g = cur();
    if (!g || g.st.modes.length < 2) return null;
    g.mode = (g.mode + 1) % g.st.modes.length;
    G.audio.play('click', { own: true, vol: 0.4 });
    G.hud.toast?.(g.st.modes[g.mode].toUpperCase(), 'info');
    return g.st.modes[g.mode];
  },
  get mode() {
    const g = cur();
    return g ? g.st.modes[g.mode] : 'auto';
  },
  hide(v) {
    hidden = !!v;
    G.vmVisible = !hidden;
    if (!v) {
      hideOffT = G.time;
      hideE = 1;
    }
    if (hidden) {
      cancel();
      this.ads = adsT = adsE = 0;
      G.player.fovMul = 1;
      beam?.update(0, false, 0, a, Z1);
    } else if (cur()) play(CLIPS.draw({}), 0.4, 'draw');
  },
  vault(s) {
    vaultT = s;
    if (act?.name === 'reload') cancel();
  },
  get altAmmo() {
    const g = cur();
    return g?.launcher ? g.alt : null;
  },
  fireAlt() {
    const g = cur(),
      P = G.player;
    if (!g?.launcher || P.safe || altCool > 0 || !canFire(g)) return false;
    if (g.alt <= 0) {
      dry(g);
      altCool = 0.3;
      return false;
    }
    g.alt--;
    altCool = 0.9;
    G.camera.getWorldDirection(a);
    const o = G.camera.position.clone().addScaledVector(a, 0.45);
    o.y -= 0.06;
    const v = a.clone().multiplyScalar(34);
    v.y += 1.6;
    v.addScaledVector(P.vel || d3.set(0, 0, 0), 0.5);
    G.gadgets.launch?.(o, v, P.op);
    G.audio.gunshot?.({ stats: { cls: 'shotgun', suppressed: true }, own: true, pos: o });
    G.emit('noise', { pos: P.pos, loud: 0.7, team: P.op?.team });
    S.pz.v += 1.7;
    S.rx.v += 4.2;
    S.py.v += 0.16;
    S.rz.v += (Math.random() < 0.5 ? -1 : 1) * 1.6;
    fovK.v += 0.5;
    P.recoil?.(2.2 * D, (Math.random() - 0.5) * 0.8 * D);
    kickCam(0.22);
    b.copy(g.U.muzzle.position);
    b.y -= 0.05;
    b.z += 0.12;
    for (let i = 0; i < 4; i++) {
      gunPt(g, g.U.muzzle, a);
      a.y -= 0.05;
      smoke.add(a, 1.5);
    }
    if (g.alt > 0) {
      queueAlt = G.time + 0.22;
    }
    return true;
  },
  resupply() {
    for (const g of Object.values(slots))
      if (g) {
        g.reserve = g.st.reserve;
        g.alt = g.launcher ? 2 : 0;
      }
  },
  addAmmo(n) {
    const g = cur();
    if (g) g.reserve += n;
  },
  // kinds: place throw hammer plant detonate heal plate resupply drone, null stops
  playAction(kind, sec = 0.6) {
    if (!kind) {
      if (act?.gadget) cancel();
      return;
    }
    const g = cur();
    if (!g) return;
    const from = snapshot2();
    if (act) cancel();
    const id = G.gadgets.slots?.[G.gadgets.active]?.id;
    if (kind === 'detonate') {
      play(CLIPS.detonate(), Math.max(0.45, sec * 1.3), 'detonate').gadget = true;
      return;
    }
    let n =
      kind === 'hammer'
        ? sec <= 1
          ? 'sledge'
          : 'hammer'
        : kind === 'place' && id === 'wire'
          ? 'floor'
          : kind === 'drone'
            ? G.player.view === 'drone' || G.time - hideOffT < 0.2
              ? 'droneOut'
              : 'drone'
            : TWO[kind]
              ? kind
              : 'place';
    const A = TWO[n];
    act = { two: A, name: kind, t: 0, dur: n === 'throw' ? 0.625 : sec, gadget: true, from, ei: 0, tool: null };
    dropProp();
    hideTools();
    if (A.free) act.tool = A.free === 'sledge' ? sledge : hammer;
    else if (A.prop) act.tool = propOf(A.prop);
    if (A.pin) act.pin = propOf('pin');
    if (n === 'throw' || n === 'place' || n === 'floor') throwProp(id, n !== 'throw');
  },
  update(dt) {
    step(this, dt);
  },
};
const me_ads = () => clamp(adsE, 0, 1);
const cur = () => slots[gun.slot];
const busy = () => !!act && !act.soft;
// ------------------------------------------------------------------ building a weapon: geometry, hand grips, pivots
const boxC = (g, bone, out = new V3()) => {
  const p = g.geometry.attributes.position.array,
    x = g.geometry.attributes.aux.array;
  let n = 0,
    mn = new V3(9, 9, 9),
    mx = new V3(-9, -9, -9);
  for (let i = 0; i < p.length / 3; i++)
    if (x[i * 4] === bone) {
      n++;
      a.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
      mn.min(a);
      mx.max(a);
    }
  return n ? { c: out.addVectors(mn, mx).multiplyScalar(0.5), mn, mx } : null;
};
async function make(spec) {
  const root = await buildGun(spec, { lod: 0 }),
    U = root.userData,
    fam = FAMILIES[spec.family],
    st = U.stats,
    geoB = U.mesh,
    pos = geoB.geometry.attributes.position.array,
    idx = geoB.geometry.index.array,
    aux = geoB.geometry.attributes.aux.array,
    B = U.boneIndex,
    pistol = st.cls === 'pistol';
  await null;
  const g = {
    spec,
    st,
    root,
    U,
    fam,
    pistol,
    mag: st.mag,
    reserve: st.reserve,
    mode: 0,
    grips: {},
    sight: U.sight,
    action: st.action,
    launcher: /GL40|_GL$/.test(spec.parts.underbarrel || ''),
    alt: 2,
    dispose() {
      U.dispose();
      g.magGeo?.dispose();
    },
  };
  root.visible = false;
  gunG.add(root);
  const chass = !!spec.parts.chassis;
  const box = n => (B[n] !== undefined ? boxC(geoB, B[n]) : null);
  const T = {};
  const bones = n => (B[n] !== undefined ? B[n] : -1);
  const solve = (o, filt) => solveGrip(pos, idx, o, filt),
    notMag = i => aux[i * 4] !== B.mag;
  // right hand high on the grip. The index finger rests along the frame and drops to the trigger when it matters
  const Rm = U.hands.r?.M,
    up = Rm ? new V3().setFromMatrixColumn(Rm, 1).normalize() : new V3(0, 1, 0),
    tb = box('trigger');
  g.trig = tb ? tb.c.clone() : new V3(0, 0.03, -0.06);
  g.trigPivot = tb;
  const lie = clamp(1 - up.y * 1.05, 0, 1),
    W = (x, y, z) => new V3(x, y, z);
  const tgt = g.trig.clone().add(a.set(0.002, -0.002, -0.006));
  const RG = pistol
    ? {
        at: W(0, 0.017, 0.003),
        fingers: W(-0.14, 0.1, -0.98),
        palm: W(-0.98, 0.02, 0.14),
        along: 0.068,
        thumbAt: W(-0.0165, 0.05, -0.074),
        thumbVia: W(-0.0185, 0.046, -0.04),
      }
    : lie > 0.15
      ? { at: W(0, 0.002, 0), fingers: W(-0.2, -0.1 - 0.3 * lie, -0.95), palm: W(-0.94, -0.1, 0.14), along: 0.068 }
      : { at: W(0, 0.006, 0.002), fingers: W(-0.16, 0.06, -0.98), palm: W(-0.98, 0, 0.16), along: 0.07, thumbAt: W(-0.021, 0.036, -0.05) };
  T.grip = solve({ side: 0, ...RG, trigger: tgt });
  T.grip.bone = 0;
  T.grip.elb = pistol ? [0.25, -0.35, -0.15] : lie > 0.15 ? [0.245, -0.35, -0.13] : [0.225, -0.38, -0.14];
  g.idxOn = T.grip.pose.slice(0, 3);
  g.idxSp = T.grip.pose[12];
  T.grip.pose[0] = 8;
  T.grip.pose[1] = 12;
  T.grip.pose[2] = 6;
  T.grip.pose[12] = -3;
  // left hand on whatever the build offers
  const L = U.hands.l,
    lp = L ? new V3().setFromMatrixPosition(L.M) : new V3(0, 0, -0.25),
    ls = L?.s || 'underhand',
    lb = L?.bone || 0;
  if (ls === 'pistol_support' && !chass) {
    T.sup = solve({
      side: 1,
      at: W(0, 0.002, -0.006),
      fingers: W(0.24, -0.36, -0.9),
      palm: W(0.96, 0.1, 0.2),
      along: 0.06,
      extra: gripCapsules(0, T.grip),
      thumbAt: W(-0.0205, 0.046, -0.104),
      thumbVia: W(-0.0225, 0.04, -0.07),
    });
    T.sup.elb = [-0.225, -0.35, -0.15];
    g.supStyle = 'pistol';
  } else {
    const O = {
      vwrap: { fingers: W(0.16, 0.22, -0.96), palm: W(0.97, 0, 0.16), along: 0.07, elb: [-0.11, -0.42, -0.27] },
      c_clamp: { fingers: W(0.3, 0.2, -0.93), palm: W(0.84, 0.46, 0.3), along: 0.074, elb: [-0.2, -0.39, -0.26] },
      afg: { fingers: W(0.34, 0.2, -0.92), palm: W(0.36, 0.88, 0.3), along: 0.074, elb: [-0.13, -0.42, -0.27] },
      underhand: {
        fingers: W(0.46, 0.14, -0.87),
        palm: W(0.34, 0.92, 0.2),
        along: 0.076,
        elb: [-0.09, -0.43, -0.25],
        thumbAt: W(-0.03, 0.002, -0.04).add(lp),
      },
      pump_wrap: {
        fingers: W(0.44, 0.16, -0.88),
        palm: W(0.42, 0.88, 0.22),
        along: 0.076,
        elb: [-0.12, -0.42, -0.25],
        thumbAt: W(-0.03, 0.004, -0.04).add(lp),
      },
    };
    O.forend = O.underhand;
    const o = O[ls] || O.underhand;
    g.supStyle = ls;
    T.sup = solve({ side: 1, at: lp, ...o }, notMag);
    T.sup.elb = o.elb;
  }
  T.sup.bone = lb;
  g.pumpBone = bones('pump');
  // magazine
  const mb = box('mag');
  if (mb) {
    const m = mb.c.clone();
    m.y = lerp(mb.mn.y, mb.mx.y, 0.38);
    const w = mb.mx.x - mb.mn.x;
    T.mag = solve(
      { side: 1, at: m, fingers: W(0.3, 0.26, -0.92), palm: W(0.95, 0, 0.3), along: w > 0.06 ? 0.056 : 0.072 },
      i => aux[i * 4] === B.mag,
    );
    T.mag.bone = B.mag;
    T.mag.elb = [-0.15, -0.42, -0.2];
    const bi = [];
    for (let i = 0; i < idx.length; i += 3) if (aux[idx[i] * 4] === B.mag) bi.push(idx[i], idx[i + 1], idx[i + 2]);
    g.magGeo = new THREE.BufferGeometry();
    for (const k in geoB.geometry.attributes) g.magGeo.setAttribute(k, geoB.geometry.attributes[k]);
    g.magGeo.setIndex(bi);
    g.magC = mb.c.clone();
    const mag = U.bones.mag;
    g.magRest = mag.position.clone();
    g.magMat = null;
  }
  // operating handles
  const hb = B.charge !== undefined ? 'charge' : B.bolt !== undefined ? 'bolt' : null;
  if (hb) {
    const q = box(hb);
    g.boltBone = hb;
    if (q) {
      const x = Math.abs(q.mx.x) > Math.abs(q.mn.x) ? q.mx.x : q.mn.x;
      g.boltRight = x > 0;
      const p = new V3(x * 0.92, q.c.y, q.c.z);
      if (g.action === 'boltgun') {
        // ball of the bolt handle: lowest outermost corner
        p.set(q.mx.x - 0.006, q.mn.y + 0.008, 0);
        let n = 0,
          z = 0;
        for (let i = 0; i < pos.length / 3; i++)
          if (aux[i * 4] === B[hb] && pos[i * 3] > q.mx.x - 0.014) {
            z += pos[i * 3 + 2];
            n++;
          }
        p.z = n ? z / n : q.c.z;
        T.boltR = solve({
          side: 0,
          at: p,
          thumb: new V3(-0.25, 0.8, 0.3),
          palm: new V3(-0.8, -0.35, -0.45),
          along: 0.098,
          noTouch: true,
          gap: 0.02,
          fixed: 'pinch',
        });
        T.boltR.bone = B[hb];
      } else if (g.boltRight) {
        T.boltR = solve({
          side: 0,
          at: p,
          thumb: new V3(-0.1, 1, 0.25),
          palm: new V3(-1, 0, 0.12),
          along: 0.118,
          noTouch: true,
          gap: 0.026,
          fixed: 'hook',
        });
        T.boltR.bone = B[hb];
        T.boltR1 = shift(T.boltR, new V3(0.035, 0.02, 0.03));
        T.boltR1.bone = 0;
      } else {
        T.boltL = solve({
          side: 1,
          at: p,
          thumb: new V3(0.1, 1, 0.25),
          palm: new V3(1, 0, 0.12),
          along: 0.118,
          noTouch: true,
          gap: 0.026,
          fixed: 'hook',
        });
        T.boltL.bone = B[hb];
        T.boltL1 = shift(T.boltL, new V3(-0.035, 0.02, 0.03));
        T.boltL1.bone = 0;
        const sl = solve({
          side: 1,
          at: p,
          thumb: new V3(0.71, 0.08, 0.56),
          palm: new V3(0.1, -0.95, 0.0),
          along: 0.06,
          noTouch: true,
          gap: 0.016,
          fixed: 'flat',
        });
        T.slap = sl;
        T.slap0 = shift(sl, new V3(-0.03, 0.085, 0.01));
        T.slap1 = shift(sl, new V3(-0.02, -0.05, 0.0));
      }
    }
  }
  {
    const p = new V3(-0.022, 0.02, -0.075).add(new V3(0, g.trig.y - 0.0, 0));
    p.set(-0.02, Math.max(0.012, g.trig.y + 0.03), g.trig.z - 0.02);
    const cc = solve({
      side: 1,
      at: p,
      thumb: new V3(0, 1, 0.15),
      palm: new V3(1, 0, -0.15),
      along: 0.075,
      noTouch: true,
      gap: 0.014,
      fixed: 'relax',
    });
    T.catch = cc;
    T.catch0 = shift(cc, new V3(-0.055, 0.005, 0.02));
  }
  if (B.leverpivot !== undefined) {
    T.lever = { ...T.grip, pose: T.grip.pose.slice(), bone: B.leverpivot };
    T.lever.pose[0] += 20;
    T.lever.pose[1] += 20;
  }
  if (B.cover !== undefined && fam.action === 'belt') {
    const q = box('cover');
    if (q) {
      const p = new V3(0, q.mx.y, q.mx.z - 0.02);
      T.cover = solve({
        side: 1,
        at: p,
        thumb: new V3(-0.35, 0, 0.94),
        palm: new V3(0, -1, -0.1),
        along: 0.075,
        noTouch: true,
        gap: 0.018,
        fixed: 'over',
      });
      T.cover.bone = B.cover;
      T.tray = shift(T.cover, new V3(-0.03, -0.03, 0.02));
      T.tray.bone = 0;
    }
  }
  if (B.crane !== undefined) {
    const q = box('cyl'),
      cc = q ? q.c : new V3(0, 0.06, -0.03);
    T.cylL = solve({
      side: 1,
      at: cc.clone().add(new V3(-0.018, 0, 0)),
      thumb: new V3(0, 0.75, -0.65),
      palm: new V3(0.92, 0, 0.25),
      along: 0.078,
      noTouch: true,
      gap: 0.028,
      fixed: 'over',
    });
    T.cylL.bone = B.crane;
    T.cylL1 = shift(T.cylL, new V3(-0.02, 0, 0));
    T.cylL1.bone = 0;
    g.cylC = cc.clone();
    T.rod = solve({
      side: 1,
      at: cc.clone().add(new V3(-0.045, -0.03, -0.075)),
      thumb: new V3(0, 0.55, 0.8),
      palm: new V3(0.3, 0.05, 1),
      along: 0.055,
      noTouch: true,
      gap: 0.012,
      fixed: 'flat',
    });
    T.rod0 = shift(T.rod, new V3(0, 0.012, -0.045));
    T.load = solve({
      side: 1,
      at: cc.clone().add(new V3(-0.052, -0.02, 0.05)),
      thumb: new V3(0.83, 0.32, 0.41),
      palm: new V3(0.2, -0.9, 0.3),
      along: 0.125,
      noTouch: true,
      gap: 0.03,
      fixed: 'pinch',
    });
    T.load0 = shift(T.load, new V3(-0.02, 0.03, 0.06));
  }
  if (fam.action === 'break') {
    const p = new V3(-0.012, 0.075, 0.012);
    T.load = solve({
      side: 1,
      at: p,
      thumb: new V3(0.83, 0.32, 0.41),
      palm: new V3(0.2, -0.9, 0.3),
      along: 0.125,
      noTouch: true,
      gap: 0.03,
      fixed: 'pinch',
    });
    T.load2 = shift(T.load, new V3(0.024, 0, 0));
    T.load0 = shift(T.load, new V3(-0.015, 0.05, 0.07));
  }
  if (st.single) {
    const pz = fam.action === 'pump' ? new V3(0, 0.022, -0.155) : new V3(0.018, 0.034, -0.2);
    const o = U.grip;
    void o;
    const port = fam.action === 'pump' ? pz.set(0, -0.039, -0.155).sub(U.grip) : pz.set(0.015, -0.019, -0.15).sub(U.grip);
    T.port = solve({
      side: 1,
      at: port.clone(),
      thumb: new V3(-0.55, -0.1, -0.82),
      palm: new V3(0.25, 0.95, -0.15),
      along: 0.125,
      noTouch: true,
      gap: 0.034,
      fixed: 'pinch',
    });
    T.port0 = shift(T.port, new V3(-0.015, -0.055, 0.02));
  }
  for (const k in T) {
    T[k].space = 0;
    T[k].bone ??= 0;
    T[k].elb ||= /^boltR|^lever|^grip/.test(k) ? T.grip.elb : /cyl|rod|load/.test(k) ? [-0.215, -0.36, -0.2] : [-0.19, -0.4, -0.22];
  } // rig-space targets
  const cam = (x, y, z, rx, ry, rz, pose) => ({
    pos: new V3(x, y, z),
    quat: new Q4().setFromEuler(new E3(rx, ry, rz, 'YXZ')),
    pose: Float32Array.from(POSES[pose]),
    space: 1,
    bone: 0,
    elb: [-0.24, -0.42, -0.1],
  });
  T.pouch = cam(-0.16, -0.42, -0.16, -0.6, -0.35, 0.6, 'over');
  T.rest = cam(-0.17, -0.36, -0.24, 0.1, -0.2, 0.5, 'relax');
  T.guard = cam(-0.12, -0.13, -0.3, 0.75, -0.55, -0.35, 'over');
  T.thr0 = cam(-0.17, 0.02, -0.22, 1.05, -0.1, -0.25, 'over');
  T.thr1 = cam(-0.05, 0.03, -0.5, 0.12, -0.15, -0.35, 'relax');
  T.thr2 = cam(0.0, -0.28, -0.42, -0.7, -0.35, -0.5, 'relax');
  T.det0 = cam(-0.1, -0.135, -0.31, 0.55, -0.5, -0.95, 'over');
  T.det1 = cam(-0.1, -0.142, -0.31, 0.52, -0.5, -0.95, 'fist');
  g.T = T;
  g.travel = Math.min(0.075, { ak: 0.07, amr: 0.09, br: 0.06, smg: 0.05, pdw: 0.05, bullpup: 0.045, lmg: 0.06 }[spec.family] || 0.05);
  g.drawBolt = ['ak', 'br', 'smg', 'pdw', 'bullpup'].includes(spec.family) && (g.boltRight ? T.boltR : T.boltL) ? g.boltBone : null;
  g.recip = { ak: 'bolt', br: 'bolt', amr: 'bolt' }[spec.family];
  if (g.action === 'boltgun') g.recip = null;
  if (pistol && spec.family === 'pistol') g.recip = 'slide';
  g.recipT = spec.family === 'pistol' ? 0.036 : spec.family === 'amr' ? 0.09 : 0.06;
  g.rest = {};
  for (const n in U.bones) if (n !== 'root') g.rest[n] = U.bones[n].position.clone();
  for (const n in B) if (n !== 'root') U.nodes[B[n]].rotation.order = 'YXZ';
  // shells for hand loading
  if (fam.live) {
    const m = new THREE.Mesh(
      partGeometry(spec.family, fam.live),
      (g.shellMat = cas.set(spec.family, fam.casing || 'Round_357_Spent').m.material.clone()),
    );
    m.material.uniforms = cas.cur.m.material.uniforms;
    m.material.defines = cas.cur.m.material.defines;
    m.material = cas.cur.m.material;
    m.frustumCulled = false;
    m.visible = false;
    rig.add(m);
    g.shell = m;
    if (spec.family === 'revolver') {
      const mm = new THREE.InstancedMesh(m.geometry, m.material, 8);
      mm.frustumCulled = false;
      const n = st.mag;
      for (let i = 0; i < 8; i++) {
        const t = (i / n) * 6.283;
        ma.makeTranslation(Math.cos(t) * 0.0125, Math.sin(t) * 0.0125, 0);
        mm.setMatrixAt(i, ma);
      }
      mm.count = n;
      mm.visible = false;
      rig.remove(m);
      rig.add(mm);
      g.shell = mm;
    }
    const dd = g.dispose;
    g.dispose = () => {
      dd();
      g.shell.removeFromParent();
      g.shell.geometry.dispose();
    };
  }
  adsPose(g);
  root.updateMatrixWorld(true);
  return g;
}
const shift = (t, v) => ({ pos: t.pos.clone().add(v), quat: t.quat.clone(), pose: t.pose, bone: t.bone || 0, elb: t.elb });
function adsPose(g) {
  const s = g.sight;
  g.adsQ = new Q4().setFromUnitVectors(s.dir, Z1);
  const r = relief(s, g.st.cls);
  g.relief = r;
  g.adsP = a
    .copy(s.pos)
    .applyQuaternion(g.adsQ)
    .negate()
    .add(b.set(0, 0, -r))
    .clone();
  g.adsFov = s.kind === 'irons' ? (g.pistol ? 38 : 34) : s.zoom >= 2.2 ? 36 : g.pistol ? 44 : 40;
}
function throwProp(id, place) {
  dropProp();
  if (!id) return;
  import('../game/boxkit.js')
    .then(({ MODELS }) => {
      if (!act?.gadget || !MODELS[id]) return;
      prop = MODELS[id]();
      prop.frustumCulled = false;
      prop.scale.setScalar(['breach', 'hard', 'hatchcharge', 'shield', 'wire'].includes(id) ? 0.2 : 1);
      prop.userData.place = place;
      rig.add(prop);
    })
    .catch(() => {});
}
function dropProp() {
  if (prop) {
    prop.removeFromParent();
    prop = null;
  }
}
function setHeld(m) {
  if (held) held.visible = false;
  held = m;
  if (m) {
    m.visible = true;
    m.position.set(0, -0.03, -0.128).applyQuaternion(hp[1].q).add(hp[1].p);
    m.quaternion.copy(gunG.quaternion);
  }
}
// ------------------------------------------------------------------ action machine
function play(clip, dur, name, done) {
  act = { clip, dur, name, t: 0, done, ei: 0, soft: name === 'draw' ? false : name === 'inspect' };
  clip.ev.sort((x, y) => x[0] - y[0]);
  return act;
}
function cancel(soft) {
  if (!act) return;
  const A = act;
  act = null;
  act = { fade: 0.14, name: 'fade', t: 0, dur: 0.14, soft: true, from: snapshot() };
  if (A.name === 'reload') {
    const g = cur();
    if (g) showMag(g, true);
  }
  setHeld(null);
  dropProp();
  hideTools();
  void soft;
}
const snap = {
  L: { p: new V3(), q: new Q4(), pose: new Float32Array(20), e: new V3() },
  R: { p: new V3(), q: new Q4(), pose: new Float32Array(20), e: new V3() },
  g: [0, 0, 0, 0, 0, 0],
};
const lastG = [0, 0, 0, 0, 0, 0];
function snapshot() {
  snap.L.p.copy(hp[1].p);
  snap.L.q.copy(hp[1].q);
  snap.L.pose.set(hp[1].pose);
  snap.L.e.copy(hp[1].e);
  snap.R.e.copy(hp[0].e);
  snap.R.p.copy(hp[0].p);
  snap.R.q.copy(hp[0].q);
  snap.R.pose.set(hp[0].pose);
  for (let i = 0; i < 6; i++) snap.g[i] = lastG[i];
  return snap;
}
const props2 = {};
const propOf = n => {
  let m = props2[n];
  if (!m) {
    m = props2[n] = PROPS[n]();
    m.frustumCulled = false;
    m.visible = false;
    rig.add(m);
  }
  return m;
};
const hideTools = () => {
  sledge.visible = hammer.visible = knock.visible = false;
  for (const k in props2) props2[k].visible = false;
};
const snapshot2 = () => {
  const c = o => ({ p: o.p.clone(), q: o.q.clone(), pose: o.pose.slice(), e: o.e.clone() });
  return { R: c(hp[0]), L: c(hp[1]) };
};
const showMag = (g, v) => {
  const m = g.U.bones.mag;
  if (m) m.visible = v;
};
function startReload(g) {
  const e = g.mag <= 0,
    f = g.spec.family,
    A = g.fam.action;
  let clip,
    dur = e ? g.st.reloadEmpty : g.st.reload;
  burstLeft = 0;
  if (g.st.single) {
    act = null;
    play(CLIPS.shellStart(), 0.28, 'reload', () => shellLoop(g));
    act.loop = true;
    act.wasEmpty = e;
    G.emit('reload', { own: true, stage: 'out', pos: G.camera.position, family: f, dur });
    return;
  }
  if (A === 'revolver') clip = CLIPS.cylinder();
  else if (A === 'break') clip = CLIPS.break_({ two: g.st.mag - g.mag > 1 });
  else if (A === 'belt') clip = CLIPS.belt({ empty: e, boltBone: g.boltBone });
  else {
    const dir = f === 'pistol' ? [0, -0.15, 0.055] : [0, -0.13, 0.012];
    const end =
      f === 'pistol'
        ? 'slide'
        : f === 'smg'
          ? 'slap'
          : f === 'ar'
            ? 'catch'
            : g.action === 'boltgun'
              ? 'none'
              : g.boltRight
                ? 'boltR'
                : g.boltBone
                  ? 'boltL'
                  : 'catch';
    clip = CLIPS.mag({
      empty: e,
      end,
      tilt: f === 'pistol' ? 0.8 : g.fam.cls === 'sniper' ? 0.55 : f === 'bullpup' ? 1.15 : 1,
      dir,
      boltBone: g.boltBone,
      travel: f === 'pistol' ? g.recipT : g.travel,
    });
    if (g.action === 'boltgun' && e) needCycle = g.needCycle = true;
  }
  play(clip, dur, 'reload', () => {
    if (needCycle && g.action === 'boltgun') {
      needCycle = g.needCycle = false;
      play(CLIPS.bolt({ turn: 1.0, travel: g.travel + 0.02 }), 0.62, 'cycle');
      act.noCase = true;
    }
  });
  act.empty = e;
}
function shellLoop(g) {
  const again = () => {
    if (g.mag >= g.st.mag || g.reserve <= 0 || g.stopLoad) {
      const e = g.stopLoad;
      g.stopLoad = false;
      const emp = g.loadedEmpty;
      g.loadedEmpty = false;
      setHeld(null);
      play(CLIPS.shellEnd(), e ? 0.18 : 0.26, 'reload', () => {
        if (emp || needCycle) {
          needCycle = g.needCycle = false;
          cycle(g, true);
        }
        G.emit('reload', { own: true, stage: 'done', pos: G.camera.position });
      });
      act.soft = true;
      act.loop = true;
      return;
    }
    if (g.mag === 0) g.loadedEmpty = true;
    play(CLIPS.shell(), g.st.reload, 'reload', again);
    act.loop = true;
    act.canStop = true;
  };
  again();
}
function cycle(g, dry) {
  const A = g.action,
    dur = clamp((60 / g.st.rpm) * 0.86, 0.3, 1.1);
  if (A === 'pump') play(CLIPS.pump({ travel: 0.085 }), dur, 'cycle');
  else if (A === 'lever') play(CLIPS.lever(), dur, 'cycle');
  else if (A === 'boltgun') play(CLIPS.bolt({ turn: 1.0, travel: g.travel + 0.02 }), Math.min(dur, 0.92), 'cycle');
  else return;
  act.noCase = !!dry;
  act.keepAds = true;
}
function onEv(n, g) {
  const E = stage => G.emit('reload', { own: true, stage, pos: G.camera.position, family: g.spec.family, cls: g.st.cls });
  if (n === 'out') {
    if (g.fam.action !== 'break') E('out');
    else E('out');
    if (!g.st.single && g.fam.action !== 'break' && g.fam.action !== 'revolver') {
      g.reserve += 0;
    }
  } else if (n === 'in') {
    E('in');
    if (g.st.single) {
      if (g.reserve > 0) {
        g.mag++;
        g.reserve--;
      }
    } else {
      const need = Math.min(g.st.mag - g.mag, g.reserve);
      g.mag += need;
      g.reserve -= need;
    }
    S.py.v += 0.1;
    S.rx.v += 0.55;
  } else if (n === 'in2') E('in');
  else if (n === 'bolt') {
    E('bolt');
    S.pz.v -= 0.1;
    S.rx.v -= 0.5;
  } else if (n === 'dropmag') dropMag(g);
  else if (n === 'hit') doMelee();
  else if (n === 'casing') {
    if (!act.noCase) ejectCase(g);
  } else if (n === 'eject') {
    G.audio.play('eject', { own: true, vol: 0.6 });
    const k = g.fam.action === 'break' ? g.st.mag - g.mag : g.st.mag - g.mag;
    for (let i = 0; i < Math.min(8, k); i++) ejectCase(g, true);
  } else if (n === 'shell1') setHeld(g.shell);
  else if (n === 'shell0') setHeld(null);
  else if (n === 'propDet') knock.visible = true;
  else if (n === 'prop0') knock.visible = false;
  else
    G.audio.play(
      {
        rack: 'rack',
        rack2: 'rackfwd',
        boltup: 'boltup',
        boltdown: 'boltdown',
        cover: 'cover',
        coverclose: 'coverclose',
        belt: 'belt',
        open: 'open',
        drawsnd: 'draw',
        cloth: 'cloth',
        swing: 'swing',
        click: 'click',
        thud: 'stick',
        thud2: 'cloth',
        pin: 'click',
      }[n] || n,
      { own: true, vol: 0.7, family: g.spec.family },
    );
}
function doMelee() {
  const P = G.player;
  if (P.forward) P.forward(a);
  else G.camera.getWorldDirection(a);
  const eye = P.eye || G.camera.position;
  const w = G.world.raycast(eye, a, 1.75, {}),
    h = G.ops.raycast(eye, a, w ? w.dist : 1.75, P.op);
  if (h) {
    const r =
      G.ops.damage(h.op, { amount: 110, zone: h.zone, dir: a.clone(), point: h.point, shooter: P.op, stats: { name: 'Melee', melee: true } }) || {};
    G.emit('opHit', {
      op: h.op,
      zone: h.zone,
      point: h.point.clone(),
      normal: h.normal,
      dir: a.clone(),
      amount: 110,
      killed: !!r.killed,
      shooter: P.op,
      own: true,
      melee: true,
      dist: h.dist,
    });
    kickCam(0.25);
    G.audio.play('meleeHit', { own: true });
  } else if (w) {
    G.world.melee?.(eye, a, 1);
    kickCam(0.2);
    G.audio.play('meleeWall', { own: true, pos: w.point });
  }
}
const kickCam = x => {
  if (G.player.shake) G.player.shake(x);
  else G.emit('shake', { amount: x });
};
// ------------------------------------------------------------------ view-model space -> world space so tracers, brass and lasers start where the gun is on screen
function toWorld(v, out) {
  const k = Math.tan((G.camera.fov * D) / 2) / Math.tan((G.vmCamera.fov * D) / 2);
  out.set(v.x * k, v.y * k, v.z);
  return out.applyQuaternion(G.camera.quaternion).add(G.camera.position);
}
const gunPt = (g, n, out) => out.copy(n.position).applyMatrix4(gunG.matrix);
function ejectCase(g, dump) {
  gunPt(g, g.U.eject, a);
  toWorld(a, b);
  const r = dump ? 0.25 : 1,
    left = 0;
  c.set((2.0 + Math.random() * 0.8) * r, (1.35 + Math.random() * 0.7) * r, (-0.25 + Math.random() * 0.75) * r);
  if (g.fam.action === 'pump' || g.action === 'lever') c.y += 0.3;
  if (g.action === 'lever') c.set(0.35 + Math.random() * 0.3, 1.7, 0.5);
  c.applyQuaternion(qa.copy(G.camera.quaternion)).add(d3.copy(G.player.vel || a.set(0, 0, 0)).multiplyScalar(0.8));
  qb.setFromEuler(eu.set(0, (Math.PI / 2) * left + Math.random() * 0.3, 0));
  cas.eject(b, c, qb.premultiply(G.camera.quaternion), cas.cur);
}
function dropMag(g) {
  if (!g.magGeo) return;
  g.magMat ||= (() => {
    const M = gunMaterial(g.spec.family, assets.fam[g.spec.family], g.spec.finish, null);
    return M;
  })();
  const m = new THREE.Mesh(g.magGeo, g.magMat);
  m.frustumCulled = false;
  const gr = new THREE.Group();
  m.position.copy(g.magC).negate();
  gr.add(m);
  a.copy(g.magC).applyMatrix4(g.U.mat.uniforms.uB.value[g.U.boneIndex.mag]).applyMatrix4(gunG.matrix);
  toWorld(a, b);
  qa.setFromRotationMatrix(gunG.matrix).premultiply(G.camera.quaternion);
  c.set(0.1, -1.1, 0.1)
    .applyQuaternion(G.camera.quaternion)
    .add(G.player.vel || d3.set(0, 0, 0));
  drops.add(gr, b, qa, c);
}
// ------------------------------------------------------------------ firing
function canFire(g) {
  const P = G.player;
  return (
    P.alive &&
    !P.safe &&
    safeE < 0.4 &&
    !P.busy &&
    !hidden &&
    P.view !== 'drone' &&
    !(act && !act.soft) &&
    sprintE < 0.35 &&
    vaultT <= 0 &&
    G.match.phase !== 'over' &&
    cool <= 0
  );
}
function shoot(g) {
  const P = G.player,
    st = g.st,
    idx = Math.min(shotN, 40),
    pat = st.pattern,
    pt = pat[idx < pat.length ? idx : pat.length - 6 + ((((idx - pat.length) % 6) + 6) % 6)] || pat[idx % pat.length];
  g.mag--;
  cool += 60 / st.rpm;
  if (cool < 0) cool = 0;
  lastShot = G.time;
  shotN++;
  trig = 1;
  boltT = 0;
  if (act?.soft && act.name !== 'fade') act = null;
  // bullet
  G.camera.getWorldDirection(a);
  const spread = gun.spread;
  const dirs = st.pellets;
  gunPt(g, g.U.muzzle, b);
  toWorld(b, c);
  const from = c.clone(),
    rt = b.set(1, 0, 0).applyQuaternion(G.camera.quaternion).clone(),
    upv = b.set(0, 1, 0).applyQuaternion(G.camera.quaternion).clone();
  const base = a.clone().addScaledVector(rt, swayA.x).addScaledVector(upv, swayA.y).normalize();
  const org = G.camera.position,
    rot0 = Math.random() * 6.28;
  for (let i = 0; i < dirs; i++) {
    let r, t;
    if (dirs > 1) {
      const ring = i === 0 ? 0 : i <= Math.ceil((dirs - 1) * 0.4) ? 0.48 : 1;
      r = spread * (ring * 0.9 + Math.random() * 0.22);
      t = rot0 + i * 2.399;
    } else {
      r = spread * Math.sqrt(Math.random()) * (0.55 + 0.45 * Math.random());
      t = Math.random() * 6.283;
    }
    const dir = base
      .clone()
      .addScaledVector(rt, Math.cos(t) * r)
      .addScaledVector(upv, Math.sin(t) * r)
      .normalize();
    G.ballistics?.fire({ origin: org, dir, stats: st, shooter: P.op, tracerFrom: from, own: true });
  }
  G.emit('shot', { op: P.op, own: true, pos: from, dir: base, stats: st, suppressed: st.suppressed, left: g.mag, max: st.mag });
  // view recoil: a learnable pattern with a heavier first round
  const k = lerp(1.12, 0.86, adsE) * (1 - 0.14 * (P.crouch || 0)),
    zk = 1 / Math.pow(Math.max(1, lerp(1, st.zoom, adsE)), 0.35);
  P.recoil?.(st.recoilV * D * pt[1] * k * zk * (0.94 + Math.random() * 0.12), -st.recoilH * D * (pt[0] + (Math.random() - 0.5) * 0.35) * k * zk);
  // gun recoil: spring impulses, back then up and roll. First shot hits harder
  const Q = PUNCH[st.cls] || PUNCH.rifle,
    K = Math.min(3.4, st.kick) * (shotN === 1 ? 1.28 : 1),
    A = lerp(1, st.zoom >= 2.2 ? 0.42 : 0.5, adsE),
    s = Math.random() < 0.5 ? -1 : 1,
    base1 = g.pistol ? 7.4 : 2.7;
  S.pz.v += (0.8 + Math.random() * 0.14) * K * Q.z * lerp(1, 0.88, adsE);
  S.py.v += 0.11 * K * A * Q.y;
  S.rx.v += base1 * Math.min(K, 2.6) * A * Q.r;
  S.rz.v += s * (1.4 + Math.random() * 1.5) * Math.min(K, 2) * A * Q.s;
  S.ry.v += ((Math.random() - 0.5) * 1.7 * Math.min(K, 2) - pt[0] * 0.5) * A * Q.s;
  S.px.v += (Math.random() - 0.5) * 0.07 * K * A * Q.s;
  fovK.v += Q.fov * 26 * (shotN === 1 ? 1.2 : 0.8) * lerp(1, 0.6, adsE);
  g.Q = Q;
  bloom = Math.min(1, bloom + (dirs > 1 ? 0.5 : g.pistol ? 0.22 : 0.1 + st.kick * 0.03));
  heat = Math.min(1.6, heat + (st.suppressed ? 0.11 : 0.075) * (dirs > 1 ? 4 : st.kick));
  kickCam(clamp((0.05 + st.kick * 0.03) * Q.k, 0.04, 0.3) * (st.suppressed ? 0.8 : 1));
  // flash and light. Deliberately small
  b.copy(g.U.muzzle.position);
  b.z -= 0.012;
  if (!st.suppressed) {
    const fs = (0.105 + Math.random() * 0.045) * (st.flashHider ? 0.62 : 1) * clamp(0.75 + st.caliber * 0.28, 0.9, 1.35) * (adsE > 0.6 ? 0.8 : 1);
    if (!st.flashHider || Math.random() < 0.75) flash.fire(b, fs);
    G.lights.flash(from, st.flashHider ? [1.5, 1.0, 0.5] : [2.7, 1.75, 0.8], st.flashHider ? 3 : 4, 0.05, 1.4);
  } else if (Math.random() < 0.25) flash.fire(b, 0.022);
  if (g.action === 'pump' || g.action === 'lever' || g.action === 'boltgun') {
    needCycle = g.needCycle = true;
    g.cycleAt = G.time + (g.action === 'boltgun' ? 0.16 : 0.1);
  } else if (g.fam.action !== 'revolver' && g.fam.action !== 'break') ejectCase(g);
  if (g.mag === 0 && g.spec.family === 'pistol') g.slideLock = true;
  if (heat > 0.55 && Math.random() < 0.6) puff(g, 0.8);
  if (dirs > 1 || st.caliber > 1.3) for (let i = 0; i < 3; i++) puff(g, 1.2);
  if (g.fam.action === 'revolver') {
    g.cylA = g.cylA || 0;
    g.cylT = g.cylA + (Math.PI * 2) / st.mag;
  }
}
function puff(g, k) {
  gunPt(g, g.U.muzzle, a);
  smoke.add(a, k);
}
function dry(g) {
  G.emit('dryfire', { own: true, pos: G.camera.position });
  trig = 0.8;
  S.rx.v += 0.25;
}
// ------------------------------------------------------------------ per frame
const HOLD_REPEAT = 0.18,
  SEMI_GAP = 0.142;
function step(me, dt) {
  const g = cur(),
    P = G.player,
    I = G.input,
    T = I.toggles || {};
  if (!g || !me.spec) return;
  dt = Math.min(dt, 0.05);
  cas.update(dt);
  drops.update(dt);
  smoke.update(dt);
  flash.update(dt);
  if (hidden || !P.alive) {
    me.busy = false;
    me.ads = 0;
    return;
  }
  const live = P.view !== 'drone' && G.match.phase !== 'menu';
  cool -= dt;
  if (cool < -0.05) cool = Math.max(cool, -0.05);
  boltT += dt;
  buf -= dt;
  vaultT = Math.max(0, vaultT - dt);
  trig = damp(trig, 0, 16, dt);
  heat = Math.max(0, heat - dt * 0.5);
  idleT += dt;
  // ---- input
  const fire = live && !!I.held?.fire,
    tap = live && (I.pressed('fire') || (fire && !prev));
  prev = fire;
  holdT = fire ? holdT + dt : 0;
  const mode = g.st.modes[g.mode] || 'semi';
  if (tap) buf = g.st.rpm < 200 ? 0.3 : 0.14;
  if (fire || tap) idleT = 0;
  altCool -= dt;
  if (live && I.pressed('alt') && !P.safe) me.fireAlt();
  if (queueAlt && G.time > queueAlt && !act) {
    queueAlt = 0;
    play(CLIPS.gl(), 1.05, 'gl').soft = true;
  }
  if (wasSafe && !P.safe && live && !act) {
    play(CLIPS.ready({ mag: !!g.T.mag }), 0.62, 'ready').soft = true;
  }
  wasSafe = !!P.safe;
  safeE = damp(safeE, P.safe && !(act && act.gadget) ? 1 : 0, P.safe ? 8 : 15, dt);
  if (live && !P.safe) {
    if (I.pressed('reload')) {
      if (!me.reload() && !busy() && g.mag >= g.st.mag) me.inspect();
    }
    if (I.pressed('swap') && act?.name !== 'holster') {
      me.equip(me.slot === 'primary' ? 'secondary' : 'primary');
    }
    if (I.pressed('melee')) me.melee();
  }
  if (fire && act?.name === 'inspect') cancel();
  if ((tap || (P.sprint && act?.t > 0.1)) && act?.canStop && g.mag > 0) {
    g.stopLoad = true;
  }
  if (P.sprint && act?.name === 'reload' && !act.loop && act.t / act.dur < 0.12) cancel(); // sprinting off right away cancels, later it finishes on the run
  if (tap && !P.sprint && g.mag <= 0 && !busy() && live) {
    if (cool <= 0) {
      dry(g);
      cool = 0.12;
      if (g.reserve > 0) startReload(g);
    }
  }
  if (live && g.mag <= 0 && g.reserve > 0 && !busy() && !needCycle && G.time - lastShot > 0.28 && !P.busy) startReload(g); // empty guns reload themselves
  // ---- shoot
  if (needCycle && !act && G.time >= (g.cycleAt || 0)) {
    if (g.mag > 0 || g.action !== 'boltgun' || true) {
      needCycle = g.needCycle = false;
      cycle(g, false);
    }
  }
  // Keeping the trigger down repeats semis, bursts and hand-cycled guns. The short wait means one tap is always one shot, and the gun's
  // own cooldown and cycle still set the pace, so holding is never faster than tapping. A rifle switched to semi repeats at a calmer rate.
  const again = fire && holdT > HOLD_REPEAT && (mode !== 'semi' || g.st.modes.length < 2 || G.time - lastShot > SEMI_GAP),
    want = mode === 'auto' ? fire || (buf > 0 && tap) : mode === 'burst' ? burstLeft > 0 || buf > 0 || again : buf > 0 || again;
  if (want && g.mag > 0 && canFire(g) && !needCycle) {
    if (mode === 'burst' && burstLeft <= 0) burstLeft = 3;
    let n = 0;
    do {
      shoot(g);
      n++;
      if (mode === 'burst') {
        burstLeft--;
        if (burstLeft <= 0) {
          cool += 0.16;
          break;
        }
      }
    } while (mode === 'auto' && cool < 0 && g.mag > 0 && n < 2);
    if (mode !== 'auto') buf = 0;
  }
  if (g.mag <= 0) burstLeft = 0;
  if (G.time - lastShot > 0.22) {
    shotN = 0;
  }
  bloom = Math.max(0, bloom - dt * (G.time - lastShot > 0.1 ? 4.2 : 1.2));
  // ---- aim
  const canAds = live && T.ads && !P.safe && !P.sprint && vaultT <= 0 && !P.busy && !(act && !act.soft && !act.keepAds);
  adsT = clamp(adsT + (canAds ? dt / (g.st.adsTime / 1000) : -dt / ((g.st.adsTime / 1000) * 0.82)), 0, 1);
  const u = adsT,
    ov = canAds ? 1 + 1.9 * Math.pow(u - 1, 3) + 0.9 * Math.pow(u - 1, 2) : u * u * (3 - 2 * u);
  adsE = canAds ? ov : Math.min(ov, 1);
  const ae = clamp(adsE, 0, 1);
  P.ads = me.ads = ae;
  if (canAds !== lastAds) {
    lastAds = canAds;
    G.emit('ads', { on: canAds, own: true });
    S.rz.v += canAds ? 0.5 : -0.4;
  }
  const z = g.st.zoom,
    half = 37 * D,
    fm = Math.atan(Math.tan(half) / z) / half;
  P.fovMul = lerp(1, fm, z >= 2.2 ? smooth(clamp((ae - 0.35) / 0.65, 0, 1)) : ae) * (1 - clamp(fovK.x, -0.05, 0.05));
  G.vmCamera.fov = lerp(VMFOV, g.adsFov, ae);
  G.vmCamera.updateProjectionMatrix();
  me.zoom = z;
  g.onTrig = damp(g.onTrig || 0, (fire || tap || G.time - lastShot < 0.7 || ae > 0.5) && !busy() && sprintE < 0.3 ? 1 : 0, fire || tap ? 60 : 9, dt);
  if (fire && !busy()) g.onTrig = Math.max(g.onTrig, 0.85);
  // ---- movement layers
  const sp = P.speed || 0,
    spr = P.sprint && !(act && !act.soft && act.name !== 'reload') ? 1 : 0;
  sprintE = damp(sprintE, spr * (act?.name === 'reload' ? 0.35 : 1), spr ? 11 : 16, dt);
  crouchE = damp(crouchE, P.crouch || 0, 9, dt);
  const yaw = P.viewYaw ?? P.yaw ?? 0,
    pit = P.viewPitch ?? P.pitch ?? 0;
  let dy = yaw - lastYaw,
    dp = pit - lastPitch;
  lastYaw = yaw;
  lastPitch = pit;
  if (Math.abs(dy) > 1) dy = 0;
  const il = 1 - ae * 0.78;
  S.lx.v += clamp(dy, -0.12, 0.12) * 14;
  S.ly.v += clamp(dp, -0.12, 0.12) * 14;
  spring(S.lx, 0, 110, 15, dt);
  spring(S.ly, 0, 110, 15, dt);
  const Lx = clamp(S.lx.x, -0.14, 0.14) * il,
    Ly = clamp(S.ly.x, -0.14, 0.14) * il;
  if (P.grounded !== wasGround) {
    if (P.grounded) {
      S.land.v -= clamp(-(P.vel?.y || -3) * 0.11, 0.25, 0.9) + 0.15;
    } else S.land.v += 0.22;
    wasGround = P.grounded;
  }
  spring(S.land, 0, 120, 13, dt);
  const cr = (P.crouch || 0) > 0.5;
  if (cr !== lastCr) {
    lastCr = cr;
    S.land.v += cr ? -0.34 : 0.24;
    S.rz.v += cr ? -0.5 : 0.35;
  }
  const ln = (P.lean || 0) * (1 - ae * 0.7);
  const strafe = P.vel ? clamp((P.vel.x * Math.cos(yaw) - P.vel.z * Math.sin(yaw)) / 4, -1, 1) : 0;
  spring(S.tilt, strafe, 80, 14, dt);
  // recoil springs
  const Qs = PUNCH[g.st.cls] || PUNCH.rifle,
    stiff = Qs.f,
    dmp = Qs.d;
  spring(fovK, 0, 260, 24, dt);
  spring(S.pz, 0, 420 * stiff, 30 * dmp, dt);
  spring(S.py, 0, 260, 26, dt);
  spring(S.px, 0, 260, 24, dt);
  spring(S.rx, 0, (g.pistol ? 250 : 300) * stiff, (g.pistol ? 22 : 25) * dmp, dt);
  spring(S.ry, 0, 260, 21, dt);
  spring(S.rz, 0, 230, 17, dt);
  S.pz.x = Math.min(S.pz.x, 0.085);
  // ---- compose
  const t = G.time,
    hip = HIP[g.spec.family] || HIP.ar,
    bt = P.bobT || 0,
    bob = P.bob || 0,
    sw = g.st.sway * lerp(1, 0.22, ae) * (1 - 0.3 * crouchE);
  const br = Math.sin(t * 1.55) * 0.0021 * sw,
    bs = Math.sin(t * 0.83 + 1.1) * 0.0016 * sw;
  for (let i = 0; i < 6; i++) tr6[i] = 0;
  let hideT = 0;
  if (act?.clip) spline(act.clip.g, act.t / act.dur, tr6);
  else if (act?.two) {
    twoPose(act, g);
    hideT = act.hideT;
  }
  hideE = damp(hideE, hideT, 17, dt);
  act && (act.gunHide = hideE);
  if (g.snap) {
    g.snap = false;
    for (let i = 0; i < 6; i++) {
      FS[i].x = tr6[i];
      FS[i].v = 0;
    }
  }
  for (let i = 0; i < 6; i++) tr6[i] = spring(FS[i], tr6[i], i < 3 ? 620 : 430, i < 3 ? 40 : 28, dt);
  for (let i = 0; i < 6; i++) lastG[i] = tr6[i];
  const kA = act?.keepAds ? lerp(1, 0.42, ae) : 1,
    se = sprintE * (1 - ae),
    ve = vaultT > 0 ? 1 : 0;
  me.vE = damp(me.vE || 0, ve, 12, dt);
  const bx = Math.sin(bt) * bob,
    by = -Math.abs(Math.cos(bt)) * bob,
    bw = 1 - 0.4 * se;
  const pr = g.pistol ? 1 : 0,
    sb = Math.sin(bt),
    cb = Math.cos(bt),
    up2 = Math.abs(cb),
    fa = Math.max(safeE, 0) * (1 - ae),
    ve2 = me.vE; // sprint: two footfalls per swing, the gun drives across the chest and drops on every step
  const px =
      hip[0] +
      bx * 0.0095 * bw +
      bs +
      tr6[0] * kA -
      Lx * 0.11 +
      S.tilt.x * -0.004 +
      ln * 0.012 +
      se * (pr ? 0.03 + sb * 0.01 : -0.058 + sb * 0.026) +
      ve2 * 0.02 +
      fa * (pr ? -0.03 : -0.026),
    py =
      hip[1] +
      by * 0.0085 +
      br +
      tr6[1] * kA -
      Ly * 0.1 +
      S.land.x * 0.055 -
      crouchE * 0.006 +
      se * (pr ? -0.055 + up2 * 0.02 : -0.03 + up2 * 0.026) -
      ve2 * 0.1 +
      fa * (pr ? -0.05 : -0.044),
    pz = hip[2] + tr6[2] * kA + se * (pr ? 0.055 - sb * 0.03 : 0.05 - sb * 0.018) + ve2 * 0.05 + fa * (pr ? 0.075 : 0.04);
  const rx =
      hip[3] +
      tr6[3] * kA +
      Ly * 0.62 +
      S.land.x * 0.1 +
      br * 2 +
      by * 0.008 +
      se * (pr ? 0.62 + sb * 0.1 : -0.16 - up2 * 0.07) -
      ve2 * 0.5 +
      fa * (pr ? -0.62 : -0.46),
    ry = hip[4] + tr6[4] * kA - Lx * -0.62 + bx * 0.012 + se * (pr ? -0.05 + sb * 0.05 : 0.8 + sb * 0.1) + ve2 * 0.5 + fa * (pr ? 0.42 : 0.5),
    rz =
      hip[5] +
      tr6[5] * kA +
      Lx * 0.42 -
      S.tilt.x * 0.055 -
      ln * 0.085 +
      bx * 0.02 +
      se * (pr ? 0.1 + sb * 0.06 : 0.2 + sb * 0.09) +
      ve2 * 0.25 +
      fa * (pr ? -0.1 : -0.16);
  // hip transform
  a.set(px, py, pz);
  qa.setFromEuler(eu.set(rx, ry, rz, 'YXZ'));
  // ads transform: the eye line goes exactly through the screen centre, only small life on top of it
  const lifeX = bs * 0.55 + bx * 0.0016 - Lx * 0.012,
    lifeY = br * 0.5 + by * 0.0014 - Ly * 0.012 + S.land.x * 0.01;
  b.copy(g.adsP);
  b.x += lifeX;
  b.y += lifeY;
  b.z += tr6[2] * kA * 0.5;
  const aR = tr6[5] * kA * 0.8,
    aP = tr6[3] * kA * 0.3,
    aY = tr6[4] * kA * 0.4;
  b.y += tr6[1] * kA * 0.4;
  qb.setFromEuler(eu.set(aP + Ly * 0.05 + br * 0.6, aY + Lx * 0.05 + bs * 0.6, aR + Lx * 0.16 - S.tilt.x * 0.02, 'YXZ')).multiply(g.adsQ);
  const arc = Math.sin(clamp(adsE, 0, 1) * Math.PI);
  a.lerp(b, adsE);
  a.y -= arc * 0.008;
  qa.slerp(qb, clamp(adsE, 0, 1.0));
  qa.multiply(qb.setFromEuler(eu.set(arc * 0.03, 0, -arc * 0.1 * (canAds ? 1 : 0.6))));
  // recoil rotates around the shoulder side of the grip
  const zoomK = lerp(1, z >= 2.2 ? 0.55 : 0.8, ae);
  qb.setFromEuler(eu.set(S.rx.x * 0.115 * zoomK, S.ry.x * 0.1 * zoomK, S.rz.x * 0.085 * zoomK, 'YXZ'));
  const pv = c.set(0, g.pistol ? -0.02 : 0.03, ae > 0.5 ? 0 : g.pistol ? 0.02 : 0.1);
  if (ae > 0) pv.lerp(d3.copy(g.sight.pos), ae);
  d3.copy(pv).applyQuaternion(qa);
  a.add(d3);
  qa.multiply(qb);
  d3.copy(pv).applyQuaternion(qa);
  a.sub(d3);
  a.x += S.px.x * zoomK;
  a.y += S.py.x * lerp(1, 0.35, ae);
  a.z += S.pz.x * lerp(1, 0.74, ae);
  gunG.position.copy(a);
  gunG.quaternion.copy(qa);
  gunG.updateMatrix();
  if (hideE > 0.002) {
    gunG.position.y -= hideE * 0.44;
    gunG.position.x += hideE * 0.07;
    qb.setFromEuler(eu.set(-hideE * 0.7, -hideE * 0.2, hideE * 0.4, 'YXZ'));
    gunG.quaternion.multiply(qb);
    gunG.updateMatrix();
    gunG.visible = hideE < 0.96;
  } else gunG.visible = true;
  // scope breathing moves the real point of aim, dot and bullet stay together
  const scp = z >= 2.2 ? ae : 0,
    swk = scp * 0.002 * g.st.sway * (1 - 0.45 * crouchE) * (1 + clamp(sp, 0, 3) * 0.35);
  swayA.x = (Math.sin(t * 0.71) + 0.5 * Math.sin(t * 1.63 + 2)) * swk;
  swayA.y = (Math.sin(t * 0.93 + 1) + 0.5 * Math.sin(t * 1.37)) * swk;
  animateBones(g, dt);
  placeHands(g, dt);
  optics(g, ae, z);
  // the stock end melts away close to the eye, much further out when aiming over iron sights
  {
    const f = g.U.mat.uniforms.uFade.value,
      ir = g.sight.kind === 'irons' && !g.pistol,
      n = g.relief;
    const e = g.sight.long || g.sight.far ? (g.spec.family === 'ak' ? 0.235 : 0.165) : ir ? n * 0.8 : 0.12;
    f.y = lerp(0.135, e, ae);
    f.x = f.y - 0.01;
    g.fz = damp(g.fz ?? 1, act && !act.soft && !act.keepAds ? 0 : 1, 14, dt);
    f.z = g.pistol ? 0 : g.fz;
  }
  // ---- spread for the crosshair
  const mv = clamp(sp / 4.2, 0, 1.3),
    air = P.grounded ? 0 : 1,
    hs = g.st.spreadHip * (1 + mv * 0.55 + air * 1.6 - 0.22 * crouchE) * (P.spreadMul || 1),
    as = g.st.spreadAds * (1 + mv * 1.3 + air * 5);
  me.spread = lerp(hs, as, smooth(clamp((ae - 0.4) / 0.6, 0, 1))) * (1 + bloom * lerp(0.75, g.st.pellets > 1 ? 0 : 1.1, ae));
  // laser and light
  const dir = d3.set(0, 0, -1).applyQuaternion(G.camera.quaternion);
  if (g.st.laser || g.st.light) {
    a.copy(g.U.lampPos || g.U.muzzle.position).applyMatrix4(gunG.matrix);
    toWorld(a, b);
    const lz = g.st.laser && se < 0.5 && !(act && !act.soft && !act.keepAds) && hideE < 0.1;
    const ld = c
      .set(0, 0, -1)
      .applyQuaternion(qa)
      .applyQuaternion(G.camera.quaternion)
      .lerp(dir, 0.55 + 0.45 * ae)
      .normalize();
    beam.update(dt, lz, lightOn ? g.st.light : 0, b, ld);
    g.U.mat.uniforms.uGlow.value.set(lightOn && g.st.light ? 1 : 0, lz ? 1 : 0);
  } else beam.update(dt, false, 0, a, dir);
  if (heat > 0.35 && G.time - lastShot > 0.1 && G.time - lastShot < 1.6 && Math.random() < dt * 14 * heat) puff(g, 0.75);
  // ---- advance the action
  if (act) {
    act.t += dt;
    const A = act,
      k = A.t / A.dur;
    if (A.clip) while (act === A && A.ei < A.clip.ev.length && A.clip.ev[A.ei][0] <= k) onEv(A.clip.ev[A.ei++][1], g);
    if (act === A && A.t >= A.dur && !(A.two && P.busy)) {
      const nm = A.name;
      act = null;
      if (nm === 'reload') {
        showMag(g, true);
        if (!A.loop) G.emit('reload', { own: true, stage: 'done', pos: G.camera.position });
      }
      if (A.gadget) {
        dropProp();
        hideTools();
      }
      A.done?.();
      if (!act && A.two) act = { fade: 0.22, name: 'fade', t: 0, dur: 0.22, soft: true, from: snapshot() };
    }
  }
  me.busy = busy();
  me.ammo.mag = g.mag;
  me.ammo.reserve = g.reserve;
  me.sprintOut = sprintE;
}
const ZERO = [[0, 0, 0, 0, 0, 0, 0]];
function animateBones(g, dt) {
  const U = g.U,
    k = act?.clip ? act.t / act.dur : 0,
    kb = act?.clip?.b;
  for (const n in g.rest) {
    const o = U.bones[n];
    o.position.copy(g.rest[n]);
    o.rotation.set(0, 0, 0);
    if (kb && kb[n]) {
      sample(kb[n], k, six);
      o.position.x += six[0];
      o.position.y += six[1];
      o.position.z += six[2];
      o.rotation.set(six[3], six[4], six[5]);
      if (n === 'crane') o.rotation.z = six[5];
    }
  }
  if (g.recip) {
    const n = U.bones[g.recip];
    const T = 0.055,
      r = boltT < T ? (boltT < T * 0.4 ? boltT / (T * 0.4) : 1 - (boltT - T * 0.4) / (T * 0.6)) : 0;
    let x = r * g.recipT;
    if (g.spec.family === 'pistol' && g.slideLock && g.mag === 0 && !(act?.name === 'reload' && kb?.slide))
      x = Math.max(x, boltT > T * 0.4 ? g.recipT : x);
    if (g.mag > 0) g.slideLock = false;
    if (!(kb && kb[g.recip])) n.position.z += x;
    if (g.recip === 'slide' && U.bones.barrel) {
      const s = clamp((n.position.z - g.rest.slide.z) / g.recipT, 0, 1);
      U.bones.barrel.rotation.x += s * 0.055;
    }
  }
  if (U.bones.trigger) {
    U.bones.trigger.rotation.x += -trig * 0.32;
  }
  if (U.bones.hammer && g.fam.action === 'revolver') {
    const h = trig > 0.5 ? 0 : 0;
    U.bones.hammer.rotation.x += h;
  }
  if (U.bones.cyl) {
    if (g.cylT !== undefined) {
      g.cylA = damp(g.cylA || 0, g.cylT, 26, dt);
      U.bones.cyl.rotation.z += g.cylA;
    }
  }
  if (act?.clip?.v?.mag) {
    let v = 1;
    for (const [t, s] of act.clip.v.mag) if (k >= t) v = s;
    showMag(g, !!v);
  }
  U.pose();
}
function resolve(g, name, out, side) {
  const T = g.T[name] || (side ? g.T.sup : g.T.grip);
  out.pose = T.pose;
  out.e.fromArray(T.elb || (side ? g.T.sup.elb : g.T.grip.elb));
  if (g.pistol && adsE > 0) {
    const k = clamp(adsE, 0, 1);
    out.e.x = lerp(out.e.x, side ? -0.185 : 0.185, k);
    out.e.y = lerp(out.e.y, -0.36, k);
  } else if (!side && adsE > 0) {
    out.e.y -= 0.03 * adsE;
  }
  out.p.copy(T.pos);
  out.q.copy(T.quat);
  if (T.space === 1) return T;
  if (T.bone) {
    ma.copy(g.U.mat.uniforms.uB.value[T.bone]);
    if (ma.elements[0] || ma.elements[1] || ma.elements[2]) {
      out.p.applyMatrix4(ma);
      out.q.premultiply(qb.setFromRotationMatrix(ma));
    } else {
      ma.copy(g.U.bones[Object.keys(g.U.boneIndex).find(k => g.U.boneIndex[k] === T.bone)].matrix);
      out.p.sub(g.rest.mag || out.p).add(g.U.bones.mag.position);
    }
  }
  out.p.applyMatrix4(gunG.matrix);
  out.q.premultiply(gunG.quaternion);
  return T;
}
const T_run = true,
  P_bobT = () => G.player.bobT || 0;
function placeHands(g, dt) {
  const k = act?.clip ? act.t / act.dur : 0,
    n_sup = !act?.clip;
  for (const s of [0, 1]) {
    const H = hp[s],
      tr = act?.clip ? (s ? act.clip.L : act.clip.R) : null;
    if (act?.two && act.hand?.[s]) {
      const h = act.hand[s];
      H.p.copy(h.p);
      H.q.copy(h.q);
      H.pose.set(h.pose);
      if (h.e) H.e.copy(h.e);
      else H.e.set(s ? -0.24 : 0.24, -0.42, -0.1);
    } else {
      let n0 = s ? 'sup' : 'grip',
        n1 = n0,
        u = 0;
      if (tr) {
        const r = handAt(tr, k);
        n0 = r[0];
        n1 = r[1];
        u = r[2];
      }
      resolve(g, n0, hA, s);
      H.p.copy(hA.p);
      H.q.copy(hA.q);
      H.e.copy(hA.e);
      H.pose.set(hA.pose);
      if (u > 0 && n0 !== n1) {
        resolve(g, n1, hB, s);
        const dd = H.p.distanceTo(hB.p);
        H.p.lerp(hB.p, u);
        H.e.lerp(hB.e, u);
        H.p.y -= Math.sin(u * Math.PI) * Math.min(0.035, dd * 0.16);
        H.q.slerp(hB.q, u);
        const o = Math.sin(u * Math.PI) * Math.min(1, dd * 6);
        for (let i = 0; i < 20; i++) H.pose[i] = lerp(H.pose[i], hB.pose[i], u) * (i < 12 ? 1 - 0.35 * o : 1);
      }
      if (!s && n0 === 'grip' && n1 === 'grip') {
        const on = g.onTrig || 0;
        H.pose[0] = lerp(H.pose[0], g.idxOn[0], on);
        H.pose[1] = lerp(H.pose[1], g.idxOn[1] + trig * 11, on);
        H.pose[2] = lerp(H.pose[2], g.idxOn[2] + trig * 8, on);
        H.pose[12] = lerp(H.pose[12], g.idxSp, on);
      }
    }
    if (g.sight.kind === 'irons' && !g.pistol && adsE > 0) {
      const q = clamp(adsE, 0, 1);
      if (s && n_sup) {
        H.p.y -= (g.sight.long ? 0.034 : 0.016) * q;
      } else if (!s && (g.sight.long || g.spec.family === 'lever')) {
        H.p.y -= 0.052 * q;
        H.p.x += 0.024 * q;
      }
    }
    if (s && g.pistol && !act && sprintE > 0.02 && T_run) {
      const q = smooth(clamp(sprintE * 1.15, 0, 1)),
        w = Math.sin(P_bobT());
      eu.set(0.75 + w * 0.25, -0.35, 0.95, 'YXZ');
      qa.setFromEuler(eu);
      H.p.lerp(a.set(-0.185 + w * 0.012, -0.235 + Math.abs(w) * 0.02, -0.3 + w * 0.105), q);
      H.q.slerp(qa, q);
      H.e.lerp(b.set(-0.27, -0.4, -0.02 + w * 0.05), q);
      for (let i = 0; i < 20; i++) H.pose[i] = lerp(H.pose[i], poseArr.fist[i] * 0.72, q);
    }
    if (s && G.player.downed && (!act?.clip || act.name === 'draw')) {
      // on the floor the left arm props him up, so the pistol is one-handed
      const q = smooth(clamp((G.player.low - 0.4) * 1.8, 0, 1));
      H.p.lerp(a.set(-0.24, -0.4, -0.22), q);
      H.e.lerp(b.set(-0.34, -0.55, 0.02), q);
    }
    if (act?.two && act.from && act.t < 0.13) {
      const q = 1 - smooth(act.t / 0.13),
        F = s ? act.from.L : act.from.R;
      H.p.lerp(F.p, q);
      H.q.slerp(F.q, q);
      H.e.lerp(F.e, q);
      for (let i = 0; i < 20; i++) H.pose[i] = lerp(H.pose[i], F.pose[i], q);
    }
    if (act?.fade) {
      const q = 1 - smooth(act.t / act.dur),
        F = s ? act.from.L : act.from.R;
      H.e.lerp(F.e, q);
      H.p.lerp(F.p, q);
      H.q.slerp(F.q, q);
      for (let i = 0; i < 20; i++) H.pose[i] = lerp(H.pose[i], F.pose[i], q);
    }
    el0.copy(H.e);
    arms.set(s, H.p, H.q, H.pose, el0);
  }
  const L = hp[1];
  if (held) {
    held.position.set(0, -0.03, -0.128).applyQuaternion(L.q).add(L.p);
    held.quaternion.copy(gunG.quaternion);
    if (g.fam.action !== 'revolver') held.quaternion.multiply(qb.setFromEuler(eu.set(g.fam.action === 'break' ? -0.45 : 0.1, 0, 0)));
  }
  if (knock.visible) {
    knock.position.set(0.0, -0.034, -0.078).applyQuaternion(L.q).add(L.p);
    knock.quaternion.copy(L.q).multiply(qb.setFromEuler(eu.set(0, 0, 1.57)));
  }
}
// ------------------------------------------------------------------ two-handed actions
const CH = [0, 1].map(i => ({ p: new V3(), q: new Q4(), pose: new Float32Array(20), e: new V3(i ? -0.25 : 0.25, -0.44, -0.12) })),
  bv = new V3(),
  ty = new V3();
function keyHand(h, K, t) {
  spline(K, t, six);
  h.p.set(six[0], six[1], six[2]);
  h.q.setFromEuler(eu.set(six[3], six[4], six[5], 'YXZ'));
  let k = 1;
  while (k < K.length - 1 && t >= K[k][0]) k++;
  const A = poseArr[K[k - 1][7]],
    B = poseArr[K[k][7]],
    u = smooth(clamp((t - K[k - 1][0]) / (K[k][0] - K[k - 1][0] || 1), 0, 1));
  for (let i = 0; i < 20; i++) h.pose[i] = lerp(A[i], B[i], u);
}
function gripTool(i, tool, y) {
  // fist closed around a handle at height y
  const h = CH[i],
    mx = i ? -1 : 1;
  ma.makeBasis(a.set(0, i ? 1 : -1, 0), b.set(mx, 0, 0), c.crossVectors(a, b));
  h.q.setFromRotationMatrix(ma).premultiply(tool.quaternion);
  d3.set(0, 0.027, 0.078).applyQuaternion(h.q);
  h.p.copy(d3);
  d3.set(0, y, 0).applyQuaternion(tool.quaternion).add(tool.position);
  h.p.add(d3);
  h.pose.set(poseArr.fist);
}
function frameHand(h, tool, x, y, z, fx, fy, fz, nx, ny, nz, pose, k) {
  ty.set(-nx, -ny, -nz).normalize();
  bv.set(-fx, -fy, -fz).normalize();
  a.crossVectors(ty, bv).normalize();
  ty.crossVectors(bv, a);
  ma.makeBasis(a, ty, bv);
  h.q.setFromRotationMatrix(ma).premultiply(tool.quaternion);
  h.p.set(x, y, z).applyQuaternion(tool.quaternion).add(tool.position);
  h.pose.set(poseArr[pose]);
  void k;
}
function twoPose(A, g) {
  const W = A.two,
    lp = W.loop,
    raw = A.t / A.dur,
    k = lp ? (A.t / lp) % 1 : clamp(raw, 0, 1),
    inn = lp ? smooth(Math.min(1, A.t / 0.2)) : 1,
    low = (1 - inn) * -0.34;
  A.hideT = lp ? inn : ramp(W.hide, k);
  A.hand = [CH[0], CH[1]];
  let tool = A.tool || prop;
  const vis = W.vis ? step1(W.vis, k) : 1;
  if (tool) {
    tool.visible = !!vis;
    if (W.tool) {
      spline(W.tool, k, six);
      tool.position.set(six[0], six[1] + low, six[2]);
      tool.quaternion.setFromEuler(eu.set(six[3], six[4], six[5], 'YXZ'));
    }
  }
  if (W.free) {
    gripTool(0, tool, W.hands[0]);
    if (W.one === undefined) gripTool(1, tool, W.hands[1]);
  }
  if (W.hands === 'tablet') {
    frameHand(CH[0], tool, 0.168, -0.098, 0.034, -0.62, 0.74, -0.26, -0.42, -0.18, 0.89, 'over');
    frameHand(CH[1], tool, -0.168, -0.098, 0.034, 0.62, 0.74, -0.26, 0.42, -0.18, 0.89, 'over');
    for (const i of [0, 1]) {
      const q = CH[i].pose;
      q[16] = -34;
      q[17] = 6;
      q[18] = 18 + (Math.sin(A.t * 17 + i * 2) > 0.3 ? 10 : 0);
      q[19] = 14;
    }
  }
  for (const i of [0, 1]) {
    const K = i ? W.L : W.R;
    if (K) {
      keyHand(CH[i], K, k);
      CH[i].p.y += low;
    }
  }
  if (W.keepR) A.hand[0] = null;
  if (W.grip && tool) {
    const h = CH[W.grip === 'L' ? 1 : 0];
    d3.fromArray(W.at).applyQuaternion(h.q);
    tool.position.copy(h.p).add(d3);
    tool.quaternion.copy(h.q);
    if (W.rot) tool.quaternion.multiply(qb.setFromEuler(eu.set(W.rot[0], W.rot[1], W.rot[2], 'YXZ')));
  }
  if (A.pin) {
    const L = CH[1];
    A.pin.visible = k > 0.115 && !!step1(W.pin, k);
    d3.set(0.012, -0.03, -0.15).applyQuaternion(L.q);
    A.pin.position.copy(L.p).add(d3);
    A.pin.quaternion.copy(L.q);
  }
  if (W.ev && !lp) while (A.ei < W.ev.length && W.ev[A.ei][0] <= k) onEv(W.ev[A.ei++][1], g);
}
// ------------------------------------------------------------------ sights
function optics(g, ae, z) {
  const s = g.sight,
    U = g.U.mat.uniforms,
    M = over.mesh,
    vis = !!s.r && s.kind !== 'irons';
  M.visible = vis;
  const AU = arms.mat.uniforms,
    share = () => {
      AU.uLensR.value.copy(U.uLensR.value);
      AU.uLensC.value.copy(U.uLensC.value);
      AU.uLensN.value.copy(U.uLensN.value);
      AU.uLensU.value.copy(U.uLensU.value);
    };
  if (!vis) {
    if (s.iron === 'ring' && ae > 0.3) {
      U.uLensD.value = 0.034;
      U.uLensR.value.set(0.0052, 0.0052, 0, 1);
      a.copy(s.pos);
      a.z += 0.014;
      a.applyMatrix4(gunG.matrix).applyQuaternion(G.camera.quaternion).add(G.camera.position);
      U.uLensC.value.copy(a);
      qa.copy(gunG.quaternion).multiply(qb.copy(g.adsQ).invert());
      b.set(0, 0, -1).applyQuaternion(qa).applyQuaternion(G.camera.quaternion);
      U.uLensN.value.copy(b);
    } else U.uLensR.value.w = 0;
    AU.uLensR.value.w = 0;
    return;
  }
  U.uLensD.value = 9;
  const bm = U.uB.value[s.bone] || ma.identity();
  a.copy(s.pos).applyMatrix4(bm).applyMatrix4(gunG.matrix);
  const wide = z >= 2.2,
    sc = wide ? lerp(2.02, 40, ae > 0.02 ? 1 : 0) : 2.0;
  M.position.copy(a);
  qa.copy(gunG.quaternion).multiply(qb.copy(g.adsQ).invert());
  M.quaternion.copy(qa);
  const r = s.r;
  M.scale.set(wide ? r[0] * sc : r[0] * 2, wide ? r[1] * sc : r[1] * 2, 1);
  M.scale.z = 1;
  if (wide) M.position.z -= 0;
  over.u.uL.value.set(r[0], r[1], s.rect ? 1 : 0, 0);
  const th = Math.tan((G.vmCamera.fov * D) / 2),
    w = Math.tan((G.camera.fov * D) / 2);
  const zz = b.set(0, 0, -1).applyQuaternion(qa);
  over.u.uOff.value.set(swayA.x / w + (zz.x / th) * lerp(1, 0.1, ae), swayA.y / w + (zz.y / th) * lerp(1, 0.1, ae));
  over.u.uM.value.set(KIND[s.kind] || 1, s.mag ? ae : wide ? ae : 0.3 + 0.7 * ae, th, wide ? 1 : 0);
  over.u.uSh.value.set(((a.x + zz.x * 0.02) / r[0]) * 0.5 * ae, (a.y / r[1]) * 0.5 * ae);
  if (g.st.nv) over.u.uRet.value.set(0.25, 1, 0.35);
  else over.u.uRet.value.set(1, 0.07, 0.03);
  // hole through the gun: anything of the weapon seen through the rear lens is skipped so the world shows
  U.uLensR.value.set(r[0] * (wide ? 0.985 : 0.97), r[1] * (wide ? 0.985 : 0.97), s.rect ? 1 : 0, ae > 0.02 || !wide ? 1 : 0);
  b.copy(a).applyQuaternion(G.camera.quaternion).add(G.camera.position);
  U.uLensC.value.copy(b);
  b.set(0, 0, -1).applyQuaternion(qa).applyQuaternion(G.camera.quaternion);
  U.uLensN.value.copy(b);
  b.set(0, 1, 0).applyQuaternion(qa).applyQuaternion(G.camera.quaternion);
  U.uLensU.value.copy(b);
  share();
}
void sg;
