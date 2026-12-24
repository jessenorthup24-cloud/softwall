// Who wears what. Attackers: dark grey-blue, helmets and packs. Defenders: tan, caps, beards and scarves. Told apart by colour, outline and rim light.
// The operator chosen in the menu decides the kit, so the man there is the man in the house.
import { LOOKS } from '../ops/looks.js';
const HELM = ['core', 'enemy'],
  CAP = ['core', 'player'],
  KNEES = ['-kneeL', '-kneeR', '-kstrap0L', '-kstrap0R', '-kstrap1L', '-kstrap1R'];
// one line per operator, in the order of LOOKS: goggles or shades, small pack, large pack, scarf, aerial, strobe, knee pads, pouches
const KIT = {
  attack: ['gakn', 'gplnu', 'kas', 'gpnsu', 'plu', 'gpans'],
  defend: ['csn', 'lkuc', 'cla', 'lnua', 'sc', 'slkn'],
};
const TINT = {
  attack: [
    [0.59, 0.71, 0.94],
    [0.66, 0.7, 0.78],
    [0.52, 0.68, 1.04],
    [0.5, 0.59, 0.73],
    [0.71, 0.76, 0.92],
    [0.54, 0.71, 0.83],
  ],
  defend: [
    [1.05, 0.97, 0.82],
    [1.12, 0.88, 0.68],
    [0.98, 0.98, 0.78],
    [1.12, 1.03, 0.92],
    [0.92, 0.9, 0.7],
    [1.02, 0.86, 0.74],
  ],
};
// a hostage carries none of it: shirt, jeans, bare head and hands (the colours go over the cloth in skin.js)
const BARE =
  '-plate_f -plate_b -cummerL -cummerR -strapL -strapR -mag0 -mag1 -mag2 -pouch0 -pouch1 -pouch2 -admin -radiop -radio -ifak -buckle -pmag0 -pmag1 -util -dump -holster -grip -knuckleL -knuckleR -cap -brim -scarf -shades -shadef -cupL -cupR -cupLplayer -cupRplayer -band -boomplayer -micplayer -pack_l -pack_l2 -antenna -strobe'.split(' ');
const index = (team, look) =>
  Math.max(
    0,
    LOOKS[team].findIndex(l => l.id === look),
  );
export function dress(op) {
  if (op.civ) return { dark: false, sets: ['core', 'player', 'bare', '-face', '-jacket', ...BARE, ...KNEES], camo: [1, 1, 1], rim: [0.5, 0.42, 0.06], plain: { top: [0.93, 0.62, 0.1], leg: [0.16, 0.25, 0.42], skin: [0.62, 0.4, 0.29], shoe: [0.1, 0.09, 0.08] } };
  const at = op.team === 'attack',
    n = index(op.team, op.look) % 6,
    k = KIT[op.team][n],
    has = c => k.includes(c),
    sets = [...(at ? HELM : CAP)];
  if (has('a')) sets.push('antenna');
  if (at && has('s')) sets.push('strobe');
  if (!has('u')) sets.push('-util');
  if (!has('k')) sets.push('-dump');
  if (!has('n')) sets.push(...KNEES);
  if (at) {
    if (!has('g')) sets.push('-gogframe', '-goglens', '-gogstrap');
    if (!has('p')) sets.push('-pack_s', '-handle');
  } else {
    if (!has('l')) sets.push('-pack_l', '-pack_l2');
    if (!has('c')) sets.push('-scarf');
    if (!has('s')) sets.push('-shades', '-shadef');
  }
  return { dark: at, sets, camo: TINT[op.team][n], rim: at ? [0.1, 0.24, 0.42] : [0.4, 0.2, 0.06] };
}
/** the same kit in words, for the operators screen */
export function kitText(team, look) {
  const at = team === 'attack',
    k = KIT[team][index(team, look) % 6],
    L = [at ? 'Helmet' : 'Cap and ear defenders'];
  if (at && k.includes('g')) L.push('goggles');
  if (!at && k.includes('s')) L.push('shades');
  if (!at && k.includes('c')) L.push('scarf');
  if (k.includes(at ? 'p' : 'l')) L.push('pack');
  if (k.includes('n')) L.push('knee pads');
  if (k.includes('a')) L.push('radio aerial');
  return L.join(', ');
}
