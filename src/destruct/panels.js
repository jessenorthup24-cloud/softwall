// Panel objects: geometry, masks, framing (studs/joists/rafters), coarse cells, structural islands.
import { atlas, sample, fill, TX, CELL } from './mask.js';
import { writeQuad, STRIDE } from './skins.js';
export const OUTER = new Set(['brick', 'siding', 'stone', 'stucco']);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/* how a material reacts. r entry radius, x exit radius, soft/amt = crack band, loss = energy taken, wear: >0 means bullets only add this much damage per hit until it is through */
export const RES = {
  drywall: { r: 0.017, x: 0.04, soft: 0.085, amt: 74, loss: 0.06, blast: 1, core: 'gypsum', back: 'gypsum', thick: 0.026, rough: 0.012, cap: 1 },
  wood: { r: 0.015, x: 0.034, soft: 0.06, amt: 52, loss: 0.12, blast: 0.78, core: 'osb', back: 'osb', thick: 0.045, rough: 0.012, cap: 1 },
  siding: { r: 0, x: 0.03, soft: 0.1, amt: 60, loss: 0.2, wear: 100, blast: 0.66, core: 'osb', back: 'osb', thick: 0.05, rough: 0.012, cap: 1 },
  brick: {
    r: 0,
    x: 0.06,
    soft: 0.14,
    amt: 40,
    loss: 0.45,
    wear: 15,
    blast: 0.55,
    core: 'brick_core',
    back: 'brick_core',
    thick: 0.11,
    rough: 0.02,
    cap: 1,
  },
  tile: { r: 0.03, x: 0.03, soft: 0.07, amt: 80, loss: 0.14, blast: 0.75, core: 'osb', back: 'osb', thick: 0.045, rough: 0.02, cap: 1 },
  metal: { r: 0.012, x: 0.018, soft: 0.02, amt: 40, loss: 0.14, blast: 0.8, core: null, back: null, thick: 0.012, rough: 0.004, cap: 1 },
};
export function buildPanel(def, i, L, surfOf, levelY) {
  const u = def.u,
    v = def.v,
    n = cross(u, v),
    p = {
      i,
      id: def.id,
      def,
      kind: def.kind,
      type: def.type,
      O: def.origin,
      U: u,
      V: v,
      N: n,
      w: def.w,
      h: def.h,
      t: def.t,
      hw: def.t / 2,
      perm: def.type === 'ground' || def.type === 'concrete',
      wall: def.kind === 'wall',
      flat: def.kind !== 'wall' && Math.abs(n[1]) > 0.999,
      slope: def.kind !== 'wall' && Math.abs(n[1]) <= 0.999,
      damaged: false,
      check: false,
      topFree: false,
      steel: null,
      openings: [],
      lines: [],
      parts: [],
      q: [[], [], []], // side A, side B, cut edges
      version: 0,
      level: def.level ?? 0,
      topSup: true,
      baseSup: true,
      carries: [],
      feet: null,
    };
  p.upSide = p.wall ? -1 : n[1] > 0 ? 0 : 1; // which side is walkable
  p.C = [0, 1, 2].map(k => p.O[k] + (u[k] * p.w) / 2 + (v[k] * p.h) / 2);
  p.rad = Math.hypot(p.w, p.h) / 2 + p.hw;
  p.min = [1e9, 1e9, 1e9];
  p.max = [-1e9, -1e9, -1e9];
  for (const a of [0, p.w])
    for (const b of [0, p.h])
      for (const c of [-p.hw, p.hw])
        for (let k = 0; k < 3; k++) {
          const x = p.O[k] + u[k] * a + v[k] * b + n[k] * c;
          p.min[k] = Math.min(p.min[k], x);
          p.max[k] = Math.max(p.max[k], x);
        }
  p.dO = dot(p.O, n);
  p.skin = [def.matA, def.matB].map((mat, s) => {
    let k;
    const sf = surfOf(mat);
    if (def.type === 'exterior') k = mat === 'siding' ? 'siding' : OUTER.has(mat) || mat === 'brick_in' ? 'brick' : sf === 'metal' ? 'metal' : 'drywall';
    else if (p.wall) k = sf === 'metal' ? 'metal' : 'drywall';
    else if (def.type === 'roof') k = s === p.upSide ? 'tile' : 'wood';
    else k = sf === 'metal' ? 'metal' : s === p.upSide ? 'wood' : 'drywall';
    const r = RES[k];
    let surface = sf || (k === 'siding' ? 'wood' : k);
    if (k === 'drywall' && surface !== 'tile') surface = 'drywall';
    if (k === 'brick' && surface !== 'concrete') surface = 'brick';
    if (!p.wall && mat === 'insulation') surface = 'fabric';
    if (p.perm && sf) surface = sf;
    return { mat, layer: L(mat), res: r, kind: k, core: L(r.core || mat), back: L(r.back || mat), thick: Math.min(r.thick, p.t * 0.42), surface };
  });
  p.cols = Math.round(p.w * TX);
  p.rows = Math.ceil(p.h * TX - 1e-6);
  p.gw = Math.ceil(p.w / CELL - 1e-6);
  p.gh = Math.ceil(p.h / CELL - 1e-6);
  p.s = atlas.surf(p.perm ? 1 : p.cols, p.perm ? 1 : p.rows);
  p.block = new Uint8Array(p.gw * p.gh);
  for (const o of def.openings || [])
    p.openings.push({
      id: o.id,
      kind: o.kind,
      def: o,
      p,
      u0: o.x,
      v0: o.y,
      u1: o.x + o.w,
      v1: o.y + o.h,
      w: o.w,
      h: o.h,
      glass: null,
      barr: null,
      hatch: null,
      covered: o.kind === 'hatch',
    });
  p.baseY = p.wall ? (def.level != null && levelY[def.level] != null ? levelY[def.level] : p.O[1]) : 0;
  if (!p.perm) buildFrame(p);
  return p;
}
// rects of the skin with openings cut out
export function rects(p) {
  const us = [...new Set([0, p.w, ...p.openings.flatMap(o => [o.u0, o.u1])])].filter(x => x >= 0 && x <= p.w).sort((a, b) => a - b),
    out = [];
  for (let i = 0; i + 1 < us.length; i++) {
    const a = us[i],
      b = us[i + 1],
      m = (a + b) / 2,
      cv = p.openings.filter(o => m > o.u0 && m < o.u1).sort((x, y) => x.v0 - y.v0);
    let y = 0;
    for (const o of cv) {
      if (o.v0 > y + 1e-6) out.push([a, y, b, o.v0]);
      y = Math.max(y, o.v1);
    }
    if (y < p.h - 1e-6) out.push([a, y, b, p.h]);
  }
  return out;
}
export function emitPanel(p, vb, wallsNear) {
  const R = rects(p);
  for (let s = 0; s < 2; s++) {
    // the ceiling may end halfway along a wall: each stretch gets the corner shadow it has
    const cut = [];
    let was = null;
    if (p.wall)
      for (let u = 0.375; u < p.w - 0.3; u += 0.25) {
        const f = cornerFlags(p, wallsNear, u)[s],
          t = f[2] + ',' + f[3];
        if (was !== null && t !== was) cut.push(u - 0.125);
        was = t;
      }
    const k = p.skin[s],
      side = s ? -1 : 1,
      m = {
        s: p.perm ? null : p.s,
        ch: s,
        layer: k.layer,
        core: k.core,
        back: k.back,
        thick: k.thick,
        eao: null,
        uvx: dot(p.O, p.U) / 2,
        uvy: p.wall ? (p.O[1] - p.baseY) / 2 : dot(p.O, p.V) / 2,
      };
    for (const r of R) {
      const us = [r[0], ...cut.filter(u => u > r[0] + 0.01 && u < r[2] - 0.01), r[2]];
      for (let i = 0; i + 1 < us.length; i++) {
        const q = vb.alloc();
        p.q[s].push(q);
        m.eao = cornerFlags(p, wallsNear, cut.length ? Math.min(p.w - 0.375, Math.max(0.375, (us[i] + us[i + 1]) / 2)) : undefined)[s];
        writeQuad(vb, q, p.O, p.U, p.V, p.N, p.hw * side, side, us[i], r[1], us[i + 1], r[3], m, p.w, p.h);
      }
    }
  }
}
// is the point inside this wall or floor (not in one of its openings)
function within(q, x, y, z, e = 0.001) {
  if (x < q.min[0] - e || x > q.max[0] + e || y < q.min[1] - e || y > q.max[1] + e || z < q.min[2] - e || z > q.max[2] + e) return false;
  const d = [x - q.O[0], y - q.O[1], z - q.O[2]],
    a = dot(d, q.U),
    b = dot(d, q.V);
  return a > -e && a < q.w + e && b > -e && b < q.h + e && Math.abs(dot(d, q.N)) < q.hw + e && !q.openings.some(o => !o.covered && a > o.u0 && a < o.u1 && b > o.v0 && b < o.v1);
}
/* A panel is two skins with timber between them. Where it ends in the open (a floor at a stairwell, the top of a half wall) nothing closed it, and
   one looked in between the skins and out through the far one. Every such stretch of edge gets a board. It goes when the panel there goes.
   No board may lie in the same plane as another surface (the top of a cellar wall is level with the floor in the doorway above it): the two would
   flicker through each other. There the board is left out, or sunk under a floor that can be blown away. earth(x, z): is there ground at y=0 */
