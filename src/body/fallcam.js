// Stand-in third-person camera, only used while no real one is installed (G.tps).
import * as THREE from 'three';
import { G } from '../core/ctx.js';
const o = new THREE.Vector3(),
  d = new THREE.Vector3();
export function fallcam() {
  const P = G.player;
  if (G.tps || !P.alive || P.view === 'drone') return;
  G.vmVisible = false;
  const y = P.viewYaw,
    p = P.viewPitch,
    s = 0.5,
    b = P.ads > 0.4 ? 1.3 : 2.3,
    cp = Math.cos(p);
  o.set(P.eye.x + Math.cos(y) * s, P.eye.y + 0.12, P.eye.z - Math.sin(y) * s);
  d.set(Math.sin(y) * cp, -Math.sin(p), Math.cos(y) * cp);
  const h = G.world.raycast(o, d, b + 0.2, {});
  G.camera.position.copy(o).addScaledVector(d, Math.max(0.2, h ? h.dist - 0.2 : b));
  G.camera.updateMatrixWorld();
}
