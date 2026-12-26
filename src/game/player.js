import { back } from '../tps/feel.js';
import { settings } from '../ui/settings.js';
import * as THREE from 'three';
import { G, PACE, clamp, damp, lerp, spring, standing, wrapAngle } from '../core/ctx.js';
import { BODY, STANCE, stride as walk } from '../core/weight.js';
import { REACH, LOOK } from '../dw/motion/crawl.js';
const V = THREE.Vector3,
  f = new V(),
  r = new V(),
  want = new V(),
  tmp = new V(),
  dirv = new V(),
  up = new V(0, 1, 0),
  camQ = new THREE.Quaternion(),
  eul = new THREE.Euler(0, 0, 0, 'YXZ');
export const STAND = 1.74,
  CROUCH = 1.12,
  EYE_S = 1.62,
  EYE_C = 1.0,
  RADIUS = 0.3,
  EYE_L = 0.45, // lying down
  LOW = 0.6;
const SPEED = { walk: 3.5, sprint: 5.7, crouch: 1.7, ads: 1.95 },
  SIDE = 0.88, // sidesteps, and backwards
  BACK = 0.72,
  FALL = 15; // gravity, a little more than there is: jumps are short and land hard
const push = { ax: 0, az: 0 }, // what his legs are doing right now
  knee = { x: 0, v: 0 },
  hip = { x: 0, v: 0 },
  way = { x: 0, z: 0 };
const kick = { p: 0, y: 0, tp: 0, ty: 0, last: -9, rest: 0.1, back: 1 },
  land = { x: 0, v: 0 },
  nod = { x: 0, v: 0 },
  roll = { x: 0, v: 0 },
  // a step up, or a corner brushed: his feet are there at once, his eyes follow in a moment
  rise = { x: 0, v: 0 },
  bx = { x: 0, v: 0, was: 0 },
  bz = { x: 0, v: 0, was: 0 };
const still = () => (settings.reduceMotion ? 0.3 : 1);
let stride = 0,
  vaulting = null,
  airT = 0,
  fallV = 0,
  spect = null,
  spectI = 0,
  deadT = 0,
  sprintLock = 0,
  height = STAND,
  bobT = 0,
  lastTouchAim = 0;
const LOW_WORK = { revive: 1, plant: 1, defuse: 1 };
const DOWN_KEYS = ['jump', 'swap', 'melee', 'gadget', 'gadgetNext', 'drone', 'alt'];

