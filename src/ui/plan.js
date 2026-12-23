import { G } from '../core/ctx.js';
import { M, px, py } from './settings.js';
import { iconURL } from './icons.js';
// Floor plan drawn from the real layout: pencil walls on drywall paper, spawns as stamped tags.
let map = null,
  tags = [];
const imgs = {};
const img = n => {
  if (!imgs[n]) {
    imgs[n] = new Image();
    imgs[n].src = iconURL(n, '#1b1712', { mono: n !== 'bomb' });
  }
  return imgs[n];
};
// mini: the chief's little plan. No room for choices, labels only in the target rooms, orange marks on the ways in
export function drawPlan(cv, { side, level, spawn, site, mini }) {
  const L = G.world.layout,
    W = cv.clientWidth,
    H = cv.clientHeight,
    d = Math.min(2, devicePixelRatio || 1);
  if (!L || !W) return;
  cv.width = W * d;
  cv.height = H * d;
  const g = cv.getContext('2d');
  g.scale(d, d);
  const s0 = M.s,
    bg = '#e6dcc7',
    ink = '#2a231b';
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(70,110,150,.16)';
  g.lineWidth = 1;
  const walls = L.panels.filter(p => (p.kind === 'wall' && p.type !== 'concrete') || p.type === 'concrete');
  let x0 = 1e9,
    x1 = -1e9,
    z0 = 1e9,
    z1 = -1e9;
  const ext = (x, z) => {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    z0 = Math.min(z0, z);
    z1 = Math.max(z1, z);
  };
  for (const p of walls) {
    if (p.kind !== 'wall') continue;
    ext(p.origin[0], p.origin[2]);
    ext(p.origin[0] + p.u[0] * p.w, p.origin[2] + p.u[2] * p.w);
  }
  const sp = L.spawns?.attack || [],
    hx0 = x0,
    hx1 = x1,
    hz0 = z0,
    hz1 = z1;
  const pad = side === 'attack' ? 4.2 : 1;
  x0 -= pad * 1.35;
  x1 += pad * 1.35;
  z0 -= pad;
  z1 += pad;
  const RW = mini ? W : W - 78 * s0;
  const k = Math.min(RW / (x1 - x0), H / (z1 - z0)),
    ox = (RW - (x1 - x0) * k) / 2 + (mini ? 0 : 6 * s0) - x0 * k,
    oz = (H - (z1 - z0) * k) / 2 - z0 * k,
    X = x => x * k + ox,
    Z = z => z * k + oz;
  if (!mini) {
    map = { side };
    tags = [];
  }
  for (let x = Math.ceil(-ox / k); x * k + ox < W; x++) {
    g.beginPath();
    g.moveTo(X(x), 0);
    g.lineTo(X(x), H);
    g.stroke();
  }
  for (let z = Math.ceil(-oz / k); z * k + oz < H; z++) {
    g.beginPath();
    g.moveTo(0, Z(z));
    g.lineTo(W, Z(z));
    g.stroke();
  }
  const lv = L.levels?.find(l => l.id === level) || { y: 0, id: 0 },
    ss = L.sites || [],
    sel = ss.find(q => q.id === site);
  g.fillStyle = 'rgba(255,255,255,.4)';
  g.fillRect(X(hx0), Z(hz0), (hx1 - hx0) * k, (hz1 - hz0) * k);
  for (const r of L.rooms || []) {
    if (r.level !== lv.id) continue;
    const inS = ss.find(q => q.rooms?.includes(r.id));
    if (mini) {
      if (inS && inS === sel) {
        g.fillStyle = '#ff7a14';
        g.fillRect(X(r.min[0]), Z(r.min[2]), (r.max[0] - r.min[0]) * k, (r.max[2] - r.min[2]) * k);
      }
    } else if (side === 'defend' && inS) {
      g.fillStyle = sel === inS ? '#ff7a14' : 'rgba(255,122,20,.2)';
      g.fillRect(X(r.min[0]), Z(r.min[2]), (r.max[0] - r.min[0]) * k, (r.max[2] - r.min[2]) * k);
      tags.push({
        v: inS.id,
        x: X((r.min[0] + r.max[0]) / 2),
        y: Z((r.min[2] + r.max[2]) / 2),
        rx: ((r.max[0] - r.min[0]) * k) / 2,
        ry: ((r.max[2] - r.min[2]) * k) / 2,
      });
    }
  }
  g.lineCap = 'square';
  for (const p of walls) {
    if (p.kind !== 'wall' || Math.abs(p.origin[1] - lv.y) > 0.9) continue;
    const a = [p.origin[0], p.origin[2]],
      u = [p.u[0], p.u[2]],
      gaps = (p.openings || [])
        .filter(o => o.kind !== 'hatch')
        .map(o => [o.x, o.x + o.w, o.kind])
        .sort((q, r) => q[0] - r[0]);
    let c = 0;
    const seg = (s, e, w, col) => {
      if (e - s < 0.05) return;
      g.strokeStyle = col;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(X(a[0] + u[0] * s), Z(a[1] + u[1] * s));
      g.lineTo(X(a[0] + u[0] * e), Z(a[1] + u[1] * e));
      g.stroke();
    };
    const w = (p.type === 'exterior' || p.type === 'concrete' ? 3.4 : 1.8) * s0 * (mini ? 0.62 : 1);
    for (const [s, e, kd] of gaps) {
      seg(c, s, w, ink);
      if (kd === 'window') seg(s, e, 1.2 * s0, '#4a86b5');
      c = e;
    }
    seg(c, p.w, w, ink);
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `700 ${Math.max(10.5, 10 * s0)}px SWText,sans-serif`;
  if (mini) return ways(g, L, lv, sel, X, Z, side, sp[spawn], W, H, s0);
  for (const r of L.rooms || []) {
    if (r.level !== lv.id) continue;
    const w = (r.max[0] - r.min[0]) * k,
      h = (r.max[2] - r.min[2]) * k;
    const n = r.name;
    if (g.measureText(n).width > w - 4) {
      const p = n.split(' ');
      if (p.length < 2 || h < 26 || Math.max(...p.map(q => g.measureText(q).width)) > w) continue;
      g.fillStyle = 'rgba(42,35,27,.75)';
      p.slice(0, 2).forEach((q, i) => g.fillText(q, X((r.min[0] + r.max[0]) / 2), Z((r.min[2] + r.max[2]) / 2) + (i - 0.5) * 12 * s0));
      continue;
    }
    g.fillStyle = 'rgba(42,35,27,.75)';
    g.fillText(n, X((r.min[0] + r.max[0]) / 2), Z((r.min[2] + r.max[2]) / 2));
  }
  if (side === 'attack')
    sp.forEach((s, i) => {
      const on = i === spawn,
        R = 11 * s0,
        cx = (hx0 + hx1) / 2,
        cz = (hz0 + hz1) / 2;
      let x = X(s.pos[0]),
        y = Z(s.pos[2]);
      const m = 18 * s0;
      x = Math.max(m, Math.min(RW - m + 8 * s0, x));
      y = Math.max(m, Math.min(H - m, y));
      const a = Math.atan2(Z(cz) - y, X(cx) - x);
      g.strokeStyle = on ? '#d2450a' : 'rgba(42,35,27,.45)';
      g.lineWidth = (on ? 3 : 1.6) * s0;
      g.setLineDash([5 * s0, 4 * s0]);
      g.beginPath();
      g.moveTo(x, y);
      const ex = Math.max(X(hx0) - 4, Math.min(X(hx1) + 4, X(cx) - 0)),
        len = 26 * s0;
      g.lineTo(x + Math.cos(a) * (R + len), y + Math.sin(a) * (R + len));
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = on ? '#ff7a14' : ink;
      g.beginPath();
      g.arc(x, y, R, 0, 7);
      g.fill();
      g.save();
      g.translate(x, y);
      g.rotate(a);
      g.fillStyle = on ? '#15130f' : bg;
      g.beginPath();
      g.moveTo(6 * s0, 0);
      g.lineTo(-4 * s0, -5 * s0);
      g.lineTo(-4 * s0, 5 * s0);
      g.fill();
      g.restore();
      tags.push({ v: i, x, y, rx: 26 * s0, ry: 26 * s0 });
    });
}
// arrows on every door and window that leads into the target rooms from elsewhere, and where the squad waits
function ways(g, L, lv, sel, X, Z, side, from, W, H, s0) {
  const S = (L.rooms || []).filter(r => sel?.rooms.includes(r.id)),
    inn = (x, z) => S.some(r => x > r.min[0] && x < r.max[0] && z > r.min[2] && z < r.max[2]),
    tri = (x, y, a, q, col) => {
      g.save();
      g.translate(x, y);
      g.rotate(a);
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(q, 0);
      g.lineTo(-q * 0.7, -q * 0.85);
      g.lineTo(-q * 0.7, q * 0.85);
      g.fill();
      g.restore();
    };
  for (const p of L.panels) {
    if (p.kind !== 'wall' || Math.abs(p.origin[1] - lv.y) > 0.9) continue;
    for (const o of p.openings || []) {
      const c = o.x + o.w / 2,
        x = p.origin[0] + p.u[0] * c,
        z = p.origin[2] + p.u[2] * c,
        nx = -p.u[2],
        nz = p.u[0],
        a = inn(x + nx * 0.5, z + nz * 0.5),
        b = inn(x - nx * 0.5, z - nz * 0.5);
      if (a === b) continue;
      const d = a ? 1 : -1;
      tri(X(x) - nx * d * 4.4 * s0, Z(z) - nz * d * 4.4 * s0, Math.atan2(nz * d, nx * d), 4.2 * s0, o.kind === 'window' ? '#4a86b5' : '#b23a08');
    }
  }
  if (side === 'attack' && from) {
    const x = Math.max(7 * s0, Math.min(W - 7 * s0, X(from.pos[0]))),
      y = Math.max(7 * s0, Math.min(H - 7 * s0, Z(from.pos[2])));
    g.fillStyle = '#15130f';
    g.beginPath();
    g.arc(x, y, 5.6 * s0, 0, 7);
    g.fill();
    tri(x, y, Math.atan2(Z(0) - y, X(0) - x), 3.4 * s0, '#ff7a14');
  }
}
export function planHit(cv, e, side) {
  let x, y;
  if (M.sideways) {
    const r = cv.getBoundingClientRect();
    x = e.clientY - r.top;
    y = r.right - e.clientX;
  } else {
    const r = cv.getBoundingClientRect();
    x = e.clientX - r.left;
    y = e.clientY - r.top;
  }
  for (const t of tags) if (Math.abs(x - t.x) < t.rx && Math.abs(y - t.y) < t.ry) return t.v;
}
