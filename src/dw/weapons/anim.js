// What the hands do to the gun: reloads and manual actions. Everything is a pure function of time that fills h.L (left hand target, gun space), h.Rv (visual right hand override) and h.m (moving parts).
import { S } from '../core/pose.js';
import { qm, qv, qvi, qmc, nl, lp3, v3, q4, cp, set3, ax, basis } from './vq.js';
import { HAND, RELAX } from './hand.js';
import { join } from '../../core/weight.js';
const smooth = x => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)),
  ramp = (t, a, b) => smooth((t - a) / (b - a)),
  pulse = (t, a, b, c, d) => (t < b ? ramp(t, a, b) : 1 - ramp(t, c, d));
const PINCH = Float32Array.from([0.75, 0.75, 0.4, 0, 0.85, 0.8, 0.4, 0, 0.95, 0.85, 0.4, 0, 1, 0.9, 0.4, 0, 0.1, -0.35, 0.25, 0.35, 0.35]),
  CUP = Float32Array.from([0.4, 0.5, 0.3, 0, 0.45, 0.5, 0.3, 0, 0.5, 0.55, 0.3, 0, 0.55, 0.6, 0.3, 0, 0, -0.2, 0.1, 0.2, 0.2]),
  FLAT = Float32Array.from([0.15, 0.2, 0.1, 0, 0.15, 0.2, 0.1, 0, 0.2, 0.2, 0.1, 0, 0.25, 0.2, 0.1, 0, 0, 0, 0, 0.1, 0.1]);
