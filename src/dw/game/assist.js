// Aim assist that knows about limbs. It works on the limb nearest the dot – never on a preferred body part – and gives:
// friction (slower look while crossing it), a light pull along it while the thumb is moving, and it keeps up with the limb when it moves.
// The head slows the view like everything else but never pulls.
import { G } from '../core/ctx.js';
import { clamp, wrap, smooth } from '../core/pose.js';
import { I } from './input.js';
import { set } from './settings.js';
const SEG = [
  ['thighL', 'shinL', 0.085],
  ['thighR', 'shinR', 0.085],
  ['shinL', 'footL', 0.065],
  ['shinR', 'footR', 0.065],
  ['armL', 'forearmL', 0.06],
  ['armR', 'forearmR', 0.06],
  ['forearmL', 'handL', 0.05],
  ['forearmR', 'handR', 0.05],
  ['hips', 'chest', 0.15],
  ['neck', 'head', 0.11],
];
const out = { friction: 1, yaw: 0, pitch: 0, char: null, seg: '' };
let lc = null,
  ls = -1,
  lyaw = 0,
  lpit = 0,
  lt = 0,
  idx = null;
export const target = out;
export function assist(rig, dt) {
  out.friction = 1;
  out.yaw = out.pitch = 0;
  const st = set.assist,
    p = G.player,
    cam = G.camera.position;
  if (I.mode === 'mouse' || !st || !p) {
    out.char = lc = null;
    return out;
  }
  idx ||= SEG.map(s => [G.J[s[0]] * 3, G.J[s[1]] * 3]);
  let best = 1e9,
    bc = null,
    bs = -1,
    by = 0,
    bp = 0,
    bt = 0;
  const cone = 0.075;
  for (const c of G.chars) {
    if (c === p || c.state === 'dead') continue;
    const w = c.out.wp,
      D = Math.hypot(w[0] - cam.x, w[1] - cam.y, w[2] - cam.z);
    if (D > 45 || D < 0.6) continue;
    if (Math.abs(wrap(Math.atan2(w[0] - cam.x, w[2] - cam.z) - rig.yaw)) > 0.12 + 1.2 / D) continue;
    for (let s = 0; s < SEG.length; s++) {
      const A = idx[s][0],
        B = idx[s][1],
        y0 = wrap(Math.atan2(w[A] - cam.x, w[A + 2] - cam.z) - rig.yaw),
        y1 = wrap(Math.atan2(w[B] - cam.x, w[B + 2] - cam.z) - rig.yaw);
      const p0 = Math.atan2(w[A + 1] - cam.y, Math.hypot(w[A] - cam.x, w[A + 2] - cam.z)) - rig.pitch,
        p1 = Math.atan2(w[B + 1] + (s === 9 ? 0.1 : 0) - cam.y, Math.hypot(w[B] - cam.x, w[B + 2] - cam.z)) - rig.pitch;
      const ey = y1 - y0,
        ep = p1 - p0,
        L = ey * ey + ep * ep || 1e-9,
        u = clamp(-(y0 * ey + p0 * ep) / L, 0.05, 0.95),
        qy = y0 + ey * u,
        qp = p0 + ep * u,
        r = SEG[s][2] / D,
        d = Math.max(0, Math.hypot(qy, qp) - r) + (c === lc && s === ls ? -0.004 : 0);
      if (d < best) {
        best = d;
        bc = c;
        bs = s;
        by = qy;
        bp = qp;
        bt = u;
      }
    }
  }
  if (!bc || best > cone) {
    out.char = lc = null;
    return out;
  }
  const n = 1 - smooth(0, cone, Math.max(0, best)),
    active = I.looking < 0.12,
    moving = Math.hypot(I.sx, I.sy) > 0.1 || Math.hypot(bc.root.vx, bc.root.vz) > 0.3;
  out.char = bc;
  out.seg = SEG[bs][1];
  out.friction = 1 - 0.52 * st * n;
  const ay = by + rig.yaw,
    ap = bp + rig.pitch;
  if (bc === lc && bs === ls && Math.abs(bt - lt) < 0.2 && (active || moving || I.fire)) {
    const m = 0.55 * st * n;
    out.yaw += clamp(wrap(ay - lyaw), -0.03, 0.03) * m;
    out.pitch += clamp(ap - lpit, -0.03, 0.03) * m * 0.6;
  }
  if (bs !== 9 && active && (p.intent.aiming || p.intent.ready)) {
    const g = 1 - Math.exp(-3.2 * st * n * dt),
      l = Math.hypot(by, bp) || 1,
      k = Math.min(1, (0.22 * dt) / (l * g + 1e-6));
    out.yaw += by * g * k;
    out.pitch += bp * g * k * 0.7;
  }
  lc = bc;
  ls = bs;
  lyaw = ay + 0;
  lpit = ap;
  lt = bt;
  return out;
}