// The first 20 seconds. Attackers stay in a small circle at the staging point, defenders at the house. Both edges are soft: steps outward
// get shorter and shorter, everything else stays free. `P.edge` 0..1 = how close to it he is (the marks on the ground light up).
export const STAGE_R = 4.2;
function leash(P, dt) {
  let nx, nz, d;
  if (P.safe) {
    nx = P.pos.x - P.home.x;
    nz = P.pos.z - P.home.z;
    d = Math.hypot(nx, nz) - STAGE_R;
  } else {
    const F = G.world.layout.footprint;
    if (!F || P.op?.team !== 'defend') return;
    const m = 1.9;
    nx = P.pos.x - clamp(P.pos.x, F.min[0], F.max[0]);
    nz = P.pos.z - clamp(P.pos.z, F.min[1], F.max[1]);
    d = Math.hypot(nx, nz);
    if (d < 0.01) return void (P.edge = 0);
    d -= m;
  }
  P.edge = clamp(1 + d / 1.8, 0, 1);
  const l = Math.hypot(nx, nz) || 1,
    out = (P.vel.x * nx + P.vel.z * nz) / l;
  if (out <= 0 || d < -1.3) return;
  const k = d >= 0 ? 1 : (d + 1.3) / 1.3,
    cut = out * k * k + (d > 0.02 ? Math.min(d * 6, 2) : 0);
  P.vel.x -= (nx / l) * cut;
  P.vel.z -= (nz / l) * cut;
  if (d > -0.25 && !(P.stageT > G.time)) {
    P.stageT = G.time + 5;
    G.hud.toast(P.safe ? 'Hold here until the start' : `Stay with the ${G.map.words.it} until they move`, 'warn');
  }
}
export const player = {
  pos: new V(0, 0, 8),
  eye: new V(0, 1.62, 8),
  vel: new V(),
  yaw: 0,
  pitch: 0,
  ads: 0,
  speed: 0,
  crouch: 0,
  sprint: false,
  grounded: true,
  lean: 0,
  alive: true,
  op: null,
  busy: null,
  spreadMul: 1,
  fovMul: 1,
  baseFov: 74,
  control: true,
  stunned: 0,
  flashed: 0,
  slowMul: 1,
  plate: 0,
  safe: false,
  get vaulting() {
    return !!vaulting;
  },
  edge: 0,
  home: null,
  stepOff: 0,
  bob: 0,
  bobY: 0,
  view: 'player',
  effort: 0, // 0 rested, 1 out of breath
  accF: 0, // how hard he speeds up, forward and to the right, metres per second squared
  accR: 0,
  roll: 0, // how far the head tips with a sidestep, a vault, a crawl
  low: 0, // 1 = eye on the floor
  get downed() {
    return !!this.op?.downed;
  },
  /** rest: seconds until his arms bring it down again, n: which round of the burst this is */
  recoil(dp, dy, rest = 0.1, n = 1) {
    if (this.downed) {
      dp *= 1.5;
      dy *= 1.5;
    }
    kick.tp += dp;
    kick.ty += dy;
    kick.last = G.time;
    kick.rest = rest;
    kick.back = back(n, G.input.touch);
  },
  shake(a) {
    G.cam3.shake(a * 0.8);
  },
  /** from his eyes to what the dot is on */
  forward(out = new V()) {
    const A = G.aim;
    if (A && this.alive && this.view === 'player' && this.op && out.copy(A.exact).sub(this.eye).lengthSq() > 0.09) return out.normalize();
    const cp = Math.cos(this.viewPitch),
      sp = Math.sin(this.viewPitch);
    return out.set(-Math.sin(this.viewYaw) * cp, sp, -Math.cos(this.viewYaw) * cp);
  },
  viewYaw: 0,
  viewPitch: 0,
  place(p, yaw) {
    this.pos.set(p[0] ?? p.x, p[1] ?? p.y, p[2] ?? p.z);
    this.vel.set(0, 0, 0);
    this.yaw = yaw || 0;
    this.pitch = 0;
    this.crouch = 0;
    this.lean = 0;
    this.alive = true;
    this.busy = null;
    this.stunned = 0;
    this.flashed = 0;
    this.slowMul = 1;
    this.plate = 0;
    this.home = this.pos.clone();
    this.edge = this.stageT = 0;
    this.stepOff = 0;
    this.low = 0;
    this.effort = this.accF = this.accR = 0;
    push.ax = push.az = knee.x = knee.v = hip.x = hip.v = 0;
    rise.x = rise.v = bx.x = bx.v = bx.was = bz.x = bz.v = bz.was = 0;
    vaulting = null;
    deadT = 0;
    this.skipFall = false;
    spect = null;
    kick.p = kick.y = kick.tp = kick.ty = 0;
    height = STAND;
    G.cam3?.snap();
    G.aim?.reset();
    const I = G.input;
    if (I.toggles) {
      I.toggles.crouch = false;
      I.toggles.ads = false;
    }
    I.leanDir = 0;
  },
  // take view input. Also used by the drone.
  readLook(mult = 1, gmul = mult) {
    const I = G.input,
      g = I.gyro;
    const a = I.look.x * mult + (g ? g.x * gmul : 0),
      b = I.look.y * mult + (g ? g.y * gmul : 0);
    I.look.x = I.look.y = 0;
    if (g) g.x = g.y = 0;
    return [a, b];
  },
  update(dt) {
    const I = G.input,
      T = I.toggles || {},
      P = this;
    P.flashed = Math.max(0, P.flashed - dt);
    P.stunned = Math.max(0, P.stunned - dt);
    if (!P.alive) return this.spectate(dt);
    if (P.view === 'drone') {
      P.speed = 0;
      P.sprint = false;
      if (P.op) copyOp(P);
      return;
    }
    if (P.safe) {
      if (I.held) I.held.fire = false;
      T.ads = false;
      for (const k of ['fire', 'melee', 'swap', 'reload']) I.pressed(k);
    } // weapons safe before the breach
    const dn = P.downed;
    P.spreadMul = dn ? 1.8 : 1;
    P.low = clamp(P.low + (dn ? dt / 0.5 : -dt / 1.0), 0, 1);
    if (dn) {
      for (const k of DOWN_KEYS) if (I.pressed(k) && k === 'gadget') G.downed.call();
      I.queueJump = false;
      I.leanDir = 0;
      T.crouch = false;
    }
    // ---- look, with recoil bookkeeping: pulling down against the kick consumes it instead of fighting the recovery
    const zoom = lerp(1, 1 / Math.pow(Math.max(1, G.gun.zoom || 1.25), 0.85), P.ads); // the glass magnifies, the room round it does not: a little less slow than the glass alone would ask for
    const lk = zoom * (P.stunned > 0 ? 0.45 : 1);
    let [lx, ly] = P.readLook(lk * aimAssist(dt, I), lk);
    P.yaw += lx;
    if (ly < 0 && kick.tp > 0) {
      const eat = Math.min(kick.tp, -ly);
      kick.tp -= eat;
      kick.p -= Math.min(kick.p, eat);
      ly += eat;
    }
    P.pitch = clamp(P.pitch + ly, -1.4, 1.4);
    if (dn) lying(P, dt);
    else P.beyond = off0 = 0;
    const idle = G.time - kick.last;
    if (idle > kick.rest) {
      // he brings most of it back down himself; the rest is where he looks now
      const k = 1 - Math.exp(-dt * 7),
        p = kick.tp * k,
        y = kick.ty * k,
        keep = 1 - kick.back;
      kick.tp -= p;
      kick.ty -= y;
      kick.p -= p * keep;
      kick.y -= y * keep;
      P.pitch = clamp(P.pitch + p * keep, -1.4, 1.4);
      P.yaw += y * keep;
    }
    kick.p = damp(kick.p, kick.tp, 52, dt);
    kick.y = damp(kick.y, kick.ty, 52, dt);
    P.viewYaw = P.yaw + kick.y + (P.swayX || 0);
    P.viewPitch = clamp(P.pitch + kick.p + (P.swayY || 0), -1.45, 1.45);
    if (dn) {
      // one shaking hand
      P.viewYaw += (Math.sin(G.time * 1.3) + Math.sin(G.time * 3.1 + 1) * 0.35) * 0.011 * P.low;
      P.viewPitch += (Math.sin(G.time * 1.7 + 2) + Math.sin(G.time * 3.7) * 0.35) * 0.009 * P.low;
    }
    // ---- stance
    const canStand = !blockedAbove(P);
    const wantC = T.crouch || dn || vaulting || LOW_WORK[P.busy] || (P.crouch > 0.5 && !canStand) ? 1 : 0;
    {
      const [ks, kd] = wantC ? STANCE.crouch : STANCE.stand;
      if (Math.abs(knee.x - P.crouch) > 0.06) knee.x = P.crouch; // somebody else has put him there
      spring(knee, wantC, ks, kd, dt);
      P.crouch = clamp(knee.x, 0, 1);
      if (!wantC && P.crouch < 0.006 && Math.abs(knee.v) < 0.1) P.crouch = 0;
    }
    height = dn ? LOW : lerp(STAND, CROUCH, P.crouch);
    const mv = P.control && !P.busy && !P.op?.upset ? I.move : { x: 0, y: 0 },
      mag = Math.min(1, Math.hypot(mv.x, mv.y));
    P.sprint =
      !!(I.held?.sprint && mv.y > 0.55 && !dn && P.crouch < 0.3 && P.grounded && !I.held.fire && G.time > sprintLock && P.stunned <= 0) ||
      (P.sprint && !P.grounded);
    if (P.sprint && T.ads) T.ads = false;
    if (I.held?.fire) sprintLock = G.time + 0.25;
    if (P.sprint) I.leanDir = 0;
    const stats = G.gun.stats || {},
      mm = stats.moveMul ?? 1;
    let sp = P.sprint ? SPEED.sprint : lerp(SPEED.walk, SPEED.crouch, P.crouch);
    sp = lerp(sp, Math.min(sp, SPEED.ads), P.ads) * mm * PACE * P.slowMul * (P.stunned > 0 ? 0.6 : 1);
    const act = dn ? P.op?.human?.anim?.act : null;
    if (dn) sp = (act?.go ?? 0) * (act?.pull ?? 1) * P.slowMul; // pull, rest, pull: src/dw/motion/crawl.js
    if (!dn && mag > 0.05) sp *= lerp(1, mv.y < 0 ? lerp(SIDE, BACK, clamp(-mv.y / mag, 0, 1)) : SIDE, mv.y < 0 ? 1 : Math.abs(mv.x) / (Math.abs(mv.x) + mv.y + 1e-4));
    f.set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
    r.set(-f.z, 0, f.x);
    want.copy(f).multiplyScalar(mv.y).addScaledVector(r, mv.x);
    if (want.lengthSq() > 1) want.normalize();
    want.multiplyScalar(sp);
    way.x = P.vel.x;
    way.z = P.vel.z;
    if (P.grounded) walk(P.vel, want.x, want.z, push, BODY.player, dn ? 0.6 : clamp(1 - (1 - mm) * 1.6, 0.6, 1.1) * (P.stunned > 0 ? 0.7 : 1), dt);
    else {
      P.vel.x = damp(P.vel.x, want.x, 1.6, dt);
      P.vel.z = damp(P.vel.z, want.z, 1.6, dt);
      push.ax = push.az = 0;
    }
    if (dt > 0) {
      const ax = (P.vel.x - way.x) / dt,
        az = (P.vel.z - way.z) / dt;
      P.accF = damp(P.accF, ax * f.x + az * f.z, 18, dt);
      P.accR = damp(P.accR, ax * r.x + az * r.z, 18, dt);
    }
    // a sprint is felt in the arms for a while
    P.effort = clamp(P.effort + (P.sprint && P.speed > 2 ? dt / 7 : -dt / (P.crouch > 0.5 || mag < 0.05 ? 6 : 10)), 0, 1);
    // ---- vault / jump
    if (P.fly) {
      soar(P, mv, dt);
    } else if (vaulting) {
      doVault(P, dt);
    } else {
      const v = P.grounded && mv.y > 0.2 && !P.busy && !dn ? G.world.vault?.(P.pos, P.yaw, height) : null;
      P.canVault = v;
      if (P.control && !P.busy && (I.pressed('jump') || I.queueJump)) {
        I.queueJump = false;
        if (v) {
          startVault(P, v);
        } else if (T.crouch) {
          T.crouch = false;
        } else if (P.grounded) {
          P.vel.y = 4.3;
          P.grounded = false;
          G.emit('footstep', { op: P.op, own: true, pos: P.pos, surface: P.surface || 'wood', loud: 0.7 });
        }
      }
      if (!P.grounded) P.vel.y -= FALL * (G.grav ?? 1) * dt;
      else if (P.vel.y <= 0) P.vel.y = -0.5;
      fallV = Math.min(fallV, P.vel.y);
      const y0 = P.pos.y,
        x0 = P.pos.x,
        z0 = P.pos.z;
      if (G.match.phase === 'prep') leash(P, dt);
      if (P.grounded && !dn) G.room?.step(P.op, P.vel);
      const res = G.world.moveCapsule(P.pos, RADIUS, height, P.vel, dt, { step: dn ? 0.26 : 0.38 });
      {
        const dy = P.pos.y - y0;
        if (P.grounded && res.grounded && Math.abs(dy) > 0.004 && Math.abs(dy) < 0.45) rise.x = clamp(rise.x - dy, -0.45, 0.45);
        spring(rise, 0, 225, 30, dt);
        P.stepOff = rise.x;
        // stopped short by something: the head goes on for a hand's breadth and is caught softly
        if (dt > 0 && dt < 0.06) {
          const ax = (P.pos.x - x0) / dt,
            az = (P.pos.z - z0) / dt,
            lx = bx.was - ax,
            lz = bz.was - az,
            l = Math.hypot(lx, lz),
            own = 18 * dt; // m/s: what his legs can change in this time
          if (l > own && l < 9) {
            bx.v += lx * (1 - own / l);
            bz.v += lz * (1 - own / l);
          }
          bx.was = ax;
          bz.was = az;
        }
        spring(bx, 0, 520, 45.6, dt);
        spring(bz, 0, 520, 45.6, dt);
      }
      const was = P.grounded;
      P.grounded = !!res.grounded;
      if (res.surface) P.surface = res.surface;
      if (P.grounded) {
        if (!was && airT > 0.12) {
          land.v -= clamp(-fallV * 0.085, 0.06, 0.8);
          P.vel.x *= 0.62; // the knees take it, and most of his way with it
          P.vel.z *= 0.62;
          G.emit('footstep', { op: P.op, own: true, pos: P.pos, surface: P.surface || 'wood', loud: 1, land: true });
          if (fallV < -10) G.ops.damage(P.op, { amount: (-fallV - 9.5) * 9, zone: 'leg', dir: up, shooter: null, fall: true });
        }
        airT = 0;
        fallV = 0;
      } else airT += dt;
      if (P.pos.y < -12) {
        P.pos.y = 0.2;
        P.vel.set(0, 0, 0);
      }
    }
    P.speed = Math.hypot(P.vel.x, P.vel.z);
    // ---- lean, eased and stopped by walls
    let ln = P.sprint ? 0 : clamp(I.leanDir || 0, -1, 1);
    let most = 1; // how far the head may be out right now: walking past a door frame while leaning, easing back is too slow
    const side = Math.sign(ln || P.lean);
    if (side && P.crouch < 2 && (ln || Math.abs(P.lean) > 0.02)) {
      dirv.copy(r).multiplyScalar(side);
      // here, and where he will be in a moment, so that he is already back when the frame comes
      for (const ahead of [0, 0.07, 0.15]) {
        tmp.copy(P.pos).addScaledVector(P.vel, ahead);
        tmp.y += lerp(EYE_S, EYE_C, P.crouch);
        const h = G.world.raycast(tmp, dirv, 0.62, {});
        if (!h) continue;
        const k = clamp((h.dist - 0.16) / 0.42, 0, 1);
        if (!ahead) most = k;
        if (ln) ln = side * Math.min(Math.abs(ln), k);
      }
    }
    {
      const [ks, kd] = Math.abs(ln) < Math.abs(P.lean) ? STANCE.unlean : STANCE.lean;
      if (Math.abs(hip.x - P.lean) > 0.02) hip.x = P.lean;
      spring(hip, ln, ks, kd, dt);
      if (Math.abs(hip.x) > most) {
        hip.x = side * most;
        hip.v = 0;
      }
      P.lean = clamp(hip.x, -1, 1);
      P.leanV = hip.v;
    }
    // ---- footsteps and bob
    if (P.grounded && P.speed > (dn ? 0.2 : 0.6)) {
      stride += P.speed * dt;
      const len = dn ? 0.55 : P.sprint ? 1.35 : P.crouch > 0.5 ? 0.85 : 1.0;
      bobT += ((P.speed * dt) / len) * Math.PI;
      const hm = P.op?.human,
        lc = hm?.anim?.loco;
      // his head goes with his own boots: lowest when one of them has just come down
      if (lc?.moving && !dn) {
        const d = (lc.phase - 0.07) * 2 * Math.PI - bobT;
        bobT += Math.atan2(Math.sin(d), Math.cos(d)) * (1 - Math.exp(-5 * dt));
      }
      if (stride > len * 1.4 || (stride > len * 0.45 && hm?.step)) {
        if (hm) hm.step = false;
        stride = 0;
        if (!dn) {
          const hard = clamp(P.speed / 4.4, 0.25, 1.1) * (P.crouch > 0.5 ? 0.6 : 1) * (1 - P.ads * 0.6);
          land.v -= 0.16 * hard * still();
          P.tread = hard; // src/tps/eyes.js: the gun feels it too
        }
        G.emit('footstep', {
          op: P.op,
          own: true,
          pos: P.pos,
          surface: P.surface || 'wood',
          loud: dn ? 0.12 : P.sprint ? 1 : P.crouch > 0.5 ? 0.18 : P.ads > 0.5 ? 0.3 : 0.55,
        });
      }
    }
    const ba = clamp(P.speed / PACE / 5.5, 0, 1) * (1 - P.ads * 0.74) * (P.grounded ? 1 : 0);
    P.bob = damp(P.bob, ba, 6, dt);
    P.bobT = bobT;
    spring(land, 0, 112, 13.5, dt);
    spring(roll, clamp(-(P.vel.x * r.x + P.vel.z * r.z) * 0.0036 - P.accR * 0.0011, -0.024, 0.024), 62, 11.5, dt);
    spring(nod, clamp(-P.accF * 0.0021, -0.026, 0.026), 70, 12, dt);
    // ---- eye
    P.eye.copy(P.pos);
    const lw = P.low * P.low * (3 - 2 * P.low),
      crawl = dn ? (act?.mov ?? 0) * lw * still() : 0, // his chest comes up with every pull and goes down again
      heave = act?.pull ? (act.pull - 0.35) / 1.55 : 0,
      rock = act?.ph != null ? Math.sin(act.ph * 2 * Math.PI) : 0,
      over = act?.over ? Math.sin(Math.PI * clamp((act.back - 0.08) / 0.7, 0, 1)) * lw * (0.35 + 0.65 * still()) : 0; // half way over: his cheek is on the floor
    P.eye.y += lerp(lerp(EYE_S, EYE_C, P.crouch), EYE_L + (P.sat = act?.hand ? damp(P.sat || 0, act.back, 9, dt) : 0) * 0.27, lw) + land.x * (1 - lw * 0.7) + P.stepOff + (heave * 0.055 - 0.035) * crawl - over * 0.2 - (0.5 + 0.5 * Math.cos(2 * bobT)) * 0.034 * P.bob * still() * (1 - lw);
    P.eye.addScaledVector(r, rock * 0.03 * crawl + P.lean * 0.42 + Math.sin(bobT) * 0.019 * P.bob * still());
    P.eye.addScaledVector(f.set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)), nod.x * still()); // the head is the last to start and the last to stop
    P.eye.y -= Math.abs(P.lean) * 0.07;
    P.eye.x += clamp(bx.x, -0.06, 0.06);
    P.eye.z += clamp(bz.x, -0.06, 0.06);
    P.roll = roll.x * (0.4 + 0.6 * still()) + Math.sin(bobT + 0.5) * 0.0042 * P.bob * still() + lw * 0.06 + rock * 0.045 * crawl + (P.over = damp(P.over || 0, over * (act?.dir || 1) * 0.6, 14, dt)) + Math.sin(P.low * Math.PI) * 0.09;
    if (P.op) copyOp(P);
  },
  /** a camera of its own (drone). Everything with a body in it is src/tps/camera.js */
  applyCamera(dt, eye, yaw, pitch, rl) {
    G.cam3.free(dt, eye, yaw, pitch, rl, this.baseFov);
  },
  die(e) {
    this.alive = false;
    deadT = 0;
    this.view = 'player';
    this.deadDir = e?.dir ? Math.atan2(-e.dir.x, -e.dir.z) : this.yaw;
    this.killer = e?.shooter || null;
    G.gun.hide?.(true);
  },
  spectate(dt) {
    deadT += dt;
    const I = G.input;
    if (deadT < 2.2 && !this.skipFall) {
      this.spectating = null; // the camera stays with his own body
      I.look.x = I.look.y = 0;
      return;
    }
    const mates = G.ops.list.filter(o => o.team === this.op?.team && standing(o) && !o.isPlayer && !o.civ);
    if (!mates.length) {
      this.spectating = null;
      return;
    }
    if (I.pressed('fire') || I.pressed('swap') || !standing(spect)) {
      if (standing(spect)) spectI++;
      spect = mates[spectI % mates.length];
      this.viewYaw = spect.yaw;
      this.viewPitch = -0.08;
    }
    this.spectating = spect;
    const [lx, ly] = this.readLook();
    this.viewYaw += lx;
    this.viewPitch = clamp(this.viewPitch + ly, -1.2, 1.0);
  },
};
/** the sandbox: through the air and through walls, the way he looks */
function soar(P, mv, dt) {
  const I = G.input,
    up = (I.key?.('Space') ? 1 : 0) - (I.toggles.crouch ? 1 : 0),
    s = I.held.sprint ? 13 : 5.5;
  if (I.pressed('jump')) P.vel.y += 5; // a tap on the phone's button is a hop up
  P.canVault = null;
  P.forward(tmp);
  want.copy(tmp).multiplyScalar(mv.y).addScaledVector(r, mv.x);
  want.y += up;
  if (want.lengthSq() > 1) want.normalize();
  P.vel.lerp(want.multiplyScalar(s), 1 - Math.exp(-7 * dt));
  P.pos.addScaledVector(P.vel, dt);
  P.pos.y = clamp(P.pos.y, -3.4, 30);
  P.grounded = false;
  airT = 0;
  fallV = 0;
}
/* On the floor he sees what his neck and back allow, and his body has to come round for the rest: it does (src/dw/motion/crawl.js), as fast as a man
   on his elbows can, and his view is held back until then. What he aims at is what everybody else sees him aim at.
   P.beyond: how far he looks past where his gun can go, right after a fall for instance: no shot until he has turned */
