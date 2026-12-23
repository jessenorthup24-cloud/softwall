import { G } from './ctx.js';
import { U, MAX_DYN } from './materials.js';
// Pool of short-lived point lights (muzzle flash, explosions, sparks). No scene lights exist; shader reads uniforms.
const pool = [];
export const lights = {
  pool,
  // color [r,g,b] linear, can exceed 1. radius metres. ttl seconds. returns the light so persistent ones can be moved (ttl=Infinity)
  flash(pos, color = [6, 4, 2], radius = 6, ttl = 0.05, prio = 1) {
    const l = { x: pos.x, y: pos.y, z: pos.z, c: color, r: radius, ttl, age: 0, prio };
    pool.push(l);
    if (pool.length > 24) pool.shift();
    return l;
  },
  remove(l) {
    const i = pool.indexOf(l);
    if (i >= 0) pool.splice(i, 1);
  },
  update(dt) {
    for (let i = pool.length - 1; i >= 0; i--) {
      const l = pool[i];
      l.age += dt;
      if (l.age > l.ttl) pool.splice(i, 1);
    }
    const c = G.camera.position;
    for (const l of pool) l.k = (l.prio * (l.c[0] + l.c[1] + l.c[2])) / (1 + (l.x - c.x) ** 2 + (l.y - c.y) ** 2 + (l.z - c.z) ** 2);
    pool.sort((a, b) => b.k - a.k);
    const n = Math.min(MAX_DYN, G.q.dynLights);
    for (let i = 0; i < MAX_DYN; i++) {
      const p = U.uDynPos.value[i],
        q = U.uDynCol.value[i],
        l = i < n ? pool[i] : null;
      if (!l) {
        p.set(0, -999, 0, 1);
        q.set(0, 0, 0);
        continue;
      }
      const f = l.ttl === Infinity ? 1 : 1 - (l.age / l.ttl) ** 2;
      p.set(l.x, l.y, l.z, l.r);
      q.set(l.c[0] * f, l.c[1] * f, l.c[2] * f);
    }
  },
};
