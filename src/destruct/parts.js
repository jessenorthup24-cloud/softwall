// Box parts: furniture from the layout plus generated trim, window frames, hatch covers, corner posts and stairs. One merged mesh.
import * as THREE from 'three';
import { G } from '../core/ctx.js';
import { litMaterial, U } from '../core/materials.js';
import { LAYERS, CUT } from '../house/layers.js';
import { shadowMat } from './skins.js';
import { OUTER } from './panels.js';
import { touch } from './casters.js';
const V = THREE.Vector3,
  M = THREE.Matrix4,
  E = new THREE.Euler(),
  m1 = new M(),
  m2 = new M();
export const FLAG = { SOLID: 1, PERM: 2, STAIR: 4, GEN: 8, HATCH: 16, BIGTRI: 32 };
export const SHOCK = { pos: null, par: null };
export const PS = 11; // pos3 normal3 uv2 layer emis ao
export const parts = {
  n: 0,
  props: [],
  c: null,
  h: null,
  B: null,
  hp: null,
  hp0: null,
  alive: null,
  layer: null,
  flags: null,
  surf: [],
  prop: null,
  pi: null,
  parent: null,
  kids: [],
  needs: [],
  needBy: [],
  min: null,
  def: [],
  anch: [],
  wear: null,
};
// ---------------------------------------------------------------- generated pieces
export function generate(layout, P, has) {
  const out = [],
    pick = (...n) => n.find(has) || n[n.length - 1],
    TRIM = pick('trim', 'trim_white', 'wood_white', 'paint_white', 'wood_light', 'plaster'),
    FR = pick('window_frame', 'trim', 'wood_white', 'wood_light', 'plaster'),
    HATCH = pick('hatch', 'boards', 'wood_dark'),
    MET = pick('metal_dark', 'metal', 'steel_reinforce'),
    // a map may have its own: outside: windows and doors in the outer walls, inside, hatch: [layer, what it is made of]
    own = layout.trim || {},
    WOOD = [TRIM, 'wood'];
  const add = (id, type, list, x = {}) => {
    if (list.length) out.push({ id, type, pos: [0, 0, 0], yaw: 0, parts: list, gen: true, ...x });
  };
  for (const p of P)
    for (const o of p.openings) {
      const hw = p.hw,
        L = [],
        AX = p.U,
        NX = p.N,
        at = (u, v, w) => [0, 1, 2].map(k => p.O[k] + p.U[k] * u + p.V[k] * v + p.N[k] * w);
      // box in panel space -> axis aligned world box
      const box = (u, v, w, su, sv, sw, tex, surface, hp, o2 = {}) => {
        const s = [0, 1, 2].map(k => Math.abs(AX[k]) * su + Math.abs(p.V[k]) * sv + Math.abs(NX[k]) * sw);
        L.push({ p: at(u, v, w), s, tex, surface, hp, parent: -1, hold: [p.i, u, v, su, sv], ...o2 });
      };
      const um = (o.u0 + o.u1) / 2,
        vm = (o.v0 + o.v1) / 2;
      if (o.kind === 'hatch') {
        if (o.covered) {
          const up = p.upSide === 1 ? -1 : 1;
          o.hatchProp = out.length;
          for (let i = 0; i < 5; i++) {
            const sw = o.w / 5;
            box(o.u0 + sw * (i + 0.5), vm, up * (hw - 0.045), sw - 0.012, o.h - 0.02, 0.07, HATCH, 'wood', 75, {
              solid: true,
              hatch: true,
              edge: true,
            });
          }
          for (const e of [0.22, 0.78]) box(um, o.v0 + o.h * e, up * (hw - 0.1), o.w - 0.06, 0.09, 0.05, MET, 'metal', 60, { parent: 2 });
        }
        for (const [u, v, su, sv] of [
          [um, o.v0 + 0.015, o.w, 0.03],
          [um, o.v1 - 0.015, o.w, 0.03],
          [o.u0 + 0.015, vm, 0.03, o.h],
          [o.u1 - 0.015, vm, 0.03, o.h],
        ])
          box(u, v, 0, su, sv, p.t - 0.01, ...(own.inside || WOOD), 40);
        add('hatch_' + o.id, 'hatch', L, { opening: o.id });
        continue;
      }
      const T = 0.035,
        D = p.t + 0.012,
        [trim, made] = (p.def.type === 'soft' ? own.inside : own.outside) || WOOD,
        [fr, frMade] = own.outside || [FR, 'wood'],
        hd = p.def.type === 'concrete' && !own.outside ? 'plaster' : trim,
        cw = 0.085,
        cd = 0.022,
        win = o.kind === 'window';
      box(o.u0 + T / 2, vm, 0, T, o.h, D, hd, made, 45, { jamb: 1 });
      box(o.u1 - T / 2, vm, 0, T, o.h, D, hd, made, 45, { jamb: 1 });
      box(um, o.v1 - T / 2, 0, o.w - T * 2, T, D, hd, made, 45);
      if (win) box(um, o.v0 + T / 2, 0, o.w - T * 2, T, D, hd, made, 45);
      for (const s of [1, -1]) {
        const w = s * (hw + cd / 2);
        if (o.kind !== 'arch' || true) {
          // the uprights end under the head piece and start inside the sill: no two boards share a plane
          const y0 = win ? o.v0 + 0.005 : o.v0,
            H = o.v1 - 0.01 - y0;
          box(o.u0 - cw / 2 + 0.01, y0 + H / 2, w, cw, H, cd, trim, made, 22);
          box(o.u1 + cw / 2 - 0.01, y0 + H / 2, w, cw, H, cd, trim, made, 22);
          box(um, o.v1 + cw / 2 - 0.01, w, o.w + cw * 2 + 0.02, cw, cd * 1.3, trim, made, 22);
          if (win) box(um, o.v0 - 0.009, s * (hw + 0.035), o.w + cw * 2 + 0.04, 0.051, 0.085, trim, made, 30); // 6 mm above the worktops
        }
      }
      if (win && own.lintel && p.wall && p.type !== 'soft') {
        // stone over the opening and under it, on the street side
        const s = OUTER.has(p.skin[0].mat) ? 1 : -1;
        box(um, o.v1 + 0.19, s * (hw + 0.012), o.w + 0.44, 0.2, 0.075, own.lintel, 'concrete', 160);
        box(um, o.v0 - 0.098, s * (hw + 0.045), o.w + 0.3, 0.11, 0.14, own.lintel, 'concrete', 160);
      }
      if (win) {
        const f = 0.045,
          gd = 0.045,
          iw = o.w - T * 2,
          ih = o.h - T * 2;
        for (const [u, v, su, sv] of [
          [o.u0 + T + f / 2, vm, f, ih],
          [o.u1 - T - f / 2, vm, f, ih],
          [um, o.v0 + T + f / 2, iw - f * 2, f],
          [um, o.v1 - T - f / 2, iw - f * 2, f],
        ])
          box(u, v, 0, su, sv, gd, fr, frMade, 22, { edge: true });
        const nx = Math.max(1, Math.round(iw / 0.75)),
          hasH = ih > 1;
        for (let i = 1; i < nx; i++) box(o.u0 + T + (iw * i) / nx, vm, 0, 0.034, ih - f * 2, 0.04, fr, frMade, 14, { edge: true });
        if (hasH) box(um, o.v0 + T + ih * 0.62, 0, iw - f * 2, 0.034, 0.026, fr, frMade, 14, { edge: true });
      }
      add('trim_' + o.id, 'trim', L, { opening: o.id });
    }
  // corner posts fill the notch where two thick walls meet on the outside
  const W = P.filter(p => p.wall),
    nodes = new Map();
  for (const p of W)
    for (const e of [0, 1]) {
      const x = p.O[0] + p.U[0] * p.w * e,
        z = p.O[2] + p.U[2] * p.w * e,
        k = [x.toFixed(2), z.toFixed(2), p.O[1].toFixed(2)].join();
      if (!nodes.has(k)) nodes.set(k, { x, z, y: p.O[1], h: 0, k });
      const n = nodes.get(k);
      if (p.h > n.h) n.h = p.h;
    }
  for (const n of nodes.values()) {
    const yb = n.y + 0.01,
      mk = {};
    let tx = 0,
      tz = 0,
      px = null,
      pz = null,
      conc = false;
    for (const p of W) {
      if (yb < p.O[1] || yb > p.O[1] + p.h) continue;
      const du = (n.x - p.O[0]) * p.U[0] + (n.z - p.O[2]) * p.U[2],
        dn = (n.x - p.O[0]) * p.N[0] + (n.z - p.O[2]) * p.N[2];
      if (Math.abs(dn) > 0.02 || du < -0.02 || du > p.w + 0.02) continue;
      const alongX = Math.abs(p.U[0]) > 0.5;
      if (alongX) {
        tx = Math.max(tx, p.hw);
        px = p;
        if (du < p.w - 0.05) mk.E = 1;
        if (du > 0.05) mk.W = 1;
      } else {
        tz = Math.max(tz, p.hw);
        pz = p;
        if (du < p.w - 0.05) mk.S = 1;
        if (du > 0.05) mk.N = 1;
      }
      if (p.type === 'concrete') conc = true;
    }
    const parts2 = [],
      arms = !!mk.E + !!mk.W + !!mk.S + !!mk.N;
    if (arms > 2) continue;
    const matOf = (p, dir) => {
      const s = p.N[0] * dir[0] + p.N[2] * dir[1] > 0 ? 0 : 1;
      return p.skin[s];
    };
    const seg = Math.max(1, Math.round(n.h / 0.75)),
      put = (x0, x1, z0, z1, fx, fz) => {
        const outer = [fx, fz].some(m => m && OUTER.has(m.mat));
        for (let i = 0; i < seg; i++)
          parts2.push({
            p: [(x0 + x1) / 2, n.y + (n.h * (i + 0.5)) / seg, (z0 + z1) / 2],
            s: [x1 - x0, n.h / seg, z1 - z0],
            tex: (fx || fz).mat,
            texX: fx?.mat,
            texZ: fz?.mat,
            surface: outer ? ((fx || fz).mat === 'brick' ? 'brick' : 'wood') : 'drywall',
            hp: conc ? 1e9 : outer ? 260 : 40,
            parent: -1,
            wuv: true,
            base: n.y,
            perm: conc,
            holdAny: [px, pz],
          });
      };
    if (tx && tz) {
      for (const [sx, sz] of [
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ]) {
        const cov = (sx > 0 ? mk.E : mk.W) || (sz > 0 ? mk.S : mk.N);
        if (cov) continue;
        const a = n.x,
          b = n.x + sx * tz,
          c = n.z,
          d = n.z + sz * tx;
        put(Math.min(a, b), Math.max(a, b), Math.min(c, d), Math.max(c, d), matOf(pz, [sx, 0]), matOf(px, [0, sz]));
      }
    } else if (arms === 1) {
      const p = px || pz,
        sk = p.skin[0],
        q = 0.015;
      if (px) {
        const s = mk.E ? -1 : 1;
        put(n.x + (s < 0 ? -q : 0), n.x + (s < 0 ? 0 : q), n.z - p.hw, n.z + p.hw, sk, p.skin[0]);
      } else {
        const s = mk.S ? -1 : 1;
        put(n.x - p.hw, n.x + p.hw, n.z + (s < 0 ? -q : 0), n.z + (s < 0 ? 0 : q), p.skin[0], sk);
      }
    }
    add('post_' + n.k, 'post', parts2);
  }
  // caps on free wall tops (parapets, half walls)
  for (const p of W)
    if (p.topFree) {
      const y = p.O[1] + p.h,
        // a cellar wall that ends in the floor above it: a border let into that floor, not a kerb on it
        flush = own.inlay && P.some(q => q.flat && Math.abs(q.O[1] + q.hw - y) < 0.01 && q.min[0] < p.max[0] && q.max[0] > p.min[0] && q.min[2] < p.max[2] && q.max[2] > p.min[2]),
        s = [0, 1, 2].map(k => (k === 1 ? 0.05 : Math.abs(p.U[k]) * p.w + Math.abs(p.N[k]) * (p.t + (flush ? 0 : 0.06))));
      add('cap_' + p.id, 'trim', [
        { p: [p.C[0], y + (flush ? -0.021 : 0.02), p.C[2]], s, tex: flush ? own.inlay : own.cap || TRIM, surface: own.cap ? 'concrete' : 'wood', hp: 60, parent: -1, hold: [p.i, p.w / 2, p.h - 0.06, p.w, 0.05] },
      ]);
    }
  for (const s of layout.stairs || []) {
    const L = [],
      d = s.dir,
      rise = s.to[1] - s.from[1],
      run = Math.hypot(s.to[0] - s.from[0], s.to[2] - s.from[2]),
      n = Math.max(2, Math.round(rise / 0.1875)),
      tr = run / n,
      rs = rise / n,
      tex = has(s.mat) ? s.mat : 'wood_dark',
      conc = s.cast || /concrete/.test(tex), // cast in one piece, whatever it is faced with
      ax = Math.abs(d[0]) > 0.5,
      iron = tex === 'checker', // open steel steps between two channels
      sf = conc ? 'concrete' : iron ? 'metal' : 'wood',
      un = conc ? tex : iron ? 'steel' : pick('wood_light', tex);
    // beside a wall that ends level with this step the step stops at its face, or the two would lie in one plane
    const beside = (a, y) =>
      [-1, 1].map(o => {
        const x = s.from[0] + d[0] * a + (ax ? 0 : (o * s.w) / 2),
          z = s.from[2] + d[1] * a + (ax ? (o * s.w) / 2 : 0);
        for (const p of P) {
          if (!p.wall || Math.abs(p.U[0]) > 0.5 !== ax) continue;
          const u = (x - p.O[0]) * p.U[0] + (z - p.O[2]) * p.U[2],
            // ... and so it does where the wall ends right at its front
            ends = [u, p.w - u].some(e => Math.abs(Math.abs(e) - tr / 2) < 0.01) && y > p.O[1] && y < p.O[1] + p.h + 0.2;
          if (!ends && Math.abs(p.O[1] - y) > 0.01 && Math.abs(p.O[1] + p.h - y) > 0.01) continue;
          if (u > -0.02 && u < p.w + 0.02 && Math.abs((x - p.O[0]) * p.N[0] + (z - p.O[2]) * p.N[2]) < 0.02) return p.hw;
        }
        return 0;
      });
    const b = (a, y, sa, sy, sb, off, t, x = {}) =>
      L.push({
        p: [s.from[0] + d[0] * a + (ax ? 0 : off), y, s.from[2] + d[1] * a + (ax ? off : 0)],
        s: ax ? [sa, sy, sb] : [sb, sy, sa],
        tex: t,
        surface: sf,
        hp: 1e9,
        parent: -1,
        perm: true,
        stair: true,
        ...x,
      });
    for (let i = 0; i < n; i++) {
      const a = (i + 0.5) * tr,
        y = s.from[1] + (i + 1) * rs,
        [l, r] = beside(a, y),
        w = s.w - l - r,
        off = (l - r) / 2;
      if (conc) b(a, y - 0.17, tr, 0.34, w, off, tex);
      else {
        b(a - 0.012, y - 0.022, tr + 0.03, 0.044, w, off, tex);
        if (!iron) b(i * tr + 0.018, y - rs / 2 - 0.02, 0.02, rs, s.w - 0.04, 0, un);
      }
    }
    if (!conc)
      for (const o of [-1, 1]) {
        const an = Math.atan2(rise, run),
          len = Math.hypot(rise, run);
        L.push({
          p: [
            s.from[0] + (d[0] * run) / 2 + (ax ? 0 : o * (s.w / 2 - 0.03)),
            (s.from[1] + s.to[1]) / 2 - 0.12,
            s.from[2] + (d[1] * run) / 2 + (ax ? o * (s.w / 2 - 0.03) : 0),
          ],
          s: ax ? [len, 0.26, 0.045] : [0.045, 0.26, len],
          rot: ax ? [0, 0, an * Math.sign(d[0])] : [-an * Math.sign(d[1]), 0, 0],
          tex: un,
          surface: sf,
          hp: 1e9,
          parent: -1,
          perm: true,
          stair: true,
        });
      }
    add('stair_' + s.id, 'stair', L);
  }
  return out;
}
// ---------------------------------------------------------------- build
export function buildParts(props, L, surfOf) {
  const S = parts;
  let n = 0;
  for (const p of props) n += p.parts.length;
  S.n = n;
  S.props = props.map((p, i) => ({
    i,
    id: p.id,
    type: p.type,
    def: p,
    first: 0,
    count: p.parts.length,
    x: 0,
    y: 0,
    z: 0,
    r: 0,
    alive: p.parts.length,
    noted: false,
  }));
  S.c = new Float32Array(n * 3);
  S.h = new Float32Array(n * 3);
  S.B = new Float32Array(n * 9);
  S.hp = new Float32Array(n);
  S.hp0 = new Float32Array(n);
  S.alive = new Uint8Array(n);
  S.layer = new Float32Array(n);
  S.flags = new Uint8Array(n);
  S.prop = new Uint16Array(n);
  S.pi = new Uint16Array(n);
  S.parent = new Int32Array(n);
  S.min = new Uint8Array(n);
  S.surf = [];
  S.def = [];
  S.kids = [];
  S.needs = [];
  S.needBy = [];
  S.anch = [];
  S.lod = new Float32Array(n);
  S.round = new Uint8Array(n); // 1 2 3: a cylinder along x y z of its box, 0: a box
  S.v0 = new Uint32Array(n + 1); // the first of its points
  S.room = 0; // indices they all need at most
  {
    let i = 0,
      v = 0;
    for (const p of props)
      for (const q of p.parts) {
        S.v0[i++] = v;
        const c = q.round ? segs(q) : 0;
        v += c ? c * 3 : 24;
        S.room += c ? c * 6 + (c - 2) * 3 : 36;
      }
    S.v0[i] = v;
  }
  const vb = new Float32Array(S.v0[n] * PS);
  let k = 0;
  const v = new V(),
    B = S.B;
  for (const pr of S.props) {
    const d = pr.def;
    pr.first = k;
    let mn = [1e9, 1e9, 1e9],
      mx = [-1e9, -1e9, -1e9];
    m1.makeRotationY(d.yaw || 0);
    for (let j = 0; j < d.parts.length; j++, k++) {
      const q = d.parts[j],
        h = [q.s[0] / 2, q.s[1] / 2, q.s[2] / 2];
      if (q.rot) {
        E.set(q.rot[0], q.rot[1], q.rot[2], 'XYZ');
        m2.multiplyMatrices(m1, new M().makeRotationFromEuler(E));
      } else m2.copy(m1);
      const e = m2.elements;
      for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) B[k * 9 + c * 3 + r] = e[c * 4 + r];
      v.set(q.p[0], q.p[1], q.p[2]).applyMatrix4(m1);
      S.c[k * 3] = v.x + d.pos[0];
      S.c[k * 3 + 1] = v.y + d.pos[1];
      S.c[k * 3 + 2] = v.z + d.pos[2];
      for (let c = 0; c < 3; c++) S.h[k * 3 + c] = h[c];
      S.hp0[k] = S.hp[k] = q.hp ?? 30;
      S.alive[k] = 1;
      S.layer[k] = L(q.tex);
      S.surf.push(q.surface || surfOf(q.tex) || 'wood');
      S.def.push(q);
      S.prop[k] = pr.i;
      S.pi[k] = j;
      S.parent[k] = q.parent >= 0 ? pr.first + q.parent : -1;
      S.kids.push(null);
      S.needs.push(q.needs ? q.needs.map(a => a + pr.first) : null);
      S.needBy.push(null);
      S.min[k] = q.minNeeds ?? (q.needs ? Math.ceil(q.needs.length / 2) : 0);
      S.anch.push(null);
      S.lod[k] = Math.max(h[0], h[1], h[2]) * 2;
      S.flags[k] = (q.solid ? 1 : 0) | (q.perm ? 2 : 0) | (q.stair ? 4 : 0) | (d.gen ? 8 : 0) | (q.hatch ? 16 : 0);
      for (let c = 0; c < 3; c++) {
        const ex = Math.abs(B[k * 9 + c]) * h[0] + Math.abs(B[k * 9 + 3 + c]) * h[1] + Math.abs(B[k * 9 + 6 + c]) * h[2];
        mn[c] = Math.min(mn[c], S.c[k * 3 + c] - ex);
        mx[c] = Math.max(mx[c], S.c[k * 3 + c] + ex);
      }
      if (q.round) {
        S.round[k] = 'xyz'.indexOf(q.round) + 1;
        roundVerts(vb, S.v0[k] * PS, k, q, L, d);
      } else boxVerts(vb, S.v0[k] * PS, k, q, L, d);
    }
    pr.x = (mn[0] + mx[0]) / 2;
    pr.y = (mn[1] + mx[1]) / 2;
    pr.z = (mn[2] + mx[2]) / 2;
    pr.r = Math.hypot(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) / 2;
  }
  for (let i = 0; i < n; i++) {
    const p = S.parent[i];
    if (p >= 0) (S.kids[p] ||= []).push(i);
    if (S.needs[i]) for (const q of S.needs[i]) (S.needBy[q] ||= []).push(i);
  }
  return vb;
}
// faces: normal axis, sign, right axis+sign, up axis+sign
const F = [
    ['front', 2, 1, 0, 1, 1, 1],
    ['back', 2, -1, 0, -1, 1, 1],
    ['right', 0, 1, 2, -1, 1, 1],
    ['left', 0, -1, 2, 1, 1, 1],
    ['top', 1, 1, 0, 1, 2, -1],
    ['bottom', 1, -1, 0, 1, 2, 1],
  ],
  CR = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
