// Holding a place: the defuser at work, the ride on its way, a charge ticking down, the site around the player in defence. Nobody runs about then.
// The ways in are found and shared out, the likelier the more men, and each man gets one place for the whole of it: behind something, with one step or
// a head's height to his own way in, out of sight of as many others as can be had, two on one door from two sides. In a fight he works from exactly
// there (dig.js, through B.postOf). He leaves it only to stop somebody at the defuser, to switch it back on, for a man on the floor, a grenade, or
// when the places are shared out again because one of ours has fallen or the player has moved on.
import * as THREE from 'three';
import { G, standing, wrapAngle } from '../core/ctx.js';
import { nav } from './nav.js';
import { gatesOf, eyeAt, survey, angleTo, overlook } from './posts.js';
import { known } from './know.js';
import { hides, peeksFrom, mayMove } from './tactics.js';
const V = THREE.Vector3,
  rnd = Math.random,
  R = (x, y) => x + rnd() * (y - x),
  a = new V(),
  b = new V(),
  c = new V(),
  hyp = (p, q) => Math.hypot(p.x - q.x, p.z - q.z),
  far = (p, q) => hyp(p, q) + Math.abs(p.y - q.y) * 2,
  indoors = p => {
    const r = nav.room(p);
    return !!r && !r.outdoor;
  };
const REACH = 9, // metres from the middle of it, at most
  GAP = 2, // and between two men
  LEASH = 2.6, // so far from his place he may look for a better one while he is shot at
  SHARE = [1, 0.6, 0.28, 0.12, 0.05]; // what the first, the second, the third man on one way in is worth
const BLAST = 7.8;
const H = { attack: null, defend: null };
export const stats = { plans: 0, moves: 0 }; // tests read this
const ledBy = t => {
  const p = G.player?.op;
  return p && p.team === t && standing(p) ? p : null;
};
// does he stand here for it? Whoever has been told something else does that
function mine(o, h) {
  const d = o.orders;
  if (!d || d.done || !ledBy(o.team)) return true;
  return (d.id === 'follow' && !(d.told > h.t0)) || d.id === 'post';
}
// ---------------------------------------------------------------- is there something to hold, and where
const busy = t =>
  G.ops.list.some(o => o.team === t && !o.civ && ((o.downed && o.alive) || (standing(o) && o.brain?.mem && [...o.brain.mem.values()].some(k => standing(k.op) && G.time - k.seenT < 6))));
