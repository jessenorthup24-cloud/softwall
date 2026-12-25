// Every sound in the game, built from sample math. No files. Each generator returns {sr, ch:[Float32Array,...]}.
// Pure JS (runs in node too, see dev/ui_audio.mjs) so levels and spectra can be checked offline.
let seed = 1;
const R = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  },
  N = () => R() * 2 - 1,
  TAU = Math.PI * 2;
export const reseed = s => {
  seed = s >>> 0 || 1;
};
export const SR = 32000,
  GSR = 44100,
  LSR = 22050;
const buf = (sec, sr = 32000) => new Float32Array(Math.max(1, (sec * sr) | 0));
function bq(x, sr, type, f, q = 0.707, g = 0) {
  // RBJ biquad in place
  const w = (TAU * Math.min(f, sr * 0.47)) / sr,
    c = Math.cos(w),
    s = Math.sin(w),
    al = s / (2 * q),
    A = Math.pow(10, g / 40);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'lp') {
    b1 = 1 - c;
    b0 = b2 = b1 / 2;
    a0 = 1 + al;
    a1 = -2 * c;
    a2 = 1 - al;
  } else if (type === 'hp') {
    b1 = -(1 + c);
    b0 = b2 = -b1 / 2;
    a0 = 1 + al;
    a1 = -2 * c;
    a2 = 1 - al;
  } else if (type === 'bp') {
    b0 = al;
    b1 = 0;
    b2 = -al;
    a0 = 1 + al;
    a1 = -2 * c;
    a2 = 1 - al;
  } else {
    b0 = 1 + al * A;
    b1 = a1 = -2 * c;
    b2 = 1 - al * A;
    a0 = 1 + al / A;
    a2 = 1 - al / A;
  }
  b0 /= a0;
  b1 /= a0;
  b2 /= a0;
  a1 /= a0;
  a2 /= a0;
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i],
      y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = v;
    y2 = y1;
    y1 = y;
    x[i] = y;
  }
  return x;
}
// noise burst: starts at t0, exponential decay d, optional attack; filtered by f = [[type,freq,q]...]
function noise(o, sr, t0, g, d, f = [], a = 0.0004, len = d * 7) {
  const n = Math.min(o.length - ((t0 * sr) | 0), (len * sr) | 0);
  if (n <= 0) return;
  const b = new Float32Array(n),
    k = Math.exp(-1 / (d * sr)),
    at = Math.max(1, a * sr);
  let e = 1;
  for (let i = 0; i < n; i++) {
    b[i] = N() * e * (i < at ? i / at : 1);
    e *= k;
  }
  for (const [t, fr, q, db] of f) bq(b, sr, t, fr, q, db);
  const s = (t0 * sr) | 0;
  for (let i = 0; i < n; i++) o[s + i] += b[i] * g;
}
// noise through a lowpass that sweeps from f0 to f1
function sweepNoise(o, sr, t0, g, d, f0, f1, sw = d, len = d * 7) {
  const s = (t0 * sr) | 0,
    n = Math.min(o.length - s, (len * sr) | 0),
    k = Math.exp(-1 / (d * sr)),
    kf = Math.exp(-1 / (sw * sr));
  let e = 1,
    m = 1,
    y = 0,
    z = 0;
  for (let i = 0; i < n; i++) {
    const a = 1 - Math.exp((-TAU * (f1 + (f0 - f1) * m)) / sr);
    y += (N() - y) * a;
    z += (y - z) * a;
    o[s + i] += z * e * g * 1.9;
    e *= k;
    m *= kf;
  }
}
// sine with pitch drop f0 -> f1
function drop(o, sr, t0, g, d, f0, f1, sw, a = 0.001, len = d * 7) {
  const s = (t0 * sr) | 0,
    n = Math.min(o.length - s, (len * sr) | 0),
    k = Math.exp(-1 / (d * sr)),
    kf = Math.exp(-1 / (sw * sr)),
    at = a * sr;
  let e = g,
    m = 1,
    p = 0;
  for (let i = 0; i < n; i++) {
    p += (TAU * (f1 + (f0 - f1) * m)) / sr;
    o[s + i] += Math.sin(p) * e * (i < at ? i / at : 1);
    e *= k;
    m *= kf;
  }
}
// struck resonances (metal, glass, wood): list of [freq, gain, decay]
function modes(o, sr, t0, g, list, det = 0) {
  const s = (t0 * sr) | 0;
  for (const [f0, a, d] of list) {
    const f = f0 * (1 + N() * det),
      n = Math.min(o.length - s, (d * 7 * sr) | 0),
      k = Math.exp(-1 / (d * sr)),
      c = 2 * Math.cos((TAU * f) / sr) * k,
      k2 = k * k;
    if (f > sr * 0.47) continue;
    let y1 = 0,
      y2 = -Math.sin((TAU * f) / sr) * g * a;
    for (let i = 0; i < n; i++) {
      const y = c * y1 - k2 * y2;
      o[s + i] += y;
      y2 = y1;
      y1 = y;
    }
  }
}
const drive = (o, k) => {
  const m = Math.tanh(k);
  for (let i = 0; i < o.length; i++) o[i] = Math.tanh(o[i] * k) / m;
  return o;
};
function norm(o, p = 0.95, fade = 0.012, sr = SR) {
  let m = 1e-6;
  for (let i = 0; i < o.length; i++) {
    const a = Math.abs(o[i]);
    if (a > m) m = a;
  }
  const k = p / m,
    f = Math.min(o.length, (fade * sr) | 0);
  for (let i = 0; i < o.length; i++) o[i] *= k * (i > o.length - f ? (o.length - i) / f : 1);
  return o;
}
const mono = (o, sr = SR) => ({ sr, ch: [o] });
const METAL = [
  [1780, 0.6, 0.012],
  [2910, 0.8, 0.01],
  [4330, 0.7, 0.008],
  [6120, 0.5, 0.006],
];
const clack = (o, sr, t, g, k = 1) => {
  noise(o, sr, t, g * 0.7, 0.0035, [['bp', 3200 * k, 0.7]]);
  modes(
    o,
    sr,
    t,
    g,
    METAL.map(([f, a, d]) => [f * k, a, d]),
    0.06,
  );
  drop(o, sr, t, g * 0.5, 0.012, 420 * k, 190 * k, 0.006);
};

// ------------------------------------------------------------------ guns
// Real shots lose their top first: every noise band has its own decay, so there is snap without a hiss tail.
// k overall decay scale | hi/mid/lo band weights | snap edge | pn punch [gain, decay, f0, f1] | sb sub [gain, decay, f0, f1] | me action [gain, t1, t2, pitch] | dr drive
export const GUNS = {
  pistol: {
    len: 0.32,
    k: 0.62,
    hi: 0.85,
    mid: 1.1,
    lo: 0.8,
    snap: 0.9,
    pn: [0.7, 0.042, 330, 112],
    sb: [0.34, 0.07, 124, 64],
    me: [0.3, 0.022, 0.062, 1.15],
    dr: 1.7,
    tail: 's',
    vol: 0.8,
  },
  smg: {
    len: 0.3,
    k: 0.55,
    hi: 0.8,
    mid: 1.15,
    lo: 0.75,
    snap: 0.8,
    pn: [0.68, 0.038, 310, 118],
    sb: [0.32, 0.065, 120, 66],
    me: [0.36, 0.018, 0.048, 1.05],
    dr: 1.7,
    tail: 's',
    vol: 0.78,
  },
  rifle: {
    len: 0.42,
    k: 0.85,
    hi: 1.0,
    mid: 1.15,
    lo: 1.0,
    snap: 1.15,
    pn: [0.8, 0.058, 285, 84],
    sb: [0.5, 0.105, 106, 48],
    me: [0.28, 0.02, 0.056, 0.95],
    dr: 2.0,
    tail: 'm',
    vol: 0.92,
  },
  rifle762: {
    len: 0.5,
    k: 1.05,
    hi: 0.85,
    mid: 1.2,
    lo: 1.25,
    snap: 1.05,
    pn: [0.95, 0.072, 240, 70],
    sb: [0.62, 0.13, 94, 42],
    me: [0.32, 0.024, 0.07, 0.82],
    dr: 2.2,
    tail: 'm',
    vol: 0.97,
  },
  dmr: {
    len: 0.55,
    k: 1.1,
    hi: 1.0,
    mid: 1.2,
    lo: 1.25,
    snap: 1.3,
    pn: [0.95, 0.08, 232, 64],
    sb: [0.66, 0.15, 90, 40],
    me: [0.26, 0.03, 0.085, 0.8],
    dr: 2.3,
    tail: 'l',
    vol: 1,
  },
  shotgun: {
    len: 0.62,
    k: 1.4,
    hi: 0.7,
    mid: 1.25,
    lo: 1.55,
    snap: 0.8,
    pn: [1.05, 0.1, 190, 57],
    sb: [0.8, 0.17, 86, 37],
    me: [0, 0.1, 0.2, 0.8],
    dr: 2.5,
    tail: 'l',
    vol: 1,
  },
  sniper: {
    len: 0.7,
    k: 1.35,
    hi: 1.1,
    mid: 1.2,
    lo: 1.35,
    snap: 1.5,
    pn: [1.0, 0.1, 215, 56],
    sb: [0.8, 0.19, 84, 36],
    me: [0, 0.1, 0.2, 0.8],
    dr: 2.5,
    tail: 'l',
    vol: 1.04,
  },
  fifty: {
    len: 0.95,
    k: 1.9,
    hi: 1.0,
    mid: 1.3,
    lo: 1.7,
    snap: 1.6,
    pn: [1.2, 0.14, 175, 44],
    sb: [1.05, 0.27, 74, 30],
    me: [0.26, 0.045, 0.13, 0.62],
    dr: 2.9,
    tail: 'xl',
    vol: 1.12,
  },
  lmg: {
    len: 0.44,
    k: 0.92,
    hi: 0.85,
    mid: 1.2,
    lo: 1.15,
    snap: 1.0,
    pn: [0.9, 0.068, 250, 74],
    sb: [0.58, 0.12, 98, 44],
    me: [0.44, 0.016, 0.05, 0.78],
    dr: 2.2,
    tail: 'm',
    vol: 0.96,
  },
  revolver: {
    len: 0.55,
    k: 1.05,
    hi: 0.95,
    mid: 1.25,
    lo: 1.2,
    snap: 1.2,
    pn: [1.0, 0.082, 228, 66],
    sb: [0.68, 0.14, 92, 41],
    me: [0, 0.1, 0.2, 1],
    dr: 2.3,
    tail: 'l',
    vol: 1,
  },
  supp: {
    len: 0.24,
    sup: 1,
    k: 0.5,
    hi: 0.16,
    mid: 0.8,
    lo: 0.9,
    snap: 0,
    pn: [0.6, 0.034, 215, 92],
    sb: [0.26, 0.06, 104, 62],
    me: [0.5, 0.016, 0.05, 1.05],
    dr: 1.3,
    tail: 'q',
    vol: 0.5,
  },
  suppbig: {
    len: 0.34,
    sup: 1,
    k: 0.8,
    hi: 0.2,
    mid: 0.8,
    lo: 1.15,
    snap: 0,
    pn: [0.8, 0.052, 182, 72],
    sb: [0.42, 0.1, 90, 47],
    me: [0.46, 0.024, 0.07, 0.85],
    dr: 1.5,
    tail: 'q',
    vol: 0.6,
  },
};
export function gunClass(s = {}, cls) {
  const c = cls || s.cls || '',
    big = (s.caliber || 1) >= 1.02;
  if (s.suppressed) return (s.caliber || 1) > 1.05 || c === 'sniper' || c === 'shotgun' ? 'suppbig' : 'supp';
  if ((s.caliber || 1) >= 1.9) return 'fifty';
  if ((s.pellets || 1) > 1 || c === 'shotgun') return 'shotgun';
  if (c === 'revolver' || (c === 'pistol' && (s.caliber || 1) > 1.05)) return 'revolver';
  return c === 'rifle' ? (big ? 'rifle762' : 'rifle') : GUNS[c] ? c : s.damage > 100 ? 'sniper' : s.damage < 33 ? 'smg' : 'rifle';
}
const pk = o => {
    let m = 1e-6;
    for (const v of o) {
      const a = v < 0 ? -v : v;
      if (a > m) m = a;
    }
    return m;
  },
  mix = (o, b, g) => {
    g /= pk(b);
    for (let i = 0; i < b.length; i++) o[i] += b[i] * g;
  };
