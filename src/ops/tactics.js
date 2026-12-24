// Where to fight from. One search for everybody: a spot hidden from every enemy he knows of, with a step to the left or right that looks at the
// one he is fighting, away from doorways, away from his own people and rather on another side of the enemy than they are.
import * as THREE from 'three';
import { G, standing, wrapAngle } from '../core/ctx.js';
import { nav } from './nav.js';
import { gatesOf } from './posts.js';
const V = THREE.Vector3,
  rnd = Math.random,
  a = new V(),
  b = new V(),
  e = new V(),
  f = new V(),
  hyp = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
export const GAP = 3.2; // metres two of the same side keep between them in a fight, where there is room
// the place a man has picked, so that nobody else picks it while he is on his way
export function claim(B, p, sec = 6) {
  B.spotP = p ? (B.spotV ||= new V()).copy(p) : null;
  B.spotT = G.time + sec;
}
export const spotOf = o => (o.brain?.spotP && G.time < o.brain.spotT ? o.brain.spotP : o.pos);
export function taken(o) {
  const L = [];
  for (const m of G.ops.list) if (m !== o && m.team === o.team && standing(m) && Math.abs(m.pos.y - o.pos.y) < 2) L.push(spotOf(m));
  return L;
}
export function nearestMate(o, max = 9) {
  let best = null,
    bd = max;
  for (const m of G.ops.list) {
    if (m === o || m.team !== o.team || !standing(m) || Math.abs(m.pos.y - o.pos.y) > 1.2) continue;
    const D = hyp(m.pos, o.pos);
    if (D < bd) {
      bd = D;
      best = m;
    }
  }
  return best;
}
// everybody who may be looking at him: what he knows, not what is true
export function threats(B, maxAge = 5, max = 4) {
  const L = [];
  for (const k of B.mem.values()) if (standing(k.op) && G.time - k.t < maxAge && k.pos.distanceTo(B.op.pos) < 24) L.push(k);
  return L.sort((x, y) => y.t - x.t).slice(0, max);
}
// how far he has to walk: straight, or through a doorway of the room he is in. Anything further round is no cover, it is a journey
function walk(o, p) {
  const D = hyp(o.pos, p);
  if (nav.straight(o.pos, p)) return D;
  const r = nav.room(o.pos),
    q = nav.room(p);
  if (!r || !q) return D + 2.5;
  if (r.id === q.id) return D * 1.3 + 0.5;
  let best = 99;
  for (const g of gatesOf(r.id))
    if (g.kind !== 'window' && !g.o?.barricaded && g.rooms.includes(q.id)) best = Math.min(best, hyp(o.pos, g.center) + hyp(g.center, p));
  return best;
}
const eye = (k, out) => out.set(k.pos.x, k.pos.y + (k.op?.crouch > 0.5 ? 1.05 : 1.55), k.pos.z);
/* B: brain, con: the fact he fights. o: { rad, n, away: get further from him, leash: { p, r }, min: metres to move at least, bad: Vector3 not there again,
   peek: false when a place to hide is all he wants }. -> { pos, peeks: [Vector3], low, score } or null */
