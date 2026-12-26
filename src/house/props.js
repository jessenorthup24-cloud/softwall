// Furniture of the Marlowe Lane house. Every prop is a list of boxes with a support tree, so it comes apart where it is hit.
// Local space: +Z is the front. "wall" props have their back at z=0. Heights are given from the bottom (y) of each box.
import { LAYER_SURFACE, SPRITES, SWATCH, spriteUV, swatchUV } from './layers.js';
import { rng } from '../core/ctx.js';
import { yardDesigns, placeYard } from './yard.js';
const HP = {
  wood: 45,
  metal: 90,
  glass: 6,
  fabric: 38,
  plastic: 24,
  paper: 14,
  electronics: 14,
  tile: 60,
  brick: 220,
  concrete: 220,
  grass: 10,
  dirt: 20,
  drywall: 30,
};
export class Build {
  constructor(type) {
    this.type = type;
    this.parts = [];
  }
  // x,z = centre, y = bottom. tex: layer name or '#swatch'. o: {p: parent, needs, min, f/t/r/l/bk/sd/a: sprite per face, rot, em, hp, solid, lamp, sf, grain}
  b(x, y, z, w, h, d, tex, o = {}) {
    const uv = [],
      bev = Math.max(w, h, d) < 0.62 && !o.flat;
    for (const [k, face] of [
      ['f', 'front'],
      ['bk', 'back'],
      ['r', 'right'],
      ['l', 'left'],
      ['t', 'top'],
      ['sd', 'sides'],
      ['a', 'all'],
    ])
      if (o[k]) uv.push(o[k][0] === '#' ? swatchUV(o[k].slice(1), face, bev) : spriteUV(o[k], face, o.cut));
    let t = tex;
    if (tex[0] === '#') {
      t = 'swatch';
      uv.push(swatchUV(tex.slice(1), 'all', bev));
    }
    const s = o.sf || (t === 'swatch' ? 'plastic' : LAYER_SURFACE[t]) || 'wood',
      big = Math.cbrt(w * h * d),
      q = {
        p: [x, y + h / 2, z],
        s: [w, h, d],
        tex: t,
        surface: s,
        hp: Math.round(o.hp ?? HP[s] * Math.min(1.8, 0.45 + big * 1.6)),
        parent: o.p ?? -1,
        solid: o.solid ?? this.solid ?? (Math.max(w, h, d) > 0.3 && big > 0.13),
      };
    if (uv.length) q.uv = uv.length > 1 ? uv : uv[0];
    if (o.rot) q.rot = o.rot;
    if (o.em) q.emissive = o.em;
    if (o.lamp) q.lamp = o.lamp;
    if (o.fine) q.fine = 1;
    if (o.round) q.round = o.round; // 'x' 'y' 'z': a cylinder along this side of the box. taper: how much narrower its + end is
    if (o.taper !== undefined) q.taper = o.taper;
    if (o.turn) q.turn = o.turn;
    if (o.needs) {
      q.needs = o.needs;
      q.minNeeds = o.min ?? Math.ceil(o.needs.length / 2);
    }
    if (o.grain ?? (h > w && h > d && s === 'wood')) q.grain = true;
    return this.parts.push(q) - 1;
  }
}
export const D = {}; // designs: D.name(build, ...args)
const F = 'fabric',
  WD = 'wood_dark',
  WL = 'wood_light',
  WW = 'wood_white',
  M = 'metal',
  MD = 'metal_dark';
const clump = (B, x, y, z, w, h, p, k = 3) => {
  for (let i = 0; i < k; i++)
    B.b(x + Math.cos(i * 2.1) * w * 0.12, y, z + Math.sin(i * 2.1) * w * 0.12, w, h, 0.02, 'leaves', {
      p,
      rot: [i % 2 ? 0.35 : -0.3, i * 1.05 + 0.3, 0],
      solid: false,
      fine: i > 1,
    });
};
const legs = (B, w, d, h, t, tex, z0 = 0, o) =>
  [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ].map(([a, b]) => B.b(a * (w / 2 - t), 0, z0 + b * (d / 2 - t), t, h, t, tex, { solid: false, ...o }));
