import * as THREE from 'three';
import { G, damp } from '../core/ctx.js';
import { U, litMaterial } from '../core/materials.js';
import { M } from './settings.js';
// ---- menu screens that replace the 3D view: swap G.render while they are open
let orig = null;
export function setStage(fn) {
  if (fn) {
    orig ||= G.render;
    G.render = fn;
  } else if (orig) {
    G.render = orig;
    orig = null;
  }
}
// ---- operator stand: one rigged operator in front of a bare stud wall, lit by its own light set
let scene,
  cam,
  turn,
  fig = null,
  key = '',
  last = 0,
  yaw = 0,
  ty = 0;
const V3 = THREE.Vector3,
  saved = {},
  sd = [0, 1, 2, 3].map(() => [new THREE.Vector4(), new V3()]);
const KEEP = ['uSunDir', 'uSunCol', 'uLightTex', 'uLightMin', 'uLightInv', 'uShadowOn', 'uFogDen', 'uExposure', 'uFlash', 'uTint'],
  my = {
    uSunDir: new V3(-0.5, 0.62, 0.6).normalize(),
    uSunCol: new THREE.Color(1.7, 1.35, 1.0),
    uLightMin: new V3(-5, -1, -5),
    uLightInv: new V3(0.1, 0.25, 0.1),
    uShadowOn: 0,
    uFogDen: 0,
    uExposure: 1.05,
    uFlash: 0,
    uTint: new V3(1, 1, 1),
  };
const dyn = {
  attack: [
    [1.5, 1.9, -0.9, 3.4],
    [0.7, 1.6, 2.6],
    [-1.6, 0.7, 0.6, 3],
    [0.9, 0.45, 0.2],
  ],
  defend: [
    [1.5, 1.9, -0.9, 3.4],
    [2.8, 1.3, 0.5],
    [-1.6, 0.7, 0.6, 3],
    [0.3, 0.4, 0.6],
  ],
};
const WALL =
  '{ vec2 q=floor(vW.xy*48.); float n=fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453); float st=step(abs(mod(vW.x+.3,.6)-.3),.05); float rail=step(abs(vW.y-1.15),.05)+step(abs(vW.y-.04),.05); vec3 ply=mix(vec3(.075,.052,.034),vec3(.095,.066,.044),n); vec3 tim=mix(vec3(.15,.10,.055),vec3(.19,.13,.072),n); alb.rgb=mix(ply,tim,clamp(st+rail,0.,1.))*(1.-.25*step(abs(abs(mod(vW.x+.3,.6)-.3)-.055),.008)); gloss=.05; }';
const FLOOR =
  '{ vec2 q=floor(vW.xz*48.); float n=fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453); float r=length(vW.xz-vec2(0.,.05)); alb.rgb=mix(vec3(.10,.08,.06),vec3(.13,.10,.075),n)*(1.-.55*smoothstep(.42,.1,r)); gloss=.08; }';
function init() {
  scene = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(26, 1, 0.05, 20);
  turn = new THREE.Group();
  scene.add(turn);
  const w = new THREE.Mesh(new THREE.PlaneGeometry(9, 5), litMaterial({ fragAlbedo: WALL }));
  w.position.set(0, 1.5, -1.15);
  scene.add(w);
  const f = new THREE.Mesh(new THREE.PlaneGeometry(9, 4).rotateX(-Math.PI / 2), litMaterial({ fragAlbedo: FLOOR }));
  scene.add(f);
  const t = new THREE.Data3DTexture(
    new Uint8Array([
      64, 58, 54, 255, 70, 64, 60, 255, 104, 98, 96, 255, 112, 106, 102, 255, 84, 78, 74, 255, 92, 86, 80, 255, 130, 122, 114, 255, 138, 128, 118,
      255,
    ]),
    2,
    2,
    2,
  );
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  my.uLightTex = t;
}
function light(on, team) {
  for (const k of KEEP) {
    if (on) {
      saved[k] = U[k].value;
      U[k].value = my[k];
    } else U[k].value = saved[k];
  }
  const d = dyn[team];
  for (let i = 0; i < 4; i++) {
    const p = U.uDynPos.value[i],
      c = U.uDynCol.value[i];
    if (on) {
      sd[i][0].copy(p);
      sd[i][1].copy(c);
      if (i < 2) {
        p.set(...d[i * 2]);
        c.set(...d[i * 2 + 1]);
      } else c.set(0, 0, 0);
    } else {
      p.copy(sd[i][0]);
      c.copy(sd[i][1]);
    }
  }
}
export const stand = {
  async set(team, look, spec) {
    if (!scene) init();
    const k = team + look + spec?.family;
    if (k === key) return;
    key = k;
    let gun = null;
    try {
      await G.arsenal.load?.(spec.family);
      gun = await G.arsenal.buildGun(spec, { lod: 0 });
    } catch {}
    if (k !== key) return;
    if (fig) {
      turn.remove(fig);
      fig.userData.gun?.userData.dispose?.();
    }
    try {
      fig = G.ops.buildPreview(team, look, { aim: 0 });
      if (gun) fig.userData.setGun(gun);
      fig.userData.gun = gun;
      fig.userData.team = team;
      turn.add(fig);
    } catch (e) {
      console.error(e);
      fig = null;
    }
  },
  rotate(d) {
    ty += d;
  },
  reset() {
    ty = yaw = 0;
  },
  render(cx = 0.5, cy = 0.5, k = 1) {
    if (!scene) init();
    const now = performance.now() / 1000,
      dt = last ? Math.min(0.05, now - last) : 0.016;
    last = now;
    yaw = damp(yaw, ty, 9, dt);
    turn.rotation.y = Math.PI + 0.38 + yaw + Math.sin(now * 0.35) * 0.06;
    if (fig)
      try {
        fig.userData.update(dt);
      } catch {}
    cam.aspect = G.w / G.h;
    const h = 2.15 / k,
      dist = h / 2 / Math.tan((cam.fov * Math.PI) / 360);
    cam.position.set(0, 0.98, dist);
    cam.lookAt(0, 0.92, 0);
    cam.setViewOffset(G.w, G.h, (0.5 - cx) * G.w, (0.5 - cy) * G.h, G.w, G.h);
    cam.updateMatrixWorld();
    const r = G.renderer;
    r.clear(true, true, false);
    light(true, fig?.userData.team || 'attack');
    try {
      r.render(scene, cam);
    } finally {
      light(false, fig?.userData.team || 'attack');
    }
  },
  free() {
    key = '';
    if (fig) {
      turn.remove(fig);
      fig.userData.gun?.userData.dispose?.();
      fig = null;
    }
  },
};
void M;
