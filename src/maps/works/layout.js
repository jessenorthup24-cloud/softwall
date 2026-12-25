// Calloway Works: a brass foundry of 1911 that still pours. A tall casting hall under a sawtooth roof, a wing of offices with a cellar beside it,
// a service tunnel under the hall. An original map. Pure data, no three.js.
//
// x runs east, z runs south (to the street), 1 = 1 metre. Walls stand on a half metre grid, or the light would leak through them.
import { R, FT, maker } from '../build.js';
import { furnish } from './props.js';
// ───────────────────────── rooms
export const rooms = [
  // cellar, under the east wing only
  R('comp', 'Compressor Room', -1, 3, -11, 8, -4.5, 'concrete', 'concrete_floor', 'ceiling_joist'),
  R('valve', 'Valve Room', -1, 3, -4.5, 8, -0.5, 'brick_in', 'concrete_floor', 'ceiling_joist'),
  R('bstair', 'Lower Stairs', -1, 3, -0.5, 8, 6, 'plaster_green', 'concrete_floor', 'ceiling_joist'),
  R('vault', 'Metal Store', -1, 3, 6, 8, 11, 'brick_in', 'concrete_floor', 'ceiling_joist'),
  R('bcorr', 'Lower Corridor', -1, 8, -11, 10, 11, 'plaster_green', 'concrete_floor', 'ceiling_joist'),
  R('boiler', 'Boiler Room', -1, 10, -11, 16, -3.5, 'brick_in', 'concrete_floor', 'ceiling_joist'),
  R('switch', 'Switch Room', -1, 10, -3.5, 16, 3, 'plaster_green', 'quarry', 'ceiling_joist'),
  R('cores', 'Core Store', -1, 10, 3, 16, 11, 'brick_in', 'concrete_floor', 'ceiling_joist'),
  R('tunnel', 'Service Tunnel', -1, -16, -3.5, 3, -1, 'concrete', 'concrete_floor', 'concrete'),
  // ground floor
  R('cast', 'Casting Hall', 0, -16, -11, 3, 4, 'brick_in', 'floor_cast', 'rafter', { tall: true }),
  R('dock', 'Loading Dock', 0, -16, 4, -7, 11, 'brick_in', 'concrete_floor', 'ceiling_joist'),
  R('fettle', 'Fettling Shop', 0, -7, 4, 3, 11, 'brick_in', 'floor_cast', 'ceiling_joist'),
  R('lockers', 'Locker Room', 0, 3, -11, 8, -4.5, 'plaster_green', 'quarry'),
  R('wash', 'Washroom', 0, 3, -4.5, 8, -0.5, 'tile_wall', 'quarry'),
  R('stairs', 'Stair Hall', 0, 3, -0.5, 8, 6, 'plaster_green', 'quarry'),
  R('time', 'Time Office', 0, 3, 6, 8, 11, 'board', 'lino'),
  R('corr', 'Corridor', 0, 8, -11, 10, 11, 'plaster_green', 'quarry'),
  R('canteen', 'Canteen', 0, 10, -11, 16, -3.5, 'plaster', 'lino'),
  R('lab', 'Laboratory', 0, 10, -3.5, 16, 3, 'tile_wall', 'lino'),
  R('office', 'General Office', 0, 10, 3, 16, 11, 'plaster', 'planks'),
  // upstairs
  R('walk_n', 'Gantry', 1, -16, -11, 3, -9, 'brick_in', 'checker', 'rafter'),
  R('walk_e', 'Gantry', 1, 1, -9, 3, 4, 'brick_in', 'checker', 'rafter'),
  R('hall_up', 'Casting Hall', 1, -16, -9, 1, 4, 'brick_in', 'floor_cast', 'rafter', { bare: true, tall: true }), // the air above the casting floor
  R('loft', 'Pattern Loft', 1, -16, 4, -7, 11, 'board', 'planks', 'ceiling_joist'),
  R('draw', 'Drawing Office', 1, -7, 4, 3, 11, 'plaster', 'planks'),
  R('archive', 'Archive', 1, 3, -11, 8, -4.5, 'plaster', 'planks'),
  R('tea', 'Tea Room', 1, 3, -4.5, 8, -0.5, 'tile_wall', 'lino'),
  R('landing', 'Landing', 1, 3, -0.5, 8, 6, 'plaster_green', 'lino'),
  R('clerks', 'Clerks Office', 1, 3, 6, 8, 11, 'plaster', 'lino'),
  R('corr1', 'Upper Corridor', 1, 8, -11, 10, 11, 'plaster_green', 'lino'),
  R('board', 'Board Room', 1, 10, -11, 16, -3.5, 'panel', 'planks'),
  R('accounts', 'Accounts Office', 1, 10, -3.5, 16, 3, 'plaster', 'lino'),
  R('manager', 'Managers Office', 1, 10, 3, 16, 11, 'panel', 'planks'),
];
const { panels, glass, wall, floors, hatches, door, arch, win } = maker(rooms),
  ext = 'exterior',
  con = 'concrete',
  out = 'brick';
