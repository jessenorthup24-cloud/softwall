// What a round is worth once it is through the vest. Everybody wears one: a rifle takes five hits on the chest instead of three, a head shot is still the
// end of it. The body reacts to the blow as it lands, not to what is left of it: that part is src/body and src/dw/physics.
import { clamp, lerp } from '../core/ctx.js';
/* how much of a hit gets through. light, carrier, heavy: what he has on (src/ops/looks.js), buck: added for shot, which finds its way round the edges
   limb: arms and legs have no plate, but nobody dies of one of them at once */
export const VEST = { light: 0.62, carrier: 0.55, heavy: 0.48, buck: 0.14, limb: 0.72, from: 55, to: 125 };
export function through(op, h) {
  const st = h.stats;
  if (h.zone === 'head') return 1;
  if (h.blast || h.fall || h.bled || !st?.damage || op.downed || op.civ) return op.armor;
  if (h.zone !== 'torso') return VEST.limb;
  const v = op.armor < 0.9 ? VEST.heavy : op.armor < 1 ? VEST.carrier : VEST.light;
  if (st.pellets > 1) return v + VEST.buck;
  // a big rifle does not care much about a vest
  return lerp(v, 1, clamp((st.damage - VEST.from) / (VEST.to - VEST.from), 0, 1) * 0.92);
}
