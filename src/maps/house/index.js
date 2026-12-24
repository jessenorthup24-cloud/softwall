// Marlowe Lane: the family house in the evening sun.
import { layout, roofInfo } from '../../house/layout.js';
import { MOOD } from '../../house/mood.js';
import { buildExterior } from '../../house/exterior.js';
import { words } from './words.js';
export default {
  id: 'house',
  layout,
  mood: MOOD,
  look: null, // the surfaces everything started with
  yard: buildExterior,
  words,
  // how a room sounds, see src/audio/place.js. What is not here is a 'room', or the 'cellar' below ground
  sound: { kitchen: 'tile', bath: 'tile', laundry: 'tile', mud: 'tile', pantry: 'tile', garage: 'garage', hall: 'hall', passage: 'hall', landing: 'hall', landing_w: 'hall' },
  view: { r: 17, y: 2.6, at: 2.7 }, // the title picture goes round it
  shadow: { center: [0, 1.5, 0], w: 15, h: 13 }, // metres each way that the sun's shadow map covers
  light: {
    origin: [-11, -3, -9],
    cells: [46, 26, 36],
    baked: new URL('../../../assets/house/light.bin.json', import.meta.url),
    // radiance of the evening sky; warm around the sun, blue overhead, mauve opposite
    sky(d, sun) {
      const y = d[1],
        az = (d[0] * sun[0] + d[2] * sun[2]) / (Math.hypot(d[0], d[2]) * Math.hypot(sun[0], sun[2]) + 1e-6),
        w = Math.max(0, az * 0.5 + 0.5) ** 2,
        up = Math.max(0, y) ** 0.6;
      if (y < -0.05) {
        const k = 0.3 + 0.12 * w;
        return [k * 0.62, k * 0.62, k * 0.42];
      }
      const h = [0.56 + 1.0 * w, 0.58 + 0.5 * w, 0.82 + 0.02 * w],
        z = [0.42, 0.68, 1.22];
      return h.map((v, i) => v + (z[i] - v) * up);
    },
    // the fixed gable triangles
    extra({ O, C, DIM, shut }) {
      for (const wz of [-6.5, 6.5]) {
        const z = Math.round((wz - O[2]) / C) - 1;
        for (let x = 0; x < DIM[0]; x++)
          for (let y = 18; y < DIM[1]; y++) {
            const wx = O[0] + (x + 0.5) * C,
              wy = O[1] + (y + 0.5) * C;
            if (wx > -9 && wx < 3 && wy < roofInfo.ridgeY - Math.abs(wx - roofInfo.ridgeX) * Math.tan(roofInfo.slope)) shut(2, x, y, z, 'siding');
          }
      }
    },
  },
};
