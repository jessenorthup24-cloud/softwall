// What stands in the Calloway Works, part by part, so that it comes apart where it is hit. How a design is written: src/house/props.js (Build).
// Local space: +Z is the front, things that hang on a wall have their back at z = 0, things that hang from a ceiling have it at y = 0.
import { D } from '../../house/props.js';
import { rng } from '../../core/ctx.js';
const ST = 'steel',
  YE = 'yellow',
  RU = 'rust',
  GA = 'galv',
  M = 'metal',
  MD = 'metal_dark',
  WD = 'wood_dark',
  WL = 'wood_light',
  PL = 'planks',
  R = 'y',
  no = { solid: false };
const mt = { sf: 'metal' };
// ───────────────────────── lamps. The bulb carries the id of the lamp, so it goes out when it is hit
/** enamel shade on a tube. w: width, drop: how far below the ceiling its rim hangs */
D.bell = (B, lamp, w = 0.42, drop = 0.75, tone = '#glowwarm', c = 'steel') => {
  B.solid = false;
  const t = B.b(0, -drop + 0.16, 0, 0.026, drop - 0.16, 0.026, MD, { round: R });
  B.b(0, -0.035, 0, 0.11, 0.035, 0.11, MD, { p: t, round: R });
  B.b(0, -drop + 0.15, 0, 0.1, 0.13, 0.1, c, { p: t, round: R });
  B.b(0, -drop + 0.02, 0, w, 0.14, w, c, { p: t, round: R, taper: 0.24, hp: 40 });
  B.b(0, -drop, 0, w + 0.012, 0.022, w + 0.012, c, { p: t, round: R });
  B.b(0, -drop - 0.002, 0, w * 0.9, 0.012, w * 0.9, tone, { p: t, round: R, em: 1.3, sf: 'glass' }); // the white inside of the shade
  B.b(0, -drop - 0.05, 0, 0.085, 0.075, 0.085, tone, { p: t, round: R, em: 7, sf: 'glass', lamp });
};
/** a tube under a white batten */
D.tube = (B, lamp, w = 1.25, drop = 0) => {
  B.solid = false;
  const p = B.b(0, -0.05 - drop, 0, w, 0.05, 0.11, '#snow', { sf: 'metal' });
  if (drop) for (const x of [-1, 1]) B.b(x * w * 0.36, -drop, 0, 0.012, drop, 0.012, MD, { p });
  for (const x of [-1, 1]) B.b(x * (w / 2 - 0.02), -0.095 - drop, 0, 0.03, 0.05, 0.05, '#snow', { p, sf: 'metal' });
  B.b(0, -0.092 - drop, 0, w - 0.07, 0.036, 0.036, '#ice', { p, sf: 'glass', em: 6, lamp, round: 'x' });
};
/** round glass behind bars, on a wall */
D.bulkhead = (B, lamp, tone = '#glowwarm') => {
  B.solid = false;
  const p = B.b(0, 0, 0.03, 0.24, 0.24, 0.06, ST, { round: 'z' });
  B.b(0, 0.03, 0.09, 0.17, 0.18, 0.07, tone, { p, sf: 'glass', em: 3.4, lamp, round: 'z' });
  B.b(0, 0.105, 0.115, 0.24, 0.018, 0.05, MD, { p });
  B.b(0, 0.0, 0.115, 0.018, 0.24, 0.05, MD, { p });
};
/** swan neck over a door or a gate */
D.swan = (B, lamp, reach = 0.7, tone = '#glowwarm') => {
  B.solid = false;
  const p = B.b(0, 0, 0.02, 0.14, 0.2, 0.04, ST),
    a = B.b(0, 0.12, reach / 2, 0.035, 0.035, reach, ST, { p, round: 'z' });
  B.b(0, 0.0, 0.16, 0.025, 0.025, 0.36, ST, { p, round: 'z', rot: [-0.6, 0, 0] });
  B.b(0, -0.02, reach, 0.035, 0.16, 0.035, ST, { p: a, round: R });
  B.b(0, -0.16, reach, 0.44, 0.15, 0.44, 'steel', { p: a, round: R, taper: 0.24 });
  B.b(0, -0.172, reach, 0.4, 0.012, 0.4, tone, { p: a, round: R, em: 1.3, sf: 'glass' });
  B.b(0, -0.225, reach, 0.09, 0.075, 0.09, tone, { p: a, round: R, em: 7, sf: 'glass', lamp });
};
D.tasklamp = (B, lamp) => {
  B.solid = false;
  const f = B.b(0, 0, 0, 0.17, 0.03, 0.17, MD, { round: R }),
    a = B.b(0, 0.03, -0.05, 0.02, 0.32, 0.02, '#brass', { p: f, sf: 'metal', rot: [0.25, 0, 0], round: R });
  B.b(0, 0.32, 0.07, 0.3, 0.09, 0.17, '#forest', { p: a, sf: 'metal', round: 'x' });
  B.b(0, 0.315, 0.07, 0.24, 0.02, 0.1, '#glowwarm', { p: a, em: 5, sf: 'glass', lamp });
};
D.exitsign = B => {
  B.solid = false;
  B.b(0, 0, 0.03, 0.54, 0.2, 0.06, '#forest', { f: 'exit_sign', em: 0.9, sf: 'plastic' });
};
// ───────────────────────── the frame of the building
/** a riveted column; it holds whatever happens. h: height */
D.column = (B, h = 2.75, w = 0.2) => {
  const k = { hp: 1e9, solid: true },
    c = B.b(0, 0, 0, w, h, 0.05, ST, k);
  for (const z of [-1, 1]) B.b(0, 0.002, z * (w / 2), w - 0.004, h - 0.004, 0.026, ST, k);
  B.b(0, 0.003, 0, w + 0.16, 0.03, w + 0.16, ST, { p: c, ...k });
  B.b(0, h - 0.06, 0, w + 0.1, 0.055, w + 0.12, ST, { p: c, ...k });
  B.b(0, 0.04, 0, 0.012, 0.16, w + 0.1, ST, { p: c, ...k, solid: false });
};
/** a steel joist, along x. y = its underside */
D.joist = (B, len, h = 0.24, c = ST) => {
  const k = { hp: 1e9, solid: true };
  B.b(0, 0.018, 0, len, h - 0.036, 0.018, c, k);
  B.b(0, 0, 0, len, 0.018, 0.13, c, k);
  B.b(0, h - 0.018, 0, len, 0.018, 0.13, c, k);
};
/** tie of the sawtooth roof: two angles with lattice between them */
D.truss = (B, len, h = 0.5) => {
  const k = { hp: 1e9, solid: false };
  B.b(0, 0, 0, len, 0.07, 0.09, ST, k);
  B.b(0, h - 0.07, 0, len, 0.07, 0.09, ST, k);
  const n = Math.round(len / 0.95),
    s = len / n,
    a = Math.atan2(h - 0.1, s);
  for (let i = 0; i < n; i++) B.b(-len / 2 + s * (i + 0.5), h / 2 - 0.022, i & 1 ? 0.018 : -0.018, Math.hypot(s, h - 0.1), 0.045, 0.02, ST, { ...k, rot: [0, 0, i & 1 ? -a : a] });
};
/** hand rail of tube with a toe board. From -len/2 to len/2 */
D.guard = (B, len, c = YE) => {
  const n = Math.max(1, Math.round(len / 1.35)),
    P = [];
  for (let i = 0; i <= n; i++) P.push(B.b(-len / 2 + 0.03 + ((len - 0.06) * i) / n, 0, 0, 0.042, 1.02, 0.042, c, { round: R, solid: false, hp: 70 }));
  for (let i = 0; i < n; i++) {
    const w = (len - 0.06) / n,
      x = -len / 2 + 0.03 + w * (i + 0.5),
      o = { needs: [P[i], P[i + 1]], min: 1, solid: false, hp: 60 };
    B.b(x, 1.02, 0, w + 0.03, 0.045, 0.045, c, { ...o, round: 'x' });
    B.b(x, 0.52, 0, w - 0.03, 0.036, 0.036, c, { ...o, round: 'x' });
    B.b(x, 0.004, 0, w - 0.045, 0.11, 0.012, c, o);
  }
};
// ───────────────────────── pipes and ducts
/** tubes along a wall: [y, distance from the wall, thickness, layer] each, straps every two metres */
D.run = (B, len, list, valve) => {
  B.solid = false;
  list.forEach(([y, z, t, c], i) => {
    const p = B.b(0, y - t / 2, z, len, t, t, c || GA, { round: 'x', hp: 70 });
    if (len > 1.5 && t > 0.05)
      for (let x = -len / 2 + 0.75; x < len / 2; x += 2) B.b(x, y - t / 2 - 0.012, z, 0.07, t + 0.024, t + 0.024, c || GA, { p, round: 'x' });
    if (valve && i === 0) {
      B.b(len * 0.2, y - t * 0.8, z, 0.16, t * 1.6, t * 1.6, ST, { p, round: 'x' });
      B.b(len * 0.2, y, z + t * 0.5, 0.025, 0.025, 0.12 + t * 0.4, M, { p, round: 'z' });
      B.b(len * 0.2, y - 0.11, z + t + 0.1, 0.22, 0.22, 0.025, 'red', { p, round: 'z' });
    }
  });
  const z1 = Math.max(...list.map(l => l[1])),
    ys = list.map(l => l[0]);
  for (let x = -len / 2 + 0.75; x < len / 2; x += 2) B.b(x + 0.09, Math.min(...ys) - 0.09, z1 / 2, 0.035, 0.03, z1 + 0.06, ST, { p: 0 });
};
/** a tube that stands: h high, t thick */
D.riser = (B, h, t = 0.09, c = GA, wheel) => {
  B.solid = false;
  const p = B.b(0, 0, t / 2 + 0.03, t, h, t, c, { round: R, hp: 70 });
  for (let y = 0.4; y < h; y += 1.6) B.b(0, y, t / 2 + 0.03, t + 0.03, 0.06, t + 0.03, c, { p, round: R });
  if (wheel) {
    B.b(0, 1.15, t / 2 + 0.03, t * 1.7, 0.2, t * 1.7, ST, { p, round: R });
    B.b(0, 1.24, t + 0.1, 0.03, 0.03, 0.12, M, { p, round: 'z' });
    B.b(0, 1.135, t + 0.17, 0.24, 0.24, 0.025, 'red', { p, round: 'z' });
  }
};
/** sheet metal air duct along x, on straps from the ceiling */
D.duct = (B, len, t = 0.42, drop = 0.3) => {
  B.solid = false;
  const n = Math.max(1, Math.round(len / 1.5)),
    w = len / n;
  for (let i = 0; i < n; i++) {
    const x = -len / 2 + w * (i + 0.5),
      p = B.b(x, -drop - t, 0, w, t, t, GA, { round: 'x', hp: 60 });
    B.b(x + w / 2 - 0.02, -drop - t - 0.02, 0, 0.04, t + 0.04, t + 0.04, GA, { p, round: 'x' });
    B.b(x, -drop - 0.02, 0, 0.03, drop + 0.02, 0.012, MD, { p });
  }
};
// ───────────────────────── casting hall
/** a tilting crucible furnace: brick-lined drum in a cradle, glowing at the lip. lit: the lamp in its mouth */
D.furnace = (B, lit) => {
  const base = B.b(0, 0, 0, 2.0, 0.22, 1.9, 'concrete', { hp: 1e9, solid: true });
  for (const x of [-1, 1]) {
    const s = B.b(x * 0.98, 0.22, 0, 0.16, 1.15, 0.5, ST, { p: base, hp: 900, solid: true });
    B.b(x * 0.98, 1.36, 0, 0.18, 0.28, 0.28, MD, { p: s, round: 'x' });
  }
  const d = B.b(0, 0.42, 0, 1.6, 1.45, 1.6, RU, { p: base, round: R, hp: 1500, solid: true });
  for (const y of [0.55, 1.1, 1.66]) B.b(0, y, 0, 1.66, 0.09, 1.66, ST, { p: d, round: R, hp: 400 });
  B.b(0, 1.87, 0, 1.5, 0.12, 1.5, 'brick_core', { p: d, round: R, hp: 300 });
  B.b(0, 1.985, 0, 0.92, 0.012, 0.92, 'ember', { p: d, round: R, em: lit ? 5 : 0.25, lamp: lit || undefined, sf: 'concrete', hp: 200 });
  B.b(0, 1.72, 0.86, 0.34, 0.2, 0.34, RU, { p: d, rot: [0.5, 0, 0], hp: 200 }); // the lip
  B.b(0.62, 0.9, 0.62, 0.3, 0.3, 0.3, ST, { p: d, rot: [0, 0.785, 0], hp: 120 });
  B.b(1.17, 1.24, 0, 0.05, 0.5, 0.5, 'red', { p: 1, round: 'x' });
  B.b(1.12, 1.47, 0, 0.12, 0.05, 0.05, M, { p: 1, round: 'x' });
  B.b(-0.7, 0.24, 0.7, 0.13, 0.5, 0.13, GA, { p: base, round: R });
};
/** the hood over it, hung from the roof, and its stack. h: from the rim of the hood to the end of the stack */
D.hoodstack = (B, h = 3.4) => {
  B.solid = false;
  const s = B.b(0, 0.62, 0, 0.5, h - 0.62, 0.5, GA, { round: R, hp: 200 });
  B.b(0, 0.1, 0, 1.9, 0.54, 1.9, GA, { p: s, round: R, taper: 0.26, hp: 120 });
  B.b(0, 0, 0, 1.92, 0.1, 1.92, GA, { p: s, round: R, hp: 80 });
  for (let y = 1.5; y < h; y += 1.2) B.b(0, y, 0, 0.55, 0.05, 0.55, GA, { p: s, round: R });
};
/** moulding boxes, one on the other. n of them */
D.flasks = (B, n = 3, seed = 1) => {
  const r = rng(seed * 17);
  let p = -1;
  for (let i = 0; i < n; i++) {
    const w = 0.96 - r() * 0.08,
      d = 0.72 - r() * 0.06,
      a = (r() - 0.5) * 0.08,
      y = i * 0.31;
    p = B.b((r() - 0.5) * 0.05, y, (r() - 0.5) * 0.04, w, 0.3, d, i % 3 === 1 ? RU : ST, { p, rot: [0, a, 0], hp: 260, solid: true });
    if (i < n - 1 && r() < 0.5) continue;
    for (const x of [-1, 1]) B.b(x * (w / 2 + 0.06), y + 0.11, 0, 0.13, 0.05, 0.05, MD, { p, round: 'x' });
  }
  B.b(0, n * 0.31 - 0.012, 0, 0.8, 0.03, 0.56, 'sand', { p, solid: false });
  B.b(0.16, n * 0.31 + 0.015, 0.05, 0.13, 0.03, 0.13, '#black', { p, round: R, solid: false });
};
D.sandheap = (B, w = 2.2, d = 1.3, h = 0.75) => {
  const a = B.b(0, 0, 0, w, h * 0.42, d, 'sand', { hp: 1e9, solid: true, round: R, taper: 0.8 });
  B.b(w * 0.06, h * 0.4, -d * 0.04, w * 0.76, h * 0.34, d * 0.76, 'sand', { p: a, hp: 1e9, round: R, taper: 0.62 });
  B.b(w * 0.1, h * 0.72, -d * 0.05, w * 0.42, h * 0.28, d * 0.42, 'sand', { p: a, hp: 1e9, round: R, taper: 0.25, solid: false });
};
D.shovel = B => {
  B.solid = false;
  const s = B.b(0, 0.34, 0.12, 0.034, 1.1, 0.034, WL, { rot: [-0.16, 0, 0], round: R });
  B.b(0, 0.02, 0.27, 0.24, 0.32, 0.03, M, { p: s, rot: [-0.3, 0, 0] });
  B.b(0, 1.42, 0.03, 0.13, 0.035, 0.035, WL, { p: s, round: 'x' });
};
/** ladle on the hook of the crane. y = 0 is the hook's block, chain: length above it */
D.ladle = (B, chain = 1.6, lamp) => {
  const c = B.b(0, 0, 0, 0.034, chain, 0.034, MD, { round: R, hp: 500, solid: false });
  B.b(0, -0.22, 0, 0.3, 0.26, 0.2, YE, { p: c, hp: 300 });
  const h = B.b(0, -0.42, 0, 0.05, 0.2, 0.05, M, { p: c, round: R, solid: false }),
    t = B.b(0, -0.46, 0, 1.02, 0.07, 0.09, ST, { p: h, solid: false });
  for (const x of [-1, 1]) B.b(x * 0.49, -1.02, 0, 0.05, 0.58, 0.09, ST, { p: t, solid: false });
  const l = B.b(0, -1.5, 0, 0.84, 0.78, 0.84, RU, { p: t, round: R, taper: 1.12, hp: 700, solid: true });
  for (const y of [-1.36, -0.92]) B.b(0, y, 0, 0.93, 0.06, 0.93, ST, { p: l, round: R, solid: false });
  if (lamp) B.b(0, -0.725, 0, 0.74, 0.012, 0.74, 'ember', { p: l, round: R, em: 4, lamp, sf: 'concrete', solid: false });
};
/** the bridge of the crane: two girders across the hall and the crab on them. Along x */
D.bridge = (B, len) => {
  const k = { hp: 1e9, solid: true };
  for (const z of [-0.42, 0.42]) {
    const g = B.b(0, 0, z, len, 0.42, 0.16, YE, k);
    B.b(0, 0.42, z, len, 0.05, 0.22, YE, { p: g, ...k });
    for (let x = -len / 2 + 0.6; x < len / 2; x += 1.1) B.b(x, 0.01, z + Math.sign(z) * 0.09, 0.04, 0.4, 0.03, YE, { p: g, ...k, solid: false });
  }
  for (const x of [-1, 1]) B.b(x * (len / 2 - 0.16), 0.05, 0, 0.3, 0.34, 1.3, ST, k);
  B.b(len * 0.06, 0.47, 0, 0.85, 0.34, 0.9, ST, k);
  B.b(len * 0.06 + 0.2, 0.55, 0.6, 0.42, 0.3, 0.32, 'red', { ...k, solid: false });
  B.b(len * 0.06, 0.52, 0, 0.7, 0.24, 0.3, MD, { ...k, solid: false, round: 'x' });
  B.b(0, 0.1, -0.505, 0.95, 0.24, 0.012, YE, { ...k, solid: false, bk: 'keep_clear' });
};
D.pendant = (B, len = 2.6) => {
  B.solid = false;
  const c = B.b(0, 0, 0, 0.022, len, 0.022, '#rubber', { round: R });
  B.b(0, -0.36, 0, 0.1, 0.36, 0.09, YE, { p: c });
  for (let i = 0; i < 4; i++) B.b(0, -0.32 + i * 0.075, 0.048, 0.04, 0.04, 0.02, ['#red', '#black', '#black', '#leaf'][i], { p: c, round: 'z', sf: 'plastic' });
};
/** drums, k of them */
D.drums = (B, k = 1, seed = 1) => {
  const r = rng(seed * 7),
    T = ['steel', 'red', 'rust', 'yellow'],
    at = [
      [0, 0],
      [0.63, 0.07],
      [0.3, -0.56],
      [-0.33, -0.55],
      [0.94, -0.48],
    ];
  for (let i = 0; i < k; i++) {
    const [x, z] = at[i],
      t = T[(r() * 4) | 0],
      d = B.b(x, 0.012, z, 0.57, 0.85, 0.57, t, { round: R, turn: r() * 3, hp: 170, solid: true });
    for (const y of [0, 0.28, 0.56, 0.845]) B.b(x, y, z, 0.598, 0.026, 0.598, t, { p: d, round: R, solid: false });
    B.b(x + 0.17, 0.872, z + 0.05, 0.06, 0.02, 0.06, M, { p: d, round: R, solid: false });
    if (r() < 0.6) B.b(x, 0.36, z + 0.285, 0.26, 0.17, 0.012, t, { p: d, f: 'drumlabel', solid: false });
  }
};
D.gascyl = (B, n = 2) => {
  for (let i = 0; i < n; i++) {
    const x = i * 0.27 - (n - 1) * 0.135,
      c = i % 2 ? 'red' : 'steel',
      b = B.b(x, 0, 0.15, 0.23, 1.25, 0.23, c, { round: R, hp: 200, solid: true });
    B.b(x, 1.25, 0.15, 0.23, 0.12, 0.23, c, { p: b, round: R, taper: 0.4, solid: false });
    B.b(x, 1.37, 0.15, 0.06, 0.1, 0.06, '#brass', { p: b, round: R, ...no, sf: 'metal' });
  }
  B.b(0, 0.85, 0.27, n * 0.27 + 0.1, 0.03, 0.02, MD, no);
};
/** bench of heavy planks on steel legs, a vice, rough castings on it */
D.steelbench = (B, w = 2.4, seed = 1, tools = true) => {
  const r = rng(seed * 13),
    L = [-1, 1].flatMap(x => [0.07, 0.68].map(z => B.b(x * (w / 2 - 0.08), 0, z, 0.08, 0.8, 0.08, ST, { solid: false, hp: 120 }))),
    t = B.b(0, 0.8, 0.375, w, 0.08, 0.75, PL, { needs: L, min: 3, hp: 130, solid: true }),
    s = B.b(0, 0.22, 0.375, w - 0.1, 0.04, 0.64, PL, { needs: L, min: 2, solid: true });
  if (!tools) return;
  const v = B.b(-w / 2 + 0.35, 0.88, 0.62, 0.16, 0.13, 0.26, 'steel', { p: t, ...no });
  B.b(-w / 2 + 0.35, 1.0, 0.66, 0.2, 0.07, 0.07, MD, { p: v, ...no });
  B.b(-w / 2 + 0.35, 0.95, 0.83, 0.03, 0.03, 0.18, M, { p: v, round: 'z', ...no });
  B.b(-w / 2 + 0.35, 0.86, 0.92, 0.018, 0.2, 0.018, M, { p: v, round: R, ...no });
  const n = Math.round(w * 2.4);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 0.7 + r() * (w - 0.95),
      z = 0.14 + r() * 0.42,
      k = r();
    if (k < 0.45) {
      const q = 0.09 + r() * 0.1,
        b = B.b(x, 0.88, z, q, q * 0.8, q, '#brass', { p: t, round: R, sf: 'metal', ...no });
      B.b(x, 0.88, z, q * 1.6, q * 0.2, q * 1.6, '#brass', { p: b, round: R, sf: 'metal', ...no });
    } else if (k < 0.7) B.b(x, 0.88, z, 0.28, 0.025, 0.035, M, { p: t, rot: [0, r() * 3, 0], ...no });
    else B.b(x, 0.88, z, 0.16 + r() * 0.1, 0.09 + r() * 0.08, 0.14, ['#rust', '#gunmetal', '#navy'][(r() * 3) | 0], { p: t, rot: [0, r() - 0.5, 0], sf: 'metal', ...no });
  }
  for (let i = 0; i < 3; i++) B.b(-w / 2 + 0.4 + (i * (w - 0.7)) / 2, 0.26, 0.38, 0.42, 0.16 + r() * 0.16, 0.4, i === 1 ? '#gunmetal' : WL, { p: s, solid: false });
};
/** double ended grinder on a pillar */
D.grinder = B => {
  const p = B.b(0, 0, 0, 0.34, 0.86, 0.3, ST, { hp: 260, solid: true });
  B.b(0, 0, 0, 0.5, 0.04, 0.46, ST, { p, ...no });
  const m = B.b(0, 0.86, 0, 0.4, 0.27, 0.27, 'steel', { p, round: 'x', hp: 120 });
  for (const x of [-1, 1]) {
    B.b(x * 0.28, 0.82, 0, 0.09, 0.36, 0.36, MD, { p: m, round: 'x', ...no });
    B.b(x * 0.28, 0.85, 0.05, 0.05, 0.3, 0.3, '#clay', { p: m, round: 'x', ...no });
    B.b(x * 0.28, 0.92, 0.27, 0.12, 0.025, 0.12, M, { p: m, ...no });
  }
  B.b(0, 0.55, 0.155, 0.1, 0.14, 0.02, '#black', { p, ...no });
  B.b(0, 0.62, 0.17, 0.035, 0.035, 0.02, '#red', { p, round: 'z', ...no });
};
/** shot blast cabinet: a steel box with a window, two arm holes and a hopper */
D.blaster = B => {
  const L = [-1, 1].flatMap(x => [0.08, 0.72].map(z => B.b(x * 0.52, 0, z, 0.06, 0.8, 0.06, ST, no))),
    b = B.b(0, 0.8, 0.4, 1.2, 0.85, 0.8, 'yellow', { needs: L, min: 3, hp: 260, solid: true });
  B.b(0, 0.28, 0.4, 1.0, 0.52, 0.66, 'steel', { p: b, solid: true, hp: 120 });
  B.b(0, 1.28, 0.81, 0.72, 0.28, 0.02, '#black', { p: b, sf: 'glass', ...no });
  for (const x of [-1, 1]) B.b(x * 0.26, 0.95, 0.8, 0.22, 0.22, 0.08, '#rubber', { p: b, round: 'z', ...no });
  B.b(0.38, 1.65, 0.3, 0.24, 0.7, 0.24, GA, { p: b, round: R, ...no });
  B.b(0.75, 0.3, 0.2, 0.28, 1.2, 0.28, 'red', { p: b, round: R, ...no });
};
/** steel tank with a grid on it: castings go in red and come out grey */
D.quench = B => {
  const t = B.b(0, 0, 0, 1.7, 0.86, 0.95, RU, { hp: 700, solid: true });
  B.b(0, 0.86, 0, 1.78, 0.05, 1.03, ST, { p: t, solid: false });
  B.b(0, 0.905, 0, 1.6, 0.012, 0.86, '#black', { p: t, sf: 'glass', ...no });
  B.b(0.45, 0.93, 0, 0.6, 0.03, 0.9, 'grate', { p: t, ...no });
  B.b(-0.5, 0.92, 0.1, 0.42, 0.18, 0.3, '#gunmetal', { p: t, sf: 'metal', rot: [0, 0.3, 0.12], ...no });
};
D.compressor = B => {
  const k = B.b(0, 0.28, 0, 2.1, 0.78, 0.78, 'steel', { round: 'x', hp: 500, solid: true });
  for (const x of [-1, 1]) {
    B.b(x * 1.06, 0.36, 0, 0.1, 0.62, 0.62, 'steel', { p: k, round: 'x', ...no });
    for (const z of [-1, 1]) B.b(x * 0.75, 0, z * 0.24, 0.1, 0.32, 0.1, ST, { p: k, ...no });
  }
  const m = B.b(-0.42, 1.06, 0, 0.62, 0.42, 0.42, 'yellow', { p: k, round: 'x', hp: 160 });
  for (let i = 0; i < 6; i++) B.b(-0.64 + i * 0.09, 1.04, 0, 0.02, 0.46, 0.46, 'yellow', { p: m, round: 'x', ...no });
  const c = B.b(0.42, 1.06, 0, 0.34, 0.5, 0.34, MD, { p: k, hp: 160 });
  for (let i = 0; i < 5; i++) B.b(0.42, 1.12 + i * 0.09, 0, 0.42, 0.025, 0.42, MD, { p: c, ...no });
  B.b(0.02, 1.0, 0.3, 0.72, 0.62, 0.09, MD, { p: m, round: 'z', ...no });
  B.b(0.62, 0.72, 0.4, 0.2, 0.2, 0.05, MD, { p: k, round: 'z', ...no });
  B.b(0.62, 0.725, 0.43, 0.19, 0.19, 0.012, MD, { p: k, f: 'gauge', em: 0.12, ...no });
  B.b(0.9, 1.05, 0, 0.06, 0.95, 0.06, '#copper', { p: k, round: R, sf: 'metal', ...no });
};
/** shell boiler lying on brick, front with two fire doors. Along x, the front is +Z's right... it faces +X */
D.steamboiler = (B, lamp) => {
  const b = B.b(0, 0, 0, 2.92, 0.42, 1.5, 'brick_in', { hp: 1e9, solid: true }),
    s = B.b(0, 0.32, 0, 3.0, 1.72, 1.72, RU, { p: b, round: 'x', hp: 1e9, solid: true });
  for (const x of [-1.35, -0.45, 0.45, 1.35]) B.b(x, 0.3, 0, 0.09, 1.77, 1.77, ST, { p: s, round: 'x', hp: 1e9, ...no });
  B.b(1.51, 0.42, 0, 0.05, 1.52, 1.52, MD, { p: s, round: 'x', hp: 1e9, ...no });
  for (const z of [-1, 1]) {
    const d = B.b(1.57, 0.62, z * 0.36, 0.1, 0.52, 0.52, MD, { p: s, lamp: z > 0 ? lamp : undefined, hp: 260, ...no });
    B.b(1.623, 0.625, z * 0.36, 0.006, 0.51, 0.51, MD, { p: d, r: 'firebox', em: 0.9, ...no });
    B.b(1.56, 0.44, z * 0.36, 0.06, 0.14, 0.42, MD, { p: s, ...no });
  }
  B.b(1.56, 1.35, 0, 0.05, 0.26, 0.26, MD, { p: s, r: 'gauge', em: 0.15, ...no });
  for (const z of [-1, 1]) B.b(1.57, 1.28, z * 0.3, 0.03, 0.34, 0.03, '#glowwarm', { p: s, em: 0.35, sf: 'glass', round: R, ...no });
  B.b(-0.2, 2.02, 0, 0.5, 0.22, 0.5, RU, { p: s, round: R, hp: 1e9, ...no });
  B.b(-1.1, 2.0, 0, 0.26, 0.72, 0.26, GA, { p: s, round: R, ...no });
  B.b(0.7, 2.02, 0, 0.12, 0.2, 0.12, '#brass', { p: s, round: R, sf: 'metal', ...no });
  B.b(0.7, 2.2, 0, 0.26, 0.03, 0.26, 'red', { p: s, round: R, ...no });
};
D.coalheap = B => {
  const a = B.b(0, 0, 0, 2.0, 0.4, 1.5, 'ballast', { hp: 1e9, solid: true, round: R, taper: 0.74 });
  B.b(0.1, 0.38, 0.05, 1.3, 0.34, 1.0, 'ballast', { p: a, hp: 1e9, round: R, taper: 0.55 });
  B.b(0.15, 0.7, 0.05, 0.62, 0.22, 0.5, 'ballast', { p: a, hp: 1e9, round: R, taper: 0.2, ...no });
};
/** board of the switch room, h high, w panels */
D.switchgear = (B, n = 3) => {
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 0.86,
      b = B.b(x, 0, 0.24, 0.84, 2.06, 0.46, MD, { hp: 200, solid: true });
    B.b(x, 0.42, 0.476, 0.76, 1.12, 0.014, MD, { p: b, f: i % 2 ? 'controls' : 'switchboard', em: 0.18, ...no, sf: 'electronics' });
    B.b(x, 1.6, 0.476, 0.76, 0.4, 0.014, MD, { p: b, f: 'controls', em: 0.18, ...no, sf: 'electronics' });
    B.b(x - 0.3, 2.06, 0.24, 0.07, 0.69, 0.07, GA, { p: b, round: R, ...no });
    B.b(x + 0.2, 2.06, 0.24, 0.05, 0.69, 0.05, '#rubber', { p: b, round: R, ...no });
  }
};
D.transformer = B => {
  const b = B.b(0, 0.12, 0, 0.95, 1.05, 0.62, 'steel', { hp: 600, solid: true });
  B.b(0, 0, 0, 1.05, 0.12, 0.7, 'concrete', { p: b, hp: 1e9 });
  for (let i = 0; i < 8; i++) for (const z of [-1, 1]) B.b(-0.42 + i * 0.12, 0.24, z * 0.38, 0.025, 0.82, 0.15, 'steel', { p: b, ...no });
  for (const x of [-0.28, 0, 0.28]) {
    const c = B.b(x, 1.17, 0, 0.1, 0.26, 0.1, '#clay', { p: b, round: R, sf: 'tile', ...no });
    for (const y of [1.21, 1.28, 1.35]) B.b(x, y, 0, 0.16, 0.022, 0.16, '#clay', { p: c, round: R, sf: 'tile', ...no });
  }
  B.b(0, 0.5, 0.465, 0.3, 0.39, 0.01, MD, { p: b, f: 'warn_volt', ...no });
};
/** a small panel with gauges and knobs */
D.controls2 = B => {
  B.solid = false;
  const b = B.b(0, 0, 0.07, 0.75, 0.47, 0.14, ST, { f: 'controls', em: 0.15, sf: 'electronics' });
  B.b(0, 0.47, 0.07, 0.05, 1.2, 0.05, GA, { p: b, round: R });
};
D.breakerbox = B => {
  B.solid = false;
  const b = B.b(0, 0, 0.08, 0.5, 0.64, 0.16, ST, { f: 'breakers', sf: 'electronics' });
  B.b(-0.12, 0.64, 0.07, 0.045, 0.6, 0.045, GA, { p: b, round: R });
  B.b(0.1, 0.64, 0.07, 0.045, 0.6, 0.045, GA, { p: b, round: R });
};
/** a bank of lockers, n doors */
D.lockers = (B, n = 5, seed = 1) => {
  const r = rng(seed * 11);
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 0.32,
      b = B.b(x, 0.08, 0.24, 0.312, 1.72, 0.46, 'steel', { hp: 60, solid: true }),
      op = r() < 0.16;
    B.b(x, 0, 0.24, 0.3, 0.08, 0.4, MD, { p: b, ...no });
    if (op) {
      B.b(x, 0.1, 0.472, 0.27, 1.68, 0.006, '#black', { p: b, ...no });
      B.b(x - 0.15, 0.1, 0.62, 0.016, 1.68, 0.29, 'steel', { p: b, r: 'locker', l: 'locker', ...no });
    } else B.b(x, 0.1, 0.477, 0.296, 1.68, 0.016, 'steel', { p: b, f: 'locker', ...no });
    if (r() < 0.3) B.b(x, 1.8, 0.22, 0.24, 0.16 + r() * 0.12, 0.3, r() < 0.5 ? 'cardboard' : '#olive', { p: b, ...no });
  }
};
D.plankbench = (B, w = 1.8) => {
  const L = [-1, 1].map(x => B.b(x * (w / 2 - 0.16), 0, 0, 0.05, 0.42, 0.3, ST, no));
  for (const z of [-0.1, 0.1]) B.b(0, 0.42, z, w, 0.04, 0.17, PL, { needs: L, min: 1, solid: true });
};
/** the round wash fountain, half a dozen men at once */
D.fountain = B => {
  const p = B.b(0, 0, 0, 0.42, 0.72, 0.42, 'concrete', { round: R, hp: 300, solid: true }),
    b = B.b(0, 0.7, 0, 1.36, 0.2, 1.36, 'concrete', { p, round: R, hp: 300, solid: true });
  B.b(0, 0.895, 0, 1.2, 0.012, 1.2, '#slate', { p: b, round: R, sf: 'tile', ...no });
  const c = B.b(0, 0.9, 0, 0.16, 0.5, 0.16, '#chrome', { p: b, round: R, sf: 'metal', ...no });
  B.b(0, 1.3, 0, 0.5, 0.05, 0.5, '#chrome', { p: c, round: R, sf: 'metal', ...no });
  B.b(0, 0.1, 0, 0.98, 0.035, 0.98, MD, { p, round: R, ...no });
};
D.cubicles = (B, n = 2) => {
  for (let i = 0; i <= n; i++) B.b(-(n * 0.9) / 2 + i * 0.9, 0.16, 0.65, 0.03, 1.85, 1.3, 'board', { hp: 50, solid: true });
  for (let i = 0; i < n; i++) {
    const x = -(n * 0.9) / 2 + i * 0.9 + 0.45;
    B.b(x - 0.4 + (i ? 0.05 : 0.02), 0.16, 1.62, 0.03, 1.8, 0.62, 'board', { p: i, hp: 40, ...no });
    const t = B.b(x, 0.0, 0.42, 0.26, 0.38, 0.46, '#snow', { sf: 'tile', solid: true });
    B.b(x, 0.38, 0.46, 0.38, 0.045, 0.48, WD, { p: t, ...no });
    B.b(x, 1.55, 0.1, 0.46, 0.3, 0.2, '#snow', { p: i, sf: 'tile', ...no });
    B.b(x, 0.5, 0.05, 0.035, 1.05, 0.035, GA, { p: t, round: R, ...no });
  }
};
D.basins = (B, n = 3) => {
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 0.75,
      b = B.b(x, 0.72, 0.23, 0.56, 0.18, 0.44, '#snow', { sf: 'tile', solid: true, hp: 50 });
    B.b(x, 0.895, 0.25, 0.44, 0.012, 0.32, '#silver', { p: b, sf: 'tile', ...no });
    for (const k of [-0.11, 0.11]) B.b(x + k, 0.9, 0.06, 0.03, 0.12, 0.06, '#brass', { p: b, sf: 'metal', ...no });
    B.b(x, 0.3, 0.12, 0.05, 0.42, 0.05, '#brass', { p: b, round: R, sf: 'metal', ...no });
    B.b(x, 1.2, 0.012, 0.42, 0.52, 0.024, '#ice', { sf: 'glass', ...no });
  }
};
D.radiatorc = (B, n = 9) => {
  const f = B.b(0, 0.1, 0.11, n * 0.075, 0.05, 0.09, 'steel', { hp: 160, solid: false });
  for (let i = 0; i < n; i++) B.b((i - (n - 1) / 2) * 0.075, 0.08, 0.11, 0.055, 0.72, 0.15, 'steel', { p: f, round: R, ...no });
  B.b(n * 0.0375 + 0.06, 0.0, 0.11, 0.035, 0.2, 0.035, '#copper', { p: f, round: R, sf: 'metal', ...no });
};
D.extinguish = (B, n = 1) => {
  B.solid = false;
  for (let i = 0; i < n; i++) {
    const x = i * 0.24,
      b = B.b(x, 0.0, 0.1, 0.17, 0.5, 0.17, 'red', { round: R, hp: 40 });
    B.b(x, 0.12, 0.187, 0.11, 0.18, 0.008, '#red', { p: b, f: 'extinguisher' });
    B.b(x, 0.5, 0.1, 0.06, 0.09, 0.06, MD, { p: b, round: R });
    B.b(x + 0.03, 0.56, 0.13, 0.04, 0.03, 0.14, MD, { p: b });
    B.b(x - 0.07, 0.16, 0.16, 0.025, 0.36, 0.025, '#rubber', { p: b, round: R });
  }
};
/** something flat on a wall: a picture out of the sheets, w x h */
D.notice = (B, spr, w, h, c = '#gunmetal', em) => {
  B.solid = false;
  B.b(0, 0, 0.012, w, h, 0.02, c, { f: spr, sf: 'metal', em });
};
D.firebuckets = B => {
  B.solid = false;
  const r = B.b(0, 0.32, 0.03, 1.0, 0.06, 0.04, WD);
  for (const x of [-0.32, 0, 0.32]) {
    const b = B.b(x, 0, 0.17, 0.24, 0.24, 0.24, 'red', { p: r, round: R, taper: 1.2 });
    B.b(x, 0.225, 0.17, 0.24, 0.02, 0.24, 'sand', { p: b, round: R });
  }
};
// ───────────────────────── offices
/** heavy desk, papers, a lamp */
D.workdesk = (B, w = 1.5, lamp, seed = 1) => {
  const r = rng(seed * 19),
    a = [-1, 1].map(x => B.b(x * (w / 2 - 0.23), 0, 0, 0.44, 0.72, 0.68, WD, { hp: 70, solid: true })),
    t = B.b(0, 0.72, 0, w, 0.045, 0.78, WD, { needs: a, min: 1, hp: 60, solid: true });
  for (const x of [-1, 1]) for (const y of [0.08, 0.29, 0.5]) {
    B.b(x * (w / 2 - 0.23), y, 0.345, 0.39, 0.19, 0.014, WD, { p: a[(x + 1) / 2], ...no });
    B.b(x * (w / 2 - 0.23), y + 0.085, 0.36, 0.09, 0.018, 0.02, '#brass', { p: a[(x + 1) / 2], sf: 'metal', ...no });
  }
  B.b(0, 0.32, -0.3, w - 0.9, 0.4, 0.02, WD, { p: a[0], ...no });
  B.b(0, 0.766, 0.05, 0.62, 0.006, 0.44, '#forest', { p: t, sf: 'fabric', ...no });
  for (let i = 0; i < 4; i++) B.b(-0.2 + r() * 0.5, 0.773 + i * 0.004, r() * 0.2, 0.2, 0.004, 0.28, '#bone', { p: t, rot: [0, (r() - 0.5) * 1.2, 0], sf: 'paper', ...no });
  B.b(w / 2 - 0.22, 0.766, -0.14, 0.25, 0.09 + r() * 0.1, 0.32, '#sand', { p: t, sf: 'paper', rot: [0, 0.1, 0], ...no });
  const ph = B.b(w / 2 - 0.2, 0.766, 0.2, 0.17, 0.07, 0.2, '#black', { p: t, sf: 'plastic', ...no });
  B.b(w / 2 - 0.2, 0.84, 0.2, 0.05, 0.045, 0.23, '#black', { p: ph, sf: 'plastic', ...no });
  if (lamp !== undefined) {
    const x = -w / 2 + 0.24,
      f = B.b(x, 0.766, -0.18, 0.16, 0.025, 0.16, '#brass', { p: t, round: R, sf: 'metal', ...no }),
      s = B.b(x, 0.79, -0.18, 0.018, 0.33, 0.018, '#brass', { p: f, round: R, sf: 'metal', ...no });
    B.b(x, 1.1, -0.1, 0.3, 0.1, 0.17, '#forest', { p: s, round: 'x', sf: 'glass', em: lamp ? 0.5 : 0, ...no });
    B.b(x, 1.09, -0.1, 0.24, 0.02, 0.09, '#glowwarm', { p: s, em: lamp ? 5 : 0, sf: 'glass', lamp: lamp || undefined, ...no });
  }
};
D.swivel = (B, seat = 'leather') => {
  const c = B.b(0, 0.08, 0, 0.05, 0.36, 0.05, MD, { round: R, ...no });
  for (const a of [0, 1.571]) B.b(0, 0.03, 0, 0.56, 0.05, 0.05, WD, { p: c, rot: [0, a + 0.4, 0], ...no });
  const s = B.b(0, 0.43, 0, 0.46, 0.06, 0.44, seat, { p: c, solid: true });
  const k = [-1, 1].map(x => B.b(x * 0.19, 0.49, -0.2, 0.035, 0.42, 0.035, WD, { p: s, ...no }));
  B.b(0, 0.74, -0.2, 0.44, 0.18, 0.03, WD, { needs: k, min: 1, ...no });
  for (const x of [-1, 1]) B.b(x * 0.24, 0.66, -0.02, 0.045, 0.03, 0.36, WD, { p: s, ...no });
};
/** drawing board on its stand, tilted, a plan pinned to it. Whoever draws stands in front (+Z) */
D.drawboard = (B, lamp) => {
  const f = [-1, 1].map(x => B.b(x * 0.42, 0, 0, 0.06, 0.95, 0.06, WD, { hp: 60, solid: false }));
  for (const x of [-1, 1]) B.b(x * 0.42, 0, 0.0, 0.07, 0.06, 0.72, WD, { p: f[(x + 1) / 2], ...no });
  B.b(0, 0.34, 0, 0.8, 0.05, 0.05, WD, { needs: f, min: 1, ...no });
  const b = B.b(0, 1.02, 0.02, 1.35, 0.035, 0.92, 'wood_light', { needs: f, min: 1, rot: [0.62, 0, 0], solid: true, hp: 40 });
  B.b(0, 1.049, 0.041, 0.95, 0.004, 0.66, '#sky', { p: b, rot: [0.62, 0, 0], t: 'blueprint', sf: 'paper', ...no });
  B.b(0, 0.86, 0.3, 1.3, 0.012, 0.05, '#oak', { p: b, rot: [0.62, 0, 0], ...no });
  if (lamp !== undefined) {
    const a = B.b(-0.6, 1.2, -0.35, 0.02, 0.62, 0.02, MD, { p: b, round: R, rot: [0.35, 0, -0.1], ...no });
    B.b(-0.5, 1.77, -0.13, 0.24, 0.12, 0.24, 'steel', { p: a, round: R, taper: 0.4, ...no });
    B.b(-0.5, 1.74, -0.13, 0.09, 0.05, 0.09, '#glowwarm', { p: a, round: R, em: lamp ? 6 : 0, sf: 'glass', lamp: lamp || undefined, ...no });
  }
};
D.planchest = (B, w = 1.25) => {
  const b = B.b(0, 0.06, 0.42, w, 0.86, 0.8, WD, { hp: 90, solid: true });
  for (let i = 0; i < 6; i++) {
    B.b(0, 0.09 + i * 0.138, 0.825, w - 0.06, 0.126, 0.014, WD, { p: b, ...no });
    for (const x of [-0.3, 0.3]) B.b(x * w, 0.135 + i * 0.138, 0.84, 0.1, 0.03, 0.02, '#brass', { p: b, sf: 'metal', ...no });
  }
  B.b(-0.1, 0.925, 0.42, 0.62, 0.006, 0.44, '#sky', { p: b, t: 'blueprint', rot: [0, 0.12, 0], sf: 'paper', ...no });
  for (let i = 0; i < 4; i++) B.b(w / 2 - 0.14 - i * 0.075, 0.922, 0.4, 0.06, 0.06, 0.7, '#bone', { p: b, round: 'z', sf: 'paper', rot: [0, 0.05 * i - 0.08, 0], ...no });
};
/** wooden patterns on a rack: gear wheels, flanges, valve bodies, painted red and black as pattern makers do */
D.patterns = (B, w = 2.0, rows = 4, seed = 1) => {
  const r = rng(seed * 23),
    d = 0.6,
    P = [];
  for (const x of [-1, 1]) for (const z of [0.04, d - 0.04]) P.push(B.b(x * (w / 2 - 0.04), 0, z, 0.07, rows * 0.52 + 0.1, 0.07, PL, { ...no, hp: 60 }));
  for (let i = 0; i < rows; i++) {
    const y = 0.12 + i * 0.52,
      s = B.b(0, y, d / 2, w, 0.035, d, PL, { needs: P, min: 2, solid: true });
    let x = -w / 2 + 0.24;
    while (x < w / 2 - 0.2) {
      const c = ['#brickred', '#ebony', '#pine', '#oak', '#mustard'][(r() * 5) | 0],
        k = r(),
        q = 0.2 + r() * 0.16;
      if (k < 0.35) {
        const g = B.b(x, y + 0.035, d / 2, q, 0.07, q, c, { p: s, round: R, sf: 'wood', ...no });
        B.b(x, y + 0.105, d / 2, q * 0.5, 0.09, q * 0.5, c, { p: g, round: R, sf: 'wood', ...no });
      } else if (k < 0.6) {
        const g = B.b(x, y + 0.035, d / 2, 0.06, q, q, c, { p: s, round: 'x', sf: 'wood', ...no });
        B.b(x, y + 0.035 + q * 0.3, d / 2, 0.16, q * 0.4, q * 0.4, c, { p: g, round: 'x', sf: 'wood', ...no });
      } else if (k < 0.8) B.b(x, y + 0.035, d / 2, q, 0.12 + r() * 0.2, 0.3, c, { p: s, sf: 'wood', ...no });
      else B.b(x, y + 0.035, d / 2, q, 0.3, 0.42, 'cardboard', { p: s, ...no });
      x += q + 0.06 + r() * 0.12;
    }
  }
};
D.safe = B => {
  const b = B.b(0, 0.06, 0.34, 0.74, 1.12, 0.64, 'steel', { hp: 1e9, solid: true });
  B.b(0, 0, 0.34, 0.66, 0.06, 0.56, MD, { p: b, ...no });
  B.b(0, 0.12, 0.67, 0.62, 1.0, 0.03, 'steel', { p: b, ...no });
  B.b(0.12, 0.62, 0.695, 0.11, 0.11, 0.03, '#brass', { p: b, round: 'z', sf: 'metal', ...no });
  B.b(-0.12, 0.58, 0.7, 0.2, 0.2, 0.02, '#chrome', { p: b, round: 'z', sf: 'metal', ...no });
  B.b(-0.12, 0.665, 0.72, 0.26, 0.025, 0.025, '#chrome', { p: b, sf: 'metal', round: 'x', ...no });
};
/** the table of the board: long and dark */
D.boardtable = (B, w = 3.2) => {
  const L = [-1, 1].map(x => B.b(x * (w / 2 - 0.6), 0, 0, 0.36, 0.7, 0.5, WD, { hp: 110, solid: true }));
  for (const x of [-1, 1]) B.b(x * (w / 2 - 0.6), 0.0, 0, 0.5, 0.07, 0.96, WD, { p: L[(x + 1) / 2], ...no });
  const n = 2;
  for (let i = 0; i < n; i++) {
    const t = B.b((i - 0.5) * (w / 2), 0.7, 0, w / 2 - 0.004, 0.055, 1.2, WD, { needs: L, min: 1, solid: true, hp: 90 });
    for (const z of [-0.36, 0.36]) {
      B.b((i - 0.5) * (w / 2) + 0.1, 0.756, z, 0.42, 0.005, 0.32, '#forest', { p: t, sf: 'fabric', ...no });
      B.b((i - 0.5) * (w / 2) + 0.1, 0.762, z, 0.21, 0.006, 0.29, '#bone', { p: t, sf: 'paper', rot: [0, z, 0], ...no });
    }
  }
};
D.canteentable = (B, w = 1.9) => {
  const L = [-1, 1].map(x => B.b(x * (w / 2 - 0.2), 0, 0, 0.05, 0.71, 0.6, ST, no)),
    t = B.b(0, 0.71, 0, w, 0.035, 0.78, '#cream', { needs: L, min: 1, solid: true, sf: 'wood' });
  for (const z of [-1, 1]) {
    const f = [-1, 1].map(x => B.b(x * (w / 2 - 0.3), 0, z * 0.72, 0.045, 0.42, 0.26, ST, no));
    B.b(0, 0.42, z * 0.72, w, 0.04, 0.29, PL, { needs: f, min: 1, solid: true });
  }
  const r = rng(w * 100);
  for (let i = 0; i < 5; i++) {
    const x = (r() - 0.5) * (w - 0.3),
      z = (r() - 0.5) * 0.5;
    if (i % 2) B.b(x, 0.745, z, 0.08, 0.095, 0.08, ['#snow', '#denim', '#rust'][i % 3], { p: t, round: R, sf: 'tile', ...no });
    else B.b(x, 0.745, z, 0.22, 0.02, 0.22, '#snow', { p: t, round: R, sf: 'tile', ...no });
  }
};
D.urn = B => {
  const b = B.b(0, 0.06, 0, 0.3, 0.42, 0.3, '#chrome', { round: R, sf: 'metal', ...no });
  B.b(0, 0, 0, 0.24, 0.06, 0.24, MD, { p: b, round: R, ...no });
  B.b(0, 0.48, 0, 0.3, 0.08, 0.3, '#chrome', { p: b, round: R, taper: 0.4, sf: 'metal', ...no });
  B.b(0, 0.13, 0.18, 0.03, 0.03, 0.1, '#brass', { p: b, round: 'z', sf: 'metal', ...no });
  B.b(0.02, 0.5, 0.0, 0.05, 0.12, 0.05, '#black', { p: b, round: R, ...no });
};
D.teamachine = B => {
  const b = B.b(0, 0.04, 0.36, 0.82, 1.78, 0.68, 'red', { hp: 160, solid: true });
  B.b(0, 0, 0.36, 0.74, 0.04, 0.6, MD, { p: b, ...no });
  B.b(0, 1.42, 0.707, 0.72, 0.3, 0.02, '#lampshade', { p: b, em: 1.6, sf: 'glass', ...no });
  B.b(-0.1, 0.62, 0.705, 0.48, 0.74, 0.016, '#black', { p: b, ...no });
  for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) B.b(-0.25 + x * 0.15, 0.68 + y * 0.17, 0.715, 0.1, 0.11, 0.02, ['#gold', '#teal', '#brickred', '#bone'][(x + y) % 4], { p: b, em: 0.35, sf: 'plastic', ...no });
  for (let y = 0; y < 4; y++) B.b(0.28, 0.7 + y * 0.15, 0.715, 0.1, 0.06, 0.03, '#snow', { p: b, em: 0.5, ...no });
  B.b(-0.1, 0.22, 0.705, 0.34, 0.26, 0.02, '#black', { p: b, ...no });
};
/** laboratory bench with sinks, bottles and glass */
D.labbench = (B, w = 2.4, seed = 1) => {
  const r = rng(seed * 29),
    n = Math.max(2, Math.round(w / 0.6)),
    C = [];
  for (let i = 0; i < n; i++) C.push(B.b(-w / 2 + (w / n) * (i + 0.5), 0.06, 0.3, w / n - 0.012, 0.8, 0.56, i % 2 ? WD : WL, { hp: 50, solid: true }));
  C.forEach((c, i) => {
    B.b(-w / 2 + (w / n) * (i + 0.5), 0, 0.3, w / n - 0.05, 0.06, 0.48, MD, { p: c, ...no });
    B.b(-w / 2 + (w / n) * (i + 0.5), 0.72, 0.59, 0.1, 0.02, 0.02, '#chrome', { p: c, sf: 'metal', ...no });
  });
  const t = B.b(0, 0.86, 0.31, w + 0.03, 0.04, 0.64, '#ink', { needs: C, min: 1, hp: 80, sf: 'tile', solid: true });
  for (let i = 0; i < w * 5; i++) {
    const x = (r() - 0.5) * (w - 0.2),
      z = 0.1 + r() * 0.4,
      k = r(),
      h = 0.1 + r() * 0.14;
    if (k < 0.4) {
      const b = B.b(x, 0.9, z, 0.075, h, 0.075, ['#rust', '#forest', '#ice', '#umber'][(r() * 4) | 0], { p: t, round: R, sf: 'glass', hp: 5, ...no });
      B.b(x, 0.9 + h, z, 0.035, 0.05, 0.035, '#bone', { p: b, round: R, sf: 'glass', hp: 5, ...no });
    } else if (k < 0.7) B.b(x, 0.9, z, 0.1, 0.12, 0.1, '#ice', { p: t, round: R, taper: 0.3, sf: 'glass', hp: 5, ...no });
    else B.b(x, 0.9, z, 0.2, 0.025, 0.15, '#bone', { p: t, sf: 'paper', rot: [0, r(), 0], ...no });
  }
};
D.fumehood = B => {
  const c = B.b(0, 0, 0.4, 1.4, 0.88, 0.74, WD, { hp: 90, solid: true }),
    s = [-1, 1].map(x => B.b(x * 0.68, 0.88, 0.4, 0.05, 1.12, 0.74, '#bone', { p: c, sf: 'wood', solid: true })),
    t = B.b(0, 2.0, 0.4, 1.42, 0.2, 0.76, '#bone', { needs: s, min: 1, sf: 'wood' });
  B.b(0, 0.88, 0.04, 1.3, 1.1, 0.03, 'tile_wall', { p: c, ...no });
  B.b(0, 1.42, 0.76, 1.3, 0.56, 0.02, '#ice', { p: t, sf: 'glass', hp: 5, ...no });
  B.b(0.3, 2.2, 0.3, 0.26, 0.55, 0.26, GA, { p: t, round: R, ...no });
  B.b(-0.2, 0.88, 0.36, 0.16, 0.2, 0.16, '#clay', { p: c, round: R, sf: 'tile', ...no });
  B.b(0.25, 0.88, 0.3, 0.12, 0.26, 0.12, '#ice', { p: c, round: R, taper: 0.4, sf: 'glass', hp: 5, ...no });
};
// ───────────────────────── store rooms
/** bars of brass on a pallet */
D.ingots = (B, n = 4, seed = 1, c = '#brass') => {
  let p = -1;
  for (const x of [-0.38, 0, 0.38]) B.b(x, 0, 0, 0.1, 0.09, 0.8, PL, no);
  p = B.b(0, 0.09, 0, 1.0, 0.03, 0.8, PL, { solid: true });
  for (let y = 0; y < n; y++)
    for (let i = 0; i < 4; i++) {
      const a = y & 1,
        o = -0.33 + i * 0.22;
      B.b(a ? o * 0.0 : o, 0.12 + y * 0.095, a ? o * 0.86 : 0, a ? 0.86 : 0.17, 0.085, a ? 0.16 : 0.7, c, { p, sf: 'metal', hp: 400, solid: true });
    }
};
D.scale = B => {
  const b = B.b(0, 0, 0, 0.9, 0.14, 0.9, 'checker', { hp: 300, solid: true }),
    c = B.b(0, 0.14, -0.4, 0.16, 1.05, 0.12, 'steel', { p: b, solid: false });
  B.b(0, 1.15, -0.4, 0.5, 0.5, 0.12, 'steel', { p: c, round: 'z', ...no });
  B.b(0, 1.21, -0.335, 0.38, 0.38, 0.012, MD, { p: c, f: 'gauge', ...no });
};
/** steel shelving with boxes of castings. w wide */
D.bins = (B, w = 2, rows = 4, seed = 1) => {
  const r = rng(seed * 37),
    h = rows * 0.5 + 0.08,
    d = 0.46,
    P = [];
  for (const x of [-1, 1]) for (const z of [0.03, d - 0.03]) P.push(B.b(x * (w / 2 - 0.03), 0, z, 0.045, h, 0.045, ST, { ...no, hp: 80 }));
  for (let i = 0; i < rows; i++) {
    const y = 0.08 + i * 0.5,
      s = B.b(0, y, d / 2, w, 0.03, d, ST, { needs: P, min: 2, solid: true, hp: 80 }),
      n = Math.round(w / 0.36);
    for (let k = 0; k < n; k++) {
      if (r() < 0.14) continue;
      const x = -w / 2 + 0.07 + ((w - 0.14) / n) * (k + 0.5),
        q = r();
      if (q < 0.5) {
        const b = B.b(x, y + 0.03, d / 2, 0.29, 0.17, d - 0.07, ['steel', 'red', 'rust', 'yellow'][(r() * 4) | 0], { p: s, ...no });
        for (let j = 0; j < 2; j++) B.b(x - 0.06 + j * 0.12, y + 0.16, d / 2 + (r() - 0.5) * 0.1, 0.11, 0.09, 0.11, r() < 0.6 ? '#brass' : '#gunmetal', { p: b, round: ['x', 'y', 'z'][(r() * 3) | 0], sf: 'metal', ...no });
      } else if (q < 0.8) B.b(x, y + 0.03, d / 2, 0.27, 0.2 + r() * 0.15, d - 0.1, 'cardboard', { p: s, ...no });
      else B.b(x, y + 0.03, d / 2, 0.24, 0.24, 0.24, '#gunmetal', { p: s, round: R, sf: 'metal', ...no });
    }
  }
};
/** crates on a pallet, one or two layers */
D.crates = (B, n = 2, seed = 1) => {
  const r = rng(seed * 41);
  for (const z of [-0.42, 0, 0.42]) B.b(0, 0, z, 1.05, 0.1, 0.09, PL, no);
  const p = B.b(0, 0.1, 0, 1.08, 0.03, 1.0, PL, { solid: true, hp: 60 });
  let q = p;
  for (let i = 0; i < n; i++) {
    const w = 0.92 - i * 0.12 - r() * 0.06,
      h = 0.56 + r() * 0.12;
    q = B.b((r() - 0.5) * 0.08, 0.13 + i * 0.68, (r() - 0.5) * 0.06, w, h, w * 0.86, WL, { p: q, sd: 'stencil', rot: [0, (r() - 0.5) * 0.12, 0], hp: 80, solid: true });
    for (const x of [-1, 1]) B.b(x * (w / 2 - 0.05), 0.13 + i * 0.68, 0, 0.08, h + 0.02, w * 0.86 + 0.05, WL, { p: q, ...no });
  }
};
D.forklift = B => {
  const b = B.b(0, 0.22, -0.1, 1.0, 0.62, 1.5, 'yellow', { hp: 500, solid: true });
  B.b(0, 0.28, -0.98, 0.98, 0.78, 0.36, 'yellow', { p: b, solid: true, hp: 500 });
  B.b(0, 0.3, -1.165, 0.86, 0.18, 0.02, 'hazard', { p: b, ...no });
  for (const [x, z, d] of [
    [-0.46, 0.48, 0.58],
    [0.46, 0.48, 0.58],
    [-0.42, -0.86, 0.46],
    [0.42, -0.86, 0.46],
  ]) {
    B.b(x, 0, z, 0.2, d, d, '#tyre', { p: b, round: 'x', hp: 200, sf: 'plastic', ...no });
    B.b(x * 1.02, d * 0.24, z, 0.2, d * 0.52, d * 0.52, '#mustard', { p: b, round: 'x', sf: 'metal', ...no });
  }
  const s = B.b(0, 0.84, -0.42, 0.5, 0.14, 0.46, '#black', { p: b, ...no, sf: 'fabric' });
  B.b(0, 0.98, -0.66, 0.48, 0.42, 0.1, '#black', { p: s, rot: [-0.12, 0, 0], ...no, sf: 'fabric' });
  B.b(0, 0.84, 0.28, 0.6, 0.34, 0.2, 'yellow', { p: b, ...no });
  B.b(0, 1.2, 0.12, 0.32, 0.03, 0.32, '#black', { p: b, round: R, rot: [0.6, 0, 0], ...no });
  const C = [
    [-0.45, 0.42],
    [0.45, 0.42],
    [-0.45, -0.8],
    [0.45, -0.8],
  ].map(([x, z]) => B.b(x, 0.84, z, 0.05, 1.18, 0.05, 'steel', { p: b, ...no }));
  B.b(0, 2.02, -0.19, 0.98, 0.04, 1.3, 'steel', { needs: C, min: 2, ...no });
  B.b(0.3, 2.06, -0.7, 0.12, 0.12, 0.12, '#orange', { p: C[3], round: R, sf: 'glass', em: 0.4, ...no });
  for (const x of [-0.3, 0.3]) {
    B.b(x, 0.06, 0.76, 0.08, 2.0, 0.12, 'steel', { p: b, ...no, hp: 400 });
    B.b(x, 0.07, 1.36, 0.12, 0.04, 1.05, MD, { p: b, ...no, hp: 400 });
  }
  B.b(0, 0.34, 0.86, 0.9, 0.42, 0.04, MD, { p: b, ...no });
  for (const y of [1.0, 2.0]) B.b(0, y, 0.76, 0.66, 0.06, 0.06, 'steel', { p: b, ...no });
};
D.trolley = B => {
  const L = [-1, 1].flatMap(x => [-1, 1].map(z => B.b(x * 0.36, 0, z * 0.6, 0.06, 0.16, 0.16, '#tyre', { round: 'x', ...no, sf: 'plastic' }))),
    b = B.b(0, 0.17, 0, 0.8, 0.06, 1.4, PL, { needs: L, min: 2, solid: true });
  for (const x of [-1, 1]) B.b(x * 0.36, 0.23, -0.68, 0.035, 0.75, 0.035, ST, { p: b, round: R, ...no });
  B.b(0, 0.96, -0.68, 0.76, 0.035, 0.035, ST, { p: b, round: 'x', ...no });
  B.b(0.05, 0.23, 0.15, 0.6, 0.34, 0.6, RU, { p: b, solid: true });
};
D.tarpheap = (B, w = 1.6, h = 1.0, d = 1.0) => {
  const a = B.b(0, 0, 0, w, h * 0.86, d, 'tarp', { hp: 200, solid: true });
  B.b(w * 0.04, h * 0.84, 0, w * 0.82, h * 0.16, d * 0.8, 'tarp', { p: a, ...no, rot: [0.03, 0.05, 0.04] });
  B.b(0, 0, 0, w * 1.12, h * 0.12, d * 1.16, 'tarp', { p: a, ...no, rot: [0, 0.03, 0] });
  B.b(-w * 0.2, 0.01, 0, 0.03, h * 0.88, d * 1.02, '#sand', { p: a, ...no, sf: 'fabric' });
  B.b(w * 0.25, 0.01, 0, 0.03, h * 0.88, d * 1.02, '#sand', { p: a, ...no, sf: 'fabric' });
};
/** core oven: brick front with an iron door */
D.coreoven = (B, lamp) => {
  const b = B.b(0, 0, 0.55, 1.7, 2.1, 1.06, 'brick_in', { hp: 1e9, solid: true });
  const f = B.b(0, 0.5, 1.1, 0.9, 0.9, 0.07, MD, { p: b, lamp, hp: 260, ...no });
  B.b(0, 0.505, 1.138, 0.89, 0.89, 0.006, MD, { p: f, f: 'firebox', em: 0.8, ...no });
  B.b(0, 0.34, 1.12, 1.1, 0.08, 0.16, ST, { p: b, ...no });
  B.b(0.66, 1.2, 1.09, 0.2, 0.2, 0.03, MD, { p: b, f: 'gauge', em: 0.1, ...no });
  B.b(-0.3, 2.1, 0.5, 0.26, 0.65, 0.26, GA, { p: b, round: R, ...no });
};
D.hoses = B => {
  B.solid = false;
  const p = B.b(0, 0.1, 0.05, 0.1, 0.1, 0.1, ST, { round: 'z' });
  for (const [r, z] of [
    [0.5, 0.05],
    [0.42, 0.09],
    [0.34, 0.06],
  ])
    B.b(0, 0.15 - r / 2, z, r, r, 0.035, '#rubber', { p, round: 'z', sf: 'plastic' });
};
D.wallfan = B => {
  // extractor in the gable, louvres
  B.solid = false;
  const f = B.b(0, 0, 0.06, 0.9, 0.9, 0.12, ST);
  B.b(0, 0.06, 0.125, 0.78, 0.78, 0.02, '#black', { p: f, round: 'z' });
  for (let i = 0; i < 3; i++) B.b(0, 0.38, 0.14, 0.7, 0.14, 0.02, MD, { p: f, rot: [0.25, 0, i * 1.047 + 0.3] });
  B.b(0, 0.37, 0.15, 0.16, 0.16, 0.05, ST, { p: f, round: 'z' });
};
// ───────────────────────── outdoors
/** street lamp: a steel post, an arm, a lantern that burns orange */
D.pole = (B, lamp, h = 5.6, reach = 1.1, tone = '#orange') => {
  const b = B.b(0, 0, 0, 0.24, 0.55, 0.24, ST, { round: R, hp: 900, solid: true }),
    p = B.b(0, 0.55, 0, 0.11, h - 0.55, 0.11, ST, { p: b, round: R, taper: 0.75, hp: 700, solid: false }),
    a = B.b(0, h - 0.06, reach / 2 - 0.05, 0.06, 0.06, reach, ST, { p, round: 'z', ...no, hp: 200 }),
    k = B.b(0, h - 0.12, reach + 0.12, 0.26, 0.13, 0.62, ST, { p: a, ...no });
  B.b(0, h - 0.165, reach + 0.12, 0.21, 0.05, 0.5, tone, { p: k, em: 9, sf: 'glass', lamp, ...no });
};
/** covered goods wagon, along x */
D.wagon = (B, L = 7.2) => {
  const f = B.b(0, 0.78, 0, L, 0.2, 2.5, MD, { hp: 1e9, solid: true });
  for (const x of [-1, 1]) {
    for (const z of [-0.72, 0.72]) {
      B.b(x * (L / 2 - 1.5), 0.16, z, 0.9, 0.9, 0.13, RU, { p: f, round: 'z', hp: 1e9, ...no });
      B.b(x * (L / 2 - 1.5), 0.47, z * 1.12, 0.28, 0.28, 0.14, MD, { p: f, round: 'z', hp: 1e9, ...no });
      B.b(x * (L / 2 + 0.22), 0.84, z, 0.44, 0.13, 0.13, ST, { p: f, round: 'x', hp: 1e9, ...no });
      B.b(x * (L / 2 + 0.44), 0.7, z, 0.05, 0.4, 0.4, ST, { p: f, round: 'x', hp: 1e9, ...no });
    }
    B.b(x * (L / 2 - 1.5), 0.55, 0, 0.12, 0.12, 1.7, MD, { p: f, round: 'z', hp: 1e9, ...no });
    B.b(x * (L / 2 - 0.02), 0.98, 0, 0.09, 2.2, 2.44, 'boards', { p: f, hp: 160, solid: true });
  }
  const n = 8,
    w = L / n;
  for (const z of [-1, 1])
    for (let i = 0; i < n; i++) {
      const door = i === 3 || i === 4;
      B.b(-L / 2 + w * (i + 0.5), 0.98, z * (door ? 1.27 : 1.2), w - 0.01, 2.2, 0.07, 'boards', { p: f, hp: 90, solid: true, grain: true });
      if (i && !door) B.b(-L / 2 + w * i, 0.98, z * 1.25, 0.09, 2.2, 0.05, ST, { p: f, hp: 200, ...no });
    }
  for (const z of [-1, 1]) B.b(0, 3.12, z * 1.31, w * 4.2, 0.06, 0.05, ST, { p: f, ...no });
  B.b(0, 3.18, 0, L + 0.16, 0.06, 2.62, 'galv', { p: f, hp: 200, solid: true });
  B.b(0, 3.24, 0, L + 0.16, 0.1, 1.5, 'galv', { p: f, hp: 200, ...no });
  B.b(-L / 2 + 1.0, 1.5, 1.243, 1.0, 0.5, 0.008, 'boards', { p: f, f: 'stencil', ...no });
};
/** steel skip full of scrap */
D.skip = (B, seed = 1) => {
  const r = rng(seed * 43),
    c = ['yellow', 'red', 'steel'][seed % 3],
    b = B.b(0, 0.12, 0, 2.3, 0.1, 1.5, c, { hp: 1e9, solid: true });
  for (const z of [-1, 1]) B.b(0, 0.12, z * 0.82, 2.9, 1.12, 0.05, c, { p: b, hp: 400, solid: true });
  for (const x of [-1, 1]) {
    B.b(x * 1.36, 0.1, 0, 0.05, 1.3, 1.6, c, { p: b, rot: [0, 0, -x * 0.32], hp: 400, solid: true });
    B.b(x * 0.8, 0, 0, 0.2, 0.12, 1.5, MD, { p: b, ...no });
  }
  for (const z of [-1, 1]) B.b(0, 1.2, z * 0.84, 2.96, 0.08, 0.1, c, { p: b, ...no });
  const q = B.b(0, 0.22, 0, 2.3, 0.72, 1.5, RU, { p: b, solid: true, hp: 400 });
  for (let i = 0; i < 16; i++) {
    const w = 0.2 + r() * 0.7,
      t = [RU, GA, ST, '#gunmetal', 'red'][(r() * 5) | 0],
      k = r();
    B.b((r() - 0.5) * 1.8, 0.86 + r() * 0.18, (r() - 0.5) * 1.1, w, k < 0.4 ? w * 0.35 : 0.06 + r() * 0.14, k < 0.4 ? w * 0.35 : 0.1 + r() * 0.35, t, { p: q, rot: [r() - 0.5, r() * 3, r() - 0.5], round: k < 0.4 ? 'x' : undefined, sf: 'metal', ...no });
  }
};
/** a heap of scrap: big lumps under, bent sheet and pipe on top */
D.scrap = (B, w = 3, seed = 1) => {
  const r = rng(seed * 47),
    a = B.b(0, 0, 0, w, 0.7, w * 0.7, RU, { hp: 1e9, solid: true, round: R, taper: 0.72 }),
    b = B.b(w * 0.05, 0.62, 0, w * 0.62, 0.55, w * 0.44, RU, { p: a, hp: 1e9, solid: true, round: R, taper: 0.6 });
  for (let i = 0; i < 34; i++) {
    const t = r() * 6.28,
      q = Math.sqrt(r()),
      x = Math.cos(t) * q * w * 0.5,
      z = Math.sin(t) * q * w * 0.36,
      y = 0.95 * (1 - q) + 0.02 + r() * 0.12,
      s = 0.22 + r() * 0.75,
      k = r(),
      c = [RU, RU, GA, ST, '#gunmetal', '#brickred'][(r() * 6) | 0];
    if (k < 0.35) B.b(x, y, z, s, 0.05 + r() * 0.1, 0.05 + r() * 0.1, c, { p: a, round: 'x', rot: [r(), r() * 3, r() - 0.5], sf: 'metal', ...no });
    else if (k < 0.75) B.b(x, y, z, s, 0.025, s * 0.7, c === GA ? 'corrugated' : c, { p: a, rot: [r() * 1.2 - 0.6, r() * 3, r() * 1.2 - 0.6], sf: 'metal', ...no });
    else if (k < 0.9) B.b(x, y, z, s * 0.6, s * 0.4, s * 0.5, c, { p: a, rot: [r(), r() * 3, r()], sf: 'metal', ...no });
    else B.b(x, y, z, 0.6, 0.16, 0.6, '#tyre', { p: a, round: R, rot: [r() - 0.5, 0, r() - 0.5], sf: 'plastic', ...no });
  }
  void b;
};
/** roof on four posts for bicycles */
D.bikeshed = B => {
  const P = [
    [-1.6, -0.8],
    [1.6, -0.8],
    [-1.6, 0.9],
    [1.6, 0.9],
  ].map(([x, z]) => B.b(x, 0, z, 0.07, z < 0 ? 1.95 : 2.2, 0.07, ST, { ...no, hp: 120 }));
  for (const x of [-1.1, 0, 1.1]) B.b(x, 2.08, 0.05, 1.12, 0.035, 2.1, 'galv', { needs: P, min: 2, rot: [-0.145, 0, 0], ...no });
  for (let i = 0; i < 6; i++) B.b(-1.3 + i * 0.52, 0, 0.2, 0.03, 0.62, 0.03, GA, { round: R, ...no });
  B.b(0, 0.6, 0.2, 2.7, 0.03, 0.03, GA, { round: 'x', ...no });
};
/** a pier of the outer wall: brick, on its own foot */
D.pier = (B, h = 6, w = 0.5) => {
  let p = B.b(0, 0, 0.09, w + 0.12, 0.42, 0.18, 'concrete', { hp: 900, solid: true });
  for (let i = 0; i < 6; i++) {
    const k = (h - 0.42) / 6;
    p = B.b(0, 0.42 + i * k, 0.06, w, k, 0.12, 'brick', { p, hp: 500, solid: true, grain: false });
    B.parts[p].wuv = true;
  }
  B.b(0, h, 0.085, w + 0.12, 0.14, 0.17, 'concrete', { p, hp: 300, ...no });
};
export { D };
