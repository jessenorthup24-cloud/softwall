// The guns people hold. The Gunsmith's builds (src/arsenal) and Deadweight's hold (src/dw/weapons) meet here: any build becomes a definition the
// hold understands (weight, recoil, sockets, hand grips) plus a model whose parts it can move. Both games' guns share one coordinate frame, only
// turned round: gun space here is x left, y up, z out of the muzzle, a build is x right, z back, moved by its grip.
import * as THREE from 'three';
import { G, clamp } from '../core/ctx.js';
import { litMaterial } from '../core/materials.js';
import { LAYER_CAST_DYN } from '../core/shadow.js';
import { buildGun, handSockets, gunMaterial } from '../arsenal/build.js';
import { loadFamily } from '../arsenal/assets.js';
import { mine, LITE, FULL } from '../arsenal/pbr.js';
import { key, validate, stats } from '../arsenal/rules.js';
import { STATS } from '../dw/weapons/stats.js';
import { EXTRA } from '../arsenal/families/index.js';
const V3 = THREE.Vector3,
  Q4 = THREE.Quaternion,
  M4 = THREE.Matrix4;
// Deadweight's twenty guns are presets of the same families. They lend their hand grips, weight and recoil to every other build.
const REF = {
  ar: ['m4', 'ar'],
  ak: ['ak', 'akm'],
  br: ['br'],
  bullpup: ['bull'],
  pistol: ['duty', 'tac'],
  revolver: ['rev', 'snub'],
  smg: ['smg'],
  pdw: ['pdw'],
  pump: ['pump', 'field'],
  breakaction: ['coach', 'sxs'],
  lever: ['lever'],
  sniper: ['bolt'],
  amr: ['amr'],
  lmg: ['lmg'],
};
const HOME = {}; // gun of Deadweight -> the family whose preset it is
for (const f in REF) for (const id of REF[f]) HOME[id] ??= f;
for (const f in EXTRA) REF[f] = EXTRA[f].ref;
const ACT = { bolt: 'gas', belt: 'gas', slide: 'slide', pump: 'pump', boltgun: 'bolt', lever: 'lever', break: 'break', revolver: 'revolver' };
const BAR = { underhand: 1, forend: 1, afg: 1, c_clamp: 1, pump_wrap: 1 };
let sock = null, // Deadweight's fitted sockets, by gun id
  refs = null;
const m1 = new M4(),
  m2 = new M4(),
  va = new V3(),
  qa = new Q4(),
  one = new V3(1, 1, 1);
