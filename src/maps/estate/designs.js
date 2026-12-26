// What stands in Villa Dorada, part by part, so that it comes apart where it is hit. How a design is written: src/house/props.js (Build).
// Local space: +Z is the front, things that hang on a wall have their back at z = 0, things that hang from a ceiling have it at y = 0.
import { D } from '../../house/props.js';
import { rng } from '../../core/ctx.js';
const G = 'gold',
  WM = 'marble',
  BM = 'marble_black',
  WD = 'wood_dark',
  WW = 'wood_white',
  MD = 'metal_dark',
  M = 'metal',
  LN = 'fabric_linen',
  LE = 'leather',
  no = { solid: false },
  Y = { round: 'y' },
  PI = Math.PI,
  FB = { sf: 'fabric' },
  MT = { sf: 'metal' },
  GL = { sf: 'glass' };
const ring = (n, f, o = 0) => {
  for (let i = 0; i < n; i++) f(o + (i * 2 * PI) / n, i);
};
const four = f => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => f(a, b));
// ───────────────────────── lamps. The bulb carries the id of the lamp, so it goes out when it is hit
/** the great chandelier: rings of gilt arms with candles, strings of crystal between them. k: size, drop: length of the chain, tiers */
D.lustre = (B, lamp, k = 1, drop = 1.2, tiers = 3) => {
  B.solid = false;
  const c = B.b(0, -drop, 0, 0.03, drop, 0.03, G, Y);
  B.b(0, -0.06, 0, 0.26 * k, 0.06, 0.26 * k, G, { p: c, ...Y, taper: 1 });
  if (k > 1) {
    // a rose of plaster on the ceiling
    B.b(0, -0.035, 0, 1.5, 0.035, 1.5, WW, { p: c, ...Y, grain: false });
    B.b(0, -0.05, 0, 1.22, 0.03, 1.22, G, { p: c, ...Y });
    B.b(0, -0.065, 0, 1.14, 0.04, 1.14, WW, { p: c, ...Y, grain: false });
    ring(12, a => B.b(Math.cos(a) * 0.38, -0.085, Math.sin(a) * 0.38, 0.3, 0.03, 0.1, G, { p: c, rot: [0, -a, 0], round: 'x' }));
  }
  const h = 0.52 * k,
    top = -drop;
  const s = B.b(0, top - h * tiers, 0, 0.055 * k, h * tiers, 0.055 * k, G, { p: c, ...Y });
  for (let t = 0; t < tiers; t++) {
    const y = top - h * (t + 0.55),
      R = k * [0.32, 0.6, 0.86, 1.05][t],
      n = [6, 8, 12, 14][t];
    B.b(0, y - 0.02, 0, 0.24 * k, 0.09 * k, 0.24 * k, G, { p: s, ...Y, taper: 0.7 });
    ring(
      n,
      (a, i) => {
        const x = Math.cos(a),
          z = Math.sin(a),
          arm = B.b(x * R * 0.5, y - 0.015, z * R * 0.5, R * 0.94, 0.017 * k, 0.017 * k, G, { p: s, rot: [0, -a, 0.12], round: 'x' }),
          cup = B.b(x * R, y + 0.05 * k, z * R, 0.09 * k, 0.03 * k, 0.09 * k, G, { p: arm, ...Y, taper: 1.3 });
        B.b(x * R, y + 0.08 * k, z * R, 0.034 * k, 0.1 * k, 0.034 * k, '#snow', { p: cup, ...Y });
        B.b(x * R, y + 0.18 * k, z * R, 0.036 * k, 0.07 * k, 0.036 * k, '#glowwarm', { p: cup, ...Y, taper: 0.2, em: 7, sf: 'glass', lamp: !t && !i ? lamp : undefined });
        // drops of crystal under every cup, strings of them on the arm
        for (const [q, d, l, w] of [[1, 0.075, 0.05, 0.016], [1, 0.14, 0.055, 0.02], [0.8, 0.09, 0.045, 0.014], [0.62, 0.1, 0.05, 0.015], [0.44, 0.1, 0.045, 0.014]]) B.b(x * R * q, y - (d - 0.03 * (1 - q)) * k, z * R * q, w * k, l * k, w * k, 'glass', { p: q === 1 ? cup : arm, rot: [0, a + d * 9, 0], em: 1.5, fine: q !== 1, hp: 5 });
      },
      t * 0.26,
    );
  }
  const y = top - h * tiers;
  for (const [R, d, n] of [[0.17, 0.03, 12], [0.12, 0.1, 9], [0.07, 0.17, 6]]) ring(n, a => B.b(Math.cos(a) * R * k, y - (d + 0.02) * k, Math.sin(a) * R * k, 0.017 * k, 0.075 * k, 0.017 * k, 'glass', { p: s, em: 1.5, rot: [0, a, 0], fine: 1, hp: 5 }));
  B.b(0, y + 0.02 * k, 0, 0.36 * k, 0.03 * k, 0.36 * k, G, { p: s, ...Y });
  B.b(0, y - 0.25 * k, 0, 0.05 * k, 0.07 * k, 0.05 * k, 'glass', { p: s, ...Y, taper: 1.6, em: 1.5 });
};
/** a small glass globe on a brass tube */
D.globelamp = (B, lamp, drop = 0.8, r = 0.2) => {
  B.solid = false;
  const t = B.b(0, -drop + r, 0, 0.018, drop - r, 0.018, G, Y);
  B.b(0, -0.03, 0, 0.12, 0.03, 0.12, G, { p: t, ...Y });
  B.b(0, -drop + r * 0.86, 0, r * 0.5, 0.05, r * 0.5, G, { p: t, ...Y });
  B.b(0, -drop + r * 0.5, 0, r * 0.95, r * 0.42, r * 0.95, '#glowwarm', { p: t, ...Y, taper: 0.55, em: 3.6, sf: 'glass', lamp });
  B.b(0, -drop + r * 0.08, 0, r * 1.04, r * 0.44, r * 1.04, '#glowwarm', { p: t, ...Y, em: 3.6, sf: 'glass' });
  B.b(0, -drop - r * 0.26, 0, r * 0.6, r * 0.36, r * 0.6, '#glowwarm', { p: t, ...Y, taper: 1.6, em: 3.6, sf: 'glass' });
};
/** a round lamp let into the ceiling */
D.spot = (B, lamp, tone = '#glowwarm') => {
  B.solid = false;
  const p = B.b(0, -0.02, 0, 0.17, 0.02, 0.17, G, Y);
  B.b(0, -0.026, 0, 0.11, 0.01, 0.11, tone, { p, ...Y, em: 7, sf: 'glass', lamp });
};
/** two candles on a gilt bracket */
D.applique = (B, lamp) => {
  B.solid = false;
  const p = B.b(0, -0.16, 0.015, 0.1, 0.46, 0.03, G, { rot: [0, 0, 0] });
  B.b(0, 0.24, 0.02, 0.15, 0.1, 0.03, G, { p });
  for (const x of [-1, 1]) {
    B.b(x * 0.09, -0.02, 0.09, 0.2, 0.022, 0.022, G, { p, round: 'x', rot: [0, x * 0.7, x * 0.35] });
    const c = B.b(x * 0.16, 0.04, 0.15, 0.075, 0.02, 0.075, G, { p, ...Y });
    B.b(x * 0.16, 0.06, 0.15, 0.03, 0.09, 0.03, '#snow', { p: c, ...Y });
    B.b(x * 0.16, 0.15, 0.15, 0.034, 0.065, 0.034, '#glowwarm', { p: c, ...Y, taper: 0.2, em: 7, sf: 'glass', lamp: x > 0 ? lamp : undefined });
    B.b(x * 0.16, -0.06, 0.15, 0.022, 0.09, 0.022, 'glass', { p: c, em: 0.9, fine: 1 });
  }
};
/** table lamp: black marble foot, silk shade */
D.tablelamp = (B, lamp, c = '#lampshade') => {
  B.solid = false;
  const f = B.b(0, 0, 0, 0.16, 0.03, 0.16, G, Y),
    s = B.b(0, 0.03, 0, 0.13, 0.24, 0.13, BM, { p: f, ...Y, taper: 0.45 });
  B.b(0, 0.27, 0, 0.03, 0.1, 0.03, G, { p: s, ...Y });
  B.b(0, 0.33, 0, 0.34, 0.23, 0.34, c, { p: s, ...Y, taper: 0.72, em: 1.5, sf: 'fabric', lamp });
};
D.standlamp = (B, lamp) => {
  B.solid = false;
  const f = B.b(0, 0, 0, 0.3, 0.035, 0.3, BM, Y),
    s = B.b(0, 0.035, 0, 0.03, 1.36, 0.03, G, { p: f, ...Y });
  B.b(0, 1.32, 0, 0.44, 0.3, 0.44, '#lampshade', { p: s, ...Y, taper: 0.7, em: 1.4, sf: 'fabric', lamp });
};
/** wrought lantern beside an outside door, or (post: height) on a post of its own */
D.lantern = (B, lamp, post = 0) => {
  B.solid = false;
  let p;
  const z = post ? 0 : 0.24;
  if (post) {
    p = B.b(0, 0, 0, 0.3, 0.12, 0.3, 'travertine', { hp: 200 });
    B.b(0, 0.12, 0, 0.11, 0.5, 0.11, MD, { p, ...Y, taper: 0.6, hp: 150 });
    B.b(0, 0.6, 0, 0.066, post - 0.6, 0.066, MD, { p, ...Y, hp: 150 });
  } else {
    p = B.b(0, 0, 0.015, 0.12, 0.42, 0.03, MD);
    B.b(0, 0.36, 0.13, 0.025, 0.025, 0.26, MD, { p, round: 'z' });
  }
  const y = post ? post : -0.06;
  B.b(0, y, z, 0.17, 0.02, 0.17, MD, { p });
  four((a, b) => B.b(a * 0.085, y + 0.02, z + b * 0.085, 0.014, 0.28, 0.014, MD, { p }));
  B.b(0, y + 0.02, z, 0.15, 0.27, 0.15, '#glowwarm', { p, em: 1.5, sf: 'glass' });
  B.b(0, y + 0.06, z, 0.05, 0.13, 0.05, '#glowwarm', { p, em: 8, ...Y, sf: 'glass', lamp });
  B.b(0, y + 0.3, z, 0.27, 0.12, 0.27, MD, { p, ...Y, taper: 0.25 });
  B.b(0, y + 0.42, z, 0.03, 0.06, 0.03, G, { p, ...Y });
};
/** a lamp in the lawn that washes a wall or a tree */
D.uplight = (B, lamp) => {
  B.solid = false;
  const p = B.b(0, 0, 0, 0.16, 0.09, 0.16, MD, Y);
  B.b(0, 0.085, 0, 0.12, 0.012, 0.12, '#glowwarm', { p, ...Y, em: 7, sf: 'glass', lamp });
};
/** one tube of the honeycomb in the garage */
D.hextube = (B, lamp, w = 0.6) => {
  B.solid = false;
  const p = B.b(0, 0.018, 0, w, 0.03, 0.05, '#ink', { sf: 'metal', hp: 14 });
  B.b(0, 0, 0, w - 0.02, 0.026, 0.026, '#snow', { p, sf: 'glass', em: 5.5, lamp, hp: 6 });
};
D.neon = (B, lamp) => {
  B.solid = false;
  B.b(0, 0, 0.035, 1.9, 0.57, 0.05, '#black', { f: 'neon_dorada', em: 2.6, sf: 'glass', lamp, flat: 1 });
};
/** a cornice along a ceiling: a gilt line between two white ones. y = 0 is the ceiling */
D.cornice = (B, L, c = WW) => {
  B.solid = false;
  const p = B.b(0, -0.05, 0.075, L, 0.05, 0.15, c, { hp: 30, grain: false });
  B.b(0, -0.085, 0.052, L - 0.02, 0.035, 0.104, G, { p, hp: 30 });
  B.b(0, -0.16, 0.022, L - 0.04, 0.078, 0.044, c, { p, hp: 30, grain: false });
};
// ───────────────────────── stone and iron
/** a column of marble that nobody shoots down. h: height, r: width */
D.pillar = (B, h, r = 0.42, tex = WM) => {
  const k = { hp: 1e9, solid: true },
    n = { hp: 1e9, solid: false };
  const c = B.b(0, 0.3, 0, r, h - 0.62, r, tex, { ...k, ...Y, taper: 0.86 });
  B.b(0, 0, 0, r * 1.6, 0.14, r * 1.6, tex, { p: c, ...k });
  B.b(0, 0.14, 0, r * 1.48, 0.07, r * 1.48, tex, { p: c, ...n, ...Y });
  B.b(0, 0.21, 0, r * 1.22, 0.05, r * 1.22, G, { p: c, ...n, ...Y });
  B.b(0, 0.26, 0, r * 1.32, 0.05, r * 1.32, tex, { p: c, ...n, ...Y, taper: 0.8 });
  B.b(0, h - 0.35, 0, r * 1.02, 0.045, r * 1.02, G, { p: c, ...n, ...Y });
  B.b(0, h - 0.305, 0, r * 0.9, 0.09, r * 0.9, tex, { p: c, ...n, ...Y, taper: 1.06 });
  B.b(0, h - 0.215, 0, r * 0.96, 0.045, r * 0.96, tex, { p: c, ...n, ...Y, taper: 1.24 });
  B.b(0, h - 0.17, 0, r * 1.19, 0.045, r * 1.19, tex, { p: c, ...n, ...Y, taper: 1.18 });
  ring(16, a => B.b(Math.cos(a) * r * 0.475, h - 0.262, Math.sin(a) * r * 0.475, 0.03, 0.03, 0.03, G, { p: c, ...n, ...Y, fine: 1 }));
  // a scroll at every corner, eyes gilt
  for (const z of [-1, 1]) {
    B.b(0, h - 0.205, z * r * 0.5, r * 1.2, 0.08, r * 0.24, tex, { p: c, ...n });
    for (const x of [-1, 1]) {
      B.b(x * r * 0.6, h - 0.262, z * r * 0.5, 0.135, 0.135, r * 0.26, tex, { p: c, ...n, round: 'z' });
      B.b(x * r * 0.6, h - 0.215, z * r * 0.635, 0.04, 0.04, 0.012, G, { p: c, ...n, round: 'z' });
    }
  }
  B.b(0, h - 0.125, 0, r * 1.56, 0.02, r * 1.56, G, { p: c, ...n });
  B.b(0, h - 0.105, 0, r * 1.64, 0.105, r * 1.64, tex, { p: c, ...n });
};
/** a pilaster in a corner, h high: closes the joint of two walls */
D.pilaster = (B, h, w = 0.15) => {
  const c = B.b(0, 0.16, 0, w, h - 0.28, w, WW, { solid: false, hp: 90, grain: false });
  B.b(0, 0, 0, w + 0.03, 0.16, w + 0.03, WM, { p: c, ...no, sf: 'tile' });
  B.b(0, h - 0.12, 0, w + 0.025, 0.09, w + 0.025, WW, { p: c, ...no, grain: false });
  B.b(0, h - 0.15, 0, w + 0.015, 0.03, w + 0.015, G, { p: c, ...no });
};
/** balustrade of turned stone, along x */
D.balustrade = (B, len, h = 1.0, tex = 'travertine') => {
  const o = { hp: 140, sf: 'concrete' },
    foot = B.b(0, 0, 0, len, 0.12, 0.26, tex, { ...o, solid: true }),
    n = Math.max(1, Math.round((len - 0.3) / 0.24)),
    N = [];
  for (const x of [-1, 1]) N.push(B.b(x * (len / 2 - 0.12), 0.12, 0, 0.24, h - 0.24, 0.24, tex, { p: foot, ...o, solid: true }));
  for (let i = 0; i < n; i++) {
    const x = -len / 2 + 0.24 + ((len - 0.48) * (i + 0.5)) / n,
      b = B.b(x, 0.12, 0, 0.09, (h - 0.24) * 0.42, 0.09, tex, { p: foot, ...o, ...Y, taper: 1.62, solid: i % 2 === 0, hp: 45 });
    B.b(x, 0.12 + (h - 0.24) * 0.42, 0, 0.146, (h - 0.24) * 0.46, 0.146, tex, { p: b, ...o, ...Y, taper: 0.42, solid: false, hp: 45 });
    B.b(x, 0.12 + (h - 0.24) * 0.88, 0, 0.115, (h - 0.24) * 0.12, 0.115, tex, { p: b, ...o, ...Y, solid: false, hp: 45, fine: 1 });
    N.push(b);
  }
  B.b(0, h - 0.12, 0, len + 0.03, 0.12, 0.32, tex, { needs: N, min: 2, ...o, solid: true });
};
/** black iron and brass, along x. rise: how much higher the +x end is (stairs) */
D.ironrail = (B, len, rise = 0, h = 0.98) => {
  const run = Math.sqrt(len * len - rise * rise),
    a = Math.atan2(rise, run),
    at = t => [-run / 2 + run * t, rise * t],
    n = Math.max(2, Math.round(run / 1.2) + 1),
    P = [];
  for (let i = 0; i < n; i++) {
    const [x, y] = at((i + 0.03) / (n - 0.94) > 1 ? 0.985 : Math.min(0.985, 0.015 + (i * 0.97) / (n - 1)));
    P.push(B.b(x, y, 0, 0.04, h, 0.04, MD, { solid: false, hp: 70, ...Y }));
    B.b(x, y + h * 0.42, 0, 0.066, 0.07, 0.066, G, { p: P[i], ...no, ...Y, fine: 1 });
  }
  const [mx, my] = at(0.5);
  const top = B.b(mx, my + h - 0.02, 0, len + 0.04, 0.05, 0.065, G, { needs: P, min: 1, round: 'x', rot: [0, 0, a], solid: !rise, hp: 90 }),
    low = B.b(mx, my + 0.12, 0, len - 0.03, 0.022, 0.03, MD, { needs: P, min: 1, rot: [0, 0, a], ...no, hp: 60 });
  B.b(mx, my + h - 0.16, 0, len - 0.03, 0.02, 0.03, MD, { needs: P, min: 1, rot: [0, 0, a], ...no, hp: 60 });
  const c = Math.round(run / 0.15);
  for (let i = 0; i < c; i++) {
    const [x, y] = at((i + 0.5) / c);
    B.b(x, y + 0.13, 0, 0.016, h - 0.28, 0.016, MD, { p: i & 1 ? low : top, ...no, hp: 14 });
    if (i % 3 === 1) B.b(x, y + h * 0.48, 0, 0.1, 0.1, 0.014, G, { p: low, ...no, rot: [0, 0, PI / 4 + a], hp: 14, fine: 1 });
  }
};
D.urn = (B, h = 0.9, tex = 'travertine', seed = 1, plant = true) => {
  const o = { sf: 'concrete' },
    f = B.b(0, 0, 0, h * 0.5, h * 0.14, h * 0.5, tex, { ...o, solid: true });
  B.b(0, h * 0.14, 0, h * 0.24, h * 0.16, h * 0.24, tex, { p: f, ...o, ...Y, ...no });
  const b = B.b(0, h * 0.28, 0, h * 0.3, h * 0.4, h * 0.3, tex, { p: f, ...o, ...Y, taper: 2.1, solid: true });
  B.b(0, h * 0.68, 0, h * 0.7, h * 0.07, h * 0.7, tex, { p: b, ...o, ...Y, ...no });
  if (!plant) return;
  const r = rng(seed * 17);
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4,
      q = 0.12 + r() * 0.2;
    B.b(Math.cos(a) * q * h, h * (0.7 + r() * 0.12), Math.sin(a) * q * h, h * 0.42, h * 0.42, 0.008, 'leaves', { p: b, ...no, rot: [r() - 0.5, a, r() - 0.5], fine: i > 9 });
  }
};
// a flower: an open cup of petals with a darker heart
const bloom = (B, p, x, y, z, w, c, heart, tilt = [0, 0, 0], fine) => {
  const k = B.b(x, y, z, w * 0.55, w * 0.34, w * 0.55, c, { p, ...Y, taper: 1.8, ...no, sf: 'paper', hp: 4, rot: tilt, fine });
  B.b(x, y + w * 0.2, z, w * 0.62, w * 0.2, w * 0.62, c, { p: k, ...Y, taper: 0.45, ...no, sf: 'paper', hp: 4, rot: tilt, fine });
  if (heart) B.b(x, y + w * 0.34, z, w * 0.2, w * 0.09, w * 0.2, heart, { p: k, ...Y, ...no, sf: 'paper', hp: 4, rot: tilt, fine: 1 });
};
// a palm frond: three stiff pieces that bow down. a: way it points, lift: angle at the root
const frond = (B, p, x, y, z, a, L, lift, w, fine) => {
  let px = x,
    py = y,
    pz = z,
    e = lift;
  for (let i = 0; i < 3; i++) {
    const l = L / 3,
      cx = px + (Math.cos(a) * Math.cos(e) * l) / 2,
      cy = py + (Math.sin(e) * l) / 2,
      cz = pz - (Math.sin(a) * Math.cos(e) * l) / 2;
    const k = B.b(cx, cy, cz, l * 1.03, 0.006, w, 'leaves', { p, ...no, rot: [0, 0, 0], fine, hp: 8 });
    const part = B.parts[k];
    part.p[1] = cy;
    part.rot = [0, a, e];
    part.uv = [{ face: 'all', layer: 'blade', rect: [i / 3, 0.25, (i + 1) / 3, 0.5].map((v, j) => (j % 2 ? v - 0.25 : v)) }];
    part.ord = 1;
    px += Math.cos(a) * Math.cos(e) * l;
    py += Math.sin(e) * l;
    pz -= Math.sin(a) * Math.cos(e) * l;
    e -= 0.42;
  }
};
/** a kentia in a glazed pot */
/** a palm in a pot. back, side: how much room there is behind it and beside it (side < 0: to the left), so that no leaf grows through a wall */
D.kentia = (B, h = 1.9, pot = BM, seed = 1, back = 0.32, side = 9) => {
  const r = rng(seed * 31),
    b = B.b(0, 0, 0, 0.34, 0.42, 0.34, pot, { ...Y, taper: 1.25, solid: true, sf: 'tile', hp: 60 });
  B.b(0, 0.4, 0, 0.43, 0.035, 0.43, G, { p: b, ...Y, ...no });
  B.b(0, 0.41, 0, 0.38, 0.02, 0.38, '#soil', { p: b, ...Y, ...no });
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4 + r() * 0.5,
      hh = h * (0.45 + r() * 0.3),
      t = 0.1 + r() * 0.07;
    const s = B.b(Math.cos(a) * 0.05, 0.42, -Math.sin(a) * 0.05, 0.014, hh - 0.4, 0.014, '#moss', { p: b, ...Y, ...no, rot: [0, 0, 0], hp: 6 });
    const len = h * (0.42 + r() * 0.16),
      cx = Math.cos(a),
      cz = -Math.sin(a),
      free = Math.min(cz < 0 ? back / -cz : 9, cx * side > 0 ? Math.abs(side / cx) : 9),
      q = Math.min(1, free / (len * 0.95)); // towards a wall: shorter, and steeper
    frond(B, s, cx * t, hh - 0.02, cz * t, a, len * Math.max(q, 0.5), Math.max(0.9 - (i / 11) * 0.6, 1.25 * (1 - q) + 0.2), 0.36, i > 7);
  }
};
// ───────────────────────── seats
/** leather chesterfield: rolled arms and back, buttons (they are in the leather) */
D.chesterfield = (B, w = 2.3, tex = LE) => {
  const b = B.b(0, 0.12, 0.02, w, 0.22, 0.86, tex, { solid: true });
  four((x, z) => B.b(x * (w / 2 - 0.09), 0, 0.02 + z * 0.35, 0.08, 0.12, 0.08, G, { p: b, ...Y, taper: 1.4, ...no }));
  const k = B.b(0, 0.3, -0.35, w - 0.1, 0.4, 0.16, tex, { p: b, solid: true });
  B.b(0, 0.62, -0.38, w, 0.2, 0.2, tex, { p: k, round: 'x', ...no });
  for (const x of [-1, 1]) {
    const a = B.b(x * (w / 2 - 0.08), 0.3, 0.02, 0.15, 0.32, 0.84, tex, { p: b, solid: true });
    B.b(x * (w / 2 - 0.06), 0.54, 0.02, 0.21, 0.21, 0.88, tex, { p: a, round: 'z', ...no });
    B.b(x * (w / 2 - 0.06), 0.625, 0.465, 0.05, 0.05, 0.012, G, { p: a, round: 'z', ...no, fine: 1 });
  }
  const n = w > 1.8 ? 3 : w > 1.2 ? 2 : 1,
    s = (w - 0.34) / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 0.17 + s * (i + 0.5);
    B.b(x, 0.34, 0.1, s - 0.015, 0.11, 0.68, tex, { p: b, ...no });
    B.b(x, 0.35, 0.43, s - 0.02, 0.09, 0.09, tex, { p: b, round: 'x', ...no, fine: 1 });
  }
};
/** deep modern sofa in cream boucle with bolsters. turn: a chaise on the right (1) or left (-1) */
D.divan = (B, w = 2.8, tex = LN, turn = 0, pil = 'velvet_gold') => {
  const b = B.b(0, 0.06, 0, w, 0.28, 1.0, tex, { solid: true });
  B.b(0, 0, 0, w - 0.12, 0.06, 0.88, G, { p: b, ...no });
  const k = B.b(0, 0.34, -0.38, w, 0.34, 0.24, tex, { p: b, solid: true });
  B.b(0, 0.6, -0.38, w, 0.16, 0.24, tex, { p: k, round: 'x', ...no });
  for (const x of [-1, 1]) {
    if (turn === x) continue;
    const a = B.b(x * (w / 2 - 0.11), 0.34, 0.06, 0.22, 0.2, 0.86, tex, { p: b, solid: true });
    B.b(x * (w / 2 - 0.11), 0.45, 0.06, 0.22, 0.2, 0.88, tex, { p: a, round: 'z', ...no });
  }
  if (turn) {
    const c = B.b(turn * (w / 2 - 0.5), 0.06, 0.95, 1.0, 0.28, 0.95, tex, { p: b, solid: true });
    B.b(turn * (w / 2 - 0.5), 0.34, 0.9, 0.98, 0.13, 1.0, tex, { p: c, ...no });
  }
  const n = Math.round((w - 0.4) / 0.85),
    s = (w - 0.44) / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 0.22 + s * (i + 0.5);
    B.b(x, 0.34, 0.12, s - 0.015, 0.13, 0.74, tex, { p: b, ...no });
    B.b(x, 0.46, -0.2, s - 0.04, 0.32, 0.17, tex, { p: k, rot: [-0.16, 0, 0], ...no });
  }
  [[-0.36, 0.3, pil], [-0.22, -0.2, 'velvet_green'], [0.34, -0.3, pil]].forEach(([x, r, c]) => B.b(x * w, 0.48, 0.0, 0.42, 0.36, 0.13, c, { p: b, ...FB, rot: [-0.4, r, 0.12], ...no }));
};
/** the chair of a man who thinks he is a king */
D.throne = (B, tex = 'velvet_gold', wood = G, h = 1.35) => {
  const b = B.b(0, 0.3, 0.02, 0.72, 0.14, 0.68, tex, { ...FB, solid: true });
  four((x, z) => B.b(x * 0.31, 0, 0.02 + z * 0.28, 0.07, 0.31, 0.07, wood, { p: b, ...Y, taper: 1.5, ...no }));
  B.b(0, 0.27, 0.02, 0.76, 0.05, 0.72, wood, { p: b, ...no });
  B.b(0, 0.44, 0.06, 0.6, 0.09, 0.58, tex, { p: b, ...FB, ...no });
  const k = B.b(0, 0.44, -0.29, 0.62, h - 0.58, 0.1, tex, { p: b, ...FB, rot: [-0.08, 0, 0], solid: true });
  for (const x of [-1, 1]) {
    B.b(x * 0.34, 0.4, -0.3, 0.05, h - 0.5, 0.07, wood, { p: k, ...no, rot: [-0.08, 0, 0] });
    B.b(x * 0.34, h - 0.13, -0.345, 0.085, 0.085, 0.085, wood, { p: k, ...Y, ...no });
    const a = B.b(x * 0.345, 0.63, 0.02, 0.07, 0.055, 0.54, wood, { p: b, ...no, round: 'z' });
    B.b(x * 0.345, 0.44, 0.27, 0.05, 0.2, 0.05, wood, { p: a, ...no, ...Y });
    B.b(x * 0.345, 0.665, 0.0, 0.08, 0.035, 0.34, tex, { p: a, ...FB, ...no });
  }
  B.b(0, h - 0.17, -0.345, 0.7, 0.07, 0.07, wood, { p: k, ...no, round: 'x' });
  B.b(0, h - 0.12, -0.35, 0.28, 0.12, 0.04, wood, { p: k, ...no, round: 'z' });
};
D.dinechair = (B, tex = 'velvet_green') => {
  const L = four((x, z) => B.b(x * 0.2, 0, z * 0.2, 0.032, 0.4, 0.032, G, { ...no, ...Y, taper: 1.4 })),
    s = B.b(0, 0.4, 0, 0.5, 0.1, 0.49, tex, { needs: L, min: 2, ...FB, solid: true });
  const k = B.b(0, 0.5, -0.215, 0.48, 0.5, 0.075, tex, { p: s, ...FB, rot: [-0.1, 0, 0], ...no });
  B.b(0, 0.96, -0.25, 0.48, 0.09, 0.09, tex, { p: k, ...FB, round: 'x', ...no });
  B.b(0, 0.7, -0.268, 0.16, 0.16, 0.014, G, { p: k, ...no, round: 'z', fine: 1 });
};
D.barchair = (B, tex = 'velvet_green') => {
  const c = B.b(0, 0.03, 0, 0.045, 0.6, 0.045, G, { ...no, ...Y });
  B.b(0, 0, 0, 0.42, 0.03, 0.42, G, { p: c, ...no, ...Y });
  B.b(0, 0.24, 0.0, 0.32, 0.02, 0.32, G, { p: c, ...no, ...Y });
  const s = B.b(0, 0.62, 0, 0.42, 0.1, 0.42, tex, { p: c, ...FB, ...Y, solid: true });
  ring(5, a => B.b(Math.cos(a) * 0.2, 0.7, Math.sin(a) * 0.2, 0.06, 0.24, 0.16, tex, { p: s, ...FB, rot: [0, -a, 0], ...no }), PI * 1.1);
};
D.ottoround = (B, tex = 'velvet_green', w = 0.8) => {
  const b = B.b(0, 0.06, 0, w, 0.34, w, tex, { ...FB, ...Y, solid: true });
  B.b(0, 0, 0, w * 0.9, 0.06, w * 0.9, G, { p: b, ...no, ...Y });
  B.b(0, 0.4, 0, w * 0.94, 0.035, w * 0.94, tex, { p: b, ...FB, ...no, ...Y, taper: 0.93 });
};
D.recliner = (B, tex = LE) => {
  const b = B.b(0, 0.05, 0, 0.72, 0.34, 0.8, tex, { solid: true });
  for (const x of [-1, 1]) {
    const a = B.b(x * 0.45, 0, 0, 0.18, 0.54, 0.9, tex, { p: b, solid: true });
    B.b(x * 0.45, 0.5, 0.0, 0.19, 0.1, 0.92, tex, { p: a, round: 'z', ...no });
    B.b(x * 0.45, 0.585, 0.24, 0.09, 0.02, 0.09, G, { p: a, ...Y, ...no });
  }
  B.b(0, 0.37, 0.05, 0.7, 0.1, 0.72, tex, { p: b, ...no });
  B.b(0, 0.37, 0.41, 0.7, 0.1, 0.1, tex, { p: b, round: 'x', ...no }); // the seat rounds off over the knees
  const k = B.b(0, 0.42, -0.4, 0.7, 0.62, 0.16, tex, { p: b, rot: [-0.16, 0, 0], solid: true });
  B.b(0, 0.99, -0.5, 0.7, 0.16, 0.16, tex, { p: k, round: 'x', ...no });
  B.b(0, 0.86, -0.37, 0.5, 0.17, 0.12, tex, { p: k, round: 'x', ...no }); // for the head
  B.b(0, 0.08, 0.47, 0.66, 0.3, 0.07, tex, { p: b, ...no });
};
// ───────────────────────── tables
const tray = (B, p, x, y, z, set) => {
  const t = B.b(x, y, z, 0.44, 0.015, 0.3, G, { p, ...no });
  for (const [a, b, h, c, w] of set) B.b(x + a, y + 0.015, z + b, w || 0.07, h, w || 0.07, c, { p: t, ...no, ...Y, ...(h > 0.16 ? { taper: 0.7 } : {}), sf: 'glass' });
};
const BOT = [[-0.12, -0.05, 0.3, '#forest', 0.08], [-0.02, 0.02, 0.24, '#rust', 0.09], [0.08, 0.07, 0.1, 'glass'], [0.16, 0.0, 0.1, 'glass'], [0.12, -0.08, 0.1, 'glass']];
/** low table: a slab of black marble on gilt blades, with what lies on it. kind: 0 books and flowers, 1 a drink, 2 cards and money */
D.lowtable = (B, w = 1.5, d = 0.8, tex = BM, kind = 0) => {
  const L = [-1, 1].map(x => B.b(x * (w / 2 - 0.22), 0, 0, 0.05, 0.36, d * 0.72, G, { solid: false, hp: 90 })),
    t = B.b(0, 0.36, 0, w, 0.045, d, tex, { needs: L, min: 1, solid: true });
  B.b(0, 0.352, 0, w - 0.03, 0.01, d - 0.03, G, { p: t, ...no });
  if (kind === 0) {
    [['#crimson', 0.34, 0], ['#bone', 0.3, 0.2], ['#ink', 0.26, -0.15]].forEach(([c, s, r], i) => B.b(-w * 0.24, 0.405 + i * 0.03, 0.05, s, 0.028, s * 0.74, c, { p: t, sf: 'paper', rot: [0, r, 0], ...no }));
    const v = B.b(w * 0.16, 0.405, 0, 0.12, 0.2, 0.12, G, { p: t, ...Y, taper: 0.6, ...no });
    ring(11, (a, i) => bloom(B, v, w * 0.16 + Math.cos(a * 3) * 0.03 * (i % 4), 0.6 + ((i * 3) % 5) * 0.018, Math.sin(a * 3) * 0.03 * (i % 4), 0.07, i % 2 ? '#rose' : '#snow', '#lemon'));
  } else if (kind === 1) tray(B, t, -w * 0.15, 0.405, 0, BOT);
  else {
    B.b(-w * 0.2, 0.405, 0.02, 0.44, 0.012, 0.28, '#forest', { p: t, t: 'playcards', ...no, sf: 'paper' });
    for (const [x, z, h, r] of [[0.12, 0.06, 0.09, 0.2], [0.27, -0.1, 0.05, -0.3], [0.02, -0.2, 0.05, 1.2]]) B.b(x, 0.405, z, 0.19, h, 0.085, 'swatch', { p: t, a: 'cash_side', t: 'cash', sf: 'paper', rot: [0, r, 0], ...no });
    B.b(w * 0.38, 0.405, 0.12, 0.13, 0.03, 0.13, 'glass', { p: t, ...Y, ...no });
  }
};
D.sideround = (B, lamp, tex = BM) => {
  const f = B.b(0, 0, 0, 0.32, 0.03, 0.32, G, { ...Y, ...no }),
    c = B.b(0, 0.03, 0, 0.05, 0.5, 0.05, G, { p: f, ...Y, ...no }),
    t = B.b(0, 0.53, 0, 0.5, 0.035, 0.5, tex, { p: c, ...Y, solid: true });
  if (lamp) {
    B.b(0, 0.565, 0, 0.14, 0.26, 0.14, BM, { p: t, ...Y, taper: 0.45, ...no });
    B.b(0, 0.86, 0, 0.34, 0.22, 0.34, '#lampshade', { p: t, ...Y, taper: 0.72, em: 1.5, sf: 'fabric', lamp, ...no });
  }
};
/** the long table: marble on two gilt drums, laid for the evening */
D.banquet = (B, w = 4.4, d = 1.25) => {
  const L = [-1, 1].map(x => B.b(x * w * 0.29, 0.04, 0, 0.62, 0.68, 0.62, G, { ...Y, taper: 0.7, solid: true, hp: 160 }));
  for (const x of [-1, 1]) B.b(x * w * 0.29, 0, 0, 0.8, 0.05, 0.8, BM, { p: L[(x + 1) / 2], ...Y, ...no });
  const T = [-1, 1].map(x => B.b((x * w) / 4, 0.72, 0, w / 2 - 0.002, 0.05, d, BM, { needs: L, min: 1, solid: true, hp: 120 }));
  for (const x of [-1, 1]) B.b((x * w) / 4, 0.705, 0, w / 2 - 0.02, 0.015, d - 0.03, G, { p: T[(x + 1) / 2], ...no });
  const n = Math.floor((w - 0.5) / 0.72);
  for (let i = 0; i < n; i++)
    for (const z of [-1, 1]) {
      const x = -((n - 1) * 0.72) / 2 + i * 0.72,
        p = T[x < 0 ? 0 : 1];
      B.b(x, 0.77, z * (d / 2 - 0.2), 0.29, 0.012, 0.29, G, { p, ...Y, ...no });
      B.b(x, 0.782, z * (d / 2 - 0.2), 0.25, 0.012, 0.25, '#snow', { p, ...Y, sf: 'tile', ...no });
      B.b(x + 0.18, 0.77, z * (d / 2 - 0.3), 0.06, 0.13, 0.06, 'glass', { p, ...Y, ...no, taper: 1.3, fine: 1 });
      for (const s of [-1, 1]) B.b(x + s * 0.17, 0.77, z * (d / 2 - 0.18), 0.014, 0.006, 0.19, G, { p, ...no, fine: 1 });
    }
  for (const x of [-w * 0.27, w * 0.27]) {
    const p = T[x < 0 ? 0 : 1],
      s = B.b(x, 0.77, 0, 0.14, 0.03, 0.14, G, { p, ...Y, ...no });
    B.b(x, 0.8, 0, 0.025, 0.3, 0.025, G, { p: s, ...Y, ...no });
    for (const o of [-1, 0, 1]) {
      if (o) B.b(x + o * 0.07, 1.04, 0, 0.16, 0.018, 0.018, G, { p: s, ...no, round: 'x' });
      B.b(x + o * 0.14, 1.06 + (o ? 0 : 0.05), 0, 0.024, 0.18, 0.024, '#snow', { p: s, ...Y, ...no });
      B.b(x + o * 0.14, 1.24 + (o ? 0 : 0.05), 0, 0.024, 0.05, 0.024, '#ember', { p: s, ...Y, taper: 0.1, em: 7, ...no });
    }
  }
  const v = B.b(0.12, 0.77, 0, 0.34, 0.1, 0.34, G, { p: T[1], ...Y, taper: 1.3, ...no });
  for (let i = 0; i < 20; i++) bloom(B, v, 0.12 + Math.cos(i * 2.4) * 0.036 * Math.sqrt(i), 0.98 - i * 0.006, Math.sin(i * 2.4) * 0.036 * Math.sqrt(i), 0.075, ['#crimson', '#rose', '#snow'][i % 3], '#lemon', [Math.sin(i * 2.4) * 0.4, 0, -Math.cos(i * 2.4) * 0.4], i > 13);
};
/** console table with gilt legs under a mirror */
D.credenza = (B, w = 1.5, what = 0, lamp) => {
  const L = [-1, 1].map(x => B.b(x * (w / 2 - 0.12), 0, 0.2, 0.05, 0.8, 0.3, G, { hp: 80, ...no })),
    t = B.b(0, 0.8, 0.2, w, 0.045, 0.4, WM, { needs: L, min: 1, solid: true });
  B.b(0, 0.79, 0.2, w - 0.03, 0.012, 0.37, G, { p: t, ...no });
  B.b(0, 0.16, 0.2, w - 0.2, 0.025, 0.28, BM, { needs: L, min: 1, ...no });
  if (lamp) {
    B.b(-w * 0.34, 0.845, 0.2, 0.13, 0.24, 0.13, BM, { p: t, ...Y, taper: 0.45, ...no });
    B.b(-w * 0.34, 1.12, 0.2, 0.32, 0.22, 0.32, '#lampshade', { p: t, ...Y, taper: 0.72, em: 1.5, sf: 'fabric', lamp, ...no });
  }
  const v = B.b(w * 0.3, 0.845, 0.2, 0.15, 0.3, 0.15, what ? BM : G, { p: t, ...Y, taper: 0.55, ...no });
  for (let i = 0; i < 15; i++) bloom(B, v, w * 0.3 + Math.cos(i * 2.4) * 0.034 * Math.sqrt(i), 1.26 - i * 0.008, 0.2 + Math.sin(i * 2.4) * 0.034 * Math.sqrt(i), 0.075, what ? '#snow' : ['#crimson', '#rose', '#red'][i % 3], what ? '#lemon' : '#umber', [Math.sin(i * 2.4) * 0.5, 0, -Math.cos(i * 2.4) * 0.5], i > 10);
  if (what === 2) B.b(0, 0.845, 0.2, 0.36, 0.05, 0.16, G, { p: t, ...no });
};
// ───────────────────────── walls: paintings, mirrors, curtains, shelves
/** a painting in a deep gilt frame. k: metres per texel of its picture */
D.painting = (B, spr, w, h) => {
  B.solid = false;
  const p = B.b(0, 0, 0.02, w, h, 0.03, WD, { f: spr, sf: 'paper', hp: 14, flat: 1 }),
    f = 0.075;
  for (const y of [-f + 0.01, h - 0.01]) B.b(0, y, 0.03, w + f * 2, f, 0.06, G, { p, round: 'x', hp: 25 });
  for (const x of [-1, 1]) B.b(x * (w / 2 + f / 2 - 0.01), 0, 0.03, f, h, 0.06, G, { p, ...Y, hp: 25 });
  for (const y of [-f / 2 - 0.02, h - f / 2 - 0.02]) for (const x of [-1, 1]) B.b(x * (w / 2 + f / 2 - 0.01), y, 0.045, 0.12, 0.12, 0.05, G, { p, round: 'z', hp: 25 });
};
/** a tall mirror that leans light into a room */
D.giltmirror = (B, w = 1.0, h = 1.5) => {
  B.solid = false;
  const p = B.b(0, 0, 0.02, w, h, 0.025, 'glass', { hp: 8, a: '#ice', em: -1, sf: 'glass' }),
    f = 0.09;
  for (const y of [-f + 0.01, h - 0.01]) B.b(0, y, 0.03, w + f * 2, f, 0.06, G, { p, round: 'x', hp: 25 });
  for (const x of [-1, 1]) B.b(x * (w / 2 + f / 2 - 0.01), 0, 0.03, f, h, 0.06, G, { p, ...Y, hp: 25 });
  B.b(0, h + 0.02, 0.04, 0.4, 0.2, 0.05, G, { p, round: 'z', hp: 25 });
};
/** heavy curtains on a brass rail, held back with cords. w: opening */
D.drapes = (B, w, h, tex = 'velvet_green') => {
  B.solid = false;
  const r = B.b(0, h, 0.1, w + 0.86, 0.045, 0.045, G, { round: 'x' });
  for (const x of [-1, 1]) {
    B.b(x * (w / 2 + 0.46), h - 0.02, 0.1, 0.085, 0.085, 0.085, G, { p: r, round: 'x' });
    for (let i = 0; i < 5; i++) {
      const o = 0.0 + i * 0.09,
        z = i % 2 ? 0.075 : 0.115;
      B.b(x * (w / 2 + o - 0.02), h * 0.38, z, 0.1, h * 0.62, 0.1, tex, { p: r, ...Y, ...FB, taper: 1, hp: 30 });
      B.b(x * (w / 2 + 0.12 + o * 0.62), 0.02, z, 0.095, h * 0.37, 0.095, tex, { p: r, ...Y, ...FB, hp: 30, taper: 0.9 });
    }
    B.b(x * (w / 2 + 0.27), h * 0.365, 0.1, 0.42, 0.05, 0.16, G, { p: r, sf: 'fabric' });
  }
  B.b(0, h - 0.02, 0.085, w + 0.8, 0.02, 0.02, G, { p: r, fine: 1 });
};
/** shelves in walnut from floor to ceiling, brass edges, lamps in them */
D.library = (B, w = 2.2, set = ['books_a', 'books_d', 'books_b', 'books_c'], seed = 1, h = 2.55, glow = true) => {
  const r = rng(seed * 91),
    d = 0.34,
    n = 6,
    S = [-1, 1].map(x => B.b(x * (w / 2 - 0.025), 0, d / 2, 0.05, h, d, WD, { hp: 90, solid: true }));
  B.b(0, 0.02, 0.012, w - 0.06, h - 0.04, 0.02, WD, { needs: S, min: 1, ...no });
  const cols = Math.max(1, Math.round(w / 1.1)),
    cw = (w - 0.06) / cols;
  B.b(0, 0, d / 2, w - 0.08, 0.5, d - 0.02, WD, { needs: S, min: 1, solid: true });
  for (let c = 0; c < cols; c++) {
    const x = -w / 2 + 0.03 + cw * (c + 0.5);
    B.b(x, 0.05, d, cw - 0.05, 0.4, 0.02, WD, { p: S[0], ...no });
    B.b(x, 0.24, d + 0.018, 0.12, 0.018, 0.018, G, { p: S[0], ...no });
  }
  for (let i = 0; i < n; i++) {
    const y = 0.5 + ((h - 0.56) * i) / (n - 1),
      s = B.b(0, y, d / 2, w - 0.08, 0.03, d - 0.02, WD, { needs: S, min: 1, ...no });
    B.b(0, y + 0.004, d - 0.008, w - 0.09, 0.022, 0.008, G, { p: s, ...no, fine: 1 });
    if (i === n - 1) break;
    if (glow) B.b(0, y + (h - 0.56) / (n - 1) - 0.012, 0.05, w - 0.12, 0.01, 0.015, '#glowwarm', { p: s, em: 2.6, ...no, fine: i & 1 });
    for (let c = 0; c < cols * 2; c++) {
      const x = -w / 2 + 0.04 + (cw / 2) * (c + 0.5),
        q = r();
      if (q < 0.74) B.b(x, y + 0.03, 0.14, cw / 2 - 0.03 - r() * 0.05, 0.2 + r() * 0.09, 0.2, '#umber', { p: s, f: set[(r() * set.length) | 0], sf: 'paper', flat: 1, ...no });
      else if (q < 0.88) B.b(x, y + 0.03, 0.16, 0.11, 0.2, 0.11, r() < 0.5 ? G : BM, { p: s, ...Y, taper: 0.5, ...no });
      else B.b(x, y + 0.03, 0.16, 0.2, 0.17, 0.02, G, { p: s, f: ['pt_agave', 'pt_skull', 'pt_waves'][(r() * 3) | 0], ...no, rot: [-0.15, 0, 0], flat: 1 });
    }
  }
  B.b(0, h - 0.03, d / 2 + 0.02, w + 0.06, 0.08, d + 0.06, WD, { needs: S, min: 1, ...no });
};
/** lit shelves of bottles behind a bar, on a mirror */
D.backbar = (B, w = 3.2, lamp) => {
  const b = B.b(0, 0, 0.24, w, 0.92, 0.46, 'panel_dark', { solid: true, hp: 120 });
  B.b(0, 0.92, 0.25, w + 0.04, 0.045, 0.52, BM, { p: b, solid: true });
  B.b(0, 1.02, 0.015, w - 0.1, 1.55, 0.02, 'glass', { p: b, a: '#slate', sf: 'glass', ...no });
  for (const x of [-1, 0, 1]) B.b(x * (w / 2 - 0.03), 0.965, 0.14, 0.05, 1.62, 0.26, G, { p: b, ...no, hp: 80 });
  B.b(0, 2.56, 0.16, w + 0.06, 0.09, 0.34, WD, { p: b, ...no });
  const r = rng(77),
    C = ['#forest', '#rust', '#navy', '#ice', '#mustard', '#crimson', '#umber', '#snow', '#leaf'];
  for (let i = 0; i < 4; i++) {
    const y = 0.965 + i * 0.4,
      s = B.b(0, y + (i ? 0 : 0.0), 0.14, w - 0.08, 0.022, 0.26, i ? 'glass' : BM, { p: b, ...no, hp: 20 });
    if (i) B.b(0, y - 0.012, 0.14, w - 0.1, 0.012, 0.2, '#glowwarm', { p: s, em: 2.2, ...no, lamp: i === 2 ? lamp : undefined });
    const n = Math.floor((w - 0.2) / 0.125);
    for (let k = 0; k < n; k++) {
      const x = -w / 2 + 0.12 + k * 0.125 + r() * 0.03;
      if (Math.abs(x) < 0.05 || r() < 0.08) continue;
      const h = 0.15 + r() * 0.07,
        c = C[(r() * C.length) | 0],
        z = 0.1 + r() * 0.08;
      const q = B.b(x, y + 0.022, z, 0.075, h, 0.075, c, { p: s, ...Y, sf: 'glass', ...no, em: 0.12, hp: 4 });
      B.b(x, y + 0.022 + h, z, 0.05, 0.1, 0.05, c, { p: q, ...Y, taper: 0.5, sf: 'glass', ...no, hp: 4, fine: 1 });
      if (k % 2) B.b(x, y + 0.05, z + 0.012, 0.055, h * 0.5, 0.058, '#bone', { p: q, f: 'wine_label', ...no, sf: 'paper', fine: 1, hp: 4, flat: 1 });
    }
  }
};
/** the bar itself: ribs of brass before black marble */
D.barfront = (B, w = 3.2) => {
  const b = B.b(0, 0.08, 0, w, 0.96, 0.44, BM, { solid: true, hp: 260, sf: 'tile' });
  B.b(0, 0, -0.02, w - 0.06, 0.08, 0.36, G, { p: b, ...no });
  const n = Math.round(w / 0.115);
  for (let i = 0; i < n; i++) B.b(-w / 2 + ((i + 0.5) * w) / n, 0.1, 0.225, 0.07, 0.9, 0.045, G, { p: b, ...Y, ...no, fine: i & 1, hp: 60 });
  B.b(0, 1.04, 0.04, w + 0.14, 0.055, 0.66, BM, { p: b, solid: true, sf: 'tile' });
  B.b(0, 1.025, 0.04, w + 0.1, 0.018, 0.63, '#glowwarm', { p: b, em: 1.6, ...no });
  B.b(0, 0.2, 0.36, w - 0.1, 0.04, 0.04, G, { p: b, round: 'x', ...no });
  tray(B, 1, -w * 0.25, 1.095, 0.05, BOT);
  for (const x of [0.1, 0.35, 0.95]) B.b(x, 1.095, 0.14, 0.07, 0.1, 0.07, 'glass', { p: b, ...Y, taper: 1.2, ...no, sf: 'glass' });
  B.b(w * 0.4, 1.095, 0, 0.2, 0.22, 0.2, G, { p: b, ...Y, taper: 1.15, ...no });
  B.b(w * 0.4 - 0.02, 1.15, 0, 0.085, 0.32, 0.085, '#forest', { p: b, ...Y, taper: 0.4, rot: [0.12, 0, 0.2], ...no, sf: 'glass' });
};
// ───────────────────────── kitchen
D.kisland = (B, w = 3.0, d = 1.15) => {
  const b = B.b(0, 0.08, 0, w - 0.12, 0.8, d - 0.36, 'panel_dark', { solid: true, hp: 200 });
  B.b(0, 0, 0, w - 0.2, 0.08, d - 0.44, MD, { p: b, ...no });
  for (const x of [-1, 1]) B.b(x * (w / 2 - 0.03), 0, 0, 0.06, 0.88, d, WM, { p: b, solid: true, sf: 'tile' });
  B.b(0, 0.88, 0, w, 0.06, d, WM, { p: b, solid: true, sf: 'tile' });
  for (let i = 0; i < 4; i++) {
    const x = -w / 2 + 0.4 + ((w - 0.8) * i) / 3;
    B.b(x, 0.6, -(d - 0.36) / 2 - 0.02, 0.3, 0.02, 0.02, G, { p: b, ...no, round: 'x' });
  }
  B.b(-w * 0.27, 0.935, -0.12, 0.56, 0.012, 0.4, MD, { p: 3, ...no });
  B.b(-w * 0.27, 0.94, -0.38, 0.03, 0.3, 0.03, G, { p: 3, ...Y, ...no });
  B.b(-w * 0.27, 1.23, -0.29, 0.028, 0.028, 0.2, G, { p: 3, round: 'z', ...no });
  const t = B.b(w * 0.2, 0.94, 0.1, 0.46, 0.025, 0.32, WD, { p: 3, ...no });
  for (const [x, z, c] of [[0.1, 0.05, '#lemon'], [0.2, 0.12, '#lime'], [0.27, 0.02, '#lemon'], [0.17, 0.19, '#orange']]) B.b(w * 0.2 - 0.18 + x, 0.965, z, 0.075, 0.065, 0.075, c, { p: t, ...Y, ...no, sf: 'grass' });
  B.b(w * 0.4, 0.94, -0.1, 0.24, 0.12, 0.24, G, { p: 3, ...Y, taper: 1.35, ...no });
};
/** a run of tall walnut doors with brass handles; oven: which ones hold a pair of ovens */
D.tallrun = (B, n = 3, w = 0.62, h = 2.5, oven = -1) => {
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * w,
      b = B.b(x, 0, 0.3, w - 0.004, h, 0.6, 'panel_dark', { solid: true, hp: 130, grain: false });
    if (i === oven) for (const y of [0.55, 1.15]) B.b(x, y, 0.602, w - 0.06, 0.54, 0.02, MD, { p: b, f: 'oven', ...no, sf: 'electronics', flat: 1 });
    else B.b(x + (i % 2 ? -1 : 1) * (w / 2 - 0.05), 0.85, 0.625, 0.022, 0.75, 0.022, G, { p: b, ...Y, ...no });
  }
};
D.baserun = (B, w = 3, back = true, seed = 1) => {
  const n = Math.round(w / 0.6),
    s = w / n,
    b = B.b(0, 0.08, 0.3, w, 0.8, 0.56, 'panel_dark', { solid: true, hp: 170, grain: false });
  B.b(0, 0, 0.28, w - 0.04, 0.08, 0.48, MD, { p: b, ...no });
  B.b(0, 0.88, 0.315, w + 0.02, 0.05, 0.64, WM, { p: b, solid: true, sf: 'tile' });
  if (back) B.b(0, 0.93, 0.01, w, 0.5, 0.02, WM, { p: b, ...no, sf: 'tile' });
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + s * (i + 0.5);
    B.b(x, 0.72, 0.6, s * 0.6, 0.02, 0.02, G, { p: b, ...no, round: 'x' });
    if (i) B.b(x - s / 2, 0.1, 0.582, 0.008, 0.77, 0.004, MD, { p: b, ...no, fine: 1 });
  }
  const r = rng(seed * 5);
  const o = { p: b, ...no },
    set = [
      x => {
        // canisters, large to small
        for (const [i, d] of [0, 0.13, 0.25].entries()) {
          const h = 0.2 - i * 0.035,
            s = 0.115 - i * 0.012;
          B.b(x + d, 0.93, 0.17, s, h, s, '#snow', { ...o, ...Y, sf: 'tile' });
          B.b(x + d, 0.93 + h, 0.17, s + 0.005, 0.022, s + 0.005, G, { ...o, ...Y });
          B.b(x + d, 0.95 + h, 0.17, 0.022, 0.022, 0.022, G, { ...o, ...Y, fine: 1 });
        }
      },
      x => {
        // oil and vinegar on a board
        B.b(x + 0.08, 0.93, 0.2, 0.3, 0.018, 0.2, WD, o);
        for (const [d, h, c] of [[0, 0.17, '#olive'], [0.09, 0.13, '#umber'], [0.17, 0.15, '#forest']]) {
          B.b(x + d, 0.948, 0.2, 0.062, h, 0.062, c, { ...o, ...Y, sf: 'glass' });
          B.b(x + d, 0.948 + h, 0.2, 0.062, 0.035, 0.062, c, { ...o, ...Y, taper: 0.35, sf: 'glass' });
          B.b(x + d, 0.983 + h, 0.2, 0.02, 0.05, 0.02, G, { ...o, ...Y, fine: 1 });
        }
      },
      x => {
        // lemons in a marble bowl
        B.b(x + 0.08, 0.93, 0.24, 0.13, 0.03, 0.13, BM, { ...o, ...Y, sf: 'tile' });
        B.b(x + 0.08, 0.955, 0.24, 0.15, 0.07, 0.15, BM, { ...o, ...Y, taper: 1.75, sf: 'tile' });
        for (let i = 0; i < 6; i++) {
          const q = i < 5 ? 0.07 : 0;
          B.b(x + 0.08 + Math.cos(i * 1.26) * q, i < 5 ? 1.0 : 1.035, 0.24 + Math.sin(i * 1.26) * q, 0.075, 0.06, 0.065, '#lemon', { ...o, round: 'x', rot: [0, i, 0], sf: 'plastic' });
        }
      },
      x => {
        // knives in a block
        B.b(x + 0.06, 0.93, 0.18, 0.12, 0.2, 0.13, WD, o);
        for (let i = 0; i < 4; i++) B.b(x + 0.025 + (i % 3) * 0.035, 1.13, 0.15 + (i > 2 ? 0.05 : 0), 0.018, 0.09, 0.026, MD, { ...o, rot: [-0.15, 0, 0] });
      },
    ],
    k = Math.min(4, Math.floor(w / 0.75));
  for (let i = 0; i < k; i++) set[(i + seed) % 4](-w / 2 + (w * (i + 0.5)) / k - 0.1 + (r() - 0.5) * 0.12);
};
/** range with a brass hood above it */
D.range = B => {
  const b = B.b(0, 0.1, 0.33, 1.2, 0.8, 0.64, MD, { solid: true, hp: 220 });
  B.b(0, 0, 0.3, 1.1, 0.1, 0.5, '#shadow', { p: b, ...no });
  for (const x of [-0.3, 0.3]) {
    B.b(x, 0.18, 0.655, 0.5, 0.5, 0.02, MD, { p: b, f: 'oven', ...no, sf: 'electronics', flat: 1 });
    B.b(x, 0.71, 0.69, 0.48, 0.026, 0.026, G, { p: b, round: 'x', ...no });
  }
  for (let i = 0; i < 6; i++) B.b(-0.5 + i * 0.2, 0.79, 0.66, 0.05, 0.05, 0.04, G, { p: b, round: 'z', ...no });
  B.b(0, 0.9, 0.33, 1.22, 0.03, 0.64, M, { p: b, ...no });
  for (const x of [-0.4, 0, 0.4]) for (const z of [0.18, 0.48]) B.b(x, 0.93, z, 0.24, 0.025, 0.24, MD, { p: b, ...Y, ...no });
  B.b(-0.4, 0.955, 0.18, 0.26, 0.17, 0.26, G, { p: b, ...Y, ...no });
  const h = B.b(0, 1.75, 0.3, 1.2, 0.12, 0.58, G, { solid: true, hp: 120 });
  B.b(0, 1.87, 0.27, 0.95, 0.2, 0.46, G, { p: h, ...no });
  B.b(0, 2.07, 0.2, 0.56, 0.68, 0.36, G, { p: h, ...no, grain: false });
};
// ───────────────────────── the office
D.bossdesk = (B, lamp) => {
  const P = [-1, 1].map(x => B.b(x * 0.82, 0.05, 0, 0.56, 0.68, 0.86, 'panel_dark', { solid: true, hp: 160, grain: false }));
  for (const x of [-1, 1]) {
    B.b(x * 0.82, 0, 0, 0.6, 0.05, 0.9, G, { p: P[(x + 1) / 2], ...no });
    for (const y of [0.18, 0.4, 0.6]) B.b(x * 0.82, y, -0.44, 0.16, 0.025, 0.025, G, { p: P[(x + 1) / 2], ...no, round: 'x' });
  }
  B.b(0, 0.2, 0.34, 1.1, 0.53, 0.05, 'panel_dark', { needs: P, min: 1, solid: true, grain: false });
  B.b(0, 0.3, 0.37, 0.42, 0.42, 0.02, BM, { needs: P, min: 1, f: 'crest', ...no, flat: 1 });
  const t = B.b(0, 0.73, 0, 2.35, 0.06, 1.0, WD, { needs: P, min: 1, solid: true, hp: 140 });
  B.b(0, 0.722, 0, 2.39, 0.02, 1.04, G, { p: t, ...no });
  B.b(0, 0.79, -0.12, 1.0, 0.006, 0.56, '#forest', { p: t, sf: 'fabric', ...no });
  B.b(-0.1, 0.796, -0.16, 0.47, 0.03, 0.34, '#bone', { p: t, t: 'ledger', sf: 'paper', ...no, rot: [0, 0.08, 0], flat: 1 });
  for (const [x, z, h, r] of [[0.62, 0.05, 0.12, 0.1], [0.66, 0.2, 0.06, -0.2], [0.46, 0.24, 0.06, 0.5]]) B.b(x, 0.79, z, 0.2, h, 0.09, 'swatch', { p: t, a: 'cash_side', t: 'cash', sf: 'paper', rot: [0, r, 0], ...no });
  // a gilded pistol lies beside the money
  const g = B.b(0.38, 0.79, -0.05, 0.2, 0.026, 0.032, G, { p: t, ...no, rot: [0, 0.5, 0] });
  B.b(0.32, 0.79, -0.05, 0.05, 0.022, 0.11, G, { p: g, ...no, rot: [0, 0.35, 0] });
  const a = B.b(-0.72, 0.79, 0.22, 0.16, 0.03, 0.16, G, { p: t, ...Y, ...no });
  B.b(-0.72, 0.82, 0.22, 0.12, 0.24, 0.12, BM, { p: a, ...Y, taper: 0.45, ...no });
  B.b(-0.72, 1.09, 0.22, 0.36, 0.23, 0.36, '#lampshade', { p: a, ...Y, taper: 0.72, em: 1.5, sf: 'fabric', lamp, ...no });
  B.b(-0.62, 0.79, -0.12, 0.22, 0.09, 0.14, WD, { p: t, ...no });
  B.b(0.95, 0.79, -0.1, 0.22, 0.05, 0.22, 'glass', { p: t, ...Y, ...no });
};
/** steel safe, black and gold, half as high as a man. open: door ajar */
D.strongbox = (B, open = false, h = 1.3) => {
  const k = { solid: false, hp: 900 },
    w = 0.86,
    d = 0.7;
  if (!open) {
    const b = B.b(0, 0.05, 0.37, w, h, d, MD, { hp: 1e9, solid: true });
    B.b(0, 0.12, 0.735, w - 0.1, h - 0.14, 0.03, MD, { p: b, ...k });
    B.b(0, 0.1, 0.728, w - 0.06, h - 0.1, 0.012, G, { p: b, ...k });
    B.b(-0.05, h * 0.56, 0.77, 0.24, 0.24, 0.03, G, { p: b, round: 'z', ...k });
    B.b(0.24, h * 0.58, 0.757, 0.14, 0.19, 0.02, MD, { p: b, f: 'keypad', em: 0.3, ...k, flat: 1 });
    B.b(-0.05, h * 0.56 + 0.105, 0.79, 0.36, 0.03, 0.03, G, { p: b, round: 'x', ...k });
    return;
  }
  const b = B.b(0, 0.05, 0.04, w, h, 0.06, MD, { hp: 1e9, solid: true });
  for (const x of [-1, 1]) B.b(x * (w / 2 - 0.03), 0.05, 0.37, 0.06, h, d, MD, { p: b, hp: 1e9, solid: true });
  for (const y of [0.05, h - 0.01]) B.b(0, y, 0.37, w - 0.12, 0.06, d, MD, { p: b, hp: 1e9, solid: true });
  B.b(0, h * 0.5, 0.36, w - 0.12, 0.02, d - 0.06, M, { p: b, ...k });
  B.b(w / 2 + 0.2, 0.05, 0.98, 0.09, h, 0.76, MD, { p: b, rot: [0, 0.5, 0], hp: 1e9, solid: true });
};
/** a sheet of glass full of light and fish; the wall behind it glows */
D.aquarium = (B, w = 2.6, lamp) => {
  const b = B.b(0, 0, 0.32, w, 0.7, 0.6, 'panel_dark', { solid: true, hp: 160, grain: false });
  B.b(0, 0.7, 0.32, w + 0.04, 0.05, 0.64, G, { p: b, ...no });
  for (const x of [-1, 1]) {
    B.b(x * w * 0.25, 0.75, 0.6, w / 2 - 0.03, 0.95, 0.03, 'glass', { p: b, solid: true, hp: 30, f: 'reef', em: 1.5, sf: 'glass', flat: 1 });
    B.b(x * (w / 2 - 0.01), 0.75, 0.32, 0.03, 0.95, 0.56, '#sea', { p: b, em: 0.7, ...no, sf: 'glass' });
    B.b(x * (w / 2 + 0.005), 0.75, 0.62, 0.03, 0.95, 0.03, G, { p: b, ...no });
  }
  B.b(0, 0.75, 0.62, 0.025, 0.95, 0.025, G, { p: b, ...no });
  B.b(0, 1.7, 0.32, w + 0.04, 0.14, 0.64, 'panel_dark', { p: b, ...no, grain: false });
  B.b(0, 1.69, 0.64, w - 0.1, 0.012, 0.02, '#bluelight', { p: b, em: 4, ...no, lamp });
};
/** glass case with something golden in it. what: 0 cup, 1 rifle, 2 skull, 3 pistols */
D.vitrine = (B, what = 0, lamp) => {
  const b = B.b(0, 0, 0, 0.62, 0.86, 0.62, BM, { solid: true, hp: 160, sf: 'tile' });
  B.b(0, 0.86, 0, 0.66, 0.03, 0.66, G, { p: b, ...no });
  B.b(0, 0.89, 0, 0.56, 0.02, 0.56, 'velvet_green', { p: b, ...FB, ...no });
  four((x, z) => B.b(x * 0.29, 0.89, z * 0.29, 0.02, 0.7, 0.02, G, { p: b, ...no }));
  B.b(0, 1.59, 0, 0.62, 0.03, 0.62, G, { p: b, ...no });
  B.b(0, 1.58, 0, 0.3, 0.012, 0.3, '#glowwarm', { p: b, em: 4, lamp, ...no });
  const o = { p: b, ...no };
  if (what === 0) {
    B.b(0, 0.91, 0, 0.16, 0.05, 0.16, BM, { ...o, ...Y });
    B.b(0, 0.96, 0, 0.05, 0.1, 0.05, G, { ...o, ...Y });
    B.b(0, 1.05, 0, 0.12, 0.24, 0.12, G, { ...o, ...Y, taper: 1.9 });
    for (const x of [-1, 1]) B.b(x * 0.13, 1.12, 0, 0.09, 0.12, 0.02, G, { ...o, rot: [0, 0, x * 0.4] });
  } else if (what === 1 || what === 3) {
    const n = what === 1 ? 1 : 2;
    for (let i = 0; i < n; i++) {
      const z = n > 1 ? (i - 0.5) * 0.22 : 0,
        l = what === 1 ? 0.5 : 0.24;
      B.b(0, 1.05, z, l, 0.045, 0.035, G, o);
      B.b(-l * 0.36, 0.96, z, 0.05, 0.1, 0.03, G, { ...o, rot: [0, 0, -0.25] });
      if (n === 1) {
        B.b(0.02, 0.93, z, 0.05, 0.13, 0.03, G, { ...o, rot: [0, 0, 0.3] });
        B.b(0.3, 1.062, z, 0.16, 0.018, 0.018, G, { ...o, round: 'x' });
        B.b(-0.29, 1.0, z, 0.1, 0.09, 0.03, WD, o);
      }
      B.b(0, 0.91, z, 0.02, 0.14, 0.02, G, o);
    }
  } else {
    B.b(0, 0.91, 0, 0.2, 0.05, 0.2, BM, { ...o, ...Y });
    B.b(0, 0.96, 0, 0.15, 0.08, 0.16, G, o);
    B.b(0, 1.02, -0.01, 0.21, 0.19, 0.23, G, { ...o, ...Y, taper: 0.72 });
    for (const x of [-1, 1]) B.b(x * 0.05, 1.07, 0.105, 0.05, 0.05, 0.02, '#shadow', { ...o, round: 'z' });
  }
};
/** a jaguar in black marble, sitting, life size */
D.jaguar = (B, tex = BM) => {
  const o = { sf: 'tile', ...no },
    b = B.b(0, 0, 0, 0.62, 0.42, 1.1, 'marble', { solid: true, hp: 300, sf: 'tile' });
  B.b(0, 0.42, 0, 0.66, 0.03, 1.14, G, { p: b, ...no });
  const t = B.b(0, 0.45, -0.18, 0.36, 0.62, 0.5, tex, { p: b, sf: 'tile', solid: true, rot: [0.38, 0, 0], round: 'y', taper: 0.72, hp: 200 });
  B.b(0, 0.45, -0.28, 0.46, 0.32, 0.46, tex, { p: b, ...o, round: 'y', taper: 0.8 });
  for (const x of [-1, 1]) {
    B.b(x * 0.11, 0.45, 0.22, 0.11, 0.62, 0.12, tex, { p: b, ...o, round: 'y', taper: 1.25, rot: [-0.06, 0, 0] });
    B.b(x * 0.11, 0.45, 0.3, 0.12, 0.08, 0.2, tex, { p: b, ...o });
    B.b(x * 0.2, 0.45, 0.02, 0.13, 0.09, 0.36, tex, { p: b, ...o });
    B.b(x * 0.092, 1.375, 0.13, 0.085, 0.085, 0.05, tex, { p: t, ...o, rot: [0, 0, -x * 0.35], round: 'y', taper: 0.45 });
    B.b(x * 0.06, 1.3, 0.312, 0.035, 0.022, 0.014, G, { p: t, ...o, em: 0.4 });
  }
  B.b(0, 0.98, 0.1, 0.26, 0.3, 0.26, tex, { p: t, ...o, round: 'y', taper: 0.95, rot: [0.25, 0, 0] });
  B.b(0, 1.2, 0.17, 0.27, 0.23, 0.27, tex, { p: t, ...o, round: 'z', taper: 0.8 });
  B.b(0, 1.2, 0.33, 0.15, 0.12, 0.12, tex, { p: t, ...o, round: 'z', taper: 0.75 });
  B.b(0, 0.94, 0.14, 0.33, 0.045, 0.33, G, { p: t, ...no, round: 'y', rot: [0.25, 0, 0] });
  B.b(0.26, 0.45, -0.32, 0.06, 0.06, 0.6, tex, { p: b, ...o, round: 'z', rot: [0, 0.35, 0] });
};
// ───────────────────────── play
D.cardtable = B => {
  const c = B.b(0, 0.06, 0, 0.26, 0.64, 0.26, G, { ...Y, taper: 0.7, hp: 120, solid: true });
  B.b(0, 0, 0, 0.8, 0.06, 0.8, BM, { p: c, ...Y, ...no });
  const t = B.b(0, 0.7, 0, 1.5, 0.06, 1.5, WD, { p: c, ...Y, solid: true, hp: 110 });
  B.b(0, 0.755, 0, 1.28, 0.012, 1.28, '#forest', { p: t, ...Y, ...FB, ...no });
  B.b(0.02, 0.767, 0.04, 0.42, 0.006, 0.27, '#forest', { p: t, t: 'playcards', ...no, sf: 'paper', flat: 1 });
  ring(5, (a, i) => {
    B.b(Math.cos(a) * 0.46, 0.767, Math.sin(a) * 0.46, 0.2, 0.045, 0.11, WD, { p: t, t: 'chips', ...no, rot: [0, PI / 2 - a, 0], flat: 1 });
    B.b(Math.cos(a + 0.35) * 0.52, 0.767, Math.sin(a + 0.35) * 0.52, 0.065, 0.1, 0.065, 'glass', { p: t, ...Y, ...no, taper: 1.15, sf: 'glass', fine: i & 1 });
  });
  for (let i = 0; i < 6; i++) B.b(-0.12 + (i % 3) * 0.05, 0.767, -0.22 + ((i / 3) | 0) * 0.05, 0.04, 0.02 + (i % 3) * 0.02, 0.04, ['#crimson', '#navy', '#forest'][i % 3], { p: t, ...Y, ...no });
};
D.roulettetable = B => {
  const L = [-1, 1].map(x => B.b(x * 0.75, 0, 0, 0.34, 0.74, 0.7, 'panel_dark', { solid: true, hp: 140, grain: false })),
    t = B.b(0, 0.74, 0, 2.6, 0.09, 1.2, WD, { needs: L, min: 1, solid: true, hp: 140 });
  B.b(0.42, 0.831, 0, 1.6, 0.008, 1.04, '#forest', { p: t, ...FB, ...no });
  for (let i = 0; i < 12; i++) for (let j = 0; j < 3; j++) B.b(-0.18 + i * 0.11, 0.84, -0.22 + j * 0.17, 0.1, 0.003, 0.155, (i + j) % 2 ? '#crimson' : '#black', { p: t, ...no, sf: 'fabric', fine: 1 });
  B.b(-0.82, 0.83, 0, 0.86, 0.08, 0.86, WD, { p: t, ...Y, ...no });
  B.b(-0.82, 0.9, 0, 0.8, 0.02, 0.8, WD, { p: t, ...Y, ...no, t: 'roulette', flat: 1 });
  B.b(-0.82, 0.92, 0, 0.05, 0.13, 0.05, G, { p: t, ...Y, taper: 0.5, ...no });
  [[0.1, 0.0], [0.35, 0.18], [0.66, -0.17], [0.9, 0.05]].forEach(([x, z], i) => B.b(x, 0.843, z, 0.045, 0.03 + i * 0.015, 0.045, ['#lemon', '#navy', '#crimson', '#snow'][i], { p: t, ...Y, ...no }));
};
/** a concert grand, black, lid up */
D.grand = B => {
  const k = { sf: 'wood', a: '#black' },
    b = B.b(0, 0.62, 0.1, 1.48, 0.3, 0.7, '#black', { ...k, solid: true, hp: 160 });
  B.b(-0.1, 0.62, -0.55, 1.28, 0.3, 0.7, '#black', { p: b, ...k, solid: true });
  B.b(-0.32, 0.62, -1.05, 0.84, 0.3, 0.5, '#black', { p: b, ...k, solid: true });
  B.b(-0.32, 0.62, -1.2, 0.84, 0.3, 0.6, '#black', { p: b, ...k, ...no, ...Y });
  for (const [x, z] of [[-0.62, 0.3], [0.62, 0.3], [-0.32, -1.1]]) {
    B.b(x, 0.05, z, 0.09, 0.58, 0.09, '#black', { p: b, ...k, ...Y, taper: 1.6, ...no });
    B.b(x, 0, z, 0.07, 0.06, 0.07, G, { p: b, ...Y, ...no });
  }
  B.b(0, 0.7, 0.53, 1.4, 0.08, 0.2, '#black', { p: b, ...k, ...no });
  B.b(0, 0.782, 0.55, 1.28, 0.02, 0.15, '#snow', { p: b, t: 'piano', ...no, flat: 1 });
  B.b(-0.1, 0.915, -0.4, 1.2, 0.01, 1.1, G, { p: b, ...no });
  const l = B.b(-0.16, 1.24, -0.42, 1.32, 0.03, 1.4, '#black', { p: b, ...k, ...no, rot: [0, 0, 0.5] });
  B.b(0.42, 0.92, -0.2, 0.02, 0.6, 0.02, G, { p: l, ...no, rot: [0, 0, -0.1] });
  B.b(0, 0.93, 0.3, 0.7, 0.26, 0.02, '#black', { p: b, ...k, ...no, rot: [-0.25, 0, 0] });
  B.b(0, 0.96, 0.32, 0.42, 0.28, 0.012, '#bone', { p: b, sf: 'paper', ...no, rot: [-0.25, 0, 0] });
  const s = B.b(0, 0.4, 1.05, 0.8, 0.1, 0.36, LE, { ...no });
  four((x, z) => B.b(x * 0.35, 0, 1.05 + z * 0.13, 0.05, 0.4, 0.05, '#black', { p: s, ...k, ...no }));
};
D.cinescreen = (B, w = 3.6, lamp) => {
  const h = w * 0.5;
  B.solid = false;
  const f = B.b(0, 0, 0.03, w + 0.12, h + 0.12, 0.05, '#black', { hp: 60, sf: 'plastic' });
  B.b(0, 0.06, 0.06, w, h, 0.012, '#screen', { p: f, f: 'pt_sunset', em: 1.7, sf: 'glass', lamp, flat: 1 });
};
// ───────────────────────── bedrooms, bath, dressing
/** a bed fit for a throne room: buttoned headboard up to the frames of the wall, four gilt posts if tall */
D.kingbed = (B, w = 2.1, tex = 'velvet_green', head = LE, posts = false, lin = LN) => {
  const b = B.b(0, 0.08, 1.1, w, 0.28, 2.1, tex, { ...FB, solid: true });
  B.b(0, 0, 1.1, w - 0.16, 0.08, 1.96, G, { p: b, ...no });
  const h = B.b(0, 0.1, 0.07, w + 0.7, 1.5, 0.12, head, { p: b, solid: true });
  B.b(0, 1.58, 0.07, w + 0.78, 0.06, 0.16, G, { p: h, ...no, round: 'x' });
  for (const x of [-1, 1]) B.b(x * (w / 2 + 0.37), 0.02, 0.07, 0.06, 1.6, 0.16, G, { p: h, ...no, ...Y });
  B.b(0, 0.36, 1.12, w - 0.06, 0.22, 2.0, '#snow', { p: b, ...FB, ...no });
  const d = B.b(0, 0.43, 1.42, w + 0.08, 0.18, 1.44, lin, { p: b, ...FB, ...no });
  B.b(0, 0.605, 1.42, w + 0.02, 0.04, 1.38, lin, { p: d, ...FB, ...no });
  B.b(0, 0.6, 0.84, w + 0.06, 0.065, 0.32, '#snow', { p: d, ...FB, ...no });
  B.b(0, 0.612, 1.8, w + 0.12, 0.05, 0.56, tex, { p: d, ...FB, ...no });
  for (const x of [-1, 1]) {
    B.b(x * w * 0.25, 0.58, 0.34, 0.78, 0.44, 0.17, '#snow', { p: b, ...FB, rot: [-0.42, 0, 0], ...no });
    B.b(x * w * 0.23, 0.58, 0.5, 0.58, 0.4, 0.14, tex, { p: b, ...FB, rot: [-0.5, x * 0.08, 0], ...no });
  }
  B.b(0, 0.6, 0.62, 0.6, 0.18, 0.18, 'velvet_gold', { p: b, ...FB, round: 'x', ...no });
  if (posts) {
    const P = four((x, z) => {
      const p = B.b(x * (w / 2 + 0.05), 0, 1.1 + z * 1.06, 0.075, 2.36, 0.075, G, { ...Y, hp: 90, solid: false });
      B.b(x * (w / 2 + 0.05), 2.36, 1.1 + z * 1.06, 0.11, 0.09, 0.11, G, { p, ...Y, ...no, taper: 0.4 });
      return p;
    });
    for (const z of [-1, 1]) B.b(0, 2.28, 1.1 + z * 1.06, w + 0.1, 0.05, 0.05, G, { needs: [P[z < 0 ? 0 : 2], P[z < 0 ? 1 : 3]], min: 1, round: 'x', ...no });
    for (const x of [-1, 1]) {
      B.b(x * (w / 2 + 0.05), 2.28, 1.1, 0.05, 0.05, 2.12, G, { needs: [P[x < 0 ? 0 : 1], P[x < 0 ? 2 : 3]], min: 1, round: 'z', ...no });
      for (let i = 0; i < 4; i++) B.b(x * (w / 2 + 0.05), 0.12, 0.1 + i * 0.09, 0.07, 2.18, 0.09, LN, { p: P[x < 0 ? 0 : 1], ...Y, ...FB, ...no, hp: 20 });
    }
  }
};
D.bedside = (B, lamp, tex = BM) => {
  const b = B.b(0, 0.1, 0.22, 0.56, 0.42, 0.42, 'panel_dark', { solid: true, hp: 70, grain: false });
  four((x, z) => B.b(x * 0.23, 0, 0.22 + z * 0.16, 0.035, 0.1, 0.035, G, { p: b, ...Y, ...no }));
  B.b(0, 0.52, 0.22, 0.6, 0.03, 0.46, tex, { p: b, ...no, sf: 'tile' });
  for (const y of [0.2, 0.38]) B.b(0, y, 0.44, 0.14, 0.02, 0.02, G, { p: b, ...no, round: 'x' });
  if (!lamp) return;
  B.b(0, 0.55, 0.2, 0.13, 0.24, 0.13, G, { p: b, ...Y, taper: 0.45, ...no });
  B.b(0, 0.82, 0.2, 0.33, 0.22, 0.33, '#lampshade', { p: b, ...Y, taper: 0.72, em: 1.5, sf: 'fabric', lamp, ...no });
};
/** a tub cut from one block, gilt feet and tap */
D.tub = B => {
  const b = B.b(0, 0.1, 0, 1.0, 0.5, 1.9, WM, { ...Y, taper: 1.12, solid: true, hp: 300, sf: 'tile' });
  B.b(0, 0, 0, 0.8, 0.1, 1.5, G, { p: b, ...Y, ...no });
  B.b(0, 0.575, 0, 1.14, 0.05, 2.14, WM, { p: b, ...Y, ...no, sf: 'tile' });
  B.b(0, 0.618, 0, 0.92, 0.012, 1.86, '#ice', { p: b, ...Y, ...no, sf: 'glass' });
  const t = B.b(0.68, 0, 0, 0.05, 0.92, 0.05, G, { ...Y, ...no, hp: 80 });
  B.b(0.55, 0.9, 0, 0.3, 0.04, 0.04, G, { p: t, round: 'x', ...no });
  B.b(0.42, 0.8, 0, 0.035, 0.12, 0.035, G, { p: t, ...Y, ...no });
  for (const z of [-0.1, 0.1]) B.b(0.68, 0.7, z, 0.06, 0.035, 0.12, G, { p: t, round: 'z', ...no });
};
D.doublevanity = (B, w = 1.9, lamp) => {
  const b = B.b(0, 0.18, 0.28, w, 0.62, 0.52, 'panel_dark', { solid: true, hp: 120, grain: false });
  B.b(0, 0.8, 0.28, w + 0.04, 0.06, 0.58, BM, { p: b, solid: true, sf: 'tile' });
  const m = B.b(0, 1.12, 0.015, w - 0.1, 1.1, 0.02, '#ice', { sf: 'glass', em: -1, ...no, hp: 8 });
  B.b(0, 1.07, 0.02, w, 1.2, 0.02, G, { p: m, ...no, hp: 30 });
  B.parts[m].p[2] = 0.036;
  for (const x of [-1, 1]) {
    B.b(x * w * 0.25, 0.86, 0.28, 0.42, 0.13, 0.36, WM, { p: b, ...Y, taper: 1.2, ...no, sf: 'tile' });
    B.b(x * w * 0.25, 0.988, 0.28, 0.42, 0.01, 0.36, '#ice', { p: b, ...Y, ...no, sf: 'tile' });
    B.b(x * w * 0.25, 0.86, 0.07, 0.03, 0.3, 0.03, G, { p: b, ...Y, ...no });
    B.b(x * w * 0.25, 1.15, 0.13, 0.026, 0.026, 0.16, G, { p: b, round: 'z', ...no });
    B.b(x * (w / 2 + 0.1), 1.35, 0.06, 0.09, 0.5, 0.09, '#glowwarm', { p: m, ...Y, em: 3.2, ...no, sf: 'glass', lamp: x > 0 ? lamp : undefined });
  }
  for (const x of [-0.12, 0.02, 0.13]) B.b(x, 0.86, 0.2, 0.05, 0.1 + Math.abs(x), 0.05, ['#rose', G, '#ice'][Math.round((x + 0.12) * 8)] || G, { p: b, ...Y, ...no, sf: 'glass' });
};
D.shower = (B, w = 1.2, d = 1.1) => {
  B.solid = false;
  const f = B.b(0, 0, d / 2, w, 0.05, d, BM, { hp: 200, sf: 'tile' });
  const g = B.b(0, 0.05, d, w, 2.0, 0.015, 'glass', { p: f, hp: 10, solid: true, a: '#ice', sf: 'glass' });
  B.b(0, 2.05, d, w, 0.03, 0.03, G, { p: g });
  B.b(-w / 2 + 0.02, 0.05, d, 0.03, 2.0, 0.03, G, { p: f });
  B.b(0, 0.9, 0.05, 0.035, 1.35, 0.035, G, { p: f, ...Y });
  B.b(0, 2.22, 0.2, 0.03, 0.03, 0.3, G, { p: f, round: 'z' });
  B.b(0, 2.17, 0.36, 0.3, 0.03, 0.3, G, { p: f, ...Y });
};
/** open wardrobe: suits, shirts, a shelf of shoes, light from above */
D.closet = (B, w = 2.4, seed = 1, h = 2.5) => {
  const r = rng(seed * 13),
    d = 0.58,
    n = Math.max(1, Math.round(w / 1.2)),
    s = w / n,
    U = [];
  B.solid = false;
  for (let i = 0; i <= n; i++) U.push(B.b(-w / 2 + s * i + (i ? (i === n ? -0.02 : 0) : 0.02), 0, d / 2, 0.04, h, d, 'panel_dark', { hp: 90, solid: true, grain: false }));
  B.b(0, 0, 0.012, w, h, 0.02, 'panel_dark', { needs: U, min: 1, grain: false });
  B.b(0, h - 0.04, d / 2, w, 0.05, d, WD, { needs: U, min: 1 });
  B.b(0, h - 0.055, d / 2, w - 0.1, 0.012, 0.05, '#glowwarm', { needs: U, min: 1, em: 3 });
  const C = ['#ink', '#black', '#navy', '#snow', '#bone', '#crimson', '#slate', '#umber'];
  for (let i = 0; i < n; i++) {
    const x0 = -w / 2 + s * (i + 0.5),
      o = { needs: [U[i], U[i + 1]], min: 1 };
    B.b(x0, 1.98, d / 2, s - 0.05, 0.03, 0.03, G, { ...o, round: 'x' });
    const c = Math.floor((s - 0.16) / 0.085);
    for (let k = 0; k < c; k++) B.b(x0 - s / 2 + 0.1 + k * 0.085, 1.0 + r() * 0.1, d / 2, 0.055, 0.96, 0.44, C[(r() * C.length) | 0], { ...o, ...FB, rot: [0, (r() - 0.5) * 0.14, 0], hp: 14, fine: k & 1 });
    for (const y of [0.1, 0.42, 0.74]) {
      const q = B.b(x0, y, d / 2, s - 0.05, 0.025, d - 0.04, WD, o);
      B.b(x0, y + 0.002, d - 0.03, s - 0.06, 0.02, 0.008, G, { p: q, fine: 1 });
      const m = Math.floor((s - 0.1) / 0.24);
      for (let k = 0; k < m; k++) for (const e of [-0.05, 0.05]) B.b(x0 - s / 2 + 0.16 + k * 0.24 + e, y + 0.025, d / 2 + 0.08, 0.08, 0.085, 0.26, ['#black', '#umber', '#rust', '#snow', '#crimson'][(k + seed + i) % 5], { p: q, sf: 'fabric', hp: 8, fine: k & 1 });
    }
  }
};
/** glass-topped island for watches and chains */
D.watchcase = (B, w = 1.4) => {
  const b = B.b(0, 0.05, 0, w, 0.82, 0.7, 'panel_dark', { solid: true, hp: 120, grain: false });
  B.b(0, 0, 0, w - 0.08, 0.05, 0.62, G, { p: b, ...no });
  B.b(0, 0.87, 0, w - 0.06, 0.02, 0.64, 'velvet_green', { p: b, ...FB, ...no });
  for (let i = 0; i < 7; i++) for (const z of [-0.18, 0.0, 0.18]) B.b(-w / 2 + 0.18 + (i * (w - 0.36)) / 6, 0.89, z, 0.06, 0.018, 0.1, z ? G : M, { p: b, ...no, round: z ? 'y' : undefined, fine: i & 1 });
  B.b(0, 0.93, 0, w, 0.015, 0.7, 'glass', { p: b, ...no, a: '#ice', sf: 'glass' });
  for (const z of [-1, 1]) B.b(0, 0.87, z * 0.345, w, 0.075, 0.015, G, { p: b, ...no });
};
D.dressmirror = (B, lamp) => {
  const b = B.b(0, 0.12, 0.24, 1.3, 0.62, 0.44, WW, { solid: true, hp: 70, grain: false });
  four((x, z) => B.b(x * 0.58, 0, 0.24 + z * 0.17, 0.04, 0.12, 0.04, G, { p: b, ...Y, ...no }));
  B.b(0, 0.74, 0.24, 1.34, 0.03, 0.48, WM, { p: b, ...no, sf: 'tile' });
  const m = B.b(0, 0.86, 0.05, 0.95, 0.95, 0.03, G, { p: b, round: 'z', ...no });
  B.b(0, 0.9, 0.07, 0.87, 0.87, 0.02, '#ice', { p: m, round: 'z', em: -1, ...no, sf: 'glass' });
  ring(10, (a, i) => B.b(Math.cos(a) * 0.45, 1.31 + Math.sin(a) * 0.45, 0.075, 0.05, 0.05, 0.05, '#glowwarm', { p: m, round: 'z', em: 5, ...no, sf: 'glass', lamp: i ? undefined : lamp }));
  for (let i = 0; i < 6; i++) B.b(-0.5 + i * 0.19, 0.77, 0.32, 0.045, 0.06 + (i % 3) * 0.04, 0.045, ['#rose', G, '#pink', '#violet', '#ice', '#crimson'][i], { p: b, ...Y, ...no, sf: 'glass' });
};
// ───────────────────────── money and goods
const bundle = (B, p, x, y, z, h, r = 0, o = {}) => B.b(x, y, z, 0.19, h, 0.085, 'swatch', { p, a: 'cash_side', t: 'cash', sf: 'paper', rot: [0, r, 0], ...no, hp: 10, ...o });
const brick = (B, p, x, y, z, r = 0, k = 0, o = {}) => B.b(x, y, z, 0.26, 0.075, 0.165, 'swatch', { p, a: 'brick_side', t: k ? 'brick_blue' : 'brick_top', sf: 'plastic', rot: [0, r, 0], ...no, hp: 12, ...o });
/** table of the money room: walls of bundles, a counting machine */
D.moneytable = (B, w = 1.8, seed = 1) => {
  const r = rng(seed * 7),
    L = [-1, 1].map(x => B.b(x * (w / 2 - 0.12), 0, 0, 0.06, 0.72, 0.62, MD, { hp: 90, ...no })),
    t = B.b(0, 0.72, 0, w, 0.04, 0.8, WD, { needs: L, min: 1, solid: true });
  const n = Math.floor((w - 0.7) / 0.2);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < 4; j++) {
      const h = 0.09 * (1 + ((r() * (j < 2 ? 5 : 2)) | 0));
      if (r() < 0.9) bundle(B, t, -w / 2 + 0.16 + i * 0.2, 0.76, -0.3 + j * 0.095, h, (r() - 0.5) * 0.05, { fine: j > 2 });
    }
  const m = B.b(w / 2 - 0.3, 0.76, -0.08, 0.3, 0.2, 0.26, '#slate', { p: t, ...no });
  B.b(w / 2 - 0.3, 0.9, 0.0, 0.24, 0.1, 0.16, MD, { p: m, ...no, rot: [-0.4, 0, 0] });
  B.b(w / 2 - 0.3, 0.8, 0.055, 0.16, 0.09, 0.01, '#black', { p: m, f: 'scaleface', em: 0.7, ...no, flat: 1 });
  bundle(B, m, w / 2 - 0.3, 0.93, -0.02, 0.03, 0.02);
  bundle(B, t, w / 2 - 0.3, 0.76, 0.22, 0.05, 0.3);
};
/** a pallet of money under film */
D.moneypallet = (B, layers = 5) => {
  const p = B.b(0, 0, 0, 1.1, 0.13, 0.9, 'wood_light', { solid: true, hp: 60 });
  let q = p;
  for (let l = 0; l < layers; l++) {
    q = B.b(0, 0.13 + l * 0.14, 0, 0.98, 0.136, 0.78, 'swatch', { p: q, solid: true, hp: 60, sf: 'paper', a: 'cash_side', flat: 1 });
    if (l === layers - 1) for (let i = 0; i < 5; i++) for (let j = 0; j < 8; j++) bundle(B, q, -0.39 + i * 0.195, 0.27 + l * 0.14, -0.34 + j * 0.097, 0.03 + ((i * 7 + j * 3) % 3) * 0.02, 0, { fine: (i + j) % 2 });
  }
};
/** shelves of the vault. what: 'gold' bars, 'cash', 'goods' */
D.vaultrack = (B, w = 1.8, what = 'gold', seed = 1) => {
  const r = rng(seed * 11),
    S = four((x, z) => B.b(x * (w / 2 - 0.03), 0, 0.24 + z * 0.19, 0.045, 2.05, 0.045, MD, { hp: 90, solid: z < 0 }));
  for (let i = 0; i < 4; i++) {
    const y = 0.14 + i * 0.52,
      s = B.b(0, y, 0.24, w, 0.03, 0.44, MD, { needs: S, min: 2, solid: true, hp: 70 });
    if (what === 'gold') {
      const n = Math.floor((w - 0.2) / 0.3);
      for (let k = 0; k < n; k++)
        for (let j = 0; j < 1 + ((r() * 4) | 0); j++)
          for (const z of [0.13, 0.24, 0.35]) if (r() < 0.93) B.b(-w / 2 + 0.24 + k * 0.3 + (j & 1) * 0.02, y + 0.03 + j * 0.048, z, 0.25, 0.045, 0.085, G, { p: s, ...no, hp: 200, fine: z < 0.3 && j > 1 });
    } else {
      const c = what === 'cash',
        n = Math.floor((w - 0.14) / (c ? 0.2 : 0.28));
      for (let k = 0; k < n; k++)
        for (let j = 0; j < (c ? 1 : 1 + ((r() * 4) | 0)); j++)
          for (const z of c ? [0.13, 0.23, 0.33] : [0.13, 0.32]) {
            const x = -w / 2 + 0.17 + k * (c ? 0.2 : 0.28);
            c ? bundle(B, s, x, y + 0.03, z, 0.09 + ((r() * 4) | 0) * 0.07, 0, { fine: z < 0.3 }) : brick(B, s, x, y + 0.03 + j * 0.076, z, (r() - 0.5) * 0.06, i & 1, { fine: z < 0.3 && j > 0 });
          }
    }
  }
};
/** steel table of the packing room: bricks, the scale, a press */
D.packtable = (B, w = 2.2, seed = 1, press = true) => {
  const r = rng(seed * 19),
    L = four((x, z) => B.b(x * (w / 2 - 0.06), 0, z * 0.32, 0.045, 0.84, 0.045, M, { hp: 90, ...no })),
    t = B.b(0, 0.84, 0, w, 0.035, 0.78, M, { needs: L, min: 2, solid: true, hp: 90 });
  B.b(0, 0.22, 0, w - 0.1, 0.025, 0.66, M, { needs: L, min: 2, ...no });
  for (let i = 0; i < Math.floor(w / 0.5); i++) B.b(-w / 2 + 0.35 + i * 0.5, 0.245, 0, 0.42, 0.24 + r() * 0.1, 0.46, 'cardboard', { p: L[0], ...no });
  const n = Math.floor((w - 1.0) / 0.28);
  for (let i = 0; i < n; i++) for (const z of [-0.26, -0.08]) for (let j = 0; j < 1 + ((r() * 4) | 0); j++) brick(B, t, -w / 2 + 0.2 + i * 0.28, 0.875 + j * 0.076, z, (r() - 0.5) * 0.08, seed & 1);
  const s = B.b(w / 2 - 0.62, 0.875, 0.05, 0.3, 0.06, 0.26, '#silver', { p: t, ...no, sf: 'electronics' });
  B.b(w / 2 - 0.62, 0.935, 0.02, 0.26, 0.012, 0.2, M, { p: s, ...no });
  B.b(w / 2 - 0.62, 0.878, 0.182, 0.16, 0.05, 0.01, '#black', { p: s, f: 'scaleface', em: 0.9, ...no, flat: 1 });
  brick(B, s, w / 2 - 0.62, 0.947, 0.02, 0.1);
  B.b(0.05, 0.875, 0.2, 0.36, 0.012, 0.26, '#snow', { p: t, ...no, sf: 'paper' });
  for (let i = 0; i < 3; i++) B.b(-0.05 + i * 0.09, 0.887, 0.2 + (i - 1) * 0.03, 0.1, 0.025 - i * 0.004, 0.09, '#snow', { p: t, ...no, ...Y, taper: 0.2, sf: 'drywall' });
  if (!press) return;
  const x = w / 2 - 0.22;
  for (const z of [-1, 1]) B.b(x, 0.875, z * 0.17, 0.06, 0.62, 0.06, '#navy', { p: t, ...no, ...MT });
  B.b(x, 1.44, 0, 0.16, 0.09, 0.46, '#navy', { p: t, ...no, ...MT });
  B.b(x, 0.875, 0, 0.26, 0.05, 0.44, '#navy', { p: t, ...no, ...MT });
  B.b(x, 1.08, 0, 0.09, 0.36, 0.09, M, { p: t, ...Y, ...no });
  B.b(x, 1.05, 0, 0.24, 0.05, 0.22, M, { p: t, ...no });
};
/** steel racks, blue drums, sacks */
D.drumsblue = (B, n = 3) => {
  [[0, 0], [0.62, 0.05], [0.3, 0.55], [0.92, 0.6]].slice(0, n).forEach(([x, z], i) => {
    const b = B.b(x, 0, z, 0.56, 0.86, 0.56, '#navy', { ...Y, solid: true, sf: 'plastic', hp: 80 });
    for (const y of [0.28, 0.56]) B.b(x, y, z, 0.585, 0.03, 0.585, '#navy', { p: b, ...Y, ...no });
    B.b(x, 0.86, z, 0.58, 0.035, 0.58, i ? '#black' : '#snow', { p: b, ...Y, ...no, sf: 'plastic' });
  });
};
/** a sports bag with its zip open; full of what: 'cash' | 'goods' */
D.duffel = (B, what = 'cash', c = '#black') => {
  B.solid = false;
  const b = B.b(0, 0, 0, 0.7, 0.24, 0.34, c, { ...FB, hp: 20, flat: 1 });
  for (const x of [-1, 1]) B.b(x * 0.35, 0.0, 0, 0.05, 0.25, 0.33, c, { p: b, ...FB, round: 'x' });
  for (const z of [-1, 1]) B.b(0, 0.2, z * 0.16, 0.7, 0.07, 0.05, c, { p: b, ...FB, round: 'x' });
  for (let i = 0; i < 6; i++) what === 'cash' ? bundle(B, b, -0.22 + (i % 3) * 0.2, 0.225 + (i > 2 ? 0.02 : 0), i > 2 ? 0.05 : -0.05, 0.05, i * 0.4) : brick(B, b, -0.2 + (i % 3) * 0.2, 0.2 + (i > 2 ? 0.02 : 0), i > 2 ? 0.05 : -0.05, i * 0.2);
};
/** rifles upright in a lit rack */
D.gunrack = (B, w = 1.6, gold = true) => {
  const b = B.b(0, 0, 0.17, w, 0.3, 0.34, 'panel_dark', { solid: true, hp: 100, grain: false });
  B.b(0, 0.3, 0.03, w, 1.5, 0.05, 'velvet_green', { p: b, ...FB, solid: true });
  B.b(0, 1.8, 0.14, w + 0.04, 0.06, 0.28, WD, { p: b, ...no });
  B.b(0, 1.785, 0.16, w - 0.1, 0.012, 0.03, '#glowwarm', { p: b, em: 3.4, ...no });
  B.b(0, 1.12, 0.09, w - 0.06, 0.035, 0.07, WD, { p: b, ...no });
  const n = Math.floor(w / 0.24);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + ((i + 0.5) * w) / n,
      g = gold && i === (n >> 1),
      a = g ? G : MD,
      c = g ? G : i % 2 ? WD : '#black';
    const s = B.b(x, 0.31, 0.13, 0.04, 0.26, 0.11, c, { p: b, ...no, grain: false });
    B.b(x, 0.55, 0.13, 0.042, 0.32, 0.075, a, { p: s, ...no, grain: false });
    B.b(x, 0.6, 0.2, 0.026, 0.09, 0.14, g ? G : '#black', { p: s, ...no, rot: [0.35, 0, 0] });
    B.b(x, 0.86, 0.13, 0.046, 0.26, 0.05, c, { p: s, ...no, grain: false });
    B.b(x, 1.12, 0.13, 0.018, 0.32, 0.018, a, { p: s, ...Y, ...no });
  }
};
/** a wall of watching eyes and the desk before it */
D.watchdesk = (B, w = 2.6, lamp) => {
  const b = B.b(0, 0, 0.42, w, 0.72, 0.1, 'panel_dark', { solid: true, hp: 90, grain: false }),
    t = B.b(0, 0.72, 0.5, w, 0.045, 0.86, BM, { p: b, solid: true, sf: 'tile' });
  for (const x of [-1, 1]) B.b(x * (w / 2 - 0.03), 0, 0.5, 0.05, 0.72, 0.78, 'panel_dark', { p: b, solid: true, grain: false });
  const m = B.b(0, 1.12, 0.05, 2.1, 1.44, 0.06, '#black', { sf: 'plastic', hp: 60, ...no });
  B.b(0, 1.14, 0.085, 2.04, 1.4, 0.01, '#black', { p: m, f: 'cctv', em: 1.9, sf: 'electronics', lamp, ...no, flat: 1 });
  for (const x of [-0.45, 0.45]) {
    const s = B.b(x, 0.765, 0.32, 0.2, 0.02, 0.16, '#black', { p: t, ...no });
    B.b(x, 0.78, 0.3, 0.04, 0.12, 0.03, '#black', { p: s, ...no });
    B.b(x, 0.87, 0.31, 0.62, 0.36, 0.03, '#black', { p: s, f: 'monitor', em: 1.2, sf: 'electronics', ...no, flat: 1 });
    B.b(x, 0.765, 0.62, 0.44, 0.02, 0.15, '#black', { p: t, t: 'keyboard', ...no, flat: 1 });
  }
  B.b(1.05, 0.765, 0.6, 0.09, 0.1, 0.09, '#snow', { p: t, ...Y, ...no });
  B.b(-1.0, 0.765, 0.6, 0.07, 0.18, 0.05, '#black', { p: t, ...no });
};
/** round door of the vault, standing open; its frame is the wall */
D.vaultleaf = (B, w = 1.2) => {
  const o = { hp: 1e9, sf: 'metal' },
    b = B.b(w / 2, 0.05, 0, w, 2.12, 0.2, 'steel_wall', { ...o, solid: true });
  B.b(w / 2, 0.42, 0.11, w * 0.94, w * 0.94, 0.05, 'steel_wall', { p: b, ...o, ...no, f: 'vaultdoor', flat: 1 });
  B.b(w / 2, 0.86, 0.15, 0.24, 0.24, 0.06, G, { p: b, ...o, ...no, round: 'z' });
  for (let i = 0; i < 4; i++) B.b(w + 0.03, 0.35 + i * 0.5, 0, 0.08, 0.09, 0.09, M, { p: b, ...o, ...no, round: 'x' });
};
// ───────────────────────── cellar
D.winewall = (B, w = 2.4, h = 2.2, lamp) => {
  const n = Math.round(w / 1.2),
    s = w / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + s * (i + 0.5),
      b = B.b(x, 0, 0.17, s - 0.01, h, 0.34, WD, { solid: true, hp: 120, grain: false });
    for (let k = 0; k < 3; k++) B.b(x, 0.08 + k * ((h - 0.14) / 3), 0.342, s - 0.07, (h - 0.2) / 3, 0.012, WD, { p: b, f: 'wine_ends', sf: 'glass', ...no, hp: 20, flat: 1 });
  }
  B.b(0, h, 0.18, w + 0.06, 0.07, 0.4, WD, { p: 0, ...no });
  B.b(0, h - 0.01, 0.37, w - 0.1, 0.012, 0.02, '#glowwarm', { p: 0, em: 2.4, lamp, ...no });
};
D.cask = (B, n = 2) => {
  for (let i = 0; i < n; i++) {
    const z = 0.52,
      x = (i - (n - 1) / 2) * 0.98,
      b = B.b(x, 0.2, z, 0.82, 0.82, 0.98, WD, { round: 'z', solid: true, hp: 140 });
    B.b(x, 0.165, z, 0.89, 0.89, 0.5, WD, { p: b, round: 'z', ...no });
    for (const k of [-0.42, -0.26, 0.26, 0.42]) B.b(x, 0.18 - (Math.abs(k) < 0.3 ? 0.02 : 0), z + k, 0.86 + (Math.abs(k) < 0.3 ? 0.04 : 0), 0.86 + (Math.abs(k) < 0.3 ? 0.04 : 0), 0.05, MD, { p: b, round: 'z', ...no });
    B.b(x, 0.5, 1.02, 0.24, 0.24, 0.02, BM, { p: b, f: 'crest', ...no, flat: 1 });
    B.b(x, 0.3, 1.05, 0.04, 0.04, 0.09, G, { p: b, round: 'z', ...no });
    for (const q of [-0.34, 0.34]) B.b(x + q, 0, z, 0.14, 0.3, 0.9, WD, { solid: true, hp: 90 });
  }
};
D.barreltable = B => {
  const b = B.b(0, 0, 0, 0.6, 0.45, 0.6, WD, { ...Y, taper: 1.13, solid: true }),
    c = B.b(0, 0.45, 0, 0.68, 0.45, 0.68, WD, { p: b, ...Y, taper: 0.88, solid: true });
  for (const [y, w] of [[0.06, 0.62], [0.3, 0.665], [0.58, 0.675], [0.82, 0.62]]) B.b(0, y, 0, w + 0.015, 0.045, w + 0.015, MD, { p: b, ...Y, ...no });
  const t = B.b(0, 0.9, 0, 0.86, 0.04, 0.86, WD, { p: c, ...Y, solid: true });
  B.b(-0.12, 0.94, 0.05, 0.08, 0.2, 0.08, '#forest', { p: t, ...Y, ...no, sf: 'glass' });
  B.b(-0.12, 1.14, 0.05, 0.05, 0.1, 0.05, '#forest', { p: t, ...Y, taper: 0.6, ...no, sf: 'glass' });
  B.b(-0.12, 0.98, 0.062, 0.06, 0.1, 0.062, '#bone', { p: t, f: 'wine_label', ...no, sf: 'paper', flat: 1 });
  for (const [x, z] of [[0.12, 0.12], [0.16, -0.12], [-0.1, -0.2]]) {
    B.b(x, 0.94, z, 0.07, 0.01, 0.07, 'glass', { p: t, ...Y, ...no });
    B.b(x, 0.95, z, 0.012, 0.09, 0.012, 'glass', { p: t, ...Y, ...no });
    B.b(x, 1.04, z, 0.06, 0.09, 0.06, 'glass', { p: t, ...Y, taper: 1.3, ...no, sf: 'glass' });
  }
};
/** filters and pumps of the pool */
D.poolfilter = (B, n = 2) => {
  for (let i = 0; i < n; i++) {
    const x = i * 1.0,
      b = B.b(x, 0.12, 0, 0.72, 1.15, 0.72, '#sea', { ...Y, solid: true, sf: 'plastic', hp: 160 });
    B.b(x, 0, 0, 0.6, 0.12, 0.6, '#black', { p: b, ...Y, ...no });
    B.b(x, 1.27, 0, 0.72, 0.16, 0.72, '#sea', { p: b, ...Y, taper: 0.5, ...no, sf: 'plastic' });
    B.b(x, 1.42, 0, 0.18, 0.12, 0.18, '#black', { p: b, ...Y, ...no });
    B.b(x, 1.5, 0.08, 0.12, 0.12, 0.03, '#snow', { p: b, f: 'thermostat', round: 'z', ...no });
    B.b(x + 0.0, 0.35, 0.44, 0.09, 0.09, 0.3, '#snow', { p: b, round: 'z', ...no, sf: 'plastic' });
    B.b(x, 0.12, 0.62, 0.24, 0.24, 0.46, '#black', { round: 'z', solid: true, sf: 'metal', hp: 90 });
    B.b(x, 0.35, 0.58, 0.09, 1.7, 0.09, '#snow', { p: b, ...Y, ...no, sf: 'plastic' });
  }
  B.b((n - 1) / 2, 2.05, 0.58, n * 1.0 + 0.6, 0.09, 0.09, '#snow', { p: 0, round: 'x', ...no, sf: 'plastic' });
};
// ───────────────────────── outdoors
/** big sun bed with a cushion and a roll for the head */
D.sunbed = (B, c = '#cream') => {
  const f = B.b(0, 0.16, 0.95, 0.78, 0.1, 1.95, 'wood_dark', { solid: true, hp: 70, grain: false });
  four((x, z) => B.b(x * 0.33, 0, 0.95 + z * 0.82, 0.07, 0.17, 0.07, G, { p: f, ...no }));
  B.b(0, 0.26, 1.22, 0.74, 0.13, 1.36, c, { p: f, ...FB, ...no });
  B.b(0, 0.36, 0.3, 0.74, 0.13, 0.74, c, { p: f, ...FB, rot: [0.62, 0, 0], ...no });
  B.b(0, 0.62, 0.14, 0.5, 0.14, 0.14, 'velvet_gold', { p: f, ...FB, round: 'x', ...no });
  B.b(0.1, 0.392, 1.6, 0.42, 0.04, 0.3, '#snow', { p: f, ...FB, rot: [0, 0.3, 0], ...no });
};
/** four posts with white cloth and a wide bed under them */
D.cabanabed = B => {
  const P = four((x, z) => B.b(x * 1.15, 0, z * 1.15, 0.12, 2.35, 0.12, WW, { hp: 120, solid: true, grain: false }));
  for (const z of [-1, 1]) B.b(0, 2.35, z * 1.15, 2.5, 0.12, 0.12, WW, { needs: [P[z < 0 ? 0 : 2], P[z < 0 ? 1 : 3]], min: 1, ...no });
  for (const x of [-1, 1]) B.b(x * 1.15, 2.35, 0, 0.12, 0.12, 2.4, WW, { needs: [P[x < 0 ? 0 : 1], P[x < 0 ? 2 : 3]], min: 1, ...no });
  B.b(0, 2.44, 0, 2.44, 0.03, 2.44, '#cream', { needs: P, min: 2, ...FB, ...no });
  four((x, z) => {
    for (let i = 0; i < 3; i++) B.b(x * (1.13 - i * 0.1), 0.05, z * 1.02, 0.12, 2.28, 0.12, '#cream', { p: P[(z > 0 ? 2 : 0) + (x > 0 ? 1 : 0)], ...Y, ...FB, ...no, hp: 20 });
  });
  const b = B.b(0, 0.1, 0, 1.9, 0.26, 1.9, 'wood_dark', { solid: true, hp: 120, grain: false });
  B.b(0, 0.36, 0, 1.84, 0.18, 1.84, '#cream', { p: b, ...FB, ...no });
  for (const [x, c] of [[-0.55, 'velvet_gold'], [0, 'velvet_green'], [0.55, 'velvet_gold']]) B.b(x, 0.56, -0.68, 0.5, 0.42, 0.15, c, { p: b, ...FB, rot: [-0.35, 0, 0], ...no });
};
/** a low ring of stone with fire in it and a bench of cushions round it */
D.firepit = (B, lamp) => {
  const b = B.b(0, 0, 0, 1.3, 0.38, 1.3, 'travertine', { ...Y, solid: true, hp: 400, sf: 'concrete' });
  B.b(0, 0.38, 0, 1.4, 0.06, 1.4, BM, { p: b, ...Y, ...no, sf: 'tile' });
  B.b(0, 0.43, 0, 1.0, 0.02, 1.0, '#shadow', { p: b, ...Y, ...no });
  const r = rng(8);
  for (let i = 0; i < 16; i++) B.b((r() - 0.5) * 0.7, 0.44, (r() - 0.5) * 0.7, 0.11, 0.08, 0.1, i % 3 ? '#ember' : '#umber', { p: b, ...no, em: i % 3 ? 1.6 : 0.2, rot: [r(), r() * 3, 0], sf: 'concrete' });
  // the flames themselves are alive: src/house/overlay.js
  B.b(0, 0.445, 0, 0.5, 0.05, 0.5, '#ember', { p: b, ...Y, taper: 0.4, em: 3.4, ...no, sf: 'glass', hp: 9999, lamp });
};
D.patiotable = B => {
  const c = B.b(0, 0.04, 0, 0.16, 0.66, 0.16, G, { ...Y, ...no, hp: 80 });
  B.b(0, 0, 0, 0.6, 0.04, 0.6, G, { p: c, ...Y, ...no });
  const t = B.b(0, 0.7, 0, 1.2, 0.045, 1.2, WM, { p: c, ...Y, solid: true, sf: 'tile' });
  tray(B, t, 0, 0.745, 0, BOT);
};
D.sunshade = (B, c = '#cream') => {
  const f = B.b(0, 0, 0, 0.6, 0.1, 0.6, 'travertine', { sf: 'concrete', hp: 160, solid: true }),
    s = B.b(0, 0.1, 0, 0.055, 2.5, 0.055, WD, { p: f, ...Y, ...no });
  const t = B.b(0, 2.2, 0, 2.9, 0.42, 2.9, c, { p: s, ...Y, ...FB, taper: 0.05, ...no, hp: 40 });
  B.b(0, 2.12, 0, 2.92, 0.09, 2.92, c, { p: t, ...Y, ...FB, ...no });
  B.b(0, 2.6, 0, 0.09, 0.1, 0.09, G, { p: s, ...Y, ...no });
};
// ───────────────────────── one of each
/** round table under the chandelier with an armful of lilies and roses */
D.centretable = B => {
  const c = B.b(0, 0.08, 0, 0.42, 0.62, 0.42, G, { ...Y, taper: 0.55, solid: true, hp: 160 });
  B.b(0, 0, 0, 0.9, 0.08, 0.9, BM, { p: c, ...Y, ...no, sf: 'tile' });
  const t = B.b(0, 0.7, 0, 1.4, 0.06, 1.4, BM, { p: c, ...Y, solid: true, sf: 'tile', hp: 140 });
  B.b(0, 0.685, 0, 1.43, 0.02, 1.43, G, { p: t, ...Y, ...no });
  const v = B.b(0, 0.76, 0, 0.24, 0.3, 0.24, G, { p: t, ...Y, taper: 1.7, ...no });
  B.b(0, 1.06, 0, 0.44, 0.04, 0.44, G, { p: v, ...Y, ...no });
  const r = rng(4);
  for (let i = 0; i < 46; i++) {
    const a = i * 2.4,
      q = 0.05 * Math.sqrt(i + 0.4),
      y = 1.56 - q * q * 3.6 + (r() - 0.5) * 0.05;
    bloom(B, v, Math.cos(a) * q, y, Math.sin(a) * q, 0.085 + r() * 0.03, ['#snow', '#pink', '#crimson', '#snow', '#rose'][i % 5], i % 5 === 2 ? '#umber' : '#lemon', [Math.sin(a) * q * 2.4, 0, -Math.cos(a) * q * 2.4], i > 30);
  }
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4 + 0.6;
    B.b(Math.cos(a) * 0.3, 1.12 + r() * 0.28, Math.sin(a) * 0.3, 0.46, 0.34, 0.006, 'leaves', { p: v, ...no, hp: 5, rot: [0.3 - r() * 0.6, -a, 0.2], fine: i > 9 });
  }
  for (const [x, z] of [[0.45, 0.2], [-0.4, 0.3]]) B.b(x, 0.76, z, 0.24, 0.03, 0.17, x > 0 ? '#ink' : '#bone', { p: t, sf: 'paper', ...no, rot: [0, x * 2, 0] });
};
/** the hearth of the great room: marble, gilt, a real fire */
D.hearth = (B, lamp) => {
  const T = { sf: 'tile' },
    h = B.b(0, 0, 0.36, 2.3, 0.07, 0.72, BM, { hp: 400, ...T });
  for (const x of [-1, 1]) {
    B.b(x * 0.82, 0.07, 0.15, 0.4, 1.08, 0.3, WM, { p: h, hp: 260, ...T, solid: true });
    B.b(x * 0.82, 0.14, 0.31, 0.2, 0.92, 0.03, WM, { p: h, ...no, ...T });
    B.b(x * 0.82, 1.0, 0.33, 0.13, 0.13, 0.03, G, { p: h, ...no, round: 'z' });
  }
  const l = B.b(0, 0.85, 0.15, 1.26, 0.3, 0.3, WM, { needs: [1, 4], min: 1, hp: 220, ...T, solid: true });
  B.b(0, 0.93, 0.305, 0.5, 0.12, 0.02, G, { p: l, ...no });
  B.b(0, 0.07, 0.03, 1.26, 0.8, 0.05, 'scorch', { p: h, hp: 300 });
  const m = B.b(0, 1.15, 0.2, 2.2, 0.08, 0.44, WM, { p: l, ...T, solid: true });
  B.b(0, 1.135, 0.2, 2.1, 0.02, 0.4, G, { p: m, ...no });
  for (const [x, z, r, y] of [[-0.16, 0.2, 0.2, 0.12], [0.18, 0.22, -0.3, 0.12], [0, 0.17, 0.05, 0.22]]) B.b(x, y, z, 0.6, 0.11, 0.11, 'bark', { p: h, rot: [0, r, 0], ...no, round: 'x' });
  B.b(0, 0.13, 0.2, 0.86, 0.5, 0.02, '#ember', { p: h, f: 'fire', bk: 'fire', em: 3.4, lamp, sf: 'wood', hp: 9999, ...no });
  B.b(0.1, 0.13, 0.14, 0.7, 0.36, 0.02, '#ember', { p: h, f: 'fire', bk: 'fire', em: 2.4, sf: 'wood', hp: 9999, ...no });
  for (const x of [-0.52, 0.52]) B.b(x, 0.07, 0.3, 0.04, 0.34, 0.04, G, { p: h, ...Y, ...no });
  for (const x of [-0.85, 0.85]) {
    B.b(x, 1.23, 0.22, 0.09, 0.03, 0.09, G, { p: m, ...Y, ...no });
    B.b(x, 1.26, 0.22, 0.024, 0.26, 0.024, G, { p: m, ...Y, ...no });
    B.b(x, 1.5, 0.22, 0.03, 0.12, 0.03, '#snow', { p: m, ...Y, ...no });
  }
};
/** steel lockers and a bench for the cars */
D.closetsteel = (B, w = 2.4) => {
  const n = Math.round(w / 0.6);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (w / n) * (i + 0.5),
      b = B.b(x, 0.08, 0.24, w / n - 0.006, 2.0, 0.46, '#ink', { solid: true, sf: 'metal', hp: 110, flat: 1 });
    B.b(x + (i % 2 ? -1 : 1) * 0.22, 0.95, 0.48, 0.02, 0.34, 0.02, M, { p: b, ...no });
    B.b(x, 0, 0.22, w / n - 0.04, 0.08, 0.4, '#shadow', { p: b, ...no });
  }
};
D.workrun = (B, w = 3.2) => {
  const b = B.b(0, 0.06, 0.3, w, 0.8, 0.56, '#ink', { solid: true, sf: 'metal', hp: 140, flat: 1 });
  B.b(0, 0.86, 0.31, w + 0.02, 0.05, 0.62, M, { p: b, solid: true });
  const n = Math.round(w / 0.8);
  for (let i = 0; i < n; i++) for (const y of [0.2, 0.46, 0.7]) B.b(-w / 2 + (w / n) * (i + 0.5), y, 0.59, w / n - 0.14, 0.022, 0.022, M, { p: b, ...no });
  B.b(0, 1.15, 0.012, w, 0.95, 0.02, '#ink', { sf: 'metal', ...no, hp: 60, flat: 1 });
  B.b(0, 1.35, 0.03, 1.5, 0.75, 0.02, '#ink', { f: 'pegboard', sf: 'metal', ...no, hp: 40, flat: 1 });
  B.b(0, 2.1, 0.09, w, 0.03, 0.12, M, { ...no });
  B.b(0, 2.085, 0.1, w - 0.1, 0.014, 0.05, '#ice', { em: 3, ...no, sf: 'glass' });
};
/** a low cabinet with bottles and glasses */
D.backshelf = (B, w = 1.5) => {
  const b = B.b(0, 0.08, 0.22, w, 0.78, 0.42, 'panel_dark', { solid: true, hp: 90, grain: false });
  B.b(0, 0, 0.2, w - 0.06, 0.08, 0.34, G, { p: b, ...no });
  B.b(0, 0.86, 0.22, w + 0.03, 0.035, 0.46, BM, { p: b, ...no, sf: 'tile' });
  tray(B, b, -w * 0.18, 0.895, 0.24, BOT);
  B.b(w * 0.28, 0.895, 0.22, 0.24, 0.2, 0.24, G, { p: b, ...Y, taper: 1.15, ...no });
  for (const x of [-0.2, 0.2]) B.b(x, 0.45, 0.445, 0.02, 0.2, 0.02, G, { p: b, ...Y, ...no });
};
D.tubelight = (B, lamp, w = 1.25) => {
  B.solid = false;
  const p = B.b(0, -0.05, 0, w, 0.05, 0.11, '#snow', { sf: 'metal' });
  B.b(0, -0.092, 0, w - 0.07, 0.036, 0.036, '#ice', { p, sf: 'glass', em: 6, lamp, round: 'x' });
};
/** three bowls, one above the other. The water that falls between them is drawn by the yard */
D.fountain = B => {
  const o = { hp: 1e9, sf: 'concrete' },
    T = 'travertine',
    b = B.b(0, 0, 0, 5.4, 0.12, 5.4, T, { ...o, ...Y, solid: false });
  ring(20, a => B.b(Math.cos(a) * 2.44, 0.1, Math.sin(a) * 2.44, 0.28, 0.42, 0.8, T, { p: b, ...o, rot: [0, -a, 0], solid: true }));
  ring(20, a => B.b(Math.cos(a) * 2.44, 0.52, Math.sin(a) * 2.44, 0.4, 0.07, 0.83, T, { p: b, ...o, rot: [0, -a, 0], solid: false }));
  B.b(0, 0.1, 0, 0.9, 0.5, 0.9, T, { p: b, ...o, ...Y, taper: 0.8, solid: true });
  B.b(0, 0.6, 0, 0.36, 0.55, 0.36, T, { p: b, ...o, ...Y, taper: 0.9, solid: true });
  B.b(0, 1.1, 0, 0.7, 0.26, 0.7, T, { p: b, ...o, ...Y, taper: 3.0, solid: true });
  B.b(0, 1.36, 0, 2.16, 0.07, 2.16, T, { p: b, ...o, ...Y, solid: false });
  B.b(0, 1.36, 0, 0.26, 0.6, 0.26, T, { p: b, ...o, ...Y, taper: 0.8, solid: true });
  B.b(0, 1.94, 0, 0.36, 0.18, 0.36, T, { p: b, ...o, ...Y, taper: 3.0, solid: false });
  B.b(0, 2.12, 0, 1.1, 0.05, 1.1, T, { p: b, ...o, ...Y, solid: false });
  B.b(0, 2.12, 0, 0.16, 0.36, 0.16, G, { p: b, ...o, ...Y, taper: 0.5, solid: false, sf: 'metal' });
  B.b(0, 2.46, 0, 0.2, 0.2, 0.2, G, { p: b, ...o, ...Y, taper: 0.5, solid: false, sf: 'metal' });
};
/** half of the great gate, 3.6 m wide, closed */
D.irongate = B => {
  const o = { hp: 1e9, sf: 'metal' },
    f = B.b(0, 0.12, 0, 3.6, 0.08, 0.07, MD, { ...o, solid: true });
  for (const y of [0.95, 2.35]) B.b(0, y, 0, 3.6, 0.07, 0.06, MD, { p: f, ...o, ...no });
  for (let i = 0; i <= 24; i++) {
    const x = -1.77 + i * 0.1475,
      h = 2.55 + 0.45 * Math.sin((i / 24) * PI * 0.5);
    B.b(x, 0.12, 0, 0.03, h - 0.12, 0.03, MD, { p: f, ...o, solid: i % 4 === 0, ...Y });
    B.b(x, h, 0, 0.05, 0.13, 0.05, G, { p: f, ...o, ...no, ...Y, taper: 0 });
  }
  B.b(0, 1.2, 0.02, 0.86, 0.86, 0.05, G, { p: f, ...o, ...no, round: 'z' });
  B.b(0, 1.25, 0.02, 0.76, 0.76, 0.075, BM, { p: f, ...o, ...no, f: 'crest', bk: 'crest', flat: 1 });
};
D.stonebench = (B, w = 1.8) => {
  const o = { sf: 'concrete', hp: 260 },
    L = [-1, 1].map(x => B.b(x * (w / 2 - 0.25), 0, 0, 0.22, 0.4, 0.42, 'travertine', { ...o, solid: true }));
  B.b(0, 0.4, 0, w, 0.09, 0.52, 'travertine', { ...o, needs: L, min: 2, solid: true });
};
/** one leaf of the front door, hinge at x = 0, open. side: which one */
D.portal = (B, side) => {
  const w = 1.2,
    b = B.b(w / 2, 0.02, side * 0.03, w, 2.46, 0.06, 'wood_dark', { f: 'door_iron', bk: 'door_iron', hp: 90, solid: true, grain: false, flat: 1 });
  for (const z of [-0.05, 0.05]) B.b(w - 0.12, 0.9, side * 0.03 + z * 1.4, 0.03, 0.62, 0.03, G, { p: b, ...Y, ...no });
};
// ───────────────────────── the front of the house, in stone
/** a band along a wall, len along x. top: the heavy one under the roof, with teeth */
D.band = (B, len, top = false) => {
  const o = { sf: 'concrete', hp: 120, solid: false },
    p = B.b(0, 0, 0.05, len, 0.16, 0.1, 'travertine', o);
  B.b(0, 0.16, 0.075, len, 0.05, 0.15, 'travertine', { ...o, p });
  if (!top) return;
  B.b(0, 0.21, 0.13, len, 0.1, 0.26, 'travertine', { ...o, p });
  B.b(0, 0.31, 0.16, len, 0.045, 0.32, 'travertine', { ...o, p });
  const n = Math.round(len / 0.34);
  for (let i = 0; i < n; i++) B.b(-len / 2 + ((i + 0.5) * len) / n, 0.08, 0.13, 0.14, 0.13, 0.16, 'travertine', { ...o, p, fine: i & 1, hp: 40 });
};
/** beam and gable over the columns, w wide; the sun of the house in the middle */
D.pediment = (B, w = 10.4) => {
  const o = { sf: 'concrete', hp: 200, solid: false },
    p = B.b(0, 0, 0.12, w, 0.5, 0.24, 'stucco', o),
    a = 0.24,
    h = Math.tan(a) * (w / 2);
  B.b(0, -0.02, 0.15, w + 0.06, 0.09, 0.3, 'travertine', { ...o, p });
  B.b(0, 0.18, 0.25, w * 0.4, 0.16, 0.02, G, { ...o, p, sf: 'metal' });
  B.b(0, 0.5, 0.18, w + 0.24, 0.12, 0.42, 'travertine', { ...o, p });
  const n = Math.round(w / 0.42);
  for (let i = 0; i < n; i++) B.b(-w / 2 + ((i + 0.5) * w) / n, 0.4, 0.3, 0.17, 0.1, 0.12, 'travertine', { ...o, p, fine: i & 1, hp: 40 });
  for (let i = 0; i < 9; i++) {
    const y = (h * i) / 9;
    B.b(0, 0.62 + y, 0.08, w - (2 * (y + h / 9)) / Math.tan(a), h / 9 + 0.002, 0.14, 'stucco', { ...o, p });
  }
  for (const x of [-1, 1]) {
    B.b((x * w) / 4, 0.6 + h / 2, 0.2, w / 2 / Math.cos(a) + 0.16, 0.16, 0.44, 'travertine', { ...o, p, rot: [0, 0, -x * a] });
    B.b(x * (w / 2 + 0.02), 0.72, 0.2, 0.34, 0.3, 0.34, 'travertine', { ...o, p, ...Y, taper: 0.5 });
  }
  B.b(0, 0.72, 0.16, 1.0, 1.0, 0.05, G, { ...o, p, sf: 'metal', round: 'z' });
  B.b(0, 0.77, 0.19, 0.9, 0.9, 0.05, BM, { ...o, p, f: 'crest', flat: 1, sf: 'metal', round: 'z' });
  B.b(0, 0.66 + h, 0.2, 0.3, 0.44, 0.3, G, { ...o, p, ...Y, taper: 0.1, sf: 'metal' });
};
D.finial = B => {
  const o = { sf: 'concrete', hp: 90, solid: false },
    p = B.b(0, 0, 0, 0.42, 0.14, 0.42, 'travertine', o);
  B.b(0, 0.14, 0, 0.16, 0.12, 0.16, 'travertine', { ...o, p, ...Y });
  B.b(0, 0.24, 0, 0.34, 0.2, 0.34, 'travertine', { ...o, p, ...Y, taper: 1.15 });
  B.b(0, 0.44, 0, 0.39, 0.22, 0.39, 'travertine', { ...o, p, ...Y, taper: 0.35 });
};
