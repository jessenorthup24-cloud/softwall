// The living body: muscles follow the animation, balance is earned by the legs, reflexes take over when it is not enough.
//
// c.body.hit({point,dir,impulse,damage,joint,region,side,surface,gun,by})   damage: fraction of a life (.34) or points of 100 (34). impulse: N·s (rifle ≈ 6, shotgun total ≈ 25–40; multiplied by TUNE.impulse)
// c.body.shove(dir, impulse N·s ≈ mass 97 kg × Δv)  · c.body.kill(by,'head'|'torso')  · c.body.wake()
// published: groundAim (lying down, gun held out at intent.aim by the reflexes: the hold may fire although handsBusy.R = 1), vitals, limp, grip, handsBusy, balance, stateT (s in current c.state)
import { G, emit, rnd, rr } from '../core/ctx.js';
import { S, Pose, clamp, wrap, smooth, qrot, qaxis, qmul, qnlerp, damp } from '../core/pose.js';
import { Human, NB, BI, BPAR, BMASS, MASS, BNAME, SOLE } from './human.js';
import { LAYER } from './world.js';
import { bend, setLocal, handQ, copyLimb, armTo, legTo, curl } from './reflex.js';
import { REACH } from '../motion/crawl.js';
const GR = 9.81,
  SIDES = ['L', 'R'],
  OTHER = { L: 'R', R: 'L' },
  SGN = { L: 1, R: -1 },
  ANKLE = 0.0751;
/** every knob of the reaction model */
export const TUNE = {
  hipHz: 3.4,
  hipZ: 1,
  hipA: 16,
  liftG: 0.93,
  liftA: 14, // pelvis assist: tracking Hz, damping, max horizontal accel, gravity share, max vertical accel
  hipK: 2600,
  hipD: 200,
  hipT: 420,
  chestK: 2000,
  chestD: 160,
  chestT: 260, // upright torques
  footHz: 7,
  footF: 420,
  plantF: 700, // foot guidance: tracking Hz, max force swing / stance (N)
  rootSlack: 0.07,
  rootRate: 0.3, // how far the body may be from the animation before the animation gives in
  stumbleAt: 0.2,
  stepMargin: 0.05,
  stepMax: 0.55,
  maxSteps: 3, // metres of unexpected capture offset → reflex steps
  legHit: 1 / 62,
  armHit: 1 / 60,
  bodyHit: 1 / 100, // damage → loss of function
  legGone: 0.72, // both legs below this = he is not getting up again
  playerHeal: 0.14, // player only: limb function regained per second, 1.5 s after the last hit
  plate: 0.62, // share of torso damage that gets through the armour plates
  impulse: 2,
  stagger: 1.4,
  whip: 0.85, // readability: bullet impulse multiplier; extra whole-body push of torso hits
  // one leg hit = one committed reaction. Odds for a rifle round while standing or walking; the rest just buckles and limps on
  kneel: 0.52,
  drop: 0.12,
  runDrop: 0.6, // takes a knee / goes straight down / goes down when hit at a run
  kneelHold: [1.3, 2.7],
  dip: 0.115, // seconds on the knee before pushing back up; how far the pelvis drops when the knee gives (m)
  knock: 0.085, // m/s of backward step per N·s of a body hit
  bleedLeg: 0.036,
  bleedArm: 0.025,
  bleedBody: 0.085,
  clot: 0.012, // blood lost per second per unit of damage; how fast a wound closes by itself
  faintKnee: 0.7,
  faintDown: 0.54,
  bledOut: 0.35, // blood left when he sinks to a knee / cannot stay up / is gone
  headPush: 5,
  impulseMax: 90,
};
const LIMB = { L: null, R: null };
const LEGJ = {},
  ARMJ = {},
  ARMB = {},
  LEGB = {};
const q4 = [0, 0, 0, 1],
  TQ = new Float32Array(16),
  TV = new Float32Array(9);
let ready = false;
function init() {
  if (ready) return;
  ready = true;
  for (const s of SIDES) {
    ARMJ[s] = ['clav', 'arm', 'forearm', 'hand'].map(n => S.J[n + s]);
    LEGJ[s] = ['thigh', 'shin', 'foot', 'toe'].map(n => S.J[n + s]);
    ARMB[s] = ['clav', 'arm', 'forearm', 'hand'].map(n => BI[n + s]);
    LEGB[s] = ['thigh', 'shin', 'foot'].map(n => BI[n + s]);
  }
}

export function attachBody(c) {
  init();
  return (c.body = new Body(c));
}

class Body {
  constructor(c) {
    this.c = c;
    const h = (this.h = new Human(G.world, c));
    this.recs = h.recs;
    this.group = h.group;
    this.bodies = {};
    for (const n of BNAME) this.bodies[n] = h.recs[n].body;
    this.vitals = { hp: 1, blood: 1, arm: { L: 1, R: 1 }, leg: { L: 1, R: 1 }, torso: 1, head: 1 };
    this.limp = { L: 0, R: 0 };
    this.grip = { L: 1, R: 1 };
    this.handsBusy = { L: 0, R: 0 };
    this.balance = { com: h.com, vel: h.vel, capture: [0, 0, 0], support: 1, tilt: 0, loadL: 0.5, loadR: 0.5 };
    this.st = 'up';
    this.t = 0;
    this.tone = 1;
    this.inh = new Float32Array(NB);
    this.goal = new Pose();
    this.work = new Pose();
    this.pg = new Float32Array(6);
    this.pq = new Float32Array(8);
    this.shift = [0, 0];
    this.fresh = true;
    this.foot = { L: mkFoot(), R: mkFoot() };
    this.leg = { L: 1, R: 1 };
    this.shock = { L: 0, R: 0 };
    this.shockA = { L: 0, R: 0 };
    this.loose = 0;
    this.trip = 0;
    this.hunch = 0;
    this.flinch = [];
    this.wound = null;
    this.clutch = null;
    this.knee = null;
    this.dips = [];
    this.offT = 0;
    this.lowT = 0;
    this.soft = new Float32Array(NB);
    this.dying = 0;
    this.air = { L: 0, R: 0 };
    this.down = 0;
    this.steps = 0;
    this.blend = 0;
    this.from = new Pose();
    this.player = c.isPlayer;
    this.pace = this.player ? 1.35 : 1;
    this.seed = Math.random;
    this.bleed = 0;
    this.vigor = 1;
    this.stance = { L: 0, R: 0 };
    this.gv = [0, 0, 0];
    this.faceY = 0;
    this.lastHit = -9;
    this.gy = c.root.y;
  }
  get stateT() {
    return this.t;
  }
  /** height of the ground under this man: every threshold below is measured from here. On stairs it changes with every step */
  floorY(x, z, y = this.h.o[1]) {
    return G.floor ? G.floor(x, z, y, this.gy) : 0;
  }
  level(dt) {
    const h = this.h,
      up = this.st === 'up' || this.st === 'getup' || this.st === 'crawl';
    if (up) {
      this.gy = this.c.root.y;
      return;
    }
    const y = this.floorY(h.o[0], h.o[2], h.o[1] + 0.12);
    // a drop has to be fallen, a step down is just the floor
    this.gy = y > this.gy - 0.45 || h.o[1] - y < 0.6 ? y : Math.max(y, h.o[1] - 0.9);
    this.c.root.y = this.gy;
  }

  // ───────────────────────── tick ─────────────────────────
  pre(dt) {
    const { c, h } = this,
      W = G.world;
    if (this.fresh) {
      this.fresh = false;
      h.place(c.target, c.root.vx, c.root.vz);
      this.track(c.target, dt, true);
    }
    this.reach(this.st === 'up' && c.state !== 'dead');
    if (c.state === 'dead' && !this.dying) return;
    this.t += dt;
    this.level(dt);
    this.groundAim = false;
    if (this.dying) {
      this.dyingT += dt;
      const e = this.dyingT / this.dying;
      this.tone = Math.max(e > 0.75 ? 0.34 * (1 - (e - 0.75) * 3) : 0.34, 1 - 0.85 * Math.pow(this.dyingT / Math.min(1.1, this.dying), 1.3));
      /* legs go within a second, then he fades on the ground */ if (this.dyingT > this.dying) {
        this.limpNow();
        return;
      }
    }
    this.sense(dt);
    this.tones(dt);
    const f = this['s_' + this.st];
    f.call(this, dt);
    if (this.st === 'dead') return;
    h.armDamp = damp(h.armDamp, c.hold?.gun && this.st === 'up' ? 3 : 1, 8, dt);
    if (this.st !== 'up') for (const k of SIDES) for (const b of ARMB[k]) h.damp[b] = 1.9;
    else if (!this.slew) for (const k of SIDES) for (const b of ARMB[k]) h.damp[b] = 1;
    h.drive(dt);
  }
  /** light: seen but not touched. The pose is the animation itself, no bodies in the world. full: muscles and mass again, from exactly this pose */
  setLight(on) {
    if (this.light === on) return;
    this.light = on;
    this.h.active(!on);
    if (on) {
      this.c.hold?.freeBody();
      this.dips.length = this.flinch.length = 0;
      this.clutch = null;
    } else {
      // muscles from exactly this pose, at once: what woke him is about to push
      const t = this.c.target,
        r = this.c.root;
      this.fresh = true;
      if (Math.hypot(t.wp[0] - r.x, t.wp[2] - r.z) > 0.6) return; // he has just been put somewhere else: the next tick knows the pose
      this.fresh = false;
      this.h.place(t, r.vx, r.vz);
      this.track(t, 1 / 60, true);
    }
  }
  /** the tick of a light one, instead of pre */
  lightPre(dt) {
    this.t += dt;
    this.level(dt);
    this.tones(dt);
    this.over = false;
  }
  lightPost(dt) {
    const { c, h } = this,
      p = c.target;
    c.pose.copy(p);
    h.com[0] = p.wp[0];
    h.com[1] = p.wp[1] + 0.12;
    h.com[2] = p.wp[2];
    h.o[0] = p.wp[0];
    h.o[1] = p.wp[1];
    h.o[2] = p.wp[2];
    h.vel[0] = c.root.vx;
    h.vel[2] = c.root.vz;
    void dt;
  }
  post(dt) {
    const { c, h } = this;
    h.read();
    if (c.state === 'dead') h.narrow(dt);
    h.write(c.pose, this.st === 'up' && !this.over ? c.target : this.goal);
    if (c.state === 'dead' && !this.dying && this.t > 6 && !h.R[0].body.IsActive()) return;
    for (const t of G.world.thuds)
      for (const r of [t.a, t.b])
        if (r.char === c) {
          const n = r.bname;
          if (/^foot/.test(n)) continue;
          if (this.thudAt?.[n] > G.time) continue;
          (this.thudAt ||= {})[n] = G.time + 0.25;
          emit('thud', {
            char: c,
            joint: r.joint,
            point: [h.x[r.bi * 3], Math.max(this.gy, h.x[r.bi * 3 + 1] - 0.06), h.x[r.bi * 3 + 2]],
            speed: t.v,
            other: r === t.a ? t.b : t.a,
          });
        }
    for (const s of SIDES) {
      const r = h.recs['foot' + s],
        on = r.ground >= G.world.stepId - 1;
      if (on) {
        if (this.air[s] > 0.09)
          emit('foot', { char: c, side: s, point: [h.o[r.bi * 3], h.o[r.bi * 3 + 1] - ANKLE, h.o[r.bi * 3 + 2]], speed: Math.hypot(h.vel[0], h.vel[2]) });
        this.air[s] = 0;
      } else this.air[s] += dt;
    }
  }
  set(st, pub) {
    const from = this.c.state;
    this.st = st;
    this.t = 0;
    pub ??= st;
    if (from === 'dead') pub = 'dead';
    if (pub !== from) {
      this.c.state = pub;
      emit('state', { char: this.c, from, to: pub });
    }
  }

  // ───────────────────────── senses ─────────────────────────
  sense(dt) {
    const { h, balance: b } = this,
      w = Math.sqrt(Math.max(0.25, h.com[1] - this.gy) / GR);
    b.capture[0] = h.com[0] + h.vel[0] * w;
    b.capture[2] = h.com[2] + h.vel[2] * w;
    const id = G.world.stepId,
      k = BI.chest * 4,
      q = h.q;
    b.tilt = Math.acos(clamp(1 - 2 * (q[k] * q[k] + q[k + 2] * q[k + 2]), -1, 1));
    b.hipTilt = Math.acos(clamp(1 - 2 * (q[0] * q[0] + q[2] * q[2]), -1, 1));
    // how much of the weight each foot can take: planted, and closer to the centre of mass = more load
    const fl = BI.footL * 3,
      fr = BI.footR * 3,
      o = h.o;
    const gl = this.air.L < 0.06 ? 1 : 0,
      gr = this.air.R < 0.06 ? 1 : 0;
    const ax = o[fl] - o[fr],
      az = o[fl + 2] - o[fr + 2],
      l2 = ax * ax + az * az || 1;
    let t = clamp(((h.com[0] - o[fr]) * ax + (h.com[2] - o[fr + 2]) * az) / l2, 0, 1);
    if (gl !== gr) t = gl;
    b.loadL = t;
    b.loadR = 1 - t;
    const L = this.leg.L * gl,
      R = this.leg.R * gr;
    b.support = clamp(t * L + (1 - t) * R + 0.4 * (t * R + (1 - t) * L) * (gl & gr), 0, 1);
    b.gl = gl;
    b.gr = gr;
    // facing of the chest (for falling / lying decisions)
    qrot(TV, 0, q, k, 0, 0, 1);
    this.faceY = TV[1];
    qrot(TV, 3, q, k, 0, 1, 0);
    this.upx = TV[3];
    this.upz = TV[5];
    this.upy = TV[4];
  }
  tones(dt) {
    const { h, inh, vitals: v } = this,
      m = h.m;
    for (let i = 0; i < NB; i++)
      inh[i] = Math.max(0, inh[i] - dt * (0.6 + inh[i] * 2.2) * (i >= 4 && /thigh|shin|foot/.test(BNAME[i]) ? 0.8 : 1) * this.pace);
    if ((this.player || this.immortal) && c_alive(this) && G.time - this.lastHit > 1.5) {
      if (this.immortal) v.torso = Math.min(1, v.torso + 0.12 * dt);
      for (const s of SIDES) {
        v.leg[s] = Math.min(1, v.leg[s] + TUNE.playerHeal * dt);
        v.arm[s] = Math.min(1, v.arm[s] + TUNE.playerHeal * dt);
      }
    }
    this.hunch = damp(this.hunch, clamp((1 - v.torso) * 0.72 + (1 - v.blood) * 0.35, 0, 0.46) * (this.player ? 0.5 : 1), 4, dt);
    if (this.bleed && c_alive(this)) this.bleedOut(dt);
    const gone = this.legsGone(),
      g = this.tone * (0.55 + 0.45 * clamp(v.blood * 1.4, 0, 1));
    m[1] = g * (1 - inh[1]);
    m[2] = g * (1 - inh[2]);
    m[3] = g * (1 - inh[3]);
    for (const s of SIDES) {
      const a = v.arm[s],
        l = v.leg[s],
        as = a < 0.12 ? 0.015 : 0.3 + 0.7 * a,
        ls = (l < 0.15 ? (this.st === 'up' && !gone ? 0.4 : 0.02) : 0.45 + 0.55 * l) * (gone ? 0.12 : 1);
      for (const i of ARMB[s]) m[i] = g * as * (1 - inh[i]);
      for (const i of LEGB[s]) m[i] = g * ls * (1 - inh[i]);
      if (this.shockA[s] > 0) {
        this.shockA[s] -= dt;
        for (const i of ARMB[s]) {
          inh[i] = Math.max(inh[i], 0.9);
          m[i] = Math.min(m[i], 0.1);
        }
      }
      if (this.shock[s] > 0) {
        this.shock[s] -= dt;
        for (const i of LEGB[s]) inh[i] = Math.max(inh[i], 0.88);
      }
      this.leg[s] = g * ls * (1 - inh[LEGB[s][0]]) * (1 - inh[LEGB[s][1]]);
      this.limp[s] = clamp(Math.max((1 - l) * 1.15, this.hunch * 1.05), 0, 1);
      const gr = a < 0.12 ? 0 : (1 - inh[ARMB[s][3]]) * Math.min(1, a * 1.8);
      this.grip[s] = c_alive(this) ? (this.player || this.immortal ? Math.max(gr, a > 0.12 && (s === 'R' || this.player) ? 0.3 : 0) : gr) * (this.dying ? 0 : 1) : 0;
    }
  }

