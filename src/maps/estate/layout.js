// Villa Dorada: a cartel boss's house above the sea. White stucco, two floors round a tall hall and a tall living room, a cellar with what pays for all
// of it, a passage from there to the pool house. An original map. Pure data, no three.js.
//
// x runs east, z runs south (to the gate), north is the sea, 1 = 1 metre. Walls stand on a half metre grid, or the light would leak through them.
import { R, maker } from '../build.js';
import { furnish } from './props.js';
const SW = 'stucco', // outside
  MB = 'marble',
  PQ = 'parquet';
// ───────────────────────── rooms
export const rooms = [
  R('chall', 'Cellar Hall', -1, 6, -3.5, 9, 2, 'plaster', 'travertine', 'ceiling'),
  R('wine', 'Wine Cellar', -1, -4, -3.5, 6, 2, 'stone_wall', 'terracotta', 'beams'),
  R('vault', 'Vault', -1, 9, -3.5, 16, 2, 'steel_wall', 'concrete_floor', 'ceiling'),
  R('lab', 'Packing Room', -1, 6, 2, 16, 8, 'tile_white', 'concrete_floor', 'ceiling'),
  R('plant', 'Pool Plant', -1, 6, -9, 16, -3.5, 'plaster', 'concrete_floor', 'ceiling'),
  R('tunnel', 'Passage', -1, 10, -24, 12, -9, 'concrete', 'concrete_floor', 'concrete'),
  // ground floor
  R('foyer', 'Entrance Hall', 0, -6, -1, 6, 8, 'wainscot', 'marble_star', 'ceiling', { tall: true }),
  R('great', 'Great Room', 0, -6, -9, 6, -1, 'wainscot', MB, 'coffer', { tall: true }),
  R('kitchen', 'Kitchen', 0, -16, -9, -6, -3.5, 'tile_white', MB),
  R('dining', 'Dining Room', 0, -16, -3.5, -6, 2, 'damask', PQ),
  R('study', "The Boss's Office", 0, -16, 2, -6, 8, 'panel_dark', PQ, 'beams'),
  R('lounge', 'Bar', 0, 6, -9, 16, -3.5, 'velvet', 'marble_black'),
  R('service', 'Service Hall', 0, 6, -3.5, 9, 2, 'plaster', 'travertine'),
  R('cinema', 'Cinema', 0, 9, -3.5, 16, 2, 'velvet', 'carpet'),
  R('trophy', 'Trophy Room', 0, 6, 2, 16, 8, 'panel_dark', PQ, 'beams'),
  R('garage', 'Garage', 0, 16, -1, 26, 8, 'plaster', 'epoxy'),
  R('cabana', 'Pool House', 0, 8, -26, 16, -19, 'plaster', 'travertine', 'beams'),
  // upstairs
  R('gallery', 'Gallery', 1, -6, -1, 6, 1.5, 'wainscot', MB, 'ceiling'),
  R('foyer_up', 'Entrance Hall', 1, -6, 1.5, 6, 8, 'wainscot', MB, 'ceiling', { bare: true, tall: true }),
  R('great_up', 'Great Room', 1, -6, -9, 6, -1, 'wainscot', MB, 'coffer', { bare: true, tall: true }),
  R('whall', 'West Landing', 1, -8, -3.5, -6, 2, 'wainscot', PQ),
  R('master', 'Master Bedroom', 1, -16, -9, -6, -3.5, 'damask', PQ, 'coffer'),
  R('bath', 'Master Bath', 1, -12, -3.5, -8, 2, MB, 'marble_black'),
  R('dressing', 'Dressing Room', 1, -16, -3.5, -12, 2, 'panel_dark', 'carpet'),
  R('guest', 'Guest Room', 1, -16, 2, -6, 8, 'plaster', PQ),
  R('ehall', 'East Landing', 1, 6, -3.5, 8, 2, 'wainscot', PQ),
  R('cctv', 'Security', 1, 8, -3.5, 12, 2, 'plaster', 'carpet'),
  R('counting', 'Counting Room', 1, 12, -3.5, 16, 2, 'plaster', PQ),
  R('suite', "The Daughter's Suite", 1, 6, -9, 16, -3.5, 'blush', PQ),
  R('games', 'Games Room', 1, 6, 2, 16, 8, 'emerald', PQ, 'beams'),
];
const { panels, glass, hatches, wall, floors, door, arch, win } = maker(rooms),
  ext = 'exterior',
  con = 'concrete',
  out = SW,
  E = { type: ext, out };
