// Bullets. Hitscan with the real muzzle, real dispersion and weak penetration of limbs; tracers are drawn by fx from the 'shot' event.
import { G, emit, rnd } from '../core/ctx.js';
import { v3, qv, set3, n3 } from './vq.js';
const m = v3(),
  d = v3(),
  a = v3(),
  x = v3(),
  y = v3(),
  p = v3();
export function tickBallistics() {}
export function muzzleOf(h, o) {
  const g = h.gun;
  if (!g) return o;
  qv(o, h.oq, g.m.muzzle);
  o[0] += h.op[0];
  o[1] += h.op[1];
  o[2] += h.op[2];
  return o;
}
const gauss = () => {
  const r = Math.sqrt(-2 * Math.log(1 - rnd() * 0.999)),
    t = rnd() * 6.2832;
  return r * Math.cos(t);
};
export function fire(h) {
  const c = h.c,
    g = h.gun,
    I = c.intent;
  muzzleOf(h, m);
  qv(a, h.oq, [0, 0, 1]);
  set3(d, I.aim[0] - m[0], I.aim[1] - m[1], I.aim[2] - m[2]);
  const L = Math.hypot(d[0], d[1], d[2]);
  if (L < 0.6) d.set(a);
  n3(d);
  const hx = d[0],
    hy = d[1],
    hz = d[2]; // where the barrel is meant to point
  // a steady shooter's round goes where he looks; what the arms cannot hold (hits, bumps, one hand, recoil) is carried over from the real barrel
  const dot = Math.min(1, d[0] * a[0] + d[1] * a[1] + d[2] * a[2]),
    off = Math.acos(dot),
    X = I.exact;
  let easing = 0;
  if (X) {
    const ex = X[0] - m[0],
      ey = X[1] - m[1],
      ez = X[2] - m[2],
      el = Math.hypot(ex, ey, ez) || 1;
    easing = 1.3 * Math.acos(Math.min(1, (ex * hx + ey * hy + ez * hz) / el));
  }
  /* still swinging between near and far: not the shooter's fault */ const free = 0.05 + 0.03 * h.ads + easing,
    k = off > free ? (off - free) / off : 0;
  if (I.exact && L >= 0.6) {
    set3(d, I.exact[0] - m[0], I.exact[1] - m[1], I.exact[2] - m[2]);
    if (Math.hypot(d[0], d[1], d[2]) < 0.6) d.set(a);
    n3(d);
  }
  d[0] += (a[0] - hx) * k;
  d[1] += (a[1] - hy) * k;
  d[2] += (a[2] - hz) * k;
  n3(d);
  const u = Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0];
  set3(x, u[1] * d[2] - u[2] * d[1], u[2] * d[0] - u[0] * d[2], u[0] * d[1] - u[1] * d[0]);
  n3(x);
  set3(y, d[1] * x[2] - d[2] * x[1], d[2] * x[0] - d[0] * x[2], d[0] * x[1] - d[1] * x[0]);
  const sp = h.spread * 0.5,
    ps = g.pellets > 1 ? g.spread * 0.5 : 0,
    ax = gauss() * (g.pellets > 1 ? h.spread * 0.25 : sp),
    ay = gauss() * (g.pellets > 1 ? h.spread * 0.25 : sp);
  const o = [m[0], m[1], m[2]];
  let ends = [];
  // muzzle poked through a wall or a body: trace from the breech
  const back = Math.min(0.55, g.m.muzzle[2] + 0.1);
  const st = [m[0] - a[0] * back, m[1] - a[1] * back, m[2] - a[2] * back];
  const blk = G.world.raycast(st, [a[0], a[1], a[2]], back, { ignore: c });
  const from = blk ? st : o;
  for (let i = 0; i < g.pellets; i++) {
    const ex = ax + gauss() * ps,
      ey = ay + gauss() * ps,
      dir = [d[0] + x[0] * ex + y[0] * ey, d[1] + x[1] * ex + y[1] * ey, d[2] + x[2] * ex + y[2] * ey];
    n3(dir);
    ends.push(trace(c, g, from, dir));
  }
  emit('shot', { char: c, gun: g, muzzle: o, dir: [d[0], d[1], d[2]], ends, hold: h });
}
function trace(c, g, o, dir) {
  let pow = 1,
    from = o,
    last = null,
    ign = c;
  for (let n = 0; n < 3; n++) {
    const r = G.world.raycast(from, dir, 120, { ignore: ign });
    if (!r)
      return last && n
        ? [from[0] + dir[0] * 40, from[1] + dir[1] * 40, from[2] + dir[2] * 40]
        : [o[0] + dir[0] * 90, o[1] + dir[1] * 90, o[2] + dir[2] * 90];
    last = r;
    const fall = g.pellets > 1 ? Math.max(0.45, 1 - Math.max(0, r.dist - 9) / 30) : Math.max(0.6, 1 - Math.max(0, r.dist - 60) / 160);
    if (r.char) {
      const lim = r.region === 'arm' || r.region === 'hand' || r.region === 'leg' || r.region === 'foot';
      const arm = r.surface === 'plate' ? (g.impulse > 10 ? 0.75 : 0.4) : r.surface === 'helmet' ? (g.impulse > 5 ? 0.9 : 0.6) : 1;
      const hit = {
        point: r.point,
        normal: r.normal,
        dir,
        impulse: g.impulse * pow * fall,
        damage: g.dmg * pow * fall * arm,
        joint: r.joint,
        region: r.region,
        side: r.side,
        surface: r.surface,
        gun: g,
        by: c,
      };
      const alive = r.char.state !== 'dead';
      r.char.body?.hit(hit);
      emit('impact', { ...hit, char: r.char, exit: lim && r.surface === 'flesh' });
      if (lim && r.surface === 'flesh' && g.pellets === 1 && pow > 0.4 && g.cls !== 'pistol') {
        pow *= 0.45;
        from = [r.point[0] + dir[0] * 0.16, r.point[1] + dir[1] * 0.16, r.point[2] + dir[2] * 0.16];
        ign = r.char === c ? c : r.char;
        continue;
      }
      return r.point;
    }
    if (r.handle && r.handle.mass > 0)
      G.world.impulse(r.handle, [dir[0] * g.impulse * pow, dir[1] * g.impulse * pow, dir[2] * g.impulse * pow], r.point);
    emit('impact', { point: r.point, normal: r.normal, surface: r.surface, dir, gun: g, by: c, handle: r.handle, power: g.impulse * pow });
    if (r.surface === 'wood' && pow > 0.4 && g.impulse > 4) {
      pow *= 0.5;
      const nx = [r.point[0] + dir[0] * 0.32, r.point[1] + dir[1] * 0.32, r.point[2] + dir[2] * 0.32];
      from = nx;
      continue;
    }
    return r.point;
  }
  return last ? last.point : o;
}
