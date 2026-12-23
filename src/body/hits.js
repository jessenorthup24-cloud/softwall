// Where a bullet meets a man: his real parts, eighteen rounded shapes on the joints of the pose that is on screen. Works the same for the ones
// that are only animated and the ones made of muscle, and costs nothing until a ray passes close by.
import { S } from '../dw/core/pose.js';
import { SOLE } from '../dw/physics/human.js';
let L = null;
const P = n => {
  const j = S.J[n] * 3;
  return [S.pos[j], S.pos[j + 1], S.pos[j + 2]];
};
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
export const ZONE = { head: 'head', torso: 'torso', pelvis: 'torso', arm: 'arm', hand: 'arm', leg: 'leg', foot: 'leg' };
function build() {
  L = [];
  const add = (joint, bname, region, side, a, b, r) => {
    const j = S.J[joint],
      o = P(joint),
      loc = p => p.map((x, i) => x - o[i]);
    L.push({ j, joint, bname, region, side, a: loc(a), b: b && loc(b), r, box: null });
  };
  const box = (joint, bname, region, c, h) => {
    const o = P(joint);
    L.push({ j: S.J[joint], joint, bname, region, side: null, a: c.map((x, i) => x - o[i]), b: null, r: 0, box: h });
  };
  add('head', 'head', 'head', null, [0, 1.655, 0.035], [0, 1.735, 0.022], 0.112);
  add('neck', 'head', 'head', null, P('neck'), [0, 1.62, 0.02], 0.062);
  box('chest', 'chest', 'torso', [0, 1.42, 0.008], [0.178, 0.145, 0.142]);
  box('spine1', 'spine', 'torso', [0, 1.2, 0.018], [0.155, 0.11, 0.122]);
  box('hips', 'hips', 'pelvis', [0, 0.985, 0.012], [0.165, 0.115, 0.125]);
  for (const s of ['L', 'R']) {
    const A = P('arm' + s),
      F = P('forearm' + s),
      H = P('hand' + s),
      T = P('thigh' + s),
      K = P('shin' + s),
      N = P('foot' + s),
      M = P('middle1' + s);
    add('clav' + s, 'clav' + s, 'arm', s, mix(P('clav' + s), A, 0.6), A, 0.072);
    add('arm' + s, 'arm' + s, 'arm', s, A, F, 0.06);
    add('forearm' + s, 'forearm' + s, 'arm', s, F, H, 0.048);
    add('hand' + s, 'hand' + s, 'hand', s, H, mix(H, M, 1.3), 0.042);
    add('thigh' + s, 'thigh' + s, 'leg', s, mix(T, K, 0.05), K, 0.084);
    add('shin' + s, 'shin' + s, 'leg', s, K, N, 0.062);
    add('foot' + s, 'foot' + s, 'foot', s, [N[0], 0.045, N[2] + SOLE.heel + 0.04], [N[0], 0.04, N[2] + SOLE.toe - 0.05], 0.05);
  }
}
export const shapes = () => (L || build(), L);
const p0 = [0, 0, 0],
  p1 = [0, 0, 0],
  n = [0, 0, 0];
