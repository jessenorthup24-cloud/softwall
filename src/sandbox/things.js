// Things that are really there: furniture, crates, barrels, balls, grenades. Each is one rigid body (Jolt, the same world the soldiers' bodies live in) made
// of the parts src/house/props.js describes. A part that is shot off is gone, what hung on it falls off as a thing of its own, and the rest finds a new balance.
// The house and the people do not know about them: src/sandbox/world.js tells them where they are.
import * as THREE from 'three';
import { G, clamp } from '../core/ctx.js';
import { G as D } from '../dw/core/ctx.js';
import { LAYER as PL } from '../dw/physics/world.js';
import { litMaterial } from '../core/materials.js';
import { LAYER_CAST, LAYER_CAST_DYN } from '../core/shadow.js';
import { detached, partShade } from '../destruct/parts.js';
import { LAYERS, LAYER_SURFACE, swatchUV } from '../house/layers.js';
import * as house from '../body/house.js';
const V = THREE.Vector3,
  Q4 = THREE.Quaternion,
  rnd = Math.random,
  R = (a, b) => a + (b - a) * rnd(),
  a = new V(),
  b = new V(),
  c = new V();
export const GRAV = 9.81;
// how heavy a full cubic metre of a part is, roughly: most of them are hollow
const DENSE = { wood: 260, metal: 520, fabric: 90, plastic: 160, paper: 70, glass: 900, concrete: 1500, brick: 1300, tile: 900, electronics: 260, dirt: 900, grass: 60, drywall: 400 },
  GRIP = { metal: 0.45, glass: 0.4, plastic: 0.5, wood: 0.6, fabric: 0.85, paper: 0.6, concrete: 0.8, brick: 0.8, tile: 0.45 },
  SOUND = { wood: 'wood', metal: 'metal', glass: 'glassTick', fabric: 'fabric', plastic: 'plastic', paper: 'fabric', concrete: 'brick', brick: 'brick', tile: 'tile', electronics: 'plastic' };
export const CAP = { low: 40, med: 75, high: 130 };
// a surface only one of the maps has: a plain colour instead
const ALT = { steel: 'slate', red: 'red', rust: 'rust', yellow: 'gold', galv: 'silver', checker: 'iron', hazard: 'gold', planks: 'oak', panel: 'walnut', tarp: 'olive', grate: 'iron', mesh: 'iron', deck: 'oak', rug: 'crimson', copper: 'copper', sand: 'sand' };
const L = n => LAYERS[n] ?? LAYERS.swatch,
  surfOf = n => LAYER_SURFACE[n];
export function fit(parts) {
  return parts.map(p => {
    let uv = p.uv ? (Array.isArray(p.uv) ? p.uv : [p.uv]).filter(u => !u.layer || LAYERS[u.layer] !== undefined) : [];
    const q = { ...p };
    if (LAYERS[p.tex] === undefined) {
      q.tex = 'swatch';
      uv = [...uv, swatchUV(ALT[p.tex] || 'grey', 'all', false)];
    }
    q.uv = uv.length ? (uv.length > 1 ? uv : uv[0]) : undefined;
    return q;
  });
}
export const scaled = (parts, k) => (k === 1 ? parts : parts.map(p => ({ ...p, p: p.p.map(v => v * k), s: p.s.map(v => v * k), hp: (p.hp ?? 30) * k })));
// ---------------------------------------------------------------- how it looks
let mat = null;
export const paint = () => (mat ||= litMaterial({ mapArray: G.surfaces, ...partShade }));
function ballLook(q) {
  const n = q.s[0] > 0.3 ? 20 : 14,
    g = new THREE.SphereGeometry(q.s[0] / 2, n, Math.round(n * 0.7)),
    N = g.attributes.position.count,
    u = q.uv && !Array.isArray(q.uv) ? q.uv : q.uv?.[0],
    r = u?.rect,
    uv = g.attributes.uv,
    lay = new Float32Array(N).fill(L(u?.layer || q.tex)),
    pm = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) {
    // two colours, in slices like a beach ball
    const k = q.tone && Math.floor(uv.getX(i) * 6) % 2 ? q.tone : r;
    if (k) uv.setXY(i, k[0] + (k[2] - k[0]) * 0.5, k[1] + (k[3] - k[1]) * 0.5);
    pm[i * 2] = q.emissive || 0;
    pm[i * 2 + 1] = 1;
  }
  g.translate(q.p[0], q.p[1], q.p[2]);
  g.setAttribute('layer', new THREE.BufferAttribute(lay, 1));
  g.setAttribute('pm', new THREE.BufferAttribute(pm, 2));
  return g;
}
/** the geometry of a list of parts, and the place of each of them */
export function bake(parts) {
  if (parts[0]?.ball) {
    const q = parts[0],
      h = q.s[0] / 2;
    return { geometry: ballLook(q), c: Float32Array.from(q.p), h: Float32Array.from([h, h, h]), B: Float32Array.from([1, 0, 0, 0, 1, 0, 0, 0, 1]), round: [0] };
  }
  return detached(parts, L, surfOf);
}
// ---------------------------------------------------------------- one thing
let uid = 0;
const m4 = new THREE.Matrix4(),
  qa = new Q4(),
  qb = new Q4(),
  AXQ = [null, new Q4().setFromAxisAngle(new V(0, 0, 1), -Math.PI / 2), new Q4(), new Q4().setFromAxisAngle(new V(1, 0, 0), Math.PI / 2)];
