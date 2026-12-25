// Every operator is a Deadweight human: this is the bridge. It owns the physics clock, tells each body what its operator wants, decides how much
// simulation a man gets, and hands back what happened to him. G.humans.
import * as THREE from 'three';
import { G, clamp, damp, wrapAngle, smooth } from '../core/ctx.js';
import { litMaterial } from '../core/materials.js';
import { LAYER_CAST_DYN } from '../core/shadow.js';
import { G as D, on, emit } from '../dw/core/ctx.js';
import { TIERS } from '../dw/core/quality.js';
import { initSim } from '../dw/core/setup.js';
import { Character } from '../dw/core/character.js';
import { S, Pose } from '../dw/core/pose.js';
import { attachAnim } from '../dw/motion/index.js';
import { attachBody } from '../dw/physics/ragdoll.js';
import { attachHold } from '../dw/weapons/index.js';
import { Hold } from '../dw/weapons/hold.js';
import { loadBody, makeView } from '../dw/body/index.js';
import * as house from './house.js';
import { litSkin } from './skin.js';
import { HumanRig, G_ } from './rig.js';
import { castPose, ZONE } from './hits.js';
import { dress } from './dress.js';
import { room } from './room.js';
import { EXTRA } from '../arsenal/families/index.js';
import { mkStance, legs } from './crouch.js';
import { goDown, getUp, follow, extra, hands, scared, kneel } from './states.js';
const V = THREE.Vector3,
  PI = Math.PI,
  H = 1 / 60,
  headless = typeof document === 'undefined';
const GUNS = {
  ar: ['m4', 'ar'],
  ak: ['ak', 'akm'],
  br: ['br'],
  bullpup: ['bull'],
  smg: ['smg'],
  pdw: ['pdw'],
  lmg: ['lmg'],
  pump: ['pump', 'field'],
  breakaction: ['sxs', 'coach'],
  lever: ['lever'],
  sniper: ['bolt'],
  amr: ['amr'],
  pistol: ['duty', 'tac'],
  revolver: ['rev', 'snub'],
};
for (const id in EXTRA) GUNS[id] = EXTRA[id].ref;
const a = new V(),
  b = new V(),
  hitOut = { t: 0, s: null, n: [0, 0, 0], surface: '' },
  R = { op: null, zone: '', joint: '', region: '', side: null, surface: '', dist: 0, point: new V(), normal: new V() };
let acc = 0,
  ready = false,
  blood = null;
const tier = () => (G.q?.tier === 'low' ? 'low' : G.q?.tier === 'high' ? 'high' : 'mid');
// how many besides the player may have full muscles just for being close
const NEAR = { low: 0, mid: 2, high: 4 },
  SORE = { low: 1, mid: 3, high: 6 }, // and how many more because they have just been hit
  DIST = { low: 0, mid: 5, high: 8 };

