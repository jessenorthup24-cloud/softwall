// Hits on people: what comes off the body, what lands on the house, what stays on the clothes. Runs entirely from events (opHit, opDowned,
// opKilled, footstep) and G.fx.hit, so a replay that sends those again gets the same picture.
import * as THREE from 'three';
import { G, clamp } from '../core/ctx.js';
import { cast, R, floorAt } from '../destruct/query.js';
import { REST, NB } from '../ops/skeleton.js';
const V = THREE.Vector3,
  rnd = Math.random,
  rs = () => Math.random() * 2 - 1,
  UP = new V(0, 1, 0),
  DOWN = new V(0, -1, 0),
  RED = [0.34, 0.012, 0.012], // in the air, on walls
  DEEP = [0.2, 0.007, 0.008], // pools
  back = new V(),
  out = new V(),
  ex = new V(),
  nn = new V(),
  al = new V(),
  pt = new V(),
  X = new V(),
  Y = new V(),
  tmp = new V();
let F = null, // helpers handed over by fx.js
  S = null;
// top of whatever lies under a point, rugs included. y is a little above the feet
const ground = (x, z, y) => (cast(x, y, z, 0, -1, 0, 1.4) && R.ny > 0.7 ? y - R.t : floorAt(x, z, y));
const jobs = [], // things that happen a moment later: {t, f, ...}
  grow = [], // height-mapped marks that are still spreading
  pools = [], // {x,y,z,r,t} for footprints
  track = new Map(); // op → {x, z, d, still, soak, side, pooled}
let play = null; // the actors of a running replay. The live match's own state is put aside meanwhile
const mode = () => G.input?.settings?.blood ?? 'full';
export const level = () => ({ off: 0, reduced: 1 })[mode()] ?? 2;

// what a head or chest is wearing. Hits there ring instead of splash
const HELMET = { highcut: 1, heavy: 1, faceshield: 1 };
const looks = {};
function headgear(op) {
  if (looks[op.look] === undefined) {
    let h = null;
    for (const t of ['attack', 'defend']) for (const l of G.ops.LOOKS?.[t] || []) if (l.id === op.look) h = l.head;
    looks[op.look] = HELMET[h] || 0;
  }
  return looks[op.look];
}
export function armorOf(op, zone) {
  if (!op) return 0;
  if (zone === 'head') return headgear(op) ? 0.6 : 0;
  if (zone !== 'torso') return 0;
  return op.armor < 0.9 || op.armor > 2 ? 0.8 : op.armor < 1 ? 0.4 : 0;
}
const ZONE = { head: 1.3, torso: 1, leg: 0.75, arm: 0.6 },
  THICK = { head: 0.2, torso: 0.24, leg: 0.15, arm: 0.11 };

// ------------------------------------------------------------------ in the air
const f_ = { grav: 9.8, drag: 0, rot: 0, vr: 0, glow: 0, str: 0.013, fade: 0, floor: -1e9, bounce: 0, curl: 0 },
  m_ = { grav: 0.35, drag: 4.6, rot: 0, vr: 0, glow: 0, str: 0, fade: 2, floor: -1e9, bounce: 0, curl: 0.15 };
