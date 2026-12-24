// Arm solver for held things. Unlike core ik2 it also gets the roll right: the elbow always bends about its anatomical hinge, so sleeves do not wring and the physical elbow joint can follow.
import { S, qmul, qrot, qnlerp } from '../core/pose.js';
import { v3, q4, set3, basis, qcm, n3, qv } from './vq.js';
import { HAND } from './hand.js';
const cr = (o, a, b) => set3(o, a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]);
export const ARM = {};
const A = v3(),
  F = v3(),
  N = v3(),
  C = v3(),
  P = v3(),
  T = v3(),
  Q = q4(),
  id = q4(),
  K = new Float32Array(16);
export function initArms() {
  for (const s of ['L', 'R']) {
    const J = S.J,
      a = J['arm' + s],
      f = J['forearm' + s],
      h = J['hand' + s],
      g = i => S.pos.subarray(i * 3, i * 3 + 3),
      ua = n3(v3().map((_, i) => g(f)[i] - g(a)[i])),
      uf = n3(v3().map((_, i) => g(h)[i] - g(f)[i])),
      hn = n3(cr(v3(), ua, uf));
    const l1 = Math.hypot(...S.off.subarray(f * 3, f * 3 + 3)),
      l2 = Math.hypot(...S.off.subarray(h * 3, h * 3 + 3));
    ARM[s] = {
      a,
      f,
      h,
      clav: J['clav' + s],
      l1,
      l2,
      len: l1 + l2,
      end: s === 'L' ? J.pinky3L : J.pinky3R,
      qa: basis(q4(), ua, hn, cr(v3(), ua, hn)),
      qf: basis(q4(), uf, hn, cr(v3(), uf, hn)),
      sx: s === 'L' ? 1 : -1,
    };
  }
}
/** forward kinematics of joints a..b only (each arm is one contiguous block) */
export function fkr(p, a, b) {
  const { q, wq, wp } = p,
    par = S.parent,
    off = S.off;
  for (let j = a; j <= b; j++) {
    const k = par[j];
    qmul(wq, j * 4, wq, k * 4, q, j * 4);
    qrot(wp, j * 3, wq, k * 4, off[j * 3], off[j * 3 + 1], off[j * 3 + 2]);
    wp[j * 3] += wp[k * 3];
    wp[j * 3 + 1] += wp[k * 3 + 1];
    wp[j * 3 + 2] += wp[k * 3 + 2];
  }
}
function setW(p, j, q, w) {
  const k = S.parent[j] * 4,
    W = p.wq;
  K[0] = -W[k];
  K[1] = -W[k + 1];
  K[2] = -W[k + 2];
  K[3] = W[k + 3];
  K[4] = q[0];
  K[5] = q[1];
  K[6] = q[2];
  K[7] = q[3];
  qmul(K, 8, K, 0, K, 4);
  if (w >= 0.999) {
    p.q[j * 4] = K[8];
    p.q[j * 4 + 1] = K[9];
    p.q[j * 4 + 2] = K[10];
    p.q[j * 4 + 3] = K[11];
  } else qnlerp(p.q, j * 4, p.q, j * 4, K, 8, w);
}
/** wrist to world point t with hand rotation hq (world); pole = where the elbow points; w blends over whatever the pose had. Returns how far (m) the target was out of reach. */
export function armIK(p, s, t, hq, pole, w = 1) {
  const R = ARM[s],
    { wp } = p,
    a = R.a * 3;
  let x = t[0] - wp[a],
    y = t[1] - wp[a + 1],
    z = t[2] - wp[a + 2];
  const d = Math.hypot(x, y, z) || 1e-4,
    soft = R.len * 0.025,
    ds = R.len - soft;
  let r = d > ds ? ds + soft * (1 - Math.exp(-(d - ds) / soft)) : d;
  r = Math.max(Math.min(r, R.len * 0.9992), Math.abs(R.l1 - R.l2) + 0.05);
  x /= d;
  y /= d;
  z /= d;
  set3(T, x, y, z);
  const k = pole[0] * x + pole[1] * y + pole[2] * z;
  set3(P, pole[0] - k * x, pole[1] - k * y, pole[2] - k * z);
  n3(P);
  const ca = Math.max(-1, Math.min(1, (R.l1 * R.l1 + r * r - R.l2 * R.l2) / (2 * R.l1 * r))),
    sa = Math.sqrt(1 - ca * ca);
  set3(A, x * ca + P[0] * sa, y * ca + P[1] * sa, z * ca + P[2] * sa);
  set3(F, x * r - A[0] * R.l1, y * r - A[1] * R.l1, z * r - A[2] * R.l1);
  n3(F);
  cr(N, P, T);
  if (w >= 0.999) {
    basis(Q, A, N, cr(C, A, N));
    qcm(Q, Q, R.qa);
    setW(p, R.a, Q, 1);
    fkr(p, R.a, R.a);
    basis(Q, F, N, cr(C, F, N));
    qcm(Q, Q, R.qf);
    setW(p, R.f, Q, 1);
    fkr(p, R.f, R.f);
    if (hq) setW(p, R.h, hq, 1);
    fkr(p, R.h, R.end);
    return Math.max(0, d - R.len);
  }
  // blended: solve against the unblended parents, then mix locals
  basis(Q, A, N, cr(C, A, N));
  qcm(Q, Q, R.qa);
  const qa0 = Q[0],
    qa1 = Q[1],
    qa2 = Q[2],
    qa3 = Q[3],
    W = p.wq;
  const sv = [W[R.a * 4], W[R.a * 4 + 1], W[R.a * 4 + 2], W[R.a * 4 + 3]];
  setW(p, R.a, Q, w);
  W[R.a * 4] = qa0;
  W[R.a * 4 + 1] = qa1;
  W[R.a * 4 + 2] = qa2;
  W[R.a * 4 + 3] = qa3;
  basis(Q, F, N, cr(C, F, N));
  qcm(Q, Q, R.qf);
  setW(p, R.f, Q, w);
  W[R.f * 4] = Q[0];
  W[R.f * 4 + 1] = Q[1];
  W[R.f * 4 + 2] = Q[2];
  W[R.f * 4 + 3] = Q[3];
  if (hq) setW(p, R.h, hq, w);
  fkr(p, R.a, R.end);
  return Math.max(0, d - R.len);
}
// ── what an arm can do ──
/** where chest, back and hips are, for an elbow that would go into them: joint, offset, radius */
const BODY = [
  ['chest', 0, -0.05, 0.06, 0.15],
  ['chest', 0.09, -0.05, 0.05, 0.14],
  ['chest', -0.09, -0.05, 0.05, 0.14],
  ['spine1', 0, 0.05, 0.01, 0.16],
  ['hips', 0, 0, 0.02, 0.17],
];
const LIM = { ext: [-72, 66], dev: [-22, 33], roll: 82 }, // degrees: wrist bent to the palm / back, to the thumb / to the little finger, forearm turned from thumb up
  DG = 180 / Math.PI,
  over = (x, a, b) => (x < a ? a - x : x > b ? x - b : 0) / 10,
  hf = v3(),
  hn = v3(),
  hk = v3(),
  E = v3(),
  T0 = v3(),
  X = v3(),
  cs = v3(),
  wb = BODY.map(() => v3()),
  asin = x => Math.asin(x < -1 ? -1 : x > 1 ? 1 : x);