// ───────────────────────── GROUND FLOOR. South front, on the street
const shutter = (id, a, b, c) => {
  wall('x', 0, c, a, b, { id, type: 'soft', h: 2.5, A: 'shutter', B: 'shutter' });
  wall('x', 0, c, a, b, { id: id + '_head', type: ext, y: 2.5, h: 0.5 });
};
wall('x', 0, 11, -16, -15, { type: ext, out });
shutter('shutter_w', -15, -12, 11);
wall('x', 0, 11, -12, -11, { type: ext, out });
shutter('shutter_e', -11, -8, 11);
wall('x', 0, 11, -8, 16, {
  type: ext,
  out,
  ops: [
    win('win_fettle_s1', -5.75, 3, 1, 1.5),
    win('win_fettle_s2', -1.75, 3, 1, 1.5),
    win('win_time_s', 4.5, 2, 1, 1.25),
    door('door_front', 8.25, 1.5),
    win('win_office_s1', 11, 1.75, 0.75, 1.5),
    win('win_office_s2', 13.5, 1.75, 0.75, 1.5),
  ],
});
// north, along the siding
wall('x', 0, -11, -16, -12, { type: ext, out });
shutter('shutter_n', -12, -8, -11);
wall('x', 0, -11, -8, 16, {
  type: ext,
  out,
  ops: [
    win('win_cast_n1', -6.75, 2.75, 1, 1.75),
    win('win_cast_n2', -2.75, 2.75, 1, 1.75),
    win('win_lockers_n', 4.5, 2, 1.5, 0.75),
    door('door_back', 8.25, 1.5),
    win('win_canteen_n', 11.5, 3, 0.75, 1.5),
  ],
});
wall('z', 0, -16, -11, 11, { type: ext, out, ops: [win('win_cast_w', 0, 2.75, 1, 1.75), win('win_dock_w', 6.5, 1.75, 1.5, 0.75)] });
wall('z', 0, 16, -11, 11, {
  type: ext,
  out,
  ops: [
    win('win_canteen_e1', -9.75, 1.75, 0.75, 1.5),
    win('win_canteen_e2', -6.5, 1.75, 0.75, 1.5),
    win('win_lab_e1', -3, 1.75, 1, 1.25),
    win('win_lab_e2', 0.75, 1.75, 1, 1.25),
    win('win_office_e1', 4.5, 1.75, 0.75, 1.5),
    win('win_office_e2', 7.75, 1.75, 0.75, 1.5),
  ],
});
// the hall and what lies round it
wall('x', 0, 4, -16, 3, { ops: [arch('arch_cast_dock', -13, 3, 2.5), door('door_cast_fettle', -4, 2)] });
wall('z', 0, -7, 4, 11, { ops: [door('door_dock_fettle', 7, 1.5)] });
wall('z', 0, 3, -11, 11, { h: 3, ops: [door('door_cast_lockers', -8), door('door_cast_stairs', -0.25, 1), door('door_fettle_time', 8.75, 1)] });
// east wing
wall('z', 0, 8, -11, 11, { ops: [door('door_lockers', -7.25, 1), door('door_wash', -3, 1), arch('arch_stairs', 2.5, 2.25), door('door_time', 7.25, 1)] });
wall('z', 0, 10, -11, 11, { ops: [door('door_canteen', -7.5), door('door_lab', -1.25), door('door_office', 6.5)] });
wall('x', 0, -4.5, 3, 8, { ops: [door('door_lockers_wash', 5.5, 1)] });
wall('x', 0, -0.5, 3, 8, {});
wall('x', 0, 6, 3, 8, {});
wall('x', 0, -3.5, 10, 16, { ops: [door('door_canteen_lab', 13.5, 1)] });
wall('x', 0, 3, 10, 16, {});
for (let i = 0; i < 4; i++) wall('z', 0, 4.5, 1 + i, 2 + i, { id: 'stairwall' + i, h: [2.75, 2.25, 1.5, 0.75][i], A: 'plaster_green', B: 'plaster_green' });
// ───────────────────────── UPPER FLOOR
wall('x', 1, 11, -16, 16, {
  type: ext,
  out,
  ops: [
    win('win_loft_s1', -14.5, 2, 0.75, 1.75),
    win('win_loft_s2', -10.5, 2, 0.75, 1.75),
    win('win_draw_s1', -6, 2.5, 0.75, 1.75),
    win('win_draw_s2', -1.75, 2.5, 0.75, 1.75),
    win('win_clerks_s', 4.5, 2, 0.75, 1.75),
    win('win_corr1_s', 8.5, 1, 0.75, 1.75),
    win('win_manager_s1', 11, 1.75, 0.75, 1.75),
    win('win_manager_s2', 13.5, 1.75, 0.75, 1.75),
  ],
});
wall('x', 1, -11, -16, 16, {
  type: ext,
  out,
  ops: [
    win('win_walk_n1', -15, 2, 1, 1.5),
    win('win_walk_n2', -10.5, 2.75, 1, 1.5),
    win('win_walk_n3', -6.5, 2.75, 1, 1.5),
    win('win_walk_n4', -2.5, 2.75, 1, 1.5),
    win('win_archive_n', 4.5, 2, 0.75, 1.75),
    win('win_corr1_n', 8.5, 1, 0.75, 1.75),
    win('win_board_n', 11.5, 3, 0.75, 1.75),
  ],
});
wall('z', 1, -16, -11, 11, { type: ext, out, ops: [win('win_hall_w1', -7.25, 2.75, 0.75, 1.75, { high: true }), win('win_hall_w2', -0.25, 2.75, 0.75, 1.75, { high: true }), win('win_loft_w', 6.25, 2, 0.75, 1.75)] });
wall('z', 1, 16, -11, 11, {
  type: ext,
  out,
  ops: [
    win('win_board_e1', -9.75, 1.75, 0.75, 1.75),
    win('win_board_e2', -6.5, 1.75, 0.75, 1.75),
    door('door_escape', 0),
    win('win_manager_e1', 4.5, 1.75, 0.75, 1.75),
    win('win_manager_e2', 7.75, 1.75, 0.75, 1.75),
  ],
});
wall('x', 1, 4, -16, 3, { ops: [win('win_loft_hall', -13, 2, 1, 1.25), win('win_draw_hall1', -6, 2.5, 1, 1.25), win('win_draw_hall2', -2.75, 2.5, 1, 1.25), door('door_walk_draw', 1.25, 1)] });
wall('z', 1, -7, 4, 11, { ops: [door('door_loft_draw', 7)] });
wall('z', 1, 3, -11, 11, { ops: [door('door_walk_archive', -10.5, 1), door('door_walk_landing', -0.25, 1), door('door_draw_clerks', 8.75, 1)] });
wall('z', 1, 8, -11, 11, { ops: [door('door_archive', -7.25, 1), door('door_tea', -3, 1), arch('arch_landing', 2.5, 2.25), door('door_clerks', 7.25, 1)] });
wall('z', 1, 10, -11, 11, { ops: [door('door_board', -7.5), door('door_accounts', -1.25), door('door_manager', 6.5)] });
wall('x', 1, -4.5, 3, 8, {});
wall('x', 1, -0.5, 3, 8, {});
wall('x', 1, 6, 3, 8, {});
wall('x', 1, -3.5, 10, 16, {});
wall('x', 1, 3, 10, 16, { ops: [door('door_accounts_manager', 13.5, 1)] });
// ───────────────────────── CELLAR
const well = { x0: 10, x1: 15.5, z0: -12.5, z1: -11 }, // the coal steps, down to the boilers
  well2 = { x0: -17.5, x1: -16, z0: -3.5, z1: 2 }; // steps to the tunnel, in the scrap yard
