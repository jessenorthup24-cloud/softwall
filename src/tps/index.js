// Third person: camera, aim, guns in hand, everything hands do. Installs G.tps, G.gun, G.cam3, G.aim, G.hands, G.acts.
import { G } from '../core/ctx.js';
import { G as D } from '../dw/core/ctx.js';
import { S } from '../dw/core/pose.js';
import { cam3 } from './camera.js';
import { aim } from './aim.js';
import { gun } from './gun.js';
import { acts } from './acts.js';
import { hands, armory } from './hands.js';
import { gunFx } from './fx.js';
import { hud3 } from './hud.js';
import { keys } from './keys.js';
import { arc } from './arc.js';
G.view = 'third';
G.gun = gun;
G.cam3 = cam3;
G.aim = aim;
G.hands = hands;
G.acts = acts;
D.armory = armory; // before the simulation is built: loadArsenal() asks for it
export const tps = {
  cam3,
  aim,
  gun,
  acts,
  hands,
  fx: gunFx,
  hud: hud3,
  intent: (op, c) => hands.intent(op, c),
  update(dt) {
    gunFx.update(dt);
    cam3.update(dt);
    hud3.update(dt);
    keys.update(dt);
  },
};
export function initTps() {
  cam3.J = S.J;
  cam3.init();
  gunFx.init();
  G.keys = keys;
  G.arc = arc;
  G.on('phase', e => {
    if ((e.phase || G.match.phase) === 'prep') gunFx.reset();
  });
  G.tps = tps;
  G.vmVisible = false;
}
