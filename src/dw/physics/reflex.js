// Pose helpers for reflexes. Everything here only edits goal poses; muscles do the rest.
import { S, qmul, qrot, qarc, qaxis, qnlerp, setq, ik2 } from '../core/pose.js';
const T = new Float32Array(32);
/** world axis-angle rotation applied to joint j (and everything after it) */
export function bend(pose, j, ax, ay, az, ang) {
  if (Math.abs(ang) < 1e-4) return;
  qaxis(T, 0, ax, ay, az, ang);
  pose.rotWorld(j, T[0], T[1], T[2], T[3]);
}
/** local rotation set: about the joint's own rest axes */
export function setLocal(pose, j, x, y, z) {
  qaxis(T, 0, 1, 0, 0, x);
  qaxis(T, 4, 0, 1, 0, y);
  qaxis(T, 8, 0, 0, 1, z);
  qmul(T, 12, T, 4, T, 0);
  qmul(pose.q, j * 4, T, 8, T, 12);
}
/** out = shortest rotation of `from` world quat so that its local dir a points to b – then rolled so local dir c points toward d */
const F = {}; // hand frames in rest space: finger direction and palm normal (out of the palm)
function handFrame(s) {
  if (F[s]) return F[s];
  const p = n => {
    const j = S.J[n + s] * 3;
    return [S.pos[j], S.pos[j + 1], S.pos[j + 2]];
  };
  const h = p('hand'),
    m = p('middle1'),
    i = p('index1'),
    k = p('pinky1');
  const u = [m[0] - h[0], m[1] - h[1], m[2] - h[2]],
    a = [i[0] - k[0], i[1] - k[1], i[2] - k[2]];
  let n = [u[1] * a[2] - u[2] * a[1], u[2] * a[0] - u[0] * a[2], u[0] * a[1] - u[1] * a[0]];
  const sg = s === 'L' ? 1 : -1;
  n = n.map(x => x * sg);
  const l = Math.hypot(...n),
    lu = Math.hypot(...u);
  return (F[s] = { u: u.map(x => x / lu), n: n.map(x => x / l) });
}
/** world quat for a hand whose fingers point along f and whose palm faces n (n is made perpendicular to f) */
export function handQ(out, s, fx, fy, fz, nx, ny, nz) {
  const H = handFrame(s),
    u = H.u,
    m = H.n;
  const l = Math.hypot(fx, fy, fz) || 1;
  fx /= l;
  fy /= l;
  fz /= l;
  let k = nx * fx + ny * fy + nz * fz;
  nx -= k * fx;
  ny -= k * fy;
  nz -= k * fz;
  qarc(T, 0, u[0], u[1], u[2], fx, fy, fz);
  qrot(T, 4, T, 0, m[0], m[1], m[2]);
  const cx = T[5] * nz - T[6] * ny,
    cy = T[6] * nx - T[4] * nz,
    cz = T[4] * ny - T[5] * nx,
    si = cx * fx + cy * fy + cz * fz,
    co = T[4] * nx + T[5] * ny + T[6] * nz;
  qaxis(T, 8, fx, fy, fz, Math.atan2(si, co));
  qmul(T, 12, T, 8, T, 0);
  out[0] = T[12];
  out[1] = T[13];
  out[2] = T[14];
  out[3] = T[15];
  return out;
}
/** copy the locals of a limb chain from one pose to another, weighted */
export function copyLimb(dst, src, names, w = 1) {
  for (const j of names) {
    if (w >= 1) for (let a = 0; a < 4; a++) dst.q[j * 4 + a] = src.q[j * 4 + a];
    else qnlerp(dst.q, j * 4, dst.q, j * 4, src.q, j * 4, w);
  }
}
export { ik2 };
const tgt = [0, 0, 0],
  pole = [0, 0, 0],
  hq = [0, 0, 0, 1];
