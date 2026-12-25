// G.gun: what the player's weapon does. The gun itself is in the hands of his body (src/dw/weapons/hold.js moves it, cycles it, reloads it and kicks);
// this decides when it may fire, where the bullets go, what is in the magazine, and tells the rest of the game about it.
import * as THREE from 'three';
import { G, PACE, clamp, damp, lerp, smooth } from '../core/ctx.js';
import { validate, defaultSpec, stats as statsOf, inMode } from '../arsenal/rules.js';
import { defOf } from './guns.js';
import { aim, muzzleOf } from './aim.js';
import { cam3 } from './camera.js';
import { eyes } from './eyes.js';
import { acts } from './acts.js';
import { FAMILIES } from '../arsenal/data.js';
import { feelOf, climb, rest, open, hop } from './feel.js';
import { reach } from '../core/weight.js';
const V = THREE.Vector3,
  D = Math.PI / 180,
  a = new V(),
  b = new V(),
  c = new V(),
  rt = new V(),
  up = new V(),
  mz = new V(),
  org = new V();
const slots = { primary: null, secondary: null, tool: null }; // tool: the spawn gun of src/sandbox, nobody else has one
const HOLD_REPEAT = 0.18,
  SEMI_GAP = 0.142;
let token = 0,
  fresh = true,
  cool = 0,
  buf = 0,
  holdT = 0,
  prev = false,
  burst = 0,
  shotN = 0,
  lastShot = -9,
  bloom = 0,
  drift = 0, // which way the last rounds pulled
  adsT = 0,
  hidden = false,
  altCool = 0,
  vaultT = 0,
  lampOn = null, // what is switched on: 1 light, 2 laser. null: nobody has touched the switch yet
  readyT = 0,
  lastAds = false,
  wasRl = null,
  wantRl = 0,
  stop = false,
  dropped = 0,
  toldT = 0;
const cur = () => slots[gun.slot],
  hold = () => {
    const h = G.player.op?.human?.hold;
    return h || null;
  };
