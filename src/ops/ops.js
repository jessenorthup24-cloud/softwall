// G.ops: spawning, movement body, hit zones, damage, death, rendering and level of detail for every operator.
import * as THREE from 'three';
import { G, clamp, damp, lerp, wrapAngle } from '../core/ctx.js';
import { LAYER_CAST_DYN } from '../core/shadow.js';
import { litMaterial, glowMaterial } from '../core/materials.js';
import { buildModels, LOOKS } from './model.js';
import { Rig, SkinRig, Ragdoll } from './rig.js';
import { Brain, aiTick, aiReset } from './ai.js';
const V = THREE.Vector3,
  ZERO = new V(),
  a = new V(),
  b = new V(),
  c = new V(),
  d = new V(),
  e = new V(),
  ID = new THREE.Matrix4(),
  M = new THREE.Matrix4(),
  S1 = new V(1, 1, 1),
  HID = new THREE.Matrix4().makeScale(0, 0, 0),
  QI = new THREE.Quaternion(),
  sph = new THREE.Sphere(),
  fr = new THREE.Frustum();
export const RADIUS = 0.27,
  STAND = 1.74,
  CROUCH = 1.12,
  LOW = 0.6, // capsule height while downed
  TRADE = { attack: 0.46, defend: 0.4 }; // bot against bot. Attackers walk into held rooms, this keeps rounds even
const headless = typeof document === 'undefined';
let models = null,
  uid = 0,
  blob = null,
  tool = null,
  flashM = null,
  magM = null,
  magDrops = [],
  gunMat = null,
  meshPool = [],
  side = null; // the pistol every downed bot draws: { spec, stats, group }
// zone capsules: [bone a, bone b, radius, zone]; head is a sphere pushed up into the skull
const CAPS = [
  [0, 2, 0.165, 'torso'],
  [2, 3, 0.165, 'torso'],
  [5, 6, 0.066, 'arm'],
  [6, 7, 0.056, 'arm'],
  [8, 9, 0.066, 'arm'],
  [9, 10, 0.056, 'arm'],
  [11, 12, 0.092, 'leg'],
  [12, 13, 0.072, 'leg'],
  [14, 15, 0.092, 'leg'],
  [15, 16, 0.072, 'leg'],
];
const DEF = {
  name: 'Carbine',
  damage: 34,
  headMul: 4,
  rpm: 700,
  auto: true,
  burst: 0,
  pellets: 1,
  spreadHip: 0.035,
  spreadAds: 0.006,
  recoilV: 0.012,
  recoilH: 0.004,
  mag: 30,
  reload: 2.3,
  pen: 1,
  caliber: 1,
  range: [14, 40, 0.6],
  moveMul: 1,
};
const floorFn = (x, z, y) => G.world.floorAt(x, z, y),
  bo = new V(),
  bd = new V(),
  // free floor behind someone lying down, so his legs do not go through the wall
  backFn = (p, f) => G.world.raycast(bo.set(p.x, p.y + 0.2, p.z), bd.copy(f).negate(), 1.35, {})?.dist ?? 1.35;
