// Polished stone and still water show what stands above them, upside down: the scene is drawn a second time from under the floor the camera is over, at
// half size, and the smooth surfaces that lie in that plane look it up (litMaterial, the pool of the estate). Only maps that ask for it (pack.mirror),
// only where the tier can pay for it (G.q.mirror: how large the picture is, 0 = never). Without it they shine as before, from the light grid.
import * as THREE from 'three';
import { G } from './ctx.js';
const none = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); // while the picture is taken nobody may look into it
none.needsUpdate = true;
export const mirrorUniforms = {
  uMir: { value: none },
  uMirSet: { value: new THREE.Vector4(0, 0, 0, 0) }, // height of the plane, 1 / width and height of the screen, on
};
export const MIRROR_GLSL = /* glsl */ `
uniform sampler2D uMir; uniform vec4 uMirSet;
vec3 mirrorLod(vec2 at, vec2 off, float lod){ vec2 u = at*uMirSet.yz + off; u.x = 1.-u.x; return textureLod(uMir, clamp(u, .002, .998), lod).rgb; }
vec3 mirrorAt(vec2 at, vec2 off, vec3 other){ return uMirSet.w > .5 ? mirrorLod(at, off, 0.) : other; }
`;
const cam = new THREE.PerspectiveCamera(),
  V = THREE.Vector3,
  p = new V(),
  look = new V(),
  up = new V(),
  size = new THREE.Vector2(),
  plane = new THREE.Plane(),
  clip = new THREE.Vector4(),
  q = new THREE.Vector4(),
  S = mirrorUniforms.uMirSet.value;
let rt = null,
  hidden = [];
/** which floor: the one under the camera. A map may know better (pack.plane) */
const height = (x, y, z) => {
  const own = G.map.plane?.(x, y, z);
  if (own !== undefined) return own;
  return Math.max(-3, Math.floor((y - 0.35) / 3) * 3);
};
export const mirror = {
  uniforms: mirrorUniforms,
  /** before the frame: takes the picture. off() after it, so that nothing else drawn later looks into it */
  draw(r) {
    S.w = 0;
    const k = G.map?.mirror ? (G.q?.mirror ?? 0) : 0;
    if (!k || G.sandbox?.noMirror) return;
    const c = G.camera;
    p.setFromMatrixPosition(c.matrixWorld);
    const y = height(p.x, p.y, p.z);
    if (y === null || p.y < y + 0.05) return;
    r.getDrawingBufferSize(size);
    const w = Math.max(64, Math.round(size.x * k)),
      h = Math.max(64, Math.round(size.y * k));
    if (!rt) {
      rt = new THREE.WebGLRenderTarget(w, h, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    } else if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
    // the camera below the floor, its picture is the wrong way round from left to right
    look.set(0, 0, -1).transformDirection(c.matrixWorld);
    up.set(0, 1, 0).transformDirection(c.matrixWorld);
    cam.position.set(p.x, 2 * y - p.y, p.z);
    look.y = -look.y;
    up.y = -up.y;
    cam.up.copy(up);
    cam.lookAt(look.add(cam.position));
    cam.near = c.near;
    cam.far = c.far;
    cam.layers.mask = c.layers.mask;
    cam.projectionMatrix.copy(c.projectionMatrix);
    cam.updateMatrixWorld();
    // nothing below the floor may stand in the way: the near plane is laid into it (Lengyel, Oblique View Frustum)
    plane.normal.set(0, 1, 0);
    plane.constant = -(y + 0.01);
    plane.applyMatrix4(cam.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const M = cam.projectionMatrix.elements;
    q.set((Math.sign(clip.x) + M[8]) / M[0], (Math.sign(clip.y) + M[9]) / M[5], -1, (1 + M[10]) / M[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    M[2] = clip.x;
    M[6] = clip.y;
    M[10] = clip.z + 1;
    M[14] = clip.w;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    hidden.length = 0;
    for (const o of G.scene.children) hide(o);
    for (const o of G.yard?.group.children || []) hide(o);
    const old = r.getRenderTarget();
    mirrorUniforms.uMir.value = none;
    r.setRenderTarget(rt);
    r.clear(true, true, false);
    r.render(G.scene, cam);
    r.setRenderTarget(old);
    mirrorUniforms.uMir.value = rt.texture;
    for (const o of hidden) o.visible = true;
    S.set(y, 1 / size.x, 1 / size.y, 1);
  },
  off() {
    S.w = 0;
  },
};
const hide = o => {
  if (o.visible && o.userData.noMirror) {
    o.visible = false;
    hidden.push(o);
  }
};
G.mirror = mirror;
