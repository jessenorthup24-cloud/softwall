// Calloway Works: a foundry at night, an hour after the rain.
import { layout, teeth } from './layout.js';
import { buildYard } from './yard.js';
import { words } from './words.js';
import { look } from './look.js';
const n = v => {
  const l = Math.hypot(...v);
  return v.map(x => x / l);
};
export default {
  id: 'works',
  layout,
  // the moon stands in the north, so it comes in through the sawtooth roof
  mood: { sun: n([-0.42, 0.62, -0.66]), sunCol: [0.16, 0.21, 0.3], fogCol: [0.02, 0.026, 0.038], fogDen: 0.012, exposure: 1.5, tint: [1, 1, 1] },
  look,
  walls: { low: 'plaster_green', high: 'plaster', at: 1.36, grime: 0.34 },
  night: true, // guards and squads use their lights, and it matters who is in one (src/lamps)
  dust: 0.17, // how much of a beam hangs in the air
  yard: buildYard,
  words,
  sound: {
    cast: 'garage', hall_up: 'garage', walk_n: 'garage', walk_e: 'garage', dock: 'garage', fettle: 'garage',
    corr: 'hall', corr1: 'hall', stairs: 'hall', landing: 'hall', lockers: 'tile', wash: 'tile', tea: 'tile', lab: 'tile',
  },
  // what still runs at night (src/audio/index.js)
  machines: {
    loops: [
      ['fire', -6.1, 1, -5.5, 13, 1],
      ['fire', -6.1, 1, 1.1, 10, 0.45],
      ['fire', 13.3, -2, -8.4, 9, 0.8],
      ['mains', 11.4, -2.2, -2.6, 9, 1],
      ['mains', 15.6, -1.8, 0.4, 6, 0.7],
      ['mains', 9, 2.7, -4, 3.5, 0.35],
      ['mains', 9, 5.7, 5, 3.5, 0.35],
    ],
    now: [
      ['drip', -11, 0, -8], ['drip', 1, 0, -2], ['drip', -9, -3, -2.2], ['drip', -1, -3, -2.2], ['drip', 5.5, -3, -2.5], ['drip', 12, -3, -11.8], ['drip', -9, 0, 9.8], ['drip', 5.5, 0, -2.5],
      ['cooling', -6.1, 1.4, -5.5], ['cooling', -4, 3.2, -10], ['cooling', 13.3, -1.2, -9], ['cooling', -12, 4.4, -2],
    ],
  },
  view: { r: 27, y: 4.6, at: 3.4 },
  shadow: { center: [0, 3, 0], w: 25, h: 21 },
  light: {
    origin: [-27, -3, -24],
    cells: [108, 26, 96],
    ground: 'asphalt',
    baked: new URL('../../../assets/works/light.bin.json', import.meta.url),
    // a town's glow on low clouds, warm in the south, and next to nothing above
    sky(d) {
      const y = d[1];
      if (y < -0.05) return [0.012, 0.012, 0.012];
      const up = Math.max(0, y) ** 0.5,
        s = Math.max(0, d[2] / (Math.hypot(d[0], d[2]) + 1e-6)) * (1 - up);
      return [0.05 - 0.022 * up + 0.06 * s, 0.052 - 0.014 * up + 0.036 * s, 0.066 + 0.004 * up + 0.012 * s];
    },
    // the triangles at the ends of the sawtooth roof
    extra({ O, C, shut }) {
      for (const wx of [teeth.x0, teeth.x1]) {
        const x = Math.round((wx - O[0]) / C) - 1;
        for (let k = 0; k < teeth.n; k++)
          for (let z = 0; z < teeth.run / C; z++) {
            const t = ((z + 0.5) * C) / teeth.run,
              top = teeth.valley + teeth.rise * (1 - t),
              Z = Math.round((teeth.z0 + k * teeth.run - O[2]) / C) + z;
            for (let y = Math.round((teeth.valley - O[1]) / C); O[1] + (y + 0.5) * C < top; y++) shut(0, x, y, Z, 'brick_in');
          }
      }
    },
  },
};