/** hand whose finger direction is f and palm normal n (gun space), with the given point of the hand [F,N,K] on p */
function place(o, side, p, f, n, at) {
  const H = HAND[side],
    q = o.q,
    l = Math.hypot(...f),
    F = f.map(v => v / l);
  let k = F[0] * n[0] + F[1] * n[1] + F[2] * n[2],
    N = n.map((v, i) => v - k * F[i]);
  const ln = Math.hypot(...N);
  N = N.map(v => v / ln);
  const s = side === 'R' ? 1 : -1,
    K = [s * (F[1] * N[2] - F[2] * N[1]), s * (F[2] * N[0] - F[0] * N[2]), s * (F[0] * N[1] - F[1] * N[0])];
  const m = q4(),
    r = q4();
  basis(
    m,
    F,
    s > 0 ? N : N,
    K.map(v => v * s),
  );
  basis(
    r,
    H.F,
    H.N,
    [0, 1, 2].map(i => s * H.K[i]),
  );
  const c = [-r[0], -r[1], -r[2], r[3]];
  qm(q, m, c);
  const w = v3();
  qv(
    w,
    q,
    [0, 1, 2].map(i => H.F[i] * at[0] + H.N[i] * at[1] + H.K[i] * at[2]),
  );
  o.p[0] = p[0] - w[0];
  o.p[1] = p[1] - w[1];
  o.p[2] = p[2] - w[2];
  return o;
}
const mk = a => ({ p: v3(), q: q4(), a });
const PAD = [0.165, 0.035, 0.015]; // where thumb and fingertips meet, in hand coordinates
/** gun-space hand targets of one gun, built once per definition */
export function targets(d) {
  if (d.T) return d.T;
  const m = d.m,
    T = (d.T = {}),
    f = x => Float32Array.from(x);
  const g = x => ({ p: f(x.p), q: f(x.q), a: f(x.a) });
  T.sup = g(m.L);
  T.grip = g(m.R);
  T.fire = f(m.R.fire);
  T.idx = f(m.R.a.slice(0, 4));
  if (m.M) {
    T.mag = g(m.M);
    const b = m.magBox,
      tilt = d.family === 'AK_Rifle' ? 0.35 : d.cls === 'pistol' ? 0.37 : 0.12;
    T.magAxis = [0, -Math.cos(tilt), -Math.sin(tilt) * (d.family === 'AK_Rifle' ? -1 : 1)];
    if (d.family === 'LMG') T.magAxis = [0.75, -0.66, 0];
    T.slap = place(
      mk(FLAT),
      'L',
      [(b[0][0] + b[1][0]) / 2, b[0][1] - 0.012, (b[0][2] + b[1][2]) / 2 + (d.family === 'AK_Rifle' ? 0.04 : 0)],
      [-0.5, 0.2, 0.85],
      [0, 1, 0.1],
      [0.085, 0.012, 0],
    );
  }
  const c = m.parts.charge;
  if (c && d.act !== 'bolt' && d.act !== 'lever') {
    const side = d.family === 'AR_Carbine' ? 0 : c[0] < -0.01 ? -1 : 1;
    T.charge = side
      ? place(
          mk(PINCH),
          'L',
          [c[0] + side * 0.006, c[1], c[2]],
          side > 0 ? [-0.55, 0.25, 0.8] : [-0.75, 0.5, 0.45],
          side > 0 ? [-0.6, -0.25, -0.7] : [0.2, 0.55, -0.8],
          [0.17, 0.035, 0.01],
        )
      : place(mk(PINCH), 'L', [0.012, c[1] + 0.004, c[2] - 0.012], [-0.75, -0.15, 0.62], [-0.1, -0.95, -0.1], [0.17, 0.035, 0.01]);
    T.chargeV = d.family === 'AR_Carbine' ? 0.075 : 0.07;
  }
  if (d.act === 'slide') {
    T.charge = place(mk(PINCH), 'L', [0, 0.026, 0.012], [-0.86, -0.1, 0.42], [0, -1, -0.12], [0.13, 0.03, 0.0]);
    T.chargeV = 0.045;
  }
  const port = d.act === 'pump' ? [0, -0.052, 0.155] : d.act === 'lever' ? [-0.017, -0.019, 0.144] : null;
  if (port) {
    T.port =
      d.act === 'lever'
        ? place(mk(PINCH), 'L', port, [-0.7, 0.45, 0.55], [0.35, 0.75, -0.5], PAD)
        : place(mk(PINCH), 'L', port, [-0.35, 0.35, 0.87], [-0.1, 0.93, -0.3], PAD);
    T.portIn = { ...T.port, p: f([T.port.p[0], T.port.p[1] + 0.012, T.port.p[2] + 0.035]) };
  }
  if (d.act === 'revolver') {
    T.cyl = place(mk(CUP), 'L', [0.045, -0.03, 0.03], [-0.55, 0.35, 0.75], [-0.75, 0.6, -0.2], [0.12, 0.02, 0]);
    T.load = place(mk(PINCH), 'L', [0.045, -0.012, -0.055], [-0.35, -0.25, 0.9], [-0.5, -0.8, -0.2], PAD);
    T.loadIn = { ...T.load, p: f([T.load.p[0], T.load.p[1], T.load.p[2] + 0.04]) };
  }
  if (d.act === 'break') {
    T.barrel = T.sup;
    T.load = place(mk(PINCH), 'L', [0.0, 0.055, -0.045], [-0.5, -0.45, 0.72], [0, -0.85, -0.5], PAD);
    T.loadIn = { ...T.load, p: f([T.load.p[0], T.load.p[1] - 0.02, T.load.p[2] + 0.045]) };
  }
  if (d.family === 'LMG') {
    T.cover = place(mk(CUP), 'L', [0.01, 0.05, 0.185], [-0.9, 0.0, 0.4], [0, -1, 0], [0.13, 0.02, 0]);
    T.coverUp = place(mk(CUP), 'L', [0.01, 0.16, 0.26], [-0.9, 0.2, 0.3], [0, -0.7, -0.7], [0.13, 0.02, 0]);
    T.belt = place(mk(PINCH), 'L', [0.02, 0.035, 0.25], [-0.9, -0.2, 0.3], [0, -1, 0], PAD);
  }
  if (d.act === 'bolt') {
    const k = [-0.044, -0.019, 0.003];
    T.bolt = [0, 1, 2, 3].map(i => {
      const up = i === 1 || i === 2,
        bk = i >= 2;
      const a = up ? 1.05 : 0,
        z = i === 2 ? -0.095 : i === 3 ? -0.095 : 0;
      const x = k[0] * Math.cos(a) + k[1] * Math.sin(a) * 1,
        y = -k[0] * Math.sin(a) + k[1] * Math.cos(a);
      return place(mk(PINCH), 'R', [x, y, k[2] + (bk ? z : 0)], [0.25, 0.15, 0.95], [0.75, up ? -0.5 : 0.35, 0.1], [0.13, 0.035, 0.012]);
    });
  }
  return T;
}
const A = mk(new Float32Array(21)),
  B = mk(new Float32Array(21)),
  O = mk(new Float32Array(21)),
  C = mk(new Float32Array(21)),
  clamp01 = x => (x < 0 ? 0 : x > 1 ? 1 : x);
