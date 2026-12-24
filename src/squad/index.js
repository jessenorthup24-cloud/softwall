// Squad command: who follows, who holds, who breaches. G.squad.issue() is the one way in, for the wheel, the keys and scripts alike.
import { G, standing } from '../core/ctx.js';
import { nav } from '../ops/nav.js';
import { team } from '../ops/ai.js';
import { V, hyp, outside, snap, roomName, open, boarded, steel, stackSpots } from './geo.js';
import * as orders from './orders.js';
import * as queue from './queue.js';
import { context, forget } from './context.js';
import { inLane } from './follow.js';
export const MARKERS = [
  { ink: '#1b62c4', lit: '#6fb2ff' },
  { ink: '#15803f', lit: '#6fe08f' },
  { ink: '#8432bd', lit: '#cf9bff' },
  { ink: '#c4215f', lit: '#ff8fb6' },
];
const a = new V(),
  me = () => G.player.op,
  mates = () => G.ops.list.filter(o => o.team === G.match.side && !o.isPlayer && !o.civ),
  up = o => standing(o) && !(o.riseT > G.time),
  has = (L, k) => L.some(o => o.gear?.[k] > 0),
  num = (L, k) => L.reduce((n, o) => n + (o.gear?.[k] || 0), 0);
function members(id) {
  const L = mates();
  if (id === 'red') return L.slice(0, 2);
  if (id === 'blue') return L.slice(2, 4);
  return id === 'all' || id == null ? L : L.filter(o => o.id === id);
}
const groupName = id => (id === 'red' ? 'Red' : id === 'blue' ? 'Blue' : id === 'all' ? 'Everyone' : mates().find(o => o.id === id)?.name || '');
// ---------------------------------------------------------------- what can be asked for, and why not
const isWay = c => c.kind === 'door' || c.kind === 'window' || c.kind === 'hatch' || c.kind === 'wall';
const WHY = {
  // null: fine
  phase(id) {
    const M = G.match;
    if (M.phase === 'action') return null;
    if (M.phase === 'prep')
      return M.side === 'defend' ? (id === 'breach' || id === 'plant' || id === 'disarm' ? 'Wait for the clock' : null) : 'Wait for the clock';
    return 'The round is over';
  },
  way(c) {
    if (!isWay(c)) return 'Look at a door, window or wall';
    if (c.solid) return 'Solid concrete';
    if (c.kind === 'hatch' && c.above) return 'Only from the floor above';
    return orders.portal(c) ? null : c.kind === 'wall' ? 'Too cluttered on one side' : 'No room to stand there';
  },
  stack(L, c) {
    const w = WHY.way(c),
      P = w ? null : orders.portal(c);
    return w || (P.fits ??= stackSpots(P, orders.clearOf(P)).flat().length > 0) ? w : 'No room to stack there';
  },
  breach(L, c, sub) {
    const w = WHY.way(c);
    if (w) return w;
    const P = orders.portal(c),
      ch = num(L, 'breach'),
      hm = has(L, 'hammer');
    if (sub === 'frag' || sub === 'flash' || sub === 'smoke') {
      const k = sub === 'frag' ? orders.kindFor('frag', L) : sub;
      if (!has(L, k)) return NONE[k];
      const u = orders.unsafe(sub, c, L, true);
      if (u) return u;
      sub = null;
    }
    if (open(P)) return sub === 'charge' || sub === 'hammer' || sub === 'kick' ? 'It is open already' : null;
    if (sub === 'kick') return boarded(P) ? null : 'Only boards kick in';
    if (steel(P)) return sub === 'hammer' ? 'Steel laughs at a hammer' : ch > 1 ? null : 'Steel takes two charges';
    if (sub === 'charge' || P.kind === 'hatch') return ch ? null : NONE.breach;
    if (sub === 'hammer') return hm ? (orders.thick(P) ? 'Too thick for a hammer' : null) : 'No hammer';
    return boarded(P) || ch || (hm && !orders.thick(P)) ? null : hm ? NONE.breach : 'No charge and no hammer';
  },
  clear(L, c) {
    const P = c.kind === 'door' || c.kind === 'window' || c.hole ? orders.portal(c) : null,
      r = P ? P.rb : c.room;
    if (P && !open(P) && WHY.breach(L, c)) return WHY.breach(L, c);
    return r && !outside(r) ? null : 'Nothing to clear out here';
  },
  nade(L, c, id) {
    const k = orders.kindFor(id, L);
    if (!has(L, k)) return NONE[k] || 'None left';
    if (c.kind === 'hatch') return 'Not through a hatch';
    if ((c.kind === 'door' || c.kind === 'window') && c.boarded) return 'It is boarded up';
    if (c.kind === 'none') return 'Look at where it should go';
    if (c.kind === 'mate') return 'Not at our own people';
    const D = c.point.distanceTo(G.player.pos);
    return D > 24 ? 'Too far' : orders.unsafe(id, c, L);
  },
  fortify(L, c) {
    if (G.match.side !== 'defend') return 'Defenders only';
    if (c.opening && c.kind !== 'hatch') {
      if (c.boarded) return 'Boarded up already';
      return G.world.opens?.get(c.opening.id)?.barr ? null : 'Too wide for boards';
    }
    if (c.kind === 'wall') {
      if (c.steel) return 'Steel already';
      if (c.hole || !orders.steelable(c.wall)) return 'This wall takes no steel';
      return G.match.reinforceLeft.defend > 0 ? null : 'No steel left';
    }
    return 'Look at a wall, door or window';
  },
  trap(L, c) {
    if (G.match.side !== 'defend') return 'Defenders only';
    if (!has(L, 'mine') && !has(L, 'wire')) return 'No traps left';
    if (c.stair) return 'Not on the stairs';
    if (c.kind === 'door') return c.boarded ? 'It is boarded up' : has(L, 'mine') || has(L, 'wire') ? null : 'No traps left';
    if (c.kind === 'floor') return has(L, 'wire') ? null : 'Mines need a doorway';
    return 'Look at a doorway or the floor';
  },
  move(L, c) {
    if (c.kind === 'floor' || c.kind === 'plant' || c.kind === 'door' || c.kind === 'window' || c.hole) return null;
    return c.kind === 'mate' || c.kind === 'enemy' ? null : 'Look at a spot on the floor';
  },
  plant() {
    const M = G.match;
    if (M.side !== 'attack') return 'Attackers only';
    if (G.rescue?.on) return 'No charge on this job';
    return M.plant.state === 'none' ? (M.busyPlanting() ? 'Being planted now' : null) : 'Planted already';
  },
  disarm() {
    const M = G.match;
    return M.side !== 'defend' ? 'Defenders only' : M.plant.state === 'planted' ? null : 'Nothing to disarm';
  },
  free() {
    const Z = G.rescue;
    return !Z?.on ? 'Nobody to free' : Z.stage !== 'in' ? 'Free already' : !Z.seen ? 'Find them first' : null;
  },
  stay: () => (G.rescue?.stage === 'out' ? null : 'Not with us yet'),
  come: () => (G.rescue?.stage === 'out' ? null : 'Not with us yet'),
  revive(L) {
    const n = G.ops.list.filter(o => o.downed && o.team === G.match.side && !o.isPlayer);
    return !n.length ? 'Nobody is down' : null;
  },
};
const NONE = { breach: 'No charge left', frag: 'No frag left', smoke: 'No smoke left', flash: 'No flashbang left', impact: 'No grenade left' };
function check(id, L, c) {
  const [k, sub] = id.split(':'),
    w = WHY.phase(k);
  if (w) return w;
  if (k === 'stay' || k === 'come') return WHY[k]();
  if (!L.length) return 'Nobody there can hear you';
  if (k === 'frag' || k === 'smoke' || k === 'flash') return WHY.nade(L, c, k);
  if (k === 'plan') return queue.aside(L).length ? null : 'No plan to go back to';
  if (k === 'follow' || k === 'regroup' || k === 'hold' || k === 'cover') return null;
  return WHY[k] ? WHY[k](L, c, sub) : 'No such order';
}
const opt = (L, c, id, label, icon) => {
  const why = check(id, L, c);
  return why ? { id, label, icon, ok: false, why } : { id, label, icon, ok: true };
};
let memo = null;
function options(ctx, group = squad.sel) {
  const c = ctx || context(),
    L = members(group).filter(up),
    key = `${group}|${L.length}|${G.match.phase}|${G.match.plant.state}`;
  if (memo && memo.c === c && memo.key === key && G.time - memo.t < 0.25) return memo.r;
  const d = G.match.side === 'defend',
    O = (id, label, icon) => opt(L, c, id, label, icon),
    way = isWay(c) && !c.solid,
    P = way ? orders.portal(c) : null,
    br = O('breach', 'Breach', 'breach'),
    room = P?.rb && !outside(P.rb) ? P.rb : c.room,
    fragName = d ? 'Impact' : 'Frag',
    sub = [];
  if (way && P) {
    const shut = !open(P);
    if (shut) {
      sub.push(O('breach:charge', 'Charge', 'breach'));
      sub.push(boarded(P) && !has(L, 'hammer') ? O('breach:kick', 'Kick it in', 'boards') : O('breach:hammer', 'Hammer', 'hammer'));
    }
    sub.push(
      O('breach:flash', 'Bang and clear', 'flash'),
      O('breach:frag', fragName + ' and clear', 'frag'),
      O('breach:smoke', 'Smoke and go', 'smoke'),
    );
  }
  if (sub.length) br.sub = sub;
  const hold = O('hold', c.kind === 'floor' ? 'Hold there' : way ? 'Hold on it' : 'Hold here', 'shield');
  hold.sub = [O('hold', hold.label, 'shield'), O('cover', c.kind === 'mate' || c.kind === 'none' ? 'Cover me' : 'Cover that', 'ads')];
  const r = [
    way || !(c.kind === 'floor' || c.kind === 'plant' || c.kind === 'mate' || c.kind === 'enemy')
      ? O('stack', 'Stack up', 'op')
      : O('move', 'Move there', 'move'),
    br,
    O('clear', room && !outside(room) ? `Clear ${roomName(room)}` : 'Clear', 'check'),
    O('frag', fragName, 'frag'),
    d ? O('fortify', c.opening ? 'Board it up' : 'Reinforce', c.opening ? 'boards' : 'reinforce') : O('smoke', 'Smoke', 'smoke'),
    d ? O('trap', 'Set a trap', 'trap') : O('flash', 'Flash', 'flash'),
    hold,
    O('follow', 'Follow me', 'arrow'),
  ];
  if (queue.aside(L).length) r[7].sub = [O('follow', 'Follow me', 'arrow'), O('plan', 'Back to the plan', 'pin')];
  // the ninth place belongs to the job of the moment, only while there is one
  if (!WHY.revive(L)) r.push(O('revive', 'Pick him up', 'plus'));
  else if (G.rescue?.on) {
    const Z = G.rescue;
    if (Z.stage === 'out') r.push(Z.host.brain.wait ? O('come', 'Hostage, come', 'follow') : O('stay', 'Hostage, wait', 'hold'));
    else if (Z.seen) r.push(O('free', 'Free the hostage', 'follow'));
  }
  else if (d ? G.match.plant.state === 'planted' : G.match.plant.state === 'none' && (c.kind === 'plant' || G.match.site?.rooms.includes(c.room?.id)))
    r.push(d ? O('disarm', 'Disarm it', 'defuse') : O('plant', 'Plant it', 'bomb'));
  memo = { c, key, t: G.time, r };
  return r;
}
// ---------------------------------------------------------------- giving an order
const low = s => s[0].toLowerCase() + s.slice(1),
  it = c => (c.kind === 'none' || c.kind === 'mate' ? '' : low(c.label).replace(', door out', ' door'));