function boxVerts(vb, o, k, q, L, d) {
  const S = parts,
    B = S.B,
    h = [S.h[k * 3], S.h[k * 3 + 1], S.h[k * 3 + 2]],
    c = [S.c[k * 3], S.c[k * 3 + 1], S.c[k * 3 + 2]],
    uvs = q.uv ? (Array.isArray(q.uv) ? q.uv : [q.uv]) : null,
    l = [0, 0, 0],
    big = Math.max(h[0], h[1], h[2]);
  for (const [name, na, ns, ra, rs, ua, us] of F) {
    let lay = S.layer[k],
      rect = null;
    if (uvs)
      for (const u of uvs)
        if (u.face === name || u.face === 'all' || (u.face === 'sides' && na !== 1)) {
          if (u.layer) lay = L(u.layer);
          rect = u.rect || null;
          break;
        }
    // a thin board of foliage is one leaf, or a twig when it is square: cut out of black in the shader
    let turn = false;
    if (q.tex === 'leaves' && h[na] < 0.012 && !rect) {
      const lo = h[ra] >= h[ua],
        e = (lo ? h[ra] / h[ua] : h[ua] / h[ra]) || 1;
      if (e > 1.45) {
        lay = L('blade');
        rect = [0, (k & 3) / 4, 1, ((k & 3) + 1) / 4];
        turn = !lo;
      } else {
        lay = L('spray');
        rect = [(k & 1) / 2, ((k >> 1) & 1) / 2, (k & 1) / 2 + 0.5, ((k >> 1) & 1) / 2 + 0.5];
      }
    }
    if (q.texX && na === 0) lay = L(q.texX);
    if (q.texZ && na === 2) lay = L(q.texZ);
    for (const [r, u] of CR) {
      l[na] = ns * h[na];
      l[ra] = rs * r * h[ra];
      l[ua] = us * u * h[ua];
      let U, W;
      if (rect) {
        U = (turn ? u : r) < 0 ? rect[0] : rect[2];
        W = (turn ? r : u) < 0 ? rect[1] : rect[3];
      } else if (q.wuv) {
        U = (rs * (c[ra] + l[ra])) / 2;
        W = (c[1] + l[1] - (q.base || 0)) / 2;
      } else {
        const lng = h[ua] > h[ra] * 1.6 && h[ua] > 0.12,
          a = (rs * (q.p[ra] + l[ra])) / 2,
          b = (us * (q.p[ua] + l[ua])) / 2;
        if (q.grain && lng) {
          U = b;
          W = a;
        } else {
          U = a;
          W = b;
        }
      }
      for (let i = 0; i < 3; i++) {
        vb[o + i] = c[i] + B[k * 9 + i] * l[0] + B[k * 9 + 3 + i] * l[1] + B[k * 9 + 6 + i] * l[2];
        vb[o + 3 + i] = B[k * 9 + na * 3 + i] * ns;
      }
      const yl = vb[o + 1] - (d.gen ? -99 : d.pos[1]);
      vb[o + 6] = U;
      vb[o + 7] = W;
      vb[o + 8] = lay;
      vb[o + 9] = (q.emissive === true ? 1 : q.emissive) || 0;
      vb[o + 10] = na === 1 && ns < 0 ? 0.55 : big > 0.05 && yl < 0.12 ? 0.62 : 1;
      o += PS;
    }
  }
}
/* A cylinder: a ring of points round the foot, one round the head, one for the lid at the + end, more of them the thicker it is. The picture runs round it both
   ways and meets itself at the back, so there is no seam. taper: how wide the head is, 1 = as the foot */
