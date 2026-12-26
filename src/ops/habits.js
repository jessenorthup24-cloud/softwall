// What a trained man does without being told, whichever side he is on: keeps off windows, makes a hole in the boards to look through instead of taking
// them down, minds such holes when he is the one outside, warns the others before a flashbang and looks away from it. Works on the goals in ai.js,
// it does not add any that send people somewhere.
import * as THREE from 'three';
import { G, standing } from '../core/ctx.js';
import { nav } from './nav.js';
import { gatesOf, eyeAt } from './posts.js';
import { holes, placeName } from './know.js';
import { mayMove } from './tactics.js';
const V = THREE.Vector3,
  a = new V(),
  b = new V(),
  rnd = Math.random,
  R = (x, y) => x + rnd() * (y - x),
  hyp = (p, q) => Math.hypot(p.x - q.x, p.z - q.z),
  indoors = p => {
    const r = nav.room(p);
    return !!r && !r.outdoor;
  };
export const peeks = new Map(); // opening -> { c: middle of the hole, t }
G.on('phase', e => (e.phase === 'prep' || e.phase === 'menu') && peeks.clear());
// ---------------------------------------------------------------- windows
const openWin = g => g.kind === 'window' && g.outside && !g.o?.barricaded;
let outT = -99; // when somebody was last known to be out there
/** may there be somebody outside who looks in? They always start there; later only as long as someone has seen or heard one of them out there */
export const outside = () => G.match.phase === 'action' && G.time - outT < 25;
let tick = 0;
export function habitsTick(dt, D, actT) {
  if (G.match.phase !== 'action' || (tick -= dt) > 0) return;
  tick = 1;
  const now = G.time;
  if (now - actT < 40 && !G.purge) outT = now;
  for (const k of D.contacts.values()) if (now - k.t < 6 && standing(k.op) && !indoors(k.pos)) outT = now;
  // the floor behind an open window costs, to walk over and to stand on. It fades by itself
  if (outside())
    for (const o of nav.openings) {
      if (o.kind !== 'window' || !o.outside || o.barricaded) continue;
      for (const s of o.sides) if (indoors(s)) nav.addDanger('defend', s, 0.2, 1.7);
    }
  // from outside, a gap in the boards is somebody's eye
  for (const [o, h] of peeks) {
    if (!o.barricaded) {
      peeks.delete(o);
      continue;
    }
    for (const m of G.ops.list) {
      const B = m.brain;
      if (m.team !== 'attack' || !B?.mem || !standing(m) || hyp(m.pos, h.c) > 13 || !G.world.los(m.eye, h.c) || indoors(m.pos) === h.out) continue;
      const s = o.sides[h.out ? 0 : 1];
      nav.addDanger('attack', s, 0.9, 1.8);
      if (B.target || B.lockAim || B.op.job || now < (B.peekN || 0)) continue;
      B.peekN = now + R(4, 7);
      B.glance.copy(h.c);
      B.glanceT = now + R(0.9, 1.6);
      if (!h.said) {
        h.said = true;
        G.emit('bark', { op: m, kind: 'peekhole', text: `Hole in the boards, ${placeName(m.pos)}`, room: placeName(m.pos) });
      }
    }
  }
}
/** how much a place shows of itself through the windows, for the choice of a post */
export function shows(s, room, but) {
  let x = 0;
  for (const g of gatesOf(room)) if (g !== but && openWin(g) && s.sees.has(g.id)) x += s.sees.get(g.id).d < 6 ? 1 : 0.5;
  return x;
}
/** the boards beside his post are gone and somebody may be outside: no place to stand any more */
export function bare(o, room) {
  return outside() && gatesOf(room).some(g => openWin(g) && hyp(g.center, o.pos) < 2.1 && Math.abs(g.floor - o.pos.y) < 1);
}
/** walking past an open window: head down */
export function duckWindow(B) {
  const o = B.op,
    now = G.time;
  if (now > (B.winN || 0)) {
    B.winN = now + 0.2 + rnd() * 0.1;
    if (o.team === 'defend' ? outside() : false) {
      const r = nav.room(o.pos);
      if (r && !r.outdoor)
        for (const g of gatesOf(r.id)) {
          if (!openWin(g) || g.y < 0.55 || hyp(g.center, o.pos) > 2.3) continue;
          B.winT = now + 0.45;
          break;
        }
    }
  }
  return now < (B.winT || 0) && !B.target && !(B.speed > 4.4 && !B.arrived);
}
// ---------------------------------------------------------------- a hole to look through
/** a man at his post with boards in front of him: now and then he goes over, knocks one out and goes back. Returns true while he is at it */
export function peekHole(B, gate, room) {
  const o = B.op,
    now = G.time,
    H = B.hole;
  if (!H) {
    if (now < (B.holeN || 0)) return false;
    if (!B.holeN) return (B.holeN = now + R(2, 10)), false;
    B.holeN = now + R(4, 9);
    // the boards he watches, or some others in his room that he can keep an eye on from where he stands
    const g = [gate, ...gatesOf(room).sort((x, y) => hyp(x.center, o.pos) - hyp(y.center, o.pos))].find(
        g => g?.o?.barricaded && !peeks.has(g.o) && hyp(o.pos, g.center) < 6 && Math.abs(g.floor - o.pos.y) < 1 && (g.kind !== 'window' || g.y < 1.3) && G.world.los(o.eye, a.copy(g.center).lerp(o.eye, 0.12).setY(g.floor + 1.35))
      ),
      w = g?.o;
    if (!w || rnd() > 0.7 || peeks.size > 5 || !mayMove(o) || G.ops.list.some(m => m !== o && m.brain?.hole?.w === w)) return false;
    gate = g;
    const s = w.sides.reduce((x, z) => (x.distanceTo(o.pos) < z.distanceTo(o.pos) ? x : z)),
      c = nav.cell(s, 1.5, true);
    if (c < 0) return false;
    B.hole = { w, p: nav.pos(c), t: now, y: Math.max(rnd() < 0.4 ? 0.95 : 1.38, gate.kind === 'window' ? gate.y + 0.25 : 0), floor: gate.floor };
    return true;
  }
  if (!H.w.barricaded || now - H.t > 9 || B.target || (H.done && now > H.done)) {
    B.hole = null;
    return false;
  }
  B.watch = (H.at ||= new V()).copy(H.w.center).setY(H.floor + H.y);
  if (hyp(o.pos, H.w.center) > 1.1 && !B.arrived) {
    B.move(H.p, 2, { danger: 0.5, loose: 0.05 });
    return true;
  }
  B.stop();
  H.k ||= now + 0.35;
  if (!H.done && now > H.k) {
    H.done = now + 0.5;
    o.rig.play('melee', 0.5);
    const y = G.world.peekHole?.(H.w.id, H.floor + H.y, a.copy(H.w.center).sub(o.eye).setY(0).normalize());
    if (y != null) {
      const c = H.w.center.clone().setY(y),
        i = H.w.sides.indexOf(H.w.sides.reduce((x, z) => (x.distanceTo(o.pos) < z.distanceTo(o.pos) ? x : z)));
      peeks.set(H.w, { c, t: now, out: !indoors(H.w.sides[1 - i]) });
      holes.push({ pos: c.clone(), t: now, w: 0.3 });
      G.emit('noise', { pos: o.pos, loud: 0.45, team: o.team });
      G.emit('peekHole', { op: o, id: H.w.id });
    }
  }
  return true;
}
/** what somebody who covers that way in should look at: the hole, if there is one */
export const through = (g, out) => (peeks.has(g?.o) && g.o.barricaded ? out.copy(peeks.get(g.o).c) : eyeAt(g, out));
/** the holes he can look through from here, to be added to what he watches */
export function holesNear(o, room) {
  const L = [];
  for (const g of gatesOf(room)) if (peeks.has(g.o) && g.o.barricaded && G.world.los(o.eye, a.copy(peeks.get(g.o).c).lerp(o.eye, 0.08))) L.push(peeks.get(g.o).c);
  return L;
}
// ---------------------------------------------------------------- flashbangs
/** thrown: everybody of his near it hears about it, stops, turns his face away, and goes in as it pops */
export function flashOut(o, target, at) {
  const T = target.clone();
  for (const m of G.ops.list) {
    const B = m.brain;
    if (m.team !== o.team || !B?.mem || !standing(m) || hyp(m.pos, T) > 12 || Math.abs(m.pos.y - T.y) > 3) continue;
    B.flashAt = at;
    B.flashP = T;
    if (hyp(m.pos, T) < 8) B.tradeT = Math.max(B.tradeT || 0, at + 2.6);
  }
  G.emit('flashOut', { op: o, target: T, at });
}
/** -> true: he stands and looks away */
export function shield(B) {
  const t = (B.flashAt || 0) - G.time;
  return !!B.flashP && t > -0.12 && t < 1.25 && !B.target;
}
export function away(B, out) {
  const o = B.op;
  a.copy(o.pos).sub(B.flashP).setY(0);
  if (a.lengthSq() < 0.01) a.set(1, 0, 0);
  return out.copy(o.eye).addScaledVector(a.normalize(), 4);
}
void b;
