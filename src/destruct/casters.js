// What stands in the light of a lamp: the walls, floors, furniture, boards and studs near it, for the picture of what the lamp sees (core/spots.js).
// Every lamp has its own short list. It is made anew when the lamp has moved on or something broke, so it costs nothing while somebody stands still.
import * as THREE from 'three';
import { G } from '../core/ctx.js';
import { W } from './query.js';
import { parts as S, partMesh, wrSee } from './parts.js';
import { quadIndex, mats } from './skins.js';
import { shadowMat } from './skins.js';
const MOVE = 0.7; // metres it may move before the list is made again. The margin below has to be wider
let version = 0,
  src = null, // { vb, dyn, frame }: what the map is drawn from
  boxes = null;
const slots = [];
/** something broke, or was put up */
export const touch = () => {
  version++;
};
export function setCasters(x) {
  for (const s of slots) for (const m of s?.own || []) m.geometry.dispose();
  slots.length = 0;
  src = x;
  version++;
}
const quad = (I, o, q) => {
  const v = q * 4;
  I[o] = v;
  I[o + 1] = v + 1;
  I[o + 2] = v + 2;
  I[o + 3] = v;
  I[o + 4] = v + 2;
  I[o + 5] = v + 3;
  return o + 6;
};
function make() {
  const scene = new THREE.Scene(),
    add = (g, m) => {
      const q = new THREE.Mesh(g, m);
      q.frustumCulled = false;
      q.matrixAutoUpdate = false;
      scene.add(q);
      return q;
    };
  scene.matrixWorldAutoUpdate = false;
  boxes ||= shadowMat();
  const ix = () => {
      const x = quadIndex(src.vb.cap);
      x.setUsage(THREE.DynamicDrawUsage);
      return x;
    },
    solid = add(src.vb.geometry(ix()), mats.plainShadow),
    holed = add(src.vb.geometry(ix()), mats.bothShadow),
    g = new THREE.BufferGeometry(),
    from = partMesh.shadow.geometry,
    I = new THREE.BufferAttribute(new Uint32Array(Math.ceil(S.room * 0.5) + 300), 1);
  I.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', from.attributes.position);
  g.setAttribute('normal', from.attributes.normal);
  g.setIndex(I);
  const part = add(g, boxes);
  add(src.dyn.geometry, src.dyn.userData.shadowMat);
  add(src.frame.geometry, src.frame.userData.shadowMat);
  return { scene, solid, holed, part, own: [solid, holed, part], at: new THREE.Vector3(1e9, 0, 0), ver: -1, t: -9, range: 0 };
}
const send = (m, n) => {
  const a = m.geometry.index;
  m.geometry.setDrawRange(0, n);
  m.visible = n > 0;
  if (!n) return;
  a.clearUpdateRanges();
  a.addUpdateRange(0, n);
  a.needsUpdate = true;
};
function fill(s, p, range, own) {
  const A = s.solid.geometry.index.array,
    B = s.holed.geometry.index.array,
    r2 = (range + 1) ** 2;
  let a = 0,
    b = 0;
  for (const q of W.P) {
    const x = Math.max(q.min[0] - p.x, p.x - q.max[0], 0),
      y = Math.max(q.min[1] - p.y, p.y - q.max[1], 0),
      z = Math.max(q.min[2] - p.z, p.z - q.max[2], 0);
    if (x * x + y * y + z * z > r2) continue;
    const d = p.x * q.N[0] + p.y * q.N[1] + p.z * q.N[2] - q.dO,
      // the skin on the lamp's side; both while it is so close that it may be on the other side in a moment
      f = d > q.hw - 1,
      k = d < 1 - q.hw;
    if (q.damaged) {
      if (f) for (const i of q.q[0]) b = quad(B, b, i);
      if (k) for (const i of q.q[1]) b = quad(B, b, i);
    } else {
      if (f) for (const i of q.q[0]) a = quad(A, a, i);
      if (k) for (const i of q.q[1]) a = quad(A, a, i);
    }
  }
  send(s.solid, a);
  send(s.holed, b);
  const I = s.part.geometry.index.array,
    cap = I.length - 260;
  let o = 0;
  for (const q of S.props) {
    if (!q.alive || q.id === own) continue;
    const d = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) - q.r;
    if (d > range) continue;
    const lim = Math.max(0.03, d / 55); // crumbs throw no shadow worth drawing
    for (let k = q.first, e = q.first + q.count; k < e && o < cap; k++) if (S.alive[k] && S.lod[k] > lim) o = wrSee(I, o, k, p.x, p.y, p.z, 1);
  }
  send(s.part, o);
}
/** the scene that lamp number i sees from p. lamp: one that hangs in the building, its own shade throws no shadow (core/keys.js) */
export function casters(i, p, range, lamp) {
  const s = (slots[i] ||= make());
  if (lamp ? s.lamp !== lamp || s.ver !== version : s.at.distanceToSquared(p) > MOVE * MOVE || range > s.range + 0.1 || (s.ver !== version && Math.abs(G.time - s.t) > 0.05)) {
    s.at.copy(p);
    s.ver = version;
    s.t = G.time;
    s.range = range;
    s.lamp = lamp;
    fill(s, p, range, lamp?.prop);
  }
  return s.scene;
}