export const humans = {
  D,
  list: D.chars,
  timing: { sim: 0, step: 0, view: 0, n: 0, full: 0 },
  get ready() {
    return ready;
  },
  async init() {
    D.q = { ...TIERS[tier()] };
    D.q.lod = 0;
    D.scene = G.scene;
    D.camera = G.camera;
    D.renderer = G.renderer;
    D.skin = litSkin;
    D.floor = house.floor;
    await initSim();
    if (!headless) await loadBody();
    house.init();
    room.init();
    D.room = G.room = room;
    for (const n of ['shot', 'hit', 'impact', 'mech', 'reload', 'thud', 'foot', 'state', 'dead', 'drop', 'casing', 'eject', 'empty', 'pickup'])
      on(n, e => G.emit('dw:' + n, Object.assign({}, e, { op: (e?.char || e)?.op })));
    G.on('quality', () => {
      if (!D.world) return;
      const t = TIERS[tier()];
      Object.assign(D.q, { name: t.name, substeps: t.substeps });
    });
    // a gun lying on what has just been blown away
    G.on('worldChanged', e => {
      for (const g of D.arsenal?.dropped || []) {
        const p = g.pos;
        if (
          g.handle?.body &&
          p[0] > e.min[0] - 0.6 &&
          p[0] < e.max[0] + 0.6 &&
          p[2] > e.min[2] - 0.6 &&
          p[2] < e.max[2] + 0.6 &&
          p[1] > e.min[1] - 0.6 &&
          p[1] < e.max[1] + 1
        ) {
          house.need(p[0], p[1], p[2], 0.6);
          D.world.bi.ActivateBody(g.handle.body.GetID());
        }
      }
    });
    G.on('opDowned', e => goDown(e.op, e, (c, s) => this.wake(c, s)));
    G.on('opRevived', e => getUp(e.op));
    ready = true;
  },
  // ---------------------------------------------------------------- coming and going
  spawn(op) {
    const yaw = op.yaw + PI,
      c = new Character({ player: op.isPlayer, x: op.pos.x, y: op.pos.y, z: op.pos.z, yaw, seed: op.id * 7 + 3 });
    c.op = op;
    c.floorAt = (x, z, y) => G.world.floorAt(x, z, y);
    c.dress = dress(op);
    c.parent = op.root;
    c.target.p[0] += op.pos.x;
    c.drive = {
      x: op.pos.x,
      z: op.pos.z,
      dx: 0,
      dz: 0,
      vx: 0,
      vz: 0,
      px: op.pos.x,
      pz: op.pos.z,
      kx: 0,
      kz: 0,
      limpL: 0,
      limpR: 0,
      push(x, z) {
        this.kx += x;
        this.kz += z;
      },
    };
    c.hot = 0;
    c.stance = mkStance();
    c.extra = h => extra(c, h);
    if (!op.civ) c.legs = h => legs(c, h);
    c.hands = () => (op.civ ? scared(c) : hands(c));
    attachAnim(c);
    attachBody(c);
    attachHold(c, op.civ ? null : gunFor(op, op.spec));
    c.body.immortal = true;
    c.body.setLight(true);
    D.chars.push(c);
    op.human = c;
    if (!headless) {
      makeView(c);
      op.body = c.view.object;
      op.body.layers.enable(LAYER_CAST_DYN);
      op.body.visible = false;
    }
    intent(op, c, H, true);
    c.anim.update(H);
    c.hold.pre(H);
    c.pose.copy(c.target);
    c.prev.copy(c.target);
    c.hold.post(H);
    c.out.copy(c.pose);
    c.tk = D.tick;
    op.rig.read(c.out);
    G.hands?.give(op, op.spec, true);
    return c;
  },
  free(op) {
    const c = op.human;
    if (!c) return;
    op.human = null;
    const i = D.chars.indexOf(c);
    if (i >= 0) D.chars.splice(i, 1);
    c.dispose();
  },
  clear() {
    for (const o of G.ops.list) this.free(o);
    for (const d of [...(D.arsenal?.dropped || [])]) d.remove();
    acc = 0;
  },
  equip(op, spec, now = false) {
    const c = op.human;
    if (!c || !c.alive) return;
    if (G.hands) G.hands.give(op, spec, now);
    else c.hold.equip(gunFor(op, spec), now);
  },
  // ---------------------------------------------------------------- bullets
  raycast(o, d, max = 100, opt = {}) {
    let best = max,
      hit = null;
    for (const c of D.chars) {
      const op = c.op;
      if (op === opt.ignore || (!op.alive && !opt.dead)) continue;
      const pose = G.frame - c.outT < 2 ? c.out : c.pose, // as he was last seen: arms and gun a wall keeps back are not on the other side of it
        p = pose.wp,
        x = (p[0] + p[S.J.chest * 3]) / 2 - o.x,
        y = (p[1] + p[S.J.chest * 3 + 1]) / 2 - 0.15 - o.y,
        z = (p[2] + p[S.J.chest * 3 + 2]) / 2 - o.z,
        t = x * d.x + y * d.y + z * d.z;
      if (t !== t) continue; // a body the physics lost
      if (x * x + y * y + z * z - t * t > 1.56 || t < -1.25 || t - 1.25 > best) continue;
      if (!castPose(pose, o.x, o.y, o.z, d.x, d.y, d.z, best, hitOut)) continue;
      best = hitOut.t;
      hit = op;
      const s = hitOut.s;
      R.joint = s.joint;
      R.region = s.region;
      R.side = s.side;
      R.zone = ZONE[s.region];
      R.surface = hitOut.surface;
      R.normal.set(hitOut.n[0], hitOut.n[1], hitOut.n[2]);
    }
    if (!hit) return null;
    R.op = hit;
    R.dist = best;
    R.point.copy(o).addScaledVector(d, best);
    return R;
  },
  // ---------------------------------------------------------------- what a hit does to the body. h: the damage record, amt: what it took
  hit(op, h, amt) {
    const c = op.human;
    if (!c || !c.body) return;
    this.wake(c, 3.5);
    if (h.blast) return blast(c, h, amt);
    const st = h.stats || {},
      dir = h.dir && h.dir.lengthSq() > 1e-6 ? [h.dir.x, h.dir.y, h.dir.z] : [0, 0, 0],
      region = h.region || { head: 'head', torso: 'torso', arm: 'arm', leg: 'leg' }[h.zone] || 'torso';
    if (h.fall) return void c.body.buckle(null, 1.4, { pitch: 0.4 });
    c.body.hit({
      point: h.point ? [h.point.x, h.point.y, h.point.z] : null,
      dir,
      impulse: h.impulse ?? clamp(1.4 + (st.damage || amt) * 0.11, 2, 8),
      damage: clamp(amt / 100, 0.02, 0.6),
      joint: h.joint,
      region: region === 'head' ? 'torso' : region, // life and death are Softwall's business
      head: h.zone === 'head',
      side: h.side || (region === 'arm' || region === 'leg' ? (Math.random() < 0.5 ? 'L' : 'R') : null),
      surface: h.surface || 'flesh',
    });
  },
  kill(op, h) {
    const c = op.human;
    if (!c) return;
    this.wake(c, 99);
    c.body.immortal = false;
    c.body.vitals.hp = 0;
    if (h.blast) blast(c, h, 90);
    else if (h.dir && h.dir.lengthSq() > 1e-6 && !h.bled) {
      const k = clamp((h.stats?.damage || 34) * (h.stats?.pellets > 1 ? 4 : 1) * 0.35, 10, 34);
      c.body.push([h.dir.x, h.dir.y, h.dir.z], k);
    }
    c.body.kill(null, h.zone === 'head' && !h.blast ? 'head' : h.bled ? 'bleed' : 'torso');
  },
  /** a body at rest: something under or beside it is gone */
  rouse(op) {
    const c = op.human;
    if (!c || c.body.light) return;
    if (c.asleep) c.asleep = false;
    c.dead = 0;
    around(c);
    c.body.wake();
  },
  toss(op, dir, k) {
    this.rouse(op);
    const c = op.human;
    if (!c) return;
    const g = k * 14;
    for (const [i, w] of [
      [0, 0.35],
      [2, 0.45],
      [3, 0.05],
      [13, 0.15],
    ])
      c.body.h.impulseAt(i, dir.x * g * w, dir.y * g * w, dir.z * g * w, ...c.body.h.x.subarray(i * 3, i * 3 + 3));
  },
  /** a mark that stays on the clothes. Returns what a recording needs to draw it again */
  wound(op, p, dir, o) {
    const c = op.human,
      v = c?.view;
    if (!v) return null;
    let j = o.joint;
    if (!j) {
      const h = castPose(c.out, p.x - dir.x * 0.3, p.y - dir.y * 0.3, p.z - dir.z * 0.3, dir.x, dir.y, dir.z, 0.7, hitOut);
      j = h ? h.s.joint : 'chest';
    }
    v.wound(j, [p.x, p.y, p.z], [dir.x, dir.y, dir.z], {
      hole: o.armor && !o.exit ? 0.008 : o.exit ? 0.013 : 0.009,
      blood: o.armor && !o.exit ? 0 : 1,
      size: o.size,
      run: o.exit ? 0.26 : 0.2,
    });
    const w = v.wounds.at(-1),
      u = v.object.material.userData.u,
      a = u.uW.value[w.slot],
      g = u.uG.value[w.slot],
      f = x => Math.round(x * 1e4) / 1e4;
    return { s: w.slot, x: f(a.x), y: f(a.y), z: f(a.z), size: w.size, hole: w.hole, blood: w.blood, run: w.run, gx: f(g.x), gy: f(g.y), gz: f(g.z) };
  },
  shove(op, dir, J) {
    const c = op.human;
    if (!c) return;
    this.wake(c, 3);
    c.body.shove([dir.x, dir.y, dir.z], J);
  },
  /** full muscles for a while */
  wake(c, sec = 2.5) {
    c.hot = Math.max(c.hot, D.time + sec);
    if (c.body.light) {
      c.body.setLight(false);
      first(c);
    }
  },
  // ---------------------------------------------------------------- the frame
  update(dt) {
    if (!ready || !G.ops.list.length) return;
    const t0 = performance.now();
    house.warm(G.match.phase === 'prep' ? 4 : 0.7);
    acc += dt;
    let n = Math.floor(acc / H + 1e-6);
    if (n > 5) {
      acc -= (n - 5) * H;
      n = 5;
    }
    acc -= n * H;
    if (acc < 0) acc = 0;
    for (const c of D.chars) intent(c.op, c, dt, false, n);
    for (const c of D.chars) if (c.op.job || c.kn) kneel(c, (q, s) => this.wake(q, s));
    levels();
    let any = false,
      full = 0;
    for (const c of D.chars)
      if (!c.body.light && !c.asleep) {
        any = true;
        full++;
      }
    if (any) D.world.tune(D.q.substeps === 2 && full <= (D.q.name === 'high' ? 4 : 1) ? 2 : 1);
    for (let i = 0; i < n; i++) {
      D.time += H;
      D.tick++;
      for (const c of D.chars) {
        if (c.asleep) continue;
        if (c.body.light) {
          if (c.skip && (D.tick + c.id) % c.skip) continue; // further off or unseen: fewer, longer ticks
          c.prev.copy(c.pose);
          c.tk = D.tick;
          const h = H * (c.skip || 1);
          c.anim.update(h);
          c.extra(h);
          c.body.shape(h);
          c.hold.pre(h);
          c.hands();
          c.body.lightPre(h);
        } else {
          if ((D.tick + c.id) % 6 === 0) around(c);
          c.pre(H);
        }
      }
      const s0 = performance.now();
      const Z = G.sandbox?.on ? G.sandbox : null;
      Z?.before(H);
      if (any || Z?.busy || loose()) {
        D.world.step(H);
        Z?.after(H);
      }
      this.timing.step += performance.now() - s0;
      for (const c of D.chars) {
        if (c.asleep) continue;
        if (c.body.light) {
          if (c.skip && (D.tick + c.id) % c.skip) continue;
          c.body.lightPost(H);
          c.hold.post(H);
        } else {
          c.post(H);
          settle(c);
          lead(c);
        }
      }
      D.arsenal.tick(H);
      D.world.dyn.length;
    }
    for (const c of D.chars) {
      const k = c.anim.loco?.contact || c.anim.contact;
      if (k) {
        const l = k.L > 0.5,
          r = k.R > 0.5;
        c.step = (l && !c.stL) || (r && !c.stR) || (c.step && D.time - c.stepT < 0.1);
        if ((l && !c.stL) || (r && !c.stR)) c.stepT = D.time;
        c.stL = l;
        c.stR = r;
      }
      follow(c, dt);
    }
    const t1 = performance.now();
    this.draw(acc / H, dt);
    const T = this.timing,
      t2 = performance.now();
    T.sim += t1 - t0;
    T.view += t2 - t1;
    T.full += full;
    T.n++;
  },
  /** bring one body up to date outside the usual round (replays). nohead: seen from his own brow */
  show(op, nohead = false) {
    const c = op.human;
    if (!c?.view) return;
    c.view.update(c.out, 0);
    if (nohead)
      for (const n of ['head', 'neck']) {
        const m = c.view.bones[S.J[n]].matrixWorld;
        m.makeScale(0.001, 0.001, 0.001).setPosition(op.rig.P[3].x, op.rig.P[3].y - 0.08, op.rig.P[3].z);
      }
  },
  draw(al, dt) {
    const rec = G.replay?.due?.(dt); // the recorder is about to store everyone
    for (const c of D.chars) {
      const op = c.op;
      if (c.asleep && c.drawn) continue;
      const vis = op.isPlayer ? G.player.view !== 'drone' || true : op.visible;
      if (op.body) op.body.visible = vis;
      const o = c.out;
      if (vis || rec || !c.body.light || D.tick % 4 === c.id % 4) {
        const k = c.body.light && c.skip ? clamp((D.tick - c.tk + al) / c.skip, 0, 1) : al;
        o.copy(c.prev);
        o.blend(c.pose, k);
        if (!c.body.light && c.lead > 0.001 && c.taTick >= D.tick - 1) {
          const a = c.ta;
          a.copy(c.ta0);
          a.blend(c.ta1, k);
          o.blend(a, c.lead);
        }
        o.fk();
        if (!c.drive.over) room.trunk(c, o);
        if (op.downed && op.alive) c.body.steady(o, dt);
        c.hold.render(k, dt, o);
        room.mind(c.hold);
        HELD.R = !!c.hold.gun && c.hold.rw > 0.5 && !c.hold.slung;
        HELD.L = HELD.R && c.hold.lw > 0.5;
        room.limbs(c, o, HELD);
        c.outT = G.frame;
        if (vis) c.view?.update(o, dt);
        op.rig.read(o);
        if (c.asleep) c.drawn = true;
      }
      const m = c.hold.model;
      if (m) {
        if (!m.sw) relight(m);
        op.gun = m.object;
        m.object.visible = vis;
      } else op.gun = null;
      if (c.hold.gun) {
        const z = c.hold.gun.m.muzzle;
        op.gunW
          .set(z[0] * -1, z[1], -z[2])
          .applyQuaternion(op.rig.gunQ)
          .add(op.rig.gunPos);
      }
    }
    for (const d of D.arsenal.dropped) if (d.model && !d.model.sw) relight(d.model);
    D.world.render(al);
  },
};
// ---------------------------------------------------------------- where he stands
const sp = new V(),
  sv = new V(),
  SO = { step: 0.22 }, // a stair behind him, not a crate
  LIES = { down: 1, crawl: 1 },
  WORK = { revive: 1, plant: 1, defuse: 1 };