/** source gun space <-> gun space */
const flip = p => [-p.x, p.y, -p.z];
const turnM = m => {
  const e = m.elements;
  // R*M*R with R = diag(-1,1,-1)
  e[1] = -e[1];
  e[4] = -e[4];
  e[6] = -e[6];
  e[9] = -e[9];
  e[12] = -e[12];
  e[14] = -e[14];
  return m;
};
function moved(g, D) {
  // a hand pose moved with the part it holds
  m1.compose(va.fromArray(g.p), qa.fromArray(g.q), one).premultiply(D).decompose(va, qa, new V3());
  return { ...g, p: va.toArray(), q: qa.toArray() };
}
export function setSockets(json) {
  sock = json;
  refs = {};
  for (const f in REF)
    for (const id of REF[f]) {
      const e = sock[id],
        home = HOME[id],
        p = G.arsenal.families[home].presets.find(x => x.id === e.preset);
      if (p) (refs[f] ||= []).push({ id, e, f, home, h: handSockets(p.spec) });
    }
}
const ang = (a, b) => qa.setFromRotationMatrix(a.M).angleTo(new Q4().setFromRotationMatrix(b.M));
const defs = new Map();
/** the definition the hold works with. Needs the family's geometry, so it is made once the model is loaded */
function define(spec, U) {
  const k = key(spec),
    st = U.stats,
    fam = spec.family,
    O = U.grip,
    R = refs[fam],
    H = handSockets(spec);
  // same grip shape first, then the nearest angle
  let r = R[0],
    best = 9;
  for (const x of R) {
    const s = (x.h.r.part === H.r?.part ? 0 : 0.4) + (H.r ? ang(x.h.r, H.r) : 0) + (x.h.l?.s === H.l?.s ? 0 : 0.2);
    if (s < best) {
      best = s;
      r = x;
    }
  }
  const S = STATS[r.id],
    e = r.e,
    act = ACT[st.action] || 'gas';
  const m = { ...e, R: e.R, L: e.L, M: e.M };
  // ---- hands
  if (H.r) {
    const w = refs[EXTRA[fam]?.hand]?.[0] || r, // some take the grip pose from another family than everything else
      D = turnM(m2.copy(H.r.M).multiply(new M4().copy(w.h.r.M).invert())).clone();
    m.R = moved(w.e.R, D);
  }
  const ls = H.l?.s || 'underhand';
  if (ls === 'pistol_support') m.L = moved(e.L, turnM(new M4().copy(H.r.M).multiply(new M4().copy(r.h.r.M).invert())));
  else {
    const same = x => x.h.l && (x.h.l.s === ls || (BAR[ls] && BAR[x.h.l.s]));
    let q = R.find(same) || (ls === 'vwrap' ? refs.ar[1] : refs.ar[0]);
    if (R.includes(r) && same(r)) q = r;
    const a = new V3().setFromMatrixPosition(H.l.M),
      b = new V3().setFromMatrixPosition(q.h.l.M),
      d = flip(a.sub(b));
    if (BAR[ls]) {
      // anywhere along the barrel is fine: keep Deadweight's reach unless the part is shorter, but follow its height
      const z = -H.l.M.elements[14];
      d[0] = 0;
      d[2] = q.f === fam ? Math.min(EXTRA[fam]?.reach || 0, z + 0.02 - q.e.L.p[2]) : clamp(z - 0.06, 0.2, 0.36) - q.e.L.p[2];
    }
    m.L = { ...q.e.L, p: q.e.L.p.map((v, i) => v + d[i]) };
  }
  // ---- sockets of this very build
  const A = U.mesh.geometry.attributes,
    P = A.position.array,
    X = A.aux.array,
    g = i => [-(P[i * 3] + O.x), P[i * 3 + 1] + O.y, -(P[i * 3 + 2] + O.z)],
    box = b => {
      const lo = [9, 9, 9],
        hi = [-9, -9, -9];
      let n = 0;
      for (let i = 0; i < P.length / 3; i++)
        if (b < 0 || X[i * 4] === b) {
          const v = g(i);
          n++;
          for (let j = 0; j < 3; j++) {
            if (v[j] < lo[j]) lo[j] = v[j];
            if (v[j] > hi[j]) hi[j] = v[j];
          }
        }
      return n ? [lo, hi] : null;
    };
  m.bbox = box(-1);
  m.muzzle = flip(va.copy(U.muzzle.position).add(O));
  m.eject = flip(va.copy(U.eject.position).add(O));
  // the glass of its light and of its laser
  for (const [name, cls] of [
    ['lamp', 3],
    ['laser', 4],
  ]) {
    const lo = [9, 9, 9],
      hi = [-9, -9, -9];
    for (let i = 0; i < P.length / 3; i++)
      if (X[i * 4 + 1] === cls) {
        const v = g(i);
        for (let j = 0; j < 3; j++) {
          lo[j] = Math.min(lo[j], v[j]);
          hi[j] = Math.max(hi[j], v[j]);
        }
      }
    if (hi[0] > -9) m[name] = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, hi[2] + 0.004];
  }
  if (U.lampPos && (st.light || st.laser)) m.lamp ||= m.laser || flip(va.copy(U.lampPos).add(O));
  let y0 = 9,
    y1 = -9;
  for (let i = 0; i < P.length / 3; i++) {
    const v = g(i);
    if (v[2] < m.bbox[0][2] + 0.016) {
      y0 = Math.min(y0, v[1]);
      y1 = Math.max(y1, v[1]);
    }
  }
  m.butt = [0, (y0 + y1) / 2, m.bbox[0][2]];
  m.buttH = y1 - y0;
  m.sight = flip(va.copy(U.sight.pos).add(O));
  const M = model(U, O);
  m.parts = { ...e.parts };
  // hinges stay where Deadweight has them, whatever is carried in the hand turns about its own origin
  const own = r.home === fam; // a borrowed pose knows nothing about where this gun has its hinges
  for (const n in M.idx) if (!own || !m.parts[n] || ['mag', 'cyl', 'crane'].includes(n)) m.parts[n] = M.pivot(n);
  if (M.idx.mag && act !== 'pump' && !st.tube) {
    const b = box(U.boneIndex[M.idx.mag]);
    if (b) {
      const low = b[0][1] - (e.magBox?.[0][1] ?? b[0][1]);
      m.magBox = b;
      if (e.M) {
        const at = own ? [0, 0, 0] : m.parts.mag.map((v, i) => v - e.parts.mag[i]);
        m.M = { ...e.M, p: [e.M.p[0] + at[0], e.M.p[1] + (own ? 0 : at[1]) + clamp((low - at[1]) * 0.7, -0.05, 0.07), e.M.p[2] + at[2]] };
      }
    }
  }
  // ---- numbers: Deadweight's weight and kick, bent by what is bolted on
  const base = G.arsenal.families[r.home].presets.find(p => p.id === e.preset),
    b0 = stats(base.spec),
    mass = S.mass + (st.suppressed && !b0.suppressed ? 0.4 : 0) + (st.zoom >= 2.5 && b0.zoom < 2.5 ? 0.45 : 0) + Math.max(0, st.mag - b0.mag) * 0.012,
    rec = S.rec * clamp(st.recoilV / (b0.recoilV || 1), 0.55, 1.6);
  const d = {
    ...S,
    id: 'sw:' + k,
    spec,
    st,
    name: st.name,
    family: e.family,
    preset: e.preset,
    ref: r.id,
    mass,
    rec,
    act,
    cls: S.cls,
    rpm: st.rpm,
    mag: st.mag,
    reserve: st.reserve,
    pellets: st.pellets,
    reload: st.reload,
    shells: !!st.single,
    self: st.self, // a pump gun that also works by itself: in this mode it does (hold.js)
    bolt: EXTRA[fam]?.bolt, // and how far bolt and forend travel
    stroke: EXTRA[fam]?.stroke,
    stop: !!U.rig?.stop, // a slide that stays open on an empty magazine, and a catch that lets it go
    mode: 'semi',
    zoom: st.zoom,
    spread: Math.max(0.0006, st.spreadAds * 0.6),
    hip: clamp(st.spreadHip / Math.max(0.001, st.spreadAds), 1.2, 12),
    supp: st.suppressed,
    coach: fam === 'breakaction' && m.butt[2] > -0.2,
    m,
  };
  return d;
}
// ------------------------------------------------------------------ the model
const NAMES = {
  charge: ['charge', 'bolt'],
  mag: ['mag'],
  slide: ['slide'],
  pump: ['pump'],
  lever: ['leverpivot'],
  hammer: ['hammer'],
  trigger: ['trigger'],
};
Object.assign(NAMES, { barrels: ['barrels'], toplever: ['toplever'], crane: ['crane'], cyl: ['cyl'], eject: ['ejector'], cover: ['cover'] });
function model(U, O) {
  const idx = {};
  for (const n in NAMES) {
    const b = NAMES[n].find(x => U.bones[x]);
    if (b && !(n === 'cover' && U.family === 'ar')) idx[n] = b;
  }
  return {
    idx,
    pivot(n) {
      va.set(0, 0, 0);
      for (let o = U.bones[idx[n]]; o && o !== U.nodes[0]; o = o.parent) va.add(o.userData.rest || o.position);
      return flip(va.add(O));
    },
  };
}
const roundMats = {};
let casingGeo = null;
/** same interface as Deadweight's GunModel, on a Softwall build */
export class HeldGun {
  /** own: the one in front of the player's own eyes, as good as this machine can show it */
  constructor(data, own = false) {
    this.data = data;
    this.stamp = own ? data.stamp || 0 : 0;
    this.sw = true; // already lit by the house
    data.used = (data.used || 0) + 1;
    const root = (this.root = own && data.own ? data.own() : data.make()),
      U = (this.U = root.userData),
      O = U.grip;
    this.object = new THREE.Group();
    this.object.name = 'held';
    root.quaternion.set(0, 1, 0, 0);
    root.position.set(-O.x, O.y, -O.z);
    this.object.add(root);
    const M = model(U, O);
    this.idx = M.idx;
    this.rest = {};
    for (const n in M.idx) {
      const b = U.bones[M.idx[n]];
      b.rotation.order = 'XYZ';
      this.rest[n] = b.userData.rest.clone();
    }
    this.mesh = U.mesh;
    this.mesh.frustumCulled = true;
    if (G.q?.shadowDynamic) this.mesh.layers.enable(LAYER_CAST_DYN);
    this.dirty = true;
    if (U.rig) {
      this.rig = U.rig;
      this.part('slide');
      this.load(1);
    }
    const st = U.stats;
    if (st.light) U.mat.uniforms.uGlow.value.x = 0;
  }
  has(n) {
    return !!this.idx[n];
  }
  /** what a realistic gun does when its slide or its trigger moves, as measured from its own clips (tools/guns/real) */
  works(n, z) {
    const R = this.rig,
      B = this.U.bones,
      turn = (b, a) => b && b.quaternion.set(Math.sin(a / 2), 0, 0, Math.cos(a / 2));
    if (n === 'trigger') {
      const t = clamp(-z / 0.004, 0, 1);
      turn(B.safety, R.safety * Math.min(1, t * 2.5)); // the blade in it goes first
      turn(B.trigger, R.trigger * clamp(t * 1.25 - 0.25, 0, 1));
    } else {
      const k = clamp(-z / 0.036, 0, 1),
        s = k > 0.995 ? R.lock : R.travel * k,
        u = clamp(s / R.free, 0, 1); // the barrel lets go of the slide: back a little and its rear end down
      B.slide.position.z = B.slide.userData.rest.z + s;
      if (B.barrel) {
        turn(B.barrel, R.tilt * u);
        B.barrel.position.z = B.barrel.userData.rest.z + R.back * u;
      }
      turn(B.stop, k > 0.995 && (this.open || !this.live) ? R.stop : 0);
      if (B.chamber) B.chamber.visible = this.live && k < 0.3;
    }
    this.dirty = true;
  }
  /** rounds to be seen in chamber and magazine. open: the catch holds the slide although there are some */
  load(n, open) {
    this.open = open;
    this.live = n === undefined || n > 0;
    if (this.U.bones.rounds) this.U.bones.rounds.visible = this.live;
  }
  part(n, x = 0, y = 0, z = 0, ax = 0, ay = 0, az = 0, s = 1) {
    if (this.rig && (n === 'slide' || n === 'trigger')) return this.works(n, z);
    const k = this.idx[n];
    if (!k) return;
    const b = this.U.bones[k],
      r = this.rest[n],
      a = Math.hypot(ax, ay, az);
    b.position.copy(r);
    if (a > 1e-5) {
      b.quaternion.setFromAxisAngle(va.set(-ax / a, ay / a, -az / a), a);
      const h = n !== 'cyl' && n !== 'crane' && this.data.def.m.parts[n],
        O = this.U.grip;
      if (h && b.parent === this.root) {
        va.set(-h[0] - O.x, h[1] - O.y, -h[2] - O.z); // the hinge, which is not where the part was put on
        b.position.sub(va).applyQuaternion(b.quaternion).add(va);
      }
    } else b.quaternion.set(0, 0, 0, 1);
    b.position.x -= x;
    b.position.y += y;
    b.position.z -= z;
    b.visible = s > 0.01;
    this.dirty = true;
  }
  partAt(n, p, q) {
    const k = this.idx[n];
    if (!k) return;
    const b = this.U.bones[k],
      O = this.U.grip;
    b.position.set(-p[0] - O.x, p[1] - O.y, -p[2] - O.z);
    b.quaternion.set(-q[0], q[1], -q[2], q[3]);
    b.visible = true;
    this.dirty = true;
  }
  /** the cylinder swings out with its crane, spins and throws its rounds */
  revolver(crane, spin, eject, empty) {
    this.part('crane', 0, 0, 0, 0, 0, -crane);
    this.part('cyl', 0, 0, 0, 0, 0, spin);
    this.part('eject', 0, 0, -0.03 * eject, 0, 0, 0, empty ? 0 : 1);
  }
  /** a loose round between the fingers */
  round(on, d, pos, quat) {
    if (!this.rd) {
      if (!on) return;
      casingGeo ||= new THREE.CylinderGeometry(1, 1, 1, 8).rotateX(Math.PI / 2);
      roundMats.brass ||= litMaterial({ color: 0xc89a48, gloss: 0.7 });
      roundMats.hull ||= litMaterial({ color: 0xa8261e, gloss: 0.3 });
      const [ra, l] = d.case,
        r = (this.rd = new THREE.Group()),
        n = d.act === 'revolver' ? 6 : d.act === 'break' ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283,
          k = n > 2 ? 0.013 : n > 1 ? 0.011 : 0,
          m = new THREE.Mesh(casingGeo, d.pellets > 1 ? roundMats.hull : roundMats.brass),
          c = new THREE.Mesh(casingGeo, roundMats.brass);
        m.scale.set(ra, ra, l);
        c.scale.set(ra * 1.06, ra * 1.06, l * 0.28);
        m.position.set(Math.cos(a) * k, Math.sin(a) * k, 0);
        c.position.set(Math.cos(a) * k, Math.sin(a) * k, -l * 0.37);
        r.add(m, c);
      }
      this.object.add(r);
    }
    this.rd.visible = on;
    if (on) {
      this.rd.position.fromArray(pos);
      this.rd.quaternion.fromArray(quat);
    }
  }
  /** call after the parts have moved */
  flush() {
    if (!this.dirty) return;
    this.dirty = false;
    this.U.pose();
  }
  /** 0 solid .. 1 gone: the same dissolve as the body, on all of the gun */
  fade(k) {
    this.mesh.visible = k < 0.99;
    const f = this.U.mat.uniforms.uFade.value;
    if (k > 0.01) f.set(98, 99, k);
    else f.set(0.14, 0.3, 1); // whatever comes right up to the lens
  }
  glow(light, laser) {
    this.U.mat.uniforms.uGlow.value.set(light ? 1 : 0, laser ? 1 : 0);
  }
  dispose() {
    this.data.used--;
    this.object.removeFromParent();
    this.U.dispose();
  }
}
const datas = new Map();
/** spec -> definition, ready to be held */
export async function defOf(spec) {
  spec = validate(spec);
  const id = 'sw:' + key(spec);
  let d = datas.get(id);
  if (!d) {
    d = { id, spec, names: [], ready: false };
    d.p = (async () => {
      const low = G.q?.tier === 'low',
        root = await buildGun(spec, { lod: 0, held: true, low }),
        F = await loadFamily(spec.family);
      d.fam = F;
      d.def = define(spec, root.userData);
      if (F.pbr) {
        const o = await buildGun(spec, { held: true, fine: LITE });
        let first = o;
        d.own = () => {
          const r = first || o.userData.again();
          first = null;
          return r;
        };
      }
      d.names = Object.keys(model(root.userData, root.userData.grip).idx);
      d.spare = root;
      const again = root.userData.again;
      d.make = () => {
        const r = d.spare || again();
        d.spare = null;
        return r;
      };
      d.ready = true;
      defs.set(id, d.def);
      return d.def;
    })().catch(e => {
      datas.delete(id);
      throw e;
    });
    datas.set(id, d);
    if (datas.size > 70)
      for (const [a, b] of datas) {
        if (b.ready && !b.used) {
          datas.delete(a);
          defs.delete(a);
        }
        if (datas.size <= 50) break;
      }
  }
  return d.p;
}
/** what D.arsenal.model offers the hold and the drops */
export const store = {
  GunModel: HeldGun,
  ready: id => (datas.get(id)?.ready ? datas.get(id) : null),
  /** the player holds this one: on a fast machine its full model comes in behind the lite one */
  mine(d) {
    if (!d.own || d.asked || mine() !== FULL) return d.asked;
    return (d.asked = buildGun(d.spec, { held: true, fine: FULL }).then(o => {
      if (o.userData.tris === undefined || !d.fam.full) return;
      let first = o;
      d.own = () => {
        const r = first || o.userData.again();
        first = null;
        return r;
      };
      d.stamp = (d.stamp || 0) + 1;
    }));
  },
  loadModel: id => datas.get(id)?.p || Promise.reject(new Error('unknown gun ' + id)),
  magProp(d) {
    // the loose magazine: same vertices, only the triangles of that part
    if (d.magGeo === undefined) {
      const root = d.make(),
        U = root.userData,
        b = U.boneIndex.mag,
        g = U.mesh.geometry;
      d.magGeo = null;
      if (b !== undefined && d.def.act !== 'pump') {
        const ix = g.index.array,
          ax = g.attributes.aux.array,
          L = [];
        for (let i = 0; i < ix.length; i += 3) if (ax[ix[i] * 4] === b) L.push(ix[i], ix[i + 1], ix[i + 2]);
        const m = (d.magGeo = new THREE.BufferGeometry());
        for (const n of ['position', 'normal', 'uv', 'aux', 'tng']) if (g.attributes[n]) m.setAttribute(n, g.attributes[n]);
        m.setIndex(L);
        const c = d.def.m.magBox;
        d.magC = new V3(-(c[0][0] + c[1][0]) / 2, (c[0][1] + c[1][1]) / 2, -(c[0][2] + c[1][2]) / 2).sub(U.grip);
        m.boundingSphere = new THREE.Sphere(d.magC.clone(), 0.2);
        d.magMat = gunMaterial(d.spec.family, d.fam, d.spec.finish, null);
      }
      d.spare = root;
    }
    if (!d.magGeo) return null;
    const o = new THREE.Group(),
      m = new THREE.Mesh(d.magGeo, d.magMat);
    m.position
      .copy(d.magC)
      .negate()
      .applyQuaternion(qa.set(0, 1, 0, 0));
    m.quaternion.set(0, 1, 0, 0);
    o.add(m);
    return o;
  },
};
export const byId = new Proxy({}, { get: (t, k) => defs.get(k) });
