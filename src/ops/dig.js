// In a fight a man has one place and works from it. `B.nest` is that place: behind something, with a step or a head's height to look past it.
// Seeing somebody, losing sight of him, a miss, a noise, an empty magazine: none of that is a reason to be somewhere else. These are, and nothing
// else is: rounds that find him where he hides, somebody who has got round his cover, a grenade, an order, the clock, or a step closer that
// one of his own covers. Everything about standing, peeking, reloading and shooting from cover is in here; ai.js only decides that he is in a fight.
import * as THREE from 'three';
import { G, standing, wrapAngle } from '../core/ctx.js';
import { nav } from './nav.js';
import { angleTo, eyeAt } from './posts.js';
import { holding, run as toPost } from './stand.js';
import { seek, claim, hides, peeksFrom, eyesOf, taken, mayMove, coveringFor, sector } from './tactics.js';
const V = THREE.Vector3,
  rnd = Math.random,
  R = (x, y) => x + rnd() * (y - x),
  a = new V(),
  b = new V(),
  hyp = (p, q) => Math.hypot(p.x - q.x, p.z - q.z),
  eyeOf = (p, out) => out.copy(p).setY(p.y + 1.55),
  aimedAt = (n, o) => Math.abs(wrapAngle(Math.atan2(-(o.pos.x - n.pos.x), -(o.pos.z - n.pos.z)) - (n.aimY ?? n.yaw))) < 0.4;
