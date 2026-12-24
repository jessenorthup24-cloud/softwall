// The people (and the things they threw or placed) during playback. Bodies are kept in a small pool between replays.
import * as THREE from 'three';
import { G } from '../core/ctx.js';
import { HumanRig } from '../body/rig.js';
import { gunDouble } from '../body/index.js';
import { makeView } from '../dw/body/index.js';
import { Pose } from '../dw/core/pose.js';
import { LAYER_CAST_DYN } from '../core/shadow.js';
import { FS, AT, JOINTS, FINGERS, PARTS, MAXOPS, FL } from './recorder.js';
import { POS } from './world.js';
import { unpackQ } from './stream.js';
import { level } from '../fx/blood.js';
const V = THREE.Vector3,
  Q = THREE.Quaternion,
  CH = 256;
const SEE = [4, 2, 0, 7, 10, 13, 16], // head, chest, hips, hands, feet
  ONE = new V(1, 1, 1),
  ID = new THREE.Matrix4(),
  QI = new Q(),
  M = new THREE.Matrix4(),
  p = new V(),
  q = new Q(),
  q2 = new Q(),
  v = new V(),
  qr = new Q(),
  FZ = new V(0, 0, 1),
  TURN = new Q(0, 1, 0, 0), // their muzzles look down +Z, the flash was made for -Z
  sph = new THREE.Sphere(new V(), 1.6),
  fr = new THREE.Frustum(),
  zero = new Int16Array(FS);
// How people stay readable: a team-colored edge around whoever is in plain sight, and a flat shape where something solid is in the way.
// Both are drawn from the same skeleton. The shape goes in after the house and before the bodies, so bodies never cover each other with it.
const SKIN = (grow, out) => `#include <common>
#include <skinning_pars_vertex>
varying vec3 vN, vV; void main(){ vec3 transformed=position+normal*${grow}; vec3 objectNormal=normal;
#include <skinbase_vertex>
#include <skinnormal_vertex>
#include <skinning_vertex>
vec4 m=viewMatrix*vec4(transformed,1.); vN=mat3(viewMatrix)*objectNormal; vV=-m.xyz; ${out} gl_Position=projectionMatrix*m; }`;
const edgeMat = () =>
  new THREE.ShaderMaterial({
    uniforms: { c: { value: new THREE.Color() } },
    side: THREE.BackSide,
    vertexShader: SKIN('0.', 'm.xyz+=normalize(vN)*clamp(length(m.xyz)*.0022,.006,.05);'),
    fragmentShader: 'uniform vec3 c; varying vec3 vN, vV; void main(){ gl_FragColor=vec4(c,1.); }',
  });
const ghostMat = () =>
  new THREE.ShaderMaterial({
    uniforms: { c: { value: new THREE.Color() }, a: { value: 1 } },
    blending: THREE.CustomBlending,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    depthFunc: THREE.GreaterDepth,
    depthWrite: false,
    vertexShader: SKIN('0.', ''),
    fragmentShader:
      'uniform vec3 c; uniform float a; varying vec3 vN, vV; void main(){ float d=abs(dot(normalize(vN),normalize(vV))); gl_FragColor=vec4(c,a*(.3+.45*(1.-smoothstep(.1,.7,d)))); }',
  });
