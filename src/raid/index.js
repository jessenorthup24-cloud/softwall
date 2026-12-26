// Estate raid. A mission that belongs to one map (its layout has places for the goods): the men are spread over the house and its grounds, and so is what
// they sell. Everybody down, everything secured, in whatever order. match.js asks this module who stands where and when it is over. What the men want is
// what those of the Huntdown want (src/hunt/foes.js), how they pass a quiet evening is what the guards of the rescue do (src/rescue/guards.js).
import * as THREE from 'three';
import { G, standing } from '../core/ctx.js';
import { nav } from '../ops/nav.js';
import * as guards from '../rescue/guards.js';
import * as foes from '../hunt/foes.js';
import { Stash } from './goods.js';
const V = THREE.Vector3,
  a = new V(),
  b = new V(),
  rnd = Math.random,
  R = (x, y) => x + rnd() * (y - x),
  hyp = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
export const TIME = { in: 1200 };
// foes: with a full squad, those outside counted. eyes, radio, up: as in src/hunt. goods: how many places hold some
export const TUNE = {
  recruit: { foes: 15, eyes: 0.5, radio: 2.4, up: 0.15, goods: 5 },
  veteran: { foes: 20, eyes: 0.75, radio: 1.6, up: 0.3, goods: 6 },
  elite: { foes: 25, eyes: 1, radio: 1, up: 0.45, goods: 8 },
};
const SOLO = 0.7,
  LOAD = { low: 0.75, med: 0.9 },
  QUIET = 90, // seconds without a shot before two of them go and see
  ALONE = 18, // the same without the player
  LAST = 3,
  WORK = 2.6; // seconds to secure one
const list = () => G.ops.list,
  ours = () => list().filter(o => o.team === 'attack' && standing(o)),
  theirs = () => list().filter(o => o.team === 'defend' && standing(o)),
  mid = r => new V((r.min[0] + r.max[0]) / 2, r.min[1], (r.min[2] + r.max[2]) / 2);
