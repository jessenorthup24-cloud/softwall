import { G } from '../core/ctx.js';
import { store } from './settings.js';
// Career numbers. Kept in localStorage when it exists, in memory when it does not.
const ZERO = {
  matches: 0,
  wins: 0,
  rounds: 0,
  roundWins: 0,
  kills: 0,
  deaths: 0,
  headshots: 0,
  wallbangs: 0,
  shots: 0,
  hits: 0,
  damage: 0,
  walls: 0,
  plants: 0,
  defuses: 0,
  breaches: 0,
  streak: 0,
  gadgetKills: 0,
  meleeKills: 0,
  time: 0,
  guns: {},
};
const old = store.get('career', {});
export const career = { ...ZERO, ...old, guns: { ...(old.guns || {}) } };
const save = () => store.set('career', career);
let live = false,
  base = null;
const mine = e => (e.credit ? e.credit.isPlayer : e.own || e.shooter?.isPlayer) && e.op && e.op.team !== G.match.side;
G.on('opKilled', e => {
  if (!live) return;
  if (mine(e)) {
    career.kills++;
    if (e.zone === 'head' && !e.finish) career.headshots++;
    if (e.wallbang) career.wallbangs++;
    if (e.stats?.gadget) career.gadgetKills++;
    else if (e.stats?.melee) career.meleeKills++;
    else {
      const f = G.gun.spec?.family;
      if (f) career.guns[f] = (career.guns[f] || 0) + 1;
    }
  }
  if (e.op?.isPlayer) career.deaths++;
});
G.on('phase', e => {
  if (G.sandbox?.on) return; // does not count
  if (e.phase === 'prep') {
    live = true;
    if (!base || e.round <= 1) base = { shots: 0, hits: 0, walls: 0, time: G.time };
  }
  if (e.phase === 'menu') {
    live = false;
    base = null;
  }
});
G.on('roundEnd', e => {
  const t = G.hud.track;
  career.rounds++;
  if (e.winner === 'us') career.roundWins++;
  if (t && base) {
    for (const k of ['shots', 'hits', 'walls']) {
      career[k] += Math.max(0, t[k] - base[k]);
      base[k] = t[k];
    }
    career.streak = Math.max(career.streak, t.best);
    career.time += Math.max(0, G.time - base.time);
    base.time = G.time;
  }
  save();
});
G.on('matchEnd', e => {
  const s = e.stats || G.match.stats || {};
  career.matches++;
  if (e.won) career.wins++;
  career.damage += Math.round(s.damage || 0);
  for (const k of ['plants', 'defuses', 'breaches']) career[k] += s[k] || 0;
  live = false;
  save();
});
