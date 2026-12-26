// The hold: where the gun wants to be, how spine, head, shoulders, arms and fingers follow it, and what the trigger does. Same code for the player and every soldier.
// pre:  c.target (animation) → torso twist, head to the stock → gun goal (stance blend, sway, recoil, spring with the gun's weight) → both arms solved onto the gun's real grip → fingers.
// The gun itself is a rigid body in the physics world fixed in the right hand; the left hand is on a soft joint. render: the visible gun hangs on the rendered right hand, the left hand is re-solved onto it, so nothing ever slides.
import { G, emit, rnd } from '../core/ctx.js';
import { S, clamp, wrap, qmul, qnlerp } from '../core/pose.js';
import { v3, q4, qm, qmc, qcm, qv, qvi, set3, cp, ax, nl, lp3, nq, n3, rvec, integ, look, basis } from './vq.js';
import { HAND, setFingers, RELAX } from './hand.js';
import { ARM, armIK, clavicle, fkr, reachable } from './arms.js';
import { targets, reloadPose, cycle, magInHand, kindOf, EV, mk, place, CUP, pulse } from './anim.js';
import { fire, muzzleOf } from './ballistics.js';
import { drop as dropGun } from './drops.js';
const EASED = ['spine1', 'chest', 'neck', 'head', 'clavL', 'armL', 'forearmL', 'handL', 'clavR', 'armR', 'forearmR', 'handR'];
let EASE = null;
const DOWN = { falling: 1, down: 1, crawl: 1, getup: 1, dead: 1 },
  D2 = Math.PI / 180;
const t0 = v3(),
  t1 = v3(),
  t2 = v3(),
  t3 = v3(),
  t4 = v3(),
  q0 = q4(),
  q1 = q4(),
  q2 = q4(),
  q3 = q4(),
  UP = [0, 1, 0],
  pole = v3(),
  wt = v3(),
  wq = q4();
// stances in the frame of the chest joint (metres, rest orientation; +X = his left). Long guns: where the RIGHT WRIST is and where the muzzle points
const LONG = { relax: { w: v3([-0.0]), d: v3(), r: 0 }, low: {}, sprint: {} };
const C0 = () => S.pos.subarray(S.J.chest * 3, S.J.chest * 3 + 3);
const POCKET = [-0.108, 1.485, 0.112],
  ARMPIT = [-0.205, 1.345, 0.0];
const ONE = ['R'],
  BOTH = ['R', 'L'];
