// What people call the places of the Calloway Works, and what the chief says about it. A sentence nobody has recorded stays silent: tools/voice/lines.mjs
import { num, Num } from '../../brief/num.js';
const WHERE = ['at the front gate', 'on the rail siding', 'in the scrap yard, to the west', 'in the car park, to the east'];
export const words = {
  WHERE,
  // doors by the name a man would use for them
  DOOR: {
    door_front: 'the front door',
    door_back: 'the back door',
    door_escape: 'the fire escape',
    door_coal: 'the coal door',
    door_drain: 'the tunnel door',
  },
  // landmarks, by the type of the prop
  MARK: {
    furnace: 'by the furnace',
    flasks: 'behind the moulds',
    quench: 'by the tank',
    sandheap: 'by the sand heap',
    forklift: 'by the forklift',
    crates: 'behind the crates',
    drums: 'by the drums',
    steelbench: 'at the workbench',
    grinder: 'by the grinders',
    blaster: 'by the blast cabinet',
    lockers: 'by the lockers',
    fountain: 'by the sink',
    canteentable: 'at the table',
    labbench: 'by the lab bench',
    drawboard: 'by the drawing board',
    planchest: 'by the plan chest',
    patterns: 'behind the shelves',
    bins: 'behind the shelves',
    boardtable: 'at the table',
    workdesk: 'by the desk',
    filing: 'by the filing cabinet',
    safe: 'by the safe',
    steamboiler: 'by the boiler',
    coalheap: 'by the coal',
    switchgear: 'by the switchboard',
    compressor: 'by the compressor',
    ingots: 'behind the pallets',
    coreoven: 'by the oven',
    toolchest: 'by the tool chest',
    car: 'behind the car',
    van: 'behind the van',
    wagon: 'behind the wagon',
    skip: 'behind the skip',
    scrap: 'behind the scrap',
  },
  STAIR: { main: 'main stairs', lower: 'lower stairs', crane: 'hall stairs', coal: 'coal steps', drain: 'tunnel steps', escape: 'fire escape' },
  ON: /stairs|steps|escape|siding|landing|gantry|dock/i, // "on the", everything else is "in the"
  outside: p => (p.z > 11 ? 'front yard' : p.z < -11 ? 'rail siding' : p.x < -16 ? 'scrap yard' : 'car park'),
  // the four starting points as a way out
  WAY: ['the front gate', 'the rail siding', 'the scrap yard', 'the car park'],
  LEVEL: { '-1': 'Cellar', 0: 'Ground', 1: 'Upstairs' },
  it: 'works',
  inside: 'They are in the building!',
  FROM: [
    [
      'Front gate, south side. Two steel shutters on the left, front door on the right.',
      'You are in the front yard. The loading dock is behind those shutters, the offices are to the right.',
      'South side of the works. Stay out of the light of the street lamps while you can.',
    ],
    [
      'Rail siding, north side. One shutter on the right, straight into the casting hall.',
      'You are on the tracks behind the building. Back door on the left, coal steps next to it.',
      'North side, by the wagons. The coal steps go down to the boilers.',
    ],
    [
      'Scrap yard, west side. The steps in front of you go down to the service tunnel.',
      'You are in the scrap yard. No door here but the tunnel, and a wall you can open.',
      'West side, behind the skips. The tunnel comes out in the cellar, on the far side of the hall.',
    ],
    [
      'Car park, east side. The fire escape goes up to accounts.',
      'You are between the parked cars. Offices in front of you, and an iron stair to the top floor.',
      'East side. Canteen on the right, laboratory in the middle, office on the left.',
    ],
  ],
  GOAL: {
    attack: {
      floor: [
        'The device goes in the casting hall or the fettling shop.',
        'Target is the shop floor. The casting hall, or the fettling shop next to it.',
        'Plant on the ground floor, west half. The furnace is still hot, so mind where you put it.',
      ],
      drawing: [
        'The device goes upstairs, drawing office or pattern loft.',
        'Target is the drawing office and the pattern loft, above the dock.',
        'Plant on the top floor, south west corner. One door between the two rooms.',
      ],
      power: [
        'The device goes in the cellar, boiler room or switch room.',
        'Target is below ground: the boilers and the switchboard.',
        'Plant downstairs, east side. Boiler room or switch room, one door between them.',
      ],
    },
    defend: {
      floor: [
        'You hold the casting hall and the fettling shop. Nobody plants in either.',
        'They want the shop floor. It is big, so do not try to watch all of it alone.',
        'Ground floor, west half. The hall and the fettling shop are yours.',
      ],
      drawing: [
        'You hold the drawing office and the pattern loft.',
        'They want the two rooms above the dock. Keep them off the gantry.',
        'Top floor, south west corner. Drawing office and loft are yours.',
      ],
      power: [
        'You hold the boiler room and the switch room.',
        'They want the cellar. Make every step on those stairs expensive.',
        'Below ground this time. Boilers and switchboard, one door between them.',
      ],
    },
  },
  COUNT: {
    attack: [
      f => `We think there are ${num(f.them)} of them. There are ${num(f.us)} of you.`,
      f => `The night watchman counted ${num(f.them)} before he ran.`,
      f => `${Num(f.them)} inside, as far as we can tell. That is hammering you hear.`,
      f => `${Num(f.them)} of them, probably. Every door and window is boarded up.`,
    ],
    defend: [
      [f => f.at.length > 1, f => `We think they split up. Movement ${WHERE[f.at[0]]}, and maybe more ${WHERE[f.at[1]]}.`],
      f => `${Num(f.them)} of them outside, we think. At least some are ${WHERE[f.at[0]]}.`,
      f => `Best guess is ${num(f.them)} of them. Someone was seen ${WHERE[f.at[0]]}.`,
      f => `${Num(f.them)} against your ${num(f.us)}, probably. First ones showed up ${WHERE[f.at[0]]}.`,
    ],
  },
  WAYS: {
    attack: {
      floor: [
        'Three shutters lead to the shop floor. They are sheet steel, a charge goes through them.',
        'There is a gantry all along two sides of the hall. Whoever is up there sees everything.',
        'The hall is open to the roof. Do not cross it in the light if you can shoot the lamps first.',
        'Hatches in the loft and the drawing office drop into the dock and the fettling shop.',
        'The steel plates in the hall floor lie over the tunnel. Loud, but they do come up.',
      ],
      drawing: [
        'The gantry in the hall leads to the drawing office. So do the windows on to the hall.',
        'Iron stairs in the hall, stone stairs in the middle, fire escape on the east side.',
        'The floor up there is planks. From the dock you can shoot straight through it.',
        'Windows on the south side, two for each room. Both rooms have a hatch in the floor.',
      ],
      power: [
        'The coal steps on the north side end right in the boiler room.',
        'The tunnel from the scrap yard comes out in the valve room. Long, straight and no cover.',
        'Hatches in the canteen and the laboratory are right above both rooms.',
        'The outside walls down there are concrete. The inside ones are not.',
      ],
    },
    defend: {
      floor: [
        'Three shutters, two doors and five big windows. The boards only buy you time.',
        'Take the gantry before they do. From up there you see the whole hall.',
        'Hatches above the dock and the fettling shop. If you hear steps upstairs, look up.',
        'The wall to the lockers is soft, and so is the one to the dock. Steel helps.',
      ],
      drawing: [
        'They can come along the gantry, up the stairs, or through the windows from the hall.',
        'Your floor is only planks. If someone stops walking down there, move.',
        'One door joins your two rooms. The wall to the clerks office is soft, mind that one.',
        'Four windows on the south side. The boards are up, so listen for them.',
      ],
      power: [
        'Coal door, tunnel and the stairs. The rest comes through the ceiling.',
        'Two hatches above you, canteen and laboratory. Steel goes on hatches too.',
        'The coal door opens right into the boiler room. Somebody has to sit on that.',
        'Concrete outside, soft walls inside. Steel the ones to the corridor.',
      ],
    },
  },
  LIGHT: {
    attack: [
      'It is dark in there between the lamps. Your light works both ways, they see it too.',
      'Shoot the lamps if you prefer it dark. The furnace you cannot switch off.',
      'Moon is in the north. Not much help, but it does come through the roof.',
      'A laser shows them where you are. Switch it off before you wait for somebody.',
    ],
    defend: [
      'Watch for lights under the doors. They bring their own.',
      'Stand where the lamps do not reach. Let them walk through the light.',
      'Lamps can be shot out. Do it before they come, not while they do.',
      'Keep your own light off while you wait. It points straight at you.',
    ],
  },
  // said here in place of the sentences that speak of a house, by the pool they belong to (brief/report.js)
  MORE: {
    zquiet: [
      [f => f.quiet, f => `${Num(f.them)} men inside, bored ones. Crouch, and take the boards off by hand. A charge wakes the whole works.`],
      [f => !f.quiet, f => `${Num(f.them)} guards, and your guns have no suppressors. The first shot wakes all of them.`],
    ],
    callz_alarm: ['That woke the whole works. Go and get them.'],
    advattack: [
      'Look at the building through your tablet before you go in. A red smudge means somebody is standing about there.',
      [f => f.site === 'drawing', 'Leave two men on hold at the foot of the stairs, so nobody comes in behind you.'],
      [f => f.site === 'power', 'Hold one stair, go down the other. They cannot face both.'],
      [f => f.site === 'floor', 'Send one team along the gantry while the other goes in below.'],
    ],
    advdefend: [
      [f => f.site === 'drawing', 'Order two men to hold the gantry. That is where it will be decided.'],
      [f => f.site === 'power', 'Give each stair a man on hold and stay between them.'],
      [f => f.site === 'floor', 'Order a hold on the gantry. The shutters you will hear anyway.'],
    ],
  },
};
