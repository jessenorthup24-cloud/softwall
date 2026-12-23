import * as THREE from 'three';
import { G } from './ctx.js';
const o = new THREE.Vector3(),
  p = new THREE.Vector3();
/* fire({origin, dir, stats, shooter, tracerFrom, own}) — one pellet. stats: {damage, headMul, pen, caliber, range:[near,far,minMul], pellets}
   Marches through soft walls and bodies, losing energy. Emits 'opHit' and lets world/fx react through world.impact(). */
export const ballistics = {
  fire({ origin, dir, stats, shooter, tracerFrom, own }) {
    o.copy(origin);
    let energy = stats.pen ?? 1,
      travelled = 0,
      max = 90,
      end = null,
      wallbang = false;
    const hits = [];
    for (let i = 0; i < 12 && energy > 0.02 && travelled < max; i++) {
      const w = G.world.raycast(o, dir, max - travelled, { bullet: true }),
        h = G.ops.raycast(o, dir, w ? w.dist : max - travelled, shooter);
      if (h && !(G.match.canFight?.(h.op) ?? true)) {
        end = h.point.clone();
        break;
      }
      if (h) {
        const d = travelled + h.dist,
          [n, f, mn] = stats.range || [12, 40, 0.6],
          fall = d <= n ? 1 : d >= f ? mn : 1 - ((1 - mn) * (d - n)) / (f - n);
        const amount = stats.damage * fall * Math.min(1, 0.35 + energy) * (h.zone === 'head' ? (stats.headMul ?? 4) : h.zone === 'torso' ? 1 : 0.8);
        const r = G.ops.damage(h.op, { amount, zone: h.zone, dir, point: h.point, shooter, stats, wallbang, joint: h.joint, region: h.region, side: h.side, surface: h.surface }) || {};
        const e = {
          op: h.op,
          zone: h.zone,
          point: h.point.clone(),
          normal: h.normal.clone(),
          joint: h.joint,
          side: h.side,
          surface: h.surface,
          dir: dir.clone(),
          amount,
          killed: !!r.killed,
          shooter,
          own: !!own,
          wallbang,
          dist: d,
        };
        hits.push(e);
        G.emit('opHit', e);
        energy -= 0.6;
        travelled += h.dist + 0.35;
        o.addScaledVector(dir, h.dist + 0.35);
        end = h.point.clone();
        continue;
      }
      if (!w) {
        end = p
          .copy(o)
          .addScaledVector(dir, max - travelled)
          .clone();
        break;
      }
      const res = G.world.impact(w, { dir, energy, damage: stats.damage, caliber: stats.caliber ?? 1, own, shooter }) || { stop: true };
      end = w.point.clone();
      if (res.stop) break;
      energy -= res.loss ?? 0.1;
      wallbang = true;
      const adv = w.dist + (res.advance ?? 0.02);
      travelled += adv;
      o.addScaledVector(dir, adv);
    }
    if (end) G.fx.tracer(tracerFrom || origin, end, { own, caliber: stats.caliber ?? 1 });
    G.emit('bulletPath', { from: origin, to: end, dir, shooter, own });
    return hits;
  },
};
