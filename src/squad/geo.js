// Floors, rooms, stairs and hatches as the order code sees them.
import { G } from '../core/ctx.js';
const L = () => G.world.layout;
export const levelAt = y => {
  let b = L().levels[0];
  for (const l of L().levels) if (Math.abs(l.y - y) < Math.abs(b.y - y)) b = l;
  return b.id;
};
export const levelY = id => L().levels.find(l => l.id === id)?.y ?? 0;
export const levelName = id => ({ '-1': 'Cellar', 0: 'Ground', 1: 'Upstairs' })[id] || 'Floor ' + id;
export function roomAt(x, z, l) {
  for (const r of L().rooms) if (r.level === l && x >= r.min[0] && x < r.max[0] && z >= r.min[2] && z < r.max[2]) return r;
  return null;
}
// stairs as the board sees them: which end you walk into on a given floor
export const stairs = () => {
  const S = L();
  S._ps ||= S.stairs.map(s => {
    const len = Math.hypot(s.to[0] - s.from[0], s.to[2] - s.from[2]);
    return { id: s.id, w: s.w, len, dir: s.dir, from: s.from, to: s.to, lo: levelAt(s.from[1]), hi: levelAt(s.to[1]) };
  });
  return S._ps;
};
// 0..len along the stair and distance off its centre line
export const onStair = (s, x, z) => {
  const dx = x - s.from[0],
    dz = z - s.from[2];
  return [dx * s.dir[0] + dz * s.dir[1], Math.abs(dx * s.dir[1] - dz * s.dir[0])];
};
export const stairEnd = (s, top, out = 0.55) => {
  const e = top ? s.to : s.from,
    k = top ? out : -out;
  return { x: e[0] + s.dir[0] * k, z: e[2] + s.dir[1] * k, l: top ? s.hi : s.lo };
};
export const hatches = l => {
  const S = L(),
    r = [];
  for (const p of S.panels)
    for (const o of p.openings || [])
      if (o.kind === 'hatch' && levelAt(p.origin[1]) === l) {
        const u = o.x + o.w / 2,
          v = o.y + o.h / 2;
        r.push({ id: o.id, x: p.origin[0] + p.u[0] * u + p.v[0] * v, z: p.origin[2] + p.u[2] * u + p.v[2] * v, w: o.w, h: o.h, y: p.origin[1] });
      }
  return r;
};
const cache = new Map();
