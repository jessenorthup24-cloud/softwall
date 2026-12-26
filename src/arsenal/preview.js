// Gunsmith stage: one gun on an original workshop wall, lit by swapping the shared light uniforms while it renders.
import * as THREE from 'three';
import { G, clamp, damp, spring } from '../core/ctx.js';
import { U, litMaterial } from '../core/materials.js';
import { buildGun } from './build.js';
import { mine } from './pbr.js';
import { place, key } from './rules.js';
import { slotOf } from './data.js';
const V3 = THREE.Vector3,
  D = Math.PI / 180,
  a = new V3(),
  b = new V3();
let scene,
  cam,
  turn,
  holder,
  gun = null,
  tok = 0,
  wall,
  grid,
  viewW = 0,
  viewH = 0,
  curKey = '',
  shown = false,
  last = 0;
const s = { yaw: -0.32, pitch: 0.1, ty: -0.32, tp: 0.1, zoom: 1, tz: 1, k: 0 },
  tgt = new V3(),
  tgtW = new V3(),
  pop = { x: 0, v: 0 };
let slot = null,
  anchors = {},
  len = 0.8,
  hgt = 0.3,
  dist = 1.2,
  idle = 0;
const WALL = `{ vec2 q = vW.xy*64.; vec2 c = floor(q); float n = fract(sin(dot(c,vec2(12.9898,78.233)))*43758.5453); vec2 pl = vec2(vW.x/1.6, vW.y); float row = floor(vW.y/.42); vec2 g = mod(q+vec2(0.,0.), vec2(16.)); float hole = step(abs(g.x-8.),1.)*step(abs(g.y-8.),1.);
  vec3 base = mix(vec3(.115,.088,.066), vec3(.150,.112,.080), n*.55); base *= 1.-.72*hole; float lip = step(abs(g.x-8.),1.)*step(abs(g.y-10.),.6); base += lip*.04;
  float fr = step(abs(mod(vW.x+1.6,1.6)-.8),.018)+step(abs(vW.y-.95),.02); base = mix(base, vec3(.05,.052,.058)*(1.+.4*n), clamp(fr,0.,1.)); float pool = exp(-dot((vW.xy-vec2(-.15,.10))*vec2(.9,1.35),(vW.xy-vec2(-.15,.10))*vec2(.9,1.35))*1.5); alb.rgb = base*(.05+.30*pool); gloss = 0.; }`;
