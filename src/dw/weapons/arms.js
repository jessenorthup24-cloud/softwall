// Arm solver for held things. Unlike core ik2 it also gets the roll right: the elbow always bends about its anatomical hinge, so sleeves do not wring and the physical elbow joint can follow.
import { S, qmul, qrot, qnlerp } from '../core/pose.js';
import { v3, q4, set3, basis, qcm, n3 } from './vq.js';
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
