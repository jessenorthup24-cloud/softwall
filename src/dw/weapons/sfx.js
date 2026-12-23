// All sound is synthesised: noise, tones and envelopes rendered once into buffers at start-up, then played with distance, occlusion, pan and slow-motion pitch. No files.
import { G, on } from '../core/ctx.js';
const R = (a, b) => a + (b - a) * Math.random(),
  clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export function initSfx() {
  let ac = null,
    master,
    bus,
    wet,
    B = {},
    vol = 0.9,
    ready = false;
  const last = {};
  let voices = 0;
  // ── offline synthesis (plain arrays → AudioBuffer) ──
  const SR = () => ac.sampleRate;
  /* buffers are recipes until first needed; a timer cooks the rest a few at a time so the phone never stalls */ const mk = (sec, f) => ({
    sec,
    f,
    x: [],
    buf: null,
  });
  const real = r => {
    if (r.buf) return r.buf;
    const { sec, f } = r,
      n = Math.ceil(sec * SR()),
      b = ac.createBuffer(1, n, SR()),
      d = b.getChannelData(0);
    f(d, n, SR());
    let m = 0;
    for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(d[i]));
    if (m > 0) for (let i = 0; i < n; i++) d[i] *= 0.95 / m;
    for (const g of r.x) g(d, SR());
    const fade = Math.min(n, 300);
    for (let i = 0; i < fade; i++) d[n - 1 - i] *= i / fade;
    return (r.buf = b);
  };
  const lp = f => {
      let y = 0;
      return (x, c = f) => (y += (x - y) * (1 - Math.exp((-6.2832 * c) / SR())));
    },
    hp = f => {
      const l = lp(f);
      return x => x - l(x);
    },
    bp = (f, q) => {
      let a = 0,
        b = 0;
      return (x, c = f) => {
        const w = 2 * Math.sin((Math.PI * Math.min(c, SR() / 6)) / SR());
        a += w * b;
        const h = x - a - b / q;
        b += w * h;
        return b;
      };
    };
  const N = () => Math.random() * 2 - 1,
    sat = (x, k) => Math.tanh(x * k);
  /** a gunshot: supersonic crack, chamber blast, low body, room tail, action clatter */
  const shot = o =>
    mk(o.len, (d, n, sr) => {
      const hf = hp(o.hp ?? 900),
        l1 = lp(3000),
        l2 = lp(400),
        l3 = lp(900),
        l4 = lp(2600),
        b1 = bp(o.res ?? 420, 1.6);
      let ph = 0;
      const echo = o.echo || [
        [0.041, 0.34],
        [0.077, 0.22],
        [0.113, 0.2],
        [0.171, 0.13],
      ];
      for (let i = 0; i < n; i++) {
        const t = i / sr,
          w = N();
        let s = 0;
        s += hf(w) * Math.exp(-t * (o.crackD ?? 210)) * (o.crack ?? 1);
        s += l1(w, 9000 * Math.exp(-t * 30) + 500) * Math.exp(-t * (o.blastD ?? 34)) * (o.blast ?? 1.3);
        ph += (6.2832 * (o.f0 * Math.exp(-t * (o.fd ?? 22)) + (o.f1 ?? 44))) / sr;
        s += Math.sin(ph) * Math.exp(-t * (o.bodyD ?? 15)) * (o.body ?? 0.9);
        s += b1(w) * Math.exp(-t * 26) * 0.7;
        s += l3(w, 1500 * Math.exp(-t * 4) + 150) * Math.exp(-t * (o.tailD ?? 6.5)) * (o.tail ?? 0.33);
        d[i] = s;
      }
      for (const [e, g] of echo) {
        const k = (e * sr * R(0.94, 1.06)) | 0;
        const f = lp(1700);
        for (let i = n - 1; i >= k; i--) d[i] += f(d[i - k]) * g * (o.wet ?? 1);
      }
      for (let i = 0; i < n; i++) d[i] = sat(d[i], o.drive ?? 1.7);
      if (o.mech)
        for (const [at, fr, g] of o.mech) {
          const k = (at * sr) | 0,
            b = bp(fr, 7),
            h = hp(1500);
          for (let i = 0; i < 0.05 * sr && k + i < n; i++) d[k + i] += (b(N()) * 2.4 + h(N()) * 0.35) * Math.exp((-i / sr) * 95) * g;
        }
    });
  /** metal parts: a few damped modes hit by a noise burst */
  const clack = (parts, len = 0.16) =>
    mk(len, (d, n, sr) => {
      for (const p of parts) {
        const k = ((p.t || 0) * sr) | 0,
          m = p.f.map(f => ({ f: f * R(0.98, 1.02), p: R(0, 6) }));
        const h = hp(p.hp ?? 1200);
        for (let i = 0; k + i < n; i++) {
          const t = i / sr;
          let s = h(N()) * Math.exp(-t * (p.nd ?? 260)) * (p.n ?? 0.8);
          for (let j = 0; j < m.length; j++) s += Math.sin(6.2832 * m[j].f * t + m[j].p) * Math.exp(-t * (p.d ?? 90) * (1 + j * 0.35)) * 0.4;
          d[k + i] += s * (p.g ?? 1);
        }
      }
    });
  const slide =
    (len, f0, f1, g = 1) =>
    (d, k, sr) => {
      const b = bp(f0, 2.2);
      for (let i = 0; i < len * sr && k + i < d.length; i++) {
        const u = i / (len * sr);
        d[k + i] += b(N(), f0 + (f1 - f0) * u) * Math.sin(Math.PI * u) * (0.6 + 0.4 * Math.sin(u * 90)) * g;
      }
    };
  const thump = (len, f, dec, nz, cut) =>
    mk(len, (d, n, sr) => {
      const l = lp(cut),
        l2 = lp(220);
      let p = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr;
        p += (6.2832 * f * (1 + 1.6 * Math.exp(-t * 60))) / sr;
        d[i] = Math.sin(p) * Math.exp(-t * dec) + l(N()) * nz * Math.exp(-t * dec * 1.5) + l2(N()) * nz * 0.6 * Math.exp(-t * dec * 0.7);
      }
    });
  function build() {
    B.rifle = [0, 1, 2].map(() =>
      shot({
        len: 0.95,
        f0: 165,
        f1: 46,
        crack: 1.15,
        body: 0.95,
        mech: [
          [0.034, 2600, 0.32],
          [0.062, 1750, 0.26],
        ],
      }),
    );
    B.heavy = [0, 1].map(() =>
      shot({
        len: 1.25,
        f0: 150,
        f1: 38,
        crack: 1.1,
        blastD: 25,
        body: 1.25,
        bodyD: 11,
        tail: 0.42,
        tailD: 4.6,
        mech: [
          [0.045, 2100, 0.3],
          [0.085, 1500, 0.25],
        ],
      }),
    );
    B.sniper = [0].map(() => shot({ len: 1.8, f0: 140, f1: 34, crack: 1.3, blastD: 20, body: 1.4, bodyD: 9, tail: 0.5, tailD: 3, drive: 2.2 }));
    B.cannon = [0].map(() =>
      shot({
        len: 2.2,
        f0: 120,
        f1: 27,
        crack: 1.4,
        crackD: 130,
        blastD: 14,
        body: 1.9,
        bodyD: 6.5,
        tail: 0.62,
        tailD: 2.5,
        drive: 2.8,
        mech: [
          [0.09, 1200, 0.3],
          [0.17, 850, 0.3],
        ],
      }),
    );
    B.pistol = [0, 1, 2].map(() =>
      shot({
        len: 0.7,
        f0: 230,
        f1: 62,
        crack: 1.05,
        crackD: 260,
        blastD: 50,
        body: 0.7,
        bodyD: 23,
        res: 700,
        tail: 0.25,
        tailD: 9,
        mech: [
          [0.022, 3300, 0.4],
          [0.05, 2500, 0.34],
        ],
      }),
    );
    B.magnum = [0].map(() => shot({ len: 1.05, f0: 185, f1: 48, crack: 1.2, blastD: 32, body: 1.15, bodyD: 14, tail: 0.38, tailD: 5.5, drive: 2.2 }));
    B.smg = [0, 1, 2].map(() =>
      shot({
        len: 0.62,
        f0: 210,
        f1: 58,
        crack: 0.8,
        blastD: 52,
        body: 0.75,
        bodyD: 24,
        res: 620,
        tail: 0.22,
        tailD: 10,
        mech: [
          [0.02, 2900, 0.42],
          [0.044, 2000, 0.36],
        ],
      }),
    );
    B.shotgun = [0, 1].map(() =>
      shot({
        len: 1.35,
        f0: 130,
        f1: 35,
        crack: 0.75,
        crackD: 120,
        blast: 1.6,
        blastD: 22,
        body: 1.5,
        bodyD: 11,
        res: 300,
        tail: 0.46,
        tailD: 4.3,
        drive: 2.3,
      }),
    );
    B.supp = [0, 1, 2].map(() =>
      shot({
        len: 0.42,
        f0: 150,
        f1: 60,
        crack: 0.34,
        crackD: 320,
        blast: 0.85,
        blastD: 62,
        body: 0.4,
        bodyD: 34,
        hp: 2200,
        res: 900,
        tail: 0.12,
        tailD: 14,
        wet: 0.35,
        drive: 1.2,
        mech: [
          [0.026, 2700, 0.7],
          [0.055, 1900, 0.62],
        ],
      }),
    );
    B.crack = [
      mk(0.12, (d, n, sr) => {
        const h = hp(2500);
        for (let i = 0; i < n; i++) {
          const t = i / sr;
          d[i] = h(N()) * Math.exp(-t * 170) + (t < 0.0012 ? 1 : 0) * Math.sin(t * 5200);
        }
      }),
    ];
    B.whiz = [0, 1].map(() =>
      mk(0.32, (d, n, sr) => {
        const b = bp(1500, 9),
          b2 = bp(2600, 5),
          up = R(0.4, 0.6);
        for (let i = 0; i < n; i++) {
          const u = i / n,
            e = Math.exp(-Math.pow((u - up) / 0.16, 2));
          d[i] = (b(N(), 2300 - 1500 * u) * 1.2 + b2(N(), 3600 - 2300 * u) * 0.5) * e;
        }
      }),
    );
    B.rico = [0, 1, 2].map(() =>
      mk(0.55, (d, n, sr) => {
        let p = 0;
        const f = R(1700, 3100),
          w = R(20, 40),
          h = hp(2000);
        for (let i = 0; i < n; i++) {
          const t = i / sr;
          p += (6.2832 * (f * Math.exp(-t * 2.2) + Math.sin(t * w * 6) * 60)) / sr;
          d[i] = Math.sin(p) * Math.exp(-t * 7) * Math.min(1, t * 60) * 0.6 + h(N()) * Math.exp(-t * 160);
        }
      }),
    );
    B.flesh = [0, 1, 2].map(() =>
      mk(0.24, (d, n, sr) => {
        const l = lp(850),
          b = bp(300, 1.4),
          sq = bp(1500, 3);
        let p = 0;
        for (let i = 0; i < n; i++) {
          const t = i / sr;
          p += (6.2832 * (130 * Math.exp(-t * 30) + 58)) / sr;
          d[i] = sat(
            Math.sin(p) * Math.exp(-t * 30) * 1.1 +
              l(N()) * Math.exp(-t * 46) * 1.5 +
              b(N()) * Math.exp(-t * 24) * 0.8 +
              sq(N(), 1700 - t * 4200) * Math.exp(-Math.pow((t - 0.045) / 0.028, 2)) * 0.55,
            1.3,
          );
        }
      }),
    );
    B.plate = [0, 1].map(() =>
      clack(
        [
          { f: [870, 1420, 2350], n: 1.4, nd: 90, d: 42, hp: 300 },
          { t: 0.004, f: [210], n: 0.6, d: 30, nd: 60, hp: 80 },
        ],
        0.3,
      ),
    );
    B.helmet = [clack([{ f: [1180, 1900, 3100], n: 1, nd: 150, d: 26, hp: 500 }], 0.4)];
    B.concrete = [0, 1, 2].map(() =>
      mk(0.3, (d, n, sr) => {
        const h = hp(700),
          l = lp(2300),
          g = lp(5000);
        for (let i = 0; i < n; i++) {
          const t = i / sr;
          d[i] = l(h(N())) * Math.exp(-t * 55) * 1.6 + (Math.random() < 0.02 * Math.exp(-t * 9) ? N() * 0.7 : 0) + g(N()) * Math.exp(-t * 16) * 0.12;
        }
      }),
    );
    B.wood = [0, 1].map(() =>
      mk(0.24, (d, n, sr) => {
        const b = bp(R(330, 460), 5),
          b2 = bp(R(760, 960), 6),
          h = hp(1200);
        for (let i = 0; i < n; i++) {
          const t = i / sr,
            w = N();
          d[i] = b(w) * Math.exp(-t * 30) * 2.2 + b2(w) * Math.exp(-t * 42) * 1.3 + h(w) * Math.exp(-t * 140) * 0.8;
        }
      }),
    );
    B.metal = [0, 1].map(() => clack([{ f: [640, 1530, 2710, 4100].map(f => f * R(0.9, 1.15)), n: 1.2, nd: 140, d: 17, hp: 600 }], 0.5));
    B.thud = [0, 1, 2].map(() =>
      mk(0.42, (d, n, sr) => {
        const l = lp(420),
          c = lp(1500);
        let p = 0;
        for (let i = 0; i < n; i++) {
          const t = i / sr;
          p += (6.2832 * (74 * Math.exp(-t * 20) + 38)) / sr;
          d[i] = sat(
            Math.sin(p) * Math.exp(-t * 16) * 1.4 +
              l(N()) * Math.exp(-t * 21) * 2 +
              c(N()) * Math.exp(-t * 50) * 0.6 +
              (t > 0.03 ? c(N()) * Math.exp(-(t - 0.03) * 18) * 0.16 : 0),
            1.2,
          );
        }
      }),
    );
    B.step = [0, 1, 2, 3].map(() =>
      mk(0.2, (d, n, sr) => {
        const l = lp(R(620, 900)),
          g = hp(1800),
          s = lp(4200);
        const heel = 0,
          toe = R(0.045, 0.07);
        let p = 0;
        for (let i = 0; i < n; i++) {
          const t = i / sr;
          p += (6.2832 * (95 * Math.exp(-t * 50) + 55)) / sr;
          const a = Math.exp(-t * 75),
            b = t > toe ? Math.exp(-(t - toe) * 55) : 0;
          d[i] = Math.sin(p) * Math.exp(-t * 55) * 0.8 + l(N()) * (a + b * 0.55) * 1.5 + s(g(N())) * (a * 0.3 + b * 0.28);
        }
      }),
    );
    B.gear = [0, 1, 2].map(() =>
      mk(0.2, (d, n, sr) => {
        const b = bp(R(2600, 4200), 4),
          l = hp(1400),
          c = lp(5000);
        for (let i = 0; i < n; i++) {
          const t = i / sr;
          d[i] =
            c(l(N())) * Math.exp(-Math.pow((t - 0.05) / 0.035, 2)) * 0.5 +
            b(N()) * (Math.exp(-Math.pow((t - 0.03) / 0.006, 2)) + 0.7 * Math.exp(-Math.pow((t - 0.09) / 0.007, 2)));
        }
      }),
    );
    B.tink = [0, 1, 2].map(() => clack([{ f: [3700, 5600, 8200].map(f => f * R(0.88, 1.14)), n: 0.15, nd: 500, d: 26, hp: 4000 }], 0.22));
    B.shellT = [0, 1].map(() => clack([{ f: [900, 1650, 2600].map(f => f * R(0.9, 1.1)), n: 0.5, nd: 200, d: 60, hp: 700 }], 0.14));
    B.click = [clack([{ f: [2400, 3900], n: 0.7, d: 160 }], 0.07)];
    const mech = (parts, len, sl) => {
      const b = clack(parts, len);
      if (sl)
        b.x.push((d, sr) => {
          for (const [t, l, f0, f1, g] of sl) slide(l, f0, f1, g)(d, (t * sr) | 0, sr);
        });
      return [b];
    };
    B.magout = mech(
      [
        { f: [1500, 2300], n: 0.8, d: 110 },
        { t: 0.05, f: [900, 1700], n: 0.5, d: 90, g: 0.5 },
      ],
      0.24,
      [[0.03, 0.15, 1300, 700, 0.5]],
    );
    B.magin = mech(
      [
        { t: 0.06, f: [760, 1350, 2500], n: 1.2, d: 75, nd: 130 },
        { t: 0.085, f: [2100, 3300], n: 0.6, d: 130, g: 0.7 },
      ],
      0.26,
      [[0, 0.07, 700, 1300, 0.5]],
    );
    B.slap = mech([{ f: [420, 900], n: 1.2, d: 70, nd: 90, hp: 300 }], 0.16);
    B.rack = mech(
      [
        { t: 0.01, f: [1700, 2600], n: 0.7, d: 100 },
        { t: 0.13, f: [1300, 2100], n: 0.5, d: 90, g: 0.7 },
      ],
      0.3,
      [[0.01, 0.12, 1500, 2600, 0.8]],
    );
    B.bolt = mech([{ t: 0.03, f: [1150, 1900, 3300], n: 1.3, d: 62, nd: 120 }], 0.24, [[0, 0.035, 2600, 1800, 0.6]]);
    B.pump1 = mech(
      [
        { t: 0.0, f: [900, 1500], n: 0.9, d: 70 },
        { t: 0.115, f: [680, 1250, 2300], n: 1.2, d: 60 },
      ],
      0.28,
      [[0.0, 0.11, 900, 1700, 0.9]],
    );
    B.pump2 = mech([{ t: 0.1, f: [760, 1450, 2700], n: 1.4, d: 55 }], 0.28, [[0, 0.1, 1700, 900, 0.9]]);
    B.lever1 = mech(
      [
        { f: [1500, 2400], n: 0.7, d: 90 },
        { t: 0.1, f: [980, 1750], n: 1, d: 75 },
      ],
      0.26,
      [[0, 0.1, 1100, 1900, 0.6]],
    );
    B.lever2 = mech([{ t: 0.08, f: [1100, 1950, 3000], n: 1.3, d: 65 }], 0.24, [[0, 0.08, 1900, 1100, 0.6]]);
    B.bolt1 = mech(
      [
        { f: [1400, 2300], n: 0.8, d: 80 },
        { t: 0.2, f: [900, 1650], n: 1, d: 70 },
      ],
      0.34,
      [[0.07, 0.12, 1200, 2300, 0.8]],
    );
    B.bolt2 = mech(
      [
        { t: 0.12, f: [1050, 1800], n: 1, d: 70 },
        { t: 0.21, f: [1500, 2600], n: 0.9, d: 85 },
      ],
      0.36,
      [[0, 0.12, 2300, 1200, 0.8]],
    );
    B.shell = mech(
      [
        { f: [1000, 1700], n: 0.7, d: 90 },
        { t: 0.055, f: [1450, 2500], n: 0.8, d: 110 },
      ],
      0.18,
      [[0, 0.055, 900, 1500, 0.5]],
    );
    B.shells = B.magin;
    B.eject = mech(
      [
        { f: [1900, 3000], n: 0.5, d: 60 },
        { t: 0.05, f: [3200, 5100], n: 0.3, d: 35 },
        { t: 0.09, f: [2800, 4600], n: 0.3, d: 35, g: 0.7 },
      ],
      0.3,
    );
    B.latch = mech([{ f: [1600, 2700], n: 0.7, d: 110 }], 0.12);
    B.cover = mech([{ f: [620, 1200, 2200], n: 1.2, d: 48, nd: 90 }], 0.28);
    B.belt = mech(
      [
        { f: [2600, 3700], n: 0.4, d: 60 },
        { t: 0.05, f: [2300, 3500], n: 0.4, d: 60 },
        { t: 0.1, f: [2700, 3900], n: 0.4, d: 60 },
      ],
      0.24,
    );
    B.holster = [0].map(() =>
      mk(0.22, (d, n, sr) => {
        const b = bp(1700, 0.9);
        for (let i = 0; i < n; i++) {
          const u = i / n;
          d[i] = b(N(), 900 + 1500 * u) * Math.sin(Math.PI * u) * (0.7 + 0.3 * Math.sin(u * 60));
        }
      }),
    );
    B.draw = B.holster;
    // breath and pain: filtered noise through three moving formants with a rough low source. Quiet, short, no words
    const voice = (len, f0, f1, F, breath, rough) =>
      mk(len, (d, n, sr) => {
        const b = F.map(f => bp(f[0], 7)),
          h = lp(3800);
        let p = 0,
          j = 0;
        for (let i = 0; i < n; i++) {
          const t = i / sr,
            u = i / n;
          if (i % 90 === 0) j = N();
          p += ((f0 + (f1 - f0) * u) * (1 + j * rough)) / sr;
          const s = (p % 1) * 2 - 1,
            src = s * (1 - breath) * 0.6 + N() * breath;
          let o = 0;
          for (let k = 0; k < b.length; k++) o += b[k](src, F[k][0] + (F[k][1] - F[k][0]) * u) * F[k][2];
          d[i] = h(o) * Math.min(1, t * 35) * Math.pow(1 - u, 0.8);
        }
      });
    B.pain = [
      voice(
        0.3,
        150,
        96,
        [
          [620, 480, 1],
          [1150, 1000, 0.6],
          [2500, 2300, 0.2],
        ],
        0.5,
        0.1,
      ),
      voice(
        0.24,
        168,
        112,
        [
          [560, 430, 1],
          [980, 900, 0.55],
          [2400, 2300, 0.2],
        ],
        0.55,
        0.12,
      ),
      voice(
        0.42,
        138,
        84,
        [
          [660, 420, 1],
          [1080, 860, 0.6],
          [2450, 2200, 0.18],
        ],
        0.55,
        0.13,
      ),
    ];
    B.gasp = [0, 1].map(() =>
      mk(0.38, (d, n, sr) => {
        const b = bp(1200, 2),
          c = bp(2700, 3);
        for (let i = 0; i < n; i++) {
          const u = i / n,
            w = N();
          d[i] = (b(w, 900 + 700 * u) + c(w) * 0.4) * Math.pow(Math.sin(Math.PI * u), 1.4);
        }
      }),
    );
    ready = true;
    const all = Object.values(B).flat();
    (function next() {
      let r;
      const t = performance.now();
      while (performance.now() - t < 4 && (r = all.shift())) real(r);
      if (all.length) setTimeout(next, 24);
    })();
  }
  function unlock() {
    if (ac) {
      if (ac.state !== 'running') ac.resume?.();
      return;
    }
    const C = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!C) return;
    try {
      ac = new C({ latencyHint: 'interactive' });
    } catch {
      return;
    }
    const lim = ac.createDynamicsCompressor();
    lim.threshold.value = -9;
    lim.knee.value = 6;
    lim.ratio.value = 14;
    lim.attack.value = 0.001;
    lim.release.value = 0.14;
    master = ac.createGain();
    master.gain.value = vol;
    bus = ac.createGain();
    bus.connect(lim);
    lim.connect(master);
    master.connect(ac.destination);
    // one short slap-back convolver = open concrete yard
    wet = ac.createGain();
    wet.gain.value = 0.16;
    const cv = ac.createConvolver(),
      n = (ac.sampleRate * 1.3) | 0,
      b = ac.createBuffer(2, n, ac.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      let y = 0;
      for (let i = 0; i < n; i++) {
        const t = i / ac.sampleRate;
        y += (Math.random() * 2 - 1 - y) * (0.5 * Math.exp(-t * 2) + 0.06);
        d[i] = y * Math.exp(-t * 4.4) * (t < 0.02 ? t * 50 : 1);
      }
    }
    cv.buffer = b;
    if (G.q?.name !== 'low') {
      wet.connect(cv);
      cv.connect(bus);
    }
    setTimeout(build, 0);
  }
  if (!G.headless) for (const e of ['pointerdown', 'touchend', 'keydown', 'mousedown']) addEventListener(e, unlock, { capture: true, passive: true });
  const pos3 = [0, 0, 0];
  const api = {
    get ctx() {
      return ac;
    },
    get names() {
      return Object.keys(B);
    },
    buffers: n => (B[n] || []).map(real),
    unlock,
    setVolume(v) {
      vol = v;
      if (master) master.gain.value = v;
    },
    /** name; pos world point or null (= at the listener); vol, rate, wet, occl (0..1), delay */
    play(name, o = {}) {
      if (!ready || !B[name] || voices > 34 || G.paused) return;
      const L = B[name],
        b = real(L[(Math.random() * L.length) | 0]);
      let g = o.vol ?? 1,
        pan = 0,
        cut = 19000,
        dl = o.delay || 0;
      const cam = G.camera;
      if (o.pos && cam) {
        const e = cam.matrixWorld.elements,
          p = o.pos,
          x = (p.x ?? p[0]) - e[12],
          y = (p.y ?? p[1]) - e[13],
          z = (p.z ?? p[2]) - e[14],
          d = Math.hypot(x, y, z),
          ref = o.ref ?? 2.4;
        if (d > (o.far ?? 60)) return;
        g *= ref / (ref + Math.max(0, d - ref * 0.6));
        pan = clamp((x * e[0] + y * e[1] + z * e[2]) / (d || 1), -1, 1) * Math.min(1, d / 2.5) * 0.8;
        cut = clamp(19000 * Math.exp(-d / 26), 900, 19000);
        dl += d / 343;
        if (o.occl) {
          cut *= 1 - o.occl * 0.9;
          g *= 1 - o.occl * 0.5;
        }
      }
      if (g < 0.004) return;
      const s = ac.createBufferSource(),
        ts = clamp(G.timeScale || 1, 0.12, 1);
      s.buffer = b;
      s.playbackRate.value = (o.rate ?? 1) * R(0.96, 1.04) * (ts < 0.95 ? 0.38 + 0.62 * ts : 1);
      if (ts < 0.95) cut *= 0.35 + 0.65 * ts;
      const f = ac.createBiquadFilter(),
        a = ac.createGain();
      f.type = 'lowpass';
      f.frequency.value = Math.min(cut, ac.sampleRate / 2.2);
      a.gain.value = g;
      s.connect(f);
      f.connect(a);
      let out = a;
      if (ac.createStereoPanner && Math.abs(pan) > 0.02) {
        out = ac.createStereoPanner();
        out.pan.value = pan;
        a.connect(out);
      }
      out.connect(bus);
      if (o.wet !== 0) {
        const w = ac.createGain();
        w.gain.value = o.wet ?? 0.25;
        a.connect(w);
        w.connect(wet);
      }
      voices++;
      s.onended = () => {
        voices--;
      };
      s.start(ac.currentTime + dl);
      return s;
    },
    update() {},
  };
  const occl = p => {
    const e = G.camera?.matrixWorld.elements;
    if (!e || !G.world?.raycast) return 0;
    const d = [p[0] - e[12], p[1] - e[13], p[2] - e[14]],
      l = Math.hypot(...d);
    if (l < 3) return 0;
    const h = G.world.raycast([e[12], e[13], e[14]], d, l - 0.4, { humans: false });
    return h && !(h.handle?.mass > 0) ? 0.8 : 0;
  };
  const gate = (k, t) => {
    const n = performance.now();
    if (n - (last[k] || 0) < t) return false;
    last[k] = n;
    return true;
  };
  on('shot', e => {
    if (!ready) return;
    const g = e.gun,
      me = e.char === G.player,
      o = me ? 0 : occl(e.muzzle);
    api.play(g.supp ? 'supp' : g.snd, {
      pos: me ? null : e.muzzle,
      vol:
        (g.supp ? 0.5 : ({ pistol: 0.72, smg: 0.66, rifle: 0.8, heavy: 0.92, magnum: 0.9, shotgun: 1, sniper: 1, cannon: 1.15 }[g.snd] ?? 0.8)) *
        (me ? 0.9 : 1.15),
      rate: g.cal === '7.62' ? 0.9 : g.id === 'snub' ? 1.12 : g.cal === '.45' ? 0.92 : 1,
      ref: 7,
      far: 120,
      occl: o,
      wet: g.supp ? 0.12 : 0.55,
    });
    // rounds passing close to the listener
    if (!me && e.ends?.[0] && G.camera) {
      const m = e.muzzle,
        E = G.camera.matrixWorld.elements,
        d = e.dir,
        x = E[12] - m[0],
        y = E[13] - m[1],
        z = E[14] - m[2],
        k = x * d[0] + y * d[1] + z * d[2];
      const L = Math.hypot(e.ends[0][0] - m[0], e.ends[0][1] - m[1], e.ends[0][2] - m[2]);
      if (k > 3 && k < L + 2) {
        const c = Math.hypot(x - d[0] * k, y - d[1] * k, z - d[2] * k);
        if (c < 2.2)
          api.play(g.vel > 340 ? 'crack' : 'whiz', { pos: [m[0] + d[0] * k, m[1] + d[1] * k, m[2] + d[2] * k], vol: 0.55 * (1 - c / 2.6), ref: 2 });
        if (c < 1.4) api.play('whiz', { pos: [m[0] + d[0] * k, m[1] + d[1] * k, m[2] + d[2] * k], vol: 0.35 });
      }
    }
  });
  on('impact', e => {
    const s = e.surface;
    if (!gate('i' + s, 18)) return;
    const v = clamp((e.impulse ?? e.power ?? 6) / 8, 0.4, 1.3);
    if (s === 'flesh') api.play('flesh', { pos: e.point, vol: 0.8 * v, ref: 3.5, wet: 0.1 });
    else if (s === 'plate') api.play('plate', { pos: e.point, vol: 0.7 * v, ref: 4 });
    else if (s === 'helmet') {
      api.play('helmet', { pos: e.point, vol: 0.8 * v, ref: 4.5 });
    } else {
      api.play(B[s] ? s : 'concrete', { pos: e.point, vol: 0.5 * v, ref: 3 });
      if ((s === 'metal' || s === 'concrete') && Math.random() < 0.13) api.play('rico', { pos: e.point, vol: 0.3, ref: 4, wet: 0.5 });
    }
  });
  on('thud', e => {
    if (e.speed < 1.2 || !gate('t' + (e.char?.id ?? 0), 90)) return;
    api.play('thud', { pos: e.point, vol: clamp(e.speed * 0.16, 0.15, 0.95), ref: 3, rate: R(0.85, 1.1) });
    if (e.speed > 2) api.play('gear', { pos: e.point, vol: clamp(e.speed * 0.08, 0.1, 0.4), delay: 0.02 });
  });
  on('foot', e => {
    const v = clamp(0.16 + e.speed * 0.085, 0.14, 0.6) * (e.char === G.player ? 0.55 : 0.9);
    api.play('step', { pos: e.point, vol: v, ref: 2, far: 26, wet: 0.08, rate: R(0.9, 1.1) });
    if (Math.random() < 0.3 + e.speed * 0.12) api.play('gear', { pos: e.point, vol: v * 0.4, ref: 1.6, far: 14, wet: 0, delay: R(0.01, 0.05) });
  });
  on('tink', e => {
    if (gate('k', 25)) api.play(e.big ? 'shellT' : 'tink', { pos: e.p, vol: 0.2 / e.k, ref: 1.6, far: 16, wet: 0.1, rate: R(0.9, 1.12) });
  });
  on('mech', e =>
    api.play(e.kind, { pos: e.char === G.player ? null : e.point, vol: e.char === G.player ? 0.42 : 0.5, ref: 1.8, far: 22, wet: 0.08 }),
  );
  on('empty', e => api.play('click', { pos: e.char === G.player ? null : e.point, vol: 0.5, far: 15 }));
  on('hit', e => {
    const c = e.char;
    if (!c || c.state === 'dead' || e.region === 'head' || !gate('p' + c.id, 420) || Math.random() < 0.25) return;
    const h = c.pose.wp,
      k = G.J.head * 3;
    api.play('pain', {
      pos: c === G.player ? null : [h[k], h[k + 1], h[k + 2]],
      vol: c === G.player ? 0.22 : 0.34,
      rate: 0.9 + (c.seed % 5) * 0.05,
      ref: 2.2,
      far: 22,
      delay: R(0.03, 0.09),
      wet: 0.12,
    });
  });
  on('state', e => {
    if (e.to === 'crawl' || e.to === 'getup') {
      const c = e.char,
        h = c.pose.wp,
        k = G.J.head * 3;
      api.play('gasp', { pos: c === G.player ? null : [h[k], h[k + 1], h[k + 2]], vol: 0.2, far: 12, rate: R(0.85, 1) });
    }
  });
  on('drop', e => {
    const p = e.handle?.pos;
    if (p) {
      let t = 0;
      const L = G.time;
      const off = on('post', () => {
        if (G.time - L > 1.6) return off();
        const v = e.handle.handle?.vel;
        if (v) {
          if (t < -1.2 && v[1] > t * 0.45) {
            api.play('metal', { pos: [...p], vol: 0.4, ref: 2, rate: 0.8 });
            api.play('gear', { pos: [...p], vol: 0.4 });
            off();
          }
          t = v[1];
        }
      });
    }
  });
  return api;
}