// a drop that knows where it will land: the arc is walked once through the house, the mark appears when the drop gets there
function fling(x, y, z, vx, vy, vz, s, lands) {
  let px = x,
    py = y,
    pz = z,
    wy = vy,
    T = 0,
    hit = false;
  const h = 0.07;
  if (lands)
    for (let i = 0; i < 12; i++) {
      const dx = vx * h,
        dy = wy * h - 4.9 * h * h,
        dz = vz * h,
        L = Math.hypot(dx, dy, dz) || 1e-5;
      if (cast(px, py, pz, dx / L, dy / L, dz / L, L)) {
        const k = R.t / L;
        T += h * k;
        if (R.what === 1 || R.what > 5)
          jobs.push({
            t: T,
            f: land,
            x: px + dx * k,
            y: py + dy * k,
            z: pz + dz * k,
            nx: R.nx,
            ny: R.ny,
            nz: R.nz,
            ax: dx / L,
            ay: dy / L,
            az: dz / L,
            s: s * (1.5 + rnd() * 1.6),
          });
        hit = true;
        break;
      }
      px += dx;
      py += dy;
      pz += dz;
      wy -= 9.8 * h;
      T += h;
    }
  const k = 0.8 + rnd() * 0.4;
  F.add(x, y, z, vx, vy, vz, hit ? Math.max(0.02, T) : 0.7, s, s * 0.9, S.dash, RED[0] * k, RED[1] * k, RED[2] * k, 1, f_);
}
function land(j) {
  nn.set(j.nx, j.ny, j.nz);
  al.set(j.ax, j.ay, j.az);
  const g = Math.abs(nn.dot(al)),
    flat = g < 0.62;
  F.decal('stain', pt.set(j.x, j.y, j.z), nn, j.s * (flat ? 1.15 : 1), {
    spr: flat ? S.tear0 + ((rnd() * 2) | 0) : S.drops0 + ((rnd() * 2) | 0),
    along: flat ? al : null,
    stretch: flat ? clamp(0.55 / (g + 0.12), 1, 2.4) : 1,
    tint: RED,
  });
}
function drops(p, dir, num, lo, hi, spread, size, landing) {
  let n = F.cnt(num);
  for (let i = 0; i < n; i++) {
    const v = F.cone(dir, spread, lo + rnd() * (hi - lo));
    fling(p.x, p.y, p.z, v.x, v.y + 0.7, v.z, size * (0.6 + rnd() * rnd() * 1.3), i < landing);
  }
}
function mist(p, dir, num, speed, s0, s1, life, alpha) {
  for (let i = F.cnt(num); i > 0; i--) {
    const v = F.cone(dir, 0.35, speed * (0.35 + rnd() * 0.9)),
      k = 0.85 + rnd() * 0.3;
    m_.rot = rnd() * 6.3;
    m_.vr = rs() * 0.8;
    const l = life * (0.7 + rnd() * 0.7);
    F.add(p.x, p.y, p.z, v.x, v.y, v.z, l, s0, s1 * (0.7 + rnd() * 0.5), S.mist, RED[0] * k * 1.05, RED[1] * k * 1.6, RED[2] * k * 1.6, alpha, m_);
  }
}

