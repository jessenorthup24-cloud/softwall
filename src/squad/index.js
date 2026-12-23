// Squad command: who follows, who holds, who breaches. G.squad.issue() is the one way in, for the wheel, the keys and scripts alike.
import { G } from '../core/ctx.js';
import { goal, run, waiting, DOING } from './orders.js';
export const MARKERS = [
  { ink: '#1b62c4', lit: '#6fb2ff' },
  { ink: '#15803f', lit: '#6fe08f' },
  { ink: '#8432bd', lit: '#cf9bff' },
  { ink: '#c4215f', lit: '#ff8fb6' },
];
const mates = () => G.ops.list.filter(o => o.team === G.match.side && !o.isPlayer);
export const squad = {
  sel: 'all',
  goal,
  run,
  waiting,
  mates,
  colorOf: o => (o ? MARKERS[mates().indexOf(o)]?.lit : null) || null,
  statusOf: o => (o?.orders && !o.orders.done ? DOING[o.orders.st] || '' : ''),
  context: () => [],
  issue: () => ({ ok: false, why: 'Not ready' }),
  update() {},
  reset() {},
};
export function init() {
  G.squad = squad;
}