// band-limited noise with a 2-5 ms plateau, an exponential fall and gritty amplitude flutter (burning powder, not white hiss)
function blast(o, sr, t0, g, f0, f1, d, hold = 0.002) {
  const s0 = (t0 * sr) | 0,
    n = Math.min(o.length - s0, ((hold + d * 6.5) * sr) | 0);
  if (n <= 0) return;
  const b = new Float32Array(n),
    h = hold * sr,
    k = Math.exp(-1 / (d * sr));
  let e = 1,
    fl = 0;
  for (let i = 0; i < n; i++) {
    if ((i & 15) === 0) fl += (R() * 1.5 + 0.25 - fl) * 0.45;
    b[i] = N() * e * (0.55 + 0.45 * fl) * Math.min(1, i / 5);
    if (i > h) e *= k;
  }
  bq(b, sr, 'hp', f0, 0.7);
  bq(b, sr, 'lp', f1, 0.7);
  let m = 0;
  for (let i = 0; i < Math.min(n, h + d * sr); i++) m += b[i] * b[i];
  m = Math.sqrt(m / Math.min(n, h + d * sr)) || 1;
  g /= m * 3;
  for (let i = 0; i < n; i++) o[s0 + i] += b[i] * g;
}
export function shot(cls, v = 0, own = true) {
  const G = GUNS[cls],
    sr = GSR,
    len = own ? G.len : G.len + 0.12,
    o = buf(len, sr);
  reseed(911 + v * 77 + cls.length * 13 + cls.charCodeAt(0) + (own ? 0 : 5000));
  const j = () => 1 + N() * 0.09,
    k = G.k * j(),
    [pg, pd, p0, p1] = G.pn,
    [sg, sd, s0, s1] = G.sb,
    [mg, m1, m2, mk] = G.me,
    sup = G.sup,
    f = own ? 1 : 0.8;
  let b = buf(len, sr);
  const th = own || sup ? 0 : 0.012 + R() * 0.01; // somebody else's gun: the crack arrives first, the muzzle thump behind it
  if (G.snap) for (let i = 0; i < 18; i++) b[i] += G.snap * (1 - i / 18) * (i % 4 === 2 ? -0.6 : 1); // pressure edge
  blast(b, sr, 0, 1.0 * G.hi * f, 5200, 12500, 0.0042 * k, 0.0015);
  blast(b, sr, 0, 1.7 * G.hi * f, 2600 * j(), 5600, 0.0085 * k, 0.002);
  blast(b, sr, 0.0003, 2.2 * G.mid, 1250 * j(), 2700, 0.015 * k, 0.003);
  blast(b, sr, 0.0006 + th, 1.6 * G.mid, 560 * j(), 1300, 0.03 * k, 0.004);
  blast(b, sr, 0.001 + th, 1.55 * G.lo, 230, 600 * j(), 0.052 * k, 0.005);
  blast(b, sr, 0.0015 + th, 0.9 * G.lo, 95, 250, 0.085 * k, 0.006);
  if (!sup) {
    blast(b, sr, 0.0075 + R() * 0.003, 0.55 * G.mid, 900, 3600, 0.011 * k);
    for (const [t, q] of [
      [0.013, 0.34],
      [0.021, 0.24],
      [0.033, 0.17],
    ])
      blast(b, sr, t + R() * 0.003, q * G.mid * (own ? 1 : 0.7), 420, 2100, 0.014 * k);
  } // close reflections: floor, wall, shoulder
  drive(b, G.dr * 0.42);
  mix(o, b, 0.95);
  b = buf(len, sr);
  drop(b, sr, th, 1, pd, p0 * j(), p1, pd * 0.42, 0.0012);
  drop(b, sr, th, 0.5, pd * 0.7, p0 * 2 * j(), p1 * 2, pd * 0.4, 0.0012);
  drive(b, 2.4);
  mix(o, b, pg * 0.36 * (own ? 1 : 0.8));
  drive(o, G.dr * 0.36);
  {
    const a = Math.exp(-1 / (0.016 * (0.7 + G.k * 0.5) * sr));
    let e = 1;
    for (let i = 0; i < o.length; i++) {
      if (i > (0.002 + th) * sr) e *= a;
      o[i] *= 0.46 + 0.54 * e;
    }
  } // transient first, body under it
  b = buf(len, sr);
  drop(b, sr, 0.002 + th, 1, sd * (own ? 1 : 1.35), s0, s1, sd * 0.5, 0.003);
  drive(b, 1.8);
  mix(o, b, sg * (own ? 0.3 : 0.22)); // saturated sub: the harmonics survive a phone speaker
  if (mg && own) {
    const e = m1 + R() * 0.004,
      q = m2 + R() * 0.005;
    clack(o, sr, e, mg * 0.5, mk * 1.1 * j());
    clack(o, sr, q, mg * 0.9, mk * j());
  }
  bq(o, sr, 'hp', 34);
  if (!own) bq(o, sr, 'lp', 7800, 0.6);
  for (let i = 0; i < o.length; i++) {
    const a = o[i];
    o[i] = Math.abs(a) > 0.8 ? Math.sign(a) * (0.8 + Math.tanh((Math.abs(a) - 0.8) * 1.5) * 0.25) : a;
  }
  return mono(norm(o, 0.97, 0.03, sr), sr);
}
// tails: what the room or the street does with a shot. Stereo, decorrelated.
const TAILS = { q: [0.18, 0.26, 1100], s: [0.42, 0.75, 2000], m: [0.55, 1.15, 1900], l: [0.72, 1.6, 1700], xl: [0.95, 2.3, 1500] };
export function tail(kind, out) {
  const [di, dout, f] = TAILS[kind],
    sr = SR,
    len = out ? dout * 1.25 : di * 1.1,
    ch = [];
  for (let c = 0; c < 2; c++) {
    reseed(4242 + c * 991 + kind.charCodeAt(0) * 7 + (out ? 5 : 0));
    const o = buf(len, sr);
    if (out) {
      sweepNoise(o, sr, 0.012, 0.5, dout * 0.16, f, 420, dout * 0.12);
      for (const [t, g] of [
        [0.074, 0.62],
        [0.138, 0.5],
        [0.231, 0.4],
        [0.345, 0.27],
        [0.52, 0.16],
      ]) {
        const q = t * (1 + (c ? 0.07 : -0.05) + N() * 0.03);
        if (q > len - 0.1) continue;
        sweepNoise(o, sr, q, g, 0.035 + q * 0.13, f * (1 - q), 380, 0.05 + q * 0.1);
        drop(o, sr, q, g * 0.28, 0.06, 130, 62, 0.04, 0.004);
      }
    } else {
      for (let i = 0; i < 16; i++) {
        const t = 0.004 + Math.pow(R(), 1.5) * 0.07;
        noise(o, sr, t, 0.5 * (1 - t * 9), 0.006, [['bp', 500 + R() * 2600, 0.8]], 0.0008);
      }
      sweepNoise(o, sr, 0.006, 0.9, di * 0.19, f * 1.25, 380, di * 0.11);
      drop(o, sr, 0.012, 0.16, di * 0.16, 118 + c * 9, 74, 0.05, 0.01);
      noise(o, sr, 0.01, 0.55, di * 0.15, [['bp', 210 + c * 34, 2.2]], 0.008);
      noise(o, sr, 0.01, 0.3, di * 0.12, [['bp', 460 + c * 60, 2.5]], 0.008);
    }
    ch.push(norm(o, 0.8, 0.08, sr));
  }
  return { sr, ch };
}
// ------------------------------------------------------------------ everything else
const S = {
  // interface
  click() {
    const o = buf(0.06);
    noise(o, SR, 0, 0.35, 0.003, [['bp', 1700, 0.9]]);
    modes(o, SR, 0, 0.5, [
      [560, 0.9, 0.01],
      [1120, 0.5, 0.006],
    ]);
    return norm(o, 0.5);
  },
  back() {
    const o = buf(0.07);
    modes(o, SR, 0, 0.5, [
      [410, 0.9, 0.012],
      [820, 0.4, 0.007],
    ]);
    noise(o, SR, 0, 0.3, 0.003, [['bp', 1200, 0.9]]);
    return norm(o, 0.45);
  },
  equip() {
    const o = buf(0.16);
    clack(o, SR, 0, 0.5, 0.8);
    clack(o, SR, 0.055, 0.8, 1);
    return norm(o, 0.6);
  },
  hit() {
    const o = buf(0.07);
    noise(o, SR, 0, 0.8, 0.0045, [['hp', 2600]]);
    modes(o, SR, 0, 0.8, [
      [2350, 1, 0.009],
      [3700, 0.6, 0.006],
      [1200, 0.5, 0.006],
    ]);
    return norm(o, 0.8);
  },
  hitarm() {
    const o = buf(0.1);
    noise(o, SR, 0, 0.5, 0.005, [['bp', 1800, 0.8]]);
    modes(o, SR, 0, 0.8, [
      [1480, 1, 0.018],
      [2230, 0.7, 0.012],
    ]);
    return norm(o, 0.75);
  },
  head() {
    const o = buf(0.42);
    noise(o, SR, 0, 0.6, 0.004, [['hp', 3000]]);
    modes(o, SR, 0, 0.5, [
      [2093, 0.9, 0.075],
      [3136, 0.8, 0.06],
      [5274, 0.5, 0.035],
      [6300, 0.25, 0.02],
    ]);
    drop(o, SR, 0, 0.5, 0.02, 420, 180, 0.01);
    return norm(o, 0.85);
  },
  kill() {
    const o = buf(0.36);
    drop(o, SR, 0, 1.1, 0.055, 190, 62, 0.03);
    for (let i = 0; i < 9; i++) noise(o, SR, 0.004 + i * 0.0075 + R() * 0.004, 0.9 * (1 - i * 0.08), 0.005, [['bp', 900 + R() * 2100, 1.1]]);
    noise(o, SR, 0, 0.7, 0.006, [['hp', 2200]]);
    modes(o, SR, 0.062, 0.42, [
      [1568, 0.9, 0.05],
      [2349, 0.7, 0.04],
    ]);
    return norm(drive(o, 1.8), 0.9);
  },
  // weapon handling
  dry() {
    const o = buf(0.06);
    clack(o, SR, 0, 1, 1.35);
    return norm(o, 0.6);
  },
  magOut() {
    const o = buf(0.3);
    clack(o, SR, 0, 0.6, 1.1);
    noise(o, SR, 0.02, 0.5, 0.045, [['bp', 1500, 1.1]], 0.012);
    noise(o, SR, 0.1, 0.4, 0.03, [['bp', 900, 1.2]], 0.01);
    drop(o, SR, 0.13, 0.4, 0.02, 260, 130, 0.012);
    return norm(o, 0.62);
  },
  magIn() {
    const o = buf(0.26);
    noise(o, SR, 0, 0.35, 0.01, [['bp', 1200, 1]], 0.004);
    clack(o, SR, 0.008, 1, 0.78);
    drop(o, SR, 0.008, 0.9, 0.03, 260, 105, 0.015);
    noise(o, SR, 0.008, 0.7, 0.014, [['bp', 700, 0.8]]);
    clack(o, SR, 0.038, 0.5, 1.25);
    return norm(o, 0.8);
  },
  bolt() {
    const o = buf(0.3);
    clack(o, SR, 0.004, 0.6, 0.95);
    noise(o, SR, 0.01, 0.35, 0.03, [['bp', 2300, 1.3]], 0.012);
    clack(o, SR, 0.085, 1.1, 0.82);
    drop(o, SR, 0.085, 0.7, 0.03, 220, 95, 0.015);
    noise(o, SR, 0.085, 0.6, 0.012, [['bp', 800, 0.8]]);
    return norm(o, 0.85);
  },
  shellIn() {
    const o = buf(0.16);
    noise(o, SR, 0, 0.35, 0.008, [['bp', 1700, 1]], 0.003);
    clack(o, SR, 0.01, 0.9, 0.9);
    drop(o, SR, 0.01, 0.4, 0.016, 240, 120, 0.01);
    return norm(o, 0.7);
  },
  pump() {
    const o = buf(0.34);
    noise(o, SR, 0, 0.6, 0.035, [['bp', 1300, 0.9]], 0.012);
    clack(o, SR, 0.05, 1, 0.66);
    noise(o, SR, 0.13, 0.5, 0.03, [['bp', 1700, 0.9]], 0.012);
    clack(o, SR, 0.18, 1.2, 0.74);
    drop(o, SR, 0.18, 0.9, 0.03, 190, 85, 0.015);
    return norm(o, 0.9);
  },
  rack() {
    const o = buf(0.18);
    noise(o, SR, 0, 0.5, 0.014, [['bp', 1400, 0.9]], 0.004);
    clack(o, SR, 0.012, 1, 0.66);
    drop(o, SR, 0.012, 0.6, 0.025, 200, 95, 0.014);
    return norm(o, 0.85);
  },
  rackfwd() {
    const o = buf(0.2);
    noise(o, SR, 0, 0.4, 0.012, [['bp', 1800, 0.9]], 0.004);
    clack(o, SR, 0.01, 1.2, 0.76);
    drop(o, SR, 0.01, 0.8, 0.028, 190, 85, 0.015);
    return norm(o, 0.9);
  },
  boltup() {
    const o = buf(0.13);
    clack(o, SR, 0, 0.8, 1.15);
    noise(o, SR, 0.02, 0.4, 0.02, [['bp', 2600, 1.3]], 0.006);
    clack(o, SR, 0.05, 0.6, 0.9);
    return norm(o, 0.75);
  },
  boltdown() {
    const o = buf(0.15);
    noise(o, SR, 0, 0.4, 0.02, [['bp', 2200, 1.2]], 0.008);
    clack(o, SR, 0.03, 1, 0.84);
    clack(o, SR, 0.07, 0.8, 1.1);
    drop(o, SR, 0.07, 0.5, 0.02, 210, 100, 0.012);
    return norm(o, 0.8);
  },
  cover() {
    const o = buf(0.24);
    clack(o, SR, 0, 0.7, 0.9);
    modes(
      o,
      SR,
      0.02,
      0.4,
      [
        [520, 1, 0.05],
        [980, 0.7, 0.04],
        [1730, 0.5, 0.03],
      ],
      0.05,
    );
    noise(o, SR, 0.03, 0.3, 0.05, [['bp', 1500, 0.9]], 0.02);
    return norm(o, 0.7);
  },
  coverclose() {
    const o = buf(0.28);
    noise(o, SR, 0, 0.3, 0.03, [['bp', 1300, 1]], 0.015);
    clack(o, SR, 0.06, 1.3, 0.6);
    modes(
      o,
      SR,
      0.06,
      0.6,
      [
        [410, 1, 0.06],
        [860, 0.7, 0.04],
      ],
      0.04,
    );
    drop(o, SR, 0.06, 1, 0.035, 190, 75, 0.015);
    return norm(o, 0.92);
  },
  belt() {
    const o = buf(0.5);
    for (let i = 0; i < 13; i++) clack(o, SR, i * 0.032 + R() * 0.012, 0.3 + R() * 0.4, 1.2 + R() * 0.5);
    return norm(o, 0.55);
  },
  open() {
    const o = buf(0.2);
    clack(o, SR, 0, 0.9, 1);
    modes(
      o,
      SR,
      0.05,
      0.5,
      [
        [640, 1, 0.04],
        [1420, 0.7, 0.03],
      ],
      0.05,
    );
    drop(o, SR, 0.05, 0.5, 0.02, 220, 110, 0.012);
    return norm(o, 0.75);
  },
  draw() {
    const o = buf(0.26);
    noise(o, SR, 0, 0.7, 0.035, [['bp', 850, 0.6]], 0.03);
    clack(o, SR, 0.12, 0.5, 1.05);
    return norm(o, 0.5);
  },
  magdrop() {
    const o = buf(0.36);
    for (const [t, g] of [
      [0, 1],
      [0.11, 0.45],
      [0.18, 0.2],
    ]) {
      modes(
        o,
        SR,
        t,
        g,
        [
          [540, 1, 0.018],
          [1260, 0.7, 0.013],
          [2300, 0.4, 0.008],
        ],
        0.1,
      );
      drop(o, SR, t, g * 0.6, 0.016, 210, 110, 0.01);
      noise(o, SR, t, g * 0.5, 0.005, [['bp', 1900, 0.8]]);
    }
    return norm(o, 0.55);
  },
  heal() {
    const o = buf(0.75);
    noise(o, SR, 0, 0.6, 0.05, [['bp', 2600, 0.8]], 0.02);
    noise(o, SR, 0.16, 0.5, 0.06, [['bp', 1900, 0.8]], 0.03);
    clack(o, SR, 0.34, 0.5, 1.3);
    noise(o, SR, 0.4, 0.7, 0.07, [['bp', 3000, 0.6]], 0.05);
    drop(o, SR, 0.34, 0.3, 0.03, 240, 130, 0.02);
    return norm(o, 0.6, 0.05);
  },
  plate() {
    const o = buf(0.5);
    noise(o, SR, 0, 0.5, 0.04, [['bp', 1000, 0.7]], 0.02);
    clack(o, SR, 0.12, 1, 0.55);
    drop(o, SR, 0.12, 1, 0.04, 190, 82, 0.02);
    modes(
      o,
      SR,
      0.12,
      0.25,
      [
        [430, 1, 0.05],
        [910, 0.6, 0.03],
      ],
      0.05,
    );
    noise(o, SR, 0.24, 0.5, 0.03, [['bp', 2400, 0.7]], 0.012);
    return norm(o, 0.75);
  },
  plateHit() {
    const o = buf(0.3);
    drop(o, SR, 0, 0.9, 0.04, 240, 90, 0.02);
    noise(o, SR, 0, 0.9, 0.008, [['bp', 1700, 0.7]]);
    modes(
      o,
      SR,
      0,
      0.7,
      [
        [620, 1, 0.05],
        [1330, 0.8, 0.035],
        [2270, 0.5, 0.02],
      ],
      0.04,
    );
    return norm(drive(o, 1.4), 0.85);
  },
  ammo() {
    const o = buf(0.5);
    for (let i = 0; i < 9; i++)
      modes(o, SR, i * 0.028 + R() * 0.015, 0.25 + R() * 0.3, [
        [2400 + R() * 2400, 1, 0.01],
        [4200 + R() * 1800, 0.5, 0.006],
      ]);
    clack(o, SR, 0.3, 0.9, 0.7);
    drop(o, SR, 0.3, 0.6, 0.03, 210, 100, 0.015);
    return norm(o, 0.6);
  },
  chargeBeep() {
    const o = buf(0.09);
    for (let i = 0; i < o.length; i++) {
      const t = i / SR,
        e = Math.min(1, t * 700, (0.08 - t) * 260);
      if (e > 0) o[i] = (Math.sin(TAU * 1320 * t) + Math.sin(TAU * 2640 * t) * 0.5 + Math.sin(TAU * 3960 * t) * 0.22) * e;
    }
    return norm(o, 0.5);
  },
  countdown() {
    const o = buf(0.3);
    modes(o, SR, 0, 0.8, [
      [392, 1, 0.06],
      [784, 0.7, 0.045],
      [1176, 0.35, 0.03],
    ]);
    drop(o, SR, 0, 0.8, 0.05, 150, 75, 0.02);
    noise(o, SR, 0, 0.4, 0.006, [['bp', 1900, 0.8]]);
    return norm(o, 0.65);
  },
  steelBuckle() {
    const o = buf(1.5);
    noise(o, SR, 0, 1.4, 0.016, [['bp', 1600, 0.6]]);
    drop(o, SR, 0, 0.9, 0.1, 140, 44, 0.05);
    noise(o, SR, 0, 1.2, 0.04, [['bp', 900, 0.6]]);
    modes(
      o,
      SR,
      0,
      0.42,
      [
        [148, 1, 0.22],
        [271, 1, 0.2],
        [463, 0.9, 0.16],
        [742, 0.7, 0.12],
        [1260, 0.5, 0.08],
        [2110, 0.3, 0.05],
      ],
      0.03,
    );
    let p = 0;
    for (let i = (0.08 * SR) | 0; i < 1.2 * SR; i++) {
      const t = i / SR,
        f = 210 + 90 * Math.sin(t * 9) + 60 * Math.sin(t * 23);
      p += (TAU * f) / SR;
      o[i] += (Math.sin(p) + 0.6 * Math.sin(p * 2.76) + 0.4 * Math.sin(p * 5.4)) * Math.exp(-t * 3.6) * 0.16 * (0.6 + 0.4 * Math.sin(t * 61));
    }
    return norm(o, 0.95, 0.2);
  },
  launch() {
    const o = buf(0.42);
    noise(o, SR, 0, 2.2, 0.022, [['bp', 1300, 0.6]]);
    drop(o, SR, 0, 0.8, 0.06, 210, 62, 0.03, 0.001);
    noise(o, SR, 0, 1.2, 0.03, [['bp', 520, 0.7]], 0.001);
    noise(o, SR, 0.01, 0.5, 0.09, [['bp', 1100, 0.6]], 0.01);
    clack(o, SR, 0.05, 0.3, 0.7);
    return norm(drive(o, 1.7), 0.92, 0.06);
  },
  ping() {
    const o = buf(0.32);
    modes(o, SR, 0, 0.5, [
      [880, 1, 0.05],
      [1760, 0.4, 0.03],
    ]);
    modes(o, SR, 0.07, 0.6, [
      [1174.7, 1, 0.07],
      [2349, 0.35, 0.04],
    ]);
    return norm(o, 0.42);
  },
  static() {
    const o = buf(0.3);
    noise(o, SR, 0, 0.8, 0.07, [['bp', 2200, 0.5]], 0.002);
    for (let i = 0; i < 9; i++) noise(o, SR, R() * 0.2, 0.6 * R(), 0.004, [['bp', 1200 + R() * 2600, 1]]);
    drop(o, SR, 0, 0.5, 0.05, 900, 180, 0.05, 0.002);
    return norm(o, 0.42, 0.05);
  },
  creak() {
    const o = buf(0.5);
    let p = 0;
    for (let i = 0; i < o.length; i++) {
      const t = i / SR,
        f = 62 + 30 * Math.sin(t * 7 + 1);
      p += f / SR;
      if (p > 1) {
        p -= 1;
        const g = 0.3 + R() * 0.7;
        for (let q = 0; q < 60 && i + q < o.length; q++)
          o[i + q] += Math.sin(q * 0.36) * Math.exp(-q / 14) * g * Math.sin(Math.PI * Math.min(1, t / 0.45));
      }
    }
    bq(o, SR, 'bp', 720, 0.8);
    return norm(o, 0.4, 0.05);
  },
  step_above() {
    const o = buf(0.3);
    noise(o, SR, 0, 2.4, 0.013, [['bp', 900, 0.7]]);
    drop(o, SR, 0, 0.4, 0.045, 150, 74, 0.02, 0.002);
    modes(
      o,
      SR,
      0.002,
      0.6,
      [
        [176, 1, 0.05],
        [268, 0.8, 0.035],
        [415, 0.7, 0.025],
        [690, 0.6, 0.016],
      ],
      0.1,
    );
    noise(o, SR, 0.004, 0.5, 0.02, [['bp', 620, 0.8]], 0.003);
    for (let i = 0; i < 4; i++) noise(o, SR, 0.03 + R() * 0.12, 0.16 * R(), 0.004, [['bp', 2200, 1.2]]);
    return norm(o, 0.7);
  },
  meleeHit() {
    const o = buf(0.3);
    drop(o, SR, 0, 0.9, 0.04, 190, 62, 0.02);
    noise(o, SR, 0, 1.8, 0.016, [['bp', 900, 0.7]]);
    for (let i = 0; i < 6; i++) noise(o, SR, 0.004 + i * 0.008, 1, 0.005, [['bp', 1200 + R() * 1800, 1]]);
    return norm(drive(o, 1.7), 0.92);
  },
  casing() {
    const o = buf(0.42);
    let t = 0;
    const f = 4100 + R() * 900;
    for (let i = 0; i < 5; i++) {
      modes(
        o,
        SR,
        t,
        0.8 * Math.pow(0.62, i),
        [
          [f, 1, 0.02],
          [f * 1.53, 0.7, 0.014],
          [f * 2.18, 0.4, 0.009],
        ],
        0.03,
      );
      t += 0.1 * Math.pow(0.62, i) + R() * 0.012;
    }
    return norm(o, 0.4);
  },
  casingSoft() {
    const o = buf(0.12);
    noise(o, SR, 0, 0.5, 0.008, [['bp', 1400, 0.9]]);
    modes(o, SR, 0, 0.4, [[3900, 0.7, 0.009]], 0.05);
    return norm(o, 0.22);
  },
  shellDrop() {
    const o = buf(0.3);
    let t = 0;
    for (let i = 0; i < 4; i++) {
      modes(
        o,
        SR,
        t,
        Math.pow(0.6, i),
        [
          [1150, 1, 0.014],
          [1900, 0.6, 0.01],
          [3300, 0.3, 0.006],
        ],
        0.06,
      );
      t += 0.085 * Math.pow(0.65, i);
    }
    return norm(o, 0.35);
  },
  ads() {
    const o = buf(0.12);
    noise(o, SR, 0, 0.5, 0.02, [['bp', 900, 0.7]], 0.012);
    modes(o, SR, 0.035, 0.14, [[2500, 1, 0.006]]);
    return norm(o, 0.22);
  },
  cloth() {
    const o = buf(0.2);
    noise(o, SR, 0, 0.6, 0.03, [['bp', 700, 0.6]], 0.03);
    noise(o, SR, 0.06, 0.4, 0.025, [['bp', 1500, 0.6]], 0.02);
    return norm(o, 0.28);
  },
  swing() {
    const o = buf(0.3);
    noise(o, SR, 0, 1, 0.055, [['bp', 620, 1.1]], 0.07);
    noise(o, SR, 0.03, 0.4, 0.035, [['bp', 1700, 1.4]], 0.05);
    return norm(o, 0.5);
  },
  // impacts
  drywall() {
    const o = buf(0.3);
    noise(o, SR, 0, 1.7, 0.012, [['bp', 1700, 0.6]]);
    noise(o, SR, 0.002, 1.2, 0.045, [['bp', 620, 0.8]], 0.002);
    drop(o, SR, 0, 0.4, 0.022, 230, 110, 0.012);
    for (let i = 0; i < 9; i++) noise(o, SR, 0.02 + R() * 0.19, 0.22 * R(), 0.004, [['bp', 1600 + R() * 2600, 1.3]]);
    return norm(o, 0.8);
  },
  wood() {
    const o = buf(0.24);
    noise(o, SR, 0, 1, 0.005, [['hp', 900]]);
    modes(
      o,
      SR,
      0,
      1,
      [
        [310, 1, 0.022],
        [690, 0.8, 0.015],
        [1180, 0.6, 0.01],
        [2050, 0.4, 0.006],
      ],
      0.12,
    );
    for (let i = 0; i < 5; i++) noise(o, SR, 0.01 + R() * 0.1, 0.3 * R(), 0.004, [['bp', 2400, 1.2]]);
    return norm(o, 0.85);
  },
  brick() {
    const o = buf(0.3);
    noise(o, SR, 0, 1.2, 0.007, [['hp', 1100]]);
    noise(o, SR, 0.001, 0.8, 0.03, [['bp', 1900, 0.7]]);
    drop(o, SR, 0, 0.6, 0.016, 300, 140, 0.01);
    for (let i = 0; i < 12; i++) noise(o, SR, 0.02 + R() * 0.22, 0.3 * R(), 0.003, [['bp', 2600 + R() * 2600, 1.6]]);
    return norm(o, 0.85);
  },
  metal() {
    const o = buf(0.5),
      f = 900 + R() * 500;
    noise(o, SR, 0, 0.7, 0.004, [['hp', 2000]]);
    modes(
      o,
      SR,
      0,
      0.8,
      [
        [f, 0.8, 0.06],
        [f * 1.61, 0.9, 0.075],
        [f * 2.63, 0.8, 0.05],
        [f * 3.9, 0.6, 0.03],
        [f * 5.4, 0.4, 0.02],
      ],
      0.03,
    );
    return norm(o, 0.8);
  },
  ricochet() {
    const o = buf(0.55);
    let p = 0;
    const f0 = 3300 + R() * 1400,
      f1 = 1100 + R() * 500;
    for (let i = 0; i < o.length; i++) {
      const t = i / SR;
      p += (TAU * (f1 + (f0 - f1) * Math.exp(-t * 5))) / SR;
      o[i] = Math.sin(p + Math.sin(p * 0.5) * 0.7) * Math.exp(-t * 8) * Math.min(1, t * 300) * 0.5;
    }
    noise(o, SR, 0, 0.5, 0.05, [['bp', 2800, 2]]);
    return norm(o, 0.5);
  },
  glass() {
    const o = buf(1.0);
    noise(o, SR, 0, 1.1, 0.014, [['hp', 2600]]);
    noise(o, SR, 0.004, 0.5, 0.05, [['bp', 5200, 0.8]]);
    for (let i = 0; i < 46; i++) {
      const t = Math.pow(R(), 2) * 0.62;
      modes(o, SR, t, 0.32 * (1 - t) * (0.3 + R()), [[2300 + R() * 7600, 1, 0.008 + R() * 0.03]]);
    }
    for (let i = 0; i < 12; i++) noise(o, SR, 0.15 + R() * 0.6, 0.12, 0.004, [['hp', 4200]]);
    return norm(o, 0.85);
  },
  glassTick() {
    const o = buf(0.2);
    noise(o, SR, 0, 0.7, 0.004, [['hp', 3500]]);
    modes(
      o,
      SR,
      0,
      0.7,
      [
        [3900, 1, 0.02],
        [6100, 0.7, 0.014],
      ],
      0.1,
    );
    return norm(o, 0.6);
  },
  fabric() {
    const o = buf(0.14);
    noise(o, SR, 0, 1, 0.018, [['lp', 900]]);
    drop(o, SR, 0, 0.5, 0.02, 170, 90, 0.012);
    return norm(o, 0.55);
  },
  dirt() {
    const o = buf(0.24);
    noise(o, SR, 0, 1, 0.02, [['lp', 1300]]);
    noise(o, SR, 0.01, 0.4, 0.05, [['bp', 2300, 0.8]], 0.008);
    drop(o, SR, 0, 0.6, 0.025, 160, 75, 0.012);
    return norm(o, 0.6);
  },
  plastic() {
    const o = buf(0.16);
    noise(o, SR, 0, 0.8, 0.005, [['bp', 2100, 0.8]]);
    modes(
      o,
      SR,
      0,
      0.8,
      [
        [780, 1, 0.012],
        [1490, 0.7, 0.009],
        [2400, 0.4, 0.006],
      ],
      0.15,
    );
    return norm(o, 0.7);
  },
  electronics() {
    const o = buf(0.5);
    S._plastic(o);
    for (let i = 0; i < 14; i++) noise(o, SR, 0.02 + R() * 0.35, 0.5 * R(), 0.003, [['hp', 3500]]);
    for (let i = (0.03 * SR) | 0; i < 0.3 * SR; i++) if (((i / 180) | 0) % 3 === 0) o[i] += N() * 0.14 * Math.sin(i * 0.11);
    return norm(o, 0.7);
  },
  _plastic(o) {
    noise(o, SR, 0, 0.8, 0.005, [['bp', 2100, 0.8]]);
    modes(
      o,
      SR,
      0,
      0.8,
      [
        [780, 1, 0.012],
        [1490, 0.7, 0.009],
      ],
      0.1,
    );
  },
  flesh() {
    const o = buf(0.18);
    noise(o, SR, 0, 0.8, 0.014, [['bp', 750, 0.9]]);
    drop(o, SR, 0, 1, 0.026, 190, 80, 0.012);
    noise(o, SR, 0.008, 0.4, 0.02, [['bp', 2100, 1]], 0.004);
    return norm(o, 0.75);
  },
  hurt() {
    const o = buf(0.3);
    drop(o, SR, 0, 1.2, 0.05, 150, 58, 0.03);
    noise(o, SR, 0, 0.7, 0.018, [['bp', 620, 0.8]]);
    noise(o, SR, 0.01, 0.3, 0.05, [['lp', 500]]);
    return norm(drive(o, 1.6), 0.85);
  },
  bodyfall() {
    const o = buf(0.5);
    drop(o, SR, 0, 1, 0.05, 120, 52, 0.03, 0.003);
    noise(o, SR, 0, 0.7, 0.03, [['lp', 700]]);
    drop(o, SR, 0.13, 0.7, 0.05, 100, 48, 0.03, 0.003);
    noise(o, SR, 0.13, 0.5, 0.04, [['bp', 500, 0.7]]);
    modes(o, SR, 0.16, 0.12, METAL);
    return norm(o, 0.7);
  },
  whizz() {
    const o = buf(0.22);
    noise(o, SR, 0, 1.4, 0.004, [['hp', 2500]]);
    let y = 0,
      z = 0;
    for (let i = 0; i < o.length; i++) {
      const t = i / SR,
        f = 1200 + 3600 * Math.exp(-t * 22),
        a = (TAU * f) / SR;
      const h = N() - y - z * 0.35;
      z += a * h;
      y += a * z;
      if (Math.abs(y) > 8) y = z = 0;
      o[i] += z * Math.exp(-t * 20) * 0.5;
    }
    return norm(o, 0.7);
  },
  // steps
  step_wood() {
    const o = buf(0.16);
    drop(o, SR, 0, 0.5, 0.02, 180, 92, 0.012, 0.002);
    modes(
      o,
      SR,
      0,
      0.34,
      [
        [290, 1, 0.02],
        [560, 0.8, 0.014],
        [980, 0.5, 0.009],
      ],
      0.15,
    );
    noise(o, SR, 0, 1, 0.009, [['bp', 1700, 0.7]]);
    noise(o, SR, 0.022, 0.4, 0.01, [['bp', 2400, 0.8]], 0.003);
    if (R() > 0.55) modes(o, SR, 0.05, 0.05, [[610, 1, 0.02]], 0.2);
    return norm(o, 0.6);
  },
  step_hard() {
    const o = buf(0.12);
    noise(o, SR, 0, 1.3, 0.008, [['bp', 2100, 0.7]]);
    drop(o, SR, 0, 0.4, 0.014, 210, 110, 0.01);
    noise(o, SR, 0.02, 0.3, 0.012, [['bp', 3000, 0.8]], 0.004);
    return norm(o, 0.55);
  },
  step_soft() {
    const o = buf(0.14);
    noise(o, SR, 0, 1.3, 0.016, [['bp', 850, 0.6]], 0.003);
    drop(o, SR, 0, 0.35, 0.018, 120, 70, 0.012, 0.003);
    return norm(o, 0.42);
  },
  step_grass() {
    const o = buf(0.18);
    for (let i = 0; i < 7; i++) noise(o, SR, R() * 0.07, 0.4 + R() * 0.5, 0.009, [['bp', 2000 + R() * 2400, 0.8]], 0.003);
    drop(o, SR, 0, 0.4, 0.016, 110, 70, 0.012, 0.003);
    return norm(o, 0.45);
  },
  step_metal() {
    const o = buf(0.24);
    drop(o, SR, 0, 0.5, 0.02, 190, 95, 0.012);
    modes(
      o,
      SR,
      0,
      0.5,
      [
        [430, 1, 0.05],
        [910, 0.7, 0.035],
        [1720, 0.4, 0.02],
      ],
      0.08,
    );
    noise(o, SR, 0, 0.3, 0.005, [['hp', 1800]]);
    return norm(o, 0.55);
  },
  land() {
    const o = buf(0.3);
    drop(o, SR, 0, 1.1, 0.04, 130, 55, 0.022, 0.002);
    noise(o, SR, 0, 0.7, 0.02, [['bp', 800, 0.6]]);
    noise(o, SR, 0.03, 0.3, 0.05, [['bp', 1400, 0.7]], 0.01);
    return norm(o, 0.8);
  },
  // blasts and debris
  debris() {
    const o = buf(1.5);
    for (let i = 0; i < 80; i++) {
      const t = Math.pow(R(), 1.35) * 1.25,
        g = (1 - t / 1.5) * (0.2 + R() * 0.8);
      if (R() > 0.3) noise(o, SR, t, g * 0.8, 0.003 + R() * 0.01, [['bp', 500 + R() * 2600, 1]]);
      else
        modes(o, SR, t, g * 0.5, [
          [260 + R() * 700, 1, 0.016],
          [900 + R() * 900, 0.5, 0.01],
        ]);
    }
    noise(o, SR, 0, 0.24, 0.3, [['bp', 1800, 0.5]], 0.05);
    return norm(o, 0.7);
  },
  *explosion() {
    const ch = [];
    for (let c = 0; c < 2; c++) {
      reseed(700 + c * 31);
      const o = buf(1.9),
        q = buf(1.9);
      for (let i = 0; i < 12; i++) o[i] = 1.3;
      noise(o, SR, 0, 2, 0.03, [['hp', 900]], 0.0001);
      noise(o, SR, 0, 2.6, 0.11, [['bp', 1100, 0.5]], 0.001);
      sweepNoise(o, SR, 0, 3.4, 0.2, 6200, 420, 0.16);
      yield;
      drive(o, 2.4);
      drop(q, SR, 0, 1.5, 0.24, 135, 32, 0.11, 0.001);
      noise(q, SR, 0.02, 0.8, 0.42, [['lp', 260]], 0.02);
      drive(q, 1.8);
      mix(o, q, 0.62);
      for (let i = 0; i < 34; i++) {
        const t = 0.12 + Math.pow(R(), 1.4) * 1.4;
        noise(o, SR, t, 0.2 * R() * (1 - t / 2), 0.006, [['bp', 700 + R() * 2600, 1]]);
      }
      ch.push(norm(o, 0.98, 0.2));
      yield;
    }
    return { sr: SR, ch };
  },
  *bigExplosion() {
    const ch = [];
    for (let c = 0; c < 2; c++) {
      reseed(811 + c * 37);
      const o = buf(3.4),
        q = buf(3.4);
      for (let i = 0; i < 20; i++) o[i] = 1.4;
      noise(o, SR, 0, 2.2, 0.05, [['hp', 800]], 0.0001);
      noise(o, SR, 0, 2.8, 0.2, [['bp', 900, 0.5]], 0.001);
      sweepNoise(o, SR, 0, 3.6, 0.42, 5600, 340, 0.3);
      yield;
      sweepNoise(o, SR, 0.19, 1.6, 0.5, 1400, 260, 0.3);
      drive(o, 2.6);
      drop(q, SR, 0, 1.6, 0.55, 112, 26, 0.25, 0.001);
      noise(q, SR, 0.05, 0.9, 0.8, [['lp', 190]], 0.05);
      yield;
      drive(q, 2);
      mix(o, q, 0.72);
      for (let i = 0; i < 70; i++) {
        const t = 0.2 + Math.pow(R(), 1.2) * 2.7;
        noise(o, SR, t, 0.26 * R() * (1 - t / 3.6), 0.008, [['bp', 400 + R() * 2400, 0.9]]);
      }
      ch.push(norm(o, 0.98, 0.4));
      yield;
    }
    return { sr: SR, ch };
  },
  *breach() {
    const ch = [];
    for (let c = 0; c < 2; c++) {
      reseed(633 + c * 41);
      const o = buf(2.2),
        q = buf(2.2);
      for (let i = 0; i < 10; i++) o[i] = 1.5;
      noise(o, SR, 0, 2.6, 0.018, [['hp', 1500]], 0.00005);
      noise(o, SR, 0.0015, 2.6, 0.06, [['bp', 2000, 0.6]]);
      noise(o, SR, 0.002, 2, 0.09, [['bp', 700, 0.6]]);
      sweepNoise(o, SR, 0, 3, 0.11, 7800, 480, 0.1);
      drive(o, 2.6);
      drop(q, SR, 0, 1.6, 0.3, 165, 30, 0.1, 0.0008);
      yield;
      drive(q, 1.9);
      mix(o, q, 0.7);
      for (let i = 0; i < 10; i++) {
        const t = 0.03 + R() * 0.16;
        modes(
          o,
          SR,
          t,
          0.35,
          [
            [240 + R() * 500, 1, 0.03],
            [800 + R() * 700, 0.6, 0.018],
          ],
          0.1,
        );
      }
      for (let i = 0; i < 60; i++) {
        const t = 0.1 + Math.pow(R(), 1.4) * 1.7;
        noise(o, SR, t, 0.3 * R() * (1 - t / 2.2), 0.005, [['bp', 700 + R() * 3000, 1]]);
      }
      ch.push(norm(o, 0.98, 0.25));
      yield;
    }
    return { sr: SR, ch };
  },
  flashbang() {
    const o = buf(1.1);
    for (let i = 0; i < 8; i++) o[i] = 1.6;
    noise(o, SR, 0, 3, 0.016, [['hp', 1800]], 0.00005);
    noise(o, SR, 0, 2.4, 0.05, [['bp', 1500, 0.5]]);
    sweepNoise(o, SR, 0, 3.4, 0.08, 9000, 700, 0.08);
    drop(o, SR, 0, 0.7, 0.08, 240, 70, 0.05, 0.0006);
    drive(o, 2.6);
    noise(o, SR, 0.02, 0.22, 0.22, [['bp', 1400, 0.5]], 0.02);
    return norm(o, 0.98, 0.1);
  },
  ring() {
    const o = buf(4.2);
    for (let i = 0; i < o.length; i++) {
      const t = i / SR,
        e = Math.min(1, t * 6) * Math.exp(-t * 0.85);
      o[i] = (Math.sin(TAU * 3170 * t) * 0.5 + Math.sin(TAU * 3182.5 * t) * 0.4 + Math.sin(TAU * 4710 * t) * 0.18) * e;
    }
    return norm(o, 0.3, 0.4);
  },
  smoke() {
    const o = buf(2.6);
    noise(o, SR, 0, 0.7, 0.012, [['bp', 1500, 0.8]]);
    noise(o, SR, 0.02, 1, 0.75, [['bp', 3600, 0.5]], 0.06, 2.5);
    noise(o, SR, 0.02, 0.5, 0.6, [['bp', 900, 0.7]], 0.1, 2.5);
    return norm(o, 0.5, 0.3);
  },
  bounce() {
    const o = buf(0.26);
    clack(o, SR, 0, 0.9, 0.62);
    modes(
      o,
      SR,
      0,
      0.7,
      [
        [640, 0.8, 0.035],
        [1370, 0.8, 0.03],
        [2480, 0.5, 0.02],
      ],
      0.1,
    );
    drop(o, SR, 0, 0.5, 0.014, 260, 130, 0.008);
    return norm(o, 0.7);
  },
  throw() {
    const o = buf(0.36);
    modes(o, SR, 0, 0.4, [
      [3400, 0.9, 0.02],
      [5100, 0.6, 0.014],
    ]);
    noise(o, SR, 0.07, 1, 0.05, [['bp', 800, 0.8]], 0.06);
    return norm(o, 0.5);
  },
  stick() {
    const o = buf(0.18);
    noise(o, SR, 0, 0.8, 0.008, [['bp', 1200, 0.8]]);
    drop(o, SR, 0, 0.9, 0.02, 240, 110, 0.012);
    modes(o, SR, 0.045, 0.4, [[1900, 1, 0.02]]);
    return norm(o, 0.65);
  },
  gadgetBreak() {
    const o = buf(0.6);
    S._plastic(o);
    noise(o, SR, 0, 0.9, 0.01, [['hp', 1500]]);
    let p = 0;
    for (let i = (0.04 * SR) | 0; i < 0.4 * SR; i++) {
      const t = i / SR;
      p += (TAU * (1900 * Math.exp(-t * 5) + 90)) / SR;
      o[i] += Math.sign(Math.sin(p)) * 0.12 * Math.exp(-t * 7);
    }
    for (let i = 0; i < 12; i++) noise(o, SR, 0.02 + R() * 0.4, 0.4 * R(), 0.003, [['hp', 3000]]);
    return norm(o, 0.7);
  },
  wire() {
    const o = buf(0.8);
    for (let i = 0; i < 26; i++) modes(o, SR, R() * 0.6, 0.2 + R() * 0.3, [[1500 + R() * 4200, 1, 0.02 + R() * 0.04]]);
    noise(o, SR, 0, 0.25, 0.2, [['bp', 3300, 0.8]], 0.05);
    return norm(o, 0.5);
  },
  hammer() {
    const o = buf(0.2);
    noise(o, SR, 0, 0.9, 0.004, [['hp', 1500]]);
    modes(
      o,
      SR,
      0,
      0.9,
      [
        [390, 1, 0.02],
        [2350, 0.9, 0.03],
        [3610, 0.6, 0.02],
      ],
      0.05,
    );
    drop(o, SR, 0, 0.8, 0.02, 210, 105, 0.012);
    return norm(o, 0.8);
  },
  sledge() {
    const o = buf(0.6);
    noise(o, SR, 0, 1, 0.012, [['bp', 1300, 0.5]]);
    drop(o, SR, 0, 0.8, 0.07, 170, 52, 0.035, 0.001);
    noise(o, SR, 0, 2, 0.035, [['bp', 760, 0.6]], 0.0006);
    sweepNoise(o, SR, 0, 2.2, 0.06, 4600, 500, 0.05);
    modes(
      o,
      SR,
      0.004,
      0.7,
      [
        [260, 1, 0.03],
        [560, 0.8, 0.02],
        [1240, 0.6, 0.014],
      ],
      0.1,
    );
    drive(o, 1.8);
    for (let i = 0; i < 20; i++) noise(o, SR, 0.04 + R() * 0.42, 0.28 * R(), 0.005, [['bp', 900 + R() * 2600, 1]]);
    return norm(o, 0.95, 0.05);
  },
  reinforce() {
    const o = buf(1.5);
    for (let k = 0; k < 3; k++) {
      const a = 0.06 + k * 0.26;
      let p = 0;
      for (let i = (a * SR) | 0; i < (a + 0.17) * SR; i++) {
        const t = i / SR - a,
          e = Math.min(1, t * 60) * Math.min(1, (0.17 - t) * 60);
        p += (TAU * (155 + 55 * Math.min(1, t * 9))) / SR;
        o[i] += (((p / TAU) % 1) * 2 - 1 + Math.sin(p * 7) * 0.5) * e * 0.2 + N() * e * 0.05;
      }
    }
    bq(o, SR, 'bp', 1500, 0.4);
    for (let i = 0; i < o.length; i++) o[i] *= 1.6;
    const t = 0.92;
    noise(o, SR, t, 1.3, 0.01, [['bp', 1700, 0.6]]);
    drop(o, SR, t, 1.9, 0.09, 130, 48, 0.04);
    modes(
      o,
      SR,
      t,
      1.1,
      [
        [212, 1, 0.16],
        [387, 0.9, 0.13],
        [655, 0.7, 0.1],
        [1130, 0.6, 0.07],
        [1910, 0.5, 0.05],
        [3170, 0.3, 0.03],
      ],
      0.02,
    );
    return norm(o, 0.95, 0.06);
  },
  boards() {
    const o = buf(0.5);
    for (const t of [0, 0.16]) {
      noise(o, SR, t, 0.8, 0.006, [['hp', 900]]);
      modes(
        o,
        SR,
        t,
        0.9,
        [
          [280, 1, 0.03],
          [560, 0.8, 0.02],
          [1050, 0.5, 0.012],
        ],
        0.1,
      );
      drop(o, SR, t, 0.8, 0.025, 180, 80, 0.014);
    }
    return norm(o, 0.75);
  },
  beep() {
    const o = buf(0.13);
    for (let i = 0; i < o.length; i++) {
      const t = i / SR,
        e = Math.min(1, t * 500) * Math.min(1, (0.12 - t) * 200);
      if (e > 0) o[i] = (Math.sin(TAU * 1975 * t) + Math.sin(TAU * 3950 * t) * 0.35 + Math.sin(TAU * 5925 * t) * 0.16) * e;
    }
    return norm(o, 0.55);
  },
  tick() {
    const o = buf(0.05);
    modes(o, SR, 0, 0.8, [
      [1700, 1, 0.006],
      [2900, 0.5, 0.004],
    ]);
    return norm(o, 0.35);
  },
  heart() {
    const o = buf(0.5);
    drop(o, SR, 0, 1, 0.045, 82, 46, 0.03, 0.006);
    drop(o, SR, 0.17, 0.75, 0.05, 72, 42, 0.03, 0.006);
    noise(o, SR, 0, 0.12, 0.02, [['lp', 300]], 0.005);
    return norm(drive(o, 1.7), 0.8);
  },
  squelch() {
    const o = buf(0.13);
    noise(o, SR, 0, 1, 0.03, [['bp', 2100, 0.7]], 0.001);
    modes(o, SR, 0, 0.3, [[1500, 1, 0.012]]);
    return norm(o, 0.32);
  },
  // pseudo speech: glottal pulses through moving formants, squeezed into a radio band. The words are on screen.
  // loops (made seamless by crossfading the end into the start)
  *drone() {
    const n = 1.2,
      o = buf(n + 0.1);
    const fs = [87.5, 175, 262.5, 350, 525];
    for (let i = 0; i < o.length; i++) {
      const t = i / SR;
      let v = 0;
      for (let k = 0; k < 5; k++) v += Math.sin(TAU * fs[k] * t + Math.sin(TAU * 5 * t) * 0.3 * k) * [0.5, 0.8, 0.45, 0.3, 0.2][k];
      o[i] = v * (0.82 + 0.18 * Math.sin(TAU * 15 * t)) + N() * 0.12;
    }
    yield;
    bq(o, SR, 'hp', 140);
    return { sr: SR, ch: [norm(loopify(o, 0.1, SR), 0.45, 0)], loop: true };
  },
  windOut: () => air(false),
  nightOut: () => air(true),
  *roomTone() {
    const sr = LSR,
      o = buf(5.5, sr);
    reseed(5);
    let y = 0;
    for (let i = 0; i < o.length; i++) {
      y += (N() - y) * 0.02;
      const t = i / sr;
      o[i] = y * 1.2 + Math.sin(TAU * 60 * t) * 0.02 + Math.sin(TAU * 120 * t) * 0.03 + Math.sin(TAU * 180 * t) * 0.012;
    }
    yield;
    return { sr, ch: [norm(loopify(o, 0.5, sr), 0.3, 0, sr)], loop: true };
  },
  // a furnace that burns low: a deep breath, and coal that settles
  *fire() {
    const sr = LSR,
      L = 6,
      o = buf(L + 0.5, sr);
    reseed(31);
    let y = 0,
      z = 0;
    for (let i = 0; i < o.length; i++) {
      const t = i / sr;
      y += (N() - y) * 0.03;
      z += (y - z) * 0.05;
      o[i] = z * (2.2 + 0.7 * Math.sin((TAU * t) / 1.5) + 0.5 * Math.sin((TAU * t) / 0.75 + 1)) + y * 0.12;
    }
    yield;
    for (let k = 0; k < 38; k++) {
      const a = (R() * (L - 0.1) * sr) | 0,
        v = 0.03 + 0.16 * R() ** 3,
        q = 90 + R() * 500;
      for (let i = 0; i < 0.03 * sr; i++) o[a + i] += N() * v * Math.exp((-i / sr) * q);
    }
    return { sr, ch: [norm(loopify(o, 0.5, sr), 0.5, 0, sr)], loop: true };
  },
  // a transformer, a switchboard, the choke of an old tube: mains and its harmonics, never quite steady
  *mains() {
    const sr = LSR,
      o = buf(4.3, sr);
    reseed(47);
    let y = 0;
    for (let i = 0; i < o.length; i++) {
      const t = i / sr,
        w = 1 + 0.12 * Math.sin((TAU * t) / 2) + 0.07 * Math.sin((TAU * t) / 0.8);
      y += (N() - y) * 0.3;
      o[i] = w * (Math.sin(TAU * 120 * t) + 0.55 * Math.sin(TAU * 240 * t + 1) + 0.3 * Math.sin(TAU * 360 * t + 2) + 0.22 * Math.sin(TAU * 600 * t) + 0.1 * Math.sin(TAU * 1080 * t)) + y * 0.05;
    }
    yield;
    return { sr, ch: [norm(loopify(o, 0.3, sr), 0.4, 0, sr)], loop: true };
  },
  // one drop into standing water in a big room
  drip() {
    const o = buf(0.3);
    let p = 0;
    const f = 1050;
    for (let i = 0; i < o.length; i++) {
      const t = i / SR;
      p += (TAU * f * (1 + t * 6)) / SR;
      o[i] = Math.sin(p) * Math.min(1, t * 1200) * Math.exp(-t * 42) + N() * 0.25 * Math.exp(-t * 700);
    }
    return norm(o, 0.5);
  },
  // iron that cools down
  cooling() {
    const o = buf(0.5);
    modes(o, SR, 0, 0.5, [[2210, 1, 0.05], [3480, 0.6, 0.035], [5120, 0.35, 0.02], [820, 0.3, 0.03]]);
    return norm(o, 0.4);
  },
  dog() {
    const sr = LSR,
      o = buf(1.5, sr);
    for (const [t0, k] of [
      [0, 1],
      [0.27, 0.94],
      [0.86, 1.05],
    ]) {
      let p = 0;
      for (let i = 0; i < 0.16 * sr; i++) {
        const t = i / sr;
        p += (TAU * k * (300 + 260 * Math.sin(Math.PI * Math.min(1, t / 0.13)))) / sr;
        o[((t0 * sr) | 0) + i] +=
          (Math.sin(p) + Math.sin(p * 2) * 0.6 + Math.sin(p * 3) * 0.4 + N() * 0.35) * Math.sin(Math.PI * Math.min(1, t / 0.15));
      }
    }
    bq(o, sr, 'bp', 780, 0.6);
    for (let i = o.length - 1; i > 3000; i--) o[i] += o[i - 2900] * 0.3;
    return { sr, ch: [norm(o, 0.4, 0.1, sr)] };
  },
  // music
  *mTitle() {
    const bpm = 84,
      b = 60 / bpm,
      sr = LSR,
      L = 32 * b,
      o = buf(L, sr);
    reseed(31);
    const CH = [
      [38, 57, 62, 65],
      [34, 58, 62, 65],
      [41, 57, 60, 65],
      [36, 55, 60, 64],
    ];
    for (let k = 0; k < 4; k++) {
      const [bass, ...pad] = CH[k];
      for (const n of pad) {
        padNote(o, sr, k * 8 * b, 8 * b, n, 0.085, 1500);
        yield;
      }
      for (let q = 0; q < 8; q++)
        if (q % 4 !== 3) {
          bassNote(o, sr, (k * 8 + q) * b, b * 0.85, bass, 0.34);
        }
      yield;
      for (const [q, n] of [
        [1.5, 0],
        [2.5, 1],
        [4, 2],
        [5.5, 1],
        [6.5, 2],
      ])
        pluck(o, sr, (k * 8 + q) * b, pad[n] + 12, 0.2);
      yield;
    }
    for (let q = 0; q < 32; q++) {
      if (q % 4 === 0) thud(o, sr, q * b, 0.55);
      if (q % 4 === 2) tap(o, sr, q * b, 0.26);
      if (q % 2) tick2(o, sr, q * b, 0.07);
      if (q % 8 === 7) tick2(o, sr, (q + 0.5) * b, 0.09);
    }
    yield;
    return { sr, ch: [wrapNorm(o, 0.62)], loop: true };
  },
  *mPrep() {
    const bpm = 96,
      b = 60 / bpm,
      sr = LSR,
      L = 32 * b,
      o = buf(L, sr);
    reseed(32); // Dm  Bb  Gm  A : low pads, muted pulse, a hammer now and then
    const CH = [
      [38, 50, 57, 65],
      [34, 50, 58, 65],
      [43, 55, 58, 62],
      [45, 52, 57, 61],
    ];
    for (let k = 0; k < 4; k++) {
      const [bass, ...pad] = CH[k],
        t = k * 8 * b;
      for (const n of pad) {
        padNote(o, sr, t, 8.6 * b, n, 0.055, 950);
        yield;
      }
      for (let q = 0; q < 16; q++) {
        const g = [1, 0, 0.5, 0, 0.7, 0, 0.5, 0.35][q % 8];
        if (g) bassNote(o, sr, t + (q * b) / 2, b * 0.34, bass, 0.2 * g);
      }
      yield;
      pluck(o, sr, t + 3 * b, pad[2] + 12, 0.13);
      pluck(o, sr, t + 6.5 * b, pad[1] + 12, 0.1);
    }
    for (let q = 0; q < 32; q++) {
      if (q % 4 === 0) thud(o, sr, q * b, 0.42);
      if (q % 8 === 6) tap(o, sr, q * b, 0.2);
      if (q % 2) tick2(o, sr, q * b, 0.05);
    }
    yield;
    return { sr, ch: [wrapNorm(o, 0.6)], loop: true };
  },
  *mTense() {
    const bpm = 126,
      b = 60 / bpm,
      sr = LSR,
      L = 32 * b,
      o = buf(L, sr);
    reseed(33); // Dm  Eb  Dm  A7 over a driving eighth-note bass
    const RT = [38, 39, 38, 33],
      PD = [
        [62, 65, 69],
        [63, 67, 70],
        [62, 65, 69],
        [61, 64, 67],
      ],
      SH = [0, 0, 12, 0, 0, 7, 0, 12];
    for (let k = 0; k < 4; k++) {
      for (let i = 0; i < 16; i++) bassNote(o, sr, (k * 8 + i / 2) * b, b * 0.38, RT[k] + SH[i % 8], i % 4 === 0 ? 0.32 : 0.24);
      yield;
      for (const n of PD[k]) {
        padNote(o, sr, k * 8 * b, 8.4 * b, n, 0.035 + k * 0.008, 1900);
        yield;
      }
      for (let i = 0; i < 8; i++) pluck(o, sr, (k * 8 + i + 0.5) * b, PD[k][i % 3] + 12, 0.07 + k * 0.015);
    }
    for (let i = 0; i < 128; i++) tick2(o, sr, (i * b) / 4, i % 4 === 0 ? 0.13 : i % 2 ? 0.04 : 0.07);
    yield;
    for (let q = 0; q < 32; q++) {
      thud(o, sr, q * b, 0.5);
      if (q % 2) tap(o, sr, q * b, 0.2);
      if (q >= 28) tap(o, sr, (q + 0.5) * b, 0.16);
    }
    return { sr, ch: [wrapNorm(o, 0.62)], loop: true };
  },
  *win() {
    const sr = LSR,
      o = buf(3.4, sr);
    reseed(41);
    thud(o, sr, 0, 0.9);
    tap(o, sr, 0.18, 0.5);
    for (const [t, ns] of [
      [0, [46, 58, 62, 65]],
      [0.36, [48, 60, 64, 67]],
      [0.72, [50, 57, 62, 66, 69]],
    ]) {
      for (const n of ns) brass(o, sr, t, t === 0.72 ? 2.2 : 0.34, n + 12, 0.16);
      thud(o, sr, t, 0.8);
      yield;
    }
    return { sr, ch: [norm(drive(o, 1.4), 0.75, 0.5, sr)] };
  },
  *lose() {
    const sr = LSR,
      o = buf(3.4, sr);
    reseed(42);
    thud(o, sr, 0, 0.9);
    for (const [t, ns] of [
      [0, [50, 57, 62, 65]],
      [0.55, [43, 55, 58, 62]],
      [1.1, [45, 52, 57, 61]],
      [1.75, [38, 50, 53, 57]],
    ]) {
      for (const n of ns) brass(o, sr, t, t > 1.5 ? 1.6 : 0.6, n + 12, 0.15, 2600);
      thud(o, sr, t, 0.7, 48);
      yield;
    }
    return { sr, ch: [norm(drive(o, 1.4), 0.7, 0.6, sr)] };
  },
  *start() {
    const sr = LSR,
      o = buf(1.8, sr);
    reseed(43);
    for (let i = 0; i < 4; i++) {
      thud(o, sr, i * 0.09, 0.35 + i * 0.15);
    }
    for (const n of [38, 50, 57, 62]) brass(o, sr, 0.36, 1.1, n + 12, 0.17, 3600);
    thud(o, sr, 0.36, 1.1, 50);
    yield;
    return { sr, ch: [norm(drive(o, 1.7), 0.75, 0.3, sr)] };
  },
};
const hz = n => 440 * Math.pow(2, (n - 69) / 12);
// eleven seconds of air. By day birds sing in it, at night after the rain water still runs off the roofs and a town hums far away
function* air(night) {
  const sr = LSR,
    L = 11,
    ch = [];
  for (let c = 0; c < 2; c++) {
    reseed(77 + c * 9);
    const o = buf(L + 1, sr);
    let y = 0,
      z = 0;
    for (let i = 0; i < o.length; i++) {
      const t = i / sr,
        f = 260 + 170 * Math.sin((TAU * t) / 5.5 + c) + 90 * Math.sin((TAU * t) / 2.2 + 2),
        a = (TAU * f) / sr;
      const h = N() - y - z * 1.3;
      z += a * h;
      y += a * z;
      o[i] = z * (0.5 + 0.3 * Math.sin((TAU * t) / 11 + c)) * 0.3;
      if ((i & 32767) === 0) yield;
    }
    if (night) {
      let lo = 0,
        far = 0;
      for (let i = 0; i < o.length; i++) {
        lo += (N() - lo) * 0.012;
        far += (lo - far) * 0.03;
        o[i] = o[i] * 0.6 + far * 0.2;
      }
      yield;
      // drops into puddles: a short falling tone each, most of them far off
      for (let b = 0; b < 46; b++) {
        const t0 = R() * (L - 0.2),
          f = 900 + R() * 1900,
          v = 0.004 + 0.028 * R() ** 4;
        let p = 0;
        for (let i = 0; i < 0.09 * sr; i++) {
          const t = i / sr;
          p += (TAU * f * (1 + t * 5)) / sr;
          o[((t0 * sr) | 0) + i] += Math.sin(p) * v * Math.min(1, t * 900) * Math.exp(-t * 58);
        }
      }
    } else for (let b = 0; b < 15; b++) bird(o, sr, 0.3 + R() * (L - 1.4), 0.012 + R() * 0.03);
    yield;
    ch.push(loopify(o, 1, sr));
  }
  let m = 0;
  for (const o of ch) for (const v of o) m = Math.max(m, Math.abs(v));
  for (const o of ch) for (let i = 0; i < o.length; i++) o[i] *= 0.5 / m;
  return { sr, ch, loop: true };
}
function loopify(o, sec, sr) {
  const n = (sec * sr) | 0,
    L = o.length - n,
    r = o.slice(0, L);
  for (let i = 0; i < n; i++) {
    const k = i / n;
    r[i] = o[i] * Math.sqrt(k) + o[L + i] * Math.sqrt(1 - k);
  }
  return r;
}
function wrapNorm(o, p) {
  let m = 1e-6;
  for (const v of o) m = Math.max(m, Math.abs(v));
  const k = (2 * p) / m;
  for (let i = 0; i < o.length; i++) o[i] = Math.tanh((o[i] * k) / p) * p;
  return o;
}
function padNote(o, sr, t, d, n, g, fc = 700) {
  const f = hz(n),
    s = (t * sr) | 0,
    N0 = (d * sr) | 0,
    L = o.length;
  let y = 0,
    z = 0;
  const p = [R(), R(), R()],
    w = [(f * 0.9965) / sr, f / sr, (f * 1.0042) / sr],
    at = Math.min(1.2, d * 0.25) * sr;
  for (let i = 0; i < N0; i++) {
    let v = 0;
    for (let k = 0; k < 3; k++) {
      p[k] += w[k];
      if (p[k] > 1) p[k] -= 1;
      v += p[k] * 2 - 1;
    }
    const a = (TAU * fc * (1 + 0.35 * Math.sin((i / sr) * 0.9))) / sr;
    y += (v - y) * a;
    z += (y - z) * a;
    const e = Math.min(1, i / at, (N0 - i) / at);
    o[(s + i) % L] += z * e * g;
  }
}
function bassNote(o, sr, t, d, n, g) {
  const f = hz(n),
    s = (t * sr) | 0,
    N0 = (d * sr) | 0,
    L = o.length;
  let p = 0,
    y = 0;
  for (let i = 0; i < N0; i++) {
    p += f / sr;
    if (p > 1) p -= 1;
    const u = i / sr,
      a = (TAU * (420 + 1700 * Math.exp(-u * 11))) / sr;
    y += ((p < 0.5 ? 1 : -1) * 0.7 + (p * 2 - 1) * 0.5 - y) * a;
    o[(s + i) % L] += y * g * Math.min(1, u * 300, (N0 - i) / 300) * (0.4 + 0.6 * Math.exp(-u * 5));
  }
}
function pluck(o, sr, t, n, g) {
  const f = hz(n),
    s = (t * sr) | 0,
    L = o.length,
    N0 = (0.9 * sr) | 0;
  for (let i = 0; i < N0; i++) {
    const u = i / sr,
      m = Math.sin(TAU * f * 2 * u) * 1.6 * Math.exp(-u * 14),
      v = Math.sin(TAU * f * u + m) * Math.exp(-u * 6) * Math.min(1, u * 400) * g;
    o[(s + i) % L] += v;
    o[(s + i + ((sr * 0.27) | 0)) % L] += v * 0.32;
  }
}
function brass(o, sr, t, d, n, g, fc = 4200) {
  const f = hz(n),
    s = (t * sr) | 0,
    N0 = Math.min((d * sr) | 0, o.length - s);
  let p = R(),
    q = R(),
    y = 0,
    z = 0;
  for (let i = 0; i < N0; i++) {
    p += (f * 0.998) / sr;
    q += (f * 1.003) / sr;
    if (p > 1) p -= 1;
    if (q > 1) q -= 1;
    const u = i / sr,
      a = (TAU * Math.min(sr * 0.15, fc * (0.3 + 0.7 * Math.min(1, u * 14)) * Math.exp(-u * 1.1) + 200)) / sr;
    y += (p + q - 1 - y) * a;
    z += (y - z) * a;
    o[s + i] += z * g * Math.min(1, u * 60) * Math.exp(-u * 1.5);
  }
}
const wrapAdd = (o, sr, t, d, fn) => {
  const b = buf(d, sr);
  fn(b);
  const s = Math.round(t * sr),
    L = o.length;
  for (let i = 0; i < b.length; i++) o[(s + i) % L] += b[i];
};
const thud = (o, sr, t, g, f = 58) =>
  wrapAdd(o, sr, t, 0.34, b => {
    drop(b, sr, 0, g * 0.6, 0.06, f * 3.2, f, 0.025, 0.001);
    noise(b, sr, 0, g * 0.8, 0.014, [['bp', 620, 0.7]]);
  });
