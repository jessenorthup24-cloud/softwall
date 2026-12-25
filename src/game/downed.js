// Downed and revive. Contract: op.downed is true while an operator is down; op.alive stays true until they die.
// Everything about one man on the floor hangs off op.dn, so clearing the operators clears it all.
import * as THREE from 'three';
import { G, PACE, damp, standing, wrapAngle } from '../core/ctx.js';
import { nav } from '../ops/nav.js';
import { contactsOf } from '../ops/ai.js';
import { buildDownedHud, hudReset, hudUpdate } from './downed-hud.js';
export const RULES = {
  bleed: [35, 18], // seconds on the floor: first time, second time in the same round
  maxDowns: 2, // the third knock in a round is a death
  grace: 0.7, // seconds after going down in which nothing can finish him, so one burst does not do both
  bodyHp: 55, // damage that finishes a man on the floor
  headKill: 70, // a head hit that takes this much kills outright...
  headOver: 25, // ...and for bots so does one that deals this much more than he had left
  blastOver: 60, // an explosion that deals this much more than he had left kills outright
  revive: 4.5, // seconds of holding
  reviveHp: 40,
  reach: 1.5, // metres from reviver to body
  reachMe: 2, // the same for the player, who has no exact feel for distance
  rise: 1.75, // seconds to get back on his feet
  giveUp: 1.6, // seconds of holding to give up
  calledFor: 9, // a shout for help counts this long
  shoutEvery: 6,
  shake: 0.085, // aim error of a bot shooting from the floor
  finish: { recruit: 0.05, veteran: 0.22, elite: 0.65 }, // chance that a bot will ever bother to finish a given man
  answer: { recruit: 0.25, veteran: 0.5, elite: 0.9 }, // chance that he shoots back at one who is shooting
};
const V = THREE.Vector3,
  a = new V(),
  b = new V(),
  c = new V(),
  ZERO = new V(),
  rnd = Math.random,
  R = (x, y) => x + rnd() * (y - x),
  flat = (p, q) => Math.hypot(p.x - q.x, p.z - q.z),
  list = () => G.ops.list,
  low = (o, out) => out.set(o.pos.x, o.pos.y + 0.3, o.pos.z);
let prevSlot = 'primary';
// which way to fall: enough room for the legs behind and the arms in front, as close to where he faced as possible
function lieYaw(op) {
  let best = op.yaw,
    bs = -9;
  a.copy(op.pos).y += 0.25;
  for (const k of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, Math.PI]) {
    const y = op.yaw + k,
      free = (s, max) => {
        b.set(-Math.sin(y) * s, 0, -Math.cos(y) * s);
        return Math.min(max, G.world.raycast(a, b, max, {})?.dist ?? max);
      },
      s = free(-1, 1.25) + free(1, 0.65) * 1.4 - Math.abs(k) * 0.22;
    if (s > bs) {
      bs = s;
      best = y;
    }
  }
  return wrapAngle(best);
}
function goDown(op, h) {
  const C = RULES,
    n = (op.downs = (op.downs || 0) + 1),
    max = C.bleed[Math.min(n, C.bleed.length) - 1];
  if (op.isPlayer && G.player.view === 'drone') G.gadgets.toggleDrone(); // back into his own body first
  op.downed = true;
  op.hp = C.bodyHp;
  op.bleed = max;
  op.dn = {
    max,
    t0: G.time,
    by0: h.shooter && h.shooter !== op ? h.shooter : null, // who put him down
    h: { shooter: h.shooter, stats: h.stats, zone: h.zone },
    by: null, // who is picking him up right now
    prog: 0,
    tickT: 0,
    hurtT: 0,
    claim: null, // bot on the way
    claimT: -9,
    called: -99,
    hotT: 0, // helping him just got someone shot: stay away until then
    shotT: -9,
    will: new Map(),
    lie: lieYaw(op),
    planT: 1.2,
    goal: null,
    up: 0,
  };
  op.job = null;
  op.sprint = false;
  op.stagger = 0;
  op.wantLean = 0;
  if (op.isPlayer) {
    const P = G.player;
    P.busy = null;
    P.plate = 0;
    if (G.input.toggles) G.input.toggles.ads = false;
    prevSlot = G.gun.slot;
    G.gun.equip('secondary');
    P.shake(0.6);
  } else {
    const B = op.brain;
    B.stop();
    B.target = null;
    B.reloadT = 0;
    B.goal = null;
    B.wall = null;
    B.task = null;
    G.ops.drawPistol(op);
    if (op.lay) keep(op.lay.g);
    if (op.charge && G.time < op.charge.at - 2.2) {
      // he never got to stick it on: it goes back in the bag
      op.charge = null;
      op.gear.breach++;
    }
  }
  G.audio.play('bodyfall', { pos: op.pos, own: op.isPlayer, delay: 0.3 });
  G.emit('opDowned', {
    op,
    shooter: h.shooter,
    zone: h.zone,
    stats: h.stats,
    own: !!h.shooter?.isPlayer,
    wallbang: !!h.wallbang,
    blast: !!h.blast,
    dir: h.dir ? h.dir.clone() : ZERO,
    point: (h.point || op.pos).clone(),
  });
}
// weapons lying on the floor go into the round recording while they lie there
const floor = new Set(),
  keep = g => (floor.add(g), G.replay?.track?.(g)),
  drop = g => (floor.delete(g), G.replay?.untrack?.(g));