// ───────────────────────── GROUND FLOOR, outside. South front, to the gate
wall('x', 0, 8, -16, 16, {
  ...E,
  ops: [
    win('win_study_s1', -14.5, 1.75, 0.5, 1.75),
    win('win_study_s2', -11.75, 1.75, 0.5, 1.75),
    win('win_study_s3', -9, 1.75, 0.5, 1.75),
    win('win_foyer_w', -4.5, 1.5, 0.25, 2.25),
    door('door_front', -1.25, 2.5, { h: 2.5 }),
    win('win_foyer_e', 3, 1.5, 0.25, 2.25),
    win('win_trophy_s1', 7.25, 1.75, 0.5, 1.75),
    win('win_trophy_s2', 10, 1.75, 0.5, 1.75),
    win('win_trophy_s3', 12.75, 1.75, 0.5, 1.75),
  ],
});
// north, to the terrace and the sea
wall('x', 0, -9, -16, 16, {
  ...E,
  ops: [
    win('win_kitchen_n1', -14.25, 2, 1, 1.25),
    door('door_kitchen_n', -11.25, 1.25),
    win('win_kitchen_n2', -9, 2, 1, 1.25),
    door('door_great_w', -4.5, 2, { h: 2.5 }),
    door('door_great_n', -1, 2, { h: 2.5 }),
    door('door_great_e', 2.5, 2, { h: 2.5 }),
    win('win_lounge_n1', 7.25, 2.25, 0.25, 2.25),
    win('win_lounge_n2', 12, 2.75, 0.25, 2.25),
  ],
});
wall('z', 0, -16, -9, 8, {
  ...E,
  ops: [
    win('win_kitchen_w', -7.25, 2, 1, 1.25),
    win('win_dining_w1', -2.75, 1.75, 0.25, 2.25),
    win('win_dining_w2', -0.25, 1.75, 0.25, 2.25),
    win('win_study_w1', 3, 1.5, 0.5, 1.75),
    win('win_study_w2', 5.75, 1.5, 0.5, 1.75),
  ],
});
wall('z', 0, 16, -9, -1, { ...E, ops: [win('win_lounge_e', -7.25, 2, 0.5, 1.75)] });
wall('z', 0, 16, -1, 8, { ...E, id: 'gar_w', ops: [door('door_trophy_garage', 3.25, 1.25)] });
// the garage: a wing of its own, a sun deck on it
const gdoor = (id, a, b) => {
  wall('x', 0, 8, a, b, { id, type: 'soft', h: 2.5, A: 'garage_door', B: 'garage_door' });
  wall('x', 0, 8, a, b, { id: id + '_head', ...E, y: 2.5, h: 0.5 });
};
wall('x', 0, 8, 16, 17, { ...E, id: 'gar_s1' });
gdoor('gdoor_w', 17, 20.5);
wall('x', 0, 8, 20.5, 21.5, { ...E, id: 'gar_s2' });
gdoor('gdoor_e', 21.5, 25);
wall('x', 0, 8, 25, 26, { ...E, id: 'gar_s3' });
wall('x', 0, -1, 16, 26, { ...E, id: 'gar_n', ops: [door('door_garage_n', 17.5, 1.25), win('win_garage_n', 21, 2.5, 1.25, 1)] });
wall('z', 0, 26, -1, 8, { ...E, id: 'gar_e', ops: [win('win_garage_e1', 0.5, 2, 1.25, 1), win('win_garage_e2', 4.5, 2, 1.25, 1)] });
// inside
wall('z', 0, -6, -9, 8, {
  h: 3,
  ops: [arch('arch_kitchen', -7.25, 2, 2.5), arch('arch_dining', -2.5, 1.5, 2.5), door('door_foyer_dining', 0.25, 1.25), door('door_study', 5.75, 1.5)],
});
wall('z', 0, 6, -9, 8, {
  h: 3,
  ops: [arch('arch_lounge', -7.25, 2, 2.5), door('door_great_service', -2.5, 1), door('door_foyer_service', 0.25, 1.25), door('door_trophy', 5.75, 1.5)],
});
wall('x', 0, -1, -6, -4, { id: 'spine_w', h: 3 }); // between the hall and the great room only two piers: one looks from the front door to the sea
wall('x', 0, -1, 4, 6, { id: 'spine_e', h: 3 });
wall('x', 0, -3.5, -16, -6, { ops: [door('door_kitchen_dining', -12, 1.5)] });
wall('x', 0, 2, -16, -6, { ops: [door('door_dining_study', -14, 1.25)] });
wall('x', 0, -3.5, 6, 16, { ops: [door('door_lounge_service', 7, 1), door('door_lounge_cinema', 12, 1.5)] });
wall('x', 0, 2, 6, 16, { ops: [door('door_service_trophy', 6.25, 1), door('door_cinema_trophy', 13.75, 1.25)] });
wall('z', 0, 9, -3.5, 2, { ops: [door('door_cinema', -3.25, 1)] });
// ───────────────────────── UPPER FLOOR, outside
wall('x', 1, 8, -16, 16, {
  ...E,
  ops: [
    win('win_guest_s1', -14.5, 1.75, 0.75, 1.75),
    win('win_guest_s2', -9, 1.75, 0.75, 1.75),
    win('win_hall_s1', -4.5, 1.5, 0.25, 2.25, { high: true }),
    win('win_hall_s2', -1.25, 2.5, 0.25, 2.25, { high: true }),
    win('win_hall_s3', 3, 1.5, 0.25, 2.25, { high: true }),
    win('win_games_s1', 7.25, 1.75, 0.75, 1.75),
    win('win_games_s2', 12.75, 1.75, 0.75, 1.75),
  ],
});
wall('x', 1, -9, -16, 16, {
  ...E,
  ops: [
    win('win_master_n1', -14.75, 1.75, 0.25, 2.25),
    door('door_master_terrace', -11.75, 1.5),
    win('win_master_n2', -9, 1.75, 0.25, 2.25),
    win('win_great_n1', -4.5, 2, 0.25, 2.25, { high: true }),
    win('win_great_n2', -1, 2, 0.25, 2.25, { high: true }),
    win('win_great_n3', 2.5, 2, 0.25, 2.25, { high: true }),
    win('win_suite_n1', 7.25, 2, 0.75, 1.75),
    win('win_suite_n2', 12.5, 2, 0.75, 1.75),
  ],
});
wall('z', 1, -16, -9, 8, { ...E, ops: [win('win_master_w', -7.25, 1.75, 0.75, 1.75), win('win_dressing_w', -1.5, 1, 1, 1), win('win_guest_w', 4, 1.75, 0.75, 1.75)] });
wall('z', 1, 16, -9, 8, { ...E, ops: [win('win_suite_e', -7.25, 1.75, 0.75, 1.75), win('win_counting_e', -1.5, 1, 1, 1), door('door_deck', 5.5, 1.25), win('win_games_e', 2.75, 1.5, 0.75, 1.75)] });
// inside
wall('z', 1, -6, -9, 8, { id: 'z1_w', ops: [door('door_whall', 0, 1.25)] });
wall('z', 1, 6, -9, 8, { id: 'z1_e', ops: [door('door_ehall', 0, 1.25)] });
wall('x', 1, -3.5, -16, -6, { ops: [door('door_master', -7.75, 1.25), door('door_master_dressing', -14.75, 1.25)] });
wall('x', 1, 2, -16, -6, { ops: [door('door_guest', -7.75, 1.25)] });
wall('z', 1, -8, -3.5, 2, { ops: [door('door_bath', -2, 1)] });
wall('z', 1, -12, -3.5, 2, { ops: [door('door_dressing_bath', 0, 1)] });
wall('x', 1, -3.5, 6, 16, { ops: [door('door_suite', 6.5, 1.25)] });
wall('x', 1, 2, 6, 16, { ops: [door('door_games', 6.5, 1.25), door('door_counting_games', 13.5, 1)] });
wall('z', 1, 8, -3.5, 2, { ops: [door('door_cctv', -1.5, 1)] });
wall('z', 1, 12, -3.5, 2, { ops: [door('door_counting', 0, 1)] });
// ───────────────────────── CELLAR
const C = { type: con, out: con };
wall('x', -1, -9, 6, 10, { ...C, id: 'c_n1' });
wall('x', -1, -9, 10, 12, { id: 'c_n2', A: 'plaster', B: 'concrete', ops: [door('door_passage', 10.5, 1)] });
wall('x', -1, -9, 12, 16, { ...C, id: 'c_n3' });
wall('x', -1, 8, 6, 16, { ...C, id: 'c_s' });
wall('z', -1, 16, -9, 8, { ...C, id: 'c_e' });
wall('z', -1, 6, -9, -3.5, { ...C, id: 'c_w1' });
wall('z', -1, 6, 2, 8, { ...C, id: 'c_w2' });
wall('z', -1, -4, -3.5, 2, { ...C, id: 'c_wine_w' });
wall('x', -1, -3.5, -4, 6, { ...C, id: 'c_wine_n' });
wall('x', -1, 2, -4, 6, { ...C, id: 'c_wine_s' });
wall('z', -1, 6, -3.5, 2, { id: 'c_wine', ops: [arch('arch_wine', -1.5, 1.25, 2.25)] });
wall('x', -1, -3.5, 6, 16, { id: 'c_x1', ops: [door('door_plant', 6.5, 1), door('door_plant_vault', 13.5, 1)] });
wall('x', -1, 2, 6, 16, { id: 'c_x2', ops: [door('door_lab', 6.5, 1), door('door_vault_lab', 12.5, 1)] });
wall('z', -1, 9, -3.5, 2, { id: 'c_z1', ops: [door('door_vault', -3.25, 1.25)] });
wall('z', -1, 10, -24, -9, { ...C, id: 'tun_w' });
wall('z', -1, 12, -24, -9, { ...C, id: 'tun_e' });
wall('x', -1, -24, 10, 12, { ...C, id: 'tun_n' });
// ───────────────────────── POOL HOUSE
wall('x', 0, -19, 8, 16, { ...E, id: 'cab_s', ops: [door('door_cabana_s', 13.25, 1.5), win('win_cabana_s', 8.75, 1.75, 0.75, 1.5)] });
wall('z', 0, 8, -26, -19, { ...E, id: 'cab_w', ops: [arch('arch_cabana', -24.5, 3, 2.5)] });
wall('x', 0, -26, 8, 16, { ...E, id: 'cab_n', ops: [win('win_cabana_n1', 9, 2, 0.5, 1.75), win('win_cabana_n2', 13, 2, 0.5, 1.75)] });
wall('z', 0, 16, -26, -19, { ...E, id: 'cab_e', ops: [door('door_cabana_e', -22.5, 1.25)] });
// ───────────────────────── THE POOL, sunk into the terrace
export const pool = { x0: -6, x1: 6, z0: -24, z1: -15, y: -1.25, water: -0.14 };
const PW = { type: con, y: pool.y, h: -pool.y, A: 'mosaic', B: 'mosaic' };
wall('x', -1.5, pool.z0, pool.x0, pool.x1, { ...PW, id: 'pool_n' });
wall('x', -1.5, pool.z1, pool.x0, pool.x1, { ...PW, id: 'pool_s' });
wall('z', -1.5, pool.x0, pool.z0, pool.z1, { ...PW, id: 'pool_w' });
wall('z', -1.5, pool.x1, pool.z0, pool.z1, { ...PW, id: 'pool_e' });
// ───────────────────────── FLOORS
const flight = [7.5, -2.5, 9, 1.5], // down to the cellar
  well = [10, -24, 11.5, -20], // up into the pool house
  N = { noHatch: true };
