// Downed and revive. Contract: op.downed is true while an operator is down; op.alive stays true until they die.
import { G } from '../core/ctx.js';
export const downed = {
  update() {},
  reset() {},
};
export function init() {
  G.downed = downed;
}
