// Mesh + atlas builder: lofts and bevelled boxes with skin weights, each claiming a rectangle of a pixel atlas.
import * as THREE from 'three';
import { Paint } from './paint.js';
export const SIZE = 256;
const V = (x, y, z) => [x, y, z],
  sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len = a => Math.hypot(a[0], a[1], a[2]),
  nrm = a => {
    const l = len(a) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  },
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const E = new THREE.Euler(),
  M = new THREE.Matrix4(),
  T = new THREE.Vector3();
export class Build {
  constructor(dens = 84) {
    this.dens = dens;
    this.pos = [];
    this.nor = [];
    this.uv = [];
    this.si = [];
    this.sw = [];
    this.idx = [];
    this.isl = [];
    this.keys = {};
  }
  island(w, h, paint, key, faces) {
    if (key && this.keys[key]) return this.keys[key];
    const i = { w: Math.max(2, Math.round(w)), h: Math.max(2, Math.round(h)), paint, faces, x: 0, y: 0 };
    this.isl.push(i);
    if (key) this.keys[key] = i;
    return i;
  }
  vert(p, n, isl, u, v, w) {
    this.pos.push(p[0], p[1], p[2]);
    this.nor.push(n[0], n[1], n[2]);
    this.uv.push([isl, u, v]);
    if (typeof w === 'number') w = [[w, 1]];
    let s = 0;
    for (const a of w) s += a[1];
    for (let i = 0; i < 4; i++) {
      this.si.push(w[i] ? w[i][0] : 0);
      this.sw.push(w[i] ? w[i][1] / s : 0);
    }
    return this.pos.length / 3 - 1;
  }
  tri(a, b, c) {
    // winding is fixed up against the vertex normals so mirrored parts just work
    const P = this.pos,
      g = i => V(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]),
      A = g(a),
      n = cross(sub(g(b), A), sub(g(c), A));
    if (len(n) < 1e-9) return;
    const N = this.nor,
      m = V(N[a * 3] + N[b * 3] + N[c * 3], N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1], N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2]);
    if (dot(n, m) >= 0) this.idx.push(a, b, c);
    else this.idx.push(a, c, b);
  }
  /* rings: [{y,x,z,rx,rz,q(squareness .5..1),w:weights|fn(ux,uz), clipZ:[min,max], dy:fn(ux,uz)}] top to bottom. Column 0..1 is the back face, then right, front, left (as seen from outside, u runs left to right). */
  loft(rings, { n = 8, paint, dens = this.dens, capTop, capBot, key, mirror = 1, lay } = {}) {
    const v0 = this.pos.length;
    const pts = rings.map(r => {
      const o = [];
      for (let j = 0; j <= n; j++) {
        const a = ((j - 0.5) * Math.PI * 2) / n,
          s = Math.sin(a),
          c = Math.cos(a),
          q = r.q ?? 0.8,
          ux = Math.sign(s) * Math.abs(s) ** q,
          uz = Math.sign(c) * Math.abs(c) ** q;
        let z = (r.z || 0) + uz * r.rz;
        if (r.clipZ) z = Math.max(r.clipZ[0], Math.min(r.clipZ[1], z));
        o.push([mirror * ((r.x || 0) + ux * r.rx), r.y + (r.dy ? r.dy(ux, uz) : 0), z, ux, uz]);
      }
      return o;
    });
    let best = 0,
      bp = 0;
    pts.forEach((p, i) => {
      let l = 0;
      for (let j = 0; j < n; j++) l += len(sub(p[j + 1], p[j]));
      if (l > bp) {
        bp = l;
        best = i;
      }
    });
    const cu = [0];
    for (let j = 0; j < n; j++) cu.push(cu[j] + len(sub(pts[best][j + 1], pts[best][j])) / bp);
    const cv = [0];
    for (let i = 1; i < rings.length; i++) {
      let d = 0;
      for (let j = 0; j < n; j++) d += len(sub(pts[i][j], pts[i - 1][j]));
      cv.push(cv[i - 1] + d / n);
    }
    const H = cv[cv.length - 1] || 1;
    const W = Math.round(bp * dens),
      q = n / 4,
      mid = k => W * (cu[Math.floor(k)] + (cu[Math.min(n, Math.ceil(k))] - cu[Math.floor(k)]) * (k % 1));
    const faces = { back: mid(0.5), right: mid(0.5 + q), front: mid(0.5 + 2 * q), left: mid(0.5 + 3 * q), v: cv.map(c => c * dens) };
    const isl = this.island(W, H * dens, paint, key, faces),
      base = this.pos.length / 3;
    for (let i = 0; i < rings.length; i++)
      for (let j = 0; j <= n; j++) {
        const jj = j === n ? 0 : j,
          a = pts[i][(jj + n - 1) % n],
          b = pts[i][(jj + 1) % n],
          up = pts[Math.max(0, i - 1)][jj],
          dn = pts[Math.min(rings.length - 1, i + 1)][jj];
        let nn = nrm(cross(sub(b, a), sub(up, dn)));
        const o = [pts[i][jj][0] - mirror * (rings[i].x || 0), 0, pts[i][jj][2] - (rings[i].z || 0)];
        if (dot(nn, o) < 0) nn = [-nn[0], -nn[1], -nn[2]];
        const p = pts[i][j],
          w = rings[i].w;
        this.vert(p, nn, isl, cu[j], cv[i] / H, typeof w === 'function' ? w(p[3] * mirror, p[4]) : w);
      }
    for (let i = 0; i < rings.length - 1; i++)
      for (let j = 0; j < n; j++) {
        const a = base + i * (n + 1) + j,
          b = a + 1,
          c = a + n + 1,
          d = c + 1;
        this.tri(a, c, b);
        this.tri(b, c, d);
      }
    for (const [on, i, s] of lay
      ? [
          [capTop, 0, -1],
          [capBot, rings.length - 1, 1],
        ]
      : [
          [capTop, 0, 1],
          [capBot, rings.length - 1, -1],
        ])
      if (on) {
        const r = rings[i],
          w = typeof r.w === 'function' ? r.w(0, 0) : r.w,
          dy = on === true ? 0 : on,
          px = 1.5 / isl.h,
          v = i ? 1 - px : px,
          c = this.vert([mirror * (r.x || 0), r.y + dy * s, r.z || 0], [0, s, 0], isl, 0.5, v, w),
          rr = [];
        for (let j = 0; j <= n; j++) rr.push(this.vert(pts[i][j], nrm([pts[i][j][3] * mirror * 0.5, s, pts[i][j][4] * 0.5]), isl, cu[j], v, w));
        for (let j = 0; j < n; j++) this.tri(c, rr[j], rr[j + 1]);
      }
    if (lay)
      for (let i = v0; i < this.pos.length; i += 3)
        for (const A of [this.pos, this.nor]) {
          const y = A[i + 1],
            z = A[i + 2];
          A[i + 1] = z;
          A[i + 2] = -y;
        }
    return isl;
  }
  /* bevelled box. c centre, s size, w bone|weights. inset [x,y] shrinks the outward (-Z local) face, back:true flips outward to +Z. paint(P, face) face: f b s t d */
  box(c, s, { w = 0, rot, inset = [0, 0], paint, dens = this.dens, skip = '', key, mirror = 1, back } = {}) {
    const [x, y, z] = [s[0] / 2, s[1] / 2, s[2] / 2],
      ix = 1 - inset[0],
      iy = 1 - inset[1];
    E.set(rot ? rot[0] : 0, (rot ? rot[1] : 0) + (back ? Math.PI : 0), rot ? rot[2] : 0);
    M.makeRotationFromEuler(E);
    const X = p => {
      T.set(p[0], p[1], p[2]).applyMatrix4(M);
      return [mirror * (T.x + c[0]), T.y + c[1], T.z + c[2]];
    };
    const f = [
        [x * ix, y * iy, -z],
        [-x * ix, y * iy, -z],
        [-x * ix, -y * iy, -z],
        [x * ix, -y * iy, -z],
      ].map(X),
      b = [
        [-x, y, z],
        [x, y, z],
        [x, -y, z],
        [-x, -y, z],
      ].map(X),
      mid = X([0, 0, 0]);
    const quad = (q, name, pw, ph, k) => {
      if (skip.includes(name)) return;
      const isl = this.island(pw * dens, ph * dens, P => paint(P, name), key && key + k);
      let n = nrm(cross(sub(q[1], q[0]), sub(q[3], q[0])));
      const o = sub(
        q.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4, a[2] + p[2] / 4], [0, 0, 0]),
        mid,
      );
      if (dot(n, o) < 0) n = [-n[0], -n[1], -n[2]];
      const i = [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ].map((t, j) => this.vert(q[j], n, isl, t[0], t[1], w));
      this.tri(i[0], i[1], i[2]);
      this.tri(i[0], i[2], i[3]);
    };
    quad([f[0], f[1], f[2], f[3]], 'f', s[0], s[1], 'f');
    quad([b[0], b[1], b[2], b[3]], 'b', s[0], s[1], 'b');
    quad([b[1], f[0], f[3], b[2]], 's', s[2], s[1], 's');
    quad([f[1], b[0], b[3], f[2]], 's', s[2], s[1], 'z');
    quad([b[1], b[0], f[1], f[0]], 't', s[0], s[2], 't');
    quad([f[3], f[2], b[3], b[2]], 'd', s[0], s[2], 'd');
  }
  finish(seed) {
    // shelf-pack islands (1 px gutter), shrinking everything a little if a busy look overflows the atlas
    let k = 1;
    for (let tries = 0; tries < 14; tries++) {
      const L = this.isl.slice().sort((a, b) => b.h - a.h);
      let x = 1,
        y = 1,
        row = 0,
        ok = true;
      for (const i of L) {
        const w = Math.min(SIZE - 2, Math.max(2, Math.round(i.w * k))),
          h = Math.max(2, Math.round(i.h * k));
        if (x + w + 1 > SIZE) {
          x = 1;
          y += row + 2;
          row = 0;
        }
        if (y + h + 1 > SIZE) {
          ok = false;
          break;
        }
        i.px = [x, y, w, h];
        x += w + 2;
        row = Math.max(row, h);
      }
      if (ok) break;
      k *= 0.95;
    }
    this.scale = k;
    const buf = new Uint8Array(SIZE * SIZE * 4);
    this.isl.forEach((i, n) => {
      const s = i.px[2] / i.w;
      [i.x, i.y, i.w, i.h] = i.px;
      if (i.faces && s !== 1) for (const f in i.faces) i.faces[f] = Array.isArray(i.faces[f]) ? i.faces[f].map(v => v * k) : i.faces[f] * s;
      const P = new Paint(buf, SIZE, i, seed * 131 + n);
      i.paint(P);
      this.dilate(buf, i);
    });
    const g = new THREE.BufferGeometry(),
      uv = new Float32Array(this.uv.length * 2);
    this.uv.forEach(([i, u, v], n) => {
      uv[n * 2] = (i.x + u * i.w) / SIZE;
      uv[n * 2 + 1] = (i.y + v * i.h) / SIZE;
    });
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(this.si), 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(this.sw), 4));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(this.idx), 1));
    g.computeBoundingSphere();
    return { geometry: g, pixels: buf, tris: this.idx.length / 3, scale: k };
  }
  dilate(b, i) {
    const S = SIZE,
      cp = (x, y, sx, sy) => {
        if (x < 0 || y < 0 || x >= S || y >= S) return;
        const d = (y * S + x) * 4,
          s = (sy * S + sx) * 4;
        b[d] = b[s];
        b[d + 1] = b[s + 1];
        b[d + 2] = b[s + 2];
        b[d + 3] = b[s + 3];
      };
    for (let x = i.x - 1; x <= i.x + i.w; x++) {
      const sx = Math.min(i.x + i.w - 1, Math.max(i.x, x));
      cp(x, i.y - 1, sx, i.y);
      cp(x, i.y + i.h, sx, i.y + i.h - 1);
    }
    for (let y = i.y; y < i.y + i.h; y++) {
      cp(i.x - 1, y, i.x, y);
      cp(i.x + i.w, y, i.x + i.w - 1, y);
    }
  }
}
