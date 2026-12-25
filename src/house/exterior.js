// Outdoors drawing: painted sky, ground, street, neighbours, and the leaves of hedges, trees and bushes (these follow the breakable props of yard.js).
// Draw calls: sky, ground, far, foliage, grass = 5.
import * as THREE from 'three';
import { G, rng } from '../core/ctx.js';
import { U, litMaterial } from '../core/materials.js';
import { LAYER_CAST } from '../core/shadow.js';
import { LAYERS, spriteUV, swatchUV } from './textures.js';
import { CUT } from './layers.js';
import { roofInfo as RF } from './layout.js';
import { design } from './props.js';
import { FOLIAGE } from './yard.js';
import { buildOverlays } from './overlay.js';
import { SKY } from './mood.js';
export function applyMood(MOOD) {
  U.uSunDir.value.set(...MOOD.sun).normalize();
  U.uSunCol.value.setRGB(...MOOD.sunCol);
  U.uFogCol.value.setRGB(...MOOD.fogCol);
  U.uFogDen.value = MOOD.fogDen;
  U.uExposure.value = MOOD.exposure;
  U.uTint.value.set(...MOOD.tint);
}
// ───────── mesh writer
const FC = [
  [0, 0, 1, 0, 1, 1, 'front'],
  [0, 0, -1, 0, -1, 1, 'back'],
  [1, 0, 0, 2, -1, 1, 'right'],
  [-1, 0, 0, 2, 1, 1, 'left'],
  [0, 1, 0, 0, 1, 2, 'top'],
  [0, -1, 0, 0, 1, 2, 'bottom'],
];
export class Geo {
  constructor() {
    this.p = [];
    this.n = [];
    this.uv = [];
    this.l = [];
    this.c = [];
    this.e = [];
    this.i = [];
    this.m = new THREE.Matrix4();
    this.shade = null;
    this.v = new THREE.Vector3();
  }
  vert(x, y, z, nx, ny, nz, u, v, layer, col, em = 0) {
    this.p.push(x, y, z);
    this.n.push(nx, ny, nz);
    this.uv.push(u, v);
    this.l.push(layer);
    this.c.push(col[0], col[1], col[2]);
    this.e.push(em);
    return this.p.length / 3 - 1;
  }
  // box: x,z centre, y bottom. o: {rot (euler), at:[matrix], tint, em, f/bk/l/r/t/sd/a sprite or #swatch, skip:'top bottom..', ao: darken towards ground}
  box(x, y, z, w, h, d, tex, o = {}) {
    let base = null;
    const map = {};
    const S = s => (s[0] === '#' ? swatchUV(s.slice(1)) : spriteUV(s));
    if (tex[0] === '#') {
      base = S(tex);
      tex = 'swatch';
    }
    for (const [k, fs] of [
      ['a', ['front', 'back', 'right', 'left', 'top', 'bottom']],
      ['sd', ['front', 'back', 'right', 'left']],
      ['f', ['front']],
      ['bk', ['back']],
      ['r', ['right']],
      ['l', ['left']],
      ['t', ['top']],
    ])
      if (o[k]) for (const f of fs) map[f] = S(o[k]);
    return this.raw([x, y + h / 2, z], [w, h, d], tex, f => map[f] || base, o);
  }
  raw(c, s, tex, uvOf, o = {}) {
    const E = new THREE.Matrix4();
    if (o.rot) E.makeRotationFromEuler(new THREE.Euler(...o.rot));
    E.setPosition(...c);
    if (o.at) E.premultiply(o.at);
    const N = new THREE.Matrix3().setFromMatrix4(E),
      t = o.tint || [1, 1, 1],
      v = this.v,
      n = new THREE.Vector3();
    for (const [nx, ny, nz, ra, rs, ua, name] of FC) {
      if (o.skip && o.skip.includes(name)) continue;
      n.set(nx, ny, nz).applyMatrix3(N).normalize();
      const na = nx ? 0 : ny ? 1 : 2,
        ns = nx + ny + nz,
        us = na === 1 ? -ns : 1,
        q = uvOf(name),
        first = this.p.length / 3,
        lay = LAYERS[q ? q.layer : tex];
      for (const [a, b] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        const l = [0, 0, 0];
        l[na] = (ns * s[na]) / 2;
        l[ra] = (rs * a * s[ra]) / 2;
        l[ua] = (us * b * s[ua]) / 2;
        v.set(...l).applyMatrix4(E);
        const U0 = q ? (a < 0 ? q.rect[0] : q.rect[2]) : (rs * (o.uvw === false ? l[ra] : c[ra] + l[ra])) / 2,
          V0 = q ? (b < 0 ? q.rect[1] : q.rect[3]) : (us * (o.uvw === false ? l[ua] : c[ua] + l[ua])) / 2;
        const k = (o.ao && v.y < o.ao ? 0.5 + (0.5 * Math.max(0, v.y)) / o.ao : 1) * (name === 'bottom' ? 0.6 : 1),
          g = o.swap ? [V0, U0] : [U0, V0];
        this.vert(v.x, v.y, v.z, n.x, n.y, n.z, g[0], g[1], lay, [t[0] * k, t[1] * k, t[2] * k], o.em || 0);
      }
      this.i.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
  }
  /** a cylinder that stands on (x, y, z). o: seg, taper, tint, em, rot and at as for box, flat: faceted, cap: false without a lid */
  cyl(x, y, z, r, h, tex, o = {}) {
    const E = new THREE.Matrix4();
    if (o.rot) E.makeRotationFromEuler(new THREE.Euler(...o.rot));
    E.setPosition(x, y, z);
    if (o.at) E.premultiply(o.at);
    const N = new THREE.Matrix3().setFromMatrix4(E),
      S = o.seg || 12,
      t = o.tint || [1, 1, 1],
      sw = tex[0] === '#' ? swatchUV(tex.slice(1)) : null,
      lay = LAYERS[sw ? 'swatch' : tex],
      k = o.taper ?? 1,
      v = this.v,
      n = new THREE.Vector3(),
      put = (px, py, pz, nx, ny, nz, U, W) => {
        v.set(px, py, pz).applyMatrix4(E);
        n.set(nx, ny, nz).applyMatrix3(N).normalize();
        return this.vert(v.x, v.y, v.z, n.x, n.y, n.z, sw ? sw.rect[0] : U, sw ? sw.rect[1] : W, lay, t, o.em || 0);
      },
      girth = Math.max(1, Math.round(Math.PI * r)); // whole tiles, so that the picture closes
    let a0 = -1;
    for (let i = 0; i <= S; i++) {
      const a = (i / S) * 6.28318,
        c = Math.sin(a),
        s = Math.cos(a),
        q = put(c * r, 0, s * r, c, 0, s, (i / S) * girth, y / 2);
      put(c * r * k, h, s * r * k, c, 0, s, (i / S) * girth, (y + h) / 2);
      if (a0 >= 0) this.i.push(a0, q, q + 1, a0, q + 1, a0 + 1);
      a0 = q;
    }
    if (o.cap === false) return;
    const m = put(0, h, 0, 0, 1, 0, 0, 0);
    let p = -1;
    for (let i = 0; i <= S; i++) {
      const a = (i / S) * 6.28318,
        c = Math.sin(a) * r * k,
        s = Math.cos(a) * r * k,
        q = put(c, h, s, 0, 1, 0, c / 2, -s / 2);
      if (p >= 0) this.i.push(m, p, q);
      p = q;
    }
  }
  design(type, x, y, z, yaw, ...args) {
    const M = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
    for (const q of design(type, ...args)) {
      const uvs = [].concat(q.uv || []);
      this.raw(q.p, q.s, q.tex, f => uvs.find(u => u.face === f || u.face === 'all' || (u.face === 'sides' && f !== 'top' && f !== 'bottom')), {
        rot: q.rot,
        at: M,
        em: q.emissive || 0,
        uvw: true,
        ao: 0.25,
      });
    }
  }
  // flat polygon (counter-clockwise from outside) with world planar uv
  poly(pts, tex, uvf, tint = [1, 1, 1]) {
    const a = new THREE.Vector3(...pts[0]),
      n = new THREE.Vector3(...pts[1])
        .sub(a)
        .cross(new THREE.Vector3(...pts[2]).sub(a))
        .normalize(),
      f = this.p.length / 3;
    for (const p of pts) {
      const u = uvf(p);
      this.vert(...p, n.x, n.y, n.z, u[0], u[1], LAYERS[tex], tint);
    }
    for (let i = 1; i + 1 < pts.length; i++) this.i.push(f, f + i, f + i + 1);
  }
  // leafy mass. sup: 1 = ellipsoid, >1 = rounder box. Every triangle gets its own flat uv patch, so leaves never stretch. Shading: dark below and inside, light on top.
  blob(x, y, z, rx, ry, rz, tint, seed, detail = 1, sup = 1, wob = 0.16, low = 0.5) {
    const P = blobGeo(detail),
      r = rng(seed),
      h = [r() * 9, r() * 9, r() * 9],
      e = 2 * sup,
      q = [];
    const at = (a, b, c) => {
      const k = sup > 1 ? Math.pow(Math.abs(a) ** e + Math.abs(b) ** e + Math.abs(c) ** e, -1 / e) : 1,
        w = k * (1 + wob * Math.sin(a * 5.1 + h[0]) * Math.sin(b * 4.3 + h[1]) + wob * 0.8 * Math.sin(c * 6.7 + h[2] + a * 3));
      return [x + a * rx * w, y + b * ry * w, z + c * rz * w, a, b, c];
    };
    for (let t = 0; t < P.length; t += 9) {
      const v = [at(P[t], P[t + 1], P[t + 2]), at(P[t + 3], P[t + 4], P[t + 5]), at(P[t + 6], P[t + 7], P[t + 8])],
        [A, Bb, Cc] = v,
        u = [Bb[0] - A[0], Bb[1] - A[1], Bb[2] - A[2]],
        l = Math.hypot(...u) || 1,
        w = [Cc[0] - A[0], Cc[1] - A[1], Cc[2] - A[2]],
        d = (w[0] * u[0] + w[1] * u[1] + w[2] * u[2]) / l,
        hh = Math.sqrt(Math.max(0, w[0] ** 2 + w[1] ** 2 + w[2] ** 2 - d * d)),
        ou = r(),
        ov = r(),
        f = this.p.length / 3,
        uv = [
          [0, 0],
          [l / 2, 0],
          [d / 2, hh / 2],
        ];
      v.forEach((s, i) => {
        const k = low + (1.08 - low) * Math.max(0, Math.min(1, s[4] * 0.55 + 0.55));
        this.vert(s[0], s[1], s[2], s[3], s[4], s[5], ou + uv[i][0], ov + uv[i][1], LAYERS.leaves, [tint[0] * k, tint[1] * k, tint[2] * k]);
      });
      this.i.push(f, f + 1, f + 2);
    }
  }
  // a leafy twig: one card standing roughly across `d` (which way is out), cut out of the 'spray' layer
  spray(c, d, size, tint, r, lean = 0.7) {
    const f = this.p.length / 3,
      n = new THREE.Vector3(d[0] + (r() - 0.5) * lean * 2, d[1] + (r() - 0.5) * lean * 2, d[2] + (r() - 0.5) * lean * 2).normalize(),
      a = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).cross(n).normalize(),
      b = n.clone().cross(a),
      cu = r() < 0.5 ? 0 : 0.5,
      cv = r() < 0.5 ? 0 : 0.5,
      s = size * 0.5 * (0.8 + r() * 0.45),
      k = (0.62 + 0.42 * Math.max(0, Math.min(1, d[1] * 0.6 + 0.5))) * (0.86 + r() * 0.26),
      l = Math.hypot(d[0], d[1] + 0.25, d[2]) || 1;
    for (const [x, y] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      const e = 0.10 * size * (x * y > 0 ? -1 : 1); // a little folded, so it never vanishes edge on
      this.vert(
        c[0] + (a.x * x + b.x * y) * s + n.x * e,
        c[1] + (a.y * x + b.y * y) * s + n.y * e,
        c[2] + (a.z * x + b.z * y) * s + n.z * e,
        d[0] / l,
        (d[1] + 0.25) / l,
        d[2] / l,
        cu + 0.25 + x * 0.246,
        cv + 0.25 + y * 0.246,
        LAYERS.spray,
        tint.map(q => q * k),
      );
    }
    this.i.push(f, f + 1, f + 2, f, f + 2, f + 3);
  }
  // twigs all over an ellipsoid
  sprays(x, y, z, rx, ry, rz, tint, r, n, size, low = -0.5) {
    for (let i = 0; i < n; i++) {
      const v = low + ((i + r()) / n) * (1 - low),
        a = i * 2.39996 + r() * 0.7,
        q = Math.sqrt(Math.max(0, 1 - v * v)),
        d = [Math.cos(a) * q, v, Math.sin(a) * q],
        k = 0.86 + r() * 0.16;
      this.spray([x + d[0] * rx * k, y + d[1] * ry * k, z + d[2] * rz * k], d, size, tint, r);
    }
  }
  // loose leaves poking out of a mass: small folded quads
  tips(x, y, z, rx, ry, rz, tint, r, n, size = 0.16, up = -0.35) {
    for (let i = 0; i < n; i++) {
      const v = up + r() * (1 - up),
        a = r() * 6.283,
        q = Math.sqrt(Math.max(0, 1 - v * v)),
        d = [Math.cos(a) * q, v, Math.sin(a) * q],
        s = size * (0.7 + r() * 0.7),
        b = r() * 6.283,
        U = [Math.cos(b) * s, (r() - 0.5) * s * 0.8, Math.sin(b) * s],
        N = [d[0] * s * 1.2, d[1] * s * 1.2 + s * 0.25, d[2] * s * 1.2],
        c = [x + d[0] * rx * 0.96, y + d[1] * ry * 0.96, z + d[2] * rz * 0.96],
        sh = 0.72 + 0.42 * Math.max(0, d[1]),
        f = this.p.length / 3,
        u0 = r(),
        v0 = r(),
        k = s * 0.5;
      for (const [p, e] of [
        [-0.55, 0],
        [0.55, 0],
        [0.5, 0.8],
        [-0.2, 1],
      ])
        this.vert(
          c[0] + U[0] * p + N[0] * e,
          c[1] + U[1] * p + N[1] * e,
          c[2] + U[2] * p + N[2] * e,
          d[0],
          d[1] + 0.3,
          d[2],
          u0 + p * k,
          v0 + e * k,
          LAYERS.leaves,
          [tint[0] * sh, tint[1] * sh, tint[2] * sh],
        );
      this.i.push(f, f + 1, f + 2, f, f + 2, f + 3);
    }
  }
  // one stretch of trimmed hedge: a rounded profile swept along its length. The wobble depends on world position only, so neighbours join without a seam
  hedge(x, z, L, D, h, alongX, tint, ends) {
    const n = Math.max(2, Math.round(L / 0.42)),
      pr = [
        [-0.5, 0],
        [-0.55, 0.3],
        [-0.53, 0.68],
        [-0.4, 0.93],
        [-0.12, 1.03],
        [0.16, 1.02],
        [0.42, 0.92],
        [0.54, 0.66],
        [0.55, 0.3],
        [0.5, 0],
      ],
      N = pr.length,
      L0 = this.p.length / 3,
      wb = (a, b, c) => Math.sin(a * 3.1 + c * 2.3) * 0.5 + Math.sin(a * 6.7 + b * 5.1 + 1.3) * 0.3 + Math.sin(b * 9.3 + c * 7.7 + a * 1.9) * 0.3,
      arc = [0];
    for (let j = 1; j < N; j++) arc.push(arc[j - 1] + Math.hypot((pr[j][0] - pr[j - 1][0]) * D, (pr[j][1] - pr[j - 1][1]) * h));
    const pt = (t, j, sh = 1) => {
      const w = alongX ? x + t : z + t,
        k = wb(w, j, alongX ? z : x) * 0.055,
        d = pr[j][0] * D * sh * (1 + (pr[j][1] < 0.05 ? 0 : k)),
        y = pr[j][1] * h * (sh === 1 ? 1 : sh * 1.02) * (1 + k * 0.8);
      return alongX ? [x + t, y, z + d] : [x + d, y, z + t];
    };
    for (let i = 0; i <= n; i++)
      for (let j = 0; j < N; j++) {
        const t = -L / 2 + (i * L) / n,
          p = pt(t, j),
          nx = pr[j][0] * 1.7,
          ny = Math.max(-0.1, pr[j][1] - 0.45) * 1.6,
          l = Math.hypot(nx, ny) || 1,
          k = 0.46 + 0.62 * Math.min(1, pr[j][1]) ** 1.3;
        this.vert(
          ...p,
          alongX ? 0 : nx / l,
          ny / l,
          alongX ? nx / l : 0,
          ((alongX ? x : z) + t) / 2,
          arc[j] / 2,
          LAYERS.leaves,
          tint.map(q => q * k),
        );
      }
    for (let i = 0; i < n; i++)
      for (let j = 0; j < N - 1; j++) {
        const a = L0 + i * N + j,
          b = a + 1,
          c = a + N,
          d = c + 1;
        alongX ? this.i.push(a, b, c, b, d, c) : this.i.push(a, c, b, b, c, d);
      }
    for (const e of [-1, 1]) {
      const f = this.p.length / 3,
        o = e * (L / 2),
        nn = alongX ? [e, 0.15, 0] : [0, 0.15, e];
      for (let j = 0; j < N; j++) {
        const p = pt(o, j),
          k = 0.42 + 0.5 * pr[j][1];
        this.vert(
          ...p,
          ...nn,
          (pr[j][0] * D) / 2,
          p[1] / 2,
          LAYERS.leaves,
          tint.map(q => q * k),
        );
      }
      const c = this.p.length / 3,
        bulge = ends & (e < 0 ? 1 : 2) ? 0.16 : 0.02;
      this.vert(
        alongX ? x + o + e * bulge : x,
        h * 0.5,
        alongX ? z : z + o + e * bulge,
        ...nn,
        0,
        h / 4,
        LAYERS.leaves,
        tint.map(q => q * 0.78),
      );
      for (let j = 0; j < N - 1; j++) this.i.push(c, f + j, f + j + 1);
    }
  }
  mark() {
    return [this.p.length / 3, this.i.length];
  }
  build() {
    const g = new THREE.BufferGeometry(),
      A = (n, a, s) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), s));
    A('position', this.p, 3);
    A('normal', this.n, 3);
    A('uv', this.uv, 2);
    A('layer', this.l, 1);
    A('color', this.c, 3);
    A('em', this.e, 1);
    g.setIndex(
      this.p.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : new THREE.BufferAttribute(new Uint16Array(this.i), 1),
    );
    g.computeBoundingSphere();
    return g;
  }
}
const bg = {};
function blobGeo(d) {
  if (bg[d]) return bg[d];
  const g = new THREE.IcosahedronGeometry(1, d),
    n = g.index ? g.toNonIndexed() : g;
  return (bg[d] = Array.from(n.attributes.position.array));
}
const TINT = { green: [0.95, 1.0, 0.9], lime: [1.16, 1.1, 0.8], gold: [1.75, 1.12, 0.6], rust: [1.8, 0.78, 0.5], deep: [0.8, 0.92, 0.88] };
// ───────── ground and street
const PATHS = [
  [3.4, 6.65, 8.6, 16],
  [-1.1, 6.65, 0.85, 14],
  [-2.95, -12.6, 2.6, -6.65],
  [12.3, 1.2, 16.6, 7.6],
  [9.15, -4.6, 11, -3.4],
  [9.0, -15, 14, -13.2],
  [-9, 6.65, 3.3, 7.5],
  [-10, -6, -9.15, 6.4],
  [5.4, -7.5, 9, -6.65],
];
function ground(g) {
  const r = rng(5),
    sh = {},
    S = (x, z) => (sh[x + ',' + z] ??= 0.84 + r() * 0.26),
    holes = [
      [-9, -6.5, 9, 6.5],
      [-8.5, -8, -3, -6.5],
      [-0.25, -8, 5.25, -6.5],
    ];
  const cuts = (a, b, st, ex) =>
      [...new Set([...Array.from({ length: Math.round((b - a) / st) + 1 }, (_, i) => a + i * st), ...ex])].sort((p, q) => p - q),
    X = cuts(-28, 28, 4, [-9, 9, -8.5, -3, -0.25, 5.25]),
    Z = cuts(-26, 14, 4, [-6.5, 6.5, -8]);
  const quad = (x0, z0, x1, z1, y, tex, tint, q) => {
    const f = g.p.length / 3,
      rc = q && spriteUV(q).rect;
    [
      [x0, z1, 0, 0],
      [x1, z1, 1, 0],
      [x1, z0, 1, 1],
      [x0, z0, 0, 1],
    ].forEach(([x, z, a, b]) => {
      const k = tint ? 1 : S(x, z);
      g.vert(x, y, z, 0, 1, 0, rc ? rc[a * 2] : x / 2, rc ? rc[1 + b * 2] : -z / 2, LAYERS[q ? 'sheet_yard' : tex], tint || [k * 1.02, k, k * 0.92]);
    });
    g.i.push(f, f + 1, f + 2, f, f + 2, f + 3);
  };
  for (let i = 0; i + 1 < X.length; i++)
    for (let j = 0; j + 1 < Z.length; j++) {
      const mx = (X[i] + X[i + 1]) / 2,
        mz = (Z[j] + Z[j + 1]) / 2;
      if (holes.some(h => mx > h[0] && mx < h[2] && mz > h[1] && mz < h[3])) continue;
      quad(X[i], Z[j], X[i + 1], Z[j + 1], 0, 'grass');
    }
  const T = [1, 1, 1],
    P = [1.05, 1.02, 0.98];
  quad(-28, 14, 28, 16, 0.012, 'paving', P);
  quad(-75, 16, 75, 24.5, 0, 'asphalt', T);
  quad(-75, 24.5, 75, 26.6, 0.012, 'paving', T);
  // kerbs in 2 m stones with dropped kerb at the drive, gutter band, drains, road markings
  for (let x = -27; x < 28; x += 2) {
    const low = x > 2.5 && x < 9.5;
    g.box(x, 0, 16.06, 1.97, low ? 0.025 : 0.085, 0.17, 'concrete', { skip: 'bottom', tint: x % 4 ? [1.06, 1.04, 1] : [0.94, 0.93, 0.92] });
  }
  g.box(0, 0, 24.5, 150, 0.085, 0.17, 'concrete', { skip: 'bottom' });
  quad(-28, 16.14, 28, 16.44, 0.006, 'concrete_floor', [0.62, 0.62, 0.66]);
  for (const x of [-10.5, 11.5]) quad(x, 16.16, x + 0.62, 16.5, 0.014, 'asphalt', T, 'drain');
  for (const [x, z] of [
    [4.5, 19.2],
    [-14, 22],
  ])
    quad(x, z, x + 0.62, z + 0.62, 0.012, 'asphalt', T, 'manhole');
  for (let x = -70; x < 74; x += 4) quad(x, 20.35, x + 2, 20.48, 0.01, 'plastic', [0.85, 0.82, 0.68]);
  quad(6.5, 17, 9.8, 18.6, 0.004, 'asphalt', [0.72, 0.72, 0.76]);
  quad(3.4, 6.65, 8.6, 14, 0.014, 'concrete_floor', [1.08, 1.02, 0.95]);
  quad(3.4, 14, 8.6, 16, 0.016, 'concrete_floor', T);
  quad(-1.1, 6.65, 0.85, 14, 0.015, 'paving', T);
  quad(-1.75, 6.65, 1.55, 8.55, 0.019, 'paving', [1.06, 1.04, 1]);
  quad(-2.95, -12.6, -0.25, -6.65, 0.014, 'paving', [1.02, 1, 0.95]);
  quad(-0.25, -12.6, 2.6, -8, 0.014, 'paving', [1.02, 1, 0.95]);
  quad(12.3, 1.2, 16.6, 7.6, 0.012, 'dirt', [1.3, 1.2, 1.1]);
  quad(9.15, -4.6, 11, -3.4, 0.013, 'paving', T);
  quad(9.0, -15, 14, -13.2, 0.012, 'dirt', T);
  for (const [x, z] of [
    [5.9, -8.35],
    [6.4, -9.4],
    [7.6, -10.4],
    [9.2, -12],
    [10.6, -13],
  ])
    g.box(x, 0, z, 0.8, 0.035, 0.6, 'paving', { rot: [0, x, 0] });
  for (const [x0, z0, x1, z1] of [
    [-9, 6.65, -2.7, 7.5],
    [2.6, 6.65, 3.3, 7.5],
    [-10, -6, -9.15, 6.4],
    [5.4, -7.5, 9, -6.65],
  ]) {
    quad(x0, z0, x1, z1, 0.02, 'dirt', T);
    const L = x1 - x0 > z1 - z0;
    for (let k = 0, n = Math.round((L ? x1 - x0 : z1 - z0) / 0.5); k < n; k++) {
      const t = (k + 0.5) / n;
      g.box(L ? x0 + (x1 - x0) * t : x0, 0, L ? (z0 > 0 ? z1 : z0) : z0 + (z1 - z0) * t, L ? 0.44 : 0.12, 0.09, L ? 0.12 : 0.44, 'stone', {
        skip: 'bottom',
        rot: [0, ((k % 3) - 1) * 0.06, 0],
      });
    }
  }
  g.box(-0.12, 0.02, 7.02, 1.1, 0.025, 0.6, 'fabric_mustard', { tint: [0.62, 0.5, 0.4] });
  // street lamps (lit), street sign, telegraph wire on this side
  for (const x of [-16, 13]) {
    g.box(x, 0, 15.6, 0.34, 0.12, 0.34, 'metal_dark');
    g.box(x, 0.12, 15.6, 0.2, 0.7, 0.2, 'metal_dark');
    g.box(x, 0.8, 15.6, 0.12, 3.7, 0.12, 'metal_dark');
    g.box(x, 4.42, 15.95, 0.07, 0.07, 0.8, 'metal_dark');
    g.box(x, 4.34, 16.4, 0.3, 0.16, 0.5, 'metal_dark');
    g.box(x, 4.3, 16.4, 0.24, 0.05, 0.42, '#glowwarm', { em: 5 });
    g.box(x, 2.6, 15.6, 0.17, 0.06, 0.17, 'metal_dark');
  }
  for (const x of [-10.2, -9.0]) g.box(x, 0, 14.6, 0.06, 0.75, 0.06, 'metal_dark');
  g.box(-9.6, 0.48, 14.6, 1.5, 0.31, 0.04, '#forest', { f: 'street', bk: 'street' });
  // trodden earth rings under trees
  for (const f of FOLIAGE)
    if (f.kind === 'tree') {
      const n = 8,
        c = g.p.length / 3;
      g.vert(f.x, 0.012, f.z, 0, 1, 0, 0, 0, LAYERS.dirt, [0.8, 0.78, 0.72]);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283,
          R = 0.85 + Math.sin(i * 2.7) * 0.14;
        g.vert(
          f.x + Math.cos(a) * R,
          0.01,
          f.z + Math.sin(a) * R,
          0,
          1,
          0,
          (Math.cos(a) * R) / 2,
          (Math.sin(a) * R) / 2,
          LAYERS.dirt,
          [0.95, 0.95, 0.85],
        );
      }
      for (let i = 0; i < n; i++) g.i.push(c, c + 1 + ((i + 1) % n), c + 1 + i);
    }
}
// ───────── leaves, grouped so that a group can be hidden or tipped over
function foliage(f) {
  const groups = [];
  const grp = (d, m0) =>
    groups.push({
      kind: d.kind,
      x: d.x,
      z: d.z,
      y: d.kind === 'tree' ? d.h : 0.5,
      R: d.kind === 'tree' ? d.R : 0.6,
      prop: d.prop,
      v0: m0[0],
      v1: f.p.length / 3,
      t: -1,
      gone: false,
    });
  for (const d of FOLIAGE) {
    const m0 = f.mark(),
      r = rng((d.s || 1) * 31 + Math.round(d.x * 7 + d.z * 3));
    if (d.kind === 'hedge') {
      const alongX = d.w >= d.d,
        L = alongX ? d.w : d.d,
        D = alongX ? d.d : d.w,
        t = [0.94, 1.0, 0.86];
      f.hedge(d.x, d.z, L, D, d.h, alongX, t, d.end);
      const n = Math.round(30 * L);
      for (let i = 0; i < n; i++) {
        const o = ((i + r()) / n - 0.5) * L,
          a = -0.35 + r() * (Math.PI + 0.7), // round the section, from one foot over the top to the other
          sx = Math.cos(a),
          sy = Math.max(-0.2, Math.sin(a)),
          k = Math.min(1 / Math.max(Math.abs(sx), 0.001), 1 / Math.max(Math.abs(sy), 0.001), 1.22),
          q = sx * k * D * 0.5,
          y = Math.max(0.12, d.h * (0.5 + sy * k * 0.5));
        f.spray([d.x + (alongX ? o : q), y, d.z + (alongX ? q : o)], alongX ? [0, sy, sx] : [sx, sy, 0], 0.30, r() < 0.12 ? TINT.lime : TINT.green, r, 0.55);
      }
    } else if (d.kind === 'tree') {
      const t = TINT[d.tint],
        { x, z, h, R } = d,
        b = (X, Y, Z, k, v, det) => {
          const c = t.map(q => q * v);
          f.blob(X, Y, Z, k * 0.74, k * 0.62, k * 0.74, c.map(q => q * 0.5), r() * 1e5, det, 1, 0.17, 0.4);
          f.sprays(X, Y, Z, k, k * 0.86, k, c, r, det ? 26 : 14, R * 0.36, -0.75);
        };
      for (const [a, l, y0] of [
        [0.5, 0.62, 0.58],
        [2.5, 0.66, 0.62],
        [4.5, 0.6, 0.66],
        [3.5, 0.4, 0.74],
      ]) {
        const x1 = Math.cos(a) * R * l,
          z1 = Math.sin(a) * R * l,
          y1 = h * 0.98,
          dy = y1 - h * y0,
          H = Math.hypot(x1, z1),
          len = Math.hypot(H, dy);
        f.box(x + x1 / 2, h * y0 + dy / 2 - len / 2, z + z1 / 2, 0.17, len, 0.17, 'bark', {
          rot: [Math.atan2(z1, dy), 0, -Math.atan2(x1, Math.hypot(dy, z1))],
        });
      }
      f.box(x, h * 0.78, z, 0.26, h * 0.3, 0.26, 'bark', { rot: [0, 0.6, 0] });
      b(x, h + R * 0.42, z, R * 0.62, 1.0, 1);
      const n = 6;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + d.s,
          q = R * (0.56 + r() * 0.1);
        b(x + Math.cos(a) * q, h + R * (0.02 + (i & 1) * 0.16 + r() * 0.08), z + Math.sin(a) * q, R * (0.4 + r() * 0.08), 0.88 + r() * 0.16, 1);
      }
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * 6.283 + 0.6 + d.s,
          q = R * 0.4;
        b(x + Math.cos(a) * q, h + R * (0.72 + r() * 0.16), z + Math.sin(a) * q, R * (0.33 + r() * 0.07), 1.04 + r() * 0.12, 1);
      }
      b(x + 0.1, h + R * 1.08, z, R * 0.3, 1.16, 0);
    } else if (d.kind === 'creeper') {
      for (let i = 0; i < 90; i++) {
        const y = 0.15 + r() ** 1.3 * 4.1,
          z = 2.95 + (r() - 0.5) * (0.95 - y * 0.12);
        f.spray([-10.02 + r() * 0.05, y, z], [-1, 0.2, 0], 0.30 + r() * 0.12, r() < 0.2 ? TINT.rust : TINT.green, r, 0.3);
      }
    } else {
      const k = d.k,
        t = TINT[d.tint];
      const near = Math.abs(d.x) < 11 && Math.abs(d.z) < 9;
      f.blob(d.x, k * 0.62, d.z, k * 0.86, k * 0.7, k * 0.8, t.map(q => q * 0.6), d.s, near ? 1 : 0, 1, 0.1, 0.45);
      f.sprays(d.x, k * 0.68, d.z, k * 1.08, k * 0.9, k, t, r, near ? 26 : 14, k * 0.78, -0.35);
      if (d.flowers)
        for (let j = 0; j < (near ? 9 : 3); j++) {
          const a = r() * 6.283,
            u = 0.25 + r() * 0.6,
            q = Math.sqrt(1 - u * u);
          f.box(
            d.x + Math.cos(a) * q * k * 1.08,
            k * 0.72 + u * k * 0.88 - 0.02,
            d.z + Math.sin(a) * q * k,
            0.045,
            0.03,
            0.045,
            ['#rose', '#lemon', '#snow', '#lilac', '#orange'][d.s % 5],
            { rot: [0.4, a, 0.3], skip: 'bottom' },
          );
        }
    }
    grp(d, m0);
  }
  return groups;
}
// ───────── neighbours and horizon
function farAway(g, f) {
  const r = rng(31),
    quad = (x0, z0, x1, z1) => {
      const q = g.p.length / 3;
      for (const [x, z] of [
        [x0, z1],
        [x1, z1],
        [x1, z0],
        [x0, z0],
      ])
        g.vert(x, -0.02, z, 0, 1, 0, x / 2, z / 2, LAYERS.grass, [0.85, 0.85, 0.75]);
      g.i.push(q, q + 1, q + 2, q, q + 2, q + 3);
    };
  quad(-75, 26.6, 75, 75);
  quad(-75, -75, 75, -26);
  quad(-75, -26, -28, 16);
  quad(28, -26, 75, 16);
  // tall border hedges: the edge of the map
  const bh = (x, z, w, d) => {
    g.box(x, 0, z, w, 2.7, d, 'leaves', { tint: [0.72, 0.8, 0.74], ao: 1.6, skip: 'bottom' });
    const L = Math.max(w, d),
      n = Math.round(L / 1.6);
    for (let i = 0; i < n; i++) {
      const o = -L / 2 + ((i + 0.5) * L) / n;
      f.sprays(x + (w > d ? o : 0), 2.6, z + (w > d ? 0 : o), w > d ? 0.95 : 0.6, 0.35, w > d ? 0.6 : 0.95, r() < 0.3 ? TINT.green : TINT.deep, r, 9, 0.75, -0.2);
      for (let q = 0; q < 9; q++) {
        const u = o + (r() - 0.5) * 1.8,
          sd = w > d ? -Math.sign(z) : -Math.sign(x),
          y = 0.2 + r() * 2.4;
        f.spray(w > d ? [x + u, y, z + sd * 0.56] : [x + sd * 0.56, y, z + u], w > d ? [0, 0.25, sd] : [sd, 0.25, 0], 0.62, TINT.deep, r, 0.5);
      }
    }
  };
  bh(-24.5, -5, 1.1, 38);
  bh(24.5, -5, 1.1, 38);
  bh(0, -23.6, 50, 1.1);
  const house = (x, z, w, d, h, yaw, wallT, roofT, seed) => {
    const q = rng(seed),
      M = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, z),
      o = { at: M, uvw: false },
      B = (px, py, pz, sx, sy, sz, tex, uv, x2 = {}) => g.raw([px, py, pz], [sx, sy, sz], tex, uv || (() => null), { ...o, ...x2 }),
      sw = c => () => swatchUV(c);
    B(0, h / 2, 0, w, h, d, wallT);
    B(0, 0.25, 0, w + 0.12, 0.5, d + 0.12, 'stone');
    B(0, h - 0.06, 0, w + 0.2, 0.16, d + 0.2, 'wood_white');
    const s = 0.62,
      L = (w / 2 + 0.55) / Math.cos(s);
    for (const m of [-1, 1])
      B(m * (w / 4 + 0.2), h + (w / 4) * Math.tan(s) - 0.05, 0, L, 0.18, d + 0.9, 'roof_tiles', null, { rot: [0, 0, -m * s], tint: roofT });
    for (const e of [1, -1]) {
      const P = [
        [-w / 2, h, (e * d) / 2],
        [w / 2, h, (e * d) / 2],
        [0, h + (w / 2) * Math.tan(s), (e * d) / 2],
      ].map(p => new THREE.Vector3(...p).applyMatrix4(M).toArray());
      g.poly(e > 0 ? P : P.reverse(), wallT, p => [(p[0] + p[2]) / 2, p[1] / 2]);
      for (const m of [-1, 1])
        B(m * (w / 4 + 0.22), h + (w / 4) * Math.tan(s) - 0.2, e * (d / 2 + 0.42), L, 0.26, 0.07, 'wood_white', null, { rot: [0, 0, -m * s] });
    }
    B(w * 0.25, h + w * 0.42, -d * 0.2, 0.7, 1.9, 0.7, 'brick');
    B(w * 0.25, h + w * 0.42 + 1.0, -d * 0.2, 0.84, 0.14, 0.84, 'stone');
    const n = Math.max(2, Math.floor(w / 2.6)),
      door = Math.floor(n / 2),
      win = (px, py, pz, ax, e) => {
        const lit = q(),
          n2 = lit < 0.36 ? 'win_lit' : lit < 0.6 ? 'win_lit2' : 'win_dark',
          a = ax ? [0.1, 1.5, 1.2] : [1.2, 1.5, 0.1];
        B(px, py, pz, ...a, 'wood_white', () => spriteUV(n2), { em: n2 === 'win_dark' ? 0.12 : 0.85 });
        B(px + (ax ? e * 0.05 : 0), py - 0.8, pz + (ax ? 0 : e * 0.05), ax ? 0.2 : 1.36, 0.08, ax ? 1.36 : 0.2, 'wood_white');
      };
    for (const e of [1, -1])
      for (let fl = 0; fl < 2; fl++)
        for (let i = 0; i < n; i++) if (fl || i !== door) win(-w / 2 + ((i + 0.5) * w) / n, 1.65 + fl * 2.75, e * (d / 2 + 0.02), 0, e);
    for (const e of [1, -1]) for (let fl = 0; fl < 2; fl++) win(e * (w / 2 + 0.02), 1.65 + fl * 2.75, 0.6, 1, e);
    const dx = -w / 2 + ((door + 0.5) * w) / n;
    for (const e of [1, -1]) {
      B(dx, 1.08, e * (d / 2 + 0.04), 1.02, 2.12, 0.08, 'wood_dark', () => spriteUV(e > 0 ? 'door_front' : 'door_white'));
      B(dx, 2.35, e * (d / 2 + 0.4), 1.7, 0.1, 0.85, 'roof_flat');
      B(dx, 0.08, e * (d / 2 + 0.45), 1.5, 0.16, 0.9, 'concrete');
      B(dx + 0.75, 1.85, e * (d / 2 + 0.07), 0.14, 0.2, 0.12, 'swatch', sw('glowwarm'), { em: 2.5 });
    }
    for (let i = 0; i < 4; i++) {
      const p = new THREE.Vector3(-w / 2 + 0.8 + (i * (w - 1.6)) / 3, 0.35, d / 2 + 0.7).applyMatrix4(M);
      if (Math.abs(-w / 2 + 0.8 + (i * (w - 1.6)) / 3 - dx) > 1)
        f.blob(p.x, p.y, p.z, 0.55, 0.45, 0.5, i & 1 ? TINT.lime : TINT.deep, seed * 9 + i, 0, 1, 0.1, 0.5);
    }
  };
  house(-25, 36, 9, 8, 5.6, Math.PI, 'siding', [1, 1, 1.05], 1);
  house(-7, 37.5, 10, 8, 5.6, Math.PI, 'brick', [1.5, 0.95, 0.8], 2);
  house(12, 36, 9, 8, 5.6, Math.PI, 'plaster', [0.9, 0.95, 1.1], 3);
  house(31, 37.5, 10, 8, 5.6, Math.PI, 'siding', [1.4, 0.9, 0.8], 4);
  house(-39, 2, 10, 9, 5.6, Math.PI / 2, 'brick', [1, 1, 1.05], 5);
  house(39, -2, 10, 9, 5.6, -Math.PI / 2, 'plaster', [1.5, 0.95, 0.8], 6);
  house(-14, -40, 10, 8, 5.6, 0, 'plaster', [1, 1, 1.05], 7);
  house(12, -41, 9, 8, 5.6, 0, 'siding', [1.4, 0.9, 0.8], 8);
  // low walls, gates and parked cars across the road
  for (const [x0, x1] of [
    [-34, -26.5],
    [-23.5, -9],
    [-5, 10],
    [14, 29],
  ]) {
    g.box((x0 + x1) / 2, 0, 27.6, x1 - x0, 0.8, 0.3, 'brick', { ao: 0.4 });
    g.box((x0 + x1) / 2, 0.8, 27.6, x1 - x0 + 0.1, 0.08, 0.42, 'stone');
  }
  g.design('car', 7.5, 0, 23.3, Math.PI / 2, '#sea');
  g.design('car', -17, 0, 23.3, -Math.PI / 2, '#brickred');
  for (const [x, c] of [
    [11.2, '#iron'],
    [-24.6, '#forest'],
    [-8.0, '#brickred'],
  ])
    g.design('bin', x, 0.012, 26.2, Math.PI, c);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * 6.283 + r() * 0.2,
      R = 37 + r() * 13,
      x = Math.cos(a) * R,
      z = Math.sin(a) * R,
      k = 1.9 + r() * 1.2;
    if (z > 13 && z < 30) continue;
    g.box(x, 0, z, 0.45, 3.4, 0.45, 'bark');
    const t = TINT[['green', 'deep', 'gold', 'lime', 'rust'][Math.floor(r() * 5)]];
    const rr = rng(500 + i);
    f.blob(x, 3.6 + k * 0.6, z, k * 0.8, k * 0.66, k * 0.8, t.map(q => q * 0.55), 500 + i, 1, 1, 0.18, 0.42);
    f.sprays(x, 3.6 + k * 0.6, z, k, k * 0.85, k, t, rr, 40, k * 0.62, -0.7);
    f.sprays(x + k * 0.75, 3.3 + k * 0.3, z + 0.4, k * 0.62, k * 0.55, k * 0.62, t, rr, 16, k * 0.5, -0.7);
    f.sprays(x - k * 0.6, 3.4 + k * 0.4, z - 0.6, k * 0.6, k * 0.55, k * 0.6, t, rr, 16, k * 0.5, -0.7);
  }
  for (const x of [-42, -14, 14, 42]) {
    g.box(x, 0, 27.1, 0.22, 8, 0.22, 'bark');
    g.box(x, 7.3, 27.1, 0.1, 0.12, 2, 'wood_dark');
    for (const o of [-0.8, 0.8]) g.box(x, 7.42, 27.1 + o, 0.08, 0.14, 0.08, '#ice');
    g.box(x + 0.2, 6.3, 27.1, 0.35, 0.6, 0.35, 'metal');
  }
  for (let k = -2; k < 2; k++)
    for (const o of [-0.8, 0.8])
      for (let i = 0; i < 6; i++) {
        const t0 = i / 6,
          t1 = (i + 1) / 6,
          y = t => 7.5 - 4 * t * (1 - t) * 0.9,
          y0 = y(t0),
          y1 = y(t1),
          x0 = 14 + k * 28 + t0 * 28;
        g.raw([x0 + 14 / 6, (y0 + y1) / 2, 27.1 + o], [28 / 6, 0.028, 0.028], 'swatch', () => swatchUV('shadow'), {
          rot: [0, 0, Math.atan2(y1 - y0, 28 / 6)],
        });
      }
}
// ───────── grass: one small patch of tufts that wraps around the camera; a coarse mask says where grass grows (and craters clear it)
const GM = 128,
  GX = 26; // mask covers -26..26