wall('x', -1, -11, 3, 16, { type: con, out: con, ops: [door('door_coal', 10.25)] });
wall('x', -1, 11, 3, 16, { type: con, out: con });
wall('z', -1, 16, -11, 11, { type: con, out: con });
wall('z', -1, 3, -11, -3.5, { type: con, out: con });
wall('z', -1, 3, -3.5, -1, { id: 'tunnel_e', A: 'concrete', B: 'brick_in', ops: [door('door_tunnel', -2.75)] });
wall('z', -1, 3, -1, 11, { id: 'cellar_w', type: con, out: con });
wall('x', -1, -3.5, -16, 3, { id: 'tunnel_n', type: con, out: con });
wall('x', -1, -1, -16, 3, { id: 'tunnel_s', type: con, out: con });
wall('z', -1, -16, -3.5, -1, { id: 'tunnel_w', type: con, out: con, ops: [door('door_drain', -3, 1.25)] });
wall('x', -1, well.z0, well.x0, well.x1, { id: 'well_n', type: con, out: con });
wall('z', -1, well.x0, well.z0, well.z1, { id: 'well_w', type: con, out: con });
wall('z', -1, well2.x0, well2.z0, well2.z1, { id: 'well2_w', type: con, out: con });
wall('x', -1, well2.z0, well2.x0, well2.x1, { id: 'well2_n', type: con, out: con });
wall('z', -1, -16, -1, well2.z1, { id: 'well2_e', type: con, out: con });
wall('x', -1, -4.5, 3, 8, { ops: [door('door_comp_valve', 5.5, 1)] });
wall('x', -1, -0.5, 3, 8, { ops: [door('door_valve_bstair', 6, 1)] });
wall('x', -1, 6, 3, 8, { ops: [door('door_bstair_vault', 6, 1)] });
wall('z', -1, 8, -11, 11, { ops: [door('door_comp', -8.75, 1), arch('arch_bstair', 2.5, 2.25), door('door_vault', 8.5, 1)] });
wall('z', -1, 10, -11, 11, { ops: [door('door_boiler', -7.5), door('door_switch', -1.25), door('door_cores', 6.5)] });
wall('x', -1, -3.5, 10, 16, { ops: [door('door_boiler_switch', 13.5, 1)] });
wall('x', -1, 3, 10, 16, {});
wall('z', -1, 4.5, 1, 5, { id: 'bstairwall' });
wall('x', -1, 1, 3, 4.5, { id: 'bstairwall_n' });
// ───────────────────────── FLOORS
const flight = [3, 1, 4.5, 5];
hatches.push(
  ['hatch_lockers', 0, 6.25, -9.5],
  ['hatch_canteen', 0, 14.0, -6.0],
  ['hatch_lab', 0, 14.0, 0.75],
  ['hatch_office', 0, 14.25, 8.5],
  ['hatch_loft', 1, -12.5, 8.0],
  ['hatch_draw', 1, -2.0, 8.5],
  ['hatch_archive', 1, 3.75, -6.5],
  ['hatch_accounts', 1, 14.0, -2.75],
  ['hatch_manager', 1, 10.75, 8.5],
);
const N = { noHatch: true };
floors(-1, -3, 'ground', 3, -11, 16, 11, null, N);
floors(-1, -3, 'ground', -16, -3.5, 3, -1, null, N);
floors(-1.5, -3, 'ground', well.x0, well.z0, well.x1, well.z1, null, { B: 'concrete_floor', A: con, ...N });
floors(-1.5, -3, 'ground', well2.x0, well2.z0, well2.x1, well2.z1, null, { B: 'concrete_floor', A: con, ...N });
floors(0, 0, 'ground', -16, -11, 3, -3.5, null, N);
floors(0, 0, 'floor', -16, -3.5, 3, -1, null, { A: 'concrete', B: 'checker', ...N }); // steel plates over the tunnel
floors(0, 0, 'ground', -16, -1, 3, 11, null, N);
floors(0, 0, 'floor', 3, -11, 16, 11, flight);
floors(1, 3, 'floor', -16, 4, 3, 11, null);
floors(1, 3, 'floor', -16, -11, 3, -9, null, { A: 'checker', ...N });
floors(1, 3, 'floor', 1, -9, 3, 4, null, { A: 'checker', ...N });
floors(1, 3, 'floor', 3, -11, 16, 11, flight);
floors(1.5, 3, 'floor', 16, -0.5, 18, 1.5, null, { A: 'checker', B: 'checker', ...N });
floors(2, 6, 'roof', -16, 4, 3, 11, null, { A: 'ceiling', B: 'roof_flat', split: [[-16, 4, -7, 11]], ...N });
floors(2, 6, 'roof', 3, -11, 16, 11, null, { A: 'ceiling', B: 'roof_flat', split: [[3, -11, 8, -4.5], [3, -0.5, 8, 6], [10, -3.5, 16, 3]], ...N });
// parapets
wall('x', 2, 11, -16, 16, { id: 'top_s', type: ext, y: 6, h: 0.75, A: out, B: out });
wall('z', 2, 16, -11, 11, { id: 'top_e', type: ext, y: 6, h: 0.75, A: out, B: out });
wall('x', 2, -11, 3, 16, { id: 'top_n', type: ext, y: 6, h: 0.75, A: out, B: out });
wall('z', 2, -16, 4, 11, { id: 'top_w', type: ext, y: 6, h: 0.75, A: out, B: out });
// ───────────────────────── SAWTOOTH ROOF over the hall: three teeth, glass to the north, slates to the south
const RUN = 5,
  SL = 5.5,
  RISE = Math.sqrt(SL * SL - RUN * RUN),
  cs = RUN / SL,
  sn = RISE / SL,
  valley = 6.5,
  TW = 0.2;
