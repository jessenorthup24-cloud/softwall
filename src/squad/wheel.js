// The orders wheel: the hold-and-slide picker over G.squad.context() and G.squad.issue().
import { G } from '../core/ctx.js';
export const wheel = { open: false, update() {}, reset() {} };
export function init() {
  G.wheel = wheel;
}
