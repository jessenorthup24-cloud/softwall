// Arsenal: definitions (stats + sockets + fitted grips) and the hold of every character.
import { G, json } from '../core/ctx.js';
import { STATS, LOADOUT, SOLDIER_GUNS } from './stats.js';
import { initHands } from './hand.js';
import { Hold } from './hold.js';
import { tickBallistics } from './ballistics.js';
import { initArms } from './arms.js';
import { pickup } from './drops.js';
export async function loadArsenal() {
  initHands();
  initArms();
  const sockets = await json('assets/guns/guns.json');
  if (G.armory) return (G.arsenal = G.armory.install(sockets, { tickBallistics, pickup })); // Softwall: every build of the Gunsmith, see src/tps/guns.js
  const list = Object.keys(STATS)
    .filter(k => sockets[k])
    .map(k => {
      const m = sockets[k],
        d = {
          ...STATS[k],
          family: m.family,
          preset: m.preset,
          icon: `assets/guns/icons/${k}.png`,
          auto: STATS[k].mode === 'auto',
          damage: STATS[k].dmg,
          m,
        };
      return d;
    });
  const A = {
    list,
    sockets,
    byId: Object.fromEntries(list.map(d => [d.id, d])),
    loadout: LOADOUT,
    soldierGuns: SOLDIER_GUNS,
    dropped: [],
    pickup,
    tick(dt) {
      tickBallistics(dt);
      for (let i = A.dropped.length - 1; i >= 0; i--) A.dropped[i].tick(dt);
    },
  };
  G.arsenal = A;
  if (!G.headless) {
    const M = await import('./model.js');
    A.model = M;
    const first = [...new Set([...LOADOUT, ...SOLDIER_GUNS])];
    await Promise.all(
      first.map(id => M.loadModel(id)),
    ); /* everything on the default hands is there before anybody is drawn; the rest streams in one by one once the page has settled */
    A.ready = id => M.loadModel(id);
    const idle = f => (globalThis.requestIdleCallback ? requestIdleCallback(f, { timeout: 2500 }) : setTimeout(f, 60));
    let going = false;
    A.preload = async () => {
      if (going) return;
      going = true;
      for (const d of list)
        if (!M.ready(d.id)) {
          await new Promise(idle);
          await M.loadModel(d.id).catch(() => {});
        }
    };
    if (!/[?&]test/.test(location.search)) setTimeout(A.preload, 3000);
  } else A.ready = async () => true;
  return A;
}
export function attachHold(c, gun) {
  c.hold = new Hold(c);
  if (gun !== null) c.hold.equip(gun || (c.isPlayer ? LOADOUT[0] : SOLDIER_GUNS[c.seed % SOLDIER_GUNS.length]), true);
  return c.hold;
}
