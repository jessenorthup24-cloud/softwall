// Operator brains. Each bot perceives (sight cone, light, smoke, sound), remembers, shares callouts, scores goals several times a second, and
// aims through a spring with human error. Team "plans" only hand out intentions (entries, tasks, roles); every bot decides for itself how to act.
import * as THREE from 'three';
import { G, PACE, clamp, damp, lerp, wrapAngle, standing } from '../core/ctx.js';
import { U } from '../core/materials.js';
import { mind as lampMind, shown as lampShown } from '../lamps/bots.js';
import { nav } from './nav.js';

import { learn, known, count, talk, tell, radius, where, placeName, holes, resetKnow } from './know.js';
import { seek, claim, taken, nearestMate, threats, doorQueue } from './tactics.js';
import { survey, surveyStep, resetPosts, gatesOf, eyeAt, angleTo, defence, repost, pickPost, overlook } from './posts.js';
const V = THREE.Vector3,
  a = new V(),
  b2 = new V(),
  c = new V(),
  d = new V(),
  e = new V(),
  rnd = Math.random,
  R = (x, y) => x + rnd() * (y - x),
  pick = l => l[(rnd() * l.length) | 0],
  hyp = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
export const SKILL = {
  recruit: {
    dark: 0.05, // how many of them go without a light
    tell: 0.45,
    react: 0.56,
    settle: 2.6,
    e0: 0.105,
    e1: 0.026,
    lag: 0.2,
    stiff: 62,
    head: 0.05,
    hear: 0.8,
    fov: 0.92,
    burst: 0.8,
    nade: 0.4,
    sup: 1.4,
    call: 0.75, // seconds before he has it out over the radio
    coop: 0.25, // how often he works with the others: trades, flanks, covers
    calm: 0.3, // peeks and waits instead of standing there
  },
  veteran: {
    dark: 0.2, // how many of them go without a light
    tell: 0.34,
    react: 0.36,
    settle: 3.9,
    e0: 0.07,
    e1: 0.0145,
    lag: 0.13,
    stiff: 95,
    head: 0.16,
    hear: 1,
    fov: 1.05,
    burst: 1,
    nade: 0.7,
    sup: 1,
    call: 0.45,
    coop: 0.7,
    calm: 0.65,
  },
  elite: {
    dark: 0.45, // how many of them go without a light
    tell: 0.25,
    react: 0.24,
    settle: 5.6,
    e0: 0.046,
    e1: 0.008,
    lag: 0.075,
    stiff: 145,
    head: 0.32,
    hear: 1.15,
    fov: 1.15,
    burst: 1.15,
    nade: 1,
    sup: 0.7,
    call: 0.28,
    coop: 0.95,
    calm: 0.95,
  },
};
const foe = t => (t === 'attack' ? 'defend' : 'attack'),
  live = () => G.ops.list,
  bark = (o, kind, p) => {
    const B = o.brain;
    if (B && G.time - (B.barkT || -9) > 1.6) {
      B.barkT = G.time;
      G.emit('bark', { op: o, kind, text: say[kind] && (p || !say[kind].length) ? say[kind](p) : undefined, room: p ? placeName(p) : undefined });
    }
  };
const T = { attack: null, defend: null };
const team = t =>
  (T[t] ||= {
    contacts: new Map(),
    squads: null,
    tasks: null,
    claims: new Map(),
    boards: null,
    holes: new Set(),
    found: new Set(),
    flank: new Map(),
    cover: new Map(),
    roles: false,
    entries: null,
    siteId: null,
    planter: null,
    retakeT: 0,
  });
export const contactsOf = t => team(t).contacts;
export const debug = { stuck: 0, snaps: 0, repath: 0, goals: {} };
G.on('phase', e => {
  if (e.phase === 'action') {
    for (const t of ['attack', 'defend']) {
      team(t).actT = G.time;
      if (t === 'defend') team(t).contacts.clear();
    }
    for (const o of live())
      if (o.brain) {
        o.brain.seen.clear();
        o.brain.mem?.clear();
        o.brain.target = null;
        o.brain.rethink = 0;
      }
  }
});
export function aiReset() {
  T.attack = T.defend = null;
  resetKnow();
  resetPosts();
}
const canFight = o => (G.match.canFight ? G.match.canFight(o) !== false : !(G.match.phase === 'prep' && o.team === 'attack'));
const say = {
  mandown: p => pick([`Man down ${where(p)}`, `We lost one ${where(p)}`]),
  breaching: p => `Breaching, ${placeName(p)}`,
  planting: p => `Planting ${where(p)}, cover me`,
  defusing: () => 'On the device, cover me',
  fallback: () => pick(['Falling back', 'Too many, pulling back']),
  flank: p => `Going round, ${placeName(p)}`,
  trade: () => pick(['I am on him', 'Swinging him']),
  stack: p => pick([`They are stacking up, ${placeName(p)}`, `More than one at the ${placeName(p)}`]),
  hole: p => `New hole in the wall, ${placeName(p)}`,
  boards: p => `Boards are down, ${placeName(p)}`,
  body: p => `Found one of ours ${where(p)}`,
  lost: p => `Lost him, last seen ${where(p)}`,
  suppress: () => 'Covering, move',
  go: () => pick(['Go, go', 'Moving in']),
  startled: () => pick(['That was close', 'What blew up?']),
  kill: () => pick(['Got one', 'Target down', 'That one is done']),
  hurt: () => pick(['I am hit', 'Taking fire']),
  stunned: () => pick(['Cannot see', 'I am blind']),
  grenade: () => pick(['Grenade!', 'Grenade, get out']),
  reload: () => pick(['Reloading', 'Changing mags']),
  wallbang: () => 'Shooting through the wall',
};
// ---------------------------------------------------------------- shared helpers
const eyeOf = (o, out) => out.copy(o.eye),
  chest = (o, out) => out.set(o.pos.x, o.pos.y + (o.downed ? 0.27 : lerp(1.22, 0.72, o.crouch)), o.pos.z),
  siteRooms = () => G.match.site?.rooms || [],
  inSite = p => {
    const r = nav.room(p);
    return !!r && siteRooms().includes(r.id);
  };
