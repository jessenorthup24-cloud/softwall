// SOFTWALL — the Marlowe Lane house. An original map, generated from room rectangles + wall lines, so materials and splits always agree.
// Pure data, no three.js: can be imported by node (tools/house_check.mjs validates it).
import { buildProps } from './props.js';
export const FT = 0.25; // floor slab thickness
const WE = 0.3,
  WI = 0.2,
  eps = 1e-6; // exterior / interior wall thickness (centre lines sit on a 0.5 m grid so the light grid never leaks)
const D = 2.25; // door height
// ───────────────────────── rooms (min/max on wall centre lines). wall = paint inside, floor = top surface, ceil
const R = (id, name, level, x0, z0, x1, z1, wall, floor, ceil = 'ceiling', o = {}) => ({
  id,
  name,
  level,
  min: [x0, level * 3, z0],
  max: [x1, level * 3 + 2.75, z1],
  wall,
  floor,
  ceil,
  ...o,
});
export const rooms = [
  R('boiler', 'Boiler Room', -1, -9, -6.5, -4, 0, 'concrete', 'concrete_floor', 'ceiling_joist'),
  R('workshop', 'Workshop', -1, -4, -6.5, 3, 0, 'paint_slate', 'concrete_floor', 'ceiling_joist'),
  R('rec', 'Rec Room', -1, -9, 0, -2.5, 6.5, 'wood_panel', 'carpet', 'ceiling'),
  R('bhall', 'Cellar Hall', -1, -2.5, 0, 3, 6.5, 'plaster', 'concrete_floor', 'ceiling'),
  R('living', 'Living Room', 0, -9, 0, -2.5, 6.5, 'wallpaper_green', 'wood_floor'),
  R('kitchen', 'Kitchen', 0, -9, -6.5, -4, 0, 'paint_sand', 'tile_kitchen'),
  R('dining', 'Dining Room', 0, -4, -6.5, 0.5, -1.5, 'paint_terracotta', 'wood_floor'),
  R('passage', 'Hall', 0, -4, -1.5, -2.5, 0, 'wallpaper_stripe', 'wood_floor'),
  R('hall', 'Hall', 0, -2.5, -1.5, 3, 6.5, 'wallpaper_stripe', 'wood_floor'),
  R('pantry', 'Pantry', 0, 0.5, -6.5, 3, -1.5, 'paint_butter', 'tile_kitchen'),
  R('laundry', 'Laundry', 0, 3, -6.5, 6.5, 0, 'tile_wall', 'tile_bath'),
  R('mud', 'Mud Room', 0, 6.5, -6.5, 9, 0, 'paint_olive', 'tile_bath'),
  R('garage', 'Garage', 0, 3, 0, 9, 6.5, 'plaster', 'concrete_floor', 'ceiling_joist'),
  R('master', 'Master Bedroom', 1, -9, 0, -2.5, 6.5, 'wallpaper_rose', 'carpet'),
  R('kids', 'Kids Room', 1, -9, -6.5, -4, 0, 'wallpaper_kids', 'wood_floor'),
  R('bath', 'Bathroom', 1, -4, -6.5, 0.5, -1.5, 'tile_wall', 'tile_bath'),
  R('landing_w', 'Landing', 1, -4, -1.5, -2.5, 0, 'wallpaper_stripe', 'wood_floor'),
  R('landing', 'Landing', 1, -2.5, -1.5, 3, 6.5, 'wallpaper_stripe', 'wood_floor'),
  R('dressing', 'Dressing Room', 1, 0.5, -6.5, 3, -1.5, 'paint_lilac', 'carpet'),
  R('study', 'Study', 1, 3, -6.5, 9, 0, 'paint_teal', 'wood_floor'),
  R('terrace', 'Terrace', 1, 3, 0, 9, 6.5, 'siding', 'deck', 'ceiling', { outdoor: true }),
];
const roomAtXZ = (level, x, z) => rooms.find(r => r.level === level && x > r.min[0] && x < r.max[0] && z > r.min[2] && z < r.max[2]);
// ───────────────────────── openings, absolute positions along the wall
const door = (id, a, w = 1.25, o = {}) => ({ id, kind: 'door', a, y: 0, w, h: D, ...o });
const arch = (id, a, w = 2, h = D) => ({ id, kind: 'arch', a, y: 0, w, h });
const win = (id, a, w, y, h) => ({ id, kind: 'window', a, y, w, h });
const panels = [],
  glass = [];