// squad orders (src/squad) after a break: whatever he was in the middle of starts again from the line. A burning charge is left alone.
function resume(op) {
  const od = op.orders;
  if (!od || od.done) return;
  od.a = null;
  if (od.st !== 'hold' && od.st !== 'follow') od.st = 'move';
}
// nobody can pick him up any more, or he ran out of time
function bleedOut(op) {
  const h = op.dn.h;
  G.ops.kill(op, { shooter: h.shooter, stats: h.stats, zone: 'torso', dir: ZERO, point: op.pos, bled: true });
}
function pickUp(op, by) {
  op.downed = false;
  op.hp = RULES.reviveHp;
  op.riseT = G.time + RULES.rise;
  op.dn.by = op.dn.claim = null;
  op.dn.prog = 0;
  if (op.isPlayer) {
    const P = G.player;
    P.crouch = 1;
    if (G.input.toggles) G.input.toggles.crouch = false;
    if (prevSlot === 'primary') G.gun.equip('primary');
  } else {
    if (op.lay) drop(op.lay.g);
    G.ops.takeMain(op);
    resume(op);
    const B = op.brain;
    B.stop();
    B.target = null;
    B.reloadT = 0;
    B.goal = null;
    B.rethink = RULES.rise;
    B.supp = 0;
  }
  G.audio.play('cloth', { pos: op.pos, own: op.isPlayer || by?.isPlayer });
  G.emit('opRevived', { op, by });
}
// how many enemies this team has seen or heard near `p` lately
function heat(team, p, rad, maxAge) {
  let n = 0;
  for (const k of contactsOf(team).values()) if (standing(k.op) && G.time - k.t < maxAge && k.pos.distanceTo(p) < rad) n++;
  return n;
}
/* Whoever put him down is still about. The enemy a man has to deal with before he may kneel beside n, or null: one he can see, the shooter for as long as
   nobody has looked where he was, or somebody seen near the body a moment ago. `clr` is what has been looked at since: shooter -> how old that news was */
const SHOOTER = 14, // seconds the man who did it counts as being there
  LATE = 3; // seconds to spare below which somebody goes in regardless, as long as he sees nobody
