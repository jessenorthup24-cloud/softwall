// What the game says about a man (down, being picked up, vaulting, leaning, kneeling over something) turned into what his body does, and the
// other way round: when the body is thrown about, the operator's place in the house follows it, never through a wall.
import * as THREE from 'three';
import { G, clamp, damp, lerp, smooth } from '../core/ctx.js';
import { G as D } from '../dw/core/ctx.js';
import { S } from '../dw/core/pose.js';
import { crouch } from './crouch.js';
import { bend, armTo, legTo, handQ } from '../dw/physics/reflex.js';
const V = THREE.Vector3,
  dv = new V(),
  hf = new THREE.Quaternion(),
  cf = new THREE.Quaternion(),
  PI = Math.PI,
  OWN = { stumble: 1, falling: 1, down: 1, getup: 1, dead: 1 }, // the body decides where he is
  OUT = { falling: 1, down: 1, getup: 1 },
  hq = [0, 0, 0, 1],
  fq = [0, 0, 0, 1];
export const RISE = 1.75; // seconds from the floor to his feet when a mate pulls him up

// ---------------------------------------------------------------- down and up
export function goDown(op, h, wake) {
  const c = op.human,
    b = c?.body;
  if (!b) return;
  wake(c, 1e9);
  b.pinned = true;
  b.kneelNo = true;
  c.rise = 0;
  if (h?.dir && h.dir.lengthSq() > 1e-6) b.push([h.dir.x, 0.05, h.dir.z], h.blast ? 60 : 16);
  if (b.st === 'up' || b.st === 'stumble') {
    // the blow and the way he was going decide how he falls: hit from the front he sits down on his back, his legs out before him; hit from behind, or
    // running, he goes over his knees onto his front
    const v = op.isPlayer ? G.player.vel : op.vel,
      k = h?.blast ? 1.6 : 1,
      d = h?.dir && h.dir.lengthSq() > 1e-6 ? h.dir : null,
      l = d ? Math.hypot(d.x, d.z) || 1 : 1;
    b.goDown((d ? (d.x / l) * k : 0) + (v?.x || 0) * 0.42, (d ? (d.z / l) * k : 0) + (v?.z || 0) * 0.42);
  }
}
export function getUp(op) {
  const c = op.human,
    b = c?.body;
  if (!b) return;
  b.pinned = false;
  for (const s of ['L', 'R']) {
    b.vitals.leg[s] = Math.max(b.vitals.leg[s], 0.8);
    b.vitals.arm[s] = Math.max(b.vitals.arm[s], 0.7);
  }
  b.vitals.torso = Math.max(b.vitals.torso, 0.7);
  c.hot = D.time + 4;
  c.rise = RISE;
  if (b.st === 'crawl') c.anim.crawl(false);
  if (b.st !== 'up') {
    b.h.slack();
    b.getup();
  }
}
const JOBS = { revive: 1, plant: 1, defuse: 1 };
/** down on one knee beside the wounded or the device, up again when the work is done */
export function kneel(c, wake) {
  const b = c.body,
    on = JOBS[c.op.job] === 1 && !c.op.downed && c.op.alive;
  if (on && !c.kn) {
    if (b.st !== 'up' || b.knee) return;
    if (Math.hypot(c.drive.vx, c.drive.vz) > 0.35) return;
    wake(c, 1);
    if (b.fresh) return; // muscles first, the next frame does the rest
    c.kn = true;
    b.kneelDown('R', { hold: 1e9, bow: 0.12 });
  } else if (c.kn) {
    if (!b.knee) c.kn = false;
    else if (!on) {
      c.kn = false;
      b.knee.hold = Math.max(0, b.knee.t - b.knee.drop);
      b.knee.up = 0.75;
    } else c.hot = D.time + 1;
  }
}
// ---------------------------------------------------------------- where he is
/** after the ticks of a frame: a body that was thrown takes its operator along */
export function follow(c, dt) {
  const op = c.op,
    st = c.state;
  op.upset = op.alive && !!OUT[st] && !(op.downed && st !== 'falling');
  if (!op.alive) {
    const p = c.pose.wp;
    if (!c.asleep && Number.isFinite(p[0] + p[2])) op.pos.set(p[0], c.root.y, p[2]);
    return;
  }
  const P = op.isPlayer ? G.player : null,
    pos = P ? P.pos : op.pos,
    q = c.drive;
  // knocked back a step: the man goes, his legs catch up
  if (dt > 0 && (q.kx || q.kz)) {
    if (OWN[st] || c.body.knee || op.vault) q.kx = q.kz = 0;
    else {
      dv.set(q.kx, op.grounded === false ? 0 : -0.5, q.kz);
      G.world.moveCapsule(pos, P ? 0.3 : 0.27, 1.6, dv, dt, { step: 0.3 });
      if (P) op.pos.copy(P.pos);
      const f = Math.exp(-6 * dt);
      q.kx *= f;
      q.kz *= f;
      if (Math.hypot(q.kx, q.kz) < 0.05) q.kx = q.kz = 0;
    }
  }
  // nobody who is down stands about
  if (op.downed && (st === 'up' || st === 'stumble') && !c.body.light) {
    c.body.pinned = true;
    c.body.goDown();
    return;
  }
  // never lose anybody: a body that has left its man is brought back to him
  const o = c.body.h.o,
    off = Math.hypot(o[0] - pos.x, o[1] - pos.y - 0.6, o[2] - pos.z);
  if (!c.body.light && !(off < 3.5)) {
    c.root.x = pos.x;
    c.root.y = pos.y;
    c.root.z = pos.z;
    c.anim.warp();
    if (c.body.st === 'falling' || c.body.st === 'stumble') c.body.set('up');
    c.body.fresh = true;
    q.kx = q.kz = 0;
    return;
  }
  if (!OWN[st] && !c.body.knee) return;
  // his hips have their own place, a little behind the point he looks from (stand() in index.js)
  const sx = c.sx || 0,
    sz = c.sz || 0,
    x = c.root.x - sx - pos.x,
    z = c.root.z - sz - pos.z,
    l = Math.hypot(x, z);
  if (l < 0.004 || !(dt > 0)) return;
  const k = Math.min(1, 7 / (l / dt));
  dv.set((x / dt) * k, op.grounded === false ? -4 : -0.5, (z / dt) * k);
  G.world.moveCapsule(pos, P ? 0.3 : 0.27, op.downed || OUT[st] ? 0.55 : 1.6, dv, dt, { step: 0.3 });
  if (P) op.pos.copy(P.pos);
  const d = c.drive;
  d.px = d.x = pos.x + sx;
  d.pz = d.z = pos.z + sz;
  // the wall held him: so it holds the body
  const ex = c.root.x - sx - pos.x,
    ez = c.root.z - sz - pos.z,
    e = Math.hypot(ex, ez);
  if (e > 0.6) {
    c.root.x -= (ex * (e - 0.6)) / e;
    c.root.z -= (ez * (e - 0.6)) / e;
  }
}
// ---------------------------------------------------------------- shape: between the animation and the gun
const J = {};
export function extra(c, dt) {
  const op = c.op,
    p = c.target,
    X = (c.x ||= { lean: 0, air: 0, work: 0, t: 0, fold: 0, down: op.crouch || 0 }),
    st = c.state;
  if (!J.L)
    for (const s of ['L', 'R'])
      J[s] = { hand: S.J['hand' + s] * 3, arm: S.J['arm' + s] * 3, foot: S.J['foot' + s] * 3, thigh: S.J['thigh' + s] * 3, fq: S.J['foot' + s] * 4 };
  if (st !== 'up' && st !== 'kneel') {
    X.lean = X.work = X.down = 0;
    return;
  }
  const yaw = c.root.yaw,
    fx = Math.sin(yaw),
    fz = Math.cos(yaw),
    lx = fz,
    lz = -fx;
  // round the corner: hips out a little, the trunk over them, feet where they were
  X.lean = damp(X.lean, clamp(op.lean || 0, -1, 1), 11, dt);
  const over =
    Math.abs(X.lean) > 0.02 && st === 'up'
      ? () => {
          const w = op.yaw + PI,
            rx = -Math.cos(w),
            rz = Math.sin(w), // his right, seen from above
            ax = Math.sin(w),
            az = Math.cos(w),
            k = X.lean;
          p.p[0] += rx * k * 0.17;
          p.p[1] -= Math.abs(k) * 0.035;
          p.p[2] += rz * k * 0.17;
          p.sub(0);
          bend(p, S.J.spine, ax, 0, az, k * 0.1);
          bend(p, S.J.spine1, ax, 0, az, k * 0.16);
          bend(p, S.J.chest, ax, 0, az, k * 0.13);
          bend(p, S.J.neck, ax, 0, az, -k * 0.16);
        }
      : null;
  // properly down behind cover: on one knee, or walking low (crouch.js)
  X.down = damp(X.down || 0, clamp(op.crouch || 0, 0, 1), op.crouch < X.down ? 9 : 16, dt); // a body takes a moment longer than the eyes
  const low = smooth(op.civ ? clamp(op.crouch || 0, 0, 1) : X.down) * (1 - X.air),
    down = low > 0.01 && st === 'up' && !c.body.knee;
  c.stance.low = down ? low : 0;
  if (down && !op.civ) crouch(c, dt, low, over);
  else {
    c.stance.w = c.stance.t = c.stance.k = 0;
    c.stance.on = false;
    if (over) keepFeet(c, over, fx, fz, lx, lz);
    if (down)
      keepFeet(
        c,
        () => {
          p.p[0] -= fx * 0.07 * low;
          p.p[1] -= (0.25 + (c.ed || 0)) * low; // c.ed: until his eyes are where he looks from
          p.p[2] -= fz * 0.07 * low;
          p.sub(0);
          bend(p, S.J.spine, lx, 0, lz, 0.1 * low);
          bend(p, S.J.spine1, lx, 0, lz, 0.13 * low);
          bend(p, S.J.chest, lx, 0, lz, 0.08 * low);
          bend(p, S.J.neck, lx, 0, lz, -0.27 * low);
        },
        fx,
        fz,
        lx,
        lz,
      );
  }
  // off the ground: over a sill, down a hole, a jump. Knees up in front, then feeling for the floor
  const a = c.drive.air;
  X.air = damp(X.air, a ? 1 : 0, a ? 16 : 12, dt);
  if (X.air > 0.02) {
    const up = c.drive.over ? 1 : 0;
    X.fold = damp(X.fold, up, 12, dt);
    const k = X.air,
      f = X.fold;
    if (f > 0.02) {
      p.p[1] -= 0.2 * f * k;
      p.sub(0);
      bend(p, S.J.spine1, lx, 0, lz, 0.32 * f * k);
      bend(p, S.J.chest, lx, 0, lz, 0.2 * f * k);
      bend(p, S.J.neck, lx, 0, lz, -0.35 * f * k);
    }
    for (const s of ['L', 'R']) {
      const g = s === 'L' ? 1 : -1,
        lead = s === 'R' ? 1 : 0,
        t = J[s].thigh,
        F = J[s].foot,
        fwd = lerp(lead ? 0.16 : -0.14, lead ? 0.5 : 0.02, f),
        dn = lerp(0.72 + lead * 0.03, lead ? 0.3 : 0.46, f),
        x = p.wp[t] + fx * fwd + lx * g * 0.04,
        y = p.wp[t + 1] - dn,
        z = p.wp[t + 2] + fz * fwd + lz * g * 0.04;
      footAt(yaw, lerp(0.45, 0.2, f));
      legTo(p, s, lerp(p.wp[F], x, k), lerp(p.wp[F + 1], y, k), lerp(p.wp[F + 2], z, k), fx + lx * g * 0.2, 0.2, fz + lz * g * 0.2, fq);
    }
    p.sub(0);
  }
  // busy hands: over a wounded man, over the device
  const job = JOBS[op.job] === 1;
  X.work = damp(X.work, job ? 1 : 0, job ? 6 : 9, dt);
  c.body.handsBusy.L = Math.max(c.body.handsBusy.L, X.work > 0.3 && job ? 1 : 0);
  if (!job && X.was) c.body.handsBusy.L = 0;
  X.was = job;
  if (X.work > 0.02) {
    X.t += dt;
    const w = smooth(X.work);
    bend(p, S.J.spine1, lx, 0, lz, 0.3 * w);
    bend(p, S.J.chest, lx, 0, lz, 0.22 * w);
    bend(p, S.J.neck, lx, 0, lz, 0.12 * w);
  }
}
/** after the gun has its hands: the free one works */
export function hands(c) {
  const X = c.x;
  if (G.acts || !X || X.work < 0.05 || (c.state !== 'up' && c.state !== 'kneel')) return;
  const p = c.target,
    yaw = c.root.yaw,
    fx = Math.sin(yaw),
    fz = Math.cos(yaw),
    lx = fz,
    lz = -fx,
    t = X.t,
    w = smooth(X.work),
    q = Math.sin(t * 5.2) * 0.5 + Math.sin(t * 8.7) * 0.3,
    r = Math.sin(t * 3.1),
    a = J.L.arm,
    x = p.wp[a] + fx * (0.36 + 0.05 * q) - lx * (0.12 + 0.05 * r),
    z = p.wp[a + 2] + fz * (0.36 + 0.05 * q) - lz * (0.12 + 0.05 * r),
    y = Math.max(c.root.y + 0.14, p.wp[a + 1] - 0.5 + 0.035 * q);
  handQ(hq, 'L', fx * 0.8 - lx * 0.3, -0.5, fz * 0.8 - lz * 0.3, 0, -1, 0);
  armTo(p, 'L', x, y, z, lx - fx * 0.3, -0.4, lz - fz * 0.3, 0.95, hq, w);
  p.fk();
}
/** the hostage: hands behind the head while held and while it is loud, else they swing as they will */
export function scared(c) {
  if (c.state !== 'up') return;
  const op = c.op,
    B = op.brain,
    want = op.held ? 1 : B?.fearT > G.time ? 0.85 : 0;
  c.fear = damp(c.fear || 0, want, want ? 7 : 4, 1 / 60);
  if (c.fear < 0.03) return;
  handsUp(c.target, c.root.yaw, smooth(c.fear), op.held);
}
/** hands behind the head, elbows out. tools/look/shirt.py settles the shirt in this pose too */
export function handsUp(p, yaw, w, held) {
  const fx = Math.sin(yaw),
    fz = Math.cos(yaw),
    H = S.J.head,
    C = S.J.chest * 4;
  bend(p, S.J.neck, fz, 0, -fx, 0.22 * w);
  hf.fromArray(p.wq, H * 4);
  cf.fromArray(p.wq, C);
  const dir = (q, x, y, z) => dv.set(x, y, z).applyQuaternion(q);
  for (const s of ['L', 'R']) {
    const g = s === 'L' ? 1 : -1;
    // nobody gets the hands up there without the shoulders: collar bone and shoulder blade rise and turn back with the arm
    dir(cf, 0, 0, g);
    bend(p, S.J['clav' + s], dv.x, dv.y, dv.z, 0.52 * w);
    dir(cf, 0, g, 0);
    bend(p, S.J['clav' + s], dv.x, dv.y, dv.z, 0.1 * w);
    const [ax, ay, az] = dir(hf, -g * 0.9, 0.36, 0.1).toArray(), // the hands stay on the head wherever it turns
      [bx, by, bz] = dir(hf, 0, -0.1, 1).toArray(),
      [ex, ey, ez] = dir(cf, g, 0.3, -0.2).toArray(); // elbows out to the sides
    handQ(hq, s, ax, ay, az, bx, by, bz);
    dir(hf, g * 0.125, held ? 0.05 : 0.075, -0.085);
    armTo(p, s, p.wp[H * 3] + dv.x, p.wp[H * 3 + 1] + dv.y, p.wp[H * 3 + 2] + dv.z, ex, ey, ez, 0.95, hq, w);
  }
  p.fk();
}
const KF = new Float32Array(14);
function keepFeet(c, f, fx, fz, lx, lz) {
  const p = c.target;
  ['L', 'R'].forEach((s, n) => {
    const o = n * 7,
      F = J[s].foot,
      Q = J[s].fq;
    for (let i = 0; i < 3; i++) KF[o + i] = p.wp[F + i];
    for (let i = 0; i < 4; i++) KF[o + 3 + i] = p.wq[Q + i];
  });
  f();
  ['L', 'R'].forEach((s, n) => {
    const o = n * 7,
      g = n ? -1 : 1;
    for (let i = 0; i < 4; i++) fq[i] = KF[o + 3 + i];
    legTo(p, s, KF[o], KF[o + 1], KF[o + 2], fx + lx * g * 0.16, 0, fz + lz * g * 0.16, fq);
  });
  p.sub(0);
}
function footAt(yaw, pitch) {
  const a = yaw / 2,
    b = pitch / 2,
    sa = Math.sin(a),
    ca = Math.cos(a),
    sb = Math.sin(b),
    cb = Math.cos(b);
  fq[0] = ca * sb;
  fq[1] = sa * cb;
  fq[2] = -sa * sb;
  fq[3] = ca * cb;
}
