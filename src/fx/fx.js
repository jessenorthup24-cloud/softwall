// G.fx — every particle, tracer, decal, light shaft and piece of rubble. Draw calls: particles 1, decals 1, shafts 1, rubble 1.
import * as THREE from 'three';
import { G, clamp } from '../core/ctx.js';
import { U, LIT_GLSL, litMaterial } from '../core/materials.js';
import { spriteAtlas, SPR as S } from './sprites.js';
import { beams } from './beams.js';
import { bodies } from './bodies.js';
import { blood } from './blood.js';
import { cast, R, floorAt, W, F, partExit } from '../destruct/query.js';
import { atlas, TX } from '../destruct/mask.js';
const V = THREE.Vector3,
  rnd = Math.random,
  rs = () => Math.random() * 2 - 1;
void partExit;
// ------------------------------------------------------------------ particles (struct of arrays)
const CAP = 1000,
  ST = 26,
  P = new Float32Array(CAP * ST),
  PI = 16; // x y z vx vy vz | age life | s0 s1 | rot vr | drag grav | r g b a | spr mode stretch fade | floor bounce curl _
let n = 0,
  ib,
  arr,
  mesh,
  tex,
  order;
const o_ = { grav: 0, drag: 0, rot: 0, vr: 0, glow: 0, str: 0, fade: 1, floor: -1e9, bounce: 0, curl: 0 };
function add(x, y, z, vx, vy, vz, life, s0, s1, spr, r, g, b, a, o = o_) {
  const cap = Math.min(CAP, G.q.particles + 60);
  let i;
  if (n < cap) i = n++;
  else {
    let bk = -1;
    i = 0;
    for (let k = 0; k < 6; k++) {
      const j = (rnd() * n) | 0,
        q = P[j * ST + 6] / P[j * ST + 7] - (P[j * ST + 19] > 1.5 ? 9 : 0);
      if (q > bk) {
        bk = q;
        i = j;
      }
    }
    if (bk < 0) return -1;
  }
  let k = i * ST;
  P[k++] = x;
  P[k++] = y;
  P[k++] = z;
  P[k++] = vx;
  P[k++] = vy;
  P[k++] = vz;
  P[k++] = 0;
  P[k++] = life;
  P[k++] = s0;
  P[k++] = s1;
  P[k++] = o.rot || 0;
  P[k++] = o.vr || 0;
  P[k++] = o.drag || 0;
  P[k++] = o.grav || 0;
  P[k++] = r;
  P[k++] = g;
  P[k++] = b;
  P[k++] = a;
  P[k++] = spr;
  P[k++] = o.glow || 0;
  P[k++] = o.str || 0;
  P[k++] = o.fade ?? 1;
  P[k++] = o.floor ?? -1e9;
  P[k++] = o.bounce || 0;
  P[k++] = o.curl || 0;
  P[k] = o.tag || 0;
  return i;
}
function makeParticles(scene) {
  arr = new Float32Array(CAP * PI);
  ib = new THREE.InstancedInterleavedBuffer(arr, PI);
  ib.setUsage(THREE.DynamicDrawUsage);
  order = new Int32Array(CAP);
  const q = new THREE.PlaneGeometry(2, 2),
    g = new THREE.InstancedBufferGeometry();
  g.index = q.index;
  g.attributes.position = q.attributes.position;
  const A = (nm, s, o) => g.setAttribute(nm, new THREE.InterleavedBufferAttribute(ib, s, o));
  A('iA', 4, 0);
  A('iB', 4, 4);
  A('iC', 4, 8);
  A('iD', 4, 12);
  g.instanceCount = 0;
  g.boundingSphere = new THREE.Sphere(new V(), 1e4);
  const m = new THREE.ShaderMaterial({
    uniforms: {
      ...U,
      map: { value: tex },
    },
    defines: { DYN: 3, PCF: 0 },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec4 iA,iB,iC,iD; varying vec2 vUv; varying vec4 vC; varying float vG; flat varying float vS; ${LIT_GLSL}
      void main(){ vec3 c=iA.xyz; vS=iA.w; float s=iA.w; vec2 q=position.xy; vec3 X=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), Y=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); vec3 w; float dist=length(c-cameraPosition); float L=length(iC.xyz);
        if(L>0.){ vec3 d=iC.xyz/L; vec3 sd=normalize(cross(d,c-cameraPosition)+1e-5); w=c+d*q.x*(L*.5+s)+sd*q.y*max(s,dist*.0011); } else { float r=iD.x, cs=cos(r), sn=sin(r); w=c+(X*(q.x*cs-q.y*sn)+Y*(q.x*sn+q.y*cs))*s; }
        float cell=iC.w; vec2 cr=vec2(mod(cell,8.),floor(cell/8.)); vUv=(cr+vec2(q.x*.5+.5,.5-q.y*.5)*.97+.015)/8.;
        vec4 col=iB; vG=iD.y; if(vG<.5){ vec3 l=gridLight(c,vec3(0.)); float sh=1.;
        #ifdef SHADOWS
          sh=sunShadow(c,vec3(0.));
        #endif
          l+=uSunCol*sh*.42; for(int i=0;i<DYN;i++){ vec3 d=uDynPos[i].xyz-c; float a=clamp(1.-dot(d,d)/(uDynPos[i].w*uDynPos[i].w),0.,1.); l+=uDynCol[i]*a*a*.45; }
        #ifdef TORCH
          for(int i=0;i<TORCH;i++){ if(uTorP[i].w<=0.) continue; vec3 d; float k=torAt(i,c,d); if(k<.0005) continue; k*=torShadow(i,c+d*s*.4,3.); float ph=.35+.9*pow(.5+.5*dot(-d,normalize(cameraPosition-c)),3.); l+=min(uTorC[i]*k*ph*1.1,vec3(5.)); }
        #endif
        col.rgb*=l; }
        if(s>.2&&L<=0.) col.a*=smoothstep(.25,.35+s*1.1,dist); col.rgb=mix(uFogCol*(vG<.5?1.:0.),col.rgb,exp(-dist*uFogDen)); vC=col; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying vec4 vC; varying float vG; flat varying float vS; ${LIT_GLSL}
      void main(){ vec4 t=texture2D(map,vUv); float a=t.a*vC.a; if(a<.004) discard; vec3 c=t.rgb*vC.rgb; if(vG<.5) gl_FragColor=vec4(tone(c)*a,a); else gl_FragColor=vec4(tone(c)*a,a*(vG>1.5?.0:.0)); }`,
  });
  if (G.q.shadow) m.defines.SHADOWS = '';
  if (G.q.torches) m.defines.TORCH = G.q.torches;
  G.on('quality', () => {
    if (G.q.torches) m.defines.TORCH = G.q.torches;
    if (G.q.shadow) m.defines.SHADOWS = '';
    else delete m.defines.SHADOWS;
    m.needsUpdate = true;
  });
  mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 30;
  mesh.visible = false;
  scene.add(mesh);
}
function stepParticles(dt) {
  for (let i = 0; i < n; i++) {
    let k = i * ST;
    P[k + 6] += dt;
    if (P[k + 6] >= P[k + 7]) {
      n--;
      if (i !== n) P.copyWithin(k, n * ST, n * ST + ST);
      i--;
      continue;
    }
    const dr = P[k + 12];
    if (dr) {
      const e = Math.exp(-dr * dt);
      P[k + 3] *= e;
      P[k + 4] *= e;
      P[k + 5] *= e;
    }
    P[k + 4] -= P[k + 13] * dt;
    if (P[k + 24]) {
      const c = P[k + 24],
        t = G.time * 0.7 + i;
      P[k + 3] += Math.sin(t + P[k + 1] * 2) * c * dt;
      P[k + 5] += Math.cos(t * 1.1 + P[k + 1] * 2) * c * dt;
    }
    P[k] += P[k + 3] * dt;
    P[k + 1] += P[k + 4] * dt;
    P[k + 2] += P[k + 5] * dt;
    P[k + 10] += P[k + 11] * dt;
    if (P[k + 1] < P[k + 22]) {
      P[k + 1] = P[k + 22];
      if (P[k + 23] > 0 && P[k + 4] < -0.8) {
        P[k + 4] *= -P[k + 23];
        P[k + 3] *= 0.6;
        P[k + 5] *= 0.6;
      } else {
        P[k + 3] = P[k + 4] = P[k + 5] = 0;
        P[k + 11] = 0;
        P[k + 13] = 0;
      }
    }
  }
}
const keyD = new Float32Array(CAP);
function writeParticles() {
  if (!n && veil < 0.02) {
    mesh.visible = false;
    return;
  }
  const c = G.camera.position;
  for (let i = 0; i < n; i++) {
    const k = i * ST,
      x = P[k] - c.x,
      y = P[k + 1] - c.y,
      z = P[k + 2] - c.z;
    keyD[i] = x * x + y * y + z * z + (P[k + 19] > 0.5 ? -4 : 0);
    if (order[i] >= n || i >= lastN) order[i] = i;
  }
  if (n !== lastN) {
    for (let i = 0; i < n; i++) order[i] = i;
  }
  lastN = n; // nearly sorted from last frame: insertion sort, with a cap so it can never spike
  if (n < 260) {
    for (let i = 1; i < n; i++) {
      const v = order[i],
        d = keyD[v];
      let j = i - 1;
      while (j >= 0 && keyD[order[j]] < d) {
        order[j + 1] = order[j];
        j--;
      }
      order[j + 1] = v;
    }
  } else {
    const s = Array.prototype.slice.call(order.subarray(0, n)).sort((a, b) => keyD[b] - keyD[a]);
    order.set(s);
  }
  let o = 0;
  for (let i = 0; i < n; i++) {
    const k = order[i] * ST,
      t = P[k + 6] / P[k + 7],
      f = P[k + 21];
    let a = P[k + 17];
    a *=
      f === 1
        ? 1 - t * t
        : f === 2
          ? Math.min(1, t * 8) * (1 - t)
          : f === 3
            ? Math.min(1, P[k + 6] * 1.6) * Math.min(1, (P[k + 7] - P[k + 6]) * 0.6)
            : f === 4
              ? Math.min(1, (1 - t) * 6)
              : 1;
    const e = 1 - (1 - t) * (1 - t),
      s = P[k + 8] + (P[k + 9] - P[k + 8]) * (f === 3 ? Math.min(1, 1 - (1 - Math.min(1, P[k + 6] / 1.4)) ** 3) : e);
    if (P[k + 25] === 1 && veil > 0.3 && keyD[order[i]] < (s * 0.75 + 0.25) ** 2) continue;
    arr[o] = P[k];
    arr[o + 1] = P[k + 1];
    arr[o + 2] = P[k + 2];
    arr[o + 3] = s;
    arr[o + 4] = P[k + 14];
    arr[o + 5] = P[k + 15];
    arr[o + 6] = P[k + 16];
    arr[o + 7] = a;
    const st = P[k + 20];
    if (st > 0) {
      arr[o + 8] = P[k + 3] * st;
      arr[o + 9] = P[k + 4] * st;
      arr[o + 10] = P[k + 5] * st;
    } else arr[o + 8] = arr[o + 9] = arr[o + 10] = 0;
    arr[o + 11] = P[k + 18];
    arr[o + 12] = P[k + 10];
    arr[o + 13] = P[k + 19];
    arr[o + 14] = 0;
    arr[o + 15] = 0;
    o += PI;
  }
  if (veil > 0.02) {
    G.camera.getWorldDirection(near);
    arr.fill(0, o, o + PI);
    arr[o] = c.x + near.x * 0.12;
    arr[o + 1] = c.y + near.y * 0.12;
    arr[o + 2] = c.z + near.z * 0.12;
    arr[o + 3] = 0.19;
    arr[o + 4] = 0.86;
    arr[o + 5] = 0.85;
    arr[o + 6] = 0.83;
    arr[o + 7] = veil * 0.93;
    arr[o + 11] = S.full;
    o += PI;
  }
  mesh.geometry.instanceCount = o / PI;
  mesh.visible = o > 0;
  ib.clearUpdateRanges();
  ib.addUpdateRange(0, o);
  ib.needsUpdate = true;
}
let lastN = 0;
// ------------------------------------------------------------------ decals. They read the damage mask, so a splat on a wall disappears where the wall does.
const DC = 420,
  DS = 24;
let darr,
  dib,
  dmesh,
  dlo = 1e9, // slots changed since the last upload
  dhi = -1,
  frozen = false; // a replay is up: nothing may lay a mark
const dpart = new Int32Array(DC).fill(-1),
  dgen = new Uint32Array(DC); // goes up when a slot is reused, so whatever still animates the old mark stops
// Two rings in one buffer: marks on surfaces, and blood. Neither can push the other out.
const RG = [
    { b: 0, n: 0, i: -1, cap: 1 },
    { b: 1, n: 0, i: -1, cap: 1 },
  ],
  used = () => (RG[1].n ? RG[1].b + RG[1].n : RG[0].n),
  touch = i => {
    if (i < dlo) dlo = i;
    if (i > dhi) dhi = i;
  };
function clearDecals() {
  const cap = Math.min(DC, G.q.decals);
  RG[1].cap = (cap * 0.42) | 0;
  RG[0].cap = RG[1].b = cap - RG[1].cap;
  for (const g of RG) {
    g.n = 0;
    g.i = -1;
  }
  dpart.fill(-1);
  for (let i = 0; i < DC; i++) dgen[i]++;
  darr.fill(0);
  dlo = 0;
  dhi = DC - 1;
}
function makeDecals(scene) {
  darr = new Float32Array(DC * DS);
  dib = new THREE.InstancedInterleavedBuffer(darr, DS);
  dib.setUsage(THREE.DynamicDrawUsage);
  const q = new THREE.PlaneGeometry(2, 2),
    g = new THREE.InstancedBufferGeometry();
  g.index = q.index;
  g.attributes.position = q.attributes.position;
  g.attributes.normal = q.attributes.normal;
  g.attributes.uv = q.attributes.uv;
  const A = (nm, s, o) => g.setAttribute(nm, new THREE.InterleavedBufferAttribute(dib, s, o));
  A('dP', 4, 0);
  A('dX', 4, 4);
  A('dY', 4, 8);
  A('dC', 4, 12);
  A('dM', 4, 16);
  A('dN', 4, 20);
  g.instanceCount = 0;
  g.boundingSphere = new THREE.Sphere(new V(), 1e4);
  const m = litMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    gloss: 0.05,
    noSpec: true,
    uniforms: {
      uMask: {
        get value() {
          return atlas.tex;
        },
      },
      uMaskInv: { value: atlas.inv },
    },
    vertHead: 'attribute vec4 dP,dX,dY,dC,dM,dN; varying vec4 vC; varying vec2 vMk; flat varying float vCh,vRv;',
    vertBody:
      'vec2 q=position.xy; transformed=dP.xyz+dX.xyz*q.x+dY.xyz*q.y; objNormal=normalize(cross(dX.xyz,dY.xyz)); vC=dC; vCh=dM.z; vMk=dM.xy+dN.xy*q.x+dN.zw*q.y; float cl=floor(dP.w); vRv=dP.w-cl; vec2 f=vec2(q.x*.5+.5,.5-q.y*.5)*.97+.015; vUv=cl>63.5?(vec2((cl-64.)*2.,6.)+f*2.)/8.:(vec2(mod(cl,8.),floor(cl/8.))+f)/8.;',
    fragHead: 'uniform highp sampler2D uMask; uniform vec2 uMaskInv; varying vec4 vC; varying vec2 vMk; flat varying float vCh,vRv;',
    fragAlbedo:
      'if(vCh>=0.){ vec2 r=texture2D(uMask,(floor(vMk*2.)+.5)*.5*uMaskInv).rg; if((vCh<.5?r.r:r.g)>.27) discard; } if(vRv>0.){ float h=alb.a-1.+vRv; if(h<0.) discard; alb.rgb*=h<.05?.7:1.; alb.a=.96; } alb.rgb*=vC.rgb; alb.a*=vC.a; if(alb.a<.02) discard;',
  });
  m.polygonOffset = true;
  m.polygonOffsetFactor = -1.5;
  m.polygonOffsetUnits = -3;
  dmesh = new THREE.Mesh(g, m);
  dmesh.frustumCulled = false;
  dmesh.renderOrder = 10;
  dmesh.visible = false;
  scene.add(dmesh);
  clearDecals();
  G.on('quality', clearDecals);
}
const tv = new V(),
  tu = new V(),
  tn = new V(),
  tp = new V();
const DK = {
  crater: [S.crater, 1, 1, 1, 1],
  bullet: [S.bullet, 1, 1, 1, 1],
  wood: [S.bullet, 0.9, 0.68, 0.45, 1],
  metal: [S.dent, 0.75, 0.78, 0.8, 1],
  concrete: [S.crater, 0.8, 0.78, 0.74, 1],
  glass: [S.crack, 1, 1, 1, 0.8],
  scorch: [S.scorch, 0.05, 0.043, 0.04, 0.68],
  blood: [S.splat0, 0.2, 0.01, 0.012, 0.92],
  pit: [S.pit, 1, 1, 1, 1],
  dust: [S.splat0, 0.8, 0.77, 0.72, 0.5],
  blob: [S.blob, 0, 0, 0, 0.5],
  pool: [S.splat1, 0.13, 0.006, 0.008, 0.95],
  crack: [S.crack, 0.08, 0.07, 0.06, 0.8],
  stain: [S.drops0, 1, 1, 1, 0.94], // blood.js picks sprite and colour
};
function decal(kind, pos, normal, size = 0.1, o) {
  if (frozen) return -1;
  const K = DK[kind] || DK.bullet,
    stain = kind === 'stain',
    ring = RG[stain || kind === 'blood' || kind === 'pool' ? 1 : 0];
  let part = -1,
    ch = -1,
    mx = 0,
    my = 0,
    pan = null;
  tn.copy(normal).normalize();
  if (cast(pos.x + tn.x * 0.06, pos.y + tn.y * 0.06, pos.z + tn.z * 0.06, -tn.x, -tn.y, -tn.z, 0.14)) {
    if (R.what === 1) {
      const p = W.P[R.item];
      if (!p.perm) {
        pan = p;
        ch = R.side;
        mx = p.s.ax + R.u * TX;
        my = p.s.ay + R.v * TX;
      }
    } else if (R.what === 6) part = R.item - W.NB;
    if (stain && (R.what < 6 ? R.what !== 1 : false)) return -1; // timber, glass, boards and steel can go away without telling a mark
  } else if (stain) return -1;
  if (part >= 0 && !o?.force && size > 0.3) size = Math.min(size, 0.3);
  if (ring.cap < 1) return -1;
  const i = ring.b + (ring.n < ring.cap ? ring.n++ : (ring.i = (ring.i + 1) % ring.cap)),
    a = darr,
    k = i * DS;
  dgen[i]++;
  touch(i);
  dpart[i] = part;
  if (Math.abs(tn.y) > 0.9) tu.set(1, 0, 0);
  else tu.set(0, 1, 0).cross(tn).normalize();
  tv.copy(tn).cross(tu);
  let r = o?.rot ?? rnd() * 6.283;
  if (o?.along) {
    const x = tu.dot(o.along),
      y = tv.dot(o.along);
    if (x * x + y * y > 1e-4) r = Math.atan2(y, x);
  }
  const c = Math.cos(r) * size,
    s = Math.sin(r) * size,
    st = o?.stretch ?? 1;
  tp.copy(tu).multiplyScalar(c).addScaledVector(tv, s);
  a[k + 4] = tp.x * st;
  a[k + 5] = tp.y * st;
  a[k + 6] = tp.z * st;
  const x1 = tp.x * st,
    y1 = tp.y * st,
    z1 = tp.z * st;
  tp.copy(tu).multiplyScalar(-s).addScaledVector(tv, c);
  a[k + 8] = tp.x;
  a[k + 9] = tp.y;
  a[k + 10] = tp.z;
  a[k] = pos.x + tn.x * 0.004;
  a[k + 1] = pos.y + tn.y * 0.004;
  a[k + 2] = pos.z + tn.z * 0.004;
  a[k + 3] = (o?.spr ?? K[0] + (kind === 'blood' || kind === 'dust' ? (rnd() * 4) | 0 : 0)) + (o?.show ? Math.min(0.98, o.show) : 0);
  const t = o?.tint;
  a[k + 12] = t ? t[0] : K[1];
  a[k + 13] = t ? t[1] : K[2];
  a[k + 14] = t ? t[2] : K[3];
  a[k + 15] = K[4] * (o?.alpha ?? 1);
  a[k + 16] = mx;
  a[k + 17] = my;
  a[k + 18] = ch;
  if (pan) {
    const p = pan;
    a[k + 20] = (x1 * p.U[0] + y1 * p.U[1] + z1 * p.U[2]) * TX;
    a[k + 21] = (x1 * p.V[0] + y1 * p.V[1] + z1 * p.V[2]) * TX;
    a[k + 22] = (tp.x * p.U[0] + tp.y * p.U[1] + tp.z * p.U[2]) * TX;
    a[k + 23] = (tp.x * p.V[0] + tp.y * p.V[1] + tp.z * p.V[2]) * TX;
  }
  return i;
}
// does the mark have something behind it at each edge? Big splats next to a doorway would hang in the air otherwise
function backed(p, n, X, Y) {
  for (let i = 0; i < 4; i++) {
    const s = i & 1 ? 0.8 : -0.8,
      A = i < 2 ? X : Y;
    if (!cast(p.x + A.x * s + n.x * 0.06, p.y + A.y * s + n.y * 0.06, p.z + A.z * s + n.z * 0.06, -n.x, -n.y, -n.z, 0.12)) return false;
  }
  return true;
}

// ------------------------------------------------------------------ recipes
const q_ = { grav: 9, drag: 1.2, rot: 0, vr: 0, glow: 0, str: 0, fade: 4, floor: -1e9, bounce: 0.3, curl: 0 },
  d_ = { grav: 0.25, drag: 3.4, rot: 0, vr: 0, glow: 0, str: 0, fade: 1, floor: -1e9, bounce: 0, curl: 0.3 },
  s_ = { grav: 9, drag: 0.7, rot: 0, vr: 0, glow: 1, str: 0.022, fade: 4, floor: -1e9, bounce: 0.45, curl: 0 };
let fl = -1e9;
const cnt = x => {
  const k = clamp(G.q.particles / 480, 0.55, 1.5),
    y = x * k;
  return (y | 0) + (rnd() < y % 1 ? 1 : 0);
};
function cone(nrm, spread, sp) {
  tv.set(nrm.x + rs() * spread, nrm.y + rs() * spread, nrm.z + rs() * spread)
    .normalize()
    .multiplyScalar(sp);
  return tv;
}
function dust(p, nrm, num, col, size, speed, alpha, life = 0.9) {
  for (let i = cnt(num); i > 0; i--) {
    const v = cone(nrm, 0.45, speed * (0.3 + rnd()));
    d_.rot = rnd() * 6.28;
    d_.vr = rs() * 1.2;
    const k = 0.85 + rnd() * 0.2;
    add(
      p.x + nrm.x * 0.02,
      p.y + nrm.y * 0.02,
      p.z + nrm.z * 0.02,
      v.x,
      v.y,
      v.z,
      life * (0.5 + rnd() * 0.8),
      size * 0.22,
      size * (0.7 + rnd() * 0.7),
      S.puff0 + ((rnd() * 4) | 0),
      col[0] * k,
      col[1] * k,
      col[2] * k,
      alpha * (0.6 + rnd() * 0.5),
      d_,
    );
  }
}
function bits(p, nrm, num, spr, col, size, speed, grav = 9, life = 1.3, spread = 0.7) {
  for (let i = cnt(num); i > 0; i--) {
    const v = cone(nrm, spread, speed * (0.35 + rnd()));
    q_.rot = rnd() * 6.28;
    q_.vr = rs() * 16;
    q_.grav = grav;
    q_.drag = grav < 5 ? 2.6 : 0.8;
    q_.floor = fl + size * 0.5;
    const k = 0.7 + rnd() * 0.45;
    add(
      p.x,
      p.y,
      p.z,
      v.x,
      v.y + 0.5,
      v.z,
      life * (0.6 + rnd() * 0.8),
      size * (0.6 + rnd() * 0.8),
      size * 0.7,
      spr,
      col[0] * k,
      col[1] * k,
      col[2] * k,
      1,
      q_,
    );
  }
}
function sparks(p, nrm, num, speed, col = [5, 3.0, 1.2], life = 0.35, spread = 0.9) {
  for (let i = cnt(num); i > 0; i--) {
    const v = cone(nrm, spread, speed * (0.3 + rnd()));
    s_.floor = fl + 0.01;
    s_.str = 0.018 + rnd() * 0.016;
    add(p.x, p.y, p.z, v.x, v.y, v.z, life * (0.4 + rnd()), 0.007 + rnd() * 0.006, 0.003, S.spark, col[0], col[1], col[2], 1, s_);
  }
}
const g_ = { grav: 0, drag: 0, rot: 0, vr: 0, glow: 1, str: 0, fade: 1, floor: -1e9, bounce: 0, curl: 0 };
const glow = (p, spr, s0, s1, life, col, a = 1, rot = rnd() * 6.28) => {
  g_.rot = rot;
  add(p.x, p.y, p.z, 0, 0, 0, life, s0, s1, spr, col[0], col[1], col[2], a, g_);
};
// the kick of the strike: a tight, fast jet off the surface that is over in a blink, before the slow dust
function jetOff(p, m, col, s, a = 0.8) {
  d_.drag = 9;
  for (let i = cnt(2.2); i > 0; i--) {
    const v = cone(m, 0.16, 5.5 * (0.5 + rnd() * 0.7)),
      k = 0.95 + rnd() * 0.15;
    d_.rot = rnd() * 6.28;
    d_.vr = 0;
    add(
      p.x,
      p.y,
      p.z,
      v.x,
      v.y,
      v.z,
      0.16 + rnd() * 0.12,
      0.025 * s,
      (0.07 + rnd() * 0.06) * s,
      S.puff0 + ((rnd() * 4) | 0),
      col[0] * k,
      col[1] * k,
      col[2] * k,
      a,
      d_,
    );
  }
  d_.drag = 3.4;
}
const KINDS = {
  drywall(p, m, s) {
    jetOff(p, m, [0.97, 0.94, 0.88], s);
    dust(p, m, 3.4, [0.93, 0.9, 0.84], 0.26 * s, 2.2, 0.62);
    bits(p, m, 3, S.paper, [0.95, 0.92, 0.86], 0.014 * s, 2.4, 4, 1.4);
    bits(p, m, 3, S.chip2, [0.86, 0.84, 0.8], 0.011 * s, 3);
  },
  wood(p, m, s) {
    jetOff(p, m, [0.8, 0.6, 0.38], s * 0.9);
    dust(p, m, 2.2, [0.7, 0.53, 0.35], 0.19 * s, 1.5, 0.45, 0.7);
    bits(p, m, 7, S.splinter, [0.9, 0.66, 0.38], 0.036 * s, 3.8, 9, 1.5, 0.55);
    bits(p, m, 4, S.chip2, [0.72, 0.5, 0.28], 0.01 * s, 3);
  },
  brick(p, m, s) {
    jetOff(p, m, [0.86, 0.48, 0.32], s);
    dust(p, m, 3.6, [0.76, 0.42, 0.28], 0.28 * s, 1.9, 0.62, 1.0);
    bits(p, m, 7, S.chip, [0.72, 0.34, 0.2], 0.017 * s, 3.6);
    bits(p, m, 2, S.chip2, [0.8, 0.72, 0.62], 0.012 * s, 3);
    if (rnd() < 0.5) sparks(p, m, 1.5, 4, [4, 2.4, 1], 0.2);
  },
  concrete(p, m, s) {
    jetOff(p, m, [0.74, 0.71, 0.66], s);
    dust(p, m, 3, [0.66, 0.63, 0.58], 0.24 * s, 1.8, 0.55);
    bits(p, m, 6, S.chip, [0.62, 0.6, 0.56], 0.014 * s, 3.4);
    if (rnd() < 0.6) sparks(p, m, 2, 5, [4, 2.6, 1.2], 0.2);
  },
  tile(p, m, s) {
    jetOff(p, m, [0.95, 0.93, 0.88], s);
    dust(p, m, 3, [0.88, 0.85, 0.8], 0.22 * s, 1.8, 0.6);
    bits(p, m, 9, S.shard, [0.98, 0.96, 0.92], 0.023 * s, 3.8, 9, 1.8, 0.8);
    bits(p, m, 4, S.chip2, [0.8, 0.77, 0.72], 0.011 * s, 3);
  },
  metal(p, m, s) {
    glow(p, S.star, 0.13 * s, 0.05, 0.06, [6, 4.2, 2.4]);
    sparks(p, m, 11 * s, 7);
    sparks(p, m, 3 * s, 3, [4, 1.7, 0.5], 0.9, 0.7); // slow embers that bounce
    casts.copy(p).addScaledVector(m, 0.008);
    glow(casts, S.mote, 0.026 * s, 0.014, 0.55, [5, 1.7, 0.35]); // the hole stays hot for a moment
    d_.grav = -0.35;
    dust(p, m, 1.4, [0.46, 0.46, 0.48], 0.15, 0.7, 0.35, 1);
    d_.grav = 0.25;
    G.lights.flash(p, [2.4, 1.5, 0.7], 1.6, 0.05, 0.4);
  },
  spark(p, m, s) {
    glow(p, S.star, 0.2 * s, 0.08, 0.08, [7, 5.5, 3.6]);
    sparks(p, m, 16 * s, 7 * Math.min(1.6, s));
  },
  glass(p, m, s) {
    bits(p, m, 10 * s, S.shard, [0.75, 0.9, 0.92], 0.02, 2.6, 9, 1.5, 0.9);
    for (let i = cnt(4 * s); i > 0; i--) {
      const v = cone(m, 1, 2.4);
      s_.floor = fl;
      s_.str = 0;
      s_.glow = 1;
      add(p.x, p.y, p.z, v.x, v.y, v.z, 0.5 + rnd() * 0.4, 0.012, 0.004, S.star, 1.6, 1.7, 1.6, 0.9, s_);
    }
    dust(p, m, 1, [0.8, 0.86, 0.88], 0.14, 1.2, 0.3, 0.5);
  },
  fabric(p, m, s) {
    dust(p, m, 2.2, [0.8, 0.77, 0.72], 0.17 * s, 1.1, 0.45, 0.8);
    for (let i = cnt(5 * s); i > 0; i--) {
      const v = cone(m, 0.8, 1.6);
      q_.rot = rnd() * 6.28;
      q_.vr = rs() * 4;
      q_.grav = 0.55;
      q_.drag = 2.6;
      q_.floor = fl + 0.01;
      q_.curl = 1.6;
      add(p.x, p.y, p.z, v.x, v.y + 0.5, v.z, 2.2 + rnd() * 1.8, 0.022, 0.022, S.feather, 0.95, 0.93, 0.9, 1, q_);
    }
    q_.curl = 0;
  },
  dirt(p, m, s) {
    jetOff(p, m, [0.38, 0.28, 0.18], s * 1.5, 0.9);
    dust(p, m, 3, [0.4, 0.3, 0.2], 0.24 * s, 2, 0.6);
    bits(p, m, 8, S.chip2, [0.32, 0.24, 0.16], 0.016 * s, 3.6);
  },
  grass(p, m, s) {
    jetOff(p, m, [0.34, 0.26, 0.16], s * 1.4, 0.9);
    dust(p, m, 1.6, [0.4, 0.32, 0.2], 0.2 * s, 1.7, 0.5);
    bits(p, m, 3, S.chip2, [0.3, 0.23, 0.15], 0.015 * s, 3.4);
    bits(p, m, 4, S.leaf, [0.35, 0.46, 0.18], 0.02 * s, 2.8, 5);
  },
  plastic(p, m, s) {
    jetOff(p, m, [0.8, 0.8, 0.8], s * 0.7, 0.6);
    bits(p, m, 7, S.chip, [0.75, 0.75, 0.75], 0.018 * s, 3.4);
    dust(p, m, 1, [0.7, 0.7, 0.7], 0.14 * s, 1.2, 0.35, 0.6);
  },
  paper(p, m, s) {
    fx.flutter(p, m, 5 * s, 'page');
    dust(p, m, 1, [0.7, 0.66, 0.6], 0.14 * s, 1, 0.3, 0.6);
  },
  electronics(p, m, s) {
    sparks(p, m, 12 * s, 5, [3, 4.4, 6.5], 0.4);
    sparks(p, m, 5 * s, 5);
    glow(p, S.star, 0.3 * s, 0.1, 0.09, [4, 6, 9]);
    dust(p, m, 2, [0.16, 0.16, 0.18], 0.24 * s, 0.9, 0.6, 1.5);
    bits(p, m, 4, S.chip, [0.2, 0.24, 0.24], 0.016, 3);
    G.lights.flash(p, [3, 5, 8], 3, 0.09, 0.8);
  },
  flesh(p, m, s) {
    fx.blood(p, m, 20 * s, false);
  },
};
const casts = new V(),
  up = new V(0, 1, 0),
  dirTmp = new V();
export const fx = {
  sprites: S,
  add, // one particle, see the top of this file
  cone,
  cnt,
  sparksAt: sparks,
  glowAt: glow,
  beams,
  bodies,
  count: () => n,
  init(scene, dynSkins, slots) {
    tex = spriteAtlas({ low: 64, high: 128 }[G.q.tier] || 96);
    beams.init(scene);
    makeDecals(scene);
    makeParticles(scene);
    bodies.init(scene, dynSkins, slots);
    blood.init({
      S,
      add,
      cnt,
      cone,
      dust,
      bits,
      sparks,
      glow,
      decal,
      backed,
      setFloor: y => (fl = y),
      gen: i => dgen[i],
      // how much of a height-mapped mark shows, 0..1
      show(i, v) {
        const o = i * DS + 3;
        darr[o] = Math.floor(darr[o]) + clamp(v, 0.01, 0.98);
        touch(i);
      },
      fadeAll() {
        const g = RG[1];
        for (let i = g.b; i < g.b + g.n; i++) {
          darr[i * DS + 15] = 0;
          touch(i);
        }
      },
    });
    this.meshes = { particles: mesh, decals: dmesh, beams: beams.mesh, debris: bodies.mesh };
  },
  // another map: the same meshes, but its own boards, plates and flying pieces of wall
  rebind(dynSkins, slots) {
    bodies.rebind(dynSkins, slots);
    this.reset();
  },
  burst(kind, pos, normal, o) {
    fl = floorAt(pos.x + normal.x * 0.1, pos.z + normal.z * 0.1, pos.y + 0.05);
    (KINDS[kind] || KINDS.concrete)(pos, normal, o?.scale ?? 1);
  },
  puff(x, y, z, s = 1) {
    casts.set(x, y, z);
    for (let i = cnt(5 * s); i > 0; i--) {
      const a = rnd() * 6.283;
      d_.rot = rnd() * 6;
      d_.vr = rs();
      d_.curl = 0.2;
      add(
        x,
        y,
        z,
        Math.cos(a) * (0.6 + rnd()) * s,
        0.25 + rnd() * 0.3,
        Math.sin(a) * (0.6 + rnd()) * s,
        0.9 + rnd() * 0.9,
        0.06,
        (0.22 + rnd() * 0.2) * s,
        S.puff0 + ((rnd() * 4) | 0),
        0.8,
        0.75,
        0.68,
        0.42,
        d_,
      );
    }
  },
  dust(pos, dir, amount, col = [0.9, 0.86, 0.8], size = 0.5, speed = 3, life = 1.6) {
    dust(pos, dir, amount, col, size, speed, 0.62, life);
  },
  haze(pos, r, num, life = 6, col = [0.82, 0.77, 0.7], dir = null) {
    const ux = dir ? dir.x : 0,
      uz = dir ? dir.z : 0;
    for (let i = cnt(num); i > 0; i--) {
      d_.rot = rnd() * 6.28;
      d_.vr = rs() * 0.15;
      d_.grav = 0.02;
      d_.drag = 0.5;
      d_.curl = 0.12;
      d_.fade = 3;
      add(
        pos.x + rs() * r,
        pos.y + rs() * r * 0.6,
        pos.z + rs() * r,
        rs() * 0.3 + ux * (0.3 + rnd() * 1.1),
        rs() * 0.08,
        rs() * 0.3 + uz * (0.3 + rnd() * 1.1),
        life * (0.6 + rnd() * 0.7),
        0.3,
        0.7 + rnd() * 0.6,
        S.smoke0 + ((rnd() * 3) | 0),
        col[0],
        col[1],
        col[2],
        0.17,
        d_,
      );
    }
    d_.grav = 0.25;
    d_.drag = 3.4;
    d_.curl = 0.3;
    d_.fade = 1;
  },
  grit(x, y, z, num) {
    for (let i = cnt(num); i > 0; i--) {
      q_.rot = 0;
      q_.vr = rs() * 5;
      q_.grav = 7;
      q_.drag = 0.4;
      q_.floor = -1e9;
      q_.bounce = 0;
      const k = 0.7 + rnd() * 0.3;
      add(
        x + rs() * 0.12,
        y,
        z + rs() * 0.12,
        rs() * 0.15,
        -rnd() * 0.6,
        rs() * 0.15,
        0.6 + rnd() * 0.5,
        0.006 + rnd() * 0.007,
        0.005,
        S.dot,
        0.85 * k,
        0.8 * k,
        0.72 * k,
        1,
        q_,
      );
    }
    q_.bounce = 0.3;
    d_.rot = rnd() * 6;
    d_.vr = 0;
    add(x, y - 0.1, z, 0, -0.5, 0, 1.4, 0.05, 0.3, S.puff0 + ((rnd() * 4) | 0), 0.85, 0.8, 0.74, 0.3, d_);
  },
  // wallpaper scraps and insulation wool that sink slowly through the light
  flutter(pos, dir, num, kind) {
    fl = floorAt(pos.x + dir.x * 0.6, pos.z + dir.z * 0.6, pos.y + 0.3);
    const wool = kind === 'wool';
    for (let i = cnt(num); i > 0; i--) {
      const v = cone(dir, 0.9, 1.5 + rnd() * 3.5),
        c = wool ? [0.95, 0.62, 0.55] : kind === 'page' ? [0.95, 0.92, 0.84] : [0.86, 0.82, 0.74],
        z = wool ? 0.035 + rnd() * 0.04 : 0.018 + rnd() * 0.02;
      q_.rot = rnd() * 6.28;
      q_.vr = rs() * 5;
      q_.grav = wool ? 0.5 : 0.85;
      q_.drag = 2.4;
      q_.curl = 1.7;
      q_.floor = fl + 0.012;
      q_.bounce = 0;
      add(
        pos.x + rs() * 0.35,
        pos.y + rs() * 0.6,
        pos.z + rs() * 0.35,
        v.x,
        v.y + 0.8,
        v.z,
        4 + rnd() * 4,
        z,
        z,
        wool ? S.puff0 + ((rnd() * 4) | 0) : S.paper,
        c[0],
        c[1],
        c[2],
        wool ? 0.85 : 1,
        q_,
      );
    }
    q_.curl = 0;
    q_.bounce = 0.3;
  },
  jet(x, y, z, nx, ny, nz, kind, sec) {
    if (jets.length > 5) jets.shift();
    jets.push({ x, y, z, nx, ny, nz, kind, t: 0, sec, acc: 0, fl: floorAt(x + nx * 0.2, z + nz * 0.2, y + 0.05) });
  },
  // pressure wave: furniture and lamps rattle (vertex shader), dust jumps
  shock(pos, rad, pow) {
    U_SHOCK.value.set(pos.x, pos.y, pos.z, 0);
    U_SHOCKP.value.set(rad * 3 + 2.5, 0.035 * Math.min(1.6, pow));
    shockT = 0;
  },
  sparks(pos, dir, num, speed, hot) {
    fl = floorAt(pos.x, pos.z, pos.y + 0.05);
    sparks(pos, dir, num, speed, hot ? [6, 3.2, 1] : undefined, hot ? 0.8 : 0.35, 0.8);
  },
  flash(pos, size, life, col) {
    glow(pos, S.star, size, size * 0.5, life, col);
  },
  // one bullet, blade or fragment into a body. e is an opHit event, so a replay can send the same thing again
  hit(e) {
    blood.hit(e);
  },
  // what hangs on match events instead of calls, sent again by the replay. e.op is then one of its actors
  replayEvent(kind, e) {
    if (kind === 'path') smokePath(e);
    else if (kind === 'boom') smokeBlast(e);
    else blood.replay(kind, e);
  },
  blood(pos, dir, amount = 20, killed) {
    blood.spray(pos, dir, clamp(amount / 40, 0.5, 1.8) * (killed ? 1.5 : 1));
  },
  pool(x, y, z, r = 0.45) {
    blood.pool(x, y, z, r);
  },
  explosion(pos, radius = 2, dir = null) {
    const s = clamp(radius / 1.5, 0.6, 2.4);
    fl = floorAt(pos.x, pos.z, pos.y + 0.2);
    G.lights.flash(pos, [24, 14, 6.5], 7 + radius * 3, 0.15, 4);
    G.lights.flash(pos, [6, 2.5, 0.8], 5 + radius, 0.45, 2);
    glow(pos, S.star, 1.5 * s, 0.7 * s, 0.09, [12, 8, 4.5]);
    glow(pos, S.hot, 1.3 * s, 1.7 * s, 0.13, [4.5, 2.4, 0.9], 0.9);
    glow(pos, S.ring, 0.3 * s, 2.7 * s, 0.24, [2.2, 1.8, 1.4], 0.22);
    for (let i = cnt(9 * s); i > 0; i--) {
      const v = cone(up, 1.6, (1.5 + rnd() * 3) * s);
      g_.vr = rs() * 3;
      g_.rot = rnd() * 6;
      g_.drag = 5;
      g_.fade = 1;
      add(
        pos.x,
        pos.y,
        pos.z,
        v.x,
        v.y,
        v.z,
        0.22 + rnd() * 0.3,
        0.16 * s,
        (0.4 + rnd() * 0.3) * s,
        S.fire0 + ((rnd() * 3) | 0),
        5.5,
        2.3 + rnd(),
        0.6,
        1,
        g_,
      );
    }
    g_.drag = 0;
    g_.vr = 0;
    for (let i = cnt(9 * s); i > 0; i--) {
      const v = cone(up, 1.4, (0.8 + rnd() * 2.6) * s),
        k = 0.2 + rnd() * 0.22;
      d_.rot = rnd() * 6;
      d_.vr = rs() * 0.9;
      d_.grav = -0.55;
      d_.drag = 2.6;
      add(
        pos.x,
        pos.y,
        pos.z,
        v.x,
        v.y,
        v.z,
        1.0 + rnd() * 1.3,
        0.2 * s,
        (0.55 + rnd() * 0.5) * s,
        S.smoke0 + ((rnd() * 3) | 0),
        k,
        k * 0.95,
        k * 0.9,
        0.8,
        d_,
      );
    }
    d_.grav = 0.25;
    d_.drag = 3.4;
    sparks(pos, up, 20 * s, 9 * Math.sqrt(s), [7, 3.6, 1.2], 0.7, 1.6);
    bits(pos, up, 9 * s, S.chip, [0.2, 0.17, 0.15], 0.02, 7, 9, 1.6, 1.5);
  },
  smoke(pos, radius = 3, seconds = 11) {
    const num = G.q.tier === 'low' ? 26 : G.q.tier === 'med' ? 40 : 60,
      h = { pos: pos.clone(), radius, alive: true, t: 0, dur: seconds, left: num, acc: 0, num };
    smokes.push(h);
    this.burst('spark', pos, up, { scale: 0.5 });
    return h;
  },
  decal,
  killPart(k) {
    for (let i = used() - 1; i >= 0; i--)
      if (dpart[i] === k) {
        darr[i * DS + 15] = 0;
        dpart[i] = -1;
        dgen[i]++;
        touch(i);
      }
  },
  tracer(from, to, o) {
    const dx = to.x - from.x,
      dy = to.y - from.y,
      dz = to.z - from.z,
      L = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (L < 1.2) return;
    const sp = 210,
      life = Math.min(0.32, L / sp),
      len = Math.min(L * 0.6, 5.5),
      own = o?.own;
    t_.str = len / sp;
    const c = own ? [5, 3.4, 1.6] : [5.4, 2.6, 1.1],
      k = Math.min(0.5, (0.35 * len) / L);
    add(
      from.x + dx * k,
      from.y + dy * k,
      from.z + dz * k,
      (dx / L) * sp,
      (dy / L) * sp,
      (dz / L) * sp,
      life * (1 - k),
      0.0085 * (o?.caliber > 1.2 ? 1.4 : 1),
      0.006,
      S.streak,
      c[0],
      c[1],
      c[2],
      own ? 0.75 : 0.95,
      t_,
    );
    if (rnd() < 0.55) {
      t_.str = 1;
      const m = 0.5,
        vl = L * 0.8;
      add(from.x + dx * m, from.y + dy * m, from.z + dz * m, (dx / L) * 1e-3, (dy / L) * 1e-3, (dz / L) * 1e-3, 0.001, 0, 0, S.dot, 0, 0, 0, 0, t_);
      void vl;
    }
  },
  debris(pos, vel, o = {}) {
    const L = typeof o.layer === 'string' ? (this.layerOf?.(o.layer) ?? 0) : (o.layer ?? 0),
      m = o.count ?? 3,
      sf = o.surface,
      nm = typeof o.layer === 'string' ? o.layer : '',
      size = o.size ?? 0.06,
      life = o.life ?? 6;
    for (let i = 0; i < m; i++) {
      let flat = 0.55,
        long = 1,
        sz = size * (0.55 + rnd() * rnd() * 1.5),
        jit = 0.5,
        l = L;
      const br = sf === 'brick'; // bricks break into bricks, boards into splinters, plaster into flakes
      if (sf === 'wood') {
        long = 2 + rnd() * 3.5;
        flat = 0.45;
        sz *= 0.55;
      } else if (sf === 'drywall') {
        flat = 0.22 + rnd() * 0.2;
        sz *= 1.15;
      } else if (br && size > 0.05 && rnd() < 0.55) {
        l = this.layerOf('brick');
        long = 1.7;
        sz = 0.095;
        flat = 0.9;
        jit = 0.16;
      } else if (sf === 'glass') {
        flat = 0.1;
        jit = 0.9;
      } else if (nm === 'leaves') {
        flat = 0.12;
      }
      const b = bodies.small(
        pos.x + rs() * 0.05,
        pos.y + rs() * 0.05,
        pos.z + rs() * 0.05,
        (vel?.x || 0) * (0.5 + rnd()) + rs() * 1.2,
        (vel?.y || 0) * (0.5 + rnd()) + rnd() * 1.5,
        (vel?.z || 0) * (0.5 + rnd()) + rs() * 1.2,
        sz,
        l,
        1,
        life,
        sf,
        flat,
        long,
      );
      b.jit = jit;
    }
  },
  beam(pos, radius = 0.03, au, av) {
    return beams.addHole(pos, au || tu.set(1, 0, 0).clone(), av || tv.set(0, 1, 0).clone(), radius);
  },
  reset() {
    n = 0;
    lastN = 0;
    clearDecals();
    blood.reset();
    smokes.length = 0;
    jets.length = 0;
    veil = 0;
    bodies.reset();
    beams.drop(b => !b.stat);
    for (const b of beams.list) b.on = true;
  },
  update(dt) {
    for (let i = smokes.length - 1; i >= 0; i--) {
      const h = smokes[i];
      h.t += dt;
      if (h.t > h.dur) {
        h.alive = false;
        smokes.splice(i, 1);
        continue;
      }
      h.acc += (dt * h.num) / 1.1;
      while (h.left > 0 && h.acc > 1) {
        h.acc--;
        h.left--;
        const k = h.left / h.num,
          a = rnd() * 6.283,
          r = Math.sqrt(rnd()) * h.radius * 0.72,
          y = rnd() * h.radius * 0.72;
        tv.set(Math.cos(a) * r, y, Math.sin(a) * r);
        let l = tv.length();
        if (l > 0.05 && cast(h.pos.x, h.pos.y + 0.25, h.pos.z, tv.x / l, tv.y / l, tv.z / l, l + 0.3, F.NOPROPS)) l = Math.max(0.05, R.t - 0.35);
        tv.normalize().multiplyScalar(l);
        c_.rot = rnd() * 6;
        c_.vr = rs() * 0.16;
        const g = 0.8 + rnd() * 0.16,
          T = 0.9;
        void k;
        add(
          h.pos.x,
          h.pos.y + 0.25,
          h.pos.z,
          (tv.x / T) * 2.2,
          (tv.y / T) * 2.2,
          (tv.z / T) * 2.2,
          h.dur - h.t + rnd() * 1.5,
          0.12,
          h.radius * (0.34 + rnd() * 0.12),
          S.smoke0 + ((rnd() * 3) | 0),
          g,
          g * 0.99,
          g * 0.97,
          0.94,
          c_,
        );
      }
    }
    shockT += dt;
    U_SHOCK.value.w = shockT;
    if (smokes.length) swirl(dt);
    else veil = 0;
    for (let i = jets.length - 1; i >= 0; i--) {
      const j = jets[i];
      j.t += dt;
      if (j.t > j.sec) {
        jets.splice(i, 1);
        continue;
      }
      const k = 1 - j.t / j.sec;
      j.acc += dt * (j.kind === 'zap' ? 3 : j.kind === 'steam' ? 16 : 60) * (G.q.tier === 'low' ? 0.6 : 1);
      while (j.acc > 1) {
        j.acc--;
        if (j.kind === 'water') {
          const sp = 1.2 + 2.4 * k;
          q_.rot = rnd() * 6;
          q_.vr = 0;
          q_.grav = 9;
          q_.drag = 0.2;
          q_.floor = j.fl + 0.01;
          q_.str = 0.02;
          add(
            j.x,
            j.y,
            j.z,
            j.nx * sp + rs() * 0.16,
            j.ny * sp + 0.5 + rs() * 0.16,
            j.nz * sp + rs() * 0.16,
            0.75,
            0.016,
            0.009,
            S.dot,
            0.72,
            0.88,
            0.95,
            0.85,
            q_,
          );
          q_.str = 0;
        } else if (j.kind === 'steam') {
          d_.rot = rnd() * 6;
          d_.grav = -0.8;
          add(
            j.x,
            j.y,
            j.z,
            j.nx * 2.4 + rs() * 0.2,
            j.ny * 2 + 0.3,
            j.nz * 2.4 + rs() * 0.2,
            0.8,
            0.03,
            0.24,
            S.puff0 + ((rnd() * 4) | 0),
            0.95,
            0.95,
            0.95,
            0.4 * k,
            d_,
          );
          d_.grav = 0.25;
        } else if (rnd() < 0.6) {
          casts.set(j.x, j.y, j.z);
          fl = j.fl;
          tp.set(j.nx, j.ny + 0.4, j.nz);
          sparks(casts, tp.clone(), 5, 3.2, [3, 4.4, 6.5], 0.35);
          G.lights.flash(casts, [1.6, 2.6, 4.2], 2.2, 0.05, 0.5);
        }
      }
    }
    blood.update(dt);
    motes(dt);
    stepParticles(dt);
    beams.update();
    bodies.update(dt);
    writeParticles();
    if (dhi >= 0) {
      const c = used();
      dmesh.geometry.instanceCount = c;
      dmesh.visible = c > 0;
      if (dib.updateRanges.length > 24) {
        dib.clearUpdateRanges(); // steps without a drawn frame in between
        dlo = 0;
        dhi = DC - 1;
      }
      dib.addUpdateRange(dlo * DS, (dhi - dlo + 1) * DS);
      dib.needsUpdate = true;
      dlo = 1e9;
      dhi = -1;
    }
  },
};
export const U_SHOCK = { value: new THREE.Vector4(0, -99, 0, 9) },
  U_SHOCKP = { value: new THREE.Vector2(1, 0) };
let shockT = 9;
const jets = [];
const smokes = [],
  t_ = { grav: 0, drag: 0, rot: 0, vr: 0, glow: 1, str: 0.02, fade: 0, floor: -1e9, bounce: 0, curl: 0 },
  c_ = { grav: 0, drag: 2.2, rot: 0, vr: 0, glow: 2, str: 0, fade: 3, floor: -1e9, bounce: 0, curl: 0.12 };
c_.glow = 0;
c_.tag = 1;
let veil = 0;
const near = new V(); // bodies, bullets and blasts push the smoke around; inside the cloud one veil replaces the closest (screen-filling) puffs
function push(x, y, z, r, vx, vy, vz, out) {
  for (let i = 0; i < n; i++) {
    const k = i * ST;
    if (P[k + 25] !== 1) continue;
    const dx = P[k] - x,
      dy = P[k + 1] - y,
      dz = P[k + 2] - z,
      d2 = dx * dx + dy * dy * 0.4 + dz * dz;
    if (d2 > r * r) continue;
    const d = Math.sqrt(d2) + 0.05,
      w = 1 - d / (r + 0.06);
    P[k + 3] += (vx + (dx / d) * out) * w;
    P[k + 4] += (vy + (dy / d) * out * 0.4) * w;
    P[k + 5] += (vz + (dz / d) * out) * w;
    P[k + 11] += (dx * vz - dz * vx) * w * 0.4;
  }
}
function swirl(dt) {
  const c = G.camera.position;
  let v = 0;
  for (const h of smokes) {
    near.copy(h.pos);
    near.y += 0.9;
    const d = near.distanceTo(c),
      R0 = h.radius * 0.78,
      a = Math.min(1, h.t / 1.2) * Math.min(1, (h.dur - h.t) / 1.5);
    v = Math.max(v, clamp((R0 - d) / 0.9 + 0.35, 0, 1) * a);
    for (const o of fx.rec.people || G.ops?.list || [])
      if (o.alive && o.vel && o.pos.distanceToSquared(h.pos) < h.radius * h.radius)
        push(o.pos.x, o.pos.y + 1, o.pos.z, 1.1, o.vel.x * dt * 2.5, 0, o.vel.z * dt * 2.5, 1.6 * dt * Math.min(1, o.vel.length()));
  }
  veil = v;
}
function smokePath(e) {
  if (!smokes.length || !e.from || !e.to) return;
  for (const h of smokes) {
    near.copy(h.pos);
    near.y += 0.9;
    tp.copy(e.to).sub(e.from);
    const L = tp.length();
    if (L < 0.1) continue;
    tp.divideScalar(L);
    const t = clamp((near.x - e.from.x) * tp.x + (near.y - e.from.y) * tp.y + (near.z - e.from.z) * tp.z, 0, L);
    near.set(e.from.x + tp.x * t, e.from.y + tp.y * t, e.from.z + tp.z * t);
    if (near.distanceTo(h.pos) > h.radius + 0.6) continue;
    for (let q = -1; q <= 1; q++) push(near.x + tp.x * q, near.y + tp.y * q, near.z + tp.z * q, 0.75, tp.x * 0.9, tp.y * 0.9, tp.z * 0.9, 0.7);
  }
}
function smokeBlast(e) {
  if (smokes.length) push(e.pos.x, e.pos.y, e.pos.z, 3.2, 0, 0.5, 0, 6);
}
G.on('bulletPath', smokePath);
G.on('explosion', smokeBlast);
// dust motes that only exist inside sun shafts near the camera
let mt = 0;
const m_ = { grav: 0.02, drag: 0.4, rot: 0, vr: 0, glow: 1, str: 0, fade: 2, floor: -1e9, bounce: 0, curl: 0.25 };
function motes(dt) {
  mt += dt * (G.q.tier === 'low' ? 12 : 26);
  if (mt < 1) return;
  const c = G.camera.position,
    s = U.uSunDir.value,
    L = beams.list;
  let tries = 6;
  while (mt >= 1 && tries-- > 0) {
    mt--;
    if (!L.length) return;
    const b = L[(rnd() * L.length) | 0];
    if (!b.on || b.len < 0.5) continue;
    const t = rnd() * b.len,
      u = rs() * 0.9,
      v = rs() * 0.9,
      x = b.x + b.hu.x * u + b.hv.x * v - s.x * t,
      y = b.y + b.hu.y * u + b.hv.y * v - s.y * t,
      z = b.z + b.hu.z * u + b.hv.z * v - s.z * t,
      d = (x - c.x) ** 2 + (y - c.y) ** 2 + (z - c.z) ** 2;
    if (d > 49 || d < 0.2) continue;
    add(x, y, z, rs() * 0.06, rs() * 0.04, rs() * 0.06, 1.8 + rnd() * 2.4, 0.004 + rnd() * 0.005, 0.005, S.mote, 2.2, 1.55, 0.95, 0.75, m_);
  }
  if (mt > 4) mt = 0;
}
// the replay (src/replay) swaps particles out while it plays and puts them back afterwards. Marks come from its own recording then
fx.rec = {
  P,
  jets,
  smokes,
  dpart,
  people: null, // who walks through the smoke during playback
  get decalBuf() {
    return dib;
  },
  get frozen() {
    return frozen;
  },
  freeze(on) {
    frozen = on;
    dlo = on ? 1e9 : 0; // everything is sent again on the way back
    dhi = on ? -1 : DC - 1;
  },
  count(c) {
    if (c === undefined) return used();
    dmesh.geometry.instanceCount = c;
    dmesh.visible = c > 0;
  },
  // draw what is there now without moving anything on
  paint() {
    writeParticles();
    this.count(used());
  },
  // the blood setting also counts for marks that were recorded with it on
  noBlood() {
    for (let i = RG[1].b; i < DC; i++) darr[i * DS + 15] = 0;
  },
  state: () => JSON.stringify([RG, [...dgen], [...dpart]]),
  get() {
    return { n, veil, shockT };
  },
  set(s) {
    if (s.n !== undefined) n = s.n;
    if (s.veil !== undefined) veil = s.veil;
    if (s.shockT !== undefined) shockT = s.shockT;
    lastN = 0;
  },
};