/** An operator is the point he looks from. His body stands so that its eyes are there, and not its hips: a man with a gun at his shoulder leans into
 *  it, and with the hips on the spot his head and arms were a foot further on than he could see from, through every corner and board. So he
 *  stands that much further back, and leaning he steps out as far as his eyes do. As far as there is room behind him. → c.sx, c.sz */
function stand(op, c, dt, now) {
  if (c.sx === undefined) {
    c.sx = c.sz = 0;
    c.eh = [0, 0]; // his eyes from his hips: right, forward
    c.sw = 0;
    c.sf = 1;
  }
  const on = c.state === 'up' && !op.downed && !op.vault && !WORK[op.job] && !(op.isPlayer && G.player.vaulting) && op.grounded !== false;
  c.sw = now ? 1 : damp(c.sw, on ? 1 : 0, on ? 7 : 12, dt);
  const cy = Math.cos(op.yaw),
    sy = Math.sin(op.yaw),
    t = c.target;
  if (on && c.hold && t.wp[1]) {
    c.hold.eye(t, eyeP);
    const x = eyeP[0] - c.root.x,
      z = eyeP[2] - c.root.z;
    if (x * x + z * z < 0.8) {
      const k = now ? 1 : 1 - Math.exp(-9 * dt);
      c.eh[0] += (x * cy - z * sy - c.eh[0]) * k;
      c.eh[1] += (-x * sy - z * cy - c.eh[1]) * k;
      // crouched behind something: no higher and no lower than he looks (crouch.js, for the hostage extra() in states.js)
      const e = eyeP[1] - t.wp[1];
      if (e > 0) c.stance.e += (clamp(e, 0.3, 0.8) - c.stance.e) * k14(dt, now);
      if (op.crouch > 0.9 && !c.drive.air) c.ed = clamp((c.ed || 0) + (eyeP[1] - op.eye.y) * Math.min(1, 5 * dt), 0, 0.2);
    }
  }
  // on the floor he looks out of his head as well, and that is as far from his hips as he is long: his legs lie behind the point, and swing round it
  // when he turns. On his way up again it comes back over his boots
  const lies = op.downed && op.alive && LIES[c.state],
    L = (c.lie ||= [0, 0]);
  {
    let ax = 0,
      az = 0;
    if (lies) {
      // away from his head
      const A = c.state === 'crawl' && c.anim.act,
        s = A?.hand ? -0.5 + smooth(A.back) * (0.1 + 0.22 * A.spin) : -0.5;
      let y = A?.ax;
      if (y === undefined) {
        const [x, z] = c.body.headXZ();
        y = Math.atan2(x, z);
      }
      ax = Math.sin(y) * s;
      az = Math.cos(y) * s;
    }
    const k = now ? 1 : 1 - Math.exp(-(c.state === 'crawl' ? 14 : 5) * dt);
    L[0] += (ax - L[0]) * k;
    L[1] += (az - L[1]) * k;
  }
  const down = Math.hypot(L[0], L[1]) > 0.01;
  if (c.sw < 0.01 && !down) {
    c.sx = c.sz = 0;
    return;
  }
  let x = (op.eye.x - op.pos.x - (cy * c.eh[0] - sy * c.eh[1])) * c.sw + L[0],
    z = (op.eye.z - op.pos.z - (-sy * c.eh[0] - cy * c.eh[1])) * c.sw + L[1];
  const l = Math.hypot(x, z);
  const far = down ? 0.52 : 0.45;
  if (l > far) {
    x *= far / l;
    z *= far / l;
  }
  // on a stair the step behind him is higher or lower: there his hips stay nearly over his feet, or his legs run into it and he stumbles
  const dh = Math.abs(G.world.floorAt(op.pos.x + x, op.pos.z + z, op.pos.y + 0.6) - op.pos.y),
    sf = down ? 1 : 1 - 0.8 * clamp((dh - 0.06) / 0.1, 0, 1);
  c.sf = now ? sf : damp(c.sf, sf, sf < c.sf ? 14 : 5, dt);
  x *= c.sf;
  z *= c.sf;
  // never through a wall behind him
  sp.copy(op.pos);
  sv.set(x, -0.01, z);
  G.world.moveCapsule(sp, down ? 0.16 : 0.24, down ? 0.5 : op.crouch > 0.5 ? 1.0 : 1.6, sv, 1, SO);
  c.sx = sp.x - op.pos.x;
  c.sz = sp.z - op.pos.z;
}
const eyeP = [0, 0, 0],
  k14 = (dt, now) => (now ? 1 : 1 - Math.exp(-14 * dt));
