// Who wears what. Attackers: dark grey-blue, helmets and packs. Defenders: tan, caps, beards and scarves. Told apart by colour, outline and rim light.
const HELM = ['core', 'enemy'],
  CAP = ['core', 'player'];
const rnd = s => {
  s = Math.imul(s ^ 0x9e3779b9, 0x85ebca6b);
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) | 0;
    return ((s ^ (s >>> 14)) >>> 0) / 4294967296;
  };
};
export function dress(op) {
  const at = op.team === 'attack',
    r = rnd(op.id * 131 + (at ? 7 : 3)),
    sets = [...(at ? HELM : CAP)];
  if (r() < 0.6) sets.push('antenna');
  if (at && r() < 0.6) sets.push('strobe');
  if (r() < 0.35) sets.push('-util');
  if (r() < 0.3) sets.push('-dump');
  if (r() < 0.35) sets.push(...['-kneeL', '-kneeR', '-kstrap0L', '-kstrap0R', '-kstrap1L', '-kstrap1R']);
  if (at) {
    if (r() < 0.4) sets.push('-gogframe', '-goglens', '-gogstrap');
    if (r() < 0.3) sets.push('-pack_s', '-handle');
  } else {
    if (r() < 0.45) sets.push('-pack_l', '-pack_l2');
    if (r() < 0.45) sets.push('-scarf');
    if (r() < 0.5) sets.push('-shades', '-shadef');
  }
  return { dark: at, sets, camo: at ? [0.5, 0.6, 0.8] : [1.05, 0.97, 0.82], rim: at ? [0.1, 0.24, 0.42] : [0.4, 0.2, 0.06] };
}
