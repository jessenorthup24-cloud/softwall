// Drawn orders, carried out. A bot with op.orders walks its nodes one by one, does the job at each stop, and is handed back to the normal AI
// when the order is finished, impossible or overtaken by the round. ai.js only calls goal() from think() and run() from run().
import * as THREE from 'three';
import { G } from '../core/ctx.js';
import { nav } from '../ops/nav.js';
import { solve, nearest, gap } from './route.js';
import { roomAt, levelY, levelAt } from './draw.js';
const V = THREE.Vector3,
  a = new V(),
  hyp = (p, q) => Math.hypot(p.x - q.x, p.z - q.z),
  WALK = { danger: 0, partial: false },
  WAIT_MAX = 45,
  LATE = 38;
const say = (o, text, ic) => G.emit('bark', { op: o, kind: 'order', text, icon: ic });
// ---------------------------------------------------------------- what an action aims at
const steelable = p =>
  p.type !== 'concrete' && p.type !== 'roof' && !(p.def.openings || []).length && p.w >= 0.75 && p.h >= 2 && p.def.matA !== 'garage_door';
function wallNear(s, ok, max) {
  // the wall he faces: first one along the aim, else the closest
  const y = levelY(s.l),
    ax = (s.aim?.x ?? s.x) - s.x,
    az = (s.aim?.z ?? s.z) - s.z,
    L = Math.hypot(ax, az);
  let best = null,
    bs = 1e9;
  for (const w of nav.walls) {
    if (Math.abs(w.O[1] - y) > 0.3 || w.h < 1.3 || (L <= 0.3 && !ok(w))) continue;
    const wx = w.O[0] + w.u[0] * Math.max(0, Math.min(w.w, (s.x - w.O[0]) * w.u[0] + (s.z - w.O[2]) * w.u[2])),
      wz = w.O[2] + w.u[2] * Math.max(0, Math.min(w.w, (s.x - w.O[0]) * w.u[0] + (s.z - w.O[2]) * w.u[2]));
    let u = (wx - w.O[0]) * w.u[0] + (wz - w.O[2]) * w.u[2],
      d = Math.hypot(wx - s.x, wz - s.z),
      sc = d + 3;
    if (L > 0.3) {
      const c = w.ax ? w.O[0] - s.x : w.O[2] - s.z,
        v = w.ax ? ax : az;
      if (Math.abs(v) > 1e-3 && c / v > 0) {
        const t = c / v,
          m = w.ax ? s.z + az * t - w.O[2] : s.x + ax * t - w.O[0];
        if (m >= -0.05 && m <= w.w + 0.05) {
          u = Math.max(0, Math.min(w.w, m));
          d = t * L;
          sc = d;
        }
      }
    }
    if (d > max || sc >= bs) continue;
    bs = sc;
    best = { w, u };
  }
  if (!best || !ok(best.w)) return null;
  const { w } = best,
    m = Math.min(0.7, w.w / 2),
    u = Math.max(m, Math.min(w.w - m, best.u)),
    at = new V(w.O[0] + w.u[0] * u, y, w.O[2] + w.u[2] * u),
    sg = (s.x - at.x) * w.n[0] + (s.z - at.z) * w.n[2] >= 0 ? 1 : -1;
  return { wall: w, at, n: new V(w.n[0] * sg, 0, w.n[2] * sg) };
}
function openingNear(s, ok, max) {
  const y = levelY(s.l),
    p = s.aim || s;
  let best = null,
    bd = max;
  for (const o of nav.openings) {
    if (o.panel.kind !== 'wall' || Math.abs(o.panel.O[1] - y) > 0.3 || !ok(o)) continue;
    const d = Math.hypot(o.center.x - p.x, o.center.z - p.z),
      e = Math.hypot(o.center.x - s.x, o.center.z - s.z);
    if (e < max + 1.5 && d < bd) {
      bd = d;
      best = o;
    }
  }
  return best && { o: best, at: new V(best.center.x, y, best.center.z) };
}
export function target(s) {
  if (s.k === 'breach') {
    const T = wallNear(s, w => w.type !== 'concrete' && w.type !== 'roof', 4.5),
      w = T?.wall,
      q = w && gap(w, (T.at.x - w.O[0]) * w.u[0] + (T.at.z - w.O[2]) * w.u[2], T.n.x * w.n[0] + T.n.z * w.n[2] > 0 ? 1 : -1, s.l);
    if (!q) return null;
    T.at.x = q.x;
    T.at.z = q.z;
    T.out = q.out;
    T.in = q.in;
    return T;
  }
  if (s.k === 'reinforce') return wallNear(s, steelable, 4.5);
  if (s.k === 'barricade') return openingNear(s, o => !!G.world.opens?.get(o.id)?.barr, 3.5);
  if (s.k === 'stack') return openingNear(s, o => o.kind === 'door' || o.kind === 'arch', 3.5);
  if (s.k === 'mine') return openingNear(s, o => (o.kind === 'door' || o.kind === 'arch') && o.w <= 2, 3.5);
  return null;
}
export const plantSpot = s => {
  let best = null,
    bd = 1e9;
  const site = G.match.site;
  if (!site || G.rescue?.on || !site.rooms.includes(roomAt(s.x, s.z, s.l)?.id)) return null;
  for (const q of site.plant) {
    const d = Math.hypot(q[0] - s.x, q[2] - s.z);
    if (levelAt(q[1]) === s.l && d < bd) {
      bd = d;
      best = q;
    }
  }
  return best && new V(...best);
};
// what this man can do at this spot. [key, label, icon]
export const ACTS = {
  hold: ['Hold angle', 'ads', 'Hold'],
  clear: ['Clear room', 'op', 'Clear'],
  stack: ['Stack up', 'helmet', 'Stack'],
  breach: ['Open wall', 'breach', 'Open'],
  flash: ['Flash', 'flash'],
  smoke: ['Smoke', 'smoke'],
  frag: ['Frag', 'frag'],
  plant: ['Plant', 'bomb'],
  follow: ['Follow me', 'arrow', 'Follow'],
  reinforce: ['Reinforce', 'reinforce', 'Steel'],
  barricade: ['Board up', 'boards'],
  mine: ['Trip mine', 'trap'],
  wire: ['Wire', 'wire'],
  roam: ['Take a post', 'move', 'Post'],
  go: ['Keep going', 'chev'],
};
const GEAR = { breach: 1, flash: 1, smoke: 1, frag: 1, mine: 1, wire: 1 };
export const throws = k => k === 'flash' || k === 'smoke' || k === 'frag';
export function choices(op, s, used = {}) {
  const L =
    op.team === 'attack'
      ? ['hold', 'clear', 'stack', 'breach', 'flash', 'smoke', 'frag', 'plant', 'follow']
      : ['hold', 'reinforce', 'barricade', 'mine', 'wire', 'roam'];
  return (s.end ? L : ['go', ...L.filter(k => k !== 'follow' && k !== 'roam' && k !== 'plant')]).filter(k => {
    if (GEAR[k] && (op.gear?.[k] || 0) - (used[k] || 0) <= 0) return false;
    if (k === 'plant') return !!plantSpot(s);
    if (k === 'clear') return !!roomAt(s.x, s.z, s.l) && !roomAt(s.x, s.z, s.l).outdoor;
    if (k === 'breach' || k === 'reinforce' || k === 'barricade' || k === 'mine' || k === 'stack')
      return !!target({ ...s, k, aim: null }) || !!target({ ...s, k });
    return true;
  });
}
// ---------------------------------------------------------------- plan -> steps for src/squad/queue.js
export function compile(op, plan) {
  if (!plan?.raw.length) return null;
  const r = solve(op.pos, plan.raw, op.gear);
  if (!r.nodes.length) return null;
  attach(r.nodes, plan.stops);
  const out = [];
  let seg = [],
    fell = false;
  const cut = () => {
    if (seg.length > 1 || (seg.length && hyp(seg[0], op.pos) > 0.3)) out.push({ id: 'route', ctx: floorAt(seg[seg.length - 1]), x: { nodes: seg } });
    seg = [];
  };
  for (const n of r.nodes) {
    if (fell && n.kind === 'drop') continue; // the breach takes him down
    fell = false;
    seg.push(n);
    if (n.kind === 'breach') {
      cut();
      out.push({ id: 'breach', sub: 'charge', ctx: n.wall ? wallCtx(n) : hatchCtx(n), wait: !!n.wait, x: { quick: true, from: n.out } });
      fell = !!n.hole;
    }
    if (n.stop) {
      cut();
      out.push(...steps(n.stop, n));
    }
  }
  cut();
  return { steps: out, nodes: r.nodes };
}
const floorAt = p => ({ kind: 'floor', label: '', point: p.clone(), normal: new V(0, 1, 0), room: nav.room(p) }),
  wallCtx = n => ({ kind: 'wall', label: 'Wall', point: n.at.clone(), normal: n.n.clone(), wall: n.wall, panel: n.wall.def, room: nav.room(n.in) }),
  hatchCtx = n => ({
    kind: 'hatch',
    label: 'Hatch',
    point: n.at.clone(),
    normal: new V(0, 1, 0),
    opening: nav.openings.find(o => o.kind === 'hatch' && hyp(o.center, n.at) < 0.4 && Math.abs(o.center.y - n.at.y) < 0.6),
  }),
  wayCtx = (o, at) => ({
    kind: o.kind === 'window' ? 'window' : 'door',
    label: 'Door',
    point: at.clone(),
    normal: o.normal.clone(),
    opening: o,
    panel: o.panel.def,
    boarded: G.world.isBarricaded(o.id),
  });
