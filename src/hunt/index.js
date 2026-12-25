// Huntdown. One mission, alone or with the squad: the building is full of men, spread over all of its rooms. Clear them out, put the defuser on
// the bomb, and hold the room for a minute while more of them press in. match.js asks this module who stands where and when it is over, ai.js
// what a man wants who does not know yet that anyone is here (src/rescue/guards.js, the same as in the rescue) and what he does afterwards (foes.js).
import * as THREE from 'three';
import { G, clamp, standing } from '../core/ctx.js';
import { nav } from '../ops/nav.js';
import { MODELS } from '../game/boxkit.js';
import * as guards from '../rescue/guards.js';
import * as foes from './foes.js';
const V = THREE.Vector3,
  a = new V(),
  rnd = Math.random,
  hyp = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
export const TIME = { in: 900, hold: 60 };
// foes: in the building at the start, with a full squad. eyes: how fast a man at ease notices, radio: seconds until he has told those around him,
// up: how many of them are on their guard from the start. waves: men who come while the defuser works, gap: seconds between them, cap: alive at once
export const TUNE = {
  recruit: { foes: 12, eyes: 0.5, radio: 2.4, up: 0.25, waves: [2, 2, 2], gap: 17, cap: 5 },
  veteran: { foes: 16, eyes: 0.75, radio: 1.6, up: 0.4, waves: [3, 3, 3], gap: 16, cap: 7 },
  elite: { foes: 20, eyes: 1, radio: 1, up: 0.55, waves: [3, 4, 4], gap: 15, cap: 8 },
};
export const PULL = 4; // seconds one of them needs to switch the defuser off
const SOLO = 0.75; // of everything, for a man who goes in alone
const LOAD = { low: 0.8 }; // a slow phone has fewer bodies to move
const QUIET = 75; // seconds without a shot before two of them go and see
const ALONE = 18; // the same without the player: his men hold the bomb room by then, and nobody wants to watch them wait
const LAST = 3; // so many left: they stop waiting and come
const list = () => G.ops.list,
  ours = () => list().filter(o => o.team === 'attack' && standing(o)),
  theirs = () => list().filter(o => o.team === 'defend' && standing(o));