function lightAt(p) {
  const tx = U.uLightTex.value?.image;
  if (!tx || !tx.data || tx.width < 4) return 0.8;
  const m = U.uLightMin.value,
    i = U.uLightInv.value,
    x = clamp(((p.x - m.x) * i.x * tx.width) | 0, 0, tx.width - 1),
    y = clamp(((p.y - m.y) * i.y * tx.height) | 0, 0, tx.height - 1),
    z = clamp(((p.z - m.z) * i.z * tx.depth) | 0, 0, tx.depth - 1),
    k = (z * tx.width * tx.height + y * tx.width + x) * 4,
    D = tx.data;
  return clamp((D[k] + D[k + 1] + D[k + 2] + D[k + 3] * 3) / 330, 0, 1);
}
const sees = (p, q) => G.world.los(p, q) && !G.gadgets?.smokeBlocks?.(p, q);
// a scout's screen: he sees it, and says it like anything else he sees
// ---------------------------------------------------------------- senses that arrive as events
// loud enough, near enough, not through too many walls. It takes a moment to register, and the place is only roughly right
function hear(pos, rad, srcTeam, src, kind) {
  if (!nav.version) return;
  for (const o of live()) {
    const B = o.brain;
    if (!(B instanceof Brain) || !o.alive || o.team === srcTeam || o === src || o.civ) continue;
    const D = o.eye.distanceTo(pos),
      r = rad * B.sk.hear;
    if (D > r) continue;
    if (kind === 'step' && B.ears.some(q => q.src === src)) continue;
    const op = D < 3 ? 1 : (G.world.openness?.(pos, o.eye) ?? 1);
    if (D > r * (0.42 + 0.58 * op)) continue;
    const flash = kind === 'shot' && G.world.los(o.eye, pos) ? 0.3 : 1, // saw the muzzle
      er = flash * (0.3 + D * 0.12) * (1.75 - op) * (kind === 'shot' ? 0.75 : 1) * (Math.abs(pos.y - o.pos.y) > 1.8 ? 1.5 : 1);
    if (B.ears.length < 8) B.ears.push({ at: G.time + B.sk.react * R(0.45, 0.95), p: new V(pos.x + R(-er, er), pos.y, pos.z + R(-er, er)), src, kind, er, big: kind === 'shot' && rad > 20 });
  }
}
G.on('shot', x => {
  if (x.op) {
    x.op.shotT = G.time;
    hear(x.pos, x.suppressed ? 13 : 40, x.op.team, x.op, 'shot');
  }
});
G.on('footstep', x => {
  if (x.op && !(G.rescue?.quiet && !x.op.isPlayer && x.op.team === 'attack' && G.match.side === 'attack' && !x.op.sprint)) hear(x.pos, 12.5 * (x.loud ?? 0.5), x.op.team, x.op, 'step');
});
G.on('noise', x => hear(x.pos, 15 * (x.loud ?? 1), x.team, null, 'noise'));
G.on('reload', x => {
  const o = x.op || (x.own ? G.player?.op : null);
  if (o && x.stage === 'out') hear(o.pos, 6.5, o.team, o, 'reload');
});
// boards torn or shot down, a wall blown in: everyone near hears where
G.on('defusing', x => x.op && hear(x.op.pos, 13, x.op.team, x.op, 'defuse'));
G.on('planting', x => x.op && hear(x.op.pos, 11, x.op.team, x.op, 'plant'));
G.on('explosion', x => {
  if (!nav.version) return;
  for (const o of live()) {
    const B = o.brain;
    if (!(B instanceof Brain) || !o.alive) continue;
    const D = o.eye.distanceTo(x.pos),
      rad = (x.radius || 2) * 3 + 3;
    if (D > rad) continue;
    B.alert = 1;
    if (B.calm) G.rescue.wake(B, 'blast', x.pos);
    const k = 1 - D / rad;
    B.startle = G.time + R(0.25, 0.7) * (k + 0.4);
    B.kick(k * 0.28);
    if (!B.lockAim) B.glanceT = angleTo(o.eye, x.pos, B.glance) ? G.time + R(0.8, 1.5) : 0;
    B.sus = { pos: x.pos.clone(), t: G.time, kind: 'blast' };
    if (rnd() < k) B.duckT = G.time + R(0.4, 1);
    if (rnd() < 0.5) bark(o, 'startled');
  }
});
G.on('bulletPath', x => {
  const s = x.shooter;
  if (!s || !x.to) return;
  for (const o of live()) {
    const B = o.brain;
    if (!(B instanceof Brain) || !o.alive || o.team === s.team) continue;
    a.copy(x.to).sub(x.from);
    const L = a.length() || 1;
    a.divideScalar(L);
    b2.copy(o.eye).sub(x.from);
    const t = clamp(b2.dot(a), 0, L);
    if (t < 0.5) continue;
    const m = b2.addScaledVector(a, -t).length();
    if (!(m <= 1.5)) continue; // also when a shot has no proper line: a NaN here would spread to his aim and his body
    B.supp = Math.min(1.6, B.supp + (1.6 - m) * 0.24 * B.sk.sup);
    if (B.supp > 0.85) B.shaken(0.1);
    B.alert = 1;
    if (B.calm && s.stats?.suppressed && m > 0.55) {
      // a soft crack somewhere behind him: odd, no more than that
      G.rescue.heard(B, { p: x.to.clone(), kind: 'crack' });
      continue;
    }
    if (B.calm) G.rescue.wake(B, 'shot', s.pos);
    const D = o.pos.distanceTo(s.pos),
      er = 0.5 + D * 0.1;
    a.set(s.pos.x + R(-er, er), s.pos.y, s.pos.z + R(-er, er));
    learn(B, s, a, { err: er, conf: 0.7, src: 'hurt' });
    if (!B.target && !B.lockAim) {
      B.glance.copy(a).y += 1.25; // the crack gives the line away
      B.glanceT = G.time + 1.1;
    }
  }
});
const fell = x => {
  const o = x.op,
    s = x.shooter;
  if (!nav.version || !o || x.bled) return;
  nav.addDanger(o.team, o.pos, 3, 2.2);
  let told = false;
  for (const m of live()) {
    const q = m.brain;
    if (!(q instanceof Brain) || m === o || !standing(m) || m.team !== o.team || m.civ) continue;
    const D = m.pos.distanceTo(o.pos),
      saw = D < 14 && (!q.calm || D < 2.5 || Math.abs(wrapAngle(Math.atan2(-(o.pos.x - m.pos.x), -(o.pos.z - m.pos.z)) - m.aimY)) < 1.15) && sees(m.eye, a.set(o.pos.x, o.pos.y + 0.8, o.pos.z));
    if (!saw && D > 6) continue; // nobody saw it: he is missed when somebody finds him
    if (q.calm) {
      // at ease, and it was not in front of him: he heard somebody drop
      if (!saw) {
        if (sees(m.eye, a) || D < 3.5) G.rescue.heard(q, { p: o.pos.clone(), kind: 'fall' });
        continue;
      }
      G.rescue.wake(q, 'body', o.pos);
    }
    q.bodies.add(o);
    q.alert = 1;
    q.rethink = Math.min(q.rethink, R(0.05, 0.25));
    q.startle = G.time + R(0.15, 0.4);
    if (s && s !== o && s.team !== o.team) {
      const er = 0.8 + D * 0.12;
      learn(q, s, a.set(s.pos.x + R(-er, er), s.pos.y, s.pos.z + R(-er, er)), { err: er, conf: 0.8, src: 'hurt' });
      // the shooter has just shown himself and has to reload or look away: answer now, or get down
      if (m.hp > 45 && rnd() < q.sk.coop) q.tradeT = G.time + R(3, 4.5);
      else if (D < 5) {
        m.duckT = G.time + R(0.35, 0.9);
        q.scare = G.time + R(1.6, 3) * q.nerve;
      }
      if (!q.target && !q.lockAim) q.glanceT = angleTo(m.eye, s.pos, q.glance) ? G.time + R(0.7, 1.3) : 0;
    }
    if (!told) bark(m, 'mandown', o.pos);
    told = true;
  }
  if (s?.brain instanceof Brain) {
    s.brain.killT = G.time;
    bark(s, 'kill');
  }
};
G.on('opKilled', fell);
G.on('opDowned', fell);
// ---------------------------------------------------------------- team plans
function plan(t) {
  const P = team(t),
    M = G.match;
  if (!M.site || P.siteId === M.site.id + M.round) return P;
  P.siteId = M.site.id + M.round;
  t === 'attack' ? planAttack(P) : planDefend(P);
  return P;
}
// under the player's command. Following a dead man or holding a post for him is no order any more
const bound = o => !!o.orders && !o.orders.done && !(/^(follow|post)$/.test(o.orders.id) && !live().some(q => q.isPlayer && standing(q)));
// follows the player: free to pick his ground in a fight, as long as he stays with him
const follows = o => !!o.orders && !o.orders.done && (o.orders.id === 'follow' || !!o.orders.T?.me) && standing(G.player?.op);
const LEASH = { follow: 8, task: 3.5, post: 6 };
function leashOf(o) {
  if (!bound(o)) return null;
  if (follows(o)) return { p: G.player.pos, r: LEASH.follow };
  return { p: o.orders.T?.d?.(o)?.p || o.pos, r: o.orders.id === 'post' ? LEASH.post : LEASH.task };
}
function planAttack(P) {
  const bots = live().filter(o => o.team === 'attack' && !o.civ && o.brain instanceof Brain && !bound(o)),
    lead = live().find(o => o.team === 'attack' && o.isPlayer),
    s = G.match.site,
    goal = new V(...pick(s.plant));
  if (!bots.length) return;
  const cand = nav.openings
    .filter(o => o.panel.kind === 'wall' && o.outside && o.rooms.some(r => r && !nav.roomById(r)?.outdoor) && (o.kind !== 'window' || o.w >= 0.95))
    .map(o => {
      const i = o.rooms[0] && !nav.roomById(o.rooms[0])?.outdoor ? 0 : 1;
      return { o, out: o.sides[1 - i], in: o.sides[i], room: o.rooms[i] };
    })
    .filter(q => nav.cell(q.out, 2) >= 0 && nav.cell(q.in, 2) >= 0 && Math.abs(nav.pos(nav.cell(q.out, 2), a).y - q.out.y) < 0.8);
  for (const q of cand) {
    q.score =
      hyp(q.in, goal) +
      Math.abs(q.in.y - goal.y) * 3.2 +
      hyp(q.out, bots[0].pos) * 0.28 +
      (q.o.kind === 'window' ? 2.5 : 0) +
      (siteRooms().includes(q.room) ? -2 : 0) +
      rnd() * 9;
  }
  cand.sort((x, y) => x.score - y.score);
  P.entries = cand;
  P.squads = [];
  P.go = 0;
  P.work = routes(P);
  const S0 = new Set(siteRooms());
  for (const p of nav.walls) {
    if (p.type !== 'exterior' || p.w < 1.75 || (p.def.openings || []).some(o => o.w > 1)) continue;
    const i = p.rooms.findIndex(r => r && !nav.roomById(r)?.outdoor);
    if (i < 0 || (p.rooms[1 - i] && !nav.roomById(p.rooms[1 - i])?.outdoor)) continue;
    const k = i ? -1 : 1,
      mk = q => new V(p.center.x + p.n[0] * q * 0.85, p.O[1], p.center.z + p.n[2] * q * 0.85),
      q = { wall: p, in: mk(k), out: mk(-k), room: p.rooms[i], normal: new V(p.n[0], 0, p.n[2]) };
    if (nav.cell(q.out, 2) < 0 || nav.cell(q.in, 2) < 0 || Math.abs(nav.pos(nav.cell(q.out, 2), a).y - q.out.y) > 0.8) continue;
    q.score = hyp(q.in, goal) + Math.abs(q.in.y - goal.y) * 3.2 + hyp(q.out, bots[0].pos) * 0.28 + (S0.has(q.room) ? -5 : 2) + rnd() * 9;
    cand.push(q);
  }
  cand.sort((x, y) => x.score - y.score);
  const nrm = q => q.normal || q.o.normal,
    hasCh = m => m.some(o => o.gear?.breach > 0);
  if (!cand.length) return;
  const nS = bots.length >= 5 ? 3 : bots.length >= 3 ? 2 : 1,
    size = Math.ceil(bots.length / nS);
  for (let k = 0; k < nS; k++) {
    const mem = bots.slice(k * size, (k + 1) * size);
    if (!mem.length) break;
    const okE = q => !q.wall || hasCh(mem),
      far = (q, D, nd) =>
        P.squads.every(
          z =>
            q !== z.entry &&
            q.out.distanceTo(z.entry.out) > D &&
            (nd > 1 || nrm(q).dot(nrm(z.entry)) < nd || Math.abs(q.out.y - z.entry.out.y) > 1.5),
        );
    const en =
      cand.find(q => okE(q) && far(q, 6, 0.6)) ||
      cand.find(q => okE(q) && far(q, 4, 2)) ||
      cand.find(q => okE(q) && far(q, 0.5, 2)) ||
      cand.find(okE) ||
      cand[0];
    const S = {
      id: k,
      members: mem,
      entry: en,
      seen: new Map(),
      phase: 'approach',
      t: G.time,
      escort: k === 0 ? lead : null,
      stage: null,
      breachPanel: null,
    };
    P.squads.push(S);
    mem.forEach((o, i) => {
      o.brain.squad = S;
      o.brain.slot = i;
    });
  }
}
const BOARD = 0.6; // how many of the doorways that are not mined they nail shut
function planDefend(P) {
  const S = new Set(siteRooms()),
    bots = live().filter(o => o.team === 'defend' && o.brain instanceof Brain),
    tasks = [];
  for (const p of nav.walls) {
    if (p.type !== 'soft') continue;
    const n = p.rooms.filter(r => S.has(r)).length;
    const hole = (p.def.openings || []).reduce((q, o) => q + o.w * o.h, 0) / (p.w * p.h);
    if (n === 1 && hole < 0.38 && p.w >= 1)
      tasks.push({ kind: 'reinforce', p, pos: wallSpot(p, S), at: p.center, pr: 5 + p.w - hole * 6 - rnd() * 3, dur: R(2.6, 3.2) });
  }
  tasks.sort((x, y) => y.pr - x.pr);
  tasks.length = G.rescue?.on ? 0 : Math.min(tasks.length, Math.max(3, Math.min(9, Math.round(tasks.length * 0.7)))); // men who expect nobody board nothing up
  // the outside is boarded when the round starts. What is left for them is inside: the doorways into their rooms get a trap or boards, the rest a few boards
  if (!G.rescue?.on) {
    const all = k => bots.reduce((n, o) => n + (o.gear?.[k] || 0), 0),
      ways = [];
    let mines = all('mine'),
      wires = all('wire');
    for (const o of nav.openings) {
      if (o.panel.kind !== 'wall' || o.kind === 'window' || o.barricaded) continue;
      const s = o.rooms.map(r => S.has(r)),
        n = s.filter(Boolean).length;
      if (n === 2 || (n === 0 && !(o.kind === 'door' && rnd() < 0.16))) continue;
      const side = s[0] ? 0 : 1,
        i = nav.cell(o.sides[side], 1.5);
      if (i < 0 || hyp(nav.pos(i, b2), o.sides[side]) > 0.6 || Math.abs(b2.y - o.sides[side].y) > 0.5) continue; // over the stairwell: nobody can stand there
      ways.push({ o, n, side, k: rnd() - (o.kind === 'arch' ? 1 : 0) - n * 2 });
    }
    ways.sort((x, y) => x.k - y.k); // archways first: nothing else closes those
    for (const { o, n, side } of ways) {
      const t = { o, pos: o.sides[side], at: o.center, away: !n };
      if (n && mines > 0 && o.w <= 2) {
        const p = o.panel,
          k = o.x + 0.06;
        mines--;
        tasks.push({ ...t, kind: 'mine', point: new V(p.O[0] + p.u[0] * k, p.O[1] + 0.32, p.O[2] + p.u[2] * k), normal: new V(...p.u), pr: 9.5, dur: R(1.5, 1.9) });
      } else if (n && wires > 0 && rnd() < 0.45) {
        wires--;
        tasks.push({ ...t, kind: 'wire', point: o.sides[1 - side].clone(), normal: new V(0, 1, 0), pr: 7.5, dur: R(1.5, 1.9) });
      } else if (o.kind === 'door' && (!n || rnd() < BOARD)) tasks.push({ ...t, kind: 'barricade', pr: n ? 5 : 2, dur: R(1.4, 1.9) });
    }
  }
  P.tasks = tasks;
  const n = bots.length,
    anch = Math.max(1, Math.ceil(n * 0.6)),
    order = bots.slice().sort((x, y) => x.brain.aggr - y.brain.aggr);
  order.forEach((o, i) => {
    o.brain.role = i < anch ? 'anchor' : 'roam';
  });
}
function wallSpot(p, S) {
  const k = S.has(p.rooms[0]) ? 1 : -1;
  for (const w of [0.7, 1.1])
    for (const f of [0.5, 0.3, 0.7]) {
      const v = new V(p.O[0] + p.u[0] * p.w * f + p.n[0] * k * w, p.O[1], p.O[2] + p.u[2] * p.w * f + p.n[2] * k * w),
        i = nav.cell(v, 2);
      if (i >= 0) return nav.pos(i);
    }
  return p.center.clone();
}
// how much the attackers want the device down: base, extra when they are there, less per enemy known in the last `fresh` s
// who can see the place (`hot`) or is only near it (`warm`). `reach`: that close, a man need not wait for the others
const PLANT = { want: 0.62, close: 0.36, hot: 0.17, warm: 0.05, near: 7, fresh: 4, reach: 7 };
// more of us than of them left (the score on the screen says so) and few of them: go and plant, let them come to us
const ahead = () => {
  let n = 0,
    m = 0;
  for (const o of live()) if (standing(o)) o.team === 'attack' ? n++ : m++;
  return n > m && m <= 2;
};
function squadUpdate(S, P) {
  // squad phase machine: everyone reads it, nobody waits forever
  const al = S.members.filter(o => standing(o) && !bound(o)); // men under somebody's command are his
  if (!al.length) return;
  const age = G.time - S.t,
    set = p => {
      S.phase = p;
      S.t = G.time;
      for (const o of al) {
        o.brain.rethink = 0;
      }
    },
    M = G.match,
    rush = M.time < 55,
    near = (q, r) => al.filter(o => hyp(o.pos, q) < r && Math.abs(o.pos.y - q.y) < 1.5).length;
  if (M.plant.state === 'planted' || M.plant.state === 'done') {
    if (S.phase !== 'post') set('post');
    return;
  }
  if (S.phase !== 'assault' && S.phase !== 'post' && ahead() && !standing(S.escort)) {
    set('assault');
    bark(al[0], 'go');
  }
  // the tablets (or somebody who has seen them) say that way in is held: take the other one
  if (S.phase === 'approach' && S.alt && !S.swapped) {
    let n = 0;
    for (const k of P.contacts.values()) if (standing(k.op) && G.time - k.t < 12 && k.pos.distanceTo(S.entry.in) < 4.5) n++;
    for (const k of P.heat?.values() || []) if (standing(k.op) && !P.contacts.has(k.op) && G.time - k.t < 16 && k.pos.distanceTo(S.entry.in) < 4.5) n++;
    if (n >= 2) {
      S.swapped = true;
      S.entry = S.alt.entry;
      S.stage = S.alt.stage;
      for (const o of al) if (o.brain.goal) o.brain.goal.s = {};
    }
  }
  if (S.phase === 'approach' && (near(S.entry.out, 3.4) >= al.length || age > (rush ? 10 : 30) || near(S.entry.in, 2.5))) set('breach');
  else if (S.phase === 'breach') {
    // both ways in at once: give the other squad a moment to get to theirs
    if (!S.did && age < (rush ? 2 : 9) && P.squads.some(x => x !== S && x.phase === 'approach' && x.members.some(standing) && !standing(x.escort))) return;
    if (!S.did) {
      S.did = true;
      S.go = G.time + R(3, 6.5);
      const q = S.entry,
        ch = (q.wall || q.o.barricaded) && al.find(o => o.gear?.breach > 0 && hyp(o.pos, q.out) < 3.6);
      if (ch) {
        const pn = q.wall || q.o.panel,
          ce = q.wall ? q.wall.center : q.o.center;
        a.set(pn.n[0], 0, pn.n[2]);
        if (b2.copy(q.out).sub(ce).dot(a) < 0) a.negate();
        b2.copy(ce).addScaledVector(a, pn.t / 2);
        b2.y = ch.pos.y + 1.1;
        if (charge(ch, b2.clone(), a.clone(), pn.def)) {
          S.go = G.time + 3.7;
          ch.brain.workT = G.time + 1.4;
          ch.brain.workAt = b2.clone();
          bark(ch, 'breaching', S.stage ? S.stage.in : S.entry.in);
        }
      }
      const fl = al.find(o => o !== ch && (o.gear?.flash > 0 || o.gear?.frag > 0));
      // a grenade ahead of us when there is somebody in there to throw it at, now and then on suspicion
      if (fl && rnd() < (count(fl.brain, q.in, 7, 10) ? 0.9 : 0.25)) {
        S.nade = { op: fl, at: S.go - 0.1, target: q.in.clone().add(a.copy(q.in).sub(q.out).setY(0).setLength(1.6)) };
        if (!ch) S.go += 1.1;
      }
    }
    if (S.nade && G.time > S.nade.at + (S.entry.wall || S.entry.o?.barricaded ? 0.3 : 0)) {
      const n = S.nade;
      S.nade = null;
      if (standing(n.op)) use(n.op, n.op.gear?.flash > 0 ? 'flash' : 'frag', { target: n.target });
    }
    if (G.time > S.go) {
      if (S.entry.wall && !ch0(S)) {
        S.entry = P.entries.find(q => !q.wall) || S.entry;
        S.did = false;
        set(S.entry.wall ? 'advance' : 'approach');
      } else set('advance');
    }
  } else if (S.phase === 'advance') {
    if (!S.stage) S.stage = pickStage(S, P);
    const q = S.stage;
    if (!q || al.some(o => inSite(o.pos)) || near(q.out, 2.8) >= Math.max(1, al.length - 1) || age > (rush ? 18 : 62)) set('stage');
  } else if (S.phase === 'stage') {
    const ready = P.squads.every(x => x === S || !x.members.some(standing) || ['stage', 'assault', 'post'].includes(x.phase) || standing(x.escort));
    if (!S.prepT) {
      S.prepT = G.time;
      const fl = S.stage?.floor,
        w = S.stage?.wall,
        ch = (w || fl) && al.find(o => o.gear?.breach > 0 && hyp(o.pos, S.stage.out) < 3.5 && Math.abs(o.pos.y - S.stage.out.y) < 1.2);
      if (ch && fl) {
        if (charge(ch, S.stage.at.clone(), new V(0, 1, 0), null)) {
          S.hot = G.time + 3.7;
          ch.brain.workT = G.time + 1.4;
          ch.brain.workAt = S.stage.at.clone();
          bark(ch, 'breaching', S.stage.in);
        }
      } else if (ch) {
        a.set(w.n[0], 0, w.n[2]);
        if (a.dot(b2.copy(S.stage.out).sub(w.center)) < 0) a.negate();
        b2.copy(w.center).addScaledVector(a, w.t / 2);
        b2.y = ch.pos.y + 1.1;
        if (charge(ch, b2.clone(), a.clone(), w.def)) {
          S.hot = G.time + 3.7;
          ch.brain.workT = G.time + 1.4;
          ch.brain.workAt = b2.clone();
          bark(ch, 'breaching', S.stage ? S.stage.in : S.entry.in);
        }
      }
    }
    // everybody goes at the same moment, from every side, right behind whatever they threw
    if (S.hot && !(P.go > G.time - 20)) P.go = S.hot;
    if (!P.go && ((ready && age > (rush ? 0.3 : 1.6)) || age > (rush ? 1 : 14))) P.go = G.time + (rush ? 0.8 : 1.7);
    if (!P.go) return;
    const at = Math.max(P.go - (S.stage?.lead || 0), S.hot || S.prepT + 1.6);
    if (!S.threw && !S.hot && G.time > at - 1.5 && S.stage) {
      S.threw = true;
      const n = al.find(o => (o.gear?.flash > 0 || o.gear?.frag > 0) && hyp(o.pos, S.stage.out) < 5);
      if (n && rnd() < (count(n.brain, S.stage.in, 8, 15) ? 0.5 : 0.1) + n.brain.sk.coop * 0.5)
        use(n, n.gear.flash > 0 ? 'flash' : 'frag', { target: S.stage.in.clone().add(a.copy(S.stage.in).sub(S.stage.out).setY(0).setLength(S.stage.lead ? 0.6 : 1.8)) });
      const m = S.stage.lead && al.find(o => o.gear?.smoke > 0 && hyp(o.pos, S.stage.out) < 5);
      if (m) use(m, 'smoke', { target: S.stage.in.clone() });
    }
    if (G.time > at) {
      set('assault');
      bark(al[0], 'go');
      if (S.threw) for (const o of al) o.brain.tradeT = G.time + 2.5; // in while they cannot see
    }
  }
}
// one search at a time through the shared queue, so that no single step pays for a whole one
function* walkCost(p, t, o) {
  const q = nav.request(p, t, o);
  while (!q.done) yield;
  return q.path ? q.cost : Infinity;
}
// a way into the site from a room at the foot of the stairs: everybody down there looks at those stairs, so gather at the top
// and come down together behind whatever is thrown first
const STAIRS = { ex: 4, lead: 1.8 }; // how much a pair dislikes that way, seconds it starts ahead of the others
function fromAbove(o, i) {
  const r = o.rooms[1 - i],
    lv = nav.roomById(r)?.level;
  if (!r || !(lv < 0)) return null;
  for (const s of G.world.layout.stairs || []) {
    const foot = new V(s.from[0] - s.dir[0] * 0.5, s.from[1], s.from[2] - s.dir[1] * 0.5);
    if (nav.room(foot)?.id !== r) continue;
    const top = new V(s.to[0] + s.dir[0] * 0.7, s.to[1], s.to[2] + s.dir[1] * 0.7);
    return { o, in: foot, out: top, ex: STAIRS.ex, lead: STAIRS.lead };
  }
  return null;
}
// ways through the house for the attack: cost from every way in to every way into the site, a few paths per second while they wait outside
function* routes(P) {
  const goal = new V(...G.match.site.plant[0]),
    S0 = new Set(siteRooms()),
    from = P.squads[0].members[0].pos.clone(),
    into = [];
  for (const o of nav.openings) {
    if (o.panel.kind !== 'wall') continue;
    const q = o.rooms.map(z => S0.has(z));
    if (q[0] === q[1]) continue;
    const i = q[0] ? 0 : 1;
    if (o.kind === 'window' && o.panel.O[1] > 1) continue;
    into.push(fromAbove(o, i) || { o, in: o.sides[i], out: o.sides[1 - i], ex: 0 });
  }
  const L = [],
    used = new Set(),
    ent = P.entries.filter(q => !q.wall).slice(0, 9),
    reach = [];
  for (const q of ent)
    for (const g of into) {
      if (nav.cell(g.out, 2) < 0) continue;
      const direct = g.o === q.o;
      const len = direct ? 0 : yield* walkCost(q.in, g.out, { danger: 0, barr: 3, noVault: true, team: 'attack', partial: false });
      if (!(len < 60)) continue;
      const c0 = (reach[ent.indexOf(q)] ??= yield* walkCost(from, q.out, { danger: 0, noVault: true, team: 'attack', partial: false }));
      if (!(c0 < 90)) continue;
      L.push({ entry: q, stage: g, v: c0 * 0.35 + len + (q.o.kind === 'window' ? 2.5 : 0) + (g.o.barricaded ? 1.5 : 0) + g.ex + hyp(g.in, goal) * 0.3 + rnd() * 9 });
    }
  L.sort((x, y) => x.v - y.v);
  P.ways = L;
  for (const S of P.squads) {
    const ok = d => L.find(w => ![...used].some(u => u.stage === w.stage || u.entry === w.entry || u.entry.out.distanceTo(w.entry.out) < d || bear(u, w, goal) < 0.7)),
      w = ok(5) || ok(2) || L.find(z => ![...used].some(u => u.stage === z.stage)) || L[0];
    if (!w || S.phase !== 'approach') continue;
    used.add(w);
    S.alt = L.find(z => z.entry !== w.entry && !used.has(z)) || null;
    // now and then straight through a wall instead, if there is a charge for it
    if (S.entry.wall && rnd() < 0.45) continue;
    S.entry = w.entry;
    S.stage = S.members.some(o => o.gear?.breach > 1) && rnd() < 0.3 ? null : w.stage;
    for (const o of S.members) if (o.brain?.goal?.k === 'stack') o.brain.goal.s = {};
  }
}
const bear = (u, w, g) => Math.abs(wrapAngle(Math.atan2(u.stage.out.x - g.x, u.stage.out.z - g.z) - Math.atan2(w.stage.out.x - g.x, w.stage.out.z - g.z))) + Math.abs(u.stage.out.y - w.stage.out.y);
const ch0 = S => nav.straight(S.entry.out, S.entry.in); // did the wall really open?
// one place for charges: ask the world what is under the charge so any surface works, fall back to the panel we planned on
function charge(o, point, normal, panel, more) {
  const n = normal.clone(),
    t = G.world.chargeTarget?.(b2.copy(point).addScaledVector(n, 0.6), c.copy(n).negate(), 1.4);
  const q = t && t.point ? { ...t, point: t.point.clone(), normal: t.normal.clone() } : null;
  return use(o, 'breach', { panel: q?.panel || panel, point: n.y > 0.7 || !q ? point : q.point, normal: n, target: q, ...more });
}
function pickStage(S, P) {
  // a doorway into the site, or a soft wall beside it if we still carry a charge
  const rooms = new Set(siteRooms()),
    from = S.entry.in,
    L = [],
    used = P.squads
      .filter(x => x !== S)
      .map(x => x.stage?.out)
      .filter(Boolean);
  for (const o of nav.openings) {
    if (o.panel.kind !== 'wall') continue;
    const s = o.rooms.map(r => rooms.has(r));
    if (s[0] === s[1]) continue;
    const i = s[0] ? 0 : 1;
    L.push({ o, in: o.sides[i], out: o.sides[1 - i], ex: o.outside ? 4 : 0 });
  }
  if (S.members.some(o => standing(o) && o.gear?.breach > 0))
    for (const p of nav.walls) {
      if (p.type !== 'soft' || p.reinforced || p.w < 1.5 || (p.def.openings || []).length) continue;
      const s = p.rooms.map(r => rooms.has(r));
      if (s[0] === s[1] || p.rooms.includes(null)) continue;
      const k = s[0] ? 1 : -1,
        mk = q => new V(p.center.x + p.n[0] * q * 0.8, p.O[1], p.center.z + p.n[2] * q * 0.8);
      L.push({ wall: p, in: mk(k), out: mk(-k), ex: -2 });
    }
  // from above: a charge on the floor over the site
  if (S.members.some(o => standing(o) && o.gear?.breach > 0))
    for (const id of rooms) {
      const r = nav.roomById(id);
      for (const q of nav.inside) {
        if (q.level !== r.level + 1) continue;
        const xa = Math.max(r.min[0], q.min[0]) + 0.8,
          xb = Math.min(r.max[0], q.max[0]) - 0.8,
          za = Math.max(r.min[2], q.min[2]) + 0.8,
          zb = Math.min(r.max[2], q.max[2]) - 0.8;
        if (xb - xa < 0.6 || zb - za < 0.6) continue;
        const p = new V(R(xa, xb), q.min[1], R(za, zb));
        L.push({ floor: true, at: p, out: p.clone().setX(p.x + (p.x > (xa + xb) / 2 ? -1.15 : 1.15)), in: new V(p.x, r.min[1], p.z), ex: -1 });
      }
    }
  let best = null,
    bs = 1e9;
  for (const q of L) {
    if (nav.cell(q.out, 2) < 0 || nav.cell(q.in, 2) < 0) continue;
    let s = hyp(q.out, from) + Math.abs(q.out.y - from.y) * 3 + q.ex + rnd() * 4 + (q.o?.barricaded ? 2 : 0) + nav.dangerAt('attack', q.out) * 1.5;
    for (const u of used) if (u.distanceTo(q.out) < 4) s += 7;
    if (s < bs) {
      bs = s;
      best = q;
    }
  }
  return best;
}
function use(o, kind, params) {
  const g = G.gadgets;
  if (g?.aiUse) {
    if (!g.aiUse(o, kind, params)) return false;
    if (kind !== 'breach' && kind !== 'mine' && kind !== 'wire') {
      o.rig.play('throw', 0.7);
      bark(o, kind);
    }
    return true;
  }
  return false;
}

