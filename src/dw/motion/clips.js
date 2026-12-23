// Clip library: decodes assets/motion.bin (see tools/motion_build.py) and samples it.
// A decoded frame is NF floats: 22 local quats | world quats of both feet | pelvis xyz | ankle L xyz | ankle R xyz | contact L, R
import { bytes, json } from '../core/ctx.js';
import { S } from '../core/pose.js';
export const NJ = 22,
  FQ = NJ * 4,
  HP = FQ + 8,
  AL = HP + 3,
  AR = AL + 3,
  CT = AR + 3,
  NF = CT + 2;
export const JN = [
  'hips',
  'spine',
  'spine1',
  'chest',
  'neck',
  'head',
  'clavL',
  'armL',
  'forearmL',
  'handL',
  'clavR',
  'armR',
  'forearmR',
  'handR',
  'thighL',
  'shinL',
  'footL',
  'toeL',
  'thighR',
  'shinR',
  'footR',
  'toeR',
];
export const JI = {};
JN.forEach((n, i) => (JI[n] = i));
export const PARENT = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20];
export const map = new Int16Array(NJ),
  OFFS = new Float32Array(NJ * 3); // clip joint → skeleton joint, rest offsets
const MIR = JN.map(n => JI[n.replace(/[LR]$/, c => (c === 'L' ? 'R' : 'L'))] ?? JI[n]);
export const lib = { clips: {}, sps: 48 };
export async function loadClips() {
  const [m, b] = await Promise.all([json('assets/motion.json'), bytes('assets/motion.bin')]);
  const raw = new Int16Array(b),
    W = m.stride;
  lib.sps = m.sps;
  JN.forEach((n, i) => {
    map[i] = S.J[n];
    for (let a = 0; a < 3; a++) OFFS[i * 3 + a] = S.off[map[i] * 3 + a];
  });
  for (const c of m.clips) {
    const d = (c.data = new Float32Array(c.n * NF));
    for (let f = 0; f < c.n; f++) {
      let r = (c.at + f) * W,
        o = f * NF;
      for (let j = 0; j < NJ + 2; j++, r += 3, o += 4) unpack(raw, r, d, o);
      for (let k = 0; k < 9; k++) d[o++] = raw[r++] / 1e4;
      const ct = raw[r];
      d[o++] = ct & 1;
      d[o] = ct >> 1;
    }
    finish(c);
    lib.clips[c.name] = c;
  }
  return lib;
}
const K2 = Math.SQRT1_2 / 16383;
function unpack(a, r, d, o) {
  const i = (a[r] & 1) | ((a[r + 1] & 1) << 1),
    x = (a[r] >> 1) * K2,
    y = (a[r + 1] >> 1) * K2,
    z = (a[r + 2] >> 1) * K2,
    w = Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z));
  let k = 0;
  for (let n = 0; n < 4; n++) d[o + n] = n === i ? w : k === 0 ? (k++, x) : k === 1 ? (k++, y) : (k++, z);
}
function finish(c) {
  // neutral foot spot + pelvis mean, used by stride scaling; next touchdown per frame, used for the published foot plan
  const d = c.data,
    m = (c.mean = new Float32Array(9));
  for (let f = 0; f < c.n; f++) for (let k = 0; k < 9; k++) m[k] += d[f * NF + HP + k] / c.n;
  c.speed = Math.hypot(c.D[0], c.D[1]) / c.T;
  c.dir = Math.atan2(c.D[0], c.D[1]);
  c.stride = Math.hypot(c.D[0], c.D[1]);
}
/** left/right mirrored copy (phase-shifted by half a stride for cyclic clips so that phase 0 stays the LEFT strike) */
export function mirror(name, as) {
  const c = lib.clips[name],
    q = c.data,
    n = c.n,
    d = new Float32Array(q.length),
    sh = c.kind === 'cyc' ? lib.sps >> 1 : 0;
  for (let f = 0; f < n; f++) {
    const s = ((f + sh) % n) * NF,
      o = f * NF;
    for (let j = 0; j < NJ + 2; j++) {
      const k = (j < NJ ? MIR[j] : j === NJ ? NJ + 1 : NJ) * 4 + s,
        p = o + j * 4;
      d[p] = q[k];
      d[p + 1] = -q[k + 1];
      d[p + 2] = -q[k + 2];
      d[p + 3] = q[k + 3];
    }
    const v = (a, b) => {
      d[o + a] = -q[s + b];
      d[o + a + 1] = q[s + b + 1];
      d[o + a + 2] = q[s + b + 2];
    };
    v(HP, HP);
    v(AL, AR);
    v(AR, AL);
    d[o + CT] = q[s + CT + 1];
    d[o + CT + 1] = q[s + CT];
  }
  const m = { ...c, name: as, data: d, D: [-c.D[0], c.D[1]], dyaw: -c.dyaw, pR: 1 - c.pR };
  finish(m);
  return (lib.clips[as] = m);
}
/** accumulate w × clip at frame position x (fractional, wraps when loop) into acc. acc must start zeroed; call norm() at the end */
export function sample(c, x, w, acc, loop = true) {
  const n = c.n,
    d = c.data;
  let i = Math.floor(x),
    u = x - i,
    k;
  if (loop) {
    i = ((i % n) + n) % n;
    k = i + 1 === n ? 0 : i + 1;
  } else {
    if (x <= 0) {
      i = 0;
      u = 0;
    } else if (i >= n - 1) {
      i = n - 1;
      u = 0;
    }
    k = Math.min(n - 1, i + 1);
  }
  const a = i * NF,
    b = k * NF,
    wb = w * u,
    wa = w - wb;
  for (let j = 0; j < HP; j += 4) {
    const ax = d[a + j],
      ay = d[a + j + 1],
      az = d[a + j + 2],
      aw = d[a + j + 3],
      bx = d[b + j],
      by = d[b + j + 1],
      bz = d[b + j + 2],
      bw = d[b + j + 3],
      rx = acc[j],
      ry = acc[j + 1],
      rz = acc[j + 2],
      rw = acc[j + 3];
    const sa = ax * rx + ay * ry + az * rz + aw * rw < 0 ? -wa : wa,
      sb = (ax * bx + ay * by + az * bz + aw * bw < 0 ? -wb : wb) * (sa < 0 ? -1 : 1);
    acc[j] = rx + ax * sa + bx * sb;
    acc[j + 1] = ry + ay * sa + by * sb;
    acc[j + 2] = rz + az * sa + bz * sb;
    acc[j + 3] = rw + aw * sa + bw * sb;
  }
  for (let j = HP; j < NF; j++) acc[j] += d[a + j] * wa + d[b + j] * wb;
}
export function norm(acc) {
  for (let j = 0; j < HP; j += 4) {
    const l = 1 / (Math.hypot(acc[j], acc[j + 1], acc[j + 2], acc[j + 3]) || 1);
    acc[j] *= l;
    acc[j + 1] *= l;
    acc[j + 2] *= l;
    acc[j + 3] *= l;
  }
}
