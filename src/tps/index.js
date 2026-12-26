// How the player sees and handles his soldier: camera, his eyes, aim, guns in hand, everything hands do. Installs G.tps, G.gun, G.cam3, G.eyes,
// G.aim, G.hands, G.acts. He plays in first person; over the shoulder is left for watching a teammate and for his own body once he is dead.
import { G } from '../core/ctx.js';
import { G as D } from '../dw/core/ctx.js';
import { S } from '../dw/core/pose.js';
import { cam3 } from './camera.js';
import { eyes } from './eyes.js';
import { aim } from './aim.js';
import { gun } from './gun.js';
import { acts } from './acts.js';
import { hands, armory } from './hands.js';
import { gunFx } from './fx.js';
import { hud3 } from './hud.js';
import { keys } from './keys.js';
import { arc } from './arc.js';
import { defOf, store } from './guns.js';
import * as THREE from 'three';
G.view = 'first';
G.gun = gun;
G.cam3 = cam3;
G.eyes = eyes;
G.aim = aim;
G.hands = hands;
G.acts = acts;
D.armory = armory; // before the simulation is built: loadArsenal() asks for it
/** everything that stands in the scene, hidden or not, and every picture it uses: given to the graphics card now, not at first sight in a fight, where
    each of them would be a stop in the picture */
const given = new WeakSet();
function ready() {
  const R = G.renderer;
  if (!R) return;
  try {
    for (const [S, C] of [
      [G.scene, G.camera],
      [G.vmScene, G.vmCamera],
    ]) {
      R.compile(S, C);
      S.traverse(o => {
        for (const m of o.material ? [o.material].flat() : [])
          for (const k in m.uniforms || {}) {
            const t = m.uniforms[k]?.value;
            if (t?.isTexture && !t.isRenderTargetTexture && !t.isDepthTexture && t.image && !given.has(t)) {
              given.add(t);
              R.initTexture(t);
            }
          }
      });
    }
  } catch (e) {
    console.warn('ready', e);
  }
}
/** everything a round will need for the first time in the middle of a fight, made while the first 20 seconds run */
let warming = false;
async function warm() {
  if (warming || !G.renderer) return;
  warming = true;
  const rest = () => new Promise(r => setTimeout(r, 30));
  try {
    const specs = [...G.ops.list.map(o => o.spec), G.arsenal.defaultSpec('pistol'), ...gun.specs()].filter(Boolean),
      box = new THREE.Group(),
      done = new Set();
    for (const sp of specs) {
      const d = await defOf(sp),
        m = store.ready(d.id);
      if (!m || done.has(d.id)) continue;
      done.add(d.id);
      m.spare ||= m.make(); // the next one who takes it does not wait
      G.renderer.initTexture(m.fam.tex);
      if (done.size === 1) box.add(m.spare);
      const p = store.magProp(m);
      if (p) box.add(p);
      await rest();
    }
    box.add(...acts.warm());
    arc.warm(box);
    // and the fine model of what I carry myself, with its pictures already on the graphics card
    for (const sp of gun.specs().filter(Boolean)) {
      const d = await defOf(sp),
        m = store.ready(d.id);
      if (!m) continue;
      await store.mine(m);
      for (const t of m.own && m.fam.full ? [m.fam.full.a, m.fam.full.b] : []) G.renderer.initTexture(t);
      await rest();
    }
    G.renderer.compile(box, G.camera, G.scene);
    for (const o of [...box.children]) o.removeFromParent();
  } catch (e) {
    console.warn('warm', e);
  }
  warming = false;
}
export const tps = {
  cam3,
  eyes,
  aim,
  gun,
  acts,
  hands,
  fx: gunFx,
  hud: hud3,
  intent: (op, c) => hands.intent(op, c),
  update(dt) {
    cam3.update(dt);
    eyes.update(dt);
    gunFx.update(dt);
    hud3.update(dt);
    keys.update(dt);
  },
};
export function initTps() {
  cam3.J = S.J;
  eyes.init();
  gunFx.init();
  G.keys = keys;
  G.arc = arc;
  G.on('phase', e => {
    if ((e.phase || G.match.phase) === 'prep') {
      gunFx.reset();
      ready();
      setTimeout(warm, 400);
    }
  });
  G.tps = tps;
  G.vmVisible = false;
}
