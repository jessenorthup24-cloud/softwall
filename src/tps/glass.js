// What a sight shows. The eye keeps its normal view of the room; through the glass there is a second, magnified one: the same scene drawn once more by a
// narrow camera into a small picture, which src/tps/sight.js puts on the lens. Only while he aims, and only as large as the lens is on the screen.
import * as THREE from 'three';
import { G, clamp } from '../core/ctx.js';
const D = Math.PI / 180,
  MAX = { low: 320, med: 512, high: 768 }, // pixels across at most
  C = new THREE.PerspectiveCamera(20, 1, 0.05, 160);
C.matrixAutoUpdate = true;
let rt = null,
  want = null;
export const glass = {
  /** the uniform of the lens that gets the picture */
  out: null,
  /** ask for a picture this frame. r: how far from the middle of the screen the lens reaches, 1 = upper edge. zoom: how much larger things are in it */
  ask(r, zoom) {
    want = { r: Math.min(r * 1.05, 1.4), zoom };
    return want.r;
  },
  draw(ren) {
    if (!want) return;
    const { r, zoom } = want,
      cam = G.camera;
    want = null;
    const px = clamp(Math.ceil((r * ren.domElement.height) / 32) * 32, 128, MAX[G.q?.tier] || 512);
    if (!rt || px > rt.width || px < rt.width * 0.7) {
      rt?.dispose();
      rt = new THREE.WebGLRenderTarget(px, px, { generateMipmaps: false, depthBuffer: true, stencilBuffer: false, samples: G.q?.tier === 'high' ? 4 : 0 });
    }
    C.position.copy(cam.position);
    C.quaternion.copy(cam.quaternion);
    C.layers.mask = cam.layers.mask;
    C.fov = (2 * Math.atan((Math.tan((cam.fov * D) / 2) * r) / zoom)) / D;
    C.updateProjectionMatrix();
    C.updateMatrixWorld();
    if (glass.out) glass.out.value = rt.texture;
    const was = ren.getRenderTarget();
    ren.setRenderTarget(rt);
    ren.clear(true, true, false);
    ren.render(G.scene, C);
    ren.setRenderTarget(was);
  },
  /** once: hang it into the frame */
  init() {
    if (!G.preRender.includes(this.draw)) G.preRender.push(this.draw);
  },
};
