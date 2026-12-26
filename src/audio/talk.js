// Who speaks when, and with whose voice. The player's men share one radio channel: one at a time, the rest waits a moment or is dropped. Enemies
// and the hostage are heard from where they stand. The radio text on the screen says exactly what is meant ("Two in the kitchen"); what is heard
// is the short shout that goes with it. There is a recording for the things that matter in a fight; for the rest nobody says anything.
import { G } from '../core/ctx.js';
import { settings } from '../ui/settings.js';
import { say } from './say.js';
// four men, three people: whose recordings, and how much lower or higher
const MATES = [
  ['male', 1],
  ['third', 0.97],
  ['female', 1],
  ['male', 0.91],
];
// what somebody shouts for what he reports, first match wins. A line his own voice lacks is not borrowed, unless it is worth it (NEED)
const OURS = {
  contact: ['engaged'],
  kill: ['destroyed'],
  reload: ['reload', 'cover'],
  hurt: ['medic', 'cover', 'backup'],
  mandown: ['medic', 'backup'],
  grenade: ['look', 'down'],
  frag: ['fire'],
  flash: ['fire'],
  smoke: ['fire'],
  impact: ['fire'],
  breaching: ['fire', 'go'],
  suppress: ['suppress', 'shot'],
  wallbang: ['shot', 'suppress'],
  go: ['go'],
  push: ['go', 'cover'],
  fallback: ['back', 'backup', 'cover'],
  planting: ['cover', 'back'],
  defusing: ['cover', 'back'],
  startled: ['what', 'look'],
  stunned: ['blind'],
  dazzled: ['blind'],
  revive: ['hold'],
};
const NEED = new Set(['grenade', 'reload', 'mandown', 'frag', 'flash', 'hurt']);
const THEIRS = {
  contact: ['contact', 'hey', 'yell'],
  kill: ['kill'],
  hurt: ['hurt'],
  mandown: ['what'],
  grenade: ['look'],
  go: ['contact', 'yell'],
  push: ['contact', 'yell'],
  suppress: ['yell', 'hold'],
  startled: ['what'],
  stunned: ['blind'],
  dazzled: ['blind'],
  body: ['what'],
  hole: ['what'],
  boards: ['what'],
  fallback: ['hold'],
};
// orders: what he answers. The words on the screen decide
const ANSWERS = [
  [/cannot|could not|no line|nothing left|too close|not take|holds\./i, ['no']],
  [/^contact/i, ['engaged']],
  [/clear$|set|is up|boarded|loose|back up/i, ['good', 'objective', 'ready']],
  [/hold|cover/i, ['hold', 'cover', 'yes', 'ready']],
  [/bang|charge|frag|flash|smoke|kick/i, ['yes', 'ready', 'fire']],
  [/clearing|going|moving|coming/i, ['go', 'yes', 'ready']],
  [/./, ['yes', 'ready']],
];
// guards who do not know yet, or have just found out: by what they say
const GUARD = [
  [/what was|hear that|somebody there|hello/i, ['what', 'hey']],
  [/man down|got him/i, ['what']],
  [/nothing|wind|all clear/i, []],
  [/hey/i, ['hey']],
  [/./, ['contact', 'hey', 'yell']],
];
const HOST = [
  [/shoot|oh no|do something|help/i, ['fear']],
  [/hear|what/i, ['noise']],
  [/go|come|behind|ready|with you/i, ['go']],
];
// how much it matters that a line is heard. Everything else is 1
const WEIGHT = { kill: 0, suppress: 0, go: 0, startled: 0, order: 2, revive: 2, mandown: 2, hurt: 2, grenade: 3 };
// how often it is said out loud at all, so that the same few words do not wear out
const OFTEN = { contact: 0.7, kill: 0.6, reload: 0.7, order: 0.75, suppress: 0.6, push: 0.6, wallbang: 0.6, guard: 0.65 };
// thrown without an order: nothing on the screen, but he does call it out
const THROWN = /^(frag|flash|smoke|impact)$/;
const WAIT = 1.2; // seconds a line may wait for the channel
let until = -9,
  net = null,
  next = null, // { who, line, rate, w, op, t }
  foeT = -9,
  foeLine = '';
const mouths = new Map(), // op -> what he is saying
  told = new Map(), // op -> [what about, when]
  now = () => G.audio.ctx?.currentTime ?? 0,
  first = (who, L) => L.filter(n => say.has(who, n)),
  pick = L => (L.length ? L[(Math.random() * L.length) | 0] : null),
  match = (T, text) => T.find(([r]) => r.test(text))?.[1] || [];