export class Thing {
  constructor(o) {
    this.id = ++uid;
    this.item = o.item || {};
    this.name = o.name || this.item.name || 'Thing';
    this.parts = o.parts;
    this.born = G.time;
    this.frag = !!o.frag; // broken off something, the first to be cleared away
    this.boom = o.boom || null; // goes off when it has taken this much
    this.left = o.boom?.hp ?? 0;
    this.fuse = 0;
    this.arm = '';
    this.frozen = false;
    this.make = o.make || null; // a mesh of its own instead of the parts
    this.bounce = o.bounce ?? 0;
    this.grip = o.grip;
    this.massOf = o.mass;
    this.by = o.by || null;
    this.build([...o.pos], [...(o.quat || [0, 0, 0, 1])], o.vel, o.ang);
  }
  build(pos, quat, vel, ang) {
    const K = bake(this.parts),
      n = this.parts.length;
    this.c = K.c;
    this.h = K.h;
    this.B = K.B;
    let m = 0,
      r = 0,
      big = 0,
      surf = 'wood';
    this.solid = [];
    const S = [];
    for (let i = 0; i < n; i++) {
      const p = this.parts[i],
        hx = K.h[i * 3],
        hy = K.h[i * 3 + 1],
        hz = K.h[i * 3 + 2],
        v = 8 * hx * hy * hz * (p.round || p.ball ? (p.ball ? 0.52 : 0.78) : 1),
        w = v * (DENSE[p.surface] || 250) * Math.min(1, Math.pow(0.03 / v, 0.4)), // the bigger, the hollower
        d = Math.hypot(hx, hy, hz);
      m += w;
      if (w > big) {
        big = w;
        surf = p.surface;
      }
      r = Math.max(r, Math.hypot(K.c[i * 3], K.c[i * 3 + 1], K.c[i * 3 + 2]) + d);
      S.push([Math.max(hx, hy, hz) * Math.min(1, Math.min(hx, hy, hz) * 60 + 0.3), i]);
    }
    this.r = r; // about its own origin
    this.mass = clamp(this.massOf || m, 0.15, 900);
    this.surface = surf;
    S.sort((p, q) => q[0] - p[0]);
    for (const [k, i] of S.slice(0, 26)) if (k > 0.02 || !this.solid.length) this.solid.push(i);
    // ---- the body
    const W = D.world,
      J = W.Jolt,
      shape = i => {
        const p = this.parts[i],
          x = Math.max(0.008, K.h[i * 3]),
          y = Math.max(0.008, K.h[i * 3 + 1]),
          z = Math.max(0.008, K.h[i * 3 + 2]);
        if (p.ball) return new J.SphereShapeSettings(x);
        if (p.round) {
          const ax = 'xyz'.indexOf(p.round),
            l = [x, y, z][ax],
            g = Math.max(...[x, y, z].filter((_, j) => j !== ax)) * (p.taper !== undefined ? (1 + p.taper) / 2 : 1);
          return new J.CylinderShapeSettings(l, g, Math.min(0.01, l * 0.3, g * 0.3));
        }
        return new J.BoxShapeSettings(W.v3(x, y, z), Math.min(0.012, Math.min(x, y, z) * 0.3));
      },
      turn = i => {
        const B = K.B,
          j = i * 9,
          p = this.parts[i];
        m4.set(B[j], B[j + 3], B[j + 6], 0, B[j + 1], B[j + 4], B[j + 7], 0, B[j + 2], B[j + 5], B[j + 8], 0, 0, 0, 0, 1);
        qa.setFromRotationMatrix(m4);
        if (p.round) qa.multiply(AXQ['xyz'.indexOf(p.round) + 1]);
        return qa;
      };
    let ss;
    if (this.solid.length === 1) {
      const i = this.solid[0],
        q = turn(i);
      ss = new J.RotatedTranslatedShapeSettings(W.v3(K.c[i * 3], K.c[i * 3 + 1], K.c[i * 3 + 2], 1), W.q4(q.x, q.y, q.z, q.w), shape(i));
    } else {
      ss = new J.StaticCompoundShapeSettings();
      for (const i of this.solid) {
        const q = turn(i),
          s = shape(i);
        ss.AddShape(W.v3(K.c[i * 3], K.c[i * 3 + 1], K.c[i * 3 + 2], 1), W.q4(q.x, q.y, q.z, q.w), s, 0);
      }
    }
    const H = (this.handle = { kind: 'thing', pos: Float32Array.from(pos), quat: Float32Array.from(quat), ppos: Float32Array.from(pos), pquat: Float32Array.from(quat), vel: new Float32Array(3), ang: new Float32Array(3), surface: surf, mass: this.mass, thing: this });
    H.rec = W.makeBody(ss, {
      pos,
      quat,
      mass: this.mass,
      friction: this.grip ?? GRIP[surf] ?? 0.6,
      restitution: this.bounce,
      layer: PL.PROP,
      linDamp: 0.04,
      angDamp: 0.12,
      ccd: this.r < 0.6,
      rec: { handle: H, surface: surf },
    });
    H.body = H.rec.body;
    W.dyn.push(H);
    if (vel || ang) W.setVel(H, vel || [0, 0, 0], ang);
    if (this.frozen) this.hold(true);
    // ---- and what is seen of it
    const was = this.mesh;
    if (this.make) {
      K.geometry.dispose();
      this.mesh = was || this.make();
    } else {
      was?.geometry.dispose();
      this.mesh = was || new THREE.Mesh(K.geometry, paint());
      this.mesh.geometry = K.geometry;
    }
    H.mesh = this.mesh;
    if (!was) {
      this.mesh.traverse(o => o.layers.enable(LAYER_CAST_DYN));
      G.scene.add(this.mesh);
    }
    this.mesh.position.fromArray(pos);
    this.mesh.quaternion.fromArray(quat);
    for (const k of ['pq', 'np']) this[k] = null;
  }
  unbody() {
    if (!this.handle) return;
    for (const w of welds.slice()) if (w.a === this || w.b === this) loosen(w);
    D.world.removeHandle(this.handle);
    this.handle = null;
  }
  remove() {
    if (this.gone) return;
    this.gone = true;
    G.shadow.dirty = true;
    this.unbody();
    this.mesh.removeFromParent();
    if (!this.make) this.mesh.geometry.dispose();
    this.fire?.stop?.();
    const i = things.indexOf(this);
    if (i >= 0) things.splice(i, 1);
  }
  get awake() {
    return !!this.handle?.body.IsActive();
  }
  wake() {
    if (this.handle && !this.frozen) D.world.bi.ActivateBody(this.handle.body.GetID());
  }
  /** nailed to the air, or let go again */
  hold(on) {
    const W = D.world,
      J = W.Jolt,
      id = this.handle.body.GetID();
    this.frozen = on;
    if (on) W.setVel(this.handle, [0, 0, 0], [0, 0, 0]);
    W.bi.SetMotionType(id, on ? J.EMotionType_Kinematic : J.EMotionType_Dynamic, J.EActivation_Activate);
  }
  /** its middle, in the world */
  mid(out = new V()) {
    const H = this.handle,
      m = H.rec.com;
    return out.set(m[0], m[1], m[2]).applyQuaternion(qb.fromArray(H.quat)).add(a.fromArray(H.pos));
  }
  push(j, p) {
    if (this.frozen || !this.handle) return;
    D.world.impulse(this.handle, [j.x, j.y, j.z], [p.x, p.y, p.z]);
  }
  kick(v, spin = 0) {
    if (this.frozen || !this.handle) return;
    const u = this.handle.vel,
      w = this.handle.ang;
    D.world.setVel(this.handle, [u[0] + v.x, u[1] + v.y, u[2] + v.z], [w[0] + R(-1, 1) * spin, w[1] + R(-1, 1) * spin, w[2] + R(-1, 1) * spin]);
  }
  /** hurt where it was hit. i: which part, null: all over */
  hurt(i, dmg, p, dir, by) {
    if (this.gone) return;
    if (by) this.by = by;
    if (this.boom) {
      this.left -= dmg;
      if (this.left <= 0) lit(this);
      return;
    }
    if (this.parts[0].ball) return;
    const D0 = i == null ? this.parts.map((_, k) => k) : [i];
    let dead = null;
    for (const k of D0) {
      const q = this.parts[k];
      q.hp = (q.hp ?? 30) - dmg * (i == null ? R(0.4, 1.4) : 1);
      if (q.hp <= 0) (dead ||= new Set()).add(k);
    }
    if (dead) this.shatter(dead, p, dir);
  }
  /** where part k is now */
  at(k, out = new V()) {
    const H = this.handle;
    return out.set(this.c[k * 3], this.c[k * 3 + 1], this.c[k * 3 + 2]).applyQuaternion(qb.fromArray(H.quat)).add(b.fromArray(H.pos));
  }
  shatter(dead, p, dir) {
    const H = this.handle,
      pos = [...H.pos],
      quat = [...H.quat],
      vel = [...H.vel],
      ang = [...H.ang];
    let noise = 0;
    for (const k of dead) {
      const q = this.parts[k],
        w = this.at(k, c),
        s = Math.cbrt(q.s[0] * q.s[1] * q.s[2]);
      if (noise++ < 5) G.fx.burst(q.surface, w, a.set(0, 1, 0), { scale: clamp(s * 5, 0.5, 2) });
      if (noise < 7)
        G.fx.debris(w, a.set(vel[0] + (dir?.x || 0) * 2, vel[1] + 1.2, vel[2] + (dir?.z || 0) * 2), { layer: L(q.tex), size: clamp(s * 0.5, 0.02, 0.12), count: clamp(Math.round(s * 9), 1, 4), life: 6, surface: q.surface });
      if (noise === 1) sound(q.surface === 'glass' ? 'glass' : SOUND[q.surface] || 'wood', w, 0.9);
    }
    const N = this.groups(dead);
    if (!N.length) return this.remove();
    N.sort((x, y) => y.w - x.w);
    const rest = N.shift(),
      all = this.parts;
    this.unbody();
    this.parts = rest.k.map(k => all[k]);
    this.build(pos, quat, vel, ang);
    for (const g of N) {
      if (g.size < 0.16 || things.length > cap() + 20) {
        const q = all[g.k[0]];
        G.fx.debris(p || a.fromArray(pos), a.fromArray(vel), { layer: L(q.tex), size: clamp(g.size * 0.4, 0.02, 0.08), count: 1, life: 8, surface: q.surface });
        continue;
      }
      add({ item: this.item, name: this.name, parts: g.k.map(k => all[k]), pos, quat, vel: vel.map(v => v + R(-0.4, 0.4)), ang, frag: true });
    }
  }
  /** what still hangs together without the dead ones */
  groups(dead) {
    const P = this.parts,
      n = P.length,
      f = P.map((_, i) => i),
      root = i => (f[i] === i ? i : (f[i] = root(f[i]))),
      ex = (i, x) => {
        // half width of part i along world axis x of its own frame
        const B = this.B,
          j = i * 9;
        return Math.abs(B[j + x]) * this.h[i * 3] + Math.abs(B[j + 3 + x]) * this.h[i * 3 + 1] + Math.abs(B[j + 6 + x]) * this.h[i * 3 + 2];
      };
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        if (dead.has(i) || dead.has(j) || root(i) === root(j)) continue;
        let on = true;
        for (let x = 0; x < 3 && on; x++) if (Math.abs(this.c[i * 3 + x] - this.c[j * 3 + x]) > ex(i, x) + ex(j, x) + 0.012) on = false;
        if (on) f[root(i)] = root(j);
      }
    const M = new Map();
    for (let i = 0; i < n; i++) {
      if (dead.has(i)) continue;
      const r = root(i);
      if (!M.has(r)) M.set(r, { k: [], w: 0, size: 0 });
      const g = M.get(r),
        s = P[i].s;
      g.k.push(i);
      g.w += s[0] * s[1] * s[2] * (DENSE[P[i].surface] || 250);
      g.size = Math.max(g.size, ...s);
    }
    return [...M.values()];
  }
}
// ---------------------------------------------------------------- all of them
export const things = [];
export const cap = () => CAP[G.q?.tier] || 75;
export function add(o) {
  const t = new Thing(o);
  things.push(t);
  if (things.length > cap()) {
    const old = things.find(x => x.frag && !x.held) || things.find(x => !x.held && x !== t);
    if (old) {
      if (!old.frag) G.fx.burst('electronics', old.mid(), a.set(0, 1, 0), { scale: 0.6 });
      old.remove();
    }
  }
  return t;
}
export const clear = f => {
  for (const t of things.slice()) if (!f || f(t)) t.remove();
};
export const busy = () => things.some(t => t.awake);
// ---------------------------------------------------------------- joined together
export const welds = [];
export function weld(A, B) {
  const W = D.world,
    J = W.Jolt,
    s = new J.FixedConstraintSettings();
  s.mAutoDetectPoint = true;
  const k = s.Create(A.handle.body, B.handle.body),
    w = { a: A, b: B, c: J.castObject(k, J.TwoBodyConstraint) };
  w.c.AddRef();
  J.destroy(s);
  W.sys.AddConstraint(w.c);
  A.wake();
  B.wake();
  welds.push(w);
  return w;
}
export function loosen(w) {
  const i = welds.indexOf(w);
  if (i < 0) return;
  welds.splice(i, 1);
  D.world.sys.RemoveConstraint(w.c);
  w.c.Release();
}
// ---------------------------------------------------------------- questions from outside: a ray, a man, a floor
const lo = [0, 0, 0],
  ld = [0, 0, 0],
  qv = (q, x, y, z, out) => {
    // turned back into the frame of q
    const qx = -q[0],
      qy = -q[1],
      qz = -q[2],
      w = q[3],
      tx = 2 * (qy * z - qz * y),
      ty = 2 * (qz * x - qx * z),
      tz = 2 * (qx * y - qy * x);
    out[0] = x + w * tx + qy * tz - qz * ty;
    out[1] = y + w * ty + qz * tx - qx * tz;
    out[2] = z + w * tz + qx * ty - qy * tx;
    return out;
  };