const tap = (o, sr, t, g) =>
  wrapAdd(o, sr, t, 0.2, b => {
    noise(b, sr, 0, g, 0.004, [['hp', 1500]]);
    modes(b, sr, 0, g, [
      [390, 1, 0.02],
      [2350, 0.6, 0.026],
      [3610, 0.4, 0.018],
    ]);
  });
const tick2 = (o, sr, t, g) => wrapAdd(o, sr, t, 0.05, b => noise(b, sr, 0, g, 0.006, [['hp', 5200]]));
function bird(o, sr, t0, g) {
  const k = 2 + ((R() * 4) | 0),
    f = 2600 + R() * 2200,
    s = R() > 0.5 ? 1 : -1;
  for (let j = 0; j < k; j++) {
    let p = 0;
    const a = ((t0 + j * (0.1 + R() * 0.04)) * sr) | 0,
      n = ((0.045 + R() * 0.03) * sr) | 0;
    for (let i = 0; i < n && a + i < o.length; i++) {
      const u = i / n;
      p += (TAU * (f + s * 900 * (u - 0.5) + 300 * Math.sin(u * 20))) / sr;
      o[a + i] += Math.sin(p) * Math.sin(Math.PI * u) * g;
    }
  }
}
export function ir(sec, dark, sr = LSR) {
  const ch = [];
  for (let c = 0; c < 2; c++) {
    reseed(99 + c);
    const o = buf(sec, sr);
    let y = 0;
    for (let i = 0; i < o.length; i++) {
      const t = i / o.length,
        a = dark * (22050 / sr) * (1 - t * 0.75);
      y += (N() - y) * a;
      o[i] = y * Math.exp(-t * 6.2);
    }
    for (let k = 0; k < 9; k++) o[((0.004 + R() * 0.05) * sr) | 0] += (R() - 0.5) * 1.4;
    ch.push(o);
  }
  return { sr, ch };
}
export const NAMES = Object.keys(S).filter(n => n[0] !== '_');
export const isSound = n => !!S[n] && n[0] !== '_';
// returns a generator so long jobs can be spread over idle slices
export function* make(name, v = 0) {
  reseed(1000 + v * 7919 + name.length * 131 + name.charCodeAt(0) * 17 + name.charCodeAt(name.length - 1));
  const r = S[name].call(S);
  let o = r;
  if (r && typeof r.next === 'function') o = yield* r;
  return o instanceof Float32Array ? mono(o) : o;
}
export const run = g => {
  let r;
  do r = g.next();
  while (!r.done);
  return r.value;
};