/** out = rotation taking rest dirs (a, h) to world dirs (b, n); a⊥h, b⊥n, unit */
function frameQ(out, a, h, b, n) {
  qarc(T, 0, a[0], a[1], a[2], b[0], b[1], b[2]);
  qrot(T, 4, T, 0, h[0], h[1], h[2]);
  const cx = T[5] * n[2] - T[6] * n[1],
    cy = T[6] * n[0] - T[4] * n[2],
    cz = T[4] * n[1] - T[5] * n[0];
  qaxis(T, 8, b[0], b[1], b[2], Math.atan2(cx * b[0] + cy * b[1] + cz * b[2], T[4] * n[0] + T[5] * n[1] + T[6] * n[2]));
  qmul(out, 0, T, 8, T, 0);
}
const AF = {};
function armFrame(s) {
  if (AF[s]) return AF[s];
  const o = n => {
    const j = S.J[n + s] * 3,
      v = [S.off[j], S.off[j + 1], S.off[j + 2]],
      l = Math.hypot(...v);
    return { v: v.map(x => x / l), l };
  };
  const a = o('forearm'),
    f = o('hand');
  const h = [a.v[1] * f.v[2] - a.v[2] * f.v[1], a.v[2] * f.v[0] - a.v[0] * f.v[2], a.v[0] * f.v[1] - a.v[1] * f.v[0]],
    l = Math.hypot(...h);
  return (AF[s] = { a: a.v, f: f.v, h: h.map(x => x / l), l1: a.l, l2: f.l });
}
const Q1 = [0, 0, 0, 1],
  Q2 = [0, 0, 0, 1],
  d1 = [0, 0, 0],
  d2 = [0, 0, 0],
  nn = [0, 0, 0];
/** put the hand of arm s at p with the elbow toward e. The elbow is a pure hinge and the upper arm gets the matching roll, so every goal is anatomically reachable.
 *  reach limited to `ext` of the arm length (elbow stays bent). q: world orientation of the hand (null: straight wrist). w: blend */
