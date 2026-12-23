// Drawn orders, carried out. A bot with op.orders walks its nodes one by one, does the job at each stop, and is handed back to the normal AI
// when the order is finished, impossible or overtaken by the round. ai.js only calls goal() from think() and run() from run().
import * as THREE from 'three';
import { G, standing } from '../core/ctx.js';
import { nav } from '../ops/nav.js';
import { charge, use, known, team } from '../ops/ai.js';
import { solve, nearest, gap, len } from './route.js';
import { roomAt, levelY, levelAt } from './draw.js';
const V = THREE.Vector3,
  a = new V(),
  b = new V(),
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
  if (s.k === 'mine') return openingNear(s, o => (o.kind === 'door' || o.kind === 'arch') && o.w <= 2, 3.5);
  return null;
}
export const plantSpot = s => {
  let best = null,
    bd = 1e9;
  const site = G.match.site;
  if (!site || !site.rooms.includes(roomAt(s.x, s.z, s.l)?.id)) return null;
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
  breach: ['Breach', 'breach'],
  flash: ['Flash', 'flash'],
  smoke: ['Smoke', 'smoke'],
  frag: ['Frag', 'frag'],
  plant: ['Plant', 'bomb'],
  follow: ['Follow me', 'helmet', 'Follow'],
  reinforce: ['Reinforce', 'reinforce'],
  barricade: ['Barricade', 'boards'],
  mine: ['Trip mine', 'trap'],
  wire: ['Wire', 'wire'],
  roam: ['Roam', 'move'],
  go: ['Keep going', 'chev'],
};
const GEAR = { breach: 1, flash: 1, smoke: 1, frag: 1, mine: 1, wire: 1 };
export const throws = k => k === 'flash' || k === 'smoke' || k === 'frag';
export function choices(op, s, used = {}) {
  const L =
    op.team === 'attack'
      ? ['hold', 'clear', 'breach', 'flash', 'smoke', 'frag', 'plant', 'follow']
      : ['hold', 'reinforce', 'barricade', 'mine', 'wire', 'roam'];
  return (s.end ? L : ['go', ...L.filter(k => k !== 'follow' && k !== 'roam' && k !== 'plant')]).filter(k => {
    if (GEAR[k] && (op.gear?.[k] || 0) - (used[k] || 0) <= 0) return false;
    if (k === 'plant') return !!plantSpot(s);
    if (k === 'clear') return !!roomAt(s.x, s.z, s.l) && !roomAt(s.x, s.z, s.l).outdoor;
    if (k === 'breach' || k === 'reinforce' || k === 'barricade' || k === 'mine') return !!target({ ...s, k, aim: null }) || !!target({ ...s, k });
    return true;
  });
}
// ---------------------------------------------------------------- plan -> op.orders
export function compile(op, plan, color) {
  if (!plan?.raw.length) return null;
  const r = solve(op.pos, plan.raw, op.gear);
  if (!r.nodes.length) return null;
  attach(r.nodes, plan.stops);
  return { nodes: r.nodes, i: 0, color, st: 'move', done: false, a: null, mode: null, track: null, stall: 0, best: 99, fails: 0, log: [], t: G.time };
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
// ---------------------------------------------------------------- the runner
export const sync = { t: -99 };
export const waiting = () => G.ops.list.filter(o => standing(o) && o.orders && !o.orders.done && o.orders.st === 'wait');
export function release(o, why) {
  const od = o.orders,
    B = o.brain;
  if (!od || od.done) return;
  od.done = true;
  od.why = why;
  od.st = '';
  if (od.a) od.a.go ||= why; // a charge held for the call goes off
  od.a = null;
  o.job = null;
  if (!B) return;
  B.stop();
  B.lockAim = false;
  B.watch = null;
  B.goal = null;
  B.rethink = 0;
  if (o.team === 'attack' && !B.squad) {
    // back into the attack as a pair of one: straight to clearing and planting
    const P = team('attack'),
      S = { id: 20 + o.id, members: [o], entry: null, seen: new Map(), phase: 'assault', t: G.time, escort: null, stage: null, breachPanel: null };
    (P.squads ||= []).push(S);
    B.squad = S;
    B.slot = 0;
  }
}
const lead = () => {
  const p = G.player?.op;
  return standing(p) ? p : null;
};
export function goal(B, add) {
  const o = B.op,
    od = o.orders,
    M = G.match;
  B.lockAim = false;
  if (!od || od.done) return false;
  if (M.plant.state === 'planted' || M.plant.state === 'done') return (release(o, 'planted'), false);
  if (o.team === 'attack' && M.phase === 'action' && M.time < LATE && od.st !== 'plant') return (release(o, 'late'), false);
  if (od.st === 'hold' || od.st === 'follow') {
    if (!lead() && G.time - (od.alone ||= G.time) > 8) return (release(o, 'alone'), false);
    if (o.team === 'defend' && M.busyPlanting?.() && !M.site.rooms.includes(nav.room(o.pos)?.id)) return (release(o, 'retake'), false);
  }
  if (od.st === 'follow') {
    add('escort', 0.66, lead() || o);
    return true;
  }
  add('order', od.a?.busy ? 1.8 : 0.92, null); // busy: a charge is burning, nothing else matters
  return true;
}
function rejoin(B, od) {
  od.mode = 'rejoin';
  od.track = null;
  od.stall = 0;
  od.best = 99;
}
const stops = n => n.kind === 'breach' || n.stop;
function advance(B, od, dt) {
  const o = B.op,
    N = od.nodes;
  let e = od.i;
  while (e < N.length - 1 && !stops(N[e])) e++;
  // walked onto the drawn line: feed the whole stretch to follow(), node by node
  if (od.mode === 'track') {
    if (B.path === od.track && B.path) od.i = Math.min(e, Math.max(od.i, od.base + B.pi));
    else if (B.arrived && !B.path && hyp(o.pos, N[e]) < 0.6 && Math.abs(o.pos.y - N[e].y) < 1) {
      od.i = e;
      od.mode = null;
      return true;
    } else if (B.arrived || B.req || !B.path) rejoin(B, od);
  }
  if (od.mode !== 'track') {
    const n = N[od.i];
    if (hyp(o.pos, n) < 0.45 && Math.abs(o.pos.y - n.y) < 0.8 && od.i === e) {
      od.mode = null;
      B.stop();
      return true;
    }
    if ((nav.straight(o.pos, n) && n.kind !== 'vault') || (hyp(o.pos, n) < 0.45 && Math.abs(o.pos.y - n.y) < 0.8)) {
      if (B.req) nav.cancel(B.req);
      B.req = null;
      const p = o.pos.clone();
      p.kind = 'walk';
      od.track = [p, ...N.slice(od.i, e + 1)];
      od.base = od.i - 1;
      od.mode = 'track';
      B.path = od.track;
      B.pi = 1;
      B.hasDest = true;
      B.arrived = false;
      B.pathV = nav.version;
      B.dest.copy(N[e]);
    } else {
      // a window can only be climbed from the node before it
      if (n.kind === 'vault' && od.i > 0) od.i--;
      B.move(N[od.i], 3.1, { danger: 0.15, loose: 0.04 });
    }
  }
  const out = !nav.room(o.pos) || !!nav.room(o.pos).outdoor,
    left = hyp(o.pos, N[e]) + Math.abs(o.pos.y - N[e].y);
  B.speed = G.match.phase === 'prep' ? 5.1 : out ? (left > 5 ? 5.1 : 3.4) : 2.7;
  B.careful = !out;
  B.watch = null;
  // no headway for a while: skip a node, then go around, then give up
  const d = hyp(o.pos, N[od.i]) + Math.abs(o.pos.y - N[od.i].y) - od.i * 50;
  if (d < od.best - 0.12) {
    od.best = d;
    od.stall = 0;
  } else if ((od.stall += dt) > 5) {
    od.fails++;
    if (od.fails > 4) return lost(o, od);
    if (od.i < e && od.fails < 3) {
      od.i++;
      rejoin(B, od);
      B.hasDest = false;
    } else reroute(B, od, e);
  }
  return false;
}
function lost(o, od) {
  od.log.push({ k: 'route', ok: false });
  say(o, 'No way through, moving on', 'arrow');
  release(o, 'lost');
  return false;
}
function reroute(B, od, e) {
  const o = B.op,
    p = nav.path(o.pos, od.nodes[e], WALK);
  if (!p) return lost(o, od);
  const s = od.nodes[e];
  p[p.length - 1].stop = s.stop;
  if (s.kind === 'breach')
    Object.assign(p[p.length - 1], { kind: 'breach', wall: s.wall, hole: s.hole, at: s.at, n: s.n, in: s.in, out: s.out, wait: s.wait });
  od.nodes = [...p, ...od.nodes.slice(e + 1)];
  od.i = 0;
  od.a = null;
  od.off = true;
  rejoin(B, od);
  B.hasDest = false;
}
const goNow = (B, od, A) => {
  const o = B.op;
  if (A.go) return true;
  A.w0 ??= G.time;
  if (sync.t >= A.w0 - 0.01) return (A.go = 'go');
  if (B.target || G.time - (B.hurtT || -9) < 1.2) return (A.go = 'contact');
  if (G.time - A.w0 > WAIT_MAX || G.match.time < 55) return (A.go = 'timeout');
  if (!lead() && G.time - A.w0 > 3) return (A.go = 'alone');
  return !standing(o);
};
const aimAt = (B, s, y = 1.35) => {
  const o = B.op;
  B.oaim ||= new V();
  if (s?.aim) B.oaim.set(s.aim.x, o.pos.y + y, s.aim.z);
  else B.oaim.set(o.pos.x - Math.sin(o.aimY) * 5, o.pos.y + y, o.pos.z - Math.cos(o.aimY) * 5);
  if (Math.hypot(B.oaim.x - o.pos.x, B.oaim.z - o.pos.z) < 2.2) {
    a.set(B.oaim.x - o.pos.x, 0, B.oaim.z - o.pos.z);
    if (a.length() > 0.05) {
      a.setLength(3);
      B.oaim.x = o.pos.x + a.x;
      B.oaim.z = o.pos.z + a.z;
    }
  }
  return (B.watch = B.oaim);
};
// are at least two columns of the wall gone at chest height?
function holed(n) {
  const w = nav.panels[n.wall.id],
    c = Math.floor(((n.at.x - w.O[0]) * w.u[0] + (n.at.z - w.O[2]) * w.u[2]) / 0.25);
  let k = 0;
  for (let i = Math.max(0, c - 2); i <= Math.min(w.cols - 1, c + 2); i++) if (!(w.mask[i] & 0b11110000)) k++;
  return k >= 2;
}
// set a charge, get clear, blow it (or wait for the call), then see whether it really opened
function blow(B, od, A, n, dt) {
  const o = B.op;
  A.t = (A.t || 0) + dt;
  od.st = 'breach';
  const open = () => (n.hole ? G.world.floorAt(n.at.x, n.at.z, n.at.y + 0.5) < n.at.y - 1 : nav.straight(n.out, n.in));
  if (!A.ph) {
    if (open()) return 'done';
    const steel = n.wall && G.world.isReinforced?.(n.wall.id);
    if (!(o.gear?.breach > 0) || (steel && !A.hit && o.gear.breach < 2)) {
      say(o, steel ? 'That wall is steel, going round' : 'Out of charges, going round', 'breach');
      return 'fail';
    }
    B.stop();
    B.watch = a
      .copy(n.at)
      .setY(o.pos.y + (n.hole ? 0.1 : 1.1))
      .clone();
    if (A.t < 0.45) return;
    A.busy = true;
    A.ph = 1;
    A.t = 0;
    const nr = n.hole ? new V(0, 1, 0) : n.n,
      pt = n.hole ? n.at.clone() : new V(n.at.x + (nr.x * n.wall.t) / 2, o.pos.y + 1.1, n.at.z + (nr.z * n.wall.t) / 2);
    A.placed = charge(o, pt, nr.clone(), n.wall?.def || null, n.wait && !A.go ? { hold: () => standing(o) && !A.go } : null);
    if (!A.placed) return 'fail';
    A.watch = B.watch;
    G.emit('bark', { op: o, kind: 'breaching' });
    return;
  }
  B.watch = A.watch;
  if (A.ph === 1) {
    B.stop();
    if (A.t < 1.5) return;
    A.ph = 2;
    A.t = 0;
    const nr = n.hole ? a.copy(n.out).sub(n.at).setY(0).normalize().clone() : n.n;
    let best = null,
      bs = -1;
    for (const [u, w] of [
      [2.3, 0.2],
      [-2.3, 0.2],
      [1.8, 0.9],
      [-1.8, 0.9],
      [0, 2.6],
      [0.8, 2],
      [-0.8, 2],
    ]) {
      const i = nav.cell(b.set(n.out.x - nr.z * u + nr.x * w, n.out.y, n.out.z + nr.x * u + nr.z * w), 2);
      if (i < 0) continue;
      const p = nav.pos(i);
      if (Math.abs(p.y - n.out.y) > 0.5 || nav.room(p)?.id !== nav.room(n.out)?.id) continue;
      const s = Math.min(2.4, hyp(p, n.at)) - hyp(p, o.pos) * 0.05;
      if (s > bs) {
        bs = s;
        best = p;
      }
    }
    A.back = best || n.out.clone();
  }
  if (A.ph === 2) {
    A.busy = o.charge ? A.t < 1.6 : false;
    B.move(A.back, 3.1, { danger: 0, loose: 0.05 });
    if (n.wait && !A.go) {
      if (B.arrived) od.st = 'wait';
      goNow(B, od, A);
    }
    B.wantC = B.arrived ? 1 : 0;
    if (o.charge && A.t < WAIT_MAX + 8) return;
    A.ph = 3;
    A.t = 0;
    return;
  }
  A.busy = true;
  B.stop();
  if (A.t < 0.3) return;
  if (open()) return 'done';
  if (A.t > 1.2 && !n.hole && !((A.chk = (A.chk || 0) + 1) % 12)) {
    // open, but something still stands behind it: is there a short way in all the same?
    const p = nav.path(n.out, n.in, WALK);
    if (p && len(p) < 4.5) return 'done';
  }
  if (A.t > 1.6 && n.show && holed(n)) return 'done'; // the hole was the job, nobody has to fit through it
  if (A.t > 2.6) {
    // steel only buckles the first time
    if (!A.hit && o.gear?.breach > 0) {
      A.hit = 1;
      A.ph = 0;
      A.t = 0;
      B.move(n.out, 3.1, { danger: 0 });
      return;
    }
    return 'fail';
  }
}
function perform(B, od, A, s, dt) {
  const o = B.op,
    M = G.match,
    k = s.k;
  if (s.wait && !A.go && k !== 'breach') {
    B.stop();
    aimAt(B, s);
    B.wantC = 1;
    od.st = 'wait';
    if (!A.told) {
      A.told = true;
      say(o, 'In position, on your go', 'check');
    }
    goNow(B, od, A);
    return;
  }
  A.t = (A.t || 0) + dt;
  if (k === 'go') return 'done';
  if (throws(k)) {
    od.st = 'throw';
    B.stop();
    aimAt(B, s, 1.5);
    if (!A.thrown) {
      if (A.t < 0.55) return;
      // boards in the doorway? knock them out first. A wall in the way? keep it, it would only bounce back
      const E = b.set(s.aim.x, levelY(s.l) + 0.9, s.aim.z).sub(o.eye),
        L = E.length(),
        h = G.world.raycast(o.eye, E.divideScalar(L), L, { ignoreGlass: true, ignoreProps: true });
      if (h && h.dist < L * 0.72) {
        const w = nav.openings.find(
          q =>
            q.barricaded &&
            q.panel.kind === 'wall' &&
            Math.hypot(q.center.x - h.point.x, q.center.z - h.point.z) < q.w / 2 + 0.4 &&
            Math.abs(q.panel.O[1] - o.pos.y) < 1,
        );
        if (w && A.t < 12) {
          if (hyp(o.pos, w.center) > 1.1 && A.t < 5)
            B.move(
              w.sides.reduce((p, q) => (p.distanceTo(o.pos) < q.distanceTo(o.pos) ? p : q)),
              2.6,
              { danger: 0, loose: 0.05 },
            );
          else B.smash(w, dt);
          return;
        }
        if (k !== 'smoke') {
          say(o, 'No line for the throw', k);
          return 'fail';
        }
      }
      // never a frag into your own people: give them a moment, else keep it
      if (
        k === 'frag' &&
        G.ops.list.some(
          q =>
            q !== o &&
            standing(q) &&
            q.team === o.team &&
            Math.abs(q.pos.y - levelY(s.l)) < 1.6 &&
            Math.hypot(q.pos.x - s.aim.x, q.pos.z - s.aim.z) < 4.6 &&
            G.world.los(a.set(s.aim.x, levelY(s.l) + 0.4, s.aim.z), q.eye),
        )
      ) {
        if (A.t < 5) return;
        say(o, 'Too close to ours, no frag', 'frag');
        return 'done';
      }
      A.thrown = true;
      A.t = 0;
      a.set(s.aim.x, levelY(s.l) + 0.05, s.aim.z);
      A.ok = use(o, k, { target: a.clone() });
      return A.ok ? undefined : 'fail';
    }
    if (k === 'frag') {
      // out of the doorway and out of sight until it goes off
      if (!A.safe) {
        let bs = -1e9;
        const f = b.set(s.aim.x, levelY(s.l) + 0.3, s.aim.z).clone(),
          m = o.pos.clone().setY(o.pos.y + 0.3);
        for (let q = 0; q < 18; q++) {
          const an = q * 0.7,
            i = nav.cell(a.set(o.pos.x + Math.cos(an) * (1.4 + (q % 3)), o.pos.y, o.pos.z + Math.sin(an) * (1.4 + (q % 3))), 1);
          if (i < 0) continue;
          const p = nav.pos(i);
          if (!nav.straight(o.pos, p)) continue;
          const v =
            Math.min(6, hyp(p, f)) + (G.world.los(f, a.copy(p).setY(p.y + 1)) ? 0 : 5) + (G.world.los(m, a) ? 0 : 2) + Math.min(2.5, hyp(p, m)) * 0.6;
          if (v > bs) {
            bs = v;
            A.safe = p;
          }
        }
        A.safe ||= o.pos.clone();
      }
      B.move(A.safe, 4, { danger: 0, loose: 0.05 });
      A.busy = true;
    }
    B.wantC = 1;
    if (A.t < { flash: 1.85, smoke: 1.2, frag: 2.6 }[k]) return;
    return 'done';
  }
  if (k === 'breach') {
    A.n ||= (() => {
      const T = target(s);
      if (!T) return 0;
      return { wall: T.wall, at: T.at, n: T.n, out: T.out, in: T.in, wait: !!s.wait, show: true };
    })();
    if (!A.n) return 'fail';
    if (!A.near) {
      B.move(A.n.out, 3.1, { danger: 0, loose: 0.02 });
      od.st = 'breach';
      if (B.arrived || hyp(o.pos, A.n.out) < 0.3) A.near = true;
      else if (A.t > 6) return 'fail';
      if (A.near) A.t = 0;
      return;
    }
    return blow(B, od, A, A.n, dt);
  }
  if (k === 'clear') {
    od.st = 'clear';
    if (!A.pts) {
      const r = roomAt(s.x, s.z, s.l) || nav.room(o.pos);
      if (!r) return 'done';
      A.pts = [];
      for (let q = 0; q < 14 && A.pts.length < 3; q++) {
        const p = nav.random(r, 4);
        if (p && [o.pos, ...A.pts].every(z => hyp(z, p) > 1.9)) A.pts.push(p);
      }
      A.q = 0;
    }
    const p = A.pts[A.q];
    if (!p || A.t > 16) return 'done';
    B.move(p, 2, { danger: 0.6 });
    B.careful = true;
    if (B.arrived || hyp(o.pos, p) < 0.4) {
      B.sweep();
      if ((A.sw = (A.sw || 0) + dt) > 0.9) {
        A.sw = 0;
        A.q++;
      }
    }
    return;
  }
  if (k === 'plant') {
    od.st = 'plant';
    const q = (A.spot ||= plantSpot(s));
    if (!q || M.plant.state !== 'none') return 'fail';
    if (!A.at) {
      const i = nav.cell(q, 5);
      A.at = i >= 0 ? nav.pos(i) : q;
    }
    B.careful = true;
    if (hyp(o.pos, q) < 1.45 && Math.abs(o.pos.y - q.y) < 1 && (B.arrived || hyp(o.pos, A.at) < 0.45)) {
      B.stop();
      o.job = 'plant';
      B.watch = q;
      const r = M.aiInteract(o, 'plant', dt);
      if (!A.said) {
        A.said = true;
        A.t = 0;
        say(o, 'Planting, cover me', 'bomb');
        if (o.gear?.smoke > 0) use(o, 'smoke', { target: q.clone() });
      }
      if (r.done) return 'done';
      if (!r.ok && A.t > 1) return 'fail';
    } else {
      o.job = null;
      B.move(A.at, 3.1, { danger: 0.3, loose: 0.02 });
      if (A.t > 25) return 'fail';
    }
    return;
  }
  if (k === 'reinforce' || k === 'barricade') {
    od.st = k;
    const T = (A.T ||= target(s) || 0);
    if (!T) return 'fail';
    if (!A.at) {
      const c = T.at,
        n =
          T.n ||
          a
            .set(s.x - c.x, 0, s.z - c.z)
            .multiply(b.set(Math.abs(T.o.normal.x), 0, Math.abs(T.o.normal.z)))
            .normalize()
            .clone();
      let i = -1;
      for (const d of [0.75, 1.1, 1.5]) if ((i = nav.cell(b.set(c.x + n.x * d, c.y, c.z + n.z * d), 2)) >= 0) break;
      A.at = i >= 0 ? nav.pos(i) : o.pos.clone();
      A.face = c.clone().setY(o.pos.y + 1.35);
    }
    if (!A.on) {
      B.move(A.at, 3.6, { danger: 0, loose: 0.02 });
      if (B.arrived || hyp(o.pos, A.at) < 0.35) {
        A.on = true;
        A.t = 0;
      } else if (A.t > 9) return 'fail';
      return;
    }
    B.stop();
    B.watch = A.face;
    if (k === 'reinforce' ? M.reinforceLeft.defend <= 0 || G.world.isReinforced(T.wall.id) : G.world.isBarricaded(T.o.id)) {
      o.job = null;
      return k === 'reinforce' && M.reinforceLeft.defend <= 0 ? 'fail' : 'done';
    }
    A.busy = true;
    o.job = A.t > 0.25 ? 'hammer' : null;
    if (A.t < (k === 'reinforce' ? 2.8 : 1.6)) return;
    o.job = null;
    for (const t of team('defend').tasks || []) if ((T.wall && t.p?.id === T.wall.id) || (T.o && t.o?.id === T.o.id)) t.done = true;
    if (k === 'reinforce') {
      if (!M.aiReinforce(o, T.wall.id)) return 'fail';
      nav.setReinforced(T.wall.id);
      G.audio.play?.('reinforce', { pos: T.at });
    } else {
      if (!G.world.barricade(T.o.id, o.pos)) return 'fail';
      nav.touchOpening(T.o);
    }
    return 'done';
  }
  if (k === 'mine' || k === 'wire') {
    od.st = 'trap';
    if (!A.set) {
      if (!(o.gear?.[k] > 0)) return 'fail';
      const T = k === 'mine' ? target(s) : null;
      if (k === 'mine' && !T) return 'fail';
      A.pt = T ? T.at : new V(s.aim?.x ?? s.x, levelY(s.l), s.aim?.z ?? s.z);
      if (!A.near) {
        const d = hyp(o.pos, A.pt);
        if (d > 1.5) {
          const i = nav.cell(A.pt, 4);
          if (i >= 0) B.move(nav.pos(i), 3.1, { danger: 0, loose: 0.1 });
          if (A.t < 8 && !B.arrived) return;
        }
        A.near = true;
        A.t = 0;
        B.stop();
      }
      B.watch = A.pt;
      B.stop();
      if (A.t < 0.3) return;
      if (T) {
        const p = T.o.panel,
          u = T.o.x + 0.06;
        A.set = use(o, 'mine', { point: new V(p.O[0] + p.u[0] * u, p.O[1] + 0.32, p.O[2] + p.u[2] * u), normal: new V(...p.u) });
      } else A.set = use(o, 'wire', { point: A.pt.clone(), normal: new V(0, 1, 0) });
      if (!A.set) return 'fail';
      A.t = 0;
      A.busy = true;
      o.job = 'hammer';
      return;
    }
    B.stop();
    B.wantC = 1;
    B.watch = A.pt;
    if (A.t < 1.1) return;
    o.job = null;
    return 'done';
  }
  if (k === 'follow') {
    od.st = 'follow';
    B.slot = Math.max(0, (o.index || 1) - 1);
    B.rethink = 0;
    od.log.push({ k, ok: true });
    od.a = null;
    return;
  }
  if (k === 'roam') {
    B.role = 'roam';
    return 'done';
  }
  return 'hold';
}
function holdAngle(B, od, s, dt) {
  const o = B.op,
    n = od.nodes[od.nodes.length - 1];
  od.st = 'hold';
  if (hyp(o.pos, n) > 0.45 || Math.abs(o.pos.y - n.y) > 1) {
    B.move(n, 3.1, { danger: 0.1, loose: 0.04 });
    B.careful = true;
    if (!B.arrived) return;
  } else B.stop();
  aimAt(B, s);
  od.low ??= Math.random() < 0.4;
  B.wantC = od.low ? 1 : 0;
  const c = known(B, 6);
  B.lockAim = true;
  if (c) {
    const w = Math.atan2(-(c.pos.x - o.pos.x), -(c.pos.z - o.pos.z)) - Math.atan2(-(B.watch.x - o.pos.x), -(B.watch.z - o.pos.z)),
      off = Math.abs(Math.atan2(Math.sin(w), Math.cos(w)));
    if (c.pos.distanceTo(o.pos) < 5 || off < 0.6) B.lockAim = false;
    if (off < 0.9) {
      B.tryWall(c);
      B.tryNade(c);
      o.wantLean = Math.sin(G.time * 1.3 + B.ex) > 0.5 ? 1 : 0;
    }
  }
  if (o.ammo < (o.stats.mag || 30) * 0.7) B.reload();
  void dt;
}
export function run(B, dt) {
  const o = B.op,
    od = o.orders,
    s = B.goal.s;
  if (!od || od.done) {
    B.rethink = 0;
    return;
  }
  B.lockAim = false;
  o.ready = 1;
  if (!s.on) {
    // coming back from a fight: pick the line up again where it was left
    s.on = 1;
    if (!od.a) rejoin(B, od);
    B.hasDest = false;
    B.arrived = false;
  }
  if (od.st === 'hold') return holdAngle(B, od, od.held, dt);
  if (!od.a) {
    od.st = 'move';
    if (!advance(B, od, dt)) return;
    od.a = { n: null };
    od.fails = 0;
  }
  const n = od.nodes[od.i],
    A = od.a;
  let r;
  if (n.kind === 'breach' && !A.opened) {
    r = blow(B, od, A, n, dt);
    if (!r) return;
    od.log.push({ k: 'wall', ok: r === 'done', steel: !!(n.wall && G.world.isReinforced?.(n.wall.id)) });
    if (r === 'fail') {
      // round to the far side by whatever way there is
      od.a = null;
      n.kind = 'walk';
      const e = od.nodes[od.i + 1]?.kind === 'drop' ? od.i + 2 : od.i + 1;
      return reroute(B, od, Math.min(od.nodes.length - 1, e));
    }
    A.opened = true;
    A.busy = false;
    n.kind = 'walk';
  }
  if (n.stop) {
    const st = n.stop;
    r = perform(B, od, A, st, dt);
    if (!r || od.st === 'follow') return;
    if (r === 'hold') {
      od.log.push({ k: 'hold', ok: true });
      od.held = st;
      od.a = null;
      od.st = 'hold';
      return;
    }
    od.log.push({ k: st.k, ok: r === 'done' });
    n.stop = null;
    o.job = null;
    if (st.end) {
      // jobs that end with the man on the spot: he keeps watching where he was pointed
      if (['breach', 'flash', 'smoke', 'frag', 'reinforce', 'barricade', 'mine', 'wire'].includes(st.k) && r === 'done') {
        if (o.team === 'attack') return release(o, 'done');
        od.held = { ...st, aim: null };
        const i = nav.cell(o.pos, 2);
        if (i >= 0) od.nodes.push(Object.assign(nav.pos(i), { kind: 'walk' }));
        if (st.k !== 'reinforce') {
          od.held.aim = { x: B.watch?.x ?? st.x, z: B.watch?.z ?? st.z };
          od.a = null;
          od.st = 'hold';
          return;
        }
      }
      return release(o, r === 'done' ? 'done' : 'failed');
    }
  }
  od.a = null;
  if (od.i >= od.nodes.length - 1) return release(o, 'done');
  od.i++;
  rejoin(B, od);
  B.hasDest = false;
}
export const DOING = {
  move: 'moving',
  wait: 'waiting for go',
  breach: 'breaching',
  throw: 'throwing',
  clear: 'clearing',
  plant: 'planting',
  hold: 'holding',
  follow: 'with you',
  reinforce: 'reinforcing',
  barricade: 'boarding up',
  trap: 'setting a trap',
};