// the first frames of a hit: a flat splat that opens fast and is gone, so it reads at range
const s_ = { grav: 1.5, drag: 6, rot: 0, vr: 0, glow: 0, str: 0, fade: 4, floor: -1e9, bounce: 0, curl: 0 };
function splash(p, d, s) {
  s_.rot = rnd() * 6.3;
  F.add(
    p.x + d.x * 0.05,
    p.y + d.y * 0.05,
    p.z + d.z * 0.05,
    d.x * 1.1,
    d.y * 1.1,
    d.z * 1.1,
    0.13,
    s * 0.35,
    s,
    S.splat0 + ((rnd() * 4) | 0),
    RED[0] * 1.5,
    RED[1] * 1.5,
    RED[2] * 1.5,
    1,
    s_,
  );
}
// ------------------------------------------------------------------ on the house
// a splat where the spray meets the wall. p is where it left the body, d its direction
function wallSplat(p, d, k, head, full) {
  if (!cast(p.x, p.y, p.z, d.x, d.y, d.z, head ? 4.6 : 3.4) || (R.what !== 1 && R.what < 6)) return false;
  const t = R.t;
  jobs.push({
    t: t / 12,
    f: splat,
    x: p.x + d.x * t,
    y: p.y + d.y * t,
    z: p.z + d.z * t,
    nx: R.nx,
    ny: R.ny,
    nz: R.nz,
    ax: d.x,
    ay: d.y,
    az: d.z,
    s: clamp((0.15 + 0.075 * t) * k, 0.09, 0.46),
    a: clamp(1.05 - t * 0.07, 0.6, 1),
    head,
    full,
    part: R.what === 6,
  });
  return true;
}
function splat(j) {
  nn.set(j.nx, j.ny, j.nz);
  al.set(j.ax, j.ay, j.az);
  pt.set(j.x, j.y, j.z);
  if (!j.part) {
    // the bullet that made this splat also made a hole right here: sit beside it, not over it
    tmp.set(nn.y, nn.z, nn.x).cross(nn).normalize();
    X.copy(nn).cross(tmp);
    for (let i = 0; i < 5; i++) {
      const a = rnd() * 6.3,
        d = 0.02 + 0.022 * i;
      ex.copy(pt)
        .addScaledVector(tmp, Math.cos(a) * d)
        .addScaledVector(X, Math.sin(a) * d);
      if (!cast(ex.x + nn.x * 0.06, ex.y + nn.y * 0.06, ex.z + nn.z * 0.06, -nn.x, -nn.y, -nn.z, 0.12)) continue;
      pt.copy(ex);
      break;
    }
  }
  const g = Math.abs(nn.dot(al)),
    slant = g < 0.74,
    stretch = slant ? clamp(0.85 / (g + 0.1), 1, 1.9) : 1;
  let s = j.part ? Math.min(j.s, 0.2) : j.s;
  // shrink until the wall is really behind all of it
  for (let i = 0; i < 3; i++) {
    X.copy(al).addScaledVector(nn, -al.dot(nn));
    if (X.lengthSq() < 1e-4) X.set(nn.y, nn.z, nn.x).cross(nn);
    X.normalize();
    Y.copy(nn).cross(X).multiplyScalar(s);
    X.multiplyScalar(s * stretch);
    if (F.backed(pt, nn, X, Y)) break;
    s *= 0.55;
    if (i === 2) return;
  }
  const big = s > 0.13;
  if (slant) pt.addScaledVector(X, 0.45);
  const i = F.decal('stain', pt, nn, s, {
    spr: slant ? (big ? S.fan : S.tear0 + ((rnd() * 2) | 0)) : big ? S.burst : S.splat0 + ((rnd() * 4) | 0),
    along: slant ? al : null,
    stretch,
    tint: RED,
    alpha: j.a,
  });
  if (slant) pt.addScaledVector(X, -0.45);
  if (i < 0 || !j.full || j.part || !big || Math.abs(nn.y) > 0.3) return;
  // runs: start inside the wet middle, crawl down for a few seconds
  const fy = ground(pt.x + nn.x * 0.1, pt.z + nn.z * 0.1, pt.y);
  for (let q = (s > 0.2 ? 1 : 0) + ((rnd() * (j.head ? 3.4 : 2.4)) | 0); q > 0; q--) {
    const L = Math.min(0.07 + rnd() * 0.17, (pt.y - fy) * 0.45);
    if (L < 0.04) break;
    tmp.copy(nn).cross(UP).normalize();
    ex.copy(pt)
      .addScaledVector(tmp, rs() * s * 0.45)
      .addScaledVector(UP, rs() * s * 0.25 - L);
    const w = 0.016 + rnd() * 0.012,
      d = F.decal('stain', ex, nn, w, { spr: S.drip, along: DOWN, stretch: L / w, tint: RED, show: 0.02 });
    if (d >= 0) grow.push({ i: d, g: F.gen(d), t: -0.15 - rnd() * 0.7, dur: 2.5 + rnd() * 5, a: 0.02, b: 0.98 });
  }
}
function pool(x, y, z, r, dur = 9) {
  y = ground(x, z, y + 0.12);
  let s = r * (0.85 + rnd() * 0.3);
  const a = rnd() * 6.3;
  pt.set(x, y, z);
  for (let i = 0; i < 3; i++) {
    X.set(Math.cos(a) * s, 0, Math.sin(a) * s);
    Y.set(Math.sin(a) * s, 0, -Math.cos(a) * s);
    if (F.backed(pt, UP, X, Y)) break;
    s *= 0.7;
  }
  const i = F.decal('stain', pt, UP, s, { spr: S.pool0 + ((rnd() * 2) | 0), along: X, tint: DEEP, show: 0.08 });
  if (i < 0) return;
  grow.push({ i, g: F.gen(i), t: 0, dur, a: 0.08, b: 0.98 });
  pools.push({ x, y, z, r: s * 0.7, t: 0, dur });
  if (pools.length > 12) pools.shift();
}
function floorDrop(x, z, y, s, spr, along, alpha = 1, stretch = 1) {
  const f = ground(x, z, y + 0.35);
  if (f < y - 0.6 || f < -50) return -1;
  return F.decal('stain', pt.set(x, f, z), UP, s, { spr, along, tint: RED, alpha, stretch });
}

