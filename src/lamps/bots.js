// What bots make of lights and lasers: when they switch their own on, whom a light gives away, and what it does to somebody who looks into one.
// In the bright house nearly nothing of this happens. In the dark a light finds people and is found itself, for both sides by the same rules.
import * as THREE from 'three';
import { G, clamp, damp, standing } from '../core/ctx.js';
import { G as D } from '../dw/core/ctx.js';
const V = THREE.Vector3,
  rnd = Math.random,
  a = new V(),
  b = new V(),
  q = new THREE.Quaternion(),
  CONE = 0.9; // cosine of the part of a beam that shows somebody up
const lens = (op, p, d) => {
  const h = op.human?.hold,
    m = h?.gun?.m;
  if (!m || !h.rp) return false;
  q.set(h.rq[0], h.rq[1], h.rq[2], h.rq[3]);
  p.fromArray(m.lamp || m.muzzle).applyQuaternion(q);
  p.x += h.rp[0];
  p.y += h.rp[1];
  p.z += h.rp[2];
  d.set(0, 0, 1).applyQuaternion(q);
  return true;
};
const shine = new Map(); // op -> { p, d, end, n, t }: his beam, looked up a few times a second
let stamp = -1;
function beams() {
  if (stamp === G.frame) return shine;
  stamp = G.frame;
  for (const [o] of shine) if (!(o.lamp & 1) || !standing(o)) shine.delete(o);
  for (const o of G.ops.list) {
    if (!(o.lamp & 1) || !standing(o)) continue;
    let s = shine.get(o);
    if (!s) shine.set(o, (s = { p: new V(), d: new V(), end: new V(), n: new V(), t: 0, L: 0 }));
    if (!lens(o, s.p, s.d)) {
      shine.delete(o);
      continue;
    }
    if ((s.t -= G.dt) > 0) continue;
    s.t = 0.15 + rnd() * 0.05;
    const w = G.world.raycast(s.p, s.d, 18, { bullet: true, ignoreGlass: true });
    s.L = w ? w.dist : 99;
    if (w) {
      s.end.copy(w.point).addScaledVector(w.normal, 0.12);
      s.n.copy(w.normal);
    }
  }
  return shine;
}
const dark = p => clamp(1 - (G.light?.at?.(p.x, p.y + 1, p.z) ?? 0.3) * 6, 0, 1);
/** how much more, or less, of somebody there is to see than daylight would show. 1: nothing special */
export function shown(o, n, dist) {
  const night = G.map?.night ? 1 : 0;
  let k = 1;
  if (night) k = 1 - 0.55 * dark(n.pos) * clamp((dist - 2) / 6, 0, 1); // a man in the dark, some way off
  if (n.lamp & 1) {
    const s = beams().get(n);
    if (s) {
      a.copy(o.eye).sub(s.p).normalize();
      const f = a.dot(s.d); // is it pointed at me?
      k += (f > 0.8 ? 1.3 : f > 0 ? 0.5 : 0.25) * (night ? 1 : 0.35);
    }
  }
  if (n.lamp & 2) k += night ? 0.15 : 0.05;
  if (night)
    for (const [m, s] of beams()) {
      if (m === n) continue;
      a.copy(n.pos).setY(n.pos.y + 1).sub(s.p);
      const L = a.length();
      if (L < s.L + 0.6 && L < 16 && a.dot(s.d) / L > CONE) {
        k += 1.1; // in somebody's beam
        break;
      }
    }
  return k;
}
/** once per frame for every bot */
export function mind(B, dt) {
  const o = B.op,
    M = G.match,
    now = G.time,
    st = o.stats || {};
  // ---- a light in his eyes
  if ((B.glareN = (B.glareN || 0) - dt) <= 0) {
    B.glareN = 0.12;
    let g = 0,
      by = null;
    for (const [m, s] of beams()) {
      if (m === o || m.team === o.team) continue;
      a.copy(o.eye).sub(s.p);
      const L = a.length();
      if (L > 18 || L > s.L + 0.8) continue;
      const f = a.divideScalar(L).dot(s.d);
      if (f < 0.955) continue;
      const turn = Math.sin(o.aimY) * a.x + Math.cos(o.aimY) * a.z; // 1: he looks straight into it
      if (turn < 0.15 || !G.world.los(o.eye, s.p) || G.gadgets?.smokeBlocks?.(o.eye, s.p)) continue;
      // a beam on his chest is in his eyes too. By day it is less, but nobody shoots well into one
      const k = clamp((f - 0.955) / 0.025, 0, 1) * clamp(1.4 - L / 16, 0.2, 1) * clamp((turn - 0.15) / 0.45, 0, 1) * (0.6 + 0.4 * dark(o.pos));
      if (k > g) {
        g = k;
        by = m;
      }
    }
    B.glareTo = g;
    if (g > 0.4 && by && B.dazzled) B.dazzled(by, g);
  }
  // it takes a moment before he sees again: longer after a flashbang (dazeT)
  B.glare = Math.max(damp(B.glare || 0, B.glareTo || 0, (B.glareTo || 0) > (B.glare || 0) ? 16 : 1.5, dt), clamp(((B.dazeT || 0) - now) / 2, 0, 1));
  // ---- light on a wall or on the floor where nobody of ours is
  if (G.map?.night && M.phase === 'action' && (B.spotN = (B.spotN ?? rnd()) - dt) <= 0) {
    B.spotN = 0.35 + rnd() * 0.25;
    if (!B.target)
      for (const [m, s] of beams()) {
        if (m.team === o.team || m.civ || s.L > 18) continue;
        const L = s.end.distanceTo(o.eye);
        if (L > 11 || dark(s.end) < 0.35) continue;
        a.copy(s.end).sub(o.eye).divideScalar(L || 1);
        if (-Math.sin(o.aimY) * a.x - Math.cos(o.aimY) * a.z < 0.35 || !G.world.los(o.eye, s.end)) continue;
        // it came from there, roughly
        const er = 0.8 + s.L * 0.22;
        b.copy(m.pos);
        b.x += (rnd() * 2 - 1) * er;
        b.z += (rnd() * 2 - 1) * er;
        if (B.ears && B.ears.length < 8 && !B.ears.some(e => e.src === m)) B.ears.push({ at: now + 0.25 + rnd() * 0.3, p: b.clone(), src: m, kind: 'light', er });
        break;
      }
  }
  // ---- his own switch
  if ((B.lampN = (B.lampN || 0) - dt) > 0) return;
  B.lampN = 0.25 + rnd() * 0.2;
  const has = (st.light ? 1 : 0) | (st.laser ? 2 : 0);
  let want = 0;
  if (has && M.phase === 'action' && standing(o)) {
    const quiet = !!G.rescue?.quiet,
      moving = o.vel.x * o.vel.x + o.vel.z * o.vel.z > 0.35,
      black = !!G.map?.night || dark(o.pos) > 0.75;
    if (B.target || moving) B.lampT = now;
    const idle = now - (B.lampT ?? now);
    if (o.team === G.player.op?.team && quiet) want = G.player.op.lamp || 0; // sneaking in: they do as he does
    else if (black) {
      if (B.calm) want = 1; // a guard on his round
      else if (B.target) want = 3;
      else if (o.team === 'attack') want = B.out && idle < 4 ? 0 : idle < 2.5 ? 3 : 2;
      else want = idle < 1.2 && now - (B.seenAny || -99) < 25 ? 3 : 0; // who waits, waits in the dark
      // the careful ones go without, the elite nearly always
      if ((B.shy ??= rnd()) < (B.sk?.dark ?? 0.2) && !B.calm && !B.target) want &= 2;
    } else want = B.target || o.aimUp > 0.5 ? 2 : 0;
  }
  o.lamp = want & has;
}
export const forget = () => shine.clear();
G.on('phase', forget);
void D;