  /** untreated wounds: slower, then onto a knee holding it, then down, then still. The player clots by himself */
  bleedOut(dt) {
    const v = this.vitals,
      T = TUNE;
    v.blood = Math.max(0, v.blood - this.bleed * (this.clutch ? 0.6 : 1) * dt);
    this.bleed *= Math.exp(-dt * (this.player ? 0.22 : T.clot));
    if (this.bleed < 0.0006) this.bleed = 0;
    if (this.player) return;
    this.vigor = smooth(0.5, 0.92, v.blood) * 0.75 + 0.25;
    if (v.blood < T.bledOut) {
      this.kill(this.lastBy, 'bleed');
      return;
    }
    if (this.st !== 'up' || G.time - this.lastHit < 1.2) return;
    if (v.blood < T.faintDown) this.goDown();
    else if (v.blood < T.faintKnee) {
      if (!this.knee) this.kneelDown(v.leg.L < v.leg.R ? 'L' : 'R', { hold: 99, bow: 0.4 });
      else this.knee.hold = 99;
      if (!this.clutch) this.clutchFor(9, 0.2);
    }
  }

  // ───────────────────────── assists (the only outside forces; all bounded, all scaled by what the legs can do) ─────────────────────────
  /** finite-difference velocity of the goal pelvis, ignoring our own root corrections */
  track(p, dt, reset) {
    const g = this.pg,
      v = this.gv;
    if (reset) {
      g[0] = p.wp[0];
      g[1] = p.wp[1];
      g[2] = p.wp[2];
      v[0] = v[1] = v[2] = 0;
    } else {
      const x = (p.wp[0] - g[0] - this.shift[0]) / dt,
        y = (p.wp[1] - g[1]) / dt,
        z = (p.wp[2] - g[2] - this.shift[1]) / dt;
      if (Math.hypot(x, y, z) < 14) {
        v[0] = x;
        v[1] = y;
        v[2] = z;
      }
      g[0] = p.wp[0];
      g[1] = p.wp[1];
      g[2] = p.wp[2];
    }
    this.shift[0] = this.shift[1] = 0;
  }
  /** the pelvis follows the goal pelvis – as far as the legs can hold him */
  carry(p, sup, horiz = 1) {
    const { h, gv } = this,
      T = TUNE,
      w = 2 * Math.PI * T.hipHz,
      K = MASS * w * w,
      C = 2 * T.hipZ * MASS * w,
      L = C / K,
      cap = Math.min(1, sup * 1.6);
    h.lift(0, GR * T.liftG * cap, 0);
    h.pull(0, p.wp[0] + gv[0] * L, p.wp[1] + gv[1] * L, p.wp[2] + gv[2] * L, K, C, MASS * T.hipA * cap * horiz, MASS * T.liftA * cap, MASS * 6 * cap);
  }
  /** hips and chest want their goal orientation; k scales strength */
  upright(p, k0, dt) {
    const { h, pq } = this,
      T = TUNE;
    if (this.loose > 0) this.loose -= dt;
    for (let n = 0; n < 2; n++) {
      const k = this.loose > 0 ? k0 * (n ? 0.12 : 0.5) : k0,
        j = n ? S.J.chest : 0,
        K = n ? T.chestK : T.hipK,
        D = n ? T.chestD : T.hipD,
        a = n * 4,
        b = j * 4,
        g = p.wq;
      rotvec(TV, g[b], g[b + 1], g[b + 2], g[b + 3], pq[a], pq[a + 1], pq[a + 2], pq[a + 3]);
      for (let i = 0; i < 4; i++) pq[a + i] = g[b + i];
      let x = TV[0],
        y = TV[1],
        z = TV[2],
        l = Math.hypot(x, y, z);
      let f = l > 0.5 ? 0 : D / K / dt;
      if (l * f > 0.4) f = 0.4 / l;
      l *= f;
      if (l > 1e-5) {
        qaxis(TQ, 0, x, y, z, l);
        qmul(TQ, 4, TQ, 0, g, b);
      } else for (let i = 0; i < 4; i++) TQ[4 + i] = g[b + i];
      h.turn(n, TQ[4], TQ[5], TQ[6], TQ[7], K * Math.max(0.05, k), D * Math.max(0.05, k), (n ? T.chestT : T.hipT) * k);
    }
  }
  /** a foot toward its goal; F = force limit */
  guide(s, p, F, vx = 0, vy = 0, vz = 0) {
    const j = S.J['foot' + s] * 3,
      w = 2 * Math.PI * TUNE.footHz,
      m = 7,
      K = m * w * w,
      C = 1.8 * m * w,
      L = C / K;
    this.h.pull(s === 'L' ? 2 : 3, p.wp[j] + vx * L, p.wp[j + 1] + vy * L, p.wp[j + 2] + vz * L, K, C, F, F);
  }

  // ───────────────────────── UP: follow the animation ─────────────────────────
  s_up(dt) {
    const { c, h, balance: b } = this,
      K = this.knee;
    let p = c.target;
    this.track(p, dt);
    const fl = this.clutch || this.blend > 0 || this.busyOut(dt) || this.slewing || (!this.player && !c.hold?.rl);
    this.over = fl;
    if (fl) {
      p = this.goal.copy(p);
      this.overlay(p, dt);
    }
    this.slewArms(p, dt, fl);
    const anim = c.anim,
      flying = b.gl + b.gr === 0 && Math.min(this.air.L, this.air.R) < 0.45,
      gone = this.legsGone();
    const sup = K ? 1 : gone ? b.support : Math.max(b.support, flying ? 0.9 : 0.85); // one good leg is enough to stay up; he does not have to prove it every step
    this.carry(p, sup);
    this.upright(p, Math.min(1, sup * 1.5), dt);
    for (const s of SIDES) {
      const F = this.foot[s],
        j = S.J['foot' + s] * 3;
      const x = p.wp[j],
        y = p.wp[j + 1],
        z = p.wp[j + 2];
      let vx = (x - F.px) / dt,
        vy = (y - F.py) / dt,
        vz = (z - F.pz) / dt;
      if (Math.hypot(vx, vy, vz) > 14) vx = vy = vz = 0;
      F.px = x;
      F.py = y;
      F.pz = z;
      this.guide(s, p, (y < (anim?.loco?.feet[s].y0 ?? this.gy) + ANKLE + 0.03 ? TUNE.plantF : TUNE.footF) * (K ? 0.8 : Math.max(0.45, this.leg[s])), vx, vy, vz);
    }
    const ct = anim?.contact;
    for (const s of SIDES) h.grip(s, K ? (s === K.bad ? 0.25 : 1.4) : ct && ct[s] < 0.5 ? 0.12 : 1.4); // a swinging foot may brush the floor, a standing one grips
    h.goals(p);
    // the animation gives in when the body is held back
    const ex = h.o[0] - p.wp[0],
      ez = h.o[2] - p.wp[2],
      e = Math.hypot(ex, ez);
    if (K) {
      this.offT = e > 0.3 || h.o[1] - p.wp[1] > 0.25 ? this.offT + dt : 0;
      if (this.offT > 0.25) this.fall();
      return;
    }
    if (e > TUNE.rootSlack) {
      const k = ((e - TUNE.rootSlack) / e) * TUNE.rootRate;
      this.move(ex * k, ez * k);
    }
    // unexpected momentum → where would I have to step to stop?
    const w = Math.sqrt(Math.max(0.3, h.com[1] - this.gy) / GR),
      g = this.gv,
      q = (this.gs ||= [g[0], g[2]]);
    q[0] = damp(q[0], g[0], 5, dt);
    q[1] = damp(q[1], g[2], 5, dt); // any speed between the recent and the current goal is expected
    const sx = g[0] - q[0],
      sz = g[2] - q[1],
      k = clamp(((h.vel[0] - q[0]) * sx + (h.vel[2] - q[1]) * sz) / (sx * sx + sz * sz || 1), 0, 1),
      ux = ex + (h.vel[0] - q[0] - sx * k) * w,
      uz = ez + (h.vel[2] - q[1] - sz * k) * w;
    this.off = Math.hypot(ux, uz);
    // only a real shove (or being carried off by something) costs him his balance – never his own turning, stopping or crouching
    if (this.trip > 0) this.trip -= dt;
    if (this.grace > 0) this.grace -= dt;
    const big = this.player ? 0.85 : 0.55,
      // a shoulder along a door frame or a wall, or a teammate squeezing past, is no shove: people brush past those and walk on
      brush = !(this.trip > 0) && G.time - this.lastHit > 1 && this.brushing();
    this.offT = !brush && this.off > big && Math.hypot(h.vel[0], h.vel[2]) > 0.8 ? this.offT + dt : 0;
    this.lowT = h.o[1] < p.wp[1] - 0.3 || b.tilt > 1.3 ? this.lowT + dt : 0;
    if ((gone && sup < 0.42 && !flying) || this.lowT > 0.12) {
      this.fall();
      return;
    }
    if ((this.trip > 0 && this.off > TUNE.stumbleAt * (this.player ? 1.6 : 1)) || (this.offT > 0.1 && !(this.grace > 0))) this.stumble();
  }