/* axis 'x': wall runs along +X at z=c, side A faces +Z (south). axis 'z': runs along +Z at x=c, side A faces -X (west). */
function wall(axis, level, c, a0, a1, o = {}) {
  const ops = (o.ops || []).slice().sort((p, q) => p.a - q.a),
    y = o.y ?? level * 3,
    type = o.type || 'soft',
    h = o.h ?? (type === 'soft' ? 2.75 : 3);
  const at = (s, m) => (axis === 'x' ? roomAtXZ(level, m, c + s * 0.2) : roomAtXZ(level, c + s * 0.2, m));
  const A = m => o.A || at(axis === 'x' ? 1 : -1, m)?.wall || o.out || 'brick',
    B = m => o.B || at(axis === 'x' ? -1 : 1, m)?.wall || o.out || 'brick';
  // forced cuts where the material changes
  const cuts = [a0];
  for (let m = a0 + 0.25; m < a1 - eps; m += 0.25) if (A(m - 0.1) !== A(m + 0.1) || B(m - 0.1) !== B(m + 0.1)) cuts.push(m);
  cuts.push(a1);
  const idb = o.id || `${axis}${level}_${c}`;
  for (let i = 0; i + 1 < cuts.length; i++) {
    const s = cuts[i],
      e = cuts[i + 1],
      ok = m => !ops.some(q => m > q.a - 0.25 + eps && m < q.a + q.w + 0.25 - eps),
      n = Math.round((e - s) / 0.25);
    // dynamic programming: fewest panels, then even lengths
    const best = Array(n + 1).fill(null);
    best[0] = { c: 0, p: -1 };
    for (let j = 1; j <= n; j++)
      for (let k = Math.max(0, j - 16); k < j; k++) {
        if (!best[k] || (j < n && !ok(s + j * 0.25))) continue;
        const L = (j - k) * 0.25,
          cost = best[k].c + 100 + (L - 3) ** 2 + (L < 1 ? 60 : 0);
        if (!best[j] || cost < best[j].c) best[j] = { c: cost, p: k };
      }
    const pts = [];
    for (let j = n; j >= 0; j = best[j].p) {
      pts.push(s + j * 0.25);
      if (j === 0) break;
    }
    pts.reverse();
    for (let k = 0; k + 1 < pts.length; k++) {
      const p0 = pts[k],
        p1 = pts[k + 1],
        mid = (p0 + p1) / 2,
        mine = ops.filter(q => q.a >= p0 - eps && q.a + q.w <= p1 + eps);
      panels.push({
        id: `w_${idb}_${panels.length}`,
        kind: 'wall',
        origin: axis === 'x' ? [p0, y, c] : [c, y, p0],
        u: axis === 'x' ? [1, 0, 0] : [0, 0, 1],
        v: [0, 1, 0],
        w: p1 - p0,
        h,
        t: o.t ?? (type === 'soft' ? WI : WE),
        type,
        level,
        matA: A(mid),
        matB: B(mid),
        openings: mine.map(q => ({ id: q.id, kind: q.kind, x: q.a - p0, y: q.y, w: q.w, h: q.h })),
      });
      for (const q of mine) if (q.kind === 'window') glass.push({ opening: q.id });
    }
  }
}
const ext = 'exterior',
  con = 'concrete';