export const why = {}; // reason -> how often somebody left his place for it (tests read this)
const note = k => (why[k] = (why[k] || 0) + 1);
const attack = o => o.team === 'attack';
// the clock wants them forward: attackers late in the round, defenders once the device is down
const push = o => !holding(o) && (attack(o) ? G.match.plant.state !== 'planted' : G.match.plant.state === 'planted');
export const late = o => {
  const M = G.match;
  if (G.job || holding(o)) return false;
  return attack(o) ? M.plant.state !== 'planted' && M.time < 32 : M.plant.state === 'planted' && (M.plant.timer ?? 40) < 17;
};
// ---------------------------------------------------------------- in a fight or not
/** true while he should be fighting from cover. Goes on at once, comes off only when it has been quiet for a while */
export function inFight(B, con) {
  const o = B.op,
    now = G.time,
    n = B.target;
  if (n) {
    // far off across the garden, and he is on his way somewhere: walk on
    if (B.out && B.squad?.phase === 'approach' && attack(o) && n.pos.distanceTo(o.pos) > 9 && now - (B.hurtT || -9) > 2) return false;
    B.digOn = con?.op === n ? con : B.mem.get(n) || con;
    B.digT = now;
    return !!B.digOn;
  }
  const k = B.digOn,
    hurt = now - (B.hurtT || -9) < 3 || B.supp > 0.6;
  if (B.dug) {
    // still there as far as he knows: stay with it
    if (!k || !standing(k.op) || !B.mem.has(k.op)) B.digOn = con && now - con.t < 5 && con.pos.distanceTo(o.pos) < 14 ? con : null;
    if (!B.digOn) return false;
    const age = now - B.digOn.t,
      hold = late(o) ? 1.2 : push(o) ? 5 + B.sk.calm * 2 : 7 + B.sk.calm * 5;
    if (hurt || B.reloadT > 0) return true;
    return age < hold && B.digOn.pos.distanceTo(o.pos) < 20;
  }
  if (!con || late(o)) return hurt && !!con && !!(B.digOn = con);
  // somebody he has seen himself, or who is all but in the room. What he only hears further off makes him look, not run
  const D = con.pos.distanceTo(o.pos),
    age = now - con.t;
  if (hurt || (age < 2.5 && now - con.seenT < 2.5 && con.src !== 'call' && D < 18) || (age < 1.5 && D < (con.snd ? 2.5 : 7) && con.err < 2 && Math.abs(con.pos.y - o.pos.y) < 1.5)) {
    B.digOn = con;
    return true;
  }
  return false;
}
// ---------------------------------------------------------------- the place
// a post that watches a doorway, as a place to fight from: the spot itself to look from, and somewhere within two steps to get out of sight
export function postNest(q) {
  if (q.nest !== undefined) return q.nest;
  const th = eyeAt(q.g, new V());
  th.y = q.pos.y + 1.5;
  if (hides(q.pos, th) && G.world.los(th, a.copy(q.pos).setY(q.pos.y + 1.58))) return (q.nest = { pos: q.pos.clone(), peeks: [q.pos.clone()], low: true, post: true });
  let best = null,
    bd = 2.6;
  for (let i = 0; i < 40; i++) {
    const an = (i % 10) * 0.628 + i * 0.1,
      r = 0.5 + ((i / 10) | 0) * 0.55,
      c = nav.cell(a.set(q.pos.x + Math.cos(an) * r, q.pos.y, q.pos.z + Math.sin(an) * r), 0, true);
    if (c < 0) continue;
    nav.pos(c, b);
    const D = hyp(b, q.pos) + (nav.doorNear(b, 0.8) ? 2 : 0);
    if (D >= bd || !hides(b, th) || !nav.straight(b, q.pos)) continue;
    bd = D;
    best = b.clone();
  }
  return (q.nest = best ? { pos: best, peeks: [q.pos.clone()], low: false, post: true } : null);
}
const fresh = (N, con, x) => Object.assign({ ph: 'go', t: 0, n: 0, dry: 0, hits: 0, seen: 0, t0: G.time, there: false }, N, { on: con.op, th: con.pos.clone() }, x);
function take(B, N, con, x) {
  claim(B, N.pos, 12);
  B.arrived = false;
  return (B.nest = fresh(N, con, x));
}
// his place against that man: the one he has, or the best one near
function place(B, con, leash) {
  const o = B.op,
    now = G.time;
  let N = B.nest;
  if (N && ((leash && hyp(leash.p, N.pos) > leash.r + 1) || Math.abs(N.pos.y - o.pos.y) > 1.2 || (N.there && hyp(N.pos, o.pos) > 3.2))) N = B.nest = null;
  if (N && !N.broke && (N.on !== con.op || N.th.distanceTo(con.pos) > 1.2) && now > (N.chk || 0)) {
    // he is somewhere else now, or it is another man: the same place will usually do, from its other edge
    N.chk = now + 0.4;
    const E = [eyeOf(con.pos, new V())];
    if (hides(N.pos, E[0])) {
      const w = peeksFrom(N.pos, E, taken(o));
      N.low = w.low;
      if (w.peeks.length || !N.post) N.peeks = w.peeks;
      N.on = con.op;
      N.th.copy(con.pos);
      N.blind = !w.peeks.length;
      N.open = 0;
    } else if (B.target && aimedAt(B.target, o) && (N.open = (N.open || 0) + 1) > 1) N.broke = 'round'; // seen there and shot at, not merely thought about
  }
  // he holds a place and they are in the room: changing cover now is how he gets shot in the back. He stays and answers
  if (N?.broke && N.there && holding(o) && con.pos.distanceTo(o.pos) < (N.broke === 'round' ? 8 : 4.5) && now - con.t < 2) {
    N.broke = null;
    N.hits = 1;
    N.open = 0;
    if (N.ph === 'in') N.t = Math.min(N.t, 0.1);
  }
  if (N && !N.broke) return N;
  if (now < (B.nestT || 0)) return N && N.broke !== 'hit' ? N : null;
  B.nestT = now + 0.9;
  if (N) {
    note(N.broke);
    (B.badV ||= new V()).copy(N.pos);
    B.badT = now + 9;
  }
  const q = B.postOf?.(),
    first = [];
  if (!N) {
    first.push(o.pos.clone());
    if (q && hyp(q.pos, o.pos) < 3.5) {
      const P = postNest(q);
      if (P) first.push(P.pos);
    }
  }
  if (!N && q?.stand && hyp(q.pos, o.pos) < (B.target ? 2.4 : 5) && !(now < (B.badT || 0) && hyp(B.badV, q.pos) < 1.6)) {
    // the place he was given: he knows it, and it was chosen for the way they are coming
    const E = [eyeOf(con.pos, new V())];
    if (hides(q.nest.pos, E[0])) {
      const w = peeksFrom(q.nest.pos, E, taken(o));
      return take(B, { pos: q.nest.pos.clone(), post: true, low: w.peeks.length ? w.low : q.nest.low, peeks: w.peeks.length ? w.peeks : q.nest.peeks.slice() }, con);
    }
  }
  const c = seek(B, con, {
    rad: B.target && aimedAt(B.target, o) ? 2.6 : N?.broke === 'hit' ? 7 : 5,
    n: 28,
    away: !!N && N.broke !== 'round',
    min: N ? 1.2 : 0,
    bad: now < (B.badT || 0) ? B.badV : null,
    leash,
    first,
  });
  if (c) return take(B, c, con);
  if (N) {
    // nowhere better: then it stays this one
    N.broke = null;
    N.hits = 0;
    N.t = Math.max(N.t, 1);
    return N;
  }
  return null;
}
// ---------------------------------------------------------------- hit
/** rounds that hit or nearly hit. From the edge of cover that means one step back behind it; behind cover it means the place is no good */
export function rattled(B, k) {
  const N = B.nest,
    now = G.time;
  if (!B.dug || !N || !N.there) return;
  if (N.ph === 'out') {
    if (k < 0.3 && rnd() > 0.35 + B.sk.calm * 0.5) return;
    duck(B, N, 0.8 + (1 - B.op.hp / 100) * 2.2 + B.supp * 0.6);
    if (k >= 0.3 && ++N.hits >= 3) N.broke = 'hit';
  } else if (k >= 0.3 && now - (N.inT || 0) > 0.7) N.broke = 'hit';
}
function duck(B, N, sec) {
  N.ph = 'in';
  N.inT = G.time;
  N.t = sec * R(0.8, 1.25);
  N.seen = 0;
}
// ---------------------------------------------------------------- what he does there
export function dig(B, dt, leash) {
  const o = B.op,
    con = B.digOn,
    now = G.time,
    n = B.target,
    sk = B.sk,
    mag = o.stats.mag || 30;
  if (!con) return void (B.rethink = 0);
  const age = now - con.t,
    D = n ? n.pos.distanceTo(o.pos) : 99,
    onMe = !!n && aimedAt(n, o),
    N = place(B, con, leash);
  B.careful = false;
  B.rear = false;
  B.watch = angleTo(o.eye, con.pos, (B.digW ||= new V())) || B.digW.copy(con.pos).setY(con.pos.y + 1.25);
  if (!n) {
    B.tryWall(con);
    B.tryNade(con);
    B.trySupp(con);
  }
  if (!N && !n && holding(o)) return toPost(B, dt); // nothing here to get behind: on to his place, or stay in it
  if (!N || (n && D < 2.4)) return stand(B, n, D, onMe, dt);
  // ---- on the way: across no more open floor than there is, and a man who has not noticed is shot first
  if (!N.there) {
    const d = hyp(o.pos, N.pos);
    if (B.arrived || d < 0.3) {
      N.there = true;
      N.ph = 'in';
      N.inT = now;
      N.t = N.move ? R(0.1, 0.4) : R(0.25, 0.7);
      B.moverT = 0;
    } else {
      // face to face with some way to go: running there with his back half turned is how people get shot. Stand and answer
      if (n && (d > 1.9 || !onMe) && now - Math.max(N.t0, B.shotAt || 0) < 1.5 && (N.hes = (N.hes || 0) + dt) < 3) return stand(B, n, D, onMe, dt);
      B.move(N.pos, n ? 3.3 : N.move ? 2.6 : 4.4, { danger: 1.4, loose: 0.02 });
      if (d > 0.8) B.moverT = now + 0.3;
      if (now - N.t0 > 5) B.nest = null;
      return;
    }
  }
  const front = coveringFor(o); // one of ours is on the move: this is when I have to be up and looking
  if (N.ph === 'in') {
    if (hyp(o.pos, N.pos) > 0.26) B.move(N.pos, 2.8, { danger: 0, loose: 0.02 });
    else if (B.path) B.stop();
    B.wantC = N.low || N.dip || o.hp < 40 || (N.dry > 0 && o.id % 2) ? 1 : 0;
    if (o.ammo < mag * (n ? 0.2 : 0.55)) B.reload();
    if (n && onMe && B.arrived) {
      // he can see me in here: that is no cover any more
      if ((N.seen += dt) > 0.45 && now - N.inT > 0.6) N.broke = 'round';
    } else N.seen = Math.max(0, N.seen - dt);
    if (B.reloadT > 0.15 || B.supp > 0.95 || o.duckT > now) return;
    if (!n && step(B, N, con, age, leash, dt)) return;
    // steps close by, and it is his way in: up before they are through it, not after
    N.t -= dt * (front || (!n && age < 1.8 && hyp(con.pos, o.pos) < 7 && holding(o)) ? 3 : 1);
    if (N.t > 0) return;
    if (!N.peeks.length) {
      // out of sight and no edge to look round: watch the way in for the others
      if (!n && age > 2.5) backs(B, con);
      N.t = 0.5;
      return;
    }
    const out = mates(o).filter(m => m.brain?.nest?.ph === 'out' && m.brain.dug);
    if (!front && out.some(m => !m.brain.target) && !n && rnd() < 0.7) return void (N.t = R(0.6, 1.4)); // one pair of eyes is enough
    N.ph = 'out';
    N.outT = now;
    N.fired = B.shotAt || 0;
    N.t = N.post ? R(3, 6) : N.dry > 1 ? R(0.8, 1.5) : R(1.3, 2.4);
    N.dip = !N.low && rnd() < 0.35;
    if (N.k === undefined || (N.hits && rnd() < 0.6)) N.k = (N.k || 0) + 1;
    N.p = N.low ? N.pos : N.peeks[N.k % N.peeks.length];
    B.err = Math.min(B.err, sk.e0 * 0.55); // the muzzle was already there
    return;
  }
  // ---- out: weapon up at the edge, no further than it takes
  if (!N.low) hyp(o.pos, N.p) > 0.2 ? B.move(N.p, 2.2, { danger: 0, loose: 0.01 }) : B.path && B.stop();
  B.wantC = N.low ? 0 : N.dip ? 1 : 0;
  if (n) {
    N.dry = 0;
    // he looks the other way, or two of us have him: keep at it. A straight duel: not for long
    const two = mates(o).some(m => (m.isPlayer ? now - (m.shotT || -9) < 1 : m.brain?.target === n && m.brain.nest?.ph !== 'in')),
      most = (two ? 2.6 : 1.1) + (1 - sk.calm) * 0.8 + B.nerve * 0.5;
    if (!onMe) N.t = Math.max(N.t, 0.5);
    if ((onMe && B.openT > most && !front) || o.ammo < 3) {
      duck(B, N, 0.7);
      N.n++;
      // the shooter's place is known by now: next look from the other side
      N.k = (N.k || 0) + 1;
    } else if (now - Math.max(N.outT, B.shotAt || 0) > 2.2 && B.reloadT <= 0) {
      N.k = (N.k || 0) + 1; // he sees him and has no shot from here
      if (N.peeks.length > 1) N.p = N.peeks[N.k % N.peeks.length];
      N.outT = now;
    }
    return;
  }
  if (front) N.t = Math.max(N.t, 0.4);
  if (o.ammo < mag * 0.35 && !front) return duck(B, N, 0.3);
  if ((N.t -= dt) > 0) return;
  if ((B.shotAt || 0) > N.fired) N.dry = 0;
  else N.dry++;
  N.n++;
  // nothing: longer and longer between looks, and somebody else looks as well
  if (N.post) return void (N.t = 2);
  duck(B, N, N.dry > 1 ? R(3, 6.5) : R(0.9, 2.2));
}
const mates = o => G.ops.list.filter(m => m !== o && m.team === o.team && !m.civ && standing(m) && Math.abs(m.pos.y - o.pos.y) < 1.6 && hyp(m.pos, o.pos) < 9);
// nothing to get behind, or he is right here: feet still, down on a knee if there is time for it, and shoot
function stand(B, n, D, onMe, dt) {
  const o = B.op,
    now = G.time,
    s = B.goal.s;
  B.stop();
  if (!n) {
    B.wantC = 1;
    return;
  }
  if (D < 1.3) step2(B, n, -1.6);
  else if (now - Math.max(B.goal.t, B.shotAt || 0) > 1.6 && B.reloadT <= 0) {
    // sees him and has no shot: one step to the side
    if ((s.sT = (s.sT || 0) - dt) < 0) {
      s.sT = 0.7;
      s.sd = -(s.sd || (rnd() < 0.5 ? 1 : -1));
    }
    step2(B, n, 0.3, s.sd * 1.8);
  } else if (onMe && D > 2.2 && D < 6 && (o.id + ((now * 0.6) | 0)) % 3 === 0) step2(B, n, 0, (o.id % 2 ? 1 : -1) * 1.5);
  B.wantC = D > 4.5 && B.openT > 0.2 ? 1 : 0;
}
function step2(B, n, fwd, side = 0) {
  const o = B.op,
    y = Math.atan2(-(n.pos.x - o.pos.x), -(n.pos.z - o.pos.z)),
    fx = -Math.sin(y),
    fz = -Math.cos(y),
    mx = fx * fwd - fz * side,
    mz = fz * fwd + fx * side,
    L = Math.hypot(mx, mz) || 1;
  if (nav.cell(a.set(o.pos.x + (mx / L) * 0.5, o.pos.y, o.pos.z + (mz / L) * 0.5), 0) < 0) return;
  (B.direct ||= new V()).set(mx, 0, mz);
  B.directT = 2;
}
// one place closer, while somebody covers it. Only the side the clock works against does that, and nobody goes alone while others are there to cover him
function step(B, N, con, age, leash, dt) {
  const o = B.op,
    now = G.time;
  // he is not where I thought he was
  if (age > 1.2 && hyp(con.pos, o.pos) < 7 && Math.abs(con.pos.y - o.pos.y) < 1.2 && G.world.los(o.eye, a.copy(con.pos).setY(con.pos.y + 0.9))) {
    if ((N.gone = (N.gone || 0) + dt) > 0.4) {
      B.mem.delete(con.op);
      B.say('lost', con.pos);
      B.rethink = 0;
      return true;
    }
  }
  const bold = now < B.tradeT;
  if (!push(o) || leash || G.rescue?.quiet || now < (B.pushT || 0) || (!bold && (now - con.seenT < 2.2 + B.nerve || now - (B.hurtT || -9) < 4 || o.hp < 35))) return false;
  B.pushT = now + 0.6;
  if (N.n < 1 && !bold) return false; // a look first
  if (rnd() > 0.25 + B.sk.coop * 0.6 || !mayMove(o)) return false;
  const c = seek(B, con, { rad: 6, n: 24, near: true, min: 1.4, need: true });
  B.pushT = now + R(2.5, 5);
  if (!c) return false;
  note('closer');
  take(B, c, con, { move: true });
  B.say('push', c.pos);
  return true;
}
// quiet in front: whoever is not needed there looks after the other ways in
function backs(B, con) {
  const g = sector(B.op, con.pos);
  if (!g || hyp(g.center, con.pos) < 2.5) return;
  B.rear = true;
  B.watch = eyeAt(g, (B.rearW ||= new V()));
}
export { backs };