  // ───────────────────────── REACTIONS: shaped into c.target before the gun and the muscles see it ─────────────────────────
  /** Character.pre calls this between the animation and the hold. One bullet = one committed reaction with a beginning and an end. */
  shape(dt) {
    const c = this.c;
    if (this.st !== 'up' || c.state === 'dead') {
      this.dips.length = 0;
      return;
    }
    const p = c.target;
    this.gimbal(p, dt);
    if (this.knee) this.kneelPose(p, dt);
    else if (this.dips.length) this.dipPose(p, dt);
    this.bends(p, dt);
    c.legs?.(dt);
  }
  /** a man with a gun up lets his legs do the walking: hips and knees soak up the gait, chest, head and weapon travel on a smooth line.
   *  Everything is filtered relative to the root, so turning and accelerating stay immediate. Full strength when aiming, a little when just carrying. */
  gimbal(p, dt) {
    const c = this.c,
      I = c.intent,
      J = S.J,
      r = c.root,
      g = (this.gim ||= { w: 0, low: 0, on: false, co: new Float32Array(3), q: new Float32Array(20), f: new Float32Array(20) });
    if (this.knee) {
      g.on = false;
      g.w = 0;
      return;
    }
    const sp = Math.hypot(r.vx, r.vz),
      run = I.sprint && !I.aiming && sp > 2.4,
      want = !c.hold?.gun ? 0.15 : run ? 0.1 : I.aiming ? 1 : I.ready || I.fire ? 0.9 : 0.5;
    g.w = damp(g.w, want, 7, dt);
    const w = g.w,
      sy = Math.sin(r.yaw),
      cy = Math.cos(r.yaw),
      wp = p.wp,
      wq = p.wq,
      ch = J.chest * 3;
    qaxis(TQ, 0, 0, 1, 0, -r.yaw);
    qaxis(TQ, 4, 0, 1, 0, r.yaw);
    const dx = wp[ch] - r.x,
      dz = wp[ch + 2] - r.z,
      cx = dx * cy - dz * sy,
      cz = dx * sy + dz * cy,
      cyy = wp[ch + 1] - r.y,
      k = Math.min(1, dt * (sp > 0.3 ? 2.2 : 0.9)),
      kq = Math.min(1, dt * 2.6),
      js = GJ(J),
      fresh = !g.on;
    g.on = true;
    if (fresh) {
      g.co[0] = cx;
      g.co[1] = cyy;
      g.co[2] = cz;
    } else {
      g.co[0] += (cx - g.co[0]) * k;
      g.co[1] += (cyy - g.co[1]) * Math.min(1, dt * 3);
      g.co[2] += (cz - g.co[2]) * k;
    }
    for (let i = 0; i < 5; i++) {
      qmul(TQ, 8, TQ, 0, wq, js[i] * 4);
      if (fresh) for (let a = 0; a < 4; a++) g.q[i * 4 + a] = TQ[8 + a];
      else qnlerp(g.q, i * 4, g.q, i * 4, TQ, 8, kq);
    }
    const F = g.f;
    for (let n = 0; n < 2; n++) {
      const j = n ? J.footR : J.footL,
        kn = n ? J.shinR : J.shinL,
        o = n * 10;
      for (let a = 0; a < 3; a++) {
        F[o + a] = wp[j * 3 + a];
        F[o + 7 + a] = wp[kn * 3 + a];
      }
      for (let a = 0; a < 4; a++) F[o + 3 + a] = wq[j * 4 + a];
    }
    for (let i = 0; i < 5; i++) {
      const j = js[i],
        b = w * GK[i];
      qmul(TQ, 8, TQ, 4, g.q, i * 4);
      qnlerp(TQ, 12, wq, j * 4, TQ, 8, b);
      p.setWorldQ(j, TQ[12], TQ[13], TQ[14], TQ[15]);
      p.sub(j);
    }
    // slide the whole trunk so that the chest stays on its line; the legs reach for the same footprints as before
    const e = w * 0.9,
      tx = r.x + g.co[0] * cy + g.co[2] * sy,
      tz = r.z - g.co[0] * sy + g.co[2] * cy,
      ty = r.y + g.co[1];
    let mx = (tx - wp[ch]) * e,
      my = (ty - wp[ch + 1]) * e,
      mz = (tz - wp[ch + 2]) * e;
    const l = Math.hypot(mx, mz);
    if (l > 0.09) {
      mx *= 0.09 / l;
      mz *= 0.09 / l;
    }
    my = clamp(my, -0.06, 0.05) * (1 - (c.stance?.low || 0)); // crouched his height is his eyes' (src/body/crouch.js)
    p.p[0] += mx;
    p.p[1] += my - g.low;
    p.p[2] += mz;
    p.sub(0);
    let need = 0;
    for (let n = 0; n < 2; n++) {
      const s = n ? 'R' : 'L',
        o = n * 10,
        a = J['thigh' + s] * 3,
        L = (S.len[J['thigh' + s]] + S.len[J['shin' + s]]) * 0.985,
        hx = F[o] - wp[a],
        hz = F[o + 2] - wp[a + 2];
      if (F[o + 1] < r.y + ANKLE + 0.05) need = Math.max(need, wp[a + 1] + g.low - F[o + 1] - Math.sqrt(Math.max(0.05, L * L - hx * hx - hz * hz)));
    }
    g.low = damp(g.low, clamp(need, 0, 0.07), need > g.low ? 14 : 2.5, dt);
    for (let n = 0; n < 2; n++) {
      const s = n ? 'R' : 'L',
        o = n * 10,
        a = J['thigh' + s] * 3;
      for (let i = 0; i < 4; i++) q4[i] = F[o + 3 + i];
      const mxk = (wp[a] + F[o]) / 2,
        myk = (wp[a + 1] + F[o + 1]) / 2,
        mzk = (wp[a + 2] + F[o + 2]) / 2;
      legTo(p, s, F[o], F[o + 1], F[o + 2], (F[o + 7] - mxk) * 5 + sy * 0.3, (F[o + 8] - myk) * 5, (F[o + 9] - mzk) * 5 + cy * 0.3, q4);
    }
    p.sub(0);
  }
  /** the knee gives way for a moment while he keeps walking: pelvis drops toward that side, trunk pitches, feet stay where the gait puts them */
  dipPose(p, dt) {
    const J = S.J,
      yaw = this.c.root.yaw,
      fx = Math.sin(yaw),
      fz = Math.cos(yaw),
      lx = fz,
      lz = -fx;
    let y = 0,
      side = 0,
      pitch = 0;
    for (let i = this.dips.length - 1; i >= 0; i--) {
      const d = this.dips[i];
      d.t += dt;
      const e = smooth(0, d.in, d.t) * (1 - smooth(d.in + 0.06, d.dur, d.t));
      if (d.t >= d.dur) {
        this.dips.splice(i, 1);
        continue;
      }
      y += d.a * e;
      side += (d.s ? SGN[d.s] : 0) * e * d.a;
      pitch += d.pitch * smooth(0, d.in * 1.5, d.t) * (1 - smooth(d.in * 1.5 + 0.1, d.dur * 1.15, d.t));
    }
    y = Math.min(y, 0.17);
    const F = (this.fk6 ||= new Float32Array(14));
    for (let n = 0; n < 2; n++) {
      const j = J[n ? 'footR' : 'footL'];
      for (let a = 0; a < 3; a++) F[n * 7 + a] = p.wp[j * 3 + a];
      for (let a = 0; a < 4; a++) F[n * 7 + 3 + a] = p.wq[j * 4 + a];
    }
    p.p[0] += lx * side * 0.35;
    p.p[1] -= y;
    p.p[2] += lz * side * 0.35;
    p.sub(0);
    bend(p, 0, fx, 0, fz, -side * 0.9);
    bend(p, 0, lx, 0, lz, pitch * 0.4);
    bend(p, J.spine1, lx, 0, lz, pitch * 0.4);
    bend(p, J.chest, lx, 0, lz, pitch * 0.3);
    bend(p, J.spine1, fx, 0, fz, side * 0.7);
    bend(p, J.neck, lx, 0, lz, -pitch * 0.3);
    for (let n = 0; n < 2; n++) {
      const o = n * 7,
        g = n ? -1 : 1;
      for (let a = 0; a < 4; a++) q4[a] = F[o + 3 + a];
      legTo(p, n ? 'R' : 'L', F[o], F[o + 1], F[o + 2], fx + lx * g * 0.12, 0, fz + lz * g * 0.12, q4);
    }
    p.sub(0);
  }
  buckle(s, k = 1, o = {}) {
    if (this.dips.length > 2) this.dips.shift();
    this.dips.push({ t: 0, s, a: TUNE.dip * k, in: o.in || 0.13, dur: o.dur || rr(0.75, 1), pitch: (o.pitch ?? 0.3) * k });
  }
  /** goes down on the hurt knee, holds, pushes himself up again */
  kneelDown(bad, o = {}) {
    const { c, h } = this,
      good = OTHER[bad],
      yaw = c.root.yaw,
      fx = Math.sin(yaw),
      fz = Math.cos(yaw),
      lx = fz,
      lz = -fx,
      g = SGN[good],
      i = BI['foot' + good] * 3,
      r = BI['foot' + bad] * 3;
    this.dips.length = 0;
    let mx = h.vel[0] * 0.3,
      mz = h.vel[2] * 0.3;
    const m = Math.hypot(mx, mz);
    if (m > 0.5) {
      mx *= 0.5 / m;
      mz *= 0.5 / m;
    }
    let px = h.o[0] + mx,
      pz = h.o[2] + mz;
    const gx = h.o[i],
      gz = h.o[i + 2],
      a = (gx - px) * fx + (gz - pz) * fz,
      b = ((gx - px) * lx + (gz - pz) * lz) * g;
    const K = (this.knee = {
      t: 0,
      bad,
      good,
      yaw,
      hold: o.hold || rr(...TUNE.kneelHold),
      up: rr(1.15, 1.4),
      drop: 0.43,
      x0: h.o[0],
      y0: h.o[1],
      z0: h.o[2],
      from: (this.kfrom ||= new Pose()).copy(c.pose),
      gx0: gx,
      gy0: h.o[i + 1],
      gz0: gz,
      rx0: h.o[r],
      ry0: h.o[r + 1],
      rz0: h.o[r + 2],
      bow: o.bow ?? rr(0.16, 0.28),
      rose: 0,
    });
    K.step = !(h.o[i + 1] - this.gy < 0.13 && a > 0.04 && a < 0.6 && b > -0.02 && b < 0.3);
    if (K.step) {
      K.gx = px + fx * 0.33 + lx * g * 0.12;
      K.gz = pz + fz * 0.33 + lz * g * 0.12;
    } else {
      const A = clamp(a, 0.24, 0.42),
        B = clamp(b, 0.08, 0.2);
      K.gx = gx;
      K.gz = gz;
      px = gx - fx * A - lx * g * B;
      pz = gz - fz * A - lz * g * B;
    }
    K.px = px;
    K.pz = pz;
    K.rx = px - lx * g * 0.115 - fx * 0.44;
    K.rz = pz - lz * g * 0.115 - fz * 0.44;
    this.set('up', 'kneel');
    this.blend = 0;
  }
  kneelPose(p, dt) {
    const K = this.knee,
      c = this.c,
      J = S.J,
      r = c.root,
      fx = Math.sin(K.yaw),
      fz = Math.cos(K.yaw),
      lx = fz,
      lz = -fx,
      fg = J['foot' + K.good] * 3,
      fb = J['foot' + K.bad] * 3;
    K.t += dt;
    r.yaw = K.yaw;
    c.intent.yaw = K.yaw;
    r.vx = r.vz = 0;
    // the standing pose he will come back to: same root, with the good foot exactly where it is planted
    const dx = K.gx - p.wp[fg],
      dz = K.gz - p.wp[fg + 2];
    r.x += dx;
    r.z += dz;
    p.p[0] += dx;
    p.p[2] += dz;
    p.sub(0);
    const sx = p.wp[0],
      sy = p.wp[1],
      sz = p.wp[2],
      bx = p.wp[fb],
      by = p.wp[fb + 1],
      bz = p.wp[fb + 2],
      Y = K.yaw;
    const u = clamp(K.t / K.drop, 0, 1),
      after = K.t - K.drop,
      q = clamp((after - K.hold) / K.up, 0, 1),
      out = 1 - (1 - u) * (1 - u);
    const H = u * (1 - smooth(0, 0.3, q)),
      T = K.t,
      sway = H * (0.035 * Math.sin(T * 1.3 + c.id) + 0.02 * Math.sin(T * 2.9));
    const Y0 = this.gy,
      yk = Y0 + 0.068 + S.len[J.thighL] + 0.046;
    let x = K.x0 + (K.px - K.x0) * out,
      z = K.z0 + (K.pz - K.z0) * out,
      y = K.y0 + (yk - K.y0) * Math.pow(u, 1.75);
    x += lx * sway * 0.35;
    z += lz * sway * 0.35;
    if (after > 0) y -= 0.022 * Math.exp(-8 * after) * Math.sin(13 * after);
    // trunk: thrown forward when the knee lands, then he collects himself; leans over the front foot to stand up
    let pitch = 0.12 * u + K.bow * smooth(0.5, 1, u) + (after > 0 ? 0.26 * Math.exp(-3.2 * after) * smooth(0, 0.12, after) : 0);
    const roll = -SGN[K.bad] * 0.07 * u * (1 - q) + sway * 0.8;
    pitch +=
      H * (0.045 * Math.sin(T * 3.4) + 0.1 * Math.max(0, Math.sin(T * 0.9 + c.id)) ** 3); /* breathing through it, now and then doubling over */
    if (q > 0) {
      const a = smooth(0, 0.72, q),
        b = smooth(0.14, 1, q);
      x += (sx - x) * a + fx * 0.05 * Math.sin(Math.PI * q);
      z += (sz - z) * a + fz * 0.05 * Math.sin(Math.PI * q);
      y += (sy - y) * b;
      pitch = pitch * (1 - b) + 0.3 * Math.sin(Math.PI * smooth(0, 0.95, q));
    }
    const w0 = 1 - smooth(0, 0.22, K.t);
    if (w0 > 0) p.blend(K.from, w0);
    p.p[0] = x;
    p.p[1] = y;
    p.p[2] = z;
    p.sub(0);
    bend(p, 0, lx, 0, lz, pitch * 0.4);
    bend(p, 0, fx, 0, fz, roll);
    bend(p, J.spine, lx, 0, lz, pitch * 0.22);
    bend(p, J.spine1, lx, 0, lz, pitch * 0.28);
    bend(p, J.chest, lx, 0, lz, pitch * 0.2);
    bend(p, J.spine1, fx, 0, fz, -roll * 0.8);
    bend(p, J.chest, 0, 1, 0, -SGN[K.bad] * 0.12 * H);
    bend(p, J.neck, lx, 0, lz, -pitch * 0.35);
    // front foot stays (or completes one step), rear foot is dragged back as the knee goes down and comes up beside the other one at the end
    const st = K.step ? smooth(0, 0.72, u) : 1,
      gx = K.gx0 + (K.gx - K.gx0) * st,
      gz = K.gz0 + (K.gz - K.gz0) * st,
      gy = Y0 + ANKLE + (K.gy0 - Y0 - ANKLE) * (1 - st) + (K.step ? 0.05 * Math.sin(Math.PI * st) : 0);
    footQ(q4, Y + SGN[K.good] * 0.1, 0);
    legTo(p, K.good, gx, gy, gz, fx + lx * SGN[K.good] * 0.16, 0, fz + lz * SGN[K.good] * 0.16, q4);
    const d = smooth(0.12, 1, u),
      e = smooth(0.42, 0.95, q);
    let ax = K.rx0 + (K.rx - K.rx0) * d,
      az = K.rz0 + (K.rz - K.rz0) * d,
      ay = K.ry0 + (Y0 + 0.155 - K.ry0) * d;
    ax += (bx - ax) * e;
    az += (bz - az) * e;
    ay += (by - ay) * e + 0.07 * Math.sin(Math.PI * e);
    footQ(q4, Y, 2.35 * d * (1 - smooth(0.2, 0.8, e)) * (1 - 0.45 * smooth(0.1, 0.5, q)));
    const down = -0.7 * d * (1 - e);
    legTo(p, K.bad, ax, ay, az, fx - lx * SGN[K.good] * 0.06, down, fz - lz * SGN[K.good] * 0.06, q4);
    p.sub(0);
    if (q >= 1) {
      this.knee = null;
      this.grace = 0.8;
      this.set('up', 'up');
    }
  }
  move(x, z) {
    const r = this.c.root;
    r.x += x;
    r.z += z;
    this.shift[0] += x;
    this.shift[1] += z;
    for (const s of SIDES) {
      this.foot[s].px += x;
      this.foot[s].pz += z;
    }
  }
  busyOut(dt) {
    const b = this.handsBusy;
    let any = false;
    for (const s of SIDES)
      if (b[s] > 0 && !(this.clutch && this.clutch.hand === s)) {
        b[s] = Math.max(0, b[s] - dt * 3.5);
        any = true;
      }
    return any && this.armMix;
  }

  /** additive reflexes on top of whatever the goal is */
  overlay(p, dt) {
    const J = S.J;
    if (this.blend > 0) {
      this.blend = Math.max(0, this.blend - dt / 0.35);
      const k = smooth(0, 1, this.blend);
      if (k > 0) {
        this.from.p[0] = p.p[0];
        this.from.p[1] += (p.p[1] - this.from.p[1]) * (1 - k);
        this.from.p[2] = p.p[2];
        p.blend(this.from, k);
        p.fk();
      }
    }
    this.clutchArm(p, dt);
  }
  /** flinch and the hunch of a hurt man */
  bends(p, dt) {
    const J = S.J;
    for (let i = this.flinch.length - 1; i >= 0; i--) {
      const f = this.flinch[i];
      f.t += dt;
      const e = f.t < 0.1 ? smooth(0, 0.1, f.t) : Math.exp(-(f.t - 0.1) / f.d);
      if (e < 0.03) {
        this.flinch.splice(i, 1);
        continue;
      }
      const a = (Math.min(0.42, f.a) * e) / Math.sqrt(this.flinch.length);
      bend(p, J.spine1, f.x, 0, f.z, a * 0.5);
      bend(p, J.chest, f.x, f.tw, f.z, a * 0.55);
      bend(p, J.neck, f.hx, f.hy, f.hz, -a * 0.35);
      bend(p, J.head, f.hx, f.hy, f.hz, a * 0.6);
    }
    const hu = this.hunch * (this.c.intent.aiming ? 0.4 : 1);
    if (hu > 0.02) {
      const y = this.c.root.yaw,
        lx = Math.cos(y),
        lz = -Math.sin(y);
      bend(p, J.spine, lx, 0, lz, hu * 0.3);
      bend(p, J.spine1, lx, 0, lz, hu * 0.4);
      bend(p, J.chest, lx, 0, lz, hu * 0.3);
      bend(p, J.neck, lx, 0, lz, -hu * 0.5);
    } // hurt: folded over the wound
  }
  /** an arm has mass: however suddenly a reflex changes its mind, the goal of each joint turns with a human speed and acceleration */
  slewArms(p, dt, on) {
    const A = (this.slew ||= { q: new Float32Array(24), w: new Float32Array(6) });
    let busy = false;
    for (let n = 0; n < 2; n++)
      for (let i = 0; i < 3; i++) {
        const j = ARMJ[SIDES[n]][i + 1] * 4,
          k = (n * 3 + i) * 4,
          m = n * 3 + i,
          q = p.q;
        if (!on) {
          for (let a = 0; a < 4; a++) A.q[k + a] = q[j + a];
          A.w[m] = 0;
          continue;
        }
        if (this.h.m[ARMB[SIDES[n]][i + 1]] < 0.3) {
          const P = this.c.pose.q;
          for (let a = 0; a < 4; a++) q[j + a] = A.q[k + a] = P[j + a];
          A.w[m] = 0;
          busy = true;
          continue;
        } /* limp: the muscle takes over from wherever the arm has swung to */
        const d = Math.abs(A.q[k] * q[j] + A.q[k + 1] * q[j + 1] + A.q[k + 2] * q[j + 2] + A.q[k + 3] * q[j + 3]),
          an = 2 * Math.acos(Math.min(1, d));
        const W = i === 0 ? 3.4 : i === 1 ? 4.8 : 7,
          acc = i === 0 ? 24 : 40;
        A.w[m] = Math.min(W, A.w[m] + acc * dt, Math.sqrt(2 * acc * 0.7 * an) + 0.3);
        const st = A.w[m] * dt;
        if (an > st) {
          qnlerp(A.q, k, A.q, k, q, j, st / an);
          if (an > 0.06) busy = true;
        } else for (let a = 0; a < 4; a++) A.q[k + a] = q[j + a];
        for (let a = 0; a < 4; a++) q[j + a] = A.q[k + a];
      }
    this.slewing = busy;
    for (let n = 0; n < 2; n++)
      for (const b of ARMB[SIDES[n]]) {
        const soft = busy && this.handsBusy[SIDES[n]] + (this.c.hold?.gun ? 0 : 1) > 0.05;
        this.soft[b] = damp(this.soft[b], soft ? 1 : 0, soft ? 20 : 4, dt);
        this.h.damp[b] = 1 + 1.6 * this.soft[b];
        this.h.m[b] *= 1 - 0.4 * this.soft[b];
      }
    /* a reflex is a loose, heavy arm – not a servo */ if (on) p.fk();
  }
  /** free hand goes to the wound */
  clutchArm(p, dt) {
    const k = this.clutch;
    if (!k) return;
    k.t += dt;
    if (this.st === 'stumble' && this.sev > 0.75 && k.t < k.dur - 0.3 && !this.dying) k.dur = k.t + 0.3;
    const s = k.hand,
      { h, c } = this;
    if (k.t > k.dur || this.leg === 0 || this.vitals.arm[s] < 0.35) {
      this.clutch = null;
      return;
    }
    const w = smooth(0, 0.22, k.t - 0.12) * smooth(0, 0.4, k.dur - k.t);
    this.handsBusy[s] = Math.max(this.handsBusy[s], w);
    if (w <= 0) return;
    const i = k.bi,
      o = i * 3,
      g = SGN[s],
      W = this.work.copy(c.pose),
      a = S.J['arm' + s] * 3,
      limb = /arm|hand|thigh|shin|foot/.test(BNAME[i]);
    qrot(TV, 3, h.q, BI.chest * 4, 0, 0, 1);
    let fx = TV[3],
      fz = TV[5];
    const fl = Math.hypot(fx, fz) || 1;
    fx /= fl;
    fz /= fl;
    const lx = fz * g,
      lz = -fx * g; // l: toward the clutching arm's own side
    qrot(TV, 0, h.q, i * 4, k.p[0], k.p[1], k.p[2]);
    let x = h.o[o] + TV[0],
      y = h.o[o + 1] + TV[1],
      z = h.o[o + 2] + TV[2],
      nx,
      ny,
      nz,
      ux,
      uy,
      uz,
      r;
    if (limb) {
      // wrap the limb: P on the bone axis beside the wound, palm on the side that faces him
      const j = h.org[i] * 3,
        e = S.children[h.org[i]][0] * 3,
        wp = W.wp;
      let bx = wp[e] - wp[j],
        by = wp[e + 1] - wp[j + 1],
        bz = wp[e + 2] - wp[j + 2];
      const bl = Math.hypot(bx, by, bz) || 1;
      bx /= bl;
      by /= bl;
      bz /= bl;
      const t = clamp((x - wp[j]) * bx + (y - wp[j + 1]) * by + (z - wp[j + 2]) * bz, bl * 0.2, bl * 0.85);
      x = wp[j] + bx * t;
      y = wp[j + 1] + by * t;
      z = wp[j + 2] + bz * t;
      let qx = wp[a] - x,
        qy = wp[a + 1] - y,
        qz = wp[a + 2] - z;
      const ql = Math.hypot(qx, qy, qz) || 1;
      nx = (qx / ql) * 0.6 + fx;
      ny = (qy / ql) * 0.6;
      nz = (qz / ql) * 0.6 + fz;
      const d = nx * bx + ny * by + nz * bz;
      nx -= d * bx;
      ny -= d * by;
      nz -= d * bz;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl;
      ny /= nl;
      nz /= nl;
      ux = by * nz - bz * ny;
      uy = bz * nx - bx * nz;
      uz = bx * ny - by * nx;
      if (ux * qx + uy * qy + uz * qz > 0) {
        ux = -ux;
        uy = -uy;
        uz = -uz;
      }
      r = /thigh/.test(BNAME[i]) ? 0.085 : 0.055;
    } else {
      nx = fx;
      ny = 0;
      nz = fz;
      ux = -lx * 0.9;
      uy = 0.15;
      uz = -lz * 0.9;
      const cx = h.o[o],
        cz = h.o[o + 2],
        d = (x - cx) * fx + (z - cz) * fz;
      const q = Math.max(0, 0.15 - d);
      x += fx * q;
      z += fz * q;
      r = 0.02;
    } // belly / chest: flat on the vest
    const hb = BI['hand' + s] * 3,
      ch = BI.chest * 3,
      front = (h.x[hb] - h.x[ch]) * fx + (h.x[hb + 2] - h.x[ch + 2]) * fz;
    k.go = (k.go || 0) + (front > 0.16 || k.go > 0.3 ? dt : 0);
    const low = limb && /thigh|shin|foot/.test(BNAME[i]),
      away = low ? 0 : 0.3 * (1 - smooth(0, 0.3, k.go)),
      /* first bring the hand round the front of the body, then onto the wound */ m = r + 0.025;
    x += nx * m + fx * away - ux * 0.1;
    y += ny * m - uy * 0.1;
    z += nz * m + fz * away - uz * 0.1;
    handQ(q4, s, ux, uy, uz, -nx, -ny, -nz);
    const e = low ? 0.7 : 0.2,
      ef = limb && !low ? 1 : 0.4;
    armTo(W, s, x, y, z, lx * e + fx * ef, low ? -1 : limb ? -0.6 : -1.2, lz * e + fz * ef, 0.97, q4);
    curl(p, s, w * (limb ? 1.4 : 0.45));
    copyLimb(p, this.work, ARMJ[s].slice(1), w);
    p.fk();
  }