// ───────────────────────── GROUND FLOOR
wall('x', 0, 6.5, -9, 3, {
  type: ext,
  out: 'brick',
  ops: [
    win('win_living_s1', -8.25, 1.75, 0.25, 2.25),
    win('win_living_s2', -5, 1.75, 0.25, 2.25),
    win('win_hall_s1', -2.0, 0.75, 1, 1.25),
    door('door_front', -0.75),
    win('win_hall_s2', 1.25, 1.25, 1, 1.25),
  ],
});
wall('x', 0, 6.5, 3, 4, { type: ext });
wall('x', 0, 6.5, 8, 9, { type: ext });
wall('x', 0, 6.5, 4, 8, { id: 'garage_door', type: 'soft', h: 2.5, A: 'garage_door', B: 'garage_door' });
wall('x', 0, 6.5, 4, 8, { id: 'garage_head', type: ext, y: 2.5, h: 0.5 });
wall('x', 0, -6.5, -9, 9, {
  type: ext,
  ops: [
    win('win_kitchen_n', -7.5, 2, 1, 1.25),
    door('door_patio', -2.5, 2),
    win('win_pantry_n', 1.25, 1, 1.25, 1),
    win('win_laundry_n', 4, 1.5, 1, 1.25),
    win('win_mud_n', 7.25, 1, 1.25, 1),
  ],
});
wall('z', 0, -9, -6.5, 6.5, {
  type: ext,
  ops: [win('win_kitchen_w', -4.5, 2, 1, 1.25), win('win_living_w1', 0.75, 1.25, 0.5, 2), win('win_living_w2', 4.75, 1.25, 0.5, 2)],
});
wall('z', 0, 9, -6.5, 6.5, { type: ext, ops: [door('door_mud_e', -5.75), win('win_garage_e', 2, 1.5, 1.25, 1)] });
wall('x', 0, 0, -9, -2.5, { ops: [door('door_kitchen_living', -6.5)] });
wall('z', 0, -4, -6.5, 0, { ops: [arch('arch_kitchen_dining', -5), door('door_kitchen_hall', -1.25, 1)] });
wall('x', 0, -1.5, -4, 3, { ops: [door('door_dining_hall', -1.75), door('door_pantry_hall', 1.25, 1)] });
wall('z', 0, 0.5, -6.5, -1.5, {});
wall('z', 0, -2.5, 0, 6.5, { ops: [arch('arch_living_hall', 1.25)] });
wall('z', 0, 3, -6.5, 1, { ops: [door('door_pantry_laundry', -5.25), door('door_hall_laundry', -1.25, 1)] });
wall('z', 0, 3, 1, 6.5, { id: 'z0_3v', h: 3, ops: [door('door_hall_garage', 5.25, 1)] }); // full height: it faces the double-height stairwell
wall('z', 0, 6.5, -6.5, 0, { ops: [door('door_laundry_mud', -1.25, 1)] });
wall('x', 0, 0, 3, 9, { ops: [door('door_laundry_garage', 4), door('door_mud_garage', 7.25)] });
// stepped half wall beside the main stair
for (let i = 0; i < 4; i++)
  wall('z', 0, 1.5, 1 + i, 2 + i, { id: 'stairwall' + i, h: [2.75, 2.25, 1.5, 0.75][i], A: 'wallpaper_stripe', B: 'wallpaper_stripe' });
// ───────────────────────── UPPER FLOOR
wall('x', 1, 6.5, -9, 3, {
  type: ext,
  out: 'siding',
  ops: [win('win_master_s1', -8.25, 1.75, 0.5, 2), win('win_master_s2', -5, 1.75, 0.5, 2), win('win_landing_s', -1.25, 3, 0.5, 2)],
});
wall('x', 1, -6.5, -9, 9, {
  type: ext,
  out: 'siding',
  ops: [
    win('win_kids_n', -7.5, 2, 1, 1.25),
    win('win_bath_n', -2.25, 1, 1.25, 1),
    win('win_dressing_n', 1.25, 1, 1.25, 1),
    win('win_study_n1', 4, 1.5, 1, 1.25),
    win('win_study_n2', 6.75, 1.5, 1, 1.25),
  ],
});
wall('z', 1, -9, -6.5, 6.5, {
  type: ext,
  out: 'siding',
  ops: [win('win_kids_w', -4.5, 2, 1, 1.25), win('win_master_w1', 0.75, 1.25, 0.75, 1.75), win('win_master_w2', 4.75, 1.25, 0.75, 1.75)],
});
wall('z', 1, 9, -6.5, 0, { type: ext, out: 'siding', ops: [win('win_study_e', -4.25, 2, 1, 1.25)] });
wall('x', 1, 0, 3, 9, { type: ext, out: 'siding', ops: [door('door_terrace', 5, 2), win('win_study_s', 7.5, 1, 1, 1.25)] });
wall('z', 1, 3, 0, 6.5, { type: ext, out: 'siding', ops: [win('win_landing_e', 2, 2, 1, 1.25)] });
wall('x', 1, 6.5, 3, 9, { id: 'parapet_s', type: ext, h: 1, A: 'siding', B: 'siding' });
wall('z', 1, 9, 2.25, 6.5, { id: 'parapet_e', type: ext, h: 1, A: 'siding', B: 'siding' });
wall('z', 1, 9, 0, 0.75, { id: 'parapet_e0', type: ext, h: 1, A: 'siding', B: 'siding' });
wall('x', 1, 0, -9, -2.5, { ops: [door('door_kids_master', -6)] });
wall('z', 1, -4, -6.5, 0, { ops: [door('door_kids_landing', -1.25, 1)] });
wall('x', 1, -1.5, -4, 3, { ops: [door('door_bath', -1.75), door('door_dressing', 1.25, 1)] });
wall('z', 1, 0.5, -6.5, -1.5, { ops: [door('door_bath_dressing', -3.5, 1)] });
wall('z', 1, -2.5, 0, 6.5, { ops: [door('door_master', 1.25)] });
wall('z', 1, 3, -6.5, 0, { ops: [door('door_dressing_study', -5.25), door('door_landing_study', -1.25, 1)] });
// ───────────────────────── BASEMENT
const well = { x0: -8.5, x1: -3, z0: -8, z1: -6.5 },
  well2 = { x0: -0.25, x1: 5.25, z0: -8, z1: -6.5 }; // garden steps, straight down to the workshop