const SUNK = 0.03;
export function emitEdges(p, vb, all, layerOf, earth = () => false) {
  if (p.type === 'ground' || p.kind === 'roof') return;
  const near = all.filter(q => q !== p && [0, 1, 2].every(k => q.min[k] < p.max[k] + 0.3 && q.max[k] > p.min[k] - 0.3)),
    solid = (x, y, z) => near.some(q => within(q, x, y, z)),
    layer = p.wall && p.type !== 'soft' ? (p.skin.find(k => OUTER.has(k.mat)) || p.skin[0]).layer : layerOf('wood_white'),
    P = [0, 0, 0];
  for (let k = 0; k < 4; k++) {
    const alongV = k < 2,
      A = alongV ? p.V : p.U,
      out = (alongV ? p.U : p.V).map(x => (k & 1 ? x : -x)),
      len = alongV ? p.h : p.w,
      far = k & 1 ? (alongV ? p.w : p.h) : 0,
      base = [0, 1, 2].map(i => p.O[i] + (alongV ? p.U : p.V)[i] * far),
      at = (s, w, o) => {
        for (let i = 0; i < 3; i++) P[i] = base[i] + A[i] * s + p.N[i] * w + out[i] * o;
        return P;
      },
      n = Math.max(1, Math.round(len / 0.125)),
      // the edge in cells of 12.5 cm, cut where a neighbour begins or ends, so that a cell is either covered or not
      cutsOf = (D, o, a, b, m) => {
        const c = new Set(Array.from({ length: m + 1 }, (_, i) => a + ((b - a) * i) / m));
        for (const q of near) for (const x of [q.min, q.max]) c.add(Math.abs(D[0]) > 0.9 ? x[0] - o[0] : Math.abs(D[1]) > 0.9 ? x[1] - o[1] : x[2] - o[2]);
        const l = [...c].filter(x => x >= a - 1e-6 && x <= b + 1e-6).sort((x, y) => x - y);
        return l.filter((x, i) => !i || x - l[i - 1] > 1e-4);
      },
      S = cutsOf(A, base, 0, len, n),
      W = cutsOf(p.N, base, -p.hw, p.hw, 2),
      // 0 nothing else in this plane, 1 something that stays, 2 a floor that can break
      cover = (s, w) => {
        let c = 0;
        for (const q of near) {
          if (!within(q, ...at(s, w, -0.01)) || within(q, ...at(s, w, 0.02))) continue;
          if (Math.abs(dot(q.N, out)) > 0.5) c = q.perm || c === 1 ? 1 : 2;
          else if (q.i < p.i && (q.wall || !p.wall)) c = 1; // both have a board here: one is enough
        }
        if (!c && out[1] > 0.5 && Math.abs(base[1]) < 0.01 && (at(s, w, 0), earth(P[0], P[2]))) c = 1;
        return c;
      },
      runs = [];
    for (let i = 0; i + 1 < S.length; i++) {
      const s = (S[i] + S[i + 1]) / 2;
      // an opening that reaches the edge has a frame of its own
      const open = p.openings.some(
        o => (alongV ? s > o.v0 && s < o.v1 : s > o.u0 && s < o.u1) && (k === 0 ? o.u0 < 0.01 : k === 1 ? o.u1 > p.w - 0.01 : k === 2 ? o.v0 < 0.01 : o.v1 > p.h - 0.01),
      );
      let ext = 0;
      if (open || [-0.96, -0.6, 0, 0.6, 0.96].every(w => solid(...at(s, w * p.hw, 0.02)))) {
        runs.push(null);
        continue;
      }
      // a floor between a wall above and a wall below: the board lies flush with them, or it would leave a slot
      if (!p.wall) while (ext < 0.14 && solid(...at(s, p.hw + 0.03, ext + 0.01)) && solid(...at(s, -p.hw - 0.03, ext + 0.01))) ext += 0.02;
      if (ext > 0.13) ext = 0; // that wall runs away from the edge, not along it
      const r = runs[runs.length - 1],
        e = Math.round(ext * 50) / 50,
        c = W.slice(1).map((w, j) => (e ? 0 : cover(s, (w + W[j]) / 2)));
      if (r && Math.abs(r.e - e) < 0.001 && r.c.join() === c.join()) r.b = S[i + 1];
      else runs.push({ a: S[i], b: S[i + 1], e, c });
    }
    const quad = (a, b, O, V, v1, lay) => {
      const c = cross(A, V),
        side = lay.dir * dot(c, lay.n) > 0 ? 1 : -1,
        q = vb.alloc();
      if (q < 0) return;
      p.q[2].push(q);
      const m = { s: p.perm ? null : p.s, ch: 2, layer: lay.l, core: lay.l, back: lay.l, thick: 0.001, eao: null, uvx: dot(O, A) / 2, uvy: 0 };
      writeQuad(vb, q, O, A, V, c, 0, side, a, 0, b, v1, m, 0, 0);
      if (p.perm) return;
      // it lives and dies with the last bit of skin beside it
      const us = side > 0 ? [a, b, b, a] : [b, a, a, b],
        f = Math.min(Math.max(far * TX, 1.5), (alongV ? p.cols : p.rows) - 1.5);
      for (let j = 0; j < 4; j++) {
        const o = (q * 4 + j) * STRIDE;
        vb.a[o + 13] = p.s.ax + (alongV ? f : us[j] * TX);
        vb.a[o + 14] = p.s.ay + (alongV ? us[j] * TX : f);
      }
    };
    for (const r of runs)
      if (r) {
        for (let j = 0; j < r.c.length; j++) {
          let m = j;
          while (m + 1 < r.c.length && r.c[m + 1] === r.c[j]) m++;
          if (r.c[j] !== 1) quad(r.a, r.b, [...at(0, W[j], r.c[j] ? -SUNK : r.e)], p.N, W[m + 1] - W[j], { l: layer, n: out, dir: 1 });
          j = m;
        }
        if (r.e)
          for (const s of [1, -1]) quad(r.a, r.b, [...at(0, p.hw * s, 0)], out, r.e, { l: p.skin[s > 0 ? 0 : 1].layer, n: p.N, dir: s });
      }
  }
}
function cornerFlags(p, all, mid = p.w * 0.5) {
  // +9 where nothing meets that edge on that side
  const F = [
      [9, 9, 9, 9],
      [9, 9, 9, 9],
    ],
    pt = (u, v, w) => [0, 1, 2].map(k => p.O[k] + p.U[k] * u + p.V[k] * v + p.N[k] * w),
    inside = (q, x) => {
      const d = [0, 1, 2].map(k => x[k] - q.O[k]),
        a = dot(d, q.U),
        b = dot(d, q.V),
        c = dot(d, q.N);
      return a > -0.02 && a < q.w + 0.02 && b > -0.02 && b < q.h + 0.02 && Math.abs(c) < q.hw + 0.06;
    };
  for (let s = 0; s < 2; s++) {
    const w = (s ? -1 : 1) * (p.hw + 0.3),
      e = 0.0,
      T = [pt(e, p.h * 0.5, w), pt(p.w - e, p.h * 0.5, w), pt(mid, e, w), pt(mid, p.h - e, w)];
    for (let k = 0; k < 4; k++)
      for (const q of all) {
        if (q === p) continue;
        if (Math.abs(dot(q.N, p.N)) > 0.5) continue;
        if (inside(q, T[k])) {
          F[s][k] = !p.wall || k < 2 ? -q.hw + 0.01 : k === 2 ? -Math.max(0, q.C[1] + q.hw - p.O[1]) : -Math.max(0, p.O[1] + p.h - q.C[1] + q.hw);
          break;
        }
      }
  }
  return F;
}
// ---- framing. A line = a run of timber made of segments that break one by one.
function buildFrame(p) {
  const A = p.skin[0].thick,
    B = p.skin[1].thick,
    w1 = p.hw - A,
    w0 = -p.hw + B;
  p.fw = (w0 + w1) / 2;
  p.fh = Math.max(0.01, (w1 - w0) / 2 - 0.002);
  const add = (ax, c, a0, a1, half, s0 = true, s1 = true, wide = 0.0225) => {
    if (a1 - a0 < 0.03) return;
    const n = Math.max(1, Math.round((a1 - a0) / 0.42));
    p.lines.push({ ax, c, a0, a1, n, seg: (a1 - a0) / n, hp: new Float32Array(n).fill(1), alive: n, s0, s1, half: wide });
  };
  if (p.wall) {
    const e = 0.0225,
      cs = new Set();
    const nS = Math.max(1, Math.round(p.w / 0.5));
    for (let i = 0; i <= nS; i++) cs.add(Math.min(p.w - e, Math.max(e, (i * p.w) / nS)));
    for (const o of p.openings) {
      cs.add(o.u0 - e);
      cs.add(o.u1 + e);
    }
    const list = [...cs].filter(c => c > 0 && c < p.w).sort((a, b) => a - b),
      keep = [];
    for (const c of list) {
      const edge = p.openings.some(o => Math.abs(c - o.u0) < 0.05 || Math.abs(c - o.u1) < 0.05);
      if (!edge && list.some(d => d !== c && Math.abs(d - c) < 0.12 && p.openings.some(o => Math.abs(d - o.u0) < 0.05 || Math.abs(d - o.u1) < 0.05)))
        continue;
      keep.push(c);
    }
    for (const c of keep) {
      const ops = p.openings.filter(o => c > o.u0 && c < o.u1).sort((x, y) => x.v0 - y.v0);
      let y = 0.045;
      for (const o of ops) {
        add(0, c, y, o.v0 - 0.045);
        y = o.v1 + 0.045;
      }
      add(0, c, y, p.h - 0.045);
    }
    const run = (v, a, b) => {
      let x = a;
      for (const o of p.openings.filter(o => v > o.v0 - 0.01 && v < o.v1 + 0.01).sort((q, r) => q.u0 - r.u0)) {
        add(1, v, x, o.u0);
        x = o.u1;
      }
      add(1, v, x, b);
    };
    run(0.0225, 0, p.w);
    run(p.h - 0.0225, 0, p.w);
    for (const o of p.openings) {
      if (o.v0 > 0.1) add(1, o.v0 - 0.0225, o.u0, o.u1);
      if (o.v1 < p.h - 0.1) add(1, o.v1 + 0.0225, o.u0, o.u1);
    }
  } else {
    const along = p.type === 'roof' && p.slope ? 0 : p.w <= p.h ? 1 : 0,
      len = along ? p.w : p.h,
      wid = along ? p.h : p.w,
      nS = Math.max(1, Math.round(wid / 0.5));
    p.span = along;
    for (let i = 0; i <= nS; i++) {
      const c = Math.min(wid - 0.025, Math.max(0.025, (i * wid) / nS)),
        ops = p.openings.filter(o => (along ? c > o.v0 && c < o.v1 : c > o.u0 && c < o.u1));
      let x = 0.01;
      for (const o of ops) {
        add(along, c, x, (along ? o.u0 : o.v0) - 0.04, 0, true, true, 0.025);
        x = (along ? o.u1 : o.v1) + 0.04;
      }
      add(along, c, x, len - 0.01, 0, true, true, 0.025);
    }
    for (const o of p.openings)
      for (const e of along ? [o.u0 - 0.025, o.u1 + 0.025] : [o.v0 - 0.025, o.v1 + 0.025])
        add(along ? 0 : 1, e, along ? o.v0 : o.u0, along ? o.v1 : o.u1, 0, true, true, 0.025);
  }
  p.nCut = 0;
  p.nMain = p.lines.filter(l => (p.wall ? l.ax === 0 && l.a1 - l.a0 > p.h * 0.6 : l.ax === p.span)).length || 1;
}
export function resetPanel(p) {
  if (p.perm) return;
  const D = atlas.data;
  void D;
  fill(p.s, 0, 0, p.cols - 1, p.rows - 1, 0, 0);
  for (const o of p.openings) fill(p.s, Math.round(o.u0 * TX), Math.round(o.v0 * TX), Math.round(o.u1 * TX) - 1, Math.round(o.v1 * TX) - 1, 255, 255);
  for (const l of p.lines) {
    l.hp.fill(1);
    l.alive = l.n;
  }
  p.nCut = 0;
  p.topSup = p.baseSup = true;
  p.fell = false;
  p.damaged = false;
  p.check = false;
  cells(p, 0, 0, p.cols - 1, p.rows - 1);
}
// recompute coarse 12.5 cm cells touched by a texel rect. bit0 = side A solid, bit1 = side B solid
export function cells(p, x0, y0, x1, y1) {
  if (x1 < x0) return;
  const D = atlas.data,
    W2 = atlas.w * 2;
  x0 = Math.max(0, x0 >> 2);
  y0 = Math.max(0, y0 >> 2);
  x1 = Math.min(p.gw - 1, x1 >> 2);
  y1 = Math.min(p.gh - 1, y1 >> 2);
  for (let cy = y0; cy <= y1; cy++)
    for (let cx = x0; cx <= x1; cx++) {
      let a = 0,
        b = 0,
        n = 0;
      const ye = Math.min(p.rows, cy * 4 + 4),
        xe = Math.min(p.cols, cx * 4 + 4);
      for (let y = cy * 4; y < ye; y++)
        for (let x = cx * 4, i = p.s.off + y * W2 + x * 2; x < xe; x++, i += 2) {
          n++;
          if (D[i] < 128) a++;
          if (D[i + 1] < 128) b++;
        }
      const th = n * 0.42;
      p.block[cy * p.gw + cx] = (a > th ? 1 : 0) | (b > th ? 2 : 0);
    }
  p.version++;
}
export const inOpening = (p, u, v) => {
  for (let i = 0; i < p.openings.length; i++) {
    const o = p.openings[i];
    if (u > o.u0 && u < o.u1 && v > o.v0 && v < o.v1) return o;
  }
  return null;
};
export function skinSolid(p, ch, u, v) {
  if (p.gone || u < 0 || v < 0 || u > p.w || v > p.h) return false;
  if (!p.damaged) return p.openings.length ? !inOpening(p, u, v) : true;
  return sample(p.s, ch, u, v) < 127.5;
}
// ---- structure: which timber is still held up, which pieces of skin are cut loose
export function settleLines(p, onFall) {
  // drop unsupported segments. returns true if anything changed
  let any = false;
  const ratio = p.nCut / p.nMain;
  if (ratio > 0.62 && p.nMain > 2) p.topSup = false;
  if (p.wall && !p.baseSup) p.topSup = false;
  for (const l of p.lines) {
    if (l.alive === 0 || (l.alive === l.n && (p.baseSup || !p.wall))) continue;
    const maxC = p.wall ? 99 : p.topSup ? 3 : 1;
    let a = 0,
      b = l.n - 1;
    const s0 = l.s0 && (!p.wall || p.baseSup || (l.ax === 1 ? p.topSup : false)),
      s1 = l.s1 && (!p.wall || (l.ax === 0 ? p.topSup : p.baseSup || p.topSup));
    if (s0) while (a < l.n && l.hp[a] > 0) a++;
    if (s1) while (b >= 0 && l.hp[b] > 0) b--;
    const ka = Math.min(a, maxC),
      kb = Math.max(b, l.n - 1 - maxC); // segments [0,ka) and (kb,n) stay
    let i = ka;
    while (i <= kb) {
      if (l.hp[i] <= 0) {
        i++;
        continue;
      }
      let j = i;
      while (j + 1 <= kb && l.hp[j + 1] > 0) j++;
      for (let k = i; k <= j; k++) l.hp[k] = 0;
      l.alive -= j - i + 1;
      any = true;
      onFall(p, l, l.a0 + i * l.seg, l.a0 + (j + 1) * l.seg);
      i = j + 1;
    }
  }
  return any;
}
export function countCuts(p) {
  let c = 0;
  for (const l of p.lines) if (l.alive < l.n && (p.wall ? l.ax === 0 && l.a1 - l.a0 > p.h * 0.6 : l.ax === p.span)) c++;
  p.nCut = c;
}
const MAXG = 256 * 256,
  lab = new Uint8Array(MAXG),
  que = new Int32Array(MAXG),
  dist = new Uint8Array(MAXG);
