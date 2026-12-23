// Where a throw will go: a dotted arc and a ring at the first thing it meets. Shown while a throwable is the gadget in use and he is aiming with it
// (the gadget button held), and for the launcher under the barrel while sighting.
import * as THREE from 'three';
import { G } from '../core/ctx.js';
import { glowMaterial } from '../core/materials.js';
const V = THREE.Vector3,
  p = new V(),
  q = new V(),
  v = new V(),
  a = new V(),
  M = new THREE.Matrix4(),
  Q = new THREE.Quaternion(),
  S = new V(),
  Z = new V(0, 0, 1);
const N = 34;
let dots = null,
  ring = null;
function build() {
  dots = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.02, 0), glowMaterial({ color: 0xffe2b0, fragAlbedo: 'alb.rgb*=5.; alb.a*=1.;' }), N);
  dots.frustumCulled = false;
  dots.renderOrder = 40;
  ring = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.125, 28), glowMaterial({ color: 0xff8a3c, fragAlbedo: 'alb.rgb*=5.; alb.a*=1.;' }));
  ring.renderOrder = 40;
  G.scene.add(dots, ring);
}
export const throwSpeed = id => (id === 'c4' ? 8.5 : id === 'impact' ? 15 : 12.5);
/** start and velocity of a throw, the same numbers the gadget code throws with */
export function throwFrom(id, o, vel) {
  const P = G.player;
  P.forward(a);
  o.copy(P.eye).addScaledVector(a, 0.35);
  o.y -= 0.05;
  vel.copy(a).multiplyScalar(throwSpeed(id));
  vel.y += 1.7;
  vel.addScaledVector(P.vel, 0.6);
}
export const arc = {
  warm(box) {
    if (!dots) build();
    dots.count = 1;
    box.add(dots.clone(), ring.clone());
  },
  held: null, // id of the throwable held ready
  update(dt, live) {
    const id = live ? this.held : null;
    if (!id) {
      if (dots) dots.visible = ring.visible = false;
      return;
    }
    if (!dots) build();
    throwFrom(id, p, v);
    let n = 0,
      t = 0;
    const h = 1 / 30;
    ring.visible = false;
    for (let i = 0; i < 75 && n < N; i++) {
      q.copy(p).addScaledVector(v, h);
      q.y -= 5.5 * h * h;
      v.y -= 11 * h;
      a.copy(q).sub(p);
      const l = a.length(),
        w = G.world.raycast(p, a.divideScalar(l), l, {});
      if (w) {
        ring.visible = true;
        ring.position.copy(w.point).addScaledVector(w.normal, 0.012);
        ring.quaternion.setFromUnitVectors(Z, a.copy(w.normal).normalize());
        break;
      }
      p.copy(q);
      t += h;
      if (i > 1 && i % 2 === 0) {
        const s = 0.7 + Math.min(1.6, G.camera.position.distanceTo(p) * 0.12);
        dots.setMatrixAt(n++, M.compose(p, Q, S.set(s, s, s)));
      }
    }
    dots.count = n;
    dots.visible = n > 0;
    dots.instanceMatrix.needsUpdate = true;
  },
};
