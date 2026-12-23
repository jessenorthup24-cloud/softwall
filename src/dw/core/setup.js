// Builds the simulation (no DOM). Shared by the page and tools/sim.mjs.
import { G, json } from './ctx.js';
import { initSkeleton, S } from './pose.js';
import { Character } from './character.js';
import { createWorld } from '../physics/world.js';
import { attachBody } from '../physics/ragdoll.js';
import { loadMotion, attachAnim } from '../motion/index.js';
import { loadArsenal, attachHold } from '../weapons/index.js';
export async function initSim(progress = () => {}) {
  initSkeleton(await json('assets/skeleton.json'));
  G.S = S;
  G.J = S.J;
  progress(0.1);
  G.world = await createWorld();
  progress(0.35);
  G.motion = await loadMotion();
  progress(0.5);
  G.arsenal = await loadArsenal();
  progress(0.65);
}
export function makeChar(o) {
  const c = new Character(o);
  attachAnim(c);
  attachBody(c);
  attachHold(c, o.gun);
  G.chars.push(c);
  if (c.isPlayer) G.player = c;
  return c;
}
export function removeChar(c) {
  c.dispose();
  G.chars.splice(G.chars.indexOf(c), 1);
}
