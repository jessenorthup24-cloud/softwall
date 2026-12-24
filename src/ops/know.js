// What each bot knows and how he came to know it. Every man has his own memory; it reaches the others only when he says it out loud,
// so somebody who dies first has told nobody. Sounds are heard late, roughly, and get vaguer with distance and walls.
import * as THREE from 'three';
import { G, clamp, standing } from '../core/ctx.js';
import { nav } from './nav.js';
const V = THREE.Vector3,
  rnd = Math.random,
  R = (x, y) => x + rnd() * (y - x),
  pick = l => l[(rnd() * l.length) | 0],
  a = new V();
export const DRIFT = 1.1, // metres per second that an unseen enemy may have moved since
  FORGET = 26;
// ---------------------------------------------------------------- names for places, the way people say them
const MARK = {
  fireplace: 'by the fireplace',
  sofa: 'behind the sofa',
  piano: 'by the piano',
  island: 'behind the island',
  fridge: 'by the fridge',
  dining: 'at the table',
  sideboard: 'by the sideboard',
  pool: 'by the pool table',
  arcade: 'by the arcade machines',
  bar: 'at the bar',
  jukebox: 'by the jukebox',
  workbench: 'at the workbench',
  saw: 'by the saw',
  lumber: 'by the lumber',
  canoe: 'by the canoe',
  boiler: 'by the boiler',
  tank: 'by the tank',
  car: 'behind the car',
  freezer: 'by the freezer',
  toolchest: 'by the tool chest',
  washer: 'by the washers',
  bunk: 'by the bunk beds',
  tent: 'by the tent',
  bed: 'by the bed',
  wardrobe: 'by the wardrobe',
  dresser: 'by the dresser',
  bath: 'by the tub',
  vanity: 'by the sink',
  clothesrail: 'behind the clothes rail',
  desk: 'by the desk',
  filing: 'by the filing cabinet',
  grandfather: 'by the clock',
  winerack: 'by the wine rack',
  barrel: 'by the barrel',
  bbq: 'by the grill',
  van: 'behind the van',
  shed: 'by the shed',
  playhouse: 'by the playhouse',
};
let marks = null;
const ON = /landing|terrace/i,
  STAIR = { main: 'main stairs', basement: 'basement stairs', cellar: 'cellar steps', garden: 'garden steps', terrace: 'terrace stairs' };
