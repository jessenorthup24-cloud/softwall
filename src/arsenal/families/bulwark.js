// BWK-12 Bulwark: a combat shotgun with two ways to work. SEMI reloads itself with every shot, PUMP is worked by hand: slower, but all of the gas goes behind
// the shot and nothing moves while he aims. Its model is made by tools/guns/bulwark.py.
const P = (...a) => a;
export const bulwark = {
  after: 'pump',
  prefix: 'Bulwark',
  ref: ['pump', 'field'],
  hip: [0.112, -0.166, -0.335, 0.055, 0.11, -0.09],
  eject: [0.021, -0.003, -0.14],
  sound: 'g12',
  first: 0,
  hand: 'ar', // family that lends the right hand: a grip straight behind the trigger, as on a rifle
  reach: 0.055, // how much further out the left hand holds than on the ref guns
  bolt: 0.06, // how far the bolt goes back in its port, whichever way it is worked
  stroke: 0.08, // and the forend, back over the bare part of the shroud
  bases: { Bulwark_Base_NoRail: 'Plain receiver', Bulwark_Base_Rail: 'Railed receiver' },
  pool: { role: 'shotgun', attack: 1, defend: 2 },
  family: {
    name: 'BWK-12 Bulwark',
    cls: 'shotgun',
    role: 'Self-loading or by hand',
    action: 'pump',
    tube: true,
    cal: '12 ga',
    st: {
      damage: 16.5,
      headMul: 1.6,
      rpm: 215,
      modes: ['semi', 'pump'],
      pellets: 9,
      hip: 2.9,
      ads: 1.95,
      v: 2.85,
      h: 0.66,
      kick: 2.7,
      mag: 8,
      mags: 4,
      reload: 0.6,
      empty: 0.95,
      ads_t: 285,
      move: 0.93,
      pen: 0.42,
      caliber: 1.0,
      range: P(6, 17, 0.28),
    },
    // what a mode does to the numbers above, as factors. self: the gun works its own action (src/arsenal/rules.js inMode)
    ways: {
      semi: { self: true },
      pump: { self: false, rpm: 0.34, damage: 1.17, spreadHip: 0.92, spreadAds: 0.88, recoilV: 1.08, recoilH: 0.6 },
    },
    casing: 'Shell12ga_Spent_Buck',
    live: 'Shell12ga_Live_Buck',
    // climbs to the right, then falls back over to the left
    pattern: [P(0.15, 1.1), P(0.6, 1), P(0.9, 0.9), P(0.2, 0.95), P(-0.8, 0.9), P(-0.9, 0.85), P(-0.1, 0.9), P(0.7, 0.85)],
  },
  rules: [
    // barrels, shrouds
    [/Barrel_Short/, { range: -14, ads: -9, hip: -6, move: 3, v: 6, j: 8, choke: 10 }],
    [/Barrel_Standard/, {}],
    [/Barrel_Long/, { range: 20, choke: -10, v: -6, j: -6, ads: 8, move: -2 }],
    [/HeatShield_Slotted/, { vis: -10, melee: 1, ads: 2 }],
    [/HeatShield_Perforated/, { vis: -8, melee: 1, ads: 1 }],
    [/HeatShield_Cutaway/, { vis: -4, ads: -2, move: 1 }],
    // magazine tubes
    [/Mag_Tube_5/, { mag: 5, ads: -7, move: 3 }],
    [/Mag_Tube_8/, { mag: 8 }],
    [/Mag_Tube_10/, { mag: 10, ads: 7, move: -3, v: -3 }],
    // forends
    [/Forend_Ribbed/, { v: -5, h: -6 }],
    [/Forend_Side_Rail/, { v: -4, h: -4, ads: 1 }],
    [/Light_Cap_Clamp/, { light: 1.2, ads: 2 }],
    // the stock goes nowhere, it is only folded or not. Folded: quick, and it kicks. Unfolded: held down, slower to bring up
    [/Stock_Folded/, { ads: -8, move: 3, v: 10, h: 8, j: 12, hip: -3 }],
    [/Stock_Unfolded/, { ads: 7, move: -2, v: -12, h: -10, j: -18, sway: -18 }],
    // sights
    [/FrontSight_Fiber_Rod/, { ads: -4 }],
    [/FrontSight_Big_Dot/, { ads: -3, hip: -2 }],
    [/Sight_Open_Notch/, { ads: -3 }],
  ],
};
