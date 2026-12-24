/* Squad orders, carried out. One order given to several men is one Task: it plans places and roles, moves everyone through the phases together,
   and each man's brain asks it every frame what to do next. ai.js only calls goal() from think() and run() from run(); fighting stays there.
   op.orders = { id, T, st, label, a, done } is the live order of a man. A man with nothing special to do has one too: follow, or post in defence. */
import { G, standing, clamp } from '../core/ctx.js';
import { nav } from '../ops/nav.js';
import { charge, use, known } from '../ops/ai.js';
import {
  V,
  hyp,
  WALK,
  pathLen,
  walk,
  snap,
  outside,
  roomName,
  portalOf,
  stackSpots,
  inRoom,
  lane,
  sees,
  open,
  boarded,
  steel,
  exposure,
  clearedRoom,
  resetExposure,
} from './geo.js';
import * as form from './follow.js';
const a = new V(),
  b = new V(),
  UP = new V(0, 1, 0);
export const live = [];
export const log = []; // finished orders, for measuring: { id, ok, why, t, n }
export const say = (o, text, ic) => o && G.emit('bark', { op: o, kind: 'order', text, icon: ic });
const M = () => G.match,
  me = () => G.player.op,
  att = o => o.team === 'attack',
  lead = () => (standing(me()) ? me() : null),
  near = (men, p) => men.slice().sort((x, y) => hyp(x.pos, p) + Math.abs(x.pos.y - p.y) * 3 - hyp(y.pos, p) - Math.abs(y.pos.y - p.y) * 3),
  has = (men, k) => men.filter(o => o.gear?.[k] > 0),
  sum = (men, k) => men.reduce((n, o) => n + (o.gear?.[k] || 0), 0),
  low = s => s[0].toLowerCase() + s.slice(1),
  the = ctx => (ctx.kind === 'none' ? 'here' : 'the ' + low(ctx.label).replace(/, door out$/, ' door'));
const LABEL = { follow: 'Following', post: 'On post', move: 'Moving', hold: 'Holding', wait: 'Waiting for Go' };
export function set(o, st, label) {
  const od = o.orders;
  od.st = st;
  od.label = label || LABEL[st] || '';
}
// ---------------------------------------------------------------- getting about, looking about
function go(B, p, sp, x = {}) {
  const o = B.op,
    D = hyp(o.pos, p),
    y = Math.abs(o.pos.y - p.y) < 0.8;
  if (D < (x.near ?? 0.24) && y) {
    if (B.hasDest || !B.arrived) B.stop();
    return true;
  }
  B.move(p, sp, { danger: x.danger ?? 0.1, loose: x.loose ?? 0.03, vault: x.vault ?? 1, drop: x.drop ?? 12, noVault: x.noVault });
  return B.arrived && D < 0.55 && y;
}
// eyes on a place, on the move as well. A man running looks where he runs
function eyes(B, p) {
  const c = known(B, 2.5);
  if (B.arrived || !B.path) B.watch = p;
  else if (B.speed < 4.2 && !(c && c.pos.distanceTo(B.op.pos) < 11 && Math.abs(c.pos.y - B.op.pos.y) < 1.5)) {
    B.glance.copy(p);
    B.glanceT = G.time + 0.1;
  }
}
// a fresh sound behind plaster is worth a few rounds
function shootThrough(B) {
  const c = known(B, 2);
  if (c && !B.target) B.tryWall(c);
}
// weapon up, sweeping left and right of the way he is going
function scan(B, p) {
  const o = B.op,
    y = Math.atan2(-(p.x - o.pos.x), -(p.z - o.pos.z)) + Math.sin(G.time * 2.4 + o.id * 1.7) * 0.75;
  B.glance.set(o.pos.x - Math.sin(y) * 6, o.pos.y + 1.3, o.pos.z - Math.cos(y) * 6);
  B.glanceT = G.time + 0.1;
}
// eyes stay on that place unless someone is close or in the same direction
function lock(B, p) {
  const o = B.op,
    c = known(B, 6);
  B.watch = p;
  B.lockAim = true;
  if (!c) return;
  const w = Math.atan2(-(c.pos.x - o.pos.x), -(c.pos.z - o.pos.z)) - Math.atan2(-(p.x - o.pos.x), -(p.z - o.pos.z)),
    off = Math.abs(Math.atan2(Math.sin(w), Math.cos(w)));
  if (c.pos.distanceTo(o.pos) < 5 || off < 0.7) B.lockAim = false;
}
const inside = o => !outside(nav.room(o.pos));
// ---------------------------------------------------------------- tasks
export class Task {
  constructor(id, men, ctx, x) {
    this.id = id;
    this.men = men;
    this.ctx = ctx;
    this.ph = 0;
    this.t = 0; // in this phase
    this.t0 = G.time;
    this.go = !x.wait;
    this.wait = !!x.wait;
    this.sub = x.sub || null;
    this.by = new Map();
    this.def = DEF[id];
    live.push(this);
  }
  d(o) {
    let q = this.by.get(o);
    if (!q) this.by.set(o, (q = {}));
    return q;
  }
  next(ph) {
    this.ph = ph;
    this.t = 0;
  }
  tick(dt) {
    this.t += dt;
    this.men = this.men.filter(o => o.orders?.T === this);
    const up = this.men.filter(standing);
    if (!up.length) {
      if (!this.men.some(o => o.alive)) this.end(false, 'lost');
      return;
    }
    this.up = up;
    if (!this.go && this.set) {
      if (!this.told) {
        this.told = true;
        say(up[0], up.length > 1 ? 'Set. On your go' : 'In position. On your go', 'check');
        G.emit('squadReady', { ops: up.slice() });
      }
      // nobody waits for ever, and nobody waits while he is shot at from the front
      if (!lead() && this.t > 3) this.go = true;
    }
    this.def.tick?.(this, dt, up);
  }
  end(ok, why, text) {
    if (this.over) return;
    this.over = true;
    this.go = true;
    this.ok = ok;
    this.why = why;
    const i = live.indexOf(this);
    if (i >= 0) live.splice(i, 1);
    log.push({ id: this.id, sub: this.sub, ok, why: why || '', t: G.time - this.t0, n: this.men.length });
    if (log.length > 200) log.shift();
    if (text) say(this.men.find(standing), text, ok ? 'check' : 'back');
    for (const o of this.men) if (o.orders?.T === this) resume(o, this);
  }
}
const fresh = o => {
  const B = o.brain;
  o.job = null;
  if (!B) return;
  B.lockAim = false;
  B.watch = null;
  B.hasDest = false;
  B.path = null;
  if (B.req) nav.cancel(B.req);
  B.req = null;
  B.arrived = false;
  B.rethink = 0;
  if (B.goal?.k === 'order') B.goal = null;
};
export function assign(o, od) {
  const old = o.orders;
  o.orders = { a: null, st: 'move', label: '', done: false, ...od };
  if (old?.T && old.T !== od.T) old.T.men = old.T.men.filter(q => q !== o);
  fresh(o);
}
// the order a man goes back to when a small job is done
const lasting = od => (od ? (od.T && !od.T.over && DEF[od.id]?.stay ? od : od.T ? od.prev || null : od) : null);
// src/squad/queue.js hangs a drawn plan in here: true when it has the next order ready
export const hooks = { next: null };
export const isSmall = id => !!DEF[id]?.small;
export const define = (id, def) => (DEF[id] = Object.assign(def, { go, lock }));
function resume(o, T) {
  if (hooks.next?.(o, T)) return;
  const p = o.orders?.prev;
  if (p?.T && !p.T.over) {
    p.T.men.push(o);
    o.orders = p;
    p.a = null;
    fresh(o);
    if (!live.includes(p.T)) live.push(p.T);
  } else base(o);
}
export function base(o) {
  assign(o, att(o) ? { id: 'follow', st: 'follow', label: LABEL.follow } : { id: 'post', st: 'post', label: LABEL.post });
}
export function give(id, men, ctx, x) {
  const T = new Task(id, men.slice(), ctx, x),
    why = T.def.begin(T, x);
  if (why) {
    live.splice(live.indexOf(T), 1);
    return why;
  }
  // a job for one man out of the group leaves the others where they are
  for (const o of T.men) assign(o, { id, T, prev: T.def.small ? lasting(o.orders) : null });
  for (const o of T.men) T.def.start?.(T, o);
  return null;
}
export const waiting = () => G.ops.list.filter(o => standing(o) && o.orders?.st === 'wait');
// ---------------------------------------------------------------- shared planning
// Cached by place, side and state of the house: the wheel asks several times a second, each time with a new object.
const ways = new Map();
let waysV = -1;
export function portal(ctx) {
  if (waysV !== nav.version || ways.size > 60) {
    waysV = nav.version;
    ways.clear();
  }
  const p = G.player.pos,
    w = ctx.wall || ctx.opening?.panel,
    k = `${ctx.kind}|${ctx.stair ? ctx.stair.id + ctx.up : ctx.opening?.id || w?.id}|${ctx.opening ? '' : Math.round(ctx.point.x * 3) + ',' + Math.round(ctx.point.z * 3)}|${nav.room(p)?.id}|${w ? (p.x - w.O[0]) * w.n[0] + (p.z - w.O[2]) * w.n[2] >= 0 : ''}|${Math.round(p.y)}`;
  if (!ways.has(k)) ways.set(k, portalOf(ctx, p));
  return ways.get(k);
}

