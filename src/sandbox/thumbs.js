// Pictures of the things in the picker, taken of the real models. One at a time, between frames, and kept.
import * as THREE from 'three';
import { G } from '../core/ctx.js';
import { CUT } from '../house/layers.js';
import * as T from './things.js';
import { partsOf, box3 } from './catalog.js';
const S = 144,
  cache = new Map(),
  queue = [];
let rt = null,
  cam,
  scene,
  mat,
  col,
  cv,
  g2,
  busy = false;
const LIGHT = 'float lit(vec3 n){ return .42 + .62*max(dot(n,normalize(vec3(-.45,.75,.5))),0.) + .16*max(dot(n,normalize(vec3(.9,.1,.3))),0.); }';
function init() {
  rt = new THREE.WebGLRenderTarget(S, S, { depthBuffer: true, samples: 4 });
  cam = new THREE.PerspectiveCamera(24, 1, 0.01, 60);
  scene = new THREE.Scene();
  mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { map: { value: G.surfaces } },
    vertexShader: 'attribute float layer; attribute vec2 pm; varying vec3 n; varying vec2 u; varying float l,e; void main(){ n=mat3(modelMatrix)*normal; u=uv; l=layer; e=pm.x; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `precision highp sampler2DArray; uniform sampler2DArray map; varying vec3 n; varying vec2 u; varying float l,e; ${LIGHT}
      void main(){ vec3 c=texture(map, vec3(u, floor(l+.5))).rgb; if(l>${CUT.toFixed(1)} && max(c.r,c.g)<.03) discard; c*=1.5*lit(normalize(n))+min(e,1.5); gl_FragColor=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1.); }`,
  });
  col = new THREE.ShaderMaterial({
    vertexShader: 'attribute vec3 color; attribute float emis; varying vec3 n,c; varying float e; void main(){ n=mat3(modelMatrix)*normal; c=color; e=emis; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 n,c; varying float e; ${LIGHT} void main(){ gl_FragColor=vec4(pow(clamp(c*(1.5*lit(normalize(n))+min(e,1.5)),0.,1.),vec3(1./2.2)),1.); }`,
  });
  cv = document.createElement('canvas');
  cv.width = cv.height = S;
  g2 = cv.getContext('2d');
}
function shoot(it) {
  if (!rt) init();
  let o, lo, hi;
  if (it.make || it.mesh) {
    o = (it.make || it.mesh)();
    o.updateMatrixWorld(true);
    const B = new THREE.Box3().setFromObject(o);
    lo = B.min;
    hi = B.max;
    o.traverse(m => m.isMesh && (m.material = col));
  } else {
    const parts = partsOf(it),
      B = box3(parts),
      g = T.bake(parts).geometry;
    lo = B.lo;
    hi = B.hi;
    if (it.many) {
      o = new THREE.Group();
      for (const m of it.many()) {
        const x = new THREE.Mesh(g, mat);
        x.position.set(m.x, m.y, -m.z);
        o.add(x);
      }
      const b = new THREE.Box3().setFromObject(o);
      lo = b.min;
      hi = b.max;
    } else o = new THREE.Mesh(g, mat);
  }
  scene.add(o);
  const c = lo.clone().add(hi).multiplyScalar(0.5),
    r = hi.distanceTo(lo) / 2,
    d = r / Math.sin((12 * Math.PI) / 180);
  cam.position.set(c.x + d * 0.52, c.y + d * 0.4, c.z + d * 0.755);
  cam.far = d + r * 3;
  cam.near = Math.max(0.01, d - r * 2);
  cam.updateProjectionMatrix();
  cam.lookAt(c);
  cam.updateMatrixWorld(true);
  const R = G.renderer,
    was = R.getRenderTarget(),
    cc = R.getClearColor(new THREE.Color()),
    ca = R.getClearAlpha();
  R.setRenderTarget(rt);
  R.setClearColor(0, 0);
  R.clear(true, true, false);
  R.render(scene, cam);
  const px = new Uint8Array(S * S * 4);
  R.readRenderTargetPixels(rt, 0, 0, S, S, px);
  R.setRenderTarget(was);
  R.setClearColor(cc, ca);
  o.removeFromParent();
  if (!(it.make || it.mesh)) o.traverse(m => m.isMesh && m.geometry.dispose());
  const im = g2.createImageData(S, S);
  for (let y = 0; y < S; y++) im.data.set(px.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4);
  g2.putImageData(im, 0, 0);
  return cv.toDataURL('image/png');
}
/** put the picture of a thing into an <img>, now or a little later */
export function thumb(it, img) {
  const k = G.maps?.id + it.id;
  if (cache.has(k)) return void (img.src = cache.get(k));
  queue.push([k, it, img]);
  if (!busy) {
    busy = true;
    requestAnimationFrame(next);
  }
}
function next() {
  const t = performance.now();
  while (queue.length && performance.now() - t < 9) {
    const [k, it, img] = queue.shift();
    if (!img.isConnected) continue;
    try {
      if (!cache.has(k)) cache.set(k, shoot(it));
      img.src = cache.get(k);
    } catch (e) {
      console.error('[sandbox] picture of ' + it.id, e);
    }
  }
  if (queue.length) requestAnimationFrame(next);
  else busy = false;
}
