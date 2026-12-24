// Everything outdoors at the Calloway Works that nobody can break: ground, street, siding, the town behind it.
import * as THREE from 'three';
import { G } from '../../core/ctx.js';
import { litMaterial } from '../../core/materials.js';
import { LAYER_CAST } from '../../core/shadow.js';
import { LAYERS } from '../../house/textures.js';
import { Geo, skyDome } from '../../house/exterior.js';
import { buildOverlays } from '../../house/overlay.js';
export function buildYard(tex, layout) {
  const g = new Geo();
  const quad = (x0, z0, x1, z1, y, t) => {
    const f = g.p.length / 3;
    for (const [x, z] of [[x0, z1], [x1, z1], [x1, z0], [x0, z0]]) g.vert(x, y, z, 0, 1, 0, x / 2, -z / 2, LAYERS[t], [1, 1, 1]);
    g.i.push(f, f + 1, f + 2, f, f + 2, f + 3);
  };
  const H = layout.groundHoles, xs = [...new Set([-60, 60, ...H.flatMap(h => [h.min[0], h.max[0]])])].sort((a, b) => a - b), zs = [...new Set([-60, 60, ...H.flatMap(h => [h.min[1], h.max[1]])])].sort((a, b) => a - b);
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < zs.length; j++) { const x = (xs[i] + xs[i + 1]) / 2, z = (zs[j] + zs[j + 1]) / 2; if (!H.some(h => x > h.min[0] && x < h.max[0] && z > h.min[1] && z < h.max[1])) quad(xs[i], zs[j], xs[i + 1], zs[j + 1], -0.01, 'asphalt'); }
  const m = litMaterial({ vertexColors: true, mapArray: tex, gloss: 0.2, vertHead: 'attribute float em; varying float vE;', vertBody: 'vE=em;', fragHead: 'varying float vE;', fragAlbedo: 'emis+=vE;' });
  const yard = new THREE.Mesh(g.build(), m), sky = skyDome(), over = buildOverlays(layout), group = new THREE.Group();
  yard.layers.enable(LAYER_CAST); yard.renderOrder = 5;
  group.add(yard, sky, ...over.meshes);
  const heard = [], on = (t, f) => heard.push([t, G.on(t, f)]);
  on('worldChanged', e => (e.reset ? over.reset() : over.changed(e)));
  return { group, yard, sky, over, watch: {}, update: dt => over.update(dt), restore() {}, dispose() { for (const h of heard) G.off(...h); over.reset(); group.removeFromParent(); for (const o of group.children) { o.dispatchEvent({ type: 'dispose' }); o.geometry.dispose(); o.material.dispose(); } } };
}