function make(spec) {
  return defOf(spec).then(def => {
    const st = def.st;
    return {
      spec: def.spec,
      def,
      st,
      ammo: st.mag, // the hold writes these two while it reloads
      reserve: st.reserve,
      mode: 0,
      launcher: /GL40|_GL$/.test(def.spec.parts.underbarrel || ''),
      alt: 2,
      pistol: st.cls === 'pistol',
    };
  });
}
export const gun = {
  third: true,
  spec: null,
  stats: {},
  slot: 'primary',
  ammo: { mag: 0, reserve: 0 },
  ads: 0,
  busy: false,
  free: true, // nothing keeps the sights down
  ready: false, // the gun is up: he fired, aims or is about to
  spread: 0.03,
  zoom: 1.2,
  hitch: 0,
  get current() {
    return cur();
  },
  specs: () => [slots.primary?.spec, slots.secondary?.spec],
  get def() {
    return cur()?.def || null;
  },
  async setLoadout(p, s) {
    const t = ++token,
      [A, B] = await Promise.all([make(validate(p || defaultSpec('ar'))), make(validate(s && s.family ? s : defaultSpec('pistol')))]);
    if (t !== token) return;
    slots.primary = A;
    slots.secondary = B;
    this.reset();
    this.equip('primary', true);
  },
  /** the spawn gun: held like a pistol, but the trigger belongs to src/sandbox/tool.js */
  async giveTool(spec) {
    slots.tool = await make(validate(spec));
  },
  dropTool() {
    slots.tool = null;
    if (this.slot === 'tool') this.slot = 'primary';
  },
  reset() {
    cool = bloom = shotN = adsT = burst = drift = 0;
    fresh = true;
    hidden = false;
    readyT = 0;
    vaultT = 0;
    wantRl = 0;
    acts.stop(G.player.op);
    for (const k in slots) {
      const g = slots[k];
      if (!g) continue;
      g.ammo = g.st.mag;
      g.reserve = g.st.reserve;
      g.alt = g.launcher ? 2 : 0;
    }
  },
  equip(k, instant = false) {
    const g = slots[k];
    if (!g || (!instant && k === this.slot && this.spec)) return;
    if (instant) fresh = true;
    this.slot = k;
    this.spec = g.spec;
    this.stats = g.st;
    this.zoom = g.st.zoom;
    burst = 0;
    wantRl = 0;
    G.emit('equip', { spec: g.spec, slot: k, own: true });
  },
  reload() {
    const g = cur(),
      h = hold();
    if (!g || !h || h.rl || h.sw || G.player.safe || acts.busy(G.player.op)) return false;
    if (this.slot === 'tool') return false;
    if (g.ammo >= g.st.mag) return this.inspect(); // nothing to load: he looks it over
    if (g.reserve <= 0) return false;
    burst = 0;
    if (h.cyc >= 0) {
      wantRl = 0.8; // work the action first
      return true;
    }
    return !!h.reload();
  },
  melee() {
    const P = G.player;
    if (!cur() || P.safe || P.busy || acts.busy(P.op)) return;
    hold()?.stopReload();
    readyT = Math.max(readyT, 1.2);
    acts.play(P.op, 'melee', BLOW.dur, {
      ev: [
        [0.22, lunge],
        [0.33, doMelee],
      ],
    });
    // he winds up: the picture goes with his shoulder
    cam3.kick(0.012, -0.03);
    G.audio.play('cloth', { own: true, vol: 0.9 });
  },
  inspect() {
    const P = G.player,
      h = hold();
    if (!h || h.rl || h.sw || h.cyc >= 0 || P.sprint || P.busy || P.safe || P.ads > 0.2 || acts.busy(P.op) || !eyes.look()) return false;
    readyT = Math.max(readyT, 1.6);
    G.audio.play('cloth', { own: true, vol: 0.5 });
    return true;
  },
  toggleLight() {
    const st = cur()?.st,
      has = (st?.light ? 1 : 0) | (st?.laser ? 2 : 0);
    if (!has) {
      G.hud.toast?.('No light or laser on this gun', 'info');
      return 0;
    }
    // one switch: both, the light, the laser, nothing. What this gun lacks is left out
    const now = this.lamp & has,
      row = [3, 1, 2, 0].filter(b => (b & has) === b);
    lampOn = row[(row.indexOf(now) + 1) % row.length];
    G.audio.play('click', { own: true, vol: 0.4 });
    G.hud.toast?.(['Lights off', 'Light', 'Laser', 'Light and laser'][lampOn], 'info');
    G.emit('lamp', { op: G.player.op, bits: lampOn });
    return lampOn;
  },
  get lamp() {
    return lampOn ?? (G.map?.night ? 3 : 2);
  },
  get lightOn() {
    return !!(this.lamp & 1);
  },
  cycleMode() {
    const g = cur();
    if (!g || g.st.modes.length < 2) return null;
    g.mode = (g.mode + 1) % g.st.modes.length;
    this.stats = g.st = inMode(g.def.st, g.st.modes[g.mode]); // some guns work differently
    if (G.player.op?.spec === g.spec) G.player.op.stats = g.st;
    G.audio.play('click', { own: true, vol: 0.4 });
    G.hud.toast?.(g.st.modes[g.mode].toUpperCase(), 'info');
    return g.st.modes[g.mode];
  },
  get mode() {
    const g = cur();
    return g ? g.st.modes[g.mode] : 'auto';
  },
  hide(v) {
    hidden = !!v;
    if (hidden) {
      burst = 0;
      this.ads = adsT = G.player.ads = 0;
    }
  },
  vault(s) {
    vaultT = s;
    hold()?.stopReload();
  },
  get altAmmo() {
    const g = cur();
    return g?.launcher ? g.alt : null;
  },
  fireAlt() {
    const g = cur(),
      P = G.player,
      h = hold();
    if (!g?.launcher || P.safe || altCool > 0 || !h || !can(h, true)) return false;
    if (g.alt <= 0) {
      dry();
      altCool = 0.3;
      return false;
    }
    g.alt--;
    altCool = 0.9;
    readyT = 1.7;
    a.copy(aim.dir);
    const o = G.camera.position.clone().addScaledVector(a, 0.45);
    o.y -= 0.06;
    const v = a.clone().multiplyScalar(34);
    v.y += 1.6;
    v.addScaledVector(P.vel, 0.5);
    G.gadgets.launch?.(o, v, P.op);
    G.audio.gunshot?.({ stats: { cls: 'shotgun', suppressed: true }, own: true, pos: o });
    G.emit('noise', { pos: P.pos, loud: 0.7, team: P.op?.team });
    h.punch?.();
    P.recoil(2.2 * D, (Math.random() - 0.5) * 0.8 * D);
    cam3.kick(0.012, 0, 0.35);
    P.shake(0.22);
    return true;
  },
  resupply() {
    for (const k in slots) {
      const g = slots[k];
      if (!g) continue;
      g.reserve = g.st.reserve;
      g.alt = g.launcher ? 2 : 0;
    }
  },
  addAmmo(n) {
    const g = cur();
    if (g) g.reserve += n;
  },
  // kinds: place throw hammer plant detonate heal plate resupply drone, null stops
  playAction(kind, sec = 0.6) {
    const P = G.player,
      id = G.gadgets.slots?.[G.gadgets.active]?.id;
    if (!kind) return acts.stop(P.op, true);
    hold()?.stopReload();
    acts.play(P.op, kind === 'place' && id === 'wire' && P.busy === 'place' ? 'floor' : kind, sec, {
      id,
      loop: !!P.busy || sec > 1.2,
    });
  },
  /** a gun off the floor takes the place of the one in hand */
  /** a gun lying within reach that he looks at */
  near() {
    const P = G.player;
    if (!cur() || acts.busy(P.op)) return null;
    P.forward(b);
    let r = null,
      best = 1.5;
    for (const d of G.humans?.D.arsenal.dropped || []) {
      if (!d.def?.spec || d.t < 0.6) continue;
      a.set(d.pos[0], d.pos[1], d.pos[2]);
      const l = Math.hypot(a.x - P.pos.x, a.z - P.pos.z);
      if (l < best && Math.abs(a.y - P.pos.y) < 1.1 && a.sub(P.eye).normalize().dot(b) > 0.72) {
        best = l;
        r = d;
      }
    }
    return r;
  },
  pick(d) {
    if (!d?.def?.spec) return;
    const n = d.ammo?.ammo;
    d.remove();
    hold()?.stopReload();
    this.take(d.def.spec, Math.max(1, n ?? 1));
    G.audio.play('draw', { own: true });
  },
  async take(spec, ammo) {
    const k = this.slot === 'tool' ? 'primary' : this.slot,
      t = ++token,
      g = await make(spec);
    if (t !== token) return;
    g.ammo = Math.min(g.st.mag, ammo ?? g.st.mag);
    g.reserve = g.st.mag * 2;
    slots[k] = g;
    const h = hold();
    if (h?.gun && !h.slung && this.slot !== 'tool') h.drop(); // his own goes down in its place
    this.slot = '';
    this.equip(k);
  },
  update(dt) {
    step(this, Math.min(dt, 0.05));
  },
};
// ------------------------------------------------------------------ may he fire
function can(h, alt) {
  const P = G.player;
  return (
    P.alive &&
    !P.safe &&
    !P.busy &&
    !hidden &&
    P.view !== 'drone' &&
    !P.sprint &&
    vaultT <= 0 &&
    G.match.phase !== 'over' &&
    !h.sw &&
    h.gun?.id === cur().def.id &&
    h.up > 0.55 &&
    !(P.downed && P.beyond > 0) && // on the floor: only at what his body can turn the gun to
    eyes.away < 0.4 && // up from the run, back from looking at it
    h.cyc < 0 &&
    !h.shut &&
    (!h.rl || (h.rl.kind === 'shell' && cur().ammo > 0)) &&
    !acts.busy(P.op) &&
    (alt || cool <= 0) &&
    !['falling', 'dead'].includes(h.c.state)
  );
}
const dry = () => {
  G.emit('dryfire', { own: true, pos: aim.muzzle });
  G.emit('dw:empty', { op: G.player.op, gun: cur()?.def });
};
/** called by the hold's own shoot(): the round is out of the magazine, the action is running, now the bullets */
const off0 = { x: 0, y: 0 }, // how far the last round was off the line of the pattern, and this one
  off1 = { x: 0, y: 0 };
