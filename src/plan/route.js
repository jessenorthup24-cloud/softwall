// Turns a finger stroke into something a bot can walk: finds the walls it crosses, decides door / window / charge, snaps the rest to the nav grid.
import * as THREE from 'three';
import { G } from '../core/ctx.js';
import { nav } from '../ops/nav.js';
import { levelY, levelAt, stairs, onStair, stairEnd, hatches } from './draw.js';
const V = THREE.Vector3,
  a = new V(),
  b = new V(),
  hyp = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
// barr 0: a boarded-up doorway must not bend the line on the board, that would give the defenders' work away. He smashes through it.
const OPT = { danger: 0, noVault: true, barr: 0, partial: false },
  WALK = { danger: 0, vault: 5, drop: 40, barr: 0, partial: false };
export const len = p => {
  let n = 0;
  for (let i = 1; i < p.length; i++) n += hyp(p[i - 1], p[i]) + Math.abs(p[i].y - p[i - 1].y) * 0.5;
  return n;
};
function stairZone(l, p, m) {
  for (const s of stairs()) {
    if (s.lo !== l && s.hi !== l) continue;
    const [u, v] = onStair(s, p.x, p.z);
    if (u > -m && u < s.len + m && v < s.w / 2 + m) return true;
  }
  return false;
}
// where a man can really set a charge and walk through: free floor on both sides, looking a little left and right of the drawn spot
export function gap(p, u, sg, l) {
  const m = Math.min(0.7, p.w / 2),
    seen = [];
  for (const d of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2, 1.6, -1.6]) {
    const v = Math.max(m, Math.min(p.w - m, u + d));
    if (seen.some(q => Math.abs(q - v) < 0.1)) continue;
    seen.push(v);
    const x = p.O[0] + p.u[0] * v,
      z = p.O[2] + p.u[2] * v,
      y = levelY(l),
      at = q => {
        // the first metre straight out from the wall has to be floor, not furniture
        let i = -1;
        for (const k of [0.6, 0.85]) {
          i = nav.cell(a.set(x + p.n[0] * q * k, y, z + p.n[2] * q * k), 0, true);
          if (i < 0) return null;
        }
        const r = nav.pos(i);
        return Math.abs(r.y - y) < 0.5 ? r : null;
      },
      bare = () => {
        // and the charge needs the wall itself, not the shelf hanging on it
        for (const h of [0.5, 1.1, 1.7]) {
          const t = G.world.raycast(
            a.set(x + p.n[0] * sg * 0.9, y + h, z + p.n[2] * sg * 0.9),
            b.set(-p.n[0] * sg, 0, -p.n[2] * sg),
            0.9 - p.t / 2 - 0.06,
            {},
          );
          if (t) return false;
        }
        return true;
      };
    const out = at(sg),
      inn = out && at(-sg);
    if (inn && bare()) return { u: v, x: p.O[0] + p.u[0] * v, z: p.O[2] + p.u[2] * v, out, in: inn };
  }
  return null;
}
const gaps = new Map();
export const forget = () => gaps.clear();
function gapAt(p, u, sg, l) {
  // the finger asks the same question many times over
  const k = p.id + sg + Math.round(u * 5);
  if (!gaps.has(k)) gaps.set(k, gap(p, u, sg, l));
  return gaps.get(k);
}
// what a line through a wall at this spot amounts to
function crossing(p, u, dir, l, kit) {
  const x = p.O[0] + p.u[0] * u,
    z = p.O[2] + p.u[2] * u,
    c = { wall: p, x, z, l, dir };
  let best = null,
    bd = 1e9;
  for (const o of nav.openings) {
    const q = o.panel;
    if (q.kind !== 'wall' || q.ax !== p.ax || Math.abs(q.O[1] - p.O[1]) > 0.3 || Math.abs(q.O[p.ax ? 0 : 2] - p.O[p.ax ? 0 : 2]) > 0.06) continue;
    const off = Math.max(0, Math.abs(p.ax ? o.center.z - z : o.center.x - x) - o.w / 2),
      tol = o.kind === 'window' ? 0.4 : 0.75;
    if (off > tol || (o.kind === 'window' && o.w < 0.7)) continue;
    const s = off + (o.kind === 'window' ? 0.15 : 0);
    if (s < bd) {
      bd = s;
      best = o;
    }
  }
  if (best) {
    c.kind = best.kind === 'window' ? 'window' : 'door';
    c.o = best;
    c.x = best.center.x;
    c.z = best.center.z;
    return c;
  }
  if (p.type === 'concrete') c.kind = 'no';
  else if (kit.breach > 0) {
    const sg = (p.ax ? p.n[0] : p.n[2]) * dir < 0 ? 1 : -1,
      sp = gapAt(p, u, sg, l);
    c.kind = sp ? 'breach' : 'clutter';
    if (sp) {
      c.x = sp.x;
      c.z = sp.z;
      c.sp = sp;
      c.sg = sg;
    }
  } else c.kind = 'nocharge';
  if (c.kind === 'clutter') c.text = 'Too cluttered for a charge, he goes round';
  if (c.kind === 'no') c.text = 'Solid concrete, he goes round';
  if (c.kind === 'nocharge') c.text = 'No charge for this wall, he goes round';
  return c;
}
// every wall the raw line crosses, in order. Thumb wobble along a wall (in and straight back out) is ignored.
export function crossings(raw, kit) {
  const out = [],
    left = { breach: kit.breach || 0 };
  let run = 0;
  for (let i = 1; i < raw.length; i++) {
    const p = raw[i - 1],
      q = raw[i],
      D = hyp(p, q);
    if (p.l !== q.l || q.via) {
      run += D;
      if (q.via === 'hatch') {
        left.breach--;
        out.push({ kind: 'hatch', x: q.hx, z: q.hz, l: p.l, i, t: 0.5, s: run, id: q.id });
      }
      continue;
    }
    const y = levelY(p.l),
      hit = [];
    for (const w of nav.walls) {
      if (Math.abs(w.O[1] - y) > 0.3 || w.h < 1.3) continue;
      const ax = w.ax,
        c = ax ? w.O[0] : w.O[2],
        p0 = ax ? p.x : p.z,
        q0 = ax ? q.x : q.z;
      if (p0 < c === q0 < c) continue;
      const t = (c - p0) / (q0 - p0),
        m = ax ? p.z + (q.z - p.z) * t - w.O[2] : p.x + (q.x - p.x) * t - w.O[0];
      if (m < 0 || m >= w.w) continue;
      const at = { x: ax ? c : w.O[0] + m, z: ax ? w.O[2] + m : c };
      if (stairZone(p.l, at, 0.12)) continue;
      hit.push({ w, m, t, dir: q0 > p0 ? 1 : -1 });
    }
    hit.sort((x, y2) => x.t - y2.t);
    for (const h of hit) {
      const s = run + D * h.t,
        last = out[out.length - 1];
      // back through the same line within a step: cancel both
      if (
        last?.wall &&
        last.l === p.l &&
        last.wall.ax === h.w.ax &&
        last.dir !== h.dir &&
        Math.abs(h.w.ax ? last.wall.O[0] - h.w.O[0] : last.wall.O[2] - h.w.O[2]) < 0.06 &&
        s - last.s < 1.6
      ) {
        if (last.kind === 'breach') left.breach++;
        out.pop();
        continue;
      }
      const c = crossing(h.w, h.m, h.dir, p.l, left);
      if (c.kind === 'breach') left.breach--;
      c.i = i;
      c.t = h.t;
      c.s = s;
      out.push(c);
    }
    run += D;
  }
  return out;
}
function rdp(p, e) {
  if (p.length < 3) return p.slice();
  let m = 0,
    k = 0;
  const A = p[0],
    B = p[p.length - 1],
    dx = B.x - A.x,
    dz = B.z - A.z,
    L = Math.hypot(dx, dz);
  for (let i = 1; i < p.length - 1; i++) {
    const d = L > 0.05 ? Math.abs((p[i].x - A.x) * dz - (p[i].z - A.z) * dx) / L : hyp(p[i], A);
    if (d > m) {
      m = d;
      k = i;
    }
  }
  return m > e
    ? rdp(p.slice(0, k + 1), e)
        .slice(0, -1)
        .concat(rdp(p.slice(k), e))
    : [A, B];
}
const snap = (p, rad = 3) => {
  const i = nav.cell(a.set(p.x, levelY(p.l), p.z), rad, true);
  return i >= 0 ? nav.pos(i) : null;
};
/* start: Vector3 the bot stands on. raw: [{x,z,l,via?}]. kit: op.gear. Returns { nodes, cross, notes, ok }.
   nodes are Vector3 with kind walk|break|vault|drop|breach, exactly what Brain.follow() walks along. */