wall('x', -1, -6.5, -9, 3, { type: con, out: 'concrete', ops: [door('door_cellar', -8.25), door('door_garden', 0)] });
wall('x', -1, 6.5, -9, 3, { type: con, out: 'concrete' });
wall('z', -1, -9, -6.5, 6.5, { type: con, out: 'concrete' });
wall('z', -1, 3, -6.5, 6.5, { type: con, out: 'concrete' });
wall('x', -1, -8, well.x0, well.x1, { id: 'well_n', type: con, out: 'concrete' });
wall('z', -1, well.x0, -8, -6.5, { id: 'well_w', type: con, out: 'concrete' });
wall('x', -1, -8, well2.x0, well2.x1, { id: 'well2_n', type: con, out: 'concrete' });
wall('z', -1, well2.x0, -8, -6.5, { id: 'well2_w', type: con, out: 'concrete' });
wall('x', -1, -6.5, 3, well2.x1, { id: 'well2_s', type: con, out: 'concrete' });
wall('z', -1, -4, -6.5, 0, { ops: [door('door_boiler_workshop', -5)] });
wall('x', -1, 0, -9, 3, { ops: [door('door_boiler_rec', -6.5), door('door_workshop_hall', -1.75)] });
wall('z', -1, -2.5, 0, 6.5, { ops: [door('door_rec_hall', 3)] });
wall('z', -1, 1.5, 1, 5, { id: 'bstair', A: 'plaster', B: 'plaster' });
wall('x', -1, 1, 1.5, 3, { id: 'bstair_n', A: 'plaster', B: 'plaster' });
// ───────────────────────── FLOORS (u=+X, v=+Z: side A = ceiling below, side B = walkable top)
const stairHole = [1.5, 1, 3, 5],
  voidHole = [-0.5, 1, 3, 6.5];
