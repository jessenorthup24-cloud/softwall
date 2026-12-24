// Calloway Works: a foundry at night, an hour after the rain.
import { layout, teeth } from './layout.js';
import { buildYard } from './yard.js';
import { words } from './words.js';
const n = v => {
  const l = Math.hypot(...v);
  return v.map(x => x / l);
};
export default {
  id: 'works',
  layout,
  // the moon stands in the north, so it comes in through the sawtooth roof
  mood: { sun: n([-0.42, 0.62, -0.66]), sunCol: [0.3, 0.4, 0.58], fogCol: [0.02, 0.026, 0.038], fogDen: 0.012, exposure: 1.5, tint: [1, 1, 1] },
  look: null,
  night: true, // guards and squads use their lights, and it matters who is in one (src/lamps)
  dust: 0.17, // how much of a beam hangs in the air
  yard: buildYard,
  words,
  sound: {
    cast: 'garage', hall_up: 'garage', walk_n: 'garage', walk_e: 'garage', dock: 'garage', fettle: 'garage',
    corr: 'hall', corr1: 'hall', stairs: 'hall', landing: 'hall', lockers: 'tile', wash: 'tile', tea: 'tile', lab: 'tile',
  },
  view: { r: 27, y: 4.6, at: 3.4 },
  shadow: { center: [0, 3, 0], w: 25, h: 21 },
  light: {
    origin: [-27, -3, -24],
    cells: [108, 26, 96],
    ground: 'asphalt',
    baked: null,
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
