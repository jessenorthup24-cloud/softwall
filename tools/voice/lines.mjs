// Every line anybody says in the game, and how it is cut into recordings. Prints JSON for build.py:  node tools/voice/lines.mjs > lines.json
//
//   set -> [[key, how it is spoken, heat]]
//   key    the words as they stand on the screen, or a part of them. src/audio/say.js puts a line together from as few parts as it can
//   spoken what the voice reads. {} marks the part that is kept: the rest is only there so that the melody fits. Without {} all of it is kept
//   heat   0 calm, 1 on the radio, 2 under fire
//
// To add a line: write it below in the set of whoever says it and run build.py. A line without a recording is simply not heard, so a line taken
// out of the game does no harm here either, it only costs its few hundred bytes.
import { register } from 'node:module';
const ROOT = new URL('../../', import.meta.url);
register(
  'data:text/javascript,' +
    encodeURIComponent(`export async function resolve(s,c,n){return s==='three'?{url:'${new URL('vendor/three.js', ROOT)}',shortCircuit:true,format:'module'}:n(s,c)}`),
  import.meta.url,
);
const { layout } = await import(new URL('src/house/layout.js', ROOT)),
  { pools, CHIEF } = await import(new URL('src/brief/report.js', ROOT));
void CHIEF;
const sets = { common: [], fight: [], mate: [], foe: [], host: [], you: [], chief: [] };
const have = {};
const put = (set, key, spoken, heat = 1) => {
  const k = set + '|' + key.toLowerCase();
  if (have[k]) return;
  have[k] = 1;
  sets[set].push([key, spoken || key + (heat > 1 ? '!' : ''), heat]);
};
const each = (set, heat, L) => L.forEach(q => (Array.isArray(q) ? put(set, q[0], q[1], heat) : put(set, q, heat > 1 ? q.replace(/!?$/, '!') : q + '.', heat)));

// ---------------------------------------------------------------- places
const rooms = [...new Set(layout.rooms.map(r => r.name))],
  low = s => s.toLowerCase(),
  STAIR = ['main stairs', 'basement stairs', 'cellar steps', 'garden steps', 'terrace stairs'],
  OUT = ['front yard', 'back garden', 'side garden', 'east drive'],
  PLACE = [...rooms.map(low), ...STAIR, ...OUT],
  on = n => /stairs|steps|drive|landing|terrace/.test(n);
for (const n of PLACE) {
  put('common', `${on(n) ? 'on' : 'in'} the ${n}`, `Contact, {${on(n) ? 'on' : 'in'} the ${n}}!`);
  put('common', n, `Breaching, {${n}}!`);
  // what is called out most in a fight comes in one breath, not in parts. In calm the game takes the parts
  for (const h of ['One', 'Two', 'Man down']) put('fight', `${h} ${on(n) ? 'on' : 'in'} the ${n}`, 0, 2);
}
for (const m of 'by the fireplace|behind the sofa|by the piano|behind the island|by the fridge|at the table|by the sideboard|by the pool table|by the arcade machines|at the bar|by the jukebox|at the workbench|by the saw|by the lumber|by the canoe|by the boiler|by the tank|behind the car|by the freezer|by the tool chest|by the washers|by the bunk beds|by the tent|by the bed|by the wardrobe|by the dresser|by the tub|by the sink|behind the clothes rail|by the desk|by the filing cabinet|by the clock|by the wine rack|by the barrel|by the grill|behind the van|by the shed|by the playhouse'.split(
  '|',
))
  put('common', m, `One, in there, {${m}}.`);

// ---------------------------------------------------------------- what any man with a gun says (ops/ai.js, ops/know.js)
each('common', 1, [
  ['One', '{One}, in the kitchen!'],
  ['Two', '{Two}, in the kitchen!'],
  ['Three', '{Three}, in the kitchen!'],
  ['Four', '{Four}, in the kitchen!'],
  ['Five', '{Five}, in the kitchen!'],
  ['Footsteps', '{Footsteps}, in the kitchen.'],
  ['I hear one', '{I hear one}, in the kitchen.'],
  ['Somebody', '{Somebody}, in the kitchen.'],
  ['more than one', 'Footsteps, {more than one}.'],
  ['Man down', '{Man down}, in the kitchen!'],
  ['We lost one', '{We lost one}, in the kitchen!'],
  ['Taking fire from the', '{Taking fire, from the} kitchen!'],
  ['Breaching', '{Breaching}, kitchen!'],
  ['Planting', '{Planting}, in the kitchen, cover me.'],
  ['cover me', 'Planting, {cover me}!'],
  ['Going round', '{Going round}, kitchen.'],
  ['They are stacking up', "{They're stacking up}, kitchen!"],
  ['More than one at the', '{More than one, at the} kitchen!'],
  ['New hole in the wall', '{New hole in the wall}, kitchen!'],
  ['Boards are down', '{Boards are down}, kitchen!'],
  ['Found one of ours', '{Found one of ours}, in the kitchen.'],
  ['Lost him, last seen', '{Lost him! Last seen}, in the kitchen.'],
]);
each('common', 2, [
  'Man down',
  'We lost one',
  ['I am on him', "I'm on him!"],
  'Swinging him',
  'Falling back',
  'Too many, pulling back',
  'Covering, move',
  'Go, go',
  'Moving in',
  'On the device, cover me',
  'Frag out',
  'Grenade',
  'Grenade, get out',
  'Smoke out',
  'Flashbang out',
  'Reloading',
  'Changing mags',
  'That was close',
  'What blew up?',
  'Shooting through the wall',
  ['I am hit', "I'm hit!"],
  'Taking fire',
  ['Cannot see', "I can't see!"],
  ['I am blind', "I'm blind!"],
  'Contact',
  'Breaching, stand clear',
]);
each('common', 1, ['Got one', 'Target down', ['That one is done', "That one's done."]]);

