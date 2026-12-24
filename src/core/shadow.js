import * as THREE from 'three';
import { G } from './ctx.js';
import { U } from './materials.js';
export const LAYER_CAST = 2; // mesh.layers.enable(LAYER_CAST) to cast sun shadow
export const LAYER_CAST_DYN = 3; // characters: only cast on the high tier (map re-rendered every other frame)
const cam = new THREE.OrthographicCamera(-15, 15, 13, -13, 1, 70);
export const plain = new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  vertexShader: `#include <common>
#include <skinning_pars_vertex>
void main(){ vec3 transformed=position; vec3 objectNormal=normal;
#include <skinbase_vertex>
#include <skinning_vertex>
mat4 M=modelMatrix;
#ifdef USE_INSTANCING
M=M*instanceMatrix;
#endif
gl_Position=projectionMatrix*viewMatrix*M*vec4(transformed,1.); }`,
  fragmentShader: `void main(){ gl_FragColor=vec4(1.); }`,
});
let rt = null,
  swapped = [];
export const shadow = {
  dirty: true,
  center: new THREE.Vector3(0, 1.5, 0),
  camera: cam,
  last: -9,
  // what the map covers: as tight as the building allows
  frame({ center, w, h }) {
    this.center.set(...center);
    cam.left = -w;
    cam.right = w;
    cam.top = h;
    cam.bottom = -h;
    this.dirty = true;
  },
  setup() {
    rt?.dispose();
    rt?.depthTexture?.dispose();
    rt = null;
    const s = G.q.shadow;
    if (!s) {
      U.uShadowOn.value = 0;
      return;
    }
    rt = new THREE.WebGLRenderTarget(s, s, { depthBuffer: true, generateMipmaps: false });
    const d = new THREE.DepthTexture(s, s, THREE.UnsignedIntType);
    d.compareFunction = THREE.LessEqualCompare;
    d.minFilter = d.magFilter = THREE.LinearFilter;
    rt.depthTexture = d;
    U.uShadowMap.value = d;
    U.uShadowTexel.value = 1 / s;
    this.dirty = true;
    this.last = -9;
  },
  // materials that discard (holes in walls) set mesh.userData.shadowMat to a depth-only ShaderMaterial with the same discard
  update() {
    if (!rt) return;
    const dyn = G.q.shadowDynamic && G.frame % 2 === 0;
    if (!(this.dirty && G.time - this.last > (G.q.tier === 'low' ? 0.12 : 0.05)) && !dyn) return;
    this.dirty = false;
    this.last = G.time;
    cam.position.copy(this.center).addScaledVector(U.uSunDir.value, 35);
    cam.lookAt(this.center);
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
    cam.layers.set(LAYER_CAST);
    if (G.q.shadowDynamic) cam.layers.enable(LAYER_CAST_DYN);
    U.uShadowMat.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    const r = G.renderer;
    swapped.length = 0;
    U.uShadowOn.value = 0;
    const keep = U.uShadowMap.value;
    U.uShadowMap.value = null;
    G.scene.traverseVisible(o => {
      if (o.isMesh && o.layers.test(cam.layers)) {
        swapped.push(o, o.material);
        o.material = o.userData.shadowMat || plain;
      }
    });
    const oldRT = r.getRenderTarget();
    r.setRenderTarget(rt);
    r.clear(true, true, false);
    r.render(G.scene, cam);
    r.setRenderTarget(oldRT);
    for (let i = 0; i < swapped.length; i += 2) swapped[i].material = swapped[i + 1];
    U.uShadowMap.value = keep;
    U.uShadowOn.value = 1;
  },
};
