// How a man gets low. Standing still he goes down on his right knee, the left foot flat in front of him, sits back on the heel and keeps his back up: the
// steady position a rifleman shoots from. Walking he stays on both feet, knees bent. The trunk has one angle of its own here, it is not the sum of what the
// clip, the aim and the cover each add: that sum used to tip him over, and past the vertical his chest no longer knew which way it faced.
// The game says how high his eyes are (op.eye). His hips go as low as that takes, whatever he does with his back: hips = eyes - what is between them (K.e,
// measured on the finished pose in stand(), index.js). Called by extra() in states.js for everybody but the hostage.
import { G, clamp, damp, lerp, smooth, wrapAngle } from '../core/ctx.js';
import { S, qnlerp } from '../dw/core/pose.js';
import { bend, legTo } from '../dw/physics/reflex.js';
const SOLE = 0.0751, // ankle over a flat foot
  KNEE = 0.086, // knee joint over the floor, pad and all
  TOES = 0.104, // ankle of the rear foot, stretched out behind him
  TILT = 2.4, // that foot, toe down and back
  LOW = 0.36, // lower than this his hips do not go, his heel is there
  BACK = 0.62, // the chest walking crouched, radians forward
  SEAT = 0.32,
  CLEAR = 0.1, // a knee over the floor, on the move
  // kneeling: how far each is turned to the right of where he aims, and bent forward
  SPINE = [
    ['hips', 0.42, 0.12],
    ['spine', 0.4, 0.28],
    ['spine1', 0.35, 0.44],
    ['chest', 0.3, 0.52],
    ['neck', 0.12, 0.2],
  ],
  // from the hips: the front foot ahead and to the left; the rear knee points this far to the right, its foot comes back under him
  AHEAD = 0.4,
  ASIDE = 0.13,
  OUT = 0.72,
  UNDER = 0.2,
  FREE = 0.32, // he turns this far on his knee before the feet follow
  FAR = 1.0; // and this far off he gets up and turns on his feet
const q = [0, 0, 0, 1],
  u = [0, 0, 0, 1],
  foot = new Float32Array(16),
  J = {};