const hatches = [
  ['hatch_dining', 0, -3.25, -3.25],
  ['hatch_living', 0, -4.75, 4.0],
  ['hatch_kitchen', 0, -5.75, -2.25],
  ['hatch_kids', 1, -8.25, -4.75],
  ['hatch_bath', 1, -1.0, -3.25],
  ['hatch_master', 1, -7.25, 1.25],
  ['hatch_study', 1, 4.0, -4.75],
];
const inR = (r, x, z) => x > r[0] && x < r[2] && z > r[1] && z < r[3];
function floors(level, y, type, x0, z0, x1, z1, hole, o = {}) {
  const xs = new Set([x0, x1]),
    zs = new Set([z0, z1]),
    add = (a, b, c, d) => {
      for (const v of [a, c]) if (v > x0 && v < x1) xs.add(v);
      for (const v of [b, d]) if (v > z0 && v < z1) zs.add(v);
    };
  for (const r of rooms) if (r.level === level) add(r.min[0], r.min[2], r.max[0], r.max[2]);
  if (hole) add(...hole);
  if (o.split) for (const s of o.split) add(...s);
  const X = [...xs].sort((a, b) => a - b),
    Z = [...zs].sort((a, b) => a - b),
    used = {},
    lab = (i, j) => {
      const mx = (X[i] + X[i + 1]) / 2,
        mz = (Z[j] + Z[j + 1]) / 2;
      if (hole && inR(hole, mx, mz)) return null;
      return roomAtXZ(level, mx, mz)?.id || 'x';
    };
  for (let j = 0; j + 1 < Z.length; j++)
    for (let i = 0; i + 1 < X.length; i++) {
      const L = lab(i, j);
      if (!L || used[i + ',' + j]) continue;
      let i1 = i + 1,
        j1 = j + 1;
      while (i1 + 1 < X.length && lab(i1, j) === L && !used[i1 + ',' + j]) i1++;
      grow: while (j1 + 1 < Z.length) {
        for (let k = i; k < i1; k++) if (lab(k, j1) !== L || used[k + ',' + j1]) break grow;
        j1++;
      }
      for (let a = i; a < i1; a++) for (let b = j; b < j1; b++) used[a + ',' + b] = 1;
      const w = X[i1] - X[i],
        h = Z[j1] - Z[j],
        nx = Math.ceil(w / 4),
        nz = Math.ceil(h / 4),
        q = v => Math.round(v * 2) / 2,
        top = rooms.find(r => r.id === L),
        hs = hatches.filter(t => t[1] === level && !o.noHatch);
      const cutsX = Array.from({ length: nx + 1 }, (_, k) => X[i] + (k === nx ? w : q((w * k) / nx))),
        cutsZ = Array.from({ length: nz + 1 }, (_, k) => Z[j] + (k === nz ? h : q((h * k) / nz)));
      for (let a = 0; a < nx; a++)
        for (let b = 0; b < nz; b++) {
          const px = cutsX[a],
            pz = cutsZ[b],
            pw = cutsX[a + 1] - px,
            ph = cutsZ[b + 1] - pz,
            below = roomAtXZ(level - 1, px + pw / 2, pz + ph / 2);
          panels.push({
            id: `f_${level}_${L}_${panels.length}`,
            kind: type === 'roof' ? 'roof' : 'floor',
            origin: [px, y - FT / 2, pz],
            u: [1, 0, 0],
            v: [0, 0, 1],
            w: pw,
            h: ph,
            t: FT,
            type,
            level,
            matA: o.A || below?.ceil || 'ceiling',
            matB: o.B || top?.floor || 'concrete_floor',
            openings: hs
              .filter(t => t[2] >= px && t[2] + 1.25 <= px + pw && t[3] >= pz && t[3] + 1.25 <= pz + ph)
              .map(t => ({ id: t[0], kind: 'hatch', x: t[2] - px, y: t[3] - pz, w: 1.25, h: 1.25 })),
          });
        }
    }
}
floors(-1, -3, 'ground', -9, -6.5, 3, 6.5, null, { noHatch: true });
floors(-1.5, -3, 'ground', well.x0, well.z0, well.x1, well.z1, null, { B: 'concrete_floor', A: 'concrete', noHatch: true });
floors(-1.5, -3, 'ground', well2.x0, well2.z0, well2.x1, well2.z1, null, { B: 'concrete_floor', A: 'concrete', noHatch: true });
floors(0, 0, 'floor', -9, -6.5, 3, 6.5, stairHole);
floors(0, 0, 'ground', 3, -6.5, 9, 6.5, null, { noHatch: true });
floors(1, 3, 'floor', -9, -6.5, 3, 6.5, voidHole);
floors(1, 3, 'floor', 3, -6.5, 9, 6.5, null);
floors(1.5, 3, 'floor', 9, 0.5, 11, 2.5, null, { A: 'deck', B: 'deck', noHatch: true });
floors(2, 6, 'floor', -9, -6.5, 3, 6.5, null, {
  A: 'ceiling',
  B: 'insulation',
  noHatch: true,
  split: [
    [-9, 0, -2.5, 6.5],
    [-4, -6.5, 0.5, 0],
  ],
});
floors(2, 6, 'roof', 3, -6.5, 9, 0, null, { A: 'ceiling', B: 'roof_flat', noHatch: true });
wall('x', 2, -6.5, 3, 9, { id: 'top_n', type: ext, y: 6, h: 0.5, A: 'siding', B: 'siding' });
wall('x', 2, 0, 3, 9, { id: 'top_s', type: ext, y: 6, h: 0.5, A: 'siding', B: 'siding' });
wall('z', 2, 9, -6.5, 0, { id: 'top_e', type: ext, y: 6, h: 0.5, A: 'siding', B: 'siding' });
// ───────────────────────── PITCHED ROOF: ridge along Z at x=-3. eaves at x=-9.5 / 3.5. slope length 7.5 over 6.5 m
const RUN = 6.5,
  SL = 7.5,
  RISE = Math.sqrt(SL * SL - RUN * RUN),
  cs = RUN / SL,
  sn = RISE / SL,
  RT = 0.25,
  ridgeX = -3,
  eaveY = 6.0 - (0.5 * sn) / cs + RT / 2 / cs; // underside touches the wall tops
