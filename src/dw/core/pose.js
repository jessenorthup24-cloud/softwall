// Pose maths. Pure (no DOM / no three) so it runs in Node tests. Quats are xyzw in flat Float32Arrays.
// Every joint's REST local rotation is identity: world quat wq[j] IS the world-space rotation away from the rest pose.
export const S = { names: [], parent: [], pos: null, off: null, tail: null, len: null, N: 0, J: {}, twist: [], height: 1.82, children: [] };
export function initSkeleton(json) {
  const n = json.joints.length;
  S.N = n;
  S.height = json.height;
  S.twist = json.twist;
  S.names = json.joints.map(j => j.name);
  S.parent = Int16Array.from(json.joints, j => j.parent);
  S.J = {};
  S.pos = new Float32Array(n * 3);
  S.off = new Float32Array(n * 3);
  S.tail = new Float32Array(n * 3);
  S.len = new Float32Array(n);
  S.children = json.joints.map(() => []);
  json.joints.forEach((j, i) => {
    S.J[j.name] = i;
    const p = j.parent;
    if (p >= 0) S.children[p].push(i);
    let l = 0;
    for (let a = 0; a < 3; a++) {
      S.pos[i * 3 + a] = j.pos[a];
      S.tail[i * 3 + a] = j.tail[a];
      S.off[i * 3 + a] = j.pos[a] - (p >= 0 ? json.joints[p].pos[a] : 0);
      l += (j.tail[a] - j.pos[a]) ** 2;
    }
    S.len[i] = Math.sqrt(l);
  });
  // everything that hangs on a joint, without the fingers: they are put right once, at the end
  const fing = /thumb|index|middle|ring|pinky/;
  S.sub = S.names.map((_, j) => {
    const L = [j];
    for (let k = j + 1; k < n; k++) if (L.includes(S.parent[k]) && (fing.test(S.names[j]) || !fing.test(S.names[k]))) L.push(k);
    return Int16Array.from(L);
  });
  return S;
}
export class Pose {
  constructor() {
    const n = S.N;
    this.p = new Float32Array(3);
    this.p.set(S.pos.subarray(0, 3));
    this.q = new Float32Array(n * 4);
    this.wp = new Float32Array(n * 3);
    this.wq = new Float32Array(n * 4);
    this.rest();
  }
  rest() {
    this.p.set(S.pos.subarray(0, 3));
    this.q.fill(0);
    for (let i = 3; i < this.q.length; i += 4) this.q[i] = 1;
    return this.fk();
  }
  copy(o) {
    this.p.set(o.p);
    this.q.set(o.q);
    this.wp.set(o.wp);
    this.wq.set(o.wq);
    return this;
  }
  fk(from = 0) {
    const { q, wq, wp, p } = this,
      par = S.parent,
      off = S.off;
    for (let j = from; j < S.N; j++) {
      const a = par[j];
      if (a < 0) {
        wp[0] = p[0];
        wp[1] = p[1];
        wp[2] = p[2];
        wq[0] = q[0];
        wq[1] = q[1];
        wq[2] = q[2];
        wq[3] = q[3];
        continue;
      }
      qmul(wq, j * 4, wq, a * 4, q, j * 4);
      qrot(wp, j * 3, wq, a * 4, off[j * 3], off[j * 3 + 1], off[j * 3 + 2]);
      wp[j * 3] += wp[a * 3];
      wp[j * 3 + 1] += wp[a * 3 + 1];
      wp[j * 3 + 2] += wp[a * 3 + 2];
    }
    return this;
  }
  /** fk of a joint and what hangs on it, fingers left behind */
  sub(from) {
    const { q, wq, wp, p } = this,
      par = S.parent,
      off = S.off,
      L = S.sub[from];
    for (let i = 0; i < L.length; i++) {
      const j = L[i],
        a = par[j],
        j4 = j * 4,
        j3 = j * 3;
      if (a < 0) {
        wp[0] = p[0];
        wp[1] = p[1];
        wp[2] = p[2];
        wq[0] = q[0];
        wq[1] = q[1];
        wq[2] = q[2];
        wq[3] = q[3];
        continue;
      }
      const a4 = a * 4,
        a3 = a * 3,
        ax = wq[a4],
        ay = wq[a4 + 1],
        az = wq[a4 + 2],
        aw = wq[a4 + 3],
        bx = q[j4],
        by = q[j4 + 1],
        bz = q[j4 + 2],
        bw = q[j4 + 3],
        x = off[j3],
        y = off[j3 + 1],
        z = off[j3 + 2],
        tx = 2 * (ay * z - az * y),
        ty = 2 * (az * x - ax * z),
        tz = 2 * (ax * y - ay * x);
      wq[j4] = aw * bx + ax * bw + ay * bz - az * by;
      wq[j4 + 1] = aw * by - ax * bz + ay * bw + az * bx;
      wq[j4 + 2] = aw * bz + ax * by - ay * bx + az * bw;
      wq[j4 + 3] = aw * bw - ax * bx - ay * by - az * bz;
      wp[j3] = wp[a3] + x + aw * tx + ay * tz - az * ty;
      wp[j3 + 1] = wp[a3 + 1] + y + aw * ty + az * tx - ax * tz;
      wp[j3 + 2] = wp[a3 + 2] + z + aw * tz + ax * ty - ay * tx;
    }
    return this;
  }
  /** nlerp whole pose toward o by t (optionally per-joint mask Float32Array(N)) - locals only; call fk() after */
  blend(o, t, mask) {
    const q = this.q;
    if (!mask) for (let a = 0; a < 3; a++) this.p[a] += (o.p[a] - this.p[a]) * t;
    else if (mask[0]) for (let a = 0; a < 3; a++) this.p[a] += (o.p[a] - this.p[a]) * t * mask[0];
    for (let j = 0; j < S.N; j++) {
      const w = mask ? t * mask[j] : t;
      if (w > 0) qnlerp(q, j * 4, q, j * 4, o.q, j * 4, w);
    }
    return this;
  }
  /** set joint so that its WORLD rotation becomes (x,y,z,w). Parent wq must be current. Children world is stale until fk(). */
  setWorldQ(j, x, y, z, w) {
    const a = S.parent[j];
    if (a < 0) {
      setq(this.q, 0, x, y, z, w);
      return;
    }
    T[0] = -this.wq[a * 4];
    T[1] = -this.wq[a * 4 + 1];
    T[2] = -this.wq[a * 4 + 2];
    T[3] = this.wq[a * 4 + 3];
    T[4] = x;
    T[5] = y;
    T[6] = z;
    T[7] = w;
    qmul(this.q, j * 4, T, 0, T, 4);
  }
  /** pre-multiply joint's world rotation by world-space quat (x,y,z,w); updates local + refreshes FK of the subtree (whole tail) */
  rotWorld(j, x, y, z, w) {
    T[8] = x;
    T[9] = y;
    T[10] = z;
    T[11] = w;
    qmul(T, 12, T, 8, this.wq, j * 4);
    this.setWorldQ(j, T[12], T[13], T[14], T[15]);
    this.sub(j);
  }
}
const T = new Float32Array(32);
export function setq(o, i, x, y, z, w) {
  o[i] = x;
  o[i + 1] = y;
  o[i + 2] = z;
  o[i + 3] = w;
}
export function qmul(o, oi, a, ai, b, bi) {
  const ax = a[ai],
    ay = a[ai + 1],
    az = a[ai + 2],
    aw = a[ai + 3],
    bx = b[bi],
    by = b[bi + 1],
    bz = b[bi + 2],
    bw = b[bi + 3];
  o[oi] = aw * bx + ax * bw + ay * bz - az * by;
  o[oi + 1] = aw * by - ax * bz + ay * bw + az * bx;
  o[oi + 2] = aw * bz + ax * by - ay * bx + az * bw;
  o[oi + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
export function qrot(o, oi, q, qi, x, y, z) {
  const qx = q[qi],
    qy = q[qi + 1],
    qz = q[qi + 2],
    w = q[qi + 3],
    tx = 2 * (qy * z - qz * y),
    ty = 2 * (qz * x - qx * z),
    tz = 2 * (qx * y - qy * x);
  o[oi] = x + w * tx + qy * tz - qz * ty;
  o[oi + 1] = y + w * ty + qz * tx - qx * tz;
  o[oi + 2] = z + w * tz + qx * ty - qy * tx;
}
export function qnlerp(o, oi, a, ai, b, bi, t) {
  const d = a[ai] * b[bi] + a[ai + 1] * b[bi + 1] + a[ai + 2] * b[bi + 2] + a[ai + 3] * b[bi + 3],
    s = d < 0 ? -t : t,
    u = 1 - t;
  let x = a[ai] * u + b[bi] * s,
    y = a[ai + 1] * u + b[bi + 1] * s,
    z = a[ai + 2] * u + b[bi + 2] * s,
    w = a[ai + 3] * u + b[bi + 3] * s;
  const l = 1 / Math.sqrt(x * x + y * y + z * z + w * w || 1);
  o[oi] = x * l;
  o[oi + 1] = y * l;
  o[oi + 2] = z * l;
  o[oi + 3] = w * l;
}
/** shortest-arc quat taking dir a to dir b (need not be normalised) → out[oi..] */
export function qarc(o, oi, ax, ay, az, bx, by, bz) {
  const la = Math.hypot(ax, ay, az) || 1,
    lb = Math.hypot(bx, by, bz) || 1;
  ax /= la;
  ay /= la;
  az /= la;
  bx /= lb;
  by /= lb;
  bz /= lb;
  let d = ax * bx + ay * by + az * bz;
  if (d < -0.9999) {
    let x = 0,
      y = -az,
      z = ay;
    if (Math.hypot(y, z) < 0.01) {
      x = -az;
      y = 0;
      z = ax;
    }
    const l = Math.hypot(x, y, z);
    setq(o, oi, x / l, y / l, z / l, 0);
    return;
  }
  const x = ay * bz - az * by,
    y = az * bx - ax * bz,
    z = ax * by - ay * bx,
    w = 1 + d,
    l = 1 / Math.sqrt(x * x + y * y + z * z + w * w);
  setq(o, oi, x * l, y * l, z * l, w * l);
}
export function qaxis(o, oi, x, y, z, ang) {
  const s = Math.sin(ang / 2),
    l = s / (Math.hypot(x, y, z) || 1);
  setq(o, oi, x * l, y * l, z * l, Math.cos(ang / 2));
}
/** Two-bone IK in world space. a=root joint idx (arm/thigh), b=mid (forearm/shin), c=end (hand/foot). target [x,y,z]; pole = world direction the elbow/knee should point.
 *  weight 0..1. Keeps the end joint's world rotation unless endQ (xyzw world) is given. Never fully locks the limb (soft reach). */
export function ik2(pose, a, b, c, target, pole, endQ = null, weight = 1) {
  const { wp, wq } = pose,
    A = a * 3,
    B = b * 3,
    C = c * 3;
  const ex = wq[c * 4],
    ey = wq[c * 4 + 1],
    ez = wq[c * 4 + 2],
    ew = wq[c * 4 + 3];
  const l1 = Math.hypot(S.off[B], S.off[B + 1], S.off[B + 2]),
    l2 = Math.hypot(S.off[C], S.off[C + 1], S.off[C + 2]);
  let tx = wp[C] + (target[0] - wp[C]) * weight - wp[A],
    ty = wp[C + 1] + (target[1] - wp[C + 1]) * weight - wp[A + 1],
    tz = wp[C + 2] + (target[2] - wp[C + 2]) * weight - wp[A + 2];
  let d = Math.hypot(tx, ty, tz) || 1e-4;
  const mx = l1 + l2,
    soft = mx * 0.03,
    ds = mx - soft;
  let r = d;
  if (d > ds) r = ds + soft * (1 - Math.exp(-(d - ds) / soft));
  r = Math.max(r, Math.abs(l1 - l2) + 0.02);
  r = Math.min(r, mx * 0.9995);
  tx /= d;
  ty /= d;
  tz /= d;
  let px = pole[0],
    py = pole[1],
    pz = pole[2];
  let k = px * tx + py * ty + pz * tz;
  px -= k * tx;
  py -= k * ty;
  pz -= k * tz;
  let pl = Math.hypot(px, py, pz);
  if (pl < 1e-4) {
    px = wp[B] - wp[A];
    py = wp[B + 1] - wp[A + 1];
    pz = wp[B + 2] - wp[A + 2];
    k = px * tx + py * ty + pz * tz;
    px -= k * tx;
    py -= k * ty;
    pz -= k * tz;
    pl = Math.hypot(px, py, pz) || 1;
  }
  px /= pl;
  py /= pl;
  pz /= pl;
  const ca = Math.max(-1, Math.min(1, (l1 * l1 + r * r - l2 * l2) / (2 * l1 * r))),
    sa = Math.sqrt(1 - ca * ca);
  const mxp = (tx * ca + px * sa) * l1,
    my = (ty * ca + py * sa) * l1,
    mz = (tz * ca + pz * sa) * l1;
  let k2 = T;
  qarc(k2, 16, wp[B] - wp[A], wp[B + 1] - wp[A + 1], wp[B + 2] - wp[A + 2], mxp, my, mz);
  pose.rotWorld(a, k2[16], k2[17], k2[18], k2[19]);
  qarc(
    k2,
    16,
    wp[C] - wp[B],
    wp[C + 1] - wp[B + 1],
    wp[C + 2] - wp[B + 2],
    wp[A] + tx * r - wp[B],
    wp[A + 1] + ty * r - wp[B + 1],
    wp[A + 2] + tz * r - wp[B + 2],
  );
  pose.rotWorld(b, k2[16], k2[17], k2[18], k2[19]);
  if (endQ) {
    if (weight < 1) {
      setq(k2, 20, ex, ey, ez, ew);
      setq(k2, 24, endQ[0], endQ[1], endQ[2], endQ[3]);
      qnlerp(k2, 20, k2, 20, k2, 24, weight);
      pose.setWorldQ(c, k2[20], k2[21], k2[22], k2[23]);
    } else pose.setWorldQ(c, endQ[0], endQ[1], endQ[2], endQ[3]);
  } else pose.setWorldQ(c, ex, ey, ez, ew);
  pose.sub(c);
}
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const wrap = a => {
  a = (a + Math.PI) % (2 * Math.PI);
  if (a < 0) a += 2 * Math.PI;
  return a - Math.PI;
};
export const smooth = (a, b, x) => {
  x = clamp((x - a) / (b - a), 0, 1);
  return x * x * (3 - 2 * x);
};
