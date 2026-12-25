// What a gun throws out: flash and the light it casts, sparks, smoke, brass, empty magazines. For everybody's gun, from events.
import * as THREE from 'three';
import { G, clamp } from '../core/ctx.js';
import { litMaterial } from '../core/materials.js';
import { SPR as S } from '../fx/sprites.js';
import { G as D, on, emit } from '../dw/core/ctx.js';
import { store } from './guns.js';
const V = THREE.Vector3,
  R = (a, b) => a + (b - a) * Math.random(),
  a = new V(),
  b = new V(),
  q = new THREE.Quaternion(),
  dq = new THREE.Quaternion(),
  ax = new V(),
  m4 = new THREE.Matrix4(),
  eu = new THREE.Euler(),
  X90 = new THREE.Quaternion().setFromAxisAngle(new V(1, 0, 0), Math.PI / 2);
const near = (p, d) => G.camera.position.distanceToSquared(p) < d * d;
const o_ = { grav: 0, drag: 0, rot: 0, vr: 0, glow: 0, str: 0, fade: 1, floor: -1e9, bounce: 0, curl: 0 };
const put = (p, v, life, s0, s1, spr, c, al, o) =>
  G.fx.add(p.x, p.y, p.z, v.x, v.y, v.z, life, s0, s1, spr, c[0], c[1], c[2], al, Object.assign({ ...o_ }, o));
