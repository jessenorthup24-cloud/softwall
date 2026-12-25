// What stands in the works, room by room, and every lamp.
import { furnisher } from '../../house/props.js';
import './designs.js';
const PI = Math.PI,
  // colours of light (linear)
  WARM = [1.0, 0.66, 0.34], // filament lamps in the offices and cellars
  MERC = [0.82, 1.0, 0.9], // the mercury lamps of the hall
  TUBE = [0.84, 1.0, 0.93],
  SOD = [1.0, 0.5, 0.13], // sodium, outdoors
  FIRE = [1.0, 0.36, 0.08],
  GREEN = [0.2, 1.0, 0.5];
const PLATE = {
  cast: 'CASTING HALL',
  fettle: 'FETTLING',
  dock: 'LOADING DOCK',
  lockers: 'LOCKERS',
  wash: 'WASHROOM',
  stairs: 'STAIRS',
  time: 'TIME OFFICE',
  canteen: 'CANTEEN',
  lab: 'LABORATORY',
  office: 'GENERAL OFFICE',
  loft: 'PATTERN LOFT',
  draw: 'DRAWING OFFICE',
  archive: 'ARCHIVE',
  tea: 'TEA ROOM',
  landing: 'STAIRS',
  clerks: 'CLERKS',
  board: 'BOARD ROOM',
  accounts: 'ACCOUNTS',
  manager: 'MANAGER',
  comp: 'COMPRESSOR',
  valve: 'VALVES',
  vault: 'METAL STORE',
  boiler: 'BOILERS',
  switch: 'SWITCH ROOM',
  cores: 'CORE STORE',
  tunnel: 'TUNNEL',
};
export function furnish({ rooms, stairs, panels }) {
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
  // enamel shade from the ceiling of a room
  const bell = (rid, x, z, power = 1.5, o = {}) => {
    const y = (o.y ?? room(rid).min[1] + 2.748) - (o.drop ?? 0.62);
    return on(rid, x, z, 'bell', 0, (o.y ?? room(rid).min[1] + 2.748) - room(rid).min[1], K(next(rid), x, y - 0.03, z, o.c || WARM, power, { dir: [0, -1, 0], out: o.out ?? 66, in: o.in ?? 34, range: o.range ?? 7.5 }), o.w ?? 0.4, o.drop ?? 0.62, o.tone);
  };
  const tube = (rid, x, z, yaw = 0, power = 1.7, o = {}) =>
    on(rid, x, z, 'tube', yaw, 2.748, K(next(rid), x, room(rid).min[1] + 2.6 - (o.drop || 0), z, TUBE, power, { dir: [0, -1, 0], out: 74, in: 25, range: 7.5 }, 0.1), 1.25, o.drop || 0);
  // round lamp on a wall; it shines out and down
  const bulk = (rid, side, m, dy = 2.1, power = 0.9, c = WARM, tone) => {
    const p = at(rid, side, m, 'bulkhead', dy, null, tone),
      d = [Math.sin(p.yaw), 0, Math.cos(p.yaw)],
      id = next(rid);
    K(id, p.pos[0] + d[0] * 0.16, p.pos[1] + 0.12, p.pos[2] + d[2] * 0.16, c, power, { dir: [d[0] * 0.75, -0.66, d[2] * 0.75], out: 74, in: 30, range: 6.5 });
    p.parts[1].lamp = id;
    return p;
  };
  const chairs = (rid, list, seat) => list.forEach(([x, z, a]) => on(rid, x, z, 'swivel', a, 0, seat));
  const move = (dx, dz) => {
    const p = props.at(-1).pos;
    p[0] += dx;
    p[2] += dz;
  };
  // ════════════════════════ casting hall
  on('cast', -6.1, -5.5, 'furnace', 0, 0, Lm('l_melt1', -6.1, 2.35, -5.5, FIRE, 1.5));
  put('hoodstack', -6.1, 2.72, -5.5, 0, 4.4);
  on('cast', -6.1, 1.1, 'furnace', PI, 0);
  put('hoodstack', -6.1, 2.72, 1.1, 0, 4.3);
  K('l_melt2', -6.1, 2.1, -5.5, FIRE, 3.2, { dir: [0.25, 0.9, 0.35], out: 78, in: 40, range: 8 }, 0);
  lamps.at(-1).prop = 'furnace_1';
  // the crane: rails along the gutters, the bridge half way down the hall
  for (const [z, y] of [[-8.72, 5.42], [3.72, 5.42]]) put('joist', -6.5, y, z, 0, 18.6, 0.3);
  for (const x of [-15.6, -10.9, -6.3, -3.12, 2.6]) put('column', x, 3, 3.76, 0, 2.42, 0.16);
  put('bridge', -2.2, 5.72, -2.5, PI / 2, 12.7);
  put('ladle', -2.2, 3.85, -3.26, 0, 1.9, Lm('l_ladle', -2.2, 3.35, -3.26, FIRE, 0.9));
  put('pendant', -0.95, 2.0, -1.2, 0, 3.75);
  // columns under the gantry, rails on it
  for (const x of [-12.9, -7.6, -3.55, 0.9]) put('column', x, 0, -9.0, 0, 2.74);
  for (const z of [-4.6, -0.4, 3.7]) put('column', 1.0, 0, z, PI / 2, 2.74);
  for (const [x, l] of [[-13.05, 2.9], [-10.15, 2.9], [-7.25, 2.9], [-4.35, 2.9], [-1.0, 3.8]]) put('guard', x, 3, -9.03, 0, l);
  for (const [z, l] of [[-7.35, 3.1], [-4.25, 3.1], [-1.15, 3.1], [2.15, 3.3]]) put('guard', 1.03, 3, z, PI / 2, l);
  // rows of moulds, waiting
  for (const [x, z, k, s] of [[-1.2, -4.9, 4, 1], [0.1, -4.8, 3, 2], [-1.25, -1.0, 3, 3], [0.0, -0.75, 4, 4], [-1.3, 1.9, 4, 5], [-2.5, 2.05, 2, 6], [-9.0, -2.0, 3, 7], [-9.1, -0.95, 4, 8], [-3.4, 0.3, 3, 9]]) on('cast', x, z, 'flasks', (s % 3) * 0.06 - 0.05 + (s % 2) * PI, 0, k, s);
  on('cast', -14.7, 1.7, 'sandheap', 0.3);
  at('cast', 'w', 3.2, 'shovel');
  at('cast', 'w', -2.9, 'quench');
  move(0.95 - 0.475, 0);
  at('cast', 'n', -5.4, 'steelbench', 0, 2.4, 3);
  at('cast', 'n', -1.4, 'steelbench', 0, 2.2, 4);
  at('cast', 'n', 1.1, 'drums', 0, 1, 2);
  move(0, 0.35);
  at('cast', 'n', -7.45, 'gascyl', 0, 3);
  at('cast', 'n', -15.2, 'drums', 0, 2, 5);
  move(-0.35, 0.36);
  at('cast', 'e', -2.9, 'toolchest');
  at('cast', 'e', -5.9, 'extinguish', 0.75, 2);
  at('cast', 'e', 1.2, 'controls2', 1.0);
  at('cast', 'e', 3.1, 'hoses', 1.2);
  at('cast', 's', 0.4, 'firebuckets', 0.95);
  at('cast', 's', -8.4, 'notice', 1.35, 'warn_hot', 0.42, 0.55);
  at('cast', 'n', -9.0 + 1.1, 'riser', 0, 2.7, 0.14, 'galv', true);
  at('cast', 'w', -5.2, 'run', 2.55, 7.2, [[0, 0.16, 0.16, 'rust'], [0.24, 0.1, 0.08, 'galv'], [0.38, 0.08, 0.05, 'copper']], true);
  at('cast', 's', -7.3, 'run', 2.62, 4.6, [[0, 0.14, 0.14, 'galv'], [0.2, 0.09, 0.07, 'red']]);
  for (const [x, z] of [[-11.3, -5.9], [-11.3, 1.2], [-2.6, 1.6], [-2.6, -6.6]]) bell('cast', x, z, 17, { y: x < -5 ? 6.3 : 5.6, drop: 0.95, c: MERC, range: 13, out: 62, in: 30, w: 0.56, tone: '#ice' });
  for (const x of [-14.2, -5.4, -0.2]) bell('cast', x, -10.0, 1.3, { y: 2.74, drop: 0.36, w: 0.34, range: 5.5 });
  bell('cast', 2.05, -7.3, 1.2, { y: 2.74, drop: 0.36, w: 0.34, range: 5.5 });
  bell('cast', 2.05, 0.9, 1.2, { y: 2.74, drop: 0.36, w: 0.34, range: 5.5 });
  for (const z of [-6, -1]) put('truss', -6.5, 5.98, z, 0, 18.9, 0.5);
  // on the gantry
  at('walk_n', 'n', -7.1, 'gascyl', 0, 1);
  at('walk_n', 'n', 0.8, 'drums', 0, 1, 9);
  move(0, 0.36);
  at('walk_e', 'e', -5.4, 'bins', 0, 1.8, 3, 11);
  at('walk_e', 'e', 2.0, 'breakerbox', 1.1);
  at('walk_n', 'n', -12.0, 'run', 0.72, 1.6, [[0, 0.1, 0.09, 'galv']]);
  bulk('walk_e', 'e', -2.2, 2.3, 0.8);
  bulk('walk_n', 'n', -8.7, 2.3, 0.8);
  put('exitsign', 2.89, 5.42, -10.0, -PI / 2);
  Lm('l_exit1', 2.6, 5.4, -10.0, GREEN, 0.12);
  // ════════════════════════ loading dock
  at('dock', 'w', 5.0, 'crates', 0, 2, 1);
  move(0.62, 0);
  at('dock', 'w', 9.9, 'crates', 0, 1, 2);
  move(0.62, 0);
  on('dock', -15.0, 7.55, 'drums', 0.3, 0, 4, 3);
  on('dock', -8.55, 5.35, 'forklift', -PI / 2 + 0.12);
  on('dock', -11.1, 6.4, 'crates', 0.12, 0, 1, 3);
  on('dock', -7.6, 10.35, 'scale', PI, 0);
  at('dock', 'e', 9.1, 'extinguish', 0.75, 1);
  at('dock', 'n', -9.1, 'notice', 1.5, 'keep_clear', 0.78, 0.2);
  at('dock', 'n', -15.0, 'breakerbox', 1.15);
  at('dock', 'n', -11.5, 'run', 2.52, 8.2, [[0, 0.12, 0.11, 'galv'], [-0.15, 0.08, 0.05, 'copper']]);
  bell('dock', -13.4, 6.4, 1.9);
  bell('dock', -9.6, 8.6, 1.9);
  // ════════════════════════ fettling shop
  at('fettle', 's', -3.7, 'steelbench', 0, 2.6, 6);
  at('fettle', 's', 0.1, 'steelbench', 0, 2.2, 7);
  on('fettle', -5.9, 5.3, 'grinder', 0.5);
  on('fettle', -3.0, 7.7, 'grinder', PI / 2);
  on('fettle', -3.0, 5.9, 'grinder', PI / 2);
  at('fettle', 'e', 5.3, 'blaster');
  at('fettle', 'e', 7.35, 'bins', 0, 1.5, 4, 5);
  on('fettle', -0.6, 5.0, 'trolley', PI / 2 + 0.1);
  at('fettle', 'n', 1.6, 'pegboard', 1.25);
  at('fettle', 'w', 9.6, 'bins', 0, 1.5, 4, 8);
  at('fettle', 'n', -5.4, 'notice', 1.4, 'tally', 0.95, 0.64);
  put('duct', -2.0, 2.75, 9.4, 0, 9.4, 0.36, 0.05);
  tube('fettle', -4.6, 6.6, PI / 2, 1.9);
  tube('fettle', -0.8, 7.4, PI / 2, 1.9);
  bell('fettle', -4.3, 10.2, 1.0, { drop: 0.7, w: 0.32, range: 4.5 });
  bell('fettle', -0.25, 10.2, 1.0, { drop: 0.7, w: 0.32, range: 4.5 });
  // ════════════════════════ lockers, washroom
  at('lockers', 'n', 5.5, 'lockers', 0, 6, 1);
  on('lockers', 4.75, -7.45, 'lockers', 0, 0, 6, 2);
  on('lockers', 4.75, -7.46, 'lockers', PI, 0, 6, 3);
  on('lockers', 4.8, -9.3, 'plankbench', 0, 0, 1.8);
  on('lockers', 6.1, -5.7, 'plankbench', 0, 0, 1.4);
  at('lockers', 'w', -10.1, 'radiatorc', 0, 8);
  at('lockers', 'e', -5.4, 'notice', 1.25, 'notices', 0.9, 0.58, '#umber');
  tube('lockers', 5.3, -9.2, 0, 1.6);
  tube('lockers', 5.3, -5.8, 0, 1.3);
  on('wash', 5.9, -2.35, 'fountain');
  at('wash', 'w', -2.4, 'cubicles', 0, 3);
  at('wash', 's', 6.6, 'basins', 0, 3);
  tube('wash', 5.6, -2.4, 0, 1.6);
  // ════════════════════════ stair hall, corridor
  at('stairs', 'n', 6.0, 'notice', 1.3, 'notices', 1.1, 0.72, '#umber');
  at('stairs', 's', 6.6, 'radiatorc', 0, 10);
  at('stairs', 'n', 7.35, 'extinguish', 0.75, 1);
  bell('stairs', 6.4, 2.8, 1.7);
  bulk('stairs', 'w', 4.4, 2.05, 0.7);
  at('corr', 'e', -4.4, 'radiatorc', 0, 9);
  at('corr', 'w', -9.6, 'radiatorc', 0, 9);
  at('corr', 'w', 9.6, 'notice', 1.4, 'warn_smoke', 0.52, 0.28);
  at('corr', 'e', 1.6, 'firebuckets', 0.95);
  at('corr', 'e', 9.2, 'extinguish', 0.75, 2);
  at('corr', 'w', 0.2, 'run', 2.5, 5, [[0, 0.1, 0.1, 'galv'], [0.15, 0.08, 0.06, 'copper']]);
  put('exitsign', 9, 2.33, 10.84, PI);
  put('exitsign', 9, 2.33, -10.84, 0);
  Lm('l_exit2', 9, 2.35, 10.5, GREEN, 0.14);
  Lm('l_exit3', 9, 2.35, -10.5, GREEN, 0.14);
  for (const z of [-8.9, -3.0, 3.3, 8.9]) bell('corr', 9, z, 1.25, { drop: 0.42, w: 0.34 });
  // ════════════════════════ time office
  at('time', 'w', 7.4, 'notice', 1.15, 'timeclock', 0.36, 0.5, '#umber');
  at('time', 'w', 6.7, 'notice', 1.0, 'cards', 0.56, 0.75, '#umber');
  at('time', 'e', 9.9, 'shelving', 0, 1.6, 4, ['binders', 'box', 'binders'], 71, 'wood_dark', 0.36);
  on('time', 6.4, 9.2, 'workdesk', PI / 2, 0, 1.5, K('l_time2', 6.3, 1.08, 9.7, WARM, 0.7, { out: 60, in: 25, range: 3 }), 1);
  chairs('time', [[5.55, 9.2, PI / 2]]);
  at('time', 's', 7.2, 'filing');
  at('time', 'n', 5.2, 'filing');
  at('time', 'n', 5.75, 'filing');
  bell('time', 5.6, 8.0, 1.5);
  // ════════════════════════ canteen
  on('canteen', 12.1, -8.9, 'canteentable', 0, 0, 1.9);
  on('canteen', 12.1, -6.3, 'canteentable', 0, 0, 1.91);
  on('canteen', 14.5, -8.9, 'canteentable', 0, 0, 1.92);
  at('canteen', 's', 11.6, 'counter', 0, 2.4);
  on('canteen', 11.1, -3.95, 'urn', PI, 0.93);
  at('canteen', 'n', 15.35, 'teamachine');
  at('canteen', 'w', -5.0, 'notice', 1.3, 'tally', 0.9, 0.6);
  at('canteen', 'w', -9.8, 'wallclock', 1.9);
  at('canteen', 'e', -4.3, 'bin', 0);
  move(-0.35, 0);
  bell('canteen', 12.1, -8.4, 1.8, { drop: 0.7 });
  bell('canteen', 14.4, -6.6, 1.5, { drop: 0.7 });
  Lm('l_tea', 15.3, 1.4, -9.9, [1.0, 0.72, 0.4], 0.28);
  // ════════════════════════ laboratory
  at('lab', 'n', 11.6, 'labbench', 0, 2.4, 1);
  at('lab', 'e', -0.2, 'labbench', 0, 1.6, 2);
  on('lab', 12.4, 0.0, 'labbench', PI / 2, 0, 1.8, 3);
  on('lab', 12.38, 0.0, 'labbench', -PI / 2, 0, 1.8, 4);
  at('lab', 's', 11.2, 'fumehood');
  at('lab', 's', 13.1, 'shelving', 0, 1.4, 4, ['bottles', 'jars', 'bottles'], 73, 'wood_light', 0.36);
  on('lab', 13.7, -0.6, 'stool');
  on('lab', 14.6, -0.2, 'stool', 0.5);
  on('lab', 11.2, -1.9, 'stool', 0.2);
  tube('lab', 12.5, -0.9, PI / 2, 1.8);
  tube('lab', 14.6, 1.0, PI / 2, 1.2);
  // ════════════════════════ general office
  on('office', 12.0, 5.2, 'workdesk', 0, 0, 1.5, K('l_office2', 11.5, 1.08, 5.1, WARM, 0.7, { out: 60, in: 25, range: 3 }), 2);
  on('office', 12.0, 7.9, 'workdesk', 0, 0, 1.5, 0, 3);
  on('office', 14.3, 5.2, 'workdesk', 0, 0, 1.5, 0, 4);
  chairs('office', [[12.0, 4.45, 0.2], [12.1, 7.1, -0.2], [14.2, 4.4, 0.1]]);
  at('office', 'n', 11.2, 'filing');
  at('office', 'n', 11.75, 'filing');
  at('office', 'n', 12.3, 'filing');
  at('office', 'n', 14.8, 'cabinetx');
  at('office', 'w', 9.9, 'shelving', 0, 1.7, 4, ['binders', 'box', 'binders'], 75, 'wood_dark', 0.36);
  at('office', 'e', 10.2, 'planchest', 0, 0.9);
  at('office', 's', 12.6, 'radiatorc', 0, 10);
  at('office', 'w', 4.6, 'wallclock', 1.95);
  bell('office', 12.4, 5.8, 1.8);
  bell('office', 13.4, 9.0, 1.2);
  // ════════════════════════ pattern loft
  at('loft', 'n', -9.8, 'patterns', 0, 2.2, 4, 1);
  at('loft', 'w', 5.4, 'patterns', 0, 1.3, 4, 2);
  at('loft', 'w', 9.6, 'patterns', 0, 2.0, 4, 3);
  on('loft', -10.4, 6.8, 'patterns', PI / 2, 0, 2.2, 3, 4);
  on('loft', -10.42, 6.8, 'patterns', -PI / 2, 0, 2.2, 3, 5);
  at('loft', 'e', 9.8, 'steelbench', 0, 1.9, 8);
  on('loft', -13.6, 6.9, 'steelbench', 0.0, 0, 2.2, 9);
  at('loft', 's', -12.4, 'lumber');
  at('loft', 's', -8.3, 'crate', 0, 0.6);
  move(0, -0.35);
  bell('loft', -13.3, 7.6, 1.8);
  bell('loft', -8.8, 7.2, 1.8);
  // ════════════════════════ drawing office
  on('draw', -5.3, 5.9, 'drawboard', PI, 0, K('l_draw2', -4.8, 4.72, 6.05, WARM, 0.8, { dir: [-0.2, -1, -0.1], out: 58, in: 25, range: 3.2 }));
  on('draw', -5.3, 8.4, 'drawboard', PI, 0, 0);
  on('draw', -0.9, 5.9, 'drawboard', PI, 0, 0);
  on('draw', 1.0, 7.4, 'drawboard', PI, 0, K('l_draw3', 1.5, 4.72, 7.55, WARM, 0.8, { dir: [-0.2, -1, -0.1], out: 58, in: 25, range: 3.2 }));
  for (const [x, z] of [[-5.2, 5.0], [-5.4, 7.55], [-0.8, 5.05], [1.1, 6.5]]) on('draw', x, z, 'stool', x);
  at('draw', 's', -4.4, 'planchest', 0, 1.3);
  at('draw', 'e', 6.9, 'planchest', 0, 1.2);
  at('draw', 'n', 0.35, 'shelving', 0, 0.9, 4, ['binders', 'box'], 77, 'wood_dark', 0.36);
  at('draw', 'w', 9.7, 'notice', 1.1, 'blueprint', 1.25, 0.88, '#navy');
  at('draw', 'e', 5.3, 'notice', 1.1, 'blueprint', 1.25, 0.88, '#navy');
  at('draw', 's', 0.4, 'radiatorc', 0, 10);
  bell('draw', -4.0, 7.4, 1.8);
  bell('draw', 0.6, 7.9, 1.8);
  // ════════════════════════ archive, tea room, landing, clerks
  on('archive', 5.6, -9.3, 'shelving', PI / 2, 0, 2.2, 4, ['binders', 'box', 'binders', 'box'], 81, 'steel', 0.4);
  on('archive', 5.58, -9.3, 'shelving', -PI / 2, 0, 2.2, 4, ['box', 'binders', 'box'], 82, 'steel', 0.4);
  at('archive', 'n', 7.22, 'shelving', 0, 1.4, 4, ['binders', 'box'], 83, 'steel', 0.4);
  at('archive', 's', 6.0, 'shelving', 0, 2.2, 4, ['box', 'binders', 'box'], 84, 'steel', 0.4);
  at('archive', 'w', -8.4, 'shelving', 0, 2.0, 4, ['box', 'binders'], 85, 'steel', 0.4);
  bell('archive', 6.9, -8.2, 1.2, { drop: 0.45, w: 0.34 });
  at('tea', 'w', -2.5, 'sinkunit', 0, 2.0);
  at('tea', 'n', 6.4, 'counter', 0, 1.6);
  on('tea', 6.1, -4.1, 'urn', 0, 0.93);
  on('tea', 6.0, -1.9, 'side', 0);
  on('tea', 5.4, -1.6, 'chair', 1.2, 0, 'wood_dark', '#brickred');
  on('tea', 6.7, -1.4, 'chair', -1.9, 0, 'wood_dark', '#brickred');
  at('tea', 's', 4.6, 'notice', 1.3, 'notices', 0.8, 0.52, '#umber');
  bell('tea', 5.8, -2.4, 1.4);
  for (const [z, l] of [[1.9, 1.8], [4.0, 2.0]]) put('guard', 4.58, 3, z, PI / 2, l, 'steel');
  at('landing', 's', 6.6, 'plankbench', 0, 1.8);
  move(0, -0.2);
  at('landing', 'n', 6.8, 'notice', 1.35, 'warn_smoke', 0.52, 0.28);
  at('landing', 'n', 5.6, 'wallclock', 1.8);
  bell('landing', 6.5, 2.4, 1.5);
  on('clerks', 4.9, 10.2, 'workdesk', 0, 0, 1.4, 0, 5);
  on('clerks', 6.9, 7.9, 'workdesk', PI / 2, 0, 1.4, K('l_clerks2', 6.8, 4.08, 8.36, WARM, 0.7, { out: 60, in: 25, range: 3 }), 6);
  chairs('clerks', [[4.9, 9.4, 0], [6.1, 7.9, PI / 2]]);
  at('clerks', 'n', 4.0, 'filing');
  at('clerks', 'n', 4.55, 'filing');
  at('clerks', 'n', 6.6, 'shelving', 0, 1.8, 4, ['binders', 'binders', 'box'], 87, 'wood_dark', 0.36);
  bell('clerks', 5.6, 8.0, 1.5);
  // ════════════════════════ upper corridor
  at('corr1', 'e', -4.4, 'radiatorc', 0, 9);
  at('corr1', 'w', 9.4, 'extinguish', 0.75, 1);
  at('corr1', 'e', 1.9, 'notice', 1.3, 'notices', 0.9, 0.58, '#umber');
  at('corr1', 'e', 8.9, 'plankbench', 0, 1.6);
  move(-0.2, 0);
  for (const z of [-8.9, -3.4, 2.4, 8.4]) bell('corr1', 9, z, 1.15, { drop: 0.42, w: 0.34 });
  // ════════════════════════ board room
  on('board', 13.0, -7.3, 'boardtable', 0, 0, 3.4);
  chairs('board', [[11.9, -8.35, 0.1], [13.0, -8.4, 0], [14.1, -8.3, -0.15], [11.9, -6.2, PI], [13.1, -6.15, PI + 0.2], [14.2, -6.25, PI - 0.1], [15.15, -7.3, -PI / 2]]);
  at('board', 's', 13.2, 'sideboard', 0, 1.6);
  at('board', 'w', -5.0, 'safe');
  at('board', 's', 11.3, 'notice', 1.25, 'blueprint', 1.2, 0.84, '#navy');
  at('board', 'w', -10.0, 'cabinetx');
  bell('board', 12.2, -7.3, 1.3, { drop: 0.85, w: 0.46 });
  bell('board', 14.0, -7.3, 1.3, { drop: 0.85, w: 0.46 });
  // ════════════════════════ accounts
  on('accounts', 11.8, -0.9, 'workdesk', PI, 0, 1.5, K('l_acc2', 12.3, 4.08, -0.8, WARM, 0.7, { out: 60, in: 25, range: 3 }), 7);
  on('accounts', 11.8, 1.4, 'workdesk', PI, 0, 1.5, 0, 8);
  chairs('accounts', [[11.8, -0.15, PI], [11.9, 2.15, PI + 0.2]]);
  at('accounts', 'n', 11.3, 'filing');
  at('accounts', 'n', 11.85, 'filing');
  at('accounts', 'n', 12.4, 'filing');
  at('accounts', 'e', 2.3, 'safe');
  at('accounts', 's', 11.4, 'shelving', 0, 1.6, 4, ['binders', 'binders'], 89, 'wood_dark', 0.34);
  at('accounts', 'e', -2.4, 'radiatorc', 0, 8);
  bell('accounts', 12.9, 0.2, 1.7);
  // ════════════════════════ managers office
  on('manager', 13.0, 6.0, 'workdesk', 0, 0, 1.8, K('l_man2', 12.3, 4.08, 5.9, WARM, 0.8, { out: 60, in: 25, range: 3 }), 9);
  chairs('manager', [[13.0, 5.1, 0]]);
  on('manager', 12.6, 7.4, 'armchair', PI + 0.3);
  on('manager', 14.1, 7.3, 'armchair', PI - 0.4);
  at('manager', 'n', 11.5, 'bookcase', 0.0, 1.6, 5, 'wood_dark', ['books_b', 'binders', 'books_d'], 5);
  at('manager', 'w', 9.9, 'sideboard', 0, 1.4);
  at('manager', 's', 14.2, 'globe');
  move(0.55, -0.25);
  at('manager', 'e', 10.2, 'safe');
  at('manager', 'w', 4.8, 'grandfather');
  bell('manager', 13.0, 7.2, 1.5, { w: 0.46 });
  // ════════════════════════ cellar
  on('comp', 5.2, -9.3, 'compressor');
  at('comp', 'w', -6.5, 'gascyl', 0, 4);
  at('comp', 's', 3.9, 'drums', 0, 2, 7);
  move(0.35, -0.36);
  at('comp', 'n', 5.5, 'run', 2.3, 4.6, [[0, 0.14, 0.14, 'steel'], [-0.22, 0.1, 0.08, 'copper']], true);
  at('comp', 'n', 7.4, 'breakerbox', 1.1);
  at('comp', 'e', -6.0, 'notice', 1.35, 'warn_smoke', 0.52, 0.28);
  bell('comp', 5.3, -7.6, 1.6);
  at('valve', 'w', -2.4, 'run', 1.0, 3.2, [[0, 0.24, 0.24, 'rust'], [0.44, 0.18, 0.16, 'steel'], [0.8, 0.12, 0.1, 'copper']], true);
  at('valve', 'n', 4.2, 'riser', 0, 2.7, 0.16, 'rust', true);
  at('valve', 'n', 7.3, 'riser', 0, 2.7, 0.12, 'galv', true);
  at('valve', 's', 4.3, 'riser', 0, 2.7, 0.12, 'steel', true);
  at('valve', 'n', 5.75, 'run', 2.45, 4.4, [[0, 0.13, 0.13, 'rust'], [0.17, 0.08, 0.07, 'galv']]);
  bulk('valve', 'e', -3.6, 2.0, 1.0);
  bulk('valve', 's', 7.2, 2.0, 0.8);
  at('bstair', 'n', 5.4, 'drums', 0, 1, 4);
  move(0, 0.36);
  at('bstair', 'n', 7.3, 'extinguish', 0.75, 1);
  bell('bstair', 6.4, 2.7, 1.3);
  on('vault', 4.1, 7.3, 'ingots', 0, 0, 5, 1);
  on('vault', 4.1, 8.7, 'ingots', 0.05, 0, 4, 2, '#copper');
  on('vault', 4.1, 10.2, 'ingots', 0, 0, 6, 3);
  on('vault', 7.1, 10.2, 'ingots', PI / 2, 0, 5, 4);
  at('vault', 'e', 7.1, 'scale');
  move(-0.5, 0);
  bell('vault', 5.6, 8.6, 1.4);
  at('bcorr', 'e', 1.5, 'run', 2.42, 3.8, [[0, 0.16, 0.16, 'rust'], [0.2, 0.09, 0.08, 'galv'], [-0.17, 0.08, 0.06, 'copper']]);
  at('bcorr', 'e', -5.0, 'run', 2.42, 2.8, [[0, 0.16, 0.16, 'rust'], [0.2, 0.09, 0.08, 'galv']]);
  at('bcorr', 'e', 9.2, 'run', 2.42, 3.2, [[0, 0.16, 0.16, 'rust'], [0.2, 0.09, 0.08, 'galv']]);
  at('bcorr', 'w', 5.2, 'extinguish', 0.75, 1);
  at('bcorr', 's', 9.0, 'hoses', 1.1);
  for (const z of [-9.4, -3.4, 5.4]) bell('bcorr', 9, z, 1.1, { drop: 0.36, w: 0.32 });
  bulk('bcorr', 's', 8.45, 2.0, 0.6);
  // boilers: two shells side by side, their doors to the east wing's stokers
  on('boiler', 13.3, -9.0, 'steamboiler', PI, 0, 'l_fire1');
  K('l_fire1', 11.5, -2.05, -9.35, FIRE, 1.7, { dir: [-1, -0.25, 0], out: 74, in: 30, range: 6 }, 0.35);
  lamps.at(-1).prop = 'steamboiler_1';
  on('boiler', 14.85, -6.95, 'coalheap', 0.02);
  at('boiler', 'e', -5.9, 'shovel');
  at('boiler', 'w', -10.0, 'riser', 0, 2.7, 0.16, 'rust', true);
  at('boiler', 'e', -8.0, 'riser', 0, 2.7, 0.2, 'galv', false);
  at('boiler', 's', 11.6, 'run', 2.4, 2.8, [[0, 0.18, 0.18, 'rust'], [0.22, 0.1, 0.09, 'copper']], true);
  at('boiler', 'w', -4.6, 'controls2', 1.0);
  bell('boiler', 11.2, -5.4, 1.5);
  bell('boiler', 14.4, -5.0, 0.9, { drop: 0.36, w: 0.32 });
  at('switch', 'e', 0.4, 'switchgear', 0, 4);
  at('switch', 'n', 11.4, 'transformer');
  move(0, 0.55);
  at('switch', 's', 14.0, 'switchgear', 0, 2);
  at('switch', 'w', 1.6, 'breakerbox', 1.1);
  at('switch', 'w', 0.7, 'breakerbox', 1.1);
  at('switch', 's', 11.2, 'notice', 1.3, 'warn_volt', 0.42, 0.55);
  Lm('l_board', 14.6, -1.7, 0.2, GREEN, 0.1);
  tube('switch', 12.4, 0.0, PI / 2, 1.5);
  at('cores', 'n', 14.6, 'coreoven', 0, 'l_oven');
  K('l_oven', 14.6, -2.05, 4.45, FIRE, 1.0, { dir: [0, -0.2, 1], out: 72, in: 30, range: 5 }, 0.3);
  lamps.at(-1).prop = 'coreoven_1';
  at('cores', 'w', 9.6, 'bins', 0, 2.2, 4, 21);
  at('cores', 'e', 6.6, 'bins', 0, 2.4, 4, 22);
  on('cores', 12.6, 7.0, 'bins', 0, 0, 2.2, 4, 23);
  on('cores', 12.6, 6.98, 'bins', PI, 0, 2.2, 4, 24);
  at('cores', 's', 12.6, 'steelbench', 0, 2.2, 10);
  on('cores', 11.2, 4.1, 'sacks');
  bell('cores', 12.4, 5.2, 1.4);
  bell('cores', 13.2, 9.0, 1.4);
  // tunnel
  at('tunnel', 'n', -8.0, 'run', 1.9, 13, [[0, 0.2, 0.2, 'rust'], [-0.3, 0.16, 0.15, 'galv'], [0.22, 0.1, 0.09, 'copper']], true);
  at('tunnel', 's', -7.0, 'run', 2.2, 14.6, [[0, 0.1, 0.1, 'rubberised'], [0.12, 0.08, 0.05, 'rubberised']].map(q => [q[0], q[1], q[2], 'metal_dark']));
  at('tunnel', 's', -5.5, 'crates', 0, 1, 9);
  move(0, -0.5);
  at('tunnel', 'n', 1.0, 'drums', 0, 1, 12);
  move(0, 0.36);
  for (const x of [-14.2, -9.6, -3.2, 1.6]) bulk('tunnel', 's', x, 1.75, 0.85);
  // ════════════════════════ outside walls
  const S = 11.155,
    N = -11.155,
    W = -16.155,
    Ea = 16.155;
  const swan = (x, y, z, yaw, power = 4.5, c = WARM, tone) => {
    const s = [Math.sin(yaw), Math.cos(yaw)],
      id = next('out');
    put('swan', x, y, z, yaw, K(id, x + s[0] * 0.7, y - 0.24, z + s[1] * 0.7, c, power, { dir: [s[0] * 0.18, -1, s[1] * 0.18], out: 64, in: 30, range: 8.5 }), 0.7, tone);
  };
  swan(9, 3.15, S, 0, 4);
  swan(-11.5, 3.3, S, 0, 6, MERC, '#ice');
  swan(-10, 3.3, N, PI, 6, MERC, '#ice');
  swan(9, 3.15, N, PI, 4);
  swan(W, 3.6, 2.8, -PI / 2, 5, MERC, '#ice');
  swan(Ea, 6.0, 0.6, PI / 2, 4);
  put('notice', -2, 2.98, S + 0.125, 0, 'firm', 4.6, 0.67, '#ink');
  put('notice', -12.0, 2.6, S, 0, 'keep_clear', 0.9, 0.22);
  put('notice', 10.6, 1.4, S, 0, 'warn_smoke', 0.52, 0.28);
  put('wallfan', 1.9, 4.7, N, PI);
  for (const [x, z, a] of [[-7.9, S, 0], [3.4, S, 0], [-7.02, N, PI], [3.2, N, PI], [15.6, N, PI]]) put('riser', x, 0, z, a, 6.0, 0.1, 'metal_dark'); // rain pipes
  put('riser', W, 0, -4.4, -PI / 2, 6.2, 0.1, 'metal_dark');
  put('riser', Ea, 0, 3.6, PI / 2, 6.0, 0.1, 'metal_dark');
  put('breakerbox', 14.9, 1.1, S, 0);
  put('gascyl', 2.2, 0, N, PI, 4);
  // piers between the bays, where no door or window is
  for (const x of [-15.5, -7.55, -2.25, 1.8, 7.45, 10.35, 13.12, 15.6]) put('pier', x, 0, S, 0, 6.1, 0.4);
  for (const x of [-15.5, -12.5, -7.45, -3.35, 0.55, 3.75, 7.4, 10.6, 15.3]) put('pier', x, 0, N, PI, 6.1, 0.4);
  for (const z of [-10.6, -5.2, 4.3, 10.6]) put('pier', W, 0, z, -PI / 2, 6.1, 0.4);
  for (const z of [-10.6, -7.25, -4.0, 2.95, 6.95, 10.5]) put('pier', Ea, 0, z, PI / 2, 6.1, 0.4);
  // the fire escape: rails of its landing
  put('guard', 17.0, 3, 1.46, 0, 1.9, 'steel');
  put('guard', 17.96, 3, 0.5, PI / 2, 1.9, 'steel');
  // ════════════════════════ the yard
  const pole = (x, z, yaw, power = 30, h = 5.6) => {
    const id = next('street'),
      s = [Math.sin(yaw), Math.cos(yaw)];
    put('pole', x, 0, z, yaw, K(id, x + s[0] * 1.22, h - 0.2, z + s[1] * 1.22, SOD, power, { dir: [s[0] * 0.12, -1, s[1] * 0.12], out: 66, in: 22, range: 15 }, 0.03), h);
  };
  pole(-6.9, 13.6, 0);
  pole(4.2, 14.9, 0);
  pole(18.6, 11.4, 0.8);
  pole(24.4, -3.2, -PI / 2);
  pole(-22.0, -2.6, PI / 2);
  pole(-12.6, -14.7, PI, 24);
  pole(5.4, -14.7, PI, 24);
  put('wagon', -13.4, 0.02, -16.4, 0);
  put('wagon', 6.2, 0.02, -19.0, 0, 7.6);
  put('skip', -21.6, 0, -8.6, PI / 2, 1);
  put('skip', -20.6, 0, 9.6, 0.15, 2);
  put('scrap', -24.4, 0, 1.6, PI / 2, 3.6, 1);
  put('scrap', -24.2, 0, 13.4, 0.4, 3.2, 2);
  put('scrap', -23.8, 0, -13.0, 1.0, 2.8, 3);
  put('drums', -18.9, 0, 5.6, 0.4, 5, 21);
  put('drums', -17.0, 0, -6.6, 1.4, 3, 22);
  put('tarpheap', -19.3, 0, 13.0, 0.3, 2.2, 1.1, 1.3);
  put('crates', -14.0, 0, 13.6, 0.1, 2, 31);
  put('crates', -4.6, 0, 13.0, -0.2, 1, 32);
  put('crates', 1.4, 0, 14.4, 0.2, 2, 33);
  put('car', -6.0, 0, 18.4, PI / 2 + 0.03, '#ink');
  put('van', 9.4, 0, 18.6, 0);
  put('car', 22.0, 0, -7.85, PI, '#crimson');
  put('car', 22.0, 0, 8.6, PI, '#gunmetal');
  put('car', 21.9, 0, -2.45, 0, '#navy');
  put('bikeshed', 18.7, 0, 9.0, -PI / 2);
  put('bike', 18.6, 0, 8.3, 0.1, '#forest');
  put('bike', 18.6, 0, 9.4, 0.05, '#brickred');
  put('crates', 3.4, 0, -13.0, 0.2, 2, 34);
  put('drums', -3.6, 0, -13.0, 0.4, 4, 35);
  put('tarpheap', 12.4, 0, -15.4, 0.05, 2.4, 1.2, 1.2);
  put('pallet', -7.4, 0, -12.6, 0.3);
  put('barrel', 13.0, 0, 12.4, 0, true);
  put('bin', 3.1, 0, 11.7, 0, '#iron');
  put('gascyl', 16.42, 0, -7.25, PI / 2, 5);
  // no flowers here
  for (const p of props)
    if (p.type === 'sideboard') for (const q of p.parts) if (q.tex === 'leaves') Object.assign(q, { tex: 'swatch', s: [0.01, 0.01, 0.01] });
  return finish({
    leaf: o => (/front|back|escape|coal|drain|tunnel|cast_|boiler|switch|vault|comp|fettle$/.test(o.id) ? 'door_steel' : 'door_office'),
    signs: Object.fromEntries(Object.entries(PLATE).map(([k, v]) => [k, v])),
    fromOutside: new Set(['corr', 'boiler', 'tunnel']),
    hallway: /corr|landing|stairs|walk|cast/,
    skirt: r => (/board|manager|draw|clerks|accounts|office|time/.test(r.id) && r.level >= 0 ? 'wood_dark' : null),
  });
}
