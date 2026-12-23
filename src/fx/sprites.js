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
