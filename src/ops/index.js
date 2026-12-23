import { G } from '../core/ctx.js';
import { ops, buildOperatorPreview } from './ops.js';
import { nav } from './nav.js';
export { ops, nav, buildOperatorPreview };
export { LOOKS } from './looks.js';
export async function initOps(layout) {
  G.ops = ops;
  G.nav = nav;
  ops.init();
  ops.buildPreview = buildOperatorPreview;
  nav.init(layout || G.world?.layout);
  return ops;
}