// ---------------------------------------------------------------- the individual
export class Brain {
  constructor(op) {
    this.op = op;
    this.wantC = 0;
    this.speed = 0;
    this.sk = SKILL[op.skill] || SKILL.veteran;
    this.aggr = rnd();
    this.nerve = R(0.6, 1.2);
    this.seen = new Map();
    this.target = null;
    this.part = 'chest';
    this.alert = 0;
    this.supp = 0;
    this.startle = 0;
    this.duckT = 0;
    this.glance = new V();
    this.glanceT = 0;
    this.lookP = new V();
    this.watch = null;
    this.watchT = 0;
    this.goal = null;
    this.rethink = R(0, 0.2);
    this.tick = R(0, 0.1);
    this.path = null;
    this.pi = 0;
    this.req = null;
    this.dest = new V();
    this.hasDest = false;
    this.speed = 0;
    this.pathV = 0;
    this.repT = 0;
    this.stuck = 0;
    this.lastP = op.pos.clone();
    this.progT = 0;
    this.ay = { x: op.yaw, v: 0 };
    this.ap = { x: 0, v: 0 };
    op.aimY = op.yaw;
    op.aimP = 0;
    this.err = 0.05;
    this.ex = rnd() * 9;
    this.recP = 0;
    this.recY = 0;
    this.tp = new V();
    this.nextShot = 0;
    this.burst = 0;
    this.pause = 0;
    this.reloadT = 0;
    this.role = null;
    this.squad = null;
    this.slot = 0;
    this.idleT = 0;
    this.strafe = 0;
    this.strafeT = 0;
    this.corners = [];
    this.roomId = null;
    this.light = 0.8;
    this.task = null;
    this.breakT = 0;
    this.workT = 0;
    this.nadeT = R(4, 9);
    this.wall = null;
    this.lookWander = R(0, 9);
    this.fireLine = 0;
    this.fireAt = 0;
    this.scare = 0;
    this.pauseT = 0;
    this.droneT = null;
    this.droneS = 0;
    this.wallT2 = 0;
    this.gearT = R(2, 7);
    this.first = 0;
    this.stepT = 0;
    this.lostT = 0;
    this.mem = new Map(); // what he knows about each enemy, see know.js
    this.ears = []; // sounds on their way to being noticed
    this.bodies = new Set();
    this.seenHoles = new Set();
    this.sus = null; // something happened there
    this.tradeT = 0;
    this.noteT = R(0, 0.6);
    this.cv = null; // cover he is working from
    this.spotShots = 0; // shots fired from where he stands
    this.actT = 0;
    this.flankT = 0;
    this.openT = 0; // how long the man he fights has had him in his sights
    this.breakT = 0; // wants out of there until then
    this.breakCD = 0;
    this.back = null; // where he falls back to
    this.ground = null; // where he fights from
    this.badP = null; // a place that did not work: not there again for a while
    this.badT = 0;
    this.queueT = 0;
    this.queueCD = 0;
  }
  // ---- senses that need time
  listen() {
    const o = this.op,
      now = G.time;
    for (let i = this.ears.length - 1; i >= 0; i--) {
      const e = this.ears[i];
      if (e.at > now) continue;
      this.ears.splice(i, 1);
      if (this.calm) {
        if (e.src?.team !== o.team) G.rescue.heard(this, e);
        continue;
      }
      const loud = e.kind === 'shot' ? 0.5 : 0.25;
      this.alert = Math.min(1, this.alert + loud);
      if (e.src?.team && e.src.team !== o.team) learn(this, e.src, e.p, { err: e.er, conf: e.kind === 'shot' ? 0.8 : 0.6, src: 'hear' });
      else this.sus = { pos: e.p, t: now, kind: e.kind };
      if (e.kind === 'plant' || e.kind === 'defuse') this.objT = now;
      if (!this.target && !this.lockAim) this.glanceT = angleTo(o.eye, e.p, this.glance) ? now + R(0.8, 1.8) : 0;
    }
  }
  // look around for what has changed: holes, boards that are gone, people on the floor
  notice() {
    const o = this.op,
      t = o.team,
      P = team(t);
    for (const h of holes) {
      if (this.seenHoles.has(h) || G.time - h.t > 40 || h.pos.distanceTo(o.eye) > 11) continue;
      if (!G.world.los(o.eye, a.copy(h.pos).lerp(o.eye, 0.15))) continue;
      this.seenHoles.add(h);
      if (t !== 'defend' || this.calm) continue; // boards that are gone: see below. A charge has woken them anyway
      this.sus = { pos: h.pos, t: G.time, kind: 'hole' };
      if (!P.holes.has(h) && h.w > 0.7) {
        P.holes.add(h);
        bark(o, 'hole', h.pos);
      }
    }
    if (t === 'defend' && P.boards)
      for (const [q, on] of P.boards) {
        if (!on || q.barricaded || hyp(q.center, o.pos) > (this.calm ? 5.5 : 9) || Math.abs(q.center.y - o.pos.y) > 2.5) continue;
        if (!G.world.los(o.eye, eyeAt({ center: q.center, floor: q.panel.O[1], y: q.y, kind: q.kind }, a))) continue;
        P.boards.set(q, false);
        if (this.calm) {
          G.rescue.heard(this, { p: q.center.clone(), kind: 'boards' }); // that was shut a minute ago
          continue;
        }
        this.sus = { pos: q.center.clone(), t: G.time, kind: 'boards' };
        bark(o, 'boards', q.sides[q.rooms[0] ? 0 : 1]);
      }
    for (const n of live()) {
      if (n.alive || n.team !== t || this.bodies.has(n) || n === o || !n.ragdoll) continue;
      const p = n.rig.P[0];
      if (p.distanceTo(o.eye) > 9 || !sees(o.eye, a.copy(p).setY(p.y + 0.25))) continue;
      if (this.calm && Math.abs(wrapAngle(Math.atan2(-(p.x - o.pos.x), -(p.z - o.pos.z)) - o.aimY)) > 1.1) continue; // behind his back
      this.bodies.add(n);
      this.alert = 1;
      if (this.calm) G.rescue.wake(this, 'body', p);
      this.sus = { pos: p.clone(), t: G.time, kind: 'body' };
      if (!P.found.has(n)) {
        P.found.add(n);
        bark(o, 'body', p);
      }
    }
  }
  // ---- movement requests
  move(p, speed, o = {}) {
    this.speed = speed;
    this.mo = o;
    const far = !this.hasDest || p.distanceToSquared(this.dest) > (o.loose ?? 0.16);
    if (far) {
      this.dest.copy(p);
      this.hasDest = true;
      this.arrived = false;
      this.ask();
    } else if (!this.req && !this.arrived && ((this.pathV !== nav.version && G.time - this.repT > 0.9) || (!this.path && G.time - this.repT > 0.7)))
      this.ask();
  }
  ask() {
    if (this.req) nav.cancel(this.req);
    this.repT = G.time;
    this.pathV = nav.version;
    const o = this.mo || {};
    this.req = nav.request(this.op.pos, this.dest, {
      team: this.op.team,
      danger: o.danger ?? 1,
      barr: this.op.team === 'defend' ? (G.match.phase === 'prep' ? 70 : 16) : 7,
      vault: o.vault ?? (this.op.team === 'defend' ? 2.5 : 1),
      yard: this.op.team === 'defend' ? (G.match.phase === 'prep' ? 60 : 5) : 0, // nobody cuts across the garden while the house is being closed
      drop: o.drop ?? 1.2,
      noVault: o.noVault,
    });
  }
  stop() {
    this.hasDest = false;
    this.path = null;
    if (this.req) {
      nav.cancel(this.req);
      this.req = null;
    }
    this.speed = 0;
    this.arrived = true;
  }
  kick(k) {
    this.ay.v += R(-1, 1) * k * 14;
    this.ap.v += R(-0.3, 1) * k * 12;
    this.err = Math.min(0.2, this.err + k * 0.25);
  }
  onHurt(h, amt) {
    this.alert = 1;
    if (this.calm) G.rescue.wake(this, 'hurt', h.shooter?.pos);
    this.supp = Math.min(1.6, this.supp + amt / 60);
    this.kick(clamp(amt / 130, 0.06, 0.4));
    this.hurtT = G.time;
    this.rethink = Math.min(this.rethink, 0.06);
    const s = h.shooter;
    if (s && s !== this.op && s.team !== this.op.team) {
      const er = 0.4 + s.pos.distanceTo(this.op.pos) * 0.08;
      learn(this, s, a.set(s.pos.x + R(-er, er), s.pos.y, s.pos.z + R(-er, er)), { err: er, conf: 0.9, src: 'hurt' });
      // a hit tells you the direction, whatever is in between
      if (!this.target) {
        this.glance.copy(a).y += 1.25;
        this.glanceT = G.time + 1.4;
      }
    }
    this.strafeT = 0;
    this.shaken(0.35 + amt / 160);
    bark(this.op, 'hurt');
  }
  // hit, or rounds cracking past: stay in it or get out of there? Cool heads leave early, stubborn ones late
  shaken(k) {
    const o = this.op,
      now = G.time,
      M = G.match,
      n = this.target;
    if (M.phase !== 'action' || now < this.breakCD || now < this.breakT || o.downed || o.stunT > 0 || this.goal?.k === 'fallback') return;
    if ((o.team === 'attack' && M.plant.state !== 'planted' && M.time < 25) || (o.team === 'defend' && M.plant.state === 'planted' && M.plant.timer < 16)) return; // no time left for that
    if (o.job && this.goal?.k === 'defuse') return;
    let us = 1,
      them = 0;
    for (const f of threats(this, 3)) if (f.pos.distanceTo(o.pos) < 16) them++;
    for (const m of live()) if (m !== o && m.team === o.team && standing(m) && m.brain?.target && m.pos.distanceTo(o.pos) < 9) us++;
    const D = n ? n.pos.distanceTo(o.pos) : 9,
      urge =
        k + (1 - o.hp / 100) * 0.5 + this.supp * 0.2 + this.sk.calm * 0.3 - this.nerve * 0.3 + clamp(them - us, -1, 2) * 0.15 - (D < 3 ? 0.6 : 0) - (n && !aimedAt(n, o) ? 0.3 : 0) - (now < this.tradeT ? 0.25 : 0) - (o.team === 'attack' && M.plant.state !== 'planted' ? clamp((65 - M.time) / 45, 0, 1) * 0.4 : 0);
    if (rnd() < urge) {
      this.breakT = now + 1;
      this.back = null;
      this.rethink = 0;
    } else this.breakCD = now + 0.7;
  }
  onStun() {
    if (this.calm) G.rescue.wake(this, 'blast');
    this.target = null;
    this.seen.clear();
    this.kick(0.5);
    this.op.job = null;
    this.task = null;
    bark(this.op, 'stunned');
  }

  perceive(dt) {
    const o = this.op,
      E = o.eye;
    this.light = lightAt(o.pos);
    let best = null,
      bs = -1e9;
    const fwd = d.set(-Math.sin(o.aimY) * Math.cos(o.aimP), Math.sin(o.aimP), -Math.cos(o.aimY) * Math.cos(o.aimP)),
      pl = G.player?.op;
    if (!(this.outT > G.time)) {
      this.outT = G.time + 0.3 + rnd() * 0.2;
      const r = nav.room(o.pos);
      this.out = !r || !!r.outdoor;
    }
    const prep = G.match.phase === 'prep',
      t0 = G.time - (team(o.team).actT || G.time);
    for (const n of live()) {
      if (prep) break;
      if (n.team === o.team || !n.alive || n.civ) {
        if (!n.alive) this.seen.delete(n);
        continue;
      }
      let s = this.seen.get(n);
      if (!s) this.seen.set(n, (s = { aw: 0, vis: false, spotted: false, part: 'chest', t: 0, k: (rnd() * 3) | 0 }));
      chest(n, a);
      b2.copy(a).sub(E);
      const D = b2.length();
      let vis = false;
      if (D < 34) {
        b2.divideScalar(D);
        const dt2 = b2.dot(fwd),
          ang = Math.acos(clamp(dt2, -1, 1)),
          F = this.sk.fov;
        let fk = ang < 0.55 * F ? 1 : ang < 1.05 * F ? 0.62 : ang < 1.65 * F ? (this.calm ? 0.1 : 0.26) : 0;
        if (D < 1.6 && fk < 0.3) fk = 0.3;
        else if (D < 4 && fk < 0.16 && Math.hypot(n.vel.x, n.vel.z) > 1) fk = 0.16;
        if (fk > 0) {
          // one or two rays per look, cycling over body parts
          const pts = ['chest', 'head', 'low'];
          for (let q = 0; q < 2 && !vis; q++) {
            const k = q === 0 && s.vis ? s.part : pts[s.k++ % 3];
            if (k === 'head') {
              c.copy(n.eye);
            } else if (k === 'low') {
              c.set(n.pos.x, n.pos.y + (n.downed ? 0.18 : 0.55), n.pos.z);
            } else c.copy(a);
            if (sees(E, c)) {
              vis = true;
              s.part = k;
            }
          }
          if (vis) {
            const nm = Math.hypot(n.vel.x, n.vel.z),
              L = clamp(0.35 + lightAt(n.pos) * 0.8, 0.4, 1) * lampShown(o, n, D) * (1 - 0.45 * (this.glare || 0));
            const mate = G.squad?.drill?.(o, 'see') || (pl && pl !== n && o.team === pl.team && pl.alive && pl.pos.distanceTo(n.pos) < 13 ? 0.68 : 1);
            s.aw +=
              (dt / this.sk.react) *
              fk *
              clamp(1.25 - D / 34, 0.4, 1.1) *
              (D > 11 ? clamp(1 - (D - 11) * 0.13, 0.12, 1) : 1) *
              (this.out !== (n.brain ? n.brain.out : !nav.room(n.pos)) && D > 4.5
                ? (t0 < 22 ? 0.14 : 0.32) * (G.time - (n.brain?.nextShot || -9) < 0.6 ? 2.4 : 1)
                : 1) *
              L *
              (nm > 1 ? 1.2 : 0.85) *
              (n.crouch > 0.5 ? 0.85 : 1) *
              (this.calm ? G.rescue.eyes(this, n) : 1) *
              (1 + this.alert * 0.6) *
              mate *
              (G.time < this.startle ? 0.35 : 1) *
              (this.arrived && STILL.has(this.goal?.k) && o.vel.lengthSq() < 0.3 ? 1.4 : 1) *
              (s.part === 'chest' ? 1 : 0.75);
          }
        }
      }
      if (!vis) {
        s.aw -= dt * (s.spotted ? 0.55 : 1.4);
        if (s.aw <= 0) {
          s.aw = 0;
          s.spotted = false;
        }
      } else s.aw = Math.min(s.aw, 1.5);
      s.vis = vis;
      if (vis && s.aw >= 1) {
        if (!s.spotted) {
          s.spotted = true;
          nav.addSight(o.team, n.pos, n.yaw);
        }
        if (this.calm) G.rescue.wake(this, 'saw', n.pos);
        learn(this, n, n.pos, { seen: true });
        s.t = G.time;
        if (n.brain?.calm && G.rescue.hush(o, n)) continue; // not before the player does
        const dq = n.downed ? G.downed.threat(this, n, D) : 0; // people on the floor come last, if at all
        if (dq === null) continue;
        const sc =
          dq +
          20 - D +
          (n === this.target ? 4 : 0) +
          (o.lastHit?.shooter === n && G.time - o.lastHit.t < 2 ? 6 : 0) +
          (Math.abs(wrapAngle(Math.atan2(-(o.pos.x - n.pos.x), -(o.pos.z - n.pos.z)) - (n.aimY ?? n.yaw))) < 0.35 ? 3 : 0) + // his muzzle is on me
          (n.job ? 4 : 0) + // on the device or on a body
          (n.brain?.reloadT > 0.4 ? 2 : 0) +
          (live().some(m => m !== o && m.team === o.team && m.alive && m.brain?.target === n) ? 5 * this.sk.coop : 0); // both on the same man
        if (sc > bs) {
          bs = sc;
          best = n;
        }
      }
    }
    this.droneT = null;
    if (o.team === 'defend' && !best) {
      let bd = 12;
      const look = p => {
        const D = p.distanceTo(E);
        if (D > bd) return;
        c.copy(p).y += 0.09;
        b2.copy(c)
          .sub(E)
          .divideScalar(D || 1);
        if (b2.dot(fwd) < 0.35 || !sees(E, c)) return;
        bd = D;
        this.droneT = p;
      };
      const pd = G.gadgets?.drone;
      if (pd?.out && G.player?.op?.team === 'attack') look(pd.pos);
      if (this.droneT && !this.droneS) this.droneS = G.time + R(0.5, 1.1);
    }
    if (!this.droneT) this.droneS = 0;
    if (best !== this.target) {
      if (best) {
        const y = Math.atan2(-(best.pos.x - o.pos.x), -(best.pos.z - o.pos.z)),
          sw = Math.abs(wrapAngle(y - o.aimY));
        this.err = this.sk.e0 * (1 + sw * 0.55) * (1 + this.supp * 0.4) * (this.arrived && sw < 0.3 ? 0.6 : 1);
        this.tp.copy(best.pos);
        this.part = rnd() < this.sk.head ? 'head' : 'chest';
        this.burst = 0;
        const fresh = G.time - (this.seenAny || -9) > 1.2;
        this.fireAt = G.time + (fresh ? this.sk.tell * R(0.85, 1.2) * (this.arrived && sw < 0.3 ? 0.8 : 1) : 0.08) + (G.time - (this.wokeT ?? -9) < 0.3 ? R(0.35, 0.7) : 0); // he was thinking of something else
        if (fresh) {
          this.first = G.time + this.sk.tell + 0.5;
          this.err *= 1.35;
        }
        this.pause = this.fireAt;
        this.strafeT = 0;
        this.rethink = 0;
      } else {
        this.lostT = G.time;
        this.lastT = this.target;
      }
      this.target = best;
    }
  }