function boxGun() {
  // stand-in until the arsenal is online
  const g = new THREE.Group(),
    geo = [];
  const add = (w, h2, l, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h2, l), (gunMat ||= litMaterial({ color: 0x3a3d46, gloss: 0.4 })));
    m.position.set(x, y, z);
    g.add(m);
    geo.push(m);
  };
  add(0.045, 0.08, 0.34, 0, 0.055, -0.08);
  add(0.036, 0.05, 0.24, 0, 0.06, -0.36);
  add(0.018, 0.018, 0.18, 0, 0.065, -0.54);
  add(0.036, 0.1, 0.04, 0, -0.02, 0.01);
  add(0.03, 0.15, 0.06, 0, -0.05, -0.12);
  add(0.036, 0.09, 0.2, 0, 0.03, 0.19);
  add(0.03, 0.035, 0.1, 0, 0.115, -0.06);
  const s = (x, y, z) => {
    const o = new THREE.Object3D();
    o.position.set(x, y, z);
    g.add(o);
    return o;
  };
  g.userData = { muzzle: s(0, 0.065, -0.64), handR: s(0, -0.02, 0.01), handL: s(0, 0.035, -0.34), sight: { pos: new V(0, 0.13, -0.06) } };
  return g;
}
const gunCache = new Map();
async function loadGun(spec) {
  const A = G.arsenal;
  if (!A || A.stub || !spec || !A.buildGun) return null;
  const key = JSON.stringify(spec);
  let p = gunCache.get(key);
  if (!p) {
    p = Promise.resolve(A.buildGun(spec, { lod: 1 }));
    gunCache.set(key, p);
    if (gunCache.size > 40) gunCache.delete(gunCache.keys().next().value);
  }
  return await p;
}
function cloneGun(src) {
  // meshes only, geometry and material shared (Object3D.clone would serialise userData textures)
  src.updateMatrixWorld(true);
  const g = new THREE.Group(),
    inv = new THREE.Matrix4().copy(src.matrixWorld).invert();
  src.traverse(o => {
    if (!o.isMesh || !o.visible) return;
    const m = new THREE.Mesh(o.geometry, o.material);
    m.matrix.multiplyMatrices(inv, o.matrixWorld);
    m.matrixAutoUpdate = false;
    g.add(m);
  });
  return g;
}
function attachGun(op, g0) {
  if (op.gun) op.gun.removeFromParent();
  const src = g0 || boxGun(),
    g = g0 ? cloneGun(g0) : src,
    u = src.userData || {};
  g.updateMatrixWorld(true);
  const at = (o, df) => {
    if (!o) return df.clone();
    if (o.isObject3D) {
      a.setFromMatrixPosition(o.matrixWorld);
      return g.parent ? a.clone() : a.clone();
    }
    if (o.isVector3) return o.clone();
    if (Array.isArray(o)) return new V(...o);
    return o.pos ? at(o.pos, df) : df.clone();
  };
  src.updateMatrixWorld?.(true);
  const R = op.rig.sock;
  R.r.copy(at(u.handR, new V(0, 0, 0)));
  R.l.copy(at(u.handL, new V(0, 0.02, -0.3)));
  op.muzzle.copy(at(u.muzzle, new V(0, 0.06, -0.6)));
  const bb = new THREE.Box3().setFromObject(src);
  R.stock = clamp(isFinite(bb.max.z) ? bb.max.z : 0.25, 0.02, 0.4);
  const si = at(u.sight, new V(0, 0.12, 0));
  R.sight = clamp(si.y, 0.05, 0.2);
  R.len = -bb.min.z;
  R.pistol = (R.stock < 0.12 && R.len < 0.42) || op.spec?.family === 'pistol';
  R.mag.set(0, clamp(bb.min.y * 0.6, -0.17, -0.07), op.spec?.family === 'bullpup' ? 0.1 : R.pistol ? 0 : -0.1);
  if (u.mag?.isVector3) R.mag.copy(u.mag);
  // short weapons: bring the support hand next to the grip
  if (R.l.distanceTo(R.r) > 0.28) R.l.lerp(R.r, 1 - 0.28 / R.l.distanceTo(R.r));
  g.traverse(o => {
    if (o.isMesh) {
      o.frustumCulled = false;
      if (G.q?.shadowDynamic) o.layers.enable(LAYER_CAST_DYN);
    }
  });
  g.userData = {};
  g.visible = false;
  op.gun = g;
  op.root.add(g);
}
// a downed bot lets go of his main weapon and draws the pistol. The main weapon keeps its ammo and lies beside him until he is picked up.
function drawPistol(op) {
  if (op.main || op.isPlayer) return;
  const R = op.rig.sock,
    m = (op.main = { gun: op.gun, spec: op.spec, stats: op.stats, ammo: op.ammo, muzzle: op.muzzle.clone(), sock: { ...R, r: R.r.clone(), l: R.l.clone(), mag: R.mag.clone() } });
  if (m.gun) op.lay = letGo(op, m.gun, 0.7);
  op.gun = null;
  op.spec = side?.spec || { family: 'pistol' };
  op.stats = side?.stats || { ...DEF, name: 'Pistol', cls: 'pistol', damage: 26, auto: false, rpm: 330, mag: 12, reload: 1.9 };
  op.ammo = op.stats.mag || 12;
  attachGun(op, side?.group || null);
  op.drawT = G.time + 0.5;
}
function takeMain(op) {
  const m = op.main;
  if (!m) return;
  op.gun?.removeFromParent();
  Object.assign(op, { gun: m.gun, spec: m.spec, stats: m.stats, ammo: m.ammo, main: null, lay: null, drawT: 0 });
  op.muzzle.copy(m.muzzle);
  Object.assign(op.rig.sock, m.sock);
  if (m.gun) op.pick = { t: 0, p: m.gun.position.clone(), q: m.gun.quaternion.clone() };
}
function makeBody(look) {
  const mesh = meshPool.pop() || new THREE.SkinnedMesh(look.geometry, models.material);
  mesh.geometry = look.geometry;
  mesh.bindMode = THREE.DetachedBindMode;
  if (!mesh.skeleton) mesh.bind(new SkinRig(), ID);
  mesh.frustumCulled = false;
  mesh.layers.enable(LAYER_CAST_DYN);
  mesh.matrixAutoUpdate = false;
  mesh.visible = false;
  return mesh;
}