// ------------------------------------------------------------------ on the clothes: up to five soaked patches per person, drawn by the body shader
const NW = 5,
  EMPTY = Array.from({ length: NW }, () => new THREE.Vector4(0, -9, 0, 0)),
  worn = new Map(); // op → {w: Vector4[], n, body}
let bodyMat = null,
  q_ = new THREE.Quaternion();
function patchBody() {
  const m = G.ops?.models?.()?.material;
  if (!m || bodyMat) return;
  bodyMat = m;
  m.uniforms.uWound = { value: EMPTY };
  m.vertexShader = m.vertexShader
    .replace('varying vec3 vW, vN;', 'varying vec3 vW, vN; varying vec3 vRest;')
    .replace('vUv = uv;', 'vUv = uv; vRest = position;');
  m.fragmentShader = m.fragmentShader.replace('varying vec3 vW, vN;', `varying vec3 vW, vN; varying vec3 vRest; uniform vec4 uWound[${NW}];`).replace(
    'vec3 V = cameraPosition - vW;',
    `if(uWound[0].w>0.){ vec3 cb=floor(vRest*72.); float nz=fract(sin(dot(cb,vec3(12.99,78.23,37.72)))*43758.55), wt=0.;
        for(int i=0;i<${NW};i++){ vec3 d=vRest-uWound[i].xyz; d.y*=d.y<0.?.62:1.25; wt=max(wt,uWound[i].w*(.72+.5*nz)-length(d)); }
        if(wt>0.){ alb.rgb=mix(alb.rgb*vec3(.55,.12,.1)+vec3(.05,.001,.001),vec3(.2,.006,.006),step(.012,wt)); emis=0.; } }
        vec3 V = cameraPosition - vW;`,
  );
  m.needsUpdate = true;
}
function wound(op, p, r) {
  const rig = op.rig;
  if (play || !rig) return; // a replay knows its patches from the recording
  // nearest bone, then back to the rest pose the model was built in
  tmp.copy(p).sub(op.pos).add(op.animPos);
  let b = 0,
    bd = 9;
  for (let i = 0; i < NB; i++) {
    const d = rig.P[i].distanceToSquared(tmp);
    if (d < bd) {
      bd = d;
      b = i;
    }
  }
  tmp.sub(rig.P[b]).applyQuaternion(q_.copy(rig.Q[b]).invert());
  const X0 = REST[b][0] + tmp.x,
    Y0 = REST[b][1] + tmp.y,
    Z0 = REST[b][2] + tmp.z,
    i = (op.patches = (op.patches ?? -1) + 1) % NW;
  blood.onWound?.(op, i, X0, Y0, Z0, r);
  if (!bodyMat || !op.body) return; // the player has no body of his own to stain
  let w = worn.get(op);
  if (!w) {
    worn.set(op, (w = { w: EMPTY.map(v => v.clone()), body: op.body, soak: [] }));
    op.body.onBeforeRender = () => set(w.w);
    // the next body in the same batch must not inherit the patches
    op.body.onAfterRender = () => set(EMPTY);
  }
  w.w[i].set(X0, Y0, Z0, r * 0.45);
  w.soak[i] = r;
}
const set = v => {
  if (!bodyMat) return;
  bodyMat.uniforms.uWound.value = v;
  bodyMat.uniformsNeedUpdate = true;
};
function dropWounds(op) {
  const w = worn.get(op);
  if (!w) return;
  w.body.onBeforeRender = w.body.onAfterRender = () => {};
  worn.delete(op);
  op.patches = -1;
}

