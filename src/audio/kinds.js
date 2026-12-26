// Which recording a gun uses, how loud it is next to the others, and how fast its bullet is.
import { EXTRA } from '../arsenal/families/index.js';
export const KINDS = {
  //       volume, muzzle velocity m/s, how it is worked, empty case
  c556: { vol: 0.9, v: 880, act: 'rifle', brass: 1 },
  bull: { vol: 0.88, v: 900, act: 'rifle', brass: 1 },
  c762: { vol: 0.95, v: 715, act: 'rifle', brass: 0.94 },
  c308: { vol: 1, v: 820, act: 'rifle', brass: 0.86 },
  p9: { vol: 0.76, v: 365, act: 'pistol', brass: 1.16 },
  smg9: { vol: 0.74, v: 390, act: 'rifle', brass: 1.16 },
  p45: { vol: 0.76, v: 270, act: 'rifle', brass: 1.04 },
  mag: { vol: 0.96, v: 430, act: 'revolver', brass: 1.05 },
  g12: { vol: 1, v: 400, act: 'pump', shell: true },
  g12s: { vol: 1.02, v: 390, act: 'break', shell: true },
  c4570: { vol: 0.98, v: 440, act: 'lever', brass: 0.8 },
  c300: { vol: 1.06, v: 900, act: 'boltgun', brass: 0.8 },
  c50: { vol: 1.2, v: 850, act: 'rifle', brass: 0.55 },
  lmg: { vol: 0.94, v: 860, act: 'belt', brass: 1 },
  s9: { vol: 0.34, v: 320 },
  s556: { vol: 0.42, v: 880 },
  s308: { vol: 0.5, v: 820 },
};
// Softwall's families and Deadweight's guns
const NAME = {
  ar: 'c556',
  m4: 'c556',
  ak: 'c762',
  akm: 'c762',
  br: 'c308',
  bullpup: 'bull',
  bull: 'bull',
  smg: 'smg9',
  pdw: 'p45',
  lmg: 'lmg',
  pump: 'g12',
  field: 'g12',
  breakaction: 'g12s',
  coach: 'g12s',
  sxs: 'g12s',
  lever: 'c4570',
  sniper: 'c300',
  bolt: 'c300',
  amr: 'c50',
  pistol: 'p9',
  duty: 'p9',
  tac: 'p9',
  revolver: 'mag',
  rev: 'mag',
  snub: 'mag',
};
for (const id in EXTRA) NAME[id] = EXTRA[id].sound;
export const pitchOf = id => EXTRA[id]?.pitch || 1;
const CLS = { rifle: 'c556', dmr: 'c308', smg: 'smg9', lmg: 'lmg', shotgun: 'g12', sniper: 'c300', pistol: 'p9' };
export function baseKind(id, s = {}) {
  if (NAME[id]) return NAME[id];
  const cal = s.caliber || 1;
  if (cal >= 1.9) return 'c50';
  if ((s.pellets || 1) > 1) return 'g12';
  if (s.cls === 'pistol' && cal > 1.05) return 'mag';
  if (s.cls === 'rifle' && cal >= 1.02) return 'c762';
  return CLS[s.cls] || 'c556';
}
export const quiet = k => (/^(p9|smg9|p45)$/.test(k) ? 's9' : /^(c556|bull|c762|lmg)$/.test(k) ? 's556' : 's308');
