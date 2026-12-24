// Lamps with a direction: the lights on people's guns. Each one lights the world through litColor() (materials.js) and has a picture of the depth it
// sees, so its light stops at a wall, falls through a hole and draws the shadow of whoever walks through it. The pictures share one square: "atlas".
//   list     what wants to shine this frame, filled by src/lamps/index.js: { key, own, pos, dir, k (0..1), col, range, skip(caster) }
//   shaders  see TORCH_GLSL. `uTorP.w` 0 = this place is empty
import * as THREE from 'three';
import { G, damp } from './ctx.js';
import { U } from './materials.js';
import { plain } from './shadow.js';
export const MAX_SPOT = 4,
  OUT = Math.cos((37 * Math.PI) / 180), // where the light of a gun lamp ends
  NEAR = 0.09;
const V = THREE.Vector3,
  M4 = THREE.Matrix4;
const slot = i => ({
  i,
  key: null,
  k: 0,
  src: null,
  cam: new THREE.PerspectiveCamera(80, 1, NEAR, 20),
  last: -9, // when its picture was taken
  at: new V(0, -99, 0),
  to: new V(),
});
const S = Array.from({ length: MAX_SPOT }, (_, i) => slot(i));
let rt = null,
  size = 0;
const v = new V(),
  up = new V(0, 1, 0),
  side = new V(1, 0, 0),
  tile = new M4();