export function armTo(pose, s, px, py, pz, ex, ey, ez, ext = 0.93, q = null, w = 1) {
  const J = S.J,
    a = J['arm' + s],
    f = J['forearm' + s],
    h = J['hand' + s],
    A = a * 3,
    R = armFrame(s),
    { l1, l2 } = R,
    wp = pose.wp;
  let tx = px - wp[A],
    ty = py - wp[A + 1],
    tz = pz - wp[A + 2];
  const d = Math.hypot(tx, ty, tz) || 1e-3;
  tx /= d;
  ty /= d;
  tz /= d;
  const r = Math.max(Math.abs(l1 - l2) + 0.06, Math.min(d, (l1 + l2) * ext));
  let k = ex * tx + ey * ty + ez * tz;
  ex -= k * tx;
  ey -= k * ty;
  ez -= k * tz;
  let l = Math.hypot(ex, ey, ez);
  if (l < 0.02) {
    ex = 0;
    ey = -1;
    ez = 0.01;
    k = ey * ty + ez * tz;
    ex -= k * tx;
    ey -= k * ty;
    ez -= k * tz;
    l = Math.hypot(ex, ey, ez) || 1;
  }
  ex /= l;
  ey /= l;
  ez /= l;
  const c = Math.max(-1, Math.min(1, (l1 * l1 + r * r - l2 * l2) / (2 * l1 * r))),
    n = Math.sqrt(1 - c * c);
  d1[0] = tx * c + ex * n;
  d1[1] = ty * c + ey * n;
  d1[2] = tz * c + ez * n;
  d2[0] = (tx * r - d1[0] * l1) / l2;
  d2[1] = (ty * r - d1[1] * l1) / l2;
  d2[2] = (tz * r - d1[2] * l1) / l2;
  nn[0] = ey * tz - ez * ty;
  nn[1] = ez * tx - ex * tz;
  nn[2] = ex * ty - ey * tx;
  frameQ(Q1, R.a, R.h, d1, nn);
  frameQ(Q2, R.f, R.h, d2, nn);
  const L = pose.q,
    o = a * 4,
    u = f * 4,
    v = h * 4;
  for (let i = 0; i < 4; i++) {
    O[i] = L[o + i];
    O[4 + i] = L[u + i];
    O[8 + i] = L[v + i];
  }
  pose.setWorldQ(a, Q1[0], Q1[1], Q1[2], Q1[3]);
  pose.fk(a);
  pose.setWorldQ(f, Q2[0], Q2[1], Q2[2], Q2[3]);
  pose.fk(f);
  if (q) pose.setWorldQ(h, q[0], q[1], q[2], q[3]);
  else {
    L[v] = L[v + 1] = L[v + 2] = 0;
    L[v + 3] = 1;
  }
  if (w < 1) {
    qnlerp(L, o, O, 0, L, o, w);
    qnlerp(L, u, O, 4, L, u, w);
    qnlerp(L, v, O, 8, L, v, w);
  }
  pose.fk(a);
}
const O = new Float32Array(12);
/** close the fingers of hand s around something (amount 0..1), thumb opposed */
export function curl(pose, s, k) {
  const H = handFrame(s),
    u = H.u,
    m = H.n;
  const x = u[1] * m[2] - u[2] * m[1],
    y = u[2] * m[0] - u[0] * m[2],
    z = u[0] * m[1] - u[1] * m[0];
  for (const f of ['index', 'middle', 'ring', 'pinky'])
    for (let i = 1; i < 4; i++) qaxis(pose.q, S.J[f + i + s] * 4, x, y, z, k * (i === 1 ? 0.55 : 0.7));
  for (let i = 1; i < 4; i++) qaxis(pose.q, S.J['thumb' + i + s] * 4, x, y, z, k * 0.2);
}
export function legTo(pose, s, px, py, pz, kx, ky, kz, q) {
  const J = S.J;
  tgt[0] = px;
  tgt[1] = py;
  tgt[2] = pz;
  pole[0] = kx;
  pole[1] = ky;
  pole[2] = kz;
  ik2(pose, J['thigh' + s], J['shin' + s], J['foot' + s], tgt, pole, q, 1);
}
const LF = {};
function legFrame(s) {
  if (LF[s]) return LF[s];
  const o = n => {
    const j = S.J[n + s] * 3,
      v = [S.off[j], S.off[j + 1], S.off[j + 2]],
      l = Math.hypot(...v);
    return { v: v.map(x => x / l), l };
  };
  const a = o('shin'),
    f = o('foot'),
    hinge = v => {
      const k = v[0],
        x = [1 - k * v[0], -k * v[1], -k * v[2]],
        l = Math.hypot(...x);
      return x.map(n => n / l);
    };
  return (LF[s] = { a: a.v, f: f.v, h: hinge(a.v), k: hinge(f.v), l1: a.l, l2: f.l });
}
/** the ankle of leg s at p, the knee toward k. Like armTo: the knee is a pure hinge and only bends the way knees do, so the thigh turns in the hip for it */
export function kneeTo(pose, s, px, py, pz, kx, ky, kz) {
  const J = S.J,
    a = J['thigh' + s],
    f = J['shin' + s],
    A = a * 3,
    { a: ra, f: rf, h, k: hk, l1, l2 } = legFrame(s),
    wp = pose.wp;
  let tx = px - wp[A],
    ty = py - wp[A + 1],
    tz = pz - wp[A + 2];
  const d = Math.hypot(tx, ty, tz) || 1e-3;
  tx /= d;
  ty /= d;
  tz /= d;
  const r = Math.max(Math.abs(l1 - l2) + 0.16, Math.min(d, (l1 + l2) * 0.985)),
    q = kx * tx + ky * ty + kz * tz;
  kx -= q * tx;
  ky -= q * ty;
  kz -= q * tz;
  const l = Math.hypot(kx, ky, kz) || 1;
  kx /= l;
  ky /= l;
  kz /= l;
  const c = Math.max(-1, Math.min(1, (l1 * l1 + r * r - l2 * l2) / (2 * l1 * r))),
    n = Math.sqrt(1 - c * c);
  d1[0] = tx * c + kx * n;
  d1[1] = ty * c + ky * n;
  d1[2] = tz * c + kz * n;
  d2[0] = (tx * r - d1[0] * l1) / l2;
  d2[1] = (ty * r - d1[1] * l1) / l2;
  d2[2] = (tz * r - d1[2] * l1) / l2;
  nn[0] = ky * tz - kz * ty;
  nn[1] = kz * tx - kx * tz;
  nn[2] = kx * ty - ky * tx;
  frameQ(Q1, ra, h, d1, nn);
  frameQ(Q2, rf, hk, d2, nn);
  pose.setWorldQ(a, Q1[0], Q1[1], Q1[2], Q1[3]);
  pose.fk(a);
  pose.setWorldQ(f, Q2[0], Q2[1], Q2[2], Q2[3]);
  pose.fk(f);
}
export { hq };
