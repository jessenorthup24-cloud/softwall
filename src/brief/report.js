// What the chief knows and how he says it. Facts are read from the running match; every sentence is picked because its facts hold,
// and none is used twice in a match. What he can only guess is said as a guess ("we think", "neighbours say").
import { G } from '../core/ctx.js';
import { T } from '../game/match.js';
export const CHIEF = { name: 'Abel Strand', call: 'Strand', title: 'Chief Abel Strand' };
const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'],
  num = n => NUM[n] || String(n),
  Num = n => num(n)[0].toUpperCase() + num(n).slice(1);
const WHERE = ['out on the street', 'in the back garden', 'in the side garden, to the west', 'on the east drive'];
// doors and windows by the name a man would use for them
const DOOR = {
  door_front: 'the front door',
  door_patio: 'the patio door',
  door_mud_e: 'the mud room door',
  door_cellar: 'the cellar door',
  door_garden: 'the workshop door',
  door_terrace: 'the terrace door',
};
export const nameOf = o => DOOR[o.id] || 'the ' + (roomName(o) || 'back') + (o.kind === 'window' ? ' window' : ' door');
const roomName = o => {
  const r = (o.rooms || []).map(id => G.nav.roomById?.(id)).find(q => q && !q.outdoor);
  return r ? r.name.toLowerCase() : '';
};

// ------------------------------------------------------------------ what happened: who got in where, how it ended
const seen = { entry: null, was: new Map() };
let last = null;
const used = new Set();
export const memory = {
  reset() {
    last = null;
    used.clear();
    seen.entry = null;
    seen.was.clear();
  },
  round() {
    seen.entry = null;
    seen.was.clear();
  },
  // the first attacker to go from outdoors to indoors, and through what
  watch() {
    if (seen.entry) return;
    for (const o of G.ops.list) {
      if (o.team !== 'attack' || !o.alive || o.civ) continue;
      const r = G.nav.room?.(o.pos),
        inn = !!r && !r.outdoor,
        w = seen.was.get(o.id);
      seen.was.set(o.id, inn);
      if (w !== false || !inn) continue;
      let best = null,
        bd = 2.2;
      for (const q of G.nav.openings || []) {
        if (!q.outside) continue;
        const d = Math.hypot(q.center.x - o.pos.x, q.center.z - o.pos.z) + Math.max(0, Math.abs(q.center.y - o.pos.y) - 1.4);
        if (d < bd) {
          bd = d;
          best = q;
        }
      }
      seen.entry = { by: best ? nameOf(best) : 'a hole in the ' + r.name.toLowerCase() + ' wall', hole: !best };
      return;
    }
  },
  end(e) {
    const M = G.match;
    last = { side: M.side, won: e.winner === 'us', reason: e.reason, site: M.site?.id, round: M.round, entry: seen.entry };
  },
  get last() {
    return last;
  },
};

// ------------------------------------------------------------------ facts
export function facts() {
  const M = G.match,
    L = G.ops.list,
    me = M.side,
    us = L.filter(o => o.team === me && !o.civ).length,
    them = L.filter(o => o.team !== me).length,
    mates = (G.squad?.mates?.() || L.filter(o => o.team === me && !o.isPlayer)).filter(o => o.alive),
    has = k => mates.filter(o => o.gear?.[k] > 0).map(o => o.name),
    [a, b] = M.score,
    w = M.winsNeeded - 1;
  return {
    side: me,
    rescue: G.rescue?.on ? { exit: G.rescue.exit.name, ride: G.rescue.tune.ride, quiet: !!M.cfg.quiet } : null,
    site: M.site?.id,
    siteName: M.site?.name || '',
    us,
    them,
    mates,
    round: M.round,
    a,
    b,
    mpUs: a >= w,
    mpThem: b >= w,
    from: M.staged.us,
    at: M.staged.them,
    last: last && last.round === M.round - 1 ? last : null,
    same: last?.site === M.site?.id,
    smoke: has('smoke'),
    flash: has('flash'),
    frag: has('frag'),
    charge: has('breach'),
    steel: M.reinforcements,
    pads: G.input?.touch,
  };
}

