// Moving with the player: a file on his own footsteps indoors, a loose wedge outdoors, and when he stops everyone takes a corner to watch.
import { G, PACE, clamp, wrapAngle } from '../core/ctx.js';
import { nav } from '../ops/nav.js';
import { V, hyp, outside, snap, sees, exposure } from './geo.js';
const a = new V(),
  b = new V(),
  trail = [], // where he has walked, newest last
  slots = new Map();
let tick = 0,
  still = 9,
  mode = 'still',
  order = [],
  hx = 0,
  hz = -1,
  speed = 0,
  key = '',
  spread = 1;
export function reset() {
  trail.length = 0;
  slots.clear();
  still = 9;
  mode = 'still';
  order = [];
  key = '';
}
const yawTo = (p, q) => Math.atan2(-(q.x - p.x), -(q.z - p.z));
const dir = (y, out, r = 6) => out.set(-Math.sin(y) * r, 0, -Math.cos(y) * r);
// a point d metres back along the footsteps
function back(d, out) {
  let p = G.player.pos;
  for (let i = trail.length - 1; i >= 0; i--) {
    const q = trail[i],
      l = Math.hypot(q.x - p.x, q.z - p.z) + Math.abs(q.y - p.y) * 0.6;
    if (l >= d) return out.copy(p).lerp(q, d / l);
    d -= l;
    p = q;
  }
  return trail.length ? out.copy(p) : null;
}
const slot = o => {
  let s = slots.get(o);
  if (!s) slots.set(o, (s = { p: o.pos.clone(), look: new V(), hasLook: false, t: -9, rear: false }));
  return s;
};
// is this spot in the way of where he looks or walks?
export function inLane(p, wide = 0.7, far = 8) {
  const P = G.player,
    dx = p.x - P.pos.x,
    dz = p.z - P.pos.z,
    fx = -Math.sin(P.yaw),
    fz = -Math.cos(P.yaw),
    al = dx * fx + dz * fz;
  return al > 0.1 && al < far && Math.abs(dx * -fz + dz * fx) < wide && Math.abs(p.y - P.pos.y) < 1.5;
}
// something worth watching from here: the openings of the room he is in, then plain directions
function watches(out) {
  const P = G.player,
    r = nav.room(P.pos),
    L = [];
  if (outside(r)) {
    for (const k of out ? [0.95, -0.95, 2.6, -2.6] : [1.2, -1.2, 3.1, 2.2]) {
      dir(P.yaw + k, a, 9);
      L.push({ p: new V(P.pos.x + a.x, P.pos.y + 1.4, P.pos.z + a.z), w: 0 });
    }
    return L;
  }
  for (const o of nav.openings) {
    if (o.panel.kind !== 'wall' || !o.rooms.includes(r.id)) continue;
    const y = o.panel.O[1] + 1.35,
      off = Math.abs(wrapAngle(yawTo(P.pos, o.center) - P.yaw));
    // he covers what is in front of him himself
    L.push({
      p: new V(o.center.x, y, o.center.z),
      w: (off < 0.45 ? 4 : 0) + (o.kind === 'window' ? 2 : 0) + (o.barricaded ? 2.5 : 0) + hyp(P.pos, o.center) * 0.25,
      o,
    });
  }
  L.sort((x, z) => x.w - z.w);
  if (L.length < 4) {
    dir(P.yaw + Math.PI, a, 5);
    L.push({ p: new V(P.pos.x + a.x, P.pos.y + 1.35, P.pos.z + a.z), w: 5 });
  }
  return L;
}
function settle(men, stay = false) {
  const P = G.player,
    out = outside(nav.room(P.pos)),
    W = watches(out),
    kid = G.squad.brood?.(),
    taken = [],
    seen = [];
  men.forEach((o, k) => {
    const s = slot(o),
      w = W[k % Math.max(1, W.length)];
    let best = stay && !inLane(s.p, 0.6, 6) && hyp(s.p, P.pos) < 5 && !taken.some(q => hyp(q, s.p) < 1) ? s.p.clone() : null, // he only looked round: they look elsewhere, they do not walk
      bs = 1e9;
    for (let ring = best ? 9 : 0; ring < 4; ring++)
      for (let i = 0; i < 14; i++) {
        const an = (i / 14) * 6.283 + ring * 0.22,
          R = (out ? 1.9 : 1.35) + ring * (out ? 0.95 : 0.7),
          i0 = nav.cell(a.set(P.pos.x + Math.cos(an) * R, P.pos.y, P.pos.z + Math.sin(an) * R), 0, true);
        if (i0 < 0) continue;
        nav.pos(i0, b);
        if (Math.abs(b.y - P.pos.y) > 1 || taken.some(q => hyp(q, b) < (out ? 1.8 : 1.15))) continue;
        let c = hyp(b, o.pos) * 0.8 - (hyp(b, o.pos) < 0.5 ? 1.2 : 0) + // where he stands already is worth something: nobody shuffles about without need
          Math.abs(R - (out ? 3.2 : 2.4)) * 0.25;
        for (const q of taken) c += Math.max(0, (out ? 3.6 : 2.8) - hyp(q, b)) * 1.6; // never a huddle
        if (kid && hyp(kid.pos, b) < 1.1) c += 4;
        if (inLane(b, 0.85)) c += 6;
        if (Math.abs(b.y - P.pos.y) > 0.12) c += 3; // not on the stairs
        const off = Math.abs(wrapAngle(yawTo(P.pos, b) - P.yaw));
        if (off < 0.7) c += 1.6;
        const d = nav.doorNear(b, 0.95);
        if (d) c += 5;
        // backs to the wall
        if (!out) {
          dir(yawTo(P.pos, b), a, 0.55).add(b);
          if (nav.cell(a, 0) < 0) c -= 0.8;
        }
        if (c >= bs) continue;
        if (!nav.straight(P.pos, b)) {
          if (c + 2.5 >= bs || hyp(b, o.pos) > 6) continue;
          c += 2.5;
        }
        if (w && !sees(b, a.copy(w.p).setY(w.p.y - 1.35), 1.45, 1.3)) c += 1.2;
        if (c < bs) c += exposure(b) * 3;
        if (c < bs) {
          bs = c;
          best = b.clone();
        }
      }
    if (!best) best = snap(o.pos, 3) || o.pos.clone();
    taken.push(best);
    s.p.copy(best);
    s.t = G.time;
    // the nearest thing nobody watches yet that he can actually see
    let q = null,
      qs = 1e9;
    for (const z of W) {
      const c = z.w + (seen.includes(z) ? 7 : 0) + (sees(best, a.copy(z.p).setY(z.p.y - 1.35), 1.45, 1.3) ? 0 : 4) + hyp(z.p, best) * 0.12;
      if (c < qs) {
        qs = c;
        q = z;
      }
    }
    s.hasLook = !!q;
    if (q) {
      seen.push(q);
      s.look.copy(q.p);
    }
  });
}
export function update(dt, men) {
  const P = G.player,
    p = P.pos,
    last = trail[trail.length - 1];
  speed += (Math.hypot(P.vel.x, P.vel.z) / PACE - speed) * Math.min(1, dt * 8);
  if (last && last.distanceTo(p) > 5) trail.length = 0;
  if (!trail.length || trail[trail.length - 1].distanceTo(p) > 0.3) {
    trail.push(p.clone());
    if (trail.length > 90) trail.shift();
  }
  if (speed > 0.7) {
    still = 0;
    const k = Math.min(1, dt * 3.5),
      l = Math.hypot(P.vel.x, P.vel.z) || 1;
    hx += (P.vel.x / l - hx) * k;
    hz += (P.vel.z / l - hz) * k;
  } else still += dt;
  if ((tick -= dt) > 0) return;
  tick = 0.14;
  if (!men.length) return;
  const k2 = men.map(o => o.id).join(),
    changed = k2 !== key;
  key = k2;
  // walking a step or two inside the ring they hold does not set everyone moving
  if (mode === 'still') {
    const far = men.some(o => hyp(slot(o).p, p) > (outside(nav.room(p)) ? 5.4 : 3.9)) || anchor.distanceTo(p) > (outside(nav.room(p)) ? 2.8 : 2.2);
    if (still === 0 && far) {
      mode = 'move';
      order = men.slice().sort((x, y) => hyp(x.pos, p) - hyp(y.pos, p));
    }
  } else if (still > 0.55) {
    mode = 'still';
    anchor.copy(p);
    yaw0 = P.yaw;
    settle(men);
    return;
  }
  if (mode === 'still') {
    if (changed) {
      anchor.copy(p);
      settle(men);
    } else {
      // he turned round: whoever stands in his line steps out of it, and the corners are shared out again after a big turn
      if (Math.abs(wrapAngle(P.yaw - yaw0)) > 1.2 && still > 1) {
        yaw0 = P.yaw;
        settle(men, true);
      } else if (still > 0.4)
        for (const o of men) {
          const s = slot(o);
          if (G.time - s.t < 1.4 || !inLane(s.p, 0.6, 6)) continue;
          for (const m of [0.8, 1.2, 1.7]) {
            const q = sideStep(s.p, m);
            if (q && !men.some(z => z !== o && hyp(slot(z).p, q) < 0.9)) {
              s.p.copy(q);
              break;
            }
          }
          s.t = G.time;
        }
    }
    return;
  }
  if (changed) order = men.slice().sort((x, y) => hyp(x.pos, p) - hyp(y.pos, p));
  const out = outside(nav.room(p)) && !P.op.crouch,
    l = Math.hypot(hx, hz) || 1,
    fx = hx / l,
    fz = hz / l;
  spread = clamp(speed / 3.5, 0.7, 1.35);
  order.forEach((o, i) => {
    const s = slot(o);
    let q = null;
    if (out) {
      const [x, z] = [
        [-1.9, 1.5],
        [1.9, 1.8],
        [-3.3, 3.5],
        [3.3, 3.9],
      ][i % 4];
      b.set(p.x - fx * z * spread - fz * x, p.y, p.z - fz * z * spread + fx * x);
      q = snap(b, 2);
      if (q && (!outside(nav.room(q)) || !nav.straight(p, q))) q = null;
    }
    if (!q) {
      // the hostage walks right behind him, the men behind the hostage; the last one keeps an eye on the rear
      const d = (G.squad.brood?.() ? 3.1 : 1.6) + i * 1.5 * (P.crouch > 0.5 ? 0.9 : spread),
        t = back(d, b);
      if (t) {
        q = snap(t, 2);
        // hug alternate walls so the file does not stand in one line
        if (q && Math.abs(t.y - p.y) < 0.4) {
          const y = back(d + 0.6, a);
          if (y) {
            const rx = -(t.z - y.z),
              rz = t.x - y.x,
              rl = Math.hypot(rx, rz) || 1,
              sd = i % 2 ? 0.42 : -0.42,
              i1 = nav.cell(a.set(t.x + (rx / rl) * sd, t.y, t.z + (rz / rl) * sd), 0, true);
            if (i1 >= 0 && nav.straight(q, a)) nav.pos(i1, q);
          }
        }
      }
    }
    if (q) s.p.copy(q);
    // everyone has a side, the last man looks behind now and then
    const last2 = i === order.length - 1 && order.length > 1,
      behind = last2 && Math.sin(G.time * 0.9 + o.id) > 0.45,
      an = Math.atan2(-fx, -fz) + (behind ? Math.PI : i % 2 ? -0.75 : 0.75) * (i > 1 && !behind ? 1.6 : 1);
    dir(an, a, 6).add(o.pos);
    s.look.set(a.x, o.pos.y + 1.4, a.z);
    s.hasLook = true;
    s.rear = behind;
  });
}
const anchor = new V();
let yaw0 = 0;
export function sideStep(p, m) {
  const P = G.player,
    fx = -Math.sin(P.yaw),
    fz = -Math.cos(P.yaw),
    s = (p.x - P.pos.x) * -fz + (p.z - P.pos.z) * fx >= 0 ? 1 : -1;
  for (const k of [s, -s]) {
    const q = snap(a.set(p.x - fz * k * m, p.y, p.z + fx * k * m), 1);
    if (q && nav.straight(p, q) && !inLane(q, 0.6)) return q;
  }
  return null;
}
export const info = () => ({ mode, speed, still });
export const slotOf = slot;