const segs = q => {
    const i = 'xyz'.indexOf(q.round),
      w = Math.max(q.s[(i + 1) % 3], q.s[(i + 2) % 3]);
    return w < 0.05 ? 6 : w < 0.13 ? 8 : w < 0.3 ? 12 : w < 0.7 ? 18 : 28;
  },
  RA = [
    [1, 2],
    [2, 0],
    [0, 1],
  ]; // the two axes across, for a cylinder along x y z
function roundVerts(vb, o, k, q, L, d) {
  const S = parts,
    B = S.B,
    SEG = (S.v0[k + 1] - S.v0[k]) / 3,
    ax = S.round[k] - 1,
    [a1, a2] = RA[ax],
    h = [S.h[k * 3], S.h[k * 3 + 1], S.h[k * 3 + 2]],
    l = [0, 0, 0],
    nl = [0, 0, 0],
    uv = q.uv && (Array.isArray(q.uv) ? q.uv : [q.uv]),
    lid = uv?.find(u => u.face === 'top' || u.face === 'all'),
    side = uv?.find(u => u.face === 'all' || u.face === 'sides'),
    lay = side?.layer ? L(side.layer) : S.layer[k],
    layT = lid?.layer ? L(lid.layer) : lay,
    girth = Math.PI * Math.max(h[a1], h[a2]),
    slope = ((1 - (q.taper ?? 1)) * Math.min(h[a1], h[a2])) / (2 * h[ax]), // a cone's side looks up a little
    lean = 1 / Math.hypot(1, slope);
  for (let v = 0; v < SEG * 3; v++) {
    const ring = v < SEG ? -1 : 1,
      cap = v >= SEG * 2,
      j = v % SEG,
      t = (j / SEG) * Math.PI * 2 + (q.turn || 0),
      w = ring > 0 ? (q.taper ?? 1) : 1,
      c = Math.cos(t),
      s = Math.sin(t);
    l[ax] = ring * h[ax];
    l[a1] = c * h[a1] * w;
    l[a2] = s * h[a2] * w;
    nl[ax] = cap ? 1 : slope;
    nl[a1] = cap ? 0 : c;
    nl[a2] = cap ? 0 : s;
    for (let i = 0; i < 3; i++) {
      vb[o + i] = S.c[k * 3 + i] + B[k * 9 + i] * l[0] + B[k * 9 + 3 + i] * l[1] + B[k * 9 + 6 + i] * l[2];
      vb[o + 3 + i] = (B[k * 9 + i] * nl[0] + B[k * 9 + 3 + i] * nl[1] + B[k * 9 + 6 + i] * nl[2]) * (cap ? 1 : lean);
    }
    const m = Math.min(j, SEG - j) / (SEG / 2),
      R = cap ? lid?.rect : side?.rect;
    vb[o + 6] = R ? R[0] + (R[2] - R[0]) * (cap ? 0.5 + c / 2 : m) : cap ? (q.p[a1] + l[a1]) / 2 : (m * girth) / 2;
    vb[o + 7] = R ? R[1] + (R[3] - R[1]) * (cap ? 0.5 + s / 2 : (ring + 1) / 2) : cap ? (q.p[a2] + l[a2]) / 2 : (q.p[ax] + l[ax]) / 2;
    vb[o + 8] = cap ? layT : lay;
    vb[o + 9] = (q.emissive === true ? 1 : q.emissive) || 0;
    vb[o + 10] = 1;
    o += PS;
  }
}
// writes the sides whose outside is towards (x,y,z), and the lid. x,y,z,m as in wrSee(); far: a direction instead of a place
function wrRound(I, o, k, x, y, z, m, far) {
  const B = parts.B,
    ax = parts.round[k] - 1,
    [a1, a2] = RA[ax],
    b = k * 9,
    c = k * 3,
    e = i => x * B[b + i * 3] + y * B[b + i * 3 + 1] + z * B[b + i * 3 + 2],
    v = parts.v0[k],
    SEG = (parts.v0[k + 1] - v) / 3,
    H = parts.h,
    turn = parts.def[k].turn || 0;
  if (!far) {
    x -= parts.c[c];
    y -= parts.c[c + 1];
    z -= parts.c[c + 2];
  }
  const p = e(a1),
    q = e(a2),
    r = e(ax),
    lim = far ? 0.01 : Math.min(H[c + a1], H[c + a2]) * 0.8 - m,
    cone = (1 - (parts.def[k].taper ?? 1)) * (far ? 0 : 1);
  for (let j = 0; j < SEG; j++) {
    const t = ((j + 0.5) / SEG) * Math.PI * 2 + turn;
    if (Math.cos(t) * p + Math.sin(t) * q < lim - Math.abs(cone * r)) continue;
    const n = (j + 1) % SEG;
    I[o] = v + j;
    I[o + 1] = v + n;
    I[o + 2] = v + SEG + n;
    I[o + 3] = v + j;
    I[o + 4] = v + SEG + n;
    I[o + 5] = v + SEG + j;
    o += 6;
  }
  const top = r > (far ? 0 : H[c + ax] - m),
    foot = r < (far ? 0 : m - H[c + ax]) || (under && !far);
  for (let j = 1; j < SEG - 1; j++) {
    if (top) {
      I[o++] = v + SEG * 2;
      I[o++] = v + SEG * 2 + j;
      I[o++] = v + SEG * 2 + 1 + j;
    }
    if (foot) {
      I[o++] = v;
      I[o++] = v + j + 1;
      I[o++] = v + j;
    }
  }
  return o;
}
// ---------------------------------------------------------------- mesh: index buffer rebuilt near-to-far when the camera moves (early-Z on mobile), dead + tiny-distant parts skipped
export const partMesh = { mesh: null, shadow: null, dirty: true, sdirty: true, lx: 1e9, ly: 0, lz: 0, order: null, key: null, mat: null };
export function makePartMesh(vb, texArray) {
  const n = parts.n,
    ib = new THREE.InterleavedBuffer(vb, PS),
    g = new THREE.BufferGeometry(),
    A = (nm, s, o) => g.setAttribute(nm, new THREE.InterleavedBufferAttribute(ib, s, o));
  A('position', 3, 0);
  A('normal', 3, 3);
  A('uv', 2, 6);
  A('layer', 1, 8);
  A('pm', 2, 9);
  const I = parts.v0[n] > 65535 ? Uint32Array : Uint16Array,
    room = parts.room + 200,
    ix = new THREE.BufferAttribute(new I(room), 1),
    ix2 = new THREE.BufferAttribute(new I(room), 1);
  ix.setUsage(THREE.DynamicDrawUsage);
  g.setIndex(ix);
  g.boundingSphere = new THREE.Sphere(new V(), 1e4);
  const g2 = new THREE.BufferGeometry();
  g2.setAttribute('position', g.attributes.position);
  g2.setAttribute('normal', g.attributes.normal);
  g2.setIndex(ix2);
  g2.boundingSphere = g.boundingSphere;
  partMesh.mat = litMaterial({
    mapArray: texArray,
    gloss: 0.16,
    uniforms: { uShock: SHOCK.pos, uShockP: SHOCK.par },
    vertHead: 'attribute vec2 pm; varying vec2 vPm; uniform vec4 uShock; uniform vec2 uShockP;',
    vertBody:
      'vPm=pm; if(uShock.w<1.2){ float sd=length(position-uShock.xyz), st=uShock.w-sd*.03; float k=max(0.,1.-sd/uShockP.x)*exp(-max(st,0.)*4.5)*step(0.,st)*uShockP.y; vec3 c=floor(position*1.7); transformed+=k*vec3(sin(st*47.+c.x*2.1+c.z),sin(st*53.+c.y*1.7+c.x)*.7,sin(st*41.+c.z*2.7)); }',
    fragHead: 'varying vec2 vPm;',
    fragAlbedo: `if(vLayer>${CUT.toFixed(1)}){ float m=max(alb.r,alb.g); if(m<.03) discard; alb.rgb*=clamp(.085/m,1.,1.5); } if(abs(vLayer-${LAYERS.sheet_veh}.)<.5&&max(alb.r,alb.b)<.0025) discard; emis+=max(vPm.x,0.); ao*=vPm.y; if(vPm.x<-.5) alb.rgb=vec3(.02);`,
    fragLight: SHINE,
  });
  const m = (partMesh.mesh = new THREE.Mesh(g, partMesh.mat));
  m.frustumCulled = false;
  m.renderOrder = 1;
  const s = (partMesh.shadow = new THREE.Mesh(g2, partMesh.mat));
  s.frustumCulled = false;
  s.layers.set(2);
  s.userData.shadowMat = shadowMat();
  partMesh.order = Array.from({ length: parts.props.length }, (_, i) => i);
  partMesh.key = new Float32Array(parts.props.length);
  partMesh.dirty = partMesh.sdirty = true;
  return partMesh;
}
// only faces that can be seen from within `m` metres of (x,y,z); halves index size and triangles
let under = false; // also the undersides: a polished floor shows them
const FA = [2, 2, 0, 0, 1, 1],
  FS = [1, -1, 1, -1, 1, -1];