// left and right of the door, whoever is nearer to a side goes there, nobody crosses in front of it without need
function share(T, men, P, clear) {
  // what can be seen from inside through the opening is no place to walk
  if (P.kind !== 'hatch' && open(P))
    for (const k of [0, 0.5]) nav.addSight(men[0].team, a.copy(P.b).addScaledVector(P.n, k).clone(), Math.atan2(-P.n.x, -P.n.z), 2.5, 0.75, 8);
  const S = stackSpots(P, clear),
    lat = o => (o.pos.x - P.c.x) * P.r.x + (o.pos.z - P.c.z) * P.r.z,
    L = men.slice().sort((x, y) => lat(x) - lat(y));
  let n0 = S[0].length ? (S[1].length ? Math.round(men.length / 2) : men.length) : 0;
  if (S[0].length && S[1].length && men.length % 2)
    n0 = L.filter(o => lat(o) < 0).length > men.length / 2 ? Math.ceil(men.length / 2) : Math.floor(men.length / 2);
  n0 = clamp(n0, Math.max(0, men.length - S[1].length), S[0].length);
  const left = L.slice(0, n0),
    right = L.slice(n0),
    rest = [];
  for (const [side, G2] of [
    [0, left],
    [1, right],
  ]) {
    G2.sort((x, y) => hyp(x.pos, S[side][0] || P.a) - hyp(y.pos, S[side][0] || P.a));
    G2.forEach((o, k) => {
      const q = S[side][k],
        d = T.d(o);
      d.side = side;
      d.k = k;
      if (q) d.p = q;
      else rest.push(o);
    });
  }
  // no wall left: hang back and watch the rear
  rest.forEach((o, i) => {
    const d = T.d(o);
    d.k = 3;
    d.p =
      [
        [1.4, 2],
        [-1.4, 2],
        [0.8, 3],
        [-2.4, 2.4],
        [0, 1.6],
      ]
        .slice(i)
        .map(([r, n]) =>
          snap(
            a
              .copy(P.a)
              .addScaledVector(P.r, r)
              .addScaledVector(P.kind === 'hatch' ? P.f : P.n, n),
            3,
          ),
        )
        .find(q => q && nav.room(q)?.id === P.ra?.id) || P.a.clone();
  });
  return S[0].length + S[1].length;
}
const stackLabel = (T, o) => {
  const d = T.d(o);
  return T.P.stair
    ? 'At the stairs'
    : T.P.kind === 'hatch'
      ? 'At the hatch'
      : d.k === 3
        ? 'Watching the rear'
        : d.side
          ? 'Stacked right'
          : 'Stacked left';
};
// stand at the wall, weapon on the opening, the last man on a side looks back
function stand(T, B, o, dt) {
  const d = T.d(o),
    P = T.P,
    // once in place a nudge from a neighbour does not send him off again
    at = go(B, d.p, hyp(o.pos, d.p) > 6 ? (inside(o) ? 3.9 : 4.8) : 3.4, { danger: 1.5, near: d.here ? 0.6 : 0.24 });
  // up against the wall is the safe place: shoot on the way there, do not stop for it in front of the opening
  o.orders.u = 1.25;
  d.here = at;
  if (!at) {
    B.wantC = 0;
    if (hyp(o.pos, d.p) < 4) eyes(B, (d.w ||= P.c.clone().setY(P.c.y + 1.3)));
    // somebody or something is in his place: close enough will do
    d.t = (d.t || 0) + dt;
    const L = hyp(o.pos, d.p);
    return L < 0.9 ? d.t > 3 : L < 2 ? d.t > 7 : d.t > 22;
  }
  const back = d.k >= 2;
  d.look ||= new V();
  if (back)
    d.look
      .copy(o.pos)
      .addScaledVector(P.r, d.side ? 4 : -4)
      .addScaledVector(P.kind === 'hatch' ? P.f : P.n, 2.2)
      .setY(o.pos.y + 1.35);
  else if (P.kind === 'hatch') d.look.copy(P.c).setY(P.c.y + 0.2);
  // past the edge into the opening, not into the back of the man in front
  else
    d.look
      .copy(P.c)
      .addScaledVector(P.r, (d.side ? 1 : -1) * P.w * 0.18)
      .addScaledVector(P.n, d.k ? 0.3 : 0.05)
      .setY(P.c.y + (P.kind === 'window' ? 1.55 : 1.3));
  lock(B, d.look);
  B.wantC = d.k === 0 || d.k === 3 ? 1 : 0;
  o.high = d.k === 1 || d.k === 2 ? 1 : 0; // muzzle up behind a friend
  shootThrough(B);
  // the first man on each side leans out for a look inside, if there is an inside to look at
  if (T.lean && d.k === 0 && P.kind === 'door' && (T.set || T.ph) && open(P))
    o.wantLean = Math.sin(G.time * 2.1 + d.side * 1.6) > -0.2 ? (d.side ? -1 : 1) : 0;
  return true;
}
// a spread of places to stand near p, all with a free line to it
function around(p, men, o = {}) {
  const out = [],
    r0 = nav.room(p);
  for (const m of near(men, p)) {
    let best = null,
      bs = 1e9;
    for (let ring = 0; ring < 5; ring++)
      for (let i = 0; i < 12; i++) {
        const an = i * 0.5236 + ring * 0.26,
          R = (o.min ?? 0.2) + ring * (o.step ?? 0.75),
          c = nav.cell(a.set(p.x + Math.cos(an) * R, p.y, p.z + Math.sin(an) * R), 0, true);
        if (c < 0) continue;
        nav.pos(c, b);
        if (Math.abs(b.y - p.y) > 0.8 || out.some(q => hyp(q.p, b) < (o.gap ?? 1.15)) || (o.same && nav.room(b)?.id !== r0?.id)) continue;
        let s = R * 0.5 + hyp(b, m.pos) * 0.12 + (nav.doorNear(b, 0.9) ? 4 : 0) + (form.inLane(b, 0.6, 5) ? 1.5 : 0);
        if (o.see && !sees(b, o.see, 1.5, o.hs ?? 1.2)) s += 6;
        if (o.score) s += o.score(b);
        if (s < bs) s += exposure(b) * (o.expo ?? 3);
        if (s < bs && (ring === 0 || nav.straight(p, b) || (s += 3) < bs)) {
          bs = s;
          best = b.clone();
        }
      }
    out.push({ o: m, p: best || snap(m.pos, 3) || m.pos.clone() });
  }
  return out;
}
// what each man of a group standing somewhere should look at: the ways in, else outward
function sectors(list, first) {
  const c = list[0].p,
    r = nav.room(c),
    W = [];
  if (first) W.push(first);
  if (!outside(r))
    for (const o of nav.openings) if (o.panel.kind === 'wall' && o.rooms.includes(r.id)) W.push(new V(o.center.x, o.panel.O[1] + 1.35, o.center.z));
  list.forEach((q, i) => {
    let best = null,
      bs = 1e9;
    for (const w of W) {
      const s = (w.used || 0) * 5 + hyp(w, q.p) * 0.15 + (w === first ? -2 : 0) + (sees(q.p, a.copy(w).setY(w.y - 1.35), 1.45, 1.3) ? 0 : 3);
      if (s < bs) {
        bs = s;
        best = w;
      }
    }
    if (best && !(best.used && outside(r))) best.used = (best.used || 0) + 1;
    else {
      const y = G.player.yaw + [0, 2.1, -2.1, 3.1][i % 4];
      best = new V(q.p.x - Math.sin(y) * 7, q.p.y + 1.35, q.p.z - Math.cos(y) * 7);
    }
    q.w = best;
  });
}
const ownNear = (q, r, but) =>
  G.ops.list.find(
    o =>
      !(but === o || but?.includes?.(o)) &&
      o.alive &&
      o.team === me()?.team &&
      Math.abs(o.pos.y - q.y) < 1.8 &&
      hyp(o.pos, q) < r &&
      G.world.los(a.set(q.x, q.y + 0.35, q.z), b.set(o.pos.x, o.pos.y + (o.downed ? 0.3 : 1.1), o.pos.z)),
  );
const FUSE = { frag: 2.7, flash: 1.45, smoke: 1.5, impact: 1.1 },
  NADE = { frag: 'frag', flash: 'flashbang', smoke: 'smoke', impact: 'impact grenade' },
  BLAST = { frag: 4.8, impact: 3 };
