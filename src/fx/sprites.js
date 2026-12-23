// The sprite sheet for everything that flies or stains: 8x8 cells, soft and detailed. White/grey so particles can tint it. Every cell is a function
// of its place, and the colour goes on under transparent pixels, so nothing gets a dark fringe when it is drawn small.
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
const sm = (a, b, x) => {
    x = (x - a) / (b - a);
    return x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
  },
  mix = (a, b, t) => a + (b - a) * t;
/** cell: pixels per cell (128, 64 on weak devices) */
export function spriteAtlas(C = 128) {
  const W = C * 8,
    d = new Uint8Array(W * W * 4),
    R = rng(4242),
    AA = 2.6 / C, // soft edge, in cell units (a cell is 2 wide)
    T = new Float32Array(65536);
  for (let i = 0; i < 65536; i++) T[i] = R();
  // smooth noise and three octaves of it
  const vn = (x, y) => {
      const i = Math.floor(x),
        j = Math.floor(y),
        f = x - i,
        g = y - j,
        a = f * f * (3 - 2 * f),
        b = g * g * (3 - 2 * g),
        h = (p, q) => T[((p & 255) << 8) | (q & 255)];
      return mix(mix(h(i, j), h(i + 1, j), a), mix(h(i, j + 1), h(i + 1, j + 1), a), b);
    },
    fbm = (x, y) => vn(x, y) * 0.55 + vn(x * 2.1 + 7, y * 2.1 + 3) * 0.28 + vn(x * 4.3 + 1, y * 4.3 + 9) * 0.17;
  const put = (X0, Y0, S, f, dv) => {
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const q = f(((x + 0.5) / S) * 2 - 1, ((y + 0.5) / S) * 2 - 1),
          i = ((Y0 + y) * W + X0 + x) * 4,
          v = q ? Math.max(0, Math.min(255, q[0])) : dv;
        d[i] = d[i + 1] = d[i + 2] = v;
        d[i + 3] = q ? Math.max(0, Math.min(255, q[1])) : 0;
      }
  };
  const each = (c, f, dv = 220) => put((c % 8) * C, (c >> 3) * C, C, f, dv),
    big = (c, f, dv = 200) => put((c - 64) * C * 2, 6 * C, C * 2, f, dv);
  const blobs = (n, spread, r0, r1) =>
    Array.from({ length: n }, () => {
      const a = R() * 6.283,
        r = Math.sqrt(R()) * spread;
      return [Math.cos(a) * r, Math.sin(a) * r, r0 + R() * (r1 - r0)];
    });
  // ---- dust and smoke: billows lit from above, thinning out to nothing
  const cloud = (c, n, dens, rough) => {
    const b = blobs(n, 0.42, 0.34, 0.6),
      o = R() * 90;
    each(
      c,
      (u, v) => {
        const wx = (vn(u * 2.4 + o, v * 2.4) - 0.5) * 0.3,
          wy = (vn(u * 2.4, v * 2.4 + o) - 0.5) * 0.3,
          r = Math.hypot(u, v);
        let s = 0,
          top = 0;
        for (const [x, y, q] of b) {
          const k = 1 - Math.hypot(u + wx - x, v + wy - y) / q;
          if (k > 0) {
            s += k * k;
            if (k > top) top = k;
          }
        }
        const f = fbm(u * 3.2 + o, v * 3.2 - o),
          a = sm(0, 1, s * dens * (1 - rough + rough * 2 * f)) * (1 - sm(0.55, 0.98, r));
        return [255 * (0.7 + 0.3 * Math.min(1, Math.max(0, 0.45 - v * 0.42 - u * 0.2 + (f - 0.5) * 0.8 + top * 0.18))), 255 * a];
      },
      215,
    );
  };
  for (let i = 0; i < 4; i++) cloud(SPR.puff0 + i, 7 + i, 1.15, 0.75);
  for (let i = 0; i < 3; i++) cloud(SPR.smoke0 + i, 11, 1.25, 0.6);
  each(SPR.dot, (u, v) => [255, 255 * (1 - sm(0.42, 0.42 + AA * 2, Math.hypot(u, v)))], 255);
  each(SPR.mote, (u, v) => [255, 255 * Math.max(0, 1 - Math.hypot(u, v)) ** 2], 255);
  // muzzle flash and strikes: a white core, uneven tongues
  {
    const L = Array.from({ length: 11 }, (_, i) => [(i / 11) * 6.283 + (R() - 0.5) * 0.45, 0.5 + R() * 0.48, 0.07 + R() * 0.09]);
    each(
      SPR.star,
      (u, v) => {
        const r = Math.hypot(u, v),
          a = Math.atan2(v, u);
        let q = Math.max(0, 1 - r / 0.42) ** 1.4 * 1.5 + Math.max(0, 1 - r) ** 3 * 0.5;
        for (const [t, l, w] of L) {
          let e = a - t;
          e = Math.abs(Math.atan2(Math.sin(e), Math.cos(e))) * r;
          if (r < l) q += Math.max(0, 1 - e / (w * (1 - r / l) + 0.004)) * (1 - r / l) * 0.9;
        }
        return [255, 255 * Math.min(1, q)];
      },
      255,
    );
  }
  each(
    SPR.ring,
    (u, v) => {
      const r = Math.hypot(u, v),
        a = Math.max(0, 1 - Math.abs(r - 0.84) / 0.15);
      return [255, 255 * a * a * (3 - 2 * a) + (r < 0.84 ? 30 * r * r : 0)];
    },
    255,
  );
  each(
    SPR.streak,
    (u, v) => [255, 255 * Math.max(0, 1 - Math.abs(v) * 2.2) ** 1.6 * Math.min(1, (u + 1) * 0.75) * (u > 0.8 ? (1 - u) / 0.2 : 1)],
    255,
  );
  each(
    SPR.spark,
    (u, v) => [255, 255 * Math.min(1, Math.max(0, 1 - Math.abs(v) * 2.6) ** 1.5 * Math.max(0, 1 - Math.abs(u - 0.4) / (u > 0.4 ? 0.6 : 1.4)) * 2)],
    255,
  );
  // ---- solid bits
  each(SPR.splinter, (u, v) => {
    const c = Math.sin(u * 4) * 0.05,
      w = (0.15 + 0.05 * vn(u * 9, 3)) * (1 - Math.abs(u) ** 2.2);
    return [(v - c < 0 ? 245 : 170) - 50 * vn(u * 3, v * 40), 255 * (1 - sm(w - AA, w + AA, Math.abs(v - c)))];
  });
  const poly = (c, n, r0, r1, sh) => {
    const p = Array.from({ length: n }, (_, i) => {
      const a = ((i + R() * 0.6) / n) * 6.283,
        r = r0 + R() * (r1 - r0);
      return [Math.cos(a) * r, Math.sin(a) * r];
    });
    each(c, (u, v) => {
      let ins = false,
        e = 9;
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const [xi, yi] = p[i],
          [xj, yj] = p[j],
          t = Math.max(0, Math.min(1, ((u - xj) * (xi - xj) + (v - yj) * (yi - yj)) / ((xi - xj) ** 2 + (yi - yj) ** 2)));
        e = Math.min(e, Math.hypot(u - xj - (xi - xj) * t, v - yj - (yi - yj) * t));
        if (yi > v !== yj > v && u < ((xj - xi) * (v - yi)) / (yj - yi) + xi) ins = !ins;
      }
      return [sh(u, v) - 45 * fbm(u * 6, v * 6), 255 * (ins ? sm(-AA, AA, e) : 1 - sm(-AA, AA, e))];
    });
  };
  poly(SPR.chip, 7, 0.4, 0.85, (u, v) => mix(255, 135, sm(-0.5, 0.6, u + v)));
  poly(SPR.chip2, 8, 0.45, 0.85, (u, v) => mix(255, 160, sm(-0.4, 0.4, v)));
  poly(SPR.paper, 6, 0.5, 0.95, (u, v) => mix(215, 255, sm(-0.2, 0.2, u - v)));
  poly(SPR.shard, 3, 0.75, 0.98, (u, v) => mix(170, 255, sm(-0.1, 0.3, u - v)));
  each(SPR.feather, (u, v) => {
    const c = 0.28 * u * u - 0.1,
      w = 0.27 * (1 - u * u) * (0.8 + 0.3 * vn(u * 14, v * 3));
    return [Math.abs(v - c) < 0.03 ? 200 : 250, 235 * (1 - sm(w - AA * 2, w + AA * 2, Math.abs(v - c)))];
  });
  each(SPR.leaf, (u, v) => {
    const w = 0.42 * (1 - u * u);
    return [Math.abs(v) < 0.05 ? 170 : 235 - 40 * vn(u * 6, v * 6), 255 * (1 - sm(w - AA, w + AA, Math.abs(v)))];
  });
  each(SPR.drop, (u, v) => [u + v < -0.3 ? 250 : 200, 255 * (1 - sm(0.55, 0.55 + AA * 2, Math.hypot(u, v)))], 200);
  // blood in the air: torn vapour with droplets in it, denser in the middle
  {
    const sp = Array.from({ length: 60 }, () => {
        const a = R() * 6.283,
          r = Math.sqrt(R()) * 0.86;
        return [Math.cos(a) * r, Math.sin(a) * r, 0.012 + R() * R() * 0.045];
      }),
      b = blobs(8, 0.4, 0.28, 0.5);
    each(
      SPR.mist,
      (u, v) => {
        const r = Math.hypot(u, v);
        let s = 0,
          h = 0;
        for (const [x, y, q] of b) {
          const k = 1 - Math.hypot(u - x, v - y) / q;
          if (k > 0) s += k;
        }
        for (const [x, y, q] of sp) h = Math.max(h, 1 - sm(q * 0.6, q * 1.4 + AA, Math.hypot(u - x, v - y)));
        const f = fbm(u * 5 + 3, v * 5);
        return [210 + 40 * f, 255 * Math.min(1, Math.max(s * 0.55 * sm(0.3, 0.75, f) * (1 - sm(0.5, 0.95, r)), h * 0.9 * (1 - sm(0.8, 0.98, r))))];
      },
      220,
    );
  }
  for (let i = 0; i < 3; i++) {
    const b = blobs(8, 0.42, 0.28, 0.52),
      o = R() * 50;
    each(SPR.fire0 + i, (u, v) => {
      let h = 0;
      for (const [x, y, q] of b) h = Math.max(h, 1 - Math.hypot(u - x + (vn(u * 3 + o, v * 3) - 0.5) * 0.3, v - y) / q);
      h *= 0.55 + 0.9 * fbm(u * 4 + o, v * 4);
      return [70 + 185 * Math.min(1, h * 1.6), 255 * Math.min(1, h * 3)];
    });
  }
  each(SPR.soft, (u, v) => {
    const a = Math.max(0, 1 - Math.hypot(u, v));
    return [255, 255 * a * a * (3 - 2 * a)];
  });
  each(SPR.hot, (u, v) => [255, 255 * Math.min(1, Math.max(0, 1 - Math.hypot(u, v)) ** 2 * 2)], 255);
  // ---- holes and marks
  // broken surface round a hole: pale crushed rim, dark throat, a dusting outside
  const hole = (c, throat, rim, halo, lo, hi, ha) => {
    const o = R() * 60;
    each(
      c,
      (u, v) => {
        const t = Math.atan2(v, u),
          n = (vn(Math.cos(t) * 2.4 + o, Math.sin(t) * 2.4 + o) - 0.5) * 0.24 + (vn(u * 14 + o, v * 14) - 0.5) * 0.1,
          r = Math.hypot(u, v) + n;
        const deep = 1 - sm(throat - 0.05, throat + 0.06, r),
          lit = mix(lo, hi, sm(-0.45, 0.45, (u + v) / Math.max(0.2, r)));
        let l = mix(lit - 45 * vn(u * 20, v * 20 + o), 12, deep),
          a = 1 - sm(rim - 0.05, rim + 0.05, r);
        if (r > rim - 0.05) {
          const q = (1 - sm(rim, halo, r)) * ha * (0.5 + vn(u * 9 + o, v * 9));
          l = mix(l, 225, sm(rim - 0.05, rim + 0.06, r));
          a = Math.max(a, q);
        }
        return [l, 255 * a];
      },
      210,
    );
  };
  hole(SPR.crater, 0.2, 0.5, 0.95, 120, 240, 0.42);
  hole(SPR.bullet, 0.24, 0.42, 0.62, 70, 215, 0.25);
  hole(SPR.pit, 0.42, 0.72, 0.98, 75, 230, 0.4);
  each(SPR.dent, (u, v) => {
    const r = Math.hypot(u, v),
      l = r < 0.24 ? 18 : mix(65, 255, sm(-0.4, 0.4, (u + v) / Math.max(r, 0.1)));
    return [mix(18, l, sm(0.17, 0.26, r)), 255 * (1 - sm(0.36, 0.44, r)) + 95 * (1 - sm(0.4, 0.62, r)) * sm(0.36, 0.44, r)];
  });
  each(SPR.scorch, (u, v) => {
    const t = Math.atan2(v, u),
      r = Math.hypot(u, v) * (1 + 0.32 * (vn(Math.cos(t) * 3 + 5, Math.sin(t) * 3) - 0.5) + 0.2 * (vn(t * 9, 1) - 0.5)),
      a = Math.max(0, 1 - r);
    return [255, 235 * Math.min(1, Math.sqrt(a) * 1.15) * (0.6 + 0.55 * fbm(u * 5, v * 5))];
  });
  {
    const seg = [];
    for (let i = 0; i < 9; i++) {
      let a = (i / 9) * 6.283 + R() * 0.6,
        x = 0,
        y = 0;
      for (let k = 0; k < 11; k++) {
        const nx = x + Math.cos(a) * 0.09,
          ny = y + Math.sin(a) * 0.09;
        seg.push([x, y, nx, ny, 1 - k / 12]);
        x = nx;
        y = ny;
        a += (R() - 0.5) * 0.8;
      }
    }
    each(SPR.crack, (u, v) => {
      let q = 0;
      for (const [a, b, c, e, w] of seg) {
        const t = Math.max(0, Math.min(1, ((u - a) * (c - a) + (v - b) * (e - b)) / 0.0081));
        q = Math.max(q, (1 - sm(0.008 * w, 0.012 * w + AA, Math.hypot(u - a - (c - a) * t, v - b - (e - b) * t))) * w);
      }
      return [255, 240 * q];
    });
  }
  each(SPR.full, () => [255, 255]);
  // ---- blood that has landed. It dries from the rim inwards: a darker edge, an even body, the thick middle a little darker again
  const wet = h => mix(150, 208, sm(0, 0.16, h)) - 26 * sm(0.45, 0.95, h);
  each(SPR.dash, (u, v) => {
    const w = 0.46 * Math.max(0, u < 0.45 ? ((u + 1) / 1.45) ** 1.3 : 1 - ((u - 0.45) / 0.55) ** 2);
    return [v < -w * 0.2 ? 235 : 195, 255 * (1 - sm(w - AA, w + AA, Math.abs(v)))];
  });
  /* L: ellipses [x, y, rx, ry, cos, sin]; near ones flow together, edges wander with the noise */
  const field = (L, rough, o) => (u, v) => {
    const n = (vn(u * 6 + o, v * 6) - 0.5) * rough + (vn(u * 17, v * 17 + o) - 0.5) * rough * 0.4;
    let s = 0,
      far = 0;
    for (const [x, y, rx, ry, c, q, solo] of L) {
      const dx = u - x,
        dy = v - y;
      if (dx * dx + dy * dy > (rx + 0.12) ** 2 * 1.5) continue;
      const k = 1 - Math.hypot((dx * c + dy * q) / rx, (-dx * q + dy * c) / ry) + (solo ? n * 0.4 : n);
      if (solo) far = Math.max(far, k * rx * 3);
      else if (k > 0) s += k * k * 1.6;
    }
    return Math.max(Math.sqrt(s) - 0.08, far);
  };
  const stain = (C0, c, f, al = 246) => {
    C0(
      c,
      (u, v) => {
        const h = f(u, v),
          e = Math.max(Math.abs(u), Math.abs(v));
        return [wet(h) - 14 * vn(u * 9, v * 9), al * sm(0, 0.05 + AA, h) * (1 - sm(0.94, 0.985, e))];
      },
      175,
    );
  };
  const rays = (num, r0, r1, z, o = 0, cx = 0) =>
    Array.from({ length: num }, () => {
      const a = o ? (R() + R() - 1) * o : R() * 6.283,
        t = Math.pow(R(), 1.25),
        l = r0 + t * (r1 - r0),
        w = z * (1.15 - t * 0.85) * (0.35 + R() * R() * 1.5);
      return [cx + Math.cos(a) * l, Math.sin(a) * l, w * (1.2 + t * 2.4), w, Math.cos(a), Math.sin(a), 1];
    });
  for (let i = 0; i < 4; i++) {
    const L = blobs(6, 0.2, 0.16, 0.34).map(([x, y, q]) => [x, y, q, q * (0.7 + R() * 0.4), 1, 0]);
    for (let k = 0; k < 9; k++) {
      const a = R() * 6.283,
        m = 0.26 + R() * 0.14;
      L.push([Math.cos(a) * m, Math.sin(a) * m, 0.12 + R() * 0.1, 0.035 + R() * 0.03, Math.cos(a), Math.sin(a)]);
    }
    stain(each, SPR.splat0 + i, field([...L, ...rays(34, 0.42, 0.92, 0.055)], 0.4, i * 13));
  }
  for (let i = 0; i < 2; i++) {
    stain(each, SPR.drops0 + i, field([[0, 0, 0.42 + i * 0.06, 0.4, 1, 0], ...rays(9 + i * 5, 0.52, 0.9, 0.06)], 0.22, 40 + i * 9));
    const t = [[-0.5, 0, 0.36, 0.28, 1, 0]];
    for (let k = 0; k < 6; k++) t.push([-0.34 + k * 0.16, (R() - 0.5) * 0.04, 0.24, 0.23 - k * 0.036, 1, 0]);
    t.push([0.74, i ? 0.07 : -0.05, 0.13, 0.055, 1, 0, 1], [0.9, i ? -0.1 : 0.1, 0.06, 0.035, 1, 0, 1]);
    stain(each, SPR.tear0 + i, field([...t, ...rays(8, 0.5, 1.3, 0.035, 0.5, -0.5)], 0.2, 70 + i * 9));
  }
  each(
    SPR.smear,
    (u, v) => {
      const w = 0.6 - 0.1 * Math.sin(u * 3) - 0.08 * u,
        lane = vn(u * 1.1 + 4, v * 11) * 0.7 + vn(u * 2.3, v * 26) * 0.4,
        a = (1 - 0.45 * Math.abs(u)) * sm(0.22, 0.75, lane) * (1 - sm(0.55, 1, Math.abs(v) / w)) * (1 - sm(0.9, 0.99, Math.abs(u)));
      return [165 + 40 * lane, 225 * a];
    },
    180,
  );
  each(
    SPR.boot,
    (u, v) => {
      const f = u > -0.18 ? 1 - Math.hypot((u - 0.3) / 0.52, v / 0.34) : 1 - Math.hypot((u + 0.52) / 0.3, v / 0.27),
        gap = sm(0.02, 0.05, Math.abs(u + 0.19)),
        bar = sm(0.25, 0.45, Math.abs((((u + 1) * 7) % 1) - 0.5) + 0.05),
        m = sm(0.03, 0.06, Math.abs(v + 0.08 * Math.sin(u * 20)));
      return [185, 235 * sm(0, 0.06, f) * gap * bar * m * (0.35 + 0.8 * fbm(u * 6, v * 6))];
    },
    185,
  );
  each(
    SPR.drip,
    (u, v) => {
      const t = (u + 1) / 2,
        w = 0.13 + 0.035 * Math.sin(t * 9) + (t > 0.86 ? 0.13 * Math.sin(((t - 0.86) / 0.14) * 3.14) : 0) + (t < 0.12 ? 0.12 : 0),
        e = Math.abs(v + 0.05 * Math.sin(t * 6)) / w;
      return e < 1 ? [mix(205, 150, sm(0.6, 1, e)), (255 - 225 * t) * (1 - sm(0.8, 1, e) * 0.25)] : null;
    },
    160,
  );
  // alpha here is the order in which the pool spreads
  for (let i = 0; i < 2; i++) {
    const b = blobs(9, 0.4, 0.34, 0.6).concat([[0, 0, 0.62]]),
      o = i * 21;
    big(SPR.pool0 + i, (u, v) => {
      let h = 0;
      for (const [x, y, q] of b) h = Math.max(h, 1 - Math.hypot(u - x, v - y) / q);
      h += (fbm(u * 2.6 + o, v * 2.6) - 0.5) * 0.22 - 0.04;
      if (Math.max(Math.abs(u), Math.abs(v)) > 0.96 || h <= 0.02) return null;
      return [mix(170, 188, vn(u * 3 + o, v * 3)), 20 + 235 * Math.min(1, h * 1.3)];
    });
  }
  const core = [
      [-0.62, 0, 0.24, 0.17, 1, 0],
      [-0.46, 0.07, 0.24, 0.13, 1, 0.1],
      [-0.42, -0.1, 0.24, 0.11, 1, -0.12],
    ],
    mid = [
      [0, 0, 0.27, 0.24, 1, 0],
      [0.1, 0.08, 0.2, 0.2, 1, 0],
      [-0.11, 0.05, 0.19, 0.21, 1, 0],
    ];
  for (let k = 0; k < 9; k++) {
    const a = R() * 6.283,
      m = 0.22 + R() * 0.16;
    mid.push([Math.cos(a) * m, Math.sin(a) * m, 0.12 + R() * 0.14, 0.018 + R() * 0.03, Math.cos(a), Math.sin(a)]);
    const g = (R() - 0.5) * 0.9;
    core.push([-0.72 + Math.cos(g) * 0.45, Math.sin(g) * 0.45, 0.2 + R() * 0.2, 0.024 + R() * 0.02, Math.cos(g), Math.sin(g)]);
  }
  stain(big, SPR.fan, field([...core, ...rays(90, 0.3, 1.66, 0.05, 0.62, -0.72)], 0.3, 11));
  stain(big, SPR.burst, field([...mid, ...rays(110, 0.36, 0.95, 0.042)], 0.32, 29));
  each(SPR.blob, (u, v) => [255, 255 * Math.max(0, 1 - Math.hypot(u, v)) ** 0.8], 255);
  const t = new THREE.DataTexture(d, W, W, THREE.RGBAFormat);
  t.colorSpace = THREE.NoColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