// ───────── seating
D.sofa = (B, w = 2.1, tex = 'fabric_teal', pil = '#mustard') => {
  const b = B.b(0, 0.12, 0, w, 0.3, 0.9, tex, { sf: F });
  for (const x of [-1, 1]) for (const z of [-0.36, 0.36]) B.b(x * (w / 2 - 0.1), 0, z, 0.07, 0.12, 0.07, WD, { p: b, solid: false });
  const bk = B.b(0, 0.42, -0.34, w - 0.3, 0.45, 0.22, tex, { p: b });
  for (const x of [-1, 1]) {
    const a = B.b(x * (w / 2 - 0.09), 0.42, 0, 0.18, 0.2, 0.9, tex, { p: b });
    B.b(x * (w / 2 - 0.09), 0.62, 0.01, 0.2, 0.05, 0.9, tex, { p: a, solid: false });
  }
  const n = w > 1.7 ? 3 : 2,
    cw = (w - 0.36) / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 0.18 + cw * (i + 0.5);
    B.b(x, 0.42, 0.1, cw - 0.02, 0.14, 0.66, tex, { p: b, solid: false });
    B.b(x, 0.55, -0.2, cw - 0.03, 0.36, 0.14, tex, { p: bk, rot: [-0.14, 0, 0], solid: false });
  }
  B.b(-w / 2 + 0.36, 0.56, 0, 0.36, 0.34, 0.12, pil, { p: b, rot: [-0.35, 0.3, 0.1], sf: F, solid: false });
  B.b(w / 2 - 0.38, 0.56, 0.02, 0.34, 0.32, 0.12, 'fabric_linen', { p: b, rot: [-0.4, -0.25, -0.08], solid: false });
};
D.armchair = (B, tex = 'leather') => {
  const b = B.b(0, 0.14, 0, 0.82, 0.26, 0.78, tex);
  for (const x of [-1, 1]) for (const z of [-0.3, 0.3]) B.b(x * 0.34, 0, z, 0.06, 0.14, 0.06, WD, { p: b, solid: false });
  const k = B.b(0, 0.4, -0.31, 0.6, 0.58, 0.18, tex, { p: b, rot: [-0.1, 0, 0] });
  for (const x of [-1, 1]) B.b(x * 0.35, 0.4, 0.02, 0.15, 0.22, 0.74, tex, { p: b });
  B.b(0, 0.4, 0.06, 0.54, 0.13, 0.62, tex, { p: b, solid: false });
  B.b(0, 0.86, -0.34, 0.5, 0.14, 0.12, 'fabric_linen', { p: k, solid: false });
};
D.chair = (B, tex = WL, seat = '#brickred') => {
  const L = legs(B, 0.44, 0.44, 0.44, 0.045, tex),
    s = B.b(0, 0.44, 0, 0.45, 0.05, 0.45, tex, { needs: L, min: 3 });
  B.b(0, 0.49, 0.01, 0.4, 0.035, 0.38, seat, { p: s, sf: F, solid: false });
  const u = [-1, 1].map(x => B.b(x * 0.19, 0.49, -0.2, 0.045, 0.48, 0.04, tex, { p: s, solid: false }));
  B.b(0, 0.82, -0.2, 0.42, 0.12, 0.03, tex, { needs: u, min: 1, solid: false });
  B.b(0, 0.64, -0.2, 0.36, 0.05, 0.025, tex, { needs: u, min: 1, solid: false });
};
D.stool = B => {
  const L = legs(B, 0.32, 0.32, 0.66, 0.04, WD);
  B.b(0, 0.24, 0, 0.3, 0.03, 0.3, MD, { p: L[0], solid: false });
  const s = B.b(0, 0.66, 0, 0.36, 0.05, 0.36, WL, { needs: L, min: 2 });
  B.b(0, 0.71, 0, 0.32, 0.04, 0.32, 'leather', { p: s, solid: false });
};
D.office = B => {
  const c = B.b(0, 0.1, 0, 0.07, 0.34, 0.07, MD, { solid: false });
  B.b(0, 0.04, 0, 0.6, 0.05, 0.08, 'plastic_dark', { solid: false });
  B.b(0, 0.041, 0, 0.08, 0.05, 0.6, 'plastic_dark', { solid: false });
  const s = B.b(0, 0.44, 0, 0.5, 0.09, 0.5, 'leather', { p: c });
  const k = B.b(0, 0.6, -0.23, 0.46, 0.55, 0.08, 'leather', { p: s, rot: [-0.08, 0, 0] });
  B.b(0, 1.12, -0.26, 0.28, 0.14, 0.07, 'leather', { p: k, solid: false });
  for (const x of [-1, 1]) B.b(x * 0.27, 0.62, 0.02, 0.06, 0.04, 0.3, 'plastic_dark', { p: s, solid: false });
};
D.beanbag = (B, c = '#orange') => {
  const a = B.b(0, 0, 0, 0.8, 0.28, 0.8, c, { sf: F });
  const b = B.b(0, 0.28, -0.08, 0.64, 0.2, 0.58, c, { p: a, sf: F, rot: [0.1, 0.2, 0] });
  B.b(0, 0.46, -0.16, 0.36, 0.14, 0.34, c, { p: b, sf: F, solid: false });
};
D.bench = (B, w = 1.2) => {
  const L = [-1, 1].map(x => B.b(x * (w / 2 - 0.08), 0, 0, 0.06, 0.4, 0.34, WD));
  const s = B.b(0, 0.4, 0, w, 0.06, 0.38, WL, { needs: L, min: 2 });
  B.b(0, 0.46, 0, w - 0.1, 0.05, 0.34, 'fabric_mustard', { p: s, solid: false });
  B.b(0, 0.12, 0, w - 0.2, 0.04, 0.05, WD, { p: L[0], solid: false });
};
// ───────── tables
D.coffee = B => {
  const L = legs(B, 1.1, 0.6, 0.36, 0.06, WD),
    t = B.b(0, 0.36, 0, 1.15, 0.05, 0.62, WL, { needs: L, min: 3 });
  B.b(0, 0.12, 0, 1.0, 0.03, 0.5, WL, { needs: L, min: 2, solid: false });
  B.b(-0.3, 0.15, 0, 0.3, 0.07, 0.22, '#brickred', { p: 5, f: 'books_b', solid: false });
  B.b(-0.28, 0.41, 0.05, 0.3, 0.03, 0.22, '#denim', { p: t, rot: [0, 0.3, 0], solid: false });
  B.b(-0.27, 0.44, 0.05, 0.24, 0.025, 0.18, '#mustard', { p: t, rot: [0, 0.1, 0], solid: false });
  B.b(0.2, 0.41, -0.1, 0.09, 0.09, 0.09, '#white', { p: t, sf: 'tile', solid: false });
  B.b(0.34, 0.41, 0.08, 0.26, 0.05, 0.26, '#clay', { p: t, solid: false });
  B.b(0.34, 0.44, 0.08, 0.16, 0.08, 0.16, '#orange', { p: t, solid: false });
};
D.dining = (B, w = 1.9, d = 0.95) => {
  const L = legs(B, w, d, 0.7, 0.09, WD),
    t = B.b(0, 0.72, 0, w, 0.05, d, WD, { needs: L, min: 3 });
  B.b(0, 0.62, 0, w - 0.2, 0.1, d - 0.2, WD, { needs: L, min: 2, solid: false });
  B.b(0, 0.77, 0, w - 0.3, 0.008, 0.34, 'fabric_linen', { p: t, solid: false });
  for (const [x, z] of [
    [-0.6, 0.3],
    [0.05, 0.3],
    [0.65, 0.3],
    [-0.6, -0.3],
    [0.05, -0.3],
    [0.65, -0.3],
  ]) {
    B.b(x, 0.77, z, 0.24, 0.018, 0.24, '#snow', { p: t, sf: 'tile', solid: false });
    B.b(x + 0.18, 0.77, z * 0.7, 0.055, 0.1, 0.055, '#ice', { p: t, sf: 'glass', solid: false });
  }
  const v = B.b(0, 0.778, 0, 0.12, 0.2, 0.12, '#sea', { p: t, sf: 'tile', solid: false });
  for (const [x, z, r, c] of [
    [0.05, 0.03, 0.3, '#lemon'],
    [-0.06, 0.01, -0.35, '#rose'],
    [0.0, -0.05, 0.1, '#orange'],
  ]) {
    B.b(x, 0.95, z, 0.02, 0.2, 0.02, '#leaf', { p: v, rot: [0, 0, -r], solid: false });
    B.b(x * 2.1, 1.12, z, 0.1, 0.09, 0.1, c, { p: v, solid: false });
  }
  for (const x of [-0.42, 0.42]) {
    B.b(x, 0.778, 0, 0.05, 0.16, 0.05, '#brass', { p: t, sf: 'metal', solid: false });
    B.b(x, 0.938, 0, 0.025, 0.12, 0.025, '#snow', { p: t, solid: false });
  }
};
D.side = (B, tex = WL) => {
  const L = legs(B, 0.44, 0.44, 0.5, 0.04, tex),
    t = B.b(0, 0.5, 0, 0.46, 0.04, 0.46, tex, { needs: L, min: 3 });
  B.b(-0.08, 0.54, 0.08, 0.2, 0.03, 0.15, '#plum', { p: t, rot: [0, 0.4, 0], solid: false });
  B.b(0.12, 0.54, -0.08, 0.08, 0.1, 0.08, '#orange', { p: t, sf: 'tile', solid: false });
};
D.nightstand = (B, lamp) => {
  const c = B.b(0, 0.08, 0.2, 0.46, 0.46, 0.38, WD, { f: 'chest' });
  for (const x of [-1, 1]) B.b(x * 0.18, 0, 0.2, 0.05, 0.08, 0.3, WD, { p: c, solid: false });
  B.b(0, 0.54, 0.2, 0.5, 0.03, 0.42, WD, { p: c, solid: false });
  if (lamp) tl(B, 0.05, 0.57, 0.18, c, lamp);
  B.b(-0.14, 0.57, 0.26, 0.13, 0.04, 0.18, '#teal', { p: c, solid: false });
};
// fabric shade: three stacked rings that taper, a glowing core and a dark top ring
const shade = (B, x, y, z, w, h, p, lamp, c = '#lampshade', em = 0.95) => {
  const k = B.b(x, y, z, w, h * 0.34, w, c, { p, sf: F, em, lamp, solid: false });
  B.b(x, y + h * 0.33, z, w * 0.84, h * 0.34, w * 0.84, c, { p: k, sf: F, em: em * 0.8, solid: false });
  B.b(x, y + h * 0.66, z, w * 0.66, h * 0.34, w * 0.66, c, { p: k, sf: F, em: em * 0.55, solid: false });
  B.b(x, y - 0.012, z, w * 1.05, 0.022, w * 1.05, '#brass', { p: k, sf: 'metal', solid: false });
  B.b(x, y - 0.02, z, w * 0.45, 0.02, w * 0.45, '#glowwarm', { p: k, em: 3, solid: false });
  return k;
};
const tl = (B, x, y, z, p, lamp, c = '#clay') => {
  const b = B.b(x, y, z, 0.15, 0.03, 0.15, '#brass', { p, sf: 'metal', solid: false }),
    v = B.b(x, y + 0.03, z, 0.12, 0.1, 0.12, c, { p: b, sf: 'tile', rot: [0, 0.5, 0], solid: false });
  B.b(x, y + 0.12, z, 0.07, 0.07, 0.07, c, { p: v, sf: 'tile', solid: false });
  shade(B, x, y + 0.21, z, 0.27, 0.19, v, lamp);
};
D.floorlamp = (B, lamp) => {
  const b = B.b(0, 0, 0, 0.32, 0.03, 0.32, MD, { solid: false });
  B.b(0, 0.03, 0, 0.2, 0.03, 0.2, '#brass', { p: b, sf: 'metal', solid: false });
  const s = B.b(0, 0.04, 0, 0.035, 1.42, 0.035, '#brass', { p: b, sf: 'metal', solid: false });
  B.b(0, 0.7, 0, 0.055, 0.06, 0.055, '#brass', { p: s, sf: 'metal', solid: false });
  shade(B, 0, 1.4, 0, 0.44, 0.3, s, lamp);
  B.b(0.12, 1.28, 0, 0.008, 0.12, 0.008, '#brass', { p: s, solid: false });
};
D.desk = (B, w = 1.5, lamp) => {
  const a = B.b(-w / 2 + 0.24, 0, 0.36, 0.44, 0.7, 0.64, WD, { f: 'chest' }),
    b = B.b(w / 2 - 0.04, 0, 0.36, 0.05, 0.7, 0.62, WD);
  const t = B.b(0, 0.7, 0.36, w, 0.05, 0.74, WD, { needs: [a, b], min: 2 });
  B.b(0.15, 0.4, 0.06, w - 0.6, 0.28, 0.03, WD, { needs: [a, b], min: 1 });
  const st = B.b(0.12, 0.75, 0.2, 0.22, 0.02, 0.16, 'plastic_dark', { p: t, solid: false }),
    nk = B.b(0.12, 0.77, 0.17, 0.05, 0.12, 0.03, 'plastic_dark', { p: st, solid: false });
  B.b(0.12, 0.86, 0.19, 0.58, 0.35, 0.03, 'plastic_dark', { p: nk, f: 'monitor', em: 0.45, sf: 'electronics', solid: false });
  B.b(0.1, 0.75, 0.5, 0.42, 0.02, 0.15, 'plastic_dark', { p: t, t: 'keyboard', sf: 'electronics', solid: false });
  B.b(0.4, 0.75, 0.52, 0.06, 0.025, 0.1, '#slate', { p: t, solid: false });
  B.b(-w / 2 + 0.24, 0.75, 0.46, 0.22, 0.05, 0.3, '#bone', { p: t, sf: 'paper', rot: [0, 0.15, 0], solid: false });
  B.b(-w / 2 + 0.5, 0.75, 0.56, 0.07, 0.1, 0.07, '#rust', { p: t, sf: 'tile', solid: false });
  if (lamp) tl(B, -w / 2 + 0.2, 0.75, 0.2, t, lamp, '#forest');
};
D.console = (B, w = 1.1, lamp) => {
  const L = [-1, 1].flatMap(x => [0.05, 0.31].map(z => B.b(x * (w / 2 - 0.05), 0, z, 0.05, 0.76, 0.05, WL, { solid: false })));
  const t = B.b(0, 0.76, 0.18, w, 0.05, 0.36, WL, { needs: L, min: 3 });
  B.b(0, 0.2, 0.18, w - 0.08, 0.03, 0.3, WL, { needs: L, min: 2, solid: false });
  B.b(-0.22, 0.23, 0.18, 0.34, 0.22, 0.24, '#cork', { p: 5, sf: F, solid: false });
  B.b(0.25, 0.23, 0.2, 0.28, 0.12, 0.2, '#navy', { p: 5, solid: false });
  if (lamp) tl(B, -w / 2 + 0.2, 0.81, 0.17, t, lamp, '#teal');
  B.b(0.12, 0.81, 0.2, 0.2, 0.04, 0.16, '#brass', { p: t, sf: 'metal', solid: false });
  B.b(0.38, 0.81, 0.18, 0.1, 0.18, 0.1, '#rose', { p: t, sf: 'tile', solid: false });
  clump(B, 0.38, 0.95, 0.18, 0.26, 0.24, t);
};
// ───────── storage
const shelfRows = ['books_a', 'books_b', 'books_c', 'books_d'];
D.bookcase = (B, w = 1.2, rows = 5, tex = WD, set = shelfRows, seed = 1, d = 0.3) => {
  const r = rng(seed * 97),
    h = rows * 0.38 + 0.12,
    sd = [-1, 1].map(x => B.b(x * (w / 2 - 0.02), 0, d / 2, 0.04, h, d, tex));
  const bk = B.b(0, 0.04, 0.01, w - 0.06, h - 0.08, 0.02, tex, { needs: sd, min: 1 });
  B.b(0, h - 0.02, d / 2, w + 0.04, 0.05, d + 0.03, tex, { needs: sd, min: 1 });
  for (let i = 0; i < rows; i++) {
    const y = 0.06 + i * 0.38,
      s = B.b(0, y, d / 2, w - 0.08, 0.03, d - 0.02, tex, { needs: sd, min: 1, solid: false }),
      n = w > 0.95 ? 2 : 1,
      cw = (w - 0.1) / n;
    for (let k = 0; k < n; k++) {
      const x = -w / 2 + 0.05 + cw * (k + 0.5),
        q = set[Math.floor(r() * set.length)];
      if (r() < 0.14) {
        B.b(x, y + 0.03, d / 2, 0.14, 0.2, 0.14, ['#sea', '#terracotta', '#brass'][Math.floor(r() * 3)], { p: s, sf: 'tile', solid: false });
        continue;
      }
      const f = r() < 0.6 ? 1 : 0.72;
      B.b(x - (cw * (1 - f)) / 2, y + 0.03, d / 2 - 0.01, cw * f - 0.02, 0.26, d - 0.1, '#umber', {
        p: s,
        f: q,
        t: '#bone',
        sf: 'paper',
        solid: false,
        hp: 22,
      });
    }
  }
};
D.shelving = (B, w = 1.8, rows = 4, set = ['cans', 'jars', 'bottles'], seed = 1, tex = WL, d = 0.42, hh = 0.5) => {
  const r = rng(seed * 31),
    h = rows * hh + 0.1,
    P = [];
  for (const x of [-1, 1])
    for (const z of [0.03, d - 0.03]) P.push(B.b(x * (w / 2 - 0.03), 0, z, 0.05, h, 0.05, tex === M ? MD : tex, { solid: false }));
  for (let i = 0; i < rows; i++) {
    const y = 0.1 + i * hh,
      s = B.b(0, y, d / 2, w, 0.035, d, tex, { needs: P, min: 2, solid: true }),
      n = Math.max(1, Math.round(w / 0.62)),
      cw = (w - 0.12) / n;
    for (let k = 0; k < n; k++) {
      const x = -w / 2 + 0.06 + cw * (k + 0.5),
        q = set[Math.floor(r() * set.length)];
      if (r() < 0.12) continue;
      if (q === 'box') {
        const bw = cw * (0.6 + r() * 0.3),
          bh = 0.2 + r() * 0.16;
        const q2 = B.b(x, y + 0.035, d / 2, bw, bh, d - 0.1, 'cardboard', { p: s, solid: false });
        if (r() < 0.3) B.b(x, y + 0.12, d - 0.046, 0.15, 0.085, 0.006, '#bone', { p: q2, f: 'label', sf: 'paper', solid: false });
      } else if (q === 'tin') {
        const c = ['#brickred', '#teal', '#mustard', '#denim'][Math.floor(r() * 4)];
        for (const o of [-0.11, 0.11]) B.b(x + o, y + 0.035, d / 2, 0.17, 0.2, 0.17, c, { p: s, t: '#silver', sf: 'metal', solid: false });
      } else {
        const f = 0.42 + r() * 0.22,
          sf = q === 'binders' || q.startsWith('books') ? 'paper' : q === 'cans' ? 'metal' : 'glass',
          top = q === 'cans' ? '#silver' : q === 'jars' ? '#brass' : q === 'bottles' ? '#forest' : '#bone',
          W2 = cw - 0.03;
        for (const [u0, u1, dz] of r() < 0.45
          ? [[0, 1, 0]]
          : [
              [0, f, 0],
              [f, 1, -0.05 - r() * 0.05],
            ])
          B.b(x - W2 / 2 + (W2 * (u0 + u1)) / 2, y + 0.035, d / 2 + dz, W2 * (u1 - u0) - 0.012, 0.26, d - 0.2, '#umber', {
            p: s,
            f: q,
            bk: q,
            t: top,
            cut: [u0, u1],
            sf,
            solid: false,
            hp: 18,
            flat: 1,
          });
      }
    }
  }
};
D.wardrobe = (B, w = 1.3, tex = WD) => {
  const s = [-1, 1].map(x => B.b(x * (w / 2 - 0.02), 0, 0.3, 0.04, 2.05, 0.58, tex));
  B.b(0, 0.05, 0.02, w - 0.08, 1.95, 0.03, tex, { needs: s, min: 1 });
  B.b(0, 0.05, 0.3, w - 0.08, 0.05, 0.54, tex, { needs: s, min: 1 });
  B.b(0, 2.03, 0.31, w + 0.06, 0.06, 0.64, tex, { needs: s, min: 1 });
  const c = B.b(0, 0.75, 0.28, w - 0.14, 1.1, 0.4, '#umber', { needs: s, min: 1, f: 'clothes', sf: F, solid: false });
  B.b(-0.2, 0.1, 0.3, 0.42, 0.24, 0.36, 'cardboard', { p: 3, solid: false });
  for (const x of [-1, 1]) {
    const dw = w / 2 - 0.02,
      q = B.b((x * dw) / 2, 0.1, 0.6, dw - 0.01, 1.9, 0.03, tex, { p: s[x < 0 ? 0 : 1] });
    B.b((x * dw) / 2, 1.1, 0.622, dw - 0.14, 0.78, 0.014, WL, { p: q, solid: false });
    B.b((x * dw) / 2, 0.2, 0.622, dw - 0.14, 0.78, 0.014, WL, { p: q, solid: false });
    B.b(x * 0.05, 0.95, 0.63, 0.025, 0.12, 0.03, '#brass', { p: q, sf: 'metal', solid: false });
  }
};
D.dresser = (B, mirror) => {
  const c = B.b(0, 0.1, 0.24, 1.35, 0.76, 0.46, WW, { f: 'dresser' });
  for (const x of [-1, 1]) B.b(x * 0.58, 0, 0.24, 0.08, 0.1, 0.4, WL, { p: c, solid: false });
  const t = B.b(0, 0.86, 0.25, 1.42, 0.035, 0.5, WL, { p: c, solid: false });
  if (mirror) {
    const f = B.b(0, 0.92, 0.04, 0.86, 0.8, 0.04, WL, { p: t, solid: false });
    B.b(0, 0.98, 0.062, 0.74, 0.68, 0.012, '#ice', { p: f, sf: 'glass', solid: false });
  }
  B.b(-0.45, 0.9, 0.24, 0.1, 0.16, 0.1, '#rose', { p: t, sf: 'glass', solid: false });
  B.b(-0.32, 0.9, 0.3, 0.07, 0.1, 0.07, '#lilac', { p: t, sf: 'glass', solid: false });
  B.b(0.46, 0.9, 0.26, 0.24, 0.12, 0.18, WD, { p: t, solid: false });
};
D.sideboard = (B, w = 1.6) => {
  const c = B.b(0, 0.12, 0.23, w, 0.7, 0.44, WD);
  for (const x of [-1, 1]) B.b(x * (w / 2 - 0.1), 0, 0.23, 0.06, 0.12, 0.36, WD, { p: c, solid: false });
  B.b(0, 0.82, 0.24, w + 0.05, 0.035, 0.48, WL, { p: c, solid: false });
  for (let i = 0; i < 3; i++) {
    const x = ((i - 1) * w) / 3,
      q = B.b(x, 0.18, 0.455, w / 3 - 0.03, 0.58, 0.02, WL, { p: c, solid: false });
    B.b(x + 0.1, 0.48, 0.472, 0.02, 0.1, 0.02, '#brass', { p: q, sf: 'metal', solid: false });
  }
  B.b(-0.5, 0.855, 0.24, 0.16, 0.26, 0.16, '#sea', { p: c, sf: 'tile', solid: false });
  clump(B, -0.5, 1.07, 0.24, 0.4, 0.34, c);
  B.b(0.1, 0.855, 0.26, 0.3, 0.08, 0.3, '#white', { p: c, sf: 'tile', solid: false });
  B.b(0.1, 0.92, 0.26, 0.2, 0.08, 0.2, '#orange', { p: c, solid: false });
  B.b(0.52, 0.855, 0.22, 0.38, 0.22, 0.16, '#rust', { p: c, f: 'radio', sf: 'electronics', solid: false });
};
D.box = (B, w = 0.5, h = 0.4, d = 0.4, lab) => {
  const b = B.b(0, 0, 0, w, h, d, 'cardboard');
  if (lab) B.b(w * 0.15, h * 0.5, d / 2 + 0.004, 0.17, 0.1, 0.006, '#bone', { p: b, f: 'label', sf: 'paper', solid: false });
  else B.b(0, h, 0, w + 0.01, 0.015, d + 0.01, 'cardboard', { p: b, solid: false });
};
D.crate = (B, s = 0.7, two) => {
  B.b(0, 0, 0, s, s, s, WL, { sd: 'crate', t: 'crate', hp: 70 });
  if (two) B.b(0.05, s, -0.02, s * 0.8, s * 0.8, s * 0.8, WL, { p: 0, sd: 'crate', t: 'crate', rot: [0, 0.35, 0], hp: 60 });
};
D.boxes = (B, seed = 1) => {
  const r = rng(seed * 53);
  let p = -1;
  const a = B.b(-0.28, 0, 0, 0.55, 0.42, 0.5, 'cardboard'),
    b = B.b(0.3, 0, 0.04, 0.48, 0.36, 0.44, 'cardboard', { rot: [0, 0.2, 0] });
  B.b(-0.24, 0.42, 0, 0.44, 0.34, 0.4, 'cardboard', { p: a, rot: [0, -0.18, 0] });
  B.b(0.28, 0.36, 0.02, 0.4, 0.26, 0.34, 'cardboard', { p: b, rot: [0, 0.5 * r(), 0] });
  B.b(-0.18, 0.24, 0.254, 0.18, 0.1, 0.006, '#bone', { p: a, f: 'label', sf: 'paper', solid: false });
  B.b(-0.22, 0.76, 0, 0.3, 0.12, 0.3, '#denim', { p: 2, sf: F, solid: false });
};
D.suitcases = B => {
  const a = B.b(0, 0, 0, 0.7, 0.24, 0.46, 'leather', { f: 'suitcase' }),
    b = B.b(0.04, 0.24, 0, 0.6, 0.2, 0.42, '#forest', { p: a, f: 'suitcase', rot: [0, 0.1, 0] });
  B.b(0, 0.44, 0, 0.36, 0.2, 0.3, '#mustard', { p: b, sf: F, solid: false });
};
// ───────── kitchen
D.counter = (B, w, items = [], top = '#umber') => {
  const base = B.b(0, 0, 0.27, w, 0.09, 0.5, '#soot', {});
  let x = -w / 2;
  const ids = [];
  const n = items.length || Math.max(1, Math.round(w / 0.5)),
    list = items.length ? items : Array.from({ length: n }, (_, i) => (i % 3 === 1 ? 'cabinet2' : 'cabinet')),
    cw = w / n;
  for (const it of list) {
    ids.push(
      B.b(x + cw / 2, 0.09, 0.3, cw - 0.006, 0.77, 0.58, '#sea', {
        p: base,
        f: it,
        a: '#sea',
        ...(it === 'dishwasher' ? { sf: 'metal' } : { sf: 'wood' }),
      }),
    );
    x += cw;
  }
  const t = B.b(0, 0.86, 0.31, w + 0.02, 0.05, 0.64, WL, { needs: ids, min: Math.ceil(ids.length / 2) });
  B.b(0, 0.91, 0.01, w, 0.1, 0.02, 'tile_wall', { p: t, solid: false });
  return t;
};
D.sinkunit = (B, w) => {
  const t = D.counter(B, w);
  B.b(0, 0.908, 0.32, 0.7, 0.012, 0.44, M, { p: t, solid: false });
  B.b(-0.1, 0.915, 0.34, 0.42, 0.006, 0.32, '#gunmetal', { p: t, sf: 'metal', solid: false });
  const f = B.b(0, 0.91, 0.1, 0.05, 0.26, 0.05, '#chrome', { p: t, sf: 'metal', solid: false });
  B.b(0, 1.14, 0.2, 0.04, 0.04, 0.22, '#chrome', { p: f, sf: 'metal', solid: false });
  B.b(0.5, 0.91, 0.26, 0.09, 0.2, 0.09, '#lime', { p: t, solid: false });
  B.b(-0.62, 0.91, 0.3, 0.26, 0.2, 0.3, '#ice', { p: t, solid: false });
  for (let i = 0; i < 3; i++) B.b(-0.7 + i * 0.07, 0.96, 0.3, 0.02, 0.22, 0.22, '#snow', { p: t, sf: 'tile', solid: false });
};
D.worktop = (B, w, seed = 1) => {
  const t = D.counter(B, w),
    r = rng(seed);
  B.b(-w / 2 + 0.25, 0.91, 0.2, 0.28, 0.2, 0.2, '#crimson', { p: t, sf: 'metal', solid: false });
  B.b(-w / 2 + 0.25, 1.1, 0.2, 0.2, 0.02, 0.05, '#shadow', { p: t, solid: false });
  for (let i = 0; i < 3; i++)
    B.b(w / 2 - 0.2 - i * 0.16, 0.91, 0.16, 0.13, 0.26 - i * 0.05, 0.13, ['#cream', '#terracotta', '#cream'][i], {
      p: t,
      sf: 'tile',
      t: '#walnut',
      solid: false,
    });
  if (w > 1.4) {
    B.b(0.0, 0.91, 0.36, 0.4, 0.02, 0.26, WL, { p: t, rot: [0, 0.2, 0], solid: false });
    B.b(0.02, 0.93, 0.36, 0.22, 0.09, 0.12, '#pine', { p: t, rot: [0, 0.3, 0], solid: false });
  }
};
D.oven = B => {
  const b = B.b(0, 0, 0.31, 0.6, 0.9, 0.6, M, { hp: 160 });
  B.b(0, 0.12, 0.62, 0.58, 0.74, 0.03, M, { p: b, f: 'oven', solid: false });
  B.b(0, 0.9, 0.31, 0.6, 0.02, 0.6, MD, { p: b, t: 'hob', solid: false });
  B.b(0.16, 0.92, 0.16, 0.24, 0.14, 0.24, '#brickred', { p: b, sf: 'metal', solid: false });
  B.b(0.16, 1.06, 0.16, 0.05, 0.03, 0.05, '#shadow', { p: b, solid: false });
  B.b(-0.14, 0.92, 0.42, 0.26, 0.05, 0.26, '#iron', { p: b, sf: 'metal', solid: false });
  B.b(-0.14, 0.94, 0.66, 0.04, 0.02, 0.24, '#shadow', { p: b, solid: false });
};
D.hood = B => {
  const a = B.b(0, 0, 0.24, 0.6, 0.1, 0.48, M, { solid: false });
  B.b(0, 0.1, 0.2, 0.44, 0.12, 0.36, M, { p: a, solid: false });
  B.b(0, 0.22, 0.14, 0.24, 0.72, 0.24, M, { p: a, solid: false });
  B.b(0, -0.01, 0.26, 0.3, 0.012, 0.12, '#glowwarm', { p: a, em: 2, solid: false });
};
D.fridge = B => {
  const b = B.b(0, 0.05, 0.33, 0.74, 1.79, 0.6, 'plastic', { hp: 180, sf: 'metal', a: '#sea' });
  B.b(0, 0, 0.33, 0.68, 0.05, 0.56, '#shadow', { solid: false });
  for (const x of [-1, 1]) B.b(x * 0.362, 0.05, 0.645, 0.016, 1.79, 0.05, '#silver', { p: b, sf: 'metal', flat: 1, solid: false });
  for (const [y, h] of [
    [0.07, 1.16],
    [1.25, 0.58],
  ]) {
    const q = B.b(0, y, 0.655, 0.7, h, 0.045, '#sea', { p: b, f: 'fridge', sf: 'metal', solid: false });
    q;
  }
  const P = B.parts,
    fr = spriteUV('fridge');
  P[P.length - 2].uv = [{ ...fr, rect: [fr.rect[0], fr.rect[1], fr.rect[2], fr.rect[1] + (fr.rect[3] - fr.rect[1]) * 0.67] }, swatchUV('sea')];
  P[P.length - 1].uv = [{ ...fr, rect: [fr.rect[0], fr.rect[1] + (fr.rect[3] - fr.rect[1]) * 0.69, fr.rect[2], fr.rect[3]] }, swatchUV('sea')];
  for (const [y, h] of [
    [0.75, 0.34],
    [1.32, 0.26],
  ])
    B.b(0.29, y, 0.7, 0.03, h, 0.03, '#chrome', { p: b, sf: 'metal', solid: false });
  for (const [x, y, c] of [
    [-0.2, 1.62, '#red'],
    [-0.08, 1.56, '#lemon'],
    [0.05, 1.64, '#sky'],
    [-0.24, 1.42, '#lime'],
  ])
    B.b(x, y, 0.685, 0.045, 0.045, 0.014, c, { p: b, solid: false, fine: 1 });
  B.b(0.1, 1.84, 0.3, 0.4, 0.16, 0.3, '#cork', { p: b, sf: F, solid: false });
  B.b(0.1, 1.99, 0.3, 0.3, 0.05, 0.22, '#bone', { p: b, sf: F, solid: false });
  B.b(-0.22, 1.84, 0.3, 0.16, 0.24, 0.08, '#orange', { p: b, f: 'cereal', sf: 'paper', solid: false });
};
D.wallcab = (B, w = 0.8, glass) => {
  const n = Math.max(1, Math.round(w / 0.45)),
    cw = w / n,
    bk = B.b(0, 0, 0.02, w, 0.72, 0.03, '#sea', { sf: 'wood', solid: false });
  for (let i = 0; i < n; i++)
    B.b(-w / 2 + cw * (i + 0.5), 0, 0.18, cw - 0.006, 0.7, 0.32, '#sea', { p: bk, f: glass ? 'cabglass' : 'cabinet', sf: 'wood', solid: false });
  B.b(0, 0.7, 0.19, w + 0.04, 0.04, 0.37, WL, { p: bk, solid: false });
};
D.island = B => {
  const b = B.b(0, 0.08, 0, 1.5, 0.78, 0.66, '#teal', { sf: 'wood', hp: 110 });
  B.b(0, 0, 0, 1.4, 0.08, 0.56, '#soot', {});
  for (let i = 0; i < 3; i++) {
    B.b(-0.5 + i * 0.5, 0.12, 0.34, 0.47, 0.7, 0.02, '#teal', { p: b, f: i === 1 ? 'cabinet2' : 'cabinet', sf: 'wood', solid: false });
    B.b(-0.5 + i * 0.5, 0.12, -0.34, 0.47, 0.7, 0.02, '#teal', { p: b, bk: 'cabinet', sf: 'wood', solid: false });
  }
  const t = B.b(0, 0.86, 0, 1.64, 0.06, 0.86, WL, { p: b });
  B.b(-0.45, 0.92, 0.05, 0.34, 0.09, 0.34, '#clay', { p: t, sf: 'tile', solid: false });
  for (const [x, z, c] of [
    [-0.52, 0, '#red'],
    [-0.4, 0.1, '#lime'],
    [-0.42, -0.04, '#orange'],
  ])
    B.b(x, 0.98, z, 0.1, 0.1, 0.1, c, { p: t, solid: false });
  B.b(0.3, 0.92, 0, 0.44, 0.02, 0.3, WD, { p: t, rot: [0, 0.2, 0], solid: false });
  B.b(0.3, 0.94, 0.02, 0.32, 0.03, 0.32, 'cardboard', { p: t, t: 'pizza', rot: [0, 0.3, 0], solid: false });
};
D.microwave = B => {
  B.b(0, 0, 0.18, 0.5, 0.29, 0.34, '#gunmetal', { f: 'microwave', sf: 'electronics', solid: false });
};
// ───────── living
D.tvstand = (B, w = 1.7, lamp) => {
  const c = B.b(0, 0.1, 0.22, w, 0.38, 0.42, WD);
  for (const x of [-1, 1]) B.b(x * (w / 2 - 0.15), 0, 0.22, 0.06, 0.1, 0.36, WL, { p: c, solid: false });
  B.b(-w / 3, 0.16, 0.435, w / 3 - 0.04, 0.27, 0.02, WL, { p: c, solid: false });
  B.b(w / 3, 0.16, 0.435, w / 3 - 0.04, 0.27, 0.02, WL, { p: c, solid: false });
  B.b(0, 0.18, 0.425, w / 3 - 0.06, 0.2, 0.02, '#umber', { p: c, f: 'records', sf: 'paper', solid: false });
  const n = B.b(0, 0.48, 0.2, 0.4, 0.03, 0.22, 'plastic_dark', { p: c, solid: false }),
    k = B.b(0, 0.51, 0.18, 0.08, 0.08, 0.05, 'plastic_dark', { p: n, solid: false }),
    t = B.b(0, 0.58, 0.18, 1.26, 0.74, 0.05, 'plastic_dark', { p: k, sf: 'electronics' });
  B.b(0, 0.61, 0.21, 1.2, 0.68, 0.012, '#black', { p: t, f: 'tv', em: 0.85, lamp, sf: 'electronics', solid: false });
  B.b(-w / 2 + 0.12, 0.48, 0.22, 0.14, 0.42, 0.18, WD, { p: c, f: '#black', solid: false });
  B.b(w / 2 - 0.12, 0.48, 0.22, 0.14, 0.42, 0.18, WD, { p: c, f: '#black', solid: false });
};
D.fireplace = (B, lamp) => {
  const h = B.b(0, 0, 0.36, 1.7, 0.08, 0.72, 'stone', { hp: 400 });
  for (const x of [-1, 1]) B.b(x * 0.62, 0.08, 0.16, 0.36, 1.0, 0.32, 'brick', { p: h, hp: 260 });
  const l = B.b(0, 0.78, 0.16, 0.9, 0.3, 0.32, 'brick', { needs: [1, 2], min: 2, hp: 220 });
  B.b(0, 0.08, 0.03, 0.9, 0.7, 0.05, 'scorch', { p: h, hp: 300 });
  const m = B.b(0, 1.08, 0.2, 1.75, 0.09, 0.42, WD, { p: l });
  B.b(0, 1.17, 0.1, 1.3, 1.5, 0.2, 'brick', { p: l, hp: 260 });
  for (const [x, z, r] of [
    [-0.12, 0.2, 0.2],
    [0.14, 0.22, -0.3],
    [0, 0.17, 0.05],
  ])
    B.b(x, 0.1 + (r === 0.05 ? 0.1 : 0), z, 0.5, 0.1, 0.1, WD, { p: h, rot: [0, r, 0], solid: false });
  B.b(0, 0.12, 0.2, 0.5, 0.36, 0.02, '#ember', { p: h, f: 'fire', bk: 'fire', em: 3.2, lamp, sf: 'wood', hp: 9999, solid: false });
  B.b(-0.6, 1.17, 0.24, 0.06, 0.22, 0.06, '#brass', { p: m, sf: 'metal', solid: false });
  B.b(-0.48, 1.17, 0.24, 0.05, 0.16, 0.05, '#brass', { p: m, sf: 'metal', solid: false });
  B.b(0.5, 1.17, 0.24, 0.24, 0.28, 0.1, WD, { p: m, f: 'clock', solid: false });
  B.b(0.74, 0.08, 0.5, 0.34, 0.34, 0.3, '#umber', { p: h, sd: 'logs', sf: 'wood', solid: false });
};
D.piano = B => {
  const b = B.b(0, 0, 0.2, 1.42, 1.15, 0.38, WD, { hp: 120 }),
    k = B.b(0, 0.6, 0.48, 1.36, 0.1, 0.28, WD, { p: b });
  B.b(0, 0.7, 0.49, 1.26, 0.025, 0.2, '#snow', { p: k, t: 'piano', solid: false });
  for (const x of [-1, 1]) {
    B.b(x * 0.64, 0, 0.54, 0.08, 0.6, 0.1, WD, { p: k, solid: false });
    B.b(x * 0.67, 0.7, 0.48, 0.05, 0.08, 0.28, WD, { p: k, solid: false });
  }
  B.b(0, 1.15, 0.21, 1.48, 0.04, 0.42, WD, { p: b, solid: false });
  B.b(0, 0.84, 0.41, 0.44, 0.26, 0.015, '#bone', { p: b, sf: 'paper', rot: [-0.15, 0, 0], solid: false });
  B.b(-0.45, 1.19, 0.2, 0.2, 0.24, 0.03, WL, { p: b, f: 'art_family', solid: false });
  B.b(0.46, 1.19, 0.2, 0.14, 0.2, 0.14, '#denim', { p: b, sf: 'tile', solid: false });
  for (const x of [-0.35, 0.35]) B.b(x, 0, 0.98, 0.05, 0.44, 0.28, WD, { solid: false });
  B.b(0, 0.44, 0.98, 0.84, 0.07, 0.34, 'leather', { needs: [12, 13], min: 2, solid: false });
};
D.rug = (B, w, d, tex = 'rug', spr) => {
  B.solid = false;
  B.b(0, 0.002, 0, w, 0.014, d, tex, spr ? { t: spr, hp: 30 } : { hp: 30 });
  if (tex === 'rug_runner') B.parts[0].uv = { face: 'top', layer: tex, rect: [0, 0, w / 2, 0.5] };
  if (!spr) for (const x of [-1, 1]) B.b(x * (w / 2 + 0.03), 0.002, 0, 0.06, 0.008, d, 'fabric_linen', { p: 0, hp: 30 });
};
D.art = (B, spr, k = 0.02) => {
  const [, , , w, h] = SPRITES[spr];
  B.b(0, 0, 0.018, w * k, h * k, 0.03, WD, { f: spr, sf: 'paper', solid: false, hp: 10 });
};
D.mirror = (B, w = 0.6, h = 0.8) => {
  const f = B.b(0, 0, 0.015, w, h, 0.03, WL, { solid: false });
  B.b(0, 0.05, 0.033, w - 0.1, h - 0.1, 0.01, '#ice', { p: f, sf: 'glass', solid: false });
};
D.wallclock = B => {
  B.b(0, 0, 0.02, 0.34, 0.34, 0.04, WD, { f: 'clock', solid: false });
};
D.grandfather = B => {
  const b = B.b(0, 0, 0.18, 0.5, 0.45, 0.34, WD),
    c = B.b(0, 0.45, 0.17, 0.38, 1.05, 0.28, WD, { p: b });
  B.b(0, 0.55, 0.315, 0.22, 0.85, 0.015, '#ice', { p: c, sf: 'glass', solid: false });
  B.b(0, 0.72, 0.33, 0.1, 0.1, 0.015, '#brass', { p: c, sf: 'metal', solid: false });
  const h = B.b(0, 1.5, 0.18, 0.48, 0.48, 0.34, WD, { p: c, f: 'clock' });
  B.b(0, 1.98, 0.18, 0.54, 0.06, 0.38, WD, { p: h, solid: false });
};
D.plant = (B, h = 1.2, pot = '#terracotta', seed = 1) => {
  const r = rng(seed * 11),
    kind = seed % 3,
    p = B.b(0, 0, 0, 0.27, 0.26, 0.27, pot, { sf: 'tile' });
  B.b(0, 0.25, 0, 0.33, 0.06, 0.33, pot, { p, sf: 'tile', solid: false });
  B.b(0, 0.29, 0, 0.27, 0.025, 0.27, '#soil', { p, sf: 'dirt', solid: false });
  B.b(0, 0, 0, 0.36, 0.02, 0.36, '#clay', { p, sf: 'tile', solid: false });
  if (kind === 0) {
    const s = B.b(0, 0.3, 0, 0.035, h - 0.75, 0.035, WD, { p, solid: false });
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4 + r() * 0.4,
        t = i / 11,
        y = 0.3 + (h - 0.8) * (0.55 + t * 0.6),
        l = 0.42 - t * 0.12,
        e = -0.35 + t * 1.0;
      B.b(Math.cos(a) * l * 0.5, y, Math.sin(a) * l * 0.5, l, 0.018, 0.15, 'leaves', { p: s, rot: [0.15, -a, e], solid: false, fine: i % 4 === 3 });
    }
  } // rubber plant
  else if (kind === 1) {
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4 + r() * 0.5,
        l = 0.45 + r() * 0.3,
        e = 1.25 - (i % 4) * 0.27;
      B.b(Math.cos(a) * Math.cos(e) * l * 0.55, 0.3 + Math.sin(e) * l * 0.5, Math.sin(a) * Math.cos(e) * l * 0.55, l, 0.014, 0.085, 'leaves', {
        p,
        rot: [0, -a, e],
        solid: false,
        fine: i % 4 === 3,
      });
    }
  } // fern
  else
    for (let i = 0; i < 8; i++) {
      const a = i * 2.4,
        l = h * (0.42 + r() * 0.28);
      B.b(Math.cos(a) * 0.075, 0.29, Math.sin(a) * 0.075, 0.085, l, 0.018, i & 1 ? '#leaf' : 'leaves', {
        p,
        rot: [Math.sin(a) * 0.14, a, -Math.cos(a) * 0.14],
        solid: false,
        sf: 'grass',
      });
    }
}; // snake plant
D.pot = (B, c = '#sea', seed = 3) => {
  const p = B.b(0, 0, 0, 0.13, 0.11, 0.13, c, { sf: 'tile', solid: false });
  B.b(0, 0.1, 0, 0.16, 0.03, 0.16, c, { p, sf: 'tile', solid: false });
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4 + seed,
      e = 1.2 - (i % 3) * 0.4;
    B.b(Math.cos(a) * Math.cos(e) * 0.08, 0.13 + Math.sin(e) * 0.08, Math.sin(a) * Math.cos(e) * 0.08, 0.19, 0.012, 0.06, 'leaves', {
      p,
      rot: [0, -a, e],
      solid: false,
    });
  }
};
D.curtains = (B, w, h, tex = 'fabric_linen') => {
  B.solid = false;
  const r = B.b(0, h, 0.09, w + 0.7, 0.03, 0.03, '#brass', { sf: 'metal' });
  for (const x of [-1, 1]) {
    B.b(x * (w / 2 + 0.37), h - 0.015, 0.09, 0.055, 0.06, 0.06, '#brass', { p: r, sf: 'metal', fine: 1 });
    for (const [o, z, cw, d] of [
      [0.085, 0.115, 0.12, 0.035],
      [0.18, 0.075, 0.11, 0.035],
      [0.275, 0.115, 0.12, 0.035],
    ])
      B.b(x * (w / 2 + o - 0.02), 0.03, z, cw, h - 0.03, d, tex, { p: r, grain: false });
    if (h > 1.6) B.b(x * (w / 2 + 0.16), h * 0.42, 0.1, 0.37, 0.05, 0.1, '#mustard', { p: r, sf: F, flat: 1 });
  }
};
D.radiator = (B, w = 1) => {
  const b = B.b(0, 0.12, 0.05, w, 0.52, 0.03, '#white', { sf: 'metal', solid: false }),
    n = Math.round(w / 0.125);
  for (let i = 0; i < n; i++) B.b(-w / 2 + ((i + 0.5) * w) / n, 0.1, 0.085, 0.07, 0.56, 0.05, '#white', { p: b, sf: 'metal', solid: false });
};
D.ceilinglamp = (B, lamp, c = '#lampshade') => {
  B.solid = false;
  const p = B.b(0, -0.035, 0, 0.16, 0.035, 0.16, '#brass', { sf: 'metal' }),
    r = B.b(0, -0.36, 0, 0.018, 0.33, 0.018, '#shadow', { p });
  const s = B.b(0, -0.56, 0, 0.5, 0.075, 0.5, c, { p: r, sf: 'metal', em: 0.35, lamp });
  B.b(0, -0.488, 0, 0.36, 0.07, 0.36, c, { p: s, sf: 'metal', em: 0.2 });
  B.b(0, -0.42, 0, 0.18, 0.07, 0.18, c, { p: s, sf: 'metal', em: 0.1 });
  B.b(0, -0.575, 0, 0.4, 0.02, 0.4, '#glowwarm', { p: s, em: 1.5, flat: 1 });
  B.b(0, -0.62, 0, 0.12, 0.06, 0.12, '#glowwarm', { p: s, sf: 'glass', em: 4 });
};
D.strip = (B, lamp, w = 1.2) => {
  B.solid = false;
  const p = B.b(0, -0.06, 0, w, 0.06, 0.16, '#white', { sf: 'metal' });
  B.b(0, -0.09, 0, w - 0.08, 0.035, 0.07, '#bluelight', { p, sf: 'glass', em: 3, lamp, a: '#snow' });
};
D.bulb = (B, lamp) => {
  B.solid = false;
  const c = B.b(0, -0.36, 0, 0.016, 0.36, 0.016, '#shadow');
  B.b(0, -0.03, 0, 0.1, 0.03, 0.1, '#white', { p: c });
  B.b(0, -0.42, 0, 0.055, 0.07, 0.055, '#brass', { p: c, sf: 'metal' });
  B.b(0, -0.5, 0, 0.085, 0.09, 0.085, '#glowwarm', { p: c, sf: 'glass', em: 4, lamp });
  B.b(0, -0.525, 0, 0.055, 0.03, 0.055, '#glowwarm', { p: c, em: 4 });
  B.b(0, -0.41, 0, 0.3, 0.018, 0.3, '#forest', { p: c, sf: 'metal' });
  B.b(0, -0.395, 0, 0.17, 0.03, 0.17, '#forest', { p: c, sf: 'metal' });
};
D.cage = (B, lamp) => {
  B.solid = false;
  const p = B.b(0, 0, 0.03, 0.16, 0.24, 0.05, MD);
  B.b(0, 0.03, 0.09, 0.1, 0.17, 0.09, '#glowwarm', { p, sf: 'glass', em: 3, lamp });
  for (const y of [0.07, 0.15]) B.b(0, y, 0.1, 0.13, 0.015, 0.12, MD, { p });
};
D.chandelier = (B, lamp) => {
  B.solid = false;
  const M2 = { sf: 'metal' },
    c = B.b(0, -0.46, 0, 0.022, 0.46, 0.022, '#brass', M2),
    h = B.b(0, -0.72, 0, 0.09, 0.28, 0.09, '#brass', { p: c, ...M2 });
  B.b(0, -0.03, 0, 0.16, 0.03, 0.16, '#brass', { p: c, ...M2 });
  B.b(0, -0.56, 0, 0.16, 0.04, 0.16, '#brass', { p: h, rot: [0, 0.785, 0], ...M2 });
  B.b(0, -0.76, 0, 0.05, 0.06, 0.05, '#brass', { p: h, ...M2 });
  for (let i = 0; i < 5; i++) {
    const a = i * 1.2566,
      x = Math.cos(a),
      z = Math.sin(a);
    B.b(x * 0.19, -0.66, z * 0.19, 0.34, 0.022, 0.026, '#brass', { p: h, rot: [0, -a, 0.22], ...M2 });
    const k = B.b(x * 0.36, -0.62, z * 0.36, 0.09, 0.016, 0.09, '#brass', { p: h, ...M2 });
    B.b(x * 0.36, -0.604, z * 0.36, 0.032, 0.09, 0.032, '#snow', { p: k });
    B.b(x * 0.36, -0.514, z * 0.36, 0.03, 0.055, 0.03, '#glowwarm', { p: k, em: 5, lamp: i ? undefined : lamp });
  }
};
D.sconce = (B, lamp) => {
  B.solid = false;
  const p = B.b(0, 0, 0.012, 0.1, 0.2, 0.024, '#brass', { sf: 'metal' });
  B.b(0, 0.05, 0.06, 0.02, 0.02, 0.1, '#brass', { p, sf: 'metal' });
  shade(B, 0, 0.08, 0.1, 0.17, 0.14, p, lamp, '#lampshade', 1.1);
};
// ───────── hall
D.coats = (B, n = 5) => {
  B.solid = false;
  const w = n * 0.2 + 0.1,
    r = B.b(0, 0, 0.02, w, 0.1, 0.035, WD);
  const cs = ['#denim', '#mustard', '#brickred', '#forest', '#slate', '#plum', '#teal'];
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 0.15 + i * 0.2;
    B.b(x, 0.02, 0.06, 0.02, 0.03, 0.06, '#brass', { p: r, sf: 'metal' });
    if (i % 4 === 3) {
      B.b(x, -0.1, 0.1, 0.22, 0.12, 0.2, cs[(i + 2) % 7], { p: r, sf: F });
      continue;
    }
    const c = cs[i % 7],
      l = 0.75 + (i % 3) * 0.12;
    const b = B.b(x, 0.04 - l, 0.1, 0.2, l, 0.12, c, { p: r, sf: F });
    B.b(x + 0.11, 0.0 - l * 0.8, 0.11, 0.07, l * 0.75, 0.1, c, { p: b, sf: F });
  }
};
D.shoes = (B, n = 3) => {
  B.solid = false;
  for (let i = 0; i < n; i++)
    for (const o of [0, 0.12]) {
      const c = ['#brickred', '#ink', '#olive', '#white'][i % 4],
        b = B.b(i * 0.32 + o, 0, 0.14, 0.09, 0.07, 0.26, c, { sf: F });
      if (i % 2) B.b(i * 0.32 + o, 0.07, 0.07, 0.09, i % 4 === 1 ? 0.2 : 0.05, 0.11, c, { p: b, sf: F });
    }
};
D.umbrella = B => {
  B.b(0, 0, 0, 0.22, 0.42, 0.22, MD, { solid: false });
  B.b(0.03, 0.2, 0.02, 0.06, 0.62, 0.06, '#crimson', { p: 0, sf: F, rot: [0.08, 0, -0.12], solid: false });
  B.b(-0.04, 0.2, -0.02, 0.06, 0.58, 0.06, '#navy', { p: 0, sf: F, rot: [-0.1, 0, 0.1], solid: false });
};
D.railing = (B, len, h = 0.92, solid = true) => {
  const n = Math.max(2, Math.round(len / 1.3) + 1),
    ps = [];
  for (let i = 0; i < n; i++) ps.push(B.b(-len / 2 + 0.05 + (i * (len - 0.1)) / (n - 1), 0, 0, 0.09, h + 0.05, 0.09, WD, { solid }));
  for (let i = 0; i + 1 < n; i++) {
    const x0 = B.parts[ps[i]].p[0],
      x1 = B.parts[ps[i + 1]].p[0],
      m = (x0 + x1) / 2,
      L = x1 - x0 - 0.09,
      r = B.b(m, h - 0.03, 0, L, 0.05, 0.08, WD, { needs: [ps[i], ps[i + 1]], min: 1, solid }),
      k = B.b(m, 0.08, 0, L, 0.04, 0.05, WW, { needs: [ps[i], ps[i + 1]], min: 1, solid: false }),
      c = Math.round(L / 0.2);
    for (let j = 0; j < c; j++) B.b(x0 + 0.045 + ((j + 0.5) * L) / c, 0.12, 0, 0.032, h - 0.15, 0.032, WW, { p: j & 1 ? r : k, solid: false });
  }
};
// ───────── laundry / bath
D.washer = (B, spr = 'washer') => {
  const b = B.b(0, 0.03, 0.3, 0.62, 0.83, 0.56, 'plastic', { sf: 'metal', hp: 160 });
  B.b(0, 0, 0.3, 0.56, 0.03, 0.5, '#shadow', { solid: false });
  B.b(0, 0.03, 0.59, 0.6, 0.82, 0.03, '#white', { p: b, f: spr, sf: 'metal', solid: false });
  const d = B.b(0, 0.19, 0.61, 0.34, 0.34, 0.03, '#silver', { p: b, sf: 'metal', solid: false });
  B.b(0, 0.19, 0.612, 0.34, 0.34, 0.03, '#silver', { p: d, sf: 'metal', rot: [0, 0, 0.785], solid: false });
  B.b(0, 0.245, 0.63, 0.23, 0.23, 0.02, spr === 'washer' ? '#denim' : '#slate', { p: d, sf: 'glass', solid: false });
  B.b(0, 0.86, 0.3, 0.63, 0.03, 0.58, '#snow', { p: b, sf: 'metal', flat: 1, solid: false });
  B.b(0.14, 0.89, 0.25, 0.12, 0.22, 0.1, spr === 'washer' ? '#denim' : '#orange', { p: b, solid: false });
  B.b(0.14, 1.11, 0.25, 0.06, 0.04, 0.06, '#snow', { p: b, solid: false, fine: 1 });
};
D.basket = B => {
  const b = B.b(0, 0, 0, 0.55, 0.36, 0.38, '#cork', { sf: 'plastic' });
  B.b(0, 0.34, 0, 0.5, 0.1, 0.33, '#white', { p: b, t: 'laundry', sf: F, solid: false });
  B.b(0.1, 0.42, 0.02, 0.26, 0.08, 0.2, '#denim', { p: b, sf: F, rot: [0.1, 0.4, 0.1], solid: false });
};
D.ironing = B => {
  const l = B.b(0, 0, 0, 0.95, 0.03, 0.03, MD, { solid: false }),
    a = B.b(0, 0.02, 0, 0.04, 0.95, 0.04, MD, { rot: [0, 0, 0.7], solid: false }),
    b = B.b(0, 0.02, 0.05, 0.04, 0.95, 0.04, MD, { rot: [0, 0, -0.7], solid: false });
  const t = B.b(0, 0.84, 0, 1.25, 0.045, 0.36, '#sky', { needs: [a, b], min: 2, sf: F });
  B.b(0.36, 0.885, 0, 0.24, 0.1, 0.12, '#crimson', { p: t, solid: false });
  B.b(-0.2, 0.885, 0, 0.5, 0.02, 0.44, '#bone', { p: t, sf: F, solid: false });
};
D.toilet = B => {
  const b = B.b(0, 0, 0.38, 0.24, 0.38, 0.42, '#snow', { sf: 'tile', hp: 70 });
  B.b(0, 0.3, 0.42, 0.36, 0.1, 0.48, '#snow', { p: b, sf: 'tile' });
  B.b(0, 0.4, 0.43, 0.38, 0.03, 0.48, WL, { p: b, solid: false });
  const t = B.b(0, 0.38, 0.1, 0.42, 0.4, 0.18, '#snow', { sf: 'tile', p: b });
  B.b(0, 0.78, 0.1, 0.45, 0.035, 0.21, '#snow', { p: t, sf: 'tile', solid: false });
  B.b(0.1, 0.815, 0.1, 0.1, 0.09, 0.1, '#white', { p: t, sf: 'paper', solid: false });
};
D.bath = B => {
  const w = 1.7,
    d = 0.78;
  const f = B.b(0, 0.05, d / 2, w - 0.1, 0.06, d - 0.1, '#snow', { sf: 'tile', hp: 160 });
  for (const z of [0.04, d - 0.04]) B.b(0, 0.05, z, w, 0.52, 0.07, '#snow', { p: f, sf: 'tile', hp: 110, solid: true });
  for (const x of [-1, 1]) B.b(x * (w / 2 - 0.035), 0.05, d / 2, 0.07, 0.52, d - 0.1, '#snow', { p: f, sf: 'tile', hp: 110, solid: true });
  B.b(0, 0.4, d / 2, w - 0.14, 0.02, d - 0.14, '#ice', { p: f, sf: 'glass', solid: false });
  B.b(0.3, 0.41, d / 2, 0.6, 0.05, 0.4, '#snow', { p: f, sf: F, solid: false });
  const t = B.b(-w / 2 + 0.1, 0.57, d / 2, 0.05, 0.16, 0.05, '#brass', { p: f, sf: 'metal', solid: false });
  B.b(-w / 2 + 0.18, 0.7, d / 2, 0.16, 0.04, 0.05, '#brass', { p: t, sf: 'metal', solid: false });
  B.b(w / 2 - 0.4, 0.57, 0.05, 0.08, 0.2, 0.08, '#mint', { p: f, solid: false });
  B.b(w / 2 - 0.3, 0.57, 0.05, 0.08, 0.16, 0.08, '#rose', { p: f, solid: false });
  B.b(0.1, 0.44, d / 2 + 0.05, 0.11, 0.1, 0.13, '#lemon', { p: f, solid: false });
};
D.vanity = (B, w = 1.2) => {
  const c = B.b(0, 0.12, 0.26, w, 0.68, 0.5, '#denim', { sf: 'wood', hp: 80 });
  B.b(0, 0, 0.24, w - 0.1, 0.12, 0.4, '#soot', {});
  for (const x of [-1, 1]) {
    const q = B.b((x * w) / 4, 0.18, 0.515, w / 2 - 0.04, 0.56, 0.02, '#denim', { p: c, sf: 'wood', solid: false });
    B.b(x * 0.06, 0.5, 0.532, 0.02, 0.1, 0.02, '#brass', { p: q, sf: 'metal', solid: false });
  }
  const t = B.b(0, 0.8, 0.27, w + 0.03, 0.05, 0.54, '#snow', { p: c, sf: 'tile' });
  B.b(0, 0.85, 0.28, 0.5, 0.11, 0.38, '#snow', { p: t, sf: 'tile', solid: false });
  B.b(0, 0.962, 0.28, 0.4, 0.004, 0.28, '#ice', { p: t, solid: false });
  const f = B.b(0, 0.85, 0.06, 0.04, 0.26, 0.04, '#brass', { p: t, sf: 'metal', solid: false });
  B.b(0, 1.08, 0.12, 0.035, 0.035, 0.14, '#brass', { p: f, sf: 'metal', solid: false });
  B.b(w / 2 - 0.15, 0.85, 0.2, 0.08, 0.12, 0.08, '#mint', { p: t, solid: false });
  B.b(w / 2 - 0.15, 0.93, 0.2, 0.02, 0.12, 0.02, '#red', { p: t, solid: false });
  B.b(-w / 2 + 0.2, 0.85, 0.24, 0.26, 0.1, 0.2, '#skin', { p: t, sf: F, solid: false });
};
D.towels = (B, a = '#rose', b = '#snow') => {
  B.solid = false;
  const r = B.b(0, 0.6, 0.08, 0.8, 0.03, 0.03, '#brass', { sf: 'metal' });
  for (const x of [-0.38, 0.38]) B.b(x, 0.6, 0.04, 0.03, 0.03, 0.08, '#brass', { p: r, sf: 'metal' });
  B.b(-0.18, 0.02, 0.09, 0.32, 0.62, 0.05, a, { p: r, sf: F });
  B.b(0.18, 0.18, 0.09, 0.3, 0.46, 0.05, b, { p: r, sf: F });
};
// ───────── bedrooms
D.bed = (B, w = 1.75, c = 'fabric_teal', quilt) => {
  const L = 2.05,
    f = B.b(0, 0.14, L / 2 + 0.05, w, 0.16, L, WD, { hp: 90 });
  for (const x of [-1, 1]) for (const z of [0.15, L - 0.05]) B.b(x * (w / 2 - 0.08), 0, z, 0.1, 0.14, 0.1, WD, { solid: false, p: f });
  const h = B.b(0, 0.14, 0.035, w + 0.08, 1.05, 0.07, WD, { p: f });
  B.b(0, 0.55, 0.08, w - 0.2, 0.52, 0.04, c, { p: h, solid: false });
  const m = B.b(0, 0.3, L / 2 + 0.07, w - 0.05, 0.2, L - 0.06, '#snow', { p: f, sf: F });
  const n = w > 1.3 ? [-1, 1] : [0];
  for (const x of n) {
    B.b((x * w) / 4, 0.5, 0.33, (w / n.length) * 0.84, 0.14, 0.42, '#snow', { p: m, sf: F, rot: [-0.18, x * 0.05, 0], solid: false });
  }
  B.b(0, 0.49, L * 0.6 + 0.06, w + 0.03, 0.07, L * 0.76, c, { p: m, solid: false, ...(quilt ? { t: 'quilt' } : {}) });
  for (const x of [-1, 1]) B.b(x * (w / 2 + 0.005), 0.24, L * 0.6 + 0.06, 0.035, 0.28, L * 0.76, c, { p: m, solid: false });
  B.b(0, 0.555, 0.68, w + 0.04, 0.03, 0.3, '#bone', { p: m, sf: F, solid: false });
  if (w > 1.3) {
    B.b(0, 0.57, L - 0.35, w + 0.05, 0.05, 0.5, 'fabric_mustard', { p: m, solid: false });
    B.b(0.1, 0.62, 0.5, 0.4, 0.3, 0.12, '#rust', { p: m, sf: F, rot: [-0.6, 0.1, 0], solid: false });
  }
};
D.bunk = B => {
  const P = [];
  for (const x of [-1, 1]) for (const z of [0.05, 2.0]) P.push(B.b(x * 0.47, 0, z, 0.08, 1.75, 0.08, WL));
  for (const [y, c, i] of [
    [0.28, '#brickred', 0],
    [1.15, '#denim', 1],
  ]) {
    const f = B.b(0, y, 1.02, 0.94, 0.09, 1.9, WL, { needs: P, min: 3 }),
      m = B.b(0, y + 0.09, 1.02, 0.88, 0.13, 1.86, '#snow', { p: f, sf: F, solid: false });
    B.b(0, y + 0.2, 1.3, 0.92, 0.06, 1.3, c, { p: m, sf: F, t: i ? 0 : 'quilt', solid: false });
    B.b(0, y + 0.21, 0.3, 0.6, 0.11, 0.34, '#sky', { p: m, sf: F, solid: false });
  }
  for (const x of [-1, 1]) B.b(x * 0.47, 1.5, 1.2, 0.04, 0.09, 1.55, WL, { needs: P, min: 2, solid: false });
  for (let i = 0; i < 5; i++) B.b(0.53, 0.25 + i * 0.28, 1.72, 0.03, 0.04, 0.36, WL, { p: P[3], solid: false });
  for (const z of [1.54, 1.9]) B.b(0.53, 0.1, z, 0.035, 1.5, 0.04, WL, { p: P[3], solid: false });
  B.b(-0.1, 0.6, 0.55, 0.2, 0.24, 0.16, '#brown', { p: 5, f: 'bear', sf: F, solid: false });
};
D.toychest = B => {
  const b = B.b(0, 0, 0.24, 0.9, 0.42, 0.46, '#red', { sf: 'wood', f: 0 });
  B.b(0, 0.05, 0.475, 0.8, 0.32, 0.015, '#lemon', { p: b, sf: 'wood', solid: false });
  B.b(0, 0.42, 0.06, 0.92, 0.4, 0.04, '#denim', { p: b, sf: 'wood', rot: [-0.15, 0, 0], solid: false });
  for (const [x, c, h, z] of [
    [-0.3, '#lime', 0.16, 0.25],
    [-0.1, '#orange', 0.2, 0.3],
    [0.12, '#violet', 0.12, 0.2],
    [0.3, '#sky', 0.18, 0.28],
  ])
    B.b(x, 0.4, z, 0.17, h, 0.17, c, { p: b, rot: [0.2, x * 3, 0.15], solid: false });
};
D.toys = (B, seed = 1) => {
  B.solid = false;
  const r = rng(seed * 7),
    c = ['#red', '#lemon', '#sky', '#lime', '#orange', '#violet'];
  for (let i = 0; i < 7; i++) {
    const s = 0.1;
    B.b((r() - 0.5) * 0.9, 0, (r() - 0.5) * 0.8, s, s, s, c[i % 6], i % 3 === 0 ? { a: 'toyblock', rot: [0, r() * 3, 0] } : { rot: [0, r() * 3, 0] });
  }
  const e = B.b(0.5, 0.03, 0.4, 0.13, 0.11, 0.26, '#red', { rot: [0, 0.6, 0] });
  B.b(0.5, 0.14, 0.44, 0.12, 0.09, 0.12, '#denim', { p: e, rot: [0, 0.6, 0] });
  B.b(0.42, 0.03, 0.14, 0.12, 0.09, 0.18, '#lime', { rot: [0, 0.4, 0] });
};
D.bear = B => {
  B.solid = false;
  const b = B.b(0, 0, 0, 0.32, 0.32, 0.26, '#oak', { sf: F }),
    h = B.b(0, 0.32, 0.02, 0.28, 0.26, 0.26, '#oak', { p: b, f: 'bear', sf: F });
  for (const x of [-1, 1]) {
    B.b(x * 0.12, 0.55, 0, 0.09, 0.09, 0.06, '#oak', { p: h, sf: F });
    B.b(x * 0.12, 0, 0.2, 0.12, 0.12, 0.24, '#oak', { p: b, sf: F });
    B.b(x * 0.19, 0.14, 0.04, 0.08, 0.18, 0.1, '#oak', { p: b, sf: F, rot: [0.3, 0, x * 0.3] });
  }
};
D.tent = B => {
  const c = ['#cream', '#terracotta'];
  for (const [x, z] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ])
    B.b(x * 0.26, 0, z * 0.26, 0.035, 1.5, 0.035, WL, { rot: [-z * 0.36, 0, x * 0.36], solid: false });
  for (let i = 0; i < 4; i++) {
    const w = 1.02 - i * 0.25;
    for (const x of [-1, 1])
      B.b(x * (0.5 - i * 0.125), i * 0.32, 0, 0.02, 0.34, w, c[i & 1], {
        p: i ? B.parts.length - (i === 1 ? 5 : 3) : 0,
        sf: F,
        rot: [0, 0, x * 0.37],
        solid: false,
      });
    B.b(0, i * 0.32, -(0.5 - i * 0.125), w, 0.34, 0.02, c[i & 1], { p: 0, sf: F, rot: [0.37, 0, 0], solid: false });
  }
  B.b(0, 0.01, 0, 0.8, 0.07, 0.8, '#denim', { sf: F, solid: false });
};
D.clothesrail = (B, w = 2) => {
  const P = [-1, 1].map(x => B.b(x * (w / 2 - 0.02), 0, 0.28, 0.04, 2.1, 0.5, WW));
  B.b(0, 2.08, 0.28, w, 0.05, 0.54, WW, { needs: P, min: 1 });
  B.b(0, 0.02, 0.02, w - 0.04, 2.05, 0.02, WW, { needs: P, min: 1, solid: false });
  const r = B.b(0, 1.86, 0.28, w - 0.06, 0.03, 0.03, '#chrome', { needs: P, min: 1, sf: 'metal', solid: false }),
    n = Math.round(w / 0.5);
  for (let i = 0; i < n; i++)
    B.b(-w / 2 + 0.04 + ((i + 0.5) * (w - 0.08)) / n, 0.86, 0.28, (w - 0.08) / n - 0.03, 1.0, 0.36, '#umber', {
      p: r,
      f: 'clothes',
      sf: F,
      solid: false,
    });
  const s = B.b(0, 0.46, 0.28, w - 0.06, 0.03, 0.46, WW, { needs: P, min: 1 });
  for (let i = 0; i < n; i++)
    B.b(-w / 2 + 0.26 + (i * (w - 0.1)) / n, 0.49, 0.26, 0.32, 0.14 + (i & 1) * 0.08, 0.28, ['#rose', '#bone', '#slate', '#teal'][i % 4], {
      p: s,
      sf: F,
      solid: false,
    });
  for (let i = 0; i < n; i++)
    B.b(-w / 2 + 0.26 + (i * (w - 0.1)) / n, 0.02, 0.28, 0.32, 0.16, 0.36, i & 1 ? 'cardboard' : '#bone', { p: P[0], solid: false });
};
D.ottoman = (B, c = 'fabric_mustard') => {
  const b = B.b(0, 0.08, 0, 0.7, 0.3, 0.5, c);
  for (const x of [-1, 1]) B.b(x * 0.28, 0, 0, 0.06, 0.08, 0.4, WD, { p: b, solid: false });
  B.b(0.05, 0.38, 0, 0.34, 0.07, 0.3, '#denim', { p: b, sf: F, solid: false });
};
// ───────── study
D.telescope = B => {
  B.solid = false;
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094;
    B.b(Math.cos(a) * 0.18, 0, Math.sin(a) * 0.18, 0.035, 1.15, 0.035, WL, { rot: [-Math.sin(a) * 0.32, 0, Math.cos(a) * 0.32] });
  }
  const h = B.b(0, 1.08, 0, 0.09, 0.12, 0.09, '#brass', { needs: [0, 1, 2], min: 2, sf: 'metal' });
  const t = B.b(0, 1.16, 0.1, 0.13, 0.13, 0.7, '#ink', { p: h, rot: [-0.45, 0, 0], sf: 'metal' });
  B.b(0, 1.34, 0.42, 0.16, 0.16, 0.12, '#brass', { p: t, rot: [-0.45, 0, 0], sf: 'metal' });
  B.b(0, 0.99, -0.28, 0.07, 0.07, 0.14, '#brass', { p: t, rot: [-0.45, 0, 0], sf: 'metal' });
};
D.globe = B => {
  const b = B.b(0, 0, 0, 0.36, 0.05, 0.36, WD, { solid: false }),
    s = B.b(0, 0.05, 0, 0.06, 0.55, 0.06, WD, { p: b, solid: false });
  const g = B.b(0, 0.64, 0, 0.36, 0.36, 0.36, '#sky', { p: s, a: 'globe', rot: [0, 0.5, 0.35], solid: false });
  B.b(0, 0.58, 0, 0.46, 0.03, 0.05, '#brass', { p: s, sf: 'metal', solid: false });
};
D.filing = B => {
  B.b(0, 0, 0.28, 0.46, 1.3, 0.55, MD, { f: 'ladderbox', hp: 150 });
  B.b(0, 1.3, 0.28, 0.36, 0.14, 0.3, 'cardboard', { p: 0, solid: false });
};
// ───────── garage, cellar, workshop
D.workbench = (B, w = 2.2) => {
  const L = [-1, 1].flatMap(x => [0.08, 0.62].map(z => B.b(x * (w / 2 - 0.08), 0, z, 0.1, 0.84, 0.1, WL)));
  const t = B.b(0, 0.84, 0.35, w, 0.08, 0.72, WL, { needs: L, min: 3, hp: 90 }),
    s = B.b(0, 0.22, 0.35, w - 0.1, 0.04, 0.6, WL, { needs: L, min: 2 });
  B.b(-w / 4, 0.26, 0.35, 0.5, 0.36, 0.5, '#brickred', { p: s, f: 'drawers', sf: 'metal' });
  B.b(w / 5, 0.26, 0.35, 0.6, 0.28, 0.44, 'cardboard', { p: s });
  const v = B.b(w / 2 - 0.3, 0.92, 0.56, 0.18, 0.12, 0.2, '#denim', { p: t, sf: 'metal', solid: false });
  B.b(w / 2 - 0.3, 1.02, 0.66, 0.24, 0.06, 0.05, M, { p: v, solid: false });
  B.b(-0.2, 0.92, 0.4, 0.6, 0.04, 0.16, WL, { p: t, rot: [0, 0.15, 0], solid: false });
  B.b(-0.75, 0.92, 0.2, 0.3, 0.2, 0.2, '#mustard', { p: t, sf: 'metal', solid: false });
  B.b(0.3, 0.92, 0.2, 0.12, 0.16, 0.12, '#rust', { p: t, sf: 'metal', solid: false });
  B.b(0.46, 0.92, 0.22, 0.12, 0.13, 0.12, '#teal', { p: t, sf: 'metal', solid: false });
};
D.pegboard = B => {
  const p = B.b(0, 0, 0.015, 1.5, 0.88, 0.03, WL, { f: 'pegboard', solid: false });
  B.b(-0.55, 0.4, 0.05, 0.05, 0.34, 0.05, '#rust', { p, sf: 'wood', solid: false });
  B.b(-0.55, 0.7, 0.05, 0.2, 0.08, 0.07, M, { p, solid: false });
  B.b(0.6, 0.5, 0.05, 0.2, 0.2, 0.05, '#mustard', { p, solid: false });
};
D.toolchest = B => {
  const b = B.b(0, 0.1, 0.26, 0.7, 0.8, 0.46, '#brickred', { f: 'drawers', sf: 'metal', hp: 150 });
  for (const x of [-1, 1]) B.b(x * 0.27, 0, 0.26, 0.08, 0.1, 0.36, '#tyre', { p: b, solid: false });
  const t = B.b(0, 0.9, 0.26, 0.64, 0.3, 0.4, '#brickred', { p: b, f: 'drawers', sf: 'metal' });
  B.b(0, 1.2, 0.26, 0.4, 0.12, 0.2, '#mustard', { p: t, sf: 'metal', solid: false });
};
D.saw = B => {
  const b = B.b(0, 0.3, 0, 0.6, 0.5, 0.6, MD, { hp: 150 });
  legs(B, 0.6, 0.6, 0.3, 0.06, MD, 0, { p: b });
  const t = B.b(0, 0.8, 0, 1.2, 0.05, 0.8, M, { p: b, hp: 120 });
  B.b(0, 0.85, -0.05, 0.012, 0.14, 0.3, '#chrome', { p: t, sf: 'metal', solid: false });
  B.b(0.3, 0.85, 0, 0.05, 0.06, 0.78, '#mustard', { p: t, sf: 'metal', solid: false });
  B.b(-0.32, 0.85, 0.12, 0.3, 0.03, 0.7, WL, { p: t, rot: [0, 0.1, 0], solid: false });
  B.b(0, 0.0, 0.3, 0.5, 0.05, 0.4, '#pine', { sf: 'wood', solid: false });
};
D.lumber = B => {
  for (const [x, z, h, r] of [
    [-0.3, 0.1, 2.1, 0.02],
    [-0.18, 0.12, 2.3, -0.03],
    [-0.05, 0.09, 1.9, 0.04],
    [0.08, 0.13, 2.2, 0.0],
    [0.24, 0.1, 1.6, -0.05],
  ])
    B.b(x, 0, z, 0.1, h, 0.05, WL, { rot: [-0.05, 0, r], solid: false });
  B.b(0.05, 0, 0.35, 0.9, 0.12, 0.2, WL, {});
  B.b(0.02, 0.12, 0.34, 0.8, 0.1, 0.18, WL, { p: 5, solid: false });
};
D.boiler = (B, lamp) => {
  const m = { sf: 'metal' },
    b = B.b(0, 0.14, 0.36, 0.74, 1.3, 0.6, 'copper', { ...m, hp: 300 });
  B.b(0, 0, 0.36, 0.86, 0.14, 0.74, 'concrete', {});
  B.b(0, 0.3, 0.36, 0.84, 0.95, 0.44, 'copper', { p: b, ...m });
  for (const y of [0.14, 1.36]) B.b(0, y, 0.36, 0.86, 0.09, 0.7, MD, { p: b, solid: false });
  const f = B.b(0, 0.26, 0.675, 0.52, 0.5, 0.04, MD, { p: b, solid: false });
  B.b(0, 0.34, 0.697, 0.34, 0.24, 0.012, '#ember', { p: f, f: 'fire', em: 2.2, lamp, solid: false });
  for (let i = 0; i < 4; i++) B.b(-0.12 + i * 0.08, 0.34, 0.708, 0.018, 0.24, 0.012, '#shadow', { p: f, ...m, solid: false });
  B.b(0.2, 0.46, 0.71, 0.03, 0.12, 0.04, '#brass', { p: f, ...m, solid: false });
  for (const [x, c] of [
    [-0.15, '#snow'],
    [0.1, '#snow'],
  ]) {
    const g = B.b(x, 1.0, 0.68, 0.17, 0.17, 0.04, '#brass', { p: b, ...m, solid: false });
    B.b(x, 1.02, 0.704, 0.13, 0.13, 0.008, c, { p: g, solid: false });
    B.b(x + 0.02, 1.08, 0.71, 0.012, 0.06, 0.006, '#red', { p: g, rot: [0, 0, 0.6], solid: false });
  }
  B.b(0, 1.45, 0.36, 0.42, 0.12, 0.36, 'copper', { p: b, ...m });
  B.b(0, 1.57, 0.36, 0.2, 1.17, 0.2, M, { p: b, solid: false });
  B.b(0, 2.0, 0.36, 0.25, 0.06, 0.25, M, { p: b, solid: false });
  for (const x of [-0.3, 0.3]) {
    B.b(x, 1.44, 0.2, 0.06, 1.3, 0.06, '#copper', { p: b, ...m, flat: 1, solid: false });
    B.b(x, 1.72, 0.25, 0.16, 0.03, 0.03, '#red', { p: b, ...m, rot: [0, 0, 0.4], solid: false });
  }
};
D.tank = B => {
  const m = { sf: 'metal' },
    b = B.b(0, 0.14, 0.36, 0.46, 1.45, 0.66, M, { ...m, hp: 220 });
  B.b(0, 0, 0.36, 0.7, 0.14, 0.7, 'concrete', {});
  B.b(0, 0.14, 0.36, 0.66, 1.45, 0.46, M, { p: b, ...m });
  B.b(0, 0.14, 0.36, 0.58, 1.44, 0.58, M, { p: b, ...m, rot: [0, 0.4, 0] });
  for (const y of [0.34, 1.32]) B.b(0, y, 0.36, 0.69, 0.05, 0.69, '#brass', { p: b, ...m, flat: 1, solid: false });
  B.b(0, 1.59, 0.36, 0.42, 0.1, 0.42, M, { p: b, ...m, solid: false });
  B.b(0, 1.69, 0.36, 0.05, 1.05, 0.05, '#copper', { p: b, ...m, flat: 1, solid: false });
  B.b(0, 0.78, 0.705, 0.2, 0.26, 0.02, '#lemon', { p: b, f: 'news', solid: false });
  B.b(0, 0.5, 0.71, 0.06, 0.06, 0.08, '#red', { p: b, ...m, solid: false });
};
D.pipes = (B, w = 3) => {
  B.solid = false;
  for (const [y, z, t, c] of [
    [0, 0.08, 0.08, '#copper'],
    [-0.14, 0.07, 0.05, '#copper'],
    [0.02, 0.22, 0.13, '#silver'],
  ]) {
    B.b(0, y, z, w, t, t, c, { sf: 'metal' });
  }
  for (const x of [-w / 2 + 0.3, w / 2 - 0.3]) B.b(x, -0.16, 0.14, 0.04, 0.32, 0.28, MD, { p: 0 });
  B.b(w * 0.2, -0.05, 0.13, 0.12, 0.12, 0.05, '#red', { p: 0, sf: 'metal' });
};
D.fusebox = B => {
  B.b(0, 0, 0.05, 0.42, 0.52, 0.1, MD, { f: 'fusebox', sf: 'electronics', solid: false });
  B.b(0, 0.52, 0.05, 0.05, 0.7, 0.05, '#slate', { p: 0, sf: 'metal', solid: false });
};
D.tyres = (B, n = 4) => {
  for (let i = 0; i < n; i++) {
    B.b(0, i * 0.2, 0, 0.6, 0.19, 0.6, '#tyre', { p: i ? i * 2 - 2 : -1, t: 'wheel', rot: [0, i * 0.4, 0], hp: 60 });
    B.b(0, i * 0.2 + 0.02, 0, 0.66, 0.15, 0.42, '#tyre', { p: i * 2, rot: [0, i * 0.4, 0], solid: false });
  }
};
D.bike = (B, c = '#teal') => {
  B.solid = false;
  const w = [-0.52, 0.52].map(x => B.b(x, 0, 0, 0.62, 0.62, 0.035, '#tyre', { f: 'bikewheel', bk: 'bikewheel', sf: 'metal' }));
  const f = B.b(-0.1, 0.5, 0, 0.62, 0.05, 0.045, c, { needs: w, min: 1, sf: 'metal', rot: [0, 0, 0.12] });
  B.b(0.12, 0.38, 0, 0.6, 0.05, 0.045, c, { p: f, sf: 'metal', rot: [0, 0, 0.85] });
  B.b(-0.22, 0.36, 0, 0.05, 0.6, 0.045, c, { p: f, sf: 'metal', rot: [0, 0, 0.25] });
  B.b(0.42, 0.34, 0, 0.05, 0.66, 0.05, c, { p: f, sf: 'metal', rot: [0, 0, 0.3] });
  B.b(-0.3, 0.92, 0, 0.26, 0.06, 0.13, 'leather', { p: f });
  B.b(0.34, 0.98, 0, 0.05, 0.05, 0.5, '#shadow', { p: f });
  B.b(-0.05, 0.24, 0, 0.16, 0.16, 0.05, M, { p: f });
  B.b(0.55, 0.72, 0, 0.26, 0.2, 0.3, '#cork', { p: f, sf: 'wood' });
};
D.pool = B => {
  const b = B.b(0, 0.52, 0, 2.1, 0.24, 1.15, WD, { hp: 130 });
  const L = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ].map(([x, z]) => B.b(x * 0.9, 0, z * 0.45, 0.15, 0.52, 0.15, WD, { p: b }));
  const t = B.b(0, 0.76, 0, 1.98, 0.025, 1.03, '#forest', { p: b, t: 'pool', sf: F, solid: false });
  for (const z of [-1, 1]) B.b(0, 0.76, z * 0.545, 2.12, 0.075, 0.09, WD, { p: b, solid: false });
  for (const x of [-1, 1]) B.b(x * 1.02, 0.76, 0, 0.09, 0.075, 1.0, WD, { p: b, solid: false });
  [
    [-0.5, 0.1, '#snow'],
    [0.3, 0, '#lemon'],
    [0.38, 0.06, '#red'],
    [0.38, -0.06, '#denim'],
    [0.46, 0.1, '#violet'],
    [0.46, 0, '#black'],
    [0.7, -0.3, '#orange'],
    [-0.1, -0.3, '#forest'],
  ].forEach(([x, z, c]) => B.b(x, 0.785, z, 0.055, 0.055, 0.055, c, { p: t, solid: false, a: c }));
  B.b(-0.3, 0.85, 0.25, 1.35, 0.022, 0.022, WL, { p: b, rot: [0, 0.2, 0], solid: false });
};
D.arcade = (B, c = '#plum', n = 'art_abstract') => {
  const b = B.b(0, 0.06, 0.34, 0.62, 0.84, 0.56, 'plastic_dark', { sf: 'wood', hp: 100 });
  B.b(0, 0, 0.34, 0.58, 0.06, 0.5, '#shadow', {});
  for (const x of [-1, 1]) {
    const q = B.b(x * 0.335, 0.03, 0.34, 0.03, 1.77, 0.68, c, { p: b, sf: 'wood', r: 'arcade_side', l: 'arcade_side' });
    B.b(x * 0.335, 0.03, 0.685, 0.036, 0.9, 0.014, '#chrome', { p: q, sf: 'metal', flat: 1, solid: false });
  }
  const k = B.b(0, 0.9, 0.48, 0.62, 0.05, 0.36, c, { p: b, rot: [0.12, 0, 0], solid: false });
  B.b(-0.18, 0.94, 0.5, 0.022, 0.09, 0.022, '#chrome', { p: k, sf: 'metal', solid: false });
  B.b(-0.18, 1.02, 0.5, 0.05, 0.05, 0.05, '#red', { p: k, solid: false });
  for (const [x, z, q] of [
    [0.02, 0.5, '#lemon'],
    [0.11, 0.48, '#sky'],
    [0.2, 0.5, '#lime'],
    [0.07, 0.57, '#orange'],
  ])
    B.b(x, 0.935, z, 0.05, 0.025, 0.05, q, { p: k, em: 0.6, solid: false });
  B.b(0, 0.98, 0.2, 0.62, 0.52, 0.08, 'plastic_dark', { p: b, rot: [-0.25, 0, 0] });
  B.b(0, 1.04, 0.25, 0.5, 0.38, 0.012, '#black', { p: b, f: n, em: 1.1, sf: 'electronics', rot: [-0.25, 0, 0], solid: false });
  B.b(0, 1.52, 0.38, 0.63, 0.2, 0.4, c, { p: b, sf: 'wood' });
  B.b(0, 1.54, 0.585, 0.6, 0.16, 0.012, '#neon', { p: b, f: 'neon', em: 1.6, sf: 'electronics', solid: false });
  const cd = B.b(0, 0.26, 0.625, 0.36, 0.36, 0.015, MD, { p: b, solid: false });
  for (const x of [-0.07, 0.07]) B.b(x, 0.44, 0.64, 0.05, 0.08, 0.02, '#red', { p: cd, em: 0.7, solid: false });
};
D.bar = (B, w = 1.6) => {
  const b = B.b(0, 0, 0, w, 1.0, 0.46, 'wood_panel', { hp: 110 });
  B.b(0, 1.0, 0.03, w + 0.12, 0.06, 0.62, WD, { p: b });
  B.b(0, 0.14, 0.27, w, 0.04, 0.04, '#brass', { p: b, sf: 'metal', solid: false });
  for (let i = 0; i < 3; i++)
    B.b(-0.5 + i * 0.18, 1.06, 0.02, 0.08, 0.28 - i * 0.03, 0.08, ['#forest', '#rust', '#navy'][i], { p: b, sf: 'glass', solid: false });
  for (let i = 0; i < 3; i++) B.b(0.2 + i * 0.14, 1.06, 0.1 - (i & 1) * 0.1, 0.075, 0.12, 0.075, '#ice', { p: b, sf: 'glass', solid: false });
};
D.dart = B => {
  const b = B.b(0, 0, 0.02, 0.5, 0.5, 0.04, WD, { f: 'dart', solid: false });
  B.b(0.05, 0.3, 0.09, 0.02, 0.02, 0.12, '#red', { p: b, solid: false });
  B.b(-0.06, 0.22, 0.09, 0.02, 0.02, 0.12, '#sky', { p: b, solid: false });
};
D.winerack = B => {
  const s = [-1, 1].map(x => B.b(x * 0.58, 0, 0.17, 0.04, 1.4, 0.32, WD));
  for (let i = 0; i < 5; i++) {
    const y = 0.05 + i * 0.27,
      r = B.b(0, y, 0.17, 1.12, 0.025, 0.3, WD, { needs: s, min: 1, solid: false });
    B.b(0, y + 0.03, 0.15, 1.08, 0.15, 0.26, '#umber', { p: r, f: 'toolsrow', sf: 'glass', solid: false });
  }
  B.parts
    .filter(p => p.uv && p.surface === 'glass')
    .forEach(p => {
      p.uv = [spriteUV('bottles', 'front'), swatchUV('umber', 'all')];
    });
};
D.paint = B => {
  B.solid = false;
  [
    ['#white', 0, 0],
    ['#teal', 0.24, 0.05],
    ['#terracotta', 0.1, 0.22],
  ].forEach(([c, x, z]) => {
    const b = B.b(x, 0, z, 0.19, 0.22, 0.19, '#silver', { sf: 'metal' });
    B.b(x, 0.06, z, 0.196, 0.11, 0.196, c, { p: b, sf: 'paper' });
  });
  B.b(0.1, 0.22, 0.02, 0.05, 0.03, 0.26, WL, { p: 0, rot: [0, 0.6, 0] });
};
D.ladder = B => {
  B.solid = false;
  const s = [-1, 1].map(x => B.b(x * 0.19, 0, 0.14, 0.05, 2.0, 0.07, '#mustard', { sf: 'metal', rot: [-0.09, 0, 0] }));
  for (let i = 0; i < 6; i++) B.b(0, 0.24 + i * 0.3, 0.24 - i * 0.027, 0.36, 0.03, 0.07, M, { needs: s, min: 1 });
};
D.sacks = B => {
  const a = B.b(0, 0, 0, 0.5, 0.18, 0.36, 'fabric_linen');
  const b = B.b(0.03, 0.18, 0.01, 0.48, 0.17, 0.34, 'fabric_linen', { p: a, rot: [0, 0.15, 0] });
  B.b(-0.02, 0.35, 0, 0.44, 0.15, 0.32, '#cork', { p: b, sf: F, rot: [0, -0.2, 0], solid: false });
  B.b(0.5, 0, 0.05, 0.3, 0.42, 0.3, '#cork', { sf: F });
  B.b(0.5, 0.4, 0.05, 0.22, 0.08, 0.22, '#clay', { p: 3, solid: false });
};
D.bin = (B, c = '#forest') => {
  const b = B.b(0, 0.06, 0, 0.55, 0.92, 0.6, c, { hp: 60 });
  B.b(0, 0.98, 0.02, 0.6, 0.06, 0.68, c, { p: b, solid: false });
  for (const x of [-1, 1]) B.b(x * 0.24, 0, -0.24, 0.08, 0.2, 0.2, '#tyre', { p: b, solid: false });
  B.b(0, 0.9, -0.33, 0.44, 0.04, 0.05, '#shadow', { p: b, solid: false });
};
// ───────── terrace / garden
D.gtable = B => {
  const L = legs(B, 1.3, 0.8, 0.7, 0.06, 'deck');
  const t = [];
  for (let i = 0; i < 5; i++) t.push(B.b(0, 0.7, -0.36 + i * 0.18, 1.4, 0.04, 0.165, 'deck', { needs: L, min: 3 }));
  B.b(-0.3, 0.74, 0, 0.2, 0.24, 0.14, '#ice', { p: t[2], sf: 'glass', solid: false });
  for (const [x, z] of [
    [-0.1, 0.18],
    [0.35, -0.2],
    [0.4, 0.18],
  ])
    B.b(x, 0.74, z, 0.07, 0.11, 0.07, '#orange', { p: t[z > 0 ? 3 : 1], sf: 'glass', solid: false });
  B.b(0.1, 0.74, 0, 0.36, 0.03, 0.24, '#bone', { p: t[2], sf: 'tile', solid: false });
};
D.gchair = B => {
  const L = legs(B, 0.5, 0.5, 0.4, 0.045, 'deck');
  for (let i = 0; i < 3; i++) B.b(0, 0.4, -0.16 + i * 0.16, 0.52, 0.03, 0.14, 'deck', { needs: L, min: 2 });
  const u = [-1, 1].map(x => B.b(x * 0.23, 0.42, -0.24, 0.045, 0.5, 0.04, 'deck', { p: 5, solid: false, rot: [-0.12, 0, 0] }));
  for (let i = 0; i < 3; i++) B.b(0, 0.52 + i * 0.14, -0.26 - i * 0.017, 0.5, 0.1, 0.025, 'deck', { needs: u, min: 1, solid: false });
  B.b(0, 0.43, 0, 0.44, 0.05, 0.42, '#terracotta', { p: 5, sf: F, solid: false });
};
D.parasol = B => {
  B.b(0, 0, 0, 0.5, 0.09, 0.5, 'concrete', { solid: false });
  const p = B.b(0, 0.09, 0, 0.045, 2.35, 0.045, WL, { p: 0, solid: false });
  for (let i = 0; i < 3; i++) {
    const w = 2.3 - i * 0.7;
    B.b(0, 2.05 + i * 0.13, 0, w, 0.13, w, i & 1 ? '#cream' : '#terracotta', { p, sf: F, solid: false });
  }
};
D.bbq = B => {
  const L = legs(B, 0.7, 0.44, 0.6, 0.05, MD);
  const b = B.b(0, 0.6, 0, 0.74, 0.22, 0.48, '#rubber', { needs: L, min: 3, sf: 'metal', hp: 110 });
  B.b(0, 0.82, 0, 0.72, 0.24, 0.46, '#crimson', { p: b, f: 'bbq', sf: 'metal' });
  B.b(0, 0.92, 0.27, 0.44, 0.03, 0.04, WL, { p: 5, solid: false });
  B.b(0.55, 0.76, 0, 0.34, 0.03, 0.42, 'deck', { p: b, solid: false });
  B.b(0.55, 0.79, 0.05, 0.08, 0.17, 0.08, '#red', { p: 7, solid: false });
  B.b(0, 0.2, 0, 0.6, 0.03, 0.36, MD, { p: 0, solid: false });
  B.b(0.12, 0.23, 0, 0.24, 0.34, 0.24, '#silver', { p: 9, sf: 'metal', solid: false });
};
D.planter = (B, w = 1.2, seed = 1) => {
  const r = rng(seed * 19),
    b = B.b(0, 0, 0, w, 0.36, 0.34, 'deck', { hp: 60 });
  B.b(0, 0.33, 0, w - 0.08, 0.05, 0.26, 'dirt', { p: b, solid: false });
  const n = Math.round(w / 0.3);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + ((i + 0.5) * w) / n;
    clump(B, x, 0.33, 0, 0.36, 0.3 + r() * 0.12, b, 2);
    B.b(x + 0.05, 0.62 + r() * 0.1, 0.06, 0.09, 0.08, 0.09, ['#rose', '#lemon', '#snow', '#orange', '#lilac'][Math.floor(r() * 5)], {
      p: b,
      rot: [0, r() * 2, 0.2],
      solid: false,
    });
  }
};
D.lights = (B, len = 5.6, lamp) => {
  B.solid = false;
  const P = [-1, 1].map(x => B.b((x * len) / 2, 0, 0, 0.06, 2.3, 0.06, WD));
  const n = 9;
  for (let i = 0; i < n; i++) {
    const t = ((i + 0.5) / n) * 2 - 1,
      y = 2.02 + t * t * 0.24,
      k = B.b((t * len) / 2, y, 0, len / n + 0.02, 0.016, 0.016, '#shadow', { needs: P, min: 2, rot: [0, 0, t * 0.17] });
    B.b((t * len) / 2, y - 0.1, 0, 0.07, 0.09, 0.07, '#glowwarm', { p: k, sf: 'glass', em: 3.5, lamp: i === 4 ? lamp : undefined });
  }
};
D.lounger = B => {
  const L = [
    [-1, 0.2],
    [1, 0.2],
    [-1, 1.5],
    [1, 1.5],
  ].map(([x, z]) => B.b(x * 0.26, 0, z, 0.05, 0.28, 0.05, 'deck', { solid: false }));
  const f = B.b(0, 0.28, 0.85, 0.62, 0.05, 1.7, 'deck', { needs: L, min: 3 });
  B.b(0, 0.33, 1.1, 0.56, 0.08, 1.2, '#teal', { p: f, sf: F, solid: false });
  B.b(0, 0.42, 0.26, 0.58, 0.08, 0.72, '#teal', { p: f, sf: F, rot: [0.6, 0, 0], solid: false });
};
D.doorleaf = (B, spr = 'door_white', w = 0.92, open = 1) => {
  const c = spr === 'door_front' ? '#teal' : '#bone',
    b = B.b(w / 2, 0.02, 0, w, 2.12, 0.045, c, { f: spr, bk: spr, sf: 'wood', hp: 70, solid: false, grain: false });
  B.b(w - 0.07, 1.0, 0.05, 0.05, 0.05, 0.06, '#brass', { p: b, sf: 'metal', solid: false });
  B.b(w - 0.07, 1.0, -0.05, 0.05, 0.05, 0.06, '#brass', { p: b, sf: 'metal', solid: false });
};
D.shutters = (B, w, h, c = '#teal') => {
  B.solid = false;
  for (const x of [-1, 1]) {
    const b = B.b(x * (w / 2 + 0.3), 0, 0.03, 0.36, h, 0.035, c, { sf: 'wood', hp: 24 });
    for (let i = 0; i < 2; i++)
      B.b(x * (w / 2 + 0.3), h * (0.08 + i * 0.46), 0.05, 0.25, h * 0.38, 0.012, 'garage_door', { p: b, a: '#forest', sf: 'wood', hp: 16 });
  }
};
D.flowerbox = (B, w) => {
  B.solid = false;
  const b = B.b(0, 0, 0.13, w, 0.2, 0.22, WW, { hp: 24 });
  for (let i = 0; i < Math.round(w / 0.28); i++) {
    const x = -w / 2 + 0.14 + i * 0.28;
    clump(B, x, 0.15, 0.13, 0.32, 0.24, b, 2);
    if (i % 2 === 0) B.b(x + 0.05, 0.33, 0.18, 0.09, 0.08, 0.09, ['#red', '#lemon', '#pink'][i % 3], { p: b });
  }
};