  // ───────────────────────── STUMBLE: capture-point stepping ─────────────────────────
  /** on his feet his arms go past walls, door frames and other standing men instead of hooking on them and wrenching him round;
   *  knocked off his feet, falling or dead, all of him meets everything again (see LAYER in world.js) */
  reach(on) {
    if (this.armsFree === on) return;
    this.armsFree = on;
    this.past = false;
    const W = G.world;
    for (let i = 0; i < NB; i++) W.bi.SetObjectLayer(this.h.R[i].body.GetID(), !on ? LAYER.HUMAN : ARMS.includes(i) ? LAYER.REACH : LAYER.LIVE);
  }
  /** he has walked on and his body hangs behind a door frame: until it has caught up only his feet touch anything */
  slip(on) {
    on = on && !!this.armsFree;
    if (!!this.past === on) return;
    this.past = on;
    const W = G.world;
    if (this.armsFree) for (let i = 0; i < NB; i++) if (!ARMS.includes(i) && !/foot|toe/.test(BNAME[i])) W.bi.SetObjectLayer(this.h.R[i].body.GetID(), on ? LAYER.REACH : LAYER.LIVE);
  }
  /** is his upper body touching the house (anything fixed) or another man on his feet this step? */
  brushing() {
    const R = this.h.R,
      id = G.world.stepId - 1;
    for (let i = 0; i < UPPER.length; i++) {
      const r = R[UPPER[i]],
        o = r.other;
      if (r.touch >= id && o && !o.gun && (o.char ? o.char.state === 'up' : !o.M)) return true;
    }
    return false;
  }
  stumble() {
    if (this.st === 'up') {
      this.steps = 0;
      this.lastSwing = null;
    }
    const { h } = this;
    for (const s of SIDES) {
      this.plantHere(s);
      h.grip(s, 1.4);
    }
    this.sinceStep = 1;
    this.calm = 0;
    this.windT = 0;
    this.armMix = 1;
    this.sev = 0;
    this.settle = 0;
    this.knee = null;
    this.dips.length = 0;
    this.set('stumble');
  }
  plantHere(s) {
    const F = this.foot[s],
      i = BI['foot' + s],
      { h } = this;
    F.x = h.o[i * 3];
    F.z = h.o[i * 3 + 2];
    qrot(TV, 0, h.q, i * 4, 0, 0, 1);
    F.yaw = Math.atan2(TV[0], TV[2]);
    F.g = this.floorY(F.x, F.z, h.o[i * 3 + 1] + 0.2);
    F.t = 1;
    F.swing = this.air[s] > 0.06 ? 0.5 : 0;
    if (F.swing) {
      F.t = 0.4;
      F.dur = 0.24;
      F.fx = F.x;
      F.fz = F.z;
      F.fy = Math.max(this.gy + ANKLE, h.o[i * 3 + 1]);
      F.tx = F.x;
      F.tz = F.z;
      F.lift = 0.04;
      F.fyaw = F.tyaw = F.yaw;
      F.aim = true;
    }
  }
  s_stumble(dt) {
    const { c, h, balance: b, foot } = this,
      T = TUNE,
      r = c.root,
      J = S.J;
    const w = Math.sqrt(GR / Math.max(0.5, h.com[1] - this.gy)),
      Y0 = this.gy,
      yaw = r.yaw,
      fx = Math.sin(yaw),
      fz = Math.cos(yaw),
      lx = fz,
      lz = -fx; // forward, left
    const moving = !this.dying && Math.hypot(c.intent.mx, c.intent.mz) > 0.4;
    const cx = b.capture[0],
      cz = b.capture[2],
      v = Math.hypot(h.vel[0], h.vel[2]);
    this.sinceStep += dt;
    // support: planted feet that can actually carry
    let n = 0,
      sx = 0,
      sz = 0;
    for (const s of SIDES) {
      const F = foot[s];
      if (!F.swing && this.leg[s] > 0.12) {
        const k = this.leg[s];
        sx += (F.x + Math.sin(F.yaw) * 0.045) * k;
        sz += (F.z + Math.cos(F.yaw) * 0.045) * k;
        n += k;
      }
    }
    const has = n > 0;
    if (has) {
      sx /= n;
      sz /= n;
    } else {
      sx = h.com[0];
      sz = h.com[2];
    }
    const two = !foot.L.swing && !foot.R.swing && this.leg.L > 0.12 && this.leg.R > 0.12;
    // nearest point of the support area to the capture point
    this.support(sx, sz, two, cx, cz);
    const dx = cx - SP[0],
      dz = cz - SP[1],
      out = Math.hypot(dx, dz);
    this.outBy = out;
    this.sev = Math.max(this.sev * (1 - dt * 1.5), clamp(out * 2.2 + (1 - Math.min(this.leg.L, this.leg.R)) * 0.25 + v * 0.22 - 0.1, 0, 1));
    // step?
    const sw = foot.L.swing ? 'L' : foot.R.swing ? 'R' : null;
    if (!sw && this.sinceStep > 0.03) {
      let go = null;
      const late = foot.L.late ? 'L' : foot.R.late ? 'R' : null;
      if (out > T.stepMargin) ((this.lean = null), (go = this.pickFoot(cx, cz, sx, sz, lx, lz)));
      else if (late && Math.hypot(cx - foot[OTHER[late]].x, cz - foot[OTHER[late]].z) < 0.2) {
        go = late;
      } else if (v < 0.3 && this.t > 0.25 && !moving) go = this.settleFoot(cx, cz);
      if (go) this.beginStep(go, out > T.stepMargin);
    }
    for (const s of SIDES) {
      const F = foot[s];
      if (!F.swing) continue;
      F.t += dt / F.dur;
      if (F.aim && F.t < 0.75) this.aimStep(s, w, lx, lz, fx, fz);
      if (F.t >= 1 || (F.t > 0.6 && this.recs['foot' + s].ground >= G.world.stepId - 1 && F.t > 0.8)) {
        const i = BI['foot' + s] * 3;
        F.swing = 0;
        F.x = h.o[i];
        F.z = h.o[i + 2];
        F.yaw = F.tyaw;
        F.g = this.floorY(F.x, F.z, h.o[i + 1] + 0.2);
        this.sinceStep = 0;
        this.lastSwing = s;
        if (F.aim) this.steps++;
      }
    }
    // ── goal pose ──
    const p = this.goal.copy(c.target);
    this.track(c.target, dt);
    const e = this.sev,
      vf = h.vel[0] * fx + h.vel[2] * fz,
      vs = h.vel[0] * lx + h.vel[2] * lz;
    const dip = 0.03 + 0.07 * e;
    let hy = p.wp[1] - dip;
    let px = h.o[0] + h.vel[0] * 0.015,
      pz = h.o[2] + h.vel[2] * 0.015;
    if (this.lean && !sw && out < 0.06) {
      const F = foot[this.lean];
      px += clamp(F.x + Math.sin(F.yaw) * 0.045 - cx, -0.3, 0.3) * 0.35;
      pz += clamp(F.z + Math.cos(F.yaw) * 0.045 - cz, -0.3, 0.3) * 0.35;
    }
    for (const s of SIDES) {
      const F = foot[s];
      F.late = 0;
      if (F.swing || this.leg[s] < 0.12) continue;
      const L = (S.len[J['thigh' + s]] + S.len[J['shin' + s]]) * 0.975,
        ddx = F.x - (px + lx * SGN[s] * 0.11),
        ddz = F.z - (pz + lz * SGN[s] * 0.11),
        dd = L * L - ddx * ddx - ddz * ddz;
      hy = Math.min(hy, F.g + Math.sqrt(Math.max(0.16, dd)) + ANKLE + 0.05 + 0.13 * (1 - b['load' + s]));
    }
    hy = Math.max(hy, Y0 + 0.74);
    this.hy = this.t < dt * 1.5 ? h.o[1] : damp(this.hy, hy, 8, dt);
    p.p[0] = px;
    p.p[1] = this.hy;
    p.p[2] = pz;
    p.fk();
    const pitch =
        (vf < 0 ? 0.12 + 0.22 * Math.min(1, -vf) : 0.1 + 0.2 * Math.min(1, vf)) * (0.4 + e) + (this.dying ? 0.55 * smooth(0, 0.7, this.dyingT) : 0),
      roll = -clamp(vs, -1, 1) * 0.22 - (this.leg.L - this.leg.R) * -0.12;
    bend(p, 0, lx, 0, lz, pitch * 0.45);
    bend(p, 0, fx, 0, fz, -roll * 0.5);
    bend(p, J.spine1, lx, 0, lz, pitch * 0.5);
    bend(p, J.chest, lx, 0, lz, pitch * 0.35);
    bend(p, J.chest, fx, 0, fz, roll * -0.6);
    bend(p, J.neck, lx, 0, lz, this.dying ? 0.1 : -pitch * 0.75);
    this.bends(p, dt);
    for (const s of SIDES) {
      const F = foot[s];
      let x = F.x,
        z = F.z,
        y = F.g + ANKLE - 0.012,
        ya = F.yaw,
        pt = 0;
      if (F.swing) {
        const t = clamp(F.t, 0, 1),
          k = t * t * (3 - 2 * t);
        x = F.fx + (F.tx - F.fx) * k;
        z = F.fz + (F.tz - F.fz) * k;
        y = F.fy + (F.g + ANKLE - F.fy) * t + Math.sin(Math.PI * Math.min(1, t * 1.02)) * F.lift;
        ya = F.fyaw + wrap(F.tyaw - F.fyaw) * k;
        pt = Math.sin(Math.PI * t) * 0.35 * (vf >= 0 ? 1 : 0.3);
      } else {
        const a = J['thigh' + s] * 3,
          L = (S.len[J['thigh' + s]] + S.len[J['shin' + s]]) * 0.965,
          ddx = x - p.wp[a],
          ddz = z - p.wp[a + 2],
          need = p.wp[a + 1] - Math.sqrt(Math.max(0.05, L * L - ddx * ddx - ddz * ddz));
        if (need > y && (x - p.wp[a]) * Math.sin(ya) + (z - p.wp[a + 2]) * Math.cos(ya) > 0.1) {
          const k = Math.min(0.12, need - y);
          pt = -Math.min(0.35, k * 4);
          y += k * 0.25;
          F.late = 1;
        } else if (need > y) {
          const up = Math.min(0.15, need - y);
          pt = Math.asin(up / 0.17) * 0.9;
          y += up;
          const k = 0.165 * (1 - Math.cos(pt));
          x += Math.sin(ya) * k;
          z += Math.cos(ya) * k;
        }
      } // out of reach: the heel comes up over the toes
      qaxis(TQ, 0, 0, 1, 0, ya);
      qaxis(TQ, 4, 1, 0, 0, pt);
      qmul(TQ, 8, TQ, 0, TQ, 4);
      q4[0] = TQ[8];
      q4[1] = TQ[9];
      q4[2] = TQ[10];
      q4[3] = TQ[11];
      legTo(p, s, x, y, z, Math.sin(ya) + lx * SGN[s] * 0.15, 0, Math.cos(ya) + lz * SGN[s] * 0.15, q4);
      F.gx = x;
      F.gy = y;
      F.gz = z;
    }
    this.windmill(p, dt, e, vf, vs, lx, lz, fx, fz);
    this.clutchArm(p, dt);
    p.fk();
    // ── forces: inverted pendulum pushed around by the centre of pressure ──
    const k = this.lean ? 1.2 : 0.9;
    let gx = sx,
      gz = sz;
    const go = moving && this.t > 0.26;
    if (go) {
      gx += (this.gv[0] / w) * 0.75;
      gz += (this.gv[2] / w) * 0.75;
    }
    /* walking on: keep the momentum he wants */ if (this.lean && (!sw || !foot[sw].aim)) {
      const F = foot[this.lean];
      gx = F.x + Math.sin(F.yaw) * 0.045;
      gz = F.z + Math.cos(F.yaw) * 0.045;
    }
    let tx = cx + (cx - gx) * k,
      tz = cz + (cz - gz) * k;
    this.support(sx, sz, two, tx, tz);
    const cap = Math.min(1, b.support * 1.6);
    const hc = Math.max(0.5, h.com[1] - Y0);
    let ax = (GR / hc) * (h.com[0] - SP[0]),
      az = (GR / hc) * (h.com[2] - SP[1]);
    if (!has) ax = az = 0;
    const al = Math.hypot(ax, az),
      lim = 7.5;
    if (al > lim) {
      ax *= lim / al;
      az *= lim / al;
    }
    ax *= cap;
    az *= cap;
    h.lift(ax, GR * 0.92 * cap, az);
    h.pull(0, h.o[0], this.hy, h.o[2], MASS * 330, MASS * 30, 0, MASS * 13 * cap, MASS * 8 * cap);
    this.upright(p, cap * 0.8, dt);
    for (const s of SIDES) {
      const F = foot[s];
      if (F.swing) this.guide(s, p, 380 * Math.max(0.35, this.leg[s]), (F.tx - F.fx) / F.dur, 0, (F.tz - F.fz) / F.dur);
      else this.guide(s, p, 600 * this.leg[s]);
    }
    h.goals(p);
    this.move(h.o[0] - c.target.wp[0], h.o[2] - c.target.wp[2]);
    // ── outcome: a stumble is over within a second and a half, one way or the other ──
    if (this.t > (this.player && !this.pinned ? 0.55 : 1.5)) {
      if (b.tilt < 0.7 && b.hipTilt < 0.6 && h.o[1] > Y0 + 0.74 && out < 0.3) this.recovered();
      else this.fall();
      return;
    }
    if (cap < 0.4) this.weak = (this.weak || 0) + dt;
    else this.weak = 0;
    if (
      this.weak > 0.16 ||
      b.tilt > 1.4 ||
      b.hipTilt > 1.0 ||
      h.o[1] < Y0 + 0.58 ||
      out > (sw ? 1.5 : 1.1) + v * 0.3 ||
      (out > 0.5 && !foot.L.swing && !foot.R.swing && this.sinceStep > 0.12) ||
      this.steps > T.maxSteps + (this.player ? 3 : 0)
    ) {
      this.fall();
      return;
    }
    this.calm = out < 0.03 && v < 0.3 && !foot.L.swing && !foot.R.swing ? this.calm + dt : 0;
    const wantsMove =
      go &&
      Math.min(this.leg.L, this.leg.R) > 0.4 &&
      b.support > 0.5 &&
      b.hipTilt < 0.4 &&
      (Math.hypot(h.vel[0] - this.gv[0], h.vel[2] - this.gv[2]) < (this.player ? 0.9 : 0.6) ||
        (out < 0.1 && this.sinceStep > 0.06 && !foot.L.swing && !foot.R.swing));
    if ((this.calm > 0.12 && !this.settleFoot(cx, cz, true)) || wantsMove || this.calm > 1.6) this.recovered();
  }
  recovered() {
    this.from.copy(this.goal);
    this.blend = 1;
    this.grace = 1.6;
    this.trip = 0;
    this.gs = [this.h.vel[0], this.h.vel[2]];
    this.set('up');
  }
  /** clamp x,z into the support area → SP */
  support(sx, sz, two, x, z) {
    const F = this.foot;
    if (two) {
      const l = F.L,
        r = F.R,
        ax = l.x + Math.sin(l.yaw) * 0.045,
        az = l.z + Math.cos(l.yaw) * 0.045,
        bx = r.x + Math.sin(r.yaw) * 0.045 - ax,
        bz = r.z + Math.cos(r.yaw) * 0.045 - az,
        k = clamp(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1), 0, 1);
      sx = ax + bx * k;
      sz = az + bz * k;
    }
    const dx = x - sx,
      dz = z - sz,
      l = Math.hypot(dx, dz),
      R = 0.095;
    if (l > R) {
      SP[0] = sx + (dx * R) / l;
      SP[1] = sz + (dz * R) / l;
    } else {
      SP[0] = x;
      SP[1] = z;
    }
  }
  pickFoot(cx, cz, sx, sz, lx, lz) {
    let best = null,
      bs = 1e9;
    const dx = cx - sx,
      dz = cz - sz,
      d = Math.hypot(dx, dz) || 1,
      lat = (dx * lx + dz * lz) / d;
    for (const s of SIDES) {
      const F = this.foot[s],
        o = OTHER[s];
      if (this.leg[o] < 0.15 && this.leg[s] < 0.15) return null;
      const trail = ((cx - F.x) * dx + (cz - F.z) * dz) / d;
      const cost = -trail * 1.2 - lat * SGN[s] * 0.55 + (this.lastSwing === s ? 0.22 : 0) + (this.leg[s] - this.leg[o]) * 0.5;
      if (cost < bs) {
        bs = cost;
        best = s;
      }
    }
    return best;
  }
  beginStep(s, aim) {
    const F = this.foot[s],
      { h } = this,
      i = BI['foot' + s] * 3;
    F.swing = 1;
    F.t = 0;
    F.late = 0;
    F.aim = aim;
    F.fx = h.o[i];
    F.fz = h.o[i + 2];
    F.fy = Math.max(F.g + ANKLE - 0.05, h.o[i + 1]);
    F.fyaw = F.yaw;
    F.tyaw = this.c.root.yaw + SGN[s] * 0.12;
    F.dur = ((aim ? 0.25 : 0.3) / Math.sqrt(this.pace)) * (1.25 - 0.25 * this.leg[s]);
    F.lift = aim ? 0.075 : 0.06;
    if (!aim) {
      const O = this.foot[OTHER[s]],
        j = S.J['foot' + s] * 3,
        k = S.J['foot' + OTHER[s]] * 3,
        t = this.c.target.wp;
      F.tx = O.x + t[j] - t[k];
      F.tz = O.z + t[j + 2] - t[k + 2];
      this.lean = OTHER[s];
    } /* same stance as the animation, around the foot that stays */ else {
      F.tx = F.fx;
      F.tz = F.fz;
    }
  }
  aimStep(s, w, lx, lz, fx, fz) {
    const F = this.foot[s],
      O = this.foot[OTHER[s]],
      b = this.balance,
      h = this.h,
      left = (1 - F.t) * F.dur,
      g = Math.exp(w * left); // where will the capture point be when this foot lands?
    let tx = O.x + (b.capture[0] - O.x) * g,
      tz = O.z + (b.capture[2] - O.z) * g;
    const vx = h.vel[0],
      vz = h.vel[2],
      v = Math.hypot(vx, vz);
    if (v > 0.2) {
      tx += (vx / v) * 0.05;
      tz += (vz / v) * 0.05;
    }
    tx += lx * SGN[s] * 0.06;
    tz += lz * SGN[s] * 0.06;
    let sd = ((tx - O.x) * lx + (tz - O.z) * lz) * SGN[s];
    {
      const k = clamp(sd, 0.15, 0.36) - sd;
      tx += lx * SGN[s] * k;
      tz += lz * SGN[s] * k;
    } // neither crossed legs nor the splits
    const ox = h.o[0] + vx * left,
      oz = h.o[2] + vz * left,
      dx = tx - ox,
      dz = tz - oz,
      d = Math.hypot(dx, dz),
      M = TUNE.stepMax * (0.6 + 0.4 * this.leg[s]);
    if (d > M) {
      tx = ox + (dx * M) / d;
      tz = oz + (dz * M) / d;
    }
    F.tx = tx;
    F.tz = tz;
    F.g = this.floorY(tx, tz, this.gy + 0.35);
    if (F.g < this.gy - 0.5) F.g = this.gy - 0.2; // nothing there to step on
    F.lift = 0.06 + 0.05 * clamp(Math.hypot(tx - F.fx, tz - F.fz), 0, 1);
  }
  /** after catching himself: which foot is still not where a normal stance wants it? */
  settleFoot(cx, cz, ask) {
    const t = this.c.target;
    let best = null,
      bd = 0.14;
    this.lean = null;
    for (const s of SIDES) {
      const o = OTHER[s],
        j = S.J['foot' + s] * 3,
        k = S.J['foot' + o] * 3,
        A = this.foot[s],
        O = this.foot[o],
        d = Math.hypot(t.wp[j] - t.wp[k] - A.x + O.x, t.wp[j + 2] - t.wp[k + 2] - A.z + O.z);
      if (d > bd && this.leg[OTHER[s]] > 0.3) {
        bd = d;
        best = s;
      }
    }
    if (!best || ask) return best;
    const F = this.foot,
      dl = Math.hypot(cx - F.L.x - Math.sin(F.L.yaw) * 0.045, cz - F.L.z - Math.cos(F.L.yaw) * 0.045),
      dr = Math.hypot(cx - F.R.x - Math.sin(F.R.yaw) * 0.045, cz - F.R.z - Math.cos(F.R.yaw) * 0.045);
    const st = dl < dr ? 'L' : 'R'; // the loaded foot stays, the other one comes to it
    this.lean = this.leg[st] > 0.3 ? st : OTHER[st];
    return Math.min(dl, dr) < 0.2 ? OTHER[this.lean] : null;
  }
  /** arms fly out against the fall; the firing hand keeps the gun but swings too */
  windmill(p, dt, e, vf, vs, lx, lz, fx, fz) {
    this.windT += dt * 2.2;
    const J = S.J,
      wall = this.nearWall(dt);
    for (const s of SIDES) {
      const g = SGN[s],
        gun = this.holds('R'),
        k = clamp((e - (gun ? 0.7 : 0.3)) * 1.2, 0, gun ? (s === 'L' ? 0.5 : 0) : 0.75) * (this.clutch?.hand === s ? 0.2 : 1);
      this.handsBusy[s] = damp(this.handsBusy[s], k, 14, dt);
      const w = this.handsBusy[s];
      if (w < 0.02) continue;
      const a = J['arm' + s] * 3,
        sx = p.wp[a],
        sy = p.wp[a + 1],
        sz = p.wp[a + 2];
      let hx, hy, hz;
      if (wall) {
        hx = wall[0] + lx * g * 0.16;
        hy = clamp(wall[1], this.gy + 0.9, this.gy + 1.45);
        hz = wall[2] + lz * g * 0.16;
      } else {
        const ph = this.windT + (g > 0 ? 0 : 2.1),
          out = 0.36 + 0.1 * Math.sin(ph) - g * vs * 0.1,
          fwd = (vf < 0 ? 0.3 : 0.12) + 0.16 * Math.cos(ph) * (vf < 0 ? 1 : 0.6),
          up = -0.12 + 0.16 * Math.sin(ph * 1.0 + 1) - (g * vs > 0 ? 0.1 : -0.08);
        hx = sx + lx * g * out + fx * fwd;
        hy = sy + up;
        hz = sz + lz * g * out + fz * fwd;
      }
      armTo(p, s, hx, hy, hz, lx * g * 0.5 - fx * 0.4, -0.8, lz * g * 0.5 - fz * 0.4, 0.92, null, w);
    }
  }
  holds(s) {
    const g = this.c.hold;
    if (!g || !g.gun) return false;
    for (const b of G.world.guns) if (b.char === this.c) for (const a of b.joints) if (a.side === s) return true;
    return s === 'R';
  }
  /** hand orientation that makes the gun he holds point along (dx,dy,dz); null when that hand is empty */
  gunQ(s, dx, dy, dz) {
    for (const g of G.world.guns)
      if (g.char === this.c)
        for (const a of g.joints)
          if (a.side === s && !a.soft) {
            const l = Math.hypot(dx, dy, dz) || 1;
            dx /= l;
            dy /= l;
            dz /= l;
            let xx = dz,
              xz = -dx;
            const k = Math.hypot(xx, xz) || 1;
            xx /= k;
            xz /= k;
            const yx = dy * xz,
              yy = dz * xx - dx * xz,
              yz = -dy * xx;
            const tr = xx + yy + dz;
            let q;
            if (tr > 0) {
              const w = Math.sqrt(tr + 1) * 2;
              q = [(yz - dy) / w, (dx - xz) / w, -yx / w, w / 4];
            } else if (xx > yy && xx > dz) {
              const w = Math.sqrt(1 + xx - yy - dz) * 2;
              q = [w / 4, yx / w, (dx + xz) / w, (yz - dy) / w];
            } else if (yy > dz) {
              const w = Math.sqrt(1 + yy - xx - dz) * 2;
              q = [yx / w, w / 4, (dy + yz) / w, (dx - xz) / w];
            } else {
              const w = Math.sqrt(1 + dz - xx - yy) * 2;
              q = [(dx + xz) / w, (dy + yz) / w, w / 4, -yx / w];
            }
            TQ[0] = q[0];
            TQ[1] = q[1];
            TQ[2] = q[2];
            TQ[3] = q[3];
            TQ[4] = -a.q[0];
            TQ[5] = -a.q[1];
            TQ[6] = -a.q[2];
            TQ[7] = a.q[3];
            qmul(TQ, 8, TQ, 0, TQ, 4);
            GQ[0] = TQ[8];
            GQ[1] = TQ[9];
            GQ[2] = TQ[10];
            GQ[3] = TQ[11];
            return GQ;
          }
    return null;
  }
  /** lying down with a gun: arm out toward the threat, or gun flat ahead of him */
  gunArm(p, s, fx, fz, lx, lz) {
    const im = this.c.intent,
      a = S.J['arm' + s] * 3,
      g = SGN[s],
      sx = p.wp[a],
      sy = p.wp[a + 1],
      sz = p.wp[a + 2];
    let dx = im.aim[0] - sx,
      dy = im.aim[1] - sy,
      dz = im.aim[2] - sz;
    const l = Math.hypot(dx, dy, dz) || 1;
    dx /= l;
    dy /= l;
    dz /= l;
    const see = (im.aiming || im.ready || im.fire) && dx * fx + dz * fz > -0.1;
    const q = see ? this.gunQ(s, dx, dy, dz) : this.gunQ(s, fx + lx * g * 0.15, 0.1, fz + lz * g * 0.15);
    if (!q) return false;
    if (s === 'R') this.groundAim = see && this.t > 0.3;
    if (see) armTo(p, s, sx + dx * 0.5, Math.max(this.gy + 0.2, sy + dy * 0.5 + 0.04), sz + dz * 0.5, lx * g * 0.5, -1, lz * g * 0.5, 0.92, q);
    else armTo(p, s, sx + fx * 0.32 + lx * g * 0.05, this.gy + 0.11, sz + fz * 0.32 + lz * g * 0.05, lx * g - fx * 0.5, -0.1, lz * g - fz * 0.5, 0.95, q);
    return true;
  }
  nearWall(dt) {
    this.wallT = (this.wallT || 0) - dt;
    if (this.wallT > 0) return this.wall;
    this.wallT = 0.07;
    const { h } = this,
      v = Math.hypot(h.vel[0], h.vel[2]);
    this.wall = null;
    let dx = h.vel[0] + this.upx * 0.8,
      dz = h.vel[2] + this.upz * 0.8;
    const l = Math.hypot(dx, dz);
    if (l < 0.25) return null;
    dx /= l;
    dz /= l;
    const o = BI.chest * 3,
      r = G.world.raycast([h.x[o], Math.max(this.gy + 0.4, h.x[o + 1]), h.x[o + 2]], [dx, 0, dz], 0.95, { ignore: this.c, humans: false });
    if (r) {
      this.wall = r.point;
      this.wall[0] += r.normal[0] * 0.03;
      this.wall[2] += r.normal[2] * 0.03;
    }
    return this.wall;
  }

  // ───────────────────────── FALLING: protect yourself ─────────────────────────
  fall() {
    if (this.st === 'falling') return;
    if (this.player && !this.pinned && !this.dying) return this.stagger(); // whoever holds the controls keeps his feet
    const { h } = this;
    this.soft.fill(0);
    h.damp.fill(1);
    this.knee = null;
    this.dips.length = 0;
    this.offT = this.lowT = 0;
    h.slack();
    this.clutchWas = this.clutch;
    if (!this.dying) this.clutch = null;
    this.still = 0;
    this.calm = 0;
    this.hitKnee = 0;
    const [fx, fz] = this.fwdXZ(),
      v = h.vel[0] * fx + h.vel[2] * fz;
    this.knees = 0;
    /* legs simply gave out under him: go down through the knees */ this.kneel =
      (this.weak > 0.05 || this.collapse || this.dying) &&
      this.balance.hipTilt < 0.7 &&
      h.o[1] > this.gy + 0.5 &&
      Math.hypot(h.vel[0], h.vel[2]) < 1.9 &&
      v > -0.9;
    this.collapse = 0;
    this.weak = 0;
    this.set('falling', this.dying ? 'dead' : 'falling');
  }
  /** the player's worst case short of going down: a deep dip and a scramble, over in half a second */
  stagger() {
    this.offT = this.lowT = 0;
    this.trip = 0;
    this.collapse = 0;
    this.weak = 0;
    for (const s of SIDES) for (const n of LEGB[s]) this.inh[n] = Math.min(this.inh[n], 0.45);
    if (this.st !== 'up') {
      this.from.copy(this.c.pose);
      this.blend = 1;
      this.gs = [this.h.vel[0], this.h.vel[2]];
      this.set('up');
    }
    this.grace = 0.9;
    this.buckle(null, 1.5, { pitch: 0.4, dur: 0.6, in: 0.1 });
  }
  fwdXZ() {
    qrot(TV, 0, this.h.q, 0, 0, 0, 1);
    const l = Math.hypot(TV[0], TV[2]);
    if (l > 0.35) return [TV[0] / l, TV[2] / l];
    qrot(TV, 0, this.h.q, 0, 0, TV[1] > 0 ? -1 : 1, 0);
    const k = Math.hypot(TV[0], TV[2]) || 1;
    return [TV[0] / k, TV[2] / k];
  }
  s_falling(dt) {
    const Y0 = this.gy;
    const { c, h, balance: b } = this,
      J = S.J,
      p = this.goal,
      W = this.work,
      com = h.com,
      vel = h.vel;
    W.copy(c.pose);
    p.copy(c.pose);
    const [fx, fz] = this.fwdXZ(),
      lx = fz,
      lz = -fx;
    // which way am I going down?
    let dx = vel[0] + this.upx * 1.3,
      dz = vel[2] + this.upz * 1.3;
    const dl = Math.hypot(dx, dz);
    if (dl > 0.12) {
      dx /= dl;
      dz /= dl;
    } else {
      dx = fx;
      dz = fz;
    }
    const f = dx * fx + dz * fz,
      sd = dx * lx + dz * lz,
      back = smooth(0.1, 0.55, -f),
      low = 1 - smooth(0.35, 0.95, com[1] - Y0);
    this.fdir = [dx, dz, f, sd];
    const tn = this.tone,
      alive = this.dying ? 0.45 : 1;
    const hurry = smooth(0, 0.12, this.t);
    // trunk, legs, head
    const br = 1 - back,
      kn = this.recs.shinL.ground >= G.world.stepId - 2 || this.recs.shinR.ground >= G.world.stepId - 2 || com[1] < Y0 + 0.5;
    if (kn && !this.hitKnee) this.hitKnee = this.t;
    const limpen = this.hitKnee ? smooth(0, 0.15, this.t - this.hitKnee) : 0;
    /* knees come forward under him and meet the ground first, then the legs go loose */ setLocal(p, J.spine, 0.06 + back * 0.22, 0, -sd * 0.1);
    setLocal(p, J.spine1, 0.06 + back * 0.22, 0, -sd * 0.1);
    setLocal(p, J.chest, back * 0.22 - (1 - back) * 0.1, 0, -sd * 0.12);
    const nk = back * 0.42 - (1 - back) * 0.34;
    setLocal(p, J.neck, nk, sd * 0.1, -sd * 0.22);
    setLocal(p, J.head, nk * 0.8, (1 - back) * (sd >= 0 ? 0.35 : -0.35), -sd * 0.2);
    for (const s of SIDES) {
      const wk = 1 - this.leg[s],
        g = SGN[s];
      // sitting down backwards the hips fold; once his back is on its way to the floor the legs stay where they are, and do not fly up after it
      const fold = back * (1 - 0.72 * smooth(0.45, 1.05, b.tilt));
      setLocal(p, J['thigh' + s], -(br * (0.62 - 0.5 * limpen) + fold * 1.05), 0, g * 0.1);
      setLocal(p, J['shin' + s], br * (0.75 - 0.55 * limpen) + (0.35 * fold + 0.65 * back) * 0.95, 0, 0);
      setLocal(p, J['foot' + s], 0.1, 0, 0);
    }
    if (this.kneel) this.kneeling(p, dt, fx, fz, lx, lz);
    if (this.thrown) this.tipping(dt);
    p.fk();
    // arms go for the ground (or a wall) ahead of the shoulders
    const wall = this.nearWall(dt);
    for (const s of SIDES) {
      const g = SGN[s],
        a = J['arm' + s] * 3,
        sx = W.wp[a],
        sy = W.wp[a + 1] - Y0,
        sz = W.wp[a + 2];
      const lead = sd * g; // >0: falling onto this side
      const T = Math.min(0.45, (-Math.max(0, -vel[1]) + Math.sqrt(vel[1] * vel[1] + 2 * GR * Math.max(0.02, sy - 0.3))) / GR);
      let hx = sx + vel[0] * T * 0.7,
        hz = sz + vel[2] * T * 0.7;
      const reach = 0.2 + 0.22 * smooth(0.2, 1.2, sy);
      let ex, ey, ez, ff;
      if (wall && sy > 0.55) {
        hx = wall[0] + lx * g * 0.17;
        hz = wall[2] + lz * g * 0.17;
        ex = lx * g * 0.6;
        ey = -0.7;
        ez = lz * g * 0.6;
        handQ(q4, s, 0, 1, 0, dx, 0, dz);
        armTo(W, s, hx, clamp(wall[1], Y0 + 0.35, Y0 + 1.4), hz, ex, ey, ez, 0.9, q4);
      } else {
        hx += dx * reach + lx * g * (0.1 + back * 0.12) + lx * g * Math.max(0, lead) * 0.1;
        hz += dz * reach + lz * g * (0.1 + back * 0.12) + lz * g * Math.max(0, lead) * 0.1;
        if (back > 0.5) {
          ex = -fx * 0.3 + lx * g * 0.5;
          ez = -fz * 0.3 + lz * g * 0.5;
          ey = 0.2;
        } else {
          ex = lx * g * 0.75 - dx * 0.3;
          ez = lz * g * 0.75 - dz * 0.3;
          ey = 0.25;
        }
        const flat = back * smooth(0.5, 0.28, sy);
        if (flat > 0) {
          hx += (sx + lx * g * 0.3 + fx * 0.2 - hx) * flat;
          hz += (sz + lz * g * 0.3 + fz * 0.2 - hz) * flat;
        } /* already on his back: elbows down beside him, nobody reaches for the sky */
        const fdx = back > 0.5 ? lx * g * 0.8 + dx * 0.5 : dx * 0.85 - lx * g * 0.35,
          fdz = back > 0.5 ? lz * g * 0.8 + dz * 0.5 : dz * 0.85 - lz * g * 0.35;
        handQ(q4, s, fdx, 0.12, fdz, 0, -1, 0);
        armTo(W, s, hx, Y0 + 0.045, hz, ex, ey, ez, 0.93, q4);
      }
      copyLimb(p, W, ARMJ[s].slice(1), hurry);
      setLocal(p, J['clav' + s], 0, -g * 0.15 * (1 - back), 0);
      this.handsBusy[s] = damp(this.handsBusy[s], 1, 18, dt);
    }
    if (this.dying) this.clutchArm(p, dt);
    p.fk();
    h.goals(p);
    // muscle tone while falling: arms ready and yielding, legs give, neck stiff
    const m = h.m;
    for (const s of SIDES) {
      for (const i of LEGB[s]) m[i] = Math.max(m[i] * 0.28, 0.035) * (1 - 0.8 * limpen) * alive;
      const A = ARMB[s];
      m[A[0]] *= 0.9 * alive;
      m[A[1]] *= 0.8 * alive;
      m[A[2]] *= 0.55 * alive;
      m[A[3]] *= 0.8 * alive;
    }
    m[1] *= 0.5 * alive;
    m[2] *= 0.5 * alive;
    m[3] *= 1.1 * alive;
    if (this.kneel) {
      for (const s of SIDES) {
        const A = LEGB[s];
        m[A[0]] = 0.3 * alive;
        m[A[1]] = 0.07;
        m[A[2]] = 0.03;
      }
      m[1] = Math.max(m[1], 0.5 * alive);
      m[2] = Math.max(m[2], 0.5 * alive);
    }
    // weak legs still slow the drop a little
    const cap = b.support;
    if (cap > 0.05 && h.o[1] > Y0 + 0.35 && !this.kneel && this.t < 0.5) h.addForce(0, 0, MASS * GR * 0.45 * cap, 0);
    this.move(h.o[0] - c.target.wp[0], h.o[2] - c.target.wp[2]);
    if (this.grounded()) this.still += dt;
    const slow = Math.hypot(...vel) < 0.55;
    this.calm = slow && (com[1] < Y0 + 0.55 || this.t > 1.2) ? this.calm + dt : 0;
    if (this.calm > 0.16 || this.t > 3) this.land();
    else if (!this.dying && !this.pinned && !this.legsGone() && this.t > 0.15 && h.o[1] > Y0 + 0.72 && b.support > 0.5 && b.tilt < 1 && b.hipTilt < 0.7) {
      this.support(0, 0, this.air.L + this.air.R < 0.05, b.capture[0], b.capture[2]);
      this.upTry = Math.hypot(b.capture[0] - h.com[0], b.capture[2] - h.com[2]) < 0.35 ? (this.upTry || 0) + dt : 0;
      if (this.upTry > 0.08) {
        this.upTry = 0;
        const st = this.steps;
        this.stumble();
        this.steps = Math.min(st, 3);
      }
    }
  }
  /** both legs gone while upright: knees fold forward onto the ground, a beat of kneeling, then over onto the hands */
  kneeling(p, dt, fx, fz, lx, lz) {
    const { h } = this,
      J = S.J,
      id = G.world.stepId - 2,
      on = this.recs.shinL.ground >= id || this.recs.shinR.ground >= id;
    if (on) this.knees += dt;
    const down = this.knees,
      hold = this.dying ? 0.45 : 0.22,
      tip = smooth(hold, hold + 0.5, down);
    for (const s of SIDES) {
      setLocal(p, J['thigh' + s], -0.12 - tip * 0.5, 0, SGN[s] * 0.09);
      setLocal(p, J['shin' + s], 1.75, 0, 0);
      setLocal(p, J['foot' + s], 0.7, 0, 0);
    }
    setLocal(p, J.spine, 0.1, 0, 0);
    setLocal(p, J.spine1, 0.12, 0, 0);
    setLocal(p, J.chest, 0.1 - tip * 0.15, 0, 0);
    // he still has a back and hips: keep the trunk over the knees, then let it go forward
    const k = this.tone * (1 - tip * 0.85);
    const gp = 0.16 + tip * 1.0;
    if (h.o[1] > this.gy + 0.25) {
      const vx = h.vel[0],
        vz = h.vel[2],
        v = vx * fx + vz * fz,
        push = (down ? 0.35 + tip * 0.9 : 1.15) - v,
        F = clamp(push * 520, -200, down ? 200 : 430) * (this.dying ? 0.75 : 1) * k;
      h.addForce(0, fx * F, down ? 0 : MASS * GR * 0.3 * this.tone, fz * F);
    }
    qaxis(TQ, 0, 0, 1, 0, Math.atan2(fx, fz));
    qaxis(TQ, 4, 1, 0, 0, gp);
    qmul(TQ, 8, TQ, 0, TQ, 4);
    const M = (down ? 130 : 230) * k;
    h.turn(0, TQ[8], TQ[9], TQ[10], TQ[11], 900 * k, 75 * k, M);
    h.turn(1, TQ[8], TQ[9], TQ[10], TQ[11], 900 * k, 75 * k, M);
    if (tip >= 1 || h.o[1] < this.gy + 0.24 || this.t > 1.6 || this.balance.hipTilt > 1.25) {
      this.kneel = false;
      h.slack();
    }
  }
  grounded() {
    const id = G.world.stepId - 1;
    return this.recs.hips.touch >= id || this.recs.chest.touch >= id || this.recs.spine.touch >= id;
  }
  land() {
    this.downFor = this.player ? 0.25 : rr(0.9, 2.1);
    this.lieT = 0;
    this.h.slack();
    this.set('down', this.dying ? 'dead' : 'down');
  }

  // ───────────────────────── DOWN: alive on the ground ─────────────────────────
  legsGone() {
    const l = this.vitals.leg;
    return this.player || this.immortal ? l.L + l.R <= 0.7 : l.L < TUNE.legGone && l.R < TUNE.legGone;
  }
  canStand() {
    const l = this.vitals.leg,
      a = Math.max(l.L, l.R),
      b = Math.min(l.L, l.R);
    return !this.dying && !this.pinned && a > 0.3 && (this.player || this.vitals.blood > TUNE.faintDown + 0.03) && (this.player ? a + b > 0.7 : a > TUNE.legGone);
  }
  s_down(dt) {
    const Y0 = this.gy;
    const { c, h } = this,
      J = S.J,
      p = this.goal,
      W = this.work;
    W.copy(c.pose);
    p.copy(c.pose);
    this.lieT += dt;
    const [fx, fz] = this.fwdXZ(),
      lx = fz,
      lz = -fx,
      prone = this.faceY < 0,
      ease = smooth(0, 0.9, this.t),
      alive = this.dying ? 0.35 : 1;
    const im = c.intent,
      breath = Math.sin(this.lieT * 2.3),
      wr = 0.45 * Math.sin(this.lieT * 0.8 + c.id),
      worst = this.vitals.leg.L < this.vitals.leg.R ? 'L' : 'R',
      hurt = this.vitals.leg[worst] < 0.7;
    const ch = BI.chest * 3,
      hx = h.x[ch],
      hz = h.x[ch + 2];
    const ya = Math.atan2(im.aim[0] - hx, im.aim[2] - hz),
      by = Math.atan2(fx, fz),
      look = clamp(wrap(ya - by), -1.1, 1.1);
    if (prone) {
      setLocal(p, J.spine, -0.1 * ease, 0, 0);
      setLocal(p, J.spine1, -0.14 * ease, 0, wr * 0.04);
      setLocal(p, J.chest, -0.2 * ease - breath * 0.015, look * 0.2, 0);
      setLocal(p, J.neck, -0.38 * ease, look * 0.4, 0);
      setLocal(p, J.head, -0.3 * ease, look * 0.5, 0);
      for (const s of SIDES) {
        const g = SGN[s];
        setLocal(p, J['thigh' + s], 0.05, 0, g * (0.16 + 0.04 * wr * g));
        setLocal(p, J['shin' + s], this.pinned ? 0.08 : 0.12 + (s === worst ? 0.0 : 0.3 + 0.25 * wr), 0, 0);
        setLocal(p, J['foot' + s], this.pinned ? 1.05 : 0.5, 0, 0);
      }
    } else {
      setLocal(p, J.spine, 0.2 * ease, 0, wr * 0.05);
      setLocal(p, J.spine1, 0.24 * ease, 0, 0);
      setLocal(p, J.chest, 0.2 * ease + breath * 0.015, 0, 0);
      setLocal(p, J.neck, 0.3 * ease, look * 0.4, 0);
      setLocal(p, J.head, 0.2 * ease, look * 0.5, 0);
      for (const s of SIDES) {
        const g = SGN[s],
          bad = hurt && s === worst;
        if (this.pinned) {
          // about to sit up (src/dw/motion/crawl.js): long legs, no bridge
          setLocal(p, J['thigh' + s], 0.04, 0, g * 0.14);
          setLocal(p, J['shin' + s], 0.12, 0, 0);
          setLocal(p, J['foot' + s], 0.25, 0, 0);
          continue;
        }
        const t = J['thigh' + s] * 3,
          LL = S.len[J['thigh' + s]] + S.len[J['shin' + s]],
          gone = this.leg[s] < 0.3,
          d = LL * (gone ? 0.95 : bad ? 0.84 : 0.62 + 0.1 * wr);
        q4[0] = q4[1] = q4[2] = 0;
        qaxis(TQ, 0, 0, 1, 0, Math.atan2(fx, fz) + g * 0.15);
        q4[1] = TQ[1];
        q4[3] = TQ[3];
        const sw = bad ? 0.06 * wr : 0;
        legTo(W, s, W.wp[t] + fx * d + lx * g * (0.1 + sw), Y0 + ANKLE, W.wp[t + 2] + fz * d + lz * g * (0.1 + sw), lx * g * 0.15, 1, lz * g * 0.15, q4);
        copyLimb(p, W, LEGJ[s].slice(0, 3));
      }
    }
    p.fk();
    for (const s of SIDES) {
      const g = SGN[s],
        a = J['arm' + s] * 3,
        sx = W.wp[a],
        sz = W.wp[a + 2];
      let done = false;
      const holdSide = hurt ? worst : null,
        free = !this.holds(s);
      if (this.gunArm(W, s, fx, fz, lx, lz));
      else if (prone) {
        const f = 0.2,
          o = 0.06;
        handQ(q4, s, fx - lx * g * 0.5, 0, fz - lz * g * 0.5, 0, -1, 0);
        armTo(W, s, sx + fx * f + lx * g * o, Y0 + 0.045, sz + fz * f + lz * g * o, lx * g * 0.7 - fx * 0.7, -0.2, lz * g * 0.7 - fz * 0.7, 0.9, q4);
      } else if (free && holdSide && s === (this.clutchHand ||= this.holds('R') ? 'L' : holdSide)) {
        const t = J['thigh' + holdSide] * 3,
          k = J['shin' + holdSide] * 3,
          u = 0.42;
        armTo(
          W,
          s,
          W.wp[t] * (1 - u) + W.wp[k] * u,
          W.wp[t + 1] * (1 - u) + W.wp[k + 1] * u + 0.09,
          W.wp[t + 2] * (1 - u) + W.wp[k + 2] * u,
          lx * g,
          -0.1,
          lz * g,
          0.98,
        );
      } else {
        handQ(q4, s, lx * g * 0.8 - fx * 0.4, 0, lz * g * 0.8 - fz * 0.4, 0, -1, 0);
        armTo(
          W,
          s,
          sx - fx * 0.12 + lx * g * 0.2,
          Y0 + 0.045,
          sz - fz * 0.12 + lz * g * 0.2,
          -fx * 0.8 + lx * g * 0.3,
          0.1,
          -fz * 0.8 + lz * g * 0.3,
          0.85,
          q4,
        );
      }
      copyLimb(p, W, ARMJ[s].slice(1), 1);
      setLocal(p, J['clav' + s], 0, 0, 0);
      this.handsBusy[s] = 1;
    }
    p.fk();
    h.goals(p);
    const m = h.m;
    for (const s of SIDES) {
      for (const i of LEGB[s]) m[i] = Math.max(m[i] * 0.22, 0.06 + 0.05 * (1 - ease)) * alive;
      for (const i of ARMB[s]) m[i] *= (0.35 + 0.6 * ease) * alive;
    }
    for (const i of [1, 2, 3]) m[i] *= (0.3 + 0.5 * ease) * alive;
    this.move(h.o[0] - c.target.wp[0], h.o[2] - c.target.wp[2]);
    if (this.dying) return;
    if (h.com[1] > Y0 + 0.75 && this.t > 0.3 && h.vel[1] < -1) {
      this.fall();
      return;
    }
    if (this.canStand()) {
      if (this.t > this.downFor && Math.hypot(...h.vel) < 0.5) this.getup();
    } else if (this.t > (this.player || this.pinned ? 0.45 : 2.6) && (this.player || this.vitals.blood > 0.46)) this.crawl();
  }
  crawl() {
    const a = this.c.anim;
    if (!a?.crawl || this.noCrawl) return;
    this.from.copy(this.c.pose);
    this.blend = 1;
    this.c.root.yaw = Math.atan2(...this.headXZ());
    a.crawl(true);
    this.set('crawl');
  }
  headXZ() {
    const { h } = this,
      a = BI.head * 3,
      dx = h.o[a] - h.o[0],
      dz = h.o[a + 2] - h.o[2],
      l = Math.hypot(dx, dz) || 1;
    return [dx / l, dz / l];
  }
  /** on the floor: hands where src/dw/motion/crawl.js has them. The one with the gun pulls on elbow and fist, and comes up to aim */
  crawlArms(p) {
    const A = this.c.anim.act,
      im = this.c.intent;
    if (!A?.hand) return;
    const w = p.wp,
      B = smooth(0, 1, A.back),
      y = this.c.root.yaw,
      fx = Math.sin(y),
      fz = Math.cos(y),
      ax = Math.sin(A.ax), // where his head is
      az = Math.cos(A.ax),
      ch = S.J.chest * 4;
    qrot(TV, 0, p.wq, ch, 1, 0, 0);
    qrot(TV, 3, p.wq, ch, 0, 0, 1);
    const [lx, ly, lz, nx, ny, nz] = TV, // his left, his front
      // onto his front his hands are out before his chest gets there, or he would land on them
      tuck = (A.want ? smooth(0, 0.22, A.back) : smooth(0.24, 0.5, A.back)) * (1 - smooth(0.76, 1, A.back)), // rolling over: both hands on his chest
      cx = w[S.J.chest * 3],
      cy = w[S.J.chest * 3 + 1],
      cz = w[S.J.chest * 3 + 2];
    for (const s of SIDES) {
      const g = SGN[s],
        H = A.hand[s],
        a = S.J['arm' + s] * 3,
        sx = w[a],
        sy = w[a + 1],
        sz = w[a + 2];
      let dx = im.aim[0] - sx,
        dy = im.aim[1] - sy,
        dz = im.aim[2] - sz;
      const l = Math.hypot(dx, dy, dz) || 1,
        see = (im.aiming || im.ready || im.fire) && !A.over && Math.abs(A.off) < REACH + 0.15;
      if (see) {
        dx /= l;
        dy = clamp(dy / l, -0.55, 0.9);
        dz /= l;
      } else {
        dx = fx + lx * g * 0.2;
        dy = 0.12;
        dz = fz + lz * g * 0.2;
        if (tuck > 0) {
          // the muzzle goes from over his head, past his front, to over his boots
          const a = Math.PI * smooth(0.12, 0.72, A.back);
          dx = ax * Math.cos(a) + nx * Math.sin(a);
          dy = ny * Math.sin(a) + 0.12;
          dz = az * Math.cos(a) + nz * Math.sin(a);
        }
      }
      const q = this.gunQ(s, dx, dy, dz);
      const tx = cx + nx * 0.2 + lx * g * 0.07 - ax * (g > 0 ? 0.14 : 0.04),
        ty = cy + ny * 0.2 + ly * g * 0.07,
        tz = cz + nz * 0.2 + lz * g * 0.07 - az * (g > 0 ? 0.14 : 0.04);
      if (tuck > 0.98) {
        if (!q) handQ(q4, s, -lx * g, -ly * g, -lz * g, -nx, -ny, -nz);
        armTo(p, s, tx, ty, tz, lx * g - ax * 0.4, ly * g - 0.2, lz * g - az * 0.4, 0.93, q || q4);
        if (s === 'R') this.groundAim = false;
        continue;
      }
      if (!q) {
        // an empty hand: flat on the floor while it holds, trailing its fingers on the way there. Elbow out on his front, behind him on his seat
        const o = 0.32 * g * (1 - B),
          k = A.sore;
        handQ(q4, s, H.fx - lx * o, -0.55 * H.air, H.fz - lz * o, 0, -1, 0);
        armTo(p, s, H.x, H.y + 0.045, H.z, lx * g * (1 - 0.6 * B) + ax * (-0.25 + 1.2 * B), -0.12 + 0.5 * H.air + 0.2 * B, lz * g * (1 - 0.6 * B) + az * (-0.25 + 1.2 * B), 0.96, q4);
        if (k > 0.01) {
          // on the wound
          const j = S.J.spine1 * 3,
            r = 0.155;
          p.fk();
          handQ(q4, s, -lx * g - 0.25 * ax, -ly * g - 0.25, -lz * g - 0.25 * az, -nx, -ny, -nz);
          armTo(p, s, w[j] + nx * r + lx * g * 0.1, w[j + 1] + ny * r + ly * g * 0.1, w[j + 2] + nz * r + lz * g * 0.1, lx * g, -0.45, lz * g, 0.96, q4, k);
        }
        if (tuck > 0) {
          p.fk();
          handQ(q4, s, -lx * g, -ly * g, -lz * g, -nx, -ny, -nz);
          armTo(p, s, tx, ty, tz, lx * g - ax * 0.4, ly * g - 0.2, lz * g - az * 0.4, 0.93, q4, tuck);
        }
        continue;
      }
      if (s === 'R') this.groundAim = see && this.t > 0.3;
      const k = see ? A.up : 0,
        r = 0.52, // how far out he holds it
        // not aiming: fist on the floor on his front, on his lap on his back
        hx = H.x + (sx + fx * 0.3 - lx * g * 0.04 - H.x) * B,
        hy = H.y + 0.1 + (sy - 0.2 - H.y - 0.1) * B,
        hz = H.z + (sz + fz * 0.3 - lz * g * 0.04 - H.z) * B;
      armTo(
        p,
        s,
        hx + (sx + dx * r - lx * g * 0.06 - hx) * k,
        hy + (Math.max(this.gy + 0.2, sy + dy * r + 0.02) - hy) * k,
        hz + (sz + dz * r - lz * g * 0.06 - hz) * k,
        lx * g * (1 - 0.5 * k) - fx * 0.3 * (1 - k),
        -0.25 - 0.75 * Math.max(k, B),
        lz * g * (1 - 0.5 * k) - fz * 0.3 * (1 - k),
        0.93,
        q,
      );
      if (tuck > 0) {
        p.fk();
        armTo(p, s, tx, ty, tz, lx * g - ax * 0.4, ly * g - 0.2, lz * g - az * 0.4, 0.93, q, tuck);
      }
    }
    p.fk();
  }
  /** the picture of a wounded man (o: the pose that is drawn and recorded): muscles are slow and his own knees are in the way, but where he aims is where
      everybody has to see the gun. From the shoulder he really has, with the elbow and the wrist he really has */
  steady(o, dt) {
    const A = this.st === 'crawl' ? this.c.anim.act : null,
      im = this.c.intent,
      on = A?.hand && !A.over && Math.abs(A.off) < REACH + 0.15 && (im.aiming || im.ready || im.fire);
    this.sure = on ? Math.min(1, (this.sure || 0) + dt / 0.28) : Math.max(0, (this.sure || 0) - dt / 0.2);
    if (this.sure < 0.01 || !A?.hand) return;
    const k = smooth(0, 1, this.sure),
      w = o.wp,
      a = S.J.armR * 3,
      y = A.face(),
      lx = Math.cos(y),
      lz = -Math.sin(y),
      up = A.up,
      r = 0.52,
      H = A.hand.R,
      pull = (1 - up) * (1 - smooth(0, 1, A.back)); // crawling, this arm works too: fist and elbow on the floor, the gun still where he looks
    let dx = im.aim[0] - w[a],
      dy = im.aim[1] - w[a + 1],
      dz = im.aim[2] - w[a + 2];
    const l = Math.hypot(dx, dy, dz) || 1;
    dx /= l;
    dy = clamp(dy / l, -0.75, 0.92);
    dz /= l;
    const q = this.gunQ('R', dx, dy, dz);
    if (!q) return;
    armTo(
      o,
      'R',
      w[a] + (dx * r + lx * 0.06) * (1 - pull) + (H.x - w[a]) * pull,
      Math.max(this.gy + 0.1, w[a + 1] + (dy * r - 0.06 * (1 - up)) * (1 - pull) + (H.y + 0.1 - w[a + 1]) * pull),
      w[a + 2] + (dz * r + lz * 0.06) * (1 - pull) + (H.z - w[a + 2]) * pull,
      -lx * (0.5 + 0.5 * pull),
      -1 + 0.75 * pull,
      -lz * (0.5 + 0.5 * pull),
      0.93,
      q,
      k,
    );
    o.fk();
  }
  /** where a man on the floor faces: on his front ahead of his head, on his back over his boots. Same measure as c.root.yaw */
  facing() {
    if (this.st === 'crawl') return this.c.anim.act?.face?.() ?? this.c.root.yaw;
    const [x, z] = this.fwdXZ();
    return Math.atan2(x, z);
  }
  s_crawl(dt) {
    const { c, h } = this;
    if (!this.player && this.vitals.blood < 0.44) {
      c.anim.crawl(false);
      h.slack();
      this.set('down');
      this.lieT = 0;
      return;
    }
    /* no strength left to drag himself */ if (this.t > 0.3 && c.target.wp[1] > this.gy + 0.7) {
      this.noCrawl = true;
      this.h.slack();
      this.set('down');
      this.t = 1;
      return;
    }
    this.track(c.target, dt);
    const p = this.goal.copy(c.target);
    if (this.blend > 0) {
      this.blend = Math.max(0, this.blend - dt / 0.8);
      this.from.p.set(p.p);
      p.blend(this.from, smooth(0, 1, this.blend));
      p.fk();
      const A = c.anim.act;
      if (A?.settle) A.settle(dt, A.back, p);
    }
    this.crawlArms(p);
    h.goals(p);
    for (const s of SIDES) for (const i of LEGB[s]) h.m[i] = Math.max(h.m[i], 0.2) * 0.75;
    for (const s of SIDES) this.handsBusy[s] = 1;
    // elbows and forearms do the work: trunk is pulled along and carried a little, legs drag
    const ex = p.wp[0] - h.o[0],
      ez = p.wp[2] - h.o[2],
      k = smooth(0, 0.8, this.t) * (0.35 + 0.65 * Math.max(this.vitals.arm.L, this.vitals.arm.R)),
      cj = S.J.chest * 3,
      [gx, , gz] = this.gv;
    h.pull(0, p.wp[0] + gx * 0.12, p.wp[1] + 0.02, p.wp[2] + gz * 0.12, 5200, 620, 330 * k, 420 * k, 30);
    h.pull(1, p.wp[cj] + gx * 0.12, p.wp[cj + 1] + 0.03, p.wp[cj + 2] + gz * 0.12, 5200, 620, 330 * k, 520 * k, 60);
    this.upright(p, 0.45 * k + 0.05, dt);
    const e = Math.hypot(ex, ez);
    if (e > 0.12) this.move(-ex * 0.2, -ez * 0.2);
    if (this.canStand() && this.t > 1.5) {
      c.anim.crawl(false);
      h.slack();
      this.getup();
    }
  }
  getup() {
    const c = this.c,
      face = this.faceY < 0 ? 'down' : 'up';
    const [x, z] = this.headXZ();
    this.gyaw = face === 'down' ? Math.atan2(x, z) : Math.atan2(-x, -z);
    this.from.copy(c.pose);
    this.blend = 1;
    c.root.yaw = this.gyaw;
    c.root.x = this.h.o[0];
    c.root.z = this.h.o[2];
    c.anim?.getup?.(face, this.gyaw);
    this.clip = (c.anim?.getupT ?? 1) < 0.99;
    this.clutchHand = null;
    this.set('getup');
    this.track(c.target, G.dt, true);
    this.pgSkip = 2;
  }
  s_getup(dt) {
    const { c, h, balance: b } = this,
      p = this.goal.copy(c.target);
    this.track(c.target, dt);
    const D = this.clip ? 0.45 : 1.3;
    const k = smooth(0, 1, 1 - this.t / D);
    if (k > 0) {
      if (!this.clip) this.from.p.set([p.p[0], this.from.p[1], p.p[2]]);
      p.blend(this.from, k);
      p.fk();
    }
    h.goals(p);
    const legs = Math.max(this.leg.L, this.leg.R),
      sup = legs * smooth(0, 0.5, this.t);
    this.carry(p, sup * 0.9, 0.8);
    this.upright(p, sup, dt);
    for (const s of SIDES) {
      this.handsBusy[s] = damp(this.handsBusy[s], this.t < 1 ? 1 : 0, 6, dt);
      this.guide(s, p, 260 * sup);
    }
    const ex = h.o[0] - p.wp[0],
      ez = h.o[2] - p.wp[2],
      e = Math.hypot(ex, ez);
    if (e > 0.1) this.move(ex * 0.2, ez * 0.2);
    const done = this.clip ? (c.anim.getupT ?? 1) >= 0.999 && this.t > 0.5 : this.t > 1.6;
    if (done) {
      this.grace = 0.5;
      this.set('up');
      this.flags();
    } else if (this.t > 1 && h.o[1] < p.wp[1] - 0.35) this.fall();
  }
  flags() {
    for (const s of SIDES) {
      const j = S.J['foot' + s] * 3,
        F = this.foot[s],
        t = this.c.target;
      F.px = t.wp[j];
      F.py = t.wp[j + 1];
      F.pz = t.wp[j + 2];
    }
  }
  s_dead() {}

  // ───────────────────────── events ─────────────────────────
  hit(o) {
    const { h, c, vitals: v, inh } = this;
    const rec = this.recOf(o),
      i = rec.bi,
      region = o.region || rec.region,
      s = o.side || rec.side,
      d = (o.damage ?? 0.25) * ((o.damage ?? 0.25) <= 5 ? 100 : 1),
      dir = o.dir,
      pt = o.point || [h.x[i * 3], h.x[i * 3 + 1], h.x[i * 3 + 2]];
    const plate = o.surface === 'plate';
    let J = Math.min(TUNE.impulseMax, (o.impulse ?? 6) * TUNE.impulse * (plate ? 1.3 : 1));
    if (region === 'head') J = Math.min(J, TUNE.headPush);
    else J = Math.min(J, BMASS[i] * (region === 'arm' || region === 'hand' ? 2.8 : 5) + 1.5);
    /* many pellets in one tick: a hand is not a football */ if (this.hitTick !== G.tick) {
      this.hitTick = G.tick;
      this.hitSum = {};
    }
    const left = BMASS[i] * (region === 'arm' || region === 'hand' ? 5 : 9) + 3 - (this.hitSum[i] || 0);
    J = Math.max(0, Math.min(J, left));
    this.hitSum[i] = (this.hitSum[i] || 0) + J;
    h.impulseAt(i, dir[0] * J, dir[1] * J, dir[2] * J, pt[0], pt[1], pt[2]);
    emit('hit', Object.assign({}, o, { char: c, region, side: s }));
    this.lastBy = o.by;
    this.lastHit = G.time;
    if (c.state === 'dead') return;
    const loc = [0, 0, 0];
    {
      const q = h.q,
        k = i * 4,
        x = pt[0] - h.o[i * 3],
        y = pt[1] - h.o[i * 3 + 1],
        z = pt[2] - h.o[i * 3 + 2];
      TQ[0] = -q[k];
      TQ[1] = -q[k + 1];
      TQ[2] = -q[k + 2];
      TQ[3] = q[k + 3];
      qrot(TV, 0, TQ, 0, x, y, z);
      loc[0] = TV[0];
      loc[1] = TV[1];
      loc[2] = TV[2];
    }
    this.wound = { bi: i, p: loc, region, side: s };
    const str = clamp(d / 34, 0.35, 2),
      tough = this.player ? 0.6 : 1,
      add = (n, a) => {
        inh[n] = Math.min(0.985, Math.max(inh[n], a * (this.player ? 0.7 : 1)));
      };
    if (region === 'head' && !this.immortal) {
      v.head = 0;
      this.kill(o.by, 'head');
      return;
    }
    if (region === 'torso' || region === 'pelvis') {
      const dm = d * TUNE.bodyHit * (plate ? TUNE.plate : 1);
      if (this.volT !== G.tick) {
        this.volT = G.tick;
        this.vol = 0;
      }
      this.vol += dm;
      const tb = v.torso;
      v.torso = Math.max(0, v.torso - dm);
      v.hp -= dm;
      if (!plate) this.bleed += dm * TUNE.bleedBody * (this.player ? 0.35 : 1);
      add(1, 0.35 * str);
      add(2, 0.3 * str);
      add(3, 0.25 * str);
      for (const k of SIDES) for (const n of ARMB[k]) add(n, 0.2 * str);
      this.flinchFrom(dir, 0.36 * str * tough, 0.28);
      this.push(dir, J * TUNE.stagger * tough);
      this.whip(dir, J * 0.7, loc[0] > 0.03 ? 'L' : loc[0] < -0.03 ? 'R' : rnd() < 0.5 ? 'L' : 'R', tough); // the whole man is moved, not just the chest
      if (v.hp > 0 && this.st === 'up') {
        this.knock(dir, J * tough);
        if (!this.knee) this.buckle(null, 0.5 * str * tough, { pitch: 0.14 }); // a step back, bent over it
        if (!this.player && (this.vol > 0.5 || (tb > 0.45 && v.torso <= 0.45) || (this.knee && v.torso < 0.4))) {
          if (!this.knee && this.vol < 0.8 && rnd() < 0.6) this.kneelDown(rnd() < 0.5 ? 'L' : 'R', { hold: rr(2.2, 4.5), bow: rr(0.3, 0.42) });
          else this.goDown();
        }
      }
      if (!plate && !this.player) this.clutchFor(rr(3.5, 6), 0.4);
      else if (!this.player) this.clutchFor(1.5, 0.4);
    } else if (region === 'arm' || region === 'hand') {
      const dm = d * TUNE.armHit;
      v.arm[s] = Math.max(0, v.arm[s] - dm * (region === 'hand' ? 0.8 : 1));
      v.hp -= d * TUNE.bodyHit * 0.3;
      this.bleed += dm * TUNE.bleedArm * (this.player ? 0.35 : 1);
      for (const n of ARMB[s]) add(n, 0.6 + 0.4 * str);
      add(1, 0.45 * str);
      add(2, 0.5 * str);
      add(3, 0.4 * str);
      this.flinchFrom(dir, 0.46 * str * tough, 0.3, s);
      if (!this.player) this.shockA[s] = rr(0.5, 0.9) * Math.min(1.5, str);
      this.whip(dir, J, s, tough);
      this.push(dir, J * TUNE.stagger * 0.75 * tough);
      if (this.st === 'up') {
        this.knock(dir, J * 0.6 * tough);
        if (!this.knee) this.buckle(null, 0.4 * str * tough, { pitch: 0.16 });
      }
      this.clutchFor(v.arm[s] < 0.3 ? rr(3, 4.2) : rr(1.8, 2.8), 0.35, s);
    } else {
      const dm = d * TUNE.legHit * (region === 'foot' ? 0.75 : 1);
      v.leg[s] = Math.max(0, v.leg[s] - dm);
      v.hp -= d * TUNE.bodyHit * 0.3;
      this.bleed += dm * TUNE.bleedLeg * (this.player ? 0.35 : 1);
      for (const n of LEGB[s]) add(n, 0.4 + 0.2 * str);
      this.flinchFrom(dir, 0.2 * str * tough, 0.35);
      if (v.hp > 0 || this.immortal) this.legHit(s, str, region);
    }
    this.hits(s, region);
  }
  /** decided once, at the moment of impact */
  legHit(s, str, region) {
    if (this.legsGone()) {
      if (this.st === 'up' || this.st === 'stumble') this.goDown();
      return;
    }
    if (this.st !== 'up') return;
    const v = Math.hypot(this.h.vel[0], this.h.vel[2]),
      bad = this.vitals.leg[s],
      r = rnd();
    if (this.player) {
      this.buckle(s, 0.8 * Math.min(1.2, str));
      return;
    }
    if (this.knee) {
      if (s === this.knee.good || r < 0.5) this.goDown();
      else this.knee.hold = Math.max(this.knee.hold, this.knee.t - this.knee.drop + rr(1.5, 2.5));
      return;
    }
    if (v > 2.3) {
      if (r < TUNE.runDrop) this.fall();
      else {
        this.buckle(s, 1.25, { pitch: 0.45, dur: 1.1 });
        this.clutchFor(1.6, 0.5);
      }
      return;
    }
    const k = (region === 'foot' ? 0.5 : 1) * Math.min(1.15, 0.45 + 0.55 * str) * (bad < 0.2 ? 1.5 : 1),
      drop = TUNE.drop * (bad < 0.2 ? 3.5 : 1);
    if (r < drop) this.goDown();
    else if (r < drop + TUNE.kneel * k) {
      this.kneelDown(s);
      this.clutchFor(this.knee.hold + 0.3, 0.35);
    } else {
      this.buckle(s, 1.1 * Math.min(1.2, str));
      this.clutchFor(1.5, 0.5);
    }
  }
  /** the legs stop holding him: down through the knees, onto the hands */
  /** his legs give way. x, z: the way he is thrown, 1 for a rifle round */
  goDown(x = 0, z = 0) {
    for (const k of SIDES) for (const n of LEGB[k]) this.inh[n] = 0.97;
    this.collapse = 1;
    this.fall();
    const l = Math.hypot(x, z),
      y = this.c.root.yaw;
    this.thrown = null;
    if (l < 0.3 || (x * Math.sin(y) + z * Math.cos(y)) / l > 0.45) {
      if (l >= 0.3) this.kneel = true; // forward: over his knees
      return;
    }
    x /= l;
    z /= l;
    this.kneel = false;
    this.thrown = { x, z, y, k: Math.min(1.3, l) };
  }
  /** thrown back or aside: the trunk goes over that way while the legs fold and slide out from under him */
  tipping(dt) {
    const { h } = this,
      T = this.thrown,
      a = 0.15 + 1.35 * smooth(0, 0.75, this.t),
      k = this.tone * T.k * (1 - smooth(0.7, 1, this.t)),
      low = h.o[1] < this.gy + 0.3;
    if (k < 0.02 || this.balance.tilt > 1.4) {
      this.thrown = null;
      return;
    }
    qaxis(TQ, 0, 0, 1, 0, T.y);
    qaxis(TQ, 4, T.z, 0, -T.x, a);
    qmul(TQ, 8, TQ, 4, TQ, 0);
    h.turn(0, TQ[8], TQ[9], TQ[10], TQ[11], 800 * k, 70 * k, 150 * k);
    h.turn(1, TQ[8], TQ[9], TQ[10], TQ[11], 900 * k, 75 * k, 190 * k);
    if (!low) {
      const v = h.vel[0] * T.x + h.vel[2] * T.z,
        F = clamp((1.15 - v) * 420, -150, 330) * k;
      h.addForce(0, T.x * F, MASS * GR * 0.32 * k, T.z * F);
    }
  }
  /** knocked back a step: the gait itself takes the step */
  knock(dir, J) {
    const r = this.c.root,
      k = Math.min(1.15, J * TUNE.knock);
    if (this.knee) return;
    if (this.c.drive) return this.c.drive.push(dir[0] * k, dir[2] * k);
    r.vx += dir[0] * k;
    r.vz += dir[2] * k;
    const v = Math.hypot(r.vx, r.vz),
      M = Math.max(1.3, v - k);
    if (v > M) {
      r.vx *= M / v;
      r.vz *= M / v;
    }
  }
  hits(s, region) {
    const v = this.vitals;
    if (this.immortal) {
      // somebody else counts his life; here he only gets hurt, and gets over it
      v.hp = 1;
      v.blood = 1;
      this.bleed = 0;
      v.torso = Math.max(v.torso, 0.4);
      for (const k of SIDES) {
        v.leg[k] = Math.max(v.leg[k], 0.37);
        v.arm[k] = Math.max(v.arm[k], 0.32);
      }
    }
    if (v.hp <= 0) {
      this.kill(this.lastBy, 'torso');
      return;
    }
    if (this.st === 'getup') {
      if (region !== 'arm' && region !== 'hand') this.fall();
      return;
    }
  }
  recOf(o) {
    const n = o.joint;
    if (n && this.recs[n]) return this.recs[n];
    if (o.region === 'head') return this.recs.head;
    const s = o.side || 'L';
    if (n === 'spine1' || n === 'spine') return this.recs.spine;
    if (n === 'neck') return this.recs.head;
    if (n && /thumb|index|middle|ring|pinky/.test(n)) return this.recs['hand' + n.slice(-1)];
    if (n && /toe/.test(n)) return this.recs['foot' + n.slice(-1)];
    return (
      {
        torso: this.recs.chest,
        pelvis: this.recs.hips,
        arm: this.recs['arm' + s],
        hand: this.recs['hand' + s],
        leg: this.recs['thigh' + s],
        foot: this.recs['foot' + s],
      }[o.region] || this.recs.chest
    );
  }
  /** readable momentum for the whole trunk */
  push(dir, g) {
    const { h } = this;
    for (const [n, k] of [
      [0, 0.3],
      [1, 0.25],
      [2, 0.45],
    ])
      h.impulseAt(n, dir[0] * g * k, 0, dir[2] * g * k, h.x[n * 3], h.x[n * 3 + 1], h.x[n * 3 + 2]);
  }
  /** the struck shoulder is thrown back: twists the chest, drags the neck along */
  whip(dir, J, s, k) {
    const { h } = this,
      i = BI['clav' + s] * 3,
      c = BI['clav' + s],
      g = J * TUNE.whip * k;
    h.impulseAt(c, dir[0] * g * 0.3, dir[1] * g * 0.2 - g * 0.06, dir[2] * g * 0.3, h.x[i], h.x[i + 1], h.x[i + 2]);
    h.impulseAt(2, dir[0] * g, 0, dir[2] * g, h.x[i], h.x[i + 1], h.x[i + 2]);
    const o = BI['clav' + OTHER[s]] * 3;
    h.impulseAt(2, -dir[0] * g * 0.8, 0, -dir[2] * g * 0.8, h.x[o], h.x[o + 1], h.x[o + 2]);
    this.loose = 0.26 * k;
    const l = J * 0.045 * k;
    h.addSpin(3, dir[2] * l * -1.2, SGN[s] * (dir[0] * Math.cos(this.c.root.yaw) - dir[2] * Math.sin(this.c.root.yaw)) * l, dir[0] * l * 1.2);
  }
  /** curl away from where it came: spine folds around the impact, head turns off */
  flinchFrom(dir, a, d, s) {
    const y = this.c.root.yaw,
      fx = Math.sin(y),
      fz = Math.cos(y),
      f = dir[0] * fx + dir[2] * fz,
      l = dir[0] * fz - dir[2] * fx; // shot from the front (f<0): fold forward over it
    const ax = f < 0 ? 1 : -0.55,
      side = -l * 0.5;
    this.flinch.push({
      t: 0,
      a,
      d,
      x: fz * ax + fx * side,
      z: -fx * ax + fz * side,
      tw: (s ? SGN[s] * -f : l) * 0.8,
      hx: fz,
      hy: l > 0 ? 0.8 : -0.8,
      hz: -fx,
    });
    if (this.flinch.length > 3) this.flinch.shift();
  }
  clutchFor(dur, delay = 0.3, bad = null) {
    const w = this.wound;
    if (!w) return;
    let hand = bad ? OTHER[bad] : w.p[0] > 0 ? 'R' : 'L';
    if (this.vitals.arm[hand] < 0.4) hand = OTHER[hand];
    if (hand === bad || this.vitals.arm[hand] < 0.4) return;
    if (this.holds(hand) && hand === 'R' && this.grip.R > 0.25) {
      if (bad) return;
      hand = 'L';
    }
    this.clutch = { side: bad, hand, bi: w.bi, p: w.p, c: [0, 0, 0], t: 0.12 - delay, dur };
  }
  shove(dir, J) {
    const { h } = this,
      l = Math.hypot(dir[0], dir[1], dir[2]) || 1,
      x = (dir[0] / l) * J,
      y = (dir[1] / l) * J,
      z = (dir[2] / l) * J;
    for (const [i, k] of [
      [2, 0.5],
      [1, 0.2],
      [0, 0.3],
    ])
      h.impulseAt(i, x * k, y * k, z * k, h.x[i * 3], h.x[i * 3 + 1] + (i === 2 ? 0.05 : 0), h.x[i * 3 + 2]);
    if (c_alive(this)) {
      this.trip = 0.5;
      this.flinchFrom([x / J, 0, z / J], 0.2, 0.3);
    }
  }
  kill(by, how = 'torso') {
    const { c, h, vitals: v } = this;
    if (c.state === 'dead') return;
    v.hp = 0;
    this.killedBy = how;
    this.flinch.length = 0;
    for (const s of SIDES) {
      this.grip[s] = 0;
      this.handsBusy[s] = 1;
    }
    const from = c.state;
    c.state = 'dead';
    emit('state', { char: c, from, to: 'dead' });
    emit('dead', { char: c, by, how });
    h.stiffen();
    if (how === 'head') this.limpNow();
    else {
      this.dying = this.vol > 0.8 && this.volT === G.tick ? rr(0.6, 0.9) : rr(1.1, 2.4);
      if (this.vol > 0.8 && this.volT === G.tick) {
        this.collapse = 1;
        for (const k of SIDES) for (const n of LEGB[k]) this.inh[n] = 0.97;
      }
      this.dyingT = 0;
      if (this.st === 'crawl' || this.st === 'getup') {
        h.slack();
        this.set('down', 'dead');
      }
      if (this.st === 'up' || this.st === 'stumble') {
        this.clutchFor(5, 0.1);
        this.goDown();
      } else this.clutchFor(5, 0.1);
    }
  }
  /** strings cut */
  limpNow() {
    const { h, c } = this;
    h.slack();
    this.dying = 0;
    const st = this.st;
    this.st = 'dead';
    this.t = 0;
    for (let i = 1; i < NB; i++) {
      h.cut(i, 1);
    }
    for (const r of h.R) r.body.SetAllowSleeping(true);
    for (let i = 1; i < NB; i++)
      h.jt[i].c.SetMaxFrictionTorque(h.base[i].fr * (/thigh|shin|foot/.test(BNAME[i]) ? 0.3 : /spine|chest/.test(BNAME[i]) ? 0.65 : 0.45));
    h.stiffen();
    if (h.o[1] > this.gy + 0.7) {
      // standing: the knees unlock first, then everything stacks down on itself. Which way he folds is luck.
      const y = c.root.yaw,
        fx = Math.sin(y),
        fz = Math.cos(y),
        u = rnd(),
        a = u < 0.4 ? rr(-0.5, 0.5) : u < 0.7 ? Math.PI + rr(-0.6, 0.6) : (rnd() < 0.5 ? 1 : -1) * (Math.PI / 2 + rr(-0.4, 0.4)),
        dx = Math.sin(y + a),
        dz = Math.cos(y + a),
        k = rr(3.2, 4.6),
        t = rr(0.7, 1.3); // t: how hard the trunk tips toward (dx,dz)
      for (const s of SIDES) {
        const q = k * rr(0.8, 1.2);
        h.addSpin(BI['shin' + s], fz * q, 0, -fx * q);
        h.addSpin(BI['thigh' + s], -fz * q, 0, fx * q);
      }
      for (const i of [0, 1, 2]) h.addSpin(i, dz * t, rr(-0.6, 0.6), -dx * t);
      h.addSpin(3, dz * t * 2.4, rr(-1.5, 1.5), -dx * t * 2.4);
      const H = G.world.Jolt.HEAPF32;
      for (let i = 0; i < NB; i++) {
        const M = h.R[i].M,
          up = Math.max(0, h.x[i * 3 + 1] - this.gy - 0.6);
        H[M] = H[M] * 0.75 + dx * up * t * 0.55;
        H[M + 2] = H[M + 2] * 0.75 + dz * up * t * 0.55;
        H[M + 1] -= 0.35;
      }
    }
  }
  wake() {
    for (const r of this.h.R) G.world.bi.ActivateBody(r.body.GetID());
  }
  dispose() {
    this.h.dispose();
  }
}
const GQ = [0, 0, 0, 1];
const SP = [0, 0];
const mkFoot = () => ({
  x: 0,
  z: 0,
  yaw: 0,
  swing: 0,
  t: 1,
  dur: 0.25,
  fx: 0,
  fy: 0,
  fz: 0,
  tx: 0,
  tz: 0,
  fyaw: 0,
  tyaw: 0,
  lift: 0.06,
  g: 0,
  aim: false,
  px: 0,
  py: 0,
  pz: 0,
});
/** a boot at heading ya, heel lifted by pt */
function footQ(o, ya, pt) {
  qaxis(TQ, 0, 0, 1, 0, ya);
  qaxis(TQ, 4, 1, 0, 0, pt);
  qmul(TQ, 8, TQ, 0, TQ, 4);
  o[0] = TQ[8];
  o[1] = TQ[9];
  o[2] = TQ[10];
  o[3] = TQ[11];
}
const GK = [0.55, 0.75, 0.9, 0.5, 0.7];
let gj = null;
const GJ = J => (gj ||= [J.hips, J.spine1, J.chest, J.neck, J.head]);
const c_alive = b => b.c.state !== 'dead';
const ARMS = ['clavL', 'armL', 'forearmL', 'handL', 'clavR', 'armR', 'forearmR', 'handR'].map(n => BI[n]);
const UPPER = ['hips', 'spine', 'chest', 'head', 'clavL', 'armL', 'forearmL', 'handL', 'clavR', 'armR', 'forearmR', 'handR'].map(n => BI[n]);
/** rotation vector taking quat b to quat a (world) */
function rotvec(o, ax, ay, az, aw, bx, by, bz, bw) {
  let x = -aw * bx + ax * bw - ay * bz + az * by,
    y = -aw * by + ax * bz + ay * bw - az * bx,
    z = -aw * bz - ax * by + ay * bx + az * bw,
    w = aw * bw + ax * bx + ay * by + az * bz;
  if (w < 0) {
    x = -x;
    y = -y;
    z = -z;
    w = -w;
  }
  const s = Math.hypot(x, y, z),
    k = s > 1e-6 ? (2 * Math.atan2(s, w)) / s : 2;
  o[0] = x * k;
  o[1] = y * k;
  o[2] = z * k;
}