export const hit = { thing: null, part: 0, dist: 0, n: new V() };
/** the first thing on a line. big: only what is at least so large (half) in two directions, for looking past clutter */
export function ray(o, d, max, big = 0, skip = null) {
  let best = max;
  hit.thing = null;
  for (const t of things) {
    if (t === skip || !t.handle) continue;
    const H = t.handle,
      p = H.pos,
      x = o.x - p[0],
      y = o.y - p[1],
      z = o.z - p[2],
      k = -(x * d.x + y * d.y + z * d.z),
      q2 = x * x + y * y + z * z - k * k;
    if (q2 > t.r * t.r || k < -t.r || k - t.r > best) continue;
    qv(H.quat, x, y, z, lo);
    qv(H.quat, d.x, d.y, d.z, ld);
    for (let i = 0, n = t.parts.length; i < n; i++) {
      const j = i * 3,
        e = i * 9,
        B = t.B,
        cx = lo[0] - t.c[j],
        cy = lo[1] - t.c[j + 1],
        cz = lo[2] - t.c[j + 2];
      if (big && (t.h[j] > big) + (t.h[j + 1] > big) + (t.h[j + 2] > big) < 2) continue;
      if (t.parts[i].ball) {
        const s = -(cx * ld[0] + cy * ld[1] + cz * ld[2]),
          u = t.h[j] * t.h[j] - (cx * cx + cy * cy + cz * cz - s * s);
        if (u < 0) continue;
        const w = s - Math.sqrt(u);
        if (w < 0 || w >= best) continue;
        best = w;
        hit.thing = t;
        hit.part = i;
        hit.n.set(cx + ld[0] * w, cy + ld[1] * w, cz + ld[2] * w).normalize().applyQuaternion(qa.fromArray(H.quat));
        continue;
      }
      let t0 = -1e9,
        t1 = 1e9,
        ax = 0,
        sg = 1;
      for (let s = 0; s < 3; s++) {
        const X = B[e + s * 3],
          Y = B[e + s * 3 + 1],
          Z = B[e + s * 3 + 2],
          O = cx * X + cy * Y + cz * Z,
          V1 = ld[0] * X + ld[1] * Y + ld[2] * Z,
          h = t.h[j + s];
        if (Math.abs(V1) < 1e-7) {
          if (Math.abs(O) > h) {
            t0 = 1;
            t1 = 0;
            break;
          }
          continue;
        }
        let u = (-h - O) / V1,
          v = (h - O) / V1,
          g = -1;
        if (u > v) {
          const w = u;
          u = v;
          v = w;
          g = 1;
        }
        if (u > t0) {
          t0 = u;
          ax = s;
          sg = g;
        }
        if (v < t1) t1 = v;
        if (t0 > t1) break;
      }
      if (t0 > t1 || t0 < 0 || t0 >= best) continue;
      best = t0;
      hit.thing = t;
      hit.part = i;
      hit.n.set(B[e + ax * 3] * sg, B[e + ax * 3 + 1] * sg, B[e + ax * 3 + 2] * sg).applyQuaternion(qa.fromArray(H.quat));
    }
  }
  hit.dist = best;
  return hit.thing ? hit : null;
}
const near = [];
/** those that could touch an upright cylinder */
function around(x, y, z, r, h) {
  near.length = 0;
  for (const t of things) {
    if (!t.handle || t.held) continue;
    const p = t.handle.pos,
      dx = p[0] - x,
      dz = p[2] - z,
      R0 = t.r + r;
    if (dx * dx + dz * dz < R0 * R0 && p[1] - t.r < y + h && p[1] + t.r > y) near.push(t);
  }
  return near;
}
const DOWN = new V(0, -1, 0);
/** the top of a thing below this point, not lower than `base` */
export function topAt(x, z, y, base) {
  if (!things.length) return base;
  let any = false;
  for (const t of things) {
    const p = t.handle?.pos;
    if (p && !t.held && Math.abs(p[0] - x) < t.r && Math.abs(p[2] - z) < t.r) any = true;
  }
  if (!any) return base;
  const from = Math.min(y, base + 6) + 0.02,
    h = ray(a.set(x, from, z), DOWN, Math.max(0.01, from - Math.max(base, -50)), 0.05);
  return h && !h.thing.held && h.n.y > 0.6 ? Math.max(base, from - h.dist) : base;
}
const wp = new V(),
  n1 = new V(),
  q1 = new Q4(),
  spots = [0, 0, 0, 0];