// ───────── round 2: landmarks and lived-in detail
D.door = (B, w, spr = 'door_white') => {
  const c = { door_front: '#teal', door_steel: 'steel', door_office: 'wood_dark' }[spr] || 'wood_white',
    b = B.b(w / 2, 0.015, 0, w, 2.17, 0.042, c, { f: spr, bk: spr, sf: spr === 'door_steel' ? 'metal' : 'wood', hp: spr === 'door_steel' ? 150 : 60, solid: false, grain: false, flat: 1 });
  for (const z of [-0.045, 0.045]) {
    B.b(w - 0.075, 0.98, z * 0.75, 0.045, 0.12, 0.012, '#brass', { p: b, sf: 'metal', solid: false });
    B.b(w - 0.1, 1.03, z * 1.25, 0.11, 0.022, 0.022, '#brass', { p: b, sf: 'metal', solid: false });
  }
};
D.sign = (B, t) => {
  B.b(0, 0, 0.012, 0.56, 0.112, 0.02, '#brass', { f: SPRITES['sign_' + t] ? 'sign_' + t : 'plate_' + t, sf: 'metal', solid: false, hp: 10, flat: 1 });
};
D.skirt = (B, L, tex = WW) => {
  B.b(0, 0, 0.011, L, 0.1, 0.022, tex, { solid: false, hp: 16 });
};
D.canoe = B => {
  const S = [-1, 1].map(z => {
    const L = [-1, 1].map(x => B.b(x * 0.26, 0, z * 0.8, 0.05, 0.62, 0.05, WL, { rot: [0, 0, x * 0.22], solid: true }));
    return B.b(0, 0.6, z * 0.8, 0.8, 0.07, 0.09, WL, { needs: L, min: 1, solid: true });
  });
  const k = B.b(0, 0.67, 0, 0.3, 0.05, 1.7, WL, { needs: S, min: 1, hp: 70, solid: true });
  for (const x of [-1, 1]) {
    for (const [y, o, a] of [
      [0.7, 0.2, 0.95],
      [0.83, 0.29, 0.35],
    ])
      B.b(x * o, y, 0, 0.03, 0.17, 1.8, WL, { p: k, rot: [0, 0, -x * a], solid: false, grain: false });
    B.b(x * 0.325, 0.985, 0, 0.045, 0.035, 1.8, WD, { p: k, solid: false });
    for (const z of [-1, 1]) {
      B.b(x * 0.17, 0.72, z * 1.13, 0.03, 0.27, 0.6, WL, { p: k, rot: [0, z * x * -0.42, -x * 0.35], solid: false, grain: false });
      B.b(x * 0.2, 0.99, z * 1.12, 0.04, 0.035, 0.62, WD, { p: k, rot: [0, z * x * -0.42, 0], solid: false });
    }
  }
  for (const z of [-1.42, 1.42]) B.b(0, 0.76, z, 0.05, 0.36, 0.08, WD, { p: k, rot: [z * 0.18, 0, 0], solid: false });
  for (const z of [-0.5, 0.45]) B.b(0, 0.93, z, 0.6, 0.03, 0.16, WD, { p: k, solid: false });
  B.b(0.1, 0.95, -0.4, 0.07, 0.03, 1.5, '#mustard', { p: k, rot: [0, 0.15, 0], sf: 'wood', solid: false });
  B.b(-0.05, 1.0, -1.1, 0.17, 0.02, 0.36, '#mustard', { p: k, rot: [0, 0.15, 0], sf: 'wood', solid: false });
};
D.barrel = (B, two) => {
  const one = (x, z, y = 0, p = -1) => {
    const a = B.b(x, y, z, 0.52, 0.78, 0.36, WD, { p, solid: true, hp: 80 });
    B.b(x, y, z, 0.36, 0.78, 0.52, WD, { p: a, solid: true, hp: 80 });
    B.b(x, y + 0.14, z, 0.45, 0.5, 0.45, WD, { p: a, rot: [0, 0.785, 0], solid: false });
    for (const h of [0.1, 0.62]) {
      B.b(x, y + h, z, 0.535, 0.05, 0.375, '#iron', { p: a, sf: 'metal', solid: false });
      B.b(x, y + h, z, 0.375, 0.05, 0.535, '#iron', { p: a, sf: 'metal', solid: false });
    }
    return a;
  };
  one(0, 0);
  if (two) {
    one(0.6, 0.1);
    B.b(0.55, 0.78, 0.1, 0.2, 0.26, 0.2, '#forest', { p: 0, sf: 'glass', solid: false });
  }
  B.b(0.0, 0.3, 0.27, 0.05, 0.05, 0.1, '#brass', { p: 0, sf: 'metal', solid: false });
};
D.pallet = B => {
  let p = -1;
  for (const y of [0, 0.14]) {
    for (const z of [-0.45, 0, 0.45]) B.b(0, y, z, 1.0, 0.1, 0.09, WL, { p, solid: false });
    p = B.b(0, y + 0.1, 0, 1.05, 0.035, 1.0, 'deck', { p, solid: true, hp: 60 });
  }
  const a = B.b(-0.24, 0.275, -0.22, 0.52, 0.46, 0.5, WL, { p, sd: 'crate', t: 'crate', hp: 60 }),
    b = B.b(0.27, 0.275, -0.18, 0.44, 0.34, 0.5, 'cardboard', { p });
  B.b(-0.2, 0.275, 0.28, 0.56, 0.3, 0.4, 'fabric_linen', { p, solid: true });
  B.b(0.28, 0.275, 0.3, 0.38, 0.26, 0.38, WL, { p, sd: 'crate', t: 'crate' });
  B.b(-0.2, 0.735, -0.2, 0.4, 0.3, 0.4, WL, { p: a, sd: 'crate', t: 'crate', rot: [0, 0.3, 0] });
  B.b(0.27, 0.615, -0.18, 0.3, 0.1, 0.24, '#brickred', { p: b, sf: 'metal', solid: false });
};
D.jukebox = (B, lamp) => {
  const b = B.b(0, 0, 0.27, 0.8, 1.0, 0.5, WD, { hp: 110 });
  B.b(0, 1.0, 0.27, 0.72, 0.24, 0.48, WD, { p: b });
  B.b(0, 1.24, 0.27, 0.52, 0.12, 0.44, WD, { p: b, solid: false });
  B.b(0, 0.04, 0.525, 0.78, 1.3, 0.02, '#ember', { p: b, f: 'jukebox', em: 0.9, lamp, sf: 'electronics', solid: false });
  for (const x of [-1, 1]) B.b(x * 0.41, 0.05, 0.5, 0.05, 1.0, 0.07, '#neon', { p: b, em: 1.4, sf: 'glass', solid: false });
};
D.neonsign = (B, lamp) => {
  B.solid = false;
  const p = B.b(0, 0, 0.02, 1.15, 0.5, 0.03, 'plastic_dark', { f: 'neon', em: 1.5, lamp, sf: 'electronics', flat: 1 });
  for (const x of [-0.4, 0.4]) B.b(x, 0.5, 0.02, 0.012, 0.24, 0.012, '#chrome', { p, fine: 1 });
};
D.potrack = B => {
  B.solid = false;
  const H = [-0.55, 0.55].map(x => B.b(x, -0.5, 0, 0.016, 0.5, 0.016, '#shadow'));
  const r = B.b(0, -0.53, 0, 1.3, 0.03, 0.03, '#iron', { needs: H, min: 1, sf: 'metal' });
  [
    [-0.5, '#copper', 0.22],
    [-0.24, '#iron', 0.26],
    [0.26, '#copper', 0.2],
    [0.5, '#silver', 0.18],
  ].forEach(([x, c, w]) => {
    const h = B.b(x, -0.74, 0, 0.022, 0.21, 0.022, c, { p: r, sf: 'metal' });
    B.b(x, -0.74 - w, 0, w, w, 0.07, c, { p: h, sf: 'metal' });
    B.b(x, -0.73 - w * 0.96, 0.037, w * 0.8, w * 0.86, 0.01, '#gunmetal', { p: h, sf: 'metal', fine: 1 });
  });
};
D.kettle = B => {
  B.solid = false;
  const b = B.b(0, 0, 0, 0.2, 0.13, 0.2, '#crimson', { sf: 'metal' });
  B.b(0, 0.13, 0, 0.15, 0.035, 0.15, '#crimson', { p: b, sf: 'metal' });
  B.b(0, 0.165, 0, 0.04, 0.03, 0.04, '#black', { p: b });
  B.b(0.13, 0.05, 0, 0.1, 0.035, 0.035, '#crimson', { p: b, rot: [0, 0, 0.6], sf: 'metal' });
  B.b(-0.02, 0.2, 0, 0.16, 0.022, 0.03, '#black', { p: b });
  for (const x of [-0.09, 0.06]) B.b(x, 0.13, 0, 0.02, 0.08, 0.02, '#black', { p: b, fine: 1 });
};
D.knives = B => {
  B.solid = false;
  const b = B.b(0, 0, 0, 0.12, 0.2, 0.16, WD, { rot: [-0.2, 0, 0] });
  for (let i = 0; i < 4; i++) B.b(-0.036 + (i % 2) * 0.07, 0.18, -0.06 + (i >> 1) * 0.06, 0.022, 0.1, 0.03, '#black', { p: b, rot: [-0.2, 0, 0] });
};
D.utensils = B => {
  B.solid = false;
  const r = B.b(0, 0.3, 0.03, 0.8, 0.02, 0.02, '#chrome', { sf: 'metal' });
  [
    ['#silver', 0.26],
    [WD, 0.28],
    ['#silver', 0.22],
    ['#red', 0.24],
    [WL, 0.27],
  ].forEach(([c, l], i) => {
    const h = B.b(-0.32 + i * 0.16, 0.3 - l, 0.03, 0.02, l, 0.014, c, { p: r });
    B.b(-0.32 + i * 0.16, 0.27 - l, 0.03, 0.07, 0.07, 0.016, c, { p: h });
  });
};
D.sideplates = B => {
  B.solid = false;
  for (let i = 0; i < 5; i++) B.b(0, i * 0.018, 0, 0.24 - i * 0.004, 0.012, 0.24, i & 1 ? '#ice' : '#snow', { p: i - 1, sf: 'tile' });
  B.b(0.24, 0, 0.02, 0.09, 0.09, 0.09, '#mustard', { sf: 'tile' });
  B.b(0.36, 0, -0.03, 0.09, 0.09, 0.09, '#teal', { sf: 'tile' });
};
D.screen = B => {
  const p = B.b(0.4, 0.57, 0.77, 0.82, 1.4, 0.02, '#ice', { sf: 'glass', hp: 8, flat: 1, solid: false });
  B.b(0.4, 1.97, 0.77, 0.84, 0.03, 0.04, '#chrome', { p, sf: 'metal', solid: false });
  const r = B.b(-0.42, 2.02, 0.77, 0.85, 0.025, 0.025, '#chrome', { sf: 'metal', solid: false });
  for (let i = 0; i < 4; i++)
    B.b(-0.78 + i * 0.1, 0.5, 0.77 + (i & 1) * 0.045, 0.1, 1.5, 0.03, i & 1 ? '#snow' : '#sky', { p: r, sf: F, flat: 1, solid: false });
  B.b(-0.82, 1.55, 0.35, 0.03, 0.5, 0.03, '#chrome', { sf: 'metal', solid: false });
  B.b(-0.72, 2.03, 0.35, 0.22, 0.03, 0.14, '#chrome', { p: B.parts.length - 1, sf: 'metal', solid: false });
};
D.hamper = (B, c = '#cork') => {
  const b = B.b(0, 0, 0, 0.42, 0.56, 0.34, c, { sf: F });
  B.b(0, 0.56, 0, 0.45, 0.04, 0.37, WL, { p: b, rot: [0, 0, 0.06], solid: false });
  B.b(-0.1, 0.5, 0.17, 0.2, 0.16, 0.03, '#rose', { p: b, sf: F, solid: false });
};
D.airer = B => {
  const L = [-1, 1].flatMap(z =>
    [-0.6, 0.6].map(x => B.b(x, 0, z * 0.24, 0.025, 0.95, 0.025, '#white', { sf: 'metal', rot: [z * 0.26, 0, 0], solid: false })),
  );
  const t = [-0.26, 0, 0.26].map(z => B.b(0, 0.92, z, 1.25, 0.02, 0.02, '#white', { needs: L, min: 3, sf: 'metal', solid: false }));
  [
    ['#denim', -0.4, 0, 0.5],
    ['#snow', 0.0, 0, 0.42],
    ['#rose', 0.38, 0, 0.36],
    ['#lemon', -0.3, 2, 0.46],
    ['#sky', 0.2, 2, 0.55],
  ].forEach(([c, x, k, h]) => {
    const z = [-0.26, 0, 0.26][k];
    B.b(x, 0.93 - h, z + 0.02, 0.3, h, 0.018, c, { p: t[k], sf: F, flat: 1, solid: false });
    B.b(x, 0.93, z, 0.3, 0.02, 0.05, c, { p: t[k], sf: F, solid: false });
  });
};
D.dogbed = B => {
  B.solid = false;
  const b = B.b(0, 0, 0, 0.7, 0.07, 0.52, '#brown', { sf: F, flat: 1 });
  for (const [x, z, w, d] of [
    [0, -0.27, 0.8, 0.1],
    [-0.37, 0, 0.1, 0.5],
    [0.37, 0, 0.1, 0.5],
    [0, 0.27, 0.8, 0.08],
  ])
    B.b(x, 0, z, w, z > 0.2 ? 0.1 : 0.17, d, 'fabric_mustard', { p: b });
  B.b(-0.1, 0.07, 0.05, 0.13, 0.04, 0.05, '#bone', { p: b, rot: [0, 0.5, 0] });
  const c = B.b(0.68, 0, 0.1, 0.2, 0.06, 0.2, '#red');
  B.b(0.68, 0.05, 0.1, 0.15, 0.015, 0.15, '#brown', { p: c });
};
D.boots = (B, c = '#forest') => {
  B.solid = false;
  for (const x of [-0.08, 0.08]) {
    const b = B.b(x, 0.02, 0.08, 0.1, 0.07, 0.26, c, { sf: F });
    B.b(x, 0, 0.08, 0.11, 0.025, 0.28, '#black', { p: b });
    B.b(x, 0.08, 0, 0.1, 0.24, 0.12, c, { p: b, sf: F });
    B.b(x, 0.31, 0, 0.11, 0.025, 0.13, '#black', { p: b, fine: 1 });
  }
};
D.sportbag = B => {
  const b = B.b(0, 0, 0, 0.6, 0.26, 0.28, '#navy', { sf: F, solid: false });
  B.b(0, 0.24, 0, 0.5, 0.06, 0.2, '#navy', { p: b, sf: F, solid: false });
  for (const x of [-0.18, 0.18]) B.b(x, 0.0, 0, 0.04, 0.29, 0.29, '#mustard', { p: b, sf: F, solid: false });
  B.b(0.42, 0, 0.1, 0.2, 0.2, 0.2, '#orange', { sf: 'plastic', rot: [0.3, 0.4, 0.2], solid: false });
};
D.garlic = B => {
  B.solid = false;
  const r = B.b(0, 0.7, 0.06, 1.3, 0.03, 0.03, WD);
  for (const x of [-0.6, 0.6]) B.b(x, 0.7, 0.03, 0.03, 0.03, 0.08, WD, { p: r });
  [
    [-0.45, '#snow', 4],
    [-0.2, '#rust', 3],
    [0.3, '#red', 5],
  ].forEach(([x, c, n]) => {
    for (let i = 0; i < n; i++) B.b(x + (i & 1 ? 0.025 : -0.025), 0.6 - i * 0.085, 0.07, 0.075, 0.075, 0.075, c, { p: r, rot: [0, i, 0.4] });
  });
  const h = B.b(0.06, 0.34, 0.08, 0.16, 0.3, 0.13, '#terracotta', { p: r, sf: F });
  B.b(0.06, 0.62, 0.08, 0.05, 0.08, 0.05, '#bone', { p: h });
};
D.apples = (B, c = '#red') => {
  const b = B.b(0, 0, 0, 0.5, 0.03, 0.36, WL, { solid: false });
  for (const z of [-0.17, 0.17]) for (const y of [0.03, 0.13]) B.b(0, y, z, 0.5, 0.08, 0.02, WL, { p: b, solid: false });
  for (const x of [-0.24, 0.24]) B.b(x, 0.03, 0, 0.02, 0.19, 0.34, WL, { p: b, solid: false, grain: false });
  for (let i = 0; i < 8; i++)
    B.b(-0.17 + (i % 4) * 0.112, 0.13 + (i & 1) * 0.02, i < 4 ? -0.08 : 0.07, 0.095, 0.085, 0.095, i % 3 ? c : '#lime', {
      p: b,
      rot: [0, i, 0],
      solid: false,
      fine: i & 1,
    });
};
D.freezer = B => {
  const b = B.b(0, 0.06, 0.32, 1.2, 0.76, 0.6, 'plastic', { sf: 'metal', hp: 150 });
  B.b(0, 0, 0.32, 1.1, 0.06, 0.5, '#shadow', {});
  B.b(0, 0.82, 0.32, 1.23, 0.08, 0.63, '#snow', { p: b, sf: 'metal', flat: 1, solid: false });
  B.b(0, 0.8, 0.64, 0.22, 0.035, 0.03, '#chrome', { p: b, sf: 'metal', solid: false });
  B.b(0.4, 0.62, 0.625, 0.18, 0.07, 0.012, '#denim', { p: b, solid: false });
  B.b(-0.3, 0.9, 0.3, 0.5, 0.3, 0.36, 'cardboard', { p: b, solid: false });
  B.b(0.3, 0.9, 0.3, 0.28, 0.2, 0.26, '#rust', { p: b, sf: 'plastic', solid: false });
};
D.opener = B => {
  B.solid = false;
  const m = B.b(0, -0.24, -2.3, 0.4, 0.2, 0.5, '#silver', { sf: 'metal' });
  for (const x of [-0.15, 0.15]) B.b(x, -0.06, -2.3, 0.03, 0.06, 0.03, MD, { p: m });
  B.b(0, -0.16, -0.95, 0.07, 0.05, 2.3, MD, { p: m, grain: false });
  B.b(0, -0.21, -0.2, 0.05, 0.05, 0.12, '#red', { p: m });
  for (const x of [-1.7, 1.7]) B.b(x, -0.2, -0.9, 0.06, 0.08, 2.0, '#silver', { sf: 'metal' });
};
D.dressform = B => {
  const s = B.b(0, 0, 0, 0.045, 0.95, 0.045, WD, { solid: false });
  for (const a of [0, 1.57]) B.b(0, 0, 0, 0.42, 0.03, 0.05, WD, { p: s, rot: [0, a, 0], solid: false });
  const h = B.b(0, 0.85, 0, 0.32, 0.16, 0.22, '#plum', { p: s, sf: F, solid: false });
  B.b(0, 0.6, 0, 0.46, 0.3, 0.34, '#plum', { p: h, sf: F, flat: 1, solid: false });
  B.b(0, 0.35, 0, 0.56, 0.28, 0.42, '#plum', { p: h, sf: F, flat: 1, solid: false });
  B.b(0, 1.0, 0, 0.25, 0.14, 0.19, '#plum', { p: h, sf: F, solid: false });
  const t = B.b(0, 1.13, 0, 0.36, 0.22, 0.23, '#plum', { p: h, sf: F, solid: false });
  B.b(0, 1.35, 0, 0.1, 0.08, 0.1, '#bone', { p: t, sf: F, solid: false });
  B.b(0, 1.43, 0, 0.05, 0.05, 0.05, WD, { p: t, solid: false });
  B.b(0, 0.98, 0, 0.28, 0.035, 0.21, '#gold', { p: h, solid: false });
};
D.slippers = B => {
  B.solid = false;
  for (const x of [-0.08, 0.08]) {
    const b = B.b(x, 0, 0, 0.09, 0.025, 0.24, '#rose', { sf: F });
    B.b(x, 0.02, 0.05, 0.095, 0.05, 0.12, '#rose', { p: b, sf: F });
  }
};
D.mobile = B => {
  B.solid = false;
  const c = B.b(0, -0.3, 0, 0.01, 0.3, 0.01, '#chalk');
  const a = B.b(0, -0.31, 0, 0.9, 0.015, 0.015, WL, { p: c, rot: [0, 0.5, 0] }),
    b = B.b(0, -0.31, 0, 0.7, 0.015, 0.015, WL, { p: c, rot: [0, 2.0, 0] });
  B.b(0, -0.52, 0, 0.17, 0.17, 0.17, '#lemon', { p: c, em: 0.7, rot: [0.6, 0.5, 0] });
  [
    [0.4, -0.22, 0.08, '#rust', a, 0.18],
    [-0.4, 0.22, 0.12, '#sky', a, 0.26],
    [0.15, 0.32, 0.1, '#orange', b, 0.16],
    [-0.15, -0.32, 0.07, '#lilac', b, 0.3],
  ].forEach(([x, z, w, q, p, l], i) => {
    const l2 = B.b(x, -0.31 - l, z, 0.006, l, 0.006, '#chalk', { p });
    B.b(x, -0.31 - l - w, z, w, w, w, q, { p: l2, rot: [0.6, 0.7, 0] });
    if (i === 1) B.b(x, -0.31 - l - w * 0.6, z, w * 2, 0.012, w * 2, '#sand', { p: l2, rot: [0.3, 0.4, 0] });
  });
};
D.heights = B => {
  B.b(0, 0, 0.01, 0.2, 1.5, 0.018, WL, { f: 'heights', solid: false, hp: 10, grain: false });
};
D.laptop = B => {
  B.solid = false;
  const b = B.b(0, 0, 0.05, 0.34, 0.018, 0.24, '#silver', { t: 'keyboard', sf: 'electronics', flat: 1 });
  B.b(0, 0.018, -0.09, 0.34, 0.22, 0.014, '#silver', { p: b, f: 'laptop', em: 0.6, sf: 'electronics', rot: [-0.25, 0, 0], flat: 1 });
};
D.papers = (B, seed = 1) => {
  B.solid = false;
  const r = rng(seed * 3);
  for (let i = 0; i < 4; i++)
    B.b((r() - 0.5) * 0.1, i * 0.012, (r() - 0.5) * 0.08, 0.21, 0.011, 0.29, i === 3 ? '#bone' : ['#snow', '#lemon', '#sky'][i], {
      p: i - 1,
      rot: [0, (r() - 0.5) * 0.7, 0],
      ...(i === 3 ? { t: 'news' } : {}),
      sf: 'paper',
    });
};
D.libladder = B => {
  const S = [-0.2, 0.2].map(x => B.b(x, 0, 0.3, 0.05, 2.15, 0.06, WL, { rot: [-0.14, 0, 0], solid: false }));
  for (let i = 0; i < 6; i++) B.b(0, 0.25 + i * 0.32, 0.41 - i * 0.044, 0.38, 0.035, 0.09, WL, { needs: S, min: 1, solid: false });
};
D.plane = B => {
  B.solid = false;
  const w = B.b(0, -0.35, 0, 0.006, 0.35, 0.006, '#chalk'),
    f = B.b(0, -0.45, 0, 0.11, 0.11, 0.55, '#crimson', { p: w });
  B.b(0, -0.47, 0.06, 0.95, 0.018, 0.16, '#cream', { p: f, flat: 1 });
  B.b(0, -0.31, 0.06, 0.95, 0.018, 0.16, '#cream', { p: f, flat: 1 });
  for (const x of [-0.36, 0.36]) B.b(x, -0.46, 0.06, 0.016, 0.16, 0.02, WL, { p: f });
  B.b(0, -0.42, -0.25, 0.32, 0.014, 0.1, '#cream', { p: f });
  B.b(0, -0.41, -0.26, 0.014, 0.14, 0.09, '#crimson', { p: f });
  B.b(0, -0.41, 0.29, 0.03, 0.3, 0.014, WL, { p: f, rot: [0, 0, 0.7] });
};
D.magazines = B => {
  B.solid = false;
  const b = B.b(0, 0.04, 0, 0.4, 0.03, 0.22, WD);
  for (const z of [-0.1, 0.1]) B.b(0, 0, z, 0.4, 0.28, 0.02, WD, { p: b });
  for (let i = 0; i < 4; i++)
    B.b(-0.02 + i * 0.01, 0.07, -0.06 + i * 0.04, 0.32, 0.27 + (i & 1) * 0.03, 0.02, ['#red', '#sky', '#lemon', '#teal'][i], {
      p: b,
      sf: 'paper',
      rot: [0.06 * (i - 1.5), 0, 0],
    });
};
D.vacuum = B => {
  const b = B.b(0, 0.08, 0, 0.34, 0.34, 0.34, '#red', { sf: 'plastic', solid: false });
  B.b(0, 0.42, 0, 0.3, 0.12, 0.3, '#black', { p: b, solid: false });
  for (const [x, z] of [
    [-0.15, 0.15],
    [0.15, 0.15],
    [0, -0.17],
  ])
    B.b(x, 0, z, 0.07, 0.09, 0.07, '#black', { p: b, solid: false, fine: 1 });
  let k = b;
  for (let i = 0; i < 4; i++)
    k = B.b(0.2 + i * 0.13, 0.2 - i * 0.06, 0.1 + i * 0.05, 0.17, 0.045, 0.045, '#slate', { p: k, rot: [0, -0.35, -0.4], solid: false });
};
D.sawhorse = B => {
  const S = [-0.5, 0.5]
    .map(x => {
      const l = [-1, 1].map(z => B.b(x, 0, z * 0.17, 0.05, 0.66, 0.05, WL, { rot: [z * -0.24, 0, 0], solid: false }));
      return l;
    })
    .flat();
  const t = B.b(0, 0.64, 0, 1.25, 0.08, 0.1, WL, { needs: S, min: 3, solid: true });
  B.b(0.1, 0.72, 0, 1.5, 0.03, 0.24, WL, { p: t, rot: [0, 0.12, 0], solid: false });
};
D.cuerack = B => {
  B.solid = false;
  const a = B.b(0, 0.25, 0.02, 0.6, 0.07, 0.04, WD),
    b = B.b(0, 1.0, 0.02, 0.6, 0.07, 0.04, WD);
  for (let i = 0; i < 4; i++) B.b(-0.21 + i * 0.14, 0, 0.055, 0.024, 1.35, 0.024, WL, { p: a });
  B.b(0, 1.12, 0.03, 0.34, 0.1, 0.05, '#denim', { p: b });
};
D.keyrack = B => {
  B.solid = false;
  const p = B.b(0, 0, 0.012, 0.36, 0.12, 0.022, WL);
  for (let i = 0; i < 4; i++) {
    B.b(-0.13 + i * 0.087, 0.02, 0.03, 0.012, 0.012, 0.03, '#brass', { p });
    if (i !== 2) B.b(-0.13 + i * 0.087, -0.06, 0.03, 0.028, 0.08, 0.012, ['#brass', '#red', '', '#silver'][i], { p });
  }
};
D.tray = B => {
  B.solid = false;
  const b = B.b(0, 0, 0, 0.42, 0.02, 0.28, WL);
  B.b(-0.1, 0.02, 0.02, 0.18, 0.015, 0.18, '#snow', { p: b, sf: 'tile' });
  B.b(-0.1, 0.035, 0.02, 0.1, 0.04, 0.09, '#pine', { p: b });
  B.b(0.12, 0.02, -0.04, 0.08, 0.09, 0.08, '#mustard', { p: b, sf: 'tile' });
  B.b(0.11, 0.02, 0.08, 0.05, 0.1, 0.05, '#ice', { p: b, sf: 'glass' });
};
D.cabinetx = B => {
  const b = B.b(0, 0, 0.08, 0.6, 0.62, 0.15, WW, { solid: false });
  B.b(0, 0.03, 0.162, 0.54, 0.56, 0.012, '#ice', { p: b, sf: 'glass', flat: 1, solid: false });
  B.b(0.2, 0.26, 0.17, 0.02, 0.1, 0.02, '#brass', { p: b, solid: false });
};
yardDesigns(D);
// boxes of one design, for static yard pieces
export function design(type, ...args) {
  const B = new Build(type);
  D[type](B, ...args);
  return B.parts;
}

