// What every building is made of: rooms, walls cut into panels, floors with their hatches. Pure data, no three.js.
// A map lists its rooms and wall lines; materials, splits and splices follow from the rooms on either side, so they always agree.
export const FT = 0.25; // floor slab thickness
const WE = 0.3,
  WI = 0.2,
  eps = 1e-6; // exterior / interior wall thickness (centre lines sit on a 0.5 m grid so the light grid never leaks)
const D = 2.25; // door height
// rooms: min/max on wall centre lines. wall = paint inside, floor = top surface, ceil
export const R = (id, name, level, x0, z0, x1, z1, wall, floor, ceil = 'ceiling', o = {}) => ({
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
export function maker(rooms) {
  const roomAtXZ = (level, x, z) => rooms.find(r => r.level === level && x > r.min[0] && x < r.max[0] && z > r.min[2] && z < r.max[2]);
  // ───────────────────────── openings, absolute positions along the wall
  const door = (id, a, w = 1.25, o = {}) => ({ id, kind: 'door', a, y: 0, w, h: D, ...o });
  const arch = (id, a, w = 2, h = D) => ({ id, kind: 'arch', a, y: 0, w, h });
  const win = (id, a, w, y, h, o) => ({ id, kind: 'window', a, y, w, h, ...o }); // high: true for one that nobody can get at
  const panels = [],
    glass = [],
    hatches = []; // [id, level, x, z], 1.25 m square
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
          openings: mine.map(q => ({ id: q.id, kind: q.kind, x: q.a - p0, y: q.y, w: q.w, h: q.h, ...(q.high && { high: true }) })),
        });
        for (const q of mine) if (q.kind === 'window') glass.push({ opening: q.id });
      }
    }
  }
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
  return { panels, glass, hatches, wall, floors, door, arch, win, roomAt: roomAtXZ };
}