function rot(o, q, i, v) {
  const qx = q[i],
    qy = q[i + 1],
    qz = q[i + 2],
    w = q[i + 3],
    tx = 2 * (qy * v[2] - qz * v[1]),
    ty = 2 * (qz * v[0] - qx * v[2]),
    tz = 2 * (qx * v[1] - qy * v[0]);
  o[0] = v[0] + w * tx + qy * tz - qz * ty;
  o[1] = v[1] + w * ty + qz * tx - qx * tz;
  o[2] = v[2] + w * tz + qx * ty - qy * tx;
  return o;
}
const inv = [0, 0, 0, 1];
/** nearest part on the ray, or null. o,d: arrays; out is filled */
export function castPose(pose, ox, oy, oz, dx, dy, dz, max, out) {
  if (!L) build();
  let best = max,
    hit = null;
  const wp = pose.wp,
    wq = pose.wq;
  for (const s of L) {
    const j3 = s.j * 3,
      j4 = s.j * 4;
    rot(p0, wq, j4, s.a);
    p0[0] += wp[j3];
    p0[1] += wp[j3 + 1];
    p0[2] += wp[j3 + 2];
    if (s.box) {
      const x = ox - p0[0],
        y = oy - p0[1],
        z = oz - p0[2];
      inv[0] = -wq[j4];
      inv[1] = -wq[j4 + 1];
      inv[2] = -wq[j4 + 2];
      inv[3] = wq[j4 + 3];
      const o = rot([0, 0, 0], inv, 0, [x, y, z]),
        d = rot([0, 0, 0], inv, 0, [dx, dy, dz]);
      let t0 = 0,
        t1 = best,
        ax = -1,
        sg = 1,
        ok = true;
      for (let i = 0; i < 3 && ok; i++) {
        const h = s.box[i];
        if (Math.abs(d[i]) < 1e-9) {
          if (Math.abs(o[i]) > h) ok = false;
          continue;
        }
        let a = (-h - o[i]) / d[i],
          b = (h - o[i]) / d[i],
          g = -1;
        if (a > b) {
          const q = a;
          a = b;
          b = q;
          g = 1;
        }
        if (a > t0) {
          t0 = a;
          ax = i;
          sg = g;
        }
        if (b < t1) t1 = b;
        if (t0 > t1) ok = false;
      }
      if (!ok || t0 >= best) continue;
      best = t0;
      hit = s;
      n[0] = n[1] = n[2] = 0;
      if (ax >= 0) n[ax] = sg;
      else n[2] = 1;
      rot(out.n, wq, j4, n);
      continue;
    }
    rot(p1, wq, j4, s.b);
    p1[0] += wp[j3];
    p1[1] += wp[j3 + 1];
    p1[2] += wp[j3 + 2];
    const ux = p1[0] - p0[0],
      uy = p1[1] - p0[1],
      uz = p1[2] - p0[2],
      wx = ox - p0[0],
      wy = oy - p0[1],
      wz = oz - p0[2],
      uu = ux * ux + uy * uy + uz * uz,
      ud = ux * dx + uy * dy + uz * dz,
      uw = ux * wx + uy * wy + uz * wz,
      dw = dx * wx + dy * wy + dz * wz,
      den = uu - ud * ud;
    let k = den > 1e-7 ? (uw - ud * dw) / den : 0;
    k = k < 0 ? 0 : k > 1 ? 1 : k;
    const cx = p0[0] + ux * k,
      cy = p0[1] + uy * k,
      cz = p0[2] + uz * k,
      mx = cx - ox,
      my = cy - oy,
      mz = cz - oz,
      tc = mx * dx + my * dy + mz * dz,
      r2 = mx * mx + my * my + mz * mz - tc * tc;
    if (r2 > s.r * s.r) continue;
    const t = tc - Math.sqrt(s.r * s.r - r2);
    if (t < 0 || t >= best) continue;
    best = t;
    hit = s;
    const px = ox + dx * t - cx,
      py = oy + dy * t - cy,
      pz = oz + dz * t - cz,
      l = Math.hypot(px, py, pz) || 1;
    out.n[0] = px / l;
    out.n[1] = py / l;
    out.n[2] = pz / l;
  }
  if (!hit) return null;
  out.t = best;
  out.s = hit;
  // what he wears there
  let surface = 'flesh';
  if (hit.bname === 'chest' || hit.joint === 'head') {
    const j4 = hit.j * 4,
      j3 = hit.j * 3;
    inv[0] = -wq[j4];
    inv[1] = -wq[j4 + 1];
    inv[2] = -wq[j4 + 2];
    inv[3] = wq[j4 + 3];
    const l = rot([0, 0, 0], inv, 0, [ox + dx * best - wp[j3], oy + dy * best - wp[j3 + 1], oz + dz * best - wp[j3 + 2]]),
      m = rot([0, 0, 0], inv, 0, out.n);
    if (hit.joint === 'head') {
      if (l[1] > 0.12 || (l[1] > 0.07 && l[2] < 0)) surface = 'helmet';
    } else if (Math.abs(m[2]) > 0.6 && Math.abs(l[0]) < 0.14 && l[1] > -0.06 && l[1] < 0.2) surface = 'plate';
  }
  out.surface = surface;
  return out;
}