let off0 = 0;
function lying(P, dt) {
  const c = P.op?.human,
    st = c?.state;
  if (!c || c.body.light || (st !== 'crawl' && st !== 'down')) {
    P.beyond = 1; // still falling
    off0 = 9;
    return;
  }
  const at = wrapAngle(c.body.facing() - Math.PI),
    o = wrapAngle(P.yaw - at),
    most = Math.max(LOOK, Math.min(off0, Math.PI)),
    k = clamp(o, -most, most);
  const A = c.anim.act;
  if (st === 'down' || A?.over) {
    // rolling over: his head is free, his gun is not
    P.beyond = 1;
    off0 = 9;
  } else {
    P.yaw += k - o;
    off0 = Math.abs(k);
    P.beyond = Math.max((c.body.sure || 0) < 0.85 ? 0.01 : 0, off0 - REACH - 0.12); // and not before the gun is up
  }
  const back = A?.back > 0.5,
    p = clamp(P.pitch, back ? -0.75 : -0.6, back ? 1.2 : 0.8);
  P.pitch = damp(P.pitch, p, 10, dt);
}
function copyOp(P) {
  const o = P.op;
  o.pos.copy(P.pos);
  o.eye.copy(P.eye);
  o.yaw = P.viewYaw;
  o.pitch = P.viewPitch;
  o.crouch = P.crouch;
  o.vel?.copy?.(P.vel);
  o.lean = P.lean;
}
function blockedAbove(P) {
  if (P.crouch < 0.2) return false;
  tmp.copy(P.pos);
  tmp.y += 0.9;
  const h = G.world.raycast(tmp, up, STAND - 0.88, {});
  return !!h;
}
function startVault(P, v) {
  vaulting = { from: P.pos.clone(), to: v.to.clone(), top: v.top, t: 0, dur: v.kind === 'vault' ? 0.64 : 0.78, kind: v.kind };
  P.vel.set(0, 0, 0);
  G.gun.vault?.(vaulting.dur);
  G.emit('vault', { op: P.op, own: true, pos: P.pos });
}
function doVault(P, dt) {
  const v = vaulting;
  v.t += dt / v.dur;
  const t = Math.min(1, v.t),
    h = t < 0.5 ? Math.sin(t * Math.PI) : 1 - (1 - Math.sin(t * Math.PI));
  const base = lerp(v.from.y, v.to.y, t),
    peak = Math.max(v.top - 0.15, base);
  P.pos.lerpVectors(v.from, v.to, t * t * (3 - 2 * t));
  P.pos.y = base + (peak - base) * h;
  land.v += dt * -0.2;
  roll.v += Math.sin(t * Math.PI) * dt * 1.5;
  if (t >= 1) {
    P.pos.copy(v.to);
    const F = f.set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
    P.vel.copy(F).multiplyScalar(2.2);
    P.grounded = false;
    vaulting = null;
    land.v -= 0.15;
  }
}
// ---- aim assist for thumbs, on glass and on a stick: slows the look near a visible enemy, with a light rotational pull while moving or firing
const aim = new V(),
  toT = new V(),
  head = new V();