function threat(B, n) {
  const o = B.op,
    d = n.dn,
    now = G.time;
  if (standing(B.target)) return { op: B.target, seen: true, k: B.mem.get(B.target) };
  let best = null,
    bt = -99;
  for (const k of B.mem.values()) {
    if (!standing(k.op) || k.op.team === o.team || k.op.stunT > 0.5) continue;
    if ((d.clr?.get(k.op) ?? -99) >= k.t) continue;
    const age = now - k.t,
      did = k.op === d.by0,
      near = Math.abs(k.pos.y - n.pos.y) < 2.2 ? flat(k.pos, n.pos) : 99;
    if (did ? age > SHOOTER || near > 22 : k.snd ? age > 3 || near > 6 : age > 7 || near > 14) continue;
    if (k.t + (did ? 20 : 0) > bt) {
      bt = k.t + (did ? 20 : 0);
      best = { op: k.op, seen: false, k };
    }
  }
  return best;
}
// one of ours has that man in hand: he sees him, or is dug in against him
const held = (o, foe) => list().some(m => m !== o && !m.isPlayer && m.team === o.team && standing(m) && (m.brain?.target === foe || (m.brain?.dug && m.brain.digOn?.op === foe)));
export const downed = {
  RULES,
  threat,
  // ops.damage asks this when somebody's health runs out. True: he goes down instead of dying.
  take(op, h, dealt) {
    if (h.finish || h.fall || G.match.phase !== 'action') return false;
    if (h.zone === 'head' && !h.blast && (dealt >= RULES.headKill || (!op.isPlayer && -op.hp >= RULES.headOver))) return false;
    if (h.blast && -op.hp >= RULES.blastOver) return false;
    if ((op.downs || 0) >= RULES.maxDowns) return false;
    if (op.brain && G.hunt?.on && op.team === 'defend') return false; // too many of them to finish off one by one
    if (op.brain && G.rescue?.quiet && op.team === 'defend') return false; // one quiet shot is enough for a man who knows of nothing
    if (!list().some(o => o !== op && o.team === op.team && !o.civ && standing(o))) {
      // the last one standing: nobody is left to pick anyone up, so the others go first and he is the final kill
      for (const o of list()) if (o !== op && o.team === op.team && o.downed) bleedOut(o);
      return false;
    }
    goDown(op, h);
    return true;
  },
  shielded(op, h) {
    if (h.finish || h.fall) return false;
    if (G.time - op.dn.t0 < RULES.grace) return true;
    op.dn.hurtT = G.time;
    return false;
  },
  // one step of `by` picking up `op`. false: broken off. Progress is lost when it is not called for a moment.
  tick(op, by, dt) {
    const d = op.dn;
    if (!op.downed || !standing(by) || by.riseT > G.time || G.match.phase !== 'action' || (d.by && d.by !== by)) return false;
    if (flat(op.pos, by.pos) > (by.isPlayer ? RULES.reachMe : RULES.reach) + 0.15 || Math.abs(op.pos.y - by.pos.y) > 0.9) return false;
    if (!d.by) {
      d.by = by;
      d.prog = 0;
      d.start = G.time;
      G.emit('reviving', { op, by });
      if (!by.isPlayer) G.audio.play('cloth', { pos: op.pos });
    }
    if (by.lastHit && by.lastHit.t > d.start) {
      d.by = null;
      d.prog = 0;
      return false;
    }
    d.tickT = G.time;
    d.prog = Math.min(1, d.prog + dt / RULES.revive);
    if (d.prog >= 1) pickUp(op, by);
    return true;
  },
  // the downed player shouts. Teammates come from further away and care less about the risk.
  call() {
    const op = G.player.op,
      d = op?.dn;
    if (!op?.downed || G.time - d.called < RULES.shoutEvery) return false;
    d.called = G.time;
    d.hotT = 0;
    for (const o of list())
      if (o.brain && !o.civ && o.team === op.team && standing(o)) {
        o.brain.rethink = Math.min(o.brain.rethink, R(0.05, 0.35));
        o.brain.supp *= 0.5;
      }
    G.audio.play('ping');
    G.emit('noise', { pos: op.pos, loud: 0.55, team: op.team }); // the other side can hear it too
    return true;
  },
  // body the player could pick up from here
  target() {
    const P = G.player;
    let best = null,
      bd = RULES.reachMe;
    if (!P.op || P.downed) return null;
    P.forward(a).setY(0).normalize();
    for (const o of list()) {
      if (!o.downed || o.team !== P.op.team || o.isPlayer || Math.abs(o.pos.y - P.pos.y) > 0.8) continue;
      const D = flat(o.pos, P.pos);
      if (D > bd || (o.dn.by && o.dn.by !== P.op)) continue;
      b.copy(o.pos).sub(P.pos).setY(0);
      if (D > 0.45 && b.dot(a) / D < 0.45) continue;
      if (!G.world.los(P.eye, low(o, c))) continue;
      bd = D;
      best = o;
    }
    return best;
  },
  // what the action button does, for gadgets.js
  prompt() {
    const P = G.player,
      op = P.op;
    if (!op || G.match.phase !== 'action') return null;
    if (op.downed) {
      if (op.dn.by || P.low < 0.9) return {};
      const t0 = G.time;
      return {
        kind: 'giveup',
        text: 'Hold to give up',
        busy: 'Giving up',
        dur: RULES.giveUp,
        anim: null,
        move: true,
        tick: () => op.downed && !op.dn.by && op.dn.hurtT < t0,
        done: () => op.downed && bleedOut(op),
      };
    }
    const n = this.target();
    if (!n || op.riseT > G.time) return null;
    const pl = G.match.plant;
    if (op.team === 'defend' && pl.state === 'planted' && flat(pl.pos, P.pos) < 1.7 && flat(pl.pos, P.pos) < flat(n.pos, P.pos)) return null; // the charge comes first
    return {
      kind: 'revive',
      text: 'Hold to pick up ' + n.name,
      busy: 'Picking up ' + n.name,
      dur: RULES.revive + 0.1,
      anim: 'heal',
      tick: dt => this.tick(n, op, dt),
      done() {},
    };
  },
  // ---------------------------------------------------------------- bots
  // how much a bot wants to shoot a man on the floor, added to his usual target score. null: leaves him alone.
  threat(B, n, D) {
    const d = n.dn,
      me = B.op;
    if (G.time - d.t0 < 1.1) return null;
    let w = d.will.get(me.id);
    if (!w) d.will.set(me.id, (w = { fin: rnd() < (RULES.finish[me.skill] ?? 0.22), ans: rnd() < (RULES.answer[me.skill] ?? 0.5) }));
    if (G.time - d.shotT < 2.2 && w.ans) return D < 5 ? -8 : -12;
    if (!w.fin) return null;
    return d.by ? -14 : -24;
  },
  // called from Brain.think: offer "go and pick him up" as one more goal
  consider(B, add) {
    const o = B.op,
      M = G.match;
    const od = o.orders && !o.orders.done ? o.orders : null; // drawn orders outrank this, unless it is close and quiet
    if (M.phase !== 'action' || o.stunT > 0 || od?.a?.ph || od?.st === 'plant') return;
    let best = null,
      bu = 0.3,
      first = null; // who has to go before anybody is picked up
    for (const n of list()) {
      if (!n.downed || n.team !== o.team || n === o) continue;
      const d = n.dn,
        mine = d.claim === o,
        D = flat(n.pos, o.pos) + Math.abs(n.pos.y - o.pos.y) * 3,
        call = G.time - d.called < RULES.calledFor;
      if (d.by && d.by !== o) continue;
      if (!mine && d.claim && standing(d.claim) && G.time - d.claimT < 0.6 && D > d.claimD - 4) continue;
      if (D > (n.isPlayer ? 26 : 17) + (call ? 14 : 0) || G.time < (d.skip?.get(o.id) || 0)) continue;
      if (d.by !== o && n.bleed < D / (3.6 * PACE) + 0.6) continue;
      const th = d.by === o && d.prog > 0.7 ? null : threat(B, n);
      let urge = 0;
      if (th) {
        if (th.seen) continue; // he looks at him: that is a fight, not a rescue
        const spare = n.bleed - D / (3.6 * PACE) - RULES.revive;
        if (spare < LATE) urge = 0.45; // now or never
        else if (!held(o, th.op) || G.world.los(a.copy(th.k.pos).setY(th.k.pos.y + 1.5), low(n, b))) {
          if (!first || n.isPlayer) first = { th, n };
          continue;
        }
      }
      let u = urge + (n.isPlayer ? 0.98 : 0.85) + (call ? 0.14 : 0) + (mine ? 0.1 : 0) - D * 0.013;
      u -= heat(o.team, n.pos, 9, 2.5) * 0.16 + heat(o.team, n.pos, 13, 6) * 0.05;
      if (G.time < d.hotT) u -= 0.4;
      if (od) {
        if (D < (n.isPlayer ? 16 : 9) && !heat(o.team, n.pos, 9, 4)) u += 0.32;
        else u -= 0.1;
      }
      u -= Math.min(0.2, nav.dangerAt(o.team, n.pos) * 0.05);
      if (B.supp > 0.6) u -= 0.15;
      if (o.hp < 35) u -= 0.08;
      // the round comes first
      if (o.team === 'attack') {
        if (o.job === 'plant' || (M.time < 28 && M.plant.state === 'none')) u -= 0.5;
        if (M.plant.state === 'planted')
          u -= D > 5 ? 0.3 : 0; // guard the charge
        else if (M.time > 60) u += 0.04; // they have time and need the numbers
      } else if (M.plant.state === 'planted') {
        if (B.goal?.k === 'defuse' || M.plant.timer < 18) u -= 0.8;
        else u -= 0.15;
      } else if (B.role === 'anchor' && !M.site.rooms.includes(nav.room(n.pos)?.id)) u -= n.isPlayer ? 0.05 : 0.16; // anchors do not leave the site for it
      if (d.by === o) u += d.prog * 0.5; // nearly done: see it through
      if (u > bu) {
        bu = u;
        best = n;
      }
    }
    if (best) return add('revive', bu, best, 'rv' + best.id);
    if (first && !B.target) this.clear(B, add, first.th.k, first.n);
  },
  /** the shooter first: to a place with a line on where he was, a look, and only then to the man on the floor */
  clear(B, add, k, n) {
    const o = B.op,
      now = G.time,
      key = 'as' + k.op.id,
      on = B.goal?.k === 'assist' && B.goal.key === key,
      C = (B.clr ||= {});
    if (C.op !== k.op || C.n !== n) Object.assign(C, { op: k.op, n, p: null, next: 0, at: 0, t0: now, push: false });
    if (!on && now > C.next && !C.push) {
      C.next = now + 0.8;
      C.p = B.lineOn(k, n);
      if (C.p) B.helpP = C.p;
    }
    // there, weapon on the place, and nobody: it is clear. The same when there is no way to get a line on it from close by
    const looks = on ? B.arrived : !C.p;
    if (!looks) C.at = 0;
    else if (!(C.at ||= now) || now - C.at > (C.push ? 1.1 : on ? 1.6 : 2)) {
      // nothing to be seen from here. With time left he goes over there, gun up, and looks behind it: whoever did this did not vanish
      const c = !C.push && n.bleed - (flat(o.pos, k.pos) + flat(k.pos, n.pos)) / (2.4 * PACE) - RULES.revive > 7 ? nav.cell(k.pos, 2, true) : -1;
      if (c >= 0 && flat(nav.pos(c, a), o.pos) > 1.8 && Math.abs(a.y - o.pos.y) < 1.6) {
        C.push = true;
        C.at = 0;
        C.t0 = now;
        C.p = a.clone();
        B.helpP = C.p;
        B.goal = null; // the same goal, another place
        B.pushT = now + 9;
        add('assist', 1.15, k, key);
        return;
      }
      (n.dn.clr ||= new Map()).set(k.op, k.t);
      C.op = null;
      B.pushT = 0;
      B.rethink = 0;
      G.emit('bark', { op: B.op, kind: 'clear', text: n.isPlayer ? 'Clear, coming to you' : 'Clear, going to ' + n.name });
      return;
    }
    if (now - C.t0 > 9) return void (n.dn.clr ||= new Map()).set(k.op, k.t);
    if (C.p || on) add('assist', 1.15, k, key);
    else add('check', 1.12, k, 'cl' + k.op.id);
  },
  run(B, g, dt) {
    const o = B.op,
      n = g.data,
      d = n.dn,
      s = g.s;
    if (!n.downed || !n.alive || (d.by && d.by !== o)) {
      o.job = null;
      B.rethink = 0;
      return;
    }
    const D = flat(n.pos, o.pos);
    if (!s.on) {
      s.on = true;
      resume(o); // his drawn line is picked up again where he left it
    }
    d.claim = o;
    d.claimT = G.time;
    d.claimD = D;
    // somebody shows himself: up and at him, unless it takes only a moment more
    if (standing(B.target) && !(d.by === o && d.prog > 0.7)) {
      o.job = null;
      B.rethink = 0;
      return;
    }
    // break off when shot at the body, and let nobody walk into the same bullets straight after
    if (d.by === o && B.hurtT > d.start) {
      d.hotT = G.time + 4;
      (d.skip ||= new Map()).set(o.id, G.time + R(2, 3.5));
      o.job = null;
      B.rethink = 0;
      return;
    }
    // known enemy near the body: smoke it if there is any, otherwise hold back and watch for a moment
    let foe = null;
    for (const k of contactsOf(o.team).values()) if (!foe && standing(k.op) && G.time - k.t < 4 && k.pos.distanceTo(n.pos) < 14) foe = k;
    if (foe && !s.sm && o.gear?.smoke > 0 && D < 9 && D > 2.5 && B.reloadT <= 0) {
      a.copy(foe.pos).sub(n.pos).setY(0);
      if (a.lengthSq() > 0.01) a.setLength(1.4);
      if (G.gadgets.aiUse(o, 'smoke', { target: a.add(n.pos).clone() })) {
        s.sm = G.time;
        o.rig.play('throw', 0.7);
        G.emit('bark', { op: o, kind: 'smoke', text: 'Smoke out' });
      }
    }
    const pause =
      (s.sm && G.time - s.sm < 2.1) ||
      (foe && !s.sm && D > 2.5 && (s.wait = (s.wait || 0) + dt) < 2.6 && G.world.los(a.copy(foe.pos).setY(foe.pos.y + 1.5), low(n, b)));
    if (pause) {
      B.stop();
      B.wantC = 1;
      if (foe) B.watch = (s.fw ||= new V()).copy(foe.pos).setY(foe.pos.y + 1.2);
      return;
    }
    if (D < RULES.reach - 0.25 && Math.abs(n.pos.y - o.pos.y) < 0.8 && (B.arrived || D < 0.95)) {
      B.stop();
      if (B.reloadT > 0) return;
      B.wantC = 1;
      B.watch = (s.w ||= new V()).copy(n.pos).setY(n.pos.y + 0.35);
      if (o.vel.lengthSq() > 0.6) return;
      o.job = 'revive';
      if (!s.said) {
        s.said = true;
        G.emit('bark', { op: o, kind: 'revive', text: n.isPlayer ? 'I have you, hold on' : 'Picking up ' + n.name });
      }
      if (!this.tick(n, o, dt)) o.job = null;
      return;
    }
    o.job = null;
    // stand beside him, on the side we come from
    if (!s.p || s.p.distanceTo(n.pos) > 1.3 || G.time > s.pt) {
      s.pt = G.time + 1.5;
      s.p = null;
      const an = Math.atan2(o.pos.x - n.pos.x, o.pos.z - n.pos.z);
      for (const k of [0, 0.7, -0.7, 1.5, -1.5, 2.4, Math.PI]) {
        const i = nav.cell(a.set(n.pos.x + Math.sin(an + k) * 0.8, n.pos.y, n.pos.z + Math.cos(an + k) * 0.8), 1);
        if (i < 0) continue;
        nav.pos(i, b);
        if (flat(b, n.pos) > 1.2 || Math.abs(b.y - n.pos.y) > 0.6 || !G.world.los(c.copy(b).setY(b.y + 0.9), low(n, a))) continue;
        s.p = b.clone();
        break;
      }
      s.p ||= n.pos.clone();
      if (s.p.distanceTo(o.pos) > 0.3) B.arrived = false;
    }
    B.move(s.p, foe || G.time < d.hotT ? 3.2 : 4.7, { danger: 1.4, drop: 0.9 });
    if (B.arrived && D >= RULES.reach - 0.25) {
      // no way through to him: leave it to somebody else for a while
      (d.skip ||= new Map()).set(o.id, G.time + 6);
      B.rethink = 0;
    }
    if (G.time - g.t > 14 + (s.wait || 0)) {
      (d.skip ||= new Map()).set(o.id, G.time + 8);
      B.rethink = 0;
    }
  },
  // Brain.frame while down or getting up
  frame(B, dt) {
    const o = B.op;
    B.alert = 1;
    B.supp = Math.max(0, B.supp - dt * 0.55);
    o.want.set(0, 0, 0);
    o.wantCrouch = o.downed ? 1 : 0;
    o.wantLean = 0;
    o.sprint = false;
    o.job = null;
    B.careful = B.slice = B.relax = false;
    if (!o.downed) {
      // getting up
      B.aim(dt);
      o.aimUp = damp(o.aimUp, 0, 9, dt);
      return;
    }
    const d = o.dn;
    if (B.reloadT > 0 && (B.reloadT -= dt) <= 0) {
      o.ammo = o.stats.mag || 12;
      G.emit('reload', { own: false, op: o, stage: 'in', pos: o.pos });
    }
    if ((B.tick -= dt) <= 0) {
      B.tick = 0.13;
      B.perceive(0.13);
    }
    if (B.target) B.seenAny = G.time;
    const settled = G.time - d.t0 > 1,
      near = d.claim && standing(d.claim) && G.time - d.claimT < 0.6 && d.claimD < 5;
    if (settled && !d.by && !near && !B.target) {
      if ((d.planT -= dt) <= 0) this.plan(B, d);
      if (d.goal) {
        B.move(d.goal, 0.8, { noVault: true, drop: 99, danger: 1.2 });
        if (B.path?.some(p => p.kind !== 'walk')) {
          B.stop();
          d.goal = null;
        }
        if (B.arrived) d.goal = null;
        else B.follow(dt);
      }
    } else if (B.hasDest) B.stop();
    B.aim(dt);
    B.err = Math.max(B.err, RULES.shake);
    o.aimP += Math.cos(B.ex * 2.7) * 0.016;
    o.yaw = o.aimY += Math.sin(B.ex * 2.1) * 0.028;
    d.up = damp(d.up, settled && !d.by && !d.goal && (B.target || (o.lastHit && G.time - o.lastHit.t < 4)) ? 1 : 0, 6, dt);
    o.aimUp = d.up;
    if (o.ammo <= 0) B.reload();
    const am = o.ammo;
    const bd = o.human?.body;
    if (G.time - d.t0 > 2.2 && !d.by && (!bd || bd.sure > 0.85)) B.shoot(dt); // only when everybody can see him aim there
    if (o.ammo < am) B.nextShot = Math.max(B.nextShot, G.time + R(0.8, 1.5));
  },
  // where to crawl: out of the line of fire, or towards the nearest teammate, or nowhere
  plan(B, d) {
    const o = B.op;
    d.planT = R(3, 6);
    d.goal = null;
    if (o.bleed < 4) return;
    const s = o.lastHit?.shooter,
      hot = s && s.team !== o.team && standing(s) && o.pos.distanceTo(s.pos) < 22 && G.world.los(s.eye, low(o, a));
    if (hot || heat(o.team, o.pos, 16, 6)) {
      const cv = nav.cover(o.pos, hot ? s.pos : B.glance, { team: o.team, rad: 3.5, n: 16, peek: false });
      if (cv && cv.pos.distanceTo(o.pos) > 0.6) {
        d.goal = cv.pos;
        return;
      }
    }
    let m = null,
      bd = 12;
    for (const n of list()) {
      const D = n.team === o.team && standing(n) ? flat(n.pos, o.pos) + Math.abs(n.pos.y - o.pos.y) * 4 : 99;
      if (D < bd) {
        bd = D;
        m = n;
      }
    }
    if (m && bd > 3) {
      a.copy(m.pos)
        .sub(o.pos)
        .setY(0)
        .setLength(Math.min(2.5, bd - 1.5))
        .add(o.pos);
      const i = nav.cell(a, 2);
      if (i >= 0) d.goal = nav.pos(i);
    }
  },
  update(dt) {
    if (G.match.phase === 'action')
      for (const o of list()) {
        if (!o.downed) continue;
        const d = o.dn;
        if (d.by && G.time - d.tickT > 0.15) {
          d.by = null;
          d.prog = 0;
        }
        if (d.claim && G.time - d.claimT > 0.6) {
          if (!standing(d.claim)) d.hotT = G.time + 7; // the last one who tried went down for it
          d.claim = null;
        }
        if (!d.by && (o.bleed -= dt) <= 0) {
          o.bleed = 0;
          bleedOut(o);
        } else if (o.isPlayer && G.gun.slot !== 'secondary' && G.time - d.t0 > 0.6 && !((d.eqT = (d.eqT || 0) - dt) > 0)) {
          d.eqT = 0.5; // a weapon swap was half way through when he fell
          G.gun.equip('secondary');
        }
      }
    hudUpdate(dt);
  },
  reset() {
    prevSlot = 'primary';
    for (const g of floor) drop(g);
    hudReset();
  },
};
export function init() {
  G.downed = downed;
  G.on('shot', e => {
    if (e.op?.downed) e.op.dn.shotT = G.time;
  });
  G.on('phase', e => {
    if (e.phase === 'prep' || e.phase === 'menu') downed.reset();
  });
  buildDownedHud(downed);
}
