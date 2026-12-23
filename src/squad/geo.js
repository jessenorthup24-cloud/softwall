// Floors, rooms, ways through and throw lanes as the order code sees them.
import * as THREE from 'three';
import { G } from '../core/ctx.js';
import { nav } from '../ops/nav.js';
import { survey } from '../ops/posts.js';
export const V = THREE.Vector3;
const a = new V(),
  b = new V(),
  c = new V();
export const hyp = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
export const WALK = { danger: 0, vault: 3, drop: 6, barr: 5, partial: false };
export const pathLen = p => {
  let n = 0;
  for (let i = 1; i < p.length; i++) n += hyp(p[i - 1], p[i]) + Math.abs(p[i].y - p[i - 1].y) * 0.5;
  return n;
};
// metres of walking between two places, Infinity if there is no way
export const walk = (p, q, o = WALK) => {
  const r = nav.path(p, q, o);
  return r ? pathLen(r) : Infinity;
};
const L = () => G.world.layout;
export const levelAt = y => {
  let q = L().levels[0];
  for (const l of L().levels) if (Math.abs(l.y - y) < Math.abs(q.y - y)) q = l;
  return q.id;
};
export const levelY = id => L().levels.find(l => l.id === id)?.y ?? 0;
export const outside = r => !r || !!r.outdoor;
// nearest free spot on the same floor
export function snap(p, rad = 2, main = true) {
  const i = nav.cell(p, rad, main);
  if (i < 0) return null;
  const q = nav.pos(i);
  return Math.abs(q.y - p.y) < 0.7 ? q : null;
}
export const roomName = r => (outside(r) ? r?.name || 'Yard' : r.name);
// where a man can really set a charge and walk through: free floor on both sides, looking a little left and right of the spot
export function gap(p, u, sg, y) {
  const m = Math.min(0.7, p.w / 2),
    seen = [];
  for (const d of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2, 1.6, -1.6]) {
    const v = Math.max(m, Math.min(p.w - m, u + d));
    if (seen.some(q => Math.abs(q - v) < 0.1)) continue;
    seen.push(v);
    const x = p.O[0] + p.u[0] * v,
      z = p.O[2] + p.u[2] * v,
      at = q => {
        // the first metre straight out from the wall has to be floor, not furniture
        let i = -1;
        for (const k of [0.6, 0.85]) {
          i = nav.cell(a.set(x + p.n[0] * q * k, y, z + p.n[2] * q * k), 0, true);
          if (i < 0) return null;
        }
        const r = nav.pos(i);
        return Math.abs(r.y - y) < 0.5 ? r : null;
      },
      bare = () => {
        // and the charge needs the wall itself, not the shelf hanging on it
        for (const h of [0.5, 1.1, 1.7])
          if (
            G.world.raycast(
              a.set(x + p.n[0] * sg * 0.9, y + h, z + p.n[2] * sg * 0.9),
              b.set(-p.n[0] * sg, 0, -p.n[2] * sg),
              0.9 - p.t / 2 - 0.06,
              {},
            )
          )
            return false;
        return true;
      };
    const out = at(sg),
      inn = out && at(-sg);
    if (inn && bare()) return { u: v, x, z, out, in: inn };
  }
  return null;
}
/* A way into the next room, seen from the side the squad is on.
   { kind, o, wall, c: middle at floor height, n: towards us, r: to the right when facing it, w: width, a: our side, b: far side, ra, rb: rooms } */
