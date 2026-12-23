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
  return (G.arsenal = G.armory.install(sockets, { tickBallistics, pickup })); // every build of the Gunsmith, see src/tps/guns.js
}
export function attachHold(c, gun) {
  c.hold = new Hold(c);
  if (gun !== null) c.hold.equip(gun || (c.isPlayer ? LOADOUT[0] : SOLDIER_GUNS[c.seed % SOLDIER_GUNS.length]), true);
  return c.hold;
}
