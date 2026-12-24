// Everything outdoors that can be blown apart, as box props. Pure data. Leaves of hedges and trees are drawn by exterior.js and follow these props (FOLIAGE).
import { rng } from '../core/ctx.js';
export const FOLIAGE = []; // {kind:'hedge'|'tree'|'bush', x, y, z, ...shape, prop?, }
const W = 'wood_white',
  WL = 'wood_light',
  M = 'metal',
  MD = 'metal_dark',
  met = { sf: 'metal' };
export function yardDesigns(D) {
  // octagonal wheel: four crossed slabs, plus a plate with the painted hub
  const wheel = (B, x, y, z, r, w, p, axis = 'x') => {
    const D2 = r * 1.88,
      h = D2 * 0.414;
    let t = p;
    for (let i = 0; i < 4; i++) {
      const k = B.b(x, y - h / 2, z, axis === 'x' ? w * (1 - i * 0.004) : D2, h, axis === 'x' ? D2 : w * (1 - i * 0.004), '#tyre', {
        p: i ? t : p,
        flat: 1,
        solid: false,
        hp: 80,
        rot: axis === 'x' ? [i * 0.7854, 0, 0] : [0, 0, i * 0.7854],
      });
      if (!i) t = k;
    }
    const q = r * 1.3;
    B.b(x, y - q / 2, z, axis === 'x' ? w * 1.05 : q, q, axis === 'x' ? q : w * 1.05, '#tyre', {
      p: t,
      flat: 1,
      solid: false,
      ...met,
      ...(axis === 'x' ? { l: 'wheel', r: 'wheel' } : { f: 'wheel', bk: 'wheel' }),
    });
  };
  D.car = (B, c = '#mustard') => {
    // small original hatchback, 1.7 x 4 m, front +Z
    const S = { ...met, flat: 1 },
      q = { ...S, solid: false },
      b = B.b(0, 0.32, 0, 1.6, 0.36, 3.86, c, { ...S, hp: 420 });
    B.b(0, 0.22, 0, 1.42, 0.12, 3.5, '#shadow', { p: b, ...q });
    B.b(0, 0.44, 0, 1.68, 0.14, 3.7, c, { p: b, ...q });
    const cab = B.b(0, 0.7, -0.4, 1.4, 0.42, 1.95, '#ink', {
      p: b,
      sf: 'glass',
      f: 'windscreen',
      bk: 'windscreen',
      l: 'sidewin',
      r: 'sidewin',
      hp: 130,
      flat: 1,
    });
    B.b(0, 1.1, -0.44, 1.3, 0.07, 1.62, c, { p: cab, ...S, hp: 120 });
    B.b(0, 1.16, -0.44, 1.12, 0.025, 1.4, c, { p: cab, ...q });
    for (const x of [-1, 1]) {
      B.b(x * 0.69, 0.68, 0.53, 0.05, 0.5, 0.07, c, { p: cab, ...q, rot: [-0.42, 0, 0] });
      B.b(x * 0.7, 0.7, -0.42, 0.05, 0.42, 0.07, c, { p: cab, ...q });
      B.b(x * 0.69, 0.68, -1.34, 0.05, 0.48, 0.12, c, { p: cab, ...q, rot: [0.3, 0, 0] });
      B.b(x * 0.845, 0.5, 0.0, 0.018, 0.028, 3.4, '#chrome', { p: b, ...q });
      const mi = B.b(x * 0.84, 0.76, 0.55, 0.14, 0.1, 0.06, c, { p: b, ...q });
      B.b(x * 0.84, 0.77, 0.515, 0.11, 0.075, 0.012, '#ice', { p: mi, sf: 'glass', solid: false });
      B.b(x * 0.56, 0.44, 1.93, 0.28, 0.17, 0.05, '#snow', { p: b, f: 'headlight', sf: 'glass', em: 0.35, solid: false, flat: 1 });
      B.b(x * 0.62, 0.44, -1.93, 0.2, 0.18, 0.04, '#red', { p: b, bk: 'taillight', sf: 'glass', em: 0.25, solid: false, flat: 1 });
      B.b(x * 0.852, 0.58, -0.12, 0.014, 0.03, 0.14, '#chrome', { p: b, ...q });
      for (const z of [1.2, -1.2]) {
        wheel(B, x * 0.76, 0.31, z, 0.31, 0.2, b);
        B.b(x * 0.8, 0.6, z, 0.1, 0.05, 0.74, c, { p: b, ...q });
      }
    }
    B.b(0, 0.42, 1.94, 0.78, 0.18, 0.04, '#shadow', { p: b, f: 'grille', ...q });
    for (const z of [1.98, -1.98]) {
      B.b(0, 0.27, z, 1.64, 0.12, 0.09, '#chrome', { p: b, ...q });
      B.b(0, 0.29, z * 1.026, 0.4, 0.1, 0.012, '#bone', { p: b, [z > 0 ? 'f' : 'bk']: 'plate', ...q });
    }
    B.b(0, 0.68, 1.22, 1.5, 0.045, 1.26, c, { p: b, ...S, hp: 160 });
    B.b(0, 0.72, 1.2, 0.9, 0.02, 0.9, c, { p: b, ...q });
    B.b(0, 0.7, -1.66, 1.5, 0.05, 0.46, c, { p: b, ...q });
    for (const x of [-0.5, 0.5]) B.b(x, 1.18, -0.44, 0.03, 0.06, 1.2, '#chrome', { p: cab, ...q });
    B.b(0.05, 1.24, -0.44, 0.84, 0.2, 0.56, 'leather', { p: cab, f: 'suitcase', solid: false });
  };
  D.van = B => {
    const V = '#cream',
      q = { ...met, flat: 1, solid: false },
      S = { ...met, flat: 1 };
    const b = B.b(-0.55, 0.42, 0, 3.75, 0.7, 1.9, V, { ...S, hp: 420 });
    B.b(-0.05, 0.3, 0, 4.6, 0.14, 1.75, '#shadow', { p: b, ...q });
    for (const z of [-1, 1]) {
      for (const [x, u] of [
        [-1.49, [0, 0.5]],
        [0.385, [0.5, 1]],
      ]) {
        const k = B.b(x, 0.42, z * 0.955, 1.87, 2.05, 0.05, V, { p: b, [z > 0 ? 'f' : 'bk']: 'vanside', cut: u, ...S, hp: 150 });
        if (x < 0) B.b(x, 2.44, z * 0.95, 1.8, 0.05, 0.07, '#slate', { p: k, ...q });
      }
    }
    B.b(-2.42, 0.42, 0, 0.05, 2.05, 1.86, V, { p: b, l: 'vandoors', ...S, hp: 150 });
    B.b(-0.55, 2.45, 0, 3.72, 0.07, 1.86, V, { p: b, ...S, hp: 150 });
    B.b(1.3, 0.42, 0, 0.05, 2.03, 1.86, V, { p: b, ...S, hp: 150 });
    const n = B.b(1.75, 0.42, 0, 1.35, 0.86, 1.84, V, { p: b, ...S, hp: 260 }),
      cab = B.b(1.56, 1.28, 0, 0.9, 0.86, 1.76, '#ink', { p: n, r: 'windscreen', f: 'sidewin', bk: 'sidewin', sf: 'glass', flat: 1, hp: 110 });
    B.b(1.5, 2.12, 0, 1.0, 0.08, 1.8, V, { p: cab, ...S });
    for (const z of [-1, 1]) {
      B.b(2.0, 1.25, z * 0.86, 0.07, 0.94, 0.07, V, { p: cab, rot: [0, 0, 0.16], ...q });
      B.b(2.05, 1.5, z * 1.02, 0.05, 0.26, 0.2, '#shadow', { p: cab, ...q });
      B.b(2.43, 0.72, z * 0.68, 0.04, 0.2, 0.3, '#snow', { p: n, r: 'headlight', em: 0.35, sf: 'glass', flat: 1, solid: false });
      B.b(-2.46, 0.95, z * 0.84, 0.05, 0.24, 0.14, '#red', { p: b, l: 'taillight', em: 0.3, sf: 'glass', flat: 1, solid: false });
      for (const x of [-1.5, 1.55]) wheel(B, x, 0.35, z * 0.86, 0.35, 0.22, b, 'z');
      B.b(-0.55, 2.62, z * 0.62, 3.2, 0.04, 0.05, '#mustard', { p: b, ...q });
    }
    B.b(2.44, 0.52, 0, 0.04, 0.3, 1.0, '#shadow', { p: n, r: 'grille', ...q });
    B.b(2.46, 0.32, 0, 0.12, 0.15, 1.84, '#slate', { p: n, ...q });
    B.b(-2.5, 0.32, 0, 0.12, 0.15, 1.84, '#slate', { p: b, ...q });
    for (let i = 0; i < 6; i++) B.b(-1.9 + i * 0.55, 2.63, 0, 0.05, 0.03, 1.24, '#mustard', { p: b, ...q, fine: 1 });
    for (const x of [-1.9, 0.9]) B.b(x, 2.52, 0, 0.06, 0.1, 1.5, MD, { p: b, ...q });
  };
  D.fence = (B, L = 2.75, seed = 1) => {
    const r = rng(seed * 13),
      h = 1.72 + (r() - 0.5) * 0.05,
      p = B.b(-L / 2, 0, 0, 0.13, 1.94, 0.13, WL, { hp: 70 });
    const n = 2,
      w = (L - 0.13) / n;
    let f = 0;
    for (let i = 0; i < n; i++) {
      const k = B.b(-L / 2 + 0.065 + w * (i + 0.5), 0.06, 0, w - 0.012, h, 0.045, 'wood_panel', { hp: 34, solid: true });
      if (!i) f = k;
    }
    B.b(0.03, 1.4, 0.05, L - 0.1, 0.08, 0.05, WL, { p: f, solid: false });
  };
  D.hedge = (B, w, h, d) => {
    B.b(0, 0, 0, w, h * 0.5, d, 'leaves', { hp: 46, solid: true });
    B.b(0, h * 0.5, 0, w * 0.96, h * 0.42, d * 0.8, 'leaves', { p: 0, hp: 30, solid: true });
  };
  D.trunk = (B, h, s) => {
    let p = -1;
    for (let i = 0; i < 4; i++) {
      const w = 0.54 - i * 0.07;
      p = B.b(Math.sin(i * 1.3 + s) * 0.03 * i, h * 0.2 * i, Math.cos(i * 1.7 + s) * 0.03 * i, w, h * 0.2 + 0.03, w, 'bark', {
        p,
        rot: [0, i * 0.5 + s, 0],
        hp: 105 - i * 8,
        solid: true,
        grain: false,
      });
    }
    for (const a of [0.6, 2.4, 4.4])
      B.b(Math.cos(a) * 0.3, -0.02, Math.sin(a) * 0.3, 0.26, 0.2, 0.22, 'bark', { p: 0, rot: [0, -a, -0.35], hp: 200, solid: false });
  };
  D.gable = (B, hwAt, x0, top) => {
    const rows = [];
    for (let k = 0; ; k++) {
      const y = k * 0.25,
        hw = hwAt(y + 0.13);
      if (hw < 0.3) break;
      const n = Math.max(1, Math.round((hw * 2) / 3)),
        off = n > 1 ? (k & 1 ? 0.35 : -0.35) : 0,
        cuts = [-hw];
      for (let i = 1; i < n; i++) cuts.push(-hw + (i * 2 * hw) / n + off);
      cuts.push(hw);
      const row = [];
      for (let i = 0; i < n; i++) {
        const a = cuts[i],
          b = cuts[i + 1],
          bel = k ? rows[k - 1].filter(q => q.a < b - 0.1 && q.b > a + 0.1).map(q => q.i) : null;
        row.push({
          a,
          b,
          i: B.b((a + b) / 2, y, 0, b - a, 0.25, 0.2, 'siding', { hp: 85, solid: false, ...(bel && bel.length ? { needs: bel, min: 1 } : {}) }),
        });
      }
      rows.push(row);
    }
    for (const row of rows) for (const q of row) B.parts[q.i].wuv = true;
    const w = rows[4][Math.floor(rows[4].length / 2)].i;
    B.b(0, 1.02, 0.12, 1.12, 1.16, 0.06, W, { p: w, solid: false });
    B.b(0, 1.1, 0.14, 0.96, 1.0, 0.06, '#glowwarm', { p: w, f: 'win_lit2', sf: 'glass', em: 0.45, flat: 1, solid: false });
    B.b(0, 0.96, 0.18, 1.3, 0.07, 0.16, W, { p: w, solid: false });
  };
  D.chimney = B => {
    let p = B.b(0, 0, 0, 0.8, 1.25, 1.55, 'stone', { hp: 420, solid: true });
    B.b(0, 1.25, 0, 0.76, 0.1, 1.4, 'paving', { p, hp: 200, solid: false });
    for (let i = 0; i < 14; i++) p = B.b(0.05, 1.3 + i * 0.6, 0, 0.68, 0.6, 1.2, 'brick', { p, hp: 260, solid: true, grain: false });
    const c = B.b(0.05, 9.7, 0, 0.86, 0.14, 1.4, 'stone', { p, hp: 160, solid: false });
    for (const z of [-0.3, 0.3]) {
      B.b(0.05, 9.84, z, 0.26, 0.42, 0.26, '#terracotta', { p: c, sf: 'tile', solid: false });
      B.b(0.05, 10.26, z, 0.32, 0.06, 0.32, '#clay', { p: c, sf: 'tile', solid: false });
    }
    for (const q of B.parts) if (q.tex === 'brick') q.wuv = true;
  };
  D.porch = B => {
    const P = [];
    for (const x of [-1.5, 1.5]) {
      const f = B.b(x, 0, 0.75, 0.3, 0.32, 0.3, 'stone', { hp: 160, solid: true }),
        c = B.b(x, 0.32, 0.75, 0.18, 2.08, 0.18, W, { p: f, hp: 80, solid: true });
      B.b(x, 0.32, 0.75, 0.24, 0.07, 0.24, W, { p: c, solid: false });
      B.b(x, 2.36, 0.75, 0.3, 0.1, 0.3, W, { p: c, solid: false });
      P.push(c);
    }
    const bm = B.b(0, 2.44, 0.75, 3.5, 0.16, 0.16, W, { needs: P, min: 1, hp: 80, solid: false });
    for (const x of [-1.66, 1.66]) B.b(x, 2.5, -0.1, 0.12, 0.14, 1.6, W, { p: bm, solid: false });
    B.b(0, 2.6, -0.08, 3.4, 0.03, 1.66, 'ceiling', { p: bm, solid: false });
    for (let i = 0; i < 3; i++) B.b(-1.2 + i * 1.2, 2.78, -0.06, 1.2, 0.07, 2.06, 'roof_tiles', { p: bm, rot: [0.17, 0, 0], hp: 60, solid: false });
    B.b(0, 2.6, 0.93, 3.7, 0.13, 0.05, W, { p: bm, solid: false });
  };
  D.shed = (B, w = 4, d = 3.5, h = 2.3) => {
    const P = [],
      q = 'wood_panel';
    for (const [x, z] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ])
      P.push(B.b((x * w) / 2, 0, (z * d) / 2, 0.12, h, 0.12, W, { hp: 90, solid: true }));
    const wall = (n, ax, c, a0, a1, y0 = 0, y1 = h) => {
      for (let i = 0; i < n; i++) {
        const L = (a1 - a0) / n,
          m = a0 + L * (i + 0.5);
        B.b(ax ? c : m, y0, ax ? m : c, ax ? 0.07 : L, y1 - y0, ax ? L : 0.07, q, { needs: P, min: 3, hp: 48, solid: true });
      }
    };
    wall(4, 0, -d / 2, -w / 2, w / 2);
    wall(3, 1, -w / 2, -d / 2, d / 2);
    wall(3, 1, w / 2, -d / 2, d / 2);
    wall(1, 0, d / 2, -w / 2, -1.45);
    wall(1, 0, d / 2, -0.42, 0.38);
    wall(1, 0, d / 2, 1.42, w / 2);
    wall(1, 0, d / 2, 0.38, 1.42, 0, 0.95);
    wall(1, 0, d / 2, 0.38, 1.42, 1.9, h);
    wall(1, 0, d / 2, -1.45, -0.42, 2.03, h);
    B.b(-0.93, 0.03, d / 2, 0.98, 1.98, 0.05, W, { f: 'door_white', needs: P, min: 2, hp: 50, solid: true, grain: false });
    const g = B.b(0.9, 0.95, d / 2, 1.04, 0.95, 0.06, W, { f: 'win_dark', bk: 'win_dark', needs: P, min: 2, sf: 'glass', hp: 12, solid: true });
    B.b(0.9, 0.9, d / 2 + 0.08, 1.2, 0.06, 0.16, W, { p: g, solid: false });
    for (let i = 0; i < 4; i++)
      B.b(-w / 2 + ((i + 0.5) * w) / 4, h + 0.12, 0, w / 4 + (i % 3 ? 0 : 0.2), 0.08, d + 0.5, 'roof_flat', {
        needs: P,
        min: 2,
        rot: [0.08, 0, 0],
        hp: 50,
        solid: false,
      });
    B.b(0, h - 0.02, d / 2 + 0.24, w + 0.44, 0.16, 0.04, W, { p: 0, solid: false });
  };
  D.playhouse = B => {
    const P = [],
      w = 2.2;
    const fl = B.b(0, 0, 0, 2.4, 0.12, 2.4, 'deck', { hp: 90, solid: true });
    for (const [x, z] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ])
      P.push(B.b((x * w) / 2, 0.12, (z * w) / 2, 0.09, 1.4, 0.09, W, { p: fl, solid: true }));
    for (const s of [-1, 1]) {
      for (const x of [-0.55, 0.55])
        B.b(x, 0.12, (s * w) / 2, 1.06, 1.4, 0.05, '#mustard', { needs: P, min: 2, sf: 'wood', hp: 34, flat: 1, solid: true });
      for (let i = 0; i < 3; i++)
        B.b(0, 1.52 + i * 0.24, (s * w) / 2, 2.1 - i * 0.68, 0.24, 0.05, '#mustard', { needs: P, min: 2, sf: 'wood', hp: 24, flat: 1, solid: false });
    }
    B.b(-w / 2, 0.12, 0, 0.05, 1.4, 2.1, '#mustard', { needs: P, min: 2, sf: 'wood', flat: 1, solid: true });
    for (const [z, W2] of [
      [-0.72, 0.66],
      [0.85, 0.42],
    ])
      B.b(w / 2, 0.12, z, 0.05, 1.4, W2, '#mustard', { needs: P, min: 2, sf: 'wood', flat: 1, solid: true });
    B.b(w / 2 + 0.03, 0.12, 0.13, 0.05, 1.2, 0.8, W, { needs: P, min: 2, r: 'door_front', solid: true, grain: false });
    B.b(w / 2 + 0.04, 0.65, -0.72, 0.05, 0.5, 0.5, W, { p: 9, r: 'win_lit', em: 0.3, flat: 1, solid: false });
    for (const m of [-1, 1])
      for (const z of [-0.65, 0.65])
        B.b(m * 0.68, 1.84, z, 1.66, 0.07, 1.32, '#brickred', {
          needs: P,
          min: 2,
          sf: 'wood',
          rot: [0, 0, -m * 0.62],
          hp: 40,
          flat: 1,
          solid: false,
        });
    B.b(0, 2.22, 0, 0.16, 0.07, 2.66, W, { p: fl, solid: false });
  };
  D.stonewall = (B, L = 5) => {
    const n = Math.round(L / 1.0),
      w = L / n;
    for (let i = 0; i < n; i++) {
      const z = -L / 2 + (i + 0.5) * w,
        a = B.b(0, 0, z, 0.56, 0.55, w - 0.01, 'stone', { hp: 220, solid: true }),
        b = B.b(0, 0.55, z + (i & 1 ? 0.03 : -0.03), 0.52, 0.45, w - 0.02, 'stone', { p: a, hp: 170, solid: true });
      B.b(0, 1.0, z, 0.68, 0.1, w - 0.015, 'paving', { p: b, hp: 90, solid: true });
    }
  };
  D.pillar = (B, box) => {
    let p = -1;
    for (let i = 0; i < 3; i++) p = B.b(0, i * 0.4, 0, 0.66, 0.4, 0.8, 'brick', { p, hp: 240, solid: true, grain: false });
    for (const q of B.parts) q.wuv = true;
    const c = B.b(0, 1.2, 0, 0.82, 0.1, 0.98, 'stone', { p, hp: 120, solid: true });
    if (box) {
      const l = B.b(0, 1.3, 0, 0.26, 0.24, 0.42, '#red', { p: c, sf: 'metal', f: 'letterbox', bk: 'letterbox', solid: false });
      B.b(0, 1.54, 0, 0.2, 0.05, 0.42, '#red', { p: l, ...met, solid: false });
      B.b(0.14, 1.5, 0.08, 0.02, 0.14, 0.05, '#lemon', { p: l, ...met, solid: false });
    } else B.b(0, 1.3, 0, 0.24, 0.24, 0.24, 'stone', { p: c, rot: [0, 0.78, 0], hp: 60, solid: false });
  };
  D.postbox = B => {
    const a = B.b(0, 0, 0, 0.44, 0.12, 0.44, '#black', { ...met, hp: 160, solid: true }),
      b = B.b(0, 0.12, 0, 0.38, 1.0, 0.3, '#red', { p: a, ...met, hp: 180, solid: true, flat: 1 });
    B.b(0, 0.12, 0, 0.3, 1.0, 0.38, '#red', { p: b, ...met, hp: 180, f: 'postbox', bk: 'postbox', solid: true, flat: 1 });
    const t = B.b(0, 1.12, 0, 0.48, 0.07, 0.48, '#crimson', { p: b, ...met, solid: false });
    B.b(0, 1.19, 0, 0.38, 0.06, 0.38, '#red', { p: t, ...met, solid: false });
    B.b(0, 1.25, 0, 0.22, 0.04, 0.22, '#red', { p: t, ...met, solid: false });
  };
  D.woodpile = B => {
    for (const z of [-1.4, 1.4]) B.b(0, 0, z, 0.7, 1.15, 0.08, WL, { hp: 60, solid: true });
    let p = B.b(0, 0, 0, 0.72, 0.08, 2.9, WL, {});
    for (let i = 0; i < 3; i++) {
      const z = [-0.92, 0, 0.92];
      let q = -1;
      for (const k of [0, 1, 2]) {
        const l = B.b((k - 1) * 0.03, 0.08 + i * 0.32, z[k], 0.62, 0.31, 0.88, 'bark', {
          p: p < 0 ? -1 : p,
          l: 'logs',
          r: 'logs',
          hp: 70,
          solid: true,
          flat: 1,
        });
        if (k === 1) q = l;
      }
      p = q;
    }
    B.b(0, 1.16, 0, 1.0, 0.05, 3.1, MD, { needs: [0, 1], min: 1, rot: [0, 0, 0.1], solid: false });
  };
  D.rails = (B, L, slope = 0, tex = WL) => {
    const n = Math.max(2, Math.round(L / 1.1) + 1),
      P = [];
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      P.push(B.b(-L / 2 + 0.05 + t * (L - 0.1), slope * (t - 0.5) * L - (slope ? 0.06 : 0), 0, 0.08, 1.0, 0.08, tex, { solid: true }));
    }
    const a = Math.atan(slope),
      LL = L / Math.cos(a);
    for (const y of slope ? [0.92, 0.5] : [0.92, 0.6, 0.3])
      B.b(0, y, 0, LL, y > 0.9 ? 0.06 : 0.04, y > 0.9 ? 0.12 : 0.04, y > 0.9 ? 'deck' : tex, {
        needs: P,
        min: Math.ceil(n / 2),
        rot: [0, 0, a],
        solid: y > 0.9 && !slope,
      });
  };
  D.bars = (B, L) => {
    const n = Math.round(L / 1.1) + 1,
      P = [];
    for (let i = 0; i < n; i++) P.push(B.b(-L / 2 + (i * L) / (n - 1), 0, 0, 0.05, 0.92, 0.05, MD, { solid: true }));
    for (const y of [0.45, 0.86]) B.b(0, y, 0, L + 0.036, 0.036, 0.036, MD, { needs: P, min: 2, solid: true });
  };
  D.washline = B => {
    const P = [-1.6, 1.6].map(x => {
      const p = B.b(x, 0, 0, 0.09, 2.1, 0.09, WL, { hp: 60, solid: true });
      B.b(x, 1.95, 0, 0.08, 0.08, 0.9, WL, { p, solid: false });
      return p;
    });
    [
      [
        -0.35,
        [
          ['#snow', -0.95, 0.9, 1.1],
          ['#rose', 0.15, 0.7, 0.8],
          ['#sky', 0.95, 0.5, 0.95],
        ],
      ],
      [
        0.35,
        [
          ['#mustard', -0.7, 0.5, 0.7],
          ['#denim', 0.1, 0.45, 0.95],
          ['#bone', 0.85, 0.6, 0.75],
        ],
      ],
    ].forEach(([z, C]) => {
      const l = B.b(0, 2.0, z, 3.2, 0.012, 0.012, '#chalk', { needs: P, min: 2, solid: false });
      for (const [c, x, w, h] of C) {
        const s = B.b(x, 2.0 - h, z, w, h, 0.02, c, { p: l, sf: 'fabric', flat: 1, solid: false, hp: 20 });
        B.b(x, 1.96, z, w * 0.96, 0.05, 0.035, c, { p: s, sf: 'fabric', solid: false });
      }
    });
  };
  D.veg = B => {
    for (const z of [-0.42, 0.42]) B.b(0, 0, z, 4, 0.5, 0.07, 'deck', { hp: 60, solid: true });
    for (const x of [-1.97, 1.97]) B.b(x, 0, 0, 0.07, 0.5, 0.8, 'deck', { hp: 60, solid: true });
    const s = B.b(0, 0, 0, 3.86, 0.46, 0.78, 'dirt', { hp: 140, solid: true });
    for (let i = 0; i < 7; i++) {
      const x = -1.7 + i * 0.57,
        c = B.b(x, 0.46, 0, 0.025, 0.85, 0.025, WL, { p: s, solid: false });
      for (let k = 0; k < 3; k++)
        B.b(x + Math.cos(k * 2.1 + i) * 0.07, 0.55 + k * 0.2, Math.sin(k * 2.1 + i) * 0.07, 0.3, 0.02, 0.16, 'leaves', {
          p: c,
          rot: [0.2, k * 2.1 + i, 0.5],
          solid: false,
        });
      B.b(x + 0.07, 0.72 + (i & 1) * 0.12, 0.08, 0.075, 0.075, 0.075, i % 3 ? '#red' : '#orange', { p: c, solid: false });
    }
  };
  D.trimrun = (B, L, h = 0.16, t = 0.06, tex = W) => {
    const n = Math.ceil(L / 3);
    for (let i = 0; i < n; i++) B.b(-L / 2 + ((i + 0.5) * L) / n, 0, 0, L / n - 0.004, h, t, tex, { hp: 26, solid: false });
  };
  D.pipe = (B, h) => {
    let p = -1;
    const n = Math.ceil(h / 1.5);
    for (let i = 0; i < n; i++) p = B.b(0, (h * (n - 1 - i)) / n, 0, 0.09, h / n, 0.09, M, { p, ...met, hp: 40, solid: false, grain: false });
  };
  D.cone = B => {
    B.solid = false;
    const a = B.b(0, 0, 0, 0.36, 0.035, 0.36, '#black');
    B.b(0, 0.035, 0, 0.24, 0.16, 0.24, '#orange', { p: a });
    B.b(0, 0.195, 0, 0.17, 0.12, 0.17, '#snow', { p: a });
    B.b(0, 0.315, 0, 0.11, 0.17, 0.11, '#orange', { p: a });
  };
  D.barge = (B, len) => {
    for (let i = 0; i < 3; i++) B.b(-len / 2 + ((i + 0.5) * len) / 3, -0.17, 0, len / 3, 0.34, 0.07, W, { hp: 40, solid: false });
  };
}
export function placeYard(put, RF) {
  const PI = Math.PI,
    r = rng(5),
    T = Math.tan(RF.slope);
  const fence = (ns, c, a0, a1, yaw) => {
    const n = Math.round((a1 - a0) / 2.75),
      L = (a1 - a0) / n;
    for (let i = 0; i < n; i++) {
      const m = a0 + (i + 0.5) * L;
      put('fence', ns ? c : m, 0, ns ? m : c, yaw, L, i + c);
    }
  };
  fence(true, -22, -21, 13, PI / 2);
  fence(true, 22, -21, 13, -PI / 2);
  fence(false, -21, -22, 22, 0);
  // hedges: a destructible core every metre, leaves follow in FOLIAGE
  const hedge = (x, z, L, h, d, ns) => {
    const n = Math.max(1, Math.round(L / 1.0)),
      w = L / n;
    for (let i = 0; i < n; i++) {
      const o = -L / 2 + (i + 0.5) * w,
        X = ns ? x : x + o,
        Z = ns ? z + o : z,
        hh = h * (0.94 + r() * 0.12),
        p = put('hedge', X, 0, Z, ns ? PI / 2 : 0, w - 0.06, hh - 0.14, d - 0.16);
      FOLIAGE.push({ kind: 'hedge', x: X, z: Z, w: ns ? d : w, d: ns ? w : d, h: hh, prop: p.id, end: (i === 0 ? 1 : 0) + (i === n - 1 ? 2 : 0) });
    }
  };
  hedge(-12.2, 12.85, 6, 1.2, 0.95);
  hedge(-6.6, 12.85, 3.2, 1.2, 0.95);
  hedge(15, 12.85, 7, 1.2, 0.95);
  hedge(-6.4, -15.1, 5, 1.25, 1.0);
  hedge(20.0, -1.2, 5.5, 1.3, 0.95, true);
  hedge(5.5, -15.6, 3, 1.1, 0.9);
  // trees
  for (const [x, z, h, R, tint, s] of [
    [-12.9, 8.9, 5.4, 2.6, 'gold', 1],
    [-12, -13, 5.6, 2.7, 'green', 2],
    [17, 9, 5.0, 2.4, 'rust', 3],
    [7, -12, 4.7, 2.1, 'lime', 4],
    [-19, 4.6, 5.8, 2.8, 'lime', 5],
  ]) {
    const p = put('trunk', x, 0, z, 0, h, s);
    FOLIAGE.push({ kind: 'tree', x, z, h, R, tint, s, prop: p.id });
  }
  // house exterior
  const cx = RF.ridgeX,
    top = RF.ridgeY - 0.17,
    hw = y => (top - 6 - y) / T + 0.24;
  for (const s of [1, -1]) {
    put('gable', cx, 6.0, 6.5 * s, s > 0 ? 0 : PI, hw);
    for (const m of [-1, 1]) {
      const len = 7.6,
        mid = len / 2,
        p = put('barge', cx + m * Math.cos(RF.slope) * mid, RF.ridgeY - Math.sin(RF.slope) * mid - 0.02, s * 7.04, 0, len);
      for (const q of p.parts) {
        const a = -m * RF.slope,
          x = q.p[0],
          y = q.p[1];
        q.p = [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), 0];
        q.rot = [0, 0, a];
      }
    }
    put('trimrun', cx, 5.9, s * 6.69, s > 0 ? 0 : PI, 12.3, 0.17);
  }
  put('trimrun', -3, 2.92, 6.68, 0, 12.3);
  put('trimrun', -9.18, 2.92, 0, PI / 2, 13.2);
  put('trimrun', 0, 2.92, -6.68, PI, 18.3);
  put('trimrun', 9.18, 2.92, -3.2, PI / 2, 6.8);
  for (const x of [RF.x0 - 0.05, RF.x1 + 0.05]) put('trimrun', x, RF.eaveY - 0.2, 0, PI / 2, 14, 0.13, 0.14, 'metal');
  put('trimrun', cx, RF.ridgeY + 0.05, 0, PI / 2, 14, 0.11, 0.34, 'roof_tiles');
  for (const [x, z, h] of [
    [-9.24, 6.42, 5.5],
    [-9.24, -6.42, 5.5],
    [9.24, 6.42, 2.8],
    [9.24, -6.42, 6.2],
  ])
    put('pipe', x, 0.05, z, 0, h);
  FOLIAGE.push({ kind: 'creeper', x: -9.95, z: 2.95, prop: put('chimney', -9.58, 0, 3.375, 0).id, s: 3 });
  put('porch', -0.1, 0, 7.6, 0);
  put('trimrun', 6, 2.494, 6.64, 0, 4.24, 0.14, 0.08);
  for (const x of [4, 8]) put('trimrun', x, 0, 6.64, 0, 0.12, 2.5, 0.07);
  // terrace stair
  for (const z of [0.7, 2.3]) {
    const p = put('crate', 10.8, 0, z, 0, 0.18);
    p.type = 'post';
    p.parts = [{ ...p.parts[0], p: [0, 1.375, 0], s: [0.18, 2.75, 0.18], tex: 'wood_light', uv: undefined, hp: 120, solid: true, grain: true }];
  }
  put('rails', 10.87, 3, 1.5, PI / 2, 2.0);
  put('rails', 10.05, 3, 2.42, 0, 1.6);
  put('rails', 9.3, 1.5, -1.5, -PI / 2, 4.0, 0.75);
  put('rails', 10.72, 1.5, -1.5, -PI / 2, 4.0, 0.75);
  put('bars', -5.75, 0, -8.08, 0, 5.5);
  put('bars', -8.58, 0, -7.3, PI / 2, 1.4);
  put('bars', 2.5, 0, -8.08, 0, 5.5);
  put('bars', -0.33, 0, -7.3, PI / 2, 1.4);
  // garden + street
  put('shed', 11.5, 0, -16.75, 0);
  put('playhouse', -16.75, 0, -11.25, 0);
  put('stonewall', -15.9, 0, -3.0, 0, 5);
  put('stonewall', -15.9, 0, 5.5, 0, 4);
  put('pillar', 2.55, 0, 12.75, 0, true);
  put('pillar', 9.65, 0, 12.75, 0);
  put('postbox', 1.8, 0, 15.3, 0);
  put('woodpile', 15.5, 0, -8, 0);
  put('washline', -12.6, 0, -8.6, 0);
  put('veg', 1.6, 0, -15.2, 0);
  put('van', -5.0, 0, 18.3, 0);
  put('car', 14.45, 0, 4.3, 0, '#denim');
  put('bin', 8.45, 0, 7.15, 0);
  put('bin', 7.75, 0, 7.15, 0, '#brickred');
  put('planter', -2.15, 0, 7.05, 0, 0.9, 21);
  put('planter', 1.95, 0, 7.05, 0, 1.0, 24);
  put('gtable', -0.6, 0, -10.8, 0.2);
  put('gchair', -1.0, 0, -11.7, 0.1);
  put('gchair', -0.1, 0, -9.95, PI + 0.3);
  put('bench', -11.6, 0, 3.0, PI / 2, 1.6);
  put('crate', 12.4, 0, -2.6, 0.2, 0.8, true);
  put('crate', 13.1, 0, -1.7, -0.1, 0.8);
  put('crate', -12.6, 0, -4.2, 0.3, 0.8, true);
  put('bin', 12.6, 0, 15.2, PI, '#iron');
  put('bin', -9.6, 0, 15.1, PI, '#forest');
  put('cone', -7.9, 0, 17.0, 0.2);
  put('cone', -8.4, 0, 16.6, 0);
  // bushes (leaves only)
  for (const [x0, z0, x1, z1, n] of [
    [-8.8, 7.05, -2.9, 7.3, 9],
    [2.75, 7.0, 3.1, 7.3, 1],
    [-9.75, -5.6, -9.65, 2.1, 7],
    [-9.75, 4.7, -9.65, 6.1, 2],
    [5.8, -7.2, 8.6, -7.05, 4],
    [-21.2, -18, -21, 11, 12],
    [-18, -20.3, 7, -20.2, 12],
    [21.2, -17, 21, 10, 12],
  ])
    for (let i = 0; i < n; i++) {
      const t = n === 12 ? (((i / 3) | 0) + 0.5) / 4 + ((i % 3) - 1) * 0.028 + (r() - 0.5) * 0.01 : (i + 0.5) / n;
      FOLIAGE.push({
        kind: 'bush',
        x: x0 + (x1 - x0) * t,
        z: z0 + (z1 - z0) * t,
        k: 0.27 + r() * 0.2,
        tint: ['green', 'lime', 'deep', 'gold'][Math.floor(r() * 4)],
        s: 900 + i + FOLIAGE.length,
        flowers: r() < 0.7,
      });
    }
}