const BENCH = `{ vec2 q = floor(vW.xz*vec2(90.,64.)); float n = fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453); float gr = fract(sin(dot(vec2(floor(q.y/1.),floor(q.x/14.)),vec2(41.3,17.9)))*917.3); vec3 w = mix(vec3(.17,.085,.040),vec3(.25,.135,.066),gr*.7+n*.3); w *= 1.-.55*step(abs(mod(vW.z+.09,.18)-.09),.0035)*1.; alb.rgb = w*.28; gloss = .12; }`;
function init() {
  scene = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(30, 1, 0.02, 12);
  turn = new THREE.Group();
  holder = new THREE.Group();
  turn.add(holder);
  scene.add(turn);
  wall = new THREE.Mesh(new THREE.PlaneGeometry(9, 5), litMaterial({ fragAlbedo: WALL }));
  wall.position.set(0, 0.3, -0.75);
  scene.add(wall);
  const bench = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.6).rotateX(-Math.PI / 2), litMaterial({ fragAlbedo: BENCH }));
  bench.position.set(0, -0.46, -0.1);
  scene.add(bench);
  const n = 8,
    t = new THREE.Data3DTexture(new Uint8Array(n * n * n * 4), n, n, n);
  for (let z = 0; z < n; z++)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const i = (x + y * n + z * n * n) * 4,
          u = x / (n - 1),
          v = y / (n - 1),
          w = z / (n - 1),
          warm = Math.exp(-((u - 0.42) ** 2 * 7 + (v - 0.72) ** 2 * 5)),
          k = 48 + 62 * warm + 40 * w;
        t.image.data.set([k * (1 + 0.1 * warm), k * 0.98, k * (1.1 - 0.2 * warm), 255], i);
      }
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  grid = t;
}
const KEEP = [
  'uShadowMap',
  'uSunDir',
  'uSunCol',
  'uLightTex',
  'uLightMin',
  'uLightInv',
  'uShadowOn',
  'uFogDen',
  'uExposure',
  'uFlash',
  'uTint',
  'uLightBias',
];
const saved = {};
const my = {
  uShadowMap: null,
  uSunDir: new V3(-0.42, 0.72, 0.56).normalize(),
  uSunCol: new THREE.Color(1.55, 1.36, 1.12),
  uLightMin: new V3(-1.6, -0.8, -0.9),
  uLightInv: new V3(1 / 3.2, 1 / 1.8, 1 / 1.9),
  uShadowOn: 0,
  uFogDen: 0,
  uExposure: 1.0,
  uFlash: 0,
  uTint: new V3(1, 1, 1),
  uLightBias: 0.05,
};
const dyn = [
  [[0.95, 0.3, -0.55], 1.9, [0.55, 1.15, 1.75]],
  [[-1.0, 0.15, -0.5], 1.9, [2.0, 0.85, 0.28]],
  [[0.1, 0.95, -0.6], 1.5, [1.5, 1.25, 0.9]],
  [[0.3, -0.4, 0.75], 1.3, [0.22, 0.24, 0.3]],
];
const sd = [0, 1, 2, 3].map(() => [new THREE.Vector4(), new V3()]);
function light(on) {
  for (const k of KEEP) {
    if (on) {
      saved[k] = U[k].value;
      U[k].value = k === 'uLightTex' ? grid : my[k];
    } else U[k].value = saved[k];
  }
  for (let i = 0; i < 4; i++) {
    const p = U.uDynPos.value[i],
      c = U.uDynCol.value[i];
    if (on) {
      sd[i][0].copy(p);
      sd[i][1].copy(c);
      p.set(...dyn[i][0], dyn[i][1]);
      c.set(...dyn[i][2]);
    } else {
      p.copy(sd[i][0]);
      c.copy(sd[i][1]);
    }
  }
}
function mapAnchors(spec, root) {
  // where each slot sits on the gun: the fitted part, or the free socket it would use
  const O = root.userData.grip,
    P = place(spec);
  anchors = {};
  for (const p of P.list) {
    a.set((p.r.b[0] + p.r.b[3]) / 2, (p.r.b[1] + p.r.b[4]) / 2, (p.r.b[2] + p.r.b[5]) / 2)
      .applyMatrix4(p.M)
      .sub(O);
    if (p.slot === 'mag') {
      a.set((p.r.b[0] + p.r.b[3]) / 2, p.r.b[1] * 0.6 + p.r.b[4] * 0.4, (p.r.b[2] + p.r.b[5]) / 2)
        .applyMatrix4(p.M)
        .sub(O);
    }
    anchors[p.slot] ||= a.clone();
  }
  for (const v of P.av) {
    const k = slotOf('', v.n, spec.family);
    if (k && !anchors[k]) anchors[k] = new V3().setFromMatrixPosition(v.M).sub(O);
  }
  const bb = root.userData.mesh.geometry.boundingBox;
  root.position.set(-(bb.min.x + bb.max.x) / 2, -(bb.min.y + bb.max.y) / 2, -(bb.min.z + bb.max.z) / 2);
  len = bb.max.z - bb.min.z;
  hgt = bb.max.y - bb.min.y;
}
export const preview = {
  get spec() {
    return gun?.userData.spec;
  },
  get ready() {
    return !!gun;
  },
  mount() {
    if (!scene) init();
    this.show(true);
    return this;
  },
  show(v) {
    if (v && !scene) init();
    shown = !!v;
    if (v) {
      last = 0;
      idle = 0;
    } else {
      this.dispose();
    }
  },
  setView(w, h) {
    viewW = w;
    viewH = h;
  },
  async setSpec(spec) {
    if (!scene) init();
    const t = ++tok,
      k = key(spec);
    if (k === curKey && gun) return;
    const g = await buildGun(spec, { lod: 0, fine: mine() });
    if (t !== tok) {
      g.userData.dispose();
      return;
    }
    const fam = gun && gun.userData.family !== spec.family;
    gun?.userData.dispose();
    gun = g;
    curKey = k;
    g.userData.mat.uniforms.uGlow.value.set(g.userData.stats.light ? 0.8 : 0, g.userData.stats.laser ? 0.8 : 0);
    g.userData.mat.uniforms.uVm.value = 0.25;
    mapAnchors(spec, g);
    holder.add(g);
    pop.v += fam || (!fam && pop.x === 0) ? 0.9 : 0.6;
    if (fam) {
      slot = null;
    }
  },
  rotate(dx, dy) {
    s.ty += dx;
    s.tp = clamp(s.tp + dy, -0.75, 0.95);
    idle = 0;
  },
  zoom(k) {
    s.tz = clamp(s.tz * k, 0.7, 3);
    idle = 0;
  },
  focusSlot(k) {
    slot = k;
    idle = 0;
    s.tz = 1;
    if (!k) {
      s.ty = -0.32;
      s.tp = 0.1;
      return;
    }
    const yw =
        {
          mag: -0.25,
          stock: 0.55,
          muzzle: -0.75,
          barrel: -0.6,
          optic: 0.45,
          magnifier: 0.55,
          irons: 0.6,
          front: -0.4,
          rail_side: -0.55,
          grip: 0.2,
          underbarrel: -0.5,
          trigger: 0.1,
          bolt: 0.35,
          optic_top: 0.5,
          light: -0.8,
          rail: -0.6,
          buttpad: 0.8,
          choke: -0.8,
        }[k] ?? -0.3,
      pt =
        { optic: 0.24, irons: 0.3, mount: 0.3, optic_top: 0.3, magnifier: 0.22, underbarrel: -0.18, mag: -0.06, front: 0.2, handle: 0.3 }[k] ?? 0.1;
    const r = Math.round((s.ty - yw) / (Math.PI * 2)) * Math.PI * 2;
    s.ty = yw + r;
    s.tp = pt;
  },
  socketScreenPos(k) {
    const p = anchors[k];
    if (!p || !gun) return null;
    a.copy(p).applyMatrix4(gun.matrixWorld);
    a.project(cam);
    return { x: (a.x * 0.5 + 0.5) * G.w, y: (-a.y * 0.5 + 0.5) * G.h, z: a.z };
  },
  render() {
    if (!scene) return;
    const now = performance.now() / 1000,
      dt = last ? Math.min(0.05, now - last) : 0.016;
    last = now;
    idle += dt;
    const asp = G.w / G.h;
    s.yaw = damp(s.yaw, s.ty, 9, dt);
    s.pitch = damp(s.pitch, s.tp, 9, dt);
    s.zoom = damp(s.zoom, s.tz, 9, dt);
    spring(pop, 0, 170, 13, dt);
    s.k = damp(s.k, slot ? 1 : 0, 7, dt);
    turn.rotation.set(0, 0, 0);
    const sway = Math.sin(now * 0.5) * 0.05 * clamp(idle - 1, 0, 1) * (slot ? 0.5 : 1);
    holder.rotation.set(0, (Math.PI / 2) * -1 + s.yaw + sway, 0);
    turn.rotation.x = s.pitch;
    holder.position.y = pop.x * 0.05;
    holder.scale.setScalar(1 + pop.x * 0.035);
    turn.updateMatrixWorld(true);
    const vw = Math.min(1, (viewW || G.w * 0.62) / G.w),
      vh = Math.min(1, (viewH || G.h * 0.5) / G.h),
      th = Math.tan((cam.fov * D) / 2),
      full = Math.max((len * 0.5) / (th * asp * vw * 0.92), (hgt * 0.5) / (th * vh * 0.8)) + len * 0.06;
    const near = Math.max(0.42, full * 0.52);
    dist = damp(dist, (slot ? near : full) / s.zoom, 7, dt);
    if (slot && anchors[slot] && gun) tgtW.copy(anchors[slot]).applyMatrix4(gun.matrixWorld).multiplyScalar(0.82);
    else tgtW.set(0, 0, 0);
    tgt.lerp(tgtW, 1 - Math.exp(-7 * dt));
    cam.aspect = asp;
    cam.position.set(tgt.x, tgt.y + 0.012, dist);
    cam.lookAt(tgt.x, tgt.y, 0);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    const r = G.renderer;
    r.clear(true, true, false);
    light(true);
    try {
      r.render(scene, cam);
    } finally {
      light(false);
    }
  },
  dispose() {
    tok++;
    gun?.userData.dispose();
    gun = null;
    curKey = '';
    anchors = {};
  },
};
void b;