const ACK = {
  follow: () => 'On you',
  regroup: () => 'Coming back to you',
  stack: c => `Stacking, ${it(c)}`,
  breach: (c, s) =>
    ({ flash: 'Bang and clear', frag: 'Frag and clear', smoke: 'Smoke, then in', charge: 'Charge', hammer: 'Hammer', kick: 'Kicking it in' })[s] +
    `, ${it(c)}`,
  clear: (c, s, T) => `Clearing ${T?.room ? roomName(T.room) : it(c)}`,
  frag: c => `Frag, ${it(c)}`,
  smoke: c => `Smoke, ${it(c)}`,
  flash: c => `Flash, ${it(c)}`,
  hold: c => (it(c) ? `Holding, ${it(c)}` : 'Holding here'),
  cover: c => (it(c) ? `Covering ${it(c)}` : 'Got you covered'),
  move: c => `Moving, ${it(c) || 'over there'}`,
  plant: () => 'Going to plant',
  free: () => 'Going for the hostage',
  disarm: () => 'Going for the charge',
  revive: (c, s, T) => `Going for ${T?.who?.name || 'him'}`,
  fortify: c => (c.opening ? `Boards, ${it(c)}` : `Steel, ${it(c)}`),
  trap: c => `Trap, ${it(c)}`,
};
function refuse(id, group, ctx, why, who) {
  if (who) orders.say(who, why, 'back');
  G.emit('squadOrder', { id, group, ctx, ok: false, why });
  return { ok: false, why };
}
function issue(id, { ctx, group, go = 'now' } = {}) {
  const c = ctx || context(true),
    g = group ?? squad.sel,
    all = members(g),
    L = all.filter(up),
    who = L.slice().sort((x, y) => hyp(x.pos, G.player.pos) - hyp(y.pos, G.player.pos))[0],
    why = !standing(me()) ? 'You are down' : check(id, L, c);
  if (why) return refuse(id, g, c, why, who);
  let [k, sub] = id.split(':');
  if (k === 'plan') {
    queue.back(L);
    orders.say(who, 'Back to the plan', 'check');
    memo = null;
    G.emit('squadOrder', { id, group: g, ctx: c, ok: true });
    return { ok: true };
  }
  if (k === 'stay' || k === 'come') {
    G.rescue.tell(k === 'stay');
    memo = null;
    G.emit('squadOrder', { id, group: g, ctx: c, ok: true });
    return { ok: true };
  }
  const before = new Map(L.map(o => [o, o.orders]));
  // stack up, on my go: line up now, go in on the call
  if (k === 'stack' && go === 'wait' && !check('breach', L, c)) k = 'breach';
  if (k === 'follow' || k === 'regroup') {
    for (const o of L) orders.assign(o, { id: 'follow', st: 'follow', label: 'Following' });
  } else {
    const w = orders.give(k, L, c, { sub, wait: go === 'wait' && !['hold', 'cover', 'move', 'stack'].includes(k) });
    if (w) return refuse(id, g, c, w, who);
  }
  queue.interrupt(k, L, before);
  const T = L.map(o => o.orders?.T).find(q => q && q.id === k),
    text = (ACK[k]?.(c, sub || (T?.how === 'open' ? '' : T?.how), T) || 'On it').replace(/^undefined, /, 'Going in, ').replace(/, $/, '');
  const ack = id === 'stack' ? ACK.stack(c) + (k === 'breach' ? ', on your go' : '') : text;
  orders.say(T?.men.find(standing) || who, g !== 'all' && L.length > 1 ? `${groupName(g)}: ${low(ack)}` : ack, 'check');
  memo = null;
  G.emit('squadOrder', { id, group: g, ctx: c, ok: true });
  return { ok: true };
}
// ---------------------------------------------------------------- keeping out of the player's way
// Called by ai.js after a man has decided how to walk: slip aside for the player, and out of his sights while he is not needed there.
function avoid(B) {
  const o = B.op,
    P = G.player,
    p = me(),
    w = o.want;
  if (!standing(p) || Math.abs(P.pos.y - o.pos.y) > 1.5 || o.job) return;
  const dx = o.pos.x - P.pos.x,
    dz = o.pos.z - P.pos.z,
    D = Math.hypot(dx, dz) || 0.01,
    vx = P.vel.x,
    vz = P.vel.z,
    v = Math.hypot(vx, vz);
  if (D > 7) return;
  if (v > 0.7 && D < 2.6) {
    // he is coming through: step to the side with more room
    const al = (dx * vx + dz * vz) / v,
      sd = (dx * -vz + dz * vx) / v;
    if (al > -0.15 && Math.abs(sd) < 0.78) {
      let s = sd >= 0 ? 1 : -1;
      a.set(o.pos.x + (-vz / v) * s * 0.6, o.pos.y, o.pos.z + (vx / v) * s * 0.6);
      if (Math.abs(sd) < 0.5 && nav.cell(a, 0) < 0) {
        a.set(o.pos.x - (-vz / v) * s * 0.6, o.pos.y, o.pos.z - (vx / v) * s * 0.6);
        if (nav.cell(a, 0) >= 0) s = -s;
        else s = 0;
      }
      const k = 3.4 * (1 - Math.abs(sd) / 0.95) + 0.8;
      if (s) {
        w.x += (-vz / v) * s * k;
        w.z += (vx / v) * s * k;
      } else {
        // walled in on both sides, in a doorway most likely: back off ahead of him
        w.x = (vx / v) * Math.max(v, 2.6);
        w.z = (vz / v) * Math.max(v, 2.6);
      }
      return;
    }
  }
  if (D < 0.72) {
    const k = (3 * (0.85 - D)) / D;
    w.x += dx * k;
    w.z += dz * k;
    return;
  }
  // his line of fire, unless this man has a place to be
  const st = o.orders?.st;
  if (st !== 'follow' || v > 3.8 || D > 6 || !inLane(o.pos, 0.55, 6)) return;
  const fx = -Math.sin(P.yaw),
    fz = -Math.cos(P.yaw),
    s = dx * -fz + dz * fx >= 0 ? 1 : -1;
  a.set(o.pos.x - fz * s * 0.5, o.pos.y, o.pos.z + fx * s * 0.5);
  if (nav.cell(a, 0) < 0) return;
  w.x += -fz * s * 1.9;
  w.z += fx * s * 1.9;
}
// ai.js, before a man fires along `dir`: is one of ours standing in it, or about to?
// Men under the player's command are a drilled team: they notice this much sooner and aim this much steadier than the same men on their own.
// It is the one plain bonus for giving orders. (Everybody else on the player's side holds back when he is near, so that he gets his share.)
export const DRILL = { see: 1.25, aim: 0.8 };
const drill = (o, k) => (o.orders && !o.orders.done ? DRILL[k] : 0);
function holdFire(o, dir, dist) {
  if (o.team !== G.match.side) return false;
  for (const m of G.ops.list) {
    if (m === o || !m.alive || m.team !== o.team) continue;
    a.set(
      m.pos.x + m.vel.x * 0.12 - o.eye.x,
      m.pos.y + (m.downed ? 0.3 : m.crouch > 0.5 ? 0.75 : 1.25) - o.eye.y,
      m.pos.z + m.vel.z * 0.12 - o.eye.z,
    );
    const t = a.dot(dir);
    if (t < 0.25 || t > dist + 0.4) continue;
    a.addScaledVector(dir, -t);
    if (Math.hypot(a.x, a.z) < 0.3 + t * 0.008 && Math.abs(a.y) < 0.7) return true;
  }
  return false;
}
// ----------------------------------------------------------------
let lost = 0,
  handed = false;
