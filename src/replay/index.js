// Round recorder, replay viewer and kill cam. While G.replay.active, engine.js calls frame(dt) and does not call G.step.
import { G } from '../core/ctx.js';
export const replay = {
  active: false,
  frame() {},
  update() {},
  reset() {},
};
export function init() {
  G.replay = replay;
}
