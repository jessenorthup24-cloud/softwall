// tiny vector/quaternion helpers on plain arrays (xyzw). o = output (may alias inputs unless noted)
export const v3 = () => new Float32Array(3),
  q4 = () => {
    const q = new Float32Array(4);
    q[3] = 1;
    return q;
  };
export const qm = (o, a, b) => {
  const ax = a[0],
    ay = a[1],
    az = a[2],
    aw = a[3],
    bx = b[0],
    by = b[1],
    bz = b[2],
    bw = b[3];
  o[0] = aw * bx + ax * bw + ay * bz - az * by;
  o[1] = aw * by - ax * bz + ay * bw + az * bx;
  o[2] = aw * bz + ax * by - ay * bx + az * bw;
  o[3] = aw * bw - ax * bx - ay * by - az * bz;
  return o;
};
export const qmc = (o, a, b) => {
  const ax = -a[0],
    ay = -a[1],
    az = -a[2],
    aw = a[3],
    bx = b[0],
    by = b[1],
    bz = b[2],
    bw = b[3];
  o[0] = aw * bx + ax * bw + ay * bz - az * by;
  o[1] = aw * by - ax * bz + ay * bw + az * bx;
  o[2] = aw * bz + ax * by - ay * bx + az * bw;
  o[3] = aw * bw - ax * bx - ay * by - az * bz;
  return o;
}; // conj(a)*b
export const qcm = (o, a, b) => {
  const ax = a[0],
    ay = a[1],
    az = a[2],
    aw = a[3],
    bx = -b[0],
    by = -b[1],
    bz = -b[2],
    bw = b[3];
  o[0] = aw * bx + ax * bw + ay * bz - az * by;
  o[1] = aw * by - ax * bz + ay * bw + az * bx;
  o[2] = aw * bz + ax * by - ay * bx + az * bw;
  o[3] = aw * bw - ax * bx - ay * by - az * bz;
  return o;
}; // a*conj(b)
export const qv = (o, q, v) => {
  const x = v[0],
    y = v[1],
    z = v[2],
    qx = q[0],
    qy = q[1],
    qz = q[2],
    w = q[3],
    tx = 2 * (qy * z - qz * y),
    ty = 2 * (qz * x - qx * z),
    tz = 2 * (qx * y - qy * x);
  o[0] = x + w * tx + qy * tz - qz * ty;
  o[1] = y + w * ty + qz * tx - qx * tz;
  o[2] = z + w * tz + qx * ty - qy * tx;
  return o;
};
export const qvi = (o, q, v) => {
  const x = v[0],
    y = v[1],
    z = v[2],
    qx = -q[0],
    qy = -q[1],
    qz = -q[2],
    w = q[3],
    tx = 2 * (qy * z - qz * y),
    ty = 2 * (qz * x - qx * z),
    tz = 2 * (qx * y - qy * x);
  o[0] = x + w * tx + qy * tz - qz * ty;
  o[1] = y + w * ty + qz * tx - qx * tz;
  o[2] = z + w * tz + qx * ty - qy * tx;
  return o;
}; // conj(q)·v
export const set3 = (o, x, y, z) => {
    o[0] = x;
    o[1] = y;
    o[2] = z;
    return o;
  },
  cp = (o, a) => {
    for (let i = 0; i < o.length; i++) o[i] = a[i];
    return o;
  };
