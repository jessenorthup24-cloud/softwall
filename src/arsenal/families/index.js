// Guns that were added later. Each is one file here with everything the game wants to know about it besides its model (tools/guns/<id>.py makes that).
// The rest of the code asks EXTRA, so nothing else needs to name them.
import { hush } from './hush.js';
import { bulwark } from './bulwark.js';
import { condor } from './condor.js';
import { cp57 } from './cp57.js';
/* id -> {
   after: family it stands next to in the shop
   family: what data.js FAMILIES has for the others. tube: true when shells go into a tube one by one
   prefix: how its own part ids start, without the _
   ref: guns of assets/dw/guns/guns.json that lend hand poses, weight and recoil (src/tps/guns.js). The nearest grip shape wins
   hip: where the grip is while he does not aim: x y z, pitch yaw roll (src/tps/eyes.js HIP)
   eject: where cases come out, source gun space (src/arsenal/build.js EJ)
   sound: which recording (src/audio/kinds.js KINDS). pitch: how much sharper it is played
   first: number of the preset that is the default
   bases: base id -> its name in the shop
   rules: [[regex on part id, { effects }], ...] before those in data.js R
   pool: { role, attack, defend } how often bots take it: the role it belongs to and how many tickets it gets on each side } */
export const EXTRA = Object.fromEntries(Object.entries({ hush, bulwark, condor, cp57 }).filter(([, x]) => x));
