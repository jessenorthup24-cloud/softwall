// The sandbox. No clock, no sides to win, nothing to lose: both maps to play with, a spawn gun that makes people, guns, explosives and furniture, hands that
// reach across the room, slow time and light gravity. match.js, ai.js and the action button ask G.job; this answers to the same names as src/hunt.
// things.js: the loose objects, world.js: how everybody else gets to know about them, bang.js: explosives and toys, people.js: bodies, tool.js: the gun,
// catalog.js: what there is, panel.js: the picker.
import * as THREE from 'three';
import { G, clamp, standing } from '../core/ctx.js';
import { G as D } from '../dw/core/ctx.js';
import { store } from '../ui/settings.js';
import { eyes } from '../tps/eyes.js';
import { player as P } from '../game/player.js';
import * as foes from '../hunt/foes.js';
import * as T from './things.js';
import * as W from './world.js';
import * as bang from './bang.js';
import * as people from './people.js';
import { tool } from './tool.js';
import { fill, items, byId } from './catalog.js';
import { panel } from './panel.js';
const V = THREE.Vector3,
  a = new V(),
  real = () => performance.now() / 1000;
export const SLOW = [0.5, 0.25, 0.1, 0.03];
export const GRAVITY = [
  ['Normal', 1],
  ['Moon', 0.17],
  ['None', 0],
  ['Heavy', 2.2],
];
const saved = store.get('sandbox', {}) || {};
export const sandbox = {
  on: false,
  now: true, // no preparation: it starts at once
  TIME: { in: 1e9 },
  tool,
  things: T.things,
  panel,
  busy: false,
  slow: false,
  rate: saved.rate ?? 0.25, // how slow slow is
  god: saved.god ?? true,
  ammo: saved.ammo ?? true, // no reloading
  minds: 'guard', // guard: they stay about and shoot at what they see, hunt: they come, off: nobody thinks
  g: 1,
  get open() {
    return panel.open;
  },
  get ready() {
    return this.on && items.length > 0;
  },
  save() {
    store.set('sandbox', { rate: this.rate, god: this.god, ammo: this.ammo, item: tool.item?.id });
  },
  // ---------------------------------------------------------------- what match.js asks
  crew: () => 0,
  places: () => [],
  prepare() {
    this.reset();
    this.on = true;
    W.on();
    this.wait = fill().then(async () => {
      tool.item = byId.get(saved.item) || byId.get('t_crate') || items[0];
      const s = G.arsenal.defaultSpec('pistol');
      s.finish = 'graphite';
      await G.gun.giveTool(s);
    });
  },
  async begin() {
    await this.wait;
    if (this.on) G.gun.equip('tool');
  },
  tick(dt) {
    G.match.time = 0;
    // whoever plays with fire gets up again
    if (!P.alive || P.downed) {
      this.deadT = (this.deadT || 0) + dt / Math.max(0.05, G.timeScale);
      if (this.deadT > 2.4) this.revive();
    } else this.deadT = 0;
  },
  revive() {
    this.deadT = 0;
    const L = G.world.layout.spawns.attack,
      s = P.home ? { p: [P.home.x, P.home.y, P.home.z], yaw: P.yaw } : { p: L[0].pos, yaw: L[0].yaw },
      old = P.op;
    if (old) {
      old.isPlayer = false;
      people.remove(old);
    }
    const spec = G.gun.spec;
    P.place(s.p, s.yaw);
    P.op = G.ops.spawn({ team: 'attack', pos: P.pos, yaw: P.yaw, name: 'You', spec, isPlayer: true, look: G.match.cfg.attack.look });
    P.op.isPlayer = true;
    G.ops.list.unshift(G.ops.list.pop());
    G.gun.hide(false);
    const k = G.gun.slot;
    G.gun.reset();
    G.gun.equip(k, true);
    G.emit('sandbox', { kind: 'back' });
  },
  /** a hit on somebody. null: nothing happens to him */
  hurt(op, h) {
    if (op.isPlayer) {
      if (!this.god) return h;
      if (h.blast && !P.fly) {
        // it does not hurt, it still throws him
        const d = h.dir || a.set(0, 1, 0),
          k = clamp(h.amount / 22, 0, 7);
        P.vel.x += d.x * k;
        P.vel.z += d.z * k;
        if (k > 1.5) {
          P.vel.y = Math.max(P.vel.y, Math.min(5.5, k * 0.8 + d.y * 2));
          P.grounded = false;
        }
      }
      return null;
    }
    if (op.sb?.still && !h.blast && h.zone !== 'head') return { ...h, amount: h.amount * 0.5 };
    return h;
  },
  has: o => !!tool.held && tool.held.o === o,
  // ---------------------------------------------------------------- what the brains ask
  think() {},
  heard() {},
  wake() {},
  eyes: () => 1,
  hush: () => false,
  goals(B, add) {
    if (this.minds === 'hunt') return add('press', 0.5, null);
    add('idle', 0.3, null);
  },
  lead2(B, add) {
    add('idle', 0.1);
  },
  run: foes.run,
  stage: 'clear',
  prompt: () => null,
  /** the case and the little picture on the spawn gun, in his eyes and in his hands */
  dress() {
    const on = this.on && G.gun.slot === 'tool' && P.op?.human?.hold?.gun?.id === G.gun.def?.id,
      o = eyes.gunObject,
      m = P.op?.human?.hold?.model?.object;
    if (o) tool.dress(o, on, true);
    if (m) tool.dress(m, on, false, P.op.human.hold.model.mesh.layers.mask);
  },
  trigger: (tap, fire, dt) => tool.trigger(tap, fire, dt),
  // ---------------------------------------------------------------- time and weight
  setSlow(on, rate) {
    if (rate) this.rate = rate;
    this.slow = on ?? !this.slow;
    G.audio.play(this.slow ? 'swing' : 'cloth', { own: true, rate: this.slow ? 0.45 : 1.6, vol: 1.2 });
    this.save();
    panel.fresh();
  },
  setGravity(k) {
    this.g = k;
    G.grav = Math.max(k, 0.03);
    const S = D.world?.sys;
    if (S) S.SetGravity(D.world.v3(0, -T.GRAV * k, 0));
    T.rouse();
    for (const o of G.ops.list) if (!o.alive) G.humans.rouse(o);
    for (const d of D.arsenal.dropped) d.handle?.rec && D.world.bi.ActivateBody(d.handle.body.GetID());
    panel.fresh();
  },
  setMinds(m) {
    this.minds = m;
    for (const o of G.ops.list) if (o.brain) o.brain.rethink = 0;
    panel.fresh();
  },
  setFly(on) {
    P.fly = on ?? !P.fly;
    if (!P.fly) P.vel.y = 0;
    G.input.toggles.crouch = false;
    panel.fresh();
  },
  clearAll(what) {
    if (tool.held) tool.drop();
    if (what !== 'people') {
      T.clear();
      bang.clear();
      G.gadgets.reset();
      for (const d of D.arsenal.dropped.slice()) d.remove();
    }
    if (what !== 'things') for (const o of G.ops.list.slice()) people.remove(o);
    tool.done.length = 0;
  },
  rebuild() {
    G.world.reset();
    G.fx.reset?.();
    G.light.reset?.();
    G.nav?.reset?.(false);
    G.shadow.dirty = true;
    T.rouse();
  },
  detonate() {
    let n = G.gadgets.setOff(P.op);
    for (const t of T.things.slice())
      if (t.boom && !t.fuse) {
        T.lit(t, 0.05 + Math.min(1.5, n * 0.12));
        n++;
      }
    if (!n) G.hud.toast('Nothing here to set off', 'info');
    return n;
  },
  // ---------------------------------------------------------------- the physics, around every tick
  before(dt) {
    tool.before(dt);
    bang.pull(dt);
    bang.tug(dt);
    T.pre(D.tick);
    this.busy = !!tool.held || bang.busy() || T.busy();
  },
  after() {
    T.post((c, t, v, by) => people.struck(c, t, v, by));
  },
  // ---------------------------------------------------------------- the frame
  update(dt) {
    if (!this.on) return;
    // the wall clock: slow time must not make its own switch slow
    const t = real(),
      dr = Math.min(0.1, t - (this.clock || t));
    this.clock = t;
    const want = panel.open ? 0.02 : this.slow ? this.rate : 1;
    G.timeScale += (want - G.timeScale) * (1 - Math.exp(-(want < G.timeScale ? 11 : 7) * dr));
    if (Math.abs(G.timeScale - want) < 0.004) G.timeScale = want;
    if (this.ammo) {
      const g = G.gun.current;
      if (g) {
        g.ammo = g.st.mag;
        g.reserve = g.st.reserve;
        if (g.launcher) g.alt = 2;
      }
      for (const s of G.gadgets.slots) s.count = s.max;
    }
    if (this.god && P.op?.alive) P.op.hp = P.op.maxHp;
    this.keys();
    T.update(dt);
    bang.update(dt);
    people.follow();
    tool.draw(dt, G.gun.slot === 'tool' && standing(P.op));
    panel.hud(dr);
  },
  keys() {
    const I = G.input;
    if (I.pressed('sbSlow')) this.setSlow();
    if (I.pressed('sbMenu')) panel.toggle();
    if (I.pressed('sbUndo')) tool.undo();
    const has = G.gun.slot === 'tool';
    if (I.pressed('sbGrab') && has) tool.grab();
    if (!has && tool.held) tool.drop();
    // the right mouse button takes hold for as long as it is down
    if (has) {
      const on = !!I.toggles.ads && I.device !== 'touch';
      if (on && !this.rmb && !tool.held) tool.grab();
      if (!on && this.rmb && tool.held && I.device !== 'touch') tool.drop();
      this.rmb = on;
    } else this.rmb = false;
  },
  /** the wheel and the like: 1 up, -1 down. false: not for us */
  roll(n) {
    if (!this.on || G.gun.slot !== 'tool') return false;
    if (tool.held) tool.reach(n);
    else {
      const L = items.filter(i => i.tab === tool.item?.tab),
        i = L.indexOf(tool.item);
      tool.pick(L[(i - n + L.length) % L.length].id);
      G.audio.play('click', { own: true, vol: 0.5 });
    }
    return true;
  },
  reset() {
    if (!this.on) return;
    panel.close();
    tool.reset();
    bang.clear();
    people.reset();
    T.clear();
    W.off();
    this.setGravity(1);
    G.grav = 1;
    P.fly = false;
    this.slow = false;
    this.minds = 'guard';
    this.on = false;
    G.timeScale = 1;
    G.gun.dropTool();
    panel.off();
  },
};
export async function init() {
  G.sandbox = sandbox;
  await panel.init();
  G.on('worldChanged', e => sandbox.on && T.rouse(e.min, e.max));
  G.on('bulletPath', e => sandbox.on && e.to && bang.shoot(e.from, e.to));
  G.on('phase', e => {
    if (e.phase === 'menu') sandbox.reset();
  });
}
