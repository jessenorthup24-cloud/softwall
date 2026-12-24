import { G } from '../core/ctx.js';
import { store } from './settings.js';
// Five saved loadouts. Each one works for both sides: guns are shared, gadgets are per side.
const NAMES = ['Entry', 'Close Quarters', 'Wall Opener', 'Overwatch', 'Suppressor'],
  FAM = [
    ['ar', 'pistol'],
    ['smg', 'pistol'],
    ['pump', 'revolver'],
    ['sniper', 'pistol'],
    ['lmg', 'revolver'],
  ];
const GA = [
    ['breach', 'flash'],
    ['breach', 'frag'],
    ['hard', 'breach'],
    ['smoke', 'frag'],
    ['breach', 'smoke'],
  ],
  GD = [
    ['c4', 'impact'],
    ['wire', 'mine'],
    ['c4', 'wire'],
    ['mine', 'impact'],
    ['wire', 'c4'],
  ];
export const lo = { list: [], attack: 0, defend: 1, edit: 0, looks: { attack: null, defend: null }, field: { attack: null, defend: null } }; // field: a kit put together during a round, for this match only
const good = s => {
  try {
    return s && G.arsenal.families?.[s.family]
      ? G.arsenal.validate
        ? (r => (r === false ? null : r && r.family ? r : s))(G.arsenal.validate(s))
        : s
      : null;
  } catch {
    return null;
  }
};
// what somebody saved before the sledgehammer went: another tool in its place, and never the same one twice
const kept = (l, own) => {
  const D = G.gadgets?.defs || {};
  if (l?.length !== 2) return own.slice();
  const r = l.filter((g, i) => D[g] && l.indexOf(g) === i);
  for (const g of [...own, 'breach', 'flash', 'c4', 'mine']) if (r.length < 2 && D[g] && D[g].side === D[own[0]].side && !r.includes(g)) r.push(g);
  return r;
};
export const defSpec = (f, i = 0) => {
  const A = G.arsenal,
    ids = Object.keys(A.families || {});
  if (!ids.length) return null;
  if (!A.families[f]) f = ids[0];
  try {
    return A.defaultSpec ? A.defaultSpec(f, i) : { family: f, parts: {}, finish: 'factory' };
  } catch {
    return { family: f, parts: {}, finish: 'factory' };
  }
};
export function loadLoadouts() {
  const s = store.get('loadouts', null) || {};
  // guns put together before lights and lasers could be seen get one, once. Whoever takes it off afterwards is left alone
  const lamp = q => (q && !(s.lamps >= 1) && G.arsenal.withLamp ? G.arsenal.withLamp(q) : q);
  lo.list = NAMES.map((n, i) => {
    const o = s.list?.[i] || {};
    return {
      name: o.name || n,
      primary: lamp(good(o.primary)) || defSpec(FAM[i][0]),
      secondary: lamp(good(o.secondary)) || defSpec(FAM[i][1]),
      attack: kept(o.attack, GA[i]),
      defend: kept(o.defend, GD[i]),
    };
  });
  lo.attack = s.attack ?? 0;
  lo.defend = s.defend ?? 1;
  Object.assign(lo.looks, store.get('looks', {}));
}
export function saveLoadouts() {
  store.set('looks', lo.looks);
  store.set('loadouts', { lamps: 1, list: lo.list, attack: lo.attack, defend: lo.defend });
}
export const cfgOf = side => {
  if (lo.field[side]) return { ...lo.field[side], look: lo.looks[side] || undefined };
  const l = lo.list[lo[side]];
  return { primary: l.primary, secondary: l.secondary, gadgets: l[side].slice(), look: lo.looks[side] || undefined };
};
export const gstats = s => {
  try {
    return G.arsenal.stats?.(s) || {};
  } catch {
    return {};
  }
};
export const famName = s => gstats(s).name || G.arsenal.families?.[s?.family]?.name || 'No weapon';
export const famCls = s => {
  const f = G.arsenal.families?.[s?.family];
  return s?.family === 'revolver' ? 'revolver' : f?.cls || 'rifle';
};
