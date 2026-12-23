// Damage masks. One byte per 1/32 m texel per skin, all skins packed in one RG8 atlas shared by CPU (queries) and GPU (shader).
// value 0 = intact ... 127 = badly cracked | 128..255 = gone. CPU and GPU both sample bilinearly, so what you see is what you hit.
import * as THREE from 'three';
import { G, rng } from '../core/ctx.js';
export const TX = 32,
  ITX = 1 / 32,
  CELL = 0.125;
export const ATLAS_W = 2048;
const NS = 64,
  noiseA = new Float32Array(NS * NS),
  noiseB = new Float32Array(NS * NS);
{
  // tileable noise: A = lumpy (6 texel) , B = gritty
  const r = rng(77),
    g = n => {
      const a = new Float32Array(n * n);
      for (let i = 0; i < a.length; i++) a[i] = r();
      return a;
    },
    up = (src, n, x, y) => {
      const fx = (x * n) / NS,
        fy = (y * n) / NS,
        x0 = fx | 0,
        y0 = fy | 0,
        tx = fx - x0,
        ty = fy - y0,
        X = i => i % n,
        a = src[X(y0) * n + X(x0)],
        b = src[X(y0) * n + X(x0 + 1)],
        c = src[X(y0 + 1) * n + X(x0)],
        d = src[X(y0 + 1) * n + X(x0 + 1)];
      return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
    };
  const n8 = g(9),
    n16 = g(18),
    n32 = g(32);
  for (let y = 0; y < NS; y++)
    for (let x = 0; x < NS; x++) {
      noiseA[y * NS + x] = up(n8, 9, x, y) * 1.1 + up(n16, 18, x, y) * 0.6 - 0.85;
      noiseB[y * NS + x] = up(n32, 32, x, y) * 1.2 + r() * 0.8 - 1;
    }
}
const _b = new THREE.Box2(),
  _p = new THREE.Vector2();
export const atlas = {
  w: ATLAS_W,
  h: 0,
  data: null,
  tex: null,
  src: null,
  inv: new THREE.Vector2(1, 1),
  list: [],
  dirty: [],
  uploads: 0,
  begin() {
    this.list = [];
    this.dirty.length = 0;
  },
  // reserve a surface; positions are final after pack()
  surf(cols, rows) {
    const s = { cols, rows, ax: 0, ay: 0, off: 0, d: false, x0: 0, y0: 0, x1: 0, y1: 0 };
    this.list.push(s);
    return s;
  },
  pack() {
    const l = this.list.slice().sort((a, b) => b.rows - a.rows || b.cols - a.cols);
    let x = 0,
      y = 0,
      sh = 0;
    for (const s of l) {
      const w = s.cols + 2,
        h = s.rows + 2;
      if (x + w > this.w) {
        x = 0;
        y += sh;
        sh = 0;
      }
      s.ax = x + 1;
      s.ay = y + 1;
      x += w;
      sh = Math.max(sh, h);
    }
    this.h = Math.max(64, Math.ceil((y + sh) / 16) * 16);
    if (this.h > 4096) console.warn('[destruct] mask atlas is ' + this.h + ' rows tall');
    for (const s of l) s.off = (s.ay * this.w + s.ax) * 2;
    this.data = new Uint8Array(this.w * this.h * 2);
    this.tex?.dispose();
    const mk = () => {
      const t = new THREE.DataTexture(this.data, this.w, this.h, THREE.RGFormat, THREE.UnsignedByteType);
      t.minFilter = t.magFilter = THREE.LinearFilter;
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      t.generateMipmaps = false;
      t.unpackAlignment = 1;
      t.colorSpace = THREE.NoColorSpace;
      return t;
    };
    this.tex = mk();
    this.tex.needsUpdate = true;
    this.src = mk(); // src is never uploaded: it only describes the CPU array for copyTextureToTexture
    this.inv.set(1 / this.w, 1 / this.h);
  },
  touch(s, x0, y0, x1, y1) {
    // texel rect, inclusive
    if (!s.d) {
      s.d = true;
      s.x0 = x0;
      s.y0 = y0;
      s.x1 = x1;
      s.y1 = y1;
      this.dirty.push(s);
    } else {
      if (x0 < s.x0) s.x0 = x0;
      if (y0 < s.y0) s.y0 = y0;
      if (x1 > s.x1) s.x1 = x1;
      if (y1 > s.y1) s.y1 = y1;
    }
    this.edges(s, x0, y0, x1, y1);
  },
  edges(s, x0, y0, x1, y1) {
    // replicate borders into the gutter so filtering never bleeds between surfaces
    const D = this.data,
      W2 = this.w * 2,
      o = s.off;
    if (x0 <= 0)
      for (let y = y0; y <= y1; y++) {
        const i = o + y * W2;
        D[i - 2] = D[i];
        D[i - 1] = D[i + 1];
      }
    if (x1 >= s.cols - 1)
      for (let y = y0; y <= y1; y++) {
        const i = o + y * W2 + (s.cols - 1) * 2;
        D[i + 2] = D[i];
        D[i + 3] = D[i + 1];
      }
    if (y0 <= 0)
      for (let x = x0 - 1; x <= x1 + 1; x++) {
        const i = o + x * 2;
        D[i - W2] = D[i];
        D[i - W2 + 1] = D[i + 1];
      }
    if (y1 >= s.rows - 1)
      for (let x = x0 - 1; x <= x1 + 1; x++) {
        const i = o + (s.rows - 1) * W2 + x * 2;
        D[i + W2] = D[i];
        D[i + W2 + 1] = D[i + 1];
      }
  },
  flush() {
    const r = G.renderer;
    if (!r || !this.dirty.length) return;
    if (!r.properties.has(this.tex)) {
      r.initTexture(this.tex);
      for (const s of this.dirty) s.d = false;
      this.dirty.length = 0;
      return;
    }
    for (const s of this.dirty) {
      s.d = false;
      _b.min.set(s.ax + s.x0 - 1, s.ay + s.y0 - 1);
      _b.max.set(s.ax + s.x1 + 2, s.ay + s.y1 + 2);
      _p.copy(_b.min);
      r.copyTextureToTexture(this.src, this.tex, _b, _p);
      this.uploads++;
    }
    this.dirty.length = 0;
  },
};
// bilinear read. ch 0/1, u v in metres from the surface corner
export function sample(s, ch, u, v) {
  let x = u * TX - 0.5,
    y = v * TX - 0.5;
  const mx = s.cols - 0.5,
    my = s.rows - 0.5;
  x = x < -0.5 ? -0.5 : x > mx ? mx : x;
  y = y < -0.5 ? -0.5 : y > my ? my : y;
  const ix = Math.floor(x),
    iy = Math.floor(y),
    fx = x - ix,
    fy = y - iy,
    D = atlas.data,
    i = s.off + (iy * ATLAS_W + ix) * 2 + ch,
    j = i + ATLAS_W * 2;
  return (D[i] * (1 - fx) + D[i + 2] * fx) * (1 - fy) + (D[j] * (1 - fx) + D[j + 2] * fx) * fy;
}
let seed = 1;
export const nextSeed = () => (seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) >> 8;
export const last = { x0: 0, y0: 0, x1: -1, y1: -1, removed: 0 }; // result of the last stamp
function commit(s, x0, y0, x1, y1, removed) {
  last.x0 = x0;
  last.y0 = y0;
  last.x1 = x1;
  last.y1 = y1;
  last.removed = removed;
  if (x1 >= x0 && y1 >= y0) atlas.touch(s, x0, y0, x1, y1);
  return removed;
}
// material grain for big holes: 1 = whole bricks drop out along the mortar, 2 = floorboards / siding snap at uneven lengths. set before stamp()
let gm = 0,
  grow = 0,
  gX = 0,
  gY = 0,
  gE = 0;
