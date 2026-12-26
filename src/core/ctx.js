// Global game context. Every system hangs off G. See CONTRACT.md.
const handlers = {};
export const G = {
  time: 0,
  dt: 0,
  frame: 0,
  on(type, fn) {
    (handlers[type] ||= []).push(fn);
    return fn;
  },
  off(type, fn) {
    const a = handlers[type];
    if (a) {
      const i = a.indexOf(fn);
      if (i >= 0) a.splice(i, 1);
    }
  },
  emit(type, data) {
    const a = handlers[type];
    if (a)
      for (let i = 0; i < a.length; i++) {
        try {
          a[i](data);
        } catch (e) {
          console.error('[event ' + type + ']', e);
        }
      }
  },
};
// the mission that is on, if it is not a siege: G.rescue (src/rescue), G.hunt (src/hunt), G.raid (src/raid) or G.sandbox (src/sandbox). All answer to the same names
Object.defineProperty(G, 'job', { get: () => (G.hunt?.on ? G.hunt : G.rescue?.on ? G.rescue : G.raid?.on ? G.raid : G.sandbox?.on ? G.sandbox : null) });
// one of the two in which men are spread over the whole place and have to be cleared out
Object.defineProperty(G, 'purge', { get: () => (G.hunt?.on ? G.hunt : G.raid?.on ? G.raid : null) });
if (typeof window !== 'undefined') window.G = G;
// seeded rng for repeatable layouts and textures
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)); // frame-rate independent smoothing
export const smooth = t => {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
};
export const wrapAngle = a => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};
// critically tuned spring, use for recoil / sway. s={x,v}
export function spring(s, target, stiffness, damping, dt) {
  const n = Math.max(1, Math.ceil(dt / 0.008)),
    h = dt / n;
  for (let i = 0; i < n; i++) {
    s.v += ((target - s.x) * stiffness - s.v * damping) * h;
    s.x += s.v * h;
  }
  return s.x;
}

/** how fast everybody on two feet moves: the player, both teams and the hostage. 1 = as it was made. Speeds elsewhere are written for 1:
 *  brains ask for them, src/ops/ops.js and src/game/player.js scale the steps; whoever compares a real speed with them divides by PACE */
export const PACE = 0.76;
// standing = alive and not downed. Use this for "can act / counts for the round"; use op.alive for "has a body that can be hit".
export const standing = op => !!op && op.alive && !op.downed;