// ---------------------------------------------------------------- the player's squad (squad/, plan/, game/downed.js)
const NAMES = 'Ridge Mercer Kova Juno Halden Pike Brick Tully Sable Otto Wren Dutch'.split(' ');
for (const n of NAMES) put('mate', n, `Going for {${n}}.`);
for (const r of rooms) {
  put('mate', `${r} clear`, `${r}, clear.`);
  put('mate', `${r} wall`, `Moving, {${r} wall}.`);
}
{
  const K = { door: 'door', arch: 'doorway', window: 'window' },
    at = new Set(['Front door', 'Steel wall', 'Yard', 'Yard wall', 'Outside', 'The charge', 'Plant spot']);
  // every opening could be named after the room on either side: nav.js knows which, here all rooms with an opening of the kind count
  for (const r of rooms) {
    at.add(`${r} door`);
    if (/Kitchen|Dining|Living|^Hall/.test(r)) at.add(`${r} doorway`);
    if (!/Boiler|Workshop|Rec|Cellar|Terrace/.test(r)) at.add(`${r} window`);
    at.add(`Hole to ${r}`);
  }
  at.add('Hole to Yard');
  for (const r of 'Kitchen,Dining Room,Living Room,Kids Room,Bathroom,Master Bedroom,Study'.split(',')) at.add(`Hatch from ${r}`);
  for (const r of 'Laundry,Living Room,Rec Room,Kitchen,Boiler Room,Dining Room,Workshop'.split(',')) at.add(`Hatch to ${r}`);
  for (const r of ['the yard', 'Landing', 'Hall', 'Terrace']) at.add(`Stairs up to ${r}`);
  for (const r of ['the yard', 'Hall', 'Cellar Hall']) at.add(`Stairs down to ${r}`);
  void K;
  for (const l of at) put('mate', l, `Moving, {${l}}.`);
}
each('mate', 1, [
  ['Red', '{Red}, moving in.'],
  ['Blue', '{Blue}, moving in.'],
  ['Stacking', '{Stacking}, kitchen door.'],
  ['on your go', 'Stacking, kitchen door, {on your go}.'],
  ['Bang and clear', '{Bang and clear}, kitchen door.'],
  ['Frag and clear', '{Frag and clear}, kitchen door.'],
  ['Smoke, then in', '{Smoke, then in}, kitchen door.'],
  ['Charge', '{Charge}, kitchen door.'],
  ['Kicking it in', '{Kicking it in}, kitchen door.'],
  ['Boards coming off', '{Boards coming off}, kitchen door.'],
  ['Going in', '{Going in}, kitchen door.'],
  ['Clearing', '{Clearing} the kitchen.'],
  ['Frag', '{Frag}, kitchen door.'],
  ['Smoke', '{Smoke}, kitchen door.'],
  ['Flash', '{Flash}, kitchen door.'],
  ['Holding', '{Holding}, kitchen door.'],
  ['Covering', '{Covering} the kitchen.'],
  ['Moving', '{Moving}, kitchen door.'],
  ['Boards', '{Boards}, kitchen door.'],
  ['Steel', '{Steel}, kitchen wall.'],
  ['Trap', '{Trap}, kitchen door.'],
  ['Going for', '{Going for} Mercer.'],
  ['Too close to', '{Too close to} Mercer.'],
  ['You are too close to that', "You're too close to that."],
  ['Picking up', '{Picking up} Mercer.'],
  ['is back up', 'Mercer {is back up}.'],
  ['Contact', '{Contact}, kitchen!'],
  ['I have you, hold on', "I've got you, hold on."],
  ['Holding here', 'Holding here.'],
]);
each('mate', 1, [
  'On you',
  'Coming back to you',
  'Going to plant',
  'Going for the hostage',
  'Going for the charge',
  'Got you covered',
  'Moving, over there',
  'On it',
  'Back to the plan',
  'Set. On your go',
  'In position. On your go',
  'In position',
  'Set on the hatch',
  'Stacked left and right',
  'Stacked right',
  'Stacked left',
  'We are out',
  'Charge is set. Watching it',
  'Device is dead',
  'Hostage is loose. Coming to you',
  'Trap is set',
  'Wire is down',
  'Steel is up',
  'Boarded up',
  'We lost him',
  'Planting, cover me',
  'On the device, cover me',
  // and what will not work
  ['You are down', "You're down!"],
  ['Cannot open it any more', "I can't open it any more."],
  ['We cannot get there', "We can't get there."],
  ['It holds. We cannot get in here', "It holds. We can't get in here."],
  ['We cannot open it', "We can't open it."],
  ['We cannot get through', "We can't get through."],
  ['Ours are in there, no frag', 'Ours are in there! No frag.'],
  'No line for the throw',
  'Ours are too close, holding it',
  ['Cannot get to it', "Can't get to it."],
  ['Cannot get to them', "Can't get to them."],
  ['Cannot get to him', "Can't get to him."],
  'Nothing left to set',
  ['It will not take steel', "It won't take steel."],
  ['Cannot board that up', "Can't board that up."],
  'Wait for the clock',
  'The round is over',
  'Look at a door, window or wall',
  'Solid concrete',
  'Only from the floor above',
  'Too cluttered on one side',
  'No room to stand there',
  'No room to stack there',
  ['It is open already', "It's open already."],
  'Only boards kick in',
  'Walls do not kick in',
  'Steel takes two charges',
  'Steel, and no charge left',
  'No charge left',
  'No frag left',
  'No smoke left',
  'No flashbang left',
  'No grenade left',
  'None left',
  'Nothing to clear out here',
  'Not through a hatch',
  ['It is boarded up', "It's boarded up."],
  'Look at where it should go',
  'Not at our own people',
  'Too close to our own people',
  'Too far',
  'Defenders only',
  'Attackers only',
  'Boarded up already',
  'Too wide for boards',
  'Steel already',
  'This wall takes no steel',
  'No steel left',
  'Look at a wall, door or window',
  'No traps left',
  'Not on the stairs',
  'Mines need a doorway',
  'Look at a doorway or the floor',
  'Look at a spot on the floor',
  'No charge on this job',
  'Being planted now',
  'Planted already',
  'Nothing to disarm',
  'Nobody to free',
  'Free already',
  'Find them first',
  'Not with us yet',
  'Nobody is down',
  'Nobody free to help him',
  'No plan to go back to',
  'Nowhere to throw it',
  'No way in there',
  'No way there',
  ['Cannot get there', "Can't get there."],
  ['Cannot get at it', "Can't get at it."],
  'No room for it',
  'Only in the marked rooms',
]);
each('mate', 2, ['Impact out', 'Steel! Second charge']);