Object.assign(U, {
  uTorP: { value: Array.from({ length: MAX_SPOT }, () => new THREE.Vector4(0, -999, 0, 0)) }, // place, range
  uTorD: { value: Array.from({ length: MAX_SPOT }, () => new V(0, 0, 1)) },
  uTorC: { value: Array.from({ length: MAX_SPOT }, () => new V()) },
  uTorM: { value: Array.from({ length: MAX_SPOT }, () => new M4()) }, // world -> place in the shared square, and depth
  uTorMap: { value: null },
  uTorTexel: { value: 1 / 1024 },
});
const count = () => Math.min(MAX_SPOT, G.q.torches ?? 3);
// how much a lamp matters to this picture
const v2 = new V();
function worth(l) {
  if (l.own) return 1e6;
  const C = G.camera;
  v.copy(l.pos).addScaledVector(l.dir, 4).sub(C.position);
  const d = v.length();
  C.getWorldDirection(v2);
  // behind him and pointing away: nothing of it can be seen
  if (v.dot(v2) < -7 && d > 8) return 0;
  return (l.k * l.range) / (2 + Math.min(d, C.position.distanceTo(l.pos)));
}
/** draws the shadows of the people a lamp sees: wide = how fast its light spreads */
export function people(bodies, pos, dir, range, wide, skip, c) {
  const r = G.renderer;
  for (const m of bodies) {
    if (skip?.(m)) continue;
    const b = m.boundingSphere || m.geometry.boundingSphere;
    v.setFromMatrixPosition(m.matrixWorld);
    if (m.isSkinnedMesh && b) v.copy(b.center);
    v.sub(pos);
    const t = v.dot(dir);
    if (t < -1.2 || t > range || v.lengthSq() - t * t > (Math.max(0, t) * wide + 1.3) ** 2) continue;
    const was = m.material,
      cull = m.frustumCulled;
    m.material = m.userData.torchMat || plain;
    m.frustumCulled = false;
    r.render(m, c);
    m.material = was;
    m.frustumCulled = cull;
  }
}
export const spots = {
  list: [],
  slots: S,
  setup() {
    rt?.dispose();
    rt?.depthTexture?.dispose();
    rt = null;
    size = G.q.torchMap || 512;
    const n = size * 2;
    rt = new THREE.WebGLRenderTarget(n, count() > 2 ? n : size, { depthBuffer: true, generateMipmaps: false });
    const d = new THREE.DepthTexture(rt.width, rt.height, THREE.UnsignedIntType);
    d.compareFunction = THREE.LessEqualCompare;
    d.minFilter = d.magFilter = THREE.LinearFilter;
    rt.depthTexture = d;
    G.renderer.initRenderTarget?.(rt); // it has to be there before the first material asks for it
    U.uTorMap.value = d;
    U.uTorTexel.value = 1 / size;
    for (const s of S) s.last = -9;
    this.fresh = true;
  },
  /** which lamps get a place, once per frame, after everybody has moved */
  update(dt) {
    const n = count(),
      L = this.list;
    for (const l of L) l.w = l.k > 0.01 ? worth(l) : 0;
    L.sort((a, b) => b.w - a.w);
    const keep = new Set(L.slice(0, n).filter(l => l.w > 0).map(l => l.key));
    for (const s of S) {
      s.src = s.i < n ? L.find(l => l.key === s.key) || null : null;
      const stay = s.src && keep.has(s.key);
      s.k = stay ? damp(s.k, 1, 30, dt) : s.src ? s.k - dt * 8 : 0;
      if (s.k <= 0.01 && !stay) {
        s.key = null;
        s.k = 0;
        s.src = null;
      }
    }
    for (const l of L) {
      if (!keep.has(l.key) || S.some(s => s.key === l.key)) continue;
      const s = S.find(q => q.i < n && !q.key);
      if (!s) break;
      s.key = l.key;
      s.src = l;
      s.k = l.own ? 1 : 0.3;
      s.last = -9;
    }
    for (const s of S) {
      const P = U.uTorP.value[s.i],
        l = s.src;
      if (!l) {
        P.set(0, -999, 0, 0);
        continue;
      }
      P.set(l.pos.x, l.pos.y, l.pos.z, l.range);
      U.uTorD.value[s.i].copy(l.dir);
      U.uTorC.value[s.i].set(...l.col).multiplyScalar(l.k * s.k);
    }
  },
  /** the pictures of what each of them sees. Before the frame is drawn */
  draw() {
    if (!rt || !G.world?.casters) return;
    const r = G.renderer;
    let begun = false,
      old = null;
    for (const s of S) {
      const l = s.src;
      if (!l) continue;
      // lamps of others may lag a little on slow machines: every second or third frame
      const every = l.own || G.q.tier === 'high' ? 1 : G.q.tier === 'med' ? 2 : 3;
      if (s.last > -9 && (G.frame + s.i) % every && s.at.distanceToSquared(l.pos) < 0.04) continue;
      const c = s.cam;
      c.far = l.range + 0.5;
      c.position.copy(l.pos);
      c.up.copy(Math.abs(l.dir.y) > 0.98 ? side : up);
      c.lookAt(v.copy(l.pos).add(l.dir));
      c.updateMatrixWorld();
      c.updateProjectionMatrix();
      s.at.copy(l.pos);
      s.last = G.frame;
      const x = (s.i & 1) * size,
        y = (s.i >> 1) * size;
      if (!begun) {
        begun = true;
        old = r.getRenderTarget();
        U.uTorMap.value = null; // it is being written
        rt.scissorTest = true;
      }
      rt.viewport.set(x, y, size, size);
      rt.scissor.set(x, y, size, size);
      r.setRenderTarget(rt);
      r.clear(true, true, false);
      r.render(G.world.casters(s.i, l.pos, l.range), c);
      // the people in its light
      people(l.bodies || [], l.pos, l.dir, l.range, 0.85, l.skip, c);
      const n = 1 / (rt.width / size),
        h = size / rt.height;
      tile.set(0.5 * n, 0, 0, (s.i & 1) * n + 0.5 * n, 0, 0.5 * h, 0, (s.i >> 1) * h + 0.5 * h, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
      U.uTorM.value[s.i].multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).premultiply(tile);
    }
    if (begun) {
      r.setRenderTarget(old);
      U.uTorMap.value = rt.depthTexture;
    }
  },
};
G.on('quality', () => G.renderer && spots.setup());