/** how wrong the arm is with the elbow at E, the shoulder at A0 and the wrist at T0: 0 is easy, 1 about ten degrees too far */
function strain(p, R, s, a, r1) {
  let ux = E[0] - a[0],
    uy = E[1] - a[1],
    uz = E[2] - a[2],
    fx = T0[0] - E[0],
    fy = T0[1] - E[1],
    fz = T0[2] - E[2];
  const l1 = Math.hypot(ux, uy, uz) || 1,
    l2 = Math.hypot(fx, fy, fz) || 1;
  ux /= l1;
  uy /= l1;
  uz /= l1;
  fx /= l2;
  fy /= l2;
  fz /= l2;
  let c = over(asin(fx * hn[0] + fy * hn[1] + fz * hn[2]) * DG, LIM.ext[0], LIM.ext[1]);
  const kf = fx * hk[0] + fy * hk[1] + fz * hk[2];
  c += over(asin(kf) * DG, LIM.dev[0], LIM.dev[1]);
  const d = ux * fx + uy * fy + uz * fz;
  if (d < 0.97) {
    // the way the elbow bends against the thumb side of the hand
    const bx = fx * d - ux,
      by = fy * d - uy,
      bz = fz * d - uz,
      kx = hk[0] - fx * kf,
      ky = hk[1] - fy * kf,
      kz = hk[2] - fz * kf,
      co = bx * kx + by * ky + bz * kz,
      si = (by * kz - bz * ky) * fx + (bz * kx - bx * kz) * fy + (bx * ky - by * kx) * fz;
    c += over(Math.abs(Math.atan2(si, co)) * DG, 0, LIM.roll) * Math.min(1, (0.97 - d) * 5);
  }
  // the upper arm: not across the chest or straight back
  c += Math.max(0, -0.55 - (ux * cs[0] + uy * cs[1] + uz * cs[2]) * R.sx) * 8;
  for (let i = 0; i < wb.length; i++) {
    const q = wb[i];
    for (let k = 0; k < 2; k++) {
      const t = k ? 0.35 : 0,
        x = E[0] + (T0[0] - E[0]) * t - q[0],
        y = E[1] + (T0[1] - E[1]) * t - q[1],
        z = E[2] + (T0[2] - E[2]) * t - q[2],
        e = BODY[i][4] + 0.02 - Math.sqrt(x * x + y * y + z * z);
      if (e > 0) c += e * 22;
    }
  }
  // elbows hang; one held up above hand and shoulder is only for want of anything better
  c += Math.max(0, E[1] - Math.max(a[1], T0[1]) + 0.02) * 9;
  void r1;
  return c;
}
/** An elbow can only be on a circle round the line from shoulder to wrist. `pole` says where on it he would like it; this turns it to where
 *  wrist, forearm and shoulder can follow and the arm is not in his own chest. extra(E, wrist): what else is wrong with it there (walls).
 *  M: remembers per side how far it was turned, so it goes round and does not jump. Changes pole */
