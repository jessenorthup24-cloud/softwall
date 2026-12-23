// Texture layer table + sprite rects. Pure data (no three.js), shared by the texture loader, the baker (tools/house_bake.mjs) and props.
// 128x128 texels per layer = 2x2 m. Baked into assets/house/tex.png as an 8-column sheet in this order.
const T = [ // name, surface
  ['plaster', 'drywall'], ['wallpaper_green', 'drywall'], ['wallpaper_rose', 'drywall'], ['wallpaper_stripe', 'drywall'], ['wallpaper_kids', 'drywall'], ['paint_sand', 'drywall'], ['paint_terracotta', 'drywall'], ['paint_teal', 'drywall'],
  ['wood_panel', 'wood'], ['brick', 'brick'], ['siding', 'wood'], ['roof_tiles', 'tile'], ['roof_flat', 'concrete'], ['garage_door', 'metal'], ['wood_floor', 'wood'], ['carpet', 'fabric'],
  ['tile_kitchen', 'tile'], ['tile_bath', 'tile'], ['tile_wall', 'tile'], ['deck', 'wood'], ['concrete', 'concrete'], ['concrete_floor', 'concrete'], ['ceiling', 'drywall'], ['ceiling_joist', 'wood'],
  ['osb', 'wood'], ['stud', 'wood'], ['rafter', 'wood'], ['insulation', 'fabric'], ['gypsum', 'drywall'], ['brick_core', 'brick'], ['scorch', 'dirt'], ['steel_reinforce', 'metal'],
  ['boards', 'wood'], ['glass', 'glass'], ['metal', 'metal'], ['metal_dark', 'metal'], ['wood_dark', 'wood'], ['wood_light', 'wood'], ['wood_white', 'wood'], ['fabric_teal', 'fabric'],
  ['fabric_mustard', 'fabric'], ['fabric_linen', 'fabric'], ['leather', 'fabric'], ['rug', 'fabric'], ['plastic', 'plastic'], ['plastic_dark', 'plastic'], ['cardboard', 'paper'], ['leaves', 'grass'],
  ['grass', 'grass'], ['dirt', 'dirt'], ['asphalt', 'concrete'], ['paving', 'concrete'], ['stone', 'brick'], ['swatch', 'plastic'], ['sheet_app', 'metal'], ['sheet_art', 'paper'],
  ['sheet_books', 'paper'], ['sheet_misc', 'plastic'], ['sheet_veh', 'metal'], ['sheet_tools', 'metal'], ['sheet_door', 'wood'], ['rug_blue', 'fabric'], ['bark', 'wood'], ['paint_lilac', 'drywall'], ['paint_olive', 'drywall'], ['paint_slate', 'drywall'], ['paint_butter', 'drywall'], ['rug_runner', 'fabric'], ['rug_retro', 'fabric'], ['rug_green', 'fabric'], ['copper', 'metal'], ['sheet_yard', 'metal'],
];
export const LAYER_NAMES = T.map(t => t[0]);
export const LAYERS = Object.fromEntries(T.map((t, i) => [t[0], i]));
export const LAYER_SURFACE = Object.fromEntries(T);
export const TEXELS = 128, COLS = 8, ROWS = 9;
// 64 flat colours, 8x8 cells of 16 texels
export const SWATCH = {
  white: '#ece6d8', cream: '#dfd0b0', sand: '#c9b48c', tan: '#a98d63', brown: '#7a5a3c', umber: '#523a2a', soot: '#2c2523', black: '#1a1a1f',
  snow: '#f5f3ec', silver: '#b9bec2', grey: '#8b9196', slate: '#5b646c', iron: '#3c434b', ink: '#262b33', navy: '#2c3d5e', denim: '#46648c',
  sky: '#7fa8c4', ice: '#b7d3d8', teal: '#3f7f7c', sea: '#5fa79a', mint: '#a5cdb0', forest: '#38573c', leaf: '#5c8446', lime: '#93b04c',
  moss: '#6d7340', olive: '#535a34', lemon: '#ecd06a', gold: '#d9a63c', mustard: '#c08a2c', orange: '#dc7a34', rust: '#a8502c', brickred: '#8c3d2e',
  red: '#c4392f', crimson: '#8e2a34', rose: '#cf8076', pink: '#e2aaa0', plum: '#6d3f5b', violet: '#7f6aa3', lilac: '#b4a4cc', skin: '#d8a47c',
  copper: '#b87444', brass: '#c79f4f', chrome: '#d6dcdf', gunmetal: '#4a4f57', rubber: '#24262a', tyre: '#2d2f33', cork: '#b98a56', pine: '#cfa56c',
  oak: '#b07d45', walnut: '#6a452c', ebony: '#3a2820', birch: '#e0c493', terracotta: '#b9633f', clay: '#94523a', soil: '#4c382b', bone: '#e5dcc4',
  lampshade: '#f3d9a0', glowwarm: '#ffe2a6', screen: '#6fb3c4', ember: '#ff9a3c', neon: '#ff5e7a', bluelight: '#8fd0ff', shadow: '#17161a', chalk: '#cfcabd',
};
// name: [layer, x, y, w, h] in texels, origin top-left of the layer
export const SPRITES = {
  oven: ['sheet_app', 0, 0, 40, 40], washer: ['sheet_app', 40, 0, 40, 40], dryer: ['sheet_app', 80, 0, 40, 40], fridge: ['sheet_app', 0, 40, 40, 88], microwave: ['sheet_app', 40, 40, 32, 18],
  hob: ['sheet_app', 40, 58, 32, 32], monitor: ['sheet_app', 72, 40, 34, 20], clock: ['sheet_app', 106, 40, 16, 16], tv: ['sheet_app', 72, 60, 56, 32], fusebox: ['sheet_app', 40, 92, 20, 24], boiler: ['sheet_app', 60, 92, 30, 36], dishwasher: ['sheet_app', 90, 92, 36, 36], vent: ['sheet_app', 40, 116, 20, 12], socket: ['sheet_app', 120, 0, 8, 8], switch: ['sheet_app', 120, 8, 8, 8], thermostat: ['sheet_app', 120, 16, 8, 8],
  art_sea: ['sheet_art', 0, 0, 48, 32], art_hills: ['sheet_art', 48, 0, 48, 32], art_cat: ['sheet_art', 96, 0, 32, 40], art_fruit: ['sheet_art', 0, 32, 32, 28], art_abstract: ['sheet_art', 32, 32, 32, 40], art_fern: ['sheet_art', 64, 32, 24, 36], art_boat: ['sheet_art', 0, 60, 32, 24], art_family: ['sheet_art', 96, 40, 32, 24],
  poster_rocket: ['sheet_art', 0, 84, 30, 44], poster_dino: ['sheet_art', 30, 84, 30, 44], poster_band: ['sheet_art', 60, 84, 30, 44], map: ['sheet_art', 64, 68, 48, 16], poster_moon: ['sheet_art', 90, 84, 30, 44],
  books_a: ['sheet_books', 0, 0, 64, 20], books_b: ['sheet_books', 64, 0, 64, 20], books_c: ['sheet_books', 0, 20, 64, 20], books_d: ['sheet_books', 64, 20, 64, 20], books_kids: ['sheet_books', 0, 40, 64, 20], records: ['sheet_books', 64, 40, 64, 20], binders: ['sheet_books', 0, 60, 64, 20], jars: ['sheet_books', 64, 60, 64, 20], cans: ['sheet_books', 0, 80, 64, 20], bottles: ['sheet_books', 64, 80, 64, 20], clothes: ['sheet_books', 0, 100, 64, 28], toolsrow: ['sheet_books', 64, 100, 64, 28],
  road: ['sheet_misc', 0, 0, 64, 48], quilt: ['sheet_misc', 64, 0, 64, 48], dart: ['sheet_misc', 0, 48, 24, 24], calendar: ['sheet_misc', 24, 48, 20, 24], cork: ['sheet_misc', 44, 48, 36, 24], radio: ['sheet_misc', 80, 48, 24, 14], keyboard: ['sheet_misc', 80, 62, 24, 10], toyblock: ['sheet_misc', 104, 48, 16, 16], piano: ['sheet_misc', 0, 72, 96, 10], cereal: ['sheet_misc', 104, 64, 16, 22], bear: ['sheet_misc', 0, 82, 20, 20], chess: ['sheet_misc', 20, 82, 20, 20], laundry: ['sheet_misc', 40, 82, 28, 20], globe: ['sheet_misc', 68, 82, 16, 16], fire: ['sheet_misc', 0, 102, 40, 26], logs: ['sheet_misc', 40, 102, 32, 26], pizza: ['sheet_misc', 84, 86, 20, 20], label: ['sheet_misc', 72, 106, 24, 14], pool: ['sheet_misc', 96, 106, 32, 22], fridge_note: ['sheet_misc', 84, 82, 12, 4],
  wheel: ['sheet_veh', 0, 0, 32, 32], headlight: ['sheet_veh', 32, 0, 16, 10], taillight: ['sheet_veh', 48, 0, 10, 12], grille: ['sheet_veh', 32, 12, 40, 14], plate: ['sheet_veh', 58, 0, 22, 8], windscreen: ['sheet_veh', 80, 0, 48, 20], sidewin: ['sheet_veh', 80, 20, 48, 18], vanside: ['sheet_veh', 0, 32, 80, 44], vandoors: ['sheet_veh', 80, 38, 44, 48], cardoor: ['sheet_veh', 0, 76, 64, 24], bikewheel: ['sheet_veh', 0, 100, 28, 28], shedwin: ['sheet_veh', 64, 88, 32, 28], letterbox: ['sheet_veh', 96, 88, 16, 12], bbq: ['sheet_veh', 32, 100, 28, 20], crate: ['sheet_veh', 96, 100, 28, 28],
  pegboard: ['sheet_tools', 0, 0, 96, 56], drawers: ['sheet_tools', 0, 56, 40, 40], chest: ['sheet_tools', 40, 56, 40, 40], dresser: ['sheet_tools', 80, 56, 48, 40], cabinet: ['sheet_tools', 0, 96, 32, 32], cabinet2: ['sheet_tools', 32, 96, 32, 32], cabglass: ['sheet_tools', 64, 96, 32, 32], ladderbox: ['sheet_tools', 96, 0, 32, 56], suitcase: ['sheet_tools', 96, 96, 32, 24],
  win_lit: ['sheet_yard', 0, 0, 28, 36], win_lit2: ['sheet_yard', 28, 0, 28, 36], win_dark: ['sheet_yard', 56, 0, 28, 36], arcade_side: ['sheet_yard', 84, 0, 28, 52], heights: ['sheet_yard', 112, 0, 8, 48], jukebox: ['sheet_yard', 0, 36, 24, 40], postbox: ['sheet_yard', 24, 36, 16, 24], laptop: ['sheet_yard', 40, 36, 24, 16], neon: ['sheet_yard', 40, 52, 32, 14], street: ['sheet_yard', 24, 66, 48, 10], drain: ['sheet_yard', 64, 36, 20, 12], manhole: ['sheet_yard', 84, 52, 16, 16], news: ['sheet_yard', 100, 52, 16, 16],
  ...Object.fromEntries(['KITCHEN', 'DINING', 'LIVING', 'PANTRY', 'GARAGE', 'MUDROOM', 'MASTER', 'KIDS', 'BATH', 'STUDY', 'DRESSING', 'WORKSHOP', 'REC ROOM', 'BOILER', 'CELLAR', 'TERRACE', 'LAUNDRY', 'HALL'].map((t, i) => ['sign_' + t, ['sheet_yard', (i % 3) * 42, 80 + (i / 3 | 0) * 8, 40, 8]])),
  door_front: ['sheet_door', 0, 0, 58, 128], door_white: ['sheet_door', 64, 0, 58, 128],
};
const H = 0.06; // inset so nearest/mip sampling never picks the neighbour
export function spriteUV(name, face = 'front', part) { const s = SPRITES[name]; if (!s) throw new Error('sprite ' + name); let [layer, x, y, w, h] = s; if (part) { x += Math.round(w * part[0]); w = Math.round(w * (part[1] - part[0])); } return { face, layer, rect: [(x + H) / 128, 1 - (y + h - H) / 128, (x + w - H) / 128, 1 - (y + H) / 128] }; }
const SK = Object.keys(SWATCH);
// bevel: include the 1-texel light/dark rim of the cell, so small boxes get lit edges
export function swatchUV(name, face = 'all', bevel = false) { const i = SK.indexOf(name); if (i < 0) throw new Error('swatch ' + name); const x = (i % 8) * 16, y = (i >> 3) * 16; return { face, layer: 'swatch', rect: bevel ? [(x + H) / 128, 1 - (y + 16 - H) / 128, (x + 16 - H) / 128, 1 - (y + H) / 128] : [(x + 2) / 128, 1 - (y + 14) / 128, (x + 14) / 128, 1 - (y + 2) / 128] }; }
