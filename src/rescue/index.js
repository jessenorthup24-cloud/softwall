// Hostage rescue. One mission: get in unseen, deal with the guards, cut the hostage loose and bring them to the way out while more men arrive.
// match.js asks this module who stands where and when it is over; ai.js asks it what a man does who does not know yet that anyone is here.
import * as THREE from 'three';
import { G, clamp, standing } from '../core/ctx.js';
import { nav } from '../ops/nav.js';
import { placeName } from '../ops/know.js';
import { Captive } from './captive.js';
import * as guards from './guards.js';
import * as exit from './exit.js';
const V = THREE.Vector3,
  a = new V(),
  rnd = Math.random,
  R = (x, y) => x + rnd() * (y - x),
  hyp = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
export const TIME = { in: 300, out: 180 };
// ride: seconds after the hostage is free before somebody is there to take them away: until then they have to be kept alive
// eyes: how fast a guard at ease notices, radio: seconds from seeing something to telling everybody, harm: what a stray round does to the hostage
export const TUNE = {
  recruit: { guards: 5, eyes: 0.26, radio: 3.6, ride: 35, waves: [2, 2], first: 6, gap: 20, cap: 4, harm: 0.4 },
  veteran: { guards: 6, eyes: 0.36, radio: 2.9, ride: 45, waves: [2, 2, 2], first: 4, gap: 16, cap: 6, harm: 0.7 },
  elite: { guards: 6, eyes: 0.46, radio: 2.2, ride: 50, waves: [2, 3, 2], first: 3, gap: 16, cap: 6, harm: 0.9 },
};
const way = i => G.map.words.WAY[i];
const list = () => G.ops.list,
  ours = () => list().filter(o => o.team === 'attack' && !o.civ && standing(o)),
  theirs = () => list().filter(o => o.team === 'defend' && standing(o));
