// What the player is looking at, in words an order can use: a door, a window, a wall, a hatch, a spot on the floor, a man, the charge.
import { G, standing } from '../core/ctx.js';
import { nav } from '../ops/nav.js';
import { V, hyp, levelAt, levelY, outside, roomName, snap } from './geo.js';
const o3 = new V(),
  d3 = new V(),
  a = new V(),
  b = new V(),
  NONE = { kind: 'none', label: 'Here', point: new V(), normal: new V(0, 1, 0) };
const nameOf = (r, from) => (r ? roomName(r) : outside(from) ? 'Yard' : 'Outside');
const cap = s => s[0].toUpperCase() + s.slice(1);
// room names of the two sides of an opening, the far one (from the viewer) first
function sides(o, p) {
  const w = o.panel,
    near = (p.x - w.O[0]) * w.n[0] + (p.z - w.O[2]) * w.n[2] >= 0 ? 0 : 1,
    r = o.rooms.map(id => (id ? nav.roomById(id) : null));
  return [r[1 - near], r[near]];
}
export function openingLabel(o, from) {
  const [far, near] = sides(o, from),
    r = outside(far) && near && !outside(near) ? near : far,
    n = nameOf(r);
  if (o.kind === 'window') return `${n} window`;
  if (outside(far) && !outside(near)) return `${n}, door out`;
  if (outside(near) && o.id === 'door_front') return 'Front door';
  return o.kind === 'arch' ? `${n} doorway` : `${n} door`;
}
function make(kind, label, point, normal, x) {
  return { kind, label, point: point.clone(), normal: normal ? normal.clone() : new V(0, 1, 0), ...x };
}
// everything the view line goes through on its way: doorways, windows, blown holes. Nearest first.
function passes(o, d, max) {
  const out = [];
  for (const w of nav.walls) {
    const dn = d.x * w.n[0] + d.z * w.n[2];
    if (Math.abs(dn) < 0.06) continue;
    const t = -((o.x - w.O[0]) * w.n[0] + (o.z - w.O[2]) * w.n[2]) / dn;
    if (t <= 0.15 || t > max) continue;
    const x = o.x + d.x * t - w.O[0],
      y = o.y + d.y * t - w.O[1],
      z = o.z + d.z * t - w.O[2],
      u = x * w.u[0] + z * w.u[2];
    if (u < -0.4 || u > w.w + 0.4 || y < -0.35 || y > w.h + 0.3) continue;
    let hit = null;
    for (const q of nav.openings) {
      if (q.panel !== w) continue;
      // a frame looked at counts too, and small things far away get a little help
      const m = 0.14 + Math.min(0.22, t * 0.014),
        top = q.y + q.h + m;
      if (u > q.x - m && u < q.x + q.w + m && y > (q.kind === 'window' ? q.y - m - 0.1 : -0.35) && y < top) hit = q;
    }
    if (hit) out.push({ t, o: hit, w });
    else if (w.holes && u > 0 && u < w.w && y > 0.1 && y < 2.2) {
      const k = Math.floor(u / 0.25),
        lo = i => i >= 0 && i < w.cols && !(w.mask[i] & 0b1111110);
      if ((lo(k) && (lo(k - 1) || lo(k + 1))) || (lo(k - 1) && lo(k + 1))) {
        // middle of the hole
        let i = k,
          j = k;
        while (lo(i - 1)) i--;
        while (lo(j + 1)) j++;
        if (j - i >= 2) out.push({ t, w, hole: ((i + j + 1) / 2) * 0.25 });
      }
    }
  }
  return out.sort((p, q) => p.t - q.t);
}
export function look(eye, dir, max = 26) {
  o3.copy(eye);
  d3.copy(dir).normalize();
  const me = G.player.op,
    pos = G.player.pos,
    M = G.match,
    h = G.world.raycast(o3, d3, max, { ignoreGlass: true }),
    D = h ? h.dist : max;
  // people first
  let man = null,
    ms = 1;
  for (const p of G.ops.list) {
    if (p === me || !p.alive) continue;
    a.set(p.pos.x, p.pos.y + (p.downed ? 0.3 : p.crouch > 0.5 ? 0.7 : 1.05), p.pos.z).sub(o3);
    const t = a.dot(d3);
    if (t < 0.4 || t > D + 0.8) continue;
    const off = a.addScaledVector(d3, -t),
      s = Math.max(Math.hypot(off.x, off.z) / (0.34 + t * 0.012), Math.abs(off.y) / ((p.downed ? 0.35 : 0.85) + t * 0.012));
    if (s >= ms) continue;
    if (!G.world.los(o3, b.set(p.pos.x, p.pos.y + (p.downed ? 0.3 : 1.1), p.pos.z))) continue;
    if (p.team !== me?.team && G.gadgets.smokeBlocks?.(o3, b)) continue;
    ms = s;
    man = p;
  }
  const own = man && man.team === me?.team,
    person = () =>
      make(own ? 'mate' : 'enemy', own ? (man.downed ? man.name + ', down' : man.name) : 'Enemy', man.pos, null, {
        op: man,
        room: nav.room(man.pos),
      });
  if (man && (!own || man.downed)) return person();
  const end = a.copy(o3).addScaledVector(d3, D).clone(),
    L = passes(o3, d3, D + 0.12);
  // the charge, or the place for it
  const pl = M.plant;
  if (pl.state === 'planted') {
    b.copy(pl.pos).setY(pl.pos.y + 0.2);
    if (end.distanceTo(b) < 0.9 || near(b) < 0.4) return make('plant', 'The charge', pl.pos, null, { room: nav.room(pl.pos), planted: true });
  } else if (me?.team === 'attack' && pl.state === 'none' && M.phase === 'action' && !G.rescue?.on)
    for (const q of M.site.plant) {
      b.set(q[0], q[1], q[2]);
      if (Math.abs(end.y - q[1]) < 1 && Math.hypot(end.x - q[0], end.z - q[2]) < 1.1)
        return make('plant', 'Plant spot', b, null, { room: nav.room(b.setY(q[1] + 0.1)) });
    }
  // doors and windows in the line of sight. The nearest one is meant, unless he stands in it or plainly looks at something well beyond it
  const onFloor = h && h.normal.y > 0.7;
  for (let i = 0; i < L.length; i++) {
    const q = L[i],
      dist = Math.hypot(d3.x, d3.z) * q.t,
      next = L[i + 1],
      past = D - q.t;
    if (q.o && G.world.isBarricaded(q.o.id)) return passCtx(q, pos); // boards: what shows through a gap between them is not what he means
    if (dist < 0.9 && (next || past > 1.2)) continue;
    if (dist < 2.2 && next && next.t - q.t < 9) continue; // through the near one at the next one
    if (dist < 3.6 && !next && onFloor && past > 2.4) continue; // through it at a spot on the floor
    return passCtx(q, pos);
  }
  // one of ours on his feet only counts when nothing better is behind him
  if (own && ms < 0.6) return person();
  if (!h) {
    // sky or far away: the ground in that direction
    b.set(d3.x, 0, d3.z);
    if (b.lengthSq() < 0.01) b.set(-Math.sin(G.player.yaw), 0, -Math.cos(G.player.yaw));
    b.normalize().multiplyScalar(8).add(pos);
    return make('none', 'Here', snap(b, 6) || pos, null, { far: true, room: nav.room(pos) });
  }
  // a floor or ceiling with a hatch in it
  const flat = Math.abs(h.normal.y) > 0.7;
  if (flat)
    for (const q of nav.openings) {
      if (q.kind !== 'hatch' || Math.abs(q.center.y - h.point.y) > 0.5) continue;
      if (Math.abs(q.center.x - h.point.x) < q.w / 2 + 0.25 && Math.abs(q.center.z - h.point.z) < q.h / 2 + 0.25) {
        const up = h.normal.y < 0,
          r = nav.room(b.copy(q.center).setY(q.center.y + (up ? 0.3 : -2.6)));
        return make(
          'hatch',
          up ? `Hatch from ${roomName(r)}` : `Hatch to ${roomName(r)}`,
          b.copy(q.center).setY(levelY(levelAt(q.center.y))),
          h.normal,
          { opening: q, room: r, above: up },
        );
      }
    }
  const p = nav.panels[h.panel?.id ?? h.panel?.def?.id];
  if (!flat && p?.kind === 'wall') {
    if (h.kind === 'barricade' || h.kind === 'glass') {
      const q = nav.openings.find(z => z.panel === p && Math.hypot(z.center.x - h.point.x, z.center.z - h.point.z) < z.w / 2 + 0.3);
      if (q) return passCtx({ o: q, w: p }, pos);
    }
    const y = p.O[1],
      s = (pos.x - p.O[0]) * p.n[0] + (pos.z - p.O[2]) * p.n[2] >= 0 ? 1 : 0,
      far = nav.roomById(p.rooms[s]),
      mine = nav.roomById(p.rooms[1 - s]),
      st = G.world.isReinforced(p.id);
    b.set(h.point.x, y, h.point.z);
    return make('wall', st ? 'Steel wall' : `${roomName(outside(far) ? mine : far)} wall`, b, h.normal, {
      wall: p,
      panel: p.def,
      room: far,
      steel: st,
      solid: p.type === 'concrete',
    });
  }
  // a flight of stairs is a way to the next floor
  for (const s of G.world.layout.stairs || []) {
    const lx = s.to[0] - s.from[0],
      lz = s.to[2] - s.from[2],
      L2 = lx * lx + lz * lz,
      t = ((h.point.x - s.from[0]) * lx + (h.point.z - s.from[2]) * lz) / L2,
      side = Math.abs((h.point.x - s.from[0]) * lz - (h.point.z - s.from[2]) * lx) / Math.sqrt(L2),
      y = s.from[1] + (s.to[1] - s.from[1]) * t;
    if (t < 0.02 || t > 0.98 || side > s.w / 2 + 0.1 || Math.abs(h.point.y - y) > 0.45) continue;
    const up = pos.y < (s.from[1] + s.to[1]) / 2,
      e = up ? s.to : s.from,
      k = (up ? 0.7 : -0.7) / Math.sqrt(L2),
      r = nav.room(b.set(e[0] + lx * k, e[1] + 0.1, e[2] + lz * k));
    return make(
      'door',
      `Stairs ${up ? 'up' : 'down'} to ${r ? roomName(r) : 'the yard'}`,
      b.set(...e),
      a
        .set(-lx, 0, -lz)
        .normalize()
        .multiplyScalar(up ? 1 : -1),
      { stair: s, up, room: r },
    );
  }
  // furniture, stairs, floor: the nearest place to stand
  b.copy(h.point);
  if (!onFloor) b.addScaledVector(d3, -0.35);
  const y = G.world.floorAt(b.x, b.z, h.point.y + 0.3);
  if (isFinite(y)) b.y = y;
  const q = snap(b, 5) || (Math.abs(b.y - pos.y) < 1.2 ? null : snap(b.setY(levelY(levelAt(b.y))), 6));
  if (!q) return make('none', 'Here', pos, null, { far: true, room: nav.room(pos) });
  const r = nav.room(q);
  return make('floor', cap(roomName(r)), q, null, { room: r });
  function near(p2) {
    a.copy(p2).sub(o3);
    const t = a.dot(d3);
    return t < 0 || t > D + 0.5 ? 9 : a.addScaledVector(d3, -t).length() / (1 + t * 0.04);
  }
}
function passCtx(q, pos) {
  if (q.o) {
    const o = q.o,
      [far, nr] = sides(o, pos);
    return make(o.kind === 'window' ? 'window' : 'door', openingLabel(o, pos), b.set(o.center.x, o.panel.O[1], o.center.z), o.normal, {
      opening: o,
      panel: o.panel.def,
      room: outside(far) ? nr : far,
      boarded: G.world.isBarricaded(o.id),
    });
  }
  const w = q.w,
    s = (pos.x - w.O[0]) * w.n[0] + (pos.z - w.O[2]) * w.n[2] >= 0 ? 1 : 0,
    far = nav.roomById(w.rooms[s]);
  return make('wall', `Hole to ${roomName(far)}`, b.set(w.O[0] + w.u[0] * q.hole, w.O[1], w.O[2] + w.u[2] * q.hole), a.set(...w.n), {
    wall: w,
    panel: w.def,
    hole: true,
    room: far,
  });
}
let cached = NONE,
  at = -9;
export function context(force) {
  const P = G.player;
  if (!P?.op || !standing(P.op) || P.view === 'drone') return NONE;
  if (!force && G.time - at < 0.09 && at <= G.time) return cached;
  at = G.time;
  return (cached = look(P.eye, P.forward(d3)));
}
export const forget = () => {
  at = -9;
  cached = NONE;
};
void hyp;