export const ops = {
  list: [],
  LOOKS,
  models: () => models,
  timing: { ai: 0, anim: 0, n: 0 },
  drawPistol,
  takeMain,
  // built once before the first round, so nobody waits for a pistol when he drops
  async loadSide() {
    if (side || !G.arsenal || G.arsenal.stub) return;
    const spec = G.arsenal.defaultSpec('pistol'),
      stats = { ...G.arsenal.stats(spec) };
    side = { spec, stats, group: await loadGun(spec) };
  },
  init() {
    models = buildModels();
    if (headless) return;
    const g = new THREE.CircleGeometry(0.44, 10).rotateX(-Math.PI / 2);
    blob = new THREE.InstancedMesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        vertexShader: 'varying vec2 u; void main(){ u=uv*2.-1.; gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.); }',
        fragmentShader: 'varying vec2 u; void main(){ float k=1.-dot(u,u); gl_FragColor=vec4(.03,.02,.05,smoothstep(0.,.9,k)*.5); }',
      }),
      12,
    );
    blob.frustumCulled = false;
    blob.renderOrder = 1;
    G.scene.add(blob);
    tool = new THREE.InstancedMesh(toolGeo(), litMaterial({ vertexColors: true, gloss: 0.5 }), 10);
    tool.frustumCulled = false;
    G.scene.add(tool);
    tool.visible = false;
    magM = new THREE.InstancedMesh(magGeo(), litMaterial({ vertexColors: true, gloss: 0.45 }), 16);
    magM.frustumCulled = false;
    magM.visible = false;
    G.scene.add(magM);
    flashM = new THREE.InstancedMesh(
      flashGeo(),
      glowMaterial({
        fragAlbedo:
          'vec2 q=floor((vUv*2.-1.)*8.)/8.; float r=length(q), k=max(0.,1.-r)*max(0.,1.-min(abs(q.x),abs(q.y))*3.2)+max(0.,.42-r)*2.; if(k<.12) discard; alb.rgb=mix(vec3(3.4,1.1,.25),vec3(6.,5.,3.2),clamp(k*1.3,0.,1.)); alb.a=clamp(k*1.6,0.,1.);',
      }),
      10,
    );
    flashM.frustumCulled = false;
    flashM.visible = false;
    G.scene.add(flashM);
    this.extra = { blob, tool, magM, flashM }; // shared little meshes, also used by the replay
  },
  // third-person gun for someone without a drawn body (the player), so the replay can show it
  fitGun(op, spec) {
    loadGun(spec)
      .then(g => {
        if (g && op.root && this.list.includes(op)) attachGun(op, g);
      })
      .catch(x => console.warn('ops gun', x));
  },
  spawn({ team, pos, yaw = 0, name, spec, isPlayer = false, skill = 'veteran', index, look }) {
    const set = models.looks[team],
      n = this.list.filter(o => o.team === team).length,
      lk = look ? set.find(l => l.look.id === look) || set[0] : set[(n + this.seed[team]) % set.length];
    let stats = null;
    try {
      stats = G.arsenal.stats?.(spec);
    } catch (x) {
      console.warn('ops stats', x);
    }
    if (!stats || !stats.damage) stats = DEF;
    const op = {
      id: ++uid,
      team,
      name: name || lk.look.name,
      callsign: lk.look.name,
      look: lk.look.id,
      hp: 100,
      maxHp: 100,
      armor: lk.look.torso === 'heavy' ? 0.85 : lk.look.torso === 'carrier' ? 0.93 : 1,
      alive: true,
      pos: new V(pos.x ?? pos[0], pos.y ?? pos[1], pos.z ?? pos[2]),
      yaw,
      pitch: 0,
      eye: new V(),
      vel: new V(),
      spec,
      stats,
      isPlayer,
      skill,
      index,
      crouch: 0,
      lean: 0,
      state: 'idle',
      visible: false,
      slow: 1,
      spotted: 0,
      kills: 0,
      grounded: true,
      aimUp: 1,
      ads: 0,
      sprint: false,
      job: null,
      stunT: 0,
      stagger: 0,
      ammo: stats.mag || 30,
      rig: new Rig(),
      ragdoll: null,
      muzzle: new V(0, 0.06, -0.6),
      gunW: new V(),
      animPos: new V(),
      animDt: 0,
      visT: 0,
      occ: true,
      root: null,
      body: null,
      gun: null,
      brain: null,
      vault: null,
      stride: 0,
      surface: 'wood',
      want: new V(),
      wantCrouch: 0,
      wantLean: 0,
      bs: new THREE.Sphere(new V(), 1.35),
    };
    op.eye.copy(op.pos).y += 1.62;
    op.rig.place(op.pos, yaw);
    op.animPos.copy(op.pos);
    op.root = new THREE.Group();
    op.root.matrixAutoUpdate = false;
    if (!isPlayer) {
      op.body = makeBody(lk);
      op.root.add(op.body);
      op.rig.skel = op.body.skeleton;
      attachGun(op, null);
      loadGun(spec)
        .then(g => {
          if (g && op.root && !op.main && this.list.includes(op)) attachGun(op, g);
        })
        .catch(x => console.warn('ops gun', x));
      op.brain = new Brain(op);
      G.scene?.add(op.root);
    }
    this.list.push(op);
    this.animate(op, 1 / 60, true);
    return op;
  },
  seed: { attack: 0, defend: 0 },
  clear() {
    for (const o of this.list) {
      o.root?.removeFromParent();
      if (o.body) {
        o.body.removeFromParent();
        meshPool.push(o.body);
        o.body = null;
      }
      o.gun = null;
    }
    this.list.length = 0;
    magDrops.length = 0;
    this.seed.attack = (Math.random() * 6) | 0;
    this.seed.defend = (Math.random() * 6) | 0;
    aiReset();
    if (blob) blob.count = 0;
  },
  // ---- hit test. The pose may be a few frames old on distant bodies, so the ray is shifted by how far they moved since.
  hitR: { op: null, zone: '', dist: 0, point: new V(), normal: new V() },
  raycast(o, dir, max = 100, ignore) {
    let best = max,
      hit = null,
      zn = '';
    const R = this.hitR;
    for (const op of this.list) {
      if (op === ignore || !op.alive) continue;
      const low = op.rig.dn > 0.4;
      a.set(op.pos.x - o.x, op.pos.y + (low ? 0.25 : op.crouch > 0.5 ? 0.6 : 0.92) - o.y, op.pos.z - o.z);
      const tc = a.dot(dir),
        r2 = a.lengthSq() - tc * tc;
      if (r2 > (low ? 1.9 : 1.32) || tc < -1.4 || tc - 1.4 > best) continue;
      const P = op.rig.P,
        sx = o.x - op.pos.x + op.animPos.x,
        sy = o.y - op.pos.y + op.animPos.y,
        sz = o.z - op.pos.z + op.animPos.z;
      e.set(sx, sy, sz);
      b.set(0, 0.105, -0.012).applyQuaternion(op.rig.Q[4]).add(P[4]);
      let t = raySphere(e, dir, b, 0.15);
      if (t >= 0 && t < best) {
        best = t;
        hit = op;
        zn = 'head';
        R.normal.copy(e).addScaledVector(dir, t).sub(b).normalize();
      }
      for (const [i, j, r, z] of CAPS) {
        t = rayCapsule(e, dir, P[i], P[j], r);
        if (t >= 0 && t < best) {
          best = t;
          hit = op;
          zn = z;
          R.normal.copy(capN);
        }
      }
    }
    if (!hit) return null;
    R.op = hit;
    R.zone = zn;
    R.dist = best;
    R.point.copy(o).addScaledVector(dir, best);
    return R;
  },
  damage(op, h) {
    if (!op || !op.alive || !(h.amount > 0)) return { killed: false };
    if (op.downed && G.downed.shielded(op, h)) return { killed: false };
    let amt = h.amount * (h.zone === 'head' ? 1 : op.armor);
    if (h.shooter && h.shooter !== op && h.shooter.team === op.team && !h.blast) amt *= h.shooter.isPlayer ? 0.5 : 0.15;
    if (h.zone === 'head' && !h.blast && h.amount > 40 && h.shooter?.team !== op.team) amt = Math.max(amt, 101);
    const sh = h.shooter;
    if (sh && !sh.isPlayer && !h.blast) {
      if (!op.isPlayer) amt = Math.min(amt * TRADE[sh.team], 48);
      else if (h.zone === 'head' && G.match.cfg?.difficulty !== 'elite') amt = Math.min(amt, G.match.cfg?.difficulty === 'recruit' ? 38 : 62);
    } // bots trade slowly with each other so the player decides fights; no cheap one-taps on the player below elite

    op.hp -= amt;
    op.lastHit = { t: G.time, dir: h.dir ? (op.lastHitDir ||= new V()).copy(h.dir) : null, shooter: h.shooter };
    const dir = h.dir || ZERO;
    if (!op.isPlayer) {
      op.rig.flinch(h.zone, dir, amt);
      if (amt > 45 || h.blast) op.stagger = Math.max(op.stagger, h.blast ? 0.8 : 0.38);
      if (h.zone === 'leg') op.limp = G.time + 2.2;
      op.brain?.onHurt(h, amt);
    } else G.emit('playerHurt', { amount: amt, dir: h.dir, shooter: h.shooter });
    if (op.hp > 0) return { killed: false };
    if (!op.downed && G.downed?.take?.(op, h, amt)) return { killed: false, downed: true };
    this.kill(op, h);
    return { killed: true };
  },
  // the end of it: body goes limp and opKilled goes out. h.bled: nobody shot him now, he ran out of time.
  kill(op, h) {
    const down = !!op.downed,
      dir = h.dir || ZERO,
      by = op.dn?.by0;
    op.hp = 0;
    op.alive = false;
    op.downed = false;
    op.state = 'dead';
    op.job = null;
    if (!op.isPlayer) {
      const st = h.stats || {},
        pw = h.bled ? 0 : (h.blast ? 5 : h.zone === 'head' ? 3.4 : clamp(2 + (st.damage || 30) * (st.pellets || 1) * 0.02, 2.2, 5)) * (down ? 0.5 : 1);
      this.animate(op, 1 / 60, true);
      op.ragdoll = new Ragdoll(op.rig, op.vel, {
        point: h.point || op.pos,
        dir: d.copy(dir),
        power: pw,
        wide: h.blast || (st.pellets || 1) > 3,
        head: h.zone === 'head',
        low: down,
      });
      op.dieT = G.time;
      if (op.gun) op.fall = letGo(op, op.gun, down ? 0.25 : 1, dir);
    }
    G.emit('opKilled', {
      op,
      shooter: h.shooter,
      zone: h.zone,
      stats: h.stats,
      own: !!h.shooter?.isPlayer,
      wallbang: !!h.wallbang,
      blast: !!h.blast,
      // extras for people who were down first: finish = he was down, bled = he ran out of time, credit = who gets the kill
      finish: down,
      bled: !!h.bled,
      credit: down && by && by.team !== op.team ? by : h.shooter,
    });
  },
  stun(op, sec, kind) {
    if (!op?.alive || op.isPlayer) return;
    op.stunT = Math.max(op.stunT, sec);
    op.stunKind = kind;
    op.brain?.onStun(sec, kind);
  },
  // ---- called by the brain: fire one trigger pull along the current aim
  shoot(op) {
    const st = op.stats,
      sp = lerp(st.spreadHip ?? 0.04, st.spreadAds ?? 0.008, op.ads) * (1 + op.vel.length() * 0.12) + 0.0015,
      cp = Math.cos(op.aimP);
    for (let i = 0; i < (st.pellets || 1); i++) {
      const r = Math.sqrt(Math.random()) * sp,
        t = Math.random() * 6.283,
        y = op.aimY + Math.cos(t) * r,
        p = op.aimP + Math.sin(t) * r;
      c.set(-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p));
      G.ballistics?.fire({ origin: op.eye, dir: c, stats: st, shooter: op, tracerFrom: op.gunW, own: false });
    }
    void cp;
    op.rig.fire(clamp(st.kick || st.recoilV * 60 || 0.8, 0.5, 1.8));
    G.emit('shot', {
      op,
      own: false,
      pos: op.gunW,
      dir: c.set(-Math.sin(op.aimY), Math.sin(op.aimP), -Math.cos(op.aimY)),
      stats: st,
      suppressed: !!st.suppressed,
    });
    if (!st.suppressed && !headless) {
      G.lights.flash(op.gunW, [5, 3.1, 1.3], 5.5, 0.05);
      op.flash = G.time + 0.045;
      op.flashR = Math.random() * 6;
    }
  },
  // ---- body integration: turns brain wishes (want velocity, crouch, lean) into capsule movement
  move(op, dt) {
    if (op.vault) {
      const v = op.vault;
      v.t = Math.min(1, v.t + dt / v.dur);
      const t = v.t,
        s = t * t * (3 - 2 * t);
      op.pos.lerpVectors(v.from, v.to, s);
      const base = lerp(v.from.y, v.to.y, s),
        k = t < 0.45 ? Math.sin(((t / 0.45) * Math.PI) / 2) : Math.cos((((t - 0.45) / 0.55) * Math.PI) / 2);
      op.pos.y = base + Math.max(0, v.top - 0.42 - base) * k;
      op.crouch = damp(op.crouch, 1, 14, dt);
      op.grounded = false;
      if (t >= 1) {
        op.vault = null;
        op.vel.set(v.to.x - v.from.x, 0, v.to.z - v.from.z).setLength(1.8);
        op.grounded = true;
        G.emit('footstep', { op, own: false, pos: op.pos, surface: op.surface, loud: 1 });
      }
      op.eye.copy(op.pos).y += 1.3;
      return;
    }
    const low = op.downed;
    if (low) op.want.clampLength(0, 0.85);
    const st = op.stagger > 0 || op.stunT > 0,
      k = (op.slow ?? 1) * (st ? 0.35 : 1) * (op.limp > G.time ? 0.75 : 1);
    op.vel.x = damp(op.vel.x, op.want.x * k, op.grounded ? 11 : 2, dt);
    op.vel.z = damp(op.vel.z, op.want.z * k, op.grounded ? 11 : 2, dt);
    if (op.stagger > 0) {
      op.stagger -= dt;
      if (op.lastHitDir) {
        op.vel.x += op.lastHitDir.x * dt * 7;
        op.vel.z += op.lastHitDir.z * dt * 7;
      }
    }
    if (!op.grounded) op.vel.y -= 13.5 * dt;
    else if (op.vel.y <= 0) op.vel.y = -0.5;
    op.crouch = damp(op.crouch, op.wantCrouch, 9, dt);
    op.lean = damp(op.lean, op.wantLean, 9, dt);
    const fall = op.vel.y,
      was = op.grounded;
    const r = G.world.moveCapsule(op.pos, RADIUS, low ? LOW : lerp(STAND, CROUCH, op.crouch) - 0.06, op.vel, dt, low ? ML : MO) || MO;
    op.grounded = !!r.grounded;
    op.wall = r.wall || null;
    if (r.surface) op.surface = r.surface;
    if (op.grounded && !was && fall < -3.5) {
      op.rig.land.v -= clamp(-fall * 0.09, 0.2, 1.6);
      G.emit('footstep', { op, own: false, pos: op.pos, surface: op.surface, loud: 1, land: true });
      if (fall < -9.5) this.damage(op, { amount: (-fall - 9) * 9, zone: 'leg', dir: ZERO, shooter: null, fall: true });
    }
    if (op.pos.y < -12) {
      op.pos.y = 0.3;
      op.vel.set(0, 0, 0);
    }
    const sp = Math.hypot(op.vel.x, op.vel.z);
    if (op.grounded && sp > (low ? 0.25 : 0.5)) {
      op.stride += sp * dt;
      const L = sp > 4 ? 1.3 : op.crouch > 0.5 ? 0.8 : 0.95;
      if (op.stride > L) {
        op.stride = 0;
        G.emit('footstep', {
          op,
          own: false,
          pos: op.pos,
          surface: op.surface,
          loud: low ? 0.12 : op.sprint ? 1 : op.crouch > 0.5 ? 0.18 : sp < 1.8 ? 0.3 : 0.55,
        });
      }
    }
    if (op.rig.dn > 0.5) {
      op.eye.set(op.pos.x - Math.sin(op.yaw) * 0.18, op.pos.y + 0.46, op.pos.z - Math.cos(op.yaw) * 0.18);
      return;
    }
    const rx = Math.cos(op.yaw),
      rz = -Math.sin(op.yaw);
    op.eye.set(op.pos.x + rx * op.lean * 0.4, op.pos.y + lerp(1.62, 1.0, op.crouch) - Math.abs(op.lean) * 0.06, op.pos.z + rz * op.lean * 0.4);
  },
  animate(op, dt, force) {
    const r = op.rig,
      i = (op.in ||= {
        pos: op.pos,
        vel: op.vel,
        yaw: 0,
        pitch: 0,
        crouch: 0,
        lean: 0,
        aim: 1,
        ads: 0,
        sprint: false,
        stun: false,
        grounded: true,
        job: null,
        floor: null,
      });
    i.yaw = op.yaw;
    i.pitch = op.pitch;
    i.crouch = op.crouch;
    i.lean = op.lean;
    i.aim = op.isPlayer ? 1 : op.aimUp;
    i.ads = op.ads;
    i.sprint = op.isPlayer ? op.vel.length() > 4.6 : op.sprint;
    i.stun = op.stunT > 0.15 && !op.downed;
    i.down = !!op.downed;
    i.held = !!op.dn?.by;
    i.high = !!op.high;
    i.hurt = op.hp < 34 && !op.isPlayer && !op.downed;
    i.duck = op.duckT > G.time;
    r.w.ready += ((op.ready ?? 1) - r.w.ready) * Math.min(1, dt * 8);
    i.grounded = op.grounded;
    i.job = op.job;
    i.floor = op.visible && !op.isPlayer ? floorFn : null;
    i.back = i.floor && backFn;
    i.lie = op.dn?.lie;
    r.look.ty = op.lookY || 0;
    r.look.tp = op.lookP || 0;
    r.update(dt, i);
    op.animPos.copy(op.pos);
    op.gunW.copy(op.muzzle).applyQuaternion(r.gunQ).add(r.gunPos);
    void force;
  },
  _t: 0,
  update(dt) {
    if (!this.list.length) {
      if (blob) {
        blob.count = 0;
        tool.visible = false;
        flashM.visible = false;
        magM.visible = false;
      }
      return;
    }
    const now = () => performance.now(),
      t0 = now();
    if (!this.frozen) aiTick(dt);
    const t1 = now();
    let mt = 0;
    const cam = G.camera,
      low = G.q?.tier === 'low';
    if (cam && !headless) {
      M.multiplyMatrices(cam.projectionMatrix, M.copy(cam.matrixWorld).invert());
      fr.setFromProjectionMatrix(M);
    }
    let bn = 0,
      tn = 0,
      fn = 0,
      mn = 0;
    if (magM)
      for (let i = magDrops.length - 1; i >= 0; i--) {
        const m = magDrops[i];
        m.t += dt;
        if (m.t > 7) {
          magDrops.splice(i, 1);
          continue;
        }
        if (!m.rest) {
          m.v.y -= 11 * dt;
          m.p.addScaledVector(m.v, dt);
          m.q.multiply(gq.setFromAxisAngle(FX, dt * 9));
          if (m.p.y < m.fy + 0.03) {
            m.p.y = m.fy + 0.02;
            if (m.v.y < -1.2) {
              m.v.multiplyScalar(0.4);
              m.v.y = Math.abs(m.v.y) * 0.6;
            } else {
              m.rest = true;
              m.q.setFromEuler(ge.set(0, Math.random() * 6, Math.PI / 2));
            }
          }
        }
        if (mn < 16) magM.setMatrixAt(mn++, M.compose(m.p, m.q, S1));
      }
    const fno = G.frame;
    for (let n = 0; n < this.list.length; n++) {
      const op = this.list[n];
      if (op.isPlayer) {
        if (op.alive) {
          op.grounded = G.player.grounded;
          if ((fno + n) % 2 === 0) this.animate(op, dt * 2);
          else op.animPos.copy(op.animPos);
        }
        continue;
      }
      if (op.alive) {
        op.stunT = Math.max(0, op.stunT - dt);
        if (!this.frozen) {
          const m0 = now();
          this.move(op, dt);
          mt += now() - m0;
        }
      }
      const dd = headless ? 99 : cam.position.distanceTo(op.pos);
      let vis = false;
      if (!headless) {
        sph.center.copy(op.ragdoll ? op.rig.P[0] : op.pos);
        if (!op.ragdoll) sph.center.y += op.downed ? 0.3 : 0.9;
        sph.radius = op.downed ? 1.4 : 1.2;
        vis = fr.intersectsSphere(sph);
        if (vis && dd > 5 && !this.noOcc) {
          if ((fno + n * 3) % (low ? 7 : 5) === 0) {
            const w = G.world;
            let see = false;
            for (let k = 0; k < 4 && !see; k++) {
              const p = op.rig.P[OCC[k]];
              see = w.los(cam.position, p);
            }
            if (see) op.visT = G.time + 0.3;
            else if (!op.occ) op.visT = 0;
          }
          vis = G.time < op.visT;
        }
      }
      const was = op.visible;
      op.visible = vis;
      op.animDt += dt;
      const every = vis ? (dd < 13 || (!low && dd < 24) ? 1 : 2) : 4;
      if (op.ragdoll) {
        if (op.ragdoll.update(dt) || (vis && !was)) {
          op.animPos.copy(op.pos);
          if (vis) op.rig.write();
        }
      } else if ((fno + n) % every === 0 || (vis && !was)) {
        this.animate(op, op.animDt);
        op.animDt = 0;
        if (vis) {
          if (op.body) op.rig.write();
        }
      }
      if (op.body) op.body.visible = vis;
      const g = op.gun;
      if (g) {
        g.visible = vis && !(op.drawT > G.time && op.alive);
        if (op.fall) physGun(op.fall, dt);
        else if (vis) {
          g.position.copy(op.rig.gunPos);
          g.quaternion.copy(op.rig.gunQ);
          const k = op.pick; // main weapon coming back off the floor into his hands
          if (k) {
            k.t += dt / 0.5;
            if (k.t >= 1) op.pick = null;
            else {
              const u = k.t * k.t * (3 - 2 * k.t);
              g.position.lerpVectors(k.p, op.rig.gunPos, u);
              g.quaternion.slerpQuaternions(k.q, op.rig.gunQ, u);
            }
          }
        }
      }
      if (op.lay) {
        op.lay.g.visible = vis;
        physGun(op.lay, dt);
      }
      if (blob && vis && bn < 12) {
        const p = op.ragdoll ? op.rig.P[0] : op.pos;
        let fy = p.y;
        if (op.ragdoll) {
          if (!op.ragdoll.asleep || op.fy === undefined) op.fy = G.world.floorAt(p.x, p.z, p.y + 0.1);
          fy = op.fy;
        }
        if (isFinite(fy)) {
          const s = op.ragdoll || op.downed ? 1.35 : op.grounded ? 1 : 0.7;
          a.set(s, 1, s);
          b.set(p.x, fy + 0.012, p.z);
          blob.setMatrixAt(bn++, M.compose(b, QI, a));
        }
      }
      if (flashM && vis && op.alive && op.flash > G.time && fn < 10) {
        const k = op.stats.pellets > 1 ? 1.5 : 1;
        flashM.setMatrixAt(fn++, M.compose(op.gunW, fq.copy(op.rig.gunQ).multiply(gq.setFromAxisAngle(FZ, op.flashR)), a.set(k, k, k)));
      }
      if (magM && op.alive && op.rig.magDrop) {
        op.rig.magDrop = false;
        if (vis) {
          if (magDrops.length > 7) magDrops.shift();
          const fy = G.world.floorAt(op.rig.magPos.x, op.rig.magPos.z, op.pos.y + 0.6);
          magDrops.push({
            p: op.rig.magPos.clone(),
            q: op.rig.magQ.clone(),
            v: new V(op.vel.x, -0.4, op.vel.z),
            fy: isFinite(fy) ? fy : op.pos.y,
            t: 0,
            rest: false,
          });
        }
      }
      if (magM && vis && op.alive && op.rig.magT && !op.rig.sock.shell && mn < 16)
        magM.setMatrixAt(
          mn++,
          M.compose(
            a
              .set(0, op.rig.magT === 1 ? -0.03 : 0, 0)
              .applyQuaternion(op.rig.magQ)
              .add(op.rig.magPos),
            op.rig.magQ,
            S1,
          ),
        );
      if (tool && vis && op.rig.toolOn && op.alive && tn < 10) tool.setMatrixAt(tn++, M.compose(op.rig.P[7], op.rig.Q[7], S1));
      if (op.alive && op.rig.hamHit) {
        op.rig.hamHit = false;
        G.audio.play?.('hammer', { pos: op.eye });
        G.emit('noise', { pos: op.pos, loud: 0.6, team: op.team });
      }
    }
    if (blob) {
      blob.count = bn;
      blob.instanceMatrix.needsUpdate = bn > 0;
      magM.visible = mn > 0;
      magM.count = mn;
      if (mn) magM.instanceMatrix.needsUpdate = true;
      flashM.visible = fn > 0;
      flashM.count = fn;
      if (fn) flashM.instanceMatrix.needsUpdate = true;
      tool.visible = tn > 0;
      tool.count = tn;
      tool.instanceMatrix.needsUpdate = tn > 0;
    }
    const t2 = now(),
      T = this.timing;
    T.ai += t1 - t0;
    T.anim += t2 - t1 - mt;
    T.move = (T.move || 0) + mt;
    T.n++;
  },
};
const MO = { step: 0.38 },
  ML = { step: 0.26 },
  OCC = [4, 2, 0, 13],
  capN = new V(),
  u = new V(),
  v = new V(),
  w = new V();