export function portalOf(ctx, from) {
  if (ctx.kind === 'hatch') {
    const at = ctx.point.clone(),
      below = levelY(levelAt(at.y - 3)),
      b1 = snap(a.set(at.x, below, at.z), 5);
    if (!b1) return null;
    const P = {
      kind: 'hatch',
      o: ctx.opening,
      c: at,
      n: new V(0, 1, 0),
      w: 1.25,
      b: b1,
      rb: nav.room(b1),
      ra: nav.room(b.copy(at).setY(at.y + 0.2)),
    };
    let bd = 1e9;
    for (let i = 0; i < 8; i++) {
      const q = snap(a.set(at.x + Math.cos(i * 0.785) * 1.4, at.y, at.z + Math.sin(i * 0.785) * 1.4), 1),
        d = q ? hyp(q, from) : 1e9;
      if (q && hyp(q, at) > 1 && d < bd) {
        bd = d;
        P.a = q;
      }
    }
    if (!P.a) return null;
    // f: away from the hole towards us, r: sideways along its edge
    P.f = new V(P.a.x - at.x, 0, P.a.z - at.z).normalize();
    P.r = new V(P.f.z, 0, -P.f.x);
    return P;
  }
  if (ctx.stair) return stairWay(ctx.stair, ctx.up);
  const w = ctx.wall || ctx.opening?.panel;
  if (!w || w.kind !== 'wall') return null;
  const o = ctx.opening || null,
    y = w.O[1];
  let A, Bp, n, c0, wd;
  const mk = sg => {
    n = new V(w.n[0] * sg, 0, w.n[2] * sg);
    if (o) {
      c0 = new V(o.center.x, y, o.center.z);
      wd = o.w;
      const i = sg > 0 ? 0 : 1;
      A = snap(o.sides[i].clone().setY(y), 2);
      Bp = snap(o.sides[1 - i].clone().setY(y), 2);
      return !!A && !!Bp;
    }
    const u = (ctx.point.x - w.O[0]) * w.u[0] + (ctx.point.z - w.O[2]) * w.u[2];
    if (ctx.hole) {
      c0 = new V(w.O[0] + w.u[0] * u, y, w.O[2] + w.u[2] * u);
      wd = 1.2;
      A = snap(a.copy(c0).addScaledVector(n, 0.8), 2);
      Bp = snap(a.copy(c0).addScaledVector(n, -0.8), 2);
      return !!A && !!Bp;
    }
    const q = gap(w, u, sg, y);
    if (!q) return false;
    c0 = new V(q.x, y, q.z);
    wd = 1.2;
    A = q.out;
    Bp = q.in;
    return true;
  };
  // our side is the one we stand on, unless we only see it across another room: then the shorter walk decides
  let sg = (from.x - w.O[0]) * w.n[0] + (from.z - w.O[2]) * w.n[2] >= 0 ? 1 : -1;
  if (!mk(sg)) return null;
  const room = nav.room(from),
    here = nav.room(A);
  if (o && (room?.id !== here?.id || Math.abs(from.y - y) > 1)) {
    const d0 = walk(from, A),
      d1 = walk(from, Bp);
    if (d1 + 1.5 < d0) mk((sg = -sg));
  }
  const kind = o ? (o.kind === 'window' ? 'window' : 'door') : 'wall';
  return {
    kind,
    o,
    wall: o ? null : w,
    panel: w,
    hole: !!ctx.hole,
    c: c0,
    n,
    r: new V(n.z, 0, -n.x),
    w: wd,
    a: A,
    b: Bp,
    ra: nav.room(A),
    rb: nav.room(Bp),
  };
}
// up or down a flight of stairs: we line up at the near end, the room begins at the far end
const flights = new Map();
function stairWay(s, up) {
  const k = s.id + up,
    was = flights.get(k);
  if (was && was.v === nav.version) return was.P;
  const from = new V(...(up ? s.from : s.to)),
    to = new V(...(up ? s.to : s.from)),
    n = new V(from.x - to.x, 0, from.z - to.z).normalize(),
    A = snap(a.copy(from).addScaledVector(n, 0.7), 2),
    Bp = snap(a.copy(to).addScaledVector(n, -0.7), 2),
    P =
      A && Bp
        ? {
            kind: 'stairs',
            o: null,
            wall: null,
            stair: s,
            foot: from,
            c: to,
            n,
            r: new V(n.z, 0, -n.x),
            w: s.w,
            a: A,
            b: Bp,
            ra: nav.room(A),
            rb: nav.room(Bp),
          }
        : null;
  flights.set(k, { v: nav.version, P });
  return P;
}
export const boarded = P => !!P.o && G.world.isBarricaded(P.o.id);
export const steel = P => !!P.wall && !!G.world.isReinforced(P.wall.id);
// can a man go through right now?
export function open(P) {
  if (P.kind === 'hatch') return G.world.floorAt(P.c.x, P.c.z, P.c.y + 0.5) < P.c.y - 1;
  if (P.o) return !boarded(P);
  if (P.stair) return true;
  return P.hole || nav.straight(P.a, P.b);
}
/* Places against the wall beside a way in, best first: [left list, right list], left and right as seen facing it.
   `clear` keeps the first man off the opening (a charge needs more). */
