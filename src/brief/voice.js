// The chief read aloud: recordings of every sentence he has (tools/voice), over the radio. Settings, Sound switches him off.
import { G } from '../core/ctx.js';
import { settings } from '../ui/settings.js';
const GAP = 0.28;
let h = null;
// what goes first when the clock is shorter than the report. Where they stand, what to do and one good idea stay
const SPARE = ['light', 'count', 'ways', 'score', 'last'];
export const voice = {
  get on() {
    return !!settings.chiefTalk && settings.voices > 0 && !!G.audio?.say?.ready && !!G.audio.running;
  },
  get speaking() {
    return !!h?.on;
  },
  /** seconds this takes to say, 0 if he can not */
  length: t => (voice.on ? G.audio.say.length('chief', t) : 0),
  say(t) {
    this.stop();
    if (this.on) h = G.audio.chiefSays(t);
    return h;
  },
  stop() {
    h?.stop();
    h = null;
  },
  /** of these sentences, as many as can be said in this many seconds */
  fit(beats, time) {
    if (!this.on) return beats;
    const L = beats.slice(),
      sum = () => L.reduce((s, b) => s + (this.length(b.text) || b.text.length / 17) + GAP, 0);
    for (const k of SPARE) {
      if (L.length < 2 || sum() <= time) return L;
      const i = L.findIndex(b => b.kind === k);
      if (i >= 0) L.splice(i, 1);
    }
    // the rescue has four long ones and needs three of them: they can see for themselves where they stand
    if (L.length > 3 && sum() > time) L.shift();
    return L;
  },
};