export const roofInfo = { ridgeX, ridgeY: eaveY + RISE, eaveY, slope: Math.asin(sn), z0: -7, z1: 7, x0: -9.5, x1: 3.5 };
for (let k = 0; k < 4; k++)
  for (const [s0, s1] of [
    [0, 4],
    [4, 7.5],
  ]) {
    // west slope: v climbs +X, u=+Z: n = (0,0,1)x(cs,sn,0) = (-sn,cs,0) -> side A = tiles outside
    panels.push({
      id: `roof_w_${k}_${s0}`,
      kind: 'roof',
      origin: [-9.5 + cs * s0, eaveY + sn * s0, -7 + k * 3.5],
      u: [0, 0, 1],
      v: [cs, sn, 0],
      w: 3.5,
      h: s1 - s0,
      t: RT,
      type: 'roof',
      level: 2,
      matA: 'roof_tiles',
      matB: 'rafter',
      openings: [],
    });
    // east slope: v climbs -X, u=-Z: n = (sn,cs,0)
    panels.push({
      id: `roof_e_${k}_${s0}`,
      kind: 'roof',
      origin: [3.5 - cs * s0, eaveY + sn * s0, 7 - k * 3.5],
      u: [0, 0, -1],
      v: [-cs, sn, 0],
      w: 3.5,
      h: s1 - s0,
      t: RT,
      type: 'roof',
      level: 2,
      matA: 'roof_tiles',
      matB: 'rafter',
      openings: [],
    });
  }