export function wrSee(I, o, k, x, y, z, m) {
  if (parts.round[k]) return wrRound(I, o, k, x, y, z, m);
  const B = parts.B,
    b = k * 9,
    c = k * 3,
    H = parts.h,
    dx = x - parts.c[c],
    dy = y - parts.c[c + 1],
    dz = z - parts.c[c + 2];
  let v = parts.v0[k];
  for (let f = 0; f < 6; f++, v += 4) {
    const a = FA[f],
      j = b + a * 3;
    if ((dx * B[j] + dy * B[j + 1] + dz * B[j + 2]) * FS[f] < H[c + a] - m && !(under && B[j + 1] * FS[f] < -0.5)) continue;
    I[o] = v;
    I[o + 1] = v + 1;
    I[o + 2] = v + 2;
    I[o + 3] = v;
    I[o + 4] = v + 2;
    I[o + 5] = v + 3;
    o += 6;
  }
  return o;
}
function wrSun(I, o, k, s) {
  if (parts.round[k]) return wrRound(I, o, k, s.x, s.y, s.z, 0, true);
  const B = parts.B,
    b = k * 9;
  let v = parts.v0[k];
  for (let f = 0; f < 6; f++, v += 4) {
    const j = b + FA[f] * 3;
    if ((s.x * B[j] + s.y * B[j + 1] + s.z * B[j + 2]) * FS[f] <= 0.01) continue;
    I[o] = v;
    I[o + 1] = v + 1;
    I[o + 2] = v + 2;
    I[o + 3] = v;
    I[o + 4] = v + 2;
    I[o + 5] = v + 3;
    o += 6;
  }
  return o;
}
export function updatePartMesh(cam) {
  const S = parts,
    pm = partMesh;
  if (!pm.mesh) return;
  if (pm.sdirty) {
    pm.sdirty = false;
    touch();
    const a = pm.shadow.geometry.index;
    let o = 0;
    for (let i = 0; i < S.n; i++) if (S.alive[i] && S.lod[i] > 0.12 && S.c[i * 3 + 1] > -0.4) o = wrSun(a.array, o, i, U.uSunDir.value);
    pm.shadow.geometry.setDrawRange(0, o);
    a.clearUpdateRanges();
    a.addUpdateRange(0, o);
    a.needsUpdate = true;
  }
  const dx = cam.x - pm.lx,
    dy = cam.y - pm.ly,
    dz = cam.z - pm.lz;
  if (!pm.dirty && dx * dx + dy * dy + dz * dz < 1.7) return;
  pm.dirty = false;
  under = !!(G.map?.mirror && G.q?.mirror);
  pm.lx = cam.x;
  pm.ly = cam.y;
  pm.lz = cam.z;
  const key = pm.key,
    P = S.props;
  for (let i = 0; i < P.length; i++) {
    const p = P[i],
      a = p.x - cam.x,
      b = p.y - cam.y,
      c = p.z - cam.z;
    key[i] = Math.sqrt(a * a + b * b + c * c) - p.r;
  }
  pm.order.sort((a, b) => key[a] - key[b]);
  const a = pm.mesh.geometry.index,
    I = a.array,
    q = G.q?.props ?? 1;
  let o = 0;
  for (const i of pm.order) {
    const p = P[i];
    if (!p.alive) continue;
    const lim = (key[i] - 7 * q) / (62 * q);
    for (let k = p.first, e = p.first + p.count; k < e; k++) if (S.alive[k] && S.lod[k] > lim) o = wrSee(I, o, k, cam.x, cam.y, cam.z, 1.35);
  }
  pm.mesh.geometry.setDrawRange(0, o);
  a.clearUpdateRanges();
  a.addUpdateRange(0, o);
  a.needsUpdate = true;
}
/** the same boxes and cylinders as a thing of its own, about its own origin: for what is not nailed to the building (src/sandbox). list: parts as
 *  src/house/props.js makes them. Also says where each part is: c centre, h half sizes, B its axes, 9 numbers a part */