// ------------------------------------------------------------------ lines. [when, text]; when is optional
const and = l => (l.length < 2 ? l[0] : l.slice(0, -1).join(', ') + ' and ' + l.at(-1));
const FROM = [
  [
    'You are on the street, south side. Front door straight ahead.',
    'Street side. The hall is behind the front door, the garage is to its right.',
    'Front of the house. Living room windows on the left, garage on the right.',
    'You are looking north at the front of the house. Nice porch.',
  ],
  [
    'Back garden, north side. Patio door in front of you, cellar steps to its right.',
    'You are behind the house. Kitchen window on the right, laundry on the left.',
    'Back lawn. The patio door is the obvious way in, and they know that too.',
    'North side, on the grass. Dining room is right behind that patio door.',
  ],
  [
    'Side garden, west of the house. Kitchen window on the left, living room windows on the right.',
    'West side. No door here, only windows and walls. You will manage.',
    'You are on the west lawn with the sun at your back. They have it in their eyes.',
    'Side garden. Kitchen to the left, living room to the right, and no doorbell.',
  ],
  [
    'East drive. Mud room door on the right, garage window on the left.',
    'You are on the east side. The outside stairs go up to the terrace and the study.',
    'East drive, low sun ahead of you. Get into the shade of the wall quickly.',
    'The drive, east of the house. Mud room is the quiet way in. Terrace stairs are the high one.',
  ],
];
const GOAL = {
  attack: {
    ground: [
      'The device goes in the kitchen or the dining room.',
      'Plant on the ground floor, kitchen or dining room. An open arch joins them.',
      'Target is the kitchen and the dining room, north side of the ground floor.',
      'Kitchen or dining room. Pick the one with fewer people in it.',
    ],
    upper: [
      'The device goes upstairs, master bedroom or kids room.',
      'Target is the two bedrooms on the top floor, west side.',
      'Plant upstairs. Master bedroom or kids room, one door between them.',
      'Bedrooms this time. Upstairs, left half of the plan.',
    ],
    cellar: [
      'The device goes in the cellar, workshop or rec room.',
      'Target is below ground: the workshop and the rec room.',
      'Plant downstairs. Workshop or rec room, the cellar hall joins them.',
      'It is the cellar. Workshop or rec room. Mind your head on the way down.',
    ],
  },
  defend: {
    ground: [
      'You hold the kitchen and the dining room. Nobody plants in either.',
      'They want the kitchen or the dining room. They get neither.',
      'Ground floor. Kitchen and dining room are yours, keep it that way.',
      'Your two rooms are the kitchen and the dining room, north side.',
    ],
    upper: [
      'You hold the bedrooms upstairs, master and kids room.',
      'They want the bedrooms. Keep them off the top floor if you can.',
      'Top floor, west side. Master bedroom and kids room are yours.',
      'Upstairs this time. Two bedrooms, one door between them.',
    ],
    cellar: [
      'You hold the cellar. Workshop and rec room.',
      'They want the workshop or the rec room. Make the stairs expensive.',
      'Below ground this time. Workshop and rec room are yours.',
      'Cellar duty. Workshop, rec room, and the hall between them.',
    ],
  },
};
const COUNT = {
  attack: [
    f => `We think there are ${num(f.them)} of them. There are ${num(f.us)} of you.`,
    f => `Neighbours say ${num(f.them)} went in. Nobody has come out.`,
    f => `${Num(f.them)} inside, as far as we can tell. That is hammering you hear.`,
    f => `${Num(f.them)} of them, probably. The house is boarded up, every door and window.`,
    f => `A lady across the road counted ${num(f.them)}. She seems sure of herself.`,
    f => `Say ${num(f.them)} of them, against your ${num(f.us)}. Nobody has seen a face.`,
  ],
  defend: [
    [f => f.at.length > 1, f => `We think they split up. Movement ${WHERE[f.at[0]]}, and maybe more ${WHERE[f.at[1]]}.`],
    [f => f.at.length > 1, f => `Neighbours saw people ${WHERE[f.at[0]]}. A dog is going mad ${WHERE[f.at[1]]}, for what that is worth.`],
    f => `${Num(f.them)} of them outside, we think. At least some are ${WHERE[f.at[0]]}.`,
    f => `Best guess is ${num(f.them)} of them. Someone was seen ${WHERE[f.at[0]]}.`,
    f => `A neighbour rang. Armed men ${WHERE[f.at[0]]}, she says. We believe her.`,
    f => `${Num(f.them)} against your ${num(f.us)}, probably. First ones showed up ${WHERE[f.at[0]]}.`,
  ],
};
const WAYS = {
  attack: {
    ground: [
      'The patio door opens right into the dining room. Expect it to be watched.',
      'The kitchen has one window north and one west. Both are boarded up.',
      'There are hatches above both rooms, in the kids room and the bathroom floor.',
      'Inside walls there are soft. Some will have steel on them by the time you get in.',
      'The living room and the hall both have a door to the kitchen. Two ways to be rude.',
    ],
    upper: [
      'Stairs run from the hall up to the landing. The terrace gets you to the study.',
      'Six windows up there, four on the master bedroom. Hard to watch them all.',
      'Both bedroom doors open off the landing. Whoever holds the landing holds the door.',
      'Each bedroom has a hatch in its floor. From below you can shoot up through it.',
      'Bathroom and kids room share a soft wall. A charge makes that a door.',
    ],
    cellar: [
      'Three ways down: two sets of steps outside at the back, and the stairs in the hall.',
      'The dining room hatch drops into the workshop, the living room hatch into the rec room.',
      'The outside walls down there are concrete. The inside ones are not.',
      'The cellar door leads to the boiler room, and that opens to both rooms.',
      'From the kitchen you can open the floor over the boiler room. Loud, but it works.',
    ],
  },
  defend: {
    ground: [
      'Patio door and two kitchen windows are the ways in from outside. The boards on them only buy you time.',
      'Hatches above both rooms. If you hear steps upstairs, look up.',
      'The wall to the living room is soft. So is the one to the hall. Steel helps.',
      'Two doors into the kitchen from inside the house, one into the dining room from the hall.',
      'Dining room and pantry share a soft wall. That is where I would cut.',
    ],
    upper: [
      'Stairs from the hall, the terrace door to the study, and six windows. All of it is boarded, none of it for long.',
      'Both your doors open on the landing. The bathroom wall is soft, mind that one.',
      'There is a hatch in each bedroom floor. Bullets come through those too.',
      'Four windows on the master bedroom, two on the kids room. The boards are up, so listen for them.',
      'They can come by the hall stairs or over the terrace. Hold the landing and you see both.',
    ],
    cellar: [
      'Three ways down: the cellar door, the workshop door and the hall stairs. The rest comes through the ceiling.',
      'Three hatches above you: kitchen, dining room, living room. Steel goes on hatches too.',
      'The boiler room is the back way in. It opens to both your rooms.',
      'Concrete outside, soft walls inside. Steel the ones by the boiler room.',
      'Floors above you are only wood. If someone stops walking up there, move.',
    ],
  },
};
const LIGHT = {
  attack: [
    [f => f.from === 3, 'Low sun in your face from here. Wait for the shade before you look for heads.'],
    [f => f.from === 2, 'Sun is low behind you. Good for you, bad for anyone at a west window.'],
    'Evening sun, low in the west. It is darker in there than it looks.',
    'Lights are on inside. Shoot the lamps if you prefer it dark.',
    'Not much daylight left. Long shadows, so watch yours at the windows.',
  ],
  defend: [
    'Sun is low in the west. Do not stare out of those windows.',
    'Evening light. Anyone coming from the east has the sun in his eyes.',
    'Lights on means they see you first. Lamps can be shot out.',
    'Sun goes in at the west side now. Stand where it does not reach.',
  ],
};
const LAST = {
  attack: {
    // our last round was a defence
    lost_eliminated: [
      f => `They wiped you out in there${f.last.entry ? `, starting at ${f.last.entry.by}` : ''}. Now it is their turn to wait.`,
      f => `You lost the house to a man last round${f.last.entry ? `. They came in by ${f.last.entry.by}` : ''}.`,
      'Last round they cleared the house. Return the favour.',
    ],
    lost_detonated: [
      f => `The charge went off last round${f.last.entry ? `. It started at ${f.last.entry.by}` : ''}.`,
      'They planted and you did not get to it in time. Now you have the device.',
      'Last round ended with a hole in the floor. This time it is ours to make.',
    ],
    won_time: [
      'They ran out of time last round. Remember how that looked.',
      'You sat them out last round. Expect them to try the same.',
      f => `They took too long last round${f.last.entry ? `. They did get in, by ${f.last.entry.by}` : ' and never got in'}. Be quicker.`,
    ],
    won_eliminated: [
      f => `You stopped all of them last round${f.last.entry ? `. First one came by ${f.last.entry.by}` : ' before they got in'}.`,
      'Good house last round, well kept. Now go and take it.',
      'Last round none of them walked away. They will be careful now.',
    ],
    won_defused: [
      'You pulled the plug on their charge last round. Do not let them do it to you.',
      'That was a neat disarm last round. Guard yours better than they did.',
      'Last round came down to the wire, literally. Nicely done.',
    ],
  },
  defend: {
    // our last round was an attack
    lost_time: [
      'You ran out of clock last round. Now the clock is on your side.',
      'Last round took too long. Tonight the waiting is your job.',
      'Time beat you last round, not them. Now they have that problem.',
    ],
    lost_eliminated: [
      f => `They held last round and none of you came back${f.last.entry ? `. You went in by ${f.last.entry.by}` : ''}.`,
      'Last round cost everybody. Take the other side of the door now.',
      'They stopped the whole squad last round. You saw how. Copy it.',
    ],
    lost_defused: [
      'You planted, they disarmed it. Remember how much time they had.',
      'Last round the device was down and they still got to it. That can be you now.',
      'They got to your charge last round. So it can be done.',
    ],
    won_eliminated: [
      f => `You cleared the house last round${f.last.entry ? `, in by ${f.last.entry.by}` : ''}. They have seen that now.`,
      'Clean sweep last round. They will want it back.',
      'Nobody left standing in there last round, except you. Good.',
    ],
    won_detonated: [
      f => `The device did its work last round${f.last.entry ? `. You got in by ${f.last.entry.by}` : ''}. They may try the same.`,
      'Your charge went off last round. Loud, but correct.',
      'You planted and held last round. Now stop them doing it.',
    ],
  },
};
const SCORE = [
  [f => f.mpUs && f.mpThem, f => `${f.a} to ${f.b}. This is the last one, whoever takes it.`],
  [f => f.mpUs && f.mpThem, 'Everything is level and this round settles it. No pressure from me.'],
  [f => f.mpUs && !f.mpThem, f => `${f.a} to ${f.b}. One more and you can all go home.`],
  [f => f.mpUs && !f.mpThem, 'Match point is yours. Do not get clever.'],
  [f => f.mpUs && !f.mpThem, 'Win this one and it is over. I would like that.'],
  [f => f.mpThem && !f.mpUs, f => `${f.a} to ${f.b}. Lose this one and we are done.`],
  [f => f.mpThem && !f.mpUs, 'It is their match point. So let us not.'],
  [f => f.mpThem && !f.mpUs, 'They need one more round. You need every one from here.'],
  [f => f.a > f.b && !f.mpUs, f => `${f.a} to ${f.b}, you are ahead. Keep walking.`],
  [f => f.a > f.b && !f.mpUs, 'You are one up. It means very little yet.'],
  [f => f.b > f.a && !f.mpThem, f => `${f.a} to ${f.b}. You are behind, not beaten.`],
  [f => f.b > f.a && !f.mpThem, 'They are one up. Plenty of evening left.'],
  [f => f.a === f.b && !f.mpUs, f => `${f.a} all. Nobody has shown anything yet.`],
  [f => f.a === f.b && !f.mpUs, 'Level score. Best of five, so take your time.'],
];
const RB = f => f.mates.length > 2;
const ADVICE = {
  attack: [
    'Look at the house through your tablet before you go in. A red smudge means somebody is standing about there.',
    [() => G.plan?.open, 'Draw two ways in on the board, make both men wait at the door, then give one Go.'],
    [() => G.plan?.open, 'Give the man with the charge a line straight through the wall. He opens it on the way.'],
    [RB, 'Stack Red on one door and Blue on another. Tell them to wait, then give the Go.'],
    [f => f.smoke.length, f => `${f.smoke[0]} has smoke. Have him put it on a window before you cross the open.`],
    [
      f => f.flash.length,
      f => `${and(f.flash.slice(0, 2))} ${f.flash.length > 1 ? 'have' : 'has'} flashbangs. Order bang and clear, then follow it in.`,
    ],
    [
      f => f.charge.length,
      f =>
        `${and(f.charge.slice(0, 2))} ${f.charge.length > 1 ? 'carry charges' : 'carries charges'}. If they watch the door, breach the wall next to it.`,
    ],
    [f => f.frag.length, f => `${f.frag[0]} has a frag. Send it in before you send people.`],
    [f => f.site === 'upper', 'Leave two men on hold at the foot of the stairs, so nobody comes in behind you.'],
    [f => f.site === 'cellar', 'Hold one stair, go down the other. They cannot face both.'],
    [f => f.site === 'ground', 'Stack on the kitchen door, not in the kitchen window. Windows get people shot.'],
    f =>
      `You have ${Math.floor(T.action / 60)}:${String(T.action % 60).padStart(2, '0')} once it starts. Longer than it feels, so stack before every door.`,
    [f => f.last?.side === 'defend' && f.last.won === false, 'Order cover before you plant. Planting takes five seconds and both hands.'],
    'If somebody goes down, order a revive and cover him while it happens.',
    'Point at a door, open the orders, stack up. Then open the door.',
  ],
  defend: [
    [() => G.plan?.open, 'Mark on the board who takes which wall. They start on it the moment you leave the board.'],
    [f => f.steel > 0, f => `You carry ${num(f.steel)} sheets of steel. Put them on soft walls, not next to a door you leave open.`],
    [RB, 'Have Blue hold the way in and keep Red in the room with you.'],
    [f => f.site === 'upper', 'Order two men to hold the landing. That is where it will be decided.'],
    [f => f.site === 'cellar', 'Give each stair a man on hold and stay between them.'],
    [f => f.site === 'ground', 'Order a hold on the hall side. The patio door you will hear anyway.'],
    'Order somebody to fortify, then do the next wall yourself. Twenty seconds is not much.',
    f => `If they plant, you have ${T.fuse} seconds. Call them to follow you first, then go in together.`,
    'The clock works for you. Nobody has to chase anyone tonight.',
    'Order the squad to follow you before you retake a room. One at a time is how you lose people.',
    'If a man goes down inside, order a revive. Outside, leave it until it is quiet.',
    [
      f => f.last?.reason === 'detonated' || f.last?.reason === 'eliminated',
      'Do not all sit in one room. Order one man to cover the door from the next.',
    ],
  ],
};
const CALLS = {
  minute_attack: ['One minute. Walk faster.', 'Sixty seconds left.', 'One minute. Pick a door.', 'A minute left. Plant or finish it.'],
  minute_defend: ['One minute. Stay put.', 'Sixty seconds. They must come now.', 'One minute. Do not get bored.', 'A minute left. Expect a rush.'],
  planted_attack: ['Device is down. Guard it.', 'It is planted. Keep them off it.', 'Good. Now nobody touches it.', 'Planted. Watch the doors.'],
  planted_defend: ['They planted. Forty seconds.', 'Device is live. Get to it.', 'Forty seconds. Go together.', 'It is ticking. Regroup, then go.'],
  alone: ['That leaves you.', 'You are the last one up.', 'Only you now. Slowly.', 'Just you left. Make it count.'],
  one: ['One of them left, we think.', 'Should be one more.', 'One left, if we counted right.', 'Last one. Do not hurry.'],
};

