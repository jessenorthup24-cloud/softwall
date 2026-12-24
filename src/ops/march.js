// Through a building a room at a time. A pair or a team of three stops at the wall on both sides of the next way in, the first man looks through it
// while the others stay out of the line, then they go in one after the other, each to a corner of his own, look the room over, watch what leads
// out of it, and only then comes the next door. Whoever is shot at fights from cover (dig.js) and the others wait or help; nobody runs ahead.
import * as THREE from 'three';
import { G, standing } from '../core/ctx.js';
import { nav } from './nav.js';
import { stairAt, count } from './know.js';
import { use } from './ai.js';
import { gatesOf, eyeAt, survey } from './posts.js';
import { sector } from './tactics.js';
import { portalOf, stackSpots, exposure } from '../squad/geo.js';
const V = THREE.Vector3,
  rnd = Math.random,
  R = (x, y) => x + rnd() * (y - x),
  a = new V(),
  b = new V(),
  hyp = (p, q) => Math.hypot(p.x - q.x, p.z - q.z),
  roomAt = p => nav.room(p)?.id || null;
/** men: who goes, to: where in the end, first: an opening they stand at already (gate-like: { o } or { in, out }) -> a march, to be kept by the squad */
export function march(men, to, { first = null, rush = false } = {}) {
  const m = { to: to.clone(), legs: null, i: -1, ph: 'plan', t: G.time, spots: new Map(), rush, first, done: false };
  m.req = nav.request(first ? first.in : men[0].pos, to, { team: men[0].team, danger: 0.4, barr: 4, noVault: true, drop: 9 });
  return m;
}
// the ways in along a path, in order
function legsOf(path) {
  const L = [];
  let r0 = roomAt(path[0]),
    p0 = path[0];
  for (let i = 1; i < path.length; i++) {
    const p = path[i - 1],
      q = path[i],
      n = Math.max(1, Math.ceil(hyp(p, q) / 0.3));
    for (let k = 1; k <= n; k++) {
      a.copy(p).lerp(q, k / n);
      const r = roomAt(a);
      if (r === r0) {
        p0 = a.clone();
        continue;
      }
      let best = null,
        bd = 1.6;
      for (const g of survey.gates) {
        if (g.kind === 'stairs' || Math.abs(g.floor - a.y) > 1.2 || !(g.rooms.includes(r) && g.rooms.includes(r0))) continue;
        const D = hyp(g.center, a);
        if (D < bd) {
          bd = D;
          best = g;
        }
      }
      if (best) L.push({ o: best.o, from: p0.clone(), room: r });
      else {
        const s = stairAt(a) || stairAt(p0);
        if (s && L.at(-1)?.stair !== s) L.push({ stair: s, up: path.at(-1).y > p0.y || q.y > p.y, from: p0.clone(), room: null });
      }
      r0 = r;
      p0 = a.clone();
    }
    // a flight of stairs inside one and the same room
    const s = Math.abs(q.y - p.y) > 1 && (stairAt(b.copy(p).lerp(q, 0.5)) || stairAt(b.copy(p).lerp(q, 0.3)));
    if (s && L.at(-1)?.stair !== s) L.push({ stair: s, up: q.y > p.y, from: p.clone(), room: null });
  }
  return L;
}
function begin(m, men, i) {
  m.i = i;
  m.spots.clear();
  m.t = G.time;
  const l = m.legs[i];
  if (!l) return void (m.done = true);
  l.P ||= l.in
    ? null
    : portalOf(l.stair ? { kind: 'door', stair: l.stair, up: l.up } : { kind: 'door', opening: l.o, point: l.o.center }, l.from);
  if (!l.P && !l.in) return begin(m, men, i + 1);
  if (l.now) return enter(m, men);
  m.ph = 'stack';
  const P = l.P;
  if (!P) return enter(m, men);
  const S = stackSpots(P, 0.42, 2),
    // left and right of the door, whoever is nearer: nobody crosses in front of it
    lat = o => (o.pos.x - P.c.x) * P.r.x + (o.pos.z - P.c.z) * P.r.z,
    L = men.slice().sort((x, y) => hyp(x.pos, P.a) - hyp(y.pos, P.a)),
    use = [0, 0];
  for (const o of L) {
    let s = lat(o) < 0 ? 0 : 1;
    if (use[s] > use[1 - s] && S[1 - s][use[1 - s]]) s = 1 - s;
    if (!S[s][use[s]]) s = 1 - s;
    const k = use[s]++,
      p = S[s][k] || P.a.clone().addScaledVector(P.n || P.f, 0.6 + (use[0] + use[1]) * 0.7);
    m.spots.set(o, { p, k: m.spots.size, side: s, w: P.c.clone().setY(P.c.y + 1.35) });
  }
}
// two corners of the next room, off to the sides of the way in and out of the lines through its other doors
function enter(m, men) {
  const l = m.legs[m.i],
    P = l.P,
    b0 = P ? P.b : l.in,
    a0 = P ? P.a : l.out,
    n = a.copy(a0).sub(b0).setY(0).normalize().clone(),
    r = roomAt(b0),
    took = [],
    order = men.slice().sort((x, y) => (m.spots.get(x)?.k ?? 9) - (m.spots.get(y)?.k ?? 9) || hyp(x.pos, a0) - hyp(y.pos, a0));
  m.spots.clear();
  m.ph = 'go';
  m.t = G.time;
  m.room = r;
  order.forEach((o, i) => {
    let best = null,
      bs = 1e9;
    for (const q of survey.spots.get(r) || []) {
      const D = hyp(q.pos, b0);
      if (q.door || D < 0.9 || D > 5.5 || Math.abs(q.pos.y - b0.y) > 0.8) continue;
      const lat = (q.pos.x - b0.x) * n.z - (q.pos.z - b0.z) * n.x,
        deep = -((q.pos.x - b0.x) * n.x + (q.pos.z - b0.z) * n.z);
      let s = Math.abs(D - 2.6) * 0.5 + (q.edge ? 0 : 1.6) + (Math.abs(lat) < 0.9 ? 2.5 : 0) + Math.max(0, deep - 3) * 0.6;
      if (took.length) {
        if (took.some(z => hyp(z.p, q.pos) < 1.7)) continue;
        s += took[0].lat * lat > 0 ? 1.8 : 0;
      }
      s += Math.min(3, nav.dangerAt(o.team, q.pos)) * 0.5;
      if (s < bs) s += exposure(q.pos) * 2.5;
      if (s < bs) {
        bs = s;
        best = { p: q.pos, lat };
      }
    }
    if (best) took.push(best);
    m.spots.set(o, { p: best ? best.p : b0, k: i, go: G.time + i * 0.7, in: true, w: best ? null : l.in });
  });
}
const shutNow = l => !!l.P?.o && G.world.isBarricaded(l.P.o.id);
const there = (o, s) => hyp(o.pos, s.p) < 0.7 && Math.abs(o.pos.y - s.p.y) < 0.8;
/** once every 0.15 s from the squad's plan. true when it is over */
export function step(m, men, busy, rush) {
  const now = G.time;
  if (m.done) return true;
  if (m.ph === 'plan') {
    if (!m.req.done) return false;
    if (!m.req.path) return (m.done = true);
    m.legs = legsOf(m.req.path);
    if (m.first) m.legs.unshift({ in: m.first.in, out: m.first.out, room: roomAt(m.first.in), now: true });
    begin(m, men, 0);
    return m.done;
  }
  // somebody is fighting: the others are where they are, watching, until that is settled
  if (busy) {
    m.t += 0.15;
    if ((m.held = (m.held || 0) + 0.15) < (rush ? 5 : 22)) return false;
  } else m.held = 0;
  const T = now - m.t,
    l = m.legs[m.i],
    al = men.filter(o => m.spots.has(o));
  if (!al.length) return void begin(m, men, m.i) || m.done;
  for (const o of men) if (!m.spots.has(o)) m.spots.set(o, { p: al[0].pos.clone(), k: 9, w: null });
  if (m.ph === 'stack') {
    const shut = shutNow(l);
    if (al.every(o => there(o, m.spots.get(o))) || T > (rush ? 3 : 9) || al.some(o => l.P?.rb && roomAt(o.pos) === l.P.rb.id)) {
      m.ph = 'peek';
      m.t = now;
      m.wait = shut ? 0.2 : rush ? 0.5 : R(1.2, 2.2);
    }
  } else if (m.ph === 'peek') {
    // somebody is known to be in there, or it is the room they came for: something goes in ahead of them, and they follow while it still works
    if (!l.thrown && T > m.wait * 0.4 && l.P?.b && !shutNow(l)) {
      l.thrown = true;
      const who = al.find(o => (o.gear?.flash > 0 || o.gear?.frag > 0) && !o.brain.target),
        hot = who && count(who.brain, l.P.b, 5, 9);
      if (who && (hot || (G.match.site?.rooms.includes(l.P.rb?.id) && rnd() < 0.35 + who.brain.sk.coop * 0.5))) {
        const at = l.P.b.clone().addScaledVector(l.P.n, -1.5);
        if (use(who, who.gear.flash > 0 ? 'flash' : 'frag', { target: at })) {
          m.t = now;
          m.wait = who.gear.flash > 0 ? 1.5 : 2.6;
          for (const o of al) o.brain.tradeT = now + m.wait + 2.5;
        }
      }
    }
    if (T > m.wait && now - m.t > m.wait) enter(m, men);
  } else if (m.ph === 'go') {
    const shut = shutNow(l);
    if (shut) m.t = Math.max(m.t, now - 1);
    if ((l.shut = (l.shut || 0) + (shut ? 0.15 : 0)) > 14 || al.every(o => there(o, m.spots.get(o))) || T > (rush ? 4 : 7)) {
      m.ph = 'look';
      m.t = now;
      m.wait = rush ? 0.4 : R(1, 2);
    }
  } else if (m.ph === 'look' && T > m.wait) begin(m, men, m.i + 1);
  return m.done;
}
/** what one man does in it */
export function run(B, dt, m) {
  const o = B.op,
    s = m?.spots.get(o),
    now = G.time;
  B.rear = false;
  if (!s) {
    B.stop();
    B.sweep();
    return;
  }
  const d = hyp(o.pos, s.p),
    l = m.legs?.[m.i];
  B.careful = true;
  if (s.go && now < s.go) {
    // the next man goes when the one in front of him is through
    B.stop();
    if (l?.P) B.watch = (s.w0 ||= l.P.c.clone().setY(l.P.c.y + 1.35));
    return;
  }
  if (!there(o, s) || (!B.arrived && B.path)) {
    B.move(s.p, m.ph === 'go' ? 3 : d > 8 ? 3.2 : 2.3, { danger: 1, loose: 0.03, noVault: true, drop: 9 });
    if (d < 2.5 && s.w && m.ph !== 'go') {
      B.glance.copy(s.w);
      B.glanceT = now + 0.1;
    }
    if (d > 0.3 && !B.arrived) return;
  }
  // in place
  if (m.ph === 'stack' || m.ph === 'peek') {
    o.high = s.k === 1 ? 1 : 0;
    if (s.k < 2) {
      B.watch = s.w;
      B.wantC = s.k === 0 ? 1 : 0;
      // round the door frame, a little at a time
      if (m.ph === 'peek' && s.k === 0) {
        B.wantC = 0;
        o.wantLean = s.side ? -1 : 1;
      }
    } else {
      B.rear = true;
      behind(B, s, l);
    }
    return;
  }
  // inside: everybody has a way in of his own to look at
  if (!s.g || now > s.gt) {
    s.gt = now + 1.2;
    s.g = sector(o, l?.P?.b);
    if (s.g) eyeAt(s.g, (s.ew ||= new V()));
  }
  B.rear = true;
  if (s.g) B.watch = s.ew;
  else B.sweep();
  B.wantC = s.k % 2;
}
// the last man looks where they came from
function behind(B, s, l) {
  if (!s.bw) {
    const o = B.op,
      r = nav.room(o.pos),
      g = r && !r.outdoor && gatesOf(r.id).filter(q => q.o !== l?.o && q.kind !== 'window').sort((x, y) => hyp(x.center, o.pos) - hyp(y.center, o.pos))[0];
    s.bw = g ? eyeAt(g, new V()) : l?.P ? o.pos.clone().addScaledVector(l.P.n || l.P.f, 6).setY(o.pos.y + 1.4) : null;
  }
  if (s.bw) B.watch = s.bw;
  else B.sweep();
}