function grass(layout) {
  const base = [],
    idx = [],
    col = [],
    r0 = rng(8);
  for (let k = 0; k < 11; k++) {
    const a = k * 2.4,
      lx = Math.cos(a) * 0.075 * Math.sqrt(k),
      lz = Math.sin(a) * 0.075 * Math.sqrt(k),
      h = 0.6 + r0() * 0.4,
      w = 0.0055,
      c = Math.cos(a * 1.7),
      s = Math.sin(a * 1.7),
      i = base.length / 3;
    base.push(lx - c * w, 0, lz - s * w, lx + c * w, 0, lz + s * w, lx + s * 0.035 + Math.cos(a) * 0.03, h, lz - c * 0.035 + Math.sin(a) * 0.03);
    col.push(0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 1.1, 1.08, 1.0);
    idx.push(i, i + 1, i + 2);
  }
  {
    const i = base.length / 3,
      h = 1.12,
      q = 0.02;
    for (const [x, y, z] of [
      [-q, h, 0],
      [q, h, 0],
      [0, h + 0.18, q],
      [0, h + 0.18, -q],
    ]) {
      base.push(x, y, z);
      col.push(9, 9, 9);
    }
    idx.push(i, i + 1, i + 2, i, i + 1, i + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(base, 3));
  g.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(
      new Float32Array(base.length).map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((base.length / 3) * 2), 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  const mask = new Uint8Array(GM * GM),
    bad = [
      ...PATHS,
      [-9.4, -8.4, 9.4, 6.65],
      ...layout.props
        .filter(p => /shed|playhouse|stonewall|pillar|trunk|hedge|veg|woodpile|bench|gtable|crate/.test(p.type) && Math.abs(p.pos[1]) < 0.1)
        .map(p => {
          const e = {
            shed: [2.2, 2],
            playhouse: [1.4, 1.4],
            stonewall: [0.35, 2.5],
            hedge: [0.5, 0.5],
            veg: [2.1, 0.6],
            woodpile: [0.5, 1.6],
            trunk: [0.45, 0.45],
          }[p.type] || [0.45, 0.45];
          return [p.pos[0] - e[0], p.pos[2] - e[1], p.pos[0] + e[0], p.pos[2] + e[1]];
        }),
    ],
    r = rng(77);
  for (let j = 0; j < GM; j++)
    for (let i = 0; i < GM; i++) {
      const x = ((i + 0.5) / GM) * GX * 2 - GX,
        z = ((j + 0.5) / GM) * GX * 2 - GX;
      let d = 9;
      for (const b of bad) {
        const dx = Math.max(b[0] - x, 0, x - b[2]),
          dz = Math.max(b[1] - z, 0, z - b[3]);
        d = Math.min(d, Math.hypot(dx, dz));
      }
      if (z > 13.75) d = 0;
      if (d < 0.12) continue;
      const edge = Math.max(0, 1 - Math.min(Math.abs(x + 22), Math.abs(x - 22), Math.abs(z + 21)) / 1.2),
        patch = 0.5 + 0.5 * Math.sin(x * 0.83 + Math.sin(z * 0.6) * 1.6) * Math.sin(z * 0.71 + 1.3);
      mask[j * GM + i] = Math.min(255, 255 * Math.min(1, d * 0.9) * (0.34 + patch * 0.42 + r() * 0.16 + edge * 0.5));
    }
  const mask0 = mask.slice(),
    tx = new THREE.DataTexture(mask, GM, GM, THREE.RedFormat);
  tx.magFilter = tx.minFilter = THREE.LinearFilter;
  tx.needsUpdate = true;
  const MAX = 4200,
    inst = new Float32Array(MAX * 4),
    W = 14;
  for (let i = 0; i < MAX; i++) {
    inst[i * 4] = r() * W;
    inst[i * 4 + 1] = r() * W;
    inst[i * 4 + 2] = r() * 6.283;
    inst[i * 4 + 3] = r();
  }
  g.setAttribute('gi', new THREE.InstancedBufferAttribute(inst, 4));
  const ig = new THREE.InstancedBufferGeometry();
  ig.index = g.index;
  for (const k in g.attributes) ig.setAttribute(k, g.attributes[k]);
  const m = litMaterial({
    side: THREE.DoubleSide,
    gloss: 0,
    noSpec: true,
    uniforms: { gMask: { value: tx } },
    vertHead: `attribute vec4 gi; attribute vec3 color; uniform sampler2D gMask; varying vec3 vT;`,
    fragHead: 'varying vec3 vT;',
    fragAlbedo: 'alb.rgb*=vT; n=normalize(vec3(0.,1.,0.)+n*.25); emis+=.35*pow(max(dot(normalize(vW-cameraPosition),uSunDir),0.),4.);',
    vertBody: `{ const float W=${W.toFixed(1)}; vec2 c=cameraPosition.xz; vec2 g=mod(gi.xy-c+W*.5,W)-W*.5+c; float d=length(g-c); float k=textureLod(gMask,g/${(GX * 2).toFixed(1)}+.5,0.).r; k*=1.-smoothstep(W*.36,W*.49,d); if(cameraPosition.y>9.) k=0.;
      float hh=(.055+.085*k)*(.5+.9*gi.w)*step(.12,k); float cs=cos(gi.z), sn=sin(gi.z); vec3 p=transformed; p.xz=mat2(cs,-sn,sn,cs)*p.xz*(.8+.7*gi.w); float bend=sin(uTime*1.6+g.x*.55+g.y*.4)+.5*sin(uTime*3.+g.x*1.3); p.xz+=vec2(.7,.35)*bend*.09*p.y*(.4+hh); bool fl=color.r>5.; float isF=step(.9,fract(gi.w*7.31)); p.y*=hh; if(fl&&isF<.5) p=vec3(0.); transformed=vec3(g.x+p.x,p.y+.004,g.y+p.z); if(hh<=0.) transformed=vec3(g.x,-1.,g.y);
      float t=fract(gi.w*3.7); vec3 gc=mix(vec3(.085,.135,.036),vec3(.155,.205,.062),t); gc=mix(gc,vec3(.23,.205,.095),step(.88,fract(gi.w*5.3))*.7); vT=fl?(t<.34?vec3(.86,.80,.62):t<.67?vec3(.78,.55,.12):vec3(.62,.36,.52)):gc*color; }`,
  });
  const me = new THREE.Mesh(ig, m);
  me.frustumCulled = false;
  const lim = () => {
    ig.instanceCount = { low: 900, med: 2400, high: MAX }[G.q?.tier] || 900;
  };
  lim();
  G.on('quality', lim);
  me.addEventListener('dispose', () => (G.off('quality', lim), tx.dispose()));
  me.userData = {
    clear(x, z, R) {
      let ch = 0;
      const a = Math.floor(((x - R + GX) / (GX * 2)) * GM),
        b = Math.ceil(((x + R + GX) / (GX * 2)) * GM),
        c = Math.floor(((z - R + GX) / (GX * 2)) * GM),
        d = Math.ceil(((z + R + GX) / (GX * 2)) * GM);
      for (let j = Math.max(0, c); j < Math.min(GM, d); j++)
        for (let i = Math.max(0, a); i < Math.min(GM, b); i++) {
          const X = ((i + 0.5) / GM) * GX * 2 - GX - x,
            Z = ((j + 0.5) / GM) * GX * 2 - GX - z,
            q = Math.hypot(X, Z) / R;
          if (q < 1 && mask[j * GM + i]) {
            mask[j * GM + i] *= q * q * 0.6;
            ch = 1;
          }
        }
      if (ch) tx.needsUpdate = true;
    },
    reset() {
      mask.set(mask0);
      tx.needsUpdate = true;
    },
  };
  return me;
}
/** the painted sky. sun: how much of a glow there is around where the light comes from */
export function skyDome(href = new URL('../../assets/house/sky.jpg', import.meta.url).href, K = SKY, sun = 'vec3(1.,.72,.42)*(pow(s,26.)*.10+pow(s,300.)*.5)') {
  const t = new THREE.TextureLoader().load(href);
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  const m = new THREE.ShaderMaterial({
    uniforms: { map: { value: t }, uSunDir: U.uSunDir, uFlash: U.uFlash, uTint: U.uTint },
    depthWrite: false,
    side: THREE.BackSide,
    vertexShader:
      'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform sampler2D map; uniform vec3 uSunDir, uTint; uniform float uFlash; void main(){ vec3 d=normalize(vD); float el=asin(d.y), u=atan(d.x,d.z)/6.2831853; vec2 uv=vec2(u<0.?u+1.:u, clamp((el-(${K.el0.toFixed(3)}))/${(K.el1 - K.el0).toFixed(3)},.004,.996));
      vec3 c=textureLod(map,uv,0.).rgb; float s=max(dot(d,uSunDir),0.); c+=${sun}; c=mix(c*uTint,vec3(1.),uFlash); gl_FragColor=vec4(c,1.); }`,
  });
  const s = new THREE.Mesh(new THREE.IcosahedronGeometry(10, 3), m);
  s.frustumCulled = false;
  s.renderOrder = 50;
  s.addEventListener('dispose', () => t.dispose());
  return s;
}
export function buildExterior(tex, layout) {
  const T0 = performance.now(),
    T = {};
  const lap = n => {
    T[n] = +(performance.now() - T0).toFixed(0);
  };
  const g = new Geo(),
    fo = new Geo(),
    fr = new Geo();
  lap('mat');
  ground(g);
  lap('ground');
  const groups = foliage(fo);
  lap('leaves');
  farAway(fr, fo);
  lap('far');
  const group = new THREE.Group();
  group.name = 'yard';
  const em = {
    vertexColors: true,
    mapArray: tex,
    vertHead: 'attribute float em; varying float vE;',
    vertBody: 'vE=em;',
    fragHead: 'varying float vE;',
    fragAlbedo: 'emis+=vE;',
  };
  const solidM = litMaterial({ ...em, gloss: 0.12 }),
    leafM = litMaterial({
      ...em,
      side: THREE.DoubleSide,
      gloss: 0,
      noSpec: true,
      fragAlbedo: `if(vLayer>${CUT.toFixed(1)}){ float m=max(alb.r,alb.g); if(m<.030) discard; alb.rgb*=clamp(.085/m,1.,1.5); }
        n=normalize(vN + (n-gNg)*.6); gNg=normalize(vN);
        emis+=.30*pow(max(dot(normalize(vW-cameraPosition),uSunDir),0.),4.);`, // light through the leaves
      vertBody:
        'vE=0.; { float s=sin(uTime*1.1+position.x*.7+position.z*.9)*.5+sin(uTime*2.3+position.x*2.1+position.y*1.7)*.25; transformed+=vec3(.06,.025,.05)*s*smoothstep(.5,4.,position.y); }',
    });
  const yard = new THREE.Mesh(g.build(), solidM),
    leaves = new THREE.Mesh(fo.build(), leafM),
    far = new THREE.Mesh(fr.build(), solidM);
  lap('geo');
  const tufts = grass(layout);
  lap('grass');
  const sky = skyDome();
  lap('sky');
  const over = buildOverlays(layout, { halos: [-16, 13].map(x => ({ id: '', pos: [x, 4.28, 16.4], r: 1.1, c: [1, 0.72, 0.4], k: 0.3 })) });
  lap('meshes');
  yard.layers.enable(LAYER_CAST);
  leaves.layers.enable(LAYER_CAST);
  leaves.userData.shadowMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { mapArr: { value: tex } },
    vertexShader: 'attribute float layer; varying vec2 u; flat varying float l; void main(){ u=uv; l=layer; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform highp sampler2DArray mapArr; varying vec2 u; flat varying float l; void main(){ if(l>${CUT.toFixed(1)}){ vec4 c=texture(mapArr,vec3(u,l)); if(max(c.r,c.g)<.03) discard; } gl_FragColor=vec4(1.); }`,
  });
  yard.renderOrder = 5;
  leaves.renderOrder = 6;
  far.renderOrder = 8;
  tufts.renderOrder = 7;
  group.add(yard, leaves, far, tufts, sky, ...over.meshes);
  for (const m of group.children) {
    m.matrixAutoUpdate = false;
    m.updateMatrix();
  }
  // leaves follow their props: a dead hedge core drops its leaves, a cut trunk lets the crown topple
  const P = leaves.geometry.attributes.position,
    P0 = P.array.slice(),
    bound = new Map();
  let falling = 0;
  for (const q of groups)
    if (q.prop) {
      if (!bound.has(q.prop)) bound.set(q.prop, []);
      bound.get(q.prop).push(q);
    }
  const push = q => {
      P.addUpdateRange(q.v0 * 3, (q.v1 - q.v0) * 3);
      P.needsUpdate = true;
    },
    hide = q => {
      if (q.gone) return;
      q.gone = true;
      P.array.fill(-50, q.v0 * 3, q.v1 * 3);
      push(q);
      G.shadow.dirty = true;
    },
    v = new THREE.Vector3(),
    burst = (x, y, z, n, R) => {
      for (let i = 0; i < n; i++) {
        v.set(x + (Math.random() - 0.5) * R * 2, y + (Math.random() - 0.5) * R, z + (Math.random() - 0.5) * R * 2);
        G.fx?.debris?.(v, new THREE.Vector3((Math.random() - 0.5) * 4, 1 + Math.random() * 3, (Math.random() - 0.5) * 4), {
          layer: 'leaves',
          size: 0.1 + Math.random() * 0.12,
          count: 2,
        });
      }
    };
  const check = () => {
    const W = G.world?.parts;
    if (!W?.props) return;
    for (const [id, list] of bound) {
      if (list[0].gone || list[0].t >= 0) continue;
      const p = (list[0].pp ||= W.props.find(q => q.id === id));
      if (!p || p.alive === p.count) continue;
      for (const q of list) {
        if (q.kind === 'tree') {
          let cut = false;
          for (let i = 0; i < 4; i++) if (!W.alive[p.first + i]) cut = true;
          if (cut) {
            q.t = 0;
            falling++;
            const s = q.hit || { x: q.x + 1, z: q.z };
            q.a = Math.atan2(q.z - s.z, q.x - s.x);
          }
        } else {
          hide(q);
          burst(q.x, 0.6, q.z, 5, 0.5);
        }
      }
    }
  };
  let dirty = false;
  const heard = [],
    on = (type, fn) => heard.push([type, G.on(type, fn)]);
  on('propBroken', e => {
    if (e.type === 'hedge' || e.type === 'trunk' || e.type === 'chimney') dirty = true;
  });
  on('explosion', e => {
    const R = e.radius || 2;
    dirty = true;
    for (const q of groups) {
      const d = Math.hypot(q.x - e.pos.x, q.z - e.pos.z);
      if (q.kind === 'tree') {
        if (d < R + 1) q.hit = { x: e.pos.x, z: e.pos.z };
      } else if (!q.prop && !q.gone && d < R * 0.95 && Math.abs(q.y - e.pos.y) < R) {
        hide(q);
        burst(q.x, q.y, q.z, 3, 0.3);
      }
    }
    if (e.pos.y < 1.8) tufts.userData.clear(e.pos.x, e.pos.z, R * 0.9);
  });
  const restore = () => {
    for (const q of groups) {
      q.gone = false;
      q.t = -1;
      q.hit = null;
    }
    falling = 0;
    P.array.set(P0);
    P.clearUpdateRanges();
    P.needsUpdate = true;
    tufts.userData.reset();
    over.reset();
  };
  on('worldChanged', e => {
    if (e.reset) restore();
    else {
      dirty = true;
      over.changed(e);
    }
  });
  const update = dt => {
    if (dirty) {
      dirty = false;
      check();
    }
    over.update(dt);
    if (!falling) return;
    for (const q of groups)
      if (q.t >= 0 && !q.gone) {
        q.t += dt;
        const a = Math.min(1.5, q.t * q.t * 1.15),
          c = Math.cos(a),
          s = Math.sin(a),
          ux = Math.cos(q.a),
          uz = Math.sin(q.a),
          by = 0.5;
        for (let i = q.v0; i < q.v1; i++) {
          const x = P0[i * 3] - q.x,
            y = P0[i * 3 + 1] - by,
            z = P0[i * 3 + 2] - q.z,
            f = x * ux + z * uz,
            nf = f * c + y * s,
            ny = y * c - f * s;
          P.array[i * 3] = q.x + x + (nf - f) * ux;
          P.array[i * 3 + 1] = Math.max(0.03, by + ny);
          P.array[i * 3 + 2] = q.z + z + (nf - f) * uz;
        }
        push(q);
        if (a >= 1.5) {
          const cx = q.x + ux * q.y,
            cz = q.z + uz * q.y;
          burst(cx, 0.9, cz, 14, q.R);
          G.fx?.burst?.('dirt', v.set(cx, 0.3, cz), new THREE.Vector3(0, 1, 0), { scale: 2 });
          G.emit('shake', { amount: 0.25 });
          hide(q);
          falling--;
        }
      }
  };
  lap('end');
  return {
    ms: T,
    group,
    // for the replay: the buffers a round changes
    watch: { leaves: () => leaves.geometry.attributes.position, grass: () => tufts.geometry.attributes.gi },
    yard,
    leaves,
    far,
    tufts,
    sky,
    over,
    groups,
    update,
    restore,
    // another map is coming
    dispose() {
      for (const h of heard) G.off(...h);
      over.reset();
      group.removeFromParent();
      for (const m of group.children) {
        m.dispatchEvent({ type: 'dispose' });
        m.geometry.dispose();
        m.material.dispose();
        m.userData.shadowMat?.dispose?.();
      }
    },
    tris: [yard, leaves, far].reduce((n, m) => n + m.geometry.index.count / 3, 0) + tufts.geometry.instanceCount * 9 + 1280,
  };
}
