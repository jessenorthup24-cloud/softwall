// Who speaks when, and with whose voice. The player's men and the chief share one radio channel: one at a time, the rest waits a moment or is
// dropped. Enemies and the hostage are heard from where they stand.
import { G } from '../core/ctx.js';
import { settings } from '../ui/settings.js';
import { say } from './say.js';
const MATES = 4,
  FOES = 3;
// how much it matters that a line is heard. Everything else is 1
const WEIGHT = { kill: 0, trade: 0, suppress: 0, go: 0, startled: 0, reload: 0, heard: 0, order: 2, revive: 2, mandown: 2, hurt: 2, grenade: 2 };
// thrown without an order: nothing on the screen, but he does call it out
const THROWN = { frag: 'Frag out', flash: 'Flashbang out', smoke: 'Smoke out', impact: 'Impact out' };
// a man under fire says it quickly. In the prep phase, and before the guards of the rescue know, everybody takes his time
const FIGHT = 1.22,
  BRISK = 1.1, // the round is on, but nobody has fired for a while
  HOT = 7, // seconds a fight stays in the voice after the last shot
  URGENT = new Set(['hurt', 'mandown', 'grenade', 'stunned', 'trade', 'fallback', 'suppress', 'contact', 'kill', 'revive', 'frag', 'flash', 'impact']);
const WAIT = 1.6; // seconds a line may wait for the channel
let net = { h: null, until: -9 },
  shotT = -99,
  next = null, // { v, text, w, op, kind, t }
  foeT = -9,
  chief = null;
const mouths = new Map(), // op -> what he is saying
  told = new Map(), // op -> [text, when]
  now = () => G.audio.ctx?.currentTime ?? 0,
  voiceOf = o => {
    if (o.civ) return 'host';
    const mine = o.team === G.match.side,
      i = o.index || 0;
    return mine ? 'mate' + (((i || 1) - 1) % MATES + 1) : 'foe' + ((i % FOES) + 1);
  };
const pace = kind => {
  if (G.match.phase !== 'action' || G.rescue?.quiet) return 1;
  return now() - shotT < HOT || URGENT.has(kind) ? FIGHT : BRISK;
};
const file = v => (v === 'host' || v === 'you' ? 'few' : v);
function radio(v, text, w, op, kind) {
  const t = now(),
    k = pace(kind), // as it is when he says it, not when he wanted to
    d = say.length(file(v), text, k);
  if (!d) return null;
  if (t < net.until) {
    if (w > 0 && (!next || w >= next.w)) next = { v, text, w, op, kind, t };
    return null;
  }
  if (op && !op.alive) return null;
  const h = G.audio.play('say', { v: file(v), text, pace: k, radio: true, pos: op?.eye || G.player.eye, vol: chief?.on ? 1.15 : 1 });
  if (!h) return null;
  if (op) mouths.set(op, h);
  net = { h, until: t + d + (k > 1 ? 0.05 : 0.12) };
  return h;
}
/** the chief: he has the channel, but does not talk over a man who has just begun, nor stops for one */
export const chiefSays = text => {
  if (!say.length('chief', text)) return null;
  chief?.stop();
  return (chief = G.audio.play('say', { v: 'chief', text, radio: true, pos: G.player.eye }));
};
export const talk = {
  tick() {
    const t = now();
    if (!next) return;
    if (t - next.t > WAIT) next = null;
    else if (t >= net.until) {
      const q = next;
      next = null;
      radio(q.v, q.text, q.w, q.op, q.kind);
    }
  },
  reset() {
    net.h?.stop();
    chief?.stop();
    for (const h of mouths.values()) h.stop();
    net = { h: null, until: -9 };
    next = chief = null;
    foeT = -9;
    shotT = -99;
    mouths.clear();
    told.clear();
  },
};
export function initTalk() {
  G.on('bark', e => {
    const o = e.op,
      text = e.text || THROWN[e.kind];
    if (!o || !text || settings.voices <= 0) return;
    const t = now(),
      L = told.get(o),
      plain = text.replace(/\W+$/, '');
    if (L && L[0] === plain && t - L[1] < 1.5) return;
    told.set(o, [plain, t]);
    const v = voiceOf(o);
    if (!o.civ && o.team === G.match.side) return void radio(v, text, WEIGHT[e.kind] ?? 1, o, e.kind);
    // two of them shouting at once is enough
    if (!o.civ) {
      if (t < foeT || (mouths.get(o)?.on && !(WEIGHT[e.kind] > 1))) return;
      foeT = t + 0.6;
    }
    mouths.get(o)?.stop();
    const h = G.audio.play('say', { v: file(v), text, pace: pace(e.kind), pos: o.eye || o.pos, rate: 1 + (((o.index || 0) % 5) - 2) * 0.012 });
    if (h) mouths.set(o, h);
  });
  for (const n of ['shot', 'explosion']) G.on(n, () => (shotT = now()));
  G.on('opKilled', e => {
    mouths.get(e.op)?.stop(0.02);
    mouths.delete(e.op);
    if (next?.op === e.op) next = null;
  });
  G.on('hostageTold', e => radio('you', e.wait ? 'Stay down, wait here' : 'Come with me', 2, null));
  G.on('wave', e => e.n > 1 && chiefSays('More of them, from ' + e.name));
  G.on('phase', e => (e.phase === 'prep' || e.phase === 'menu') && talk.reset());
  // fetched one after the other once the game is up; until then nobody speaks
  say.load().then(
    () => say.warm('chief', 'mate1', 'mate2', 'mate3', 'mate4', 'foe1', 'foe2', 'foe3', 'few').catch(() => {}),
    e => console.warn('[audio] no voices: ' + e.message),
  );
}