// ---------------------------------------------------------------- what the operator wants, in the body's words
function intent(op, c, dt, now, ticks = 1) {
  const I = c.intent,
    d = c.drive,
    r = c.root,
    P = op.isPlayer ? G.player : null;
  if (!op.alive) return;
  stand(op, c, dt, now);
  const X = op.pos.x + c.sx,
    Z = op.pos.z + c.sz;
  let mx = X - d.px,
    mz = Z - d.pz;
  if (mx * mx + mz * mz > 1.6 || now) {
    // put somewhere else
    r.x = d.x = X;
    r.z = d.z = Z;
    r.y = op.pos.y;
    r.yaw = I.yaw = op.yaw + PI;
    c.anim.warp();
    c.warped = true;
    mx = mz = 0;
    d.vx = d.vz = 0;
    if (!c.body.light) c.body.fresh = true;
  }
  d.wx = P ? P.vel.x : op.vel?.x || 0;
  d.wz = P ? P.vel.z : op.vel?.z || 0;
  d.px = d.x = X;
  d.pz = d.z = Z;
  const n = Math.max(1, ticks);
  d.dx = ticks ? mx / n + (d.rx || 0) / n : 0;
  d.dz = ticks ? mz / n + (d.rz || 0) / n : 0;
  d.rx = ticks ? 0 : (d.rx || 0) + mx; // frames without a tick hand their way on
  d.rz = ticks ? 0 : (d.rz || 0) + mz;
  if (dt > 0) {
    d.vx = damp(d.vx, mx / dt, 22, dt);
    d.vz = damp(d.vz, mz / dt, 22, dt);
  }
  const v = Math.hypot(d.vx, d.vz);
  I.mx = v > 0.12 ? d.vx : 0;
  I.mz = v > 0.12 ? d.vz : 0;
  I.yaw = wrapAngle(op.yaw + PI);
  I.crouch = op.crouch > 0.5 || op.job === 'revive' || op.job === 'plant' || op.job === 'defuse';
  // off the floor: the whole man goes with the point, his legs follow in states.js
  const f = c.root.y,
    over = !!op.vault || (P && P.vaulting);
  d.over = over;
  d.air = over || (op.grounded === false && (op.pos.y > f + 0.07 || op.pos.y < f - 0.3));
  d.y = op.pos.y;
  d.limpR = op.limp > G.time ? 0.5 : 0;
  if (G.tps) {
    G.tps.intent(op, c); // aim, ready, fire: src/tps/hands.js
    return;
  }
  const yaw = P || !op.brain ? op.yaw : (op.aimY ?? op.yaw),
    pit = P || !op.brain ? op.pitch || 0 : (op.aimP ?? 0),
    cp = Math.cos(pit),
    e = op.eye;
  I.aim[0] = e.x - Math.sin(yaw) * cp * 12;
  I.aim[1] = e.y + Math.sin(pit) * 12;
  I.aim[2] = e.z - Math.cos(yaw) * cp * 12;
  if (P) {
    I.sprint = !!P.sprint;
    I.ready = !P.sprint && !P.safe && !P.busy;
    I.aiming = P.ads > 0.4;
  } else {
    I.sprint = !!op.sprint && v > 2.6;
    I.ready = op.aimUp > 0.5 && !I.sprint && !op.job;
    I.aiming = I.ready && op.ads > 0.5;
    const ly = op.lookY || 0;
    if (Math.abs(ly) > 0.05 || op.lookP) {
      const L = (I.look ||= [0, 0, 0]),
        w = op.yaw + ly;
      L[0] = e.x - Math.sin(w) * 5;
      L[1] = e.y + Math.sin(op.lookP || 0) * 5;
      L[2] = e.z - Math.cos(w) * 5;
    } else I.look = null;
  }
  d.limpR = op.limp > G.time ? 0.5 : 0;
}
// where the feet stand and what is around: the house has to exist before the body leans on it
function around(c) {
  const h = c.body.h;
  house.need(h.o[0], h.o[1], h.o[2], c.state === 'up' ? 0.75 : 1.35);
  if (c.state === 'dead' && c.op.fallen !== true) c.op.fallen = true;
}
function first(c) {
  const p = c.pose.wp;
  house.need(p[0], p[1], p[2], 1.35);
}
const loose = () => {
  for (const g of D.arsenal.dropped) {
    const b = g.handle?.body;
    if (b && b.IsActive()) {
      if (D.tick % 8 === 0) house.need(g.pos[0], g.pos[1], g.pos[2], 0.6);
      return true;
    }
  }
  return false;
};
// A man on his feet is drawn mostly as the animation says, his simulated body only lending it weight: muscles cannot follow a weapon
// swap, a crouch or a shoulder along a door frame as fast as the animation goes, and what lagged behind read as flailing. A bullet, a
// shove, a stumble, a fall or death hands him over to the physics at once; on his feet again he is the animation's within a second.
const LEAD = 0.82;
function lead(c) {
  const b = c.body;
  if (!c.ta) {
    c.ta = new Pose();
    c.ta0 = new Pose();
    c.ta1 = new Pose();
    c.lead = 0;
  }
  const want = b.over ? b.goal : c.target; // what his muscles were asked for this tick, reflexes and a hand on a wound included
  if (c.taTick !== D.tick - 1) c.ta1.copy(want); // first full tick after a while: no old animation pose to come from
  c.ta0.copy(c.ta1);
  c.ta1.copy(want);
  c.taTick = D.tick;
  const calm = c.state === 'up' && b.st === 'up' && !c.kn && !(b.trip > 0) && D.time - b.lastHit > 0.8;
  const most = LEAD + (0.97 - LEAD) * (c.stance?.low > 0 ? c.stance.k : 0); // on one knee he is as steady as it gets
  c.lead = calm ? Math.min(most, c.lead + H * 1.4) : Math.max(0, c.lead - H * 9);
}
// a dead man who has come to rest is furniture
function settle(c) {
  if (c.state !== 'dead' || c.body.dying) return;
  c.dead = (c.dead || 0) + H;
  const R0 = c.body.h.R;
  if (R0[0].body.IsActive()) {
    // still trembling in a heap: good enough, let him lie
    const h = c.body.h;
    if (c.dead < (D.q.name === 'low' ? 1.5 : 2.2)) return;
    let m = 0;
    for (const i of [0, 2, 3, 13, 14]) m = Math.max(m, Math.hypot(h.v[i * 3], h.v[i * 3 + 1], h.v[i * 3 + 2]));
    if (m > (c.dead > 5 ? 0.6 : 0.22) && c.dead < 9) return;
    for (const r of R0) D.world.bi.DeactivateBody(r.body.GetID());
  }
  c.asleep = true;
  c.drawn = false;
  c.prev.copy(c.pose);
}
function levels() {
  const T = tier(),
    cam = G.camera?.position;
  let left = NEAR[T];
  const L = D.chars;
  for (const c of L) {
    const op = c.op;
    c.dist = cam ? cam.distanceTo(op.pos) : 99;
    c.want = (op.isPlayer || c.state !== 'up' || c.kn || !op.alive) && !(c.drive.over && c.state === 'up');
    c.maybe = !c.want && c.hot > D.time && !c.drive.over && (op.visible || c.dist < 4);
  }
  // still sore from a hit: only as many as this machine can carry, the nearest first
  let sore = SORE[T];
  while (sore-- > 0) {
    let m = null;
    for (const c of L) if (c.maybe && (!m || c.dist < m.dist)) m = c;
    if (!m) break;
    m.want = true;
    m.maybe = false;
    left--;
  }
  if (left > 0) {
    const near = L.filter(c => !c.want && c.op.visible && c.dist < DIST[T]).sort((p, q) => p.dist - q.dist);
    for (const c of near.slice(0, left)) c.want = true;
  }
  for (const c of L) {
    if (c.want && c.body.light) {
      c.body.setLight(false);
      first(c);
      c.back = D.time + 0.8;
    } else if (!c.want && !c.body.light && c.state === 'up' && (c.drive.over || (D.time > (c.back || 0) && calm(c)))) c.body.setLight(true);
    if (!c.body.light) {
      const h = c.body.h.o,
        off = c.state === 'up' && c.op.alive ? Math.hypot(h[0] - c.drive.x, h[2] - c.drive.z) : 0;
      if (off > 0.8) c.body.fresh = true; // hopelessly behind: stand him where he is
      c.body.slip(off > (c.body.past ? 0.16 : 0.32));
    }
    c.skip = c.body.light ? (c.op.visible ? (c.dist > (T === 'high' ? 14 : T === 'mid' ? 7 : 3) ? 2 : 0) : 3) : 0;
  }
}
const HELD = { L: false, R: false };
const calm = c => {
  const t = c.target.wp,
    o = c.body.h.o;
  return Math.hypot(t[0] - o[0], t[1] - o[1], t[2] - o[2]) < 0.05 && !c.body.knee && !c.body.dips.length && !c.body.flinch.length;
};
function blast(c, h, amt) {
  const p = h.point || h.from,
    o = c.body.h.o,
    d = h.dir && h.dir.lengthSq() > 1e-6 ? a.copy(h.dir) : p ? a.set(o[0] - p.x, o[1] - p.y + 0.4, o[2] - p.z) : a.set(0, 1, 0);
  d.y = Math.max(d.y, 0.25);
  d.normalize();
  const J = clamp(amt * 3.6, 60, 420),
    k = Math.min(3.6, J / 80);
  if (c.op.isPlayer && c.op.alive && !c.op.downed) {
    // thrown a step and bent double, but still on his feet and in control
    c.drive.push(d.x * k, d.z * k);
    c.body.shove([d.x, d.y, d.z], Math.min(J, 110));
    if (J > 90) c.body.buckle(null, 1.5, { pitch: 0.5, dur: 0.55, in: 0.07 });
  } else c.body.shove([d.x, d.y, d.z], J);
}
// ---------------------------------------------------------------- guns in hand
function gunFor(op, spec) {
  const L = GUNS[spec?.family] || ['ar'];
  return L[(op.id || 0) % L.length];
}
const GV = `attribute vec3 aux; uniform mat4 parts[7]; varying vec2 vAux;`,
  GB = `mat4 pm = parts[int(aux.z + .5)]; vAux = aux.xy; transformed = (pm * vec4(position, 1.)).xyz; objNormal = mat3(pm) * normal;`,
  GF = `varying vec2 vAux;`;