export const ax = (o, x, y, z, a) => {
  const s = Math.sin(a / 2) / (Math.hypot(x, y, z) || 1);
  o[0] = x * s;
  o[1] = y * s;
  o[2] = z * s;
  o[3] = Math.cos(a / 2);
  return o;
};
export const nl = (o, a, b, t) => {
  const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3],
    s = d < 0 ? -t : t,
    u = 1 - t;
  const x = a[0] * u + b[0] * s,
    y = a[1] * u + b[1] * s,
    z = a[2] * u + b[2] * s,
    w = a[3] * u + b[3] * s,
    l = 1 / Math.sqrt(x * x + y * y + z * z + w * w || 1);
  o[0] = x * l;
  o[1] = y * l;
  o[2] = z * l;
  o[3] = w * l;
  return o;
};
export const lp3 = (o, a, b, t) => {
  o[0] = a[0] + (b[0] - a[0]) * t;
  o[1] = a[1] + (b[1] - a[1]) * t;
  o[2] = a[2] + (b[2] - a[2]) * t;
  return o;
};
export const nq = q => {
  const l = 1 / Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3] || 1);
  q[0] *= l;
  q[1] *= l;
  q[2] *= l;
  q[3] *= l;
  return q;
};
export const n3 = v => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  v[0] /= l;
  v[1] /= l;
  v[2] /= l;
  return v;
};
/** rotation vector (world) that takes a to b */
export const rvec = (o, a, b) => {
  const ax = -a[0],
    ay = -a[1],
    az = -a[2],
    aw = a[3],
    bx = b[0],
    by = b[1],
    bz = b[2],
    bw = b[3];
  let x = bw * ax + bx * aw + by * az - bz * ay,
    y = bw * ay - bx * az + by * aw + bz * ax,
    z = bw * az + bx * ay - by * ax + bz * aw,
    w = bw * aw - bx * ax - by * ay - bz * az;
  if (w < 0) {
    x = -x;
    y = -y;
    z = -z;
    w = -w;
  }
  const s = Math.hypot(x, y, z),
    k = s < 1e-6 ? 2 : (2 * Math.atan2(s, w)) / s;
  o[0] = x * k;
  o[1] = y * k;
  o[2] = z * k;
  return o;
};
/** q := exp(w·dt)·q */
export const integ = (q, w, dt) => {
  const x = (w[0] * dt) / 2,
    y = (w[1] * dt) / 2,
    z = (w[2] * dt) / 2,
    a = q[0],
    b = q[1],
    c = q[2],
    d = q[3];
  q[0] += x * d + y * c - z * b;
  q[1] += y * d + z * a - x * c;
  q[2] += z * d + x * b - y * a;
  q[3] -= x * a + y * b + z * c;
  return nq(q);
};
/** rotation whose columns are the orthonormal axes x,y,z */
export const basis = (o, x, y, z) => {
  const m0 = x[0],
    m1 = y[0],
    m2 = z[0],
    m3 = x[1],
    m4 = y[1],
    m5 = z[1],
    m6 = x[2],
    m7 = y[2],
    m8 = z[2],
    t = m0 + m4 + m8;
  if (t > 0) {
    const s = Math.sqrt(t + 1) * 2;
    o[0] = (m7 - m5) / s;
    o[1] = (m2 - m6) / s;
    o[2] = (m3 - m1) / s;
    o[3] = s / 4;
  } else if (m0 > m4 && m0 > m8) {
    const s = Math.sqrt(1 + m0 - m4 - m8) * 2;
    o[0] = s / 4;
    o[1] = (m1 + m3) / s;
    o[2] = (m2 + m6) / s;
    o[3] = (m7 - m5) / s;
  } else if (m4 > m8) {
    const s = Math.sqrt(1 + m4 - m0 - m8) * 2;
    o[0] = (m1 + m3) / s;
    o[1] = s / 4;
    o[2] = (m5 + m7) / s;
    o[3] = (m2 - m6) / s;
  } else {
    const s = Math.sqrt(1 + m8 - m0 - m4) * 2;
    o[0] = (m2 + m6) / s;
    o[1] = (m5 + m7) / s;
    o[2] = s / 4;
    o[3] = (m3 - m1) / s;
  }
  return nq(o);
};
const X = v3(),
  Y = v3(),
  Z = v3();
/** gun-style look rotation: +Z along d, Y as close to up as possible, then rolled about Z by r (positive = clockwise seen from behind → top leans right, −X) */
export const look = (o, d, r = 0, up = null) => {
  Z[0] = d[0];
  Z[1] = d[1];
  Z[2] = d[2];
  n3(Z);
  const ux = up ? up[0] : 0,
    uy = up ? up[1] : 1,
    uz = up ? up[2] : 0;
  X[0] = uy * Z[2] - uz * Z[1];
  X[1] = uz * Z[0] - ux * Z[2];
  X[2] = ux * Z[1] - uy * Z[0];
  if (Math.hypot(X[0], X[1], X[2]) < 1e-3) set3(X, 1, 0, 0);
  n3(X);
  set3(Y, Z[1] * X[2] - Z[2] * X[1], Z[2] * X[0] - Z[0] * X[2], Z[0] * X[1] - Z[1] * X[0]);
  if (r) {
    const c = Math.cos(r),
      s = Math.sin(r);
    for (let i = 0; i < 3; i++) {
      const a = X[i],
        b = Y[i];
      X[i] = a * c + b * s;
      Y[i] = b * c - a * s;
    }
  }
  return basis(o, X, Y, Z);
};