export const rescue = {
  TUNE,
  TIME,
  on: false,
  stage: 'off', // in: on the way to the hostage, out: with the hostage, done
  host: null,
  exit: null, // { i, pos, yaw, name }
  alarm: false,
  loudT: -99, // when the player last fired: from then on his men may too
  tune: TUNE.veteran,
  wave: 0,
  waveT: 0,
  warn: [], // guards the player can see who are wondering, or running for the radio
  todo: [], // men of the present wave still to come
  route: null, // from the hostage to the way out
  // seconds until the ride is at the way out
  get ride() {
    return this.stage === 'in' ? this.tune.ride : Math.max(0, this.rideAt - G.time);
  },
  // the guards have not noticed anything yet
  get quiet() {
    return this.on && this.stage === 'in' && !this.alarm;
  },
  crew(n) {
    return Math.max(3, Math.round((this.tune.guards * (n + 1)) / 6));
  },
  // match.startRound, before anybody is there
  prepare(cfg, site) {
    this.reset();
    this.on = true;
    this.stage = 'in';
    this.tune = TUNE[cfg.difficulty] || TUNE.veteran;
    const S = G.world.layout.spawns.attack,
      i0 = (cfg.spawn || 0) % S.length;
    this.spot = new V(...site.plant[(rnd() * site.plant.length) | 0]);
    // out another way than in, and the long way round the house rather than the door next to them
    const far = p => {
        const q = nav.path(this.spot, p, { team: 'attack', danger: 0, noVault: true });
        return q ? q.reduce((s, z, k) => s + (k ? hyp(z, q[k - 1]) + Math.abs(z.y - q[k - 1].y) : 0), 0) : hyp(this.spot, p);
      },
      L = S.map((s, i) => ({ i, d: i === i0 ? -1 : far(new V(...s.pos)) })).sort((x, y) => y.d - x.d),
      i = L[1].d > L[0].d * 0.85 && rnd() < 0.4 ? L[1].i : L[0].i;
    this.start = i0;
    this.exit = { i, pos: new V(...S[i].pos), yaw: S[i].yaw, name: way(i) };
  },
  places(n) {
    return guards.places(n, this.spot, new V(...G.world.layout.spawns.attack[this.start].pos));
  },
  // the round is staffed: put the hostage in, tell the guards nothing
  begin() {
    const H = (this.host = G.ops.spawn({
      team: 'attack',
      pos: this.spot,
      yaw: rnd() * 6.28,
      name: 'Hostage',
      civ: true,
      brain: o => new Captive(o),
    }));
    H.held = true;
    for (const o of list())
      if (o.team === 'defend') {
        if (o.gear) o.gear.mine = o.gear.c4 = o.gear.wire = 0;
        guards.ease(o);
      }
    exit.place(this.exit.pos);
  },
  // cut loose
  free(by) {
    if (!this.on || this.stage !== 'in' || !this.host?.alive) return;
    this.stage = 'out';
    this.host.held = false;
    this.host.brain.loose(by);
    G.match.time = TIME.out;
    this.rideAt = G.time + this.tune.ride;
    this.waveT = G.time + this.tune.first + (this.alarm ? 0 : 6); // nobody was called: it takes them a while to miss him
    if (by?.isPlayer) G.match.stats.score += 150;
    G.audio.play?.('cloth', { pos: this.host.pos, own: by?.isPlayer });
    G.emit('freed', { op: this.host, by });
  },
  tell(wait) {
    const B = this.host?.brain;
    if (this.stage !== 'out' || !this.host.alive) return;
    B.wait = wait ?? !B.wait;
    G.emit('hostageTold', { op: this.host, wait: B.wait });
  },
  // everybody in the house knows
  raise(by, why) {
    if (!this.on || this.alarm) return;
    this.alarm = true;
    this.alarmT = G.time;
    for (const o of list()) if (o.team === 'defend' && standing(o)) guards.rouse(o);
    G.emit('alarm', { op: by, why });
  },
  // who the hostage keeps to: the player, or whoever is left to lead
  leader() {
    const p = G.player.op;
    if (standing(p)) return p;
    if (standing(this.lead)) return this.lead;
    this.lead = null;
    let bd = 1e9;
    for (const o of ours()) {
      const D = o.pos.distanceTo(this.host.pos);
      if (D < bd) {
        bd = D;
        this.lead = o;
      }
    }
    return this.lead;
  },
  // ---------------------------------------------------------------- the clock and how it ends
  tick(dt) {
    const M = G.match,
      H = this.host;
    M.time = Math.max(0, M.time - dt);
    if (!H?.alive) return M.end('defend', 'hostage');
    const A = ours();
    if (!A.length) return M.end('defend', 'eliminated');
    if (M.time <= 0) return M.end('defend', 'time');
    guards.tick(dt);
    if (!this.seen && (this.lookT = (this.lookT ?? 0) - dt) < 0) {
      this.lookT = 0.25;
      this.seen = A.some(o => o.pos.distanceTo(H.pos) < 14 && G.world.los(o.eye, a.copy(H.pos).setY(H.pos.y + 0.9)));
      if (this.seen) G.emit('hostageSeen', { op: H });
    }
    if (this.stage !== 'out') return;
    if (!this.here && G.time >= this.rideAt) {
      this.here = true;
      G.audio.play?.('start', { vol: 0.8 });
      G.emit('rideHere', { pos: this.exit.pos, name: this.exit.name });
    }
    // they keep a few steps behind whoever leads: when he stands in the ring, close to it is good enough
    const lead = this.leader(),
      led = lead && hyp(lead.pos, this.exit.pos) < exit.RADIUS;
    this.home = hyp(H.pos, this.exit.pos) < exit.RADIUS + (led ? 1 : 0) && Math.abs(H.pos.y - this.exit.pos.y) < 1.5;
    if (this.home && this.here) {
      this.stage = 'done';
      M.stats.rescued = 1;
      M.stats.score += 300;
      G.emit('rescued', { op: H });
      return M.end('attack', 'rescued');
    }
    this.waves(dt);
    // the way they will most likely take, for the men who mean to cut it off
    if ((this.routeT = (this.routeT ?? 0) - dt) < 0 && !this.req) {
      this.routeT = 3;
      this.req = nav.request(H.pos, this.exit.pos, { team: 'attack', danger: 0, vault: 4, drop: 4 });
    }
    if (this.req?.done) {
      if (this.req.path) this.route = this.req.path;
      this.req = null;
    }
  },
  waves(dt) {
    const W = this.tune.waves,
      up = theirs().length;
    if (this.todo.length) {
      if ((this.comeT -= dt) > 0) return;
      this.comeT = 0.7;
      const q = this.todo.shift();
      this.arrive(q);
      return;
    }
    if (this.wave >= W.length) return;
    // the next lot comes when its time is up, or a while after the last of the present one is gone
    if (up === 0 && this.wave > 0) this.waveT = Math.min(this.waveT, G.time + 9);
    if (G.time < this.waveT || up >= this.tune.cap) return;
    if (!this.alarm) this.raise(null, 'late');
    const n = Math.min(Math.max(1, Math.round((W[this.wave] * G.match.cfg.teamSize) / 5)), this.tune.cap - up),
      at = this.side(),
      two = n > 2 ? this.side() : at;
    this.wave++;
    this.waveT = G.time + this.tune.gap;
    this.comeT = 0;
    for (let i = 0; i < n; i++) this.todo.push({ at: i % 2 ? two : at, i, cut: i === n - 1 });
    const S = G.world.layout.spawns.attack;
    G.emit('wave', { n: this.wave, of: W.length, men: n, pos: new V(...at.pos), name: way(S.indexOf(at)) + (two === at ? '' : ' and ' + way(S.indexOf(two))) });
  },
  // from an edge of the ground: never where they are headed, never in plain view, rather not on top of them
  side() {
    const S = G.world.layout.spawns.attack,
      A = [...ours(), this.host];
    let best = null,
      bs = -1e9;
    S.forEach((s, i) => {
      if (i === this.exit.i) return;
      const p = a.set(s.pos[0], s.pos[1] + 1.4, s.pos[2]);
      let D = 99,
        see = 0;
      for (const o of A) {
        D = Math.min(D, hyp(o.pos, p));
        if (o.pos.distanceTo(p) < 40 && G.world.los(o.eye, p)) see = o.isPlayer ? 2 : Math.max(see, 1);
      }
      const v = Math.min(D, 18) - (D < 11 ? 30 : 0) - see * 9 + rnd() * 7 - (this.last === i ? 5 : 0);
      if (v > bs) {
        bs = v;
        best = i;
      }
    });
    this.last = best;
    return S[best];
  },
  arrive({ at, i, cut }) {
    const M = G.match,
      k = [0, -1.3, 1.3, -2.4, 2.4][i % 5],
      p = new V(at.pos[0] + Math.cos(at.yaw) * k, at.pos[1], at.pos[2] - Math.sin(at.yaw) * k),
      c = nav.cell(p, 3);
    if (c >= 0) nav.pos(c, p);
    const o = M.recruitGuard(p, at.yaw);
    if (!o) return;
    if (o.gear) o.gear.mine = o.gear.c4 = o.gear.wire = 0;
    o.late = true;
    guards.rouse(o);
    o.brain.cut = cut;
    o.brain.role = 'roam';
  },
  // ---------------------------------------------------------------- called from the brains
  think: guards.think,
  run: guards.run,
  heard: guards.heard,
  wake: guards.wake,
  goals: guards.goals,
  lead2: guards.leaderless,
  eyes: guards.eyes,
  // our own men, before they fire on somebody who has not noticed: wait for the player
  hush(o, n) {
    if (!this.quiet || o.team !== 'attack' || !standing(G.player.op)) return false;
    if (G.time - this.loudT < 1.8 || (o.orders?.T && !o.orders.done && /^(breach|clear|frag|flash)$/.test(o.orders.T.id))) return false;
    return !n || !!n.brain?.calm;
  },
  // what reaches the hostage. Strays hurt, a mistake of ours hurts more, nothing kills at one blow but a charge at their feet
  hurt(op, h) {
    const s = h.shooter,
      own = s?.team === 'attack';
    let amt = h.amount;
    if (h.blast) amt = Math.min(amt * 0.7, 85);
    else if (own) amt = Math.min(amt * (s.isPlayer ? 1 : 0.6), 60);
    else if (s) amt = Math.min(amt, 40) * this.tune.harm;
    if (own && s.isPlayer && G.time - (this.warnT || -9) > 3) {
      this.warnT = G.time;
      G.hud.toast?.('You hit the hostage', 'bad');
    }
    return { ...h, amount: amt, zone: 'torso' };
  },
  // the action button, for gadgets.js
  prompt() {
    const P = G.player,
      H = this.host;
    if (!this.on || G.match.phase !== 'action' || !H?.alive || !standing(P.op)) return null;
    const D = hyp(H.pos, P.pos);
    if (D > 2 || Math.abs(H.pos.y - P.pos.y) > 1.1) return null;
    if (this.stage === 'in') {
      return {
        kind: 'free',
        text: 'Hold to free the hostage',
        busy: 'Cutting them loose',
        dur: 2.4,
        anim: 'plant',
        tick: () => H.alive && this.stage === 'in' && hyp(H.pos, P.pos) < 2.4,
        done: () => this.free(P.op),
      };
    }
    if (this.stage !== 'out' || D < 0.3) return null;
    P.forward(a);
    if (a.dot(H.eye.clone().setY(H.pos.y + 1).sub(P.eye).normalize()) < 0.93) return null;
    const w = H.brain.wait;
    return { kind: 'free', text: w ? 'Tell them: come with me' : 'Tell them: wait here', busy: w ? 'Come with me' : 'Wait here', dur: 0.25, anim: null, move: true, done: () => this.tell(!w) };
  },
  // for the head-up display and the radio
  where() {
    return this.seen ? placeName(this.host.pos) : G.match.site?.name;
  },
  left: () => theirs().length,
  update(dt) {
    if (!this.on) return;
    exit.update(dt, this);
  },
  reset() {
    this.on = false;
    this.stage = 'off';
    this.host = this.exit = this.lead = this.route = null;
    if (this.req) nav.cancel(this.req);
    this.req = null;
    this.alarm = this.seen = this.here = this.home = false;
    this.rideAt = 1e9;
    this.loudT = -99;
    this.raiseT = 0;
    this.wave = 0;
    this.waveT = 1e9;
    this.todo.length = this.warn.length = 0;
    this.comeT = this.routeT = this.lookT = 0;
    this.last = -1;
    exit.hide();
  },
};
export function init() {
  G.rescue = rescue;
  G.on('shot', x => {
    if (!rescue.on) return;
    if (x.own || x.op?.isPlayer) rescue.loudT = G.time;
    // a rifle without a can on it is heard in every room
    const sup = x.suppressed ?? x.stats?.suppressed;
    if (rescue.quiet && !sup && !(rescue.raiseT > G.time - 1)) {
      rescue.raiseT = G.time + 0.7;
      rescue.raiseWhy = 'shot';
    }
  });
  // a charge or a grenade is heard all over the house: that is the end of the quiet part
  G.on('explosion', () => {
    if (rescue.quiet && G.match.phase === 'action' && !(rescue.raiseT > G.time - 1)) {
      rescue.raiseT = G.time + 1.1;
      rescue.raiseWhy = 'blast';
    }
  });
  G.on('phase', e => {
    if (e.phase === 'menu') rescue.reset();
    if (e.phase === 'end' && rescue.on) rescue.stage = 'done';
  });
}
void clamp;
void R;
