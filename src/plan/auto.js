// "Auto plan": sensible routes for everyone, written in the same form as a drawn one so the player can change them.
import * as THREE from 'three';
import { G } from '../core/ctx.js';
import { nav } from '../ops/nav.js';
import { levelAt, levelY, stairs, onStair } from './draw.js';
import { nearDoor } from './board.js';
import { gap } from './route.js';
const V = THREE.Vector3,
  R = Math.random,
  hyp = (p, q) => Math.hypot(p.x - q.x, p.z - q.z),
  O = { danger: 0, noVault: true, partial: false };
// nav path -> ink: corners only, nothing halfway up a staircase
const ink = path =>
  (path || [])
    .filter(p => {
      const l = levelAt(p.y);
      if (Math.abs(p.y - levelY(l)) > 0.3) return false;
      return !stairs().some(s => {
        const [u, v] = onStair(s, p.x, p.z);
        return (s.lo === l || s.hi === l) && u > 0.1 && u < s.len - 0.1 && v < s.w / 2;
      });
    })
    .map(p => ({ x: p.x, z: p.z, l: levelAt(p.y) }));
const P3 = p => ({ x: p.x, z: p.z, l: levelAt(p.y) });
function attack(mates, site) {
  const goal = new V(...site.plant[0]),
    S = new Set(site.rooms),
    from = mates[0].op.pos,
    out = r => !r || !!nav.roomById(r)?.outdoor,
    cand = [];
  for (const o of nav.openings) {
    if (o.panel.kind !== 'wall' || !o.outside || (o.kind === 'window' && o.w < 0.95)) continue;
    const i = out(o.rooms[0]) ? 1 : 0;
    if (out(o.rooms[i])) continue;
    cand.push({ o, out: o.sides[1 - i], in: o.sides[i], room: o.rooms[i] });
  }
  for (const w of nav.walls) {
    if (w.type !== 'exterior' || w.w < 1.75 || (w.def.openings || []).length) continue;
    const i = w.rooms.findIndex(r => !out(r));
    if (i < 0 || !out(w.rooms[1 - i])) continue;
    const k = i ? -1 : 1,
      q = gap(w, w.w / 2, -k, 0);
    if (q && Math.abs(w.O[1]) < 0.3) cand.push({ wall: w, at: q, in: q.in, out: q.out, room: w.rooms[i] });
  }
  const ok = cand.filter(
    q => nav.cell(q.out, 2, true) >= 0 && nav.cell(q.in, 2, true) >= 0 && Math.abs(nav.pos(nav.cell(q.out, 2, true)).y - q.out.y) < 0.8,
  );
  for (const q of ok)
    q.s =
      hyp(q.in, goal) +
      Math.abs(q.in.y - goal.y) * 3 +
      hyp(q.out, from) * 0.3 +
      (S.has(q.room) ? -3 : 0) +
      (q.o?.kind === 'window' ? 1.5 : 0) +
      R() * 5;
  ok.sort((a, b) => a.s - b.s);
  // ways into the site itself, for the last few metres
  const doors = nav.openings
    .filter(o => o.panel.kind === 'wall' && o.kind !== 'window' && S.has(o.rooms[0]) !== S.has(o.rooms[1]))
    .map(o => (S.has(o.rooms[0]) ? { in: o.sides[0], out: o.sides[1] } : { in: o.sides[1], out: o.sides[0] }))
    .filter(d => nav.cell(d.in, 2, true) >= 0 && nav.cell(d.out, 2, true) >= 0);
  const used = [],
    plant = G.rescue?.on ? -1 : mates.length > 1 ? 1 : 0;
  mates.forEach((m, i) => {
    const g = m.op.gear || {},
      can = q => !q.wall || (g.breach > 0 && used.filter(u => u.wall).length < 2),
      clear = D => ok.find(q => can(q) && used.every(u => hyp(u.out, q.out) > D || Math.abs(u.out.y - q.out.y) > 1.5)),
      e = clear(3.5) || clear(1.5) || ok.find(can);
    if (!e) return;
    used.push(e);
    const a = nav.path(m.op.pos, e.out, O),
      raw = [];
    if (!a) return;
    raw.push(...ink(a), P3(e.in));
    const stops = [],
      inside = S.has(e.room);
    let end = e.in;
    if (!inside && doors.length) {
      const d = doors
          .slice()
          .sort((x, y) => hyp(x.out, e.in) + Math.abs(x.out.y - e.in.y) * 3 + R() * 3 - hyp(y.out, e.in) - Math.abs(y.out.y - e.in.y) * 3 - R() * 3)[
          i % 2 && doors.length > 1 ? 1 : 0
        ],
        p = nav.path(e.in, d.out, O);
      if (p) {
        raw.push(...ink(p));
        const k = g.flash > 0 ? 'flash' : g.frag > 0 ? 'frag' : 'go',
          dir = d.in.clone().sub(d.out).setY(0).normalize();
        stops.push({ ...P3(d.out), k, wait: i < 2, aim: { x: d.in.x + dir.x * 1.8, z: d.in.z + dir.z * 1.8 } });
        raw.push(P3(d.in));
        end = d.in;
      }
    } else if (e.wall) stops.push({ x: e.at.x, z: e.at.z, l: 0, cross: true, k: 'wall', wait: true });
    let k = 'clear',
      q = null;
    if (i === plant) {
      const b = site.plant.map(z => new V(...z)).sort((x, y) => hyp(x, end) + Math.abs(x.y - end.y) * 4 - hyp(y, end) - Math.abs(y.y - end.y) * 4)[0],
        c = nav.cell(b, 5, true);
      q = c >= 0 && nav.path(end, nav.pos(c), O);
      k = 'plant';
    } else if (i === 2) k = 'hold';
    if (!q) {
      const r = nav.random(nav.room(end) || site.rooms[0], 12);
      q = r && nav.path(end, r, O);
      if (k === 'plant') k = 'clear';
    }
    if (q) raw.push(...ink(q));
    const z = raw[raw.length - 1];
    stops.push({ ...z, end: true, k, wait: false, aim: nearDoor(z) });
    m.plan = { raw, stops };
  });
}
function defend(mates, site) {
  const S = new Set(site.rooms),
    walls = nav.walls
      .filter(
        w =>
          w.type === 'soft' &&
          !(w.def.openings || []).length &&
          w.w >= 1.5 &&
          w.h >= 2 &&
          w.def.matA !== 'garage_door' &&
          S.has(w.rooms[0]) !== S.has(w.rooms[1]),
      )
      .sort((a, b) => b.w - a.w + R() - 0.5),
    doors = nav.openings.filter(o => o.panel.kind === 'wall' && o.kind !== 'window' && S.has(o.rooms[0]) !== S.has(o.rooms[1])).sort(() => R() - 0.5),
    taken = [];
  mates.forEach((m, i) => {
    const raw = [],
      stops = [],
      g = m.op.gear || {};
    let cur = m.op.pos.clone();
    const to = p => {
      const c = nav.cell(p, 4, true),
        q = c >= 0 && nav.path(cur, nav.pos(c), O);
      if (!q) return false;
      raw.push(...ink(q));
      cur = q[q.length - 1].clone();
      return true;
    };
    const w = walls.shift();
    if (w) {
      const k = S.has(w.rooms[0]) ? 1 : -1,
        p = new V(w.center.x + w.n[0] * k * 0.8, w.O[1], w.center.z + w.n[2] * k * 0.8);
      if (to(p)) stops.push({ ...raw[raw.length - 1], k: 'reinforce', aim: { x: w.center.x, z: w.center.z } });
    }
    const d = doors[i % Math.max(1, doors.length)];
    if (d && (g.mine > 0 || g.wire > 0) && i % 2 === 0) {
      const p = d.sides[S.has(d.rooms[0]) ? 0 : 1];
      if (to(p)) stops.push({ ...raw[raw.length - 1], k: g.mine > 0 && d.w <= 2 ? 'mine' : 'wire', aim: { x: d.center.x, z: d.center.z } });
      if (stops[stops.length - 1]?.k === 'wire' && !(g.wire > 0)) stops.pop();
    }
    const rm = d ? d.rooms.find(r => S.has(r)) : site.rooms[0],
      h = (d && nav.hold(rm, d.center, { min: 2.4, max: 8, taken })) || nav.random(rm, 12);
    if (h && to(h)) taken.push(h);
    if (!raw.length) return;
    const z = raw[raw.length - 1];
    stops.push({
      ...z,
      end: true,
      k: i === mates.length - 1 && mates.length > 2 ? 'roam' : 'hold',
      aim: d ? { x: d.center.x, z: d.center.z } : nearDoor(z),
    });
    m.plan = { raw, stops };
  });
}
export const auto = (side, mates, site) => (side === 'attack' ? attack : defend)(mates, site);
void G;