export function playerFire(h) {
  const P = G.player,
    g = cur(),
    st = g.st;
  lastShot = G.time;
  readyT = 2.4;
  // from the muzzle to what the dot is on. What the arms cannot hold (hits, one hand, a knock) is carried over from the real barrel
  muzzleOf(P.op, mz);
  const m = P.downed && h.rq ? h.rq : h.oq, // on the floor: the gun as it is seen (steady() in src/dw/physics/ragdoll.js)
    bx = 2 * (m[0] * m[2] + m[3] * m[1]),
    by = 2 * (m[1] * m[2] - m[3] * m[0]),
    bz = 1 - 2 * (m[0] * m[0] + m[1] * m[1]);
  a.copy(aim.exact).sub(mz);
  const close = a.length() < 0.7;
  if (close) a.copy(aim.dir);
  a.normalize();
  b.copy(aim.point).sub(mz).normalize();
  // on his feet the round goes where the sights are. Only a man who is thrown about or down shoots past them, with the real barrel
  const free = 0.09 + 0.03 * h.ads + 1.3 * a.angleTo(b) + h.tk * 1.2,
    off = Math.acos(clamp(b.x * bx + b.y * by + b.z * bz, -1, 1)),
    k = off > free && (!eyes.on || P.downed || h.c.state !== 'up') ? Math.min(0.8, (off - free) / off) * (eyes.on ? 0.5 : 1) : 0;
  if (k > 0) a.add(c.set(bx, by, bz).sub(b).multiplyScalar(k)).normalize();
  org.copy(mz);
  // something so close that the barrel reaches past it, or nearly: along the sights, and at a man from where the shooter stands
  if (aim.dist < c.copy(mz).sub(G.camera.position).dot(aim.dir) + 0.06 || a.angleTo(aim.dir) > 0.35) {
    a.copy(aim.dir);
    if (aim.op) org.copy(P.eye);
  }
  rt.crossVectors(a, up.set(0, 1, 0)).normalize();
  if (rt.lengthSq() < 0.1) rt.set(1, 0, 0);
  up.crossVectors(rt, a);
  const n = st.pellets,
    sp = gun.spread,
    r0 = Math.random() * 6.28,
    seen = eyes.muzzle(new V()),
    from = seen || mz.clone();
  if (seen) seen.real = mz.clone(); // the recording keeps the real one
  for (let i = 0; i < n; i++) {
    let r, t;
    if (n > 1) {
      const ring = i === 0 ? 0 : i <= Math.ceil((n - 1) * 0.4) ? 0.48 : 1;
      r = sp * (ring * 0.9 + Math.random() * 0.22);
      t = r0 + i * 2.399;
    } else {
      r = sp * Math.sqrt(Math.random()) * (0.55 + 0.45 * Math.random());
      t = Math.random() * 6.283;
    }
    const dir = a
      .clone()
      .addScaledVector(rt, Math.cos(t) * r)
      .addScaledVector(up, Math.sin(t) * r)
      .normalize();
    G.ballistics.fire({ origin: org, dir, stats: st, shooter: P.op, tracerFrom: from, own: true });
  }
  G.emit('shot', {
    op: P.op,
    own: true,
    pos: mz.clone(),
    seen,
    dir: a.clone(),
    stats: st,
    suppressed: st.suppressed,
    left: g.ammo,
    max: st.mag,
    barrel: [bx, by, bz],
  });
  // what stays on the sights is the pattern of the gun, what swings back is the shove
  const pat = st.pattern,
    i = Math.min(shotN, 40),
    pt = pat[i < pat.length ? i : pat.length - 6 + ((((i - pat.length) % 6) + 6) % 6)] || pat[i % pat.length],
    one = 1 + h.one * 0.7,
    F = feelOf(st),
    kk = lerp(1.05, 0.86, gun.ads) * (1 - 0.2 * (P.crouch || 0)) * (1 + 0.15 * clamp((P.speed || 0) / PACE / 4.2, 0, 1)) * one * (G.input.touch ? 0.88 : 1),
    zk = 1 / Math.pow(Math.max(1, lerp(1, st.zoom, gun.ads)), 0.35);
  // it leans to one side for a few rounds, then to the other: a pattern to learn, and never quite the same twice
  drift = clamp(drift * 0.72 + (Math.random() - 0.5) * 1.1, -1, 1);
  // on top of that line every round jumps somewhere of its own
  const line = climb(st.recoilV) * (F.up || 1) * pt[1] * (0.88 + Math.random() * 0.24);
  hop(st, FAMILIES[g.spec.family]?.st, shotN, off0, off1);
  P.recoil(
    Math.max(-0.4 * line, line + off1.y - off0.y) * D * kk * zk,
    -(st.recoilH * F.side * (pt[0] + drift * 0.8) + off1.x - off0.x) * D * kk * zk,
    rest(st.rpm),
    shotN + 1
  );
  off0.x = off1.x;
  off0.y = off1.y;
  // and the jolt that is over at once, the first round of a burst harder
  const soft = st.suppressed ? 0.8 : 1,
    K = (shotN ? 1 : 1.3) * zk * one * soft * lerp(1, 0.85, gun.ads);
  cam3.jolt(F.snap * D * K, (Math.random() - 0.5) * 1.1 * F.snap * D * K, F.push * K);
  cam3.rattle(F.rattle * zk * soft * (0.75 + 0.25 * bloom));
  shotN++;
  bloom = Math.min(1, bloom + F.heat * (g.mode && st.modes[g.mode] === 'semi' ? 1.3 : 1));
}
/* The blow: dur seconds in all, reach from his eyes in metres, how far he throws himself after it. The way the gun goes is BLOW in src/tps/eyes.js */
const BLOW = { dur: 0.84, reach: 2.1, step: 3.6 };
// a stock sweeps, it does not poke: straight ahead first, then to the sides and down
const SWEEP = [
  [0, 0],
  [0.13, 0],
  [-0.13, 0],
  [0, -0.16],
  [0.27, -0.04],
  [-0.27, -0.04],
  [0.44, -0.08],
  [-0.44, -0.08],
  [0.1, -0.3],
  [-0.1, -0.3],
];
let mark = null; // whom he swings at
function struck(reach) {
  const P = G.player,
    yaw = P.viewYaw,
    pit = P.viewPitch;
  let w0 = null;
  for (const [y, p] of SWEEP) {
    const q = clamp(pit + p, -1.4, 1.4);
    a.set(-Math.sin(yaw + y) * Math.cos(q), Math.sin(q), -Math.cos(yaw + y) * Math.cos(q));
    const w = G.world.raycast(P.eye, a, reach, {}),
      h = G.ops.raycast(P.eye, a, w ? w.dist : reach, P.op);
    if (h && h.op.team !== P.op.team) return { h, w };
    if (!y && !p) w0 = h ? { h, w } : { w };
  }
  // he has stepped aside while the stock was on its way: it comes round after him
  if (mark?.alive && Math.hypot(mark.pos.x - P.pos.x, mark.pos.z - P.pos.z) < reach - 0.25) {
    a.copy(mark.pos).setY(mark.pos.y + (mark.downed ? 0.3 : lerp(1.3, 0.8, mark.crouch || 0))).sub(P.eye).normalize();
    if (-Math.sin(yaw) * a.x - Math.cos(yaw) * a.z > 0.5 * Math.hypot(a.x, a.z)) {
      const w = G.world.raycast(P.eye, a, reach, {}),
        h = G.ops.raycast(P.eye, a, w ? w.dist : reach, P.op);
      if (h?.op === mark) return { h, w };
    }
  }
  P.forward(a);
  return w0;
}
/** his whole weight goes into it */
function lunge() {
  const P = G.player;
  if (!P.alive) return;
  G.audio.play('swing', { own: true, vol: 1.15, rate: 0.86 });
  cam3.kick(-0.03, 0.055, 0.5);
  if (!P.grounded || P.downed) return;
  mark = null;
  const s = struck(BLOW.reach + 0.9),
    v = s?.h ? clamp((s.h.dist - 0.8) * 6, 0.4, BLOW.step) : s?.w ? 0.3 : BLOW.step * 0.55,
    now = -Math.sin(P.yaw) * P.vel.x - Math.cos(P.yaw) * P.vel.z,
    add = Math.max(0, v - Math.max(0, now) * 0.6);
  mark = s?.h && s.h.op.team !== P.op.team ? s.h.op : null;
  P.vel.x -= Math.sin(P.yaw) * add;
  P.vel.z -= Math.cos(P.yaw) * add;
}
function doMelee() {
  const P = G.player;
  if (!P.alive) return;
  const s = struck(BLOW.reach),
    h = s?.h,
    w = s?.w,
    eye = P.eye,
    act = hold()?.over;
  if (h) {
    // the stock comes from his right: the man goes back, round and off his feet
    const dir = a.clone(),
      side = c.set(-Math.cos(P.viewYaw), 0, Math.sin(P.viewYaw)),
      push = dir.clone().multiplyScalar(0.9).addScaledVector(side, 0.42).setY(dir.y * 0.5 + 0.2).normalize(),
      zone = h.zone === 'head' ? 'head' : 'torso';
    const r =
      G.ops.damage(h.op, {
        amount: 130,
        zone,
        joint: h.joint,
        impulse: 135,
        dir: push,
        point: h.point,
        shooter: P.op,
        stats: { name: 'Melee', melee: true },
      }) || {};
    G.emit('opHit', {
      op: h.op,
      zone,
      point: h.point.clone(),
      normal: h.normal,
      dir: push.clone(),
      amount: 130,
      killed: !!r.killed,
      shooter: P.op,
      own: true,
      melee: true,
      dist: h.dist,
    });
    act?.jam?.(0.075);
    cam3.kick(0.05, 0.03, -1.3);
    P.shake(0.5);
    P.vel.x *= 0.3;
    P.vel.z *= 0.3;
    G.audio.play('meleeHit', { own: true, vol: 1.25 });
    G.audio.play('flesh', { own: true, vol: 0.9 });
    G.audio.play('thud', { own: true, vol: 0.8, rate: 0.8, delay: 0.012 });
    eyes.jar(1);
  } else {
    P.forward(a);
    const q = G.world.melee?.(eye, a, 1, !w) || w;
    if (!q) return;
    act?.jam?.(0.055);
    cam3.kick(0.035, -0.02, -0.9);
    P.shake(0.38);
    P.vel.x *= 0.3;
    P.vel.z *= 0.3;
    G.audio.play('meleeWall', { own: true, pos: q.point.clone(), vol: 1.15 });
    G.audio.play('thud', { own: true, vol: 0.55, rate: 0.9 });
    eyes.jar(0.75);
  }
}
// ------------------------------------------------------------------ per frame
function step(me, dt) {
  const g = cur(),
    P = G.player,
    I = G.input,
    T = I.toggles || {},
    h = hold();
  if (!g || !me.spec) return;
  me.ammo.mag = g.ammo;
  me.ammo.reserve = g.reserve;
  if (!h) return;
  if (!P.alive) {
    me.busy = me.ready = false;
    me.ads = P.ads = 0;
    prev = false;
    return; // what fell from his hands stays on the floor
  }
  h.ext = true;
  if (h.over?.loop && !h.over.job && !P.busy) h.over.end = true; // the work is done, hands back to the gun
  if (P.op.spec !== g.spec) {
    // what others, the sounds and the recorder see in his hands
    P.op.spec = g.spec;
    P.op.stats = g.st;
  }
  // ---- the right gun in the right hands
  if (h.gun?.id !== g.def.id && (!h.sw || h.sw.id !== g.def.id) && (!acts.busy(P.op) || fresh)) h.equip(g.def.id, fresh || !h.gun, g);
  if (h.gun && h.inv[h.gun.id] !== g && h.gun.id === g.def.id) {
    h.gun = null;
    h.equip(g.def.id, true, g);
  }
  fresh = false;
  if (h.gun?.id === g.def.id) {
    h.gun.self = g.st.self; // by itself or by hand
    h.gun.rpm = g.st.rpm;
  }
  const live = P.alive && P.view !== 'drone' && G.match.phase !== 'menu' && !hidden,
    it = h.c.intent;
  cool = Math.max(cool - dt, -0.05);
  altCool -= dt;
  buf -= dt;
  vaultT = Math.max(0, vaultT - dt);
  if (!live) {
    me.busy = me.free = false;
    me.ads = P.ads = 0;
    it.aiming = it.fire = false;
    it.ready = P.alive && G.match.phase !== 'over' ? false : it.ready;
    prev = false;
    return;
  }
  // ---- buttons
  const fire = !!I.held?.fire,
    tap = I.pressed('fire') || (fire && !prev);
  prev = fire;
  holdT = fire ? holdT + dt : 0;
  const mode = g.st.modes[g.mode] || 'semi',
    working = acts.busy(P.op);
  if (tap) buf = g.st.rpm < 200 ? 0.34 : 0.2; // long enough to bring the gun up first
  if (I.pressed('alt') && !P.safe) me.fireAlt();
  if (I.pressed('light')) me.toggleLight();
  if (!P.safe) {
    if (me.slot === 'tool') {
      if (I.pressed('reload')) G.sandbox.tool.turn += Math.PI / 4;
      if (I.pressed('inspect')) G.sandbox.tool.undo();
    } else if (I.pressed('reload')) me.reload();
    if (I.pressed('swap') && !P.busy && !working) me.equip(me.slot === 'primary' ? 'secondary' : me.slot === 'secondary' && slots.tool ? 'tool' : 'primary');
    if (I.pressed('melee')) me.melee();
    if (I.pressed('inspect')) me.inspect();
  }
  if (h.rl) {
    if (P.sprint && h.rl.kind !== 'shell' && h.rl.t < 0.12) h.stopReload(); // sprinting off right away cancels, later he finishes on the run
    if (h.rl && h.rl.kind === 'shell' && (tap || fire || I.raise) && g.ammo > 0) stop = true;
    if (stop && h.rl && h.rl.t < 0.4) {
      h.stopReload();
      stop = false;
      if (h.needRack) {
        h.needRack = false;
        h.cyc = 0;
      }
    }
  } else stop = false;
  if (tap && !P.sprint && g.ammo <= 0 && !h.rl && !h.sw && cool <= 0 && !P.safe && !working) {
    dry();
    cool = 0.12;
    me.reload();
  }
  if (g.ammo <= 0 && g.reserve > 0 && !h.rl && !h.sw && h.cyc < 0 && G.time - lastShot > 0.28 && !P.busy && !working && !P.safe) me.reload();
  if (wantRl > 0 && (wantRl -= dt) > 0 && h.cyc < 0 && h.reload()) wantRl = 0;
  // a wall in the way of the barrel: say so once, the gun itself shows it
  if (tap && h.shut && !P.sprint && !P.safe && !working && G.time - (toldT || -99) > 6) {
    toldT = G.time;
    G.hud.toast?.(h.why === 2 ? 'Glass in front of the gun: hit it or step back' : h.why === 1 ? 'Boards in front of the gun: hit them or step back' : 'No room for the gun here, step back', 'info');
  }
  if (me.slot === 'tool') {
    // not a weapon: nothing leaves the barrel but what the sandbox makes
    if (!P.sprint && !P.safe && !P.busy && !working && !h.sw && h.up > 0.5) G.sandbox.trigger(tap, fire, dt);
    buf = 0;
    burst = 0;
  }
  // ---- the trigger. Keeping it down repeats semis, bursts and hand-worked guns; the short wait means one tap is always one shot
  const again = fire && holdT > HOLD_REPEAT && (mode !== 'semi' || g.st.modes.length < 2 || G.time - lastShot > SEMI_GAP),
    want = me.slot === 'tool' ? false : mode === 'auto' ? fire || buf > 0 : mode === 'burst' ? burst > 0 || buf > 0 || again : buf > 0 || again;
  if (want || fire) readyT = Math.max(readyT, 1);
  if (want && g.ammo > 0 && can(h)) {
    if (h.rl) h.stopReload();
    if (mode === 'burst' && burst <= 0) burst = 3;
    let n = 0;
    do {
      cool += 60 / g.st.rpm;
      h.shoot();
      n++;
      if (mode === 'burst' && --burst <= 0) {
        cool += 0.16;
        break;
      }
    } while (mode === 'auto' && cool < 0 && g.ammo > 0 && n < 2);
    if (mode !== 'auto' || !fire) buf = 0;
  }
  if (g.ammo <= 0) burst = 0;
  const quiet = G.time - lastShot;
  if (quiet > Math.max(0.22, rest(g.st.rpm))) shotN = 0;
  if (quiet > rest(g.st.rpm)) bloom = Math.max(0, bloom - dt * 3.4);
  // ---- sights
  me.free = !h.shut && !P.safe && !P.sprint && vaultT <= 0 && !P.busy && !working && !h.sw && (!h.rl || g.st.single);
  const canAds = !!T.ads && me.free && me.slot !== 'tool'; // there the button takes hold of things
  adsT = clamp(adsT + (canAds ? dt / (g.st.adsTime / 1000) : -dt / ((g.st.adsTime / 1000) * 0.82)), 0, 1);
  const ae = reach(adsT);
  P.ads = me.ads = ae;
  if (canAds !== lastAds) {
    lastAds = canAds;
    G.emit('ads', { on: canAds, own: true });
  }
  readyT -= dt;
  me.ready =
    !P.sprint &&
    !P.safe &&
    !P.busy &&
    vaultT <= 0 &&
    (eyes.on || canAds || ae > 0.3 || readyT > 0 || (h.rl && h.rl.t < 0.9) || P.downed || Math.abs(P.lean) > 0.2 || (P.op.danger ?? 0) > 0);
  if (canAds) readyT = Math.max(readyT, 0.5);
  me.zoom = g.st.zoom;
  // ---- what his body is told
  h.wish = !P.sprint && !P.safe && !P.busy && !working && !h.sw && !P.downed && (!!T.ads || fire || buf > 0); // room for the gun, please (src/body/room.js)
  it.aiming = canAds || (h.shut && h.wish); // no room yet: it is the aimed gun that needs it
  it.ready = me.ready;
  it.fire = want && me.ready;
  it.reload = false;
  it.aim[0] = aim.point.x;
  it.aim[1] = aim.point.y;
  it.aim[2] = aim.point.z;
  const X = (it.exact ||= [0, 0, 0]);
  X[0] = aim.exact.x;
  X[1] = aim.exact.y;
  X[2] = aim.exact.z;
  // ---- spread
  const mv = clamp((P.speed || 0) / PACE / 4.2, 0, 1.3),
    air = P.grounded ? 0 : 1,
    v = h.c.body?.vitals,
    hurt = v ? 1 - v.arm.R : 0,
    hs = g.st.spreadHip * 0.8 * (1 + mv * 0.55 + air * 1.6 - 0.22 * P.crouch) * (P.spreadMul || 1),
    as = g.st.spreadAds * (1 + mv * 1.3 + air * 5) + open(g.st, FAMILIES[g.spec.family]?.st.v, bloom) * (1 + mv * 0.5);
  me.spread =
    lerp(hs, as, smooth(clamp((ae - 0.4) / 0.6, 0, 1))) * (1 + bloom * lerp(g.st.pellets > 1 ? 0.35 : 0.85, 0, ae)) * (1 + h.one * 0.8 + hurt * 0.9);
  // ---- a breathing scope moves the picture, dot and bullet stay together
  const sway = g.st.zoom >= 2.2 ? ae * 0.0011 * g.st.sway * (1 - 0.45 * P.crouch) * (1 + clamp(P.speed / PACE, 0, 3) * 0.35) * (1 + hurt) : 0;
  P.swayX = (Math.sin(G.time * 0.71) + 0.5 * Math.sin(G.time * 1.63 + 2)) * sway;
  P.swayY = (Math.sin(G.time * 0.93 + 1) + 0.5 * Math.sin(G.time * 1.37)) * sway;
  // ---- news about the reload
  if (h.rl !== wasRl) {
    if (h.rl) G.emit('reload', { own: true, stage: 'out', pos: P.pos, family: g.spec.family, cls: g.st.cls, dur: h.rl.dur });
    else if (wasRl) G.emit('reload', { own: true, stage: 'done', pos: P.pos });
    wasRl = h.rl;
  }
  me.busy = !!(h.rl || h.sw || h.cyc >= 0 || working);
  me.ammo.mag = g.ammo;
  me.ammo.reserve = g.reserve;
  P.op.lamp = me.lamp & ((g.st.light ? 1 : 0) | (g.st.laser ? 2 : 0));
  h.model?.glow?.(P.op.lamp & 1, P.op.lamp & 2);
  void damp;
  void dropped;
  void statsOf;
}