// where a grenade meant for this context lands
function aimPoint(ctx, id) {
  if (ctx.kind === 'door' || ctx.kind === 'window' || ctx.hole) {
    const P = portal(ctx);
    if (!P) return null;
    // smoke on a window seen across the open: on our side of it, to blind whoever stands there
    if (id === 'smoke' && hyp(G.player.pos, P.c) > 5.5) return { q: snap(a.copy(P.a).addScaledVector(P.n, 0.5), 3) || P.a.clone() };
    return {
      P,
      q:
        inRoom(P, [
          [0, 2],
          [0.8, 1.7],
          [-0.8, 1.7],
          [0, 1.2],
        ]) || P.b.clone(),
    };
  }
  if (ctx.kind === 'hatch') return null;
  if (ctx.kind === 'wall') return { q: snap(a.copy(ctx.point).addScaledVector(ctx.normal, 0.7), 3) || ctx.point.clone() };
  return { q: ctx.point.clone() };
}
const eyeAt = p => new V(p.x, p.y + 1.6, p.z);
// a place from which o can throw at q
function throwSpot(o, q, P, k, from) {
  const min = k === 'frag' ? 3.6 : k === 'impact' ? 3 : 1.6,
    ok = p => {
      const D = hyp(p, q) + Math.abs(p.y - q.y);
      return D > min && D < 15 && lane(eyeAt(p), q);
    };
  if (!P && ok(o.pos)) return o.pos.clone();
  const L = [];
  if (P)
    for (const [r, n] of [
      [0, 0.35],
      [0.45, 0.6],
      [-0.45, 0.6],
      [0, 1.1],
      [0.7, 1.4],
      [-0.7, 1.4],
      [0, 2],
    ])
      L.push(a.copy(P.a).addScaledVector(P.r, r).addScaledVector(P.n, n).clone());
  if (P?.stair) for (const k of [0.2, 0.35, 0.5, 0.62]) L.push(P.foot.clone().lerp(P.c, k));
  // the player sees the place, so a step beside him will do
  const p = from || G.player.pos;
  for (const R of [0.9, 1.4, 0.5, 2.1]) for (let i = 0; i < 8; i++) L.push(new V(p.x + Math.cos(i * 0.785) * R, p.y, p.z + Math.sin(i * 0.785) * R));
  let best = null,
    bs = 1e9;
  L.forEach((c, i) => {
    const s = snap(c, 1);
    if (!s || !ok(s)) return;
    const d = hyp(s, o.pos) + Math.abs(s.y - o.pos.y) * 3 + i * 0.03;
    if (d < bs) {
      bs = d;
      best = s;
    }
  });
  return best;
}
// throw it, then out of sight until it is over
function toss(T, B, o, d, k, q, dt) {
  if (!d.thrown) {
    if (!go(B, d.sp, 3.6)) return (d.wt = (d.wt || 0) + dt) > 9 ? 'fail' : '';
    B.wantC = 0;
    B.watch = (d.lk ||= new V()).copy(q).setY(q.y + 0.9);
    B.lockAim = true;
    if (!T.go) return 'set';
    if ((d.aim = (d.aim || 0) + dt) < 0.4) return '';
    if (BLAST[k] && ownNear(q, BLAST[k], o)) {
      if (d.aim < 3.5) return '';
      return 'close';
    }
    d.thrown = G.time;
    if (!use(o, k, { target: q.clone() })) return 'fail';
    say(o, { frag: 'Frag out!', flash: 'Flashbang out!', smoke: 'Smoke out!', impact: 'Impact out!' }[k], k === 'impact' ? 'frag' : k);
    return '';
  }
  if (BLAST[k] && G.time - d.thrown > 0.3) {
    if (!d.hide) {
      let bs = -1e9;
      const m = o.pos.clone();
      for (let i = 0; i < 16; i++) {
        const R = 1 + (i % 3) * 0.9,
          c = nav.cell(a.set(m.x + Math.cos(i * 0.79) * R, m.y, m.z + Math.sin(i * 0.79) * R), 1);
        if (c < 0) continue;
        const p = nav.pos(c);
        if (!nav.straight(m, p)) continue;
        const s = Math.min(6, hyp(p, q)) + (sees(q, p, 0.3, 1) ? 0 : 5) - hyp(p, m) * 0.2;
        if (s > bs) {
          bs = s;
          d.hide = p;
        }
      }
      d.hide ||= m;
    }
    go(B, d.hide, 4);
    B.wantC = 1;
  }
  return G.time - d.thrown > FUSE[k] ? 'done' : '';
}
// ---------------------------------------------------------------- opening a way
export const thick = P => P.wall?.type === 'exterior'; // brick
function canOpen(P, men, sub) {
  if (P.kind !== 'hatch' ? open(P) : open(P)) return { how: 'open' };
  const c = sum(men, 'breach'),
    h = has(men, 'hammer').length > 0 && !thick(P);
  if (P.kind === 'hatch') return c ? { how: 'charge' } : { why: 'No charge left' };
  if (steel(P)) return c > 1 ? { how: 'charge' } : { why: c ? 'Steel takes two charges' : 'Steel, and no charge left' };
  if (boarded(P)) {
    if (sub === 'charge') return c ? { how: 'charge' } : { why: 'No charge left' };
    if (sub === 'hammer') return h ? { how: 'hammer' } : { why: thick(P) ? 'Too thick for a hammer' : 'No hammer' };
    if (sub === 'kick') return { how: 'kick' };
    return { how: h ? 'hammer' : c ? 'charge' : 'kick' };
  }
  if (sub === 'kick') return { why: 'Walls do not kick in' };
  if (sub === 'hammer') return h ? { how: 'hammer' } : { why: thick(P) ? 'Too thick for a hammer' : 'No hammer' };
  if (sub === 'charge') return c ? { how: 'charge' } : { why: 'No charge left' };
  return c ? { how: 'charge' } : h ? { how: 'hammer' } : { why: 'No charge and no hammer' };
}
// room for a man's shoulders all the way through
function clearance(P) {
  for (let i = 0; i <= 6; i++)
    if (
      G.world.blocked(
        b
          .copy(P.a)
          .lerp(P.b, 0.2 + i * 0.1)
          .setY(P.c.y + 0.43),
        0.21,
        1.6,
      )
    )
      return false;
  return true;
}
const passable = (P, blown) => {
  if (P.kind === 'wall' && !P.hole && nav.straight(P.a, P.b)) return blown || P.rough || clearance(P);
  if (open(P)) return true;
  if (P.kind !== 'wall') return false;
  const p = nav.path(P.a, P.b, { danger: 0, partial: false, barr: 40 });
  return !!p && pathLen(p) < 4.2;
};
// one man opens it. Returns 'done' or 'fail' at the end. T.fire lets a set charge go off
function opener(T, B, o, dt) {
  const P = T.P,
    d = T.d(o);
  o.orders.a ||= {};
  const A = o.orders.a;
  A.t = (A.t || 0) + dt;
  if (T.how === 'charge') {
    if (!d.placed) {
      set(o, 'breach', 'Setting the charge');
      if (!go(B, P.a, hyp(o.pos, P.a) > 6 ? 4.8 : 3.2)) return A.t > 24 ? 'fail' : '';
      B.watch = d.w1 ||= P.c.clone().setY(P.c.y + (P.kind === 'hatch' ? 0.1 : 1.1));
      B.lockAim = true;
      if ((d.st = (d.st || 0) + dt) < 0.3) return '';
      const n = P.n.clone(),
        pt =
          P.kind === 'hatch'
            ? P.c.clone()
            : P.c
                .clone()
                .addScaledVector(n, P.panel.t / 2)
                .setY(P.a.y + 1.1);
      if (!charge(o, pt, n, P.panel?.def || null, { hold: () => !T.fire && !T.over && standing(o) })) return 'fail';
      d.placed = G.time;
      A.ph = 1; // downed.js reads this: a man setting a charge does not run off to help
      T.placed = o;
      return '';
    }
    if (G.time - d.placed < 1.5) {
      B.stop();
      B.watch = d.w1;
      return '';
    }
    A.ph = 0;
    if (o.charge) return 'set';
    return '';
  }
  // boards: boot or hammer. walls: hammer only
  const sledge = T.how === 'hammer';
  if (!T.fire) return 'set';
  set(o, 'breach', sledge ? 'Hammering' : 'Kicking it in');
  if (P.o ? !boarded(P) : passable(P)) return 'done';
  const at = P.o ? (d.fr ||= snap(a.copy(P.c).addScaledVector(P.n, 0.62), 2) || P.a) : P.a;
  if (!go(B, at, 3.4, { near: 0.3 }) && (d.gt = (d.gt || 0) + dt) < 5) return '';
  B.stop();
  d.w1 ||= P.c.clone().setY(P.c.y + 1.2);
  B.watch = d.w1;
  B.lockAim = true;
  if ((d.hit = (d.hit ?? 0.35) - dt) > 0) return '';
  d.hit = sledge ? 0.6 : 0.62;
  d.n = (d.n || 0) + 1;
  o.rig.play('melee', 0.5);
  let u = 0,
    h = 1.1;
  if (!P.o) {
    // a man-sized piece, waist first; whatever is gone already is skipped
    const from = b.set(0, 0, 0),
      was = d.gi;
    for (let i = 0; i < 18; i++) {
      const q = (d.gi = ((d.gi ?? -1) + 1) % 18);
      u = [0, -0.28, 0.28][q % 3];
      h = [1.1, 0.75, 0.4, 1.42, 0.14, 1.74][(q / 3) | 0];
      from
        .copy(P.c)
        .addScaledVector(P.r, u)
        .addScaledVector(P.n, 0.8)
        .setY(P.c.y + h);
      if (G.world.raycast(from, a.copy(P.n).negate(), 1.05, { ignoreProps: true })) break;
    }
    // the same splinter again and again: that will do
    d.dup = d.gi === was ? (d.dup || 0) + 1 : 0;
    if (d.dup > 1) P.rough = true;
  }
  a.copy(P.c)
    .addScaledVector(P.r, u)
    .setY(P.c.y + h);
  b.copy(o.eye).setY(P.c.y + clamp(h + 0.2, 0.7, 1.5));
  if (P.o) G.world.melee(b.clone(), a.sub(b).normalize().clone(), sledge ? 3.2 : 1.6);
  else {
    b.set(P.c.x + P.n.x * 0.8 + P.r.x * u, P.c.y + h, P.c.z + P.n.z * 0.8 + P.r.z * u);
    G.world.melee(b.clone(), P.n.clone().negate(), 3.2);
  }
  G.audio.play?.(sledge ? 'sledge' : 'hammer', { pos: P.c });
  G.emit('noise', { pos: o.pos, loud: 0.9, team: o.team });
  if (P.o) {
    nav.touchOpening(P.o);
    if (d.n >= (sledge ? 2 : 4)) {
      G.world.removeBarricade(P.o.id);
      nav.touchOpening(P.o);
      return 'done';
    }
  } else if (d.n > 34) return 'fail';
  return '';
}
// ---------------------------------------------------------------- the orders
const roomWord = r => roomName(r);
// rooms that are one space under one name count as one
const parts = r => (outside(r) ? [] : nav.inside.filter(q => q.level === r.level && q.name === r.name));
function hot(r) {
  // somebody of theirs seen or heard in there lately?
  const R = parts(r).map(q => q.id);
  for (const o of G.ops.list) {
    if (!standing(o) || o.team === me()?.team) continue;
    if (!R.includes(nav.room(o.pos)?.id)) continue;
    for (const m of G.ops.list) if (m.team === me()?.team && m.brain?.target === o) return true;
  }
  return false;
}
function sweepPlan(T, men, r) {
  // with enough people, every other one stops where he is and holds a doorway that leads on, so nobody is shot in the back while the rest look round
  const P0 = T.P,
    on = nav.openings.filter(
      o => o.panel.kind === 'wall' && o !== P0?.o && !o.barricaded && o.rooms.includes(r.id) && !outside(nav.roomById(o.rooms.find(q => q !== r.id))),
    );
  if (men.length > 1 && on.length) {
    const L = men.slice(),
      n = Math.min(on.length, Math.floor(men.length / 2));
    on.sort((x, y) => hyp(x.center, r.id === nav.room(men[0].pos)?.id ? men[0].pos : P0?.b || x.center) - hyp(y.center, men[0].pos));
    for (let i = 0; i < n; i++) {
      const c = new V(on[i].center.x, on[i].panel.O[1], on[i].center.z),
        o = L.sort((x, y) => (sees(y.pos, c, 1.5, 1.2) ? 5 : 0) - hyp(y.pos, c) - (sees(x.pos, c, 1.5, 1.2) ? 5 : 0) + hyp(x.pos, c)).shift(),
        d = T.d(o),
        q = around(snap(o.pos, 3) || o.pos, [o], { step: 0.6, same: true, see: c, score: p => (hyp(p, c) < 1.8 ? 4 : 0) })[0].p;
      d.guard = { p: q, w: c.setY(c.y + 1.35) };
    }
    men = L;
  }
  // corners of the room shared out, far ones first
  const R = parts(r),
    pts = [];
  for (const q of R)
    for (const [u, v] of [
      [0.16, 0.16],
      [0.84, 0.84],
      [0.16, 0.84],
      [0.84, 0.16],
      [0.5, 0.5],
    ]) {
      const p = snap(new V(q.min[0] + (q.max[0] - q.min[0]) * u, q.min[1], q.min[2] + (q.max[2] - q.min[2]) * v), 4);
      if (p && parts(nav.room(p)).some(z => R.includes(z)) && pts.every(z => hyp(z, p) > 1.8)) pts.push(p);
    }
  // what somebody already sees from where he stands needs nobody to walk into the open for it
  const all = T.up || men;
  for (let k = pts.length; k--;) if (exposure(pts[k]) > 0.2 && all.some(o => sees(o.pos, pts[k], 1.5, 0.9))) pts.splice(k, 1);
  const n = men.length;
  T.sweep = Math.max(1, Math.min(2, Math.ceil(pts.length / n)));
  for (const o of men) T.d(o).pts = [];
  for (let k = 0; k < T.sweep; k++)
    for (const o of men) {
      if (!pts.length) break;
      const L = T.d(o).pts,
        from = L[L.length - 1] || o.pos;
      pts.sort((x, y) => hyp(x, from) - hyp(y, from));
      L.push(pts.shift());
    }
}
function sweep(T, B, o, dt) {
  const d = T.d(o),
    p = d.pts?.[(d.pi ||= 0)];
  set(o, 'clear', 'Clearing');
  if (d.guard) {
    if (go(B, d.guard.p, 3.2)) lock(B, d.guard.w);
    else eyes(B, d.guard.w);
    shootThrough(B);
    return true;
  }
  if (!p) {
    B.stop();
    B.sweep();
    return true;
  }
  scan(B, p);
  const at = go(B, p, 2.7, { near: 0.5, danger: 0.3 });
  if (at || (d.pt = (d.pt || 0) + dt) > 7) {
    B.sweep();
    if ((d.dw = (d.dw || 0) + dt) > 0.55) {
      d.dw = d.pt = 0;
      d.pi++;
    }
  }
  return false;
}
function report(T, r) {
  if (!r || outside(r)) return T.end(true, '', 'We are out');
  if (hot(r) && T.t < 14) return;
  if (!hot(r)) clearedRoom(r);
  T.end(true, '', hot(r) ? `Contact, ${roomWord(r)}` : `${roomWord(r)} clear`);
}
// of the places on the list, the one the next rooms see least of; earlier ones are better otherwise
function quietest(P, list, taken) {
  let best = null,
    bs = 1e9;
  list.forEach((q, i) => {
    const p = inRoom(P, [q], taken),
      s = p ? i * 0.12 + exposure(p) : 1e9;
    if (s < bs) {
      bs = s;
      best = p;
    }
  });
  return best;
}
// who goes when, and to which corner
function lineUp(T, up) {
  const P = T.P;

  // first man left, second right, the rest deep. The one who opened it with a charge comes last, a kicker is already at the door
  const L = up.slice().sort((x, y) => {
    const k = o => (o === T.op ? (T.how === 'charge' ? 9 : -1) : o === T.thr ? 5 : 0) + (T.d(o).k || 0) + hyp(o.pos, P.a) * 0.3;
    return k(x) - k(y);
  });
  T.line = L;
  const taken = [];
  L.forEach((o, i) => {
    const d = T.d(o),
      s = i % 2 ? 1 : -1;
    d.go = i * (P.kind === 'window' ? 1 : P.kind === 'hatch' ? 0.8 : 0.42);
    d.corner = P.b
      .clone()
      .addScaledVector(P.r, s * 4)
      .addScaledVector(P.kind === 'hatch' ? P.r : P.n, P.kind === 'hatch' ? 0 : i < 2 ? -0.6 : -3)
      .setY(P.b.y + 1.35);
    d.to =
      (P.kind === 'hatch'
        ? around(P.b, [o], { min: 1.2, same: true, gap: 1, score: q => (taken.some(z => hyp(z, q) < 1.1) ? 5 : 0) })[0].p
        : quietest(
            P,
            i < 2
              ? [
                  [s * 1.9, 0.35],
                  [s * 1.3, 0.8],
                  [s * 0.8, 1.4],
                  [0, 1.8 + i],
                ]
              : [
                  [s * 1.5, 2.3],
                  [s * 0.8, 2.9],
                  [0, 2.4],
                  [-s * 1.2, 1.6],
                  [s * 1, 1],
                ],
            taken,
          )) || P.b.clone();
    taken.push(d.to);
  });

  T.next(3);
}
// stack, open, throw, go in one after another, clear. `flow` skips the stack for a doorway that is open anyway
const ENTRY = {
  begin(T, x) {
    const men = T.men;
    T.quick = x.quick; // from a drawn plan: only through
    T.only = x.only; // or only open it
    let P = T.P || (T.quick || T.only ? portalOf(T.ctx, x.from) : portal(T.ctx));
    // they already stand at it
    const S = men.map(o => o.orders?.T).find(q => q && q.id === 'stack' && P && q.P.c.distanceTo(P.c) < 0.8);
    if (S && S.P.n.dot(P?.n || UP) > 0.5) P = S.P;
    if (!P) return 'No way in there';
    T.P = P;
    const nade = ['frag', 'flash', 'smoke'].includes(T.sub) ? T.sub : null,
      how = canOpen(P, men, nade ? null : T.sub);
    if (how.why) return how.why;
    T.how = how.how;
    if (nade) {
      const k = nade === 'frag' && !has(men, 'frag').length && has(men, 'impact').length ? 'impact' : nade;
      if (!has(men, k).length) return `No ${NADE[k]} left`;
      T.nade = k;
      T.nq =
        inRoom(P, [
          [0, 2.2],
          [0.8, 1.9],
          [-0.8, 1.9],
          [0, 1.4],
        ]) || P.b.clone();
      const c = BLAST[k] && ownNear(T.nq, BLAST[k], men);
      if (c) return tooClose(c);
    }
    const far = T.how === 'charge' ? (P.kind === 'hatch' ? 1.9 : Math.max(0.45, 1.9 - P.w / 2)) : 0.42;
    T.flow = x.flow && T.go && T.how === 'open' && !nade; // told to wait: out of sight, not on the threshold
    if (!T.flow) {
      if (!share(T, men, P, far)) share(T, men, P, 0.42);
    }
    // the man with the tool, who is not the one with the grenade if it can be helped
    if (T.how !== 'open') {
      const k = T.how === 'charge' ? 'breach' : T.how === 'hammer' ? 'hammer' : null,
        L = near(k ? has(men, k) : men, P.a);
      T.op = L.find(o => !T.nade || !(o.gear?.[T.nade] > 0)) || L[0];
    }
    if (T.nade) {
      const L = near(has(men, T.nade), P.a);
      T.thr = L.find(o => o !== T.op) || L[0];
    }
    T.room = P.rb;
  },
  tick(T, dt, up) {
    const P = T.P,
      all = f => up.every(o => f(T.d(o), o));
    if (T.op && !up.includes(T.op) && T.ph < 2) {
      // the tool went down with him
      const k = T.how === 'charge' ? 'breach' : T.how === 'hammer' ? 'hammer' : null,
        blown = T.placed && !T.placed.charge;
      if (!blown && !T.placed?.charge) {
        T.op = near(k ? has(up, k) : up, P.a)[0];
        T.placed = null;
        if (!T.op) return T.end(false, 'No tool left', 'Cannot open it any more');
      }
    }
    if (T.thr && !up.includes(T.thr)) T.thr = near(has(up, T.nade), P.a)[0] || null;
    if (T.ph === 0) {
      // everybody in place, the charge on the wall
      T.set = T.flow || (all(d => d.at) && (T.how !== 'charge' || T.d(T.op).ready));
      if (!T.set && T.t > 32) return T.end(false, 'Could not get there', 'We cannot get there');
      if (!T.set || !T.go || (T.set0 = (T.set0 || 0) + dt) < 0.25) return;
      T.fire = true;
      return T.how !== 'open' ? T.next(1) : T.nade ? T.next(2) : lineUp(T, up);
    }
    if (T.ph === 1) {
      const ok = T.how === 'charge' ? T.placed && !T.placed.charge && passable(P, true) : T.opened;
      if (ok && T.only) return T.end(true);
      if (ok) return T.nade ? T.next(2) : lineUp(T, up);
      if (T.how === 'charge' && T.placed && !T.placed.charge) {
        // it went off and nothing gave: steel buckles first, the second one opens it
        if ((T.dud = (T.dud || 0) + dt) > (P.kind === 'hatch' ? 1.8 : 2.4)) {
          const o = near(has(up, 'breach'), P.a)[0];
          if (!o || T.second) return T.end(false, 'It did not open', 'It holds. We cannot get in here');
          T.second = true;
          T.dud = 0;
          T.op = o;
          T.placed = null;
          T.d(o).placed = 0;
          T.d(o).st = 0;
          T.d(o).ready = false;
          say(o, 'Steel! Second charge', 'breach');
        }
      }
      if (T.failed && T.how === 'hammer' && P.wall && sum(up, 'breach')) {
        // too much behind that wall for a hammer
        T.how = 'charge';
        T.failed = T.fire = false;
        T.set0 = 0;
        T.op = near(has(up, 'breach'), P.a)[0];
        share(T, up, P, Math.max(0.45, 1.9 - P.w / 2));
        for (const o of up) Object.assign(T.d(o), { at: false, here: false, t: 0 });
        say(T.op, 'Hammer will not do. Charge', 'breach');
        return T.next(0);
      }
      if (T.t > 40 || T.failed) return T.end(false, 'It did not open', 'We cannot open it');
      return;
    }
    if (T.ph === 2) {
      if (!T.thr || T.tossed || T.t > 14) return lineUp(T, up);
      return;
    }
    if (T.ph === 3) {
      if (all(d => d.in) || T.t > 13 + up.length) {
        if (!up.some(o => T.d(o).in)) return T.end(false, 'Could not get in', 'We cannot get through');
        if (T.quick) return T.end(true);
        if (outside(P.rb)) return report(T, P.rb);
        sweepPlan(T, up, P.rb);
        T.next(4);
      }
      return;
    }
    if (T.ph === 4) {
      // time spent fighting is not time spent looking round
      if (up.some(o => o.brain?.target)) T.t -= dt * 0.8;
      if (all(d => d.swept) || T.t > 16) report(T, T.room);
    }
  },
  run(T, B, o, dt) {
    const d = T.d(o),
      P = T.P;
    o.orders.u = 0.92;
    if (T.ph === 0 || T.ph === 1) {
      if (T.flow) {
        set(o, 'move', 'Moving in');
        go(B, P.a, 3.7, { near: 1.6 });
        return;
      }
      if (o === T.op && (T.how === 'charge' || T.ph === 1)) {
        o.orders.u = T.ph === 1 || d.placed ? 1.8 : 0.95;
        const r = opener(T, B, o, dt);
        if (r === 'done') T.opened = true;
        if (r === 'fail') T.failed = true;
        if (T.how !== 'charge' || !d.placed || G.time - d.placed < 1.5) return;
        d.ready = r === 'set';
        o.orders.u = 1.2;
      }
      d.at = stand(T, B, o, dt);
      if (d.at) set(o, T.set && !T.go ? 'wait' : 'stack', T.set && !T.go ? LABEL.wait : stackLabel(T, o));
      else set(o, 'move', 'Stacking up');
      return;
    }
    if (T.ph === 2) {
      if (o === T.thr && !T.tossed) {
        o.orders.u = 1.2;
        set(o, 'throw', 'Throwing');
        d.sp ||= throwSpot(o, T.nq, P, T.nade) || P.a.clone();
        const r = toss(T, B, o, d, T.nade, T.nq, dt);
        if (r === 'done' || r === 'fail' || r === 'close') T.tossed = true;
        if (r === 'close') say(o, 'Ours are in there, no frag', T.nade);
        return;
      }
      stand(T, B, o, dt);
      return;
    }
    if (T.ph === 3) {
      if (!d.to) {
        // back on his feet since the others went in
        d.to = P.b.clone();
        d.corner = P.b
          .clone()
          .addScaledVector(P.n, P.kind === 'hatch' ? 0 : -4)
          .setY(P.b.y + 1.35);
      }
      o.orders.u = d.in ? 0.92 : 1.35;
      set(o, 'enter', 'Going in');
      if (d.in) {
        B.stop();
        B.watch = d.corner;
        return;
      }
      if (T.t < (d.go || 0)) {
        if (!T.flow) stand(T, B, o, dt);
        return;
      }
      // over the threshold first, then along the wall to his corner
      const V2 = P.kind === 'window' ? { vault: 0.04, near: 0.6 } : P.kind === 'hatch' ? { drop: 0.05, near: 0.9 } : { near: 0.5 };
      if (!d.th) {
        if (P.kind === 'wall') {
          B.wantC = 1; // duck through the hole
          if (hyp(o.pos, P.c) < 0.9 && Math.hypot(o.vel.x, o.vel.z) < 0.4 && (d.jam = (d.jam || 0) + dt) > 0.9) {
            // shoulders do not fit: knock the edges out
            const k = (d.kn = (d.kn ?? -1) + 1);
            d.jam = 0.6;
            a.copy(P.c)
              .addScaledVector(P.r, k % 2 ? 0.42 : -0.42)
              .addScaledVector(P.n, 0.8)
              .setY(P.c.y + [0.95, 0.5, 0.2, 1.3][(k >> 1) % 4]);
            G.world.melee(a.clone(), P.n.clone().negate(), 3.2);
          }
        }
        if (go(B, P.b, 4, V2) || (Math.abs(o.pos.y - P.b.y) < 1 && nav.room(o.pos)?.id === P.rb?.id && P.rb)) d.th = true;
        eyes(B, d.corner);
        return;
      }
      eyes(B, d.corner);
      // somebody in there: slow enough to hit him, but out of the doorway for the next man
      const sp = B.target && nav.room(o.pos)?.id === P.rb?.id && hyp(o.pos, P.b) > 0.9 ? 1.5 : 3.7;
      if (go(B, d.to, sp, { near: 0.45 }) || (d.tt = (d.tt || 0) + dt) > 3.5) d.in = true;
      return;
    }
    o.orders.u = 1;
    d.swept = sweep(T, B, o, dt);
  },
};
// a doorway into that room, coming from where they are
export function wayInto(r, from) {
  const R = parts(r).map(q => q.id);
  let best = null,
    bs = 1e9;
  const try_ = (ctx, i0) => {
    const w = ctx.wall || ctx.opening?.panel,
      s = w && new V(w.n[0], 0, w.n[2]).multiplyScalar(i0 ? -1 : 1), // the side that is not in the room
      P = portalOf(ctx, w ? a.copy(ctx.point).addScaledVector(s, 0.6).clone() : from);
    if (!P || !P.rb || !R.includes(P.rb.id)) return;
    const p = nav.path(from, P.a, WALK);
    if (!p) return;
    // not across the very room that is still to be cleared
    const d = pathLen(p) + (boarded(P) ? 8 : 0) + (P.kind === 'window' ? 5 : 0) + (p.some(q => R.includes(nav.room(q)?.id)) ? 40 : 0);
    if (d < bs) {
      bs = d;
      best = P;
    }
  };
  for (const o of nav.openings) {
    if (o.panel.kind !== 'wall') continue;
    const s = o.rooms.map(q => R.includes(q));
    if (s[0] !== s[1]) try_({ kind: o.kind === 'window' ? 'window' : 'door', opening: o, point: o.center }, s[0] ? 1 : 0);
  }
  for (const s of G.world.layout.stairs || []) for (const up of [true, false]) try_({ kind: 'door', stair: s, up });
  return best;
}
const posts = (T, list, first, st) => {
  sectors(list, first);
  for (const q of list) {
    const d = T.d(q.o);
    d.p = q.p;
    d.w = q.w;
  }
  T.st = st;
};
const HOLDING = {
  tick(T, dt, up) {
    if (!T.set && up.every(o => T.d(o).at)) {
      T.set = true;
      log.push({ id: T.id, ok: true, why: '', t: G.time - T.t0, n: up.length });
      if (T.id === 'move' && T.t > 3) say(up[0], 'In position', 'check');
    }
  },
  run(T, B, o, dt) {
    const d = T.d(o),
      D = hyp(o.pos, d.p),
      in2 = inside(o);
    o.orders.u = 0.92;
    const at = go(B, d.p, in2 ? (D > 7 ? 3.6 : 2.8) : D > 5 ? 4.8 : 3.4, { danger: 0.5 });
    if (!at && (d.t = (d.t || 0) + dt) > 25 && !d.at) {
      // no way there: make do with where he is
      const q = snap(o.pos, 3);
      if (q) d.p = q;
      d.t = 0;
    }
    d.at ||= at;
    if (at) {
      set(o, 'hold', T.st);
      if (T.id === 'move') eyes(B, d.w);
      else lock(B, d.w);
      d.low ??= Math.random() < 0.4;
      B.wantC = d.low || G.player.crouch > 0.5 ? 1 : 0;
      const c = known(B, 6);
      if (c && !B.lockAim) {
        B.tryWall(c);
        o.wantLean = Math.sin(G.time * 1.3 + B.ex) > 0.5 ? 1 : 0;
      }
      if (o.ammo < (o.stats.mag || 30) * 0.7) B.reload();
    } else {
      set(o, 'move', 'Moving');
      if (in2) scan(B, d.p);
    }
  },
};
function watchPoint(T, ctx) {
  // something to cover, and the side to do it from
  if (ctx.kind === 'door' || ctx.kind === 'window' || ctx.hole || ctx.kind === 'wall') {
    const P = ctx.kind === 'wall' && !ctx.hole ? null : portal(ctx);
    const c = P ? P.c : ctx.point;
    return { w: new V(c.x, c.y + (ctx.kind === 'window' ? 1.6 : 1.3), c.z), base: c, P };
  }
  if (ctx.kind === 'hatch') return { w: new V(ctx.point.x, ctx.point.y + (ctx.above ? 0 : 0.1), ctx.point.z), base: ctx.point };
  if (ctx.kind === 'floor' || ctx.kind === 'enemy' || ctx.kind === 'plant')
    return { w: new V(ctx.point.x, ctx.point.y + 1.2, ctx.point.z), base: ctx.point };
  const y = G.player.yaw,
    p = G.player.pos;
  return { w: new V(p.x - Math.sin(y) * 9, p.y + 1.4, p.z - Math.cos(y) * 9), base: null };
}
const movable = () => G.ops.list.filter(o => o.brain && !o.civ && o.team === me()?.team && standing(o) && o.orders && !o.orders.done),
  tooClose = o => (o.isPlayer ? 'You are too close to that' : `Too close to ${o.name}`);