  // ---- goal selection: every option gets a score; the current one keeps a little loyalty so bots commit
  think() {
    const o = this.op,
      M = G.match,
      P = plan(o.team),
      opt = [];
    const add = (k, u, data, key) =>
      opt.push({ k, u: u + (this.goal?.k === k && this.goal.key === (key ?? k) ? 0.13 : 0) + rnd() * 0.06, data, key: key ?? k });
    const now = G.time,
      con = known(this, 10),
      age = con ? now - con.t : 99,
      hurt = 1 - o.hp / 100,
      low = o.ammo / (o.stats.mag || 30),
      cd = con ? con.pos.distanceTo(o.pos) : 99,
      sk = this.sk,
      press = o.team === 'attack' && M.plant.state !== 'planted' ? clamp((65 - M.time) / 45, 0, 1) : 0; // the clock is against the attack: less waiting behind things
    if (M.phase === 'end' || M.phase === 'over' || M.phase === 'menu') {
      this.set({ k: 'idle', key: 'idle', data: null });
      return;
    }
    if (this.calm) return G.rescue.think(this);
    if (M.phase === 'prep' && o.team === 'attack') {
      if (!G.squad?.goal?.(this, add)) add('gather', 0.5);
      opt.sort((x, y) => y.u - x.u);
      this.set(opt[0]);
      return;
    }
    if (this.nadeThreat()) add('flee', 1.7, this.flee);
    G.downed?.consider(this, add); // pick up someone who is down
    const far =
      this.target &&
      o.team === 'attack' &&
      this.out &&
      this.squad?.phase === 'approach' &&
      this.target.pos.distanceTo(o.pos) > 8 &&
      !(now - (this.hurtT || -9) < 1.5);
    // out of the line of fire first, everything else after
    if (this.goal?.k === 'fallback' && !this.goal.s.done) add('fallback', 1.42, this.goal.data, this.goal.key);
    else if (now < this.breakT) {
      const q = con && (this.back = seek(this, con, { rad: hurt > 0.5 ? 9 : 7, n: 30, away: true, leash: leashOf(o), min: 0.4 }));
      if (q) add('fallback', 1.42, con, 'fb' + now);
      else this.breakCD = now + 1.2;
      this.breakT = 0;
    }
    if (this.target) add('fight', (far ? 0.42 : 1.12) - (hurt > 0.6 ? 0.2 : 0) - (this.reloadT > 0 ? 0.5 : 0));
    // work from cover: with a man in sight, when hit, when empty
    if ((con && age < 6 && cd < 22) || this.supp > 0.6) {
      const cv = con && cd > 3.6 && !far && this.coverFor(con);
      add(
        'cover',
        cv && (this.target ? this.losing(con, cd) : age < (cv.n < 2 ? 5 : 2.5) && (now - con.seenT < 6 || this.supp > 0.3 || now - (this.hurtT || -9) < 4))
          ? 1.22 + hurt * 0.1 - press * 0.3
          : (this.reloadT > 0 ? 0.95 : 0.12) +
              hurt * 0.55 * (1.3 - this.nerve * 0.4) +
              (now < this.scare ? 0.5 : 0) +
              this.supp * 0.42 * (1.4 - this.nerve * 0.5) +
              (low < 0.15 ? 0.3 : 0) -
              (this.coverT && now - this.coverT < 3 ? 0.5 : 0),
        con,
        con ? 'c' + con.op.id : 'c',
      );
    }
    // one of ours is in a fight and I know where: get a line on that man too. Two rifles on one win, two duels are a coin toss each
    const hot = !this.target && this.fightNear(P);
    if (G.rescue?.quiet && o.team === 'attack' && !this.target && !(now - (this.hurtT || -9) < 4) && G.rescue.hush(o) && G.squad?.goal?.(this, add)) {
      // creeping up on them: nobody goes off on his own because he has heard a cough next door
      opt.sort((x, y) => y.u - x.u);
      this.set(opt.find(q => /^(order|revive|flee)$/.test(q.k)) || opt[0]);
      return;
    }
    if (hot) add('assist', 0.96 - hurt * 0.25 - hot.pos.distanceTo(o.pos) * 0.012 + (this.reloadT > 0 ? -0.4 : 0), hot, 'as' + hot.op.id);
    if (this.target && this.role !== 'anchor' && o.team === 'defend' && cd > 4.5 && M.plant.state !== 'planted' && this.near(7) === 0 && live().filter(m => m.team === 'defend' && standing(m)).length > 1 && this.contactFor > 1.4) add('pull', 1.3);
    if (con && !this.target) {
      const mates = this.near(6.5),
        them = count(this, con.pos, 5, 6),
        adv = clamp(mates + 1 - them, -3, 3),
        rad = radius(con),
        trade = now < this.tradeT && age < 5 && cd < 16;
      const on = live().some(m => m !== o && m.team === o.team && standing(m) && m.brain?.goal?.k === 'hunt' && m.brain.goal.data?.op === con.op) ? 0.22 : 0; // one goes after him, the others keep the angles
      if (trade && !on && !(follows(o) && con.pos.distanceTo(G.player.pos) > 12)) add('hunt', o.team === 'attack' && ahead() ? 0.7 : 0.99, con, con.op.id);
      else if (o.team === 'attack' || this.role === 'roam' || cd < 7 || M.plant.state === 'planted') {
        const cr = nav.room(con.pos);
        if (o.team === 'attack' || (cr && !cr.outdoor)) add('hunt', (o.team === 'attack' && (M.plant.state === 'planted' || ahead()) ? 0.2 : 0.44) + this.aggr * 0.2 + adv * 0.07 - age * 0.045 - cd * 0.012 - rad * 0.02 - hurt * 0.3 - on, con, con.op.id);
      }
      // hold the way he has to come, but not for ever and not in the middle of a lawn
      if (follows(o)) {
        // with the player: not back to his heels while they are still about, but to a place of his own that looks their way
        if (age < 7 && cd < 17 && con.pos.distanceTo(G.player.pos) < 18) add('angle', 0.97, con, con.op.id);
      } else if (now > (this.angleCD || 0) && cd < (this.out ? 10 : 15)) add('angle', 0.6 + (1 - this.aggr) * 0.18 - age * 0.05 - rad * 0.02, con, con.op.id);
      if (now > this.flankT && age < 7 && cd > 4 && hurt < 0.6 && (this.goal?.k === 'flank' || this.canFlank(con, P))) add('flank', 1.26, con, con.op.id);
      if (o.team === 'defend' && them >= 2 && mates === 0 && cd < 9 && age < 4 && M.plant.state !== 'planted' && this.role !== 'anchor') add('pull', 1.02);
    }
    if (this.sus && !con && now - this.sus.t < 9 && this.sus.pos.distanceTo(o.pos) < 9 && (o.team === 'defend' ? M.phase === 'action' : this.sus.kind !== 'blast')) add('check', 0.6 - (now - this.sus.t) * 0.02, this.sus, 'sus' + this.sus.t.toFixed(1));
    if (!G.squad?.goal?.(this, add)) o.team === 'attack' ? this.attackGoals(add, P, M) : this.defendGoals(add, P, M); // orders come first
    opt.sort((x, y) => y.u - x.u);
    if (opt.length) this.set(opt[0]);
    else this.set({ k: 'idle', key: 'idle' });
    void sk;
  }
  // a fact about an enemy that a teammate within reach is shooting at right now
  fightNear(P) {
    const o = this.op,
      now = G.time;
    if (o.hp < 25 || G.match.phase !== 'action') return null;
    let best = null,
      bd = this.role === 'anchor' && G.match.plant.state !== 'planted' ? 10 : 17;
    for (const m of live()) {
      if (m === o || m.team !== o.team || !standing(m)) continue;
      const t = m.isPlayer ? null : m.brain?.target;
      if (m.isPlayer ? now - (m.shotT || -9) > 1.2 : !t) continue;
      for (const k of this.mem.values()) {
        if (t ? k.op !== t : k.pos.distanceTo(m.pos) > 14) continue;
        if (!standing(k.op) || now - k.t > 2.5) continue;
        if (live().filter(q => q !== o && q !== m && q.team === o.team && standing(q) && (q.brain?.target === k.op || (q.brain?.goal?.k === 'assist' && q.brain.goal.data?.op === k.op))).length > 0) continue; // two on one man will do, a crowd only gets in its own way
        const D = k.pos.distanceTo(o.pos) + Math.abs(k.pos.y - o.pos.y) * 3;
        if (D < bd) {
          bd = D;
          best = k;
          this.helpM = m;
        }
      }
    }
    void P;
    return best;
  }
  // is standing here and shooting a bad idea? Hurt more than he is, outnumbered, or a long way off with his muzzle on me
  losing(con, D) {
    const o = this.op,
      n = this.target;
    if (n && busy(n)) return false; // on his knees with both hands full: now or never
    if (this.goal?.k === 'cover') return true; // no turning back half way
    if (!n || !aimedAt(n, o)) return false; // he has not seen me: take the shot
    if (n.brain?.reloadT > 0.5) return false;
    let them = 0,
      us = 1;
    for (const k of this.mem.values()) if (standing(k.op) && G.time - k.seenT < 1.5) them++;
    for (const m of live()) if (m !== o && m.team === o.team && standing(m) && m.brain?.target === n) us++;
    return this.openT > 0.55 + this.nerve * 0.5 || us < 2 || o.hp < 65 || them >= us || o.ammo < 5; // alone it is an even trade at best: play for time until somebody comes
  }
  near(rad) {
    let n = 0;
    for (const m of live()) if (m !== this.op && m.team === this.op.team && standing(m) && Math.abs(m.pos.y - this.op.pos.y) < 2 && m.pos.distanceTo(this.op.pos) < rad) n++;
    return n;
  }
  // cover within a few steps with a place to peek from, remembered while the threat stays put
  coverFor(con) {
    const o = this.op,
      now = G.time,
      c0 = this.cv;
    if (c0 && c0.on === con.op && now < c0.end && c0.th.distanceTo(con.pos) < 3 && c0.n < 3) return c0;
    if (now < (this.cvT || 0)) return null;
    this.cvT = now + 0.8;
    this.cv = null;
    if (rnd() > this.sk.calm + 0.25) return null;
    const c1 = this.groundFor(con, { rad: 5.5, n: 24 });
    if (!c1 || !c1.peeks.length) return null;
    return this.workFrom(c1, con);
  }
  // the place he has picked stays his while it hides him from that man: changing his mind does not send him across the room again
  groundFor(con, opt) {
    const o = this.op,
      now = G.time,
      le = leashOf(o),
      bad = now < this.badT ? this.badP : null,
      q = this.ground;
    if (q && now < q.end && q.con === con.op && q.th.distanceTo(con.pos) < 3.5 && !(bad && hyp(bad, q.pos) < 1.8) && !(le && hyp(le.p, q.pos) > le.r + 1) && !G.world.los(a.copy(con.pos).setY(con.pos.y + 1.55), b2.copy(q.pos).setY(q.pos.y + 1))) return q;
    this.ground = null;
    const c1 = seek(this, con, { ...opt, leash: le, bad });
    if (!c1) return null;
    claim(this, c1.pos, 8);
    return (this.ground = Object.assign(c1, { con: con.op, th: con.pos.clone(), end: now + 12 }));
  }
  // this is his cover now, and nobody else's
  workFrom(c1, con) {
    claim(this, c1.pos, 8);
    return (this.cv = { pos: c1.pos, peeks: c1.peeks, low: c1.low, on: con.op, th: con.pos.clone(), n: 0, end: G.time + 16 });
  }
  // nearest spot with a clear line to where he is, rather from another side than our man
  lineOn(n, mate) {
    const o = this.op,
      e1 = a.copy(n.pos).setY(n.pos.y + 1).clone(),
      r0 = nav.room(n.pos)?.id,
      y0 = mate ? Math.atan2(mate.pos.x - n.pos.x, mate.pos.z - n.pos.z) : 0,
      others = taken(o);
    if (!r0) return null;
    let best = null,
      bs = 15;
    for (const id of new Set([r0, ...gatesOf(r0).flatMap(g => g.rooms)])) {
      if (!id) continue;
      for (const q of survey.spots.get(id) || []) {
        const D = q.pos.distanceTo(n.pos),
          T = q.pos.distanceTo(o.pos) + Math.abs(q.pos.y - o.pos.y) * 2;
        if (D < 2.5 || D > 10 || q.door) continue;
        const w = mate ? Math.abs(wrapAngle(Math.atan2(q.pos.x - n.pos.x, q.pos.z - n.pos.z) - y0)) : 0;
        let v = T - Math.min(1.6, w) * 1.4;
        for (const z of others) v += Math.max(0, 2.4 - hyp(z, q.pos)) * 1.6;
        if (v < bs && G.world.los(b2.copy(q.pos).setY(q.pos.y + 1.5), e1)) {
          bs = v;
          best = q.pos;
        }
      }
    }
    return best && best.clone();
  }
  // somebody else has his attention and there is a way round to his side
  canFlank(con, P) {
    const f = P.flank.get(con.op);
    if (f && f.by !== this.op && standing(f.by) && G.time - f.t < 9) return false;
    let mate = null;
    for (const m of live())
      if (m !== this.op && m.team === this.op.team && standing(m) && m.pos.distanceTo(con.pos) < 14 && (m.isPlayer ? G.time - (m.shotT || -9) < 3 : m.brain?.target === con.op || (m.brain?.goal?.data?.op === con.op && /cover|angle|fight/.test(m.brain.goal.k)))) mate = m;
    if (!mate) return false;
    if (this.flankTry !== con.op.id + '|' + (G.time >> 2)) {
      this.flankTry = con.op.id + '|' + (G.time >> 2);
      this.flankOk = rnd() < this.sk.coop && !!(this.flankAt = this.sideOf(con, mate));
    }
    return this.flankOk;
  }
  // a spot that sees him from well off the line our man is on
  sideOf(con, mate) {
    const y0 = Math.atan2(mate.pos.x - con.pos.x, mate.pos.z - con.pos.z),
      r0 = nav.room(con.pos)?.id,
      e = con.pos.clone().setY(con.pos.y + 1.1),
      le = follows(this.op) ? { p: G.player.pos, r: 10 } : null;
    if (!r0) return null;
    let best = null,
      bs = 14;
    for (const r of new Set([r0, ...gatesOf(r0).flatMap(g => g.rooms)])) {
      if (!r) continue;
      for (const q of survey.spots.get(r) || []) {
        const D = q.pos.distanceTo(con.pos);
        if (D < 2 || D > 9 || Math.abs(q.pos.y - con.pos.y) > 1 || (le && hyp(le.p, q.pos) > le.r)) continue;
        const w = Math.abs(wrapAngle(Math.atan2(q.pos.x - con.pos.x, q.pos.z - con.pos.z) - y0));
        if (w < 1) continue;
        const s = q.pos.distanceTo(this.op.pos) - w * 1.6 + rnd() * 2;
        if (s < bs && G.world.los(a.copy(q.pos).setY(q.pos.y + 1.5), e)) {
          bs = s;
          best = q.pos;
        }
      }
    }
    return best;
  }
  set(g) {
    if (this.goal && this.goal.k === g.k && this.goal.key === g.key) {
      return;
    }
    if (this.goal?.k === 'task' && this.task) {
      this.task.by = null;
      this.task = null;
    }
    this.op.job = null;
    this.goal = g;
    g.t = G.time;
    g.s = {};
    this.arrived = false;
    this.watch = null;
    this.op.state = g.k;
    debug.goals[g.k] = (debug.goals[g.k] || 0) + 1;
  }
  attackGoals(add, P, M) {
    const S = this.squad,
      now = G.time;
    if (G.rescue?.on) return G.rescue.lead2(this, add);
    if (!S) return add('idle', 0.1);
    const pl = M.plant;
    if (standing(S.escort) && pl.state !== 'planted') {
      const e2 = S.escort,
        idle = now - (S.moveT || now);
      if (!S.eP) {
        S.eP = e2.pos.clone();
        S.moveT = now;
      }
      if (S.eP.distanceTo(e2.pos) > 1.5) {
        S.eP.copy(e2.pos);
        S.moveT = now;
      }
      if (idle < 14 && M.time > 40) {
        add('escort', 0.5, e2);
        return;
      }
    }
    if (pl.state === 'planted') {
      if (now - (this.objT || -9) < 7 && this.op.pos.distanceTo(pl.pos) < 16) add('deny', 1.0);
      return add('post', 0.64);
    }
    const ph = S.phase;
    if (ph === 'approach' || ph === 'breach') add('stack', 0.5, S, 'stack' + S.id);
    else if (ph === 'advance' || ph === 'stage') add('stage', 0.52, S, 'stage' + S.id);
    else add('clear', 0.5, S);
    if (ph === 'assault' || M.time < 45 || (inSite(this.op.pos) && this.op.pos.y - M.site.plant[0][1] < 1)) {
      // the device wins rounds: the man nearest to a place for it goes as soon as nobody is known to be right there,
      // sooner when the clock runs, and the others stop hunting and watch the ways in for him
      const far = o => Math.min(...M.site.plant.map(q => Math.hypot(q[0] - o.pos.x, q[2] - o.pos.z) + Math.abs(q[1] - o.pos.y) * 3));
      let who = P.planter;
      if (!who || !standing(who) || !who.brain || bound(who) || (who.job !== 'plant' && now > (P.planterT || 0))) {
        P.planterT = now + 3;
        let bd = 1e9;
        who = null;
        for (const o of live())
          if (standing(o) && o.team === 'attack' && o.brain && !bound(o)) {
            const D = far(o) + (o === P.planter ? -2.5 : 0) + (o.brain.target ? 6 : 0);
            if (D < bd) {
              bd = D;
              who = o;
            }
          }
        P.planter = who;
      }
      const D = who ? far(who) : 99,
        rush = clamp((60 - M.time) / 60, 0, 1) + (M.time < 30 ? 0.3 : 0);
      if (who === this.op) {
        const at = c.set(...M.site.plant.reduce((p, q) => (Math.hypot(q[0] - who.pos.x, q[2] - who.pos.z) < Math.hypot(p[0] - who.pos.x, p[2] - who.pos.z) ? q : p)));
        at.y += 0.7;
        let hot = 0;
        for (const k of this.mem.values())
          if (standing(k.op) && now - k.t < PLANT.fresh && k.pos.distanceTo(at) < 14) hot += G.world.los(a.copy(k.pos).setY(k.pos.y + 1.4), at) ? PLANT.hot : k.pos.distanceTo(at) < PLANT.near ? PLANT.warm : 0;
        add('plant', clamp(PLANT.want + (D < PLANT.reach ? PLANT.close : 0) + (now - S.t) * 0.01 - hot + rush + (ahead() ? 0.3 : 0) + (who.job === 'plant' ? 0.12 : 0), 0, 1.3), null);
      } else if (who && who.brain.goal?.k === 'plant' && D < 8 && who.pos.distanceTo(this.op.pos) < 16) add('post', 0.84);
      else if (who && ahead()) add('post', 0.62); // watch his back
    }
  }
  defendGoals(add, P, M) {
    const pl = M.plant,
      o = this.op,
      now = G.time;
    if (M.phase === 'prep') {
      const k = this.task || this.claim(P);
      if (k) return add('task', 0.9, k, k);
      return add('hold', 0.5, null);
    }
    if (pl.state === 'planted') {
      let who = P.defuser;
      const D = o.pos.distanceTo(pl.pos);
      if (!who || !standing(who) || who.stunT > 0) {
        let bd = 1e9;
        for (const o2 of live())
          if (standing(o2) && o2.brain && o2.team === 'defend' && !bound(o2)) {
            const q = o2.pos.distanceTo(pl.pos);
            if (q < bd) {
              bd = q;
              who = o2;
            }
          }
        P.defuser = who;
      }
      const tl = pl.timer ?? 30,
        need = 6.5 + D / (3.6 * PACE); // disarming and the way there
      if (who === o && (P.retake?.go || tl < need + 3)) add('defuse', 0.7 + (tl < need + 7 ? 0.35 : 0) + (tl < need + 3 ? 0.4 : 0) - count(this, pl.pos, 8, 4) * 0.12);
      return add('retake', 0.62 + (D > 6 ? 0.1 : 0));
    }
    if (G.rescue?.on && G.rescue.goals(this, add)) return;
    let hot = 0;
    for (const k of this.mem.values()) if (standing(k.op) && now - k.t < 6 && inSite(k.pos)) hot++;
    if (now - (this.objT || -9) < 7) add('deny', 0.98); // I heard them planting
    else if ((hot || M.time < 25) && !inSite(o.pos)) add('retake', 0.72);
    if (this.role === 'roam' && o.hp < 50) {
      this.role = 'anchor';
      repost(P, o, M.site, 'hurt');
    }
    if (this.role === 'roam') add('roam', 0.5);
    else add('hold', 0.5);
  }
  claim(P) {
    if (!P.tasks || G.match.time < 4.5) return null;
    let best = null,
      bs = -1e9;
    for (const t of P.tasks) {
      if (t.done || t.by) continue;
      if (t.kind === 'reinforce' && (G.match.reinforceLeft?.defend ?? 9) <= 0) continue;
      if ((t.kind === 'mine' || t.kind === 'wire') && !(this.op.gear?.[t.kind] > 0)) continue;
      const D = hyp(t.pos, this.op.pos) + Math.abs(t.pos.y - this.op.pos.y) * 3;
      const back = t.away ? hyp(t.pos, a.set(...G.match.site.defend[0])) + Math.abs(t.pos.y - G.match.site.defend[0][1]) * 3 : 0;
      if ((D + back) / (3.3 * PACE) + t.dur > G.match.time - 2) continue; // done, and back at a post, when they come
      const s = t.pr * 0.8 - D * 0.55;
      if (s > bs) {
        bs = s;
        best = t;
      }
    }
    if (best) {
      best.by = this.op;
      this.task = best;
    }
    return best;
  }
  nadeThreat() {
    for (const p of G.gadgets?.projectiles || [])
      if (
        (p.kind === 'frag' || p.kind === 'impact') &&
        p.pos.distanceTo(this.op.pos) < 5 &&
        p.t > 0.35 &&
        G.world.los(this.op.eye, a.copy(p.pos).setY(p.pos.y + 0.1))
      ) {
        this.flee = p.pos;
        return true;
      }
    return false;
  }