function steps(s, n) {
  const y = levelY(s.l),
    look = s.aim ? new V(s.aim.x, y + 1.35, s.aim.z) : null,
    spot = x => ({ id: 'spot', ctx: floorAt(n), wait: !!s.wait, x: { p: n.clone(), w: look, ...x } }),
    pre = s.wait && s.k !== 'hold' && s.k !== 'go' && s.k !== 'breach' && s.k !== 'stack' ? [spot()] : [],
    T = target(s);
  switch (s.k) {
    case 'go':
      return s.wait ? [spot()] : [];
    case 'hold':
      return s.end && !s.wait ? [spot({ stay: true })] : [spot({ for: 3 })];
    case 'stack':
      return T ? [{ id: 'stack', ctx: wayCtx(T.o, T.at), wait: true }] : [spot({ wait: true })];
    case 'clear':
      return [...pre, { id: 'clear', ctx: floorAt(n) }];
    case 'flash':
    case 'smoke':
    case 'frag':
      return [...pre, { id: s.k, ctx: floorAt(new V(s.aim.x, y, s.aim.z)), x: { from: n.clone() } }];
    case 'breach':
      return T
        ? [
            {
              id: 'breach',
              sub: 'charge',
              wait: !!s.wait,
              ctx: wallCtx({ at: T.at, n: T.n, wall: T.wall, in: T.in }),
              x: { only: true, from: T.out },
            },
          ]
        : [];
    case 'plant': {
      const q = plantSpot(s);
      return q ? [...pre, { id: 'plant', ctx: { ...floorAt(q), kind: 'plant' } }] : [];
    }
    case 'reinforce':
      return T ? [{ id: 'fortify', ctx: { ...wallCtx({ at: T.at, n: T.n, wall: T.wall, in: n }) } }] : [];
    case 'barricade':
      return T ? [{ id: 'fortify', ctx: wayCtx(T.o, T.at) }] : [];
    case 'mine':
      return T ? [{ id: 'trap', ctx: wayCtx(T.o, T.at) }] : [];
    case 'wire':
      return [{ id: 'trap', ctx: floorAt(n) }];
    case 'follow':
      return [{ id: 'follow' }];
    case 'roam':
      return [{ id: 'post' }];
  }
  return [];
}
export function attach(nodes, stops) {
  for (const s of stops) {
    if (s.cross) {
      let n = null,
        bd = 1.6;
      for (const q of nodes)
        if (q.kind === 'breach') {
          const d = Math.hypot(q.at.x - s.x, q.at.z - s.z);
          if (d < bd) {
            bd = d;
            n = q;
          }
        }
      if (n) n.wait = !!s.wait;
      continue;
    }
    if (s.end) {
      nodes[nodes.length - 1].stop = s;
      continue;
    }
    const h = nearest(nodes, s.x, s.z, s.l);
    if (!h) continue;
    const [i, t] = h,
      p = nodes[i],
      q = nodes[i + 1];
    if (!q || q.kind === 'vault' || q.kind === 'drop' || p.kind === 'breach' || t * hyp(p, q) < 0.3) p.stop = p.kind === 'breach' ? p.stop : s;
    else {
      const n = p.clone().lerp(q, t);
      n.kind = q.kind === 'break' ? 'break' : 'walk';
      n.opening = q.opening;
      n.stop = s;
      nodes.splice(i + 1, 0, n);
    }
  }
}