// ---------------------------------------------------------------- the guards of the rescue (rescue/guards.js)
each('foe', 1, ['Nothing', 'Must have been the wind', 'All clear here', ['What was that?', 'What was that?'], ['Did you hear that?', 'Did you hear that?'], ['Somebody there?', 'Somebody there?'], ['Hello?', 'Hello?']]);
each('foe', 2, ['Man down here', 'Somebody got him', 'Hey! You there', 'They are in the house', 'All of you, they are here', ['Wake up, we have company', "Wake up! We've got company!"], ['Intruders', '{Intruders}, in the kitchen!']]);

// ---------------------------------------------------------------- the hostage (rescue/captive.js) and the player himself
each('host', 0, ['Thank you. Get me out of here', 'Oh, thank God', 'Please, let us go']);
each('host', 2, [
  ['I am hit', "I'm hit!"],
  'They hit me',
  'Ah, it hurts',
  'Oh no, oh no',
  ['They are shooting', "They're shooting!"],
  'Do something',
  'Wait for me',
  ['Do not leave me here', "Don't leave me here!"],
]);
each('you', 1, ['Come with me', 'Stay down, wait here']);

// ---------------------------------------------------------------- the chief: every sentence of brief/report.js, cut where a name or a number of the round goes in
const V = {
  name: NAMES,
  entry: null, // filled below
  site: layout.sites.map(s => s.name),
  exit: ['the street', 'the back garden', 'the side garden', 'the east drive'],
  ride: ['35', '45', '50'],
  where: ['out on the street', 'in the back garden', 'in the side garden, to the west', 'on the east drive'],
};
{
  const W = new Set(['the front door', 'the patio door', 'the terrace door', 'the cellar door']);
  for (const r of rooms) {
    if (!/Terrace/.test(r)) W.add(`the ${low(r)} door`).add(`a hole in the ${low(r)} wall`);
    if (!/Boiler|Workshop|Rec|Cellar|Terrace/.test(r)) W.add(`the ${low(r)} window`);
  }
  V.entry = [...W];
}
const SAY = {
  name: n => `{${n}} has smoke.`,
  entry: n => `You got in by {${n}}.`,
  site: n => `The hostage is in the {${n}}, say the neighbours.`,
  exit: n => `Way out is {${n}}, by the flare.`,
  ride: n => n + ',',
  where: n => `Someone was seen {${n}}.`,
};
const speak = t => t.replace('&', 'and').replace(/\b(\d):(\d\d)\b/g, (_, m, s) => `${m} minutes ${+s ? +s : ''}`).replace(/\b(\d) to (\d)\b/g, (_, a, b) => `${a}, to ${b}`);
const mark = (k, v) => `\u0001${k}\u0002${v}\u0003`;
const chief = (t, heat) => {
  // t holds marked values: the words between them are recordings of their own, spoken with a likely value in place
  const parts = t.split(/\u0001\w+\u0002[^\u0003]*\u0003/),
    plain = t.replace(/\u0001\w+\u0002|\u0003/g, '');
  if (parts.length === 1) return void put('chief', plain, speak(plain), heat);
  let at = 0;
  const vals = [...t.matchAll(/\u0001\w+\u0002([^\u0003]*)\u0003/g)];
  parts.forEach((p, i) => {
    const m = p.match(/^[\s,.:]*(.*?)[\s,:]*$/s),
      core = m[1];
    if (/\w/.test(core)) {
      const a = plain.indexOf(core, at);
      put('chief', core.replace(/\.$/, ''), speak(plain.slice(0, a)) + '{' + speak(core) + '}' + speak(plain.slice(a + core.length)), heat);
      at = a + core.length;
    }
    if (vals[i]) at = plain.indexOf(vals[i][1], at) + vals[i][1].length;
  });
};
for (const k in SAY) for (const v of V[k]) put('chief', v, speak(SAY[k](v)), 0);
put('chief', 'and', 'and,', 0);
const base = { rescue: null, mates: [1, 2, 3, 4], pads: false, last: null, steel: 2, from: 0, at: [0], smoke: [], flash: [], frag: [], charge: [] };
const name = i => mark('name', V.name[i]);
const cases = [];
for (const us of [4, 5])
  for (const at of [[0], [0, 1]]) cases.push({ us, them: us, at });