// would a grenade meant for this context land on somebody who cannot get out of the way?
export function unsafe(id, ctx, men, entry) {
  const k = kindFor(id, men),
    A = aimPoint(ctx, entry ? null : id);
  if (!A?.q) return 'Nowhere to throw it';
  const c = BLAST[k] && ownNear(A.q, BLAST[k], entry ? men : movable());
  if (c) return tooClose(c);
  return entry || has(men, k).some(o => throwSpot(o, A.q, A.P, k)) ? null : 'No line for the throw';
}
const THROW = {
  small: true,
  begin(T, x) {
    const k = kindFor(T.id, T.men),
      A = aimPoint(T.ctx, T.id);
    T.k = k;
    if (!A?.q) return 'Nowhere to throw it';
    T.q = A.q;
    let best = null,
      bs = 1e9;
    for (const o of has(T.men, k)) {
      const s = throwSpot(o, A.q, A.P, k, x.from);
      if (!s) continue;
      const d = hyp(s, o.pos) < 0.3 ? 0 : walk(o.pos, s);
      if (d < bs) {
        bs = d;
        best = [o, s];
      }
    }
    const c = BLAST[k] && ownNear(A.q, BLAST[k], movable());
    if (c) return tooClose(c);
    if (!best) return 'No line for the throw';
    T.men = [best[0]];
    T.d(best[0]).sp = best[1];
    // everyone else who could catch it backs off first
    if (BLAST[k])
      for (const o of movable())
        if (
          o !== best[0] &&
          ownNear(
            A.q,
            BLAST[k] + 0.8,
            G.ops.list.filter(z => z !== o),
          )
        )
          o.orders.shy = { T, q: A.q };
  },
  run(T, B, o, dt) {
    const d = T.d(o);
    o.orders.u = d.thrown ? 1.8 : 1.2;
    set(o, 'throw', 'Throwing');
    const r = toss(T, B, o, d, T.k, T.q, dt);
    if (r === 'set') {
      T.set = true;
      set(o, 'wait');
    } else if (r === 'done') T.end(true);
    else if (r === 'fail') T.end(false, 'No line for the throw', 'No line for the throw');
    else if (r === 'close') T.end(false, 'Too close to our own people', 'Ours are too close, holding it');
  },
};
export const kindFor = (id, men) => (id === 'frag' && men[0] && !att(men[0]) ? 'impact' : id);
const JOB = kind => ({
  begin(T) {
    const pl = M().plant,
      q = kind === 'plant' ? plantSpot(T.ctx, T.men) : pl.pos.clone();
    if (!q) return 'Only in the marked rooms';
    T.q = q;
    T.at = snap(q, 5) || q;
    const L = near(T.men, q);
    T.man = L[0];
    const rest = L.slice(1);
    if (rest.length) posts(T, around(T.at, rest, { min: 1.7, gap: 1.4, same: true }), null, 'Covering');
  },
  tick(T, dt, up) {
    if (!up.includes(T.man)) {
      T.man = near(up, T.q)[0];
      T.d(T.man).p = null;
    }
    if (kind === 'plant' ? M().plant.state !== 'none' : M().plant.state !== 'planted') return T.end(true);
    if (T.t > 60) T.end(false, 'Could not reach it', 'Cannot get to it');
  },
  run(T, B, o, dt) {
    const d = T.d(o);
    if (o !== T.man && d.p) return HOLDING.run(T, B, o, dt);
    o.orders.u = 1;
    if (hyp(o.pos, T.q) < 1.45 && Math.abs(o.pos.y - T.q.y) < 1.1 && (go(B, T.at, 3, {}) || hyp(o.pos, T.at) < 0.45)) {
      B.stop();
      B.watch = T.q;
      if (!T.go) {
        T.set = true;
        return set(o, 'wait');
      }
      o.orders.u = 1.05;
      o.job = kind;
      set(o, 'plant', kind === 'plant' ? 'Planting' : 'Disarming');
      const r = M().aiInteract(o, kind, dt);
      if (!d.said) {
        d.said = true;
        d.j = 0;
        say(o, kind === 'plant' ? 'Planting, cover me' : 'On the device, cover me', kind === 'plant' ? 'bomb' : 'defuse');
      }
      if (r.done) {
        const men = T.up.slice();
        T.end(true, '', kind === 'plant' ? 'Charge is set. Watching it' : 'Device is dead');
        // nobody walks off from a live charge: they guard it until told otherwise
        if (kind === 'plant') give('guard', men, { kind: 'floor', point: T.q.clone(), label: 'The charge', room: nav.room(T.q) }, {});
      }
      if (!r.done && !r.ok && (d.j += dt) > 2) T.end(false, 'Somebody else is on it');
      return;
    }
    o.job = null;
    set(o, 'move', 'Moving');
    go(B, T.at, inside(o) ? 3.1 : 4.8, { danger: 0.3 });
  },
});
// one man goes and cuts the hostage loose, the others keep the doors
const FREE = {
  begin(T) {
    const H = G.rescue.host;
    T.q = H.pos.clone();
    T.at = snap(T.q, 5) || T.q;
    const L = near(T.men, T.q);
    T.man = L[0];
    const rest = L.slice(1);
    if (rest.length) posts(T, around(T.at, rest, { min: 1.7, gap: 1.4, same: true }), null, 'Covering');
  },
  tick(T, dt, up) {
    if (!up.includes(T.man)) {
      T.man = near(up, T.q)[0];
      T.d(T.man).p = null;
    }
    if (G.rescue.stage !== 'in') return T.end(true, '', 'Hostage is loose. Coming to you');
    if (T.t > 60) T.end(false, 'Could not get there', 'Cannot get to them');
  },
  run(T, B, o, dt) {
    const d = T.d(o);
    if (o !== T.man && d.p) return HOLDING.run(T, B, o, dt);
    o.orders.u = 1;
    if (hyp(o.pos, T.q) < 1.4 && Math.abs(o.pos.y - T.q.y) < 1.1) {
      B.stop();
      B.watch = (d.w ||= T.q.clone().setY(T.q.y + 0.8));
      B.wantC = 1;
      if (!T.go) {
        T.set = true;
        return set(o, 'wait');
      }
      set(o, 'plant', 'Freeing the hostage');
      if ((d.j = (d.j || 0) + dt) > 3) G.rescue.free(o);
      return;
    }
    d.j = 0;
    set(o, 'move', 'Moving');
    go(B, T.at, inside(o) ? 3.1 : 4.8, { danger: 0.3 });
  },
};
export function plantSpot(ctx, men) {
  const s = M().site,
    from = ctx.kind === 'plant' || ctx.kind === 'floor' ? ctx.point : men[0].pos;
  if (!s) return null;
  return s.plant.map(q => new V(...q)).sort((x, y) => hyp(x, from) + Math.abs(x.y - from.y) * 4 - hyp(y, from) - Math.abs(y.y - from.y) * 4)[0];
}
export const steelable = p =>
  !!p &&
  p.type !== 'concrete' &&
  p.type !== 'roof' &&
  !(p.def.openings || []).length &&
  p.w >= 0.75 &&
  p.h >= 2 &&
  p.def.matA !== 'garage_door' &&
  !G.world.isReinforced(p.id);
