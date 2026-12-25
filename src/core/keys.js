// Lamps of a building that light it point by point, with a hard edge and real shadows, instead of through the coarse light grid (house/light.js).
// Only maps that ask for it have them: a lamp in the layout with `key: { dir, power, range, out, in }` (out/in: half angles in degrees, where the
// light ends and where it starts to fall off). Each has a picture of the depth it sees that is only taken again when something near it breaks or
// somebody walks through its light, so forty of them cost about as much as four. The grid still does what they do after the first bounce, and on the
// low tier everything: there the lamps are part of the grid.
//   uKeyIds   per grid cell the up to four lamps that reach it, most important first (light.js keeps it up to date)
//   uKeyTab   one row per lamp: place+range | colour, size of its picture | direction+cos out | tile x, y, tan of the picture's half angle, cos in
import * as THREE from 'three';
import { G } from './ctx.js';
import { U, refreshMaterials } from './materials.js';
import { people } from './spots.js';
import { NEAR } from './keys.glsl.js';
export const MAX_KEYS = 120;
const V = THREE.Vector3,
  tab = new Float32Array(MAX_KEYS * 16),
  tabTex = new THREE.DataTexture(tab, 4, MAX_KEYS, THREE.RGBAFormat, THREE.FloatType),
  none = new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1);
none.needsUpdate = true;
Object.assign(U, { uKeyIds: { value: none }, uKeyTab: { value: tabTex }, uKeyMap: { value: null }, uKeyAt: { value: new V(1, 1, 1) } });
const cam = new THREE.PerspectiveCamera(90, 1, NEAR, 20),
  v = new V(),
  X = new V(),
  Y = new V(),
  Z = new V();
let L = [],
  rt = null,
  size = 0,
  cols = 1,
  rowsN = 1,
  on = false;