export function reachable(p, s, t, hq, pole, M, extra = null, rate = 0.22) {
  const R = ARM[s],
    H = HAND[s],
    W = p.wp,
    j = R.a * 3;
  set3(A, W[j], W[j + 1], W[j + 2]);
  set3(T0, t[0], t[1], t[2]);
  qv(hf, hq, H.F);
  qv(hn, hq, H.N);
  qv(hk, hq, H.K);
  qrot(cs, 0, p.wq, S.J.chest * 4, 1, 0, 0);
  for (let i = 0; i < BODY.length; i++) {
    const b = BODY[i],
      k = S.J[b[0]];
    qrot(wb[i], 0, p.wq, k * 4, b[1], b[2], b[3]);
    for (let q = 0; q < 3; q++) wb[i][q] += W[k * 3 + q];
  }
  let x = t[0] - A[0],
    y = t[1] - A[1],
    z = t[2] - A[2];
  const d = Math.hypot(x, y, z) || 1e-4,
    r = Math.max(Math.min(d, R.len * 0.995), Math.abs(R.l1 - R.l2) + 0.05);
  x /= d;
  y /= d;
  z /= d;
  const k = pole[0] * x + pole[1] * y + pole[2] * z;
  set3(P, pole[0] - k * x, pole[1] - k * y, pole[2] - k * z);
  n3(P);
  set3(N, y * P[2] - z * P[1], z * P[0] - x * P[2], x * P[1] - y * P[0]);
  const ca = Math.max(-1, Math.min(1, (R.l1 * R.l1 + r * r - R.l2 * R.l2) / (2 * R.l1 * r))),
    sa = Math.sqrt(1 - ca * ca),
    cost = g => {
      const c = Math.cos(g),
        q = Math.sin(g);
      for (let i = 0; i < 3; i++) E[i] = A[i] + ((i ? (i > 1 ? z : y) : x) * ca + (P[i] * c + N[i] * q) * sa) * R.l1;
      return strain(p, R, s, A, r) + (extra ? extra(E, T0) : 0) + g * g * 0.2;
    };
  const was = M[s] || 0;
  let best = 0,
    bc = cost(0);
  if (bc > 0.02 || Math.abs(was) > 0.02) {
    for (let i = 1; i <= 20; i++) {
      const g = (i & 1 ? 1 : -1) * Math.ceil(i / 2) * 0.24,
        c = cost(g) + Math.abs(g - was) * 0.03;
      if (c < bc - 1e-3) {
        bc = c;
        best = g;
      }
    }
    // the finer place beside it
    for (const h of [0.12, 0.06])
      for (const q of [-h, h]) {
        const c = cost(best + q) + Math.abs(best + q - was) * 0.03;
        if (c < bc - 1e-3) {
          bc = c;
          best += q;
          break;
        }
      }
  }
  const g = (M[s] = was + Math.max(-rate, Math.min(rate, best - was)));
  if (Math.abs(g) > 1e-3) {
    const c = Math.cos(g),
      q = Math.sin(g);
    set3(pole, P[0] * c + N[0] * q, P[1] * c + N[1] * q, P[2] * c + N[2] * q);
  }
  void X;
  void hf;
  return bc;
}
/** let the shoulder girdle follow the hand: up to `max` rad toward the target when the arm would be nearly straight, plus a shrug */
export function clavicle(p, s, t, shrug, max = 0.42) {
  const R = ARM[s],
    { wp, wq } = p,
    a = R.a * 3,
    c = R.clav * 3;
  const dx = t[0] - wp[a],
    dy = t[1] - wp[a + 1],
    dz = t[2] - wp[a + 2],
    d = Math.hypot(dx, dy, dz) || 1,
    need = Math.max(0, d - R.len * 0.86);
  let ang = Math.min(max, need * 3.2);
  set3(A, wp[a] - wp[c], wp[a + 1] - wp[c + 1], wp[a + 2] - wp[c + 2]);
  set3(F, dx / d, dy / d, dz / d);
  cr(N, A, F);
  n3(N);
  const s1 = Math.sin(ang / 2);
  K[0] = N[0] * s1;
  K[1] = N[1] * s1;
  K[2] = N[2] * s1;
  K[3] = Math.cos(ang / 2);
  if (shrug) {
    const k = S.J.chest * 4;
    qrot(N, 0, wq, k, 0, 0, R.sx);
    const s2 = Math.sin(shrug / 2);
    K[4] = N[0] * s2;
    K[5] = N[1] * s2;
    K[6] = N[2] * s2;
    K[7] = Math.cos(shrug / 2);
    qmul(K, 0, K, 4, K, 0);
  }
  qmul(K, 8, K, 0, wq, R.clav * 4);
  set3(Q, K[8], K[9], K[10]);
  Q[3] = K[11];
  setW(p, R.clav, Q, 1);
  fkr(p, R.clav, R.end);
}
