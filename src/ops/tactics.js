// Where to fight from. One search for everybody: a spot hidden from every enemy he knows of, with a step to the left or right that looks at the
// one he is fighting, away from doorways, near his own people but not on top of them. And who of them may move while the others cover.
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
export const GAP = 2, // metres two of the same side keep between them in a fight, where there is room
  FAR = 6; // further than that from the next man and nobody can help him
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
// does that place hide a man from him, elbows included?
export function hides(p, th, slack = 0.24) {
  f.copy(p).y += 1.0;
  if (G.world.los(th, f)) return false;
  const tx = th.z - f.z,
    tz = f.x - th.x,
    tl = slack / (Math.hypot(tx, tz) || 1);
  return !(G.world.los(th, b.set(f.x + tx * tl, f.y - 0.2, f.z + tz * tl)) || G.world.los(th, b.set(f.x - tx * tl, f.y - 0.2, f.z - tz * tl)));
}
// from a place that hides him: how he gets his rifle on that man. Up over something low, or one step to the side
export function peeksFrom(p, E, mates = []) {
  const low = G.world.los(E[0], f.copy(p).setY(p.y + 1.58)),
    pk = [];
  if (low) return { low, peeks: [p.clone()] };
  const tx = E[0].z - p.z,
    tz = p.x - E[0].x,
    tl = 1 / (Math.hypot(tx, tz) || 1);
  for (const s of [1, -1])
    for (const m of [0.4, 0.65, 0.9]) {
      const j = nav.cell(a.set(p.x + tx * tl * s * m, p.y, p.z + tz * tl * s * m), 0);
      if (j < 0) break;
      nav.pos(j, a);
      if (!G.world.los(E[0], b.set(a.x, a.y + 1.55, a.z))) continue;
      let more = 0;
      for (let q = 1; q < E.length; q++) if (G.world.los(E[q], b)) more++;
      if (more < 2 && !mates.some(z => hyp(z, a) < 0.8)) pk.push(a.clone());
      break;
    }
  return { low, peeks: pk };
}
export const eyesOf = (B, con) => {
  const T = threats(B);
  if (con && !T.includes(con)) T.unshift(con);
  else if (con) T.sort((x, y) => (y === con) - (x === con));
  return { T, E: T.map(k => eye(k, new V())) };
};
/* B: brain, con: the fact he fights. o: { rad, n, away: get further from him, near: get closer to him, leash: { p, r }, min: metres to move at least,
   bad: Vector3 not there again, first: places to look at before any other, need: only a place he can shoot from } -> { pos, peeks: [Vector3], low, score } or null */
