// How heavy people are. A man with a vest, a helmet and a rifle pushes off, brakes before he turns round, and nothing he does begins or ends at full
// speed. The player (src/game/player.js), every soldier (src/ops/ops.js) and the gun in the picture (src/tps/eyes.js) take it from here. How fast
// everybody is altogether is PACE in ctx.js; everything else to tune is in this file.
import { clamp } from './ctx.js';
/* metres per second squared. go: from standing to a walk, run: on into a sprint, stop: with the boots down, turn: across the way he is going
   lag: how soon the push itself is there, per second. soft: the last bit of speed is made up gently, metres per second */
export const BODY = {
  player: { go: 11, run: 6.2, stop: 12, turn: 12, lag: 26, soft: 1.0 },
  bot: { go: 8, run: 5.4, stop: 9.5, turn: 9, lag: 20, soft: 0.8 },
};
/* springs: [stiffness, damping]. Below 2*sqrt(stiffness) they swing over a little and settle */
export const STANCE = {
  crouch: [92, 16.4], // knees fold
  stand: [62, 13.6], // and push him up again, slower
  lean: [88, 16], // hips first, then the head
  unlean: [104, 18],
  bot: [70, 15],
  botLean: [64, 14.5],
};
/** how fast a soldier comes round, radians per second */
export const TURN = { fight: 7, calm: 3.8 };
/** how much longer than on paper the hands take to bring a gun up and to feed it */
export const SLOW = { aim: 1.2, reload: 1.12 };
/** what a gun weighs in the hand: 1 = a rifle. Light ones are about 0.75, a machine gun 1.6 */
export const heft = st => clamp((st?.adsTime || 300) / 300, 0.72, 1.7);
/** one step of somebody on his feet. v: his velocity, wx wz: where he wants to be going, s: remembers the push (ax, az), N: a row of BODY,
    k: how strong he is right now (a heavy gun, a bad leg) */
export function stride(v, wx, wz, s, N, k, dt) {
  const m = Math.hypot(wx, wz),
    v0 = Math.hypot(v.x, v.z);
  let turn = 1;
  if (v0 > 0.6 && m > 0.05) {
    // the other way: brake first
    const co = (v.x * wx + v.z * wz) / (v0 * m);
    turn = clamp(0.62 + 0.42 * co, 0.12, 1);
    wx *= turn;
    wz *= turn;
  }
  const n = Math.max(1, Math.ceil(dt / 0.017)),
    h = dt / n;
  for (let i = 0; i < n; i++) {
    const dx = wx - v.x,
      dz = wz - v.z,
      d = Math.hypot(dx, dz),
      now = Math.hypot(v.x, v.z);
    let A = m * turn > now + 0.05 ? (now > 2.2 ? N.run : N.go) : m < 0.05 ? N.stop : N.stop * 0.85;
    if (turn < 0.98) A = Math.max(A, N.turn);
    A *= k;
    const a = Math.min(d / h, A * Math.min(1, d / N.soft + 0.06)),
      q = 1 - Math.exp(-N.lag * h);
    s.ax += ((d > 1e-5 ? (dx / d) * a : 0) - s.ax) * q;
    s.az += ((d > 1e-5 ? (dz / d) * a : 0) - s.az) * q;
    v.x += s.ax * h;
    v.z += s.az * h;
  }
  if (m < 0.05 && Math.hypot(v.x, v.z) < 0.05) v.x = v.z = s.ax = s.az = 0;
}
/** from 0 to 1 the way an arm moves: slow, quick a little before the middle, slow */
export const reach = t => {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const x = Math.pow(t, 0.88);
  return x * x * x * (10 + x * (6 * x - 15));
};
/** the same through a row of keys [time, ...numbers] without stopping at any of them, except where two in a row are the same. out: the numbers at t */
export function flow(K, t, out) {
  let i = 0;
  while (i < K.length - 2 && t > K[i + 1][0]) i++;
  const a = K[i],
    b = K[i + 1],
    w = b[0] - a[0],
    u = clamp((t - a[0]) / w, 0, 1),
    u2 = u * u,
    u3 = u2 * u,
    h1 = 3 * u2 - 2 * u3,
    h2 = u3 - 2 * u2 + u,
    h3 = u3 - u2;
  const o = K[i - 1],
    c = K[i + 2];
  for (let k = 1; k < a.length; k++) {
    const d = (b[k] - a[k]) / w,
      m0 = o ? join((a[k] - o[k]) / (a[0] - o[0]), d) : 0,
      m1 = c ? join(d, (c[k] - b[k]) / (c[0] - b[0])) : 0;
    out[k - 1] = a[k] + (b[k] - a[k]) * h1 + (h2 * m0 + h3 * m1) * w;
  }
  return out;
}
// slope where two pieces meet: none at a turning point, so nothing swings past a key it has to be at
export const join = (p, q) => (p * q <= 0 ? 0 : (2 * p * q) / (p + q));