// ═════════════════════════ placement
export const layoutNotes = {};
const CLUTTER = new Set([
  'sideplates',
  'magazines',
  'papers',
  'keyrack',
  'slippers',
  'tray',
  'utensils',
  'knives',
  'mobile',
  'plane',
  'paint',
  'shoes',
  'cone',
  'umbrella',
  'cuerack',
  'heights',
]);
export const TONE = {
  WARM: [0.8, 0.56, 0.33],
  SOFT: [0.74, 0.58, 0.41],
  COOL: [0.72, 0.88, 1.0],
  FIRE: [1.0, 0.42, 0.13],
  BULB: [1.0, 0.68, 0.38],
};
/** the tools to furnish a building with. After the last piece: finish() hangs the doors, puts the names over them and lays the skirting boards */
export function furnisher({ rooms, stairs, panels }) {
  const props = [],
    lamps = [],
    n = {},
    room = id => rooms.find(r => r.id === id),
    PI = Math.PI;
  const put = (type, x, y, z, yaw, ...args) => {
    const B = new Build(type);
    D[type](B, ...args);
    n[type] = (n[type] || 0) + 1;
    props.push({ id: `${type}_${n[type]}`, type, pos: [x, y, z], yaw, parts: B.parts, ...(CLUTTER.has(type) ? { clutter: true } : {}) });
    return props[props.length - 1];
  };
  // half thickness of the wall on a line, so furniture sits flush
  const half = (ax, c, m, y) => {
    const p = panels.find(
      q =>
        q.kind === 'wall' &&
        (ax === 'x' ? q.u[0] : q.u[2]) === 1 &&
        Math.abs((ax === 'x' ? q.origin[2] : q.origin[0]) - c) < 0.01 &&
        m >= (ax === 'x' ? q.origin[0] : q.origin[2]) - 0.01 &&
        m <= (ax === 'x' ? q.origin[0] : q.origin[2]) + q.w + 0.01 &&
        y + 0.1 >= q.origin[1] &&
        y < q.origin[1] + q.h,
    );
    return p ? p.t / 2 : 0;
  };
  // against a wall: side n/s/e/w of the room, m = coordinate along the wall, dy = height above floor
  const at = (rid, side, m, type, dy = 0, ...args) => {
    const r = room(rid),
      y = r.min[1] + dy,
      e = 0.004;
    if (side === 'n') return put(type, m, y, r.min[2] + half('x', r.min[2], m, y) + e, 0, ...args);
    if (side === 's') return put(type, m, y, r.max[2] - half('x', r.max[2], m, y) - e, PI, ...args);
    if (side === 'w') return put(type, r.min[0] + half('z', r.min[0], m, y) + e, y, m, PI / 2, ...args);
    return put(type, r.max[0] - half('z', r.max[0], m, y) - e, y, m, -PI / 2, ...args);
  };
  const on = (rid, x, z, type, yaw = 0, dy = 0, ...args) => put(type, x, room(rid).min[1] + dy, z, yaw, ...args);
  const L = (id, x, y, z, color, power, key) => {
    lamps.push({ id, pos: [x, y, z], color, power, prop: null, ...(key && { key }) });
    return id;
  };
  const hang = (rid, x, z, type, id, color, power, ...args) =>
    on(rid, x, z, type, 0, 2.748, L(id, x, room(rid).min[1] + 2.05, z, color, power), ...args);
  // leaf: the picture of the door in this opening or null, signs: room -> words over its doors, skirt: the board along the walls of this room or null
  function finish({ leaf, signs, fromOutside = new Set(), hallway = /hall/, skirt }) {
    // ── door leaves folded open against the wall, room signs over the doors, skirting boards
    const boxOf = (p, q) => {
      const c = Math.cos(p.yaw),
        s2 = Math.sin(p.yaw),
        hx = Math.abs((c * q.s[0]) / 2) + Math.abs((s2 * q.s[2]) / 2),
        hz = Math.abs((s2 * q.s[0]) / 2) + Math.abs((c * q.s[2]) / 2),
        x = p.pos[0] + c * q.p[0] + s2 * q.p[2],
        z = p.pos[2] - s2 * q.p[0] + c * q.p[2],
        y = p.pos[1] + q.p[1];
      return [x - hx, y - q.s[1] / 2, z - hz, x + hx, y + q.s[1] / 2, z + hz];
    };
    const inside = (x, y, z) => rooms.find(r => x > r.min[0] && x < r.max[0] && z > r.min[2] && z < r.max[2] && y > r.min[1] && y < r.max[1]),
      walls = panels.filter(p => p.kind === 'wall'),
      noDoor = [];
    const used = [];
    for (const p of props) for (const q of p.parts) if (p.type !== 'rug') used.push(boxOf(p, q));
    // no leaf folded back into the outside steps
    for (const s of stairs)
      if (s.cast || s.mat === 'concrete') {
        const h = s.w / 2;
        used.push([s.from[0] + 0.05, s.from[1], s.from[2] - h, s.to[0], s.to[1], s.from[2] + h]);
      }
    const clash = b => used.some(u => u[0] < b[3] && u[3] > b[0] && u[1] < b[4] && u[4] > b[1] && u[2] < b[5] && u[5] > b[2]);
    for (const p of walls)
      for (const o of p.openings)
        if (o.kind === 'door' && leaf(o)) {
          const X = p.u[0] === 1,
            base = X ? p.origin[0] : p.origin[2],
            c = X ? p.origin[2] : p.origin[0],
            y = p.origin[1],
            a0 = base + o.x,
            a1 = a0 + o.w,
            leaves = o.w > 1.5 ? 2 : 1,
            w = o.w / leaves - 0.07;
          let hung = 0;
          const line = walls.filter(
              q => (q.u[0] === 1) === X && Math.abs((X ? q.origin[2] : q.origin[0]) - c) < 0.01 && Math.abs(q.origin[1] - y) < 0.01,
            ),
            solidAt = m =>
              line.some(q => {
                const b = X ? q.origin[0] : q.origin[2];
                return m > b && m < b + q.w && q.h > 2.2 && !q.openings.some(k => m > b + k.x - 0.12 && m < b + k.x + k.w + 0.12 && k.y < 2.2);
              });
          const opts = [];
          for (const side of [1, -1]) for (const end of leaves === 2 ? [0, 1] : [0, 1]) opts.push([side, end]);
          opts.sort((A, B2) => {
            const q = ([s3]) => {
              const r = inside(X ? (a0 + a1) / 2 : c + s3 * 0.4, y + 1, X ? c + s3 * 0.4 : (a0 + a1) / 2);
              return !r ? 2 : hallway.test(r.id) ? 1 : 0;
            };
            return q(A) - q(B2);
          });
          const doneEnd = new Set();
          for (const [side, end] of opts) {
            if (hung >= leaves || doneEnd.has(end)) continue;
            const h0 = end ? a1 + 0.1 : a0 - 0.1,
              h1 = end ? h0 + w : h0 - w,
              off = c + side * (p.t / 2 + 0.062);
            let ok = true;
            for (let t = 0.05; t <= 1; t += 0.1)
              if (!solidAt(h0 + (h1 - h0) * t)) {
                ok = false;
                break;
              }
            const lo = Math.min(h0, h1),
              hi = Math.max(h0, h1),
              pad = 0.035,
              b = X ? [lo, y + 0.03, off - pad, hi, y + 2.18, off + pad] : [off - pad, y + 0.03, lo, off + pad, y + 2.18, hi];
            for (const q of walls)
              if ((q.u[0] === 1) !== X) {
                const m = X ? q.origin[0] : q.origin[2],
                  u0 = X ? q.origin[2] : q.origin[0];
                if (Math.abs(q.origin[1] - y) < 0.01 && off > u0 - 0.2 && off < u0 + q.w + 0.2 && m > lo - 0.12 && m < hi + 0.12) ok = false;
              }
            if (!ok || clash(b)) continue;
            const P = X ? [h0, y, off] : [off, y, h0],
              yaw = X ? (h1 > h0 ? 0 : PI) : h1 > h0 ? -PI / 2 : PI / 2;
            put('door', ...P, yaw, w, leaf(o));
            used.push(b);
            hung++;
            doneEnd.add(end);
          }
          if (!hung)
            for (const [side, end] of opts) {
              // no wall free beside it: let the leaf stand open into the room, in line with the jamb
              const e = end ? a1 + 0.035 : a0 - 0.035,
                n0 = c + side * (p.t / 2 + 0.035),
                n1 = n0 + side * w,
                lo = Math.min(n0, n1),
                hi = Math.max(n0, n1),
                pad = 0.03,
                b = X ? [e - pad, y + 0.03, lo, e + pad, y + 2.18, hi] : [lo, y + 0.03, e - pad, hi, y + 2.18, e + pad],
                far = inside(X ? e : n1, y + 1, X ? n1 : e);
              if (
                !far ||
                clash(b) ||
                walls.some(q => {
                  const qx = q.u[0] === 1,
                    u0 = qx ? q.origin[0] : q.origin[2],
                    k = qx ? q.origin[2] : q.origin[0];
                  if (Math.abs(q.origin[1] - y) > 0.01 || q === p) return false;
                  const cu = qx ? [b[0], b[3]] : [b[2], b[5]],
                    ck = qx ? [b[2], b[5]] : [b[0], b[3]];
                  return cu[1] > u0 && cu[0] < u0 + q.w && ck[0] < k + q.t / 2 && ck[1] > k - q.t / 2 && !(qx === X && Math.abs(k - c) < 0.01);
                })
              )
                continue;
              put(
                'door',
                X ? e : n0,
                y,
                X ? n0 : e,
                X ? (side > 0 ? -PI / 2 : PI / 2) : side > 0 ? 0 : PI,
                w,
                leaf(o),
              );
              used.push(b);
              hung = 1;
              break;
            }
          if (!hung) noDoor.push(o.id);
          for (const side of [1, -1]) {
            const m = (a0 + a1) / 2,
              here = inside(X ? m : c + side * 0.4, y + 1, X ? c + side * 0.4 : m),
              there = inside(X ? m : c - side * 0.4, y + 1, X ? c - side * 0.4 : m);
            if (!there || !signs[there.id] || (!here && !fromOutside.has(there.id))) continue;
            const f = c + side * (p.t / 2 + 0.004);
            put('sign', X ? m : f, y + 2.42, X ? f : m, X ? (side > 0 ? 0 : PI) : (side * PI) / 2, signs[there.id]);
          }
        }
    layoutNotes.noDoor = noDoor;
    for (const p of walls)
      if (p.type !== 'concrete' && p.origin[1] % 3 === 0 && p.h > 2)
        for (const side of [1, -1]) {
          const X = p.u[0] === 1,
            base = X ? p.origin[0] : p.origin[2],
            c = X ? p.origin[2] : p.origin[0],
            m = base + p.w / 2,
            r = inside(X ? m : c + side * 0.3, p.origin[1] + 0.5, X ? c + side * 0.3 : m);
          if (!r || !skirt(r)) continue;
          const e0 = base,
            cuts = [];
          let a = e0 + (p.openings.length ? 0 : 0);
          const ds = p.openings.filter(o => o.y === 0).sort((q, k) => q.x - k.x);
          for (const o of ds) {
            cuts.push([a, base + o.x - 0.085]);
            a = base + o.x + o.w + 0.085;
          }
          cuts.push([a, base + p.w]);
          for (const [s0, s1] of cuts)
            if (s1 - s0 > 0.2) {
              const f = c + side * (p.t / 2 + 0.001),
                mm = (s0 + s1) / 2;
              put('skirt', X ? mm : f, p.origin[1], X ? f : mm, X ? (side > 0 ? 0 : PI) : (side * PI) / 2, s1 - s0, skirt(r));
            }
        }
    for (const l of lamps) for (let i = 0; i < props.length && !l.prop; i++) if (props[i].parts.some(p => p.lamp === l.id)) l.prop = props[i].id;
    return { props, lamps };
  }
  return { props, lamps, room, half, put, at, on, L, hang, finish };
}
const SIGNS = {
  kitchen: 'KITCHEN',
  dining: 'DINING',
  living: 'LIVING',
  pantry: 'PANTRY',
  garage: 'GARAGE',
  mud: 'MUDROOM',
  master: 'MASTER',
  kids: 'KIDS',
  bath: 'BATH',
  study: 'STUDY',
  dressing: 'DRESSING',
  workshop: 'WORKSHOP',
  rec: 'REC ROOM',
  boiler: 'BOILER',
  bhall: 'CELLAR',
  terrace: 'TERRACE',
  laundry: 'LAUNDRY',
  hall: 'HALL',
  passage: 'HALL',
};
export function buildProps({ rooms, stairs, panels, roof }) {
  const { props, put, at, on, L, hang, finish } = furnisher({ rooms, stairs, panels }),
    { WARM, SOFT, COOL, FIRE, BULB } = TONE,
    PI = Math.PI;
  // ── living room
  at('living', 'w', 3.375, 'fireplace', 0, L('l_fire', -8.3, 0.5, 3.375, FIRE, 1.5));
  on('living', -6.35, 3.3, 'rug', 0, 0, 2.9, 2.4);
  on('living', -4.95, 2.9, 'sofa', -PI / 2, 0, 2.1);
  on('living', -6.55, 5.35, 'armchair', PI * 0.8);
  on('living', -6.45, 3.15, 'coffee', PI / 2);
  at('living', 'n', -3.85, 'tvstand', 0, 1.7, L('l_tv', -3.85, 0.95, 0.75, [0.45, 0.72, 1.0], 0.55));
  at('living', 'n', -7.95, 'bookcase', 0, 1.6, 5, WD, shelfRows, 3);
  at('living', 's', -5.75, 'piano');
  on('living', -2.95, 5.95, 'plant', 0, 0, 1.6, '#terracotta', 2);
  on('living', -2.98, 3.75, 'floorlamp', 0, 0, L('l_living', -3.1, 1.5, 3.75, WARM, 1.3));
  on('living', -5.0, 1.45, 'side', 0);
  on('living', -6.0, 1.35, 'magazines', 0.4);
  on('living', -5.02, 1.45, 'tray', 0.3, 0.545);
  props.at(-1).pos[0] = -5.05;
  at('living', 'e', 5.0, 'art', 1.2, 'art_hills', 0.022);
  at('living', 'e', 0.65, 'art', 1.25, 'art_boat', 0.02);
  at('living', 'w', 0.4, 'art', 1.3, 'art_fern', 0.018);
  at('living', 's', -7.375, 'curtains', 0.05, 1.75, 2.5, 'fabric_mustard');
  at('living', 's', -4.125, 'curtains', 0.05, 1.75, 2.5, 'fabric_mustard');
  at('living', 'w', 5.375, 'curtains', 0.05, 1.25, 2.5, 'fabric_mustard');
  at('living', 'w', 1.375, 'curtains', 0.05, 1.25, 2.5, 'fabric_mustard');
  on('living', -8.3, 6.0, 'plant', 0, 0, 1.0, '#denim', 5);
  // ── kitchen
  at('kitchen', 'n', -6.8, 'sinkunit', 0, 2.0);
  at('kitchen', 'n', -5.0, 'worktop', 0, 1.6, 4);
  at('kitchen', 'w', -4.35, 'worktop', 0, 2.65, 7);
  at('kitchen', 'w', -2.7, 'counter', 0, 0.62);
  at('kitchen', 'w', -2.08, 'oven');
  at('kitchen', 'w', -2.08, 'hood', 1.62);
  at('kitchen', 'w', -1.38, 'fridge');
  at('kitchen', 'n', -8.15, 'counter', 0, 0.7);
  at('kitchen', 'n', -8.2, 'wallcab', 1.42, 1.1);
  at('kitchen', 'n', -4.8, 'wallcab', 1.42, 1.3, true);
  at('kitchen', 'w', -5.3, 'wallcab', 1.42, 1.2);
  at('kitchen', 'n', -8.25, 'microwave', 0.912);
  on('kitchen', -6.75, -3.75, 'island', PI / 2);
  on('kitchen', -6.0, -4.1, 'stool', 0);
  on('kitchen', -6.0, -3.4, 'stool', 0.3);
  hang('kitchen', -6.75, -3.75, 'ceilinglamp', 'l_kitchen', WARM, 1.5, '#mustard');
  at('kitchen', 's', -4.65, 'art', 1.3, 'calendar', 0.018);
  at('kitchen', 's', -7.6, 'art', 1.25, 'art_fruit', 0.02);
  at('kitchen', 'n', -6.5, 'curtains', 1.0, 2.0, 1.38, '#cream');
  at('kitchen', 'w', -3.5, 'pot', 1.02, '#terracotta');
  at('kitchen', 'n', -6.2, 'pot', 1.02, '#sea');
  at('kitchen', 'e', -2.6, 'wallclock', 1.9);
  on('kitchen', -6.7, -5.35, 'rug', 0, 0, 1.5, 0.6, 'fabric_teal');
  on('kitchen', -6.75, -2.6, 'potrack', PI / 2, 2.748);
  on('kitchen', -8.6, -3.55, 'kettle', 1.2, 0.912);
  on('kitchen', -4.55, -6.1, 'knives', 0.2, 0.912);
  on('kitchen', -5.55, -6.0, 'sideplates', 0, 0.912);
  at('kitchen', 'n', -5.15, 'utensils', 1.05);
  on('kitchen', -8.6, -4.9, 'apples', PI / 2, 0.912, '#orange');
  props.at(-1).pos[0] = -8.52;
  // ── dining
  on('dining', -1.35, -4.05, 'dining', 0);
  for (const x of [-1.95, -1.35, -0.75]) {
    on('dining', x, -4.78, 'chair', 0, 0, WL, '#teal');
    on('dining', x, -3.32, 'chair', PI, 0, WL, '#teal');
  }
  at('dining', 'e', -4.0, 'sideboard', 0, 1.6);
  at('dining', 'e', -4.0, 'art', 1.35, 'art_sea', 0.024);
  hang('dining', -1.35, -4.05, 'chandelier', 'l_dining', SOFT, 1.5);
  at('dining', 's', -3.0, 'art', 1.3, 'art_abstract', 0.022);
  at('dining', 'n', -3.5, 'plant');
  at('dining', 'n', 0.0, 'mirror', 1.1, 0.5, 1.0);
  on('dining', -1.35, -4.05, 'rug', 0, 0, 2.7, 2.1, 'rug_blue');
  at('dining', 'n', -1.5, 'curtains', 0.05, 2.0, 2.4, 'fabric_linen');
  props.filter(p => p.type === 'plant').at(-1).pos[2] += 0.3;
  // ── hall
  at('hall', 'w', 4.55, 'console', 0, 1.1, L('l_hall2', -2.2, 1.2, 4.2, WARM, 0.9));
  at('hall', 'w', 4.55, 'mirror', 1.35, 0.7, 0.8);
  at('hall', 'n', 0.35, 'grandfather');
  on('hall', -0.4, 2.7, 'rug', PI / 2, 0, 4.4, 1.0, 'rug_runner');
  at('hall', 'w', 1.02, 'keyrack', 1.45);
  on('hall', -0.12, 5.95, 'rug', 0, 0, 1.1, 0.6, 'fabric_mustard');
  on('hall', -2.18, 5.45, 'boots', PI / 2, 0, '#olive');
  at('hall', 's', -1.6, 'bench', 0, 0.9);
  props.at(-1).pos[2] -= 0.2;
  at('hall', 'w', 0.5, 'coats', 1.75, 5);
  at('hall', 'w', 0.2, 'shoes', 0, 2);
  on('hall', -2.1, 5.95, 'umbrella');
  hang('hall', -0.9, 0.0, 'ceilinglamp', 'l_hall', WARM, 1.0);
  at('passage', 's', -3.25, 'art', 1.3, 'art_family', 0.024);
  at('hall', 'e', 0.35, 'art', 1.4, 'map', 0.02);
  on('hall', 1.05, 5.75, 'plant', 0, 0, 1.3, '#denim', 9);
  at('hall', 'n', 0.95, 'art', 1.4, 'art_boat', 0.016);
  // ── pantry
  at('pantry', 'w', -5.2, 'shelving', 0, 1.8, 4, ['cans', 'jars', 'bottles', 'cans'], 2);
  at('pantry', 'w', -3.1, 'shelving', 0, 1.9, 4, ['jars', 'cans', 'box', 'bottles'], 5);
  at('pantry', 'e', -2.85, 'shelving', 0, 1.7, 4, ['cans', 'jars', 'box'], 8, WL, 0.36);
  on('pantry', 1.35, -6.05, 'sacks');
  on('pantry', 2.45, -5.95, 'apples', 0.1);
  on('pantry', 2.45, -5.95, 'apples', -0.12, 0.22, '#orange');
  hang('pantry', 1.75, -4.0, 'bulb', 'l_pantry', BULB, 0.8);
  // ── laundry
  at('laundry', 'e', -5.7, 'washer');
  at('laundry', 'e', -5.05, 'washer', 0, 'dryer');
  at('laundry', 'e', -5.4, 'wallcab', 1.45, 1.3);
  at('laundry', 'n', 4.65, 'sinkunit', 0, 1.8);
  at('laundry', 'w', -2.7, 'shelving', 0, 1.6, 4, ['box', 'tin', 'bottles'], 11, WW);
  on('laundry', 5.0, -2.35, 'airer', 0.12);
  on('laundry', 6.05, -3.95, 'basket', PI / 2);
  at('laundry', 'e', -2.7, 'towels', 1.0, '#denim', '#lemon');
  hang('laundry', 4.75, -2.6, 'strip', 'l_laundry', COOL, 0.75);
  on('laundry', 6.0, -3.1, 'hamper', -PI / 2, 0, '#sky');
  at('laundry', 'e', -2.0, 'art', 2.2, 'vent', 0.02);
  // ── mud room
  at('mud', 'e', -2.7, 'bench', 0, 2.2);
  props.at(-1).pos[0] -= 0.21;
  at('mud', 'e', -2.7, 'coats', 1.8, 9);
  at('mud', 'e', -3.4, 'shoes', 0, 4);
  on('mud', 8.62, -1.9, 'boots', -PI / 2, 0, '#mustard');
  on('mud', 8.62, -1.62, 'boots', -PI / 2 + 0.1, 0, '#forest');
  on('mud', 7.02, -2.05, 'dogbed', PI / 2);
  on('mud', 8.35, -4.1, 'sportbag', PI / 2);
  at('mud', 'w', -3.6, 'shelving', 0, 1.8, 4, ['box', 'tin', 'box'], 14, WL, 0.34);
  at('mud', 'w', -5.4, 'art', 1.3, 'cork', 0.022);
  on('mud', 7.1, -6.0, 'umbrella');
  on('mud', 8.3, -5.1, 'rug', PI / 2, 0, 1.2, 0.7, 'fabric_teal');
  hang('mud', 7.75, -3.2, 'ceilinglamp', 'l_mud', WARM, 0.8, '#white');
  on('mud', 7.7, -6.0, 'boxes', 0, 0, 4);
  // ── garage
  on('garage', 6.2, 3.5, 'car', 0);
  at('garage', 'e', 4.95, 'toolchest');
  at('garage', 'e', 1.1, 'shelving', 0, 1.5, 4, ['box', 'tin', 'toolsrow'], 17, M, 0.45);
  at('garage', 'w', 1.6, 'shelving', 0, 2.2, 4, ['box', 'toolsrow', 'tin', 'box'], 19, M, 0.45);
  on('garage', 8.35, 5.95, 'tyres');
  at('garage', 'w', 4.0, 'bike', 1.35, '#brickred');
  props.at(-1).pos[0] += 0.12;
  at('garage', 'e', 4.0, 'pegboard', 1.25);
  hang('garage', 6.0, 2.0, 'strip', 'l_garage', COOL, 1.15, 1.5);
  at('garage', 'n', 6.55, 'ladder');
  on('garage', 6.0, 6.2, 'opener', 0, 2.748);
  at('garage', 'w', 3.85, 'freezer');
  on('garage', 5.75, 0.45, 'paint');
  at('garage', 's', 3.55, 'art', 1.2, 'poster_band', 0.022);
  // ── master bedroom
  at('master', 'w', 3.5, 'bed');
  at('master', 'w', 2.3, 'nightstand');
  at('master', 'w', 4.7, 'nightstand', 0, L('l_master', -8.4, 4.0, 4.65, WARM, 1.2));
  at('master', 'n', -8.05, 'wardrobe', 0, 1.45);
  at('master', 's', -5.75, 'dresser', 0, true);
  on('master', -6.6, 3.75, 'rug', PI / 2, 0, 2.6, 2.3, 'rug_blue');
  on('master', -3.1, 5.85, 'armchair', PI * 1.2, 0, 'fabric_mustard');
  at('master', 'w', 3.5, 'art', 1.55, 'art_sea', 0.028);
  at('master', 'n', -3.6, 'dresser');
  at('master', 'n', -3.6, 'art', 1.3, 'art_fern', 0.02);
  at('master', 'e', 5.0, 'art', 1.3, 'art_hills', 0.02);
  for (const m of [-7.375, -4.125]) at('master', 's', m, 'curtains', 0.05, 1.75, 2.55, 'fabric_teal');
  for (const m of [1.375, 5.375]) at('master', 'w', m, 'curtains', 0.3, 1.25, 2.25, 'fabric_teal');
  hang('master', -5.2, 2.6, 'ceilinglamp', 'l_master2', SOFT, 0.7);
  on('master', -8.35, 6.0, 'plant', 0, 0, 1.3, '#cream', 12);
  on('master', -5.3, 3.5, 'ottoman', PI / 2);
  on('master', -7.0, 2.25, 'slippers', 0.4);
  props.at(-1).pos = [-6.45, 3, 4.75];
  on('master', -7.35, 3.75, 'tray', PI / 2, 0.62);
  on('master', -2.98, 4.35, 'dressform', 0.3);
  at('master', 'e', 3.35, 'mirror', 0.35, 0.6, 1.75);
  // ── kids room
  at('kids', 'w', -1.35, 'bunk');
  {
    const b = props.at(-1);
    b.yaw = PI;
    b.pos = [-8.33, 3, -0.12];
  }
  at('kids', 'e', -3.2, 'desk', 0, 1.2, L('l_kids', -4.55, 4.05, -2.9, WARM, 1.0));
  on('kids', -5.15, -3.2, 'chair', PI / 2 + PI, 0, WL, '#red');
  props.at(-1).yaw = PI / 2;
  at('kids', 'e', -5.4, 'bookcase', 0, 0.9, 3, WW, ['books_kids'], 6);
  on('kids', -6.2, -2.35, 'rug', PI / 2, 0, 2.2, 1.65, 'rug', 'road');
  on('kids', -6.3, -2.2, 'toys', 0.4, 0, 3);
  on('kids', -6.35, -5.55, 'tent', 0.15);
  at('kids', 's', -7.0, 'toychest');
  on('kids', -7.55, -5.9, 'bear', 0.5);
  on('kids', -6.2, -2.35, 'mobile', 0, 2.748);
  at('kids', 'e', -2.45, 'heights', 0.35);
  on('kids', -4.6, -4.35, 'beanbag', -PI / 2, 0, '#lime');
  on('kids', -4.72, -3.5, 'papers', 0.5, 0.752, 4);
  at('kids', 'w', -5.6, 'art', 1.2, 'art_boat', 0.02);
  at('kids', 'e', -1.75, 'art', 1.15, 'poster_rocket', 0.02);
  at('kids', 's', -6.75, 'art', 1.3, 'poster_dino', 0.022);
  at('kids', 'n', -4.8, 'art', 1.2, 'poster_moon', 0.022);
  at('kids', 's', -4.4, 'art', 1.35, 'art_cat', 0.014);
  hang('kids', -6.5, -3.0, 'ceilinglamp', 'l_kids2', SOFT, 0.8, '#sky');
  at('kids', 'w', -3.5, 'curtains', 0.95, 2.0, 1.5, '#lemon');
  at('kids', 'n', -6.5, 'curtains', 0.95, 2.0, 1.5, '#lemon');
  // ── bathroom
  at('bath', 'w', -5.45, 'bath');
  at('bath', 'w', -3.35, 'vanity');
  at('bath', 'w', -3.35, 'mirror', 1.25, 0.9, 0.85);
  at('bath', 'n', -0.6, 'toilet');
  at('bath', 's', -2.8, 'towels', 1.0);
  at('bath', 'w', -5.45, 'screen');
  on('bath', -0.02, -4.35, 'hamper', -PI / 2);
  at('bath', 'n', -0.6, 'cabinetx', 1.35);
  at('bath', 'e', -5.35, 'shelving', 0, 0.9, 3, ['bottles', 'jars'], 21, WW, 0.3);
  on('bath', -2.55, -5.3, 'rug', PI / 2, 0, 1.0, 0.65, 'fabric_teal');
  at('bath', 'w', -2.55, 'sconce', 1.75, L('l_bath', -3.6, 4.95, -2.55, SOFT, 0.7));
  at('bath', 'w', -4.15, 'sconce', 1.75, L('l_bath2', -3.6, 4.95, -4.15, SOFT, 0.6));
  at('bath', 'n', -2.75, 'plant', 0, 0.9, '#sea', 3);
  props.at(-1).pos[2] += 0.25;
  at('bath', 'n', 0.1, 'art', 1.4, 'art_boat', 0.016);
  // ── landing
  on('landing', -0.42, 3.75, 'railing', PI / 2, 0, 5.4);
  on('landing', 0.55, 1.0, 'railing', 0, 0, 1.9);
  at('landing', 'w', 3.75, 'bookcase', 0, 1.5, 4, WD, shelfRows, 9);
  at('landing', 'w', 3.75, 'pot', 1.68, '#sea');
  at('landing', 'n', 0.2, 'console', 0, 0.9);
  on('landing', -2.05, 5.0, 'magazines', PI / 2);
  on('landing', -1.65, 3.1, 'rug', PI / 2, 0, 4.4, 1.0, 'rug_blue');
  at('landing', 'n', -2.1, 'art', 1.35, 'art_hills', 0.02);
  at('landing', 'n', 0.2, 'art', 1.4, 'art_abstract', 0.018);
  at('landing_w', 's', -3.25, 'art', 1.3, 'art_boat', 0.022);
  at('landing', 'e', 0.45, 'sconce', 1.7, L('l_landing', 2.7, 4.9, 0.45, WARM, 0.9));
  on('landing', -2.0, 5.95, 'plant', 0, 0, 1.6, '#terracotta', 7);
  hang('landing', 1.0, 3.6, 'chandelier', 'l_void', SOFT, 1.1);
  at('landing', 's', 0.25, 'curtains', 0.3, 3.0, 2.25, 'fabric_linen');
  // ── dressing room
  at('dressing', 'w', -5.0, 'clothesrail', 0, 2.3);
  at('dressing', 'e', -2.75, 'clothesrail', 0, 1.8);
  on('dressing', 1.65, -5.95, 'ottoman', 0.05);
  hang('dressing', 1.75, -3.6, 'ceilinglamp', 'l_dressing', WARM, 0.8, '#rose');
  on('dressing', 0.95, -1.98, 'suitcases', PI / 2);
  on('dressing', 2.35, -5.95, 'dressform', 0.4);
  on('dressing', 1.75, -3.6, 'rug', PI / 2, 0, 2.2, 1.1, 'rug_blue');
  // ── study
  on('study', 7.35, -3.3, 'desk', PI / 2, 0, 1.6, L('l_study', 7.6, 4.1, -2.75, WARM, 1.2));
  on('study', 6.85, -3.35, 'office', PI / 2);
  {
    const d = props.at(-2);
    d.pos[0] = 7.35;
    props.at(-1).yaw = PI / 2;
  }
  at('study', 'w', -2.6, 'bookcase', 0, 2.2, 6, WD, shelfRows, 31, 0.32);
  at('study', 's', 4.47, 'bookcase', 0, 0.86, 6, WD, shelfRows, 33);
  at('study', 'n', 6.1, 'bookcase', 0, 1.0, 6, WD, ['binders', 'books_b', 'books_d'], 35);
  on('study', 8.35, -5.85, 'telescope', PI * 0.8);
  on('study', 4.3, -0.95, 'globe');
  props.at(-1).pos = [5.9, 3, -5.0];
  at('study', 'e', -5.1, 'filing');
  on('study', 7.0, -2.6, 'rug', 0, 0, 3.0, 2.4, 'rug_green');
  on('study', 7.35, -3.85, 'laptop', PI / 2, 0.752);
  props.at(-1).pos = [7.72, 3.752, -3.85];
  on('study', 7.75, -2.7, 'papers', 0.4, 0.752, 7);
  at('study', 'w', -2.05, 'libladder');
  props.at(-1).pos[0] += 0.3;
  on('study', 5.2, -2.6, 'plane', 0.7, 2.748);
  at('study', 'n', 8.55, 'art', 1.2, 'cork', 0.016);
  at('study', 'e', -1.2, 'armchair');
  {
    const c = props.at(-1);
    c.pos[0] -= 0.5;
  }
  on('study', 8.4, -0.45, 'floorlamp', 0, 0, L('l_study2', 8.3, 4.5, -0.5, WARM, 0.75));
  at('study', 'e', -1.2, 'art', 1.4, 'map', 0.028);
  at('study', 'n', 3.45, 'art', 1.3, 'art_cat', 0.018);
  at('study', 'e', -3.25, 'curtains', 0.9, 2.0, 1.55, 'fabric_mustard');
  // ── terrace
  on('terrace', 5.9, 3.7, 'gtable', PI / 2);
  on('terrace', 5.9, 3.7, 'parasol');
  props.at(-1).pos[2] = 2.62;
  for (const [x, z, y] of [
    [5.05, 3.4, PI / 2],
    [5.05, 4.05, PI / 2 + 0.2],
    [6.75, 3.4, -PI / 2],
    [6.75, 4.1, -PI / 2 - 0.15],
  ])
    on('terrace', x, z, 'gchair', y);
  on('terrace', 8.35, 5.6, 'bbq', -PI / 2);
  on('terrace', 5.0, 6.05, 'planter', 0, 0, 1.6, 3);
  on('terrace', 7.0, 6.05, 'planter', 0, 0, 1.2, 6);
  on('terrace', 8.6, 3.6, 'planter', PI / 2, 0, 1.4, 9);
  on('terrace', 3.65, 4.9, 'lounger', 0);
  props.at(-1).pos = [3.75, 3, 1.0];
  on('terrace', 3.45, 5.95, 'plant', 0, 0, 1.4, '#cream', 14);
  on('terrace', 6.05, 5.75, 'lights', 0, 0, 5.4, L('l_terrace', 6.0, 4.9, 5.6, WARM, 0.8));
  // ── boiler room
  at('boiler', 'w', -3.6, 'boiler', 0, L('l_boiler', -7.9, -2.0, -3.6, FIRE, 0.8));
  at('boiler', 'w', -2.6, 'tank');
  at('boiler', 'w', -3.0, 'pipes', 2.35, 5.6);
  at('boiler', 'e', -2.55, 'shelving', 0, 1.7, 4, ['box', 'tin', 'jars'], 41, M);
  at('boiler', 'n', -4.9, 'fusebox', 1.2);
  on('boiler', -5.9, -5.9, 'crate', 0.1, 0, 0.75, true);
  on('boiler', -8.35, -0.6, 'boxes', PI / 2, 0, 7);
  on('boiler', -7.4, -0.55, 'sacks');
  hang('boiler', -6.3, -3.2, 'bulb', 'l_boiler2', BULB, 0.6);
  at('boiler', 'n', -6.65, 'cage', 1.9, L('l_cellar', -6.65, -1.0, -6.1, BULB, 0.5));
  on('boiler', -4.75, -5.7, 'vacuum', 0.4);
  on('boiler', -6.75, -3.0, 'pallet', 0.12);
  at('boiler', 's', -8.0, 'art', 1.4, 'calendar', 0.02);
  // ── workshop
  at('workshop', 'n', -1.35, 'workbench', 0, 2.5);
  at('workshop', 'n', -1.35, 'pegboard', 1.3);
  on('workshop', -0.45, -3.2, 'saw', 0);
  at('workshop', 'e', -3.3, 'shelving', 0, 2.2, 4, ['tin', 'box', 'toolsrow', 'binders'], 43, WL);
  at('workshop', 's', 1.2, 'lumber');
  on('workshop', 1.3, -2.85, 'canoe', 0);
  on('workshop', 2.7, -4.85, 'vacuum', 1.0);
  at('workshop', 'e', -5.7, 'toolchest');
  at('workshop', 'n', 1.75, 'cage', 1.9, L('l_work3', 1.75, -1.0, -6.1, BULB, 0.6));
  hang('workshop', -1.35, -5.4, 'strip', 'l_work', COOL, 0.85, 1.5);
  hang('workshop', 0.6, -2.6, 'bulb', 'l_work2', BULB, 0.5);
  on('workshop', -2.45, -1.0, 'crate', 0.3, 0, 0.7, true);
  props.at(-1).pos = [-2.4, -3, -0.62];
  props.at(-1).yaw = 0;
  at('workshop', 'w', -2.4, 'bike', 0, '#mustard');
  props.at(-1).pos[0] += 0.18;
  on('workshop', 1.85, -6.1, 'paint');
  at('workshop', 's', 2.4, 'ladder');
  at('workshop', 'w', -2.4, 'art', 1.4, 'poster_band', 0.024);
  // ── rec room
  on('rec', -5.9, 2.7, 'pool', 0);
  hang('rec', -5.9, 2.7, 'ceilinglamp', 'l_rec', WARM, 1.15, '#forest');
  at('rec', 'w', 2.0, 'arcade');
  at('rec', 'w', 2.85, 'arcade', 0, '#denim', 'poster_rocket');
  L('l_arcade', -8.0, -1.7, 2.4, [1.0, 0.32, 0.62], 0.7);
  on('rec', -5.3, 5.8, 'sofa', PI, 0, 1.9, 'leather', '#teal');
  on('rec', -5.3, 4.95, 'rug', 0, 0, 2.6, 1.9, 'rug_retro');
  at('rec', 's', -3.35, 'jukebox', 0, L('l_juke', -3.35, -2.1, 5.6, [1.0, 0.45, 0.2], 0.6));
  props.at(-1).pos[0] = -7.75;
  at('rec', 'e', 5.3, 'cuerack', 0.35);
  on('rec', -5.3, 4.75, 'coffee', 0);
  on('rec', -3.3, 1.35, 'bar', -PI / 2, 0, 1.6);
  on('rec', -4.05, 0.95, 'stool');
  on('rec', -4.05, 1.7, 'stool', 0.4);
  at('rec', 'n', -7.75, 'dart', 1.45);
  at('rec', 'e', 1.3, 'art', 1.3, 'poster_band', 0.024);
  at('rec', 's', -6.9, 'art', 1.3, 'poster_moon', 0.024);
  on('rec', -8.3, 4.3, 'beanbag', PI / 2);
  at('rec', 'n', -4.4, 'shelving', 0, 1.3, 4, ['records', 'books_c', 'bottles'], 47, WD, 0.34);
  at('rec', 'e', 5.95, 'sconce', 1.75, L('l_rec2', -2.95, -1.1, 5.95, WARM, 0.8));
  at('rec', 's', -5.3, 'art', 1.35, 'art_sea', 0.026);
  // ── cellar hall
  at('bhall', 'w', 1.5, 'winerack');
  at('bhall', 'n', 0.55, 'pipes', 2.4, 3.6);
  at('bhall', 's', -1.0, 'bike', 1.15, '#brickred');
  props.at(-1).pos[2] -= 0.12;
  at('bhall', 'w', 2.62, 'art', 1.45, 'map', 0.02);
  on('bhall', -2.0, 4.95, 'barrel', PI / 2);
  on('bhall', -0.4, 3.1, 'rug', PI / 2, 0, 3.0, 1.0, 'rug_runner');
  put('shelving', 1.395, -3, 3.0, -PI / 2, 2.4, 4, ['box', 'jars', 'box'], 51, WL, 0.4);
  at('bhall', 's', -0.2, 'boxes', 0, 9);
  props.at(-1).pos[2] -= 0.28;
  on('bhall', 2.0, 0.55, 'crate', 0.1, 0, 0.7);
  hang('bhall', -0.6, 3.4, 'bulb', 'l_bhall', BULB, 0.6);
  at('bhall', 's', 2.3, 'cage', 1.7, L('l_bstair', 2.3, -1.2, 6.0, BULB, 0.7));
  on('bhall', -2.05, 2.55, 'suitcases', PI / 2);
  // ── railings outside + a few garden pieces that can be shot apart
  placeYard(put, roof);
  const west = (type, y, z, ...a) => put(type, -9.155, y, z, -PI / 2, ...a),
    south = (type, x, y, ...a) => put(type, x, y, 6.655, 0, ...a),
    north = (type, x, y, ...a) => put(type, x, y, -6.655, PI, ...a);
  for (const x of [-7.375, -4.125]) south('shutters', x, 3.5, 1.75, 2.0);
  south('flowerbox', 1.875, 0.72, 1.4);
  south('flowerbox', 0.25, 3.18, 2.9);
  west('shutters', 4, -3.5, 2.0, 1.25);
  north('shutters', -6.5, 4, 2.0, 1.25);
  north('flowerbox', -6.5, 0.72, 2.0);
  west('flowerbox', 0.72, -3.5, 2.0);
  north('shutters', 4.75, 4, 1.5, 1.25);
  north('shutters', 7.5, 4, 1.5, 1.25);
  south('sconce', 0.86, 1.75, L('l_porch', 0.86, 2.0, 7.1, WARM, 0.8));
  north('sconce', -0.05, 1.9, L('l_patio', 0, 2.0, -7.1, WARM, 0.7));
  return finish({
    leaf: o => (o.id === 'door_front' ? 'door_front' : 'door_white'),
    signs: SIGNS,
    fromOutside: new Set(['boiler', 'mud']),
    hallway: /hall|landing|passage/,
    skirt: r => (/living|dining|hall|passage|landing|master|kids|study|dressing/.test(r.id) && r.level >= 0 ? (r.id === 'study' ? WD : WW) : null),
  });
}