export const grain = (mode, row = 0) => {
  gm = mode;
  grow = row;
};
const hs = (a, b) => {
  let h = Math.imul(a + 71, 374761393) + Math.imul(b + 13, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
function cell(x, y) {
  if (gm === 1) {
    const row = y >> 2,
      off = (row + grow) & 1 ? 4 : 0,
      col = (x + off) >> 3;
    gX = x * 0.15 + (col * 8 - off + 3.5) * 0.85;
    gY = y * 0.15 + (row * 4 + 1.5) * 0.85;
    gE = (hs(row, col) - 0.5) * 6.5 + (((x + off) & 7) === 0 || (y & 3) === 0 ? 0.6 : 0);
  } else {
    const row = (y + grow) >> 3;
    gX = x;
    gY = y * 0.4 + (row * 8 - grow + 3.5) * 0.6;
    gE = (hs(row, 5) - 0.5) * 10 + noiseB[((y * 13) & 63) * 64 + ((x >> 2) & 63)] * 3.4;
  }
}
/* round damage. r = radius that is certainly gone, soft = width of the cracked band, amt = 0..255 damage added at the band's inner edge,
   rough = metres of edge noise. returns number of texels that newly became holes */
export function stamp(s, ch, u, v, r, soft, amt, rough) {
  const D = atlas.data,
    cx = u * TX - 0.5,
    cy = v * TX - 0.5,
    R = r * TX,
    S = Math.max(0.01, soft * TX),
    ro = rough * TX,
    ext = R + S + ro * 0.9 + 1 + (gm && R > 4 ? 7 : 0);
  const x0 = Math.max(0, Math.ceil(cx - ext)),
    x1 = Math.min(s.cols - 1, Math.floor(cx + ext)),
    y0 = Math.max(0, Math.ceil(cy - ext)),
    y1 = Math.min(s.rows - 1, Math.floor(cy + ext));
  let rem = 0;
  if (x1 < x0 || y1 < y0) return commit(s, 0, 0, -1, -1, 0);
  const sx = nextSeed() & 63,
    sy = nextSeed() & 63,
    core = R > 0,
    gr = gm && R > 4;
  for (let y = y0; y <= y1; y++) {
    let i = s.off + (y * ATLAS_W + x0) * 2 + ch;
    const dy = y - cy,
      ny = ((y + sy) & 63) * 64;
    for (let x = x0; x <= x1; x++, i += 2) {
      const old = D[i];
      if (old === 255) continue;
      const k = ny + ((x + sx) & 63);
      let d,
        a = 0;
      if (gr) {
        cell(x, y);
        const ex = gX - cx,
          ey = gY - cy;
        d = Math.sqrt(ex * ex + ey * ey) + gE + noiseA[k] * ro * 0.6;
      } else {
        const dx = x - cx;
        d = Math.sqrt(dx * dx + dy * dy) + (noiseA[k] + noiseB[k] * 0.45) * ro;
      }
      if (core && d < R + 0.9) a = d < R ? 255 : (255 * (R + 0.9 - d)) / 0.9;
      if (d < R + S) {
        const b = amt * (d <= R ? 1 : 1 - (d - R) / S);
        if (b > a) a = b;
      }
      if (a <= 0) continue;
      const nv = old + a > 255 ? 255 : (old + a) | 0;
      D[i] = nv;
      if (old < 128 && nv >= 128) rem++;
    }
  }
  return commit(s, x0, y0, x1, y1, rem);
}
// ragged rectangle (breaching charge). u0..v1 metres
export function stampRect(s, ch, u0, v0, u1, v1, soft, amt, rough) {
  const D = atlas.data,
    S = Math.max(0.01, soft * TX),
    ro = rough * TX,
    ax = u0 * TX - 0.5,
    ay = v0 * TX - 0.5,
    bx = u1 * TX - 0.5,
    by = v1 * TX - 0.5,
    e = S + ro + (gm ? 7 : 0);
  const x0 = Math.max(0, Math.ceil(ax - e)),
    x1 = Math.min(s.cols - 1, Math.floor(bx + e)),
    y0 = Math.max(0, Math.ceil(ay - e)),
    y1 = Math.min(s.rows - 1, Math.floor(by + e));
  let rem = 0;
  if (x1 < x0 || y1 < y0) return commit(s, 0, 0, -1, -1, 0);
  const sx = nextSeed() & 63,
    sy = nextSeed() & 63,
    rad = Math.min(0.14 * TX, (bx - ax) / 2, (by - ay) / 2),
    mx = (ax + bx) / 2,
    my = (ay + by) / 2,
    hx = (bx - ax) / 2 - rad,
    hy = (by - ay) / 2 - rad;
  for (let y = y0; y <= y1; y++) {
    let i = s.off + (y * ATLAS_W + x0) * 2 + ch;
    const ny = ((y + sy) & 63) * 64,
      qy = Math.max(0, Math.abs(y - my) - hy);
    for (let x = x0; x <= x1; x++, i += 2) {
      const old = D[i];
      if (old === 255) continue;
      const k = ny + ((x + sx) & 63);
      let d;
      if (gm) {
        cell(x, y);
        const qx = Math.max(0, Math.abs(gX - mx) - hx),
          qz = Math.max(0, Math.abs(gY - my) - hy);
        d = Math.sqrt(qx * qx + qz * qz) - rad + gE * 0.8 + noiseA[k] * ro * 0.4;
      } else {
        const qx = Math.max(0, Math.abs(x - mx) - hx);
        d = Math.sqrt(qx * qx + qy * qy) - rad + (noiseA[k] * 1.1 + noiseB[k] * 0.5) * ro;
      }
      const a = d < 0 ? 255 : d < 0.9 ? (255 * (0.9 - d)) / 0.9 : d < S ? amt * (1 - d / S) : 0;
      if (a <= 0) continue;
      const nv = old + a > 255 ? 255 : (old + a) | 0;
      D[i] = nv;
      if (old < 128 && nv >= 128) rem++;
    }
  }
  return commit(s, x0, y0, x1, y1, rem);
}
// set both channels in a texel rect (inclusive); pass -1 to leave a channel alone
export function fill(s, x0, y0, x1, y1, a, b) {
  const D = atlas.data;
  x0 = Math.max(0, x0);
  y0 = Math.max(0, y0);
  x1 = Math.min(s.cols - 1, x1);
  y1 = Math.min(s.rows - 1, y1);
  if (x1 < x0 || y1 < y0) return;
  for (let y = y0; y <= y1; y++)
    for (let x = x0, i = s.off + (y * ATLAS_W + x0) * 2; x <= x1; x++, i += 2) {
      if (a >= 0) D[i] = a;
      if (b >= 0) D[i + 1] = b;
    }
  atlas.touch(s, x0, y0, x1, y1);
}
export { noiseA, noiseB };
