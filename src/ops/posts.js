// Where to stand. The rooms are surveyed once per round, a little per frame: which spots see which doorway, how far off its axis, how low the
// cover is. Defence plans pick from that: anchors who cross their fire on one doorway, someone on the stairs, roamers, never the same twice.
import * as THREE from 'three';
import { G, standing, wrapAngle } from '../core/ctx.js';
import { nav } from './nav.js';
import { holes } from './know.js';
const V = THREE.Vector3,
  rnd = Math.random,
  a = new V(),
  b = new V(),
  c = new V(),
  hyp = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
let spots = new Map(), // room id -> [spot]
  gates = [], // doorways, windows and stair heads: everything a man can come through
  byRoom = new Map(),
  work = null;
export const survey = {
  get ready() {
    return !work && spots.size > 0;
  },
  spots,
  get gates() {
    return gates;
  },
};
const key = r => (typeof r === 'string' ? r : r?.id);
export const gatesOf = id => byRoom.get(id) || [];
export const eyeAt = (g, out) => out.set(g.center.x, g.floor + (g.kind === 'window' ? Math.max(1.15, g.y + 0.45) : 1.25), g.center.z);
function buildGates() {
  gates = [];
  byRoom = new Map();
  const put = g => {
    gates.push(g);
    for (const r of g.rooms) if (r) (byRoom.get(r) || byRoom.set(r, []).get(r)).push(g);
  };
  for (const o of nav.openings)
    if (o.panel.kind === 'wall')
      put({
        id: o.id,
        o,
        kind: o.kind,
        center: o.center,
        floor: o.panel.O[1],
        y: o.y,
        normal: o.normal,
        w: o.w,
        rooms: o.rooms,
        sides: o.sides,
        outside: o.outside,
      });
  for (const s of G.world.layout.stairs || [])
    for (const top of [true, false]) {
      const e = top ? s.to : s.from,
        k = top ? 0.5 : -0.5,
        p = new V(e[0] + s.dir[0] * k, e[1], e[2] + s.dir[1] * k),
        r = nav.room(p)?.id || null;
      put({
        id: s.id + (top ? '_top' : '_foot'),
        kind: 'stairs',
        stair: s,
        top,
        center: new V(e[0], e[1], e[2]),
        floor: e[1],
        y: 0,
        normal: new V(s.dir[0], 0, s.dir[1]).multiplyScalar(top ? 1 : -1),
        w: s.w,
        rooms: [r, null],
        sides: [p, new V(e[0] - s.dir[0] * k, e[1], e[2] - s.dir[1] * k)],
        outside: s.id === 'cellar' || s.id === 'terrace',
      });
    }
}
function* run() {
  buildGates();
  for (const r of nav.inside) {
    const L = [],
      seen = new Set();
    for (let z = r.min[2] + 0.4; z < r.max[2] - 0.3; z += 0.7)
      for (let x = r.min[0] + 0.4; x < r.max[0] - 0.3; x += 0.7) {
        const i = nav.cell(a.set(x, r.min[1], z), 1, true);
        if (i < 0 || seen.has(i)) continue;
        seen.add(i);
        const p = nav.pos(i);
        if (nav.room(p)?.id !== r.id) continue;
        const s = { pos: p, room: r.id, edge: nav.edge(i), sees: new Map(), taken: null, used: -99 };
        for (const g of gatesOf(r.id)) look(s, g);
        // a man in a doorway is in everybody's way
        s.door = gatesOf(r.id).some(g => g.kind !== 'window' && hyp(g.center, p) < 1.15);
        L.push(s);
        yield;
      }
    spots.set(r.id, L);
  }
}
function look(s, g) {
  const D = hyp(s.pos, g.center);
  if (D < 1.2 || D > 12) return;
  eyeAt(g, b);
  const W = G.world,
    hi = W.los(a.copy(s.pos).setY(s.pos.y + 1.55), b),
    lo = W.los(a.setY(s.pos.y + 0.9), b);
  if (!hi && !lo) return;
  const dx = (s.pos.x - g.center.x) / D,
    dz = (s.pos.z - g.center.z) / D;
  s.sees.set(g.id, { d: D, off: Math.acos(Math.min(1, Math.abs(dx * g.normal.x + dz * g.normal.z))), low: hi && !lo, y: Math.atan2(dx, dz) });
}
export function resetPosts() {
  spots.clear();
  gates = [];
  byRoom = new Map();
  work = run();
}
export function surveyStep(ms = 0.35) {
  if (!work) return;
  const t = performance.now();
  while (performance.now() - t < ms)
    if (work.next().done) {
      work = null;
      return;
    }
}
// ---------------------------------------------------------------- picking
/* best spot in `rooms` that sees gate g. o: { taken: [Vector3], cross: spot already on that gate, from: Vector3, min, max, avoid: Vector3, team } */
export function pickPost(g, rooms, o = {}) {
  let best = null,
    bs = -1e9;
  for (const r of rooms)
    for (const s of spots.get(key(r)) || []) {
      const v = s.sees.get(g.id);
      if (!v || s.door || v.d < (o.min ?? 2.4) || v.d > (o.max ?? 9.5)) continue;
      let sc =
        2.4 * Math.sin(Math.min(1.45, v.off)) +
        Math.min(v.d, 6) * 0.22 +
        (s.edge ? 0.8 : 0) +
        (v.low ? 0.9 : 0) +
        rnd() * 1.5 -
        (s.used > G.time - 40 ? 1.2 : 0);
      for (const id of s.sees.keys()) if (id !== g.id) sc -= id.startsWith('win_') ? 0.35 : 0.5; // every other way in is a way to be shot
      if (o.cross) {
        const w = Math.abs(wrapAngle(v.y - o.cross.y));
        sc += w > 0.7 && w < 2.4 ? 1.8 : w < 0.35 ? -1.5 : 0;
      }
      for (const p of o.taken || []) {
        const d = p.distanceTo(s.pos);
        if (d < 2) sc -= (2 - d) * 2.2;
      }
      if (o.avoid && o.avoid.distanceTo(s.pos) < 2.2) sc -= 4;
      if (o.from) sc -= o.from.distanceTo(s.pos) * 0.16;
      if (o.team) sc -= Math.min(2, nav.dangerAt(o.team, s.pos) * 0.5);
      if (sc > bs) {
        bs = sc;
        best = s;
      }
    }
  // the house may have changed since the survey
  if (best && !G.world.los(a.copy(best.pos).setY(best.pos.y + 1.55), eyeAt(g, b))) best.sees.delete(g.id);
  return best && { spot: best, pos: best.pos, g, y: best.sees.get(g.id)?.y ?? 0, low: !!best.sees.get(g.id)?.low, room: best.room };
}
// what a man at p should look at, given somebody may come from q: q itself if he can see it, else the way in that lies between them
export function angleTo(eye, q, out) {
  if (G.world.los(eye, out.set(q.x, q.y + 1.25, q.z))) return out;
  const r = nav.room(a.set(eye.x, eye.y - 1.2, eye.z));
  let best = null,
    bd = 1e9;
  for (const g of r ? gatesOf(r.id) : gates) {
    if (!r && !(g.outside && hyp(g.center, eye) < 16)) continue;
    const e = hyp(g.center, eye),
      s = e * 0.55 + hyp(g.center, q) + Math.abs(g.floor - q.y) * 1.5 + (g.o?.barricaded ? 2 : 0) + (g.kind === 'window' ? 1.5 : 0);
    if (s < bd && e > 0.5) {
      eyeAt(g, b);
      if (!G.world.los(eye, b)) continue;
      bd = s;
      best = g;
    }
  }
  for (const h of holes) {
    const e = h.pos.distanceTo(eye);
    if (e < 9 && e > 0.6) {
      const s = e * 0.55 + hyp(h.pos, q);
      if (s < bd - 1 && G.world.los(eye, c.copy(h.pos).lerp(eye, 0.12))) {
        bd = s;
        best = h;
      }
    }
  }
  if (!best) return null;
  return best.pos ? out.copy(best.pos) : eyeAt(best, out);
}
// ---------------------------------------------------------------- the defence
const STYLES = [
  { id: 'crossfire', roles: ['anchor', 'cross', 'far', 'stairs', 'roam'], w: 1.2 },
  { id: 'tight', roles: ['anchor', 'cross', 'far', 'farcross', 'stairs'], w: 0.8 },
  { id: 'spread', roles: ['anchor', 'far', 'stairs', 'roam', 'cross'], w: 1 },
  { id: 'forward', roles: ['anchor', 'forward', 'far', 'forward', 'cross'], w: 0.8 },
];
let lastStyle = '';
// down in the cellar a man at the foot of every stair is no contest: the spare men go up into the house and delay there
const LOOSE = { stairs: 'roam', forward: 'roam' };
export function defence(P, bots, site) {
  const S = new Set(site.rooms),
    into = gates.filter(g => g.rooms.filter(r => S.has(r)).length === 1 && !(g.kind === 'window' && g.floor > 1) && g.kind !== 'stairs'),
    own = gates.filter(g => g.kind === 'stairs' && S.has(g.rooms[0])),
    all = [...into, ...own],
    roomOf = g => g.rooms.find(r => S.has(r)),
    weight = g => (g.kind === 'window' ? 0.45 : g.kind === 'stairs' ? 1.3 : 1) * (g.o?.barricaded ? 0.6 : 1) * (0.5 + rnd());
  for (const g of all) g.w8 = weight(g);
  all.sort((x, y) => y.w8 - x.w8);
  const L = STYLES.filter(s => s.id !== lastStyle);
  let t = rnd() * L.reduce((q, s) => q + s.w, 0),
    st = L[0];
  for (const s of L)
    if ((t -= s.w) <= 0) {
      st = s;
      break;
    }
  lastStyle = P.style = st.id;
  P.posts = new Map();
  const taken = [],
    used = new Set(),
    g1 = all[0],
    g2 = all.find(g => roomOf(g) !== roomOf(g1)) || all[1] || g1,
    // rooms you have to come through on the way: next door, with stairs or many doors
    near = [...new Set(into.flatMap(g => g.rooms).filter(r => r && !S.has(r) && !nav.roomById(r)?.outdoor))],
    hub = near
      .map(r => ({ r, s: gatesOf(r).length * 0.4 + (gatesOf(r).some(g => g.kind === 'stairs') ? 2.5 : 0) + rnd() * 1.5 }))
      .sort((x, y) => y.s - x.s)[0]?.r;
  let first = null,
    second = null;
  const order = bots.slice().sort((x, y) => x.brain.aggr - y.brain.aggr);
  order.forEach((o, i) => {
    let role = st.roles[i % st.roles.length];
    if (site.level < 0) role = LOOSE[role] || role;
    let p = null;
    const opt = { taken, team: 'defend' };
    if (role === 'anchor' && g1) first = p = pickPost(g1, [roomOf(g1)], opt);
    else if (role === 'cross' && g1) p = pickPost(g1, [roomOf(g1)], { ...opt, cross: first });
    else if (role === 'far' && g2) second = p = pickPost(g2, [roomOf(g2)], opt);
    else if (role === 'farcross' && g2) p = pickPost(g2, [roomOf(g2)], { ...opt, cross: second });
    else if ((role === 'stairs' || role === 'forward') && hub) {
      const gs = gatesOf(role === 'stairs' ? hub : near[(rnd() * near.length) | 0]).filter(
        g => g.rooms.filter(r => S.has(r)).length === 0 && !used.has(g),
      );
      gs.sort((x, y) => (y.kind === 'stairs') * 2 - (x.kind === 'stairs') * 2 + rnd() - 0.5);
      if (gs[0]) {
        used.add(gs[0]);
        p = pickPost(gs[0], [gs[0].rooms.find(r => r && !S.has(r) && !nav.roomById(r)?.outdoor) || hub], opt);
      }
    }
    if (!p && role !== 'roam') {
      const g = all[i % Math.max(1, all.length)];
      p = g && pickPost(g, [roomOf(g)], opt);
    }
    if (p) {
      taken.push(p.pos);
      p.spot.used = G.time;
    }
    o.brain.role = role === 'roam' ? 'roam' : role === 'stairs' || role === 'forward' ? 'forward' : 'anchor';
    P.posts.set(o, p && { ...p, role, until: role === 'forward' ? G.time + 25 + rnd() * 35 : 1e9 });
  });
}
// a different spot on the same or the neighbouring way in, for someone whose place is known
export function repost(P, o, site, why) {
  const cur = P.posts?.get(o),
    S = site.rooms,
    taken = [];
  for (const [q, p] of P.posts || []) if (q !== o && p && standing(q)) taken.push(p.pos);
  const inSite = gates.filter(g => g.rooms.some(r => S.includes(r)) && !(g.kind === 'window' && g.floor > 1)),
    load = g => [...(P.posts?.values() || [])].filter(p => p && p.g === g).length,
    L = inSite
      .map(g => ({ g, s: (g.kind === 'window' ? 0.3 : 1) - load(g) * 0.8 + (g === cur?.g ? 0.5 : 0) + rnd() * 0.7 }))
      .sort((x, y) => y.s - x.s);
  for (const { g } of L.slice(0, 4)) {
    const rs = g.rooms.filter(r => S.includes(r)),
      p = pickPost(g, rs, {
        taken,
        avoid: why === 'known' ? o.pos : null,
        from: o.pos,
        team: o.team,
        cross: [...(P.posts?.values() || [])].find(p => p && p.g === g),
      });
    if (p) {
      p.spot.used = G.time;
      const n = { ...p, role: 'anchor', until: 1e9 };
      (P.posts ||= new Map()).set(o, n);
      return n;
    }
  }
  return null;
}
// spots with a line to `at` for holding a planted charge or a downed man: mixed distances, not all in one room
export function overlook(at, o = {}) {
  const e = new V(at.x, at.y + 0.5, at.z),
    r0 = nav.room(at)?.id,
    rooms = r0
      ? [
          r0,
          ...new Set(
            gatesOf(r0)
              .filter(g => g.kind !== 'window')
              .flatMap(g => g.rooms)
              .filter(r => r && r !== r0 && !nav.roomById(r)?.outdoor),
          ),
        ]
      : [];
  let best = null,
    bs = -1e9;
  for (const r of rooms)
    for (const s of spots.get(r) || []) {
      const D = s.pos.distanceTo(at);
      if (D < (o.min ?? 2.2) || D > (o.max ?? 11) || s.door || Math.abs(s.pos.y - at.y) > 1) continue;
      let sc = (s.edge ? 0.8 : 0) + Math.min(D, 6) * 0.2 + rnd() * 1.4 - s.sees.size * 0.28 + (r !== r0 ? 0.5 : 0);
      for (const p of o.taken || []) {
        const d = p.distanceTo(s.pos);
        if (d < 2.2) sc -= (2.2 - d) * 2;
      }
      if (o.from) sc -= o.from.distanceTo(s.pos) * 0.12;
      if (o.team) sc -= Math.min(2, nav.dangerAt(o.team, s.pos) * 0.5);
      if (sc <= bs || !G.world.los(a.copy(s.pos).setY(s.pos.y + 1.5), e)) continue;
      bs = sc;
      best = s;
    }
  return best;
}
