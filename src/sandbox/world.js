// While the sandbox is on, everybody who asks the house a question (bullets, eyes, boots, grenades, lamps) hears about the loose things as well. Nothing else
// in the game has to know about them: the answers of G.world are taken, and what stands in the way is added. off() gives them back untouched.
import * as THREE from 'three';
import { G } from '../core/ctx.js';
import * as T from './things.js';
const V = THREE.Vector3,
  a = new V(),
  names = ['raycast', 'impact', 'los', 'moveCapsule', 'floorAt', 'explode', 'blocked', 'melee'];
let was = null;
export const blasts = []; // others who want to hear of explosions: f(point, radius, power)
export function on() {
  if (was) return;
  const W = G.world;
  was = {};
  for (const n of names) was[n] = W[n];
  const O = {};
  for (const n of names) O[n] = W[n].bind(W);
  W.raycast = (o, d, max = 100, f) => {
    const w = O.raycast(o, d, max, f);
    if (!T.things.length || f?.ignoreProps) return w;
    const h = T.ray(o, d, w ? w.dist : max);
    if (!h) return w;
    const t = h.thing,
      q = t.parts[h.part];
    return { thing: t, part: h.part, dist: h.dist, point: new V().copy(o).addScaledVector(d, h.dist), normal: h.n.clone(), kind: 'thing', surface: q?.surface || t.surface };
  };
  W.impact = (h, o) => (h.thing ? T.shot(h, o) : O.impact(h, o));
  W.los = (p, q, ...r) => {
    const s = O.los(p, q, ...r);
    if (!s || !T.things.length) return s;
    a.set(q.x - p.x, q.y - p.y, q.z - p.z);
    const l = a.length();
    if (l < 0.05) return s;
    const h = T.ray(p, a.divideScalar(l), l - 0.05, 0.16);
    return h ? false : s;
  };
  W.moveCapsule = (pos, r, h, vel, dt, o) => {
    if (!T.things.length) return O.moveCapsule(pos, r, h, vel, dt, o);
    const y0 = pos.y,
      res = O.moveCapsule(pos, r, h, vel, dt, o),
      // one long step is only somebody asking whether there is room behind him
      s = T.meet(pos, r, h, vel, dt, o?.step ?? 0.35, dt < 0.2 && h > 0.4 ? 78 : 0);
    if (s > -Infinity && vel.y <= 0.8 && s > pos.y - 0.06) {
      const up = s - y0;
      pos.y = up > 0.02 ? Math.min(s, Math.max(pos.y, y0) + Math.max(up * Math.min(1, dt * 16), dt * 2.6)) : Math.max(pos.y, s);
      if (vel.y < 0) vel.y = 0;
      res.grounded = true;
      res.surface = T.man.on?.surface || res.surface;
      const v = T.man.on?.handle?.vel;
      if (v && dt < 0.2 && Math.hypot(v[0], v[2]) > 0.15) {
        // he rides along
        pos.x += v[0] * dt * 0.9;
        pos.z += v[2] * dt * 0.9;
      }
    }
    return res;
  };
  W.floorAt = (x, z, y, ...r) => T.topAt(x, z, y ?? 100, O.floorAt(x, z, y, ...r));
  W.explode = (p, o = {}) => {
    const q = new V(p.x, p.y, p.z),
      r = O.explode(p, o),
      R = Math.max(3, (o.radius ?? 1.2) * 2.7) * (o.shape === 'breach' ? 0.7 : 1);
    T.blast(q, R, o.power ?? 1, G.player.op);
    for (const f of blasts) f(q, R, o.power ?? 1);
    return r;
  };
  W.melee = (o, d, k = 1, boards) => {
    const h = T.ray(o, d, 2.1);
    if (h) {
      const w = O.raycast(o, d, 2.1);
      if (!w || h.dist < w.dist) {
        const t = h.thing,
          p = new V().copy(o).addScaledVector(d, h.dist),
          out = { thing: t, dist: h.dist, point: p, normal: h.n.clone(), kind: 'thing', surface: t.surface };
        t.push(a.copy(d).multiplyScalar(Math.min(150, t.mass * 7) * k), p);
        t.hurt(h.part, 60 * k, p, d, G.player.op);
        G.fx.burst(t.parts[0]?.surface || 'wood', p, h.n, { scale: 1 });
        return out;
      }
    }
    return O.melee(o, d, k, boards);
  };
}
export function off() {
  if (!was) return;
  for (const n of names) G.world[n] = was[n];
  was = null;
}