  // ---- goal behaviours (run every frame; they only set intentions)
  run(dt) {
    const o = this.op,
      g = this.goal,
      M = G.match;
    if (!g) return;
    const s = g.s;
    this.wantC = 0;
    o.wantLean = 0;
    let k = g.k;
    this.careful = false;
    this.slice = false;
    o.ready = 1;
    o.high = 0;
    const W = 3.1,
      RUN = 5.1,
      SN = 1.7;
    if (k === 'idle') {
      this.stop();
      if ((s.t = (s.t ?? R(0.5, 2)) - dt) < 0) {
        s.t = R(1.5, 4);
        s.c = rnd() < 0.25;
        const an = o.yaw + R(-1.1, 1.1);
        this.watch = (this.watch || new V()).set(o.pos.x - Math.sin(an) * 6, o.pos.y + 1.5, o.pos.z - Math.cos(an) * 6);
      }
      this.wantC = s.c ? 1 : 0;
      this.relax = true;
      return;
    }
    this.relax = false;
    if (k === 'revive') return G.downed.run(this, g, dt);
    if (k === 'order') return G.squad.run(this, dt);
    if (k === 'calm' || k === 'chase' || k === 'cut' || k === 'free' || k === 'lead') return G.rescue.run(this, k, dt);
    if (k === 'gather') {
      // outside, weapons cold: get low behind something and look at the house through the tablet (scan)
      if (!s.p) {
        const h = nav.roomById(siteRooms()[0]),
          th = new V((h.min[0] + h.max[0]) / 2, o.pos.y + 1.5, (h.min[2] + h.max[2]) / 2),
          cv = nav.cover(o.pos, th, {
            team: 'attack',
            rad: 4.5,
            peek: false,
            n: 18,
            avoid: live()
              .filter(q => q !== o && q.team === o.team)
              .map(q => q.brain?.goal?.s?.p || q.pos),
          });
        s.p = cv ? cv.pos : o.pos.clone();
        s.low = cv ? cv.low : rnd() < 0.4;
        s.go = G.time + R(0.4, 2.5);
        s.th = th;
      }
      if (G.time > s.go) this.move(s.p, 2.6);
      if (this.arrived || o.pos.distanceTo(s.p) < 0.4) {
        this.wantC = s.low ? 1 : 0;
        if (o.job !== 'scan') {
          if ((s.t = (s.t ?? 0) - dt) < 0) {
            s.t = R(1.8, 4.2);
            const w = pick(nav.openings.filter(q => q.outside && q.center.distanceTo(o.pos) < 24)),
              mate = rnd() < 0.3 && pick(live().filter(q => q !== o && q.team === o.team && q.pos.distanceTo(o.pos) < 6));
            this.watch = mate ? mate.eye.clone() : w ? w.center.clone().setY(w.center.y + 1) : s.th.clone();
          }
          if ((this.gearT -= dt) < 0) {
            this.gearT = R(7, 14);
            o.rig.play('reload', 1.9);
          }
        }
      }
      return;
    }
    if (k === 'flee') {
      if (!s.p) {
        let bd = -1;
        for (let q = 0; q < 14; q++) {
          const an = rnd() * 6.283,
            i = nav.cell(a.set(o.pos.x + Math.cos(an) * 5, o.pos.y, o.pos.z + Math.sin(an) * 5), 2);
          if (i < 0) continue;
          nav.pos(i, b2);
          const v = b2.distanceTo(g.data) + (G.world.los(g.data, c.copy(b2).setY(b2.y + 0.8)) ? 0 : 5);
          if (v > bd) {
            bd = v;
            s.p = b2.clone();
          }
        }
        bark(o, 'grenade');
      }
      if (s.p) this.move(s.p, RUN);
      if (G.time - g.t > 1.8) this.rethink = 0;
      return;
    }
    if (k === 'fallback') {
      // back out of sight, still shooting if he can be seen; head down, fresh magazine, a breath, and then a look from there
      const q = (s.q ||= this.back),
        now = G.time;
      if (!q) {
        s.done = true;
        this.rethink = 0;
        return;
      }
      if (!s.w) {
        s.w = new V();
        s.t = R(0.7, 1.7) + (1 - o.hp / 100) * 1.6;
        claim(this, q.pos, 6);
        this.cv = null;
        if (this.near(12) > 0) bark(o, 'fallback');
        // whoever is near and knows where the shooter is keeps him busy
        for (const m of live()) if (m !== o && m.brain instanceof Brain && m.team === o.team && standing(m) && m.pos.distanceTo(o.pos) < 12) m.brain.suppT = Math.min(m.brain.suppT || 0, now + R(0.1, 0.4));
        if (g.data && o.gear?.smoke > 0 && hyp(g.data.pos, o.pos) > 4 && hyp(q.pos, o.pos) > 2 && rnd() < 0.5) use(o, 'smoke', { target: o.pos.clone().lerp(g.data.pos, 0.25) });
      }
      const hid = this.arrived || hyp(o.pos, q.pos) < 0.35;
      if (g.data) this.watch = angleTo(o.eye, g.data.pos, s.w) || s.w.copy(g.data.pos).setY(g.data.pos.y + 1.25);
      this.move(q.pos, this.target ? 3.9 : RUN, { danger: 1.6 });
      if (!hid) {
        if (now - g.t > 4) s.done = true;
        return;
      }
      this.wantC = q.low || this.supp > 0.5 ? 1 : 0;
      if (o.ammo < (o.stats.mag || 30) * 0.7) this.reload();
      if ((s.t -= dt) > 0 || this.reloadT > 0.3) {
        // he came after me, or that was no cover at all
        if (this.target && aimedAt(this.target, o) && (s.seen = (s.seen || 0) + dt) > 0.25) s.t = 0;
        else return;
      }
      s.done = true;
      this.breakCD = now + R(2.5, 5);
      if (g.data) {
        this.ground = Object.assign(q, { con: g.data.op, th: g.data.pos.clone(), end: now + 12 });
        if (q.peeks.length) this.workFrom(q, g.data);
      }
      this.rethink = 0;
      return;
    }
    if (k === 'fight') {
      const n = this.target;
      if (!n) return;
      const D = n.pos.distanceTo(o.pos),
        y = Math.atan2(-(n.pos.x - o.pos.x), -(n.pos.z - o.pos.z));
      if ((this.strafeT -= dt) <= 0) {
        const q = rnd(),
          onMe = aimedAt(n, o),
          help = live().some(m => m !== o && m.team === o.team && m.brain?.target === n);
        this.strafeT = R(0.4, 1);
        s.crouch = q < 0.16 && D > 4;
        if (D > 12 && rnd() < 0.3 && !(this.coverT && G.time - this.coverT < 4)) {
          this.scare = G.time + 1.6;
          this.rethink = 0;
        }
        if (D < 1.4) s.mode = 'back';
        else if (!onMe && rnd() < 0.3 + this.sk.calm * 0.6) s.mode = 'still'; // he has not seen me: a steady shot beats dancing
        else if (help && o.hp > 60 && D > 4 && D < 10 && rnd() < this.sk.coop * 0.2) s.mode = 'wide'; // two against one: open the angle
        else if (q > 0.55 && D > 4) {
          // down on one knee and steady: smaller to hit, better aim
          s.mode = 'still';
          s.crouch = q > 0.72;
        } else s.mode = q < 0.1 ? 'still' : 'side';
        this.strafe = rnd() < 0.5 ? -1 : 1;
        if (G.time - Math.max(g.t, this.shotAt || 0) > 2.5 && this.reloadT <= 0) s.mode = 'wide'; // he sees him and has no shot: a different angle, not more waiting
        // shoulder to shoulder is one target: whoever can, opens the distance
        const m = nearestMate(o, 2.6);
        if (m && D > 2) {
          const sd = (o.pos.x - m.pos.x) * Math.cos(y) - (o.pos.z - m.pos.z) * Math.sin(y);
          if (m.id < o.id || m.isPlayer || rnd() < 0.4) {
            s.mode = 'side';
            s.crouch = false;
            this.strafe = sd >= 0 ? 1 : -1;
          }
        }
      }
      this.stop();
      this.wantC = s.crouch || G.time < this.duckT ? 1 : 0;
      const fx = -Math.sin(y),
        fz = -Math.cos(y);
      let mx = 0,
        mz = 0;
      if (s.mode === 'side') {
        mx = -fz * this.strafe;
        mz = fx * this.strafe;
      } else if (s.mode === 'wide') {
        mx = -fz * this.strafe * 0.85 + fx * 0.5;
        mz = fx * this.strafe * 0.85 + fz * 0.5;
      } else if (s.mode === 'push') {
        mx = fx;
        mz = fz;
      } else if (s.mode === 'back') {
        mx = -fx;
        mz = -fz;
      }
      const sp = s.mode === 'still' ? 0 : s.crouch ? 1.1 : s.mode === 'wide' ? 2.3 : 1.9;
      if (sp) {
        const i = nav.cell(a.set(o.pos.x + mx * 0.55, o.pos.y, o.pos.z + mz * 0.55), 0);
        if (i < 0) {
          this.strafe *= -1;
          if (s.mode !== 'side') s.mode = 'side';
        } else {
          this.direct = this.direct || new V();
          this.direct.set(mx * sp, 0, mz * sp);
          this.directT = 2;
        }
      }
      return;
    }
    if (k === 'cover') {
      const con = g.data,
        now = G.time;
      if (!s.asked) {
        s.asked = true;
        this.coverT = now;
        const th = con?.pos || this.glance,
          cv = con && this.cv && this.cv.on === con.op ? this.cv : null,
          c1 = cv || (con ? this.groundFor(con, { rad: 7 }) : nav.cover(o.pos, th, { team: o.team, rad: 6.5, avoid: taken(o) }));
        s.c = c1 && { pos: c1.pos, peeks: c1.peeks || (c1.peek ? [c1.peek] : []), low: c1.low };
        if (s.c && !cv) claim(this, s.c.pos, 8);
        s.k = (rnd() * 2) | 0;
        s.cv = cv;
        s.th = th.clone();
        s.w = new V();
        s.ph = 'in';
        s.t = R(0.25, 0.7);
        s.n = 0;
        s.dry = 0;
      }
      if (!s.c) {
        this.wantC = 1;
        if (now - g.t > 0.8) this.rethink = 0;
        return;
      }
      if (con && standing(con.op) && now - con.t < 6) s.th.copy(con.pos);
      this.watch = angleTo(o.eye, s.th, s.w) || s.w.copy(s.th).setY(s.th.y + 1.25);
      const hid = this.arrived || hyp(o.pos, s.c.pos) < 0.35,
        empty = o.ammo < (o.stats.mag || 30) * 0.45;
      if (s.ph === 'in') {
        this.move(s.c.pos, this.target ? 3.3 : RUN, { danger: 1.4 });
        if (!hid) return;
        this.wantC = s.c.low || s.dip ? 1 : 0;
        if (empty) this.reload();
        else if (o.ammo < o.stats.mag * 0.6 && !this.target) this.reload();
        if (this.reloadT > 0 || this.supp > 0.95) return;
        if ((s.t -= dt) > 0) return;
        if (!s.c.peeks.length || (o.hp < 32 && s.n > 0 && this.near(9) > 0)) {
          // too hurt to look again while others can
          if (now - g.t > R(3, 5)) this.leave(s);
          return;
        }
        s.ph = 'out';
        s.t = R(1.1, 2.1);
        s.hit = false;
        s.dip = rnd() < 0.35; // not always at the same height
        if (rnd() < 0.65) s.k++; // nor on the same side
        s.p = s.c.peeks[s.k % s.c.peeks.length];
        s.lean = rnd() < 0.5 ? 1 : -1;
        this.err = Math.min(this.err, this.sk.e0 * 0.55); // the muzzle was already there
        return;
      }
      // out: a short look, then back before he has settled on me
      if (s.c.low) this.wantC = 0;
      else {
        this.move(s.p, 2.6, { danger: 0, loose: 0.02 });
        this.wantC = s.dip ? 1 : 0;
        if (this.arrived) o.wantLean = 0;
      }
      if (this.target) s.hit = true;
      else if (con && now - con.t > 0.6) this.trySupp(con);
      if (this.target && !aimedAt(this.target, o)) s.t = Math.max(s.t, 0.4); // he is looking elsewhere: keep at it
      if ((s.t -= dt) <= 0 || empty || (o.lastHit && now - o.lastHit.t < 0.25 && s.t < 0.9)) {
        s.ph = 'in';
        s.t = R(0.35, 1.5) * (0.7 + this.nerve * 0.4); // he must not know when
        s.n++;
        if (s.cv) s.cv.n = s.n;
        if (!s.hit) s.dry++;
        this.arrived = false;
        if (s.dry >= 2 || s.n >= 3) this.leave(s);
      }
      return;
    }
    if (k === 'angle') {
      // hold the way he has to come through, for a while
      const n = g.data;
      s.w ||= new V();
      if (!s.end) {
        s.end = G.time + 2.5 + this.sk.calm * 7 + rnd() * 3;
        s.c = rnd() < 0.4;
        s.l = rnd() < 0.5 ? pick([-1, 1]) : 0;
        // not from the middle of the floor, and not beside one of ours: behind something with a view of him, a look now and then
        s.c1 = this.groundFor(n, { rad: follows(o) ? 7 : 4.5, n: 26 });
        if (s.c1) claim(this, s.c1.pos, 10);
        s.out = false;
        s.pt = R(0.3, 1.2);
        s.th = n.pos.clone();
      }
      const q1 = s.c1;
      if (q1) {
        const at = s.out && q1.peeks.length && !q1.low ? q1.peeks[s.k % q1.peeks.length] : q1.pos;
        this.move(at, s.out ? 2.4 : 3.6, { danger: 0.8, loose: 0.02 });
        s.c = q1.low ? !s.out : s.out && s.dip;
        s.l = 0;
        if ((this.arrived || hyp(o.pos, at) < 0.3) && (s.pt -= dt) < 0 && this.reloadT <= 0) {
          s.out = !s.out && q1.peeks.length > 0;
          if (s.out) {
            s.k = (s.k || 0) + (rnd() < 0.6 ? 1 : 0);
            s.dip = rnd() < 0.3;
          }
          s.pt = s.out ? R(1, 2.2) : R(0.6, 2);
          this.arrived = false;
        }
        if (n.pos.distanceTo(s.th) > 4) s.end = 0; // he is somewhere else by now
      } else this.stop();
      this.watch = angleTo(o.eye, n.pos, s.w) || s.w.copy(n.pos).setY(n.pos.y + 1.25);
      this.wantC = s.c ? 1 : 0;
      o.wantLean = s.l * (Math.sin(G.time * 1.6 + this.ex) > -0.1 ? 1 : 0);
      if (o.ammo < o.stats.mag * 0.4 && G.time - n.t > 2) this.reload();
      this.tryWall(n);
      this.tryNade(n);
      this.trySupp(n);
      if (G.time > s.end || (this.supp > 0.7 && !this.target)) {
        if (follows(o)) s.end = 0;
        else this.angleCD = G.time + R(3, 6);
        this.rethink = 0;
      }
      return;
    }
    if (k === 'hunt') {
      const n = g.data,
        bold = G.time < this.tradeT;
      if (bold && !s.said) {
        s.said = true;
        bark(o, 'trade');
      }
      if (!s.look) {
        this.move(n.pos, bold ? 3.9 : G.time - n.t < 1.5 && this.aggr > 0.6 ? W + 0.5 : W * 0.8, { danger: bold ? 0.3 : 0.9, loose: 1.2 });
        this.careful = true;
        this.slice = !bold;
        this.tryNade(n);
        this.tryWall(n);
        const D = o.pos.distanceTo(n.pos);
        if (this.arrived || D < 0.9 || (D < 4 && G.time - n.seenT > 0.6 && sees(o.eye, a.copy(n.pos).setY(n.pos.y + 0.9)))) {
          // he is not where I thought. Check the places in here that cannot be seen from where I stand
          s.look = this.corners4(n.pos);
          s.i = 0;
          n.t -= 3;
        }
        return;
      }
      const p = s.look[s.i];
      if (!p) {
        if (G.time - n.t > 1.5) this.mem.delete(n.op);
        if (!s.over) bark(o, 'lost', n.pos);
        s.over = true;
        this.rethink = 0;
        return;
      }
      this.move(p, 2.1, { danger: 0.6 });
      this.careful = true;
      if (this.arrived || (hyp(o.pos, p) < 2.6 && G.world.los(o.eye, a.copy(p).setY(p.y + 0.9)))) {
        s.i++;
        this.arrived = false;
      }
      return;
    }
    if (k === 'assist') {
      const n = g.data;
      if (!s.p || (G.time > s.pt && n.pos.distanceTo(s.th) > 2.5)) {
        s.pt = G.time + 1.2;
        s.th = n.pos.clone();
        s.p = this.lineOn(n, this.helpM) || n.pos.clone();
        s.w = new V();
      }
      const D = hyp(o.pos, s.p);
      this.move(s.p, D > 5 ? 4.4 : 3, { danger: 0.6, loose: 0.3 });
      this.careful = false;
      this.watch = angleTo(o.eye, n.pos, s.w) || s.w.copy(n.pos).setY(n.pos.y + 1.2);
      if (this.arrived && (s.t = (s.t || 0) + dt) > 0.8) {
        s.t = 0;
        this.move(n.pos, 2.6, { danger: 0.6 });
        s.p.copy(n.pos);
      }
      return;
    }
    if (k === 'flank') {
      const n = g.data,
        P = team(o.team);
      if (!s.p) {
        s.p = this.flankAt?.clone();
        if (!s.p) return void (this.rethink = 0);
        P.flank.set(n.op, { by: o, t: G.time });
        bark(o, 'flank', s.p);
        this.flankT = G.time + 14;
      }
      P.flank.get(n.op).t = G.time;
      const D = hyp(o.pos, s.p);
      this.move(s.p, D > 6 ? 4 : 2.4, { danger: 3, noVault: true });
      this.careful = D < 6;
      if (this.arrived || G.time - g.t > 13) {
        this.tradeT = G.time + 3; // now go for him
        this.rethink = 0;
        this.goal.key = 'x';
      }
      return;
    }
    if (k === 'pull') {
      // outnumbered: back to the others, to a spot they do not know
      if (!s.p) {
        const q = repost(team(o.team), o, M.site, 'known');
        s.p = q?.pos || o.pos.clone();
        this.role = 'anchor';
        bark(o, 'fallback');
      }
      this.move(s.p, 4.6, { danger: 2.5 });
      if (this.arrived || G.time - g.t > 7) this.goal.key = 'x';
      return;
    }
    if (k === 'check') {
      const q = g.data;
      if (!s.p) {
        const i = nav.cell(a.copy(q.pos), 6);
        s.p = i >= 0 ? nav.pos(i) : o.pos.clone();
        s.w = new V();
      }
      const D = hyp(o.pos, q.pos),
        vis = D < 7 && G.world.los(o.eye, a.copy(q.pos).lerp(o.eye, 0.12));
      if (vis) this.stop();
      else this.move(s.p, 2, { danger: 1 });
      this.careful = true;
      this.watch = angleTo(o.eye, q.pos, s.w) || q.pos;
      if (vis && (s.t = (s.t || 0) + dt) > 1.6 + this.sk.calm) this.sus = null;
      if (G.time - g.t > 7) this.sus = null;
      return;
    }
    if (k === 'deny') {
      // somebody is on the device right now: get eyes on it, that is all that counts
      const q = M.plant.state === 'planted' ? M.plant.pos : (s.q ||= new V(...M.site.plant.reduce((x, z) => (this.nearFact(x) < this.nearFact(z) ? x : z)))),
        e = a.set(q.x, q.y + 0.6, q.z);
      this.watch = s.w ||= new V(q.x, q.y + 0.8, q.z);
      if (sees(o.eye, e)) {
        this.stop();
        if ((s.t = (s.t || 0) + dt) > 1.2) this.objT = 0;
      } else {
        this.move(q, 4.2, { danger: 0.3 });
        this.careful = hyp(o.pos, q) < 6;
        s.t = 0;
      }
      if (G.time - g.t > 0.6) this.tryNade({ pos: q, t: G.time, op: null });
      return;
    }
    if (k === 'escort') {
      const L = g.data;
      if ((s.t = (s.t ?? 0) - dt) <= 0) {
        s.t = R(0.8, 1.6);
        const back = L.yaw + Math.PI + (this.slot % 2 ? 0.75 : -0.75) + R(-0.3, 0.3),
          r = 1.9 + this.slot * 0.8;
        const i = nav.cell(a.set(L.pos.x - Math.sin(back) * r, L.pos.y, L.pos.z - Math.cos(back) * r), 4);
        if (i >= 0) {
          const q = nav.pos(i);
          if (!s.p || (q.distanceTo(L.pos) > 0 && (s.p.distanceTo(L.pos) > 3.4 || o.pos.distanceTo(L.pos) > 4.5))) s.p = q;
        }
        s.sec = L.yaw + (this.slot % 2 ? 1 : -1) * R(0.4, 2.2);
      }
      if (s.p) this.move(s.p, L.vel.length() > 4 * PACE || o.pos.distanceTo(L.pos) > 7 ? RUN : L.vel.length() < 0.3 ? 2.2 : W, { loose: 0.5 });
      this.wantC = this.arrived && L.crouch > 0.5 ? 1 : 0;
      if (this.arrived) {
        s.w ||= new V();
        s.w.set(o.pos.x - Math.sin(s.sec) * 6, o.pos.y + 1.4, o.pos.z - Math.cos(s.sec) * 6);
        this.watch = s.w;
      } else this.watch = null;
      return;
    }
    if (k === 'stack') {
      const S = g.data,
        E = S.entry;
      if (!s.p) {
        const n = a.copy(E.out).sub(E.in).setY(0).normalize(),
          side = this.slot % 2 ? 1 : -1,
          off = (E.wall ? 1.5 : E.o.w / 2 + 0.55) + (this.slot >> 1) * 0.85;
        for (const q of [off, off + 0.5, 0.2]) {
          const i = nav.cell(b2.set(E.out.x - n.z * side * q + n.x * 0.25, E.out.y, E.out.z + n.x * side * q + n.z * 0.25), 2);
          if (i >= 0) {
            s.p = nav.pos(i);
            break;
          }
        }
        s.p ||= E.out.clone();
      }
      if (G.time < this.workT) {
        this.stop();
        this.watch = this.workAt;
        o.job = null;
        this.wantC = 0;
        return;
      }
      this.move(s.p, M.time < 60 ? RUN : hyp(o.pos, s.p) > 7 ? W : 2.2);
      this.careful = hyp(o.pos, s.p) < 7;
      if (this.arrived) {
        this.wantC = this.slot === 1 ? 1 : 0;
        this.watch =
          this.slot === 2
            ? (s.b ||= E.out
                .clone()
                .add(a.copy(E.out).sub(E.in).setY(0).setLength(8))
                .setY(E.out.y + 1.4))
            : (s.w ||= (E.wall ? E.wall.center : E.o.center).clone().setY(E.out.y + 1.35));
      }
      return;
    }
    if (k === 'stage') {
      const S = g.data,
        q = S.stage;
      if (!q) {
        this.move(S.entry.in, W);
        return;
      }
      if (G.time < this.workT) {
        this.stop();
        this.watch = this.workAt;
        return;
      }
      if (!s.p) {
        const n = a.copy(q.out).sub(q.in).setY(0).normalize(),
          sd = this.slot % 2 ? 1 : -1;
        for (const w of [1.1, 0.8, 1.5, 0.2]) {
          const i = nav.cell(b2.set(q.out.x - n.z * sd * w + n.x * (0.2 + (S.hot ? 0.9 : 0)), q.out.y, q.out.z + n.x * sd * w + n.z * 0.2), 2);
          if (i >= 0 && nav.room(nav.pos(i, c))?.id === nav.room(q.out)?.id) {
            s.p = nav.pos(i);
            break;
          }
        }
        s.p ||= q.out.clone();
      }
      if (S.members[0] !== o && S.phase === 'advance' && G.time - g.t < this.slot * 0.55) return;
      this.move(s.p, M.time < 60 ? W : 1.75, { danger: 1.3 });
      this.careful = true;
      this.slice = M.time > 50;
      if (this.arrived) {
        this.watch = s.w ||= q.floor ? q.at.clone().setY(q.out.y + 0.1) : (q.o ? q.o.center.clone() : q.wall.center.clone()).setY(q.out.y + 1.3);
        this.wantC = this.slot % 2;
      }
      return;
    }
    if (k === 'clear') {
      // through the site: the corners first that nobody can see from the door
      const rooms = siteRooms(),
        S = this.squad,
        done = (S.cleared ||= new Set()),
        bud = live().filter(m => m !== o && m.team === o.team && standing(m) && m.brain && Math.abs(m.pos.y - o.pos.y) < 1.5).sort((x, y) => x.pos.distanceTo(o.pos) - y.pos.distanceTo(o.pos))[0];
      // in pairs: nobody goes round a corner with his partner two rooms away
      if (bud && M.time > 40 && hyp(bud.pos, o.pos) > 4.5 && hyp(bud.pos, o.pos) < 14 && (s.alone = (s.alone || 0) + dt) < 7) {
        if (o.id > bud.id) {
          this.move(bud.pos, W, { danger: 0.6, loose: 1.2 });
          this.careful = true;
        } else {
          this.stop();
          this.wantC = 1;
          this.sweep();
        }
        return;
      }
      if (!s.p || this.arrived || (s.p && hyp(o.pos, s.p) < 3 && G.world.los(o.eye, a.copy(s.p).setY(s.p.y + 0.9)) && (s.see = (s.see || 0) + dt) > 0.35)) {
        if (s.p && s.wait === undefined) {
          s.wait = this.arrived ? R(0.5, 1.4) : 0.1;
          done.add(s.q);
        }
        if ((s.wait ?? 0) > 0) {
          s.wait -= dt;
          if (this.arrived) this.sweep();
          return;
        }
        s.wait = undefined;
        s.see = 0;
        let bs = 1e9;
        s.q = null;
        const here = nav.room(o.pos)?.id;
        for (const id of rooms)
          for (const q of survey.spots.get(id) || []) {
            if (done.has(q) || !q.edge) continue;
            const v = q.pos.distanceTo(o.pos) + (id === here ? 0 : 3) + (live().some(m => m !== o && m.brain?.goal?.s?.q === q) ? 9 : 0) + (bud ? Math.max(0, q.pos.distanceTo(bud.pos) - 3) * 0.8 : 0) - (G.world.los(o.eye, a.copy(q.pos).setY(q.pos.y + 0.9)) ? 0 : 1.5);
            if (v < bs && v > 1.2) {
              bs = v;
              s.q = q;
            }
          }
        if (!s.q || done.size > 14) {
          done.clear();
          s.p = nav.random(rooms[(this.slot + (s.n = (s.n || 0) + 1)) % rooms.length], 10);
        } else s.p = s.q.pos;
        this.arrived = false;
      }
      if (s.p) this.move(s.p, 2.2, { danger: 0.8 });
      this.careful = true;
      this.slice = M.time > 45;
      return;
    }
    if (k === 'plant') {
      if (!s.p) {
        let bd = 1e9;
        for (const q of M.site.plant) {
          const D = Math.hypot(q[0] - o.pos.x, q[2] - o.pos.z) + rnd() * 3 + Math.abs(q[1] - o.pos.y) * 2 - Math.min(8, this.nearFact(q)) * 0.6;
          if (D < bd || !s.p) {
            bd = D;
            s.p = new V(...q);
          }
        }
        const i = nav.cell(s.p, 5);
        s.at = i >= 0 ? nav.pos(i) : s.p;
      }
      this.move(s.at, W, { danger: 0.6 });
      this.careful = true;
      if (hyp(o.pos, s.p) < 1.45 && Math.abs(o.pos.y - s.p.y) < 1 && (this.arrived || hyp(o.pos, s.at) < 0.45)) {
        this.stop();
        o.job = 'plant';
        this.watch = s.p;
        const r = M.aiInteract?.(o, 'plant', dt);
        if (!s.b) {
          s.b = 1;
          bark(o, 'planting', s.p);
          if (o.gear?.smoke > 0) use(o, 'smoke', { target: s.p.clone().add(a.set(R(-1, 1), 0, R(-1, 1))) });
        }
        if (r && !r.ok) {
          o.job = null;
          this.rethink = 0;
        }
      } else o.job = null;
      return;
    }
    if (k === 'post') {
      // hold the device from an angle: a line to it, not on top of it, not two men in one place
      const at = M.plant.state === 'planted' ? M.plant.pos : (s.at ||= team('attack').planter?.brain?.goal?.s?.p?.clone() || team('attack').planter?.pos.clone() || new V(...M.site.plant[0]));
      if (!s.p) {
        const q = overlook(at, {
          team: 'attack',
          from: o.pos,
          taken: live()
            .filter(q => q !== o && q.alive && q.team === o.team)
            .map(q => q.brain?.goal?.s?.p || q.pos),
        });
        s.p = q?.pos || nav.random(nav.room(at) || pick(siteRooms())) || o.pos.clone();
        s.ws = gatesOf(nav.room(s.p)?.id)
          .filter(q => q.kind !== 'window')
          .map(q => eyeAt(q, new V()));
        s.ws.unshift(new V(at.x, at.y + 0.9, at.z));
        s.life = R(9, 16);
      }
      this.move(s.p, W + 0.6, { danger: 1 });
      if (this.arrived) {
        const con = known(this, 5);
        s.w ||= new V();
        if (con && con.pos.distanceTo(o.pos) < 12 && angleTo(o.eye, con.pos, s.w)) this.watch = s.w;
        else this.cycle(s, dt, s.ws);
        this.wantC = this.slot % 2 ? 1 : 0;
        if (o.ammo < o.stats.mag * 0.6 && !con) this.reload();
        if ((s.life -= dt) < 0 || this.spotShots > 8) {
          s.p = null;
          this.spotShots = 0;
        }
      } else this.careful = true;
      return;
    }
    if (k === 'task') {
      const t = g.data;
      if (t.done) {
        this.task = null;
        this.rethink = 0;
        return;
      }
      this.move(t.pos, RUN);
      if (G.time - g.t > 14) {
        t.done = true;
        t.by = null;
        this.task = null;
        this.rethink = 0;
        return;
      }
      if (this.arrived || (hyp(o.pos, t.pos) < 0.35 && Math.abs(o.pos.y - t.pos.y) < 0.6)) {
        this.stop();
        s.w ||= t.at.clone().setY(o.pos.y + 1.35);
        this.watch = s.w;
        s.t = (s.t || 0) + dt;
        o.job = s.t > 0.25 ? 'hammer' : null;
        if (t.point) {
          // a trap: down on one knee
          this.wantC = 1;
          if (!s.put && s.t > 0.3) s.put = use(o, t.kind, { point: t.point.clone(), normal: t.normal.clone() }) || (s.t = 9);
          if (s.t >= t.dur) {
            o.job = null;
            t.done = true;
            this.task = null;
            this.rethink = 0;
          }
          return;
        }
        if (s.t >= t.dur) {
          o.job = null;
          t.done = true;
          this.task = null;
          this.rethink = 0;
          if (t.kind === 'reinforce') {
            if (G.match.aiReinforce ? G.match.aiReinforce(o, t.p.id) : G.world.reinforce(t.p.id)) nav.setReinforced(t.p.id);
            G.audio.play?.('reinforce', { pos: t.at });
          } else {
            G.world.barricade(t.o.id);
            nav.touchOpening(t.o);
            if (o.gear?.wire > 0 && !t.o.outside && rnd() < 0.7) {
              use(o, 'wire', { point: t.pos.clone(), normal: new V(0, 1, 0) });
            }
          }
        }
      }
      return;
    }
    if (k === 'hold') {
      const P = team(o.team),
        now = G.time;
      let q = P.posts?.get(o);
      if (q && q.until < now) {
        q = repost(P, o, M.site, 'old');
        this.role = 'anchor';
      }
      if (!q && survey.ready && P.posts) q = repost(P, o, M.site, 'old');
      if (!q) {
        // before the plan is ready: anywhere sensible
        s.p ||= nav.random(pick(siteRooms())) || o.pos.clone();
        this.move(s.p, W);
        if (this.arrived) this.sweep();
        return;
      }
      if (s.q !== q) {
        s.q = q;
        s.w = eyeAt(q.g, new V());
        s.ws = [s.w, ...gatesOf(q.room).filter(z => z !== q.g && z.kind !== 'window').map(z => eyeAt(z, new V()))];
        s.c = rnd() < 0.4;
        s.life = R(28, 60);
        s.cw = new V();
        this.spotShots = 0;
        this.arrived = false;
      }
      this.move(q.pos, M.phase === 'prep' ? W + 0.8 : this.quietNear() ? 1.7 : 3, { danger: 1.5 });
      if (!this.arrived) {
        this.careful = true;
        return;
      }
      const con = known(this, 7);
      if (con && con.pos.distanceTo(o.pos) < 13) {
        if (s.con !== con.op || now > s.ct) {
          s.con = con.op;
          s.ct = now + 0.5;
          s.ok = !!angleTo(o.eye, con.pos, s.cw);
        }
        if (s.ok) this.watch = s.cw;
        this.wantC = q.low ? (Math.sin(now * 0.9 + this.ex) > 0.55 ? 1 : 0) : s.c ? 1 : 0;
        o.wantLean = Math.sin(now * 1.3 + this.ex) > 0.45 ? 1 : Math.sin(now * 1.3 + this.ex) < -0.6 ? -1 : 0;
        this.tryWall(con);
        this.tryNade(con);
        this.trySupp(con);
        this.stack(q, con);
      } else {
        this.cycle(s, dt, s.ws);
        // behind something low he listens with his head down and looks over it now and then
        this.wantC = q.low ? (Math.sin(now * 0.55 + this.ex) > -0.2 ? 1 : 0) : s.c ? 1 : 0;
      }
      if (o.ammo < o.stats.mag * 0.7 && (!con || now - con.t > 3)) this.reload();
      // they know this spot now
      if (M.phase === 'action' && !this.target && ((this.spotShots > 5 && now - (this.shotAt || 0) > 1 && this.supp < 0.6) || ((s.life -= dt) < 0 && !con))) {
        this.spotShots = 0;
        repost(P, o, M.site, 'known');
      }
      return;
    }
    if (k === 'roam') {
      // unseen in the rooms around the site, never long in one place, and in their backs once it starts
      const P = team(o.team),
        now = G.time;
      if (!s.p) {
        const S = new Set(siteRooms()),
          mid = M.site.plant[0],
          A = nav.inside
            .filter(z => !S.has(z.id) && survey.spots.get(z.id)?.length)
            .sort((x, y) => far2(x, mid) - far2(y, mid))
            .slice(0, 7),
          rm = pick(A) || nav.roomById(siteRooms()[0]),
          gs = gatesOf(rm.id).filter(z => !z.o?.barricaded && z.kind !== 'window'),
          gt = pick(gs.length ? gs : gatesOf(rm.id)),
          q = gt && pickPost(gt, [rm.id], { team: o.team, from: o.pos });
        s.p = q?.pos || nav.random(rm) || o.pos.clone();
        s.ws = [...(gt ? [gt] : []), ...gs.filter(z => z !== gt)].map(z => eyeAt(z, new V()));
        s.life = R(10, 22);
        s.c = rnd() < 0.5;
        s.w = new V();
      }
      this.move(s.p, this.quietNear() ? SN : W * 0.85, { danger: 1.6 });
      this.careful = true;
      if (this.arrived) {
        const con = known(this, 6);
        this.wantC = s.c ? 1 : 0;
        if (con && con.pos.distanceTo(o.pos) < 13 && angleTo(o.eye, con.pos, s.w)) {
          this.watch = s.w;
          this.tryWall(con);
          this.tryNade(con);
        } else this.cycle(s, dt, s.ws);
        if ((s.life -= dt) < 0 || this.spotShots > 5) {
          s.p = null;
          this.spotShots = 0;
        }
      }
      void P;
      void now;
      return;
    }
    if (k === 'retake') {
      const P = team(o.team),
        planted = M.plant.state === 'planted',
        tgt = planted ? M.plant.pos : (s.tg ||= new V(...M.site.plant.reduce((x, z) => (this.nearFact(x) < this.nearFact(z) ? x : z)))),
        now = G.time;
      if (planted) {
        // together: gather outside the room, go in from more than one side when everybody is there or the clock says so
        const Q = (P.retake ||= { t: now, go: false }),
          room = nav.room(tgt),
          D = hyp(o.pos, tgt) + Math.abs(o.pos.y - tgt.y) * 3;
        if (!Q.go) {
          if (!s.g) {
            const gs = gatesOf(room?.id).filter(z => z.kind !== 'window' || z.floor < 1),
              load = z => live().filter(m => m !== o && m.team === o.team && standing(m) && m.brain?.goal?.s?.g === z).length;
            s.g = gs.map(z => ({ z, v: hyp(z.center, o.pos) + Math.abs(z.floor - o.pos.y) * 3 + load(z) * 5 + rnd() * 2 })).sort((x, y) => x.v - y.v)[0]?.z;
            const out = s.g?.sides[s.g.rooms[0] === room?.id ? 1 : 0],
              n = out && a.copy(out).sub(s.g.center).setY(0).normalize(),
              i = out ? nav.cell(b2.copy(out).addScaledVector(n, 0.5).add(c.set(-n.z, 0, n.x).multiplyScalar(this.id % 2 ? 0.9 : -0.9)), 4) : -1;
            s.p = i >= 0 ? nav.pos(i) : tgt.clone();
            s.w = s.g ? eyeAt(s.g, new V()) : tgt.clone();
          }
          const team2 = live().filter(m => m.team === o.team && standing(m) && m.brain),
            inside = nav.room(o.pos)?.id === room?.id;
          this.move(s.p, D > 9 ? RUN : W, { danger: 0.8, drop: 0.8 });
          this.careful = D < 7;
          s.at = inside || this.arrived || hyp(o.pos, s.p) < 1.2;
          if (this.arrived) {
            this.watch = s.w;
            this.wantC = 1;
          }
          const need = 6.5 + 6 / 3; // disarm and cross the room
          if (inside || M.plant.timer < need + 6 || team2.every(m => m.brain.goal?.s?.at || m.brain.goal?.k === 'defuse' || m.brain.target) || now - Q.t > 15) {
            Q.go = true;
            bark(o, 'go');
            this.tryNade({ pos: tgt, t: now, err: 1, op: null });
            for (const m of team2) m.brain.rethink = 0;
          }
          return;
        }
      }
      if (!s.p || !s.in || (this.arrived && (s.st = (s.st || 0) + dt) > 3.5)) {
        s.st = 0;
        s.in = true;
        s.p =
          overlook(tgt, {
            min: 1.6,
            max: 7,
            team: o.team,
            from: o.pos,
            taken: live()
              .filter(q => q !== o && q.alive && q.team === o.team)
              .map(q => q.pos),
          })?.pos || tgt.clone();
        this.arrived = false;
      }
      this.move(s.p, o.pos.distanceTo(tgt) > 9 ? RUN * 0.92 : W, { danger: 0.5, drop: 0.8 });
      this.careful = true;
      if (this.arrived) this.sweep();
      return;
    }
    if (k === 'defuse') {
      const q = M.plant.pos;
      if (!s.at) {
        const i = nav.cell(q, 5);
        s.at = i >= 0 ? nav.pos(i) : q.clone();
      }
      this.move(s.at, W + 0.7, { danger: 0.35, drop: 0.8 });
      this.careful = true;
      if (hyp(o.pos, q) < 1.45 && Math.abs(o.pos.y - q.y) < 1.1) {
        this.stop();
        o.job = 'defuse';
        this.watch = q;
        const r = M.aiInteract?.(o, 'defuse', dt);
        if (!s.b) {
          s.b = 1;
          bark(o, 'defusing', q);
        }
        if (r && !r.ok) {
          o.job = null;
          this.rethink = 0;
        }
      } else o.job = null;
      return;
    }
  }
  // are they close enough to hear me walk?
  quietNear() {
    if (G.match.time < 45 || G.time - (this.shotAt || -9) < 3) return false;
    const c1 = known(this, 12);
    return !!c1 && c1.pos.distanceTo(this.op.pos) < 9 + this.sk.calm * 5;
  }
  // more than one of them right behind the door I hold: answer, or go
  stack(q, con) {
    const o = this.op,
      now = G.time;
    if (now < this.actT || now - con.t > 3 || con.pos.distanceTo(q.g.center) > 3.4) return;
    this.actT = now + R(5, 8);
    const n = count(this, q.g.center, 3.6, 4);
    if (n < 2) return;
    bark(o, 'stack', con.pos);
    const y = o.gear || {};
    if (y.impact > 0 || y.c4 > 0) {
      this.nadeT = 0;
      this.tryNade(con);
    } else if (this.near(5) === 0 && rnd() < this.sk.calm) {
      this.spotShots = 0;
      repost(team(o.team), o, G.match.site, 'known'); // deeper, off to the side, while they are still counting down
    }
  }
  // done with this cover for now: next thing is somewhere else
  leave(s) {
    this.cv = null;
    this.cvT = G.time + R(0.2, 0.8);
    this.ground = null;
    this.badP = (this.badV ||= new V()).copy(this.op.pos);
    this.badT = G.time + 9;
    this.coverT = G.time;
    this.spotShots = 0;
    if (this.goal) this.goal.key = 'x';
    if (this.op.team === 'defend' && this.role !== 'roam') repost(team('defend'), this.op, G.match.site, 'known');
    this.rethink = 0;
    void s;
  }
  nearFact(q) {
    let b = 99;
    for (const k of this.mem.values()) if (standing(k.op) && G.time - k.t < 8) b = Math.min(b, Math.hypot(k.pos.x - q[0], k.pos.z - q[2]) + Math.abs(k.pos.y - q[1]) * 2);
    return b === 99 ? rnd() * 5 + 90 : b;
  }
  // up to three spots in that room that are out of sight from here
  corners4(p) {
    const r0 = nav.room(p) || nav.room(this.op.pos),
      L = [];
    for (const q of survey.spots.get(r0?.id) || []) {
      if (hyp(q.pos, this.op.pos) < 1.5 || G.world.los(this.op.eye, a.copy(q.pos).setY(q.pos.y + 0.9))) continue;
      if (L.every(z => z.distanceTo(q.pos) > 2)) L.push(q.pos);
    }
    return L.sort((x, z) => x.distanceTo(this.op.pos) - z.distanceTo(this.op.pos)).slice(0, 3);
  }
  // keep his head down while one of ours crosses
  trySupp(n) {
    const o = this.op;
    if (this.wall || this.target || this.reloadT > 0 || G.time < (this.suppT || 0) || G.time - n.seenT > 2.8 || o.ammo < 12) return;
    this.suppT = G.time + 1;
    if (!live().some(m => m !== o && m.team === o.team && standing(m) && m.brain?.goal && /flank|revive|hunt|fallback/.test(m.brain.goal.k) && m.vel.lengthSq() > 1 && m.pos.distanceTo(n.pos) < 14)) return;
    if (rnd() > this.sk.coop) return;
    this.suppT = G.time + R(4, 7);
    a.copy(n.pos).y += 1.1;
    b2.copy(a).sub(o.eye);
    const L = b2.length(),
      h = G.world.raycast(o.eye, b2.divideScalar(L), L, { bullet: true, ignoreGlass: true });
    if (h && L - h.dist > 1.2) return; // only at the edge he went behind
    if (!this.clear(b2, L)) return;
    this.wall = { p: a.clone(), n: R(4, 7) | 0, until: G.time + 1.8 };
    bark(o, 'suppress');
  }
  // nobody of ours along that line
  clear(dir, L, wide = 0.9) {
    const o = this.op;
    for (const q of live())
      if (q.alive && q.team === o.team && q !== o) {
        c.copy(q.pos)
          .setY(q.pos.y + 1)
          .sub(o.eye);
        const t = c.dot(dir);
        if (t > 0 && t < L + 2 && c.addScaledVector(dir, -t).length() < wide) return false;
      }
    return true;
  }
  cycle(s, dt, pts) {
    if (!pts?.length) return;
    if ((this.watchT -= dt) <= 0 || !this.watch) {
      this.watchT = R(2.2, 5.5);
      s.wi = rnd() < 0.6 ? 0 : (s.wi || 0) + 1;
      s.wp ||= new V();
      s.wp.copy(pts[s.wi % pts.length]);
      if (s.wp.y < this.op.pos.y + 1.0) s.wp.y = this.op.pos.y + 1.3;
      this.watch = s.wp;
    }
  }
  sweep() {
    if (G.time < (this.swT || 0)) return;
    this.swT = G.time + R(0.5, 1.1);
    this.swA = (this.swA ?? this.op.aimY) + pick([-1, 1]) * R(0.7, 1.9);
    this.watch = (this.sw ||= new V()).set(this.op.pos.x - Math.sin(this.swA) * 5, this.op.pos.y + 1.35, this.op.pos.z - Math.cos(this.swA) * 5);
  }
  tryNade(n) {
    if (
      G.time - (team(this.op.team).actT || G.time) < 16 ||
      (this.out && this.squad?.phase === 'approach') ||
      G.time < this.nadeT ||
      !this.op.gear ||
      this.op.stunT > 0
    )
      return;
    this.nadeT = G.time + R(2.5, 5) / this.sk.nade;
    const o = this.op,
      D = n.pos.distanceTo(o.pos),
      y = o.gear;
    if (D < 4.2 || D > 14 || Math.abs(n.pos.y - o.pos.y) > 1.6 || G.time - n.t > 4 || (n.err || 0) > 2.2) return;
    if (G.time < (team(o.team).nadeT || 0)) return; // one at a time
    const k = y.frag > 0 ? 'frag' : y.flash > 0 ? 'flash' : y.c4 > 0 ? 'c4' : y.impact > 0 && rnd() < 0.5 ? 'impact' : null;
    if (!k) return;
    for (const q of live()) if (q.alive && ((q.team === o.team && q.pos.distanceTo(n.pos) < 4.5) || (q.civ && q.pos.distanceTo(n.pos) < 5.5))) return;
    a.copy(n.pos).sub(o.eye);
    a.y += 0.8;
    const L = a.length();
    const h = G.world.raycast(o.eye, a.divideScalar(L), L, { ignoreGlass: true });
    let tgt = n.pos;
    if (h && h.dist < L * 0.75) {
      let q = null;
      for (const w of nav.openings)
        if (
          w.panel.kind === 'wall' &&
          !w.barricaded &&
          w.center.distanceTo(n.pos) < 4.5 &&
          G.world.los(o.eye, e.copy(w.center).setY(w.center.y + (w.kind === 'window' ? 0.5 : 1.3)))
        ) {
          q = w;
          break;
        }
      if (!q) return;
      tgt = q.sides.reduce((x, z) => (x.distanceTo(n.pos) < z.distanceTo(n.pos) ? x : z));
    }
    if (use(o, k, { target: tgt.clone() })) {
      team(o.team).nadeT = G.time + 3;
      if (k === 'flash') {
        // and in behind it, while they cannot see
        this.angleCD = G.time + 5;
        for (const m of live()) if (m.brain instanceof Brain && m.team === o.team && standing(m) && m.pos.distanceTo(o.pos) < 6 && n.op) m.brain.tradeT = G.time + 4.2;
      }
    }
  }
  tryWall(n) {
    // shoot through soft walls when a fresh sound puts someone behind them
    if (
      this.out ||
      G.time - (team(this.op.team).actT || G.time) < 8 ||
      this.wall ||
      G.time - n.t > 1.6 ||
      this.target ||
      this.reloadT > 0 ||
      this.op.ammo < 9 ||
      G.time < (this.wallT || 0)
    )
      return;
    this.wallT = G.time + R(1.2, 3);
    const o = this.op;
    if (n.err > 1.7 || rnd() > 0.2 + this.aggr * 0.35 || n.pos.distanceTo(o.pos) > 10) return;
    a.copy(n.pos);
    a.y += 1.05;
    b2.copy(a).sub(o.eye);
    const L = b2.length();
    b2.divideScalar(L);
    const h = G.world.raycast(o.eye, b2, L, { bullet: true, ignoreGlass: true });
    if (!h || h.kind !== 'panel') return;
    const p = nav.panels[h.panel?.id ?? h.panel?.def?.id];
    if (!p || p.type !== 'soft' || p.reinforced || h.surface === 'metal') return;
    for (const q of live())
      if (q.alive && q.team === o.team && q !== o) {
        c.copy(q.pos)
          .setY(q.pos.y + 1)
          .sub(o.eye);
        const t = c.dot(b2);
        if (t > 0 && t < L + 2 && c.addScaledVector(b2, -t).length() < 0.9) return;
      }
    this.wallT = G.time + R(5, 9);
    this.wall = { p: a.clone(), n: R(3, 7) | 0, until: G.time + 2 };
    bark(o, 'wallbang');
  }
  reload() {
    const o = this.op;
    if (this.reloadT > 0 || o.ammo >= (o.stats.mag || 30)) return;
    this.reloadT = o.stats.reload || 2.2;
    o.rig.play('reload', this.reloadT);
    this.wall = null;
    bark(o, 'reload');
    G.emit('reload', { own: false, op: o, stage: 'out', pos: o.pos });
  }

