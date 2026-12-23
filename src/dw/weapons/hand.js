// Hand anatomy on the canonical skeleton, shared by the runtime and by tools/gun_grasp.mjs. Pure maths.
// A hand frame (valid in the hand joint's local space because rest rotations are identity): F = along the metacarpals, N = out of the palm, K = from pinky to index.
// A finger pose is 21 numbers: index, middle, ring, pinky × [flex1, flex2, flex3, spread] then thumb [rx,ry,rz (rotation vector of thumb1), flex2, flex3].
import { S, qmul, qaxis } from '../core/pose.js';
export const FN = ['index', 'middle', 'ring', 'pinky'];
export const NF = 21;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  norm = a => {
    const l = Math.hypot(...a) || 1;
    return a.map(v => v / l);
  };
const P = j => [S.pos[j * 3], S.pos[j * 3 + 1], S.pos[j * 3 + 2]],
  T = j => [S.tail[j * 3], S.tail[j * 3 + 1], S.tail[j * 3 + 2]];
export const HAND = {};
export function initHands() {
  for (const s of ['L', 'R']) {
    const J = S.J,
      h = J['hand' + s],
      W = P(h),
      mid = P(J['middle1' + s]),
      F = norm(sub(mid, W));
    let K = sub(P(J['index1' + s]), P(J['pinky1' + s]));
    const k = dot(K, F);
    K = norm([K[0] - k * F[0], K[1] - k * F[1], K[2] - k * F[2]]);
    let N = cross(F, K);
    if (dot(N, sub(T(J['middle3' + s]), mid)) < 0) N = N.map(v => -v);
    const f = FN.map(n => {
      const j = [1, 2, 3].map(i => J[n + i + s]),
        d = norm(sub(T(j[2]), P(j[0])));
      return { j, A: norm(cross(d, N)), N };
    });
    const t = [1, 2, 3].map(i => J['thumb' + i + s]),
      d1 = norm(sub(T(t[0]), P(t[0]))),
      d3 = norm(sub(T(t[2]), P(t[2])));
    HAND[s] = { side: s, h, W, F, N, K, f, t, TA: norm(cross(d1, d3)), fa: J['forearm' + s], arm: J['arm' + s], clav: J['clav' + s] };
  }
  return HAND;
}
const q = new Float32Array(12);
/** write finger angles (Float32Array(21) at offset o) as local quats into a pose-like q array */
export function setFingers(Q, side, a, o = 0) {
  const H = HAND[side];
  for (let i = 0; i < 4; i++) {
    const f = H.f[i],
      b = o + i * 4;
    qaxis(q, 0, f.A[0], f.A[1], f.A[2], a[b]);
    qaxis(q, 4, f.N[0], f.N[1], f.N[2], a[b + 3]);
    qmul(Q, f.j[0] * 4, q, 4, q, 0);
    qaxis(Q, f.j[1] * 4, f.A[0], f.A[1], f.A[2], a[b + 1]);
    qaxis(Q, f.j[2] * 4, f.A[0], f.A[1], f.A[2], a[b + 2]);
  }
  const b = o + 16,
    x = a[b],
    y = a[b + 1],
    z = a[b + 2],
    l = Math.hypot(x, y, z);
  if (l > 1e-5) qaxis(Q, H.t[0] * 4, x, y, z, l);
  else {
    Q.fill(0, H.t[0] * 4, H.t[0] * 4 + 3);
    Q[H.t[0] * 4 + 3] = 1;
  }
  qaxis(Q, H.t[1] * 4, H.TA[0], H.TA[1], H.TA[2], a[b + 3]);
  qaxis(Q, H.t[2] * 4, H.TA[0], H.TA[1], H.TA[2], a[b + 4]);
}
/** relaxed open hand, natural fist */
export const RELAX = Float32Array.from([0.25, 0.3, 0.2, 0, 0.35, 0.35, 0.25, 0, 0.42, 0.4, 0.28, 0, 0.5, 0.42, 0.3, 0, 0, 0, 0, 0.15, 0.15]);
export const FIST = Float32Array.from([1.2, 1.45, 0.9, 0, 1.3, 1.5, 0.9, 0, 1.35, 1.5, 0.9, 0, 1.4, 1.5, 0.9, 0, 0, 0, 0, 0.5, 0.6]);
