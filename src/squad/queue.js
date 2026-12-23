// A drawn plan, carried out by the same orders the wheel gives: op.plan holds the steps, one of them at a time becomes his order.
import { G, standing } from '../core/ctx.js';
import { nav } from '../ops/nav.js';
import { V, hyp, WALK, pathLen, outside, snap } from './geo.js';
import { give, base, say, set, define, hooks, live, isSmall } from './orders.js';
const LATE = 38;
const busy = o => !!o.plan && !o.plan.off && !o.plan.done;
export const planned = () => G.ops.list.filter(o => o.team === G.match.side && !o.isPlayer && busy(o));
// steps: [{ id, sub, ctx, wait, x }] from src/plan. They start with the assault; defenders start at once.
export function load(o, steps) {
  o.plan = { steps, i: -1, off: false, done: false, log: [] };
  if (G.match.phase === 'action' || G.match.side === 'defend') next(o);
}
function next(o) {
  const pl = o.plan;
  if (pl.i >= 0 && !pl.redo) note(o);
  if (!pl.redo) pl.i++;
  pl.redo = false;
  begin(o);
}
const note = (o, why) => {
  const pl = o.plan,
    s = pl.steps[pl.i];
  if (s) pl.log.push({ id: s.id, ok: !why && pl.ok !== false, why: why || pl.why || '' });
  pl.ok = pl.why = undefined;
};
function begin(o) {
  const pl = o.plan;
  for (let guard = 0; guard < 40; guard++) {
    const s = pl.steps[pl.i];
    if (!s || s.id === 'follow' || s.id === 'post') {
      if (s) note(o);
      pl.done = true;
      if (s) return base(o);
      const y = o.aimY;
      give(
        'spot',
        [o],
        { kind: 'floor', point: o.pos.clone() },
        { p: o.pos.clone(), w: new V(o.pos.x - Math.sin(y) * 6, o.pos.y + 1.35, o.pos.z - Math.cos(y) * 6), stay: true },
      );
      return;
    }
    const why = give(s.id, [o], s.ctx, { sub: s.sub, wait: !!s.wait, ...s.x });
    if (!why) {
      if (s.x?.stay) {
        note(o);
        pl.done = true;
      }
      return;
    }
    say(o, why, 'back');
    note(o, why);
    pl.i++;
  }
}
// the order he had is over: on with the plan
hooks.next = (o, T) => {
  const pl = o.plan;
  if (!busy(o)) return false;
  if (T && !pl.redo) {
    pl.ok = T.ok;
    pl.why = T.why;
  }
  next(o);
  return true;
};
// The wheel spoke. A small job (a grenade, a trap, helping someone up) comes in between, anything else puts the plan aside.
export function interrupt(id, L, before) {
  for (const o of L) {
    if (!o.plan || o.orders === before.get(o)) continue;
    if (o.plan.done) {
      if (!isSmall(id)) o.plan.over = true;
    } else if (isSmall(id)) o.plan.redo = true;
    else o.plan.off = true;
  }
}
export const aside = L => L.filter(o => standing(o) && o.plan?.off && !o.plan.over);
export function back(L) {
  for (const o of aside(L)) {
    o.plan.off = false;
    o.plan.redo = false;
    begin(o);
  }
}
export function drop() {
  for (const o of G.ops.list) if (o.plan) o.plan.off = o.plan.over = true;
}
export function tick() {
  const M = G.match;
  if (M.phase !== 'action' || M.plant.state === 'planted') return;
  // no time left to wait for a call that may never come
  if (M.time < LATE) for (const T of live) if (T.wait && T.men.some(busy)) T.go = true;
}
export function init() {
  G.on('phase', e => {
    if (e.phase === 'action' && G.match.side === 'attack') for (const o of planned()) if (o.plan.i < 0) next(o);
  });
  G.on('planted', () => {
    const L = planned();
    drop();
    for (const o of L) {
      if (G.match.side === 'defend') base(o);
      else if (o.orders?.T?.id !== 'plant' && standing(o)) {
        const q = G.match.plant.pos.clone();
        if (hyp(o.pos, q) < 14 && give('guard', [o], { kind: 'floor', point: q, room: nav.room(q) }, {})) base(o);
        else if (hyp(o.pos, q) >= 14) base(o);
      }
    }
  });
}
// ---------------------------------------------------------------- orders only a plan uses
// stand here and look there: until the Go, for a moment, or for good
define('spot', {
  begin(T, x) {
    T.p = snap(x.p, 3) || x.p.clone();
    T.w = x.w;
    T.for = x.for;
    T.stays = !!x.stay;
  },
  get stay() {
    return true;
  },
  tick(T, dt, up) {
    if (!T.at) return void (T.t > 25 && ((T.at = true), (T.t = 0)));
    if (T.wait && !T.go) return void (T.set = true);
    if (T.stays) return;
    if (T.wait || (T.held = (T.held || 0) + dt) > (T.for || 0)) T.end(true);
    void up;
  },
  run(T, B, o, dt) {
    o.orders.u = 0.92;
    if (!this.go(B, T.p, 3)) return set(o, 'move', 'Moving');
    T.at = true;
    if (T.w) this.lock(B, T.w);
    B.wantC = (o.index || 0) % 2;
    set(o, T.set && !T.go ? 'wait' : 'hold');
    if (o.ammo < (o.stats.mag || 30) * 0.7) B.reload();
    void dt;
  },
});
// along the drawn line, node by node. The brain's own follow() climbs, drops and knocks boards out on the way
define('route', {
  begin(T, x) {
    T.nodes = x.nodes;
    T.i = 0;
    T.stall = 0;
    T.best = 1e9;
    T.fails = 0;
    if (!T.nodes?.length) return 'No line to walk';
  },
  tick(T) {
    if (T.lost) T.end(false, 'No way through', 'No way through, moving on');
    else if (T.there) T.end(true);
  },
  run(T, B, o, dt) {
    o.orders.u = 0.92;
    set(o, 'move', 'On the route');
    if (!T.there && !T.lost) advance(T, B, o, dt);
    else B.stop();
  },
});
const rejoin = T => {
  T.mode = 'rejoin';
  T.track = null;
  T.stall = 0;
  T.best = 1e9;
};
function advance(T, B, o, dt) {
  const N = T.nodes,
    e = N.length - 1,
    at = (n, r) => hyp(o.pos, n) < r && Math.abs(o.pos.y - n.y) < 0.9;
  if (at(N[e], 0.4)) {
    B.stop();
    return (T.there = true);
  }
  if (T.mode === 'track') {
    if (B.path === T.track && B.path) T.i = Math.min(e, Math.max(T.i, T.base + B.pi));
    else if (B.arrived && !B.path && at(N[e], 0.7)) return (T.there = true);
    else if (B.arrived || B.req || !B.path) rejoin(T);
  }
  if (T.mode !== 'track') {
    const n = N[T.i];
    if ((nav.straight(o.pos, n) && n.kind !== 'vault') || at(n, 0.45)) {
      if (B.req) nav.cancel(B.req);
      B.req = null;
      const p = o.pos.clone();
      p.kind = 'walk';
      T.track = [p, ...N.slice(T.i)];
      T.base = T.i - 1;
      T.mode = 'track';
      B.path = T.track;
      B.pi = 1;
      B.hasDest = true;
      B.arrived = false;
      B.pathV = nav.version;
      B.dest.copy(N[e]);
    } else {
      // a window can only be climbed from the node before it
      if (n.kind === 'vault' && T.i > 0) T.i--;
      B.move(N[T.i], 3.4, { danger: 0.15, loose: 0.04 });
    }
  }
  const out = outside(nav.room(o.pos)),
    left = hyp(o.pos, N[e]) + Math.abs(o.pos.y - N[e].y);
  B.speed = G.match.phase === 'prep' ? 5.1 : out ? (left > 5 ? 5.1 : 3.4) : 2.9;
  B.watch = null;
  // no headway for a while: skip a node, then go round, then give up
  const d = hyp(o.pos, N[T.i]) + Math.abs(o.pos.y - N[T.i].y) - T.i * 50;
  if (d < T.best - 0.12) {
    T.best = d;
    T.stall = 0;
  } else if (!B.target && (T.stall += dt) > 5) {
    if (++T.fails > 4) return (T.lost = true);
    if (T.i < e && T.fails < 3) T.i++;
    else {
      const p = nav.path(o.pos, N[e], WALK);
      if (!p || pathLen(p) > 90) return (T.lost = true);
      T.nodes = p;
      T.i = 0;
    }
    rejoin(T);
    B.hasDest = false;
  }
}