export function detached(list, L, surfOf) {
  const S = parts,
    keep = { ...S };
  try {
    const vb = buildParts([{ id: 'x', type: 'x', pos: [0, 0, 0], yaw: 0, parts: list }], L, surfOf),
      I = [];
    for (let k = 0; k < S.n; k++) {
      const v = S.v0[k];
      if (!S.round[k]) for (let f = 0; f < 6; f++) I.push(v + f * 4, v + f * 4 + 1, v + f * 4 + 2, v + f * 4, v + f * 4 + 2, v + f * 4 + 3);
      else {
        const N = (S.v0[k + 1] - v) / 3;
        for (let j = 0; j < N; j++) {
          const n = (j + 1) % N;
          I.push(v + j, v + n, v + N + n, v + j, v + N + n, v + N + j);
        }
        for (let j = 1; j < N - 1; j++) I.push(v + N * 2, v + N * 2 + j, v + N * 2 + 1 + j, v, v + j + 1, v + j);
      }
    }
    const ib = new THREE.InterleavedBuffer(vb, PS),
      g = new THREE.BufferGeometry(),
      A = (nm, s, o) => g.setAttribute(nm, new THREE.InterleavedBufferAttribute(ib, s, o));
    A('position', 3, 0);
    A('normal', 3, 3);
    A('uv', 2, 6);
    A('layer', 1, 8);
    A('pm', 2, 9);
    g.setIndex(I);
    return { geometry: g, c: S.c, h: S.h, B: S.B, round: S.round };
  } finally {
    for (const k in S) if (!(k in keep)) delete S[k];
    Object.assign(S, keep);
  }
}
const SHINE =
  /* em: -1, a mirror: a room out of focus, as deep as most of them are. Where the look meets its far wall, floor or ceiling, the light is what is
     really there; what stands along the wall (a door, a picture, a lamp) is made up. It slides as one walks past, which is what the eye checks */
  `if(vPm.x<-.5){ vec3 rf=reflect(-V,n), sd=normalize(vec3(n.z,0.,-n.x)+1e-4); float fl=floor(vW.y/3.)*3., y0=vW.y-fl, fw=max(dot(rf,n),.12);
    float tw=4.6/fw, tv=rf.y<0.?-y0/min(rf.y,-1e-3):(2.72-y0)/max(rf.y,1e-3), t=min(tw,tv); vec3 q=vW+rf*t; float s=dot(q,sd), h=q.y-fl, b=.03+t*.006;
    vec3 wl=mix(vec3(.62,.53,.42),vec3(.80,.73,.62),smoothstep(.90-b,.90+b,h)); float a=fract(s/2.6)*2.6;
    wl*=1.-.72*smoothstep(.35-b,.35+b,a)*smoothstep(1.3+b,1.3-b,a)*smoothstep(2.1+b,2.1-b,h);
    float pc=smoothstep(1.62-b,1.62+b,a)*smoothstep(2.28+b,2.28-b,a)*smoothstep(1.1-b,1.1+b,h)*smoothstep(1.95+b,1.95-b,h); wl=mix(wl,vec3(.20,.13,.07),pc*.8);
    vec3 m=tw<tv?wl:rf.y<0.?vec3(.40,.30,.21)*(1.-.45*smoothstep(.2,.8,sin(q.x*2.1)*sin(q.z*2.3))):vec3(.84,.79,.70);
    vec3 e=gridAll(vW+rf*min(t*.85,4.2),-rf); float lp=exp(-dot(vec2(a-1.95,h-2.2),vec2(a-1.95,h-2.2))*60.)*step(tw,tv);
    c=e*m*1.1+lp*vec3(1.1,.72,.36)*(.25+e)+c*.3; }
  ` +
  // polished brass (the estate): a room in it, bright above, dark at the horizon, warm below
  'if(gMetal>.9){ vec3 rf=reflect(-V,n); float u=rf.y, b=.30+1.35*smoothstep(.05,.55,u)-.55*smoothstep(.6,1.,u)+.35*smoothstep(-.1,-.7,u)+.55*pow(max(1.-abs(dot(n,V)),0.),3.); b+=.9*smoothstep(.80,.97,sin(rf.x*5.+rf.z*3.7+vW.x*.6+vW.z*.6))*smoothstep(-.1,.4,u); c*=b*1.25; }';
/** what such things are painted with */
export const partShade = {
  gloss: 0.16,
  vertHead: 'attribute vec2 pm; varying vec2 vPm;',
  vertBody: 'vPm=pm;',
  fragHead: 'varying vec2 vPm;',
  fragAlbedo: `if(vLayer>${CUT.toFixed(1)}){ float m=max(alb.r,alb.g); if(m<.03) discard; alb.rgb*=clamp(.085/m,1.,1.5); } if(abs(vLayer-${LAYERS.sheet_veh}.)<.5&&max(alb.r,alb.b)<.0025) discard; emis+=max(vPm.x,0.); ao*=vPm.y; if(vPm.x<-.5) alb.rgb=vec3(.02);`,
    fragLight: SHINE,
};