const way = i => G.map.words.WAY[i];
let model = null;
function show(on, at) {
  if (!on) return void model?.removeFromParent();
  if (!model) {
    model = MODELS.device();
    model.scale.setScalar(1.35);
  }
  model.position.copy(at);
  model.rotation.y = rnd() * 6;
  G.scene.add(model);
}
export const hunt = {
  TUNE,
  TIME,
  on: false,
  solo: false,
  stage: 'off', // clear: men in the building, arm: go to the bomb, hold: the defuser is working, done
  tune: TUNE.veteran,
  spot: new V(), // where the bomb stands
  total: 0,
  left: 0,
  holdT: TIME.hold,
  off: false, // they have switched the defuser off
  pull: 0, // how far they are with that, 0 to 1
  alarm: false, // there is no alarm for the whole house here: word goes from room to room
  quiet: false,
  wave: 0,
  waveT: 1e9,
  todo: [],
  crew(n) {
    return Math.max(6, Math.round(this.tune.foes * (this.solo ? SOLO : (0.55 + 0.09 * n) * (LOAD[G.q?.tier] || 1))));
  },
  prepare(cfg, site) {
    this.reset();
    this.on = true;
    this.stage = 'clear';
    this.solo = !!cfg.solo;
    this.tune = TUNE[cfg.difficulty] || TUNE.veteran;
    this.site = site;
    this.spot.set(...site.plant[(rnd() * site.plant.length) | 0]);
    this.holdT = TIME.hold;
    show(true, this.spot);
  },
  places(n) {
    return foes.places(n, this.spot);
  },
  begin() {
    const L = list().filter(o => o.team === 'defend');
    this.total = this.left = L.length;
    for (const o of L) foes.settle(o, rnd() < this.tune.up);
    this.fightT = G.time;
  },
  // word goes round next door, not through the whole building
  raise(by) {
    if (!by) return;
    for (const o of list())
      if (o.team === 'defend' && o !== by && standing(o) && Math.abs(o.pos.y - by.pos.y) < 2 && o.pos.distanceTo(by.pos) < 11) guards.rouse(o);
  },
  // ---------------------------------------------------------------- the clock and how it ends
  tick(dt) {
    const M = G.match,
      A = ours(),
      D = theirs();
    this.left = D.length;
    if (!A.length) return M.end('defend', 'eliminated');
    for (const o of D) {
      const B = o.brain;
      if (!B?.radioAt) continue;
      if (o.stunT > 0) B.radioAt += dt;
      else if (G.time > B.radioAt) {
        B.radioAt = 0;
        G.emit('bark', { op: o, kind: 'guard', text: 'All of you, they are here!' });
        this.raise(o);
      }
    }
    this.beat(dt);
    if (this.stage === 'hold') return this.hold(dt, D);
    M.time = Math.max(0, M.time - dt);
    if (M.time <= 0) return this.boom();
    if (this.stage === 'clear') {
      if (!D.length) {
        this.stage = 'arm';
        M.time = Math.max(M.time, 90);
        M.stats.score += 150;
        G.emit('huntClear', { pos: this.spot, name: M.site.name });
        return;
      }
      this.stir(D, A);
    }
  },
  // nobody has to search every cupboard: when it has been quiet for long, or few are left, they come looking themselves
  stir(D, A) {
    if (G.time < (this.stirT || 0)) return;
    this.stirT = G.time + 1.5;
    const few = D.length <= LAST;
    if (!this.half && D.length <= this.total / 2) {
      this.half = true;
      G.emit('huntHalf', { left: D.length });
    }
    if (few && !this.few) {
      this.few = true;
      G.emit('huntFew', { left: D.length });
    }
    if (few || G.time - this.fightT > (standing(G.player.op) ? QUIET : ALONE)) {
      const near = o => Math.min(...A.map(m => hyp(m.pos, o.pos) + Math.abs(m.pos.y - o.pos.y) * 2)),
        L = D.filter(o => !o.brain.press).sort((x, y) => near(x) - near(y));
      for (const o of few ? L : L.slice(0, 2)) {
        guards.rouse(o);
        o.brain.press = true;
      }
      this.fightT = G.time;
    }
    // the last two give themselves away now and then
    if (D.length <= 2 && G.time > (this.tellT || 0)) {
      this.tellT = G.time + 6;
      for (const o of D) o.spotted = Math.max(o.spotted, G.time + 1.6);
    }
  },
  // the defuser goes on
  arm(by) {
    if (!this.on || this.stage !== 'arm') return;
    this.stage = 'hold';
    this.holdT = TIME.hold;
    this.wave = 0;
    this.waveT = G.time + 2.5;
    this.off = false;
    this.pull = 0;
    if (by?.isPlayer) G.match.stats.score += 150;
    G.match.time = this.holdT;
    G.audio.play?.('start', { vol: 0.8 });
    G.emit('huntArmed', { op: by, pos: this.spot });
    G.emit('noise', { pos: this.spot, loud: 1.2, team: 'attack' });
  },
  restart(by) {
    if (this.stage !== 'hold' || !this.off) return;
    this.off = false;
    this.pull = 0;
    G.emit('huntOn', { op: by });
  },
  // one of them is at it: called from his brain every frame while his hands are on it
  tamper(op, dt) {
    if (this.stage !== 'hold' || this.off) return false;
    this.pull = Math.min(1, this.pull + dt / PULL);
    this.pullT = G.time;
    if (this.pull >= 1) {
      this.off = true;
      G.audio.play?.('gadgetBreak', { pos: this.spot });
      G.emit('huntOff', { op });
    } else if (!this.told || G.time - this.told > 8) {
      this.told = G.time;
      G.emit('huntTamper', { op });
    }
    return true;
  },
  hold(dt, D) {
    const M = G.match;
    if (this.pull > 0 && !this.off && G.time - (this.pullT || 0) > 0.5) this.pull = Math.max(0, this.pull - dt / 3);
    if (!this.off) this.holdT -= dt;
    M.time = Math.max(0, this.holdT);
    if (this.holdT <= 0) {
      this.stage = 'done';
      M.stats.defuses++;
      M.stats.score += 300;
      G.emit('huntDone', {});
      return M.end('attack', 'disarmed');
    }
    this.waves(dt, D.length);
  },
  waves(dt, up) {
    const W = this.tune.waves;
    if (this.todo.length) {
      if ((this.comeT -= dt) > 0) return;
      this.comeT = 0.7;
      return this.arrive(this.todo.shift());
    }
    if (up === 0 && this.wave > 0) this.waveT = Math.min(this.waveT, G.time + 6);
    if (G.time < this.waveT || up >= this.tune.cap) return;
    const k = this.solo ? 0.6 : 0.55 + 0.09 * G.match.cfg.teamSize,
      n = clamp(Math.round(W[Math.min(this.wave, W.length - 1)] * k), 1, this.tune.cap - up),
      at = this.side(),
      two = n > 1 ? this.side() : at;
    this.wave++;
    this.waveT = G.time + this.tune.gap;
    this.comeT = 0;
    for (let i = 0; i < n; i++) this.todo.push({ at: i % 2 ? two : at, i });
    const S = G.world.layout.spawns.attack,
      n1 = way(S.indexOf(at)),
      n2 = way(S.indexOf(two));
    G.emit('huntWave', { n: this.wave, men: n, pos: new V(...at.pos), name: n1 + (n1 === n2 ? '' : ' and ' + n2) });
  },
  // from an edge of the ground, out of sight and not on top of anybody
  side() {
    const S = G.world.layout.spawns.attack,
      A = ours();
    let best = 0,
      bs = -1e9;
    S.forEach((s, i) => {
      const p = a.set(s.pos[0], s.pos[1] + 1.4, s.pos[2]);
      let D = 99,
        see = 0;
      for (const o of A) {
        D = Math.min(D, hyp(o.pos, p));
        if (o.pos.distanceTo(p) < 40 && G.world.los(o.eye, p)) see = o.isPlayer ? 2 : Math.max(see, 1);
      }
      const v = Math.min(D, 18) - (D < 11 ? 30 : 0) - see * 9 + rnd() * 9 - (this.last === i ? 8 : 0);
      if (v > bs) {
        bs = v;
        best = i;
      }
    });
    this.last = best;
    return S[best];
  },
  arrive({ at, i }) {
    const k = [0, -1.3, 1.3, -2.4, 2.4][i % 5],
      p = new V(at.pos[0] + Math.cos(at.yaw) * k, at.pos[1], at.pos[2] - Math.sin(at.yaw) * k),
      c = nav.cell(p, 3);
    if (c >= 0) nav.pos(c, p);
    const o = G.match.recruitGuard(p, at.yaw);
    if (!o) return;
    foes.settle(o, true);
    o.late = true;
    o.brain.press = true;
    o.brain.role = 'roam';
    guards.rouse(o);
  },
  // nobody got to it in time
  boom() {
    const p = this.spot.clone();
    p.y += 0.5;
    show(false);
    this.stage = 'done';
    G.world.explode(p, { radius: 4.2, power: 2.4, shape: 'sphere' });
    G.audio.play('bigExplosion', { pos: p });
    G.player.shake(1);
    for (const o of list())
      if (o.alive && o.pos.distanceTo(p) < 7)
        G.ops.damage(o, { amount: 400, zone: 'torso', dir: o.pos.clone().sub(p).normalize(), point: o.pos.clone(), shooter: null, stats: { name: 'Bomb' }, blast: true, finish: true });
    G.match.end('defend', 'exploded');
  },
  // the bomb is heard before it is found
  beat(dt) {
    if ((this.beepT = (this.beepT ?? 0) - dt) > 0) return;
    const h = this.stage === 'hold';
    this.beepT = h ? (this.off ? 0.35 : clamp(this.holdT / 40, 0.45, 1.3)) : 2.6;
    G.audio.play?.('beep', { pos: this.spot, vol: h ? 0.8 : 0.45, rate: this.off ? 0.7 : h ? 1.15 : 0.9 });
    G.lights?.flash?.(a.copy(this.spot).setY(this.spot.y + 0.4), this.off || !h ? [2.2, 0.35, 0.15] : [0.3, 1.9, 0.7], 2.4, 0.08);
  },
  // ---------------------------------------------------------------- called from the brains
  think: guards.think,
  heard: guards.heard,
  wake: guards.wake,
  eyes: guards.eyes,
  hush: () => false,
  goals: foes.goals,
  lead2: foes.leaderless,
  run: foes.run,
  // the action button, for gadgets.js
  prompt() {
    const P = G.player;
    if (!this.on || G.match.phase !== 'action' || !standing(P.op) || hyp(this.spot, P.pos) > 1.8 || Math.abs(this.spot.y - P.pos.y) > 1.2) return null;
    const near = () => this.on && hyp(this.spot, P.pos) < 2.2;
    if (this.stage === 'clear') return { kind: 'defuse', text: `Clear the building first, ${this.left} left`, block: true };
    if (this.stage === 'arm')
      return { kind: 'defuse', text: 'Hold to set the defuser', busy: 'Setting the defuser', dur: 4, anim: 'plant', tick: () => near() && this.stage === 'arm', done: () => this.arm(P.op) };
    if (this.stage === 'hold' && this.off)
      return { kind: 'defuse', text: 'Hold to restart the defuser', busy: 'Restarting it', dur: 2.2, anim: 'plant', tick: () => near() && this.off, done: () => this.restart(P.op) };
    return null;
  },
  update() {},
  reset() {
    this.on = false;
    this.stage = 'off';
    this.off = this.half = this.few = false;
    this.pull = this.wave = this.left = this.total = 0;
    this.waveT = 1e9;
    this.stirT = this.tellT = this.comeT = this.beepT = this.told = 0;
    this.last = -1;
    this.todo.length = 0;
    this.job = null;
    show(false);
  },
};
export function init() {
  G.hunt = hunt;
  G.on('shot', () => (hunt.fightT = G.time));
  G.on('phase', e => {
    if (e.phase === 'menu') hunt.reset();
    if (e.phase === 'action') hunt.fightT = G.time;
    if (e.phase === 'end' && hunt.on) hunt.stage = 'done';
  });
}
