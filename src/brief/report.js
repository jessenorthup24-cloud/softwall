// What the chief knows and how he says it. Facts are read from the running match; every sentence is picked because its facts hold,
// and none is used twice in a match. What he can only guess is said as a guess ("we think", "neighbours say").
import { G } from '../core/ctx.js';
import { T } from '../game/match.js';
import { num, Num } from './num.js';
export const CHIEF = { name: 'Abel Strand', call: 'Strand', title: 'Chief Abel Strand' };
// what is said about this map and no other: where the doors are, how one gets in, the light. src/maps/*/words.js
const W = () => G.map.words;
export const nameOf = o => W().DOOR[o.id] || 'the ' + (roomName(o) || 'back') + (o.kind === 'window' ? ' window' : ' door');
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
    hunt: G.hunt?.on ? { solo: G.hunt.solo } : null,
    raid: G.raid?.on ? { solo: G.raid.solo, goods: G.raid.goods.length } : null,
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
  const L = [],
    house = W().it === 'house'; // what speaks of a house is not for the works, which has sentences of its own instead (MORE)
  [...(pool || []), ...(W().MORE?.[tag] || [])].forEach((q, i) => {
    const [w, x] = Array.isArray(q) ? q : [null, q],
      id = tag + i;
    if (!used.has(id) && (!w || w(f)) && (house || !/\bhouse\b/.test(typeof x === 'function' ? x(f) : x))) L.push({ id, x, w: w ? 2.2 : 1 });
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
// the Huntdown: how many, where the bomb is, what happens once the defuser is on it
const HUNT = {
  goal: [
    f => `There is a bomb in the ${f.siteName}, and men all over the building to keep you from it.`,
    f => `They wired the ${f.siteName}. Nobody touches that thing until every room is clear.`,
    f => `Bomb in the ${f.siteName}. Clear the building first, then see to it.`,
  ],
  squad: [
    f => `Count on ${num(f.them)} of them, on every floor. Room by room, and nobody goes ahead alone.`,
    f => `${Num(f.them)} men inside, spread out. Take them a few at a time, before word gets round.`,
  ],
  solo: [
    f => `${Num(f.them)} of them and one of you. Pick your doors, and never fight two rooms at once.`,
    f => `You are alone on this one, and there are ${num(f.them)} of them. Slow is fine. Loud is not.`,
  ],
  hold: [
    'The defuser needs one minute, and the rest of them will come running. Pick your corner before you set it.',
    'Once the defuser runs, hold for one minute. They will try to switch it off, so keep it in sight.',
  ],
};
const RAID = {
  goal: [
    f => `This is the house of the man who runs the coast. He is not in, his men are. Take all of them, and secure what they sell.`,
    f => `Two jobs. Nobody of his stays standing, and every kilo on the property ends up with us.`,
    f => `We go through the whole estate tonight. All of his men, and all of his goods.`,
  ],
  count: [
    f => `${Num(f.them)} of them, some out in the gardens. The drugs are in ${num(f.raid.goods)} places, never two in one room.`,
    f => `Count on ${num(f.them)} men and ${num(f.raid.goods)} stashes. On tables, in cases, in bags. Look behind the furniture too.`,
  ],
  hint: [
    f => `Hold the action button next to a stash to secure it. Your men call it out when they see one.`,
    f => `What you find gets marked. When the last man is down we find the rest for you.`,
  ],
  solo: [
    f => `You are alone on this one. ${Num(f.them)} of them, so take them one at a time and mind the ones outside.`,
  ],
};
Object.assign(CALLS, {
  r_half: ['Half of them down. Keep looking for the goods.', 'That is half his men. The rest know you are there.', 'Halfway. Mind the garden, some are still out there.'],
  r_clear: ['That was the last of them. Now get the rest of it.', 'Nobody left. Secure what is still lying about.', 'All down. Collect the goods and we are done.'],
  r_found: ['That is it. Secure it and look for more.', 'Good find. There is more of that in the house.'],
});
Object.assign(CALLS, {
  h_half: ['Half of them down. Keep going.', 'That is half the building.', 'Halfway. Mind the rooms behind you.'],
  h_clear: ['Building is clear. Now the bomb.', 'That was the last of them. Get to the bomb.', 'Nobody left in there. See to the bomb.'],
  h_armed: ['It is running. One minute, and here they come.', 'One minute. They are coming from outside.', 'Defuser is working. Hold that room.'],
  h_off: ['They switched it off. Get back on it.', 'Defuser is down. Restart it.'],
});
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
  if (f.hunt) {
    add('goal', 999, () => pick(W().FROM[f.from], f, 'from' + f.from));
    add('goal', 999, () => pick(HUNT.goal, f, 'hgoal'));
    add('count', 999, () => pick(f.hunt.solo ? HUNT.solo : HUNT.squad, f, 'hcount'));
    add('advice', 999, () => pick(HUNT.hold, f, 'hhold'));
    return B;
  }
  if (f.raid) {
    add('goal', 999, () => pick(W().FROM[f.from], f, 'from' + f.from));
    add('goal', 999, () => pick(RAID.goal, f, 'rgoal'));
    add('count', 999, () => pick(f.raid.solo ? RAID.solo : RAID.count, f, 'rcount'));
    add('advice', 999, () => pick(RAID.hint, f, 'rhint'));
    return B;
  }
  if (f.rescue) {
    const g = { ...f, ...f.rescue };
    add('goal', 999, () => pick(W().FROM[f.from], f, 'from' + f.from));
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
    () => news && pick(W().FROM[f.from], f, 'from' + f.from),
    () => pick(W().GOAL[s][f.site], f, 'goal' + s + f.site),
  );
  if (f.last) {
    add('last', 999, () => pick(LAST[s][(f.last.won ? 'won_' : 'lost_') + f.last.reason], f, 'last' + s + f.last.won + f.last.reason));
    add('score', 999, () => pick(SCORE, f, 'score'));
  }
  add('advice', 999, () => pick(ADVICE[s], f, 'adv' + s));
  add('ways', 350, () => pick(W().WAYS[s][f.site], f, 'ways' + s + f.site));
  add('count', 390, () => pick(W().COUNT[s], f, 'count' + s));
  add('light', f.last ? 280 : 400, () => pick(W().LIGHT[s], f, 'light' + s));
  return B.sort((x, y) => ORDER.indexOf(x.kind) - ORDER.indexOf(y.kind));
}
export const call = k => pick(CALLS[k], null, 'call' + k);
// for tests: how much there is to say, and every sentence with the facts given
export const pools = { RESCUE, HUNT, LAST, SCORE, ADVICE, CALLS };