const WORK = {
  small: true,
  begin(T) {
    const c = T.ctx;
    if (T.id === 'trap') {
      const P = c.kind === 'door' || c.kind === 'window' || c.hole ? portal(c) : null,
        door = P?.o && P.kind === 'door' && P.o.w <= 2 && !boarded(P),
        k = door && has(T.men, 'mine').length ? 'mine' : 'wire';
      if (!has(T.men, k).length) return door ? 'No traps left' : 'No wire left';
      T.k = k;
      T.P = P;
      T.q = k === 'mine' ? P.c.clone() : P ? P.a.clone() : snap(c.point, 3);
      if (!T.q) return 'No room for it';
      T.men = [near(has(T.men, k), T.q)[0]];
      T.at = P ? P.a : snap(a.copy(T.q).addScaledVector(b.copy(T.men[0].pos).sub(T.q).setY(0).setLength(0.9), 1), 2) || T.q;
      T.dur = 1.1;
      return;
    }
    if (c.opening) {
      const P = portal(c);
      if (!P) return 'Cannot get at it';
      T.k = 'barricade';
      T.P = P;
      T.q = P.c;
      T.at = P.a;
      T.dur = 1.6;
    } else {
      const s = (G.player.pos.x - c.point.x) * c.wall.n[0] + (G.player.pos.z - c.point.z) * c.wall.n[2] >= 0 ? 1 : -1;
      T.k = 'reinforce';
      T.q = c.point.clone();
      T.at = null;
      const u = (c.point.x - c.wall.O[0]) * c.wall.u[0] + (c.point.z - c.wall.O[2]) * c.wall.u[2];
      for (const k of [0, 0.5, -0.5, 1, -1, 1.5, -1.5])
        for (const d of [0.7, 1]) {
          const v = clamp(u + k, 0.3, c.wall.w - 0.3);
          T.at ||= snap(
            new V(c.wall.O[0] + c.wall.u[0] * v + c.wall.n[0] * s * d, c.wall.O[1], c.wall.O[2] + c.wall.u[2] * v + c.wall.n[2] * s * d),
            1,
          );
        }
      if (!T.at) return 'Cannot get at it';
      T.dur = 2.8;
    }
    T.men = [near(T.men, T.at)[0]];
  },
  run(T, B, o, dt) {
    const d = T.d(o),
      w = T.ctx.wall;
    o.orders.u = 1;
    set(o, 'move', T.k === 'mine' || T.k === 'wire' ? 'Setting a trap' : T.k === 'reinforce' ? 'Reinforcing' : 'Boarding up');
    const at = go(B, T.at, M().phase === 'prep' ? 4.8 : 3.8, { near: 0.35 });
    if (!at && !d.on) {
      if (T.t > 25) T.end(false, 'Could not reach it', 'Cannot get to it');
      return;
    }
    if (!T.go) {
      T.set = true;
      return set(o, 'wait');
    }
    d.on = true;
    B.stop();
    B.watch = d.w ||= T.q.clone().setY(o.pos.y + (T.k === 'mine' || T.k === 'wire' ? 0.3 : 1.3));
    d.j = (d.j || 0) + dt;
    o.orders.u = 1.3;
    if (T.k === 'mine' || T.k === 'wire') {
      B.wantC = 1;
      if (!d.put) {
        const p = T.P?.o?.panel,
          u = T.P?.o ? T.P.o.x + 0.06 : 0;
        d.put = use(
          o,
          T.k,
          T.k === 'mine'
            ? { point: new V(p.O[0] + p.u[0] * u, p.O[1] + 0.32, p.O[2] + p.u[2] * u), normal: new V(...p.u) }
            : { point: T.q.clone(), normal: UP.clone() },
        );
        if (!d.put) return T.end(false, 'Nothing left', 'Nothing left to set');
      }
      o.job = 'hammer';
      if (d.j > T.dur) {
        o.job = null;
        T.end(true, '', T.k === 'mine' ? 'Trap is set' : 'Wire is down');
      }
      return;
    }
    o.job = d.j > 0.2 ? 'hammer' : null;
    if (d.j < T.dur) return;
    o.job = null;
    if (T.k === 'reinforce') {
      if (!M().aiReinforce(o, w.id)) return T.end(false, 'It will not take steel', 'It will not take steel');
      nav.setReinforced(w.id);
      G.audio.play?.('reinforce', { pos: T.q });
      T.end(true, '', 'Steel is up');
    } else {
      if (!G.world.barricade(T.P.o.id, o.pos)) return T.end(false, 'Cannot board that up', 'Cannot board that up');
      nav.touchOpening(T.P.o);
      T.end(true, '', 'Boarded up');
    }
  },
};
// how far the first man keeps from the edge: a wall will be blown, so more there
export const clearOf = P => (!P.o && !open(P) ? Math.max(0.45, 1.9 - P.w / 2) : P.kind === 'hatch' ? 1.3 : 0.42);
export const DEF = {
  stack: {
    stay: true,
    begin(T) {
      const P = (T.P = portal(T.ctx));
      if (!P) return 'No room to stack there';
      if (!share(T, T.men, P, clearOf(P))) return 'No room to stack there';
    },
    tick(T, dt, up) {
      if (!T.set && up.every(o => T.d(o).at)) {
        T.set = true;
        log.push({ id: 'stack', ok: true, why: '', t: G.time - T.t0, n: up.length });
        const S = new Set(up.map(o => T.d(o).side));
        say(
          up[0],
          T.P.kind === 'hatch' ? 'Set on the hatch' : S.size > 1 ? 'Stacked left and right' : S.has(1) ? 'Stacked right' : 'Stacked left',
          'check',
        );
        G.emit('squadReady', { ops: up.slice() });
        T.told = true;
      } else if (T.wait && T.go && T.set) T.end(true);
      else if (!T.set && T.t > 40) {
        for (const o of up) T.d(o).at = true;
      }
    },
    run(T, B, o, dt) {
      o.orders.u = 0.92;
      const at = stand(T, B, o, dt);
      T.d(o).at ||= at;
      if (at) T.wait && !T.go ? set(o, 'wait') : set(o, 'stack', stackLabel(T, o));
      else set(o, 'move', 'Stacking up');
    },
  },
  breach: ENTRY,
  clear: {
    begin(T, x) {
      const c = T.ctx,
        way = c.kind === 'door' || c.kind === 'window' || c.hole ? portal(c) : null,
        r = way ? way.rb : c.room;
      if (!r || outside(r)) return 'Nothing to clear out here';
      T.room = r;
      const R = parts(r).map(q => q.id),
        inn = T.men.filter(o => R.includes(nav.room(o.pos)?.id));
      if (inn.length * 2 >= T.men.length && !way) {
        sweepPlan(T, T.men, r);
        T.ph = 4;
        return;
      }
      T.P = way || wayInto(r, near(T.men, G.player.pos)[0].pos);
      if (!T.P) return 'No way in there';
      return ENTRY.begin(T, { ...x, flow: true });
    },
    tick: (T, dt, up) => ENTRY.tick(T, dt, up),
    run: (T, B, o, dt) => ENTRY.run(T, B, o, dt),
  },
  hold: {
    ...HOLDING,
    stay: true,
    begin(T) {
      const c = T.ctx,
        W = watchPoint(T, c),
        far = c.kind !== 'none' && !c.far && c.kind !== 'mate';
      if (W.P || (c.kind === 'hatch' && !c.above)) {
        // cover the opening from our side of it, off to the side rather than straight in front
        const P = W.P,
          from = P ? P.a : portal(c)?.a || G.player.pos,
          L = around(P ? snap(a.copy(P.a).addScaledVector(P.n, 2.2), 4) || from : from, T.men, {
            min: 0.4,
            step: 0.9,
            gap: 1.25,
            same: true,
            see: W.base,
            score: q => (P ? (hyp(q, P.c) < 1.7 ? 3 : 0) + Math.max(0, 1.1 - Math.abs((q.x - P.c.x) * P.r.x + (q.z - P.c.z) * P.r.z)) * 0.9 : 0),
          });
        posts(T, L, W.w, 'Holding');
        for (const q of L.slice(0, 2)) T.d(q.o).w = W.w;
        return;
      }
      const spot = far && (c.kind === 'floor' || c.kind === 'plant') ? c.point : null;
      if (spot) return void posts(T, around(spot, T.men), null, 'Holding');
      // right where they are
      const L = [];
      for (const o of T.men) {
        let p = snap(o.pos, 3) || o.pos.clone();
        if (nav.doorNear(p, 0.8) || L.some(q => hyp(q.p, p) < 0.9)) p = around(p, [o], { score: q => (L.some(z => hyp(z.p, q) < 1.1) ? 6 : 0) })[0].p;
        L.push({ o, p });
      }
      posts(T, L, W.w, 'Holding');
    },
  },
  // round the planted charge: everyone can see it, and between them the ways in
  guard: {
    ...HOLDING,
    stay: true,
    begin(T) {
      const q = T.ctx.point;
      posts(
        T,
        around(snap(q, 5) || q, T.men, {
          min: 1.8,
          step: 0.8,
          gap: 1.6,
          see: q,
          hs: 0.5,
          score: p => Math.max(0, 3 - hyp(p, q)) * 0.6 + (form.inLane(p, 0.6, 3) ? 1 : 0),
        }),
        null,
        'Guarding the charge',
      );
    },
    tick(T, dt, up) {
      if (M().plant.state !== 'planted') return T.end(true);
      T.set = true;
    },
  },
  cover: {
    ...HOLDING,
    stay: true,
    begin(T) {
      const c = T.ctx;
      if (c.kind === 'mate' || (c.kind === 'none' && !c.far)) {
        T.me = true; // cover me: the ring that follow keeps when he stands still
        return;
      }
      const W = watchPoint(T, c),
        L = [];
      for (const o of near(T.men, G.player.pos)) {
        const p = snap(o.pos, 3) || o.pos.clone(),
          free = q => L.every(z => hyp(z.p, q) > 1) && !nav.doorNear(q, 0.7);
        if (free(p) && !form.inLane(p, 0.6, 6) && (!W.base || (sees(p, W.base, 1.5, 1.2) && hyp(p, W.base) > 1.8))) L.push({ o, p });
        else
          L.push(
            around(snap(G.player.pos, 3) || p, [o], {
              min: 0.9,
              step: 0.8,
              see: W.base,
              score: q => (L.some(z => hyp(z.p, q) < 1.1) ? 6 : 0) + (W.base && hyp(q, W.base) < 1.8 ? 4 : 0),
            })[0],
          );
      }
      for (const q of L) {
        const d = T.d(q.o);
        d.p = q.p;
        d.w = W.w;
      }
      T.st = 'Covering';
    },
    tick(T, dt, up) {
      if (!T.me) return HOLDING.tick(T, dt, up);
      if (!T.set) {
        T.set = true;
        log.push({ id: 'cover', ok: true, why: '', t: 0, n: up.length });
      }
    },
    run(T, B, o, dt) {
      if (!T.me) return HOLDING.run(T, B, o, dt);
      follow(B, dt);
      set(o, 'follow', 'Covering you');
    },
  },
  move: {
    ...HOLDING,
    stay: true,
    begin(T) {
      const c = T.ctx,
        P = c.kind === 'door' || c.kind === 'window' || c.hole ? portal(c) : null,
        p = P ? P.a : snap(c.point, 5);
      if (!p) return 'Cannot get there';
      const L = around(p, T.men, { min: 0 });
      if (walk(near(T.men, p)[0].pos, L[0].p) === Infinity) return 'No way there';
      posts(T, L, null, 'Holding');
    },
  },
  frag: THROW,
  smoke: THROW,
  flash: THROW,
  plant: JOB('plant'),
  disarm: JOB('defuse'),
  free: FREE,
  revive: {
    small: true,
    begin(T) {
      const L = G.ops.list.filter(o => o.downed && o.team === me().team && o !== me()),
        n = T.ctx.op?.downed ? T.ctx.op : near(L, T.ctx.point)[0];
      if (!n) return 'Nobody is down';
      T.who = n;
      T.men = near(
        T.men.filter(o => o !== n),
        n.pos,
      ).slice(0, 1);
      if (!T.men.length) return 'Nobody free to help him';
    },
    tick(T) {
      if (!T.who.alive) return T.end(false, 'Too late', 'We lost him');
      if (!T.who.downed) return T.end(true, '', T.who.name + ' is back up');
      if (T.t > 40) T.end(false, 'Could not reach him', 'Cannot get to him');
    },
    run(T, B, o) {
      set(o, 'move', 'Helping ' + T.who.name);
      B.stop();
      B.rethink = 0;
    },
  },
  fortify: WORK,
  trap: WORK,
};
// ---------------------------------------------------------------- the standing orders: follow, or a post in defence
let postKey = '',
  postT = -99;