export function seek(B, con, { rad = 5, n = 26, away = false, near = false, leash = null, min = 0, bad = null, first = [], need = false } = {}) {
  const o = B.op,
    { T, E } = eyesOf(B, con);
  if (!T.length) return null;
  const mates = taken(o),
    P0 = T[0].pos,
    d0 = hyp(P0, o.pos),
    side = mates.map(m => Math.atan2(m.x - P0.x, m.z - P0.z)),
    open = !hides(o.pos, E[0], 0),
    indoors = p => (p = nav.room(p)) && !p.outdoor,
    home = indoors(o.pos);
  let best = null,
    bs = 0.6; // worse than that is not worth the walk
  const m0 = first.length;
  for (let k = 0; k < n + m0; k++) {
    let i;
    if (k < m0) i = nav.cell(first[k], 0.4, true);
    else {
      const an = rnd() * 6.283,
        r = min + 0.3 + Math.sqrt(rnd()) * (rad - min);
      i = nav.cell(a.set(o.pos.x + Math.cos(an) * r, o.pos.y, o.pos.z + Math.sin(an) * r), 1, true);
    }
    if (i < 0) continue;
    nav.pos(i, e);
    const D = hyp(P0, e),
      go = hyp(e, o.pos);
    if (Math.abs(e.y - o.pos.y) > 1 || go < min || (leash && hyp(leash.p, e) > leash.r) || (bad && hyp(bad, e) < 1.6)) continue;
    let sc = 4 + (nav.edge(i) ? 0.5 : 0) - (D < 2.6 ? 3 : 0) + (k < m0 ? 0.8 : 0);
    if (away) sc += Math.max(-2, Math.min(2.4, (D - d0) * 0.6));
    if (near) {
      if (d0 - D < 1) continue;
      sc += Math.min(3, (d0 - D) * 0.8);
    }
    // elbow room, and still near enough to help
    let nm = 99;
    for (const q of mates) {
      const m = hyp(q, e);
      if (m < nm) nm = m;
      if (m < GAP) sc -= (GAP - m) * 1.7;
    }
    if (nm < 90 && nm > FAR) sc -= Math.min(3, (nm - FAR) * 0.6);
    if (home && !indoors(e)) {
      if (o.team === 'defend') continue; // out into the yard is no way to hold a house
      sc -= 1.5;
    }
    if (sc - go * 0.55 < bs - 4) continue; // cannot win any more
    if (!hides(e, E[0])) continue;
    f.copy(e).y += 1.0;
    for (let q = 1; q < E.length; q++) if (G.world.los(E[q], f)) sc -= G.time - T[q].t < 2 ? 2.4 : 1.3;
    if (nav.doorNear(e, 0.8)) sc -= 3; // others have to get through there
    const w = walk(o, e);
    if (w > rad * 1.35) continue;
    // the way there counts as much as the place: not across his line of fire, unless he is standing in it already
    if (go > 1)
      for (const q of [0.35, 0.7]) if (G.world.los(E[0], b.copy(o.pos).lerp(e, q).setY(o.pos.y + 1.2))) sc -= open ? 0.45 : 1.5;
    sc -= w * 0.55 + Math.min(3, nav.dangerAt(o.team, e) * 0.5);
    if (sc < bs - 4) continue;
    const { low, peeks } = peeksFrom(e, E, mates);
    if (need && !peeks.length) continue;
    sc += peeks.length ? 2.2 + (peeks.length > 1 ? 0.3 : 0) + (low ? 0.4 : 0) : 0;
    // two rifles on one man are worth most from two sides
    if (peeks.length && side.length) {
      const y = Math.atan2(e.x - P0.x, e.z - P0.z);
      let wd = 9;
      for (const z of side) wd = Math.min(wd, Math.abs(wrapAngle(z - y)));
      sc += Math.min(1.1, wd) * 0.8;
    }
    if (sc > bs) {
      bs = sc;
      best = { pos: e.clone(), peeks, low, score: sc };
    }
  }
  return best;
}
// ---------------------------------------------------------------- one moves, the others cover
const near2 = (o, r) => G.ops.list.filter(m => m !== o && m.team === o.team && !m.civ && standing(m) && Math.abs(m.pos.y - o.pos.y) < 1.6 && hyp(m.pos, o.pos) < r);
export const mover = m => (m.brain?.moverT || 0) > G.time;
// is he in his place, weapon up and loaded?
const set = m => m.isPlayer || (!mover(m) && (m.brain?.arrived || !m.brain?.path) && !(m.brain?.reloadT > 0.3) && !(m.stunT > 0));
/** may this man leave his place now? One at a time, and only while somebody near stands and covers him. A man on his own may */
export function mayMove(o) {
  const L = near2(o, 9);
  return !L.some(mover) && (!L.length || L.some(set));
}
export const coveringFor = o => near2(o, 10).find(mover) || null;
// ---------------------------------------------------------------- who watches what
const eyeAt = (g, out) => out.set(g.center.x, g.floor + (g.kind === 'window' ? Math.max(1.15, g.y + 0.45) : 1.25), g.center.z);
/** the ways into this room shared out among the men standing in it: each gets one of his own, the way the enemy is known to come first. -> gate or null */
export function sector(o, front = null) {
  const r = nav.room(o.pos);
  if (!r || r.outdoor) return null;
  const men = [o, ...near2(o, 9).filter(m => nav.room(m.pos)?.id === r.id)].sort((x, y) => (y.isPlayer ? 1 : 0) - (x.isPlayer ? 1 : 0) || x.id - y.id),
    L = gatesOf(r.id).map(g => ({
      g,
      v: (g.kind === 'window' ? 2.5 : 0) + (g.o?.barricaded ? 2 : 0) - (front ? Math.max(0, 6 - hyp(g.center, front)) * 0.9 : 0),
      by: 0,
    }));
  for (const m of men) {
    let best = null,
      bs = 1e9;
    for (const q of L) {
      if (hyp(q.g.center, m.pos) < 0.5) continue;
      const v =
        q.v + q.by * 6 + (m.isPlayer ? Math.abs(wrapAngle(Math.atan2(-(q.g.center.x - m.pos.x), -(q.g.center.z - m.pos.z)) - m.yaw)) * 4 : (G.world.los(m.eye, eyeAt(q.g, b)) ? 0 : 4) + hyp(q.g.center, m.pos) * 0.15);
      if (v < bs) {
        bs = v;
        best = q;
      }
    }
    if (!best) continue;
    best.by++;
    if (m === o) return best.g;
  }
  return null;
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
