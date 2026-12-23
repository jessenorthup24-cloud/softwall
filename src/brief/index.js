// The first 20 seconds: the chief's situation report and the loadout check.
import { G } from '../core/ctx.js';
export const brief = { open: false, loadoutOpen: false, update() {}, reset() {} };
export function init() {
  G.brief = brief;
}