export function solve(start, raw, kit) {
  const cross = crossings(raw, kit || {}),
    nodes = [],
    notes = cross.filter(c => c.text).map(c => ({ x: c.x, z: c.z, l: c.l, text: c.text })),
    W = [];
  // split the ink at its crossings and thin out what lies between
  let part = [];
  const flush = () => {
    if (part.length) {
      const r = part.length > 2 ? rdp(part, 0.3) : part;
      for (const p of r) W.push({ p });
    }
    part = [];
  };
  let ci = 0;
  for (let i = 0; i < raw.length; i++) {
    while (ci < cross.length && cross[ci].i === i) {
      const c = cross[ci++];
      if (c.text) {
        // no way through: do not walk him up to a dead end first
        part = [];
        while (W.length && W[W.length - 1].p && !W[W.length - 1].hard) W.pop();
        continue;
      }
      part = part.filter(p => hyp(p, c) > 0.7 || p.l !== c.l);
      flush();
      W.push({ c });
    }
    const p = raw[i],
      c = W[W.length - 1]?.c;
    if (p.via === 'stair') {
      flush();
      W.push({ p, hard: true });
      continue;
    }
    if (c && !part.length && c.l === p.l && hyp(p, c) < 0.7 && i < raw.length - 1) continue;
    part.push(p);
  }
  flush();
  let cur = start.clone(),
    ok = true;
  const push = path => {
      for (const n of path) {
        const last = nodes[nodes.length - 1];
        if (last && last.kind === 'walk' && n.kind === 'walk' && last.distanceTo(n) < 0.12) continue;
        nodes.push(n);
      }
    },
    go = (to, o) => {
      let p = nav.path(cur, to, o || OPT);
      if (!p && !o) p = nav.path(cur, to, WALK);
      if (!p) return false;
      const straight = hyp(cur, to) + Math.abs(cur.y - to.y) * 2;
      push(p);
      cur = p[p.length - 1].clone();
      return { detour: len(p) > straight * 2.4 + 5 };
    };
  const mk = (v, kind, x) => Object.assign(v, { kind }, x);
  for (let k = 0; k < W.length; k++) {
    const w = W[k];
    if (w.p) {
      const last = k === W.length - 1,
        q = snap(w.p, last ? 6 : 3);
      if (!q) {
        if (last) notes.push({ ...w.p, text: 'He cannot stand there' });
        continue;
      }
      if (!last && !w.hard && hyp(q, cur) < 0.35 && Math.abs(q.y - cur.y) < 0.5) continue;
      if (!go(q)) {
        if (last) {
          ok = false;
          notes.push({ ...w.p, text: 'No way through here' });
        }
      }
      continue;
    }
    const c = w.c;
    if (c.kind === 'hatch') {
      const h = hatches(c.l).find(q => q.id === c.id);
      let out = null,
        bd = 1e9;
      for (let i = 0; i < 8; i++) {
        const q = snap({ x: h.x + Math.cos(i * 0.785) * 1.35, z: h.z + Math.sin(i * 0.785) * 1.35, l: c.l }, 1);
        if (q && Math.hypot(q.x - h.x, q.z - h.z) > 0.95 && hyp(q, cur) < bd) {
          bd = hyp(q, cur);
          out = q;
        }
      }
      const below = levelAt(h.y - 3),
        inn = snap({ x: h.x, z: h.z, l: below }, 4);
      if (!out || !inn || !go(out)) {
        notes.push({ x: h.x, z: h.z, l: c.l, text: 'This hatch is blocked' });
        continue;
      }
      nodes.push(mk(out.clone(), 'breach', { hole: true, at: new V(h.x, h.y, h.z), in: inn.clone(), out: out.clone() }));
      nodes.push(mk(new V(h.x, inn.y, h.z), 'drop'));
      nodes.push(mk(inn.clone(), 'walk'));
      cur = inn.clone();
      continue;
    }
    if (c.o) {
      const p = c.o.panel,
        // which side does he come from: normal side when he moves against the normal
        nd = p.ax ? p.n[0] : p.n[2],
        s = nd * c.dir < 0 ? 0 : 1,
        A = snap({ x: c.o.sides[s].x, z: c.o.sides[s].z, l: c.l }, 2),
        B = snap({ x: c.o.sides[1 - s].x, z: c.o.sides[1 - s].z, l: c.l }, 2);
      if (!A || !B || !go(A)) {
        notes.push({ x: c.x, z: c.z, l: c.l, text: 'Blocked, he goes round' });
        c.kind = 'no';
        continue;
      }
      if (c.kind === 'door') {
        if (!go(B, { danger: 0, noVault: true, barr: 0, partial: false })) c.kind = 'no';
        else c.ok = true;
      } else {
        const keep = cur.clone(),
          v = nav.path(cur, B, { danger: 0, vault: 0.05, drop: 40, partial: false });
        if (v && len(v) < 5 && v.some(n => n.kind === 'vault')) {
          push(v);
          cur = v[v.length - 1].clone();
          c.ok = true;
        } else {
          cur = keep;
          c.kind = 'no';
          notes.push({ x: c.x, z: c.z, l: c.l, text: 'Cannot climb in here, he goes round' });
        }
      }

      continue;
    }
    // a charge on the wall
    const { wall: p, sg, sp } = c;
    if (!go(sp.out)) {
      c.kind = 'no';
      notes.push({ x: c.x, z: c.z, l: c.l, text: 'He cannot reach this wall, he goes round' });
      continue;
    }
    const out = sp.out,
      inn = sp.in;
    c.ok = true;
    nodes.push(
      mk(out.clone(), 'breach', { wall: p, at: new V(c.x, out.y, c.z), n: new V(p.n[0] * sg, 0, p.n[2] * sg), in: inn.clone(), out: out.clone() }),
    );
    nodes.push(mk(inn.clone(), 'walk'));
    cur = inn.clone();
  }
  return { nodes, cross, notes, ok: ok && nodes.length > 0, len: len(nodes) };
}
// nearest place on the solved route to a point, as [node index before, t, distance]
export function nearest(nodes, x, z, l) {
  let b = null,
    bd = 1e9;
  const y = levelY(l);
  for (let i = 0; i < nodes.length; i++) {
    const p = nodes[i],
      q = nodes[i + 1];
    if (Math.abs(p.y - y) > 1.4 || (q && Math.abs(q.y - y) > 1.4)) continue;
    let t = 0;
    if (q) {
      const dx = q.x - p.x,
        dz = q.z - p.z,
        L = dx * dx + dz * dz;
      t = L ? Math.max(0, Math.min(1, ((x - p.x) * dx + (z - p.z) * dz) / L)) : 0;
    }
    const d = Math.hypot(p.x + (q ? (q.x - p.x) * t : 0) - x, p.z + (q ? (q.z - p.z) * t : 0) - z);
    if (d < bd - 1e-4) {
      bd = d;
      b = [i, t, d];
    }
  }
  return b;
}
export { stairEnd };