const post = new Map();
function planPosts() {
  const men = G.ops.list.filter(o => o.orders?.id === 'post' && standing(o)),
    p = G.player.pos,
    S = M().site,
    k = men.map(o => o.id).join() + (nav.room(p)?.id || 'yard'),
    far = men.some(o => post.has(o) && hyp(post.get(o).p, p) > 12);
  if (!men.length || (k === postKey && !far) || (G.time - postT < 7 && men.every(o => post.has(o)))) return;
  postKey = k;
  postT = G.time;
  const W = nav.openings.filter(o => o.panel.kind === 'wall' && S.rooms.includes(o.rooms[0]) !== S.rooms.includes(o.rooms[1])),
    val = o => hyp(o.center, p) * 0.35 + (o.barricaded ? 3 : 0) + (o.outside ? 1 : 0) + (o.kind === 'window' ? 1 : 0);
  W.sort((x, y) => val(x) - val(y));
  const taken = [p];
  men.forEach((o, i) => {
    let q = null,
      w = null;
    for (let j = 0; j < 4 && !q && W.length; j++) {
      w = W[(i + j) % W.length];
      q = nav.hold(
        w.rooms.find(r => S.rooms.includes(r)),
        w.center,
        { min: 2.2, max: 8, taken },
      );
    }
    q ||= snap(o.pos, 3) || o.pos.clone();
    taken.push(q);
    const c = (w || W[0])?.center;
    post.set(o, { p: q, w: c ? new V(c.x, w.panel.O[1] + 1.35, c.z) : null });
  });
}
function follow(B, dt) {
  const o = B.op,
    s = form.slotOf(o),
    P = G.player,
    I = form.info(),
    D = hyp(o.pos, s.p) + Math.abs(o.pos.y - s.p.y) * 2,
    gap = hyp(o.pos, P.pos) + Math.abs(o.pos.y - P.pos.y) * 2,
    moving = I.mode === 'move',
    low2 = P.crouch > 0.5;
  o.orders.u = gap > 10 ? 1.16 : 0.86;
  const run = gap > 7.5 || (moving && I.speed > 4.4 && D > 1.2),
    sp = run ? 5.3 : clamp((moving ? I.speed * 0.95 : 1.3) + (D - 0.4) * 1.3, 1.1, low2 && gap < 6 ? 2.4 : 4),
    at = go(B, s.p, sp, { near: moving ? 0.3 : 0.22, loose: moving ? 0.09 : 0.03, danger: 0.25, vault: 0.7, drop: 9 });
  B.wantC = low2 && gap < 8 ? 1 : 0;
  set(o, 'follow', gap > 9 ? 'Catching up' : LABEL.follow);
  if (run && B.speed > 4.2 && !at) return;
  // a doorway passed close by gets a look
  if ((B.fdT = (B.fdT || 0) - dt) < 0) {
    B.fdT = 0.35;
    B.fd = null;
    if (moving)
      for (const q of nav.openings) {
        if (q.panel.kind !== 'wall' || q.kind === 'window' || q.barricaded || Math.abs(q.center.y - o.pos.y) > 1) continue;
        const L = hyp(q.center, o.pos);
        if (L > 2.4 || L < 0.5) continue;
        a.copy(q.center).sub(o.pos).setY(0).normalize();
        if (Math.abs(a.x * o.vel.x + a.z * o.vel.z) > 0.75 * Math.hypot(o.vel.x, o.vel.z)) continue;
        B.fd = (B.fdP ||= new V()).set(q.center.x, o.pos.y + 1.4, q.center.z);
        B.fdT = 0.7;
        break;
      }
  }
  const w = B.fd || (s.hasLook ? s.look : null);
  if (w) eyes(B, w);
  if (!moving) shootThrough(B);
  if (!moving && o.ammo < (o.stats.mag || 30) * 0.7) B.reload();
  if (!moving && !low2) B.wantC = (o.index || 0) % 2 && I.still > 2 && inside(o) ? 1 : 0;
}
// a frag is about to land near him: back, and out of its sight
function shyAway(B, o, s) {
  o.orders.u = 1.5;
  if (!s.p) {
    let bs = -1e9;
    for (let i = 0; i < 24; i++) {
      const R = 0.8 + (i % 4) * 1.3,
        c = nav.cell(a.set(o.pos.x + Math.cos(i * 0.83) * R, o.pos.y, o.pos.z + Math.sin(i * 0.83) * R), 1, true);
      if (c < 0) continue;
      const p = nav.pos(c),
        D = hyp(p, s.q),
        v = Math.min(6, D) + (D > 5.8 || !sees(s.q, p, 0.35, 1.1) ? 6 : 0) - hyp(p, o.pos) * 0.45 - (nav.straight(o.pos, p) ? 0 : 2);
      if (v > bs) {
        bs = v;
        s.p = p;
      }
    }
    s.p ||= o.pos.clone();
  }
  set(o, 'back', 'Backing off');
  if (go(B, s.p, 4.4)) {
    B.wantC = 1;
    B.watch = null;
  }
}
// ---------------------------------------------------------------- what ai.js calls
export function goal(B, add) {
  const o = B.op,
    od = o.orders,
    m = M();
  B.lockAim = false;
  if (!od || od.done || m.phase === 'end') return false;
  if (od.id === 'post' && (m.phase === 'prep' || m.plant.state === 'planted' || m.busyPlanting?.() || !lead())) return false;
  if (od.id === 'follow' && !me()?.alive) return false;
  if (od.id === 'revive' && od.T) {
    add('revive', 1.25, od.T.who, 'rv' + od.T.who.id);
    return true;
  }
  add('order', od.u ?? 0.9, null);
  return true;
}
export function run(B, dt) {
  const o = B.op,
    od = o.orders,
    s = B.goal.s;
  // B.careful stays off: it makes a man creep behind whoever stands in front of him, the player included
  if (!od || od.done) {
    B.rethink = 0;
    return;
  }
  B.lockAim = false;
  o.ready = 1;
  if (!s.on) {
    // back from a fight, or a new order
    s.on = 1;
    B.hasDest = false;
    B.arrived = false;
  }
  // men at work in the house keep the weapon up and expect somebody
  if (M().phase === 'action' && inside(o)) B.alert = Math.max(B.alert, 0.8);
  if (od.shy) {
    if (od.shy.T.over) od.shy = null;
    else return shyAway(B, o, od.shy);
  }
  if (od.T) return od.T.def.run(od.T, B, o, dt);
  if (od.id === 'follow') return follow(B, dt);
  // on post
  planPosts();
  const q = post.get(o);
  od.u = 0.86;
  if (!q) return B.stop();
  if (go(B, q.p, 3, { danger: 0.4 })) {
    set(o, 'post');
    if (q.w) eyes(B, q.w);
    const c = known(B, 6);
    if (c && c.pos.distanceTo(o.pos) < 12) {
      B.tryWall(c);
      B.tryNade(c);
    }
    B.wantC = (o.index || 0) % 2;
    if (o.ammo < (o.stats.mag || 30) * 0.7) B.reload();
  } else {
    set(o, 'move', 'Taking post');
  }
}
export function tick(dt) {
  for (const T of live.slice()) T.tick(dt);
  const p = me();
  if (p && lead())
    form.update(
      dt,
      G.ops.list.filter(o => standing(o) && (o.orders?.id === 'follow' || o.orders?.T?.me)),
    );
}
export function reset() {
  live.length = log.length = 0;
  post.clear();
  postKey = '';
  postT = -99;
  form.reset();
  resetExposure();
}
void WALK;