  frame(dt) {
    const o = this.op,
      M = G.match;
    lampMind(this, dt);
    if (o.downed || o.riseT > G.time) return G.downed.frame(this, dt);
    this.alert = Math.max(0, this.alert - dt * 0.06);
    this.supp = Math.max(0, this.supp - dt * 0.55);
    if (this.reloadT > 0 && (this.reloadT -= dt) <= 0) {
      o.ammo = o.stats.mag || 30;
      G.emit('reload', { own: false, op: o, stage: 'in', pos: o.pos });
    }
    if (o.vault) {
      this.aim(dt);
      return;
    }
    if (o.stunT > 0) {
      o.want.set(Math.sin(G.time * 2.1 + this.ex) * 0.7, 0, Math.cos(G.time * 1.7 + this.ex) * 0.7);
      o.wantCrouch = o.stunKind === 'flash' && this.nerve < 0.8 ? 1 : 0;
      o.job = null;
      this.aim(dt);
      return;
    }
    this.listen();
    if ((this.noteT -= dt) <= 0) {
      this.noteT = 0.55;
      if (M.phase === 'action') this.notice();
    }
    if (M.phase === 'action' && !this.calm) talk(this, team(o.team).contacts, live());
    if ((this.tick -= dt) <= 0) {
      const st = 0.1 + this.tick * -1;
      this.tick = 0.1;
      if (M.phase === 'action' || M.phase === 'prep') this.perceive(Math.min(0.2, st));
    }
    if ((this.rethink -= dt) <= 0) {
      this.rethink = R(0.18, 0.3);
      this.think();
    }
    this.directT = Math.max(0, (this.directT || 0) - 1);
    this.run(dt);
    this.scan(dt);
    if (!this.target && o.ammo < (o.stats.mag || 30) * 0.35 && G.time - (this.seenAny || 0) > 2.2) this.reload();
    if (o.ammo <= 0) this.reload();
    if (this.target) this.seenAny = G.time;
    this.openT = this.target && aimedAt(this.target, o) ? this.openT + dt : Math.max(0, this.openT - dt * 2);
    this.contactFor = this.target ? (this.contactFor || 0) + dt : Math.max(0, (this.contactFor || 0) - dt);
    this.follow(dt);
    if (G.time < this.duckT) this.wantC = 1;
    if (o.job === 'plant' || o.job === 'defuse') this.wantC = 1;
    o.wantCrouch = this.wantC || 0;
    this.aim(dt);
    this.shoot(dt);
  }
  // the house is shut and nobody goes in yet: whoever has found his place holds up the thermal tablet and looks from room to room (src/tablet)
  scan(dt) {
    const o = this.op,
      M = G.match,
      on = M.phase === 'prep' && o.team === 'attack' && standing(o) && M.time > 1.5 + (o.index % 5) * 0.16 && (this.arrived || !this.path);
    this.scanT = on ? (this.scanT || 0) + dt : 0;
    if (this.scanT < 0.5) {
      if (o.job === 'scan') o.job = null;
      return;
    }
    o.job = 'scan';
    if (!this.scanP || (this.scanN -= dt) < 0) {
      this.scanN = R(1.6, 3.6);
      const r = pick(rnd() < 0.5 ? siteRooms().map(id => nav.roomById(id)) : nav.inside);
      this.scanP = new V((r.min[0] + r.max[0]) / 2, clamp(r.min[1] + 1.3, 0.8, 4.4), (r.min[2] + r.max[2]) / 2);
    }
    this.watch = this.scanP;
  }
  follow(dt) {
    const o = this.op;
    if (this.req?.done) {
      const p = this.req.path;
      this.req = null;
      if (p) {
        this.path = p;
        this.pi = p.length > 1 ? 1 : 0;
        this.noPath = 0;
      } else {
        this.noPath = (this.noPath || 0) + 1;
        if (this.noPath > 3) {
          this.hasDest = false;
          this.rethink = 0;
          if (this.goal) {
            this.goal.s = {};
          }
          this.noPath = 0;
        }
      }
    }
    if (this.arrived && !this.target && !o.job && !['stack', 'stage', 'task', 'gather', 'idle', 'order'].includes(this.goal?.k) && (this.wallT2 -= dt) < 0) {
      // never loiter in a doorway, never study a wall
      this.wallT2 = 0.55;
      const q = nav.doorNear(o.pos, 0.75);
      if (q) {
        const e2 = q.sides.reduce((x, z) => (x.distanceTo(o.pos) < z.distanceTo(o.pos) ? x : z)),
          i = nav.cell(a.copy(e2).add(b2.copy(e2).sub(q.center).setY(0).setLength(1.1)), 3);
        if (i >= 0) {
          nav.pos(i, (this.step2 ||= new V()));
          this.stepT = 0.7;
        }
      }
      a.set(-Math.sin(o.aimY), 0, -Math.cos(o.aimY));
      const h = G.world.raycast(o.eye, a, 1.5, {});
      if (h && !o.wantLean) {
        let bd = h.dist + 0.6,
          by = null;
        for (let k = 0; k < 7; k++) {
          const y = o.aimY + (k + 1) * 0.785;
          a.set(-Math.sin(y), 0, -Math.cos(y));
          const z = G.world.raycast(o.eye, a, 9, {}),
            D = z ? z.dist : 9;
          if (D + rnd() > bd) {
            bd = D;
            by = y;
          }
        }
        if (by !== null) {
          this.watch = (this.fw ||= new V()).set(o.pos.x - Math.sin(by) * bd, o.pos.y + 1.35, o.pos.z - Math.cos(by) * bd);
          this.watchT = R(2, 4);
        }
      }
    }
    o.want.set(0, 0, 0);
    o.sprint = false;
    if (this.stepT > 0 && (this.arrived || !this.path)) {
      this.stepT -= dt;
      a.copy(this.step2).sub(o.pos).setY(0);
      if (a.length() > 0.1) o.want.copy(a).setLength(1.5);
      this.avoid();
      return;
    }
    if (this.directT > 0) {
      o.want.copy(this.direct);
      this.avoid(dt);
      return;
    }
    if (!this.hasDest || !this.path || o.job) {
      this.avoid(dt);
      return;
    }
    let n = this.path[this.pi];
    if (!n) {
      this.arrived = true;
      this.path = null;
      return;
    }
    const last = this.pi === this.path.length - 1,
      D = hyp(o.pos, n);
    if (n.kind === 'vault') {
      this.vault(n);
      return;
    }
    if (n.kind === 'break' && n.opening?.barricaded && hyp(o.pos, n.opening.center) < 1.25) {
      this.smash(n.opening, dt);
      return;
    }
    if (n.kind === 'drop') {
      a.copy(n).sub(o.pos).setY(0);
      if (o.pos.y < n.y + 0.6) {
        this.pi++;
        this.dropT = 0;
        return;
      }
      o.want.copy(a.setLength(2));
      if (o.grounded && (this.dropT = (this.dropT || 0) + dt) > 1.6) {
        this.dropT = 0;
        nav.ban(n.ban);
        this.ask();
      }
      return;
    }
    this.dropT = 0;
    if (D < (last ? 0.16 : n.kind === 'break' ? 0.3 : 0.34) && Math.abs(o.pos.y - n.y) < 1.1) {
      this.pi++;
      if (last) {
        this.arrived = true;
        this.path = null;
        return;
      }
      n = this.path[this.pi];
      if (n.kind === 'vault' || n.kind === 'drop') return;
    }
    const br = nav.barricadedAt(o.pos) || (n.kind === 'break' ? n.opening : null);
    if (br?.barricaded && hyp(o.pos, br.center) < 1.05) {
      this.smash(br, dt);
      return;
    }
    a.copy(n).sub(o.pos).setY(0);
    const L = a.length() || 1;
    let sp = this.speed * (o.stats.moveMul ?? 1);
    if (this.careful && !this.target && known(this, 4)) sp = Math.min(sp, 2.3);
    if (this.careful && !this.target && G.time > this.tradeT && sp < 4 && this.quietNear()) sp = Math.min(sp, 1.75);
    if (this.reloadT > 0) sp = Math.min(sp, 3);
    if (last && L < 0.8) sp = Math.min(sp, 1 + L * 3);
    if (this.doorway()) {
      this.avoid();
      this.progT = 0;
      this.lastP.copy(o.pos);
      return;
    }
    if (!this.target && QUEUE.has(this.goal?.k) && G.time > this.queueCD) {
      if ((this.queueN = (this.queueN || 0) - dt) < 0) {
        this.queueN = 0.12;
        this.queueQ = doorQueue(o, n);
      }
      if (this.queueQ) {
        if ((this.queueT += dt) > 1.8) {
          this.queueT = 0;
          this.queueCD = G.time + 3; // he is not going to move: squeeze past
          this.queueQ = null;
        } else {
          this.progT = 0;
          this.lastP.copy(o.pos);
          this.avoid(dt);
          return;
        }
      } else this.queueT = Math.max(0, this.queueT - dt);
    }
    if (this.careful && !this.target)
      for (const m of live())
        if (m !== o && standing(m) && m.team === o.team && m.id < o.id && Math.abs(m.pos.y - o.pos.y) < 1) {
          b2.copy(m.pos).sub(o.pos).setY(0);
          const D = b2.length();
          if (D < 1.7 && b2.dot(a) > 0.6 * D * L) sp *= D < 1.15 ? 0.12 : 0.5;
        }
    const run = sp > 4.1 && !this.target;
    o.sprint = run;
    o.want.copy(a).multiplyScalar(sp / L);
    this.avoid(dt);
    // progress watchdog: sidestep → repath → snap to the grid
    if ((this.progT += dt) > 0.5) {
      const mv = this.lastP.distanceTo(o.pos),
        exp = Math.min(sp * (o.slow ?? 1), 2) * this.progT * 0.22;
      this.progT = 0;
      this.lastP.copy(o.pos);
      if (mv < exp && o.stagger <= 0) {
        this.stuck++;
        debug.stuck++;
        if (this.stuck === 2) {
          this.ask();
        }
        if (this.stuck >= 3) {
          this.side = { t: 0.5, x: R(-1, 1), z: R(-1, 1) };
          this.ask();
          debug.repath++;
        }
        if (this.stuck >= 7) {
          const i = nav.cell(o.pos, 5);
          if (i >= 0) {
            nav.pos(i, a);
            o.pos.copy(a);
            debug.snaps++;
          }
          this.stuck = 0;
          this.hasDest = false;
          this.goal && (this.goal.s = {});
        }
      } else this.stuck = Math.max(0, this.stuck - 1);
    }
    if (this.side) {
      o.want.x += this.side.x * 2;
      o.want.z += this.side.z * 2;
      if ((this.side.t -= dt) < 0) this.side = null;
    }
  }
  // pie the doorway: the first one there stops short, muzzle up, looks through, then goes. The room is then 'seen' for the whole squad.
  doorway() {
    const o = this.op,
      S = this.squad;
    if (!this.slice || this.target || !this.path) return false;
    if (G.time < this.pauseT) {
      o.high = 1;
      const q = this.pq;
      this.watch = (this.pw ||= new V()).copy(q.center).setY(o.pos.y + 1.3);
      const sd = Math.sin((this.pauseT - G.time) * 2.4);
      o.wantLean = sd > 0.35 ? 1 : sd < -0.35 ? -1 : 0;
      return true;
    }
    const M2 = S?.seen || (this.seenD ||= new Map()),
      n = this.path[this.pi];
    if (!n) return false;
    for (const q of nav.openings) {
      if (q.panel.kind !== 'wall' || q.kind === 'window' || q.w > 1.9 || Math.abs(q.center.y - o.pos.y) > 1) continue;
      const D = hyp(q.center, o.pos);
      if (D > 1.75 || D < 0.7) continue;
      a.copy(n).sub(o.pos).setY(0).normalize();
      if (b2.copy(q.center).sub(o.pos).setY(0).normalize().dot(a) < 0.5) continue;
      o.high = 1;
      if (G.time - (M2.get(q.id) ?? -99) < 30) return false;
      M2.set(q.id, G.time);
      this.pq = q;
      this.pauseT = G.time + R(1.6, 3.4) * (this.aggr > 0.7 ? 0.6 : 1);
      return true;
    }
    return false;
  }
  avoid() {
    const o = this.op,
      mv = o.want.length(),
      pl = G.player?.op;
    if (pl !== o && standing(pl) && pl.team === o.team && Math.abs(pl.pos.y - o.pos.y) < 1.6) {
      const dx = o.pos.x - pl.pos.x,
        dz = o.pos.z - pl.pos.z,
        D = Math.hypot(dx, dz) || 0.01,
        fx = -Math.sin(pl.yaw),
        fz = -Math.cos(pl.yaw),
        al = dx * fx + dz * fz,
        sd = dx * -fz + dz * fx;
      if (this.goal?.k === 'order') G.squad.avoid(this); // under command: src/squad decides how he gives way
      else if (al > 0.2 && al < 7 && Math.abs(sd) < 0.55 && !o.job) {
        const k = (sd >= 0 ? 1 : -1) * (al < 3 ? 2.6 : 1.5);
        o.want.x += -fz * k;
        o.want.z += fx * k;
      } else if (D < 1.25 && !o.job) {
        const k = (4.4 * (1.25 - D)) / D;
        o.want.x += dx * k;
        o.want.z += dz * k;
      }
    }
    for (const n of live()) {
      if (n === o || !n.alive || n.dn?.claim === o || Math.abs(n.pos.y - o.pos.y) > 1) continue;
      const dx = o.pos.x - n.pos.x,
        dz = o.pos.z - n.pos.z,
        D = Math.hypot(dx, dz);
      if (D > 0.95) continue;
      const k = 1 - D / 0.95,
        nx = D > 0.01 ? dx / D : rnd() - 0.5,
        nz = D > 0.01 ? dz / D : rnd() - 0.5;
      if (mv > 0.3) {
        const w = o.id > n.id && n.vel.lengthSq() > 0.3 ? 1.6 : 1;
        o.want.x += (nx * 1.6 - nz * 1.1) * k * w;
        o.want.z += (nz * 1.6 + nx * 1.1) * k * w;
      } else if (D < 0.6 && !o.job) {
        o.want.x += nx * k * 2.4;
        o.want.z += nz * k * 2.4;
      }
    }
  }
  smash(w, dt) {
    const o = this.op;
    this.stuck = 0;
    this.progT = 0;
    a.copy(w.center).sub(o.pos).setY(0);
    this.watch = (this.bw ||= new V()).copy(w.center);
    this.bw.y = o.pos.y + 1.25;
    this.watchT = 0.3;
    if (hyp(o.pos, w.center) > 0.95) o.want.copy(a).setLength(1.2);
    if (o.team === 'attack' && G.rescue?.quiet) {
      // nobody knows we are here: off with them one by one, no boots
      if (!(G.time - (w.pullT ?? -9) < 0.5)) w.pull = 0;
      w.pullT = G.time;
      this.wantC = 1;
      if (!w.pull) G.acts?.play(o, 'rip', 2.3);
      if ((w.pull += dt) < 2.2) return;
      w.pull = 0;
      G.world.removeBarricade?.(w.id);
      G.emit('noise', { pos: o.pos, loud: 0.12, team: o.team });
      nav.touchOpening(w);
      return;
    }
    if ((this.breakT -= dt) > 0) return;
    this.breakT = 0.72;
    o.rig.play('melee', 0.5);
    a.copy(w.center);
    a.y = o.pos.y + R(0.9, 1.5);
    a.sub(o.eye).normalize();
    G.world.melee(o.eye, a, 1.4);
    G.emit('noise', { pos: o.pos, loud: 0.8, team: o.team });
    nav.touchOpening(w);
    w.hits = (w.hits || 0) + 1;
    if (w.hits > 3) {
      w.hits = 0;
      G.world.removeBarricade?.(w.id);
      nav.touchOpening(w);
    }
  }
  vault(n) {
    const o = this.op,
      w = n.opening;
    if (w && (w.glass || w.barricaded)) {
      this.smash(w, 1 / 60);
      if (w.glass && this.breakT > 0.6) {
        a.copy(w.center);
        a.y += 0.6;
        a.sub(o.eye).normalize();
        const h = G.world.raycast(o.eye, a, 1.8, {});
        if (h?.kind === 'glass') G.world.impact(h, { dir: a, energy: 1, damage: 60, caliber: 3, shooter: o });
        if (((w.gt = (w.gt || 0) + 1), w.gt > 2)) {
          w.glass = false;
          w.gt = 0;
        }
      }
      return;
    }
    const from = this.path[this.pi - 1] || o.pos;
    if (hyp(o.pos, from) > 0.35) {
      a.copy(from).sub(o.pos).setY(0);
      o.want.copy(a).setLength(1.8);
      if ((this.vt = (this.vt || 0) + 1) < 60) return;
    }
    this.vt = 0;
    o.vault = { from: o.pos.clone(), to: n.clone(), top: n.top ?? o.pos.y + 1, t: 0, dur: 0.78 };
    G.emit('vault', { op: o, own: false, pos: o.pos });
    this.pi++;
    if (this.pi >= this.path.length) {
      this.arrived = true;
      this.path = null;
    }
  }