function raySphere(o, dn, ce, r) {
  u.copy(ce).sub(o);
  const t = u.dot(dn),
    q = u.lengthSq() - t * t;
  if (q > r * r) return -1;
  const x = t - Math.sqrt(r * r - q);
  return x < 0 ? (u.lengthSq() < r * r ? 0 : -1) : x;
}
function rayCapsule(o, dn, p, q, r) {
  // closest approach of ray and bone segment, good to a few mm and very cheap
  u.copy(q).sub(p);
  w.copy(o).sub(p);
  const uu = u.lengthSq(),
    ud = u.dot(dn),
    uw = u.dot(w),
    dw = dn.dot(w),
    den = uu - ud * ud;
  let s = den > 1e-6 ? (uw - ud * dw) / den : 0;
  s = clamp(s, 0, 1);
  let t = s * ud - dw;
  if (t < 0) return -1;
  v.copy(p).addScaledVector(u, s);
  const k = raySphere(o, dn, v, r);
  if (k >= 0) capN.copy(o).addScaledVector(dn, k).sub(v).normalize();
  return k;
}
// a gun that nobody holds any more: { g mesh, v velocity, s spin, rest, tilt }
function letGo(op, g, k = 1, dir = ZERO) {
  g.position.copy(op.rig.gunPos);
  g.quaternion.copy(op.rig.gunQ);
  const n = () => (Math.random() - 0.5) * k;
  return {
    g,
    v: new V(op.vel.x + dir.x * 0.8 * k + n(), 1.6 * k, op.vel.z + dir.z * 0.8 * k + n()),
    s: new V(n() * 6, n() * 6, n() * 6),
    rest: false,
    tilt: Math.random() < 0.5 ? 1 : -1,
  };
}
const fq = new THREE.Quaternion(),
  FZ = new V(0, 0, 1),
  FX = new V(1, 0.3, 0).normalize();