let plans = [];
export const raid = {
  TUNE,
  TIME,
  on: false,
  solo: false,
  stage: 'off', // clear: until all is done, done
  tune: TUNE.veteran,
  goods: [],
  spot: new V(), // the open place nearest to the player, for the compass and for his men
  total: 0,
  left: 0,
  alarm: false,
  quiet: false,
  /** has the map places for it */
  get here() {
    return (G.world.layout?.stashes?.length || 0) > 3;
  },
  get open() {
    return this.goods.filter(s => !s.done);
  },
  get got() {
    return this.goods.length - this.open.length;
  },
  crew(n) {
    return Math.max(8, Math.round(this.tune.foes * (this.solo ? SOLO : (0.55 + 0.09 * n) * (LOAD[G.q?.tier] || 1))));
  },
  prepare(cfg) {
    this.reset();
    this.on = true;
    this.stage = 'clear';
    this.solo = !!cfg.solo;
    this.tune = TUNE[cfg.difficulty] || TUNE.veteran;
    // spread over the property: never two next to each other while there is another choice
    const S = G.world.layout.stashes.slice().sort(() => rnd() - 0.5),
      out = [S.shift()];
    while (out.length < this.tune.goods && S.length) {
      const far = s => Math.min(...out.map(o => Math.hypot(o.pos[0] - s.pos[0], (o.pos[1] - s.pos[1]) * 3, o.pos[2] - s.pos[2])));
      S.sort((x, y) => far(y) - far(x));
      out.push(S.splice((rnd() * Math.min(4, S.length)) | 0, 1)[0]);
    }
    this.goods = out.map((s, i) => new Stash(s, i + ((rnd() * 9) | 0)));
    this.spot.copy(this.goods[0].pos);
  },
  // one man with every stash, a few on the grounds, the rest where there is still nobody
  places(n) {
    const out = [],
      size = r => (r.max[0] - r.min[0]) * (r.max[2] - r.min[2]),
      put = (r, kind) => {
        let p = null;
        for (let k = 0; k < 12 && !p; k++) {
          const q = nav.random(r);
          if (q && !out.some(z => hyp(z.p, q) < 2 && Math.abs(z.p.y - q.y) < 1.5)) p = q;
        }
        if (!p) return false;
        const near = nav.inside.filter(q => q !== r && Math.abs(q.min[1] - r.min[1]) < 1 && size(q) > 5).sort((x, y) => hyp(mid(x), mid(r)) - hyp(mid(y), mid(r)));
        out.push({ p, kind, rooms: kind === 'walk' ? [r.id, near[0]?.id].filter(Boolean) : [r.id], home: r.id, pos: [p.x, p.y, p.z], yaw: rnd() * 6.28 });
        return true;
      },
      start = new V(...G.world.layout.spawns.attack[G.match.cfg.spawn || 0].pos),
      beat = guards.garden(start),
      k = beat.length > 7 ? Math.max(2, Math.round(n * 0.26)) : 0,
      m = Math.floor(beat.length / Math.max(1, k));
    for (let i = 0; i < k; i++) {
      const pts = beat.slice(i * m, i * m + Math.max(3, m)),
        p = pts[(rnd() * pts.length) | 0];
      if (p) out.push({ p, kind: 'yard', pts, rooms: [], home: null, pos: [p.x, p.y, p.z], yaw: rnd() * 6.28 });
    }
    for (const s of this.goods) if (out.length < n) put(nav.roomById(s.room), 'stand');
    const L = nav.inside.filter(r => size(r) > 6 && r.id !== 'tunnel').sort((x, y) => out.filter(o => o.home === x.id).length - out.filter(o => o.home === y.id).length || rnd() - 0.5);
    for (let i = 0; out.length < n && i < 120; i++) put(L[i % L.length], rnd() < 0.45 ? 'walk' : 'stand');
    plans = out;
    return out;
  },
  begin() {
    const L = list().filter(o => o.team === 'defend');
    this.total = this.left = L.length;
    for (const o of L) {
      const q = plans[o.index % plans.length],
        B = o.brain;
      if (o.gear) o.gear.mine = o.gear.c4 = o.gear.wire = 0;
      B.home = q.home || nav.inside.slice().sort((x, y) => hyp(mid(x), q.p) - hyp(mid(y), q.p)).find(r => Math.abs(r.min[1]) < 1)?.id;
      B.beat = q.kind === 'yard' ? q.pts : null;
      B.press = false;
      if (q.kind !== 'yard' && rnd() < this.tune.up) continue;
      B.calm = { ...q, i: 0, wait: R(0, 5), look: null, edge: 0 };
      B.alert = 0;
    }
    this.fightT = G.time;
  },
  // word goes to those who can hear it
  raise(by) {
    if (!by) return;
    for (const o of list())
      if (o.team === 'defend' && o !== by && standing(o) && Math.abs(o.pos.y - by.pos.y) < 2 && o.pos.distanceTo(by.pos) < 12) guards.rouse(o);
  },
  // ---------------------------------------------------------------- the clock and how it ends
  tick(dt) {
    const M = G.match,
      A = ours(),
      D = theirs();
    this.left = D.length;
    if (!A.length) return M.end('defend', 'eliminated');
    M.time = Math.max(0, M.time - dt);
    if (M.time <= 0) return M.end('defend', 'time');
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
    this.watch(dt, A);
    if (D.length) return this.stir(D, A);
    if (!this.swept) {
      this.swept = true;
      M.stats.score += 150;
      // nobody is left to hide them: the squad finds the rest
      for (const s of this.goods) s.seen = true;
      if (this.open.length) G.emit('raidClear', { left: this.open.length });
    }
    if (!this.open.length) this.finish();
  },
  finish() {
    if (this.stage === 'done') return;
    this.stage = 'done';
    G.match.stats.score += 300;
    G.emit('raidDone', {});
    G.match.end('attack', 'secured');
  },
  // which of the places somebody has laid eyes on, and which one is next
  watch(dt, A) {
    for (const s of this.goods) if (this.fallT > G.time) s.settle(dt);
    if ((this.lookT = (this.lookT ?? 0) - dt) > 0) return;
    this.lookT = 0.3;
    const P = G.player.op,
      me = standing(P) ? P : A[0];
    let bd = 1e9;
    for (const s of this.goods) {
      if (s.done) continue;
      if (!s.seen) {
        const w = A.find(o => o.pos.distanceTo(s.pos) < 13 && Math.abs(o.pos.y - s.floor) < 2 && G.world.los(o.eye, a.copy(s.pos).setY(s.pos.y + 0.25)));
        if (w) {
          s.seen = true;
          G.emit('raidFound', { op: w, pos: s.pos, name: s.name });
        }
      }
      const d = hyp(me.pos, s.pos) + Math.abs(me.pos.y - s.floor) * 3 + (s.seen ? 0 : 60);
      if (d < bd) {
        bd = d;
        this.spot.copy(s.pos).setY(s.floor);
        this.next = s;
      }
    }
  },
  // nobody has to search every cupboard: when it has been quiet for long, or few are left, they come looking themselves
  stir(D, A) {
    if (G.time < (this.stirT || 0)) return;
    this.stirT = G.time + 1.5;
    const few = D.length <= LAST;
    if (!this.half && D.length <= this.total / 2) {
      this.half = true;
      G.emit('raidHalf', { left: D.length });
    }
    if (few && !this.few) {
      this.few = true;
      G.emit('raidFew', { left: D.length });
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
    if (D.length <= 2 && G.time > (this.tellT || 0)) {
      this.tellT = G.time + 6;
      for (const o of D) o.spotted = Math.max(o.spotted, G.time + 1.6);
    }
  },
  /** a stash is secured */
  take(s, by) {
    if (!this.on || s.done) return;
    s.secure();
    G.match.stats.score += by?.isPlayer ? 100 : 40;
    G.match.stats.secured = this.got;
    G.audio.play?.('start', { vol: 0.5 });
    G.emit('raidGot', { op: by, name: s.name, n: this.got, of: this.goods.length });
  },
  // ---------------------------------------------------------------- called from the brains
  think: guards.think,
  heard: guards.heard,
  wake: guards.wake,
  eyes: guards.eyes,
  hush: () => false,
  goals(B, add) {
    foes.goals(B, add);
  },
  // the player is dead: his men finish it
  lead2(B, add) {
    if (standing(G.player.op)) return add('idle', 0.1);
    const o = B.op;
    for (const s of this.goods) if (s.by && (!standing(s.by) || s.done)) s.by = null;
    let s = this.goods.find(q => q.by === o);
    if (!s && !B.target) {
      const L = this.open.filter(q => !q.by && (q.seen || !this.left)).sort((x, y) => o.pos.distanceTo(x.pos) - o.pos.distanceTo(y.pos));
      s = L[0];
      if (s && (this.left ? o.pos.distanceTo(s.pos) < 12 : true)) s.by = o;
      else s = null;
    }
    if (s) add('set', this.left ? 0.6 : 0.8, s, s.id);
    add('sweep', 0.55, null);
  },
  run(B, k, dt) {
    if (k === 'set') return this.hands(B, dt);
    if (k === 'guard' && B.beat) return this.ground(B);
    if (k === 'sweep' && !this.left) return void (B.stop(), B.sweep());
    return foes.run(B, k, dt);
  },
  // awake and outdoors: from corner to corner of his beat, low behind something when he gets there
  ground(B) {
    const o = B.op,
      s = B.goal.s;
    if (!s.p || G.time > s.t) {
      const L = B.beat.filter(p => hyp(p, o.pos) > 3);
      s.p = (L[(rnd() * L.length) | 0] || B.beat[0]).clone();
      s.t = G.time + R(9, 18);
    }
    B.move(s.p, 3, { danger: 1.2, loose: 1 });
    B.careful = true;
    if (B.arrived) {
      B.wantC = 1;
      B.sweep();
    }
  },
  hands(B, dt) {
    const o = B.op,
      s = B.goal.s,
      q = B.goal.data;
    if (!q || q.done) return void (B.rethink = 0);
    if (!s.at) s.at = reach(q);
    if (hyp(o.pos, q.pos) < 1.7 && Math.abs(o.pos.y - q.floor) < 1.1) {
      B.stop();
      B.watch = (s.w ||= new V()).copy(q.pos);
      if (q.pos.y - q.floor < 0.5) B.wantC = 1;
      if ((s.j = (s.j || 0) + dt) > WORK + 0.8) {
        this.take(q, o);
        q.by = null;
        B.rethink = 0;
      }
      return;
    }
    B.move(s.at, 4, { danger: 0.5, loose: 0.3 });
    B.careful = true;
  },
  // the action button, for gadgets.js
  prompt() {
    const P = G.player;
    if (!this.on || G.match.phase !== 'action' || !standing(P.op)) return null;
    let s = null,
      bd = 1.9;
    for (const q of this.goods) {
      const d = hyp(q.pos, P.pos);
      if (!q.done && d < bd && Math.abs(q.floor - P.pos.y) < 1.2 && (d < 0.9 || G.world.los(P.eye, a.copy(q.pos).setY(q.pos.y + 0.3)))) {
        bd = d;
        s = q;
      }
    }
    if (!s) return null;
    return { kind: 'evidence', text: 'Hold to secure the drugs', busy: 'Securing', dur: WORK, anim: 'plant', tick: () => this.on && !s.done && hyp(s.pos, P.pos) < 2.3, done: () => this.take(s, P.op) };
  },
  update() {},
  reset() {
    this.on = false;
    this.stage = 'off';
    this.half = this.few = this.swept = false;
    this.left = this.total = 0;
    this.stirT = this.tellT = this.lookT = this.fallT = 0;
    this.next = null;
    for (const s of this.goods) s.free();
    this.goods = [];
  },
};
// the free place on the floor from which hands get to it
function reach(q) {
  if (q.stand) return q.stand;
  let best = null,
    bd = 1e9;
  for (let r = 0.6; r <= 1.5; r += 0.3)
    for (let i = 0; i < 12; i++) {
      const c = nav.cell(a.set(q.pos.x + Math.cos(i * 0.5236) * r, q.floor, q.pos.z + Math.sin(i * 0.5236) * r), 0.5);
      if (c < 0) continue;
      nav.pos(c, b);
      const d = hyp(b, q.pos);
      if (d > 0.45 && d < 1.6 && Math.abs(b.y - q.floor) < 0.6 && d < bd) {
        bd = d;
        best = b.clone();
      }
    }
  return (q.stand = best || q.pos.clone().setY(q.floor));
}
export { reach };
export function init() {
  G.raid = raid;
  G.on('shot', () => (raid.fightT = G.time));
  const loose = () => (raid.fallT = G.time + 4);
  G.on('worldChanged', loose);
  G.on('propBroken', loose);
  G.on('phase', e => {
    if (e.phase === 'menu') raid.reset();
    if (e.phase === 'action') raid.fightT = G.time;
    if (e.phase === 'end' && raid.on) raid.stage = 'done';
  });
}
