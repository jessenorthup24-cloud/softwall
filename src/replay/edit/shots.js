// The cameras of the replay, from numbers alone: the editor's clips keep these numbers, so the export sees what the preview saw.
import { G, clamp, wrapAngle } from '../../core/ctx.js';
export const MODES = [
  ['follow', 'Follow'],
  ['helmet', 'Helmet'],
  ['eyes', 'Eyes'],
  ['free', 'Free'],
];
export const shot = who => ({ mode: 'follow', who, ofs: 0, pitch: -0.2, dist: 2.6, at: null, keys: [] });
const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
/** where the free camera is at time t: a smooth way through its points, each {t, p:[x,y,z], yaw, pitch, fov} */
export function flight(keys, t) {
  const n = keys.length;
  if (!n) return null;
  if (n === 1 || t <= keys[0].t) return keys[0];
  if (t >= keys[n - 1].t) return keys[n - 1];
  let i = 0;
  while (keys[i + 1].t <= t) i++;
  const B = keys[i],
    C = keys[i + 1],
    A = keys[i - 1] || B,
    D = keys[i + 2] || C,
    u = (t - B.t) / Math.max(1e-4, C.t - B.t),
    s = u * u * (3 - 2 * u),
    k = n === 2 ? s : u, // two points: start and stop softly. More: keep moving through them,
    ya = wrapAngle(A.yaw - B.yaw),
    yc = wrapAngle(C.yaw - B.yaw);
  return {
    t,
    p: [0, 1, 2].map(j => cr(A.p[j], B.p[j], C.p[j], D.p[j], k)),
    yaw: B.yaw + cr(ya, 0, yc, yc + wrapAngle(D.yaw - C.yaw), k),
    pitch: clamp(cr(A.pitch, B.pitch, C.pitch, D.pitch, k), -1.5, 1.5),
    fov: B.fov + (C.fov - B.fov) * s,
  };
}
/** puts G.camera where this shot has it. st keeps what glides from frame to frame: {yaw}. snap: the picture jumped. Returns false for someone who
    is not there */
export function place(s, c, st, dt, snap) {
  if (c.mode === 'free') {
    const k = flight(c.keys, s.t) || c.at;
    s.first = -1;
    if (!k) return false;
    G.camera.position.set(k.p[0], k.p[1], k.p[2]);
    G.camera.rotation.set(k.pitch, k.yaw, 0, 'YXZ');
    s.fov(k.fov || 70);
    return true;
  }
  if (c.mode === 'eyes') return s.eyes(c.who, G.player.baseFov);
  if (c.mode === 'helmet') return s.helmet(c.who);
  const a = s.place(c.who);
  if (!a) return false;
  const want = a.yaw + c.ofs;
  st.yaw = snap || st.yaw === undefined ? want : st.yaw + wrapAngle(want - st.yaw) * (1 - Math.exp(-7 * dt));
  return s.orbit(c.who, st.yaw, c.pitch, c.dist, snap);
}