// ------------------------------------------------------------------ one hit
let lastOp = null,
  lastF = -1,
  rep = 0;
function hit(e) {
  const op = e.op;
  if (!F || !op || !e.point || !e.dir) return;
  const lv = level(),
    st = e.stats || (e.own ? G.gun?.stats : e.shooter?.stats) || {},
    cal = e.melee ? 1.1 : clamp(st.caliber ?? 1, 0.5, 3),
    head = e.zone === 'head',
    first = lastOp !== op || lastF !== G.frame;
  rep = first ? 0 : rep + 1;
  lastOp = op;
  lastF = G.frame;
  if (rep > 5) return; // buckshot: a few pellets speak for all of them
  let arm = armorOf(op, e.zone);
  if (e.killed) arm *= 0.55;
  const far = clamp(1.1 - (e.dist || 0) * 0.012, 0.7, 1),
    k = (ZONE[e.zone] || 1) * (0.72 + 0.28 * cal) * clamp(0.75 + (e.amount || 30) / 130, 0.8, 1.35) * (e.killed ? 1.2 : 1) * far * (rep ? 0.5 : 1),
    p = e.point,
    n = nn.copy(e.normal && e.normal.lengthSq?.() > 0.1 ? e.normal : e.dir).normalize();
  if (!(e.normal && e.normal.lengthSq?.() > 0.1)) n.negate();
  back.copy(e.dir).multiplyScalar(-0.75).addScaledVector(n, 0.55).normalize();
  out.copy(e.dir).normalize();
  F.setFloor(op.pos.y);
  const me = op.isPlayer; // our own eyes are inside this body: nothing in front of them, only what lands behind
  if (!me) {
    // the strike itself reads at any blood setting: cloth dust, or metal where there is some
    if (arm > 0) {
      const g = p.clone().addScaledVector(n, 0.03);
      if (arm > 0.3 && !rep) F.glow(g, S.star, (head ? 0.2 : 0.15) * (0.8 + 0.2 * cal), 0.05, 0.07, [6, 4.6, 2.8]);
      F.sparks(p, back, (head ? 11 : 8) * arm, 6.5, [5, 3.2, 1.4], 0.3, 0.8);
      if (!rep) {
        F.dust(p, back, 2.2 * arm, [0.5, 0.48, 0.45], 0.15, 1.6, 0.5, 0.5);
        F.bits(p, back, 3 * arm, S.chip, [0.2, 0.21, 0.24], 0.013, 3.6);
        if (!head) F.bits(p, back, 3, S.feather, [0.55, 0.52, 0.42], 0.017, 1.6, 2.2, 1.1, 0.8);
        if (arm > 0.5) G.lights.flash(p, [2.2, 1.5, 0.8], 1.4, 0.05, 0.4);
      }
    } else if (!rep) {
      F.dust(p, back, lv ? 1 : 4, [0.62, 0.58, 0.51], lv ? 0.1 : 0.24, 1.3, lv ? 0.32 : 0.7, 0.5);
      if (!lv) F.bits(p, back, 4, S.feather, [0.6, 0.57, 0.5], 0.018, 1.8, 2.4, 1, 0.8);
    }
  }
  if (!lv) return;
  const full = lv === 2,
    low = G.q.tier === 'low',
    K = k * (1 - arm * 0.75) * (full ? 1 : 0.5);
  if (!me) {
    splash(p, n, 0.17 * Math.sqrt(K));
    mist(p, back, 2.6 * K, 1.0, 0.04, 0.17, 0.36, 0.85);
    drops(p, back, 7 * K, 1.2, 3.6, 0.55, 0.017, low ? 1 : 4);
  }
  // through and out: cap depends on what stopped it
  const through = !e.melee && (e.zone === 'arm' || e.zone === 'leg' || head || e.killed || cal > 0.95 || rnd() < 0.55) && !(arm > 0.7 && cal < 1.7);
  ex.copy(p).addScaledVector(out, THICK[e.zone] || 0.2);
  if (through) {
    if (!me) {
      splash(ex, out, 0.24 * Math.sqrt(K));
      mist(ex, out, (head ? 5 : 4) * K, head ? 2.9 : 2.5, 0.07, head ? 0.36 : 0.3, head ? 1.0 : 0.8, 0.75);
      drops(ex, out, (head ? 14 : 11) * K, 2.2, 7, head ? 0.45 : 0.34, 0.021, low ? 2 : full ? 7 : 3);
    } else drops(ex, out, 5 * K, 2.6, 6, 0.3, 0.014, 3);
    if (rep < 3) {
      const o = out.clone(),
        q = ex.clone();
      if (rep) o.set(o.x + rs() * 0.12, o.y + rs() * 0.12, o.z + rs() * 0.12).normalize();
      if (!wallSplat(q, o, K * (rep ? 0.7 : 1), head, full) && K > 0.7)
        // open ground behind: the spray comes down as a fan on the floor
        jobs.push({ t: 0.32, f: groundFan, x: q.x + o.x * 1.1, y: op.pos.y, z: q.z + o.z * 1.1, o, s: 0.2 * K });
      // the edge of the cone
      for (let i = low || rep ? 0 : full ? 2 : 1; i > 0; i--)
        wallSplat(
          q,
          o
            .clone()
            .set(o.x + rs() * 0.24, o.y + rs() * 0.2 - 0.05, o.z + rs() * 0.24)
            .normalize(),
          K * 0.38,
          false,
          false,
        );
    }
  } else if (!me && e.melee) drops(p, UP, 5 * K, 1.5, 3, 0.9, 0.013, 3);
  if (head && e.killed && !me && !rep) {
    drops(p, UP, 7 * K, 1.6, 3.4, 0.7, 0.015, low ? 1 : 3);
    F.bits(p, out, 3 * K, S.chip2, [0.2, 0.02, 0.018], 0.014, 3.2);
  }
  if (e.killed && full && !me && !rep) for (let i = 1; i < 4; i++) jobs.push({ t: 0.13 * i, f: spurt, op, b: head ? 4 : 2, k: 1 - i * 0.22 });
  if (full && !e.blast) {
    wound(op, p, clamp(0.05 * (0.6 + 0.4 * cal) * (1 - arm * 0.5), 0.028, 0.085));
    if (through && !rep) wound(op, ex, clamp(0.065 * (0.6 + 0.4 * cal), 0.04, 0.11));
  }
}
function groundFan(j) {
  const f = ground(j.x, j.z, j.y + 0.4);
  if (f < j.y - 0.7) return;
  jobs.push({
    t: 0,
    f: splat,
    x: j.x,
    y: f,
    z: j.z,
    nx: 0,
    ny: 1,
    nz: 0,
    ax: j.o.x * 0.9,
    ay: -0.45,
    az: j.o.z * 0.9,
    s: clamp(j.s, 0.12, 0.34),
    a: 0.95,
  });
}
function spurt(j) {
  const P = j.op.rig?.P?.[j.b];
  if (!P || !(play || G.ops.list).includes(j.op)) return;
  tmp.copy(P);
  F.setFloor(j.op.pos.y);
  drops(tmp, UP, 3 * j.k, 0.8, 2, 0.8, 0.013, 2);
}

