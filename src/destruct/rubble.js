// What a building turns into: slabs of wall, floor and roof that fall, break on what they hit and stay lying there as a heap. Many more and much larger
// than the splinters in src/fx/bodies.js, so they are simpler: a box that falls, turns, and comes to rest nearly flat on the floor or on what lies there.
import * as THREE from 'three';
import { G } from '../core/ctx.js';
import { BoxBatch } from '../fx/boxes.js';
import { floorAt } from './query.js';
const MAX = 1800,
  L = [], // the slabs, live and at rest
  pile = new Map(), // half metre of floor -> { y: floor, h: how high it lies there }
  q0 = new THREE.Quaternion(),
  q1 = new THREE.Quaternion(),
  v0 = new THREE.Vector3(),
  rnd = Math.random,
  rs = () => rnd() * 2 - 1;
const STEP = 0.6,
  TOP = 0.95; // a heap is no higher than this: people walk through it, not over it
let batch = null,
  draw = true,
  noiseT = 0;
export const count = () => L.length;
export const awake = () => L.reduce((n, b) => n + !b.rest, 0);
const cap = () => (G.q.tier === 'low' ? 420 : G.q.tier === 'med' ? 1100 : MAX);
export function init(scene) {
  batch?.mesh.geometry.dispose();
  batch?.mesh.removeFromParent();
  batch = new BoxBatch(MAX, true);
  batch.mesh.name = 'rubble';
  scene.add(batch.mesh);
  L.length = 0;
  pile.clear();
}
export function reset() {
  L.length = 0;
  pile.clear();
  draw = true;
  update(0);
}
export const mesh = () => batch?.mesh;
// for the replay: the slabs as they were drawn
export const buf = () => batch.ib;
export const shown = () => batch.n;
export function show(n) {
  batch.n = n;
  batch.g.instanceCount = n;
  batch.mesh.visible = n > 0;
}
const key = (x, z, y) => Math.round(x / STEP) * 40000 + Math.round(z / STEP) + Math.round(y / 1.5) * 1.6e9;
/** a slab. h: half sizes [thin axis second], q: its turn, v and w: how it moves */
export function slab(x, y, z, hx, hy, hz, q, layer, o = {}) {
  const c = cap();
  if (L.length >= c) {
    // the small ones and those that lie under others make room, best where nobody looks
    const e = G.camera?.position,
      m = G.camera?.matrixWorld.elements;
    let best = -1,
      bs = -1;
    for (let i = 0; i < L.length; i += 1 + ((rnd() * 3) | 0)) {
      const b = L[i],
        s = (b.rest ? 1 : 0) * 10 + (b.rest ? ((pile.get(b.k) || 0) - b.h0) * 8 : 0) - b.hx * b.hz * 3 - (b.surf === 'wood' ? 0 : 0.3) + (e && (b.x - e.x) * -m[8] + (b.z - e.z) * -m[10] < 0 ? 4 : 0) + (e ? Math.min(3, Math.hypot(b.x - e.x, b.z - e.z) * 0.14) : 0);
      if (s > bs) {
        bs = s;
        best = i;
      }
    }
    if (best >= 0) L.splice(best, 1);
  }
  const b = {
    x,
    y,
    z,
    hx,
    hy,
    hz,
    q: q.clone(),
    vx: o.vx || 0,
    vy: o.vy || 0,
    vz: o.vz || 0,
    wx: o.wx || 0,
    wy: o.wy || 0,
    wz: o.wz || 0,
    layer,
    tint: (o.tint ?? 1) * (0.82 + rnd() * 0.3),
    jit: o.jit ?? 0.14,
    seed: rnd(),
    surf: o.surf || 'concrete',
    wait: o.wait || 0,
    rest: false,
    hit: 0,
    t0: G.time,
    g: -1e9,
    gt: 0,
    flat: null,
    cut: o.cut ?? 1, // may still break once
  };
  L.push(b);
  draw = true;
  return b;
}
// how far it reaches down from its middle, the way it lies now
function reach(b) {
  const q = b.q,
    a = 2 * (q.x * q.y + q.w * q.z),
    c = 1 - 2 * (q.x * q.x + q.z * q.z),
    d = 2 * (q.y * q.z - q.w * q.x);
  return Math.abs(a) * b.hx + Math.abs(c) * b.hy + Math.abs(d) * b.hz;
}
function split(b) {
  const ax = b.hx >= b.hz ? 'hx' : 'hz',
    n = b[ax] > 0.75 ? 3 : 2,
    d = v0.set(ax === 'hx' ? 1 : 0, 0, ax === 'hx' ? 0 : 1).applyQuaternion(b.q).clone(),
    H = b[ax];
  b[ax] = (H / n) * (0.85 + rnd() * 0.12);
  const x = b.x,
    y = b.y,
    z = b.z;
  for (let i = 0; i < n; i++) {
    const k = (((i + 0.5) / n) * 2 - 1) * H,
      c = i ? slab(x, y, z, b.hx, b.hy, b.hz, b.q, b.layer, { surf: b.surf, tint: b.tint, jit: 0.2, cut: b.cut - 1 }) : b;
    c.cut = b.cut - (i ? 0 : 0);
    c.x = x + d.x * k;
    c.y = y + d.y * k + 0.02;
    c.z = z + d.z * k;
    c.vx = b.vx * 0.5 + d.x * k * 1.4 + rs() * 0.7;
    c.vz = b.vz * 0.5 + d.z * k * 1.4 + rs() * 0.7;
    c.vy = 0.6 + rnd() * 1.1;
    c.wx = rs() * 2.6;
    c.wy = rs() * 1.4;
    c.wz = rs() * 2.6;
    c.hit = 1;
    c.jit = 0.2;
  }
  b.cut--;
}
function thud(b, v) {
  if (noiseT > 0 || G.time - b.t0 < 0.05) return;
  noiseT = G.q.tier === 'low' ? 0.12 : 0.06;
  const k = Math.min(1.8, 0.5 + b.hx * b.hz * 2),
    p = new THREE.Vector3(b.x, b.g + 0.05, b.z);
  G.fx.haze?.(p.clone().setY(p.y + 0.4), 0.7, G.q.tier === 'low' ? 1 : 3, 5);
  G.emit('impact', { point: p, normal: new THREE.Vector3(0, 1, 0), surface: b.surf, energy: Math.min(1.6, 0.2 * v * k), dir: null, debris: true });
}
export function wake(min, max) {
  for (const b of L)
    if (b.rest && b.x > min[0] - 0.5 && b.x < max[0] + 0.5 && b.z > min[2] - 0.5 && b.z < max[2] + 0.5 && b.y > min[1] - 0.4 && b.y < max[1] + 1.6 && floorAt(b.x, b.z, b.g + 0.15) < b.g - 0.1) {
      b.rest = false;
      b.gt = 0;
      b.flat = null;
      b.hit = 0;
    }
}
export function kick(pos, r, power) {
  for (const b of L) {
    const dx = b.x - pos.x,
      dy = b.y - pos.y + 0.3,
      dz = b.z - pos.z,
      d = Math.hypot(dx, dy, dz);
    if (d > r) continue;
    const k = (power * (1 - d / r)) / (d + 0.3) / (0.5 + b.hx * b.hz * 3);
    b.vx += dx * k;
    b.vy += Math.max(0.5, dy) * k + 0.5;
    b.vz += dz * k;
    b.wx += rs() * 4 * k;
    b.wz += rs() * 4 * k;
    b.rest = false;
    b.flat = null;
    b.hit = 0;
  }
}
export function update(dt) {
  if (!batch) return;
  noiseT -= dt;
  const n0 = L.length;
  for (let i = 0; i < n0 && i < L.length; i++) {
    const b = L[i];
    if (b.rest) continue;
    draw = true;
    if (b.wait > 0) {
      b.wait -= dt;
      continue;
    }
    b.vy -= 11.5 * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    const w = Math.hypot(b.wx, b.wy, b.wz);
    if (w > 1e-3) {
      q0.setFromAxisAngle(v0.set(b.wx / w, b.wy / w, b.wz / w), w * dt);
      b.q.premultiply(q0).normalize();
    }
    if ((b.gt -= dt) <= 0) {
      b.gt = 0.12;
      b.g = floorAt(b.x, b.z, b.y + 0.25);
      if (b.g < -50) b.g = -9;
    }
    const P = pile.get(key(b.x, b.z, b.g)),
      g = b.g + (P ? P * 0.8 : 0),
      r = reach(b);
    if (b.y - r > g) continue;
    const v = -b.vy;
    if (v > 1.2 && !b.hit) {
      thud(b, v);
      b.hit = 1;
    }
    if (v > 4.2 && b.cut > 0 && L.length < cap() * 0.7 && b.hx * b.hz > 0.16) {
      b.y = Math.max(b.y, g + 0.1);
      split(b);
      continue;
    }
    b.y = g + r;
    b.vy = v > 1.5 ? v * 0.13 : 0;
    const f = Math.exp(-dt * 8);
    b.vx *= f;
    b.vz *= f;
    b.wx *= f;
    b.wy *= f;
    b.wz *= f;
    // it topples over until it lies nearly flat on what is under it
    if (!b.flat) {
      v0.set(0, 1, 0).applyQuaternion(b.q);
      const up = v0.y >= 0 ? 1 : -1,
        lean = (P ? 0.5 : 0.1) * (b.hx * b.hz > 0.4 ? 0.7 : 1);
      q0.setFromUnitVectors(v0, new THREE.Vector3(rs() * lean, up, rs() * lean).normalize());
      b.flat = q0.clone().multiply(b.q).normalize();
      b.ft = 0;
    }
    b.ft += dt;
    const a = b.q.angleTo(b.flat);
    if (a > 0.02) {
      const st = Math.min(a, dt * (1.2 + b.ft * 9)); // like anything that tips over: slowly first
      q1.copy(b.flat);
      b.q.slerp(q1, st / a);
      b.y = g + reach(b);
    } else if (b.vx * b.vx + b.vz * b.vz < 0.03) {
      b.rest = true;
      b.y = g + reach(b) - 0.02;
      const k = key(b.x, b.z, b.g);
      b.k = k;
      b.h0 = P || 0;
      pile.set(k, Math.min(TOP, (P || 0) + (b.hy * 2 * b.hx * b.hz * 4 * 0.6) / (STEP * STEP) * 0.65 + 0.04));
    }
  }
  if (!draw) return;
  draw = false;
  let n = 0;
  for (const b of L) batch.set(n++, b.x, b.y, b.z, b.hx * 2, b.hy * 2, b.hz * 2, b.q.x, b.q.y, b.q.z, b.q.w, b.layer, b.tint, b.jit, b.seed, 0, null);
  batch.commit(n);
}
