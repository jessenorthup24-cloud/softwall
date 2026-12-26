// What people call the places of Villa Dorada, and what the chief says about it.
import { num, Num } from '../../brief/num.js';
const WHERE = ['at the main gate', 'in the rose garden, to the west', 'in the service yard, to the east', 'on the terrace by the sea'];
export const words = {
  WHERE,
  // doors by the name a man would use for them
  DOOR: {
    door_front: 'the front door',
    door_great_n: 'the terrace doors',
    door_great_w: 'the terrace doors',
    door_great_e: 'the terrace doors',
    door_kitchen_n: 'the kitchen door',
    door_master_terrace: 'the balcony door',
    door_deck: 'the sun deck door',
    door_garage_n: 'the garage side door',
    door_vault: 'the vault door',
    door_passage: 'the tunnel door',
  },
  // landmarks, by the type of the prop
  MARK: {
    centretable: 'by the flowers',
    jaguar: 'by the jaguar',
    pillar: 'behind the column',
    divan: 'behind the sofa',
    chesterfield: 'behind the sofa',
    hearth: 'by the fireplace',
    kisland: 'behind the kitchen island',
    range: 'by the stove',
    tallrun: 'by the ovens',
    banquet: 'behind the dining table',
    bossdesk: 'behind the desk',
    library: 'by the books',
    strongbox: 'by the safe',
    gunrack: 'by the gun rack',
    barfront: 'behind the bar',
    backbar: 'behind the bar',
    grand: 'behind the piano',
    cardtable: 'at the card table',
    recliner: 'behind the seats',
    vitrine: 'behind the glass cases',
    aquarium: 'by the fish tank',
    kingbed: 'behind the bed',
    tub: 'behind the bath tub',
    closet: 'by the wardrobes',
    watchcase: 'by the watches',
    watchdesk: 'by the screens',
    moneytable: 'by the money',
    moneypallet: 'behind the money',
    vaultrack: 'by the shelves',
    packtable: 'behind the packing tables',
    drumsblue: 'by the drums',
    winewall: 'by the wine',
    cask: 'by the barrels',
    barreltable: 'by the barrels',
    poolfilter: 'behind the filters',
    pool: 'behind the pool table',
    roulettetable: 'behind the roulette',
    arcade: 'by the arcade machines',
    fountain: 'behind the fountain',
    balustrade: 'behind the balustrade',
    cabanabed: 'by the day bed',
    sunbed: 'by the sun beds',
    firepit: 'by the fire',
    urn: 'by the planter',
    crate: 'behind the crates',
  },
  STAIR: { grand_w: 'west stairs', grand_e: 'east stairs', lower: 'cellar stairs', passage: 'tunnel steps', terrace: 'balcony steps', deck: 'deck steps', pool: 'pool steps' },
  ON: /stairs|steps|landing|gallery|terrace|deck|balcony/i, // "on the", everything else is "in the"
  outside: p => (p.z > 8 ? 'front drive' : p.z < -9 ? 'terrace' : p.x < -16 ? 'rose garden' : 'service yard'),
  // the four starting points as a way out
  WAY: ['the main gate', 'the rose garden', 'the service yard', 'the cliff path'],
  LEVEL: { '-1': 'Cellar', 0: 'Ground', 1: 'Upstairs' },
  it: 'villa',
  inside: 'They are in the house!',
  FROM: [
    [
      'Main gate, south side. The drive goes round the fountain, straight to the front door.',
      'You are inside the gate. Two garage doors on the right, the big door in the middle.',
      'South side of the villa. There is not much cover on that drive but the fountain.',
    ],
    [
      'Rose garden, west side. Dining room and office are behind those windows.',
      'You are in the rose garden. The steps on the left go up to the balcony of the master bedroom.',
      'West side, by the statue. Kitchen on the left, office on the right.',
    ],
    [
      'Service yard, east side. The garage is in front of you, and steps go up to the sun deck.',
      'You are behind the garage. From the sun deck a door leads into the games room.',
      'East side. Garage, bar, and the pool house over by the cliff.',
    ],
    [
      'Cliff path, north side. The pool is in front of you and the great room behind it.',
      'You came up from the sea. The tunnel to the cellar starts in the pool house.',
      'North side, on the terrace. Three glass doors into the great room, one into the kitchen.',
    ],
  ],
  GOAL: {
    attack: {
      great: [
        'The device goes in the great room or the entrance hall.',
        'Target is the middle of the house. Great room, or the hall in front of it.',
        'Plant on the ground floor, right in the middle. The gallery looks down on both rooms.',
      ],
      master: [
        'The device goes upstairs, master bedroom or dressing room.',
        'Target is the bedroom of the boss, or the room with his suits.',
        'Plant on the top floor, north west corner. The balcony goes straight in.',
      ],
      cellar: [
        'The device goes in the cellar, packing room or vault.',
        'Target is below ground: where they pack it, or where they keep the money.',
        'Plant downstairs, east side. Packing room or vault, one door between them.',
      ],
    },
    defend: {
      great: [
        'You hold the great room and the entrance hall. Nobody plants in either.',
        'They want the middle of the house. Too many doors to watch alone.',
        'Ground floor, middle. Great room and hall are yours.',
      ],
      master: [
        'You hold the master bedroom and the dressing room.',
        'They want the rooms of the boss. Mind the balcony.',
        'Top floor, north west corner. Bedroom and dressing room are yours.',
      ],
      cellar: [
        'You hold the packing room and the vault.',
        'They want the cellar. Make every step on those stairs expensive.',
        'Below ground this time. Packing room and vault, one door between them.',
      ],
    },
  },
  COUNT: {
    attack: [
      f => `We think there are ${num(f.them)} of them. There are ${num(f.us)} of you.`,
      f => `Somebody in there talked to us. He says ${num(f.them)}.`,
      f => `${Num(f.them)} inside, as far as we can tell. They are well paid.`,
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
      great: [
        'Three glass doors on the terrace, one big door in the front. Pick the one they do not expect.',
        'The gallery upstairs looks down on both rooms. Take it and the floor below is yours.',
        'Both rooms are open to the roof. Shoot the chandeliers if you want it darker.',
        'You can come through the dining room or the bar. Those walls are soft.',
      ],
      master: [
        'The balcony door opens right into the bedroom. The steps are outside, on the west side.',
        'From the gallery it is one door to the landing and one more to the bedroom.',
        'The wall between bathroom and dressing room is soft.',
        'The kitchen is right below. You can shoot through that ceiling.',
      ],
      cellar: [
        'The tunnel from the pool house ends in the plant room, next door. Long, straight and no cover.',
        'Stairs in the service hall, tunnel from the pool house. That is all, unless you make a hole.',
        'Hatches in the bar and the trophy room go straight down.',
        'The outside walls down there are concrete. The inside ones are not.',
      ],
    },
    defend: {
      great: [
        'Four big doors and the whole gallery. Nail the terrace shut first.',
        'Take the gallery. From up there you see the hall and the great room.',
        'The sofas are real cover, the columns are better.',
        'Expect them from the terrace. It is the shortest way in.',
      ],
      master: [
        'Balcony, landing, and the wall to the guest room is not far. Steel helps.',
        'If you hear steps on the balcony, do not stand in front of the glass.',
        'They can shoot through the floor from the kitchen. Keep moving.',
        'One door joins your two rooms. The other way is through the bathroom.',
      ],
      cellar: [
        'Stairs, tunnel, and two hatches above you. Steel goes on hatches too.',
        'Somebody has to listen at the tunnel door.',
        'Concrete outside, soft walls inside. Steel the ones to the hall.',
        'The vault has thick walls only to the outside. Do not trust the others.',
      ],
    },
  },
  LIGHT: {
    attack: [
      'The sun is going down behind the terrace. Come from there and they look into it.',
      'Every lamp in the house is on. Shoot out the ones that light you.',
      'The pool is lit. Anybody walking past it can be seen from upstairs.',
      'A laser shows them where you are. Switch it off before you wait for somebody.',
    ],
    defend: [
      'The sun is low over the sea. Do not look into it from the great room.',
      'Lamps can be shot out. Do it before they come, not while they do.',
      'Stand where the chandeliers do not reach. Let them walk through the light.',
      'Keep your own light off while you wait. It points straight at you.',
    ],
  },
  // said here in place of the sentences that speak of a house, by the pool they belong to (brief/report.js)
  MORE: {
    zquiet: [
      [f => f.quiet, f => `${Num(f.them)} men inside, bored ones. Crouch, and take the boards off by hand. A charge wakes the whole estate.`],
      [f => !f.quiet, f => `${Num(f.them)} guards, and your guns have no suppressors. The first shot wakes all of them.`],
    ],
    callz_alarm: ['That woke the whole estate. Go and get them.'],
    advattack: [
      'Look at the house through your tablet before you go in. A red smudge means somebody is standing about there.',
      [f => f.site === 'master', 'Send one team up the balcony steps while the other takes the landing.'],
      [f => f.site === 'cellar', 'Hold the stairs, go in through the tunnel. They cannot face both.'],
      [f => f.site === 'great', 'Put two men on the gallery before anybody crosses the floor.'],
    ],
    advdefend: [
      [f => f.site === 'master', 'Order two men to hold the landing. The balcony you can hear.'],
      [f => f.site === 'cellar', 'Give the stairs and the tunnel a man on hold each and stay between them.'],
      [f => f.site === 'great', 'Order a hold on the gallery. The glass you will hear anyway.'],
    ],
  },
};