  // ---- where to look, how the muzzle gets there, and when to press the trigger
  aim(dt) {
    const o = this.op,
      sk = this.sk,
      n = this.target;
    let ty = o.aimY,
      tp = 0,
      stiff = sk.stiff * 0.42,
      up = 1,
      ads = 0;
    if (this.supp > 1.05 && this.nerve < 1 && !(o.duckT > G.time) && rnd() < dt * 1.6) o.duckT = G.time + R(0.35, 0.8);
    this.ex += dt;
    const face = (p, eye = o.eye) => {
      const dx = p.x - eye.x,
        dy = p.y - eye.y,
        dz = p.z - eye.z;
      ty = Math.atan2(-dx, -dz);
      tp = Math.atan2(dy, Math.hypot(dx, dz));
    };
    if (o.stunT > 0) {
      ty = o.aimY + Math.sin(this.ex * 2.3) * 1.2;
      tp = Math.sin(this.ex * 1.7) * 0.3;
      stiff = 14;
    } else if (n) {
      // delayed tracking of the visible body part plus a wandering error that settles over time
      const P = this.seen.get(n)?.part;
      this.part === 'head' || P === 'head' ? a.copy(n.eye) : P === 'low' ? a.set(n.pos.x, n.pos.y + (n.downed ? 0.2 : 0.6), n.pos.z) : chest(n, a);
      if (P === 'chest' && this.part !== 'head') a.y += 0.06;
      this.tp.lerp(a, 1 - Math.exp(-dt / sk.lag));
      face(this.tp);
      const D = o.pos.distanceTo(n.pos),
        sp = Math.hypot(n.vel.x, n.vel.z) / PACE,
        own = Math.hypot(o.vel.x, o.vel.z) / PACE,
        pl = G.player?.op,
        mate = G.squad?.drill?.(o, 'aim') || (pl && pl.alive && pl.team === o.team && pl.pos.distanceTo(n.pos) < 12 ? 1.5 : 1);
      const fl =
        sk.e1 *
        (n.isPlayer ? 1 : 1.75) *
        (1 + clamp(D - 10, 0, 12) * 0.14) *
        (1 + sp * 0.16 + own * 0.16 + this.supp * 1.1 + (G.time - (this.hurtT || -9) < 0.6 ? 1 : 0)) *
        mate *
        (1 + 2.2 * (this.glare || 0)) * // blinded
        (o.crouch > 0.5 ? 0.85 : 1);
      this.err += (fl - this.err) * (1 - Math.exp(-sk.settle * dt));
      const w = this.ex * 2.6;
      ty += this.err * (Math.sin(w) * 0.75 + Math.sin(w * 2.37 + 1) * 0.5);
      tp += this.err * (Math.cos(w * 1.21) * 0.55 + Math.sin(w * 1.9 + 2) * 0.3);
      stiff = sk.stiff;
      ads = D > 3.2 ? 1 : 0.4;
    } else if (this.droneT && this.droneS && G.time > this.droneS - 0.35 && !o.job) {
      face(a.copy(this.droneT).setY(this.droneT.y + 0.08));
      const w = this.ex * 3.1;
      ty += Math.sin(w) * 0.022;
      tp += Math.cos(w * 1.4) * 0.016;
      stiff = sk.stiff * 0.8;
      ads = 0.8;
    } else if (this.wall) {
      face(this.wall.p);
      const w = this.ex * 3;
      ty += Math.sin(w) * 0.035;
      tp += Math.cos(w * 1.3) * 0.03;
      stiff = sk.stiff * 0.8;
      ads = 0.7;
    } else {
      let p = null;
      const con = known(this, 5);
      if (o.job) p = this.watch;
      else if (G.time < this.glanceT) {
        p = this.glance;
        stiff = sk.stiff * 0.55;
      } else if (con && !this.lockAim && con.pos.distanceTo(o.pos) < 15 && this.goal?.k !== 'task' && !(this.path && this.speed > 4)) {
        if (this.preOn !== con.op || G.time > (this.preT || 0)) {
          this.preOn = con.op;
          this.preT = G.time + 0.35;
          this.preOk = !!angleTo(o.eye, con.pos, (this.preP ||= new V()));
        }
        p = this.preOk ? this.preP : this.watch || this.glance;
        ads = 0.6;
      } else if (this.watch && (this.arrived || !this.path)) p = this.watch;
      else if (this.path) {
        // look down the route; check blind corners when stepping into a room
        const r = nav.room(o.pos);
        if (r && r.id !== this.roomId) {
          this.roomId = r.id;
          if (this.careful) {
            this.corners = [
              [r.min[0], r.min[2]],
              [r.max[0], r.min[2]],
              [r.min[0], r.max[2]],
              [r.max[0], r.max[2]],
            ]
              .map(q => new V(q[0], o.pos.y + 1.2, q[1]))
              .filter(q => hyp(q, o.pos) > 1.4 && Math.abs(wrapAngle(Math.atan2(-(q.x - o.pos.x), -(q.z - o.pos.z)) - o.aimY)) > 0.35)
              .sort((x, y) => hyp(x, o.pos) - hyp(y, o.pos))
              .slice(0, 2);
            this.cT = 0;
          }
        }
        if (this.corners.length && this.speed < 4) {
          p = this.corners[0];
          this.cT = (this.cT || 0) + dt;
          if (this.cT > 0.48) {
            this.corners.shift();
            this.cT = 0;
          }
          stiff = sk.stiff * 0.6;
        } else {
          let k = this.pi;
          while (k < this.path.length - 1 && hyp(this.path[k], o.pos) < 2.6) k++;
          const q = this.path[k];
          if (q && hyp(q, o.pos) > 0.4) {
            p = e.copy(q);
            p.y += 1.4;
          }
        }
        if (this.speed > 4) up = 0;
        else if (!con && this.alert < 0.75 && !o.high) up = 0;
      }
      if (p) face(p);
      this.lookWander += dt;
      ty += Math.sin(this.lookWander * 0.8) * 0.05 + Math.sin(this.lookWander * 1.9) * 0.02;
      tp += Math.sin(this.lookWander * 0.6) * 0.02;
      if (this.goal?.k === 'idle' && this.relax) {
        up = 0;
        stiff = 16;
      } else if (this.goal?.k === 'task' || this.goal?.k === 'gather') up = 0;
      else if (this.goal?.k === 'hold' && G.match.phase === 'prep') up = 0.2;
    }
    if (!(Math.abs(ty) + Math.abs(tp) + Math.abs(this.ay.v) + Math.abs(this.ap.v) + Math.abs(this.ay.x) + Math.abs(this.ap.x) + Math.abs(this.recP) + Math.abs(this.recY) < 1e6)) {
      // one bad number here ends up in the physics and hangs the whole game
      this.ay = { x: 0, v: 0 };
      this.ap = { x: 0, v: 0 };
      this.recP = this.recY = 0;
      this.err = this.sk.e1;
      this.tp.copy(o.eye);
      ty = tp = 0;
    }
    const D0 = wrapAngle(ty - this.ay.x),
      h = Math.min(dt, 0.034),
      z = 0.8 * 2 * Math.sqrt(stiff);
    this.ay.v += (clamp(D0, -1.1, 1.1) * stiff - this.ay.v * z) * h;
    this.ap.v += ((clamp(tp, -1.35, 1.35) - this.ap.x) * stiff - this.ap.v * z) * h;
    this.ay.v = clamp(this.ay.v, -9, 9);
    this.ay.x += this.ay.v * h;
    this.ap.x += this.ap.v * h;
    this.recP = damp(this.recP, 0, 6.5, dt);
    this.recY = damp(this.recY, 0, 7, dt);
    this.fireLine = Math.abs(D0) + Math.abs(tp - this.ap.x);
    o.aimY = this.ay.x + this.recY;
    o.aimP = clamp(this.ap.x + this.recP, -1.4, 1.4);
    o.yaw = o.aimY;
    o.pitch = o.aimP;
    o.aimUp = damp(o.aimUp, up, n ? 13 : 8, dt);
    o.ads = damp(o.ads, n || this.wall ? ads : ads * 0.5, 9, dt);
    if (up < 0.5) {
      o.lookY = Math.sin(this.ex * 0.7) * 0.4;
    } else o.lookY = 0;
  }
  shoot() {
    const o = this.op,
      st = o.stats,
      n = this.target;
    if (
      this.reloadT > 0 ||
      o.ammo <= 0 ||
      o.stunT > 0.1 ||
      o.sprint ||
      o.aimUp < 0.7 ||
      G.time < this.nextShot ||
      G.time < this.pause ||
      o.job ||
      o.duckT > G.time
    )
      return;
    const dr = this.droneT && !n && this.droneS && G.time > this.droneS;
    if (!canFight(o) || (G.match.phase !== 'action' && !(dr && G.match.phase === 'prep'))) return;
    if (n && G.time < this.fireAt) return;
    let want = false,
      D = 8;
    if (dr) {
      D = o.eye.distanceTo(this.droneT);
      want = this.fireLine < 0.07;
    } else if (n && this.seen.get(n)?.vis) {
      D = o.pos.distanceTo(n.pos);
      chest(n, a);
      if (this.seen.get(n).part === 'head') a.copy(n.eye);
      const y = Math.atan2(-(a.x - o.eye.x), -(a.z - o.eye.z)),
        p = Math.atan2(a.y - o.eye.y, Math.hypot(a.x - o.eye.x, a.z - o.eye.z)),
        off = Math.hypot(wrapAngle(y - o.aimY), p - o.aimP);
      want = off < Math.atan(0.34 / D) + 0.014 + (st.pellets > 1 ? 0.03 : 0) + this.err * 0.5;
    } else if (n || (this.lastT?.alive && G.time - this.lostT < 0.32 && this.burst > 0)) want = true;
    else if (this.wall) {
      D = o.eye.distanceTo(this.wall.p);
      if (this.wall.n <= 0 || G.time > this.wall.until) {
        this.wall = null;
        return;
      }
      want = this.fireLine < 0.12;
    }
    if (!want) return;
    d.set(-Math.sin(o.aimY) * Math.cos(o.aimP), Math.sin(o.aimP), -Math.cos(o.aimY) * Math.cos(o.aimP));
    const f = G.ops.raycast(o.eye, d, D + 1, o);
    if ((f && (f.op.team === o.team || f.op.civ)) || (G.rescue?.quiet && G.rescue.hush(o, n)) || G.squad?.holdFire?.(o, d, D) || !this.clear(d, n ? D - 2.2 : D, 0.5)) {
      this.pause = G.time + 0.15;
      this.strafeT = 0;
      return;
    }
    if (G.hands && !G.hands.clear(o, d)) {
      // no room for the barrel, or his own cover is in its way: give the arms a moment, then find a better spot
      if (G.time - (this.stuckT || -9) > 0.6) this.stuck0 = G.time;
      this.stuckT = G.time;
      this.pause = G.time + 0.03;
      if (G.time - this.stuck0 > 0.35) this.strafeT = 0;
      if (G.time - this.stuck0 > 1.1) {
        this.rethink = 0;
        this.stuck0 = G.time;
      }
      return;
    }
    if (this.burst <= 0)
      this.burst = Math.max(1, Math.round((D < 5 ? R(6, 13) : D < 13 ? R(3, 6) : R(1.6, 3.6)) * this.sk.burst * (st.auto ? 1 : 0.5) * (n && busy(n) ? 1.6 : 1)));
    if (G.time < this.first) {
      o.aimY += R(-1, 1) * this.err * 0.7;
      o.aimP += R(-0.7, 0.6) * this.err * 0.5; // a hurried first shot goes wide, as often low as high
    }
    G.ops.shoot(o);
    o.ammo--;
    this.spotShots++;
    this.shotAt = G.time;
    if (this.wall) this.wall.n--;
    this.burst--;
    const iv = 60 / (st.rpm || 600);
    this.nextShot = G.time + (st.auto ? iv : Math.max(iv, R(0.17, 0.3)));
    // the Gunsmith gives recoil in degrees per shot (src/arsenal/rules.js); the muzzle climbs by that much, not by that many radians
    this.recP += (st.recoilV ?? 0.7) * DEG * R(0.5, 0.85);
    this.recY += (st.recoilH ?? 0.23) * DEG * R(-1, 1);
    if (this.burst <= 0) this.pause = G.time + (R(0.13, 0.42) * (D > 10 ? 1.4 : 0.8) * (n && busy(n) ? 0.5 : 1)) / this.sk.burst;
  }
}
const DEG = Math.PI / 180;
const busy = n => n.job === 'defuse'; // not for the man planting: the attack needs that chance, above all in the cellar
const aimedAt = (n, o) => Math.abs(wrapAngle(Math.atan2(-(o.pos.x - n.pos.x), -(o.pos.z - n.pos.z)) - (n.aimY ?? n.yaw))) < 0.4;
const QUEUE = new Set(['hunt', 'clear', 'assist', 'flank', 'retake', 'post', 'stage', 'plant', 'hold', 'roam', 'escort', 'chase', 'cut', 'free']); // goals that wait their turn at a doorway
const STILL = new Set(['hold', 'roam', 'order', 'angle', 'post', 'cover', 'check']); // watching one place, not walking: he notices sooner
const far2 = (r2, m) => Math.hypot((r2.min[0] + r2.max[0]) / 2 - m[0], (r2.min[2] + r2.max[2]) / 2 - m[2]) + Math.abs(r2.min[1] - m[1]) * 1.4;
let gt = 0,
  heatT = 0;
