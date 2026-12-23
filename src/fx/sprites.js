// Small hand-dithered pixel sprite sheet, 8x8 cells of 32 px. White/grey so particles can tint it.
import * as THREE from 'three';
import { rng } from '../core/ctx.js';
export const SPR = {
  puff0: 0,
  puff1: 1,
  puff2: 2,
  puff3: 3,
  dot: 4,
  star: 5,
  ring: 6,
  streak: 7,
  splinter: 8,
  chip: 9,
  paper: 10,
  feather: 11,
  shard: 12,
  drop: 13,
  mist: 14,
  mote: 15,
  fire0: 16,
  fire1: 17,
  fire2: 18,
  spark: 19,
  smoke0: 20,
  smoke1: 21,
  smoke2: 22,
  soft: 23,
  splat0: 24,
  splat1: 25,
  splat2: 26,
  splat3: 27,
  crater: 28,
  bullet: 29,
  scorch: 30,
  crack: 31,
  dent: 32,
  blob: 33,
  chip2: 34,
  leaf: 35,
  hot: 36,
  pit: 37,
  full: 38,
  dash: 39, // a drop in flight, head at the right
  drops0: 40, // small round landings with satellites
  drops1: 41,
  tear0: 42, // landings at a slant, tail to the right
  tear1: 43,
  smear: 44,
  boot: 45, // toe to the right
  drip: 46, // runs to the right. Alpha is the order in which it appears
  // double-size cells in the last two rows, numbered from 64
  pool0: 64, // alpha is the order in which it spreads
  pool1: 65,
  fan: 66, // spray thrown to the right
  burst: 67,
};
export function spriteAtlas() {
  const C = 32,
    W = 256,
    d = new Uint8Array(W * W * 4),
    R = rng(4242),
    px = (c, x, y, v, a) => {
      if (x < 0 || y < 0 || x >= C || y >= C) return;
      const X = (c % 8) * C + x,
        Y = (c >> 3) * C + y,
        i = (Y * W + X) * 4;
      v = Math.max(0, Math.min(255, v));
      d[i] = d[i + 1] = d[i + 2] = v;
      d[i + 3] = Math.max(0, Math.min(255, a));
    };
  const each = (c, f) => {
    for (let y = 0; y < C; y++)
      for (let x = 0; x < C; x++) {
        const u = ((x + 0.5) / C) * 2 - 1,
          v = ((y + 0.5) / C) * 2 - 1,
          r = f(u, v, x, y);
        if (r) px(c, x, y, r[0], r[1]);
      }
  };
  const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5],
    dith = (x, y) => (B4[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
  const blobs = (n, spread, r0, r1) =>
    Array.from({ length: n }, () => {
      const a = R() * 6.283,
        r = Math.sqrt(R()) * spread;
      return [Math.cos(a) * r, Math.sin(a) * r, r0 + R() * (r1 - r0)];
    });
  const cloud = (c, n, soft, hard) => {
    const b = blobs(n, 0.52, 0.26, 0.46);
    each(c, (u, v, x, y) => {
      let h = 0,
        s = 0;
      for (const [bx, by, br] of b) {
        const q = 1 - Math.hypot(u - bx, v - by) / br;
        if (q > 0) {
          h = Math.max(h, q);
          s += q;
        }
      }
      if (h <= 0) return null;
      const l = 0.72 + 0.28 * Math.max(-1, Math.min(1, -v * 0.7 - u * 0.4 + (h - 0.4) * 0.8));
      const a = Math.min(1, s * soft);
      const e = a > dith(x, y) * hard ? 1 : 0;
      return [(255 * Math.round(l * 7)) / 7, 255 * e * Math.min(1, 0.35 + a * 0.75)];
    });
  };
  for (let i = 0; i < 4; i++) cloud(SPR.puff0 + i, 7 + i, 1.7, 0.75);
  for (let i = 0; i < 3; i++) cloud(SPR.smoke0 + i, 12, 1.5, 0.55);
  each(SPR.dot, (u, v) => (Math.hypot(u, v) < 0.5 ? [255, 255] : null));
  each(SPR.mote, (u, v) => {
    const r = Math.hypot(u, v);
    return r < 0.3 ? [255, 255] : r < 0.7 ? [255, 110 * (1 - r)] : null;
  });
  each(SPR.star, (u, v) => {
    const r = Math.hypot(u, v),
      a = Math.max(0, 1 - r) ** 2,
      k =
        Math.max(0, 1 - Math.abs(u) * 9) * (1 - Math.abs(v)) +
        Math.max(0, 1 - Math.abs(v) * 9) * (1 - Math.abs(u)) +
        Math.max(0, 1 - Math.abs(u - v) * 9) * (0.6 - r) +
        Math.max(0, 1 - Math.abs(u + v) * 9) * (0.6 - r);
    const q = Math.min(1, a * 1.7 + Math.max(0, k));
    return q > 0.04 ? [255, (255 * Math.round(q * 6)) / 6] : null;
  });
  each(SPR.ring, (u, v) => {
    const r = Math.hypot(u, v),
      a = Math.max(0, 1 - Math.abs(r - 0.86) / 0.13);
    return a > 0 ? [255, 255 * a] : r < 0.86 ? [255, 40 * r * r] : null;
  });
  each(SPR.streak, (u, v) => {
    const a = Math.max(0, 1 - Math.abs(v) * 2.4) * Math.min(1, (u + 1) * 0.9) * (u > 0.85 ? (1 - u) / 0.15 : 1);
    return a > 0.03 ? [255, 255 * a] : null;
  });
  each(SPR.spark, (u, v) => {
    const a = Math.max(0, 1 - Math.abs(v) * 3.2) * Math.max(0, 1 - Math.abs(u - 0.4) / (u > 0.4 ? 0.6 : 1.4));
    return a > 0.05 ? [255, 255 * Math.min(1, a * 1.7)] : null;
  });
  each(SPR.splinter, (u, v) => {
    const w = 0.16 * (1 - Math.abs(u)) + 0.04;
    return Math.abs(v + Math.sin(u * 5) * 0.05) < w ? [v < 0 ? 255 : 190, 255] : null;
  });
  const poly = (c, n, r0, r1, sh) => {
    const p = Array.from({ length: n }, (_, i) => {
      const a = ((i + R() * 0.6) / n) * 6.283,
        r = r0 + R() * (r1 - r0);
      return [Math.cos(a) * r, Math.sin(a) * r];
    });
    each(c, (u, v) => {
      let ins = false;
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const [xi, yi] = p[i],
          [xj, yj] = p[j];
        if (yi > v !== yj > v && u < ((xj - xi) * (v - yi)) / (yj - yi) + xi) ins = !ins;
      }
      return ins ? [sh(u, v), 255] : null;
    });
  };
  poly(SPR.chip, 5, 0.45, 0.85, (u, v) => (u + v < -0.1 ? 255 : u + v < 0.4 ? 200 : 140));
  poly(SPR.chip2, 6, 0.5, 0.85, (u, v) => (v < -0.1 ? 255 : 170));
  poly(SPR.paper, 5, 0.5, 0.95, (u, v) => (u > v ? 255 : 215));
  poly(SPR.shard, 3, 0.75, 0.98, (u, v) => (u - v > 0.1 ? 255 : 170));
  each(SPR.feather, (u, v) => {
    const c = 0.28 * u * u - 0.1,
      w = 0.3 * (1 - u * u);
    return Math.abs(v - c) < w ? [Math.abs(v - c) < 0.05 ? 200 : 255, u > 0.8 ? 120 : 255] : null;
  });
  each(SPR.leaf, (u, v) => (Math.abs(v) < 0.45 * (1 - u * u) ? [Math.abs(v) < 0.07 ? 170 : 255, 255] : null));
  each(SPR.drop, (u, v) => {
    const r = Math.hypot(u, v);
    return r < 0.62 ? [u + v < -0.35 ? 255 : 200, 255] : null;
  });
  cloud(SPR.mist, 9, 1.2, 1);
  for (let i = 0; i < 3; i++) {
    const b = blobs(8, 0.45, 0.25, 0.5);
    each(SPR.fire0 + i, (u, v) => {
      let h = 0;
      for (const [bx, by, br] of b) h = Math.max(h, 1 - Math.hypot(u - bx, v - by) / br);
      if (h <= 0.03) return null;
      const l = Math.round(Math.min(1, h * 1.5) * 5) / 5;
      return [70 + 185 * l, 255 * Math.min(1, h * 4)];
    });
  }
  each(SPR.soft, (u, v) => {
    const r = Math.hypot(u, v),
      a = Math.max(0, 1 - r);
    return a > 0 ? [255, 255 * a * a * (3 - 2 * a)] : null;
  });
  each(SPR.hot, (u, v) => {
    const r = Math.hypot(u, v),
      a = Math.max(0, 1 - r);
    return a > 0 ? [255, 255 * Math.min(1, a * a * 2)] : null;
  });
  for (let i = 0; i < 4; i++) {
    const b = blobs(5, 0.22, 0.18, 0.4),
      far = Array.from({ length: 16 }, () => {
        const a = R() * 6.283,
          r = 0.4 + R() * 0.52;
        return [Math.cos(a) * r, Math.sin(a) * r, 0.03 + R() * 0.09 * (1.2 - r), a];
      });
    each(SPR.splat0 + i, (u, v) => {
      let h = 0;
      for (const [bx, by, br] of b) h = Math.max(h, 1 - Math.hypot(u - bx, v - by) / br);
      for (const [bx, by, br] of far) {
        const q = Math.hypot(u - bx, v - by);
        if (q < br) h = Math.max(h, 0.6);
      }
      const th = Math.atan2(v, u),
        rr = Math.hypot(u, v);
      if (rr < 0.3 + 0.32 * Math.abs(Math.sin(th * 3.5 + i)) ** 6) h = Math.max(h, 0.4);
      return h > 0.05 ? [h > 0.55 ? 255 : 205, 235] : null;
    });
  }
  each(SPR.crater, (u, v, x, y) => {
    const r = Math.hypot(u, v) + (R() - 0.5) * 0.16;
    if (r < 0.2) return [18, 255];
    if (r < 0.42) return [u + v > 0 ? 235 : 110, 255];
    if (r < 0.62) return [200, dith(x, y) > 0.4 ? 170 : 0];
    if (r < 0.9 && dith(x, y) > 0.8) return [60, 120];
    return null;
  });
  {
    const b = blobs(7, 0.3, 0.3, 0.5),
      cr = Array.from({ length: 9 }, (_, i) => (i / 9) * 6.283 + R() * 0.5);
    each(SPR.pit, (u, v, x, y) => {
      let h = 0;
      for (const [bx, by, br] of b) h = Math.max(h, 1 - Math.hypot(u - bx, v - by) / br);
      const a = Math.atan2(v, u),
        r = Math.hypot(u, v),
        n = R() * 0.12;
      if (h > 0.5 + n) return [38 + 60 * (1 - h), 255];
      if (h > 0.26 + n) return [(u + v > 0 ? 150 : 70) + R() * 30, 255];
      if (h > 0.08 + n) return [u + v > 0 ? 235 : 150, 255];
      if (r < 0.98)
        for (const c of cr) {
          let d = a - c;
          d = Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * r;
          if (d < 0.05 * (1 - r) + 0.018 && r < 0.6 + 0.38 * Math.abs(Math.sin(c * 7))) return [45, 235];
        }
      return null;
    });
  }
  each(SPR.bullet, (u, v) => {
    const r = Math.hypot(u, v) + (R() - 0.5) * 0.12;
    return r < 0.26 ? [10, 255] : r < 0.46 ? [u + v > 0 ? 210 : 60, 235] : null;
  });
  each(SPR.dent, (u, v) => {
    const r = Math.hypot(u, v);
    return r < 0.22 ? [20, 255] : r < 0.42 ? [u + v > 0 ? 255 : 70, 255] : r < 0.55 ? [150, 130] : null;
  });
  each(SPR.scorch, (u, v, x, y) => {
    const t = Math.atan2(v, u),
      r = Math.hypot(u, v) * (1 + 0.16 * Math.sin(t * 7) + 0.1 * Math.sin(t * 13 + 1));
    const a = Math.max(0, 1 - r);
    if (a <= 0) return null;
    const k = Math.min(1, a * 1.5 + (R() - 0.5) * 0.1);
    return k > 0.06 ? [255, 40 + (175 * Math.round(Math.sqrt(k) * 5)) / 5] : null;
  });
  {
    const seg = [];
    for (let i = 0; i < 7; i++) {
      let a = (i / 7) * 6.283 + R(),
        x = 0,
        y = 0;
      for (let k = 0; k < 9; k++) {
        const nx = x + Math.cos(a) * 0.11,
          ny = y + Math.sin(a) * 0.11;
        seg.push([x, y, nx, ny]);
        x = nx;
        y = ny;
        a += (R() - 0.5) * 0.9;
      }
    }
    each(SPR.crack, (u, v) => {
      for (const [a, b, c, e] of seg) {
        const t = Math.max(0, Math.min(1, ((u - a) * (c - a) + (v - b) * (e - b)) / 0.0121));
        if (Math.hypot(u - a - (c - a) * t, v - b - (e - b) * t) < 0.035) return [255, 220];
      }
      return null;
    });
  }
  each(SPR.full, () => [255, 255]);
  // ---- blood. Three flat tones: rim, body, one wet glint
  const DARK = 150,
    BODY = 205,
    WET = 255;
  each(SPR.dash, (u, v) => {
    const w = 0.5 * Math.max(0, u < 0.45 ? (u + 1) / 1.45 : 1 - ((u - 0.45) / 0.55) ** 2);
    return Math.abs(v) < w ? [v < -w * 0.35 ? WET : BODY, 255] : null;
  });
  const dabs = (c, L) =>
    each(c, (u, v) => {
      let best = null,
        h = 0;
      for (const [x, y, rx, ry, rot] of L) {
        const cs = Math.cos(rot),
          sn = Math.sin(rot),
          a = ((u - x) * cs + (v - y) * sn) / rx,
          b = (-(u - x) * sn + (v - y) * cs) / ry,
          q = 1 - Math.hypot(a, b);
        if (q > h) {
          h = q;
          best = [q < 0.24 ? DARK : a + b < -0.35 && a + b > -0.95 && rx > 0.16 ? WET : BODY, 240];
        }
      }
      return best;
    });
  for (let i = 0; i < 2; i++) {
    const L = [[0, 0, 0.44 + i * 0.08, 0.4, 0]];
    for (let k = 0; k < 6 + i * 3; k++) {
      const a = R() * 6.283,
        d = 0.55 + R() * 0.36,
        q = 0.07 + R() * 0.1;
      L.push([Math.cos(a) * d, Math.sin(a) * d, q, q, 0]);
    }
    dabs(SPR.drops0 + i, L);
    const T = [[-0.5, 0, 0.4, 0.3, 0]];
    for (let k = 0; k < 5; k++) T.push([-0.32 + k * 0.17, 0, 0.26, 0.25 - k * 0.045, 0]);
    T.push([0.72, i ? 0.08 : -0.05, 0.13, 0.08, 0], [0.9, i ? -0.1 : 0.12, 0.07, 0.06, 0]);
    if (i) T.push([-0.2, 0.42, 0.18, 0.09, 0.2], [0.2, -0.4, 0.14, 0.07, -0.15]);
    dabs(SPR.tear0 + i, T);
  }
  each(SPR.smear, (u, v, x, y) => {
    const w = 0.55 - 0.12 * Math.sin(u * 4) - 0.1 * u,
      lane = Math.sin(v * 13 + 0.6 * Math.sin(u * 3)) * 0.5 + 0.5;
    if (Math.abs(v) > w || Math.abs(u) > 0.98) return null;
    const a = (0.95 - 0.5 * Math.abs(u)) * (0.35 + 0.75 * lane) * (1 - (Math.abs(v) / w) ** 3);
    return a > dith(x, y) * 0.75 ? [a > 0.8 ? BODY : DARK + 20, 225] : null;
  });
  each(SPR.boot, (u, v) => {
    const sole = u > -0.18 ? Math.hypot((u - 0.3) / 0.52, v / 0.36) < 1 : Math.hypot((u + 0.52) / 0.3, v / 0.29) < 1;
    if (!sole || (u > -0.24 && u < -0.14)) return null;
    const x = Math.floor((u + 1) * 16);
    return x % 4 === 0 || (Math.abs(v) < 0.05 && x % 2) ? null : [BODY, 225];
  });
  each(SPR.drip, (u, v) => {
    const t = (u + 1) / 2,
      w = 0.17 + 0.05 * Math.sin(t * 9) + (t > 0.86 ? 0.14 * Math.sin(((t - 0.86) / 0.14) * 3.14) : 0) + (t < 0.12 ? 0.12 : 0);
    return Math.abs(v + 0.05 * Math.sin(t * 6)) < w ? [v < -w * 0.3 ? BODY : DARK + 20, 255 - 225 * t] : null;
  });
  const big = (c, f) => {
    for (let y = 0; y < 64; y++)
      for (let x = 0; x < 64; x++) {
        const q = f(((x + 0.5) / 64) * 2 - 1, ((y + 0.5) / 64) * 2 - 1, x, y);
        if (!q) continue;
        const i = ((192 + y) * W + (c - 64) * 64 + x) * 4;
        d[i] = d[i + 1] = d[i + 2] = q[0];
        d[i + 3] = q[1];
      }
  };
  for (let i = 0; i < 2; i++) {
    const b = blobs(9, 0.42, 0.34, 0.6).concat([[0, 0, 0.62]]);
    big(SPR.pool0 + i, (u, v) => {
      let h = 0;
      for (const [x, y, q] of b) h = Math.max(h, 1 - Math.hypot(u - x, v - y) / q);
      if (Math.max(Math.abs(u), Math.abs(v)) > 0.97 || h <= 0.03) return null;
      const glint = Math.abs(u * 0.7 + v + 0.32 + 0.1 * Math.sin(u * 7)) < 0.045 && h > 0.25;
      return [glint ? WET : BODY - 25, 25 + 230 * Math.min(1, h * 1.25)];
    });
  }
  const spots = (c, L) =>
    big(c, (u, v) => {
      let h = 0,
        s = 0;
      for (const [x, y, rx, ry, cs, sn] of L) {
        const dx = u - x,
          dy = v - y;
        if (Math.abs(dx) > rx || Math.abs(dy) > rx) continue;
        const q = 1 - Math.hypot((dx * cs + dy * sn) / rx, (-dx * sn + dy * cs) / ry);
        if (q > h) {
          h = q;
          s = rx;
        }
      }
      return h > 0.02 ? [h < 0.2 && s > 0.09 ? DARK : h > 0.45 && h < 0.62 && s > 0.14 && u + v < 0.1 ? WET : BODY, 240] : null;
    });
  const fan = [
      [-0.62, 0, 0.26, 0.2, 1, 0],
      [-0.45, 0.08, 0.24, 0.16, 1, 0],
      [-0.4, -0.12, 0.22, 0.13, 1, 0],
    ],
    rad = [
      [0, 0, 0.34, 0.3, 1, 0],
      [0.12, 0.1, 0.26, 0.26, 1, 0],
      [-0.13, 0.06, 0.24, 0.27, 1, 0],
    ];
  for (let k = 0; k < 64; k++) {
    const t = Math.sqrt(R()),
      a = (R() + R() - 1) * 0.62,
      l = 0.12 + t * 1.5,
      z = 0.022 + 0.085 * (1 - t) * R() + (R() < 0.12 ? 0.05 : 0);
    fan.push([-0.72 + Math.cos(a) * l, Math.sin(a) * l, z * (1.7 + t * 1.6), z, Math.cos(a), Math.sin(a)]);
    const b = R() * 6.283,
      m = 0.3 + R() * 0.62,
      y = 0.02 + 0.075 * (1 - m) + (R() < 0.12 ? 0.04 : 0);
    rad.push([Math.cos(b) * m, Math.sin(b) * m, y * (1.5 + m), y, Math.cos(b), Math.sin(b)]);
  }
  for (let k = 0; k < 9; k++) {
    const b = (k / 9) * 6.283 + R() * 0.5,
      m = 0.34 + R() * 0.16;
    rad.push([Math.cos(b) * m, Math.sin(b) * m, 0.2, 0.045, Math.cos(b), Math.sin(b)]);
  }
  spots(SPR.fan, fan);
  spots(SPR.burst, rad);
  each(SPR.blob, (u, v) => {
    const r = Math.hypot(u, v);
    return r < 1 ? [255, 255 * (1 - r) ** 0.8] : null;
  });
  const t = new THREE.DataTexture(d, W, W, THREE.RGBAFormat);
  t.colorSpace = THREE.NoColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}