const ZERO = new V();
/** one shot seen from outside. p: muzzle, d: where the barrel points */
export function shot(p, d, st = {}, def = null, own = false, size = 1) {
  if (!G.fx?.add || !near(p, 55)) return;
  const sup = st.suppressed,
    many = (st.pellets || 1) > 1,
    big = clamp(def ? def.rec / 5 : (st.kick || 1) * 0.62, 0.35, 2.2) * (sup ? 0.3 : st.flashHider ? 0.62 : 1) * size,
    K = 0.4 + 0.6 * clamp((G.q.particles || 400) / 480, 0, 1.2);
  a.copy(p).addScaledVector(d, 0.05);
  const warm = [7.5, 4.4, 1.7];
  // the fireball lasts two frames and never looks the same twice
  if (!sup || Math.random() < 0.4) {
    put(a, ZERO, 0.036, 0.11 * big + 0.02, 0.16 * big + 0.03, S.star, warm, sup ? 0.5 : 1, { glow: 1, rot: R(0, 6.3) });
    put(a, ZERO, 0.03, 0.05 * big + 0.012, 0.06 * big, S.hot, [12, 9.5, 6], 0.9, { glow: 1 });
    put(a, ZERO, 0.045, 0.22 * big, 0.3 * big, S.soft, [2.6, 1.1, 0.35], 0.4, { glow: 1 });
    for (let i = 0; i < 2; i++) {
      b.copy(a).addScaledVector(d, 0.1 * big);
      put(b, ax.copy(d).multiplyScalar(0.01), 0.034, 0.035 * big + 0.01, 0.03 * big, S.spark, warm, 0.9, { glow: 1, str: 26 * big * R(0.8, 1.3) });
    }
    for (let i = many ? 7 : 3; i > 0; i--) {
      const v = G.fx.cone(d, 0.3, R(5, 20));
      if (Math.random() < K) put(p, v, R(0.03, 0.11), 0.004, 0.002, S.spark, [6, 3.4, 1.2], 1, { glow: 1, str: 0.013, drag: 6 });
    }
  }
  // powder gas: a fast jet that stalls, then a slow veil
  for (let i = Math.round((3 + 2 * big) * K); i > 0; i--) {
    const v = G.fx.cone(d, 0.3, R(0.5, 3) * (1 + big * 0.5)),
      g = R(0.62, 0.82);
    v.y += 0.12;
    put(a, v, R(0.35, 0.95), 0.03, R(0.1, 0.24) * (0.7 + big * 0.4), S.puff0 + ((Math.random() * 4) | 0), [g, g * 0.98, g * 0.95], own ? 0.2 : 0.3, {
      drag: 4.6,
      grav: -0.12,
      rot: R(0, 6.3),
      vr: R(-1, 1),
      curl: 0.2,
    });
  }
  if (!sup)
    G.lights.flash(
      b.copy(p).addScaledVector(d, 0.22),
      st.flashHider ? [2.3, 1.5, 0.74] : [4.8, 3.05, 1.35],
      (st.flashHider ? 3.2 : 5) + big,
      0.045,
      own ? 1.6 : 1,
    );
}
// ------------------------------------------------------------------ brass
class Casings {
  constructor(n) {
    this.i = 0;
    const g = new THREE.LatheGeometry(
      [
        [0, -0.5],
        [1.05, -0.5],
        [1.05, -0.46],
        [0.9, -0.44],
        [1, -0.4],
        [1, 0.28],
        [0.72, 0.4],
        [0.72, 0.5],
        [0.6, 0.5],
        [0.6, 0.3],
      ].map(p => new THREE.Vector2(...p)),
      7,
    );
    const M = (this.mesh = new THREE.InstancedMesh(g, litMaterial({ gloss: 0.8, side: THREE.DoubleSide }), n));
    M.count = 0;
    M.frustumCulled = false;
    M.name = 'casings';
    M.setColorAt(0, new THREE.Color(1, 1, 1));
    G.scene.add(M);
    this.a = Array.from({ length: n }, () => ({
      on: false,
      p: new V(),
      v: new V(),
      q: new THREE.Quaternion(),
      w: new V(),
      s: new V(),
      floor: 0,
      n: 0,
      r: 0,
    }));
    this.col = new THREE.Color();
  }
  put(p, v, rot, r, l, color) {
    const c = this.a[this.i];
    c.on = true;
    c.p.copy(p);
    c.v.copy(v);
    c.q.copy(rot);
    c.w.set(R(-30, 30), R(-22, 22), R(-14, 14));
    c.s.set(r, l, r);
    c.n = 0;
    c.r = r;
    // where it comes down: along its arc, then straight; walls stop it early
    ax.set(v.x, 0, v.z);
    const sp = ax.length(),
      w = sp > 0.2 ? G.world.raycast(p, ax.divideScalar(sp), sp * 0.6, {}) : null;
    c.wall = w ? w.dist - 0.02 : 9;
    c.sp = sp;
    c.nx = w ? w.normal.x : 0;
    c.nz = w ? w.normal.z : 0;
    const t = Math.min(sp * 0.5, c.wall * 0.9),
      f = G.world.floorAt(p.x + ax.x * t, p.z + ax.z * t, p.y);
    c.floor = isFinite(f) && f > p.y - 6 ? f : p.y - 6;
    this.mesh.setColorAt(this.i, this.col.set(color));
    this.mesh.instanceColor.needsUpdate = true;
    this.mesh.count = Math.max(this.mesh.count, this.i + 1);
    this.i = (this.i + 1) % this.a.length;
  }
  update(dt) {
    let any = false;
    for (let i = 0; i < this.mesh.count; i++) {
      const c = this.a[i];
      if (!c.on) continue;
      any = true;
      c.v.y -= 9.81 * dt;
      c.p.addScaledVector(c.v, dt);
      if (c.wall < 9 && (c.wall -= Math.hypot(c.v.x, c.v.z) * dt) <= 0) {
        const k = c.v.x * c.nx + c.v.z * c.nz;
        c.v.x -= 1.5 * k * c.nx;
        c.v.z -= 1.5 * k * c.nz;
        c.wall = 9;
      }
      const l = c.w.length();
      if (l > 0.01) c.q.premultiply(dq.setFromAxisAngle(ax.copy(c.w).divideScalar(l), l * dt));
      if (c.p.y < c.floor + c.r && c.v.y < 0) {
        c.p.y = c.floor + c.r;
        c.n++;
        if (c.n < 4) {
          emit('tink', { p: c.p, big: c.r > 0.008, k: c.n });
          G.emit('dw:tink', { p: c.p, big: c.r > 0.008, k: c.n });
        }
        if (Math.abs(c.v.y) < 0.5 || c.n > 6) {
          c.on = false;
          ax.set(0, 1, 0).applyQuaternion(c.q);
          c.q.setFromEuler(eu.set(Math.PI / 2, Math.atan2(ax.x, ax.z), 0, 'YXZ'));
        } else {
          c.v.y *= -R(0.25, 0.5);
          c.v.x = c.v.x * 0.6 + R(-0.4, 0.4);
          c.v.z = c.v.z * 0.6 + R(-0.4, 0.4);
          c.w.set(R(-24, 24), R(-24, 24), R(-24, 24));
        }
      }
      this.mesh.setMatrixAt(i, m4.compose(c.p, c.q, c.s));
    }
    if (any) this.mesh.instanceMatrix.needsUpdate = true;
  }
  clear() {
    this.mesh.count = this.i = 0;
    for (const c of this.a) c.on = false;
  }
}
let cs = null;
/** p, in the frame of the gun: where the player sees that place on his own gun, if it is his */
const seen = (c, p) => (c?.op?.isPlayer && G.eyes?.on ? G.eyes.point([p.x, p.y, p.z], p) : null);
function eject(e) {
  const g = e.gun,
    m = g.m,
    rev = g.act === 'revolver' || g.act === 'break';
  a.fromArray(e.p);
  if (!near(a, 26)) return;
  q.set(e.q[0], e.q[1], e.q[2], e.q[3]);
  if (rev) a.set(R(-0.015, 0.02), -0.01, g.act === 'break' ? 0.02 : (m.parts.cyl?.[2] ?? 0));
  else a.fromArray(m.eject || [-0.024, 0.012, m.mag?.[2] || 0.1]);
  if (!seen(e.char, a)) {
    a.applyQuaternion(q);
    a.x += e.p[0];
    a.y += e.p[1];
    a.z += e.p[2];
  }
  if (rev) b.set(R(-0.3, 0.5), g.act === 'break' ? R(0.6, 1.2) : -0.4, R(-1.4, -0.7));
  else if (g.act === 'lever') b.set(-R(0.3, 0.7), R(1.7, 2.4), R(-0.9, -0.4));
  else b.set(-R(1.7, 3), R(0.9, 1.9), R(-0.7, 0.3));
  b.applyQuaternion(q);
  if (e.v) {
    b.x += e.v.vx || 0;
    b.z += e.v.vz || 0;
  }
  cs.put(a, b, q.multiply(X90), g.case[0], g.case[1], g.pellets > 1 ? 0x9c1f18 : 0xc79a4c);
  if (!rev && Math.random() < 0.5) put(a, ax.copy(b).multiplyScalar(0.2).setY(0.25), 0.35, 0.01, 0.06, S.puff0, [0.7, 0.7, 0.68], 0.16, { drag: 3 });
}
// ------------------------------------------------------------------ magazines that are let go
const mags = [];
function dropMag(h) {
  const g = h.gun,
    data = store.ready(g.id);
  if (!data || !g.m.magBox) return;
  const o = store.magProp(data);
  if (!o) return;
  const B = g.m.magBox;
  q.set(h.oq[0], h.oq[1], h.oq[2], h.oq[3]);
  a.set((B[0][0] + B[1][0]) / 2, (B[0][1] + B[1][1]) / 2 - 0.04, (B[0][2] + B[1][2]) / 2);
  if (seen(h.c, a)) o.position.copy(a);
  else {
    a.applyQuaternion(q);
    o.position.set(a.x + h.op[0], a.y + h.op[1], a.z + h.op[2]);
  }
  o.quaternion.copy(q);
  G.scene.add(o);
  if (mags.length > 7) mags.shift().o.removeFromParent();
  const f = G.world.floorAt(o.position.x, o.position.z, o.position.y);
  mags.push({
    o,
    v: new V(R(-0.3, 0.3) + h.c.root.vx, -0.9, R(-0.3, 0.3) + h.c.root.vz),
    w: new V(R(-4, 4), R(-3, 3), R(-4, 4)),
    f: isFinite(f) ? f : -99,
    t: 0,
    half: Math.max(0.012, (B[1][0] - B[0][0]) / 2),
  });
}
function stepMags(dt) {
  for (const m of mags) {
    if (m.rest) continue;
    m.t += dt;
    m.v.y -= 9.81 * dt;
    m.o.position.addScaledVector(m.v, dt);
    const l = m.w.length();
    if (l > 0.01) m.o.quaternion.premultiply(dq.setFromAxisAngle(ax.copy(m.w).divideScalar(l), l * dt));
    if (m.o.position.y < m.f + m.half + 0.012 && m.v.y < 0) {
      m.o.position.y = m.f + m.half + 0.012;
      if (m.v.y < -1) {
        G.emit('dw:thud', { mag: true, point: m.o.position, speed: -m.v.y });
        m.v.set(m.v.x * 0.5, -m.v.y * 0.22, m.v.z * 0.5);
        m.w.multiplyScalar(0.6);
      } else {
        // flat on its side
        ax.set(0, 1, 0).applyQuaternion(m.o.quaternion);
        const y = Math.atan2(ax.x, ax.z);
        m.o.quaternion.setFromEuler(eu.set(0, y, Math.PI / 2, 'YXZ')).multiply(dq.setFromAxisAngle(ax.set(1, 0, 0), 0));
        m.rest = true;
      }
    }
  }
}
// ------------------------------------------------------------------
let wisp = 0;
export const gunFx = {
  shot,
  init() {
    cs = new Casings({ low: 20, high: 70 }[G.q.tier] || 44);
    this.casings = cs;
    G.on('shot', e => {
      if (!e.pos) return;
      const h = e.op?.human?.hold;
      if (e.barrel) b.set(...e.barrel);
      else b.copy(e.dir);
      if (h) h.heat = Math.min(3, (h.heat || 0) + ((e.stats?.pellets || 1) > 1 ? 0.7 : 0.22));
      if (e.seen && G.replay?.split)
        G.replay.split(
          () => shot(e.pos, b.clone(), e.stats, h?.gun, true),
          () => shot(e.seen, e.dir.clone(), e.stats, h?.gun, true, 0.86 * (1 - 0.55 * (G.gun?.ads || 0)) * (1 - 0.6 * (G.cam3?.scope || 0))),
        );
      else shot(e.pos, b.clone(), e.stats, h?.gun, e.own);
    });
    on('casing', eject);
    on('eject', e => {
      for (let i = 0; i < Math.min(7, e.n); i++) eject(e);
    });
    on('mech', e => {
      const h = e.char?.hold;
      if (e.kind === 'magout' && h?.rl && h.rl.kind !== 'mag' && near(a.fromArray(e.point), 22)) dropMag(h);
    });
  },
  reset() {
    cs?.clear();
    for (const m of mags) m.o.removeFromParent();
    mags.length = 0;
  },
  update(dt) {
    cs.update(dt);
    stepMags(dt);
    // a hot barrel smokes for a while
    wisp -= dt;
    for (const c of D.chars) {
      const h = c.hold;
      if (!h?.heat) continue;
      h.heat = Math.max(0, h.heat - dt * 0.55);
      if (wisp <= 0 && h.heat > 0.5 && h.gun && h.since > 0.12 && h.model?.object.visible) {
        const m = h.muzzle([0, 0, 0]);
        if (!(c.op?.isPlayer && G.eyes?.muzzle(a))) a.set(m[0], m[1], m[2]);
        if (near(a, 14))
          put(
            a,
            b.set(R(-0.03, 0.03), R(0.18, 0.34), R(-0.03, 0.03)),
            R(0.7, 1.4),
            0.01,
            R(0.04, 0.09),
            S.puff0 + ((Math.random() * 4) | 0),
            [0.8, 0.8, 0.8],
            0.08 * Math.min(2, h.heat),
            { drag: 0.6, grav: -0.15, rot: R(0, 6) },
          );
      }
    }
    if (wisp <= 0) wisp = 0.05;
  },
};