const anchor = { p: new V(), t: 0 };
function what(t) {
  const M = G.match,
    p = ledBy(t),
    old = H[t];
  // in defence they are in their places before the clock runs out, whoever has no more boards to put up
  if ((M.phase !== 'action' && !(M.phase === 'prep' && t === 'defend' && !G.job && M.time < 9)) || G.sandbox?.on) return null;
  if (G.hunt?.on) {
    if (t !== 'attack') return null;
    const Z = G.hunt;
    if (Z.stage === 'hold' || !p) return { id: 'hunt', at: Z.spot };
    // he is about to set it: they take their places while he does
    return Z.stage === 'arm' && far(p.pos, Z.spot) < (old ? 12 : 8) ? { id: 'hunt', at: Z.spot } : null;
  }
  if (G.rescue?.on) {
    const Z = G.rescue,
      h = Z.host;
    if (t !== 'attack' || Z.stage !== 'out' || !standing(h)) return null;
    if (!p) {
      if (hyp(h.pos, Z.exit.pos) < 4.5) return Z.here ? null : { id: 'exit', at: Z.exit.pos };
      // nobody walks them out through a fight, or leaves a man of ours on the floor for it
      return indoors(h.pos) && (Z.ride > 14 || (G.match.time > 40 && busy(t))) ? { id: 'wait', at: old?.id === 'wait' ? old.at : h.pos } : null;
    }
    if (hyp(p.pos, Z.exit.pos) < (old?.id === 'exit' ? 6 : 4)) return { id: 'exit', at: Z.exit.pos };
    if (old?.id === 'wait') return hyp(p.pos, old.at) < 4.5 ? { id: 'wait', at: old.at } : null;
    return G.time - anchor.t > 2.5 && far(h.pos, p.pos) < 7 ? { id: 'wait', at: anchor.p } : null;
  }
  if (t === 'attack') return M.plant.state === 'planted' ? { id: 'charge', at: M.plant.pos } : null;
  // the player's own men in defence, round him. The others have the plan in posts.js
  if (!p || M.plant.state === 'planted' || !G.ops.list.some(o => o.team === t && o.orders?.id === 'post' && !o.orders.done)) return null;
  if (old && (hyp(p.pos, old.at) < 6 || G.time - old.t0 < 7) && Math.abs(p.pos.y - old.at.y) < 1.6) return { id: 'post', at: old.at };
  return G.time - anchor.t > 0.8 || !old ? { id: 'post', at: p.pos } : { id: 'post', at: old.at };
}
const menOf = (t, h) => G.ops.list.filter(o => o.team === t && !o.isPlayer && !o.civ && o.brain && standing(o) && mine(o, h) && !(h.id === 'post' && o.orders?.id !== 'post') && !(h.id === 'charge' && ledBy(t) && o.orders?.id === 'follow' && hyp(ledBy(t).pos, h.at) > 14));
// ---------------------------------------------------------------- the ways in
function open(h, n) {
  const r = nav.room(h.at),
    P = gatesOf;
  h.rooms = new Set();
  h.ways = [];
  if (!r || r.outdoor) return;
  h.rooms.add(r.id);
  const area = q => (q.max[0] - q.min[0]) * (q.max[2] - q.min[2]);
  let A = area(r);
  // a small room: next door belongs to it
  for (let k = 0; k < 2 && A < 4 * (n + 1); k++) {
    let best = null,
      bs = -1e9;
    for (const id of h.rooms)
      for (const g of P(id)) {
        if (g.kind === 'window' || g.kind === 'stairs' || g.o?.barricaded) continue;
        const z = g.rooms.find(x => x && !h.rooms.has(x)),
          q = z && nav.roomById(z);
        if (!q || q.outdoor || Math.abs(q.min[1] - r.min[1]) > 1) continue;
        const v = Math.min(30, area(q)) - P(z).length * 3 - hyp(g.center, h.at);
        if (v > bs) {
          bs = v;
          best = q;
        }
      }
    if (!best || bs < -8) break;
    h.rooms.add(best.id);
    A += area(best);
  }
  for (const id of h.rooms)
    for (const g of P(id)) {
      if (g.rooms.every(x => h.rooms.has(x))) continue; // from one of ours to the other
      if (g.kind === 'window' && (g.floor > 1.5 || !g.outside)) continue;
      const eye = eyeAt(g, new V()),
        q = nav.roomById(id),
        k = Math.sign(((q.min[0] + q.max[0]) / 2 - eye.x) * g.normal.x + ((q.min[2] + q.max[2]) / 2 - eye.z) * g.normal.z) || 1;
      eye.addScaledVector(g.normal, 0.3 * k); // on our side of it, or the boards would be in the way
      h.ways.push({ g, id: g.id, room: id, eye, w: (g.kind === 'window' ? 0.3 : g.kind === 'stairs' ? 1.1 : 1) * (g.o?.barricaded ? 0.5 : 1), n: 0 });
    }
}
// where they would come through on their way from every side of the ground: asked of the same search that shows them the way
function routes(h) {
  h.req = G.world.layout.spawns.attack.map(s => nav.request(a.set(...s.pos), h.at, { team: 'defend', danger: 0, vault: 2.5, barr: 16 }));
}
function weigh(h) {
  if (!h.req || h.req.some(q => !q.done)) return false;
  const L = h.req.map(q => q.path).filter(q => q?.length > 1);
  h.req = null;
  if (!L.length) return false;
  if (!h.rooms.size) {
    // in the open: the place on each road from where he sees us for the first time
    const e = b.copy(h.at).setY(h.at.y + 1.3).clone();
    for (const q of L) {
      let i = q.length - 1;
      while (i > 0 && hyp(q[i], h.at) < 16 && G.world.los(e, a.copy(q[i]).setY(q[i].y + 1.4))) i--;
      const p = q[Math.min(q.length - 1, i + 1)],
        z = hyp(p, h.at) > 4 ? p : q[i],
        w = h.ways.find(x => hyp(x.p, z) < 4);
      if (w) w.w += 1 / L.length;
      else h.ways.push({ id: 'road' + h.ways.length, p: z.clone(), eye: z.clone().setY(z.y + 1.45), w: 0.25 + 1 / L.length, n: 1 });
    }
    return true;
  }
  for (const q of L) {
    let j = q.length - 1;
    while (j > 0 && h.rooms.has(nav.room(q[j - 1])?.id)) j--;
    const p = q[j],
      o = q[Math.max(0, j - 1)];
    let best = null,
      bd = 3;
    for (const w of h.ways) {
      const D = Math.min(hyp(w.eye, p), hyp(w.eye, o), hyp(w.eye, a.copy(p).lerp(o, 0.5))) + Math.abs(w.g.floor - p.y);
      if (D < bd) {
        bd = D;
        best = w;
      }
    }
    if (best) best.n++;
  }
  for (const w of h.ways) w.w = w.w * 0.45 + (w.n / L.length) * 1.6;
  return true;
}
// ---------------------------------------------------------------- the places. Searched a little per frame
const slots = new Map(); // spot of the survey -> way -> what it is worth from there
function nestAt(p, th, near) {
  // hidden here, up over it or a step to the side to look
  const E = [th];
  if (hides(p, th)) {
    const w = peeksFrom(p, E);
    if (w.peeks.length) return { pos: p.clone(), peeks: w.peeks, low: w.low, post: true };
  }
  // no more than a table: on his knees behind it half of him is out of the way
  if (!G.world.los(th, c.copy(p).setY(p.y + 0.62)) && G.world.los(th, c.setY(p.y + 1.5))) return { pos: p.clone(), peeks: [p.clone()], low: true, half: true, post: true };
  if (!near) return null;
  let best = null,
    bd = 2.2;
  for (let i = 0; i < 24; i++) {
    const an = i * 0.785 + ((i / 8) | 0) * 0.4,
      r = 0.6 + ((i / 8) | 0) * 0.5,
      k = nav.cell(a.set(p.x + Math.cos(an) * r, p.y, p.z + Math.sin(an) * r), 0, true);
    if (k < 0) continue;
    nav.pos(k, c);
    const D = hyp(c, p) + (nav.doorNear(c, 0.8) ? 2 : 0);
    if (D >= bd || !hides(c, th) || !nav.straight(c, p)) continue;
    bd = D;
    best = c.clone();
  }
  return best && { pos: best, peeks: [p.clone()], low: false, post: true };
}
// the survey was made with the boards up, and only looks at the middle of a doorway
function sight(s, w) {
  const d = hyp(s.pos, w.eye);
  if (d < 2.4 || d > 11 || !G.world.los(a.copy(s.pos).setY(s.pos.y + 1.5), w.eye)) return null;
  return { d, off: Math.acos(Math.min(1, Math.abs(((s.pos.x - w.eye.x) * w.g.normal.x + (s.pos.z - w.eye.z) * w.g.normal.z) / d))), low: false };
}
const seen = (e, p, y) => G.world.los(e, c.copy(p).setY(p.y + y));
function value(h, w, N, s0) {
  // what else can see him there. Behind his cover it matters more than at the edge of it
  let v = s0 + 2.6 + (N.half ? -1.6 : N.low ? 0.5 : 0);
  const P = N.peeks[0];
  for (const q of h.ways) {
    if (q === w) continue;
    const k = Math.min(1.2, q.w);
    if (seen(q.eye, N.pos, 1)) v -= 1.7 * k;
    if (N.low ? false : seen(q.eye, P, 1.3)) v -= 0.8 * k;
  }
  const D = hyp(N.pos, h.at);
  if (D < 1.4) v -= 2.5; // room for whoever has his hands on it
  v -= Math.max(0, D - 5) * 0.32;
  const at = b.copy(h.at).setY(h.at.y + 0.6);
  return { w, pos: N.pos, look: P, N, v, eyes: G.world.los(a.copy(P).setY(P.y + 1.5), at), y: Math.atan2(P.x - w.eye.x, P.z - w.eye.z), dip: seen(w.eye, P, 0.98) };
}
function* build(h) {
  if (h.rooms.size)
    for (const w of h.ways) {
      const L = [];
      for (const id of h.rooms)
        for (const s of survey.spots.get(id) || []) {
          if (s.door) continue;
          const v = s.sees.get(w.id) || sight(s, w);
          if (!v || v.d < 2.4 || v.d > 11 || hyp(s.pos, h.at) > REACH) continue;
          const s0 = 1.3 * Math.sin(Math.min(1.45, v.off)) + Math.min(v.d, 6) * 0.16 + (s.edge ? 0.4 : 0) + (v.low ? 0.7 : 0);
          let x = s0;
          for (const q of h.ways) if (q !== w && s.sees.has(q.id)) x -= 0.6 * Math.min(1.2, q.w);
          L.push({ s, s0, x: x + rnd() * 0.5 });
        }
      L.sort((x, y) => y.x - x.x);
      let got = 0;
      for (const q of L.slice(0, 26)) {
        if (got >= 9) break;
        let m = slots.get(q.s);
        if (!m) slots.set(q.s, (m = new Map()));
        if (!m.has(w.id) || (m.get(w.id) && !hides(m.get(w.id).pos, w.eye))) m.set(w.id, nestAt(q.s.pos, w.eye, true));
        const N = m.get(w.id);
        if (N && !h.all.some(z => z.w === w && hyp(z.pos, N.pos) < 0.5)) {
          h.all.push(value(h, w, { ...N, peeks: N.peeks.slice() }, q.s0));
          got++;
        }
        yield;
      }
      // a bare room: against the wall, off to the side, is still better than the middle of it
      if (got < 2)
        for (const q of L.slice(0, 5)) {
          const z = value(h, w, { pos: q.s.pos.clone(), peeks: [q.s.pos.clone()], low: false, post: true, bare: true }, q.s0 - 3);
          h.all.push(z);
          yield;
        }
    }
  else {
    const done = new Set();
    for (let k = 0; k < 110; k++) {
      const r = 1.6 + Math.sqrt((k + 0.5) / 110) * (REACH - 1.6),
        an = k * 2.4,
        i = nav.cell(a.set(h.at.x + Math.cos(an) * r, h.at.y, h.at.z + Math.sin(an) * r), 1, true);
      if (i < 0 || done.has(i)) continue;
      done.add(i);
      const p = nav.pos(i).clone();
      if (Math.abs(p.y - h.at.y) > 1.3 || nav.doorNear(p, 0.9)) continue;
      for (const w of h.ways) {
        const D = hyp(p, w.eye);
        if (D < 3) continue;
        const N = nestAt(p, w.eye, false);
        if (N) h.all.push(value(h, w, N, 0.6 + (indoors(p) === indoors(h.at) ? 0.4 : 0)));
        yield;
      }
    }
    // nothing on the whole lawn: a ring, on one knee, backs to each other
    for (const w of h.ways)
      for (const s of [0.5, -0.5, 1.1, -1.1]) {
        const y = Math.atan2(w.eye.x - h.at.x, w.eye.z - h.at.z) + s,
          i = nav.cell(a.set(h.at.x + Math.sin(y) * 3, h.at.y, h.at.z + Math.cos(y) * 3), 2, true);
        if (i < 0) continue;
        const p = nav.pos(i).clone();
        h.all.push(value(h, w, { pos: p, peeks: [p], low: false, post: true, bare: true }, -3));
        yield;
      }
  }
}
// ---------------------------------------------------------------- who goes where
function share(h, men) {
  stats.plans++;
  const got = [],
    load = new Map(),
    p = ledBy(h.team),
    ours = new Set([...h.by.values()]);
  let eyes = false;
  // the player looks after what is in front of him, but nobody relies on it: he counts for a third of a man
  for (let k = 0; k < men.length; k++) {
    let best = null,
      bs = -1e9;
    for (const q of h.all) {
      if (got.includes(q)) continue;
      const n = load.get(q.w) || 0;
      let v = q.v + 4.2 * q.w.w * (SHARE[n] ?? 0) + (!n && q.w.w > 0.4 ? 2.5 : 0) + (ours.has(q) ? 1.3 : 0) + (q.eyes ? (eyes ? 0.2 : k === men.length - 1 ? 2.5 : 0.9) : 0) - (G.time < (q.bad || 0) ? 3 : 0);
      for (const z of got) {
        const D = hyp(z.pos, q.pos);
        if (D < GAP) v -= (GAP - D) * 3;
        if (z.w === q.w) {
          const y = Math.abs(wrapAngle(z.y - q.y));
          v += y > 0.6 && y < 2.4 ? 0.9 : y < 0.3 ? -0.9 : 0;
        }
      }
      // near enough to help one another
      if (got.length) v -= Math.max(0, Math.min(...got.map(z => hyp(z.pos, q.pos))) - 5.5) * 0.6;
      if (p && hyp(p.pos, q.pos) < 1.1) v -= 1.5;
      let near = 99;
      for (const o of men) near = Math.min(near, far(o.pos, q.pos));
      v -= Math.min(near, 12) * 0.05;
      if (v > bs) {
        bs = v;
        best = q;
      }
    }
    if (!best) break;
    got.push(best);
    load.set(best.w, (load.get(best.w) || 0) + 1);
    eyes ||= best.eyes;
  }
  // the shortest way for all of them together. Who has a place of these already keeps it
  let L = null,
    bd = 1e9;
  const go = (i, free, acc, sum) => {
    if (sum >= bd) return;
    if (i === men.length || !free.length) {
      bd = sum;
      L = acc;
      return;
    }
    for (const q of free) go(i + 1, free.filter(z => z !== q), [...acc, q], sum + far(men[i].pos, q.pos) + (h.by.get(men[i]) === q ? -4 : 0));
  };
  go(0, got, [], 0);
  h.by = new Map(men.map((o, i) => [o, L?.[i]]).filter(q => q[1]));
  if (!h.said && p && h.id !== 'post') {
    h.said = true;
    const o = men.slice().sort((x, y) => far(x.pos, p.pos) - far(y.pos, p.pos))[0];
    G.emit('bark', { op: o, kind: 'order', text: h.rooms.size ? 'We take the doors' : 'Into cover, eyes out', icon: 'shield' });
  }
  h.n = men.length;
  h.shareT = G.time;
  for (const o of men) if (o.brain) o.brain.standN = null;
}
// ---------------------------------------------------------------- every frame, from ai.js
let pace = 0;
export function tick(dt) {
  const P = G.player?.op;
  if (P) {
    if (hyp(P.pos, anchor.p) > 1.6 || Math.abs(P.pos.y - anchor.p.y) > 1) {
      anchor.p.copy(P.pos);
      anchor.t = G.time;
    }
  }
  if (!survey.ready) return;
  pace -= dt;
  const look = pace <= 0;
  if (look) pace = 0.2;
  for (const t of ['attack', 'defend']) {
    if (look) {
      const w = what(t),
        old = H[t];
      if (!w) H[t] = null;
      else if (!old || old.id !== w.id || far(old.at, w.at) > 1.5) {
        const h = (H[t] = { id: w.id, team: t, at: w.at.clone(), t0: old?.id === w.id ? old.t0 : G.time, by: new Map(), all: [], n: -1, ph: 0, said: old?.id === w.id && old.said });
        open(h, menOf(t, h).length);
        routes(h);
        h.since = G.time;
      }
    }
    const h = H[t];
    if (!h) continue;
    if (h.ph === 0) {
      if (h.rooms.size) {
        h.ph = 1;
        h.work = build(h);
      } else if (weigh(h)) {
        h.ph = 1;
        h.work = build(h);
      } else if (!h.req) H[t] = null;
    }
    if (h.work) {
      const t0 = performance.now();
      for (let k = 0; k < 400 && performance.now() - t0 < 1.2; k++)
        if (h.work.next().done) {
          h.work = null;
          break;
        }
      if (h.work && (!h.all.length || G.time - h.since < 0.8)) continue;
    }
    if (!look) continue;
    if (h.rooms.size && h.req && weigh(h)) h.n = -1; // now it is known which way they will come
    const men = menOf(t, h);
    if (men.length && h.all.length && (!h.req || G.time - h.since > 1.5) && (h.n !== men.length || men.some(o => !h.by.has(o))) && !h.work && G.time - (h.shareT ?? -9) > 1.2) share(h, men);
  }
}
export function reset() {
  H.attack = H.defend = null;
  slots.clear();
  anchor.t = 0;
}
// ---------------------------------------------------------------- what the rest asks
export const holding = o => {
  const h = o && H[o.team];
  return h && !o.isPlayer && mine(o, h) && !(h.id === 'post' && o.orders?.id !== 'post') ? h : null;
};
/** his place, in the form of the posts in posts.js */
export function postOf(B) {
  const q = holding(B.op)?.by.get(B.op);
  if (!q) return null;
  if (B.standN?.q !== q) B.standN = { q, stand: true, pos: q.pos, g: q.w.g || null, low: q.N.low, room: q.w.room, nest: { ...q.N, peeks: q.N.peeks.slice() }, eye: q.w.eye };
  return B.standN;
}
export function leash(B) {
  const q = postOf(B);
  return q ? { p: hyp(q.pos, B.op.pos) < LEASH + 2.5 ? q.pos : B.op.pos, r: B.nest?.broke ? LEASH + 2 : LEASH } : null;
}
// somebody has his hands on it
function tampered(o, h) {
  if (h.id === 'hunt') return G.hunt.pull > 0.02 && !G.hunt.off && standing(G.hunt.job) && hyp(G.hunt.job.pos, h.at) < 2;
  return h.id === 'charge' && (G.ops.list.some(m => m.job === 'defuse' && m.team !== o.team) || (G.player?.op?.team !== o.team && G.player?.op?.job === 'defuse'));
}
const freeMen = h => [...h.by.keys()].filter(m => standing(m) && !m.brain.target && !(m.stunT > 0));
const line = (o, h) => G.world.los(o.eye, a.copy(h.at).setY(h.at.y + 0.75));
/** called from Brain.think in place of an order to follow. true: he holds, and has no other business */
export function goal(B, add) {
  const o = B.op,
    h = holding(o);
  if (!h || (h.id === 'charge' && !h.by.has(o)) || (G.match.phase === 'prep' && B.task && !B.task.done)) return false;
  B.lockAim = false;
  if (h.id === 'hunt') {
    const Z = G.hunt,
      led = ledBy(o.team);
    // switched off, or not on yet and nobody to do it: the nearest one who has his hands free, once nobody looks at it any more
    if ((Z.stage === 'hold' && Z.off) || (Z.stage === 'arm' && !led)) {
      const now = G.time;
      h.offT ||= now;
      if (!led || hyp(led.pos, h.at) > 9 || now - h.offT > 2.5) {
        let w = h.fix;
        if (!standing(w) || w.brain.target || (w.brain.noPath || 0) > 2 || !freeMen(h).includes(w)) w = h.fix = freeMen(h).sort((x, y) => far(x.pos, h.at) - far(y.pos, h.at))[0] || (h.by.size ? null : o);
        const hot = [...B.mem.values()].some(k => standing(k.op) && now - k.seenT < 1.2 && G.world.los(a.copy(k.pos).setY(k.pos.y + 1.4), b.copy(h.at).setY(h.at.y + 0.9)));
        if (w === o && !hot && !(led && G.player.op.job)) add('set', 1.16, null);
      }
    } else h.offT = 0;
  }
  if (tampered(o, h) && !B.target) {
    if (line(o, h)) h.lineT = G.time;
    else {
      const L = freeMen(h).sort((x, y) => far(x.pos, h.at) - far(y.pos, h.at));
      if (G.time - (h.lineT || -9) > 0.5 && L.indexOf(o) >= 0 && L.indexOf(o) < 2) add('deny', 1.25, h);
    }
  }
  // nobody can stop it any more: out of there, before it takes them along
  if (h.id === 'charge' && (G.match.plant.timer ?? 99) < 5.8 && !tampered(o, h)) add('stand', 1.65, null, 'out');
  add('stand', 0.9, null, 'stand');
  return true;
}
// the nearest place with a line on it, not onto it
export function deny(B) {
  const o = B.op,
    s = B.goal.s,
    h = B.goal.data,
    q = h.at;
  if (!tampered(o, h)) return void (B.rethink = 0);
  B.watch = s.w ||= new V(q.x, q.y + 0.75, q.z);
  if (line(o, h)) return void (B.stop(), (h.lineT = G.time));
  if (!s.p) s.p = overlook(q, { min: 1.4, max: 8, team: o.team, from: o.pos, taken: [...h.by.keys()].filter(m => m !== o).map(m => m.brain.goal?.s?.p || m.pos) })?.pos || q.clone();
  B.move(s.p, 4.4, { danger: 0.3 });
}
const tag = (o, st, x) => {
  const d = o.orders;
  if (d && !d.done) {
    d.st = st;
    d.label = x;
  }
};
const NAME = { hunt: 'Holding the defuser', exit: 'Holding the pick-up', wait: 'Holding here', charge: 'Guarding the charge', post: 'On post' };
export function run(B, dt) {
  const o = B.op,
    now = G.time,
    h = holding(o),
    s = B.goal.s;
  if (!h) return void (B.rethink = 0);
  if (B.goal.key === 'out') {
    if (!s.p) {
      let bs = 1e9;
      for (let i = 0; i < 40; i++) {
        const r = BLAST + 0.4 + (i % 4) * 1.2,
          k = nav.cell(a.set(h.at.x + Math.cos(i * 2.4) * r, h.at.y, h.at.z + Math.sin(i * 2.4) * r), 2, true);
        if (k < 0) continue;
        const v = hyp(nav.pos(k, b), o.pos) + (nav.straight(o.pos, b) ? 0 : 3) + [...h.by.keys()].filter(m => m !== o && m.brain.goal?.s?.p && hyp(m.brain.goal.s.p, b) < 1).length * 2;
        if (v < bs && hyp(b, h.at) > BLAST) {
          bs = v;
          s.p = b.clone();
        }
      }
      s.p ||= o.pos.clone();
    }
    B.wantC = B.arrived ? 1 : 0;
    return void B.move(s.p, 5.1, { danger: 0.6, drop: 3 });
  }
  B.alert = Math.max(B.alert, 0.8);
  const q = postOf(B);
  if (!q) {
    // no place for him yet: still, small, and watching a way in
    if (far(o.pos, h.at) > 12) return void B.move(h.at, 4, { danger: 1 });
    B.stop();
    B.wantC = 1;
    const w = h.ways.length && h.ways[o.index % h.ways.length];
    if (w) B.watch = w.eye;
    return;
  }
  const N = q.nest,
    con = known(B, 6),
    D = con ? con.pos.distanceTo(o.pos) : 99;
  if (s.q !== q) {
    s.q = q;
    s.up = false;
    s.t = 0;
    s.in = false;
    stats.moves++;
  }
  if (!s.in) {
    const d = hyp(o.pos, N.pos) + (Math.abs(o.pos.y - N.pos.y) > 1 ? 5 : 0);
    if (d < 0.35 || (B.arrived && d < 0.6)) {
      s.in = true;
      s.t = R(0.2, 0.7);
      B.stop();
    } else {
      tag(o, 'move', 'Taking his place');
      // somebody is close: not two at once
      if (D < 12 && now - con.t < 3 && !(B.moverT > now) && !mayMove(o)) {
        B.stop();
        B.wantC = 1;
        B.watch = angleTo(o.eye, con.pos, (s.cw ||= new V())) || q.eye;
        return;
      }
      if (d > 1) B.moverT = now + 0.3;
      B.move(N.pos, d > 4 ? 4.6 : 3, { danger: 1, loose: 0.03, drop: d > 12 ? 9 : 1.2 });
      if (d < 4) {
        B.glance.copy(q.eye);
        B.glanceT = now + 0.1;
      }
      return;
    }
  }
  tag(o, 'post', NAME[h.id]);
  // where his gun points: his own way in, whatever is heard elsewhere. Unless it is right beside him
  B.watch = q.eye;
  if (tampered(o, h) && line(o, h)) {
    B.watch = s.dw ||= new V(h.at.x, h.at.y + 0.75, h.at.z);
    return;
  }
  const hot = !!con && now - con.t < 4 && D < 14;
  if (hot) {
    const w = angleTo(o.eye, con.pos, (s.cw ||= new V()));
    if (w && (D < 5 || Math.abs(wrapAngle(Math.atan2(-(w.x - o.pos.x), -(w.z - o.pos.z)) - Math.atan2(-(q.eye.x - o.pos.x), -(q.eye.z - o.pos.z)))) < 0.7)) B.watch = w;
    B.tryWall(con);
    B.tryNade(con);
  } else if (o.ammo < (o.stats.mag || 30) * 0.7) {
    B.reload();
    s.up = false;
    s.t = Math.max(s.t, 0.6);
  }
  // up and down by turns with whoever has the same way in. Alone he is up most of the time: somebody has to see them come
  if ((s.t -= dt) <= 0 && !(B.reloadT > 0.2)) {
    const two = [...h.by].filter(([m, z]) => m !== o && z.w === q.q.w && standing(m) && m.brain.goal?.k === 'stand'),
      up = two.some(([m]) => m.brain.goal.s.up);
    if (s.up && !hot) {
      if (two.length ? !up : rnd() < 0.7) s.t = R(1, 2);
      else {
        s.up = false;
        s.t = two.length ? R(3, 5) : R(0.8, 1.6);
      }
    } else if (!s.up && up && !hot) s.t = R(1, 2.5);
    else {
      s.up = true;
      s.t = R(4, 8);
      s.dip = q.q.dip && rnd() < 0.7;
    }
  }
  const p = s.up && !N.low ? N.peeks[0] : N.pos;
  if (hyp(o.pos, p) > 0.2) B.move(p, 2.2, { danger: 0, loose: 0.01 });
  else if (B.path) B.stop();
  if (hyp(o.pos, N.pos) > 3) s.in = false;
  B.wantC = N.low ? (s.up ? 0 : 1) : N.bare || s.dip || !s.up ? 1 : 0;
}
export const plan = t => H[t]; // for src/ui/brains.js and tests