// ------------------------------------------------------------------ choosing
let pin = null; // tests: a fixed random source
const rnd = () => (pin ? pin() : Math.random());
export const setRandom = f => (pin = f);
// one sentence whose facts hold and that nobody has heard in this match. Special ones (with a condition) go first about two times in three
function pick(pool, f, tag) {
  const L = [];
  (pool || []).forEach((q, i) => {
    const [w, x] = Array.isArray(q) ? q : [null, q],
      id = tag + i;
    if (!used.has(id) && (!w || w(f))) L.push({ id, x, w: w ? 2.2 : 1 });
  });
  if (!L.length) return null;
  let r = rnd() * L.reduce((s, q) => s + q.w, 0);
  const q = L.find(q => (r -= q.w) < 0) || L.at(-1);
  used.add(q.id);
  return typeof q.x === 'function' ? q.x(f) : q.x;
}
// the rescue: where they are held, what the guards know, the way out
const RESCUE = {
  goal: [
    f => `One hostage, yellow shirt. We think they are in the ${f.siteName}.`,
    f => `They took somebody. Yellow shirt, held in the ${f.siteName}, as far as we know.`,
    f => `The hostage is in the ${f.siteName}, say the neighbours. You will know them by the yellow shirt.`,
  ],
  quiet: [
    f => `${Num(f.them)} guards, and none of them knows you are here. Go low and slow, and keep it that way.`,
    f => `${Num(f.them)} men inside, bored ones. Crouch, and take the boards off by hand. A charge wakes the whole house.`,
    f => `Count on ${num(f.them)} of them. One who sees you gets on the radio, so be quicker than he is.`,
  ],
  loud: [
    f => `${Num(f.them)} guards, and your guns have no suppressors. The first shot wakes the house.`,
    f => `Count on ${num(f.them)} of them. Without suppressors you get one quiet minute at best.`,
  ],
  out: [
    f => `Then out by ${f.exit}, where the flare is. We need ${f.ride} seconds to clear the way behind it, and more of these people are close by.`,
    f => `Way out is ${f.exit}, by the flare. It opens ${f.ride} seconds after you have them. Expect visitors until then.`,
    f => `We get you out at the flare, ${f.exit}, ${f.ride} seconds after you cut them loose. The others will come looking.`,
  ],
};
Object.assign(CALLS, {
  z_alarm: ['They know. No use whispering now.', 'That woke the house. Go and get them.', 'So much for quiet. Move.'],
  z_freed: ['Good. We are clearing the way out. Keep them behind you.', 'You have them. Company is coming, so stay close.', 'Well done. Now bring them home. More are on the way.'],
  z_ride: ['The way is clear. Bring them out.', 'Flare is green. Come on.', 'We hold the way out. Run for it.'],
  z_hurt: ['The hostage is hit. Get them behind something.', 'They are bleeding. Put a wall in between.'],
  z_minute: ['One minute. We cannot hold it open for ever.', 'Sixty seconds, then the way out is gone.'],
});
const ORDER = ['goal', 'last', 'score', 'count', 'ways', 'light', 'advice'];
let stood = -1; // where he heard the ground described last
export function report(f = facts()) {
  const B = [],
    s = f.side;
  let len = 0;
  // the clock is short: what matters most is chosen first, the rest only while there is time to read it
  const add = (kind, max, ...t) => {
    if (len > max) return;
    const x = t.map(q => q()).filter(Boolean);
    if (!x.length) return;
    if (x.join(' ').length > 135) x.forEach(text => B.push({ kind, text }));
    else B.push({ kind, text: x.join(' ') });
    len += x.join(' ').length;
  };
  if (f.rescue) {
    const g = { ...f, ...f.rescue };
    add('goal', 999, () => pick(FROM[f.from], f, 'from' + f.from));
    add('goal', 999, () => pick(RESCUE.goal, g, 'zgoal'));
    add('count', 999, () => pick(f.rescue.quiet ? RESCUE.quiet : RESCUE.loud, g, 'zquiet'));
    add('advice', 999, () => pick(RESCUE.out, g, 'zout'));
    return B;
  }
  if (f.round <= 1) stood = -1;
  const news = s === 'attack' && f.from !== stood;
  if (s === 'attack') stood = f.from;
  add(
    'goal',
    999,
    () => news && pick(FROM[f.from], f, 'from' + f.from),
    () => pick(GOAL[s][f.site], f, 'goal' + s + f.site),
  );
  if (f.last) {
    add('last', 999, () => pick(LAST[s][(f.last.won ? 'won_' : 'lost_') + f.last.reason], f, 'last' + s + f.last.won + f.last.reason));
    add('score', 999, () => pick(SCORE, f, 'score'));
  }
  add('advice', 999, () => pick(ADVICE[s], f, 'adv' + s));
  add('ways', 350, () => pick(WAYS[s][f.site], f, 'ways' + s + f.site));
  add('count', 390, () => pick(COUNT[s], f, 'count' + s));
  add('light', f.last ? 280 : 400, () => pick(LIGHT[s], f, 'light' + s));
  return B.sort((x, y) => ORDER.indexOf(x.kind) - ORDER.indexOf(y.kind));
}
export const call = k => pick(CALLS[k], null, 'call' + k);
// for tests: how much there is to say, and every sentence with the facts given
export const pools = { RESCUE, FROM, GOAL, COUNT, WAYS, LIGHT, LAST, SCORE, ADVICE, CALLS };