/** named target → o (gun space). Chest-space ones are brought into gun space with the current goal of the gun. */
function resolve(h, name, o) {
  const T = h.T;
  if (name === 'pouch' || name === 'belt_') {
    const { pv } = h;
    const H = HAND.L,
      n = h.pouch;
    qvi(o.p, h.gq, set3(pv, n.p[0] - h.gp[0], n.p[1] - h.gp[1], n.p[2] - h.gp[2]));
    qmc(o.q, h.gq, n.q);
    o.a.set(CUP);
    return;
  }
  if (name === 'magOut') {
    const t = T.mag,
      a = T.magAxis,
      L = h.gun.cls === 'pistol' ? 0.15 : 0.2;
    o.p[0] = t.p[0] + a[0] * L;
    o.p[1] = t.p[1] + a[1] * L;
    o.p[2] = t.p[2] + a[2] * L;
    o.q.set(t.q);
    o.a.set(t.a);
    return;
  }
  if (name === 'chargeB') {
    const t = T.charge;
    o.p.set(t.p);
    o.p[2] -= T.chargeV;
    o.q.set(t.q);
    o.a.set(t.a);
    return;
  }
  if (name === 'barrel') {
    const a = 0.62 * h.m.barrels,
      p = h.gun.m.parts.barrels;
    ax(o.q, 1, 0, 0, a);
    qv(o.p, o.q, set3(h.pv, T.sup.p[0] - p[0], T.sup.p[1] - p[1], T.sup.p[2] - p[2]));
    for (let i = 0; i < 3; i++) o.p[i] += p[i];
    qm(o.q, o.q, T.sup.q);
    o.a.set(T.sup.a);
    return;
  }
  const t = T[name] || T.sup;
  o.p.set(t.p);
  o.q.set(t.q);
  o.a.set(t.a);
}
// keys: [time 0..1, left hand target]. tilt: how much the gun is canted/raised for the job; ev: [time, sound]
const MAGK = [
  [0, 'sup'],
  [0.13, 'mag'],
  [0.19, 'mag'],
  [0.3, 'magOut'],
  [0.44, 'pouch'],
  [0.52, 'pouch'],
  [0.66, 'magOut'],
  [0.75, 'mag'],
  [0.79, 'mag'],
  [0.83, 'magOut'],
  [0.87, 'slap'],
  [1, 'sup'],
];
const MAGC = [
  [0, 'sup'],
  [0.1, 'mag'],
  [0.15, 'mag'],
  [0.24, 'magOut'],
  [0.36, 'pouch'],
  [0.43, 'pouch'],
  [0.55, 'magOut'],
  [0.63, 'mag'],
  [0.68, 'mag'],
  [0.79, 'charge'],
  [0.82, 'charge'],
  [0.87, 'chargeB'],
  [0.9, 'chargeB'],
  [1, 'sup'],
];
// run dry with the slide locked open: nothing to pull, the new magazine goes in and the slide is let go
const MAGR = [
  [0, 'sup'],
  [0.1, 'mag'],
  [0.15, 'mag'],
  [0.26, 'magOut'],
  [0.4, 'pouch'],
  [0.47, 'pouch'],
  [0.62, 'magOut'],
  [0.71, 'mag'],
  [0.75, 'mag'],
  [0.8, 'magOut'],
  [0.845, 'slap'],
  [1, 'sup'],
];
const BELT = [
  [0, 'sup'],
  [0.07, 'cover'],
  [0.1, 'cover'],
  [0.17, 'coverUp'],
  [0.26, 'mag'],
  [0.36, 'magOut'],
  [0.44, 'pouch'],
  [0.5, 'pouch'],
  [0.6, 'magOut'],
  [0.67, 'mag'],
  [0.7, 'mag'],
  [0.76, 'belt'],
  [0.81, 'belt'],
  [0.84, 'coverUp'],
  [0.88, 'cover'],
  [0.92, 'charge'],
  [0.95, 'chargeB'],
  [1, 'sup'],
];
const SHELL = [
    [0, 'port'],
    [0.3, 'pouch'],
    [0.45, 'pouch'],
    [0.78, 'port'],
    [0.92, 'portIn'],
    [1, 'port'],
  ],
  REVO = [
    [0, 'sup'],
    [0.12, 'cyl'],
    [0.36, 'cyl'],
    [0.5, 'pouch'],
    [0.57, 'pouch'],
    [0.72, 'load'],
    [0.8, 'loadIn'],
    [0.86, 'cyl'],
    [0.92, 'cyl'],
    [1, 'sup'],
  ],
  BREAK = [
    [0, 'sup'],
    [0.1, 'barrel'],
    [0.28, 'barrel'],
    [0.42, 'pouch'],
    [0.5, 'pouch'],
    [0.66, 'load'],
    [0.75, 'loadIn'],
    [0.84, 'barrel'],
    [0.92, 'barrel'],
    [1, 'sup'],
  ];
