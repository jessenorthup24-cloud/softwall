// People in the sandbox: made on the spot, picked up, thrown about. Their bodies are the same ones as everywhere else (src/body), so whoever is grabbed
// goes limp in the joints he has, and gets up again when he is let go and still can.
import * as THREE from 'three';
import { G, clamp } from '../core/ctx.js';
import { G as D } from '../dw/core/ctx.js';
import { nav } from '../ops/nav.js';
import { Captive } from '../rescue/captive.js';
const V = THREE.Vector3,
  rnd = Math.random,
  a = new V();
export const MOST = { low: 6, med: 10, high: 14 };
const NAMES = {
  defend: ['Rook', 'Slate', 'Harker', 'Dregs', 'Mallet', 'Cinder', 'Pike', 'Latch', 'Burr', 'Shank'],
  attack: ['Vesper', 'Flint', 'Osprey', 'Tully', 'Marrow', 'Juno'],
};
let n = 0;
export const gravity = () => G.grav ?? 1;
/** nobody at home: he stands there and lets it happen */
class Still extends Captive {
  constructor(op) {
    super(op);
    this.goal = { k: 'kid', key: 'kid', s: {}, t: 0 };
  }
  frame() {
    const o = this.op;
    o.want.set(0, 0, 0);
    o.wantCrouch = o.wantLean = 0;
    o.aimUp = o.ads = 0;
  }
  onHurt() {}
  onStun() {}
  say() {}
}
/** goes about the place, and runs when it gets loud */
class Walker extends Still {
  frame(dt) {
    Captive.prototype.frame.call(this, dt);
  }
  onHurt(h, amt) {
    super.onHurt();
    this.hurtT = G.time;
    this.kick(clamp(amt / 130, 0.06, 0.3));
    this.scareFor(5);
    this.from = h.shooter?.pos?.clone();
  }
  onStun() {
    this.scareFor(4);
  }
  stay() {
    const o = this.op,
      now = G.time,
      fear = now < this.fearT;
    if (!this.goTo || now > this.goT || (fear && !this.ran)) {
      this.ran = fear;
      this.goT = now + (fear ? 3 : 5 + rnd() * 9);
      let best = null,
        bs = -1e9;
      for (let i = 0; i < 12; i++) {
        const e = rnd() * 6.283,
          r = fear ? 6 + rnd() * 8 : 1.5 + rnd() * 5,
          c = nav.cell(a.set(o.pos.x + Math.cos(e) * r, o.pos.y, o.pos.z + Math.sin(e) * r), 3, true);
        if (c < 0) continue;
        const q = nav.pos(c),
          s = (fear && this.from ? q.distanceTo(this.from) : rnd() * 5) - Math.abs(q.y - o.pos.y) * 2;
        if (s > bs) {
          bs = s;
          best = q;
        }
      }
      this.goTo = best?.clone() || o.pos.clone();
    }
    this.move(this.goTo, fear ? 4.4 : 1.5, { loose: 0.5 });
    this.wantC = 0;
  }
}
export async function spawn(who, p, yaw) {
  const T = who.team,
    // a gun has to be there before he can hold it
    spec = who.family ? G.arsenal.defaultSpec(who.family) : who.civ ? null : G.arsenal.randomSpec(T, n);
  if (who.family) await G.arsenal.load?.([who.family]);
  const L = G.ops.list.filter(o => !o.isPlayer),
    max = MOST[G.q?.tier] || 10;
  if (L.length >= max) remove(L.find(o => !o.alive) || L.find(o => !G.sandbox.has(o)) || L[0]);
  const at = new V(p.x, p.y, p.z);
  const op = G.ops.spawn({
    team: T,
    pos: at,
    yaw,
    name: who.still ? 'Dummy' : who.civ ? 'Bystander' : NAMES[T][n % NAMES[T].length],
    spec,
    skill: who.skill || 'veteran',
    index: 1 + (n++ % 8),
    civ: !!who.civ,
    brain: who.still || who.civ ? o => (who.still ? new Still(o) : new Walker(o)) : undefined,
  });
  if (!op) return null;
  if (who.hp) op.hp = op.maxHp = who.hp;
  op.sb = who;
  if (who.civ) op.brain.wait = true;
  if (op.brain && !who.still && !who.civ) {
    G.gadgets.giveBot(op);
    if (op.gear) op.gear.mine = op.gear.c4 = op.gear.wire = 0;
    op.brain.alert = 1;
    op.brain.home = nav.room?.(at)?.id || null;
  }
  return op;
}
export function remove(op) {
  if (!op || op.isPlayer) return;
  op.alive = false;
  G.humans.free(op);
  op.root?.removeFromParent();
  op.body = op.gun = null;
  const i = G.ops.list.indexOf(op);
  if (i >= 0) G.ops.list.splice(i, 1);
}
// ---------------------------------------------------------------- hands on a body
const limps = new Map(); // op -> until
export const mid = (o, out = new V()) => {
  const h = o.human?.body?.h;
  return h && !o.human.body.light ? out.set(h.x[6], h.x[7], h.x[8]) : out.copy(o.pos).setY(o.pos.y + 1);
};
export const bone = (o, i, out) => {
  const h = o.human?.body?.h;
  return h && !o.human.body.light ? out.set(h.x[i * 3], h.x[i * 3 + 1], h.x[i * 3 + 2]) : out.copy(o.pos).setY(o.pos.y + 1.2);
};
export const boneOf = (o, joint) => {
  const b = o.human?.body;
  return b?.recOf({ joint })?.bi ?? 2;
};
/** he has no say over his body for so long */
export function limp(o, sec) {
  if (!o.human?.body) return;
  limps.set(o, Math.max(limps.get(o) || 0, G.time + sec));
  slack(o);
}
function slack(o) {
  const c = o.human,
    b = c?.body;
  if (!b) return;
  if (!o.alive) {
    c.asleep = false;
    c.drawn = false;
    c.dead = 0;
    return;
  }
  G.humans.wake(c, 1);
  if (b.light || b.fresh) return;
  if (b.st !== 'falling') b.fall();
  b.t = Math.min(b.t, 0.6); // no thought of landing or getting up yet
  b.calm = b.still = 0;
}
export const isLimp = o => (limps.get(o) || 0) > G.time;
/** the whole man, all of him the same. keep: how much of his own way he keeps */
export function push(o, v, keep = 1) {
  const c = o.human,
    h = c?.body?.h;
  if (!h || c.body.light) return;
  const H = D.world.Jolt.HEAPF32;
  for (let i = 0; i < h.R.length; i++) {
    const M = h.R[i].M;
    if (keep !== 1) for (let k = 0; k < 3; k++) H[M + k] *= keep;
    h.addVel(i, v.x, v.y, v.z);
  }
  if (!o.alive) c.body.wake();
}
export function at(o, i, J) {
  const h = o.human?.body?.h;
  if (!h || o.human.body.light) return;
  h.impulseAt(i, J.x, J.y, J.z, h.x[i * 3], h.x[i * 3 + 1], h.x[i * 3 + 2]);
}
/** held by bone i at p: what pulls him there this tick */
export function haul(o, i, p, dt) {
  const h = o.human?.body?.h;
  if (!h || o.human.body.light) return;
  const k = i * 3,
    want = a.set(p.x - h.x[k], p.y - h.x[k + 1], p.z - h.x[k + 2]).multiplyScalar(9);
  if (want.length() > 11) want.setLength(11);
  // the bone goes there, the rest of him comes along and does not swing for ever
  const H = D.world.Jolt.HEAPF32,
    M = h.R[i].M,
    m = 42;
  h.impulseAt(i, (want.x - H[M]) * m * 0.35, (want.y - H[M + 1]) * m * 0.35 + 72 * 9.81 * gravity() * dt, (want.z - H[M + 2]) * m * 0.35, h.x[k], h.x[k + 1], h.x[k + 2]);
  for (let j = 0; j < h.R.length; j++) {
    const Q = h.R[j].M;
    if (j !== i) {
      H[Q] += (want.x - H[Q]) * 0.05;
      H[Q + 1] += (want.y - H[Q + 1]) * 0.03;
      H[Q + 2] += (want.z - H[Q + 2]) * 0.05;
    }
    for (let e = 4; e < 7; e++) H[Q + e] *= 0.94;
  }
}
/** after a frame: the operator is where his body is */
export function follow() {
  for (const [o, t] of limps) {
    const c = o.human;
    if (!c || !G.ops.list.includes(o)) {
      limps.delete(o);
      continue;
    }
    if (G.time > t) {
      const y = c.body.h.o[1] - o.pos.y;
      if (!o.alive || G.time > t + 4 || y < 0.7) {
        limps.delete(o);
        continue;
      }
    } else slack(o);
    if (!o.alive || c.body.light || c.body.fresh) continue;
    const h = c.body.h;
    o.pos.set(h.o[0] - (c.sx || 0), h.o[1] - 0.45, h.o[2] - (c.sz || 0));
    o.vel.set(clamp(h.vel[0], -9, 9), clamp(h.vel[1], -12, 12), clamp(h.vel[2], -9, 9));
    o.grounded = false;
    o.vault = null;
    c.root.x = h.o[0];
    c.root.z = h.o[2];
    c.drive.px = c.drive.x = h.o[0];
    c.drive.pz = c.drive.z = h.o[2];
  }
}
export const reset = () => limps.clear();
/** a thing or a wall has met somebody. v: how fast, t: the thing, null when it was the house */
export function struck(c, t, v, by) {
  const o = c.op;
  if (!o?.alive || !G.ops.list.includes(o)) return;
  if (o.sbHit > G.time) return;
  let dmg = 0;
  if (t) {
    if (t.held || t.frag || t.nade) return;
    if (o.isPlayer && v < 5) return;
    dmg = v < 3 ? 0 : (v - 2.4) * Math.sqrt(t.mass) * (t.mass < 1.5 ? 1 : 3.4);
  } else if (isLimp(o) || o.flung > G.time) dmg = v < 5.5 ? 0 : (v - 5) * 9;
  if (dmg < 4) return;
  o.sbHit = G.time + 0.12;
  const d = t ? a.fromArray(t.handle.vel).normalize().clone() : new V(0, 1, 0),
    p = mid(o, new V());
  G.audio.play('flesh', { pos: p, vol: clamp(dmg / 60, 0.3, 1.2) });
  if (dmg > 25) G.audio.play('thud', { pos: p, vol: 0.8 });
  G.ops.damage(o, { amount: dmg, zone: 'torso', dir: d, point: p, shooter: t?.by || by || G.player.op, stats: { name: t ? t.name : 'The wall' }, impulse: Math.min(140, t ? t.mass * v : 30), blast: true });
  if (dmg > 18 && o.alive && !o.isPlayer && !o.downed) limp(o, 0.35);
}