// the picture's axes for a direction; the shader works out the same ones (keyBasis)
function basis(d, x, y) {
  const s = d.y >= 0 ? 1 : -1,
    k = -1 / (s + d.y),
    b = d.z * d.x * k;
  y.set(s * b, -s * d.z, 1 + s * d.z * d.z * k); // t
  x.set(s + d.x * d.x * k, -d.x, b); // t x (this) = d
}
/** the lamps of a layout, numbered from 1. light.js calls it before it works out the grid */
export function listKeys(layout) {
  L = layout.lamps
    .filter(l => l.key)
    .slice(0, MAX_KEYS)
    .map((l, i) => {
      const q = l.key,
        dir = new V(...(q.dir || [0, -1, 0])).normalize(),
        out = ((q.out ?? 62) * Math.PI) / 180;
      return {
        n: i + 1,
        id: l.id,
        prop: l.prop,
        pos: new V(...l.pos),
        dir,
        col: l.color,
        power: q.power ?? l.power,
        range: q.range ?? 9,
        cosOut: Math.cos(out),
        cosIn: Math.cos(((q.in ?? 40) * Math.PI) / 180),
        tan: Math.tan(Math.min(out + 0.02, 1.36)),
        dim: 1, // for a tube that flickers
        dead: false,
        dirty: true,
        seen: false,
        live: 0,
      };
    });
  return L;
}
/** how much of lamp l there is at a place, before any wall: also in the shader */
export function keyAt(l, dx, dy, dz, d2) {
  if (d2 >= l.range * l.range) return 0;
  const c = -(dx * l.dir.x + dy * l.dir.y + dz * l.dir.z) / Math.sqrt(d2 + 1e-6);
  if (c <= l.cosOut) return 0;
  let t = Math.min(1, (c - l.cosOut) / (l.cosIn - l.cosOut));
  t *= t * (3 - 2 * t);
  const f = 1 - d2 / (l.range * l.range);
  return (t * f * f * 1.15 * l.power) / (0.55 + d2 * 0.62);
}
const row = l => {
  const o = (l.n - 1) * 16,
    k = l.dead || !l.seen ? 0 : l.power * l.dim;
  tab.set([l.pos.x, l.pos.y, l.pos.z, l.range, l.col[0] * k, l.col[1] * k, l.col[2] * k, l.s, l.dir.x, l.dir.y, l.dir.z, l.cosOut, l.x, l.y, l.tan, l.cosIn], o);
  tabTex.needsUpdate = true;
};
function take(l, bodies, slot) {
  basis(l.dir, X, Y);
  Z.copy(l.dir).negate();
  cam.far = l.range + 0.5;
  cam.matrixAutoUpdate = false;
  cam.matrix.makeBasis(X, Y, Z).setPosition(l.pos);
  cam.matrixWorld.copy(cam.matrix);
  cam.matrixWorldInverse.copy(cam.matrix).invert();
  const t = NEAR * l.tan;
  cam.projectionMatrix.makePerspective(-t, t, t, -t, NEAR, cam.far);
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  const r = G.renderer;
  rt.viewport.set(l.x * size, l.y * size, size * l.s, size * l.s);
  rt.scissor.copy(rt.viewport);
  r.setRenderTarget(rt);
  r.clear(true, true, false);
  cam.matrixWorldAutoUpdate = false;
  r.render(G.world.casters(slot, l.pos, l.range, l), cam);
  if (bodies) people(bodies, l.pos, l.dir, l.range, Math.min(4, l.tan), null, cam);
  l.dirty = false;
  if (!l.seen) {
    l.seen = true;
    row(l);
  }
}
const inLight = (l, p) => {
  v.set(p.x - l.pos.x, p.y + 0.9 - l.pos.y, p.z - l.pos.z);
  const t = v.dot(l.dir);
  if (t < -0.6 || t > l.range) return false;
  return v.lengthSq() - t * t < (Math.max(0, t) * l.tan + 0.9) ** 2;
};
export const keys = {
  get list() {
    return L;
  },
  get on() {
    return on;
  },
  /** after the light of a map is there, and when the quality changes */
  setup() {
    rt?.dispose();
    rt?.depthTexture?.dispose();
    rt = null;
    U.uKeyMap.value = null;
    const was = on;
    on = !!(L.length && G.q?.keys && G.renderer);
    if (on) {
      size = G.q.keyMap;
      // lamps that reach far get a picture twice as wide. Those first, in pairs of rows
      cols = Math.min(16, Math.floor(4096 / size));
      let x = 0,
        y = 0;
      for (const big of [2, 1]) {
        for (const l of L.filter(l => (l.range > 8.2 ? 2 : 1) === big)) {
          if (x + big > cols) {
            x = 0;
            y += big;
          }
          l.x = x;
          l.y = y;
          l.s = big;
          x += big;
        }
        if (big === 2 && x) {
          x = 0;
          y += 2;
        }
      }
      rowsN = y + 1;
      rt = new THREE.WebGLRenderTarget(cols * size, rowsN * size, { depthBuffer: true, generateMipmaps: false });
      const d = new THREE.DepthTexture(rt.width, rt.height, THREE.UnsignedIntType);
      d.compareFunction = THREE.LessEqualCompare;
      d.minFilter = d.magFilter = THREE.LinearFilter;
      rt.depthTexture = d;
      rt.scissorTest = true;
      G.renderer.initRenderTarget?.(rt);
      U.uKeyMap.value = d;
      U.uKeyAt.value.set(1 / cols, 1 / rowsN, 1 / size);
      L.forEach(l => {
        l.dirty = true;
        l.seen = false;
        row(l);
      });
    }
    G.keysOn = on;
    if (was !== on) refreshMaterials();
  },
  kill(id) {
    const l = L.find(q => q.id === id);
    if (l && !l.dead) {
      l.dead = true;
      row(l);
    }
  },
  dim(id, k) {
    const l = L.find(q => q.id === id);
    if (l && Math.abs(l.dim - k) > 0.01) {
      l.dim = k;
      row(l);
    }
  },
  /** something changed between these corners */
  touch(min, max) {
    for (const l of L) {
      const x = Math.max(min[0] - l.pos.x, l.pos.x - max[0], 0),
        y = Math.max(min[1] - l.pos.y, l.pos.y - max[1], 0),
        z = Math.max(min[2] - l.pos.z, l.pos.z - max[2], 0);
      if (x * x + y * y + z * z < l.range * l.range) l.dirty = true;
    }
  },
  reset() {
    for (const l of L) {
      l.dead = false;
      l.dim = 1;
      l.dirty = true;
      row(l);
    }
  },
  /** the pictures that are out of date, a few in a frame. all: every one of them, while the map loads */
  draw(all) {
    if (!on || !G.world?.casters) return;
    const C = G.camera.position,
      B = G.lamps?.bodies || [],
      todo = [];
    // whose light somebody is walking through: the nearest few, every frame or every second
    let live = [];
    if (G.q.keyLive && B.length)
      for (const l of L) {
        if (l.dead) continue;
        const d = C.distanceTo(l.pos);
        if (d > 22) continue;
        let w = 0;
        for (const m of B) if (m.isSkinnedMesh && m.userData.who?.pos && inLight(l, m.userData.who.pos)) w = Math.max(w, l.power / (2 + d));
        if (w) live.push([w, l]);
      }
    live = live
      .sort((a, b) => b[0] - a[0])
      .slice(0, G.q.keyLive)
      .map(q => q[1]);
    for (const l of L) {
      if (l.live && !live.includes(l)) l.dirty = true; // he has gone: take his shadow away
      l.live = live.includes(l) ? 1 : 0;
      if (l.dirty && !l.dead) todo.push(l);
    }
    const near = (a, b) => b.live - a.live || a.pos.distanceToSquared(C) - b.pos.distanceToSquared(C);
    todo.sort(near);
    // in the menu, right after a map has come: all at once
    if (!all && !(G.match?.phase === 'menu' && todo.some(l => !l.seen))) todo.length = Math.min(todo.length, todo.some(l => !l.seen) ? 12 : 2);
    live.forEach((l, i) => {
      if (!todo.includes(l) && (G.q.keyLive > 1 || (G.frame + i) % 2)) todo.push(l);
    });
    if (!todo.length) return;
    const r = G.renderer,
      old = r.getRenderTarget(),
      map = U.uKeyMap.value;
    U.uKeyMap.value = null;
    for (const l of todo) take(l, l.live ? B : null, l.live ? 20 + live.indexOf(l) : 19);
    U.uKeyMap.value = map;
    r.setRenderTarget(old);
  },
};
G.on('quality', () => keys.setup());
G.on('worldChanged', e => (e.reset ? keys.reset() : keys.touch(e.min, e.max)));