const turn = (o, yaw, pitch) => {
  const sa = Math.sin(yaw / 2),
    ca = Math.cos(yaw / 2),
    sb = Math.sin(pitch / 2),
    cb = Math.cos(pitch / 2);
  o[0] = ca * sb;
  o[1] = sa * cb;
  o[2] = -sa * sb;
  o[3] = ca * cb;
  return o;
};
/** how far forward a joint leans, along `yaw` */
export function pitchOf(p, j, yaw) {
  const w = p.wq,
    i = j * 4,
    x = w[i],
    y = w[i + 1],
    z = w[i + 2],
    r = w[i + 3];
  return Math.atan2(2 * (x * y - r * z) * Math.sin(yaw) + 2 * (y * z + r * x) * Math.cos(yaw), 1 - 2 * (x * x + z * z));
}
export const mkStance = () => ({ w: 0, t: 0, yaw: 0, on: false, e: 0.62, fx: 0, fz: 0, fyaw: 0, sx: 0, sz: 0, syaw: 0, u: 1, az: 0, n: 7, low: 0, flat: true, fy: 0, ky: 0, kx: 0, kz: 0, k: 0 });
const floor = (x, z, y) => G.world.floorAt(x, z, y + 0.4);
/** low: 0..1 how far down. lean(): bends him round a corner, between trunk and legs */
export function crouch(c, dt, low, lean) {
  const K = c.stance,
    op = c.op,
    p = c.target,
    r = c.root,
    I = c.intent,
    // where the gun points, which with a bot is not always the way his feet are told to face
    aim = I.ready || I.aiming ? Math.atan2(I.aim[0] - op.eye.x, I.aim[2] - op.eye.z) : I.yaw,
    w3 = p.wp;
  if (J.hips === undefined) for (const n of ['hips', 'spine', 'spine1', 'chest', 'neck', 'thighL', 'shinL', 'footL', 'toeL', 'thighR', 'shinR', 'footR', 'toeR']) J[n] = S.J[n];
  // where the clip has his feet
  for (let n = 0; n < 2; n++) {
    const j = n ? J.footR : J.footL,
      o = n * 8;
    for (let i = 0; i < 3; i++) foot[o + i] = w3[j * 3 + i];
    for (let i = 0; i < 4; i++) foot[o + 3 + i] = p.wq[j * 4 + i];
  }
  // ---- on the knee or on his feet?
  const v = op.isPlayer ? G.player.vel : op.vel,
    off = wrapAngle(aim - K.yaw),
    still = Math.hypot(v.x, v.z) < (K.on ? 0.45 : 0.2);
  if (!K.on && K.w < 0.04) K.yaw = aim;
  if (++K.n % 8 === 0) {
    // not on a stair or at the edge of a hole
    const s = Math.sin(K.yaw),
      k = Math.cos(K.yaw);
    const a = floor(p.p[0] + s * AHEAD + k * ASIDE, p.p[2] + k * AHEAD - s * ASIDE, r.y),
      b = floor(p.p[0] + s * 0.25 - k * 0.38, p.p[2] + k * 0.25 + s * 0.38, r.y);
    K.flat = Math.abs(a - r.y) < 0.07 && Math.abs(b - r.y) < 0.07;
    K.fy = K.flat ? a : r.y;
    K.ky = K.flat ? b : r.y;
  }
  K.on = low > 0.3 && op.crouch > 0.4 && still && K.flat && Math.abs(K.w < 0.04 ? 0 : off) < FAR;
  K.t = damp(K.t, K.on ? 1 : 0, K.on ? 15 : 18, dt);
  K.w = damp(K.w, K.t, 15, dt);
  if (Math.abs(off) > FREE) K.yaw = wrapAngle(K.yaw + clamp((off - Math.sign(off) * FREE) * 9 * dt, -3.4 * dt, 3.4 * dt));
  const w = K.w < 0.003 ? 0 : K.w * smooth(clamp(low * 1.5, 0, 1));
  if (Math.abs(K.t - (K.on ? 1 : 0)) > 0.03 || (low > 0.02 && low < 0.98)) c.body.gim && (c.body.gim.on = false); // on his way up or down nothing holds the trunk back
  // ---- the trunk
  const fx = Math.sin(aim),
    fz = Math.cos(aim),
    add = clamp(BACK - pitchOf(p, J.chest, aim), -0.45, 0.3) * low;
  p.p[0] -= Math.sin(r.yaw) * 0.07 * low * (1 - w);
  p.p[2] -= Math.cos(r.yaw) * 0.07 * low * (1 - w);
  p.sub(0);
  bend(p, J.spine, fz, 0, -fx, add * 0.3);
  bend(p, J.spine1, fz, 0, -fx, add * 0.4);
  bend(p, J.chest, fz, 0, -fx, add * 0.3);
  bend(p, J.neck, fz, 0, -fx, -add * 0.8);
  if (w > 0) {
    const breath = Math.sin(G.time * 1.5 + op.id) * 0.008;
    for (const [n, y, t] of SPINE) {
      const j = J[n];
      turn(q, K.yaw - y, t + breath);
      qnlerp(u, 0, p.wq, j * 4, q, 0, w);
      p.setWorldQ(j, u[0], u[1], u[2], u[3]);
      p.sub(j);
    }
  }
  lean?.();
  // ---- and as low as his eyes are. (The eyes of the game are quicker down and up than a body is)
  const eye = op.eye.y + 0.62 * (op.crouch - c.x.down),
    y = clamp(eye - K.e, r.y + LOW, Math.max(r.y + LOW, p.p[1] + 0.12));
  if (y > 0 || y <= 0) p.p[1] = lerp(p.p[1], y, low);
  p.sub(0);
  K.k = w;
}
/** walking this low the knee of the leg behind him would scrape along: it swings outwards as far as it must to clear the floor */
function offFloor(p, s, y0, sy, cy) {
  const w = p.wp,
    h = J['thigh' + s] * 3,
    k = J['shin' + s] * 3,
    a = J['foot' + s] * 3,
    over = w[k + 1] - y0 - CLEAR;
  if (over > 0.16) return;
  const want = y0 + CLEAR + Math.log(1 + Math.exp(over / 0.03)) * 0.03; // eased in
  let x = w[a] - w[h],
    y = w[a + 1] - w[h + 1],
    z = w[a + 2] - w[h + 2];
  const d = Math.hypot(x, y, z) || 1;
  x /= d;
  y /= d;
  z /= d;
  const t = (w[k] - w[h]) * x + (w[k + 1] - w[h + 1]) * y + (w[k + 2] - w[h + 2]) * z,
    m = w[h + 1] + y * t; // the middle of the circle the knee can be on
  let px = w[k] - w[h] - x * t,
    py = w[k + 1] - m,
    pz = w[k + 2] - w[h + 2] - z * t;
  const r = Math.hypot(px, py, pz) || 1;
  px /= r;
  py /= r;
  pz /= r;
  if (py > -0.05) return;
  const c = clamp((want - m) / (r * py), 0.3, 1),
    n = Math.sqrt(1 - c * c);
  let qx = y * pz - z * py,
    qy = z * px - x * pz,
    qz = x * py - y * px;
  const g = (qx * cy - qz * sy) * (s === 'L' ? 1 : -1) < 0 ? -n : n;
  for (let i = 0; i < 4; i++) u[i] = p.wq[(a / 3) * 4 + i];
  legTo(p, s, w[a], w[a + 1], w[a + 2], px * c + qx * g, py * c + qy * g, pz * c + qz * g, u);
}
/** last, when nothing moves his hips any more this tick (Body.shape in ragdoll.js) */
export function legs(c, dt) {
  const K = c.stance,
    w = K.k,
    p = c.target,
    wp = p.wp,
    r = c.root;
  if (!(K.low > 0) || c.body.knee) return;
  if (w > 0 && p.p[1] < r.y + SEAT) {
    // whatever makes him sink: he sits on his heel
    p.p[1] += (r.y + SEAT - p.p[1]) * w;
    p.sub(0);
  }
  const fx = Math.sin(r.yaw),
    fz = Math.cos(r.yaw),
    sy = Math.sin(K.yaw),
    cy = Math.cos(K.yaw),
    L1 = S.len[J.thighL],
    L2 = S.len[J.shinL],
    arc = w > 0 && w < 1 ? Math.sin(Math.PI * w) * 0.045 : 0;
  // ---- the front foot stays where it is until he has moved off it: then it takes a step
  {
    const x = p.p[0] + sy * AHEAD + cy * ASIDE,
      z = p.p[2] + cy * AHEAD - sy * ASIDE,
      a = K.yaw - 0.06;
    if (w < 0.05) {
      K.fx = x;
      K.fz = z;
      K.fyaw = a;
      K.u = 1;
    } else if (K.u >= 1 && (Math.hypot(K.fx - x, K.fz - z) > 0.13 || Math.abs(wrapAngle(K.fyaw - a)) > 0.45)) {
      K.sx = K.fx;
      K.sz = K.fz;
      K.syaw = K.fyaw;
      K.u = 0;
    }
    let up = 0;
    if (K.u < 1) {
      K.u = Math.min(1, K.u + dt / 0.24);
      const k = smooth(K.u);
      K.fx = lerp(K.sx, x, k);
      K.fz = lerp(K.sz, z, k);
      K.fyaw = K.syaw + wrapAngle(a - K.syaw) * k;
      up = Math.sin(Math.PI * K.u) * 0.05;
    }
    turn(q, K.fyaw, 0);
    for (let i = 0; i < 4; i++) u[i] = foot[3 + i];
    qnlerp(u, 0, u, 0, q, 0, w);
    const g = 0.2;
    legTo(
      p,
      'L',
      lerp(foot[0], K.fx, w),
      lerp(foot[1], K.fy + SOLE + up, w) + arc,
      lerp(foot[2], K.fz, w),
      lerp(fx + fz * g, sy * 0.45 + cy * 0.05, w),
      w,
      lerp(fz - fx * g, cy * 0.45 - sy * 0.05, w),
      u,
    );
    if (w < 0.7) offFloor(p, 'L', K.fy, sy, cy);
    if (w > 0) {
      const t = J.toeL * 4;
      for (let i = 0; i < 3; i++) p.q[t + i] *= 1 - w;
      p.q[t + 3] = Math.sqrt(Math.max(0, 1 - p.q[t] ** 2 - p.q[t + 1] ** 2 - p.q[t + 2] ** 2));
    }
  }
  // ---- the rear leg: knee on the floor as far from the hip as the thigh is long, shin back from it, foot on its toes
  {
    const h = J.thighR * 3,
      hx = wp[h],
      hy = wp[h + 1],
      hz = wp[h + 2],
      best = K.yaw - OUT,
      ky = K.ky + KNEE,
      d = Math.sqrt(Math.max(0.01, L1 * L1 - Math.min(L1, Math.max(0, hy - ky)) ** 2));
    if (w < 0.05) K.az = best;
    else {
      // the knee stays where it is on the floor and the hip turns over it, within reason
      const a = Math.atan2(K.kx - hx, K.kz - hz),
        e = wrapAngle(a - best);
      const to = wrapAngle(best + clamp(e, -0.3, 0.3) * Math.exp(-(Math.abs(e) > 0.2 ? 5 : 0.4) * dt) - K.az);
      K.az = wrapAngle(K.az + clamp(to, -4 * dt, 4 * dt));
    }
    const ux = Math.sin(K.az),
      uz = Math.cos(K.az),
      b = K.az - UNDER,
      l = Math.sqrt(L2 * L2 - (TOES - KNEE) ** 2);
    K.kx = hx + ux * d;
    K.kz = hz + uz * d;
    const ax = K.kx - Math.sin(b) * l,
      az = K.kz - Math.cos(b) * l;
    turn(q, b, TILT);
    for (let i = 0; i < 4; i++) u[i] = foot[11 + i];
    qnlerp(u, 0, u, 0, q, 0, w);
    const g = -0.2,
      mx = (hx + ax) / 2,
      my = (hy + K.ky + TOES) / 2,
      mz = (hz + az) / 2,
      k = 1 / (Math.hypot(K.kx - mx, ky - my, K.kz - mz) || 1);
    legTo(
      p,
      'R',
      lerp(foot[8], ax, w),
      lerp(foot[9], K.ky + TOES, w) + arc * 0.5,
      lerp(foot[10], az, w),
      lerp(fx + fz * g, (K.kx - mx) * k, w),
      lerp(0, (ky - my) * k, w),
      lerp(fz - fx * g, (K.kz - mz) * k, w),
      u,
    );
    if (w < 0.7) offFloor(p, 'R', K.ky, sy, cy);
    if (w > 0) {
      const t = J.toeR * 4,
        a = 0.4 * w,
        o = p.q;
      o[t] = lerp(o[t], Math.sin(a / 2), w);
      o[t + 1] *= 1 - w;
      o[t + 2] *= 1 - w;
      o[t + 3] = Math.sqrt(Math.max(0, 1 - o[t] ** 2 - o[t + 1] ** 2 - o[t + 2] ** 2));
    }
  }
  p.sub(0);
}
