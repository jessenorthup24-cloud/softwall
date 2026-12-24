// The house on the whiteboard: every floor as cached marker strokes, plus the board <-> world mapping.
import { G } from '../core/ctx.js';
import { stroke, text, ring, smooth, width, seed } from './pen.js';
const L = () => G.world.layout;
export const INK = '#24262b',
  BLUE = '#2b6cb8',
  ORANGE = '#e2560c',
  GREY = '#a9a89f';
// the yard beyond the house is squeezed so spawn points fit without shrinking the rooms
const LO = [-10.4, -8.5],
  HI = [11.2, 7.9],
  SQ = 0.045;
const sq = (v, lo, hi) => (v < lo ? lo + (v - lo) * SQ : v > hi ? hi + (v - hi) * SQ : v),
  un = (v, lo, hi) => (v < lo ? lo + (v - lo) / SQ : v > hi ? hi + (v - hi) / SQ : v);
export const bx = x => sq(x, LO[0], HI[0]),
  bz = z => sq(z, LO[1], HI[1]),
  wx = x => un(x, LO[0], HI[0]),
  wz = z => un(z, LO[1], HI[1]);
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
export function layers(level, site) {
  const Z = G.rescue?.on ? G.rescue : null,
    key = level + '|' + site?.id + (Z ? '|out' + Z.exit.i : '');
  if (cache.has(key)) return cache.get(key);
  seed(91 + level * 7);
  const S = L(),
    y = levelY(level),
    out = [],
    add = (c, w, o = {}) => {
      const l = { p: new Path2D(), c, w, ...o };
      out.push(l);
      return l.p;
    };
  // rooms that hold the site: orange hatching, plant marks
  const rooms = S.rooms.filter(r => r.level === level),
    inSite = rooms.filter(r => site?.rooms.includes(r.id));
  if (inSite.length) {
    const h = add(ORANGE, 1.5, { a: 0.42 });
    for (const r of inSite) {
      const [x0, , z0] = r.min,
        [x1, , z1] = r.max,
        m = 0.28;
      for (let c = x0 + z0 + 0.7; c < x1 + z1; c += 0.62) {
        const xa = Math.max(x0 + m, c - z1 + m),
          xb = Math.min(x1 - m, c - z0 - m);
        if (xb - xa > 0.25) stroke(h, xa, c - xa, xb, c - xb, 0.03, 0.09);
      }
    }
    const x = add(ORANGE, 2.6);
    for (const q of Z ? [] : site.plant)
      if (levelAt(q[1]) === level) {
        ring(x, q[0], q[2], 0.42);
        stroke(x, q[0] - 0.2, q[2] - 0.2, q[0] + 0.2, q[2] + 0.2, 0.02, 0.03);
        stroke(x, q[0] + 0.2, q[2] - 0.2, q[0] - 0.2, q[2] + 0.2, 0.02, 0.03);
      }
  }
  // big furniture, faint, so a route round the bed makes sense
  const f = add('#8b8a82', 1, { a: 0.42 });
  for (const p of S.props || []) {
    if (
      Math.abs(p.pos[1] - y) > 0.4 ||
      !S.rooms.some(
        r =>
          r.level === level && p.pos[0] > r.min[0] + 0.25 && p.pos[0] < r.max[0] - 0.25 && p.pos[2] > r.min[2] + 0.25 && p.pos[2] < r.max[2] - 0.25,
      )
    )
      continue;
    let hx = 0,
      hz = 0,
      top = 0;
    for (const t of p.parts) {
      if (t.solid === false) continue;
      hx = Math.max(hx, Math.abs(t.p[0]) + t.s[0] / 2);
      hz = Math.max(hz, Math.abs(t.p[2]) + t.s[2] / 2);
      top = Math.max(top, t.p[1] + t.s[1] / 2);
    }
    if (Math.max(hx, hz) < 0.45 || Math.min(hx, hz) < 0.14 || Math.max(hx, hz) > 2.6 || top < 0.35) continue;
    const c = Math.cos(p.yaw || 0),
      s = Math.sin(p.yaw || 0),
      q = [
        [-hx, -hz],
        [hx, -hz],
        [hx, hz],
        [-hx, hz],
      ].map(([a, b]) => [p.pos[0] + a * c + b * s, p.pos[2] - a * s + b * c]);
    if (q.some(([a, b]) => a < LO[0] || a > HI[0] || b < LO[1] || b > HI[1])) continue;
    for (let i = 0; i < 4; i++) stroke(f, ...q[i], ...q[(i + 1) % 4], 0.015, 0.02);
  }
  // hatches: a dashed square with a cross
  const hs = hatches(level);
  if (hs.length) {
    const h = add('#7c5a34', 1.4, { dash: [0.16, 0.13] }),
      h2 = add('#7c5a34', 1);
    for (const q of hs) {
      const a = q.w / 2,
        b = q.h / 2;
      stroke(h, q.x - a, q.z - b, q.x + a, q.z - b, 0.01, 0);
      stroke(h, q.x + a, q.z - b, q.x + a, q.z + b, 0.01, 0);
      stroke(h, q.x + a, q.z + b, q.x - a, q.z + b, 0.01, 0);
      stroke(h, q.x - a, q.z + b, q.x - a, q.z - b, 0.01, 0);
      stroke(h2, q.x, q.z - b * 0.45, q.x, q.z + b * 0.5, 0.01, 0);
      stroke(h2, q.x, q.z + b * 0.5, q.x - a * 0.35, q.z + b * 0.12, 0.01, 0);
      stroke(h2, q.x, q.z + b * 0.5, q.x + a * 0.35, q.z + b * 0.12, 0.01, 0);
    }
  }
  // stairs: treads and an arrow that says where they go
  const st = add('#55575c', 1.2),
    ar = add(BLUE, 2.4),
    lab = [];
  for (const s of stairs()) {
    if (s.lo !== level && s.hi !== level) continue;
    const nx = -s.dir[1],
      nz = s.dir[0],
      hw = s.w / 2 - 0.06,
      at = u => [s.from[0] + s.dir[0] * u, s.from[2] + s.dir[1] * u],
      two = stairs().some(q => q !== s && Math.hypot(q.from[0] - s.from[0], q.from[2] - s.from[2]) < 0.5 && (q.lo === level || q.hi === level)),
      up = s.lo === level;
    // on the ground floor two flights share one footprint: each gets its own half
    const u0 = two && !up ? s.len / 2 + 0.12 : 0,
      u1 = two && up ? s.len / 2 - 0.12 : s.len;
    for (let u = u0; u <= u1 + 0.01; u += 0.34) {
      const [x, z] = at(u);
      stroke(st, x - nx * hw, z - nz * hw, x + nx * hw, z + nz * hw, 0.012, 0.03);
    }
    for (const q of [-hw, hw]) {
      const a = at(u0),
        b = at(u1);
      stroke(st, a[0] + nx * q, a[1] + nz * q, b[0] + nx * q, b[1] + nz * q, 0.015, 0.03);
    }
    const a = at(up ? u0 + 0.15 : u1 - 0.15),
      b = at(up ? u1 - 0.3 : u0 + 0.3),
      dx = Math.sign(b[0] - a[0]) * Math.abs(s.dir[0]),
      dz = Math.sign(b[1] - a[1]) * Math.abs(s.dir[1]);
    stroke(ar, a[0], a[1], b[0], b[1], 0.03, 0);
    stroke(ar, b[0], b[1], b[0] - dx * 0.36 + dz * 0.26, b[1] - dz * 0.36 + dx * 0.26, 0.01, 0);
    stroke(ar, b[0], b[1], b[0] - dx * 0.36 - dz * 0.26, b[1] - dz * 0.36 - dx * 0.26, 0.01, 0);
    const e = at(up ? u0 - 0.36 : u1 + 0.36);
    lab.push([up ? 'Up' : 'Down', e[0] + (s.dir[0] ? (up ? -0.15 : 0.45) : 0), e[1]]);
  }
  const lp = add(BLUE, 1.7);
  for (const [t, x, z] of lab) text(lp, t, x, z, 0.42);
  // walls. outside walls are one fat double stroke, inside walls a single one, concrete gets ticks
  const thick = add(INK, 4.4),
    thin = add(INK, 2.7),
    low = add(INK, 1.4),
    win = add(BLUE, 1.7),
    dr = add(INK, 1.3, { a: 0.75 }),
    tick = add('#5b5d63', 1.1);
  for (const p of S.panels) {
    if (p.kind !== 'wall' || Math.abs(p.origin[1] - y) > 0.3) continue;
    const X = u => p.origin[0] + p.u[0] * u,
      Z = u => p.origin[2] + p.u[2] * u,
      nx = p.u[2],
      nz = -p.u[0],
      con = p.type === 'concrete',
      W = p.h < 1.3 ? low : p.type === 'exterior' || con ? thick : thin;
    let c = 0;
    const seg = (a, b) => {
      if (b - a < 0.06) return;
      stroke(W, X(a), Z(a), X(b), Z(b), 0.026, W === thick ? 0.03 : 0.045);
      if (con) for (let u = a + 0.3; u < b; u += 0.55) stroke(tick, X(u) - nx * 0.02, Z(u) - nz * 0.02, X(u) + 0.2, Z(u) - 0.24, 0.01, 0.02);
    };
    if (p.matA === 'garage_door') {
      for (const o of [-0.09, 0.09]) stroke(win, X(0.05) + nx * o, Z(0.05) + nz * o, X(p.w - 0.05) + nx * o, Z(p.w - 0.05) + nz * o, 0.02, 0);
      for (let u = 0.4; u < p.w; u += 0.55) stroke(dr, X(u) + nx * 0.09, Z(u) + nz * 0.09, X(u) - nx * 0.09, Z(u) - nz * 0.09, 0.01, 0);
      continue;
    }
    for (const o of [...(p.openings || [])].filter(q => q.kind !== 'hatch').sort((a, b) => a.x - b.x)) {
      seg(c, o.x);
      const a = o.x,
        b = o.x + o.w;
      if (o.kind === 'window') {
        for (const q of [-0.075, 0.075]) stroke(win, X(a) + nx * q, Z(a) + nz * q, X(b) + nx * q, Z(b) + nz * q, 0.012, 0.01);
        for (const q of [a, b]) stroke(win, X(q) + nx * 0.13, Z(q) + nz * 0.13, X(q) - nx * 0.13, Z(q) - nz * 0.13, 0.01, 0);
      } else if (o.kind === 'door') {
        // the leaf stands open with its swing
        const r = Math.min(o.w, 1.3) * 0.8,
          pts = [];
        stroke(dr, X(a), Z(a), X(a) + nx * r, Z(a) + nz * r, 0.015, 0.02);
        for (let i = 0; i <= 5; i++) {
          const t = (i / 5) * 1.571;
          pts.push([X(a + Math.sin(t) * r) + nx * Math.cos(t) * r, Z(a + Math.sin(t) * r) + nz * Math.cos(t) * r]);
        }
        smooth(dr, pts);
      }
      c = b;
    }
    seg(c, p.w);
  }
  // names
  const nm = add('#3a3c42', 1.75),
    ns = add('#a33a02', 2.1),
    yard = add('#6f7a5c', 1.6, { a: 0.9 }),
    done = new Set();
  for (const r of rooms) {
    if (done.has(r.name) || r.id === 'passage' || r.id === 'landing_w') continue;
    done.add(r.name);
    const w = r.id === 'bhall' || r.id === 'hall' ? 4 : r.max[0] - r.min[0],
      cx = (r.min[0] + r.max[0]) / 2,
      cz = (r.min[2] + r.max[2]) / 2,
      P = inSite.includes(r) ? ns : nm,
      two = width(r.name, 0.62) > w - 0.5 && r.name.includes(' '),
      ln = two ? r.name.split(' ') : [r.name];
    let s = 0.66;
    for (const t of ln) s = Math.min(s, (0.62 * (w - 0.9)) / width(t, 0.62));
    let x = cx,
      z = cz;
    if (r.id === 'hall') [x, z] = [-0.55, 2.6];
    if (r.id === 'landing') [x, z] = [0.2, -0.4];
    if (r.id === 'bhall') [x, z] = [-0.55, 2.9];
    ln.forEach((t, i) => text(P, t, x, z + (i - (ln.length - 1) / 2) * s * 1.5, s));
  }
  if (level === 0) {
    const e = S.spawns.attack,
      Z0 = G.rescue?.on ? G.rescue : null,
      way = Z0 && add('#1f7d3a', 2.2);
    for (const s of e) {
      const x = s.pos[0],
        z = s.pos[2],
        h = Math.abs(x) > Math.abs(z);
      const X = h ? (x > 0 ? 10.4 : -10.3) : z > 0 ? -9.3 : 6.6,
        Z = h ? (x > 0 ? 6.6 : -7.4) : z > 0 ? 7.6 : -8.15;
      const out2 = Z0 && e.indexOf(s) === Z0.exit.i,
        P = out2 ? way : yard;
      if (h) s.name.split(' ').forEach((t, i) => text(P, t, X, Z + i * 0.8, 0.5));
      else text(P, s.name, X, Z, 0.55);
      if (out2) {
        text(way, 'Way out', X, Z + (h ? (x > 0 ? -1 : 2.2) : z > 0 ? 0.85 : -0.9), 0.46);
      }
    }
  }
  // north
  const n = add(INK, 1.6, { a: 0.8 });
  stroke(n, 10.3, -7.1, 10.3, -8.2, 0.01, 0);
  stroke(n, 10.3, -8.2, 10.08, -7.85, 0.01, 0);
  stroke(n, 10.3, -8.2, 10.52, -7.85, 0.01, 0);
  text(n, 'N', 10.3, -6.65, 0.5);
  cache.set(key, out);
  return out;
}
export const clearCache = () => cache.clear();
export function paint(g, list, K) {
  g.lineCap = g.lineJoin = 'round';
  const grow = 1 / K;
  for (const l of list) {
    g.globalAlpha = l.a ?? 1;
    g.strokeStyle = l.c;
    g.setLineDash(l.dash || []);
    g.lineWidth = l.w * grow;
    g.stroke(l.p);
  }
  g.globalAlpha = 1;
  g.setLineDash([]);
}