// the weapon models come with a standard material; the house has no lamps for that. GUNPLAY may bring its own and set `sw`
function relight(M) {
  M.sw = true;
  const f = (m, glass) => {
    if (!m) return;
    m.material.dispose();
    m.material = litMaterial({
      map: M.data.tex,
      gloss: 0.3,
      transparent: glass,
      depthWrite: !glass,
      side: glass ? THREE.DoubleSide : THREE.FrontSide,
      uniforms: { parts: M.U },
      vertHead: GV,
      vertBody: GB,
      fragHead: GF,
      fragAlbedo: 'gloss = clamp(.85 - vAux.x*.7, 0., 1.); emis += vAux.y*1.6;',
    });
    m.userData.shadowMat = null;
    m.frustumCulled = false;
  };
  f(M.mesh, false);
  f(M.glass, true);
  M.mat = M.mesh.material;
}
/** a gun that only plays back: same model, same moving parts, told where everything is */
export function gunDouble(id, parent) {
  const def = D.arsenal.byId[id],
    data = D.arsenal.model.ready(id);
  if (!def || !data) {
    D.arsenal.ready(id);
    return null;
  }
  const M = new D.arsenal.model.GunModel(data);
  if (!M.sw) relight(M);
  parent.add(M.object);
  const m = { slide: 0, charge: 0, pump: 0, lever: 0, boltR: 0, crane: 0, eject: 0, barrels: 0, toplever: 0, cover: 0, hammer: 0, cyl: 0, cylT: 0 },
    fake = { m, gun: def, rl: null, cyc: -1, since: 9, L: null };
  return {
    def,
    object: M.object,
    m,
    glow: (a, b) => M.glow?.(a, b),
    draw() {
      const h = m.magHand;
      m.magHand = 0;
      Hold.prototype.parts.call(fake, M);
      if (h && M.has('mag')) M.part('mag', 0, -9, 0, 0, 0, 0, 0);
      m.magHand = h;
    },
    dispose: () => M.dispose(),
  };
}
G_.kick = (op, k) => {
  if (G.hands) return G.hands.shot(op);
  const h = op.human?.hold;
  if (!h?.gun) return;
  h.since = 0;
  h.punch();
  void k;
};
export async function initHumans() {
  G.humans = humans;
  await humans.init();
}
export { HumanRig };
void blood;
void emit;