// ------------------------------------------------------------------ over time
let tick = 0;
function follow(dt) {
  tick += dt;
  if (tick < 0.1) return;
  const d = tick,
    lv = level();
  tick = 0;
  if (lv < 2 || !G.ops?.list) return;
  for (const op of G.ops.list) {
    let t = track.get(op);
    if (!t) track.set(op, (t = { x: op.pos.x, z: op.pos.z, d: 0, still: 0, soak: 0, side: 1, px: 1e9, pz: 1e9 }));
    const mx = op.pos.x - t.x,
      mz = op.pos.z - t.z,
      m = Math.hypot(mx, mz);
    if (!op.alive) continue;
    if (m > 3) {
      t.x = op.pos.x;
      t.z = op.pos.z;
      continue;
    }
    if (op.downed) {
      if (m > 0.3) {
        // dragging along the floor
        al.set(mx / m, 0, mz / m);
        floorDrop(op.pos.x - mx * 0.5, op.pos.z - mz * 0.5, op.pos.y, 0.17, S.smear, al, 0.85, 1.25);
        t.x = op.pos.x;
        t.z = op.pos.z;
        t.still = 0;
      } else if ((t.still += d) > 1.1 && Math.hypot(op.pos.x - t.px, op.pos.z - t.pz) > 0.5) {
        t.px = op.pos.x;
        t.pz = op.pos.z;
        const f = ground(t.px, t.pz, op.pos.y + 0.3);
        if (f > op.pos.y - 0.6) pool(t.px, f, t.pz, 0.32, 14);
      }
      continue;
    }
    t.x = op.pos.x;
    t.z = op.pos.z;
    if (m < 0.02) continue;
    for (const p of pools)
      if (Math.abs(p.y - op.pos.y) < 0.3 && (p.x - op.pos.x) ** 2 + (p.z - op.pos.z) ** 2 < (p.r * Math.min(1, 0.3 + p.t / p.dur) + 0.14) ** 2)
        t.soak = 7;
    if (op.hp >= 42) continue;
    t.d += m;
    const every = (op.hp < 20 ? 0.55 : 1.1) * (G.q.tier === 'low' ? 2 : 1);
    if (t.d > every) {
      t.d = rnd() * -0.3;
      floorDrop(op.pos.x + rs() * 0.14, op.pos.z + rs() * 0.14, op.pos.y, 0.022 + rnd() * 0.03, S.drops0 + ((rnd() * 2) | 0), null);
    }
  }
}
function step(e) {
  const op = e.op;
  if (!op?.pos || !F || level() < 2) return;
  const t = track.get(op);
  if (!t) return;
  if (t.soak <= 0 || op.grounded === false) return;
  t.side = -t.side;
  const y = op.vel && op.vel.lengthSq() > 0.5 ? Math.atan2(-op.vel.x, -op.vel.z) : op.yaw || 0;
  al.set(-Math.sin(y), 0, -Math.cos(y));
  floorDrop(op.pos.x - al.z * 0.09 * t.side, op.pos.z + al.x * 0.09 * t.side, op.pos.y, 0.135, S.boot, al, 0.25 + 0.1 * t.soak);
  t.soak--;
}
export const blood = {
  init(helpers) {
    F = helpers;
    S = F.S;
  },
  hit,
  pool(x, y, z, r) {
    if (level() === 2) pool(x, y, z, r);
  },
  // plain spray for callers without a hit event
  spray(p, dir, k = 1) {
    if (!level()) return;
    out.copy(dir).normalize();
    F.setFloor(ground(p.x, p.z, p.y + 0.05));
    ex.copy(p);
    mist(ex, out, 2.5 * k, 1.9, 0.04, 0.2, 0.6, 0.6);
    drops(ex, out, 8 * k, 1.5, 5, 0.45, 0.013, 4);
    wallSplat(ex.clone(), out.clone(), k, false, level() === 2);
  },
  update(dt) {
    if (!bodyMat) patchBody();
    for (let i = jobs.length - 1; i >= 0; i--) {
      const j = jobs[i];
      if ((j.t -= dt) > 0) continue;
      jobs[i] = jobs[jobs.length - 1];
      jobs.pop();
      j.f(j);
    }
    for (let i = grow.length - 1; i >= 0; i--) {
      const g = grow[i];
      if (F.gen(g.i) !== g.g || g.t >= g.dur) {
        grow[i] = grow[grow.length - 1];
        grow.pop();
        continue;
      }
      g.t += dt;
      if (g.t < 0) continue;
      const u = Math.min(1, g.t / g.dur);
      F.show(g.i, g.a + (g.b - g.a) * (1 - (1 - u) * (1 - u)));
    }
    for (const p of pools) p.t += dt;
    for (const w of worn.values()) for (let i = 0; i < NW; i++) if (w.w[i].w < w.soak[i]) w.w[i].w = Math.min(w.soak[i], w.w[i].w + dt * 0.022);
    if (!play) follow(dt);
  },
  reset() {
    jobs.length = grow.length = pools.length = 0;
    track.clear();
    for (const o of [...worn.keys()]) dropWounds(o);
    lastOp = null;
  },
};
// ------------------------------------------------------------------ playback (src/replay)
Object.assign(blood, {
  onWound: null, // the recorder listens here
  NW,
  GROW: 0.022,
  // everything the live match has going stops and waits, untouched, until release()
  hold(people) {
    const h = {
      jobs: jobs.splice(0),
      grow: grow.splice(0),
      pools: pools.splice(0),
      track: [...track],
      worn: [...worn],
      v: [lastOp, lastF, rep, tick, play],
    };
    track.clear();
    worn.clear();
    play = people;
    return h;
  },
  release(h) {
    jobs.length = grow.length = pools.length = 0;
    jobs.push(...h.jobs);
    grow.push(...h.grow);
    pools.push(...h.pools);
    track.clear();
    worn.clear();
    for (const [k, v] of h.track) track.set(k, v);
    for (const [k, v] of h.worn) worn.set(k, v);
    [lastOp, lastF, rep, tick, play] = h.v;
  },
  still() {
    if (play) jobs.length = 0;
  },
  replay(kind, e) {
    if (!play) return;
    if (kind === 'hit') hit(e);
    else if (kind === 'down') downed(e);
    else if (kind === 'kill') killed(e);
  },
  // patches for a body mesh that shares the operators' material. w = NW Vector4, or null for none
  dress(mesh, w) {
    mesh.onBeforeRender = w ? () => set(w) : () => {};
    mesh.onAfterRender = w ? () => set(EMPTY) : () => {};
  },
  // for tests: everything that must survive a replay
  state: () =>
    JSON.stringify([
      jobs.map(j => ({ ...j, op: j.op?.id, f: j.f.name })),
      grow,
      pools,
      [...track].map(([o, t]) => [o.id, t]),
      [...worn].map(([o, w]) => [o.id, o.patches, w.w, w.soak]),
      [lastOp?.id, lastF, rep, tick],
    ]),
});
G.on('opHit', hit);
G.on('footstep', step);
const downed = e => {
  if (!e.op || !F || level() < 2 || e.op.isPlayer) return;
  for (let i = 1; i < 4; i++) jobs.push({ t: 0.16 * i, f: spurt, op: e.op, b: 1, k: 0.8 });
};
G.on('opDowned', downed);
G.on('opRevived', e => track.delete(e.op));
const killed = e => {
  const op = e.op;
  if (!op || !F || !level()) return;
  if (e.blast && !op.isPlayer) {
    tmp.copy(op.pos);
    tmp.y += 1.1;
    F.setFloor(op.pos.y);
    const k = level() === 2 ? 1 : 0.5;
    mist(tmp, UP, 5 * k, 1.6, 0.08, 0.36, 0.9, 0.6);
    ex.copy(tmp);
    drops(ex, UP, 16 * k, 1.5, 5.5, 1.6, 0.016, 7);
  }
  // a slow pool under whoever stays down, once the body has settled
  if (level() === 2 && !play) jobs.push({ t: 1.5, f: settle, op, head: e.zone === 'head' });
};
G.on('opKilled', killed);
function settle(j) {
  const o = j.op;
  if (o.alive || !G.ops?.list?.includes(o)) return;
  const p = (o.ragdoll && o.rig?.P?.[j.head ? 4 : 1]) || o.pos,
    y = ground(p.x, p.z, p.y + 0.35);
  if (y > -50 && p.y - y < 0.8) pool(p.x, y, p.z, 0.5);
}
// the setting takes effect at once, also on what is already there
let was = 'full';
G.on('settings', s => {
  if (was && was !== s.blood && s.blood !== 'full' && F) {
    if (s.blood === 'off') F.fadeAll();
    blood.reset();
  }
  was = s.blood;
});