export const EV = {
  mag: [
    [0.17, 'magout'],
    [0.74, 'magin'],
    [0.86, 'slap'],
  ],
  magc: [
    [0.155, 'magout'],
    [0.62, 'magin'],
    [0.86, 'rack'],
    [0.93, 'bolt'],
  ],
  magr: [
    [0.155, 'magout'],
    [0.7, 'magin'],
    [0.84, 'slap'],
    [0.905, 'bolt'],
  ],
  belt: [
    [0.1, 'latch'],
    [0.275, 'magout'],
    [0.67, 'magin'],
    [0.79, 'belt'],
    [0.88, 'cover'],
    [0.94, 'rack'],
    [0.98, 'bolt'],
  ],
  shell: [[0.9, 'shell']],
  rev: [
    [0.1, 'latch'],
    [0.26, 'eject'],
    [0.8, 'shells'],
    [0.9, 'latch'],
  ],
  brk: [
    [0.12, 'latch'],
    [0.2, 'eject'],
    [0.74, 'shells'],
    [0.88, 'cover'],
  ],
};
export const kindOf = (d, empty) =>
  d.act === 'revolver'
    ? 'rev'
    : d.act === 'break'
      ? 'brk'
      : d.shells
        ? 'shell'
        : d.family === 'LMG'
          ? 'belt'
          : empty && d.act !== 'bolt'
            ? d.stop
              ? 'magr'
              : 'magc'
            : 'mag';
