import { loadManifest } from './assets.js';
import { G } from '../core/ctx.js';
import * as R from './rules.js';
import { buildGun, geometryBudget } from './build.js';
import { FINISHES, SLOTS, PRIMARY, SECONDARY } from './data.js';
import { loadFamily } from './assets.js';
import '../tps/index.js'; // installs G.gun, the gun in the player's hands
import { preview } from './preview.js';
export async function initArsenal() {
  await loadManifest();
  R.buildFamilies();
  G.arsenal = {
    families: R.families,
    primary: PRIMARY,
    secondary: SECONDARY,
    slotNames: SLOTS,
    finishes: FINISHES,
    defaultSpec: R.defaultSpec,
    withLamp: R.withLamp,
    randomSpec: R.randomSpec,
    randomize: R.randomize,
    validate: R.validate,
    apply: R.apply,
    silenced: R.silenced,
    canFit: R.canFit,
    preview,
    stats: R.stats,
    key: R.key,
    buildGun,
    load: f => (Array.isArray(f) ? Promise.all(f.map(loadFamily)) : loadFamily(f)),
    geometryBudget,
  };
  return G.arsenal;
}