function radio(who, line, rate, w, op) {
  const t = now();
  if (t < until) {
    if (w > 0 && (!next || w >= next.w)) next = { who, line, rate, w, op, t };
    return null;
  }
  if (op && !op.alive) return null;
  const h = G.audio.speak({ who, line, rate, radio: true });
  if (!h) return null;
  if (op) mouths.set(op, h);
  net = h;
  until = t + h.dur + 0.15;
  return h;
}
/** the voice that says how the job stands: mission completed, hurry up */
export const announce = line => radio('male', line, 0.95, 3, null);
export const talk = {
  tick() {
    const t = now();
    if (!next) return;
    if (t - next.t > WAIT) next = null;
    else if (t >= until) {
      const q = next;
      next = null;
      radio(q.who, q.line, q.rate, q.w, q.op);
    }
  },
  reset() {
    net?.stop();
    for (const h of mouths.values()) h.stop();
    net = next = null;
    until = foeT = -9;
    mouths.clear();
    told.clear();
  },
};
export function initTalk(ctx) {
  G.on('bark', e => {
    const o = e.op,
      k = e.kind;
    if (!o || o.isPlayer || settings.voices <= 0 || !say.ready) return;
    if (!e.text && !THROWN.test(k)) return;
    const t = now(),
      L = told.get(o);
    if (L && L[0] === k && t - L[1] < 1.5) return;
    if (Math.random() > (OFTEN[k] ?? 1)) return;
    if (o.civ) {
      const n = pick(first('host', match(HOST, e.text || '')));
      if (n && !mouths.get(o)?.on) mouths.set(o, G.audio.speak({ who: 'host', line: n, pos: o.eye }));
      return;
    }
    told.set(o, [k, t]);
    if (o.team === G.match.side) {
      const [who, rate] = MATES[((o.index || 1) - 1) % MATES.length],
        want = k === 'order' ? match(ANSWERS, e.text || '') : OURS[k] || [],
        own = first(who, want)[0],
        n = own || (NEED.has(k) ? first('male', want)[0] : null);
      if (n) radio(own ? who : 'male', n, own ? rate : rate * 0.96, WEIGHT[k] ?? 1, o);
      return;
    }
    // two of them shouting at once is enough
    if (t < foeT || (mouths.get(o)?.on && !(WEIGHT[k] > 1))) return;
    let q = first('any', k === 'guard' ? match(GUARD, e.text || '') : THEIRS[k] || []);
    if (q.length > 1) q = q.filter(n => n !== foeLine);
    const n = pick(q);
    if (!n) return;
    foeLine = n;
    foeT = t + 0.5;
    mouths.get(o)?.stop();
    const h = G.audio.speak({ who: 'any', line: n, pos: o.eye || o.pos, rate: rateOf(o) });
    if (h) mouths.set(o, h);
  });
  // everyone of them a little lower or higher than the next one
  const rateOf = o => 0.95 + (((o.index || 0) * 7) % 5) * 0.02;
  let hurtT = -9;
  G.on('opHit', e => {
    const o = e.op;
    if (!o || o.isPlayer || o.civ || e.killed || !o.alive || now() - hurtT < 0.35 || Math.random() > 0.55 || mouths.get(o)?.on) return;
    hurtT = now();
    const h = G.audio.speak({ who: 'any', line: 'hurt', pos: o.eye || o.pos, rate: rateOf(o) });
    if (h) mouths.set(o, h);
  });
  G.on('playerHurt', e => {
    if (now() - hurtT < 0.9 || (e.amount || 0) < 12) return;
    hurtT = now();
    G.audio.speak({ who: 'own', line: 'hurt', radio: true, vol: 0.7 });
  });
  G.on('opKilled', e => {
    mouths.get(e.op)?.stop(0.02);
    mouths.delete(e.op);
    if (next?.op === e.op) next = null;
    // a shot in the head leaves no time for it
    if (e.op && !e.op.isPlayer && !e.op.civ && e.zone !== 'head' && Math.random() < 0.6) G.audio.speak({ who: 'any', line: 'die', pos: e.op.eye || e.op.pos, rate: rateOf(e.op) });
  });
  // how the job stands
  G.on('huntClear', () => announce('objective'));
  G.on('raidClear', () => announce('objective'));
  G.on('huntOff', () => announce('hurry'));
  G.on('huntWave', e => e.n === 1 && announce('ready'));
  G.on('freed', () => announce('objective'));
  G.on('wave', e => e.n > 1 && announce('look'));
  G.on('matchEnd', e => setTimeout(() => announce(e.won ? 'done' : 'failed'), 500));
  G.on('phase', e => {
    if (e.phase === 'prep' || e.phase === 'menu') talk.reset();
    if (e.phase === 'action' && G.match.side === 'attack') setTimeout(() => G.match.phase === 'action' && radio(MATES[0][0], 'go', 1, 2, null), 350);
  });
  say.load(ctx).catch(e => console.warn('[audio] no voices: ' + e.message));
}
