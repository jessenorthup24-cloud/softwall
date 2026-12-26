// What stands in Villa Dorada, room by room, and every lamp.
import { furnisher } from '../../house/props.js';
import './designs.js';
import { HEX, hexEdges } from './cars.js';
const PI = Math.PI,
  // colours of light (linear)
  CANDLE = [1.0, 0.64, 0.33],
  SOFT = [1.0, 0.72, 0.44],
  WHITE = [1.0, 0.86, 0.68],
  TUBE = [0.86, 0.97, 1.0],
  FIRE = [1.0, 0.36, 0.08],
  PINK = [1.0, 0.16, 0.42],
  SEA = [0.16, 0.62, 0.9];
export function furnish({ rooms, stairs, panels, bricks }) {
  const { props, lamps, put, at, on, room, finish } = furnisher({ rooms, stairs, panels }),
    n = {};
  // a lamp that lights point by point (core/keys.js) and a little of the air round it
  const K = (id, x, y, z, color, power, key, round = 0.06) => {
    lamps.push({ id, pos: [x, y, z], color, power: power * round, prop: null, key: { power, ...key } });
    return id;
  };
  const Lm = (id, x, y, z, color, power) => {
    lamps.push({ id, pos: [x, y, z], color, power, prop: null });
    return id;
  };
  const next = r => 'l_' + r + (n[r] = (n[r] || 0) + 1);
  const move = (dx, dz, dy = 0) => {
    const p = props.at(-1).pos;
    p[0] += dx;
    p[1] += dy;
    p[2] += dz;
  };
  const Y0 = rid => room(rid).min[1];
  // lamp let into the ceiling: a clean pool of light under it
  const MORE = { study: 1.55, dressing: 1.7, counting: 1.5, guest: 1.55, trophy: 1.4, service: 1.45, games: 1.3, cctv: 1.2, master: 1.25, bath: 1.2, wine: 1.2, whall: 1.2, ehall: 1.2 }; // dark wood drinks light
  const spot = (rid, x, z, power = 1.0, o = {}) =>
    on(rid, x, z, 'spot', 0, 2.748, K(next(rid), x, Y0(rid) + 2.7, z, o.c || SOFT, power * (MORE[rid] || 1), { dir: [o.dx || 0, -1, o.dz || 0], out: o.out ?? 46, in: o.in ?? 16, range: o.range ?? 6 }, o.round ?? 0.05));
  // chandelier. drop: below the ceiling at y
  const lustre = (rid, x, z, k, tiers, drop, power, o = {}) => {
    const y = o.y ?? Y0(rid) + 2.75,
      m = y - drop - 0.52 * k * tiers * 0.6;
    return put('lustre', x, y, z, 0, K(next(rid), x, m - 0.25 * k, z, CANDLE, power, { dir: [0, -1, 0], out: 78, in: 30, range: o.range ?? 9 }, o.round ?? 0.16), k, drop, tiers);
  };
  const globe = (rid, x, z, drop, power, o = {}) => on(rid, x, z, 'globelamp', 0, 2.748, K(next(rid), x, Y0(rid) + 2.72 - drop - 0.1, z, SOFT, power, { dir: [0, -1, 0], out: 74, in: 26, range: o.range ?? 6.5 }, 0.1), drop, o.r ?? 0.2);
  // candles on a wall
  const wall = (rid, side, m, dy = 1.75, power = 0.42) => {
    const p = at(rid, side, m, 'applique', dy, null),
      d = [Math.sin(p.yaw), 0, Math.cos(p.yaw)],
      id = next(rid);
    Lm(id, p.pos[0] + d[0] * 0.22, p.pos[1] + 0.2, p.pos[2] + d[2] * 0.22, CANDLE, power);
    for (const q of p.parts) if (q.emissive > 5) q.lamp ??= id;
    return p;
  };
  const stash = (id, rid, x, y, z, yaw, kind) => bricks.push({ id, room: rid, name: room(rid).name, pos: [x, room(rid).min[1] + y, z], yaw, kind });
  const row = (rid, list, type, ...a) => list.forEach(([x, z, yaw]) => on(rid, x, z, type, yaw, 0, ...a));
  // ════════════════════════ entrance hall: two flights, a star in the floor, the sea behind it all
  on('foyer', 0, 4.6, 'rug', 0, 0, 2.9, 2.9, 'sheet_rug', 'rug_round');
  put('centretable', 0, 0, 4.6, 0);
  lustre('foyer', 0, 4.4, 1.45, 3, 0.55, 9.5, { y: 5.75, range: 11, round: 0.13 });
  for (const s of [-1, 1]) {
    put('pillar', s * 3.35, 0, 1.2, 0, 2.75, 0.36);
    put('pillar', s * 1.9, 0, -0.78, 0, 2.75, 0.36);
    on('foyer', s * 2.55, 7.0, 'jaguar', PI + s * 0.25);
    on('foyer', s * 5.1, 6.95, 'kentia', PI, 0, 1.85, 'marble_black', 2 + s, 0.8, -s * 0.75);
    put('ironrail', s * 4.15, 0, 3.5, PI / 2, 5, 3);
    wall('foyer', s < 0 ? 'w' : 'e', 5.4 - 2.4, 1.8);
    wall('foyer', 's', s * 2.15, 1.85);
  }
  for (const [x, l] of [[-2.05, 4.1], [2.05, 4.1]]) put('ironrail', x, 3, 1.46, 0, l);
  for (const x of [-4.4, -1.47, 1.47, 4.4]) put('ironrail', x, 3, -0.96, 0, 2.92);
  for (const x of [-3, 0, 3]) spot('foyer', x, 0.2, 1.0);
  // up there: pictures as high as a man
  at('foyer_up', 'w', 4.6, 'painting', 0.55, 'pt_boss', 1.5, 1.97);
  at('foyer_up', 'e', 4.6, 'painting', 0.6, 'pt_waves', 1.75, 1.83);
  // ════════════════════════ great room
  on('great', 0, -5.05, 'rug', 0, 0, 5.9, 3.5, 'sheet_rug', 'rug_grand');
  on('great', -2.35, -5.05, 'divan', PI / 2, 0, 2.9);
  on('great', 2.35, -5.05, 'divan', -PI / 2, 0, 2.9);
  on('great', 0, -5.05, 'lowtable', PI / 2, 0, 1.7, 1.0, 'marble', 0);
  row('great', [[-1.5, -2.75, PI - 0.25], [1.5, -2.75, PI + 0.25]], 'throne', 'velvet_green');
  lustre('great', 0, -5.05, 1.6, 3, 0.5, 11, { y: 5.75, range: 11, round: 0.13 });
  at('great', 'e', -3.95, 'hearth', 0, 'l_hearth');
  K('l_hearth', 5.35, 0.45, -3.95, FIRE, 1.7, { dir: [-1, 0.02, 0], out: 76, in: 30, range: 6 }, 0.35);
  at('great', 'e', -3.95, 'painting', 1.55, 'pt_bull', 1.72, 1.15);
  move(-0.3, 0);
  at('great', 'w', -3.95, 'credenza', 0, 1.7, 1, null);
  at('great', 'w', -3.95, 'giltmirror', 1.2, 1.15, 1.25);
  at('great', 'w', -3.1, 'kentia', 0, 2.1, 'marble_black', 7);
  move(0.35, 0.1);
  at('great', 'n', 1.75, 'kentia', 0, 2.2, 'gold', 8, 0.55);
  move(0, 0.35);
  at('great', 'n', -1.75, 'kentia', 0, 2.2, 'gold', 9, 0.55);
  move(0, 0.35);
  for (const x of [-3.5, 0, 3.5]) {
    at('great', 'n', x, 'drapes', 0, 2, 2.68, 'velvet_green');
    at('great_up', 'n', x, 'drapes', 0.05, 2, 2.6, 'velvet_green');
  }
  for (const z of [-8.1, -2.75]) wall('great', 'w', z, 1.85);
  for (const z of [-8.1, -2.85]) wall('great', 'e', z, 1.85);
  at('great_up', 'w', -5.05, 'painting', 0.35, 'pt_gold', 1.8, 2.27);
  at('great_up', 'e', -5.05, 'painting', 0.55, 'pt_sunset', 3.2, 1.92);
  // light thrown up at the boxes of the ceiling
  K('l_up_foyer', 0, 4.75, 4.2, CANDLE, 3.4, { dir: [0, 1, 0], out: 86, in: 40, range: 8 }, 0.02);
  K('l_up_great', 0, 4.75, -5.05, CANDLE, 3.4, { dir: [0, 1, 0], out: 86, in: 40, range: 8 }, 0.02);
  for (const s of [-1, 1]) put('pilaster', s * 5.83, 0, -1.175, 0, 3);
  // and a gilt cornice round both halls
  for (let i = 0; i < 4; i++) for (const [z, yaw] of [[-8.85, 0], [7.85, PI]]) put('cornice', -4.45 + i * 2.97, 5.748, z, yaw, 2.97, 'wood_white');
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) put('cornice', s * 5.9, 5.748, -7.46 + i * 2.785, (-s * PI) / 2, 2.785, 'wood_white');
  // ════════════════════════ kitchen
  at('kitchen', 'n', -13.7, 'baserun', 0, 4.2, false, 1);
  at('kitchen', 'n', -8.0, 'baserun', 0, 3.4, false, 2);
  at('kitchen', 'w', -5.95, 'baserun', 0, 2.9, false, 3);
  at('kitchen', 's', -14.25, 'tallrun', 0, 5, 0.62, 2.5, 2);
  at('kitchen', 's', -8.3, 'range');
  at('kitchen', 's', -9.62, 'baserun', 0, 1.4, true, 4);
  at('kitchen', 's', -7.0, 'baserun', 0, 1.36, true, 5);
  on('kitchen', -11.1, -6.35, 'kisland', 0, 0, 3.2, 1.2);
  row('kitchen', [[-12.0, -5.4, PI], [-11.1, -5.38, PI + 0.2], [-10.2, -5.4, PI]], 'barchair', 'velvet_gold');
  for (const x of [-12.0, -11.1, -10.2]) globe('kitchen', x, -6.35, 0.95, 1.5, { r: 0.22 });
  for (const [x, z] of [[-14.6, -7.7], [-8.2, -7.5], [-8.2, -4.9], [-14.2, -4.9]]) spot('kitchen', x, z, 1.5, { c: WHITE });
  // ════════════════════════ dining room
  on('dining', -11, -0.75, 'rug', 0, 0, 6.6, 3.9, 'sheet_rug', 'rug_dark');
  on('dining', -11, -0.75, 'banquet', 0, 0, 4.5, 1.25);
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) on('dining', -11 + (i - 2) * 0.78, -0.75 + s * 0.98, 'dinechair', s < 0 ? 0 : PI, 0, 'velvet_gold');
  row('dining', [[-13.95, -0.75, PI / 2], [-8.05, -0.75, -PI / 2]], 'throne', 'velvet_gold');
  lustre('dining', -11, -0.75, 0.82, 2, 0.28, 3.6, { range: 7.5 });
  at('dining', 'n', -14.2, 'credenza', 0, 1.7, 1, null);
  at('dining', 'n', -14.2, 'giltmirror', 1.15, 1.1, 1.2);
  at('dining', 'n', -8.3, 'credenza', 0, 1.7, 0, null);
  at('dining', 'n', -8.3, 'painting', 1.3, 'pt_agave', 0.78, 1.2);
  at('dining', 's', -9.3, 'credenza', 0, 2.2, 0, null);
  at('dining', 's', -9.3, 'painting', 1.25, 'pt_sunset', 1.75, 1.05);
  for (const z of [-1.875, 0.625]) at('dining', 'w', z, 'drapes', 0, 1.75, 2.62, 'velvet_gold');
  for (const x of [-10.0, -6.75]) wall('dining', 's', x === -10.0 ? -11.4 : x, 1.8);
  // ════════════════════════ the office of the boss
  on('study', -11.7, 5.2, 'rug', 0, 0, 4.2, 3.2, 'zebra');
  on('study', -13.35, 5.15, 'bossdesk', PI / 2, 0, K(next('study'), -13.1, 1.15, 5.85, CANDLE, 0.8, { out: 60, in: 25, range: 3 }, 0.3));
  on('study', -14.6, 5.15, 'throne', PI / 2, 0, 'leather', 'gold', 1.45);
  row('study', [[-10.7, 4.35, -PI / 2 + 0.2], [-10.7, 6.0, -PI / 2 - 0.2]], 'chesterfield', 1.15);
  at('study', 'n', -9.6, 'library', 0, 5.0, ['books_a', 'books_d', 'books_b', 'books_c', 'binders'], 3);
  at('study', 'n', -15.3, 'strongbox', 0, true);
  at('study', 'w', 5.125, 'painting', 1.15, 'pt_boss', 0.95, 1.25);
  at('study', 'e', 3.75, 'gunrack', 0, 1.7);
  at('study', 's', -10.4, 'standlamp', 0, K(next('study'), -10.4, 1.4, 7.55, SOFT, 0.9, { out: 70, in: 30, range: 4 }, 0.4));
  move(0, -0.25);
  at('study', 's', -12.4, 'globe');
  move(0.5, -0.3);
  for (const x of [-13.625, -10.875, -8.125]) at('study', 's', x, 'drapes', 0, 1.75, 2.62, 'velvet_green');
  for (const [x, z] of [[-12.6, 3.6], [-8.6, 3.6], [-8.0, 6.3], [-14.6, 6.9]]) spot('study', x, z, 1.35);
  // ════════════════════════ the bar
  at('lounge', 's', 10.0, 'backbar', 0, 3.5, 'l_backbar');
  Lm('l_backbar', 10.0, 1.7, -4.35, CANDLE, 0.9);
  on('lounge', 10.0, -5.55, 'barfront', PI, 0, 3.5);
  row('lounge', [[8.75, -6.35, 0], [9.6, -6.35, 0.2], [10.45, -6.35, -0.15], [11.3, -6.35, 0]], 'barchair', 'velvet_green');
  for (const x of [8.9, 10.0, 11.1]) globe('lounge', x, -5.6, 0.85, 0.9, { r: 0.16, range: 5 });
  at('lounge', 'n', 10.75, 'neon', 1.75, 'l_neon');
  Lm('l_neon', 10.75, 2.0, -8.5, PINK, 0.8);
  on('lounge', 14.15, -7.95, 'grand', -PI / 2);
  on('lounge', 14.3, -5.15, 'cardtable');
  row('lounge', [[14.3, -6.2, 0], [15.3, -5.15, -PI / 2], [13.3, -5.0, PI / 2]], 'dinechair', 'velvet_green');
  on('lounge', 8.4, -8.3, 'chesterfield', 0, 0, 2.3);
  on('lounge', 8.4, -7.35, 'lowtable', 0, 0, 1.2, 0.6, 'marble_black', 1);
  spot('lounge', 14.3, -5.15, 1.6);
  spot('lounge', 14.4, -7.9, 1.6);
  spot('lounge', 8.4, -7.6, 1.2);
  for (const x of [8.375, 13.375]) at('lounge', 'n', x, 'drapes', 0, x < 10 ? 2.25 : 2.75, 2.62, 'velvet_gold');
  // ════════════════════════ service hall, cinema
  put('ironrail', 7.46, 0, -0.5, PI / 2, 4.0);
  put('ironrail', 8.2, 0, 1.54, 0, 1.4);
  at('service', 'w', -0.6, 'credenza', 0, 1.2, 0, null);
  at('service', 'w', -0.6, 'painting', 1.35, 'pt_skull', 0.72, 0.94);
  spot('service', 6.8, -2.6, 1.0);
  spot('service', 6.8, 0.9, 1.0);
  at('cinema', 'e', -0.65, 'cinescreen', 0.42, 3.7, 'l_film');
  K('l_film', 15.2, 1.4, -0.65, [1.0, 0.52, 0.34], 1.1, { dir: [-1, -0.1, 0], out: 76, in: 30, range: 6 }, 0.3);
  for (const x of [10.4, 12.5]) for (const z of [-1.95, -0.65, 0.65]) on('cinema', x, z, 'recliner', PI / 2);
  for (const z of [-1.3, 0.0]) on('cinema', 11.35, z, 'sideround', 0);
  at('cinema', 's', 11.4, 'painting', 1.1, 'pt_tiger', 1.0, 1.1);
  at('cinema', 's', 10.0, 'backshelf');
  for (const [x, z] of [[9.8, -2.7], [14.6, 1.2], [12.7, -2.9]]) spot('cinema', x, z, 0.55);
  // ════════════════════════ trophy room
  at('trophy', 'n', 10.5, 'aquarium', 0, 3.2, 'l_fish');
  K('l_fish', 10.5, 1.25, 2.95, SEA, 1.7, { dir: [0, -0.15, 1], out: 78, in: 40, range: 6.5 }, 0.3);
  [[8.6, 5.3, 1], [10.5, 5.3, 2], [12.4, 5.3, 0]].forEach(([x, z, w]) => on('trophy', x, z, 'vitrine', 0, 0, w, K(next('trophy'), x, 1.55, z, WHITE, 0.45, { out: 40, in: 20, range: 2.5 }, 0.3)));
  on('trophy', 14.95, 6.95, 'jaguar', -PI * 0.75);
  at('trophy', 'w', 3.9, 'painting', 1.0, 'pt_tiger', 1.25, 1.37);
  at('trophy', 'e', 5.9, 'painting', 1.15, 'pt_gold', 0.95, 1.2);
  on('trophy', 9.8, 7.2, 'ottoround', 0, 0, 'velvet_green', 0.9);
  on('trophy', 11.9, 7.2, 'ottoround', 0, 0, 'velvet_green', 0.9);
  for (const x of [8.125, 10.875, 13.625]) at('trophy', 's', x, 'drapes', 0, 1.75, 2.62, 'velvet_gold');
  for (const [x, z] of [[7.4, 4.3], [13.9, 4.0], [14.6, 6.6], [8.2, 6.6]]) spot('trophy', x, z, 1.3);
  // ════════════════════════ garage
  // a honeycomb of light tubes on the ceiling, it shows in the paint of the cars
  hexEdges().forEach(({ x, z, a }, i) => put('hextube', x, HEX.y, z, a, i % 14 ? undefined : 'l_garage' + ((i / 14) | 0)));
  [[18.0, 1.6], [18.0, 5.4], [20.9, 3.5], [23.6, 1.6], [23.6, 5.4]].forEach(([x, z], i) => K('l_garage' + i, x, 2.6, z, WHITE, 3.0, { dir: [0, -1, 0], out: 80, in: 30, range: 7.5 }, 0.16));
  at('garage', 'n', 20.0, 'toolchest');
  at('garage', 'n', 23.0, 'workrun', 0, 3.2);
  at('garage', 'e', 3.5, 'painting', 1.2, 'crest', 1.0, 1.0);
  at('garage', 'w', 1.2, 'closetsteel', 0, 2.4);
  at('garage', 'e', 7.2, 'tyres');
  move(-0.45, 0);
  // ════════════════════════ upstairs: landings
  at('whall', 'w', 0.75, 'credenza', 0, 1.2, 1, null);
  at('whall', 'w', 0.75, 'giltmirror', 1.15, 0.85, 1.2);
  spot('whall', -7, -2.2, 1.0);
  spot('whall', -7, 0.9, 1.0);
  at('ehall', 'e', 0.9, 'credenza', 0, 1.2, 0, null);
  at('ehall', 'e', 0.9, 'painting', 1.35, 'pt_agave', 0.7, 1.08);
  spot('ehall', 7, -2.2, 1.0);
  spot('ehall', 7, 0.9, 1.0);
  wall('gallery', 'w', -0.5, 1.8);
  wall('gallery', 'e', -0.5, 1.8);
  // ════════════════════════ master bedroom
  on('master', -10.6, -5.6, 'rug', 0, 0, 5.0, 3.0, 'sheet_rug', 'rug_dark');
  at('master', 's', -10.6, 'kingbed', 0, 2.2, 'velvet_gold', 'leather');
  at('master', 's', -12.42, 'bedside', 0, K(next('master'), -12.42, 4.0, -3.95, CANDLE, 0.9, { out: 75, in: 30, range: 4 }, 0.5));
  at('master', 's', -8.78, 'bedside', 0, K(next('master'), -8.78, 4.0, -3.95, CANDLE, 0.9, { out: 75, in: 30, range: 4 }, 0.5));
  lustre('master', -10.6, -6.6, 0.62, 2, 0.2, 2.6, { range: 7 });
  at('master', 'e', -6.3, 'dressmirror', 0, 'l_mirror1');
  Lm('l_mirror1', -6.6, 4.3, -6.3, SOFT, 0.45);
  on('master', -7.25, -6.3, 'ottoround', 0, 0, 'velvet_gold', 0.5);
  row('master', [[-15.0, -7.9, 0.9], [-13.3, -8.0, -0.7]], 'throne', 'velvet_green');
  on('master', -14.15, -7.2, 'sideround');
  at('master', 'w', -4.6, 'painting', 1.0, 'pt_gold', 1.0, 1.26);
  for (const x of [-13.875, -8.125]) at('master', 'n', x, 'drapes', 0, 1.75, 2.62, 'velvet_green');
  at('master', 'w', -6.375, 'drapes', 0, 1.75, 2.62, 'velvet_green');
  spot('master', -14.3, -5.2, 1.0);
  // ════════════════════════ bath, dressing room
  on('bath', -9.75, 0.95, 'tub', PI / 2);
  at('bath', 'n', -10.0, 'doublevanity', 0, 2.0, 'l_bath0');
  Lm('l_bath0', -10.0, 4.6, -3.1, WHITE, 0.6);
  at('bath', 'w', -1.35, 'toilet');
  at('bath', 's', -11.35, 'kentia', 0, 1.5, 'marble', 12);
  move(0, -0.35);
  spot('bath', -10.0, 0.6, 1.5, { c: WHITE });
  spot('bath', -10.6, -1.9, 1.2, { c: WHITE });
  at('dressing', 's', -14.0, 'closet', 0, 3.7, 1);
  at('dressing', 'e', -1.75, 'closet', 0, 2.5, 2);
  on('dressing', -14.35, -0.75, 'watchcase', 0, 0, 1.5);
  for (const [x, z] of [[-14.3, -0.7], [-14.0, -2.6]]) spot('dressing', x, z, 1.4);
  // ════════════════════════ guest room
  on('guest', -13.9, 4.2, 'rug', 0, 0, 3.6, 2.9, 'persian');
  at('guest', 'n', -13.95, 'kingbed', 0, 1.9, 'velvet_green', 'velvet_green');
  at('guest', 'n', -12.15, 'bedside', 0, K(next('guest'), -12.15, 4.0, 2.4, CANDLE, 0.9, { out: 75, in: 30, range: 4 }, 0.5));
  at('guest', 'e', 5.2, 'closet', 0, 2.5, 4);
  on('guest', -10.8, 6.9, 'chesterfield', PI, 0, 2.2);
  on('guest', -10.8, 5.75, 'lowtable', 0, 0, 1.2, 0.6, 'marble', 2);
  at('guest', 'n', -10.1, 'painting', 1.2, 'pt_waves', 1.3, 1.36);
  for (const x of [-13.625, -8.125]) at('guest', 's', x, 'drapes', 0, 1.75, 2.6, 'velvet_gold');
  for (const [x, z] of [[-10.8, 6.0], [-8.2, 3.8], [-14.2, 6.8]]) spot('guest', x, z, 1.2);
  // ════════════════════════ security, counting room
  at('cctv', 'n', 10.0, 'watchdesk', 0, 2.8, 'l_cctv');
  K('l_cctv', 10.0, 4.7, -3.0, [0.4, 0.95, 0.8], 1.0, { dir: [0, -0.3, 1], out: 76, in: 30, range: 5 }, 0.3);
  row('cctv', [[9.6, -1.95, PI + 0.2], [10.6, -1.9, PI - 0.3]], 'office');
  at('cctv', 's', 9.7, 'gunrack', 0, 1.9, false);
  at('cctv', 'e', -1.2, 'closetsteel', 0, 1.2);
  spot('cctv', 9.6, 0.8, 0.8);
  at('counting', 'n', 13.0, 'moneytable', 0, 1.6, 1);
  move(0, 0.42);
  on('counting', 14.5, -1.0, 'moneytable', PI / 2, 0, 2.0, 2);
  at('counting', 'n', 15.3, 'strongbox', 0, false, 1.6);
  at('counting', 's', 15.3, 'moneypallet', 0, 4);
  move(-0.1, -0.5);
  on('counting', 13.35, -0.9, 'office', PI / 2 + 0.3);
  at('counting', 's', 12.55, 'duffel');
  move(0.15, -0.25);
  spot('counting', 13.0, -2.3, 1.2, { c: WHITE });
  spot('counting', 14.5, -0.6, 1.4, { c: WHITE });
  // ════════════════════════ the daughter's rooms
  on('suite', 11.4, -6.2, 'rug', 0, 0, 3.4, 3.4, 'sheet_rug', 'rug_round');
  at('suite', 's', 11.4, 'kingbed', 0, 1.9, 'velvet_gold', 'fabric_linen', true);
  at('suite', 's', 9.75, 'bedside', 0, K(next('suite'), 9.75, 4.0, -3.95, SOFT, 0.9, { out: 75, in: 30, range: 4 }, 0.5), 'marble');
  at('suite', 's', 14.4, 'closet', 0, 2.6, 5);
  at('suite', 'w', -6.8, 'dressmirror', 0, 'l_mirror2');
  Lm('l_mirror2', 6.6, 4.3, -6.8, SOFT, 0.45);
  on('suite', 7.25, -6.8, 'ottoround', 0, 0, 'fabric_linen', 0.5);
  at('suite', 'n', 11.0, 'chesterfield', 0, 1.9, 'fabric_linen');
  move(0, 0.4);
  at('suite', 'n', 11.0, 'painting', 1.15, 'pt_skull', 0.95, 1.24);
  for (const x of [8.25, 13.5]) at('suite', 'n', x, 'drapes', 0, 2, 2.6, 'velvet_gold');
  lustre('suite', 11.4, -6.6, 0.55, 2, 0.2, 2.2, { range: 6.5 });
  spot('suite', 14.6, -5.6, 1.1);
  spot('suite', 7.6, -5.0, 0.9);
  // ════════════════════════ games room
  on('games', 9.3, 4.55, 'pool', 0);
  on('games', 13.1, 4.9, 'roulettetable', 0);
  row('games', [[12.7, 5.9, PI], [13.8, 5.95, PI - 0.2]], 'barchair', 'velvet_gold');
  at('games', 'w', 7.3, 'arcade', 0, '#plum', 'pt_skull');
  at('games', 'w', 6.45, 'arcade', 0, '#navy', 'pt_tiger');
  at('games', 'n', 10.6, 'backshelf');
  at('games', 'n', 9.3, 'painting', 1.2, 'pt_bull', 1.5, 1.0);
  at('games', 's', 11.0, 'chesterfield', 0, 2.3);
  move(0, -0.42);
  at('games', 'e', 7.4, 'cuerack');
  for (const x of [8.8, 9.8]) globe('games', x, 4.55, 0.95, 1.4, { r: 0.2 });
  for (const x of [12.5, 13.7]) globe('games', x, 4.9, 0.95, 1.4, { r: 0.2 });
  spot('games', 11.0, 7.0, 1.1);
  spot('games', 14.8, 6.4, 1.0);
  for (const x of [8.125, 13.625]) at('games', 's', x, 'drapes', 0, 1.75, 2.6, 'velvet_green');
  // ════════════════════════ cellar
  at('wine', 'n', 1.0, 'winewall', 0, 7.2, 2.35, null);
  at('wine', 's', 1.6, 'winewall', 0, 6.0, 2.35, null);
  at('wine', 'w', -0.75, 'cask', 0, 3);
  row('wine', [[0.2, -0.75, 0], [3.0, -0.75, 0.6]], 'barreltable');
  for (const x of [-1.6, 0.2, 3.0]) globe('wine', x, -0.75, 0.55, 1.5, { r: 0.17, range: 6 });
  spot('chall', 6.8, -2.6, 1.0);
  spot('chall', 6.8, 0.8, 1.0);
  at('chall', 'w', 1.2, 'painting', 1.2, 'plan', 0.9, 0.62);
  // the door of the vault stands open: somebody was just in there
  put('vaultleaf', 9.12, -3, -1.92, -0.25, 1.2);
  at('vault', 'e', -1.6, 'vaultrack', 0, 2.6, 'gold', 1);
  at('vault', 'e', 0.95, 'vaultrack', 0, 1.8, 'cash', 2);
  at('vault', 'n', 11.6, 'vaultrack', 0, 2.8, 'cash', 3);
  at('vault', 's', 10.75, 'vaultrack', 0, 2.6, 'goods', 4);
  on('vault', 14.3, 0.7, 'moneypallet', 0.04, 0, 6);
  on('vault', 10.0, -0.6, 'moneypallet', PI / 2, 0, 5);
  for (const [x, z] of [[11.0, -1.6], [13.6, -1.0], [11.6, 0.8]]) spot('vault', x, z, 1.7, { c: TUBE });
  on('lab', 8.7, 6.0, 'packtable', 0, 0, 2.4, 1);
  on('lab', 8.7, 6.95, 'packtable', PI, 0, 2.4, 2, false);
  on('lab', 12.6, 6.0, 'packtable', 0, 0, 2.4, 3);
  on('lab', 12.6, 6.95, 'packtable', PI, 0, 2.4, 4, false);
  at('lab', 'e', 5.0, 'vaultrack', 0, 2.6, 'goods', 5);
  at('lab', 'n', 10.2, 'vaultrack', 0, 3.2, 'goods', 6);
  at('lab', 'e', 2.85, 'drumsblue', 0, 1);
  move(-0.4, 0);
  at('lab', 'n', 14.5, 'drumsblue', 0, 2);
  move(0, 0.36);
  row('lab', [[8.2, 5.1, 0], [12.4, 5.05, 0.3]], 'stool');
  for (const [x, z] of [[8.7, 4.6], [12.6, 4.4], [8.7, 6.6], [12.6, 6.6]]) on('lab', x, z, 'tubelight', 0, 2.748, K(next('lab'), x, -0.35, z, TUBE, 2.0, { dir: [0, -1, 0], out: 74, in: 25, range: 7 }, 0.1));
  on('plant', 12.6, -7.9, 'poolfilter', 0, 0, 3);
  on('plant', 7.0, -8.1, 'pallet', 0.1);
  at('plant', 'e', -5.0, 'drumsblue', 0, 2);
  move(-0.45, -0.4);
  at('plant', 'w', -5.8, 'fusebox', 1.3);
  at('plant', 'w', -7.0, 'shelving', 0, 1.6, 4, ['box', 'tin', 'toolsrow'], 31, 'metal', 0.42);
  at('plant', 'n', 8.4, 'boxes', 0, 3);
  move(0, 0.45);
  for (const [x, z] of [[8.4, -6.2], [13.4, -5.6]]) on('plant', x, z, 'tubelight', 0, 2.748, K(next('plant'), x, -0.35, z, TUBE, 1.7, { dir: [0, -1, 0], out: 74, in: 25, range: 7 }, 0.1));
  for (const z of [-11.5, -15.5, -19.3]) {
    const p = at('tunnel', 'e', z, 'cage', 2.05, 'l_tun' + z);
    K('l_tun' + z, p.pos[0] - 0.2, p.pos[1] + 0.1, z, CANDLE, 1.5, { dir: [-0.6, -0.8, 0], out: 78, in: 30, range: 6 }, 0.15);
  }
  at('tunnel', 'w', -13.4, 'crate', 0, 0.62, true);
  move(0.33, 0);
  at('tunnel', 'w', -17.6, 'crate', 0, 0.55);
  move(0.3, 0);
  // ════════════════════════ pool house
  put('ironrail', 11.54, 0, -22, PI / 2, 4.0);
  put('ironrail', 9.96, 0, -21.95, PI / 2, 3.9);
  put('ironrail', 10.75, 0, -19.96, 0, 1.5);
  on('cabana', 14.4, -24.6, 'divan', 0, 0, 2.6, 'fabric_linen', 0);
  on('cabana', 14.4, -23.3, 'lowtable', 0, 0, 1.2, 0.6, 'marble', 1);
  at('cabana', 'e', -20.2, 'backshelf');
  at('cabana', 'w', -20.4, 'kentia', 0, 1.9, 'terracotta', 21);
  move(0.4, 0);
  at('cabana', 'e', -25.2, 'painting', 1.2, 'pt_agave', 0.7, 1.08);
  for (const [x, z] of [[9.0, -22.4], [14.2, -24], [13.6, -20.8]]) spot('cabana', x, z, 1.4);
  // ════════════════════════ outside: the front
  for (const x of [-4.55, -1.95, 1.95, 4.55]) put('pillar', x, 0, 11.05, 0, 5.75, 0.56, 'travertine');
  for (const s of [-1, 1]) {
    put('lantern', s * 1.75, 2.1, 8.16, 0, K(next('front'), s * 1.75, 2.25, 8.5, CANDLE, 1.6, { dir: [0, -0.7, 0.7], out: 80, in: 30, range: 7 }, 0.2));
    put('urn', s * 1.85, 0, 8.75, 0, 0.95, 'travertine', 3 + s);
    put('urn', s * 5.9, 0, 11.0, 0, 1.0, 'travertine', 6 + s);
    put('lantern', s * 6.9, 2.3, 8.16, 0, K(next('front'), s * 6.9, 2.4, 8.5, CANDLE, 1.2, { dir: [0, -0.7, 0.7], out: 80, in: 30, range: 6.5 }, 0.2));
  }
  put('spot', 0, 5.75, 9.8, 0, K('l_portico', 0, 5.6, 9.8, CANDLE, 5, { dir: [0, -1, 0], out: 60, in: 25, range: 9 }, 0.1));
  for (const [x, z] of [[-6.2, 21.6], [6.2, 21.6], [-8.8, 13.6], [9.2, 13.0]]) put('lantern', x, 0, z, 0, K(next('drive'), x, 2.35, z, CANDLE, 2.4, { dir: [0, -1, 0], out: 80, in: 35, range: 8.5 }, 0.2), 2.3);
  put('fountain', 0, 0, 17.2, 0);
  for (const s of [-1, 1]) {
    put('irongate', s * 1.9, 0, 26.35, s < 0 ? 0.0 : PI);
    put('lantern', s * 4.1, 2.95, 26.2, 0, K(next('gate'), s * 4.1, 3.2, 25.9, CANDLE, 1.8, { dir: [0, -0.8, -0.5], out: 80, in: 35, range: 7 }, 0.2), 0.01);
  }
  // stone on the front: bands, a gable over the columns, light that climbs the wall
  const pieces = (a, b, f) => {
    const k = Math.ceil((b - a) / 4 - 1e-6),
      l = (b - a) / k;
    for (let i = 0; i < k; i++) f(a + l * (i + 0.5), l);
  };
  for (const [y, top] of [[2.86, false], [5.66, true]]) {
    for (const [a, b] of top ? [[-16.15, -5.2], [5.2, 16.15]] : [[-16.15, 16.15]]) pieces(a, b, (m, l) => put('band', m, y, 8.152, 0, l, top));
    for (const [a, b] of top ? [[-16.15, 16.15]] : [[-6, 16.15]]) pieces(a, b, (m, l) => put('band', m, y, -9.152, PI, l, top));
    pieces(top ? -9.15 : -9.1, 8.15, (m, l) => (top || m < -14 || m > -9 ? put('band', -16.152, y, m, -PI / 2, l, top) : 0));
    if (top) pieces(-9.15, 8.15, (m, l) => put('band', 16.152, y, m, PI / 2, l, top));
  }
  pieces(16.2, 26.15, (m, l) => put('band', m, 2.86, 8.152, 0, l, false));
  put('pediment', 0, 5.42, 11.52, 0);
  for (const [x, z] of [[-16, 8], [16, 8], [-16, -9], [16, -9], [-7, 8], [7, 8], [-7, -9], [7, -9]]) put('finial', x, 6.76, z, 0);
  for (const x of [-15.2, -12.25, -9.5, 9.5, 12.25]) put('uplight', x, 0, 9.0, 0, K(next('front'), x, 0.16, 8.95, CANDLE, 3.0, { dir: [0, 1, -0.16], out: 52, in: 12, range: 8.5 }, 0.1));
  for (const x of [-3.2, 3.2]) put('uplight', x, 0, 9.2, 0, K(next('front'), x, 0.16, 9.2, CANDLE, 3.4, { dir: [0, 1, -0.12], out: 50, in: 12, range: 9 }, 0.1));
  // garage, sides
  for (const x of [16.5, 21, 25.5]) put('lantern', x, 2.25, 8.16, 0, K(next('gar'), x, 2.35, 8.5, CANDLE, 1.1, { dir: [0, -0.7, 0.7], out: 80, in: 30, range: 6 }, 0.2));
  put('balustrade', 21, 3, 7.86, 0, 9.7);
  put('balustrade', 25.86, 3, 3.95, PI / 2, 7.7);
  put('balustrade', 20.1, 3, -0.86, 0, 7.9);
  put('ironrail', 24.27, 0, -3, -PI / 2, 5, 3);
  put('ironrail', 25.73, 0, -3, -PI / 2, 5, 3);
  for (const z of [2.2, 4.4]) put('sunbed', 18.4, 3, z, PI / 2);
  put('sunshade', 18.0, 3, 3.3, 0);
  put('patiotable', 22.6, 3, 4.6, 0);
  for (const [x, z, a] of [[22.6, 5.7, PI], [23.7, 4.6, -PI / 2], [21.5, 4.6, PI / 2]]) put('dinechair', x, 3, z, a, 'fabric_linen');
  // ════════════════════════ outside: terrace, pool, garden
  for (const x of [-15.7, -11.9, -9.6, -6.3]) put('pillar', x, 0, -11.25, 0, 2.75, 0.4, 'travertine');
  put('balustrade', -11, 3, -11.34, 0, 9.8);
  put('balustrade', -6.16, 3, -10.25, PI / 2, 2.2);
  put('ironrail', -18, 0, -10.98, 0, 5, 3);
  put('ironrail', -18, 0, -9.52, 0, 5, 3);
  put('patiotable', -14.4, 3, -10.3, 0);
  for (const [x, z, a] of [[-13.4, -10.3, -PI / 2], [-7.4, -10.3, -PI / 2]]) put('dinechair', x, 3, z, a, 'fabric_linen');
  for (const x of [-12.3, -5.4, 5.4, 11.0]) put('lantern', x, 2.2, -9.16, PI, K(next('terrace'), x, 2.3, -9.5, CANDLE, 1.5, { dir: [0, -0.7, -0.7], out: 80, in: 30, range: 7 }, 0.2));
  for (const z of [-22.4, -20.2, -18.0]) {
    put('sunbed', -9.6, 0, z, PI / 2);
    if (z < -18) put('sunshade', -9.3, 0, z + 1.1, 0);
  }
  put('cabanabed', -14.6, 0, -19.6, PI / 2);
  Lm('l_cabanabed', -14.6, 2.1, -19.6, CANDLE, 0.5);
  put('firepit', -12.6, 0, -14.4, 0, Lm('l_fire', -12.6, 0.95, -14.4, FIRE, 1.5));
  for (const [x, z, a] of [[-12.6, -16.3, 0], [-14.6, -14.4, PI / 2]]) put('divan', x, 0, z, a, 2.6, 'fabric_linen');
  put('patiotable', 13.6, 0, -13.4, 0);
  for (const [x, z, a] of [[13.6, -12.3, PI], [14.7, -13.4, -PI / 2], [12.5, -13.4, PI / 2], [13.6, -14.5, 0]]) put('dinechair', x, 0, z, a, 'fabric_linen');
  put('sunshade', 14.7, 0, -12.2, 0);
  put('bbq', 15.2, 0, -10.0, 0);
  for (const [x, z] of [[-6.9, -14.2], [6.9, -14.2], [-6.9, -24.8], [6.9, -24.8]]) put('urn', x, 0, z, 0, 1.0, 'travertine', x + z);
  for (const [x, z] of [[-7.2, -25.8], [7.2, -26.2], [-17.6, -14.5], [16.2, -16.6]]) put('lantern', x, 0, z, 0, K(next('garden'), x, 2.35, z, CANDLE, 2.2, { dir: [0, -1, 0], out: 80, in: 35, range: 8 }, 0.2), 2.3);
  for (const z of [-22.5, -19.5, -16.5]) for (const s of [-1, 1]) K(next('pool'), s * 5.7, -0.6, z, SEA, 2.4, { dir: [-s, -0.25, 0], out: 78, in: 40, range: 8 }, 0.3);
  put('lantern', 12.75, 2.1, -18.84, 0, K(next('garden'), 12.75, 2.2, -18.5, CANDLE, 1.2, { dir: [0, -0.7, 0.7], out: 80, in: 30, range: 6 }, 0.2));
  // statues and seats in the rose garden (west), crates in the service yard (east)
  put('jaguar', -23.5, 0, 0.5, PI / 2, 'travertine');
  put('stonebench', -27.2, 0, 0.5, PI / 2);
  put('stonebench', -21.0, 0, 9.4, PI, 2.0);
  for (const [x, z] of [[-21.0, 4.6], [-27.6, 9.6], [-22, -6]]) put('lantern', x, 0, z, 0, K(next('rose'), x, 2.35, z, CANDLE, 2.2, { dir: [0, -1, 0], out: 80, in: 35, range: 8 }, 0.2), 2.3);
  put('crate', 28.4, 0, 1.2, 0.2, 0.8, true);
  put('crate', 28.6, 0, 2.4, -0.1, 0.7);
  put('drumsblue', 28.1, 0, -2.4, 0.2, 4);
  put('pallet', 28.5, 0, 5.2, 0.1);
  put('lantern', 28.2, 0, 9.8, 0, K(next('rose'), 28.2, 2.35, 9.8, CANDLE, 2.0, { dir: [0, -1, 0], out: 80, in: 35, range: 8 }, 0.2), 2.3);
  put('lantern', 28.4, 0, -7.5, 0, K(next('rose'), 28.4, 2.35, -7.5, CANDLE, 2.0, { dir: [0, -1, 0], out: 80, in: 35, range: 8 }, 0.2), 2.3);
  // ════════════════════════ a cornice in every good room
  for (const r of rooms) {
    if (r.bare || r.level < 0 || ['garage', 'cabana', 'foyer', 'great', 'bath'].includes(r.id)) continue;
    const c = r.wall === 'panel_dark' || r.wall === 'velvet' ? 'wood_dark' : 'wood_white',
      y = r.min[1] + 2.748,
      w = r.max[0] - r.min[0],
      d = r.max[2] - r.min[2];
    const piece = (L, f) => {
      const k = Math.ceil(L / 4);
      for (let i = 0; i < k; i++) f(((i + 0.5) / k) * L, L / k);
    };
    piece(w - 0.2, (m, l) => {
      if (r.id !== 'gallery') put('cornice', r.min[0] + 0.1 + m, y, r.min[2] + 0.1, 0, l, c), put('cornice', r.min[0] + 0.1 + m, y, r.max[2] - 0.1, PI, l, c);
    });
    piece(d - 0.2, (m, l) => {
      put('cornice', r.min[0] + 0.1, y, r.min[2] + 0.1 + m, PI / 2, l, c), put('cornice', r.max[0] - 0.1, y, r.min[2] + 0.1 + m, -PI / 2, l, c);
    });
  }
  // ════════════════════════ where the goods may be: src/raid picks some of these
  stash('great', 'great', 0.0, 0.41, -5.68, 0, 'bricks');
  stash('dining', 'dining', -8.6, 0.85, 1.65, PI, 'bricks');
  stash('kitchen', 'kitchen', -10.0, 0.945, -6.5, 0.2, 'case');
  stash('study', 'study', -15.3, 0.68, 2.45, 0, 'bricks');
  stash('lounge', 'lounge', 8.74, 0.41, -7.35, PI / 2, 'bricks');
  stash('trophy', 'trophy', 11.9, 0.44, 7.2, 0.5, 'case');
  stash('garage', 'garage', 24.3, 0.93, -0.55, 0, 'duffel');
  stash('master', 'master', -10.6, 0.7, -5.4, 0.4, 'case');
  stash('dressing', 'dressing', -14.35, 0.95, -0.75, 0.2, 'bricks');
  stash('guest', 'guest', -9.6, 0, 3.0, 0.5, 'duffel');
  stash('counting', 'counting', 15.35, 0, -1.75, -PI / 2, 'duffel');
  stash('suite', 'suite', 14.7, 0, -7.4, -0.6, 'duffel');
  stash('games', 'games', 13.7, 0.84, 5.25, 0.3, 'bricks');
  stash('lab', 'lab', 15.2, 0, 7.15, -2.2, 'duffel');
  stash('vault', 'vault', 14.3, 0.98, 0.7, 0.1, 'case');
  stash('wine', 'wine', 3.0, 0.94, -0.75, 0.6, 'bricks');
  stash('plant', 'plant', 7.5, 0, -6.9, 0.5, 'duffel');
  stash('cabana', 'cabana', 14.72, 0.41, -23.3, PI / 2, 'bricks');
  stash('tunnel', 'tunnel', 11.3, 0, -10.4, 1.2, 'duffel');
  finish({
    leaf: o => (/^door_(front|great_[wne])/.test(o.id) ? null : /^door_(kitchen_n|master_terrace|deck|garage_n|cabana)/.test(o.id) ? 'door_iron' : /vault$/.test(o.id) ? null : 'door_salon'),
    signs: {},
    hallway: /hall|foyer|gallery|service|great/,
    skirt: r => (r.level < 0 || /garage|cabana|bath/.test(r.id) || /panel|velvet/.test(r.wall) ? null : 'wood_white'),
  });
  // the front doors, two and a half metres high, stand open inwards
  for (const s of [-1, 1]) put('portal', s * 1.25, 0, 7.8, s < 0 ? PI / 2 : PI / 2, s);
  return { props, lamps };
}
