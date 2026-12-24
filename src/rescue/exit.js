// The way out: a ring on the ground and a burning flare in the middle of it, there from the start, bright once there is somebody to bring to it.
import * as THREE from 'three';
import { G, damp } from '../core/ctx.js';
import { glowMaterial } from '../core/materials.js';
export const RADIUS = 2.7;
let mesh = null,
  mat = null,
  lit = 0,
  flick = 0;
const at = new THREE.Vector3();
function build() {
  const p = [],
    uv = [],
    ix = [],
    N = 56;
  for (let i = 0; i <= N; i++) {
    const an = (i / N) * Math.PI * 2;
    for (const k of [0, 1]) {
      const r = RADIUS - 0.34 + k * 0.34;
      p.push(Math.sin(an) * r, 0.03, Math.cos(an) * r);
      uv.push((i / N) * 28, k);
    }
    if (i < N) {
      const q = i * 2;
      ix.push(q, q + 1, q + 3, q, q + 3, q + 2);
    }
  }
  // the flare: a stick on the ground and a flame that always looks about right
  const quad = (A, B, C, D, u) => {
    const i = p.length / 3;
    p.push(...A, ...B, ...C, ...D);
    uv.push(u, 0, u + 1, 0, u + 1, 1, u, 1);
    ix.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  for (const k of [0, 1, 2]) {
    const an = (k / 3) * Math.PI,
      x = Math.cos(an) * 0.16,
      z = Math.sin(an) * 0.16;
    quad([-x, 0.04, -z], [x, 0.04, z], [x, 0.62, z], [-x, 0.62, -z], 100);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  mat = glowMaterial({
    side: THREE.DoubleSide,
    uniforms: { uLit: { value: 0 }, uT: { value: 0 }, uGo: { value: 0 } },
    fragHead: 'uniform float uLit; uniform float uT; uniform float uGo;',
    fragAlbedo: `if(vUv.x>99.) { vec2 q=vec2((vUv.x-100.)*2.-1.,vUv.y); q=floor(q*vec2(6.,14.))/vec2(6.,14.);
        float w=(1.-q.y)*(.55+.25*sin(uT*17.+q.y*9.))+.1; float k=step(abs(q.x),w)*step(.02,1.-q.y);
        if(k<.5) discard; alb.rgb=mix(vec3(.25,2.6,.7),vec3(1.8,3.2,1.6),step(abs(q.x),w*.45)); alb.a=.4+.6*uLit; }
      else { float s=step(.38,fract(vUv.x-uT*uLit*.7)); if(s<.5) discard; alb.rgb=mix(vec3(.12,.6,.24),vec3(.25,2.1,.65),uLit*(.65+.35*sin(uT*3.))); alb.a=.5+.45*uLit; }
      alb.rgb=mix(vec3(max(alb.g,.1),alb.g*.42,alb.r*.3),alb.rgb,uGo);`,
  });
  mesh = new THREE.Mesh(g, mat);
  mesh.name = 'wayout';
  mesh.renderOrder = 2;
  mesh.visible = false;
  G.scene?.add(mesh);
}
export function place(pos) {
  if (!mesh) build();
  mesh.position.copy(pos);
  mesh.updateMatrixWorld();
  mesh.visible = true;
  at.copy(pos).y += 0.5;
  lit = 0;
  G.replay?.track?.(mesh);
}
export function update(dt, S) {
  if (!mesh?.visible) return;
  lit = damp(lit, S.stage === 'in' ? 0.25 : 1, 2, dt);
  mat.uniforms.uLit.value = lit;
  mat.uniforms.uT.value = G.time % 600;
  const go = S.here ? 1 : 0;
  mat.uniforms.uGo.value = go;
  if ((flick -= dt) < 0) {
    flick = 0.16;
    const k = lit * (0.7 + Math.random() * 0.4);
    G.lights?.flash(at, go ? [0.3 * k, 1.8 * k, 0.6 * k] : [1.8 * k, 0.8 * k, 0.1 * k], 4, 0.2);
  }
}
/** a replay shows it as it was at that moment */
export function show(t, freed, open) {
  if (!mat) return;
  mat.uniforms.uT.value = t % 600;
  mat.uniforms.uLit.value = t < freed ? 0.25 : 1;
  mat.uniforms.uGo.value = t < open ? 0 : 1;
}
export function hide() {
  if (!mesh) return;
  if (mesh.visible) G.replay?.untrack?.(mesh);
  mesh.visible = false;
}
