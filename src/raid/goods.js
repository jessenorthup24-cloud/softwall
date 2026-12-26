// The goods of the raid: a stack of kilos, an open case, a bag full of them. And what is left lying there when they are secured: a sealed bag with a tag.
// Where they may lie is part of the map (layout.stashes); index.js picks some of those places.
import * as THREE from 'three';
import { G, rng } from '../core/ctx.js';
import { D, design } from '../house/props.js';
import { LAYER_CAST_DYN } from '../core/shadow.js';
import { bake, paint } from '../sandbox/things.js';
const no = { solid: false },
  kilo = (B, p, x, y, z, r, blue, rot) => B.b(x, y, z, 0.26, 0.075, 0.165, 'swatch', { p, a: 'brick_side', t: blue ? 'brick_blue' : 'brick_top', sf: 'plastic', rot: rot || [0, r, 0], ...no, flat: 1 });
D.goods_bricks = (B, seed = 1) => {
  const r = rng(seed * 23 + 5),
    blue = seed % 2;
  let p;
  for (const [x, z] of [[-0.14, -0.09], [0.14, -0.09], [-0.14, 0.09], [0.14, 0.09]]) p = kilo(B, p, x, 0, z, (r() - 0.5) * 0.08, blue);
  for (const [x, z] of [[-0.12, -0.08], [0.15, -0.07], [-0.02, 0.1]]) kilo(B, 0, x, 0.076, z, (r() - 0.5) * 0.2, blue);
  kilo(B, 0, 0.03, 0.152, -0.02, 0.5, blue);
};
D.goods_case = (B, seed = 1) => {
  const c = B.b(0, 0, 0, 0.62, 0.11, 0.42, 'leather', { ...no, a: '#black', sf: 'fabric', flat: 1 });
  B.b(0, 0.1, 0, 0.58, 0.012, 0.38, 'velvet_green', { p: c, ...no, sf: 'fabric' });
  const l = B.b(0, 0.12, -0.27, 0.62, 0.42, 0.05, 'leather', { p: c, ...no, a: '#black', sf: 'fabric', flat: 1, rot: [-0.25, 0, 0] });
  B.b(0, 0.14, -0.238, 0.57, 0.37, 0.01, 'velvet_green', { p: l, ...no, sf: 'fabric', rot: [-0.25, 0, 0] });
  for (const x of [-0.22, 0.22]) B.b(x, 0.05, 0.213, 0.05, 0.05, 0.012, 'gold', { p: c, ...no });
  for (const x of [-0.15, 0.15]) for (const z of [-0.09, 0.09]) kilo(B, c, x, 0.1, z, 0, seed % 2);
};
D.goods_duffel = (B, seed = 1) => {
  D.duffel(B, 'goods', seed % 2 ? '#black' : '#navy');
};
D.goods_sealed = B => {
  const b = B.b(0, 0, 0, 0.6, 0.2, 0.36, '#ink', { ...no, sf: 'plastic', flat: 1 });
  B.b(0, 0.19, 0, 0.5, 0.05, 0.28, '#ink', { p: b, ...no, sf: 'plastic', flat: 1 });
  B.b(0, 0.236, 0, 0.3, 0.012, 0.17, '#lemon', { p: b, ...no, sf: 'paper', em: 0.25, flat: 1 });
  B.b(0, 0.248, 0.03, 0.24, 0.004, 0.02, '#black', { p: b, ...no, sf: 'paper' });
  B.b(0, 0.248, -0.02, 0.2, 0.004, 0.03, '#black', { p: b, ...no, sf: 'paper' });
  for (const x of [-1, 1]) B.b(x * 0.2, 0.0, 0.185, 0.05, 0.2, 0.012, '#lemon', { p: b, ...no, sf: 'plastic', em: 0.2 });
};
const mesh = (type, seed) => {
  const m = new THREE.Mesh(bake(design(type, seed)).geometry, paint());
  m.layers.enable(LAYER_CAST_DYN);
  return m;
};
/** one of them, in the world. s: a place of the layout */
export class Stash {
  constructor(s, i) {
    this.id = s.id;
    this.room = s.room;
    this.name = s.name;
    this.pos = new THREE.Vector3(...s.pos);
    this.floor = Math.round(s.pos[1] - 0.45 < -2 ? -3 : s.pos[1] < 2.4 ? 0 : 3);
    this.done = false;
    this.seen = false;
    this.by = null; // who has his hands on it
    this.mesh = mesh('goods_' + s.kind, i);
    this.mesh.rotation.y = s.yaw;
    this.mesh.position.copy(this.pos);
    G.scene.add(this.mesh);
  }
  secure() {
    this.done = this.seen = true;
    const m = mesh('goods_sealed');
    m.position.copy(this.mesh.position);
    m.rotation.copy(this.mesh.rotation);
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh = m;
    G.scene.add(m);
  }
  // the table it lay on has been shot away
  settle(dt) {
    const h = G.world.raycast(at.copy(this.pos).setY(this.pos.y + 0.12), down, 6, {}),
      gap = h ? h.dist - 0.12 : 0;
    if (gap > 0.03) this.pos.y -= Math.min(gap, (this.v = Math.min(9, (this.v || 0) + 9 * dt)) * dt);
    else this.v = 0;
    this.mesh.position.y = this.pos.y;
    return gap > 0.03;
  }
  free() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
  }
}
const at = new THREE.Vector3(),
  down = new THREE.Vector3(0, -1, 0);