export const comp = { n: 0, cells: new Int32Array(MAXG), x0: 0, y0: 0, x1: 0, y1: 0, gw: 0 };
/* half-resolution (1/16 m) flood fill from everything that still holds the skin (borders, timber). onPiece(p, ch, comp) for each loose island. */
export function islands(p, ch, onPiece) {
  const D = atlas.data,
    W2 = atlas.w * 2,
    gw = p.cols >> 1,
    gh = p.rows >> 1,
    N = gw * gh;
  if (N > MAXG) return 0;
  let base = p.s.off + ch,
    head = 0,
    tail = 0,
    solid = 0;
  for (let y = 0, k = 0; y < gh; y++) {
    let i = base + y * 2 * W2;
    for (let x = 0; x < gw; x++, k++, i += 4) {
      const s = D[i] < 128 && D[i + 2] < 128 && D[i + W2] < 128 && D[i + W2 + 2] < 128;
      lab[k] = s ? 1 : 0;
      if (s) solid++;
    }
  }
  if (!solid) return 0;
  const push = k => {
    if (lab[k] === 1) {
      lab[k] = 2;
      dist[k] = 0;
      que[tail++] = k;
    }
  };
  const top = p.wall ? !p.topFree && p.topSup : p.topSup,
    half = !p.wall && !p.topSup;
  const base0 = !p.wall || p.baseSup;
  for (let x = 0; x < gw; x++) {
    if (base0) push(x);
    if (top || half) push((gh - 1) * gw + x);
  }
  for (let y = 0; y < gh; y++) {
    if (!base0) break;
    if (p.wall && !p.topSup && y > gh * 0.5) break;
    push(y * gw);
    push(y * gw + gw - 1);
  }
  for (const l of p.lines) {
    if (!l.alive) continue;
    const c0 = Math.max(0, Math.floor((l.c - l.half - 0.005) * 16)),
      c1 = Math.min((l.ax ? gh : gw) - 1, Math.floor((l.c + l.half + 0.005) * 16));
    for (let s = 0; s < l.n; s++) {
      if (l.hp[s] <= 0) continue;
      const a = Math.max(0, Math.floor((l.a0 + s * l.seg) * 16)),
        b = Math.min((l.ax ? gw : gh) - 1, Math.floor((l.a0 + (s + 1) * l.seg) * 16 - 0.01));
      for (let c = c0; c <= c1; c++) for (let q = a; q <= b; q++) push(l.ax ? c * gw + q : q * gw + c);
    }
  }
  const maxD = p.wall ? (p.skin[ch].kind === 'brick' ? 26 : 15) : 9;
  let seen = tail;
  while (head < tail) {
    const k = que[head++],
      x = k % gw,
      y = (k / gw) | 0,
      d = dist[k] + 1;
    if (d > maxD) continue;
    if (x > 0 && lab[k - 1] === 1) {
      lab[k - 1] = 2;
      dist[k - 1] = d;
      que[tail++] = k - 1;
    }
    if (x < gw - 1 && lab[k + 1] === 1) {
      lab[k + 1] = 2;
      dist[k + 1] = d;
      que[tail++] = k + 1;
    }
    if (y > 0 && lab[k - gw] === 1) {
      lab[k - gw] = 2;
      dist[k - gw] = d;
      que[tail++] = k - gw;
    }
    if (y < gh - 1 && lab[k + gw] === 1) {
      lab[k + gw] = 2;
      dist[k + gw] = d;
      que[tail++] = k + gw;
    }
  }
  seen = tail;
  if (seen === solid) return 0;
  let pieces = 0;
  comp.gw = gw;
  for (let k0 = 0; k0 < N; k0++) {
    if (lab[k0] !== 1) continue;
    head = 0;
    tail = 0;
    lab[k0] = 3;
    que[tail++] = k0;
    let x0 = 1e9,
      y0 = 1e9,
      x1 = -1,
      y1 = -1;
    const ox = k0 % gw,
      oy = (k0 / gw) | 0;
    while (head < tail) {
      const k = que[head++],
        x = k % gw,
        y = (k / gw) | 0;
      comp.cells[head - 1] = k;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      const lim = (nx, ny) => nx >= ox - 15 && nx < ox + 15 && ny < oy + 28;
      if (x > 0 && lab[k - 1] === 1 && lim(x - 1, y)) {
        lab[k - 1] = 3;
        que[tail++] = k - 1;
      }
      if (x < gw - 1 && lab[k + 1] === 1 && lim(x + 1, y)) {
        lab[k + 1] = 3;
        que[tail++] = k + 1;
      }
      if (y > 0 && lab[k - gw] === 1) {
        lab[k - gw] = 3;
        que[tail++] = k - gw;
      }
      if (y < gh - 1 && lab[k + gw] === 1 && lim(x, y + 1)) {
        lab[k + gw] = 3;
        que[tail++] = k + gw;
      }
    }
    comp.n = tail;
    comp.x0 = x0;
    comp.y0 = y0;
    comp.x1 = x1;
    comp.y1 = y1;
    pieces++;
    onPiece(p, ch, comp);
    // erase it, plus fringe texels that touch nothing anchored
    for (let i = 0; i < tail; i++) {
      const k = comp.cells[i],
        x = k % gw,
        y = (k / gw) | 0;
      for (let yy = Math.max(0, y - 1); yy <= Math.min(gh - 1, y + 1); yy++)
        for (let xx = Math.max(0, x - 1); xx <= Math.min(gw - 1, x + 1); xx++) {
          const q = yy * gw + xx;
          if (q !== k) {
            if (lab[q] !== 0) continue;
            let near = false;
            for (let a = -1; a <= 1 && !near; a++)
              for (let b = -1; b <= 1; b++) {
                const X = xx + b,
                  Y = yy + a;
                if (X >= 0 && Y >= 0 && X < gw && Y < gh && lab[Y * gw + X] === 2) {
                  near = true;
                  break;
                }
              }
            if (near) continue;
          }
          const o = base + yy * 2 * W2 + xx * 4;
          D[o] = D[o + 2] = D[o + W2] = D[o + W2 + 2] = 255;
        }
    }
    const a = Math.max(0, x0 * 2 - 2),
      b = Math.max(0, y0 * 2 - 2),
      c = Math.min(p.cols - 1, x1 * 2 + 3),
      d = Math.min(p.rows - 1, y1 * 2 + 3);
    atlas.touch(p.s, a, b, c, d);
    cells(p, a, b, c, d);
  }
  return pieces;
}
