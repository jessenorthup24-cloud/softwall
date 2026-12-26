// Villa Dorada: the house of a cartel boss above the sea, while the sun goes down.
import { layout, pool } from './layout.js';
import { buildYard } from './yard.js';
import { words } from './words.js';
import { look } from './look.js';
const n = v => {
  const l = Math.hypot(...v);
  return v.map(x => x / l);
};
export default {
  id: 'estate',
  layout,
  // the sun stands a hand above the water in the north-west and shines right through the great room
  mood: { sun: n([-0.52, 0.19, -0.85]), sunCol: [1.15, 0.46, 0.2], fogCol: [0.2, 0.13, 0.16], fogDen: 0.0035, exposure: 1.32, tint: [1, 1, 1] },
  look,
  walls: { low: 'wainscot', high: 'panel_white', at: 0.92, grime: 0, line: [0.42, 0.26, 0.08] },
  mirror: true, // polished floors and the pool show the room upside down (src/core/mirror.js)
  // which floor that is from here; null: nothing polished in sight, so nothing is drawn for it
  plane(x, y, z) {
    if (y < -0.4) return null; // the cellar has stone and concrete
    const inside = x > -16 && x < 16 && z > -9 && z < 8;
    if (inside) return y > 3.2 && !(Math.abs(x) < 6 && z < 1.8) ? 3 : 0; // from the gallery one looks down on the great room
    if (x > 16 && x < 26 && z > -1 && z < 8 && y < 3) return 0; // garage
    return z < -8.5 ? pool.water : null;
  },
  dust: 0.12,
  yard: buildYard,
  words,
  sound: { foyer: 'hall', great: 'hall', garage: 'garage', kitchen: 'tile', bath: 'tile', lab: 'tile', tunnel: 'hall', wine: 'hall', chall: 'hall', plant: 'garage', vault: 'hall' },
  machines: {
    loops: [
      ['fire', 5.4, 0.5, -3.95, 7, 0.5],
      ['fire', -12.6, 0.6, -14.4, 8, 0.6],
      ['mains', 13, -2, -7.8, 8, 0.8],
      ['mains', 10, 4.4, -3, 4, 0.3],
    ],
    now: [['drip', 1, -3, -1], ['drip', 11, -3, -17], ['drip', 14, -3, -6]],
  },
  view: { r: 30, y: 5.2, at: 3.2 },
  shadow: { center: [2, 2, -4], w: 34, h: 26 },
  light: {
    origin: [-32, -3, -30],
    cells: [128, 26, 116],
    ground: 'travertine',
    baked: new URL('../../../assets/estate/light.bin.json', import.meta.url),
    // rose and gold over the sea, violet above, blue in the south-east
    sky(d) {
      const y = d[1];
      if (y < -0.05) return [0.05, 0.04, 0.045];
      const up = Math.max(0, y) ** 0.6,
        h = Math.hypot(d[0], d[2]) + 1e-6,
        w = Math.max(0, (d[0] * -0.52 + d[2] * -0.85) / h) ** 1.5 * (1 - up);
      return [0.115 - 0.055 * up + 0.52 * w, 0.098 - 0.035 * up + 0.2 * w, 0.175 - 0.02 * up + 0.05 * w];
    },
  },
};