function flashGeo() {
  const p = [],
    u = [],
    q = (A, B2, c0) => {
      const c = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([x, y]) => A.map((v, i) => v * x + B2[i] * y + c0[i]));
      for (const i of [0, 1, 2, 0, 2, 3]) {
        p.push(...c[i]);
        u.push(
          ...[
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
          ][i],
        );
      }
    };
  q([0.13, 0, 0], [0, 0.13, 0], [0, 0, -0.03]);
  q([0, 0, -0.2], [0.08, 0, 0], [0, 0, -0.12]);
  q([0, 0, -0.2], [0, 0.08, 0], [0, 0, -0.12]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  return g;
}
const gq = new THREE.Quaternion(),
  ge = new THREE.Euler(0, 0, 0, 'YXZ');
function physGun(f, dt) {
  const g = f.g;
  if (f.rest) return;
  f.v.y -= 11 * dt;
  a.copy(f.v).multiplyScalar(dt);
  const L = a.length();
  b.copy(a).divideScalar(L || 1);
  const h = G.world.raycast(g.position, b, L + 0.05, {});
  if (h) {
    if (h.normal.y > 0.6) {
      g.position.y = h.point.y + 0.035;
      if (f.v.y < -2.2) {
        f.v.y *= -0.25;
        f.v.x *= 0.5;
        f.v.z *= 0.5;
        f.s.multiplyScalar(0.4);
      } else {
        f.rest = true;
      }
    } else {
      const vn = f.v.dot(h.normal);
      f.v.addScaledVector(h.normal, -1.3 * vn);
    }
  } else g.position.add(a);
  if (!f.rest) {
    g.quaternion.multiply(gq.setFromEuler(ge.set(f.s.x * dt, f.s.y * dt, f.s.z * dt)));
  }
  ge.setFromQuaternion(g.quaternion);
  if (f.rest) {
    ge.x = 0;
    ge.z = (f.tilt * Math.PI) / 2;
    g.quaternion.setFromEuler(ge);
  }
}
function magGeo() {
  const pos = [],
    nor = [],
    col = [],
    uv = [],
    add = (w2, h2, l, x, y, z, k, rx = 0) => {
      const g = new THREE.BoxGeometry(w2, h2, l).rotateX(rx).translate(x, y, z).toNonIndexed();
      pos.push(...g.attributes.position.array);
      nor.push(...g.attributes.normal.array);
      uv.push(...g.attributes.uv.array);
      for (let i = 0; i < g.attributes.position.count; i++) col.push(...k);
    };
  add(0.024, 0.085, 0.056, 0, 0.01, 0, [0.045, 0.047, 0.056]);
  add(0.026, 0.075, 0.058, 0, -0.06, -0.012, [0.035, 0.037, 0.044], 0.22);
  add(0.03, 0.014, 0.066, 0, -0.1, -0.022, [0.02, 0.02, 0.025], 0.22);
  add(0.014, 0.012, 0.036, 0, 0.057, 0, [0.6, 0.4, 0.12]);
  const g = new THREE.BufferGeometry();
  for (const [n, a2, s2] of [
    ['position', pos, 3],
    ['normal', nor, 3],
    ['color', col, 3],
    ['uv', uv, 2],
  ])
    g.setAttribute(n, new THREE.Float32BufferAttribute(a2, s2));
  return g;
}
function toolGeo() {
  // claw hammer held in the right fist
  const pos = [],
    nor = [],
    col = [],
    uv = [],
    add = (w2, h2, l, x, y, z, k) => {
      const g = new THREE.BoxGeometry(w2, h2, l).translate(x, y, z).toNonIndexed();
      pos.push(...g.attributes.position.array);
      nor.push(...g.attributes.normal.array);
      uv.push(...g.attributes.uv.array);
      for (let i = 0; i < g.attributes.position.count; i++) col.push(...k);
    };
  add(0.026, 0.026, 0.3, -0.02, -0.062, -0.12, [0.32, 0.15, 0.06]);
  add(0.034, 0.12, 0.036, -0.02, -0.07, -0.27, [0.2, 0.22, 0.27]);
  add(0.042, 0.035, 0.044, -0.02, -0.14, -0.27, [0.34, 0.36, 0.42]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
G.on('worldChanged', e2 => {
  for (const o of ops.list) {
    if (o.lay) o.lay.rest = false;
    if (o.ragdoll?.asleep) {
      const p = o.rig.P[0];
      if (p.x > e2.min[0] - 1 && p.x < e2.max[0] + 1 && p.z > e2.min[2] - 1 && p.z < e2.max[2] + 1 && p.y > e2.min[1] - 1 && p.y < e2.max[1] + 1.5) {
        o.ragdoll.wake();
        if (o.fall) o.fall.rest = false;
        o.fy = undefined;
      }
    }
  }
});
G.on('explosion', e2 => {
  for (const o of ops.list)
    if (o.ragdoll) {
      const p = o.rig.P[0],
        D = p.distanceTo(e2.pos),
        R = (e2.radius || 3) * 1.6;
      if (D < R) {
        d.copy(p).sub(e2.pos).normalize();
        d.y += 0.5;
        o.ragdoll.push(p, d, 6 * (1 - D / R));
      }
    }
});
/* Menu helper. Returns a Group with .userData.update(dt) and .userData.setGun(group). team 'attack'|'defend', look = id or index. */
export function buildOperatorPreview(team, look = 0, opts = {}) {
  models ||= buildModels();
  const set = models.looks[team],
    lk = typeof look === 'number' ? set[look % set.length] : set.find(l => l.look.id === look) || set[0],
    g = new THREE.Group(),
    body = makeBody(lk);
  body.visible = true;
  body.matrixAutoUpdate = true;
  const fake = { rig: new Rig(), root: g, muzzle: new V(), gun: null };
  fake.rig.skel = body.skeleton;
  g.add(body);
  const inp = {
    pos: new V(),
    vel: new V(),
    yaw: 0,
    pitch: 0,
    crouch: 0,
    lean: 0,
    aim: opts.aim ?? 0,
    ads: 0,
    sprint: false,
    stun: false,
    grounded: true,
    job: null,
    floor: null,
    ...opts.pose,
  };
  fake.rig.place(inp.pos, 0);
  attachGun(fake, opts.gun || null);
  fake.gun.visible = true;
  if (opts.spec && !opts.gun)
    loadGun(opts.spec)
      .then(x => {
        if (x) {
          attachGun(fake, x);
          fake.gun.visible = true;
        }
      })
      .catch(() => {});
  let t = Math.random() * 5;
  g.userData = {
    look: lk.look,
    name: lk.look.name,
    rig: fake.rig,
    input: inp,
    setGun(x) {
      attachGun(fake, x);
      fake.gun.visible = true;
    },
    update(dt) {
      t += dt;
      fake.rig.look.ty = Math.sin(t * 0.5) * 0.35;
      fake.rig.look.tp = Math.sin(t * 0.31) * 0.08;
      fake.rig.update(dt, inp);
      fake.rig.write();
      fake.gun.position.copy(fake.rig.gunPos);
      fake.gun.quaternion.copy(fake.rig.gunQ);
    },
  };
  for (let i = 0; i < 40; i++) fake.rig.update(1 / 30, inp);
  g.userData.update(1 / 60);
  return g;
}
