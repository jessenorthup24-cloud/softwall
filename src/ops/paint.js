// Pixel-art painter: writes straight into a Uint8 RGBA atlas layer (no canvas, so it also runs headless in node).
// Alpha channel is a material code read by the operator shader: 255 cloth, 210 satin/plastic, 170 glass/metal gloss, 90 emissive.
import { rng } from '../core/ctx.js';
export const CLOTH = 255,
  SATIN = 210,
  GLOSS = 170,
  GLOW = 90;
const h2 = (x, y, s) => {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const sm = t => t * t * (3 - 2 * t);
export function noise(x, y, s) {
  const xi = Math.floor(x),
    yi = Math.floor(y),
    fx = sm(x - xi),
    fy = sm(y - yi);
  const a = h2(xi, yi, s),
    b = h2(xi + 1, yi, s),
    c = h2(xi, yi + 1, s),
    d = h2(xi + 1, yi + 1, s);
  return a + (b - a) * fx + (c - a + (a - b - c + d) * fx) * fy;
}
function toHsl(r, g, b) {
  const M = Math.max(r, g, b),
    m = Math.min(r, g, b),
    l = (M + m) / 2,
    d = M - m;
  let h = 0,
    s = 0;
  if (d > 1e-5) {
    s = d / (1 - Math.abs(2 * l - 1));
    h = M === r ? ((g - b) / d) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return [h, s, l];
}
function toRgb(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s,
    x = c * (1 - Math.abs(((h / 60) % 2) - 1)),
    m = l - c / 2,
    t = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return t.map(v => Math.round(Math.min(1, Math.max(0, v + m)) * 255));
}
const toward = (h, t, k) => {
  const d = ((t - h + 540) % 360) - 180;
  return (h + d * k + 360) % 360;
};
// 7-tone hue-shifted ramp: shadows drift to blue-violet, highlights to warm yellow. Index 3 is the colour you asked for.
const cache = {};
export function ramp(hex) {
  if (cache[hex]) return cache[hex];
  const [h, s, l] = toHsl(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);
  const L = [0.36, 0.55, 0.77, 1, 1.24, 1.52, 1.9],
    out = [];
  for (let i = 0; i < 7; i++) {
    const d = i - 3;
    out.push(
      toRgb(
        toward(h, d < 0 ? 248 : 48, Math.abs(d) * 0.07),
        Math.min(1, s * (d < 0 ? 1 + 0.06 * -d : 1 - 0.07 * d)),
        Math.min(0.94, l * L[i] + (d > 0 ? d * 0.012 : 0)),
      ),
    );
  }
  return (cache[hex] = out);
}
export class Paint {
  constructor(buf, S, isl, seed) {
    this.b = buf;
    this.S = S;
    this.ox = isl.x;
    this.oy = isl.y;
    this.w = isl.w;
    this.h = isl.h;
    this.f = isl.faces || null;
    this.seed = seed;
    this.r = rng(seed * 7919 + isl.x * 31 + isl.y);
  }
  put(x, y, c, a) {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = ((this.oy + y) * this.S + this.ox + x) * 4;
    this.b[i] = c[0];
    this.b[i + 1] = c[1];
    this.b[i + 2] = c[2];
    if (a) this.b[i + 3] = a;
  }
  mulPx(x, y, k) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = ((this.oy + (y | 0)) * this.S + this.ox + (x | 0)) * 4;
    for (let c = 0; c < 3; c++) this.b[i + c] = Math.min(255, this.b[i + c] * k);
  }
  rect(x, y, w, h, c, a) {
    x = Math.round(x);
    y = Math.round(y);
    w = Math.round(w);
    h = Math.round(h);
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.put(i, j, c, a);
  }
  mul(x, y, w, h, k) {
    x = Math.round(x);
    y = Math.round(y);
    w = Math.round(w);
    h = Math.round(h);
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.mulPx(i, j, k);
  }
  flat(R, t = 3, a = CLOTH) {
    this.rect(0, 0, this.w, this.h, R[t], a);
  }
  // woven cloth: clustered tone noise + stretched folds, quantised to the ramp
  cloth(R, { fold = 0.9, grain = 0.7, fx = 5, fy = 13, base = 3, a = CLOTH, x = 0, y = 0, w = this.w, h = this.h } = {}) {
    const s = this.seed;
    x = Math.round(x);
    y = Math.round(y);
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++) {
        const n =
          (noise((i + j * 0.35) / fx, j / fy, s) - 0.5) * 2 * fold + (noise(i / 2.2, j / 2.2, s + 5) - 0.5) * grain + ((i + j) & 1 ? 0.12 : -0.12);
        this.put(i, j, R[Math.max(1, Math.min(5, Math.round(base + n)))], a);
      }
  }
  // blotchy camouflage from any number of ramps (first = base)
  camo(Rs, scale = 7) {
    const s = this.seed;
    for (let j = 0; j < this.h; j++)
      for (let i = 0; i < this.w; i++) {
        let R = Rs[0];
        for (let k = 1; k < Rs.length; k++) if (noise(i / scale + k * 17, j / (scale * 0.62) + k * 9, s + k * 3) > 0.6 - k * 0.012) R = Rs[k];
        const n = (noise((i + j * 0.3) / 5, j / 12, s + 40) - 0.5) * 1.7 + (h2(i, j, s) - 0.5) * 0.5;
        this.put(i, j, R[Math.max(1, Math.min(5, Math.round(3 + n)))], CLOTH);
      }
  }
  plaid(Ra, Rb, Rc, p = 12) {
    for (let j = 0; j < this.h; j++)
      for (let i = 0; i < this.w; i++) {
        const u = i % p,
          v = j % p,
          bu = u < p * 0.45,
          bv = v < p * 0.45;
        let R = bu && bv ? Rb : Ra,
          t = 3;
        if (bu !== bv && (i + j) & 1) R = Rb;
        if (u === ((p * 0.7) | 0) || v === ((p * 0.7) | 0)) R = Rc;
        const n = (noise((i + j * 0.3) / 5, j / 12, this.seed) - 0.5) * 2;
        this.put(i, j, R[Math.max(1, Math.min(5, Math.round(t + n)))], CLOTH);
      }
  }
  hard(R, t = 3, a = SATIN) {
    // moulded plastic / armour: broad gradient plus blotchy wear
    for (let j = 0; j < this.h; j++)
      for (let i = 0; i < this.w; i++) {
        const n = (0.5 - j / this.h) * 1.3 + (noise(i / 9, j / 9, this.seed) - 0.5) * 0.9;
        this.put(i, j, R[Math.max(1, Math.min(5, Math.round(t + n)))], a);
      }
  }
  edge(R, lo = 1, hi = 5) {
    const { w, h } = this;
    for (let i = 0; i < w; i++) {
      this.put(i, 0, R[hi]);
      this.put(i, h - 1, R[lo]);
    }
    for (let j = 1; j < h; j++) {
      if (h2(j, 3, this.seed) > 0.25) this.put(0, j, R[hi - 1]);
      this.put(w - 1, j, R[lo]);
    }
  }
  frame(x, y, w, h, c, a) {
    this.rect(x, y, w, 1, c, a);
    this.rect(x, y + h - 1, w, 1, c, a);
    this.rect(x, y, 1, h, c, a);
    this.rect(x + w - 1, y, 1, h, c, a);
  }
  stitch(x, y, len, vert, c, on = 2, off = 1) {
    for (let i = 0; i < len; i++) if (i % (on + off) < on) vert ? this.put(x, y + i, c) : this.put(x + i, y, c);
  }
  // soft occlusion baked as stepped bands
  ao(top = 0, bot = 0, k = 0.8) {
    for (let i = 0; i < top; i++) this.mul(0, i, this.w, 1, k + ((1 - k) * i) / top);
    for (let i = 0; i < bot; i++) this.mul(0, this.h - 1 - i, this.w, 1, k + ((1 - k) * i) / bot);
  }
  molle(x, y, w, h, R) {
    x = Math.round(x);
    y = Math.round(y);
    for (let j = y; j < y + h - 1; j += 4) {
      this.rect(x, j, w, 2, R[4]);
      this.rect(x, j + 2, w, 1, R[1]);
      for (let i = x + 2; i < x + w; i += 5) this.rect(i, j, 1, 2, R[2]);
    }
  }
  text(x, y, str, c) {
    x = Math.round(x);
    y = Math.round(y);
    for (const ch of str) {
      const g = GLYPH[ch];
      if (g) for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if ((g[j] >> (2 - i)) & 1) this.put(x + i, y + j, c);
      x += 4;
    }
  }
  scuff(n, c) {
    for (let i = 0; i < n; i++) {
      const x = (this.r() * this.w) | 0,
        y = (this.r() * this.h) | 0;
      this.put(x, y, c);
      if (this.r() > 0.5) this.put(x + 1, y, c);
    }
  }
}
const GLYPH = {
  A: [2, 5, 7, 5, 5],
  B: [6, 5, 6, 5, 6],
  C: [3, 4, 4, 4, 3],
  D: [6, 5, 5, 5, 6],
  E: [7, 4, 6, 4, 7],
  F: [7, 4, 6, 4, 4],
  G: [3, 4, 5, 5, 3],
  H: [5, 5, 7, 5, 5],
  I: [7, 2, 2, 2, 7],
  K: [5, 5, 6, 5, 5],
  L: [4, 4, 4, 4, 7],
  M: [5, 7, 7, 5, 5],
  N: [6, 5, 5, 5, 5],
  O: [2, 5, 5, 5, 2],
  P: [6, 5, 6, 4, 4],
  R: [6, 5, 6, 5, 5],
  S: [3, 4, 2, 1, 6],
  T: [7, 2, 2, 2, 2],
  U: [5, 5, 5, 5, 7],
  V: [5, 5, 5, 5, 2],
  W: [5, 5, 7, 7, 5],
  X: [5, 5, 2, 5, 5],
  Y: [5, 5, 2, 2, 2],
  0: [7, 5, 5, 5, 7],
  1: [2, 6, 2, 2, 7],
  2: [6, 1, 2, 4, 7],
  3: [6, 1, 2, 1, 6],
  4: [5, 5, 7, 1, 1],
  5: [7, 4, 6, 1, 6],
  6: [3, 4, 7, 5, 7],
  7: [7, 1, 2, 2, 2],
  8: [7, 5, 7, 5, 7],
  9: [7, 5, 7, 1, 6],
  '-': [0, 0, 7, 0, 0],
};