const ST = {
  // rest-space wrist position, muzzle direction (left, up, forward), roll
  relaxL: [[-0.18, 1.13, 0.19], [0.62, -0.55, 0.56], -0.3],
  sprintL: [[-0.17, 1.12, 0.2], [0.72, 0.12, 0.68], -0.25],
  relaxP: [[-0.075, 1.07, 0.285], [0.16, -0.86, 0.48], 0],
  lowP: [[-0.045, 1.205, 0.335], [0.05, -0.42, 0.9], 0],
  sprintP: [[-0.14, 1.2, 0.27], [0.12, 0.2, 0.97], 0],
};
/** which way a chest faces. Bent far over, where its front points at the floor, its left side still tells */
const facing = (W, i) => {
  const x = W[i],
    y = W[i + 1],
    z = W[i + 2],
    w = W[i + 3],
    a = 2 * (x * z + w * y),
    b = 1 - 2 * (x * x + y * y),
    k = clamp((0.8 - Math.hypot(a, b)) * 3, 0, 1);
  return Math.atan2(a - 2 * (x * z - w * y) * k, b + (1 - 2 * (y * y + z * z)) * k);
};
/** how far forward it leans, along a heading */
const leaning = (W, i, yaw) => {
  const x = W[i],
    y = W[i + 1],
    z = W[i + 2],
    w = W[i + 3];
  return Math.atan2(2 * (x * y - w * z) * Math.sin(yaw) + 2 * (y * z + w * x) * Math.cos(yaw), 1 - 2 * (x * x + z * z));
};
export class Hold {
  constructor(c) {
    this.c = c;
    this.gun = null;
    this.T = null;
    this.inv = {};
    this.spread = 0.02;
    this.recoil = 0;
    this.model = null;
    this.body = null;
    this.jR = this.jL = null;
    this.p = v3();
    this.v = v3();
    this.q = q4();
    this.w = v3();
    this.fresh = true; // gun state in the chest-yaw frame
    this.gp = v3();
    this.gq = q4();
    this.op = v3();
    this.oq = q4();
    this.L = mk(new Float32Array(21));
    this.Lf = mk(new Float32Array(21));
    this.lb = 1;
    this.Rv = { p: v3(), q: q4(), dq: q4(), a: new Float32Array(21), w: 0 };
    this.up = 0;
    this.ads = 0;
    this.low = 0;
    this.one = 0;
    this.run = 0;
    this.cant = 0;
    this.fa = new Float32Array(21);
    this.fr = new Float32Array(21);
    this.pull = 0;
    this.pv = v3();
    this.pouch = mk(CUP);
    this.m = {
      slide: 0,
      charge: 0,
      pump: 0,
      lever: 0,
      boltR: 0,
      crane: 0,
      eject: 0,
      barrels: 0,
      toplever: 0,
      cover: 0,
      hammer: 0,
      cyl: 0,
      cylT: 0,
      magHand: 0,
      magGone: false,
      shellsOut: false,
    };
    this.since = 9;
    this.cyc = -1;
    this.wait = 0;
    this.burst = 0;
    this.held = false;
    this.kick = v3();
    this.kv = v3();
    this.sw = null;
    this.rl = null;
    this.seed = c.seed * 7.13;
    this.blood = 0;
    this.lw = 1;
    this.rw = 1;
    this.shots = 0;
    this.poseY = null;
    this.over = null; // what the hands do instead of holding the gun (src/tps/acts.js)
    this.sl = 0;
    this.slung = false; // gun on the back
    this.tk = 0; // 0..1 how far a wall in front makes him draw it in (src/body/room.js)
    this.td = 1; // and then: 1 muzzle down, -1 up
  }
  // ── inventory ──
  equip(id, now = false, ammo = null) {
    const d = G.arsenal.byId[id];
    if (!d || (this.sw ? this.sw.id : this.gun?.id) === id) return false;
    if (ammo) this.inv[id] = ammo;
    const M = G.arsenal.model;
    this.pend = null;
    if (M && !M.ready(id) && this.gun) {
      this.pend = id;
      G.arsenal.ready(id).then(
        () => {
          if (this.pend === id && this.gun) this.equip(id, now);
        },
        () => {
          this.pend = null;
        },
      );
      return true;
    } // never empty hands: keep the old gun until the new one is here
    if (!this.gun || now) {
      this.take(d);
      this.sw = now ? null : { t: 0.5, dur: 0.6, id, done: true };
    } else {
      this.stopReload();
      this.sw = { t: 0, dur: this.gun.cls === 'pistol' || d.cls === 'pistol' ? 0.62 : 0.8, id, done: false };
      emit('mech', { char: this.c, gun: this.gun, kind: 'holster', point: this.at(t0) });
    }
    return true;
  }
  take(d) {
    this.free();
    const s = (this.inv[d.id] ||= { ammo: d.mag, reserve: this.c.isPlayer ? d.reserve : d.mag * 6 });
    this.gun = Object.assign(Object.create(d), d, { reloading: false, busy: false, progress: 0 });
    // the count lives with whoever owns the gun (Object.assign would only have copied the numbers)
    for (const k of ['ammo', 'reserve']) Object.defineProperty(this.gun, k, { get: () => s[k], set: v => (s[k] = v), enumerable: true, configurable: true });
    this.T = targets(d);
    this.long = d.cls !== 'pistol';
    this.since = 9;
    this.cyc = -1;
    this.wait = 0.15;
    this.burst = 0;
    this.fr.set(this.T.grip.a);
    this.L.p.set(this.T.sup.p);
    this.L.q.set(this.T.sup.q);
    this.L.a.set(this.T.sup.a);
    this.lb = 1;
    const m = this.m;
    for (const k in m) m[k] = typeof m[k] === 'boolean' ? false : 0;
    this.want = d.id;
    this.spread = d.spread * d.hip;
  }
  /** physical twin of the gun; made as soon as the body exists */
  embody() {
    this.glOk = false;
    const W = G.world,
      c = this.c,
      g = this.gun,
      m = g.m;
    if (!W?.addGunBody || !c.body?.recs || c.state === 'dead') return;
    const b = m.bbox,
      z0 = b[0][2],
      z1 = m.muzzle[2],
      hw = this.long ? 0.02 : 0.014,
      boxes = [{ pos: [0, this.long ? -0.005 : 0, (z0 + z1) / 2], half: [hw, this.long ? 0.028 : 0.02, (z1 - z0) / 2] }];
    const mb = m.magBox;
    if (mb && g.act !== 'pump' && this.long)
      boxes.push({
        pos: [0, (mb[0][1] + mb[1][1]) / 2, (mb[0][2] + mb[1][2]) / 2],
        half: [0.012, (mb[1][1] - mb[0][1]) / 2, (mb[1][2] - mb[0][2]) / 2],
      });
    else boxes.push({ pos: m.R.p.map((v, i) => (i ? v * 0.8 : 0)), half: [0.013, 0.045, 0.02] });
    this.com = [0, -0.015, this.long ? clamp(((z0 + z1) / 2) * 0.55 + 0.06, m.trig[0][2] + 0.03, 0.3) : 0.045];
    const T = this.T.grip;
    // born where this gun's grip sits in the hand as it is now: the last gun's place would leave the new one off its grip,
    // and the fixed joint would snap it there through the arm in one step
    const hj = HAND.R.h;
    qcm(this.oq, c.pose.wq.subarray(hj * 4, hj * 4 + 4), T.q);
    qv(t0, this.oq, T.p);
    for (let i = 0; i < 3; i++) this.op[i] = c.pose.wp[hj * 3 + i] - t0[i];
    this.body = W.addGunBody({ char: c, boxes, mass: g.mass, pos: this.op, quat: this.oq, com: this.com });
    qmc(q0, T.q, [0, 0, 0, 1]);
    qv(t0, q0, [-T.p[0], -T.p[1], -T.p[2]]);
    this.jR = W.attachToHand(this.body, c, 'R', [...t0], [...q0]);
    this.body.hold = this;
  }
  freeBody() {
    if (this.body) {
      if (this.jL) this.jL = null;
      this.jR = null;
      G.world.removeHandle(this.body);
      this.body = null;
    }
  }
  free() {
    this.freeBody();
    if (this.model) {
      this.model.dispose();
      this.model = null;
    }
  }
  at(o) {
    return (qv(o, this.oq, [0, 0, 0.05]), (o[0] += this.op[0]), (o[1] += this.op[1]), (o[2] += this.op[2]), o);
  }
  /** gun leaves the hands and becomes a thing in the world */
  drop(impulse = null) {
    const g = this.gun;
    if (!g) return null;
    const d = dropGun(this, impulse);
    emit('drop', { char: this.c, gun: g, handle: d });
    delete this.inv[g.id];
    this.gun = null;
    this.T = null;
    this.sw = null;
    this.rl = null;
    this.rw = this.lw = 0;
    return d;
  }
  dispose() {
    this.over?.dispose();
    this.over = null;
    this.free();
    this.gun = null;
  }
  /** a weapon swap is a fast move with a hard cut in it (one gun's grip and stance for the other's, at the moment the new one is in
   *  hand). Over the swap and a little after it, the upper body glides after that instead of jumping: a short critically damped follow */
  ease(dt) {
    const tg = this.c.target,
      E = (this.eq ||= Float32Array.from(tg.q));
    this.easeT = this.sw ? 0.3 : Math.max(0, (this.easeT || 0) - dt);
    if (!(this.easeT > 0) || !this.eOk) {
      E.set(tg.q);
      this.eOk = !!this.gun;
      return;
    }
    const k = 1 - Math.exp(-dt * 15);
    for (const j of (EASE ||= EASED.map(n => S.J[n]))) {
      const i = j * 4;
      qnlerp(E, i, E, i, tg.q, i, k);
      for (let a = 0; a < 4; a++) tg.q[i + a] = E[i + a];
    }
    tg.fk();
  }
  // ── reload ──
  reload() {
    const g = this.gun;
    if (!g || this.rl || this.sw || g.ammo >= g.mag || g.reserve <= 0 || this.one > 0.5) return false;
    const kind = kindOf(g, g.ammo === 0),
      dry = kind === 'magc' || kind === 'magr';
    this.rl = { kind, t: 0, dur: g.st && !g.shells ? (dry ? g.st.reloadEmpty : g.st.reload) : g.reload * (dry ? 1.18 : 1), ev: 0 };
    g.reloading = true;
    this.breakL();
    this.cyc = -1;
    this.Rv.w = 0;
    emit('reload', { char: this.c, gun: g, kind, dur: this.rl.dur });
    return true;
  }
  stopReload() {
    if (!this.rl) return;
    this.rl = null;
    if (this.gun) this.gun.reloading = false;
    const m = this.m;
    m.magHand = m.crane = m.eject = m.barrels = m.cover = m.charge = m.toplever = 0;
    m.magGone = m.shellsOut = false;
    this.breakL();
  }
  breakL() {
    const { L, Lf } = this;
    Lf.p.set(L.p);
    Lf.q.set(L.q);
    Lf.a.set(L.a);
    this.lb = 0;
  }
  tickReload(dt) {
    const r = this.rl,
      g = this.gun;
    if (!r) {
      this.cant += -this.cant * Math.min(1, dt * 8);
      return;
    }
    const k = this.c.body?.vitals ? 0.6 + 0.4 * Math.min(this.c.body.vitals.arm.L, this.c.body.vitals.arm.R) : 1;
    r.t += (dt * k) / r.dur;
    g.progress = Math.min(1, r.t);
    const E = EV[r.kind];
    while (r.ev < E.length && r.t >= E[r.ev][0]) {
      const e = E[r.ev++][1];
      emit('mech', { char: this.c, gun: g, kind: e, point: this.at(t0) });
      if (e === 'magout') this.magDrop = true;
      if (e === 'eject') emit('eject', { char: this.c, gun: g, n: Math.max(1, g.mag - g.ammo), p: this.op, q: this.oq });
      if (e === 'magin' || e === 'shells') {
        const n = Math.min(g.mag - g.ammo, g.reserve);
        g.ammo += n;
        g.reserve -= n;
      }
      if (e === 'shell') {
        g.ammo++;
        g.reserve--;
        if (g.self && g.ammo === 1) emit('mech', { char: this.c, gun: g, kind: 'bolt', point: this.at(t0) }); // the bolt was open and closes on it
      }
    }
    if (r.t >= 1) {
      if (r.kind === 'shell' && g.ammo < g.mag && g.reserve > 0 && !this.c.intent.fire) {
        r.t = 0;
        r.ev = 0;
        r.n = 1;
      } else {
        this.stopReload();
        if (r.kind === 'shell' && this.needRack) {
          this.needRack = false;
          this.cyc = 0;
        }
        return;
      }
    }
    reloadPose(this, r.kind, r.t);
  }
  // ── the tick ──
  pre(dt) {
    const { c, gun: g } = this,
      tg = c.target,
      I = c.intent,
      B = c.body,
      J = S.J;
    if (!g) {
      this.idle(dt);
      return;
    }
    if (B?.fresh) this.freeBody(); // he is about to be put somewhere else: the gun follows once he stands there, or it tears at his arm
    else if (!this.body && this.op[1] && !B?.light && !this.slung) this.embody();
    const st = c.state,
      down = DOWN[st],
      gripR = B?.grip ? B.grip.R : 1,
      gripL = B?.grip ? B.grip.L : 1,
      O = this.job(dt, down && st !== 'crawl'),
      busyR = this.slung ? 1 : B?.handsBusy ? B.handsBusy.R : 0,
      busyL = this.slung ? 1 : Math.max(O ? O.wl : 0, B?.handsBusy ? B.handsBusy.L : 0);
    if ((gripR < 0.25 && !this.ext) || st === 'dead') { // in Softwall a bad arm holds it badly, only the dead let go
      this.drop();
      return;
    }
    const d = (k, a) => 1 - Math.exp(-k * dt * a);
    // ── swap ──
    if (this.sw) {
      const s = this.sw;
      s.t += dt;
      if (!s.done && s.t >= s.dur * 0.45) {
        s.done = true;
        this.take(G.arsenal.byId[s.id]);
        emit('mech', { char: c, gun: this.gun, kind: 'draw', point: this.at(t0) });
        this.pre(dt);
        return;
      }
      if (s.t >= s.dur) this.sw = null;
    }
    const stow = Math.max(this.sw ? pulse(this.sw.t / this.sw.dur, 0, 0.45, 0.45, 1) : 0, this.sl * this.sl * (3 - 2 * this.sl));
    g.busy = !!(this.sw || this.rl || this.cyc >= 0);
    this.tickReload(dt);
    if (!this.ext && (I.reload || (g.ammo <= 0 && this.since > 0.35 && g.reserve > 0 && !down))) this.reload();
    if (busyL > 0.6 && this.rl) this.stopReload();
    this.cycleTick(dt);
    // ── how is it held ──
    const lost = gripL < 0.3 || (B?.vitals && B.vitals.arm.L < 0.28),
      run = I.sprint && !I.aiming && Math.hypot(I.mx, I.mz) > 2.4,
      sp = Math.hypot(c.root.vx, c.root.vz);
    const ready = (I.ready || I.aiming || I.fire) && !run && !(st === 'falling');
    this.one += ((lost || busyL > 0.55 ? 1 : 0) - this.one) * d(6, 1);
    this.up += ((ready ? 1 : 0) - this.up) * d(g.mass > 5 ? 6 : 9, 1);
    this.ads += ((ready && I.aiming && !this.rl ? 1 : 0) - this.ads) * d(9, 1);
    this.low += ((sp > 0.35 ? 1 : 0.0) - this.low) * d(4, 1);
    this.run += ((run ? 1 : 0) - this.run) * d(7, 1);
    const up = this.up * (1 - stow),
      ads = this.ads * (1 - stow),
      one = this.one;
    // ── where to point ──
    const ch = J.chest * 3,
      cq = J.chest * 4,
      W = tg.wq,
      P = tg.wp;
    let tx = I.aim[0] - P[ch],
      ty = I.aim[1] - (P[ch + 1] + 0.2),
      tz = I.aim[2] - P[ch + 2];
    const th = Math.hypot(tx, tz) || 1;
    let yaw = Math.atan2(tx, tz),
      pit = Math.atan2(ty, th);
    const hy = st === 'crawl' ? c.root.yaw : Math.atan2(2 * (W[0] * W[2] + W[3] * W[1]), 1 - 2 * (W[0] * W[0] + W[1] * W[1])); // facing of the hips
    let rel = wrap(yaw - hy);
    const over = Math.max(0, Math.abs(rel) - 1.35);
    rel = clamp(rel, -1.35, 1.35);
    yaw = hy + rel;
    pit = clamp(pit, -1.05, 1.05);
    const aimW = up * (1 - Math.min(1, over * 2));
    // ── torso: bladed for long guns, square for handguns; pitch shared by the whole spine; recoil rocks it ──
    const blade = this.long ? 0.6 - 0.25 * one : 0.14 + 0.3 * one,
      cyaw = facing(W, cq);
    this.springKick(dt);
    if (!down) {
      const ty_ = clamp(wrap(yaw - blade - cyaw), -0.95, 0.95) * aimW,
        relY = this.long ? -0.16 * (1 - up) * (1 - this.run) : 0;
      let bow = (-pit * 0.72 + (this.long ? 0.1 : 0.07)) * aimW - this.kick[0] * 0.8;
      const low = c.stance?.low || 0;
      if (low > 0) {
        // crouched there is only so much back to bend: the rest of the way down (or up) is for the neck and the arms
        const at = leaning(W, cq, yaw);
        bow += (clamp(bow, Math.min(0, 0.22 - at), Math.max(0, 0.86 - at)) - bow) * low;
      }
      this.twist(tg, ty_ + relY + this.kick[1] * 0.7, bow, yaw);
    }
    // ── head: eyes go to what the gun points at, cheek to the stock ──
    {
      const lk = I.look && up < 0.5 ? I.look : null,
        hw = Math.max(up * 0.95, lk ? 0.75 : 0);
      if (hw > 0.01 && !down) {
        if (lk) {
          const h = J.head * 3;
          set3(t0, lk[0] - P[h], lk[1] - P[h + 1] - 0.09, lk[2] - P[h + 2]);
          n3(t0);
        } else {
          const hp = pit - (this.long ? 0.2 * ads + 0.04 * up : 0.05 * up);
          set3(t0, Math.sin(yaw) * Math.cos(hp), Math.sin(hp), Math.cos(yaw) * Math.cos(hp));
        }
        look(q0, t0, this.long ? (0.25 * ads + 0.06 * up) * (1 - one) : 0.02);
        const n = J.neck * 4,
          k = J.head * 4;
        cp(q1, W.subarray(n, n + 4));
        nl(q1, q1, q0, hw * 0.45);
        if (this.long && ads > 0.01) {
          ax(q2, Math.sin(yaw), 0, Math.cos(yaw), 0.24 * ads);
          qm(q1, q2, q1);
          ax(q2, Math.cos(yaw), 0, -Math.sin(yaw), 0.34 * ads);
          qm(q1, q2, q1);
        }
        tg.setWorldQ(J.neck, q1[0], q1[1], q1[2], q1[3]);
        fkr(tg, J.neck, J.neck);
        cp(q1, W.subarray(k, k + 4));
        nl(q1, q1, q0, hw);
        tg.setWorldQ(J.head, q1[0], q1[1], q1[2], q1[3]);
        fkr(tg, J.head, J.head);
      }
    }
    // ── goal of the gun: wrist-based carries blended with the shouldered / sighted pose ──
    const cy = facing(W, cq);
    this.cy = cy;
    cp(q3, W.subarray(cq, cq + 4));
    const Cp = t4;
    Cp[0] = P[ch];
    Cp[1] = P[ch + 1];
    Cp[2] = P[ch + 2];
    const gp = wt,
      gq = wq;
    if (this.long) {
      this.carry(ST.relaxL, gp, gq, q3, Cp);
      if (this.run > 0.01) {
        this.carry(ST.sprintL, t1, q1, q3, Cp);
        lp3(gp, gp, t1, this.run);
        nl(gq, gq, q1, this.run);
      }
      const lowW = Math.max(this.low * (1 - this.run), up);
      if (lowW > 0.01) {
        // low ready: butt stays in the shoulder, muzzle down
        const ly = cy + 0.5 + (yaw - cy - 0.5) * up,
          lpit = -0.72 + (pit + 0.72) * (up > 0.5 ? 1 : up * 2);
        this.shoulder(t1, q1, ly, lpit, q3, Cp, 0, one, tg, -0.035 * (1 - up));
        lp3(gp, gp, t1, lowW);
        nl(gq, gq, q1, lowW);
      }
      if (up > 0.01) {
        const drop = 0.14 * (1 - ads) * (this.since > 0.8 ? 1 : 0.15);
        this.shoulder(t1, q1, yaw, pit - drop * (1 - one * 0.5), q3, Cp, Math.max(ads, this.since < 0.8 ? 0.55 : 0), one, tg, 0);
        lp3(gp, gp, t1, aimW);
        nl(gq, gq, q1, aimW);
      }
    } else {
      this.carry(ST.relaxP, gp, gq, q3, Cp);
      if (this.run > 0.01) {
        this.carry(ST.sprintP, t1, q1, q3, Cp);
        lp3(gp, gp, t1, this.run);
        nl(gq, gq, q1, this.run);
      }
      const lowW = Math.max(this.low * 0.6 * (1 - this.run), up);
      if (lowW > 0.01) {
        this.carry(ST.lowP, t1, q1, q3, Cp);
        lp3(gp, gp, t1, lowW);
        nl(gq, gq, q1, lowW);
      }
      const aw = Math.max(ads, up * (this.since < 0.9 ? 0.92 : 0.72)) * (aimW / (up || 1));
      if (up > 0.01) {
        this.pistolAim(t1, q1, yaw, pit, tg, ads, one);
        lp3(gp, gp, t1, aw * Math.min(1, up * 1.2));
        nl(gq, gq, q1, aw * Math.min(1, up * 1.2));
      }
    }
    if (!this.long && up > 0.01) {
      // arms long but never locked: both elbows keep ~20° of bend
      let ex = 0;
      for (const s of one > 0.5 ? ONE : BOTH) {
        const T = s === 'R' ? this.T.grip : this.T.sup,
          a = ARM[s].a * 3;
        qv(t0, gq, T.p);
        for (let i = 0; i < 3; i++) t0[i] += gp[i] - P[a + i];
        ex = Math.max(ex, Math.hypot(t0[0], t0[1], t0[2]) - ARM[s].len * (s === 'R' ? 1.045 : 1.06));
      }
      if (ex > 0) {
        qv(t0, gq, set3(t1, 0, 0, 1));
        for (let i = 0; i < 3; i++) gp[i] -= t0[i] * ex * 1.06;
      }
    }
    if (stow > 0) {
      this.carry(this.long ? [[-0.13, 1.2, 0.1], [0.5, -0.85, 0.1], -0.4] : [[-0.2, 0.98, 0.07], [0, -0.98, 0.15], 0], t1, q1, q3, Cp);
      lp3(gp, gp, t1, stow);
      nl(gq, gq, q1, stow);
    }
    if (this.cant > 0.01) {
      // bring the gun up and tip it toward the working hand
      const k = this.cant;
      qv(t0, q3, [0.03, this.long ? 0.02 : 0.06, this.long ? -0.02 : -0.12]);
      for (let i = 0; i < 3; i++) gp[i] += t0[i] * k;
      ax(q0, 0, 0, 1, g.act === 'break' || g.act === 'revolver' ? -0.12 * k : g.act === 'pump' || g.act === 'lever' ? 0.45 * k : -0.38 * k);
      qm(gq, gq, q0);
      qv(t1, gq, [1, 0, 0]);
      ax(q0, t1[0], t1[1], t1[2], (g.act === 'break' ? 0.28 : this.long ? -0.2 : -0.35) * k);
      qm(gq, q0, gq);
    }
    if (this.lw > 0.5 && !this.rl) {
      // never let the support arm be the short one: bring the gun closer instead
      const a = ARM.L.a * 3;
      qv(t0, gq, this.T.sup.p);
      for (let i = 0; i < 3; i++) t0[i] += gp[i] - P[a + i];
      const l = Math.hypot(t0[0], t0[1], t0[2]),
        ex = Math.min(0.16, l - ARM.L.len * 0.955 - 0.03);
      if (ex > 0) {
        const k = (ex / l) * (1 - ads * 0.5);
        gp[0] -= t0[0] * k;
        gp[1] -= t0[1] * k;
        gp[2] -= t0[2] * k;
      }
    }
    G.room?.goal(this, gp, gq, dt, stow); // no room for the barrel: drawn in, then lowered or raised
    // ── sway: heartbeat-slow drift, breathing, tired or hurt arms shake ──
    {
      const T = G.time,
        s = this.seed,
        hurt = B?.vitals ? 1 + 2.2 * (1 - B.vitals.arm.R) + 0.8 * (1 - B.vitals.arm.L) : 1,
        amp = (0.0026 + 0.007 * (1 - ads) * up) * hurt * (1 + one * 1.6) * (1 + sp * 0.12) * (I.crouch ? 0.7 : 1) * (0.7 + g.mass * 0.06);
      const sx = (Math.sin(T * 0.9 + s) + 0.6 * Math.sin(T * 2.13 + s * 2) + 0.25 * (1 - ads) * Math.sin(T * 3.7 + s)) * amp,
        sy = (Math.sin(T * 1.27 + s * 3) + 0.5 * Math.sin(T * 2.9 + s) + 0.25 * (1 - ads) * Math.sin(T * 4.3 + s * 5)) * amp;
      qv(t1, gq, [1, 0, 0]);
      ax(q0, 0, 1, 0, sx);
      ax(q1, t1[0], t1[1], t1[2], sy);
      qm(q0, q0, q1);
      qm(gq, q0, gq);
      gp[1] += Math.sin(T * 1.6 + s) * 0.0022;
    }
    // ── the gun has weight: a spring in the yaw frame of the chest chases the goal ──
    ax(q0, 0, 1, 0, -cy);
    set3(t1, gp[0] - Cp[0], gp[1] - Cp[1], gp[2] - Cp[2]);
    qv(t1, q0, t1);
    qm(q1, q0, gq);
    if (this.fresh) {
      this.fresh = false;
      this.p.set(t1);
      this.q.set(q1);
      this.v.fill(0);
      this.w.fill(0);
    }
    {
      const om = ((this.long ? 21 : 25) / (1 + g.mass * 0.055)) * (1 - 0.35 * one),
        z = 0.82,
        { p, v, q, w } = this;
      rvec(t2, q, q1);
      for (let i = 0; i < 3; i++) {
        v[i] += (om * om * (t1[i] - p[i]) - 2 * z * om * v[i]) * dt;
        p[i] += v[i] * dt;
        w[i] += (om * om * t2[i] - 2 * z * om * w[i]) * dt;
      }
      integ(q, w, dt);
    }
    ax(q0, 0, 1, 0, cy);
    qv(this.gp, q0, this.p);
    this.gp[0] += Cp[0];
    this.gp[1] += Cp[1];
    this.gp[2] += Cp[2];
    qm(this.gq, q0, this.q);
    {
      const n = (this.sn ||= { q0: q4(), q1: q4(), p0: v3(), p1: v3(), g: null });
      if (n.g !== g.id) {
        cp(n.q1, this.gq);
        for (let i = 0; i < 3; i++) n.p1[i] = this.gp[i] - Cp[i];
        n.g = g.id;
      }
      cp(n.q0, n.q1);
      n.p0.set(n.p1);
      cp(n.q1, this.gq);
      for (let i = 0; i < 3; i++) n.p1[i] = this.gp[i] - Cp[i];
    }
    // ── hands ── the arms cancel what the torso does by itself (a trained shooter keeps the barrel still while the body moves)
    const gq2 = (this.g2 ||= q4()),
      gp2 = (this.p2 ||= v3());
    {
      const D = (this.drift_ ||= q4()),
        A = c.pose.wq;
      cp(q1, A.subarray(cq, cq + 4));
      qcm(q2, q1, (this.lastC ||= cp(q4(), q3)));
      nl(D, D, q2, Math.min(1, dt * 30));
      cp(this.lastC, q3);
      const lim = Math.min(1, 0.3 / (2 * Math.acos(clamp(Math.abs(D[3]), 0, 1)) + 1e-3)),
        k = this.jumped ? 0 : (0.25 + 0.7 * up) * lim * (down ? 0.3 : 1);
      this.jumped = false;
      set3(q0, -D[0] * k, -D[1] * k, -D[2] * k);
      q0[3] = 1 + (Math.abs(D[3]) - 1) * k;
      if (D[3] < 0) {
        q0[0] = -q0[0];
        q0[1] = -q0[1];
        q0[2] = -q0[2];
      }
      nq(q0);
      qm(gq2, q0, this.gq);
      set3(t1, this.gp[0] - Cp[0], this.gp[1] - Cp[1], this.gp[2] - Cp[2]);
      qv(t1, q0, t1);
      set3(gp2, t1[0] + Cp[0], t1[1] + Cp[1], t1[2] + Cp[2]);
      this.dx = A && set3((this.dx_ ||= v3()), c.pose.wp[ch] - Cp[0], c.pose.wp[ch + 1] - Cp[1], c.pose.wp[ch + 2] - Cp[2]);
    }
    const px = this.pouch;
    qv(px.p, q3, set3(t0, 0.1 - C0()[0], 1.12 - C0()[1], 0.2 - C0()[2]));
    px.p[0] += Cp[0];
    px.p[1] += Cp[1];
    px.p[2] += Cp[2];
    if (!this.pq) {
      const o = place(mk(CUP), 'L', [0, 0, 0], [-0.45, -0.85, 0.25], [-0.35, 0.1, -0.93], [0, 0, 0]);
      this.pq = o.q;
    }
    qm(px.q, q3, this.pq);
    const L = this.L;
    if (!this.rl) {
      const s = this.T.sup;
      L.p.set(s.p);
      L.q.set(s.q);
      L.a.set(s.a);
      if (this.m.pump) L.p[2] -= this.m.pump * (g.stroke || 0.095);
    }
    if (this.lb < 1) {
      this.lb = Math.min(1, this.lb + dt / 0.2);
      const k = this.lb * this.lb * (3 - 2 * this.lb);
      lp3(L.p, this.Lf.p, L.p, k);
      nl(L.q, this.Lf.q, L.q, k);
      for (let i = 0; i < 21; i++) L.a[i] = this.Lf.a[i] + (L.a[i] - this.Lf.a[i]) * k;
    }
    const R = this.T.grip;
    const wr = (this.rw = 1 - busyR);
    this.lw += ((1 - one) * (1 - busyL) - this.lw) * d(12, 1);
    if (this.lw < 0.02) this.lw = 0;
    const lw = this.lw;
    qv(t0, gq2, R.p);
    t0[0] += gp2[0];
    t0[1] += gp2[1];
    t0[2] += gp2[2];
    qm(q0, gq2, R.q);
    clavicle(tg, 'R', t0, up * (this.long ? 0.1 : 0.03) * (1 - one), 0.4 * wr);
    this.poleR(up, down);
    if (!down) reachable(tg, 'R', t0, q0, pole, (this.ea ||= { L: 0, R: 0 }));
    armIK(tg, 'R', t0, q0, pole, wr);
    if (lw > 0) {
      qv(t0, gq2, L.p);
      t0[0] += gp2[0];
      t0[1] += gp2[1];
      t0[2] += gp2[2];
      qm(q0, gq2, L.q);
      clavicle(tg, 'L', t0, 0, 0.45 * lw);
      this.poleL(up, down);
      if (!down) reachable(tg, 'L', t0, q0, pole, this.ea);
      armIK(tg, 'L', t0, q0, pole, lw);
    }
    this.fingers(tg.q, dt, lw, this.slung ? 0 : 1); // the gun stays in the right hand while the arm is busy with the floor: down, the fingers must not open
    O?.apply(this, tg, q3, Cp);
    if (this.body) this.muscle(dt, wr);
  }
  /** other work for the hands. Two-handed work slings the gun on the back first and takes it off again after */
  job(dt, cancel) {
    let O = this.over;
    if (O && (O.tick(this, dt) || cancel)) {
      O.dispose();
      O = this.over = null;
    }
    const want = !!O && O.free && !O.end;
    if (want) {
      this.sl = Math.min(1, this.sl + dt / (O.A.fast ? 0.12 : 0.2));
      if (this.sl >= 1 && !this.slung) {
        this.slung = true;
        this.freeBody();
      }
    } else if (this.slung) {
      if (!O || O.w <= 0.3) {
        this.slung = false;
        this.glOk = false;
      }
    } else this.sl = Math.max(0, this.sl - dt / 0.24);
    return O;
  }
  /** unarmed: only relax the fingers */
  idle(dt) {
    const a = this.fa;
    for (let i = 0; i < 21; i++) {
      a[i] += (RELAX[i] - a[i]) * Math.min(1, dt * 8);
      this.fr[i] += (RELAX[i] - this.fr[i]) * Math.min(1, dt * 8);
    }
    setFingers(this.c.target.q, 'L', a);
    setFingers(this.c.target.q, 'R', this.fr);
    fkr(this.c.target, S.J.thumb1L, S.J.pinky3L);
    fkr(this.c.target, S.J.thumb1R, S.J.pinky3R);
    const O = this.job(dt, DOWN[this.c.state] && this.c.state !== 'crawl');
    if (O) {
      const tg = this.c.target,
        k = S.J.chest;
      O.apply(this, tg, tg.wq.subarray(k * 4, k * 4 + 4), tg.wp.subarray(k * 3, k * 3 + 3));
    }
  }
  fingers(Q, dt, lw, wr) {
    const T = this.T,
      k = Math.min(1, dt * 20),
      a = this.fa,
      r = this.fr,
      I = this.c.intent,
      onT = (I.fire || this.since < 0.25) && this.up > 0.4 && !this.rl;
    this.pull += ((this.since < 0.07 ? 1 : 0) - this.pull) * Math.min(1, dt * 34);
    for (let i = 0; i < 21; i++) {
      const L = lw > 0.01 ? this.L.a[i] : RELAX[i];
      a[i] += (L - a[i]) * (this.rl ? Math.min(1, dt * 26) : k);
      const g = i < 4 ? (onT ? T.fire[i] : T.idx[i]) : T.grip.a[i];
      r[i] += (g * wr + RELAX[i] * (1 - wr) - r[i]) * k;
    }
    r[1] += this.pull * 0.06;
    setFingers(Q, 'L', a);
    setFingers(Q, 'R', r);
    fkr(this.c.target, S.J.thumb1L, S.J.pinky3L);
    fkr(this.c.target, S.J.thumb1R, S.J.pinky3R);
  }
  /** pole from (left, up, forward) of the chest */
  setP(l, u, z) {
    const f = Math.sin(this.cy),
      k = Math.cos(this.cy);
    set3(pole, k * l + f * z, u, -f * l + k * z);
  }
  poleR(up, down) {
    const f = Math.sin(this.cy),
      k = Math.cos(this.cy); // (left, up, forward) → world. Shouldered: elbow down and 35° out; carried: down and back
    const l = this.long ? -0.75 * up - 0.55 * (1 - up) : -0.5 - 0.1 * (1 - up),
      u = this.long ? -0.72 * up - 0.55 * (1 - up) : -0.86,
      z = this.long ? 0.06 * up - 0.7 * (1 - up) : -0.15 * up - 0.5 * (1 - up);
    set3(pole, k * l + f * z, u, -f * l + k * z);
    if (down) {
      pole[1] = 0.1;
      pole[0] *= 1.6;
      pole[2] *= 1.6;
    }
  }
  poleL(up, down) {
    const f = Math.sin(this.cy),
      k = Math.cos(this.cy),
      l = this.long ? 0.3 * up + 0.75 * (1 - up) : 0.5,
      u = this.long ? -0.95 * up - 0.6 * (1 - up) : -0.86,
      z = this.long ? 0.1 * up - 0.35 * (1 - up) : -0.15 * up - 0.5 * (1 - up);
    set3(pole, k * l + f * z, u, -f * l + k * z);
    if (down) {
      pole[1] = 0.1;
      pole[0] *= 1.6;
      pole[2] *= 1.6;
    }
  }
  /** right wrist at a chest-space spot, muzzle in a chest-space direction → gun origin + rotation */
  carry(s, op, oq, cq, Cp) {
    const c = C0(),
      m = this.gun.mass;
    look(q2, s[1], s[2]);
    qm(oq, cq, q2);
    const h = s[0];
    qv(op, cq, set3(t0, h[0] - c[0], h[1] - c[1] - (this.long ? Math.min(0.05, m * 0.006) : 0), h[2] - c[2]));
    qv(t0, oq, this.T.grip.p);
    op[0] += Cp[0] - t0[0];
    op[1] += Cp[1] - t0[1];
    op[2] += Cp[2] - t0[2];
  }
  /** butt in the pocket, barrel along yaw/pitch; sight 0..1 lifts the gun until the eye looks down it. one: stock clamped under the arm */
  shoulder(op, oq, yaw, pit, cq, Cp, sight, one, tg, dy) {
    const m = this.gun.m,
      c = C0();
    const cp_ = Math.cos(pit);
    set3(t2, Math.sin(yaw) * cp_, Math.sin(pit), Math.cos(yaw) * cp_);
    look(oq, t2, -0.02 - 0.12 * one);
    const u = 1 - one;
    const noStock = m.butt[2] > -0.19; // stockless guns float in front of the pocket
    set3(t0, POCKET[0] * u + ARMPIT[0] * one - c[0], POCKET[1] * u + ARMPIT[1] * one - c[1] + dy, POCKET[2] * u + ARMPIT[2] * one - c[2]);
    qv(op, cq, t0);
    op[0] += Cp[0];
    op[1] += Cp[1];
    op[2] += Cp[2];
    const bz = this.pull_(m); // where the shoulder is on it
    set3(t0, 0, m.butt[1] + (this.gun.coach || this.gun.id === 'coach' ? 0.03 : 0), bz);
    qv(t0, oq, t0);
    op[0] -= t0[0];
    op[1] -= t0[1];
    op[2] -= t0[2];
    if (sight > 0) {
      this.eye(tg, t3);
      t3[0] -= op[0];
      t3[1] -= op[1];
      t3[2] -= op[2];
      qvi(t3, oq, t3);
      this.dbg = [t3[0], t3[1] - m.sight[1], t3[2]];
      const ex = clamp(t3[0], -0.06, 0.055),
        ey = clamp(t3[1] - m.sight[1], -0.04, 0.078);
      set3(t0, ex * sight * u, ey * sight * u, 0);
      qv(t0, oq, t0);
      op[0] += t0[0];
      op[1] += t0[1];
      op[2] += t0[2];
    }
  }
  /** end of the stock along the gun. One with next to none is held out by that much, or his elbow would have to fold flat */
  pull_(m) {
    return this.gun.coach || this.gun.id === 'coach' ? -0.33 : Math.min(m.butt[2], (m.trig?.[0]?.[2] ?? 0.1) - 0.3);
  }
  eye(tg, o) {
    const h = S.J.head,
      k = h * 4;
    qv(o, tg.wq.subarray(k, k + 4), set3(t0, -0.032, 0.098, 0.098));
    o[0] += tg.wp[h * 3];
    o[1] += tg.wp[h * 3 + 1];
    o[2] += tg.wp[h * 3 + 2];
    return o;
  }
  /** isosceles: arms out, sights on the eye line. One hand: longer, a little inward cant */
  pistolAim(op, oq, yaw, pit, tg, ads, one) {
    const m = this.gun.m,
      cp_ = Math.cos(pit);
    set3(t2, Math.sin(yaw) * cp_, Math.sin(pit), Math.cos(yaw) * cp_);
    look(oq, t2, -0.14 * one);
    this.eye(tg, t1);
    const D = 0.53 + 0.06 * one - 0.04 * (1 - ads);
    set3(t0, 0.012 * (1 - one) - 0.05 * one, -m.sight[1] - 0.035 * (1 - ads), D - m.R.p[2] * 0);
    qv(t0, oq, t0);
    op[0] = t1[0] + t0[0];
    op[1] = t1[1] + t0[1];
    op[2] = t1[2] + t0[2];
  }
  twist(tg, dyaw, dpit, yaw) {
    if (Math.abs(dyaw) + Math.abs(dpit) < 1e-4) return;
    const J = S.J,
      W = tg.wq;
    let a = 0;
    const js = [J.spine, J.spine1, J.chest],
      f = [0.3, 0.65, 1];
    const o = (this.sv ||= new Float32Array(12));
    js.forEach((j, i) => o.set(W.subarray(j * 4, j * 4 + 4), i * 4));
    for (let i = 0; i < 3; i++) {
      const j = js[i];
      ax(q0, 0, 1, 0, dyaw * f[i]);
      ax(q1, Math.cos(yaw), 0, -Math.sin(yaw), dpit * f[i]);
      qm(q0, q0, q1);
      qm(q1, q0, o.subarray(i * 4, i * 4 + 4));
      tg.setWorldQ(j, q1[0], q1[1], q1[2], q1[3]);
      fkr(tg, j, j);
    }
    tg.fk(J.neck);
  }
  springKick(dt) {
    const { kick, kv } = this;
    for (let i = 0; i < 3; i++) {
      kv[i] += (-260 * kick[i] - 23 * kv[i]) * dt;
      kick[i] += kv[i] * dt;
    }
    this.recoil *= Math.exp(-dt * 4.5);
  }
  /** small helpers for the physical gun: arms carry its weight, forearms steer it to the goal, support hand grabs */
  muscle(dt, wr) {
    const W = G.world,
      b = this.body,
      g = this.gun,
      k = Math.min(1, Math.max(this.c.body.grip.R, this.ext ? 0.45 : 0) * 1.2) * wr * (DOWN[this.c.state] ? 0.35 : 1),
      dx = this.dx_;
    const imp = (this.imp ||= [0, 0, 0]),
      ang = (this.ang ||= [0, 0, 0]),
      pt = (this.pt ||= [0, 0, 0]),
      ie = (this.ie ||= v3());
    // position: relative to where the chest really is
    qv(t0, b.quat, this.com);
    const F = (this.long ? 170 : 60) * dt * k * (1 - 0.45 * this.one),
      Kp = (g.mass + 1) * 300 * dt,
      Cv = (g.mass + 1) * 36 * dt;
    let l = 0;
    for (let i = 0; i < 3; i++) {
      pt[i] = b.pos[i] + t0[i];
      const e = this.gp[i] + dx[i] - b.pos[i];
      const T = this.gp[i] + dx[i],
        gl = (this.gl ||= [T, T, T]),
        vg = this.glOk ? clamp((T - gl[i]) / dt, -6, 6) : b.vel[i];
      gl[i] = T;
      imp[i] = e * Kp - (b.vel[i] - vg) * Cv;
      /* damped against the moving line, not against standing still: no lag to wind up, nothing to overshoot */ l += imp[i] * imp[i];
    }
    this.glOk = true;
    l = Math.sqrt(l);
    if (l > F) for (let i = 0; i < 3; i++) imp[i] *= F / l;
    imp[1] += g.mass * 9.81 * dt * k * 0.95;
    if (k > 0.05) W.impulse(b, imp, pt);
    // attitude
    // in the gun's own frame: a rifle is a rod – hard to swing, trivial to roll. Correcting roll as if it were swing made it flutter at 30 Hz.
    rvec(t1, b.quat, this.gq);
    qvi(t1, b.quat, t1);
    qvi(t2, b.quat, b.ang);
    const L = g.m.muzzle[2] - g.m.bbox[0][2],
      Is = g.mass * ((L * L) / 12 + 0.003) * 1.2 + 0.003,
      Ir = g.mass * 0.0016 + 0.0006,
      om = 24,
      mx = (this.long ? 44 : 14) * dt * k * (1 - 0.6 * this.one);
    l = 0;
    for (let i = 0; i < 3; i++) {
      ie[i] = clamp(ie[i] * 0.99 + t1[i] * dt * 5, -0.14, 0.14);
      const a = (i === 2 ? Ir : Is) * (om * om * (t1[i] + ie[i]) - 1.4 * om * t2[i]) * dt;
      t1[i] = a;
      l += a * a;
    }
    l = Math.sqrt(l);
    if (l > mx) for (let i = 0; i < 3; i++) t1[i] *= mx / l;
    qv(t0, b.quat, t1);
    for (let i = 0; i < 3; i++) ang[i] = t0[i];
    if (k > 0.05) W.angImpulse(b, ang);
    const wantL = this.lw > 0.8 && !this.rl && this.long;
    if (wantL && !this.jL) {
      const s = this.T.sup;
      qmc(q0, s.q, [0, 0, 0, 1]);
      qv(t0, q0, [-s.p[0], -s.p[1], -s.p[2]]);
      this.jL = W.attachToHand(b, this.c, 'L', [...t0], [...q0], { soft: { freq: 7, damp: 1, force: 160 } });
    } else if (!wantL && this.jL) {
      W.detach(this.jL);
      this.jL = null;
    }
  }
  // ── between shots ──
  cycleTick(dt) {
    const g = this.gun,
      m = this.m;
    this.since += dt;
    this.wait -= dt;
    const s = this.since;
    m.trig = this.pull;
    if (g.act === 'slide' || g.act === 'gas') {
      const l = g.act === 'slide' ? 0.045 : 0.04;
      m.slide = pulse(s, 0, l * 0.35, l * 0.45, l * 1.4);
      if (g.act === 'slide' && g.ammo === 0 && !this.rl) m.slide = 1;
    } else if (g.self) m.slide = g.ammo === 0 ? 1 : pulse(s, 0, 0.035, 0.05, 0.13); // open on an empty tube
    else m.slide = 0;
    if (g.act === 'revolver') {
      m.cyl += (m.cylT - m.cyl) * Math.min(1, dt * 22);
      m.hammer = s < 0.05 ? 0 : 0;
      if (this.c.intent.fire && this.wait < 0.12 && this.wait > 0) m.hammer = 1;
    }
    if (this.cyc >= 0) {
      const T = g.act === 'bolt' ? 1.02 : g.act === 'lever' ? 0.5 : 0.46;
      const o = this.cyc;
      if (s > 0.13) this.cyc += dt / T;
      const c = this.cyc;
      if (o < 0.3 && c >= 0.3) emit('mech', { char: this.c, gun: g, kind: g.act + '1', point: this.at(t0) });
      if (o < 0.45 && c >= 0.45) emit('casing', { char: this.c, gun: g, p: this.op, q: this.oq, v: this.c.root });
      if (o < 0.72 && c >= 0.72) emit('mech', { char: this.c, gun: g, kind: g.act + '2', point: this.at(t0) });
      if (c >= 1) {
        this.cyc = -1;
        cycle(this, 0);
        this.Rv.w = 0;
      } else cycle(this, c);
    }
    const base = g.spread * (1 + (g.hip - 1) * (1 - this.ads)),
      mv = Math.hypot(this.c.root.vx, this.c.root.vz),
      hurt = this.c.body?.vitals ? 1 - this.c.body.vitals.arm.R : 0;
    this.spread = base * (1 + mv * 0.22 + this.one * 1.6 + hurt * 1.4 + (this.c.intent.crouch ? -0.2 : 0)) + this.recoil * 0.012;
  }
  post(dt) {
    const { c, gun: g } = this;
    if (!g) return;
    const b = this.body;
    if (b) {
      this.op.set(b.pos);
      this.oq.set(b.quat);
    } else {
      const h = HAND.R.h,
        T = this.T.grip;
      qcm(this.oq, c.pose.wq.subarray(h * 4, h * 4 + 4), T.q);
      qv(t0, this.oq, T.p);
      for (let i = 0; i < 3; i++) this.op[i] = c.pose.wp[h * 3 + i] - t0[i];
    }
    if (this.ext) return; // Softwall pulls the trigger itself (src/tps/gun.js, ops.shoot)
    // trigger
    const I = c.intent,
      can = this.up > 0.55 && !this.sw && c.state !== 'falling' && c.state !== 'dead' && (this.rw > 0.5 || c.body?.groundAim);
    if (I.fire && can) {
      if (this.rl && this.rl.kind === 'shell' && g.ammo > 0) {
        this.stopReload();
        this.wait = Math.max(this.wait, 0.22);
      }
      if (this.wait <= 0 && !this.rl && this.cyc < 0) {
        if (g.ammo > 0) {
          if (g.mode === 'burst' && this.burst <= 0) this.burst = 3;
          this.shoot();
        } else if (!this.dry) {
          this.dry = true;
          emit('empty', { char: c, gun: g, point: this.at(t0) });
        }
      }
    } else {
      this.dry = false;
      if (this.burst > 0 && can && this.wait <= 0 && g.ammo > 0 && !this.rl) this.shoot();
      else if (!can || g.ammo <= 0) this.burst = 0;
    }
  }
  shoot() {
    const g = this.gun,
      c = this.c;
    g.ammo--;
    this.since = 0;
    this.shots++;
    const iv = 60 / g.rpm;
    this.wait = iv * (g.mode === 'semi' && g.act !== 'pump' ? 0.95 + rnd() * 0.15 : 1);
    if (g.mode === 'burst') {
      if (--this.burst <= 0) this.wait = 0.2;
    }
    if ((g.act === 'pump' && !g.self) || g.act === 'lever' || g.act === 'bolt') {
      this.cyc = 0;
    }
    if (g.act === 'revolver') this.m.cylT += (2 * Math.PI) / g.mag;
    (G.fire || fire)(this);
    if (g.act === 'slide' || g.act === 'gas' || g.self) emit('casing', { char: c, gun: g, p: this.op, q: this.oq, v: c.root });
    this.punch();
  }
  /** recoil: a shove along the bore and a lever arm about the grip. Direction wanders by itself, never the same pattern twice */
  punch() {
    const g = this.gun,
      one = this.one,
      eff = g.rec / (g.mass + (this.long ? 2.6 : 1.7)),
      w = 1 + one * 1.3 + (this.c.body?.vitals ? (1 - this.c.body.vitals.arm.R) * 0.8 : 0),
      r = this.long && g.m.butt[2] < -0.19 ? 1 : 2.4,
      a = eff * (this.long ? 1.55 * r : 3.4) * w * (0.72 + rnd() * 0.56);
    this.drift = clamp((this.drift || 0) * 0.75 + (rnd() - 0.42) * 0.9, -1, 1);
    const yawk = a * (this.drift * 0.42 + (rnd() - 0.5) * 0.35),
      rollk = a * (rnd() - 0.5) * 0.9;
    set3(t0, 0, eff * 0.12 * (rnd() - 0.2), -eff * 2.1 * (0.85 + rnd() * 0.3) * (this.long ? 1 : 0.8));
    qv(t0, this.q, t0);
    for (let i = 0; i < 3; i++) this.v[i] += t0[i];
    set3(t1, -a, -yawk, rollk);
    qv(t1, this.q, t1);
    for (let i = 0; i < 3; i++) this.w[i] += t1[i];
    this.kv[0] += eff * (this.long ? 0.75 : 0.35) * w;
    this.kv[1] -= eff * (this.long ? 0.55 : 0.12) * w;
    this.recoil = Math.min(3, this.recoil + eff * 0.55 * w);
    if (this.body) {
      const W = G.world,
        n = g.rec * 0.55;
      qv(t0, this.oq, [0, 0, -n]);
      qv(t1, this.oq, [g.m.muzzle[0], g.m.muzzle[1] + 0.02, g.m.muzzle[2] * 0.5]);
      W.impulse(this.body, t0, [t1[0] + this.op[0], t1[1] + this.op[1], t1[2] + this.op[2]]);
    }
  }
  muzzle(o) {
    return muzzleOf(this, o);
  }
  // ── picture ──
  render(a, dt, o) {
    const g = this.gun,
      A = G.arsenal;
    this.over?.draw(o, this.c.view?.object ? this.c.view.object.visible : true);
    if (!g) return;
    if ((A.model && !this.model) || (A.model && this.model.data.id !== g.id)) {
      this.model?.dispose();
      this.model = null;
      const d = A.model.ready(g.id);
      if (d) {
        this.model = new A.model.GunModel(d);
        G.scene.add(this.model.object);
      } else {
        A.model.loadModel(g.id).catch(() => {});
      }
    }
    const h = HAND.R.h,
      T = this.T,
      rp = (this.rp ||= v3()),
      rq = (this.rq ||= q4());
    cp(q0, o.wq.subarray(h * 4, h * 4 + 4));
    qcm(rq, q0, T.grip.q);
    qv(t0, rq, T.grip.p);
    for (let i = 0; i < 3; i++) rp[i] = o.wp[h * 3 + i] - t0[i];
    if (this.slung) this.back(o, rp, rq);
    else {
      this.steady(a, dt, o, rp, rq);
      if (G.room) {
        const x = rp[0],
          y = rp[1],
          z = rp[2],
          w = rq[0] + rq[1] * 2 + rq[2] * 3;
        G.room.gun(this, rp, rq, dt);
        this.slew(o, rp, rq, dt);
        if (this.rw > 0.5 && (rp[0] !== x || rp[1] !== y || rp[2] !== z || rq[0] + rq[1] * 2 + rq[2] * 3 !== w)) {
          qv(t0, rq, T.grip.p);
          for (let i = 0; i < 3; i++) t0[i] += rp[i];
          qm(q0, rq, T.grip.q);
          this.bendOf(o, 'R');
          armIK(o, 'R', t0, q0, pole, 1);
        }
      }
    }
    if (this.lw > 0.01) {
      const L = this.L;
      qv(t0, rq, L.p);
      for (let i = 0; i < 3; i++) t0[i] += rp[i];
      qm(q0, rq, L.q);
      this.bendOf(o, 'L');
      armIK(o, 'L', t0, q0, pole, this.lw);
    }
    const R = this.Rv;
    if (R.w > 0 && this.cyc >= 0) {
      qv(t0, rq, R.p);
      for (let i = 0; i < 3; i++) t0[i] += rp[i];
      qm(q0, rq, R.q);
      this.bendOf(o, 'R');
      setFingers(o.q, 'R', R.a);
      armIK(o, 'R', t0, q0, pole, 1);
    }
    const M = A.model && this.model;
    if (!M) return;
    this.drawn = this.slung ? null : g;
    M.object.position.fromArray(rp);
    M.object.quaternion.fromArray(rq);
    const vis = this.c.view?.object ? this.c.view.object.visible : true;
    M.object.visible = vis;
    this.parts(M);
  }
  /** across the back, muzzle down */
  back(o, rp, rq) {
    const j = S.J.chest,
      c = C0(),
      m = this.gun.m,
      mid = (m.muzzle[2] + m.bbox[0][2]) / 2;
    basis(q1, [0, 0.12, -0.99], set3(t1, 0.93, 0.36, 0.05), set3(t2, 0.36, -0.93, -0.11));
    qm(rq, o.wq.subarray(j * 4, j * 4 + 4), q1);
    set3(t1, (this.long ? 0.02 : -0.2) - c[0], (this.long ? 1.26 : 0.95) - c[1], (this.long ? -0.225 : 0.02) - c[2]);
    qv(t0, o.wq.subarray(j * 4, j * 4 + 4), t1);
    qv(t1, rq, set3(t2, 0, 0, mid));
    for (let i = 0; i < 3; i++) rp[i] = o.wp[j * 3 + i] + t0[i] - t1[i];
  }
  /** last inch of steadiness: muscles hold the gun to within a degree or so, eyes notice a tenth. While he controls it, draw it on the exact line he is holding and let both hands follow */
  steady(a, dt, o, rp, rq) {
    const n = this.sn,
      c = this.c,
      B = c.body;
    const ok = n && !DOWN[c.state] && c.state !== 'stumble' && !this.sw && this.rw > 0.9 && (B?.grip ? B.grip.R > 0.5 : true);
    let k = 0;
    if (ok) {
      nl(q0, n.q0, n.q1, a);
      rvec(t1, rq, q0);
      const e = Math.hypot(t1[0], t1[1], t1[2]);
      k = clamp(1.6 - e / 0.16, 0, 1) * (0.55 + 0.45 * this.up);
    }
    this.sk = (this.sk || 0) + (k - (this.sk || 0)) * Math.min(1, dt * (k < (this.sk || 0) ? 25 : 8));
    if (this.sk < 0.01 || !n) return; // knocked off balance it fades within a few frames, a hand must not jump
    k = this.sk;
    const ch = S.J.chest * 3;
    for (let i = 0; i < 3; i++) {
      t1[i] = o.wp[ch + i] + n.p0[i] + (n.p1[i] - n.p0[i]) * a - rp[i];
    }
    const l = Math.hypot(t1[0], t1[1], t1[2]),
      kp = k * 0.9 * clamp(1.5 - l / 0.06, 0, 1);
    for (let i = 0; i < 3; i++) rp[i] += t1[i] * kp;
    nl(rq, rq, q0, k);
    const R = this.T.grip;
    qv(t0, rq, R.p);
    for (let i = 0; i < 3; i++) t0[i] += rp[i];
    qm(q0, rq, R.q);
    this.bendOf(o, 'R');
    armIK(o, 'R', t0, q0, pole, 1);
  }
  /** whatever comes in his way, the gun is a thing of some weight: it swings and does not jump */
  slew(o, rp, rq, dt) {
    const l = (this.last ||= { q: q4(), p: v3(), t: -9 }),
      j = S.J.chest * 3,
      T = G.time;
    if (dt > 0 && T - l.t < 0.1 && !DOWN[this.c.state]) {
      const a = 2 * Math.acos(clamp(Math.abs(l.q[0] * rq[0] + l.q[1] * rq[1] + l.q[2] * rq[2] + l.q[3] * rq[3]), 0, 1)),
        d = Math.hypot(rp[0] - o.wp[j] - l.p[0], rp[1] - o.wp[j + 1] - l.p[1], rp[2] - o.wp[j + 2] - l.p[2]),
        k = Math.min(1, (17 * dt) / Math.max(a, 1e-4), (4.5 * dt) / Math.max(d, 1e-4));
      if (k < 1) {
        nl(rq, l.q, rq, k);
        for (let i = 0; i < 3; i++) rp[i] = o.wp[j + i] + l.p[i] + (rp[i] - o.wp[j + i] - l.p[i]) * k;
      }
    }
    cp(l.q, rq);
    for (let i = 0; i < 3; i++) l.p[i] = rp[i] - o.wp[j + i];
    l.t = T;
  }
  /** keep the elbow where the simulation has it */
  bendOf(o, s) {
    const R = ARM[s],
      w = o.wp,
      a = R.a * 3,
      f = R.f * 3,
      h = R.h * 3;
    for (let i = 0; i < 3; i++) pole[i] = w[f + i] - (w[a + i] + w[h + i]) / 2;
    if (Math.hypot(pole[0], pole[1], pole[2]) < 0.02) pole[1] -= 1;
    if (!DOWN[this.c.state]) reachable(o, s, t0, q0, pole, (this.eb ||= { L: 0, R: 0 }), null, 0.35);
  }
  parts(M) {
    const m = this.m,
      g = this.gun,
      act = g.act;
    M.load?.(this.rl ? (this.rl.kind === 'magr' && this.rl.t < 0.44 ? 0 : 1) : g.ammo, this.rl?.kind === 'magr');
    M.part('trigger', 0, 0, -0.004 * (m.trig || 0), g.family === 'Revolver' ? 0.35 * (m.trig || 0) : 0);
    if (act === 'slide') M.part('slide', 0, 0, -0.036 * Math.max(m.slide, m.charge));
    else if (act === 'gas') M.part('charge', 0, 0, -0.062 * m.charge - (g.family === 'AK_Rifle' ? 0.055 * m.slide : 0));
    if (act === 'pump') M.part('pump', 0, 0, -(g.stroke || 0.095) * m.pump);
    if (g.bolt) M.part('charge', 0, 0, -g.bolt * Math.max(m.slide, m.charge, m.pump)); // in its port, whoever moves it
    if (act === 'lever') {
      M.part('lever', 0, 0, 0, -0.85 * m.lever);
      M.part('charge', 0, 0, -0.075 * m.charge);
      M.part('hammer', 0, 0, 0, -0.7 * m.hammer);
      m.hammer *= this.cyc < 0 && this.since < 0.1 ? 0 : 1;
    }
    if (act === 'bolt') M.part('charge', 0, 0, -0.095 * m.charge, 0, 0, -1.05 * m.boltR);
    if (act === 'revolver') {
      M.part('hammer', 0, 0, 0, -0.6 * m.hammer);
      const c = m.crane * 1.45,
        pv = g.m.parts.crane,
        cy = g.m.parts.cyl;
      const sn = Math.sin(-c),
        cs = Math.cos(-c),
        dx = cy[0] - pv[0],
        dy = cy[1] - pv[1];
      const nx = pv[0] + dx * cs - dy * sn - cy[0],
        ny = pv[1] + dx * sn + dy * cs - cy[1];
      if (M.revolver) M.revolver(c, m.cyl, m.eject, m.shellsOut);
      else {
        M.part('crane', 0, 0, 0, 0, 0, -c);
        M.part('cyl', nx, ny, 0, 0, 0, -c + m.cyl);
        M.part('eject', nx, ny, -0.03 * m.eject, 0, 0, -c + m.cyl, m.shellsOut ? 0 : 1);
      }
    }
    if (act === 'break') {
      M.part('barrels', 0, 0, 0, 0.62 * m.barrels);
      M.part('toplever', 0, 0, 0, 0, -0.5 * m.toplever);
    }
    if (g.family === 'LMG') M.part('cover', 0, 0, 0, 1.15 * m.cover);
    {
      const r = this.rl,
        k =
          r &&
          (r.kind === 'shell'
            ? r.t > 0.4 && r.t < 0.93
            : r.kind === 'rev'
              ? r.t > 0.54 && r.t < 0.8
              : r.kind === 'brk'
                ? r.t > 0.47 && r.t < 0.745
                : false);
      if (k || M.rd) {
        if (k) {
          const H = HAND.L;
          for (let i = 0; i < 3; i++) t1[i] = H.F[i] * 0.165 + H.N[i] * 0.042 + H.K[i] * 0.02;
          qv(t0, this.L.q, t1);
          for (let i = 0; i < 3; i++) t0[i] += this.L.p[i];
          if (act === 'break') ax(q0, 1, 0, 0, 0.5);
          else {
            q0[0] = q0[1] = q0[2] = 0;
            q0[3] = 1;
          }
        }
        M.round(!!k, g, t0, q0);
      }
    }
    if (M.has('mag') && act !== 'pump') {
      if (m.magHand) {
        magInHand(this, t0, q0, this.L.p, this.L.q);
        if (m.magGone) M.part('mag', 0, -9, 0, 0, 0, 0, 0);
        else M.partAt('mag', t0, q0);
      } else M.part('mag');
    }
    M.flush?.();
  }
}
