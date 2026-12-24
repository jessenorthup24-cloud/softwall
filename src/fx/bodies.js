// Debris physics: small tumbling rubble (sphere contact), boxes and torn-out wall pieces (corner contact, real angular motion). Falls through real holes in floors.
import * as THREE from 'three';
import { G } from '../core/ctx.js';
import { BoxBatch } from './boxes.js';
import { cast, R, floorAt, W, F } from '../destruct/query.js';
import { writeQuad } from '../destruct/skins.js';
const CAP = 220,
  B = [];
let batch = null,
  skinBuf = null,
  anyDraw = true,
  seed = 1,
  landT = 0;
const rnd = () => (seed = (Math.imul(seed, 48271) + 11) & 0x7fffffff) / 0x7fffffff;
const UX = [0, 0, 0],
  VX = [0, 0, 0],
  NX = [0, 0, 0],
  O_ = [0, 0, 0],
  M = { s: null, ch: 0, layer: 0, core: 0, back: 0, thick: 0.02, uvx: 0, uvy: 0, eao: null, du: 0, dv: 0 };
export const bodies = {
  list: B,
  slots: [],
  active: 0,
  rebind(skin, slots) {
    skinBuf = skin;
    this.slots = slots;
  },
  init(scene, skin, slots) {
    batch = new BoxBatch(CAP, false);
    scene.add(batch.mesh);
    this.mesh = batch.mesh;
    skinBuf = skin;
    this.slots = slots;
    for (let i = 0; i < CAP; i++)
      B.push({
        on: false,
        kind: 0,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        qx: 0,
        qy: 0,
        qz: 0,
        qw: 1,
        wx: 0,
        wy: 0,
        wz: 0,
        hx: 0,
        hy: 0,
        hz: 0,
        layer: 0,
        rect: null,
        tint: 1,
        jit: 0,
        seed: 0,
        life: 1,
        age: 0,
        still: 0,
        sleep: false,
        gy: -1e9,
        gt: 0,
        gx: 0,
        gz: 0,
        slot: null,
        quad: -1,
        m: null,
        landed: false,
        hot: 0,
        surf: 'wood',
      });
  },
  get() {
    const cap = Math.min(CAP, G.q.debris * 2 + 20);
    let b = null,
      best = -1;
    for (let i = 0; i < cap; i++) {
      const c = B[i];
      if (!c.on) {
        b = c;
        break;
      }
      const s = c.age / c.life + (c.sleep ? 0.3 : 0) - (c.kind ? 0.35 : 0);
      if (s > best) {
        best = s;
        b = c;
      }
    }
    if (b.on) this.free(b);
    b.on = true;
    b.age = 0;
    b.still = 0;
    b.sleep = false;
    b.gt = 0;
    b.gy = -1e9;
    b.landed = false;
    b.rect = null;
    b.jit = 0;
    b.hot = 0;
    b.wx = b.wy = b.wz = 0;
    b.qx = b.qy = b.qz = 0;
    b.qw = 1;
    b.tint = 1;
    b.seed = rnd();
    return b;
  },
  free(b) {
    if (b.slot) {
      b.slot.used = false;
      b.slot = null;
    }
    if (b.quad >= 0) {
      skinBuf.release(b.quad);
      b.quad = -1;
    }
    b.on = false;
    anyDraw = true;
  },
  small(x, y, z, vx, vy, vz, size, layer, tint = 1, life = 7, surf = 'wood', flat = 0.55, long = 1) {
    const b = this.get();
    b.kind = 0;
    b.x = x;
    b.y = y;
    b.z = z;
    b.vx = vx;
    b.vy = vy;
    b.vz = vz;
    b.hx = (size * (0.6 + rnd() * 0.5) * long) / 2;
    b.hy = (size * (0.6 + rnd() * 0.5)) / 2;
    b.hz = (size * flat * (0.6 + rnd() * 0.5)) / 2;
    b.wx = (rnd() - 0.5) * 22;
    b.wy = (rnd() - 0.5) * 22;
    b.wz = (rnd() - 0.5) * 22;
    b.layer = layer;
    b.jit = 0.5;
    b.tint = tint * (0.85 + rnd() * 0.3);
    b.life = life * (2 + rnd() * 1.5);
    b.surf = surf;
    return b;
  },
  // full size box: basis = column vectors array (9)
  box(x, y, z, hx, hy, hz, basis, o, layer, rect, life = 22, surf = 'wood') {
    const b = this.get();
    b.kind = 1;
    b.x = x;
    b.y = y;
    b.z = z;
    b.hx = hx;
    b.hy = hy;
    b.hz = hz;
    if (basis) quatFrom(b, basis, o);
    b.vx = b.vy = b.vz = 0;
    b.layer = layer;
    b.rect = rect;
    b.life = life * (1.6 + rnd() * 0.8);
    b.surf = surf;
    return b;
  },
  // torn-out piece of skin. slot holds its mask; basis = U,V,N of the panel; m = material fields
  chunk(slot, x, y, z, hx, hy, U, V, N, side, m, life = 16) {
    const q = skinBuf.alloc();
    if (q < 0) {
      slot.used = false;
      return null;
    }
    const b = this.get();
    b.kind = 2;
    b.slot = slot;
    b.quad = q;
    b.x = x;
    b.y = y;
    b.z = z;
    b.hx = hx;
    b.hy = hy;
    b.hz = Math.max(0.012, m.thick / 2);
    quatFrom(b, [...U, ...V, ...N], 0);
    b.vx = b.vy = b.vz = 0;
    b.m = m;
    b.side = side;
    b.life = life * (0.8 + rnd() * 0.4);
    b.surf = m.surf;
    writeChunk(b);
    return b;
  },
  wake(min, max) {
    for (const b of B)
      if (
        b.on &&
        b.sleep &&
        b.x > min[0] - 0.4 &&
        b.x < max[0] + 0.4 &&
        b.z > min[2] - 0.4 &&
        b.z < max[2] + 0.4 &&
        b.y > min[1] - 0.3 &&
        b.y < max[1] + 1.2
      ) {
        const g = floorAt(b.x, b.z, b.y + 0.12);
        if (g < b.gy - 0.05) {
          b.sleep = false;
          b.still = 0;
          b.gt = 0;
        }
      }
  },
  kick(pos, r, power) {
    for (const b of B) {
      if (!b.on) continue;
      const dx = b.x - pos.x,
        dy = b.y - pos.y + 0.2,
        dz = b.z - pos.z,
        d = Math.hypot(dx, dy, dz);
      if (d > r) continue;
      const k = (power * (1 - d / r)) / (d + 0.2);
      b.vx += dx * k;
      b.vy += dy * k + power * 0.3;
      b.vz += dz * k;
      b.wx += (rnd() - 0.5) * 9;
      b.wz += (rnd() - 0.5) * 9;
      b.sleep = false;
      b.still = 0;
    }
  },
  reset() {
    for (const b of B) if (b.on) this.free(b);
    anyDraw = true;
    this.update(0);
  },
  update(dt) {
    let act = 0;
    landT -= dt;
    const low = G.q.tier === 'low';
    for (const b of B) {
      if (!b.on) continue;
      b.age += dt;
      if (b.age > b.life) {
        this.free(b);
        continue;
      }
      if (b.age > b.life - 0.5) anyDraw = true;
      if (b.sleep) {
        if (b.age > b.life - 0.5 && b.quad >= 0) writeChunk(b);
        continue;
      }
      act++;
      anyDraw = true;
      const ox = b.x,
        oy = b.y,
        oz = b.z;
      b.vy -= 12.5 * dt;
      const dr = Math.exp(-dt * (b.kind === 0 ? 0.6 : 0.25));
      b.vx *= dr;
      b.vz *= dr;
      let nx = ox + b.vx * dt,
        ny = oy + b.vy * dt,
        nz = oz + b.vz * dt;
      const sp = Math.hypot(b.vx, b.vz);
      if (sp > 1.2 && b.age > 0.05 && (!low || (G.frame + ((b.seed * 64) | 0)) & 1)) {
        const L = Math.hypot(b.vx, b.vy, b.vz),
          l = L * dt + Math.min(0.12, b.hx);
        if (cast(ox, oy, oz, b.vx / L, b.vy / L, b.vz / L, l, F.NOPROPS | F.NOGLASS) && Math.abs(R.ny) < 0.6) {
          const d = b.vx * R.nx + b.vz * R.nz;
          if (d < 0) {
            b.vx -= 1.35 * d * R.nx;
            b.vz -= 1.35 * d * R.nz;
            b.vx *= 0.6;
            b.vz *= 0.6;
            b.wx *= 0.7;
            nx = ox;
            nz = oz;
          }
        }
      }
      b.x = nx;
      b.y = ny;
      b.z = nz;
      b.gt -= dt;
      if (b.gt <= 0 || Math.abs(b.x - b.gx) + Math.abs(b.z - b.gz) > 0.22) {
        b.gy = floorAt(b.x, b.z, Math.max(oy, ny) + 0.1);
        b.gx = b.x;
        b.gz = b.z;
        b.gt = 0.3;
      }
      if (b.y < -14) {
        this.free(b);
        continue;
      }
      const g = b.gy;
      let touch = false;
      if (b.kind === 0) {
        const h = Math.min(b.hx, b.hy, b.hz) * 0.9;
        if (b.y - h < g) {
          touch = true;
          b.y = g + h;
          if (b.vy < -0.9) {
            b.vy *= -0.32;
            b.vx *= 0.62;
            b.vz *= 0.62;
            b.wx = -b.vz * 6 + (rnd() - 0.5) * 6;
            b.wz = b.vx * 6 + (rnd() - 0.5) * 6;
          } else {
            b.vy = 0;
            const f = Math.exp(-dt * 9);
            b.vx *= f;
            b.vz *= f;
            b.wx *= f;
            b.wy *= f;
            b.wz *= f;
          }
        }
        spin(b, dt);
        if (touch && b.vx * b.vx + b.vz * b.vz + b.vy * b.vy < 0.02) b.sleep = true;
      } else touch = rigid(b, g, dt);
      if (touch && !b.landed) {
        b.landed = true;
        if (b.kind && b.hx * b.hy > 0.02 && landT <= 0) {
          landT = 0.09;
          const k = Math.min(1.4, 0.4 + b.hx + b.hy);
          G.fx.puff?.(b.x, g + 0.04, b.z, k);
          G.emit('impact', {
            point: new THREE.Vector3(b.x, g, b.z),
            normal: new THREE.Vector3(0, 1, 0),
            surface: b.surf,
            energy: 0.25 * k,
            dir: null,
            debris: true,
          });
        }
      }
      if (b.quad >= 0) writeChunk(b);
    }
    this.active = act;
    if (!anyDraw) return;
    anyDraw = false;
    let n = 0;
    for (const b of B) {
      if (!b.on || b.kind === 2) continue;
      const k = b.life - b.age < 0.45 ? Math.max(0.02, (b.life - b.age) / 0.45) : 1;
      batch.set(
        n++,
        b.x,
        b.y,
        b.z,
        b.hx * 2 * k,
        b.hy * 2 * k,
        b.hz * 2 * k,
        b.qx,
        b.qy,
        b.qz,
        b.qw,
        b.layer,
        b.tint,
        b.jit,
        b.seed,
        b.hot > 0 ? b.hot * Math.max(0, 1 - b.age * 0.5) * 3 : 0,
        b.rect,
      );
      if (b.hot > 0 && b.age < 2) anyDraw = true;
    }
    batch.commit(n);
  },
};
function quatFrom(b, m, o) {
  // from column vectors
  const a = m[o],
    c = m[o + 1],
    d = m[o + 2],
    e = m[o + 3],
    f = m[o + 4],
    g = m[o + 5],
    h = m[o + 6],
    i = m[o + 7],
    j = m[o + 8],
    t = a + f + j;
  let s;
  if (t > 0) {
    s = 0.5 / Math.sqrt(t + 1);
    b.qw = 0.25 / s;
    b.qx = (g - i) * s;
    b.qy = (h - d) * s;
    b.qz = (c - e) * s;
  } else if (a > f && a > j) {
    s = 2 * Math.sqrt(1 + a - f - j);
    b.qw = (g - i) / s;
    b.qx = 0.25 * s;
    b.qy = (e + c) / s;
    b.qz = (h + d) / s;
  } else if (f > j) {
    s = 2 * Math.sqrt(1 + f - a - j);
    b.qw = (h - d) / s;
    b.qx = (e + c) / s;
    b.qy = 0.25 * s;
    b.qz = (i + g) / s;
  } else {
    s = 2 * Math.sqrt(1 + j - a - f);
    b.qw = (c - e) / s;
    b.qx = (h + d) / s;
    b.qy = (i + g) / s;
    b.qz = 0.25 * s;
  }
}
function spin(b, dt) {
  const x = b.wx * dt * 0.5,
    y = b.wy * dt * 0.5,
    z = b.wz * dt * 0.5,
    q = b.qx,
    r = b.qy,
    s = b.qz,
    w = b.qw;
  b.qx += w * x + y * s - z * r;
  b.qy += w * y + z * q - x * s;
  b.qz += w * z + x * r - y * q;
  b.qw -= q * x + r * y + s * z;
  const l = 1 / Math.hypot(b.qx, b.qy, b.qz, b.qw);
  b.qx *= l;
  b.qy *= l;
  b.qz *= l;
  b.qw *= l;
}
const C = new Float32Array(9);
function axes(b) {
  const x = b.qx,
    y = b.qy,
    z = b.qz,
    w = b.qw;
  C[0] = 1 - 2 * (y * y + z * z);
  C[1] = 2 * (x * y + w * z);
  C[2] = 2 * (x * z - w * y);
  C[3] = 2 * (x * y - w * z);
  C[4] = 1 - 2 * (x * x + z * z);
  C[5] = 2 * (y * z + w * x);
  C[6] = 2 * (x * z + w * y);
  C[7] = 2 * (y * z - w * x);
  C[8] = 1 - 2 * (x * x + y * y);
}
function rigid(b, g, dt) {
  axes(b);
  const ii = 2.4 / (b.hx * b.hx + b.hy * b.hy + b.hz * b.hz + 0.0004),
    low = b.y - (Math.abs(C[1]) * b.hx + Math.abs(C[4]) * b.hy + Math.abs(C[7]) * b.hz);
  let hit = false;
  if (low < g) {
    hit = true;
    let pen = 0;
    for (let k = 0; k < 8; k++) {
      const sx = k & 1 ? b.hx : -b.hx,
        sy = k & 2 ? b.hy : -b.hy,
        sz = k & 4 ? b.hz : -b.hz,
        rx = C[0] * sx + C[3] * sy + C[6] * sz,
        ry = C[1] * sx + C[4] * sy + C[7] * sz,
        rz = C[2] * sx + C[5] * sy + C[8] * sz,
        d = g - (b.y + ry);
      if (d < 0) continue;
      if (d > pen) pen = d;
      const vy = b.vy + b.wz * rx - b.wx * rz;
      if (vy < 0) {
        const j = ((-(vy < -0.8 ? 1.22 : 1) * vy) / (1 + ii * (rx * rx + rz * rz))) * 0.55;
        b.vy += j;
        b.wx -= ii * rz * j;
        b.wz += ii * rx * j;
        const vx = b.vx + b.wy * rz - b.wz * ry,
          vz = b.vz + b.wx * ry - b.wy * rx,
          k2 = 1 + ii * (rx * rx + ry * ry + rz * rz),
          jm = Math.min(0.6 * j + 0.02, Math.hypot(vx, vz) / k2),
          vl = Math.hypot(vx, vz) + 1e-6,
          jx = (-vx / vl) * jm,
          jz = (-vz / vl) * jm;
        b.vx += jx;
        b.vz += jz;
        b.wx += ii * (ry * jz);
        b.wy += ii * (rz * jx - rx * jz);
        b.wz += ii * (-ry * jx);
      }
    }
    b.y += Math.min(pen, 0.25);
    const f = Math.exp(-dt * 3.2);
    b.wx *= f;
    b.wy *= f;
    b.wz *= f;
  }
  const wm = Math.hypot(b.wx, b.wy, b.wz);
  if (wm > 16) {
    const k = 16 / wm;
    b.wx *= k;
    b.wy *= k;
    b.wz *= k;
  }
  spin(b, dt);
  if (hit && b.vx * b.vx + b.vy * b.vy + b.vz * b.vz < 0.12 && wm < 0.9) {
    b.still += dt;
    if (b.still > 0.22) {
      b.sleep = true;
    }
  } else b.still = 0;
  return hit;
}
function writeChunk(b) {
  axes(b);
  const k = b.life - b.age < 0.45 ? Math.max(0.02, (b.life - b.age) / 0.45) : 1;
  for (let i = 0; i < 3; i++) {
    UX[i] = C[i] * k;
    VX[i] = C[3 + i] * k;
    NX[i] = C[6 + i];
    O_[i] = (i === 0 ? b.x : i === 1 ? b.y + (k < 1 ? -(1 - k) * 0.02 : 0) : b.z) - UX[i] * b.hx - VX[i] * b.hy;
  }
  const m = b.m;
  writeQuad(skinBuf, b.quad, O_, UX, VX, NX, b.hz * b.side, b.side, 0, 0, b.hx * 2, b.hy * 2, m, 0, 0);
}
void THREE;
void W;
