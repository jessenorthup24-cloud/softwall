// The one shared object. Every module reads/writes G; nobody imports another agent's internals.
export const G = {
  S: null,
  J: null, // skeleton (core/pose.js) and joint-name -> index
  world: null, // physics world facade   (physics/world.js)
  motion: null, // animation library      (motion/index.js)
  chars: [],
  player: null, // Character instances    (core/character.js)
  time: 0,
  tick: 0,
  dt: 1 / 60,
  timeScale: 1,
  paused: false,
  hitStop: 0,
  scene: null,
  camera: null,
  renderer: null,
  sun: null, // three (null in Node sims)
  q: null, // quality tier           (core/quality.js)
  opt: { hostile: false, slowmo: false, debug: false, soldiers: 4 },
  fx: null,
  sfx: null,
  arsenal: null,
  ui: null,
  camRig: null,
  spawner: null,
  headless: typeof document === 'undefined',
};
const L = {};
export const on = (n, f) => ((L[n] ||= []).push(f), () => (L[n] = L[n].filter(x => x !== f)));
export const emit = (n, d) => {
  const a = L[n];
  if (a) for (const f of a) f(d);
};
let seed = 1234567;
export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export const rr = (a, b) => a + (b - a) * rnd();
export const reseed = s => (seed = s);
/** fetch raw bytes; tries the published name (.json wrapper extension) when packed. Node: reads from disk. */
export async function bytes(path) {
  if (G.headless) {
    const fs = await import('node:fs');
    const b = fs.readFileSync(new URL('../../' + path, import.meta.url));
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
  }
  path = path.replace(/^assets\//, 'assets/dw/');
  const u = !/\.(json|png|jpg|js|css)$/.test(path) ? path + '.json' : path;
  const r = await fetch(new URL('../../../' + u, import.meta.url));
  if (!r.ok) throw new Error(path + ' ' + r.status);
  return r.arrayBuffer();
}
export const json = async p => JSON.parse(new TextDecoder().decode(await bytes(p)));