// nobody left to command them: they go on with the round by their own lights
function handOver() {
  handed = true;
  queue.drop();
  for (const T of orders.live.slice()) T.end(true, 'no leader');
  if (G.match.side !== 'attack') return;
  const L = mates().filter(o => o.alive && o.brain),
    P = team('attack'),
    S = {
      id: 90,
      members: L,
      entry: null,
      seen: new Map(),
      phase: G.match.plant.state === 'planted' ? 'post' : 'assault',
      t: G.time,
      escort: null,
      stage: null,
      breachPanel: null,
    };
  P.squads = [S];
  L.forEach((o, i) => {
    o.brain.squad = S;
    o.brain.slot = i;
    o.brain.goal = null;
    o.brain.rethink = 0;
  });
}
export const squad = {
  sel: 'all',
  goal: orders.goal,
  run: orders.run,
  avoid,
  holdFire,
  drill,
  waiting: orders.waiting,
  mates,
  get groups() {
    return [
      { id: 'all', name: 'Everyone' },
      { id: 'red', name: 'Red' },
      { id: 'blue', name: 'Blue' },
      ...mates().map(o => ({ id: o.id, name: o.name, op: o })),
    ];
  },
  members,
  select(id) {
    this.sel = members(id).length ? id : 'all';
    G.emit('squadSelect', { id: this.sel });
  },
  context,
  options,
  issue,
  go(group = 'all') {
    const L = members(group),
      W = orders.waiting().filter(o => L.includes(o));
    for (const T of orders.live) if (T.men.some(o => L.includes(o))) T.go = true;
    G.emit('squadGo', { group, ops: W });
    return W.length;
  },
  plan: queue.load,
  brood: () => (G.rescue?.stage === 'out' && standing(G.rescue.host) && !G.rescue.host.brain.wait ? G.rescue.host : null),
  colorOf: o => (o ? MARKERS[mates().indexOf(o)]?.lit : null) || null,
  statusOf: o =>
    !o || !standing(o) || !o.orders || o.orders.done || (G.match.phase !== 'action' && G.match.side === 'attack')
      ? ''
      : handed
        ? ''
        : o.orders.label || '',
  log: orders.log,
  tasks: orders.live,
  update(dt) {
    const M = G.match;
    if (M.phase !== 'action' && M.phase !== 'prep') return;
    const p = me();
    if (p && !p.alive) {
      if (!handed && (lost += dt) > 2.5) handOver();
      return;
    }
    orders.tick(dt);
    queue.tick();
  },
  reset() {
    orders.reset();
    forget();
    this.sel = 'all';
    lost = 0;
    handed = false;
    memo = null;
  },
};
export function init() {
  G.squad = squad;
  queue.init();
  G.on('phase', e => {
    if (e.phase === 'prep') {
      squad.reset();
      for (const o of mates()) orders.base(o);
    } else if (e.phase === 'menu') squad.reset();
    else if (e.phase === 'end') for (const T of orders.live.slice()) T.over = T.go = true;
  });
}
void snap;
