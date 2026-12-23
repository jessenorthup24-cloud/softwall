// The people (and the things they threw or placed) during playback. Bodies are kept in a small pool between replays.
import * as THREE from 'three';
import { G } from '../core/ctx.js';
import { SkinRig } from '../ops/rig.js';
import { REST, NB } from '../ops/skeleton.js';
import { LAYER_CAST_DYN } from '../core/shadow.js';
import { FS, MAXOPS, FL } from './recorder.js';
import { POS } from './world.js';
import { unpackQ } from './stream.js';
import { blood, level } from '../fx/blood.js';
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
  sph = new THREE.Sphere(new V(), 1.6),
  fr = new THREE.Frustum(),
  zero = new Int16Array(FS);
const pool = [];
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
class Actor {
  constructor() {
    const mt = G.ops.models().material;
    this.root = new THREE.Group();
    this.root.matrixAutoUpdate = false;
    const mk = m => {
      const b = new THREE.SkinnedMesh(new THREE.BufferGeometry(), m);
      b.bindMode = THREE.DetachedBindMode;
      b.frustumCulled = false;
      b.matrixAutoUpdate = false;
      this.root.add(b);
      return b;
    };
    this.body = mk(mt);
    this.empty = this.body.geometry;
    this.skel = new SkinRig();
    this.body.bind(this.skel, ID);
    this.body.layers.enable(LAYER_CAST_DYN);
    this.body.renderOrder = 10;
    this.edge = mk(edgeMat());
    this.edge.bind(this.skel, ID);
    this.edge.renderOrder = 11;
    this.ghost = mk(ghostMat());
    this.ghost.bind(this.skel, ID);
    this.ghost.renderOrder = 9;
    this.guns = [];
    this.P = Array.from({ length: NB }, () => new V());
    this.Q = Array.from({ length: NB }, () => new Q());
    this.pos = new V();
    this.eye = new V();
    this.gunP = new V();
    this.gunQ = new Q();
    this.magP = new V();
    this.magQ = new Q();
    this.flash = -9;
    // what the blood effects read from an operator
    this.rig = { P: this.P, Q: this.Q };
    this.vel = new V();
    this.was = new V();
    this.w = Array.from({ length: blood.NW }, () => new THREE.Vector4(0, -9, 0, 0));
    blood.dress(this.body, this.w);
  }
  dress(meta) {
    const set = G.ops.models().looks[meta.team],
      lk = set.find(l => l.look.id === meta.look) || set[0];
    this.body.geometry = this.edge.geometry = this.ghost.geometry = lk.geometry;
    const css = getComputedStyle(document.documentElement)
      .getPropertyValue(meta.mine ? '--us' : '--th')
      .trim();
    for (const m of [this.edge, this.ghost]) m.material.uniforms.c.value.set(css || (meta.mine ? '#8cc4ea' : '#ff5140')).convertLinearToSRGB(); // the renderer writes display values
    this.guns = meta.guns.map(copy);
    for (const g of this.guns) {
      for (const m of g.children) m.renderOrder = 10;
      this.root.add(g);
    }
    this.meta = meta;
    this.look = meta.look;
    this.armor = meta.armor ?? 1;
    this.isPlayer = false;
    this.vel.set(0, 0, 0);
    this.flash = -9;
    this.on = false;
  }
  strip() {
    for (const g of this.guns) g.removeFromParent();
    this.guns = [];
    this.meta = null;
    this.root.removeFromParent();
    this.body.geometry = this.edge.geometry = this.ghost.geometry = this.empty;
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
    this.hp = k < 0.5 ? a[ao + 6] : b[bo + 6];
    this.gi = k < 0.5 ? a[ao + 7] : b[bo + 7];
    this.eye.set(j(0, 8) / POS, j(0, 9) / POS, j(0, 10) / POS);
    this.ads = j(0, 11) / 1000;
    this.crouch = j(0, 12) / 1000;
    const rel = (o, i) => o.set(this.pos.x + j(0, i) / 1000, this.pos.y + j(0, i + 1) / 1000, this.pos.z + j(0, i + 2) / 1000),
      rot = (o, i) => {
        unpackQ(a, ao + i, o);
        unpackQ(b, bo + i, q2);
        if (o.dot(q2) < 0) q2.set(-q2.x, -q2.y, -q2.z, -q2.w);
        o.set(o.x + (q2.x - o.x) * k, o.y + (q2.y - o.y) * k, o.z + (q2.z - o.z) * k, o.w + (q2.w - o.w) * k).normalize();
      };
    rel(this.gunP, 13);
    rot(this.gunQ, 16);
    if (f & (FL.mag1 | FL.mag2)) {
      rel(this.magP, 19);
      rot(this.magQ, 22);
    }
    for (let n = 0, i = 25; n < NB; n++, i += 6) {
      rel(this.P[n], i);
      rot(this.Q[n], i + 3);
    }
  }
  // soaked patches at time t, straight from the recording: right after any jump, forwards or back
  stain(E, t) {
    for (const v of this.w) v.set(0, -9, 0, 0);
    if (level() < 2) return;
    for (const e of E) {
      if (e.t > t) break;
      this.w[e.s].set(e.x, e.y, e.z, Math.min(e.r, e.r * 0.45 + (t - e.t) * blood.GROW));
    }
  }
  write(noHead) {
    const o = this.skel.boneMatrices;
    for (let n = 0; n < NB; n++) {
      M.compose(this.P[n], this.Q[n], ONE);
      const r = REST[n],
        t = M.elements,
        k = n * 16,
        s = noHead && (n === 3 || n === 4) ? 0 : 1; // looking out of his eyes: no head in the way
      for (let j = 0; j < 12; j++) o[k + j] = t[j] * s;
      for (let j = 0; j < 3; j++) o[k + 12 + j] = t[12 + j] - (t[j] * r[0] + t[4 + j] * r[1] + t[8 + j] * r[2]) * s;
      o[k + 15] = 1;
    }
    this.skel.dirty = true;
  }
}
// meshes only, geometry and material shared with the original
export function copy(src) {
  src.updateMatrixWorld(true);
  const g = new THREE.Group(),
    inv = new THREE.Matrix4().copy(src.matrixWorld).invert(),
    add = o => {
      if (!o.isMesh || o.isInstancedMesh) return;
      const m = new THREE.Mesh(o.geometry, o.material);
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
      const a = pool.pop() || new Actor();
      m.mine = m.team === side;
      a.dress(m);
      G.scene.add(a.root);
      return a;
    });
    this.wounds = rec.ops.map((o, i) => rec.ev.filter(e => e.k === 'wound' && e.i === i));
    this.items = rec.items.map(i => ({ i, o: null, at: 0 }));
    this.rims = true;
  }
  close() {
    for (const a of this.a) {
      a.strip();
      pool.push(a);
    }
    for (const i of this.items) i.o?.removeFromParent();
    const x = G.ops.extra;
    if (x) {
      x.blob.count = 0;
      x.tool.visible = x.magM.visible = x.flashM.visible = false;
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
      mn = 0,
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
        o.visible = near && j === a.gi;
        if (o.visible) {
          o.position.copy(a.gunP);
          o.quaternion.copy(a.gunQ);
        }
      });
      if (!near || !x) return;
      if (bn < 12 && i !== first) {
        const rag = a.fl & FL.rag,
          c = rag ? a.P[0] : a.pos,
          y = rag ? G.world.floorAt(c.x, c.z, c.y + 0.1) : c.y;
        if (isFinite(y)) x.blob.setMatrixAt(bn++, M.compose(p.set(c.x, y + 0.012, c.z), QI, v.set(rag ? 1.35 : 1, 1, rag ? 1.35 : 1)));
      }
      if (a.fl & FL.tool && tn < 10) x.tool.setMatrixAt(tn++, M.compose(a.P[7], a.Q[7], ONE));
      if (a.fl & (FL.mag1 | FL.mag2) && !(a.fl & FL.shell) && mn < 16)
        x.magM.setMatrixAt(
          mn++,
          M.compose(
            p
              .set(0, a.fl & FL.mag1 ? -0.03 : 0, 0)
              .applyQuaternion(a.magQ)
              .add(a.magP),
            a.magQ,
            ONE,
          ),
        );
      if (t >= a.flash && t < a.flash + 0.05 && fn < 10) {
        p.copy(a.muzzle || (a.muzzle = muzzleOf(a.guns[a.gi])))
          .applyQuaternion(a.gunQ)
          .add(a.gunP);
        const s = a.big ? 1.5 : 1;
        x.flashM.setMatrixAt(fn++, M.compose(p, q.copy(a.gunQ).multiply(qr.setFromAxisAngle(FZ, a.flashR)), v.set(s, s, s)));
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
      set(x.magM, mn);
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
  shot(i, t, big) {
    const a = this.a[i];
    if (!a) return;
    a.flash = t;
    a.big = big;
    a.flashR = Math.random() * 6;
    a.muzzle = null;
  }
}
// front end of a gun model: its lowest z
const box = new THREE.Box3(),
  gb = new THREE.Box3();
function muzzleOf(g) {
  box.makeEmpty();
  if (g)
    for (const m of g.children) {
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      box.union(gb.copy(m.geometry.boundingBox).applyMatrix4(m.matrix));
    }
  return new V(0, 0.06, isFinite(box.min.z) ? box.min.z : -0.6);
}