const KEYS = { mag: MAGK, magc: MAGC, magr: MAGR, belt: BELT, shell: SHELL, rev: REVO, brk: BREAK };
/** reload at normalised time t. Returns nothing; writes h.L, h.m, h.cant */
export function reloadPose(h, kind, t) {
  const K = KEYS[kind],
    m = h.m,
    d = h.gun;
  if (kind === 'brk') {
    m.barrels = pulse(t, 0.1, 0.22, 0.8, 0.89);
    m.toplever = pulse(t, 0.05, 0.1, 0.85, 0.9);
  }
  let i = 0;
  while (i < K.length - 2 && t > K[i + 1][0]) i++;
  const a = K[i],
    b = K[i + 1],
    w = b[0] - a[0],
    v = clamp01((t - a[0]) / w),
    u = smooth(v),
    L = h.L,
    o = K[i - 1],
    c = K[i + 2],
    hold = a[1] === b[1];
  resolve(h, a[1], A);
  resolve(h, b[1], B);
  // one movement, not a row of them: the hand slows down where it takes hold of something and passes through everything else
  const in_ = !hold && o && o[1] !== a[1],
    out = !hold && c && c[1] !== b[1];
  if (in_) resolve(h, o[1], O);
  if (out) resolve(h, c[1], C);
  const v2 = v * v,
    v3_ = v2 * v,
    h1 = 3 * v2 - 2 * v3_,
    h2 = (v3_ - 2 * v2 + v) * w,
    h3 = (v3_ - v2) * w;
  for (let k = 0; k < 3; k++) {
    const d = (B.p[k] - A.p[k]) / w;
    L.p[k] = A.p[k] + (B.p[k] - A.p[k]) * h1 + h2 * (in_ ? join((A.p[k] - O.p[k]) / (a[0] - o[0]), d) : 0) + h3 * (out ? join(d, (C.p[k] - B.p[k]) / (c[0] - b[0])) : 0);
  }
  {
    // the wrist: the same, on the four numbers of its turn, all on one side of the sphere
    const near = (x, y) => (x[0] * y[0] + x[1] * y[1] + x[2] * y[2] + x[3] * y[3] < 0 ? -1 : 1),
      sb = near(A.q, B.q),
      so = in_ ? near(A.q, O.q) : 1,
      sc = out ? near(B.q, C.q) * sb : 1;
    let l = 0;
    for (let k = 0; k < 4; k++) {
      const x = A.q[k],
        y = B.q[k] * sb,
        d = (y - x) / w;
      L.q[k] = x + (y - x) * h1 + h2 * (in_ ? join((x - O.q[k] * so) / (a[0] - o[0]), d) : 0) + h3 * (out ? join(d, (C.q[k] * sc - y) / (c[0] - b[0])) : 0);
      l += L.q[k] * L.q[k];
    }
    l = 1 / Math.sqrt(l || 1);
    for (let k = 0; k < 4; k++) L.q[k] *= l;
  }
  // the fingers are ready before the hand is there
  for (let k = 0; k < 21; k++) L.a[k] = A.a[k] + (B.a[k] - A.a[k]) * smooth(Math.min(1, v * 1.35));
  const arc = Math.sin(Math.PI * u) ** 2 * (a[1] === b[1] ? 0 : Math.min(0.05, Math.hypot(A.p[0] - B.p[0], A.p[1] - B.p[1], A.p[2] - B.p[2]) * 0.2));
  L.p[0] += arc * 0.8;
  L.p[1] -= a[1] === 'sup' || b[1] === 'sup' ? arc * 0.5 : 0;
  h.cant = kind === 'shell' ? (h.rl?.n ? 1 : pulse(t, 0, 0.3, 2, 3)) : pulse(t, 0, 0.17, 0.82, 1);
  m.magHand = 0;
  m.magGone = false;
  if (kind === 'mag' || kind === 'magc' || kind === 'magr' || kind === 'belt') {
    const s = kind === 'mag' ? [0.19, 0.47, 0.75] : kind === 'magc' ? [0.15, 0.4, 0.63] : kind === 'magr' ? [0.15, 0.44, 0.71] : [0.27, 0.47, 0.67];
    if (t > s[0] && t < s[2]) {
      m.magHand = 1;
      if (kind === 'mag' ? t > s[1] - 0.04 && t < s[1] + 0.03 : t < s[1] + 0.02) m.magGone = true;
    }
    if (kind === 'magc') m.charge = pulse(t, 0.82, 0.87, 0.9, 0.915);
    if (kind === 'magr') m.charge = 1 - smooth(clamp01((t - 0.895) / 0.018));
    if (kind === 'belt') {
      m.charge = pulse(t, 0.92, 0.95, 0.96, 0.975);
      m.cover = pulse(t, 0.1, 0.17, 0.84, 0.89);
    }
    if (kind === 'mag' && d.act === 'slide') m.charge = 0;
  } else if (kind === 'rev') {
    m.crane = pulse(t, 0.04, 0.13, 0.84, 0.91);
    m.eject = pulse(t, 0.22, 0.27, 0.3, 0.36);
    m.shellsOut = t > 0.27 && t < 0.78;
  }
}
/** where the magazine is while it is in the hand: follows the (fitted) hand rigidly. q,p = hand in gun space */
export function magInHand(h, outP, outQ, hp, hq) {
  const t = h.T.mag,
    piv = h.gun.m.parts.mag;
  qm(outQ, hq, [-t.q[0], -t.q[1], -t.q[2], t.q[3]]);
  qv(outP, outQ, [piv[0] - t.p[0], piv[1] - t.p[1], piv[2] - t.p[2]]);
  outP[0] += hp[0];
  outP[1] += hp[1];
  outP[2] += hp[2];
}
/** pump / lever / bolt between shots: c = 0..1 through the stroke */
export function cycle(h, c) {
  const d = h.gun,
    m = h.m,
    T = h.T,
    R = h.Rv;
  R.w = 0;
  if (d.act === 'pump') m.pump = pulse(c, 0, 0.42, 0.5, 0.95);
  else if (d.act === 'lever') {
    const o = pulse(c, 0.02, 0.42, 0.52, 0.97);
    m.lever = o;
    m.charge = ramp(o, 0.25, 1);
    m.hammer = Math.max(m.hammer, ramp(o, 0.3, 0.8));
    R.w = c < 1 && c > 0 ? 1 : 0;
    const g = T.grip,
      p = d.m.parts.lever;
    ax(R.dq, 1, 0, 0, -0.85 * o);
    qm(R.q, R.dq, g.q);
    const v = set3(h.pv, g.p[0] - p[0], g.p[1] - p[1], g.p[2] - p[2]);
    qv(R.p, R.dq, v);
    R.p[0] += p[0];
    R.p[1] += p[1];
    R.p[2] += p[2];
    R.a.set(g.a);
  } else if (d.act === 'bolt') {
    const K = [
      [0, -1],
      [0.16, 0],
      [0.3, 1],
      [0.48, 2],
      [0.56, 2],
      [0.76, 1],
      [0.86, 0],
      [1, -1],
    ];
    let i = 0;
    while (i < K.length - 2 && c > K[i + 1][0]) i++;
    const u = smooth((c - K[i][0]) / (K[i + 1][0] - K[i][0])),
      a = K[i][1] < 0 ? T.grip : T.bolt[K[i][1]],
      b = K[i + 1][1] < 0 ? T.grip : T.bolt[K[i + 1][1]];
    lp3(R.p, a.p, b.p, u);
    nl(R.q, a.q, b.q, u);
    for (let k = 0; k < 21; k++) R.a[k] = a.a[k] + (b.a[k] - a.a[k]) * u;
    R.w = c > 0 && c < 1 ? 1 : 0;
    if (K[i][1] < 0 || K[i + 1][1] < 0) R.p[0] -= Math.sin(Math.PI * u) * 0.025;
    m.boltR = pulse(c, 0.16, 0.3, 0.76, 0.86);
    m.charge = pulse(c, 0.3, 0.48, 0.56, 0.76);
  }
}
export { mk, CUP, FLAT, PINCH, smooth, ramp, pulse, place, resolve };