export function stackSpots(P, clear, max = 3) {
  const out = [[], []];
  if (P.kind === 'hatch') {
    const L0 = [];
    for (let i = 0; i < 12; i++) {
      const q = snap(a.set(P.c.x + Math.cos(i * 0.5236) * (clear + 0.6), P.c.y, P.c.z + Math.sin(i * 0.5236) * (clear + 0.6)), 1);
      if (q && hyp(q, P.c) > clear && nav.room(q)?.id === P.ra?.id && L0.every(z => hyp(z, q) > 0.8)) L0.push(q);
    }
    out[1] = L0;
    return out;
  }
  if (P.stair) {
    // near the end of the stairs and out of sight of whoever looks down (or up) them
    const L0 = [];
    for (let ring = 0; ring < 4; ring++)
      for (let i = 0; i < 12; i++) {
        const R = 0.7 + ring * 0.7,
          q = snap(a.set(P.a.x + Math.cos(i * 0.5236) * R, P.a.y, P.a.z + Math.sin(i * 0.5236) * R), 0.5);
        if (!q || outside(nav.room(q)) !== outside(P.ra) || !nav.straight(P.a, q) || nav.doorNear(q, 0.8)) continue;
        L0.push({ q, s: R * 0.35 + exposure(q) * 2 + (sees(P.b, q, 1.5, 1.2) ? 2 : 0) + (sees(P.c, q, 1.5, 1.2) ? 1.5 : 0) });
      }
    L0.sort((x, y) => x.s - y.s);
    for (const z of L0) if (out[1].length < max + 1 && out[1].every(q => hyp(q, z.q) > 0.8)) out[1].push(z.q);
    return out;
  }
  for (const s of [0, 1]) {
    const sg = s ? 1 : -1;
    let prev = P.a;
    for (let k = 0; k < max; k++) {
      let got = null;
      const u = P.w / 2 + clear + k * 0.72;
      for (const [du, d] of [
        [0, 0.5],
        [0, 0.7],
        [0.2, 0.6],
        [0, 0.95],
        [0.3, 0.9],
        [-0.72, 1.2],
      ]) {
        if (k === 0 && du < 0) continue;
        const q = snap(
          a
            .copy(P.c)
            .addScaledVector(P.r, (u + du) * sg)
            .addScaledVector(P.n, d),
          1,
        );
        if (!q || hyp(q, a) > 0.36 || nav.room(q)?.id !== P.ra?.id || Math.abs(q.y - P.c.y) > 0.4) continue;
        if (out[s].some(z => hyp(z, q) < 0.6)) continue;
        // not in front of some other door
        if (
          nav.openings.some(
            z =>
              z !== P.o &&
              z.panel.kind === 'wall' &&
              z.kind !== 'window' &&
              Math.abs(z.panel.O[1] - P.c.y) < 0.5 &&
              hyp(z.center, q) < z.w / 2 + 0.25,
          )
        )
          continue;
        // no walking round the corner into another room to get there
        const w = nav.path(prev, q, { danger: 0, noVault: true, partial: false });
        if (!w || pathLen(w) > hyp(prev, q) * 1.6 + 1) continue;
        got = q;
        break;
      }
      if (!got) break;
      out[s].push(got);
      prev = got;
    }
  }
  return out;
}
// first free spot of a list of offsets from the far side: [right, inward]
export function inRoom(P, list, taken = []) {
  for (const [r, n] of list)
    for (const k of [1, 0.75, 0.5]) {
      const q = snap(
        a
          .copy(P.b)
          .addScaledVector(P.r, r * k)
          .addScaledVector(P.n, -n * k),
        2,
      );
      if (!q || nav.room(q)?.id !== P.rb?.id || taken.some(z => hyp(z, q) < 0.75)) continue;
      const w = nav.path(P.b, q, { danger: 0, noVault: true, partial: false });
      if (w && pathLen(w) < hyp(P.b, q) * 1.7 + 0.8) return q;
    }
  return null;
}
// does a throw from p reach q? The last quarter may be hidden: it rolls
export function lane(eye, q, far = 0.72) {
  a.set(q.x, q.y + 0.9, q.z).sub(eye);
  const D = a.length();
  if (D < 0.5) return true;
  const h = G.world.raycast(eye, a.divideScalar(D), D, { ignoreGlass: true, ignoreProps: true });
  return !h || h.dist > D * far;
}
export const sees = (p, q, hp = 1.5, hq = 1) => G.world.los(b.set(p.x, p.y + hp, p.z), c.set(q.x, q.y + hq, q.z));

// ---------------------------------------------------------------- how much of the house can shoot at a man standing there
// Most men are hit from another room, down a long line through a doorway. 0 = out of all those lines, 1 = on a shooting range.
const seenFrom = new Map(),
  cleared = new Map();
let expoV = -1;
export const clearedRoom = r => r && cleared.set(r.name + r.level, G.time);
export function resetExposure() {
  seenFrom.clear();
  cleared.clear();
}
const ea = new V(),
  eb = new V();
export function exposure(p) {
  if (G.match.phase !== 'action' || !survey.spots.size) return 0;
  if (expoV !== nav.version || seenFrom.size > 4000) {
    expoV = nav.version;
    seenFrom.clear();
  }
  const i = nav.cell(p, 1),
    r0 = nav.room(p);
  let L = seenFrom.get(i);
  if (!L) {
    seenFrom.set(i, (L = []));
    ea.copy(p).y += 1.45;
    for (const [id, S] of survey.spots) {
      const r = nav.roomById(id);
      if (!r || id === r0?.id || (r0 && r.name === r0.name && r.level === r0.level) || Math.abs(r.level - (r0?.level ?? 0)) > 1) continue;
      let n = 0;
      const st = Math.max(1, Math.ceil(S.length / 9));
      for (let k = 0; k < S.length; k += st) {
        const q = S[k].pos;
        if (hyp(q, p) > 12 || Math.abs(q.y - p.y) > 3.6) continue;
        if (G.world.los(ea, eb.copy(q).setY(q.y + 1.45))) n++;
      }
      if (n) L.push([r.name + r.level, n]);
    }
  }
  let s = 0;
  for (const [k, n] of L) s += n * (G.time - (cleared.get(k) ?? -99) < 40 ? 0.3 : 1);
  return Math.min(1, s / 9);
}