export const teeth = { x0: -16, x1: 3, z0: -11, n: 3, run: RUN, valley, rise: RISE };
for (let k = 0; k < teeth.n; k++) {
  const z = teeth.z0 + k * RUN;
  // glazed upright, a steel frame that holds whatever happens to the panes
  wall('x', 2, z, -16, 3, {
    id: 'light' + k,
    type: con,
    y: k ? valley : 6,
    h: k ? 2.25 : 2.75,
    t: TW,
    A: 'steel',
    B: 'steel',
    ops: [-15.25, -11.5, -7.75, -4, -0.25].map((a, i) => win(`win_roof${k}${i}`, a, i > 3 ? 3 : 3.25, k ? 0.5 : 1, 1.5, { high: true })),
  });
  for (let i = 0; i < 5; i++)
    for (const [s0, s1] of [
      [0, 3],
      [3, SL],
    ])
      panels.push({
        id: `slope_${k}_${i}_${s0}`,
        kind: 'roof',
        origin: [-16 + i * 4 - (i > 3 ? 0 : 0), valley + sn * s0, z + RUN - cs * s0],
        u: [1, 0, 0],
        v: [0, sn, -cs],
        w: i > 3 ? 3 : 4,
        h: s1 - s0,
        t: 0.2,
        type: 'roof',
        level: 2,
        matA: 'roof_tiles',
        matB: 'rafter',
        openings: [],
      });
}
wall('x', 2, 4, -16, 3, { id: 'gutter_s', type: con, y: 6, h: 0.5, A: out, B: 'brick_in' });
wall('z', 2, -16, -11, 4, { id: 'gutter_w', type: con, y: 6, h: 0.5, A: out, B: 'brick_in' });
wall('z', 2, 3, -11, 4, { id: 'gutter_e', type: con, y: 6, h: 0.5, A: 'brick_in', B: out });
// ───────────────────────── STAIRS
const stairs = [
  { id: 'main', from: [3.75, 0, 5], to: [3.75, 3, 1], w: 1.5, dir: [0, -1], mat: 'concrete' },
  { id: 'lower', from: [3.75, -3, 5], to: [3.75, 0, 1], w: 1.5, dir: [0, -1], mat: 'concrete' },
  { id: 'crane', from: [-15.25, 0, -5], to: [-15.25, 3, -9], w: 1.5, dir: [0, -1], mat: 'checker' },
  { id: 'coal', from: [11.5, -3, -11.75], to: [15.5, 0, -11.75], w: 1.5, dir: [1, 0], mat: 'concrete', out: true },
  { id: 'drain', from: [-16.75, -3, -2], to: [-16.75, 0, 2], w: 1.5, dir: [0, 1], mat: 'concrete', out: true },
  { id: 'escape', from: [17, 0, -4.5], to: [17, 3, -0.5], w: 1.5, dir: [0, 1], mat: 'checker', out: true },
];
// ───────────────────────── the edge of the ground: walls and banks nobody gets over
const S = (id, x0, y0, z0, x1, y1, z1, surface = 'brick') => ({ id, min: [x0, y0, z0], max: [x1, y1, z1], surface });
const solids = [
  S('bound_w', -27.6, 0, -25, -27, 3.2, 25.6, 'brick'),
  S('bound_e', 27, 0, -25, 27.6, 3.2, 25.6, 'metal'),
  S('bound_n', -27.6, 0, -25.6, 27.6, 3.2, -25, 'concrete'),
  S('bound_s', -27.6, 0, 25, 27.6, 3.2, 25.6, 'brick'),
];
// ───────────────────────── SITES / SPAWNS
const sites = [
  {
    id: 'floor',
    name: 'Casting Hall & Fettling Shop',
    rooms: ['cast', 'fettle'],
    level: 0,
    plant: [
      [-3.5, 0, -7.0],
      [-0.5, 0, 6.5],
    ],
    defend: [
      [1.75, 0, -9.5],
      [-14.75, 0, -1.0],
      [1.75, 0, 2.5],
      [-5.7, 0, 9.4],
      [1.75, 0, 9.75],
      [-9.5, 0, 2.75],
      [3.9, 0, -5.4],
      [-8.7, 0, 9.3],
    ],
  },
  {
    id: 'drawing',
    name: 'Drawing Office & Pattern Loft',
    rooms: ['draw', 'loft'],
    level: 1,
    plant: [
      [-3.5, 3, 7.5],
      [-9.0, 3, 9.0],
    ],
    defend: [
      [-6.25, 3, 10.0],
      [2.0, 3, 5.25],
      [-14.75, 3, 10.0],
      [-15.2, 3, 7.95],
      [2.0, 3, 2.5],
      [5.6, 3, 7.0],
      [-8.0, 3, 5.0],
      [6.0, 3, 4.0],
    ],
  },
  {
    id: 'power',
    name: 'Boiler Room & Switch Room',
    rooms: ['boiler', 'switch'],
    level: -1,
    plant: [
      [12.0, -3, -5.5],
      [12.0, -3, 1.5],
    ],
    defend: [
      [15.0, -3, -4.5],
      [10.9, -3, -10.3],
      [14.2, -3, -2.6],
      [9.0, -3, -9.5],
      [9.0, -3, 5.0],
      [13.4, -3, 5.9],
      [6.5, -3, 3.5],
      [6.5, -3, -3.0],
    ],
  },
];
const spawns = {
  attack: [
    { name: 'Front Gate', pos: [0.5, 0, 20.5], yaw: 0 },
    { name: 'Rail Siding', pos: [-1.5, 0, -20.5], yaw: Math.PI },
    { name: 'Scrap Yard', pos: [-22.5, 0, 6.5], yaw: -Math.PI / 2 },
    { name: 'Car Park', pos: [22.5, 0, 4.5], yaw: Math.PI / 2 },
  ],
  defend: [
    { pos: [9, 0, 3], yaw: 0 },
    { pos: [9, 0, -5], yaw: Math.PI },
    { pos: [6.5, 0, 3], yaw: 0 },
    { pos: [-4, 0, 2.6], yaw: 0 },
    { pos: [-1.6, 0, 8.8], yaw: 0 },
  ],
};
const drone = [
  { pos: [2.5, 0, 17], yaw: 0 },
  { pos: [-4, 0, -16], yaw: Math.PI },
  { pos: [-20.5, 0, -6], yaw: -Math.PI / 2 },
  { pos: [20.5, 0, -7], yaw: Math.PI / 2 },
];
for (const h of hatches) if (!panels.some(p => p.openings.some(o => o.id === h[0]))) console.error('hatch across a joint: ' + h[0]);
const { props, lamps } = furnish({ rooms, stairs, panels });
export const layout = {
  name: 'Calloway Works',
  terrain: 'concrete',
  bounds: { min: [-27, -3.25, -25], max: [27, 11, 25] },
  footprint: { min: [-16.15, -11.15], max: [16.15, 11.15] },
  groundHoles: [
    { min: [3, -11], max: [16, 11] },
    { min: [-16, -3.5], max: [3, -1] },
    { min: [well.x0, well.z0], max: [well.x1, well.z1] },
    { min: [well2.x0, well2.z0], max: [well2.x1, well2.z1] },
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
  trim: { outside: ['steel', 'metal'], inside: ['wood_dark', 'wood'], cap: 'concrete', lintel: 'concrete' },
};
void FT;