export function stairAt(p) {
  for (const s of G.world.layout.stairs || []) {
    const len = Math.hypot(s.to[0] - s.from[0], s.to[2] - s.from[2]),
      dx = p.x - s.from[0],
      dz = p.z - s.from[2],
      u = dx * s.dir[0] + dz * s.dir[1],
      v = Math.abs(dx * s.dir[1] - dz * s.dir[0]);
    if (u > -0.1 && u < len + 0.1 && v < s.w / 2 + 0.15 && Math.abs(p.y - (s.from[1] + (s.to[1] - s.from[1]) * clamp(u / len, 0, 1))) < 0.7) return s;
  }
  return null;
}
export function placeName(p) {
  const s = stairAt(p);
  if (s) return STAIR[s.id] || 'stairs';
  const r = nav.room(p);
  if (r) return r.name.toLowerCase();
  return p.z > 6.5 ? 'front yard' : p.z < -6.5 ? 'back garden' : p.x < -9 ? 'side garden' : 'east drive';
}
// "in the kitchen", "on the main stairs"
export function where(p) {
  const n = placeName(p);
  return (/stairs|steps|drive/.test(n) || ON.test(n) ? 'on the ' : 'in the ') + n;
}
export function landmark(p, max = 1.9) {
  marks ||= (G.world.layout.props || [])
    .filter(q => MARK[q.type])
    .map(q => ({ t: MARK[q.type], p: new V(...q.pos), r: nav.room(new V(...q.pos))?.id }));
  let b = '',
    bd = max;
  const id = nav.room(p)?.id;
  for (const m of marks) {
    if (Math.abs(m.p.y - p.y) > 1.2 || m.r !== id) continue;
    const d = Math.hypot(m.p.x - p.x, m.p.z - p.z);
    if (d < bd) {
      bd = d;
      b = m.t;
    }
  }
  return b;
}
// ---------------------------------------------------------------- memory
/* fact: { op, pos, vel, t: when it was true, seenT, conf, err: metres, src: 'see'|'hear'|'call'|'hurt', by } */
export const radius = f => f.err + Math.min(7, Math.max(0, G.time - f.t - 0.6) * DRIFT * (f.op.downed ? 0 : 1)); // how far off he may be by now
export function learn(B, en, p, o = {}) {
  const seen = !!o.seen,
    t = o.t ?? G.time;
  let k = B.mem.get(en);
  if (!k) B.mem.set(en, (k = { op: en, pos: new V(), vel: new V(), t: -99, seenT: -99, conf: 0, err: 9, src: '', by: null, said: -99 }));
  if (t < k.t || !Number.isFinite(p.x + p.y + p.z)) return k;
  const err = seen ? 0.2 : (o.err ?? 1);
  // worse news does not push out better news
  if (!seen && G.time - k.t < 2.5 && radius(k) < err && k.pos.distanceTo(p) < err * 2 + 1) {
    k.t = Math.max(k.t, t - 0.5);
    return k;
  }
  const fresh = G.time - k.t > 3.5 || k.pos.distanceTo(p) > 4 || (seen && k.src === 'hear');
  k.pos.copy(p);
  seen ? k.vel.copy(en.vel) : k.vel.set(0, 0, 0);
  if (seen) k.seenT = t;
  k.t = t;
  k.err = err;
  k.conf = o.conf ?? 1;
  k.src = o.src || (seen ? 'see' : 'hear');
  k.by = o.by || B.op;
  if (fresh && k.src !== 'call') {
    k.said = -99;
    B.freshT = G.time;
  }
  return k;
}
// facts worth acting on, best first
export function known(B, maxAge = 12) {
  let best = null,
    bs = -1e9;
  for (const k of B.mem.values()) {
    if (!standing(k.op)) continue;
    const age = G.time - k.t;
    if (age > maxAge) continue;
    const D = k.pos.distanceTo(B.op.pos),
      s = -age * 0.7 - D * 0.22 - Math.abs(k.pos.y - B.op.pos.y) * 0.6 + k.conf - k.err * 0.15;
    if (s > bs) {
      bs = s;
      best = k;
    }
  }
  return best;
}
export function count(B, p, rad, maxAge = 6) {
  let n = 0;
  for (const k of B.mem.values())
    if (standing(k.op) && G.time - k.t < maxAge && Math.abs(k.pos.y - p.y) < 2 && k.pos.distanceTo(p) < rad + k.err * 0.5) n++;
  return n;
}
// ---------------------------------------------------------------- radio
const NUM = ['', 'One', 'Two', 'Three', 'Four', 'Five'];
function line(B, k) {
  const at = where(k.pos),
    by = k.src === 'see' ? landmark(k.pos) : '',
    id = nav.room(k.pos)?.id;
  let n = 0;
  for (const q of B.mem.values()) if (standing(q.op) && G.time - q.t < 3.5 && nav.room(q.pos)?.id === id && Math.abs(q.pos.y - k.pos.y) < 1.5) n++;
  if (k.src === 'hear') return pick([`Footsteps ${at}`, `I hear one ${at}`, `Somebody ${at}`]) + (n > 1 ? ', more than one' : '');
  if (k.src === 'hurt') return `Taking fire from the ${placeName(k.pos)}`;
  return `${NUM[Math.max(1, n)]} ${at}${by ? ', ' + by : ''}`;
}
const quiet = { attack: -9, defend: -9 }; // one voice at a time on the net
export function resetKnow() {
  quiet.attack = quiet.defend = -9;
  holes.length = 0;
}
// say what is new. Runs in every bot's frame; anything unsaid dies with him.
export function talk(B, board, mates) {
  const o = B.op,
    now = G.time;
  if (now < (B.sayT || 0) || now < quiet[o.team] || now - (B.freshT || -99) > 6 || o.stunT > 0.2) return;
  let k = null;
  for (const q of B.mem.values()) {
    if (q.src === 'call' || q.said > q.t - 3 || now - q.t > 3 || !standing(q.op)) continue;
    const r = board.get(q.op);
    if (r && now - r.t < (q.src === 'see' && r.src === 'hear' ? 1 : 3.5) && r.pos.distanceTo(q.pos) < 3.5) {
      q.said = now;
      continue;
    }
    if (!k || (q.src === 'see') > (k.src === 'see') || q.t > k.t) k = q;
  }
  if (!k) return;
  if (!B.sayAt) {
    B.sayAt = now + B.sk.call * R(0.8, 1.4) + (B.target ? 0.25 : 0);
    return;
  }
  if (now < B.sayAt) return;
  B.sayAt = 0;
  B.sayT = now + R(1.2, 2.2);
  quiet[o.team] = now + 0.45;
  const text = line(B, k);
  // everyone he can count goes out in the same breath
  for (const q of B.mem.values()) {
    if (q.src === 'call' || now - q.t > 3 || !standing(q.op) || (q !== k && q.pos.distanceTo(k.pos) > 6)) continue;
    q.said = now;
    tell(q, board, mates, o);
  }
  G.emit('bark', { op: o, kind: k.src === 'hear' ? 'heard' : 'contact', text, icon: 'target', room: placeName(k.pos) });
}
export function tell(q, board, mates, from) {
  let r = board.get(q.op);
  if (!r) board.set(q.op, (r = { op: q.op, pos: new V(), vel: new V() }));
  r.pos.copy(q.pos);
  r.vel.copy(q.vel);
  Object.assign(r, { t: q.t, seenT: q.seenT, conf: q.conf, src: q.src, by: from, err: q.err });
  for (const m of mates)
    if (m.brain?.mem && m !== from && m.team === from.team && standing(m))
      learn(m.brain, q.op, q.pos, { t: q.t, err: q.err + 0.6, conf: q.conf * 0.9, src: 'call', by: from });
}
// ---------------------------------------------------------------- changes in the house. A hole is a new line of sight for both sides; people only know it once they have seen or heard it made
export const holes = []; // { pos, t, big }
G.on('worldChanged', e => {
  if (!e.big || e.reset || !e.min || G.match.phase !== 'action') return;
  const p = a.set((e.min[0] + e.max[0]) / 2, (e.min[1] + e.max[1]) / 2, (e.min[2] + e.max[2]) / 2),
    w = Math.max(e.max[0] - e.min[0], e.max[2] - e.min[2]);
  if (w < 0.5) return;
  for (const h of holes)
    if (h.pos.distanceTo(p) < 1.2) {
      h.t = G.time;
      return;
    }
  holes.push({ pos: p.clone(), t: G.time, w });
  if (holes.length > 24) holes.shift();
});