hatches.push(['hatch_trophy', 0, 13.5, 5.25], ['hatch_lounge', 0, 10.25, -8.5], ['hatch_guest', 1, -12.5, 3.5], ['hatch_suite', 1, 13.75, -8], ['hatch_games', 1, 9.75, 6]);
floors(-1, -3, 'ground', 6, -9, 16, 8, null, N);
floors(-1, -3, 'ground', -4, -3.5, 6, 2, null, N);
floors(-1, -3, 'ground', 10, -24, 12, -9, null, N);
floors(-1.5, pool.y, 'ground', pool.x0, pool.z0, pool.x1, pool.z1, null, { B: 'mosaic', A: con, ...N });
floors(0, 0, 'ground', -16, -9, 6, -3.5, null, N);
floors(0, 0, 'ground', -16, -3.5, -4, 2, null, N);
floors(0, 0, 'ground', -16, 2, 6, 8, null, N);
floors(0, 0, 'floor', -4, -3.5, 6, 2, null, N);
floors(0, 0, 'floor', 6, -9, 16, 8, flight);
floors(0, 0, 'ground', 16, -1, 26, 8, null, N);
floors(0, 0, 'ground', 8, -26, 16, -24, null, N);
floors(0, 0, 'ground', 8, -24, 10, -19, null, N);
floors(0, 0, 'ground', 12, -24, 16, -19, null, N);
floors(0, 0, 'floor', 10, -24, 12, -19, well, N);
floors(0, 0, 'floor', 10, -19, 12, -9, null, { A: 'concrete', B: 'paving', ...N }); // the terrace over the passage
floors(1, 3, 'floor', -16, -9, -6, 8, null);
floors(1, 3, 'floor', 6, -9, 16, 8, null);
floors(1, 3, 'floor', -6, -1, 6, 1.5, null, { A: 'ceiling', ...N });
floors(1, 3, 'floor', 16, -1, 26, 8, null, { A: 'ceiling', B: 'travertine', ...N }); // the sun deck
floors(1.5, 3, 'floor', -16, -11.5, -6, -9, null, { A: 'stucco', B: 'travertine', ...N }); // the terrace of the master bedroom
floors(1.5, 3, 'roof', 8, -26, 16, -19, null, { A: 'beams', B: 'roof_flat', ...N });
floors(2, 6, 'roof', -16, -9, -6, 8, null, { A: 'ceiling', B: 'roof_flat', split: [[-16, -3.5, -6, 2]], ...N });
floors(2, 6, 'roof', 6, -9, 16, 8, null, { A: 'ceiling', B: 'roof_flat', split: [[6, -3.5, 16, 2]], ...N });
floors(2, 6, 'roof', -6, -9, 6, 8, null, { A: 'coffer', B: 'roof_flat', split: [[-6, -9, 6, -1]], ...N }); // over the two high halls
floors(2.5, 6, 'roof', -5, 8, 5, 11.5, null, { A: 'coffer', B: 'roof_flat', ...N }); // on the columns of the front
// parapets
const cap = (axis, c, a, b, id, y = 6, h = 0.75) => wall(axis, 2, c, a, b, { ...E, id, y, h, A: out, B: out });
cap('x', 8, -16, 16, 'top_s');
cap('x', -9, -16, 16, 'top_n');
cap('z', -16, -9, 8, 'top_w');
cap('z', 16, -9, 8, 'top_e');
// ───────────────────────── STAIRS
const stairs = [
  { id: 'grand_w', from: [-5, 0, 5.5], to: [-5, 3, 1.5], w: 1.75, dir: [0, -1], mat: 'marble', cast: true },
  { id: 'grand_e', from: [5, 0, 5.5], to: [5, 3, 1.5], w: 1.75, dir: [0, -1], mat: 'marble', cast: true },
  { id: 'lower', from: [8.25, -3, 1.5], to: [8.25, 0, -2.5], w: 1.5, dir: [0, -1], mat: 'travertine', cast: true },
  { id: 'passage', from: [10.75, -3, -20], to: [10.75, 0, -24], w: 1.5, dir: [0, -1], mat: 'travertine', cast: true },
  { id: 'terrace', from: [-20, 0, -10.25], to: [-16, 3, -10.25], w: 1.5, dir: [1, 0], mat: 'travertine', cast: true, out: true },
  { id: 'deck', from: [25, 0, -5], to: [25, 3, -1], w: 1.5, dir: [0, 1], mat: 'travertine', cast: true, out: true },
  { id: 'pool', from: [-4, pool.y, -16.75], to: [-4, 0, -15], w: 3, dir: [0, 1], mat: 'travertine', cast: true, out: true },
];
// ───────────────────────── the edge of the ground
export const edge = { x0: -31, x1: 31, z0: -29, z1: 27 };
const S = (id, x0, y0, z0, x1, y1, z1, surface = 'concrete') => ({ id, min: [x0, y0, z0], max: [x1, y1, z1], surface }),
  solids = [
    S('bound_w', edge.x0 - 0.5, 0, edge.z0 - 0.5, edge.x0, 3.2, edge.z1 + 0.5),
    S('bound_e', edge.x1, 0, edge.z0 - 0.5, edge.x1 + 0.5, 3.2, edge.z1 + 0.5),
    S('bound_s', edge.x0 - 0.5, 0, edge.z1, edge.x1 + 0.5, 3.2, edge.z1 + 0.5),
    S('bound_n', edge.x0, 0, edge.z0 - 0.4, edge.x1, 1.05, edge.z0), // the balustrade above the cliff: nothing to stand on behind it
  ];
