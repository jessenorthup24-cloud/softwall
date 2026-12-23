// One place that sorts the pack's families into the handful of kinds the game cares about.
export const KINDS = [
  ['pistol', /pistol|revolver|handgun/i, 'Pistols and revolvers'],
  ['shotgun', /shotgun|pump|break/i, 'Shotguns'],
  ['smg', /smg|pdw|submachine/i, 'Submachine guns'],
  ['lmg', /lmg|machine/i, 'Machine guns'],
  ['sniper', /sniper|materiel|bolt/i, 'Sniper rifles'],
  ['dmr', /dmr|marksman|lever/i, 'Marksman and lever rifles'],
  ['rifle', /./, 'Rifles'],
];
export const kind = g => {
  const s = `${g?.cls || ''} ${g?.family || ''} ${g?.id || ''}`;
  for (const k of KINDS) if (k[1].test(s)) return k[0];
  return 'rifle';
};
export const ORDER = ['rifle', 'smg', 'pistol', 'shotgun', 'dmr', 'sniper', 'lmg'];
export const label = k => KINDS.find(q => q[0] === k)?.[2] || 'Other';
/** camera kick per shot in radians when the gun itself does not say */
export const KICK = { pistol: 0.017, smg: 0.009, rifle: 0.013, shotgun: 0.05, sniper: 0.055, dmr: 0.034, lmg: 0.012 };