const range = m => {
  const L = m.geometry.userData.lod;
  if (L) m.geometry.setDrawRange(L[1][0], L[1][1]);
};
class Actor {
  constructor(meta) {
    this.root = new THREE.Group();
    this.root.matrixAutoUpdate = false;
    this.p = new Pose();
    this.human = { id: 'r', seed: meta.seed ?? 1, variant: 'soldier', dress: meta.dress, parent: this.root, out: this.p, state: 'up', hold: null };
    this.view = makeView(this.human);
    this.body = this.view.object;
    this.body.layers.enable(LAYER_CAST_DYN);
    this.body.renderOrder = 10;
    this.skel = this.body.skeleton;
    const mk = (m, o) => {
      const b = new THREE.SkinnedMesh(this.body.geometry, m);
      b.bind(this.skel, ID);
      b.boundingSphere = this.body.boundingSphere; // three.js would work it out from every point there is, other people's clothes included
      b.frustumCulled = false;
      b.matrixAutoUpdate = false;
      b.renderOrder = o;
      b.onBeforeRender = () => range(b);
      this.root.add(b);
      return b;
    };
    this.edge = mk(edgeMat(), 11);
    this.ghost = mk(ghostMat(), 9);
    this.rig = new HumanRig(this); // P and Q in the game's terms: head, chest, hands, feet
    this.P = this.rig.P;
    this.Q = this.rig.Q;
    this.pos = new V();
    this.eye = new V();
    this.gunP = new V();
    this.gunQ = new Q();
    this.flash = -9;
    this.vel = new V();
    this.was = new V();
    const css = getComputedStyle(document.documentElement)
      .getPropertyValue(meta.mine ? '--us' : '--th')
      .trim();
    for (const m of [this.edge, this.ghost]) m.material.uniforms.c.value.set(css || (meta.mine ? '#8cc4ea' : '#ff5140')).convertLinearToSRGB(); // the renderer writes display values
    this.guns = meta.guns.map(g => (g.id ? gunDouble(g.id, this.root) : null));
    for (const g of this.guns) g?.object.traverse(o => (o.renderOrder = 10));
    this.meta = meta;
    this.team = meta.team;
    this.armor = meta.armor ?? 1;
    this.isPlayer = false;
    this.on = false;
  }
  strip() {
    for (const g of this.guns) g?.dispose();
    this.guns = [];
    this.view.dispose();
    this.edge.material.dispose();
    this.ghost.material.dispose();
    this.root.removeFromParent();
  }
  // a, b = stored frames around the moment, k = blend
  pose(a, ao, b, bo, k) {
    this.on = true;
    const j = (o, i) => a[ao + i] + (b[bo + i] - a[ao + i]) * k;
    this.pos.set(j(0, 0) / POS, j(0, 1) / POS, j(0, 2) / POS);
    let y0 = a[ao + 3] / 10000,
      dy = b[bo + 3] / 10000 - y0;
    if (dy > Math.PI) dy -= Math.PI * 2;
    if (dy < -Math.PI) dy += Math.PI * 2;
    this.yaw = y0 + dy * k;
    this.pitch = j(0, 4) / 10000;
    const f = (this.fl = k < 0.5 ? a[ao + 5] : b[bo + 5]);
    this.alive = !!(f & FL.alive);
    this.downed = !!(f & FL.downed);
    this.human.state = this.alive ? 'up' : 'dead';
    this.hp = k < 0.5 ? a[ao + 6] : b[bo + 6];
    this.gi = k < 0.5 ? a[ao + 7] : b[bo + 7];
    this.eye.set(j(0, 8) / POS, j(0, 9) / POS, j(0, 10) / POS);
    this.ads = j(0, 11) / 1000;
    this.crouch = j(0, 12) / 1000;
    const rot = (o, i) => {
        unpackQ(a, ao + i, o);
        unpackQ(b, bo + i, q2);
        if (o.dot(q2) < 0) q2.set(-q2.x, -q2.y, -q2.z, -q2.w);
        o.set(o.x + (q2.x - o.x) * k, o.y + (q2.y - o.y) * k, o.z + (q2.z - o.z) * k, o.w + (q2.w - o.w) * k).normalize();
      },
      T = this.p;
    T.p[0] = this.pos.x + j(0, AT.hips) / 1000;
    T.p[1] = this.pos.y + j(0, AT.hips + 1) / 1000;
    T.p[2] = this.pos.z + j(0, AT.hips + 2) / 1000;
    for (let n = 0, i = AT.q; n < JOINTS.length; n++, i += 3) {
      rot(q, i);
      const m = JOINTS[n] * 4;
      T.q[m] = q.x;
      T.q[m + 1] = q.y;
      T.q[m + 2] = q.z;
      T.q[m + 3] = q.w;
    }
    const fg = this.meta.guns[this.gi]?.f;
    if (fg) for (let n = 0; n < FINGERS.length; n++) for (let a = 0; a < 4; a++) T.q[FINGERS[n] * 4 + a] = fg[n * 4 + a] || (a === 3 ? 1 : 0);
    T.fk();
    this.rig.read(T);
    this.gunP.set(this.pos.x + j(0, AT.gun) / 1000, this.pos.y + j(0, AT.gun + 1) / 1000, this.pos.z + j(0, AT.gun + 2) / 1000);
    rot(this.gunQ, AT.gq);
    const g = this.guns[this.gi];
    if (g) {
      PARTS.forEach((n, i) => (g.m[n] = j(0, AT.part + i) / 1000));
      g.m.magHand = !!(f & FL.mag1);
    }
  }
  // soaked patches at time t, straight from the recording: right after any jump, forwards or back
  stain(E, t) {
    const u = this.body.material.userData.u;
    let n = 0;
    if (level() === 2)
      for (const e of E) {
        if (e.t > t) break;
        const age = t - e.t;
        u.uW.value[e.s].set(e.x, e.y, e.z, e.size * (0.4 + 0.6 * (1 - Math.exp(-age / 7))));
        u.uD.value[e.s].set(e.hole, e.blood, 0.25 + 0.75 * Math.exp(-age / 45), e.run * (1 - Math.exp(-age / 5)));
        u.uG.value[e.s].set(e.gx, e.gy, e.gz, 0);
        n = Math.max(n, e.s + 1);
      }
    u.uN.value = n;
  }
  write(noHead) {
    this.view.update(this.p, 0);
    if (noHead)
      for (const n of [4, 5]) this.view.bones[n].matrixWorld.makeScale(0.001, 0.001, 0.001).setPosition(this.P[3].x, this.P[3].y - 0.08, this.P[3].z); // looking out of his eyes: no head in the way
  }
}
// meshes only, geometry and material shared with the original
export function copy(src) {
  src.updateMatrixWorld(true);
  const g = new THREE.Group(),
    inv = new THREE.Matrix4().copy(src.matrixWorld).invert(),
    add = o => {
      if (!o.isMesh || o.isInstancedMesh) return;
      const m = new THREE.Mesh(o.geometry, o.userData.far || o.material);
      m.matrix.multiplyMatrices(inv, o.matrixWorld);
      m.matrixAutoUpdate = false;
      m.frustumCulled = false;
      m.renderOrder = o.renderOrder;
      m.layers.mask = o.layers.mask;
      m.userData.shadowMat = o.userData.shadowMat;
      g.add(m);
    };
  src.traverse(add);
  return g;
}
export class Cast {
  constructor(rec, side) {
    this.r = rec;
    this.a = rec.ops.map(m => {
      m.mine = m.team === side;
      const a = new Actor(m);
      G.scene.add(a.root);
      return a;
    });
    this.wounds = rec.ops.map((o, i) => rec.ev.filter(e => e.k === 'wound' && e.i === i));
    this.items = rec.items.map(i => ({ i, o: null, at: 0 }));
    this.rims = true;
  }
  close() {
    for (const a of this.a) a.strip();
    for (const i of this.items) i.o?.removeFromParent();
    const x = G.ops.extra;
    if (x) {
      x.blob.count = 0;
      x.tool.visible = x.flashM.visible = false;
    }
  }
  frame(n, i) {
    const f = this.r.idx[n * MAXOPS + i];
    return f ? f - 1 : -1;
  }
  // first = index of the person whose eyes the camera uses, or -1
  update(t, n, k, first, cam) {
    const r = this.r,
      x = G.ops.extra,
      n2 = Math.min(r.n - 1, n + 1);
    M.multiplyMatrices(cam.projectionMatrix, M.copy(cam.matrixWorld).invert());
    fr.setFromProjectionMatrix(M);
    this.fr = (this.fr || 0) + 1;
    const jump = !this.eye || this.eye.distanceToSquared(cam.position) > 0.36;
    if (jump) (this.eye ||= new V()).copy(cam.position);
    let bn = 0,
      tn = 0,
      fn = 0;
    this.a.forEach((a, i) => {
      const f = this.frame(n, i);
      let g = this.frame(n2, i);
      if (f < 0) {
        a.on = a.root.visible = false;
        return;
      }
      if (g < 0) g = f;
      const A = r.blocks[(f / CH) | 0] || zero,
        B = r.blocks[(g / CH) | 0] || zero;
      a.pose(A, (f % CH) * FS, B, (g % CH) * FS, k);
      sph.center.copy(a.P[0]);
      const vis = i === first || fr.intersectsSphere(sph),
        mark = a.alive && i !== first && (this.rims === true || this.rims === i);
      // who is fully in the open needs no shape, who is fully hidden needs nothing but the shape
      if (vis && ((this.fr + i) % 5 === 0 || a.sight === undefined || jump)) {
        let c = 0;
        if (i === first || cam.position.distanceToSquared(a.P[0]) < 9) c = 1;
        else for (const n of SEE) if (G.world.los(cam.position, a.P[n])) c++;
        a.sight = c;
      }
      const near = vis && (a.sight > 0 || (!mark && a.sight === undefined));
      a.root.visible = true;
      a.body.visible = near;
      a.ghost.visible = vis && mark && a.sight < SEE.length;
      a.edge.visible = near && mark && !this.plain;
      a.ghost.material.uniforms.a.value = a.downed ? 0.6 : 1;
      a.isPlayer = i === first; // from inside his own eyes nothing sprays into the lens
      if (near) a.stain(this.wounds[i], t);
      if (vis) a.write(i === first);
      a.guns.forEach((o, j) => {
        if (!o) return;
        const on = (o.object.visible = near && j === a.gi);
        if (on) {
          o.object.position.copy(a.gunP);
          o.object.quaternion.copy(a.gunQ);
          o.draw();
        }
      });
      if (!near || !x) return;
      if (bn < MAXOPS && i !== first) {
        const rag = a.fl & FL.rag,
          c = rag ? a.P[0] : a.pos,
          y = rag ? G.world.floorAt(c.x, c.z, c.y + 0.1) : c.y;
        if (isFinite(y)) x.blob.setMatrixAt(bn++, M.compose(p.set(c.x, y + 0.012, c.z), QI, v.set(rag ? 1.35 : 1, 1, rag ? 1.35 : 1)));
      }
      if (a.fl & FL.tool && tn < MAXOPS) x.tool.setMatrixAt(tn++, M.compose(a.P[7], a.Q[7], ONE));
      if (t >= a.flash && t < a.flash + 0.05 && fn < MAXOPS) {
        const z = a.guns[a.gi]?.def.m.muzzle || [0, 0.05, 0.5];
        p.set(z[0], z[1], z[2]).applyQuaternion(a.gunQ).add(a.gunP);
        const s = a.big ? 1.5 : 1;
        x.flashM.setMatrixAt(fn++, M.compose(p, q.copy(a.gunQ).multiply(TURN).multiply(qr.setFromAxisAngle(FZ, a.flashR)), v.set(s, s, s)));
      }
    });
    if (x) {
      const set = (m, c) => {
        m.visible = c > 0;
        m.count = c;
        if (c) m.instanceMatrix.needsUpdate = true;
      };
      set(x.blob, bn);
      set(x.tool, tn);
      set(x.flashM, fn);
    }
    for (const it of this.items) this.item(it, t);
  }
  item(w, t) {
    const i = w.i,
      on = t >= i.from && t < i.to;
    if (!on) {
      if (w.o) w.o.visible = false;
      return;
    }
    if (!w.o) {
      w.o = copy(i.src);
      w.o.scale.copy(i.s);
      G.scene.add(w.o);
    }
    w.o.visible = true;
    const d = i.d,
      n = d.length / 8;
    let a = w.at < n && d[w.at * 8] <= t ? w.at : 0;
    while (a + 1 < n && d[(a + 1) * 8] <= t) a++;
    w.at = a;
    const o = a * 8,
      e = Math.min(n - 1, a + 1) * 8,
      gap = d[e] - d[o],
      k = gap > 0 ? Math.min(1, Math.max(0, (t - d[o]) / gap)) : 0,
      l = j => d[o + j] + (d[e + j] - d[o + j]) * k;
    w.o.position.set(l(1), l(2), l(3));
    q.set(d[o + 4], d[o + 5], d[o + 6], d[o + 7]);
    q2.set(d[e + 4], d[e + 5], d[e + 6], d[e + 7]);
    w.o.quaternion.copy(q.slerp(q2, k));
  }
  shot(i, t, big, quiet) {
    const a = this.a[i];
    if (!a) return;
    const def = a.guns[a.gi]?.def;
    if (G.tps && def) {
      // the same flash and smoke as in the live match
      const z = def.m.muzzle;
      G.tps.fx.shot(p.set(z[0], z[1], z[2]).applyQuaternion(a.gunQ).add(a.gunP).clone(), new V(0, 0, 1).applyQuaternion(a.gunQ), { ...def.st, suppressed: !!quiet }, def);
      return;
    }
    a.flash = t;
    a.big = big;
    a.flashR = Math.random() * 6;
  }
}