// ───────────────────────── SITES / SPAWNS
const sites = [
  {
    id: 'great',
    name: 'Great Room & Entrance Hall',
    rooms: ['great', 'foyer'],
    level: 0,
    plant: [
      [0, 0, -7.4],
      [2.7, 0, 4.4],
    ],
    defend: [[-5, 0, -7.75], [4.75, 0, -7.75], [-5.2, 0, -2], [5.2, 0, -2], [-3, 0, 6.9], [3, 0, 6.9], [-7.5, 0, 6.5], [7.5, 0, 6.5]],
  },
  {
    id: 'master',
    name: 'Master Bedroom & Dressing Room',
    rooms: ['master', 'dressing'],
    level: 1,
    plant: [
      [-13.2, 3, -5.6],
      [-13, 3, 0.6],
    ],
    defend: [[-15, 3, -8], [-7, 3, -8], [-15.2, 3, -4.5], [-12.6, 3, -2.8], [-15.2, 3, 1.2], [-9, 3, -1], [-7, 3, 0], [-7, 3, 5]],
  },
  {
    id: 'cellar',
    name: 'Packing Room & Vault',
    rooms: ['lab', 'vault'],
    level: -1,
    plant: [
      [11.4, -3, 4.4],
      [12.4, -3, -0.9],
    ],
    defend: [[15.2, -3, 7.2], [7, -3, 7.2], [15.2, -3, 2.9], [15.2, -3, -2.8], [9.8, -3, -2.8], [15.2, -3, 1.2], [8.3, -3, 0], [7, -3, -8]],
  },
];
const PI = Math.PI,
  spawns = {
    attack: [
      { name: 'Main Gate', pos: [0, 0, 24.5], yaw: 0 },
      { name: 'Rose Garden', pos: [-28.5, 0, 6], yaw: -PI / 2 },
      { name: 'Service Yard', pos: [29, 0, 13], yaw: PI / 2 },
      { name: 'Cliff Path', pos: [-13.5, 0, -27], yaw: PI },
    ],
    defend: [
      { pos: [0, 0, 1.2], yaw: 0 },
      { pos: [-3, 0, -3], yaw: 0 },
      { pos: [3, 0, -3], yaw: PI },
      { pos: [-8, 0, -1], yaw: 0 },
      { pos: [8, 0, 4], yaw: 0 },
    ],
  },
  drone = [
    { pos: [0, 0, 13.5], yaw: 0 },
    { pos: [-20, 0, 2], yaw: -PI / 2 },
    { pos: [20, 0, -8], yaw: PI / 2 },
    { pos: [0, 0, -12.5], yaw: PI },
  ];