export function aiTick(dt) {
  if (!nav.version || !G.match) return;
  surveyStep(G.match.phase === 'prep' ? 0.5 : 0.25);
  if (G.match.phase === 'prep' || G.match.phase === 'action') {
    const A = team('attack'),
      D = team('defend');
    if (A.work && survey.ready && A.work.next().done) A.work = null;
    if (survey.ready && !D.posts && D.tasks) {
      const bots = live().filter(o => o.team === 'defend' && o.brain instanceof Brain);
      if (bots.length) defence(D, bots, G.match.site);
    }
    if (G.match.phase === 'action' && !D.boards) D.boards = new Map(nav.openings.filter(o => o.barricaded).map(o => [o, true]));
  }
  if (G.match.phase === 'action' && !G.rescue?.on && (gt -= dt) <= 0) {
    gt = 0.15;
    const Q = team('attack').squads?.[0];
    // his squad without him: if they are not at the site yet, they make a plan of their own instead of walking in one by one
    if (Q && !Q.entry && Q.phase === 'assault' && Q.members.filter(o => standing(o) && inSite(o.pos)).length < 2) replan('attack');
    const P = plan('attack');
    if (P.squads)
      for (const S of P.squads)
        if (!(standing(S.escort) && G.time - (S.moveT || G.time) < 14 && G.match.time > 40)) squadUpdate(S, P);
        else S.t = G.time;
  }
  if (G.match.phase === 'prep') {
    plan('attack');
    if ((heatT -= dt) < 0) {
      heatT = 0.8;
      const A = team('attack'),
        L = live().filter(o => o.team === 'defend' && standing(o)),
        o = L.length && live().some(q => q.job === 'scan') && pick(L);
      // roughly there, and nobody shouts about it: it only decides which way in they take
      if (o) (A.heat ||= new Map()).set(o, { op: o, t: G.time, pos: o.pos.clone().add(a.set(R(-1.4, 1.4), 0, R(-1.4, 1.4))) });
    }
  }
  for (const o of live()) if (o.brain && o.alive) o.brain.frame(dt);
}
// for src/squad: drop the current team plan so it is made again around the men who have orders
export function replan(t) {
  team(t).siteId = team(t).squads = null;
  for (const o of live())
    if (o.team === t && o.brain instanceof Brain) {
      o.brain.squad = null;
      if (/^(stack|stage|clear)$/.test(o.brain.goal?.k)) o.brain.goal = null; // those three need a squad
      o.brain.rethink = 0;
    }
}
G.on('ping', x => {
  // the player points somebody out: that is as good as a call
  if (x.op && x.by) tell({ op: x.op, pos: x.op.pos.clone(), vel: x.op.vel.clone(), t: G.time, seenT: G.time, conf: 1, src: 'see', err: 0.3 }, team(x.by.team).contacts, live().filter(o => o.team === x.by.team), x.by);
});
export { charge, use, known, team, plan };