export function seek(B, con, { rad = 5, n = 26, away = false, leash = null, min = 0, bad = null, peek = true } = {}) {
  const o = B.op,
    T = threats(B);
  if (con && !T.includes(con)) T.unshift(con);
  else if (con) T.sort((x, y) => (y === con) - (x === con));
  if (!T.length) return null;
  const mates = taken(o),
    E = T.map(k => eye(k, new V())),
    P0 = T[0].pos,
    d0 = hyp(P0, o.pos),
    side = mates.map(m => Math.atan2(m.x - P0.x, m.z - P0.z));
  let best = null,
    bs = 1.2; // worse than that is not worth the walk
  for (let k = 0; k < n; k++) {
    const an = rnd() * 6.283,
      r = min + 0.3 + Math.sqrt(rnd()) * (rad - min),
      i = nav.cell(a.set(o.pos.x + Math.cos(an) * r, o.pos.y, o.pos.z + Math.sin(an) * r), 1, true);
    if (i < 0) continue;
    nav.pos(i, e);
    if (Math.abs(e.y - o.pos.y) > 1 || (leash && hyp(leash.p, e) > leash.r) || (bad && hyp(bad, e) < 1.8)) continue;
    const D = hyp(P0, e);
    let sc = 4 + (nav.edge(i) ? 0.5 : 0) - (D < 2.6 ? 3 : 0);
    if (away) sc += Math.max(-2, Math.min(2.4, (D - d0) * 0.6));
    for (const q of mates) {
      const m = hyp(q, e);
      if (m < GAP) sc -= (GAP - m) * 1.5;
    }
    if (sc - hyp(e, o.pos) * 0.42 < bs - 4.5) continue; // cannot win any more
    // hidden from all of them, the one he fights above all, elbows included
    f.copy(e).y += 1.0;
    if (G.world.los(E[0], f)) continue;
    const tx = E[0].z - f.z,
      tz = f.x - E[0].x,
      tl = 1 / (Math.hypot(tx, tz) || 1),
      sx = tx * tl,
      sz = tz * tl;
    if (G.world.los(E[0], b.set(f.x + sx * 0.24, f.y - 0.2, f.z + sz * 0.24)) || G.world.los(E[0], b.set(f.x - sx * 0.24, f.y - 0.2, f.z - sz * 0.24))) continue;
    for (let q = 1; q < E.length; q++) if (G.world.los(E[q], f)) sc -= G.time - T[q].t < 2 ? 2.4 : 1.3;
    if (nav.doorNear(e, 0.8)) sc -= 3; // others have to get through there
    const w = walk(o, e);
    if (w > rad * 1.7) continue;
    sc -= w * 0.42 + Math.min(3, nav.dangerAt(o.team, e) * 0.5);
    if (sc < bs - 4.5) continue;
    f.y += 0.58;
    const low = G.world.los(E[0], f),
      pk = [];
    if (peek) {
      if (low) pk.push(e.clone());
      else
        for (const s of [1, -1])
          for (const m of [0.5, 0.8]) {
            const j = nav.cell(a.set(e.x + sx * s * m, e.y, e.z + sz * s * m), 0);
            if (j < 0) break;
            nav.pos(j, a);
            if (!G.world.los(E[0], b.set(a.x, a.y + 1.55, a.z))) continue;
            let more = 0;
            for (let q = 1; q < E.length; q++) if (G.world.los(E[q], b)) more++;
            if (more < 2 && !mates.some(z => hyp(z, a) < 0.9)) pk.push(a.clone());
            break;
          }
      sc += pk.length ? 2.2 + (pk.length > 1 ? 0.4 : 0) + (low ? 0.5 : 0) : 0;
      // two rifles on one man are worth most from two sides
      if (pk.length && side.length) {
        const y = Math.atan2(e.x - P0.x, e.z - P0.z);
        let wd = 9;
        for (const z of side) wd = Math.min(wd, Math.abs(wrapAngle(z - y)));
        sc += Math.min(1.1, wd) * 1.3;
      }
    } else if (low) sc -= 0.4;
    if (sc > bs) {
      bs = sc;
      best = { pos: e.clone(), peeks: pk, low, score: sc };
    }
  }
  return best;
}
// one at a time through a doorway: who is nearer goes, the others wait a step back and off to the side of it
export function doorQueue(o, n) {
  for (const q of nav.openings) {
    if (q.panel.kind !== 'wall' || q.kind === 'window' || q.w > 1.9 || Math.abs(q.panel.O[1] - o.pos.y) > 0.8) continue;
    const D = hyp(q.center, o.pos);
    if (D > 2.1 || D < 0.55) continue;
    a.copy(n).sub(o.pos).setY(0).normalize();
    if (b.copy(q.center).sub(o.pos).setY(0).normalize().dot(a) < 0.45) continue;
    for (const m of G.ops.list) {
      if (m === o || m.team !== o.team || !standing(m) || Math.abs(m.pos.y - o.pos.y) > 1) continue;
      const d = hyp(m.pos, q.center);
      if (d > 1.15 || d > D || (d === D && m.id > o.id)) continue;
      return q;
    }
  }
  return null;
}