for (const h of hatches) if (!panels.some(p => p.openings.some(o => o.id === h[0]))) console.error('hatch across a joint: ' + h[0]);
// cars: solid as far as walking and shooting goes, drawn by the yard. length, width, height of the body, height of the roof
export const cars = [
  { kind: 'super', c: [0.24, 0.002, 0.004], brake: [0.75, 0.42, 0.02], x: 18.75, z: 3.4, yaw: 0 },
  { kind: 'super', c: [0.006, 0.014, 0.045], brake: [0.7, 0.02, 0.02], wing: true, x: 23.2, z: 3.4, yaw: 0 },
  { kind: 'suv', c: [0.006, 0.006, 0.007], brake: [0.2, 0.2, 0.2], x: -8.4, z: 17.6, yaw: 0.5 },
  { kind: 'suv', c: [0.006, 0.006, 0.007], brake: [0.2, 0.2, 0.2], x: 13.6, z: 12.2, yaw: Math.PI / 2 },
];
for (const [i, k] of cars.entries()) {
  const [L, W, H, T, a, b] = k.kind === 'suv' ? [4.9, 2.0, 1.18, 1.84, -2.2, 0.85] : [4.5, 2.0, 0.82, 1.16, -1.5, 0.75],
    s = Math.abs(Math.sin(k.yaw)),
    c = Math.abs(Math.cos(k.yaw)),
    // a car that stands askew is a row of smaller boxes
    n = s > 0.1 && c > 0.1 ? 5 : 1;
  for (let j = 0; j < n; j++) {
    const m = -L / 2 + (L * (j + 0.5)) / n,
      x = k.x + Math.sin(k.yaw) * m,
      z = k.z + Math.cos(k.yaw) * m,
      hx = (s * L) / n / 2 + (c * W) / 2,
      hz = (c * L) / n / 2 + (s * W) / 2,
      f = n > 1 ? 0.86 : 0.97;
    solids.push(S(`car${i}_${j}`, x - hx * f, 0, z - hz * f, x + hx * f, n > 1 && m > a && m < b ? T : H, z + hz * f, 'metal'));
  }
  if (n === 1) {
    const x = k.x + (Math.sin(k.yaw) * (a + b)) / 2,
      z = k.z + (Math.cos(k.yaw) * (a + b)) / 2,
      hx = (s * (b - a)) / 2 + c * W * 0.42,
      hz = (c * (b - a)) / 2 + s * W * 0.42;
    solids.push(S(`car${i}_top`, x - hx, H, z - hz, x + hx, T, z + hz, 'metal'));
  }
}
// the royal palms: a trunk to hide behind. [x, z, height]
export const palms = [
  [-12.5, 21.5, 9.5], [12.5, 20.5, 10], [-12.8, 12.6, 8.8], [-19.5, 17.5, 9.2], [20.5, 21, 9.8], [-27, 23, 9], [27, 23.5, 9.4],
  [-19, -20.5, 9.6], [-18.6, -26.5, 8.6], [19.2, -13, 9.4], [22.5, -21.5, 10], [-26, -14, 9.2], [27.4, -26, 8.8], [-7.9, -27.4, 8.2], [4.2, -27.5, 8.8],
];
for (const [i, [x, z]] of palms.entries()) solids.push(S('palm' + i, x - 0.17, 0, z - 0.17, x + 0.17, 7, z + 0.17, 'wood'));
for (const s of [-1, 1]) solids.push(S('gatepost' + s, s * 4.1 - 0.4, 0, 25.9, s * 4.1 + 0.4, 3.0, 26.7));
// hedges one cannot see over. [x, z, length, along x]
export const hedges = [
  [-10.2, 24.2, 11, true], [10.2, 24.2, 11, true], [-18.4, 9.2, 0.01, true],
  [-24.4, -3.2, 5.4, true], [-24.4, 4.4, 5.4, true], [-27.4, -9.6, 5.5, true], [-20.3, 12.6, 6, true], [-27.6, 13.6, 5, true],
  [18.2, 17.4, 8, true], [24.4, -9.6, 6, true], [17.6, -20.5, 5.5, false], [23.6, -15.4, 6, true],
].filter(h => h[2] > 0.1);
for (const [i, [x, z, l, ax]] of hedges.entries()) solids.push(S('hedge' + i, x - (ax ? l / 2 : 0.38), 0, z - (ax ? 0.38 : l / 2), x + (ax ? l / 2 : 0.38), 1.25, z + (ax ? 0.38 : l / 2), 'grass'));
export const bricks = []; // where the goods may be: filled by furnish(), see src/raid
const { props, lamps } = furnish({ rooms, stairs, panels, bricks });
export const layout = {
  name: 'Villa Dorada',
  terrain: 'grass',
  bounds: { min: [edge.x0, -3.25, edge.z0], max: [edge.x1, 10, edge.z1] },
  footprint: { min: [-16.15, -9.15], max: [26.15, 8.15] },
  groundHoles: [
    { min: [6, -9], max: [16, 8] },
    { min: [-4, -3.5], max: [6, 2] },
    { min: [10, -24], max: [12, -9] },
    { min: [pool.x0, pool.z0], max: [pool.x1, pool.z1] },
    { min: [-200, -200], max: [200, edge.z0 - 0.4] }, // the sea
  ],
  levels: [
    { id: -1, y: -3, h: 2.75 },
    { id: 0, y: 0, h: 2.75 },
    { id: 1, y: 3, h: 2.75 },
  ],
  panels,
  stairs,
  rooms,
  sites,
  spawns,
  lamps,
  props,
  glass,
  drone,
  solids,
  stashes: bricks,
  trim: { outside: ['trim_white', 'wood'], inside: ['trim_white', 'wood'], cap: 'travertine', lintel: 'travertine', inlay: 'marble_black' },
};