const run = (pool, F, heat = 0) => {
  for (const q of pool) {
    const x = Array.isArray(q) ? q[1] : q;
    if (typeof x !== 'function') chief(x, heat);
    else
      for (const f of F) {
        let t;
        try {
          t = x({ ...base, ...f });
        } catch {
          continue;
        }
        if (t.includes('undefined')) continue;
        for (const w of V.where) t = t.replaceAll(w, mark('where', w));
        chief(t, heat);
      }
  }
};
const entry = { by: mark('entry', 'the kitchen window') },
  LAST = [{ last: { entry } }, { last: { entry: null } }],
  GUARDS = [4, 5, 6].map(them => ({ them, siteName: mark('site', 'Bedrooms'), exit: mark('exit', V.exit[1]), ride: mark('ride', '45') })),
  SCORES = [];
for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) if (a + b) SCORES.push({ a, b, mpUs: a >= 2, mpThem: b >= 2 });
for (const L of pools.FROM) run(L, [{}]);
for (const s in pools.GOAL) for (const g in pools.GOAL[s]) run(pools.GOAL[s][g], [{}]);
for (const s in pools.WAYS) for (const g in pools.WAYS[s]) run(pools.WAYS[s][g], [{}]);
for (const s in pools.COUNT) run(pools.COUNT[s], cases);
for (const s in pools.LIGHT) run(pools.LIGHT[s], [{}]);
for (const s in pools.LAST) for (const g in pools.LAST[s]) run(pools.LAST[s][g], LAST);
for (const [w, x] of pools.SCORE) run([x], typeof x === 'function' ? SCORES.filter(f => w(f)) : [{}]);
for (const s in pools.ADVICE)
  run(pools.ADVICE[s], [
    { smoke: [name(0)], flash: [name(1)], frag: [name(2)], charge: [name(3)] },
    { smoke: [name(0)], flash: [name(1), name(4)], frag: [name(2)], charge: [name(3), name(5)] },
  ]);
for (const k of ['goal', 'quiet', 'loud', 'out']) run(pools.RESCUE[k], GUARDS);
for (const k in pools.CALLS) run(pools.CALLS[k], [{}], 1);
put('chief', 'More of them, from', '{More of them, from} the street.', 1);
put('chief', 'Chief Strand. You read me fine', 'Chief Strand. You read me fine.', 0);
console.log(JSON.stringify(sets, null, 1));