let aaVis = false,
  aaT = 0,
  aaOp = null;
function aimAssist(dt, I) {
  const set = I.settings || {};
  const stick = I.device === 'pad';
  if (!(I.touch ? set.aimAssist !== false : stick && set.padAssist !== false) || !G.ops.list) return 1;
  const P = player;
  aim.set(0, 0, -1).applyQuaternion(G.camera.quaternion);
  let best = null,
    bs = 0.13; // ~7.5 degrees
  for (const o of G.ops.list) {
    if (!o.alive || o.team === P.op?.team || o === P.op) continue;
    toT.copy(o.pos);
    toT.y += o.downed ? 0.28 : o.crouch > 0.5 ? 0.75 : 1.2;
    toT.sub(G.camera.position);
    const d = toT.length();
    if (d > 28) continue;
    toT.divideScalar(d);
    const ang = Math.acos(clamp(toT.dot(aim), -1, 1)) - 0.22 / d;
    if (ang < bs - (o.downed ? 0.05 : 0)) {
      bs = ang;
      best = o;
    }
  }
  aaT -= dt;
  if (best !== aaOp || aaT <= 0) {
    aaOp = best;
    aaT = 0.12;
    if (best) {
      head.copy(best.pos);
      head.y += best.downed ? 0.35 : 1.35;
      aaVis = G.world.los(P.eye, head) && !G.gadgets.smokeBlocks(P.eye, head);
    }
  }
  if (!best || !aaVis) return 1;
  const k = 1 - bs / 0.13,
    active = Math.hypot(I.move.x, I.move.y) > 0.1 || Math.abs(I.look.x) > 0 || I.held.fire;
  if (active) {
    toT.copy(best.pos);
    toT.y += best.downed ? 0.28 : 1.18;
    toT.sub(G.camera.position);
    const ty = Math.atan2(-toT.x, -toT.z),
      tp = Math.atan2(toT.y, Math.hypot(toT.x, toT.z));
    let dy = ty - P.viewYaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const pull = (P.ads > 0.5 ? 2.6 : 1.4) * (stick ? 0.6 : 1) * k * dt; // a stick needs less help than a thumb on glass
    P.yaw += dy * pull;
    P.pitch += (tp - P.viewPitch) * pull * 0.6;
  }
  return 1 - 0.42 * k;
}
G.on('shake', e => player.shake(e.amount));
G.on('explosion', e => {
  const d = G.camera.position.distanceTo(e.pos),
    k = clamp(1 - d / ((e.radius || 3) * 5), 0, 1);
  player.shake(k * 0.9 * (e.power ?? 1));
});
G.on('playerHurt', e => {
  player.shake(clamp((e.amount || 10) / 90, 0.12, 0.4));
  if (e.dir) {
    P_kick(e);
  }
});
function P_kick() {
  kick.p += (Math.random() - 0.3) * 0.012;
  kick.y += (Math.random() - 0.5) * 0.012;
}
G.on('opKilled', e => {
  if (e.op?.isPlayer) player.die(e);
});