// ───────────────────────── STAIRS (walkable ramps, 3 m rise over 4 m)
const stairs = [
  { id: 'main', from: [2.25, 0, 5], to: [2.25, 3, 1], w: 1.5, dir: [0, -1], mat: 'wood_dark' },
  { id: 'basement', from: [2.25, -3, 5], to: [2.25, 0, 1], w: 1.5, dir: [0, -1], mat: 'wood_light' },
  { id: 'cellar', from: [-7, -3, -7.25], to: [-3, 0, -7.25], w: 1.5, dir: [1, 0], mat: 'concrete' },
  { id: 'garden', from: [1.25, -3, -7.25], to: [5.25, 0, -7.25], w: 1.5, dir: [1, 0], mat: 'concrete' },
  { id: 'terrace', from: [10, 0, -3.5], to: [10, 3, 0.5], w: 1.5, dir: [0, 1], mat: 'deck' },
];
// ───────────────────────── YARD collision boxes. {id,min,max,surface}
const S = (id, x0, y0, z0, x1, y1, z1, surface = 'wood') => ({ id, min: [x0, y0, z0], max: [x1, y1, z1], surface });
export const YARD = { x: 22, z: 21 };
const solids = [
  // only the edge of the map is unbreakable: a neighbour's tall hedge 2 m behind the fence. Everything else outdoors is a prop (yard.js)
  S('bound_w', -24.6, 0, -24, -24, 3.2, 27.2, 'grass'),
  S('bound_e', 24, 0, -24, 24.6, 3.2, 27.2, 'grass'),
  S('bound_n', -24.6, 0, -23.6, 24.6, 3.2, -23, 'grass'),
  S('bound_s', -24.6, 0, 26.6, 24.6, 3.2, 27.2, 'grass'),
];
// ───────────────────────── SITES / SPAWNS
const sites = [
  {
    id: 'upper',
    name: 'Bedrooms',
    rooms: ['master', 'kids'],
    level: 1,
    plant: [
      [-4.0, 3, 5.0],
      [-5.0, 3, -5.0],
    ],
    defend: [
      [-3.25, 3, 3.75],
      [-8.2, 3, 5.6],
      [-8.25, 3, -5.5],
      [-4.75, 3, -2.25],
      [-3.25, 3, -0.75],
      [-1.5, 3, 4.5],
      [0.0, 3, -0.5],
      [-6.5, 3, 0.75],
    ],
  },
  {
    id: 'ground',
    name: 'Kitchen & Dining',
    rooms: ['kitchen', 'dining'],
    level: 0,
    plant: [
      [-5.0, 0, -5.4],
      [-0.5, 0, -5.4],
    ],
    defend: [
      [-4.6, 0, -2.2],
      [-8.0, 0, -0.6],
      [-3.4, 0, -2.2],
      [-0.1, 0, -2.2],
      [1.75, 0, -3.0],
      [-3.25, 0, -0.75],
      [-7.75, 0, 1.0],
      [0.5, 0, -0.6],
    ],
  },
  {
    id: 'cellar',
    name: 'Workshop & Rec Room',
    rooms: ['workshop', 'rec'],
    level: -1,
    plant: [
      [1.75, -3, -5.0],
      [-7.5, -3, 5.25],
    ],
    defend: [
      [-3.25, -3, -0.75],
      [2.25, -3, -1.0],
      [-3.25, -3, -5.75],
      [-8.25, -3, 0.75],
      [-3.25, -3, 5.75],
      [-5.0, -3, -1.0],
      [0.5, -3, 0.75],
      [-1.75, -3, 5.75],
    ],
  },
];
const face = (x, z) => Math.atan2(x, z); // yaw that looks at the house centre from (x,z)
const spawns = {
  attack: [
    { name: 'Street', pos: [-1.6, 0, 16.3], yaw: 0.06 },
    { name: 'Back Garden', pos: [-1.6, 0, -18.2], yaw: Math.PI - 0.02 },
    { name: 'Side Garden', pos: [-18.6, 0, 1.4], yaw: -Math.PI / 2 },
    { name: 'East Drive', pos: [17.4, 0, 0.4], yaw: Math.PI / 2 },
  ],
  defend: [
    { pos: [-1.5, 0, 3], yaw: 0 },
    { pos: [-1.0, 0, 0.75], yaw: Math.PI },
    { pos: [0.5, 0, 4], yaw: 0 },
    { pos: [-6, 0, 2.0], yaw: 0 },
    { pos: [-3.25, 0, -0.75], yaw: 0 },
  ],
};
const drone = [
  { pos: [0.5, 0, 14.5], yaw: 0 },
  { pos: [-1.5, 0, -13], yaw: Math.PI },
  { pos: [-14, 0, -2], yaw: -Math.PI / 2 },
  { pos: [12.5, 0, 0], yaw: Math.PI / 2 },
];
const { props, lamps } = buildProps({ rooms, stairs, panels, roof: roofInfo });
export const layout = {
  name: 'Marlowe Lane',
  bounds: { min: [-22, -3.25, -21], max: [22, 10.5, 21] },
  footprint: { min: [-9.15, -6.65], max: [9.15, 6.65] }, // the house on the ground plane
  groundHoles: [
    { min: [-9, -6.5], max: [3, 6.5] },
    { min: [well.x0, well.z0], max: [well.x1, well.z1] },
    { min: [well2.x0, well2.z0], max: [well2.x1, well2.z1] },
  ], // no earth at y=0 here: basement and the two wells
  levels: [
    { id: -1, y: -3, h: 2.75 },
    { id: 0, y: 0, h: 2.75 },
    { id: 1, y: 3, h: 2.75 },
  ],
  panels,
  stairs,
  rooms,
  sites,
  spawns,
  lamps,
  props,
  glass,
  drone,
  solids,
};