export const man = { on: null, hit: null };
/** an upright man between them: pushes him out and them away. weight 0: he only wants to know. Returns the height he stands on, or -Infinity */
export function meet(pos, r, h, vel, dt, step, weight) {
  man.on = man.hit = null;
  let stand = -Infinity;
  const L0 = around(pos.x, pos.y - 0.1, pos.z, r, h + 0.1);
  if (!L0.length) return stand;
  for (let i = 0; i < 4; i++) spots[i] = r + ((h - 2 * r) * i) / 3;
  for (const t of L0) {
    const H = t.handle,
      q = H.quat;
    q1.fromArray(q);
    for (const i of t.solid) {
      const j = i * 3,
        e = i * 9,
        B = t.B,
        hx = t.h[j],
        hy = t.h[j + 1],
        hz = t.h[j + 2];
      for (let s = 0; s < 4; s++) {
        qv(q, pos.x - H.pos[0], pos.y + spots[s] - H.pos[1], pos.z - H.pos[2], lo);
        const x = lo[0] - t.c[j],
          y = lo[1] - t.c[j + 1],
          z = lo[2] - t.c[j + 2],
          u = x * B[e] + y * B[e + 1] + z * B[e + 2],
          v = x * B[e + 3] + y * B[e + 4] + z * B[e + 5],
          w = x * B[e + 6] + y * B[e + 7] + z * B[e + 8];
        let nx, ny, nz, pen;
        if (t.parts[i].ball) {
          const l = Math.hypot(x, y, z) || 1e-4;
          pen = r + hx - l;
          if (pen <= 0) continue;
          nx = x / l;
          ny = y / l;
          nz = z / l;
        } else {
          const cu = clamp(u, -hx, hx),
            cv = clamp(v, -hy, hy),
            cw = clamp(w, -hz, hz);
          let du = u - cu,
            dv = v - cv,
            dw = w - cw;
          const l = Math.hypot(du, dv, dw);
          if (l >= r) continue;
          if (l > 1e-5) {
            du /= l;
            dv /= l;
            dw /= l;
            pen = r - l;
          } else {
            const au = hx - Math.abs(u),
              av = hy - Math.abs(v),
              aw = hz - Math.abs(w);
            du = dv = dw = 0;
            if (au < av && au < aw) du = Math.sign(u) || 1;
            else if (av < aw) dv = Math.sign(v) || 1;
            else dw = Math.sign(w) || 1;
            pen = r + Math.min(au, av, aw);
          }
          nx = du * B[e] + dv * B[e + 3] + dw * B[e + 6];
          ny = du * B[e + 1] + dv * B[e + 4] + dw * B[e + 7];
          nz = du * B[e + 2] + dv * B[e + 5] + dw * B[e + 8];
        }
        n1.set(nx, ny, nz).applyQuaternion(q1);
        const V0 = H.vel;
        // ---- under his feet, or low enough to step onto
        if (s === 0) {
          const top = pos.y + r - n1.y * (r - pen) + (n1.y > 0.5 ? 0 : 0);
          if (n1.y > 0.62 && vel.y - V0[1] < 0.6) {
            const y1 = pos.y + pen / n1.y;
            if (y1 > stand) {
              stand = Math.min(y1, pos.y + step);
              man.on = t;
            }
            void top;
            continue;
          }
          if (n1.y >= -0.2 && vel.y < 0.6) {
            // the edge of something low
            const T = topOf(t, i, q1);
            if (T - pos.y < step && T - pos.y > -0.05) {
              if (T > stand) {
                stand = T;
                man.on = t;
              }
              continue;
            }
          }
        }
        // ---- against him
        const l = Math.hypot(n1.x, n1.z);
        if (l < 0.2) {
          if (n1.y < 0 && vel.y > 0) vel.y = 0;
          continue;
        }
        const ex = n1.x / l,
          ez = n1.z / l,
          share = t.frozen ? 1 : clamp(t.mass / (t.mass + 45), 0.2, 1),
          out = Math.min(0.12, pen * share);
        pos.x += ex * out;
        pos.z += ez * out;
        const into = -((vel.x - V0[0]) * ex + (vel.z - V0[2]) * ez);
        if (into > 0) {
          const k = into * share;
          vel.x += ex * k;
          vel.z += ez * k;
        }
        man.hit = t;
        if (weight && !t.frozen && dt < 0.2) {
          const J = Math.min(t.mass, 60) * clamp(Math.max(into, 0) * 0.45 + pen * 2.5, 0, 3.2) * 0.5;
          if (J > 0.02) t.push(wp.set(-ex * J, J * 0.08, -ez * J), c.set(pos.x - ex * r, pos.y + Math.max(spots[s], 0.45), pos.z - ez * r));
        }
      }
    }
  }
  if (man.on && weight && !man.on.frozen && dt < 0.2) {
    const t = man.on;
    if (t.mass < 260) t.push(wp.set(0, -Math.min(weight, t.mass * 3) * GRAV * dt * 0.9, 0), c.set(pos.x, stand, pos.z));
  }
  return stand;
}
function topOf(t, i, q) {
  const j = i * 3,
    e = i * 9,
    B = t.B;
  let y = 0;
  for (let s = 0; s < 3; s++) y += Math.abs(n2.set(B[e + s * 3], B[e + s * 3 + 1], B[e + s * 3 + 2]).applyQuaternion(q).y) * t.h[j + s];
  return n2.set(t.c[j], t.c[j + 1], t.c[j + 2]).applyQuaternion(q).y + t.handle.pos[1] + y;
}
const n2 = new V();
// ---------------------------------------------------------------- blows
/** a bullet. What ballistics.js wants to know about it: does it go through */
export function shot(h, o) {
  const t = h.thing,
    q = t.parts[h.part],
    dmg = (o.damage ?? 35) * (0.4 + 0.6 * (o.energy ?? 1)),
    d = o.dir,
    p = h.point.clone(),
    th = q ? Math.min(...q.s) : 0.05,
    hard = /metal|concrete|brick/.test(h.surface);
  G.fx.burst(h.surface, p, h.normal, { scale: 0.8 });
  sound(SOUND[h.surface] || 'wood', p, 0.8);
  t.push(a.copy(d).multiplyScalar(Math.min(dmg * 0.22, t.mass * 9)), p);
  t.hurt(h.part, dmg, p, d, o.shooter);
  return hard && th > 0.04 ? { stop: true, loss: 1, advance: 0.02 } : { stop: false, loss: clamp(th * (hard ? 6 : 1.6), 0.05, 0.9), advance: th + 0.03 };
}
/** everything within r is thrown away from p */
export function blast(p, r, k, by, skip) {
  for (const t of things.slice()) {
    if (t === skip || t.gone || !t.handle) continue;
    t.mid(c);
    const l = Math.max(0.05, c.distanceTo(p) - Math.min(t.r, 0.5) * 0.5);
    if (l > r) continue;
    const f = (1 - l / r) * k,
      v = clamp((f * 260) / Math.pow(t.mass, 0.62), 0.4, 17),
      dir = c.clone().sub(p).normalize();
    dir.y = Math.max(dir.y, 0) + 0.45;
    dir.normalize();
    t.kick(dir.clone().multiplyScalar(v), 5);
    t.hurt(null, f * 85, c.clone(), dir, by);
  }
}
/** set off: at once when it was hit hard, else it burns for a moment first */
export function lit(t, s) {
  if (t.fuse || t.gone) return;
  t.fuse = G.time + (s ?? R(t.boom.fuse?.[0] ?? 0.05, t.boom.fuse?.[1] ?? 0.3));
  t.boom.lit?.(t);
}
export function sound(n, p, vol, rate) {
  G.audio.play(n, { pos: p.clone(), vol: clamp(vol, 0.05, 1.6), rate });
}
// ---------------------------------------------------------------- the clock
const said = new Map();
/** before a tick of the physics: whatever moves needs the house round it to be there */
export function pre(tick) {
  for (const t of things) {
    if (!t.awake) continue;
    const H = t.handle,
      v = H.vel,
      s = Math.hypot(v[0], v[1], v[2]);
    if (s > 6 || (tick + t.id) % 5 === 0) {
      const r = t.r + 0.25 + s * 0.09;
      house.need(H.pos[0], H.pos[1], H.pos[2], r, r, r);
    }
    // a man who only stands there is no body for the physics (src/body): he has to become one before this arrives
    if (s > 2.2 && !t.nade && (tick + t.id) % 3 === 0)
      for (const o of G.ops.list) {
        const h = o.human;
        if (!h || !h.body || (!h.body.light && !h.asleep)) continue;
        const dx = o.pos.x - H.pos[0],
          dy = o.pos.y + 0.9 - H.pos[1],
          dz = o.pos.z - H.pos[2],
          l = Math.hypot(dx, dy, dz);
        if (l > t.r + 1.3 + s * 0.22 || (l > t.r + 1.2 && dx * v[0] + dy * v[1] + dz * v[2] < 0)) continue;
        o.alive ? G.humans.wake(h, 1.2) : l < t.r + 1 && G.humans.rouse(o);
      }
  }
}
/** after it: what has struck what, and how hard */
export function post(onMan) {
  for (const e of D.world.thuds) {
    const A = e.a.handle?.thing,
      B = e.b.handle?.thing;
    if (!A && !B) {
      if ((e.a.char && !e.a.char.op.isPlayer) || (e.b.char && !e.b.char.op.isPlayer)) onMan?.(e.a.char || e.b.char, null, e.v, null);
      continue;
    }
    for (const [t, o] of [
      [A, e.b],
      [B, e.a],
    ]) {
      if (!t || t.gone || !t.handle) continue;
      const p = t.mid(new V());
      if (e.v > 1.4 && (said.get(t.id) || -9) < G.time - 0.09) {
        said.set(t.id, G.time);
        if (said.size > 400) said.clear();
        const big = Math.sqrt(t.mass) / 6;
        sound(t.parts[0].ball ? 'bounce' : SOUND[t.surface] || 'wood', p, Math.min(1.3, (e.v / 7) * (0.35 + big)), clamp(1.25 - big * 0.3, 0.6, 1.3));
        if (t.mass > 25 && e.v > 3) sound('thud', p, Math.min(1.2, e.v / 9));
      }
      if (o.char) onMan?.(o.char, t, e.v, o);
      t.onHit?.(e.v, o);
      if (t.gone) continue;
      if (t.boom?.touch && t.arm === 'live' && e.v > 1.1) lit(t, 0);
      else if (t.boom && e.v > 11) t.hurt(0, (e.v - 9) * 14, p, null, t.by);
      else if (e.v > 6.5 && !t.boom) {
        const soft = t.surface === 'glass' || t.surface === 'tile' ? 3 : 1;
        t.hurt((rnd() * t.parts.length) | 0, (e.v - 5.5) * 4.5 * soft * R(0.4, 1.2), p, null, t.by);
      }
      // heavy and fast: through the plaster
      if (!t.gone && o.house && t.mass * e.v * e.v > 1500 && !(t.ram > G.time)) {
        t.ram = G.time + 0.35;
        const v = a.fromArray(t.handle.pvel || t.handle.vel),
          l = v.length();
        if (l > 2) G.world.melee?.(p, v.clone().divideScalar(l), clamp((t.mass * e.v * e.v) / 2500, 0.6, 2.4), true);
      }
    }
  }
  for (const t of things) if (t.handle) (t.handle.pvel ||= new Float32Array(3)).set(t.handle.vel);
}
export function update() {
  for (const t of things.slice()) {
    if (t.gone) continue;
    if (t.handle.pos[1] < -14 || !Number.isFinite(t.handle.pos[0])) {
      t.remove();
      continue;
    }
    // the sun's shadow map is not drawn for everything that moves: a thing casts one when it has come to rest
    const up = t.awake;
    if (up !== t.up && !G.q?.shadowDynamic) {
      t.up = up;
      t.mesh.traverse(o => (up && t.born < G.time - 0.3 ? o.layers.disable(LAYER_CAST) : o.layers.enable(LAYER_CAST)));
      G.shadow.dirty = true;
    }
    t.tick?.(t);
    if (!t.gone && t.fuse && G.time >= t.fuse) {
      const p = t.mid(),
        o = t.boom,
        by = t.by;
      t.remove();
      o.go(p, by, t);
    }
  }
}
export function rouse(min, max) {
  for (const t of things) {
    const p = t.handle?.pos;
    if (p && (!min || (p[0] > min[0] - t.r - 0.3 && p[0] < max[0] + t.r + 0.3 && p[1] > min[1] - t.r - 0.3 && p[1] < max[1] + t.r + 1 && p[2] > min[2] - t.r - 0.3 && p[2] < max[2] + t.r + 0.3))) t.wake();
  }
}
