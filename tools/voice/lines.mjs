// Every line anybody says in the game, and how it is cut into recordings. Prints JSON for build.py:  node tools/voice/lines.mjs [house works] > lines.json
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
const at0 = p => import(new URL(p, ROOT)),
  { pools } = await at0('src/brief/report.js'),
  // the maps whose lines are wanted. The house always comes along; what another map adds goes into files of its own (build.py)
  MAPS = [];
for (const id of new Set(['house', ...process.argv.slice(2)]))
  MAPS.push({ id, layout: (await at0(id === 'house' ? 'src/house/layout.js' : `src/maps/${id}/layout.js`)).layout, words: (await at0(`src/maps/${id}/words.js`)).words });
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
const uniq = L => [...new Set(L)],
  low = s => s.toLowerCase(),
  ROOMS = m => uniq(m.layout.rooms.map(r => r.name)),
  rooms = uniq(MAPS.flatMap(ROOMS));
// which rooms have a door, a doorway, a window, a hatch above or below them: worked out from the walls of the map as nav.js does it
for (const m of MAPS) {
  const R = m.layout.rooms,
    room = (x, y, z, out) => R.find(r => (out || !r.outdoor) && x > r.min[0] && x < r.max[0] && z > r.min[2] && z < r.max[2] && Math.abs(r.min[1] - y) < 1.4)?.name || null;
  m.room = room;
  m.has = { door: new Set(), arch: new Set(), window: new Set() };
  m.hatch = { from: new Set(), to: new Set() };
  for (const p of m.layout.panels)
    for (const o of p.openings || []) {
      const c = [0, 1, 2].map(i => p.origin[i] + p.u[i] * (o.x + o.w / 2) + (p.v?.[i] || 0) * (o.y + o.h / 2));
      if (p.kind === 'floor') {
        const a = room(c[0], c[1], c[2]),
          b = room(c[0], c[1] - 3, c[2]);
        if (o.kind === 'hatch' && a && b) m.hatch.from.add(a), m.hatch.to.add(b);
        continue;
      }
      if (p.kind !== 'wall' || !m.has[o.kind]) continue;
      const nx = p.u[2],
        nz = p.u[0],
        y = p.origin[1] - (((p.origin[1] % 3) + 3) % 3);
      for (const s of [-0.7, 0.7]) {
        const r = room(c[0] + nx * s, y, c[2] + nz * s);
        if (r) m.has[o.kind].add(r);
      }
    }
}
for (const m of MAPS) {
  const w = m.words,
    OUT = uniq([[0, 20], [0, -20], [-22, 0], [22, 0]].map(([x, z]) => w.outside({ x, y: 0, z })));
  for (const n of uniq([...ROOMS(m).map(low), ...Object.values(w.STAIR), ...OUT])) {
    const i = w.ON.test(n) ? 'on' : 'in';
    put('common', `${i} the ${n}`, `Contact, {${i} the ${n}}!`);
    put('common', n, `Breaching, {${n}}!`);
    // what is called out most in a fight comes in one breath, not in parts. In calm the game takes the parts
    for (const h of ['One', 'Two', 'Man down']) put('fight', `${h} ${i} the ${n}`, 0, 2);
  }
  for (const k of uniq(Object.values(w.MARK))) put('common', k, `One, in there, {${k}}.`);
}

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

// ---------------------------------------------------------------- the player's squad (squad/, game/downed.js)
const NAMES = 'Ridge Mercer Kova Juno Halden Pike Brick Tully Sable Otto Wren Dutch'.split(' ');
for (const n of NAMES) put('mate', n, `Going for {${n}}.`);
for (const r of rooms) {
  put('mate', `${r} clear`, `${r}, clear.`);
  put('mate', `${r} wall`, `Moving, {${r} wall}.`);
}
{
  const at = new Set(['Front door', 'Steel wall', 'Yard', 'Yard wall', 'Outside', 'The charge', 'Plant spot']);
  for (const r of ROOMS(MAPS[0])) {
    // the house: its first recordings were made for more openings than it has, and they stay
    at.add(`${r} door`);
    if (/Kitchen|Dining|Living|^Hall/.test(r)) at.add(`${r} doorway`);
    if (!/Boiler|Workshop|Rec|Cellar|Terrace/.test(r)) at.add(`${r} window`);
    at.add(`Hole to ${r}`);
  }
  at.add('Hole to Yard');
  for (const m of MAPS) {
    for (const r of m.has.door) at.add(`${r} door`);
    for (const r of m.has.arch) at.add(`${r} doorway`);
    for (const r of m.has.window) at.add(`${r} window`);
    for (const r of ROOMS(m)) at.add(`Hole to ${r}`);
    for (const r of m.hatch.from) at.add(`Hatch from ${r}`);
    for (const r of m.hatch.to) at.add(`Hatch to ${r}`);
    for (const t of m.layout.stairs)
      for (const [w, e, d] of [
        ['up', t.to, 0.7],
        ['down', t.from, -0.7],
      ])
        at.add(`Stairs ${w} to ${m.room(e[0] + t.dir[0] * d, e[1], e[2] + t.dir[1] * d, true) || 'the yard'}`);
  }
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
  site: uniq(MAPS.flatMap(m => m.layout.sites.map(s => s.name))),
  exit: uniq(MAPS.flatMap(m => m.words.WAY)),
  ride: ['35', '45', '50'],
  where: uniq(MAPS.flatMap(m => m.words.WHERE)),
};
{
  const W = new Set(['the front door', 'the patio door', 'the terrace door', 'the cellar door']);
  for (const r of ROOMS(MAPS[0])) {
    if (!/Terrace/.test(r)) W.add(`the ${low(r)} door`).add(`a hole in the ${low(r)} wall`);
    if (!/Boiler|Workshop|Rec|Cellar|Terrace/.test(r)) W.add(`the ${low(r)} window`);
  }
  for (const m of MAPS) {
    for (const d of Object.values(m.words.DOOR)) W.add(d);
    for (const r of m.has.window) W.add(`the ${low(r)} window`);
    for (const r of m.layout.rooms) if (!r.outdoor) W.add(`a hole in the ${low(r.name)} wall`);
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
for (const { words: w } of MAPS) {
  for (const L of w.FROM) run(L, [{}]);
  for (const s in w.GOAL) for (const g in w.GOAL[s]) run(w.GOAL[s][g], [{}]);
  for (const s in w.WAYS) for (const g in w.WAYS[s]) run(w.WAYS[s][g], [{}]);
  for (const s in w.COUNT) run(w.COUNT[s], cases);
  for (const s in w.LIGHT) run(w.LIGHT[s], [{}]);
  for (const s in w.MORE || {}) run(w.MORE[s], GUARDS.flatMap(g => [{ ...g, quiet: true }, { ...g, quiet: false }]), s.startsWith('call') ? 1 : 0);
}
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
