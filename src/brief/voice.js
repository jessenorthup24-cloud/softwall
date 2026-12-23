// Optional: the chief read aloud by a voice that lives on the device (Settings, Sound). Off by default. The browser gives no way to run
// speech through our own filters, so the radio is only suggested: low, a little quick, a squelch when he lets go of the button.
import { G } from '../core/ctx.js';
import { settings } from '../ui/settings.js';
const S = globalThis.speechSynthesis;
let v = null,
  cur = null;
function find() {
  try {
    const L = (S?.getVoices() || []).filter(q => q.localService && /^en/i.test(q.lang)); // local only: the game never needs the net
    v = L.find(q => /daniel|george|david|ryan|arthur|male/i.test(q.name) && !/female/i.test(q.name)) || L[0] || null;
  } catch {
    v = null;
  }
  return v;
}
S?.addEventListener?.('voiceschanged', find);
export const voice = {
  get available() {
    return !!(v || find());
  },
  get on() {
    return !!settings.chiefVoice && this.available;
  },
  get speaking() {
    return !!cur;
  },
  say(t) {
    if (!settings.chiefVoice || !this.available) return;
    this.stop();
    try {
      const u = new SpeechSynthesisUtterance(t);
      u.voice = v;
      u.lang = v.lang;
      u.rate = 1.18;
      u.pitch = 0.72;
      u.volume = Math.min(1, settings.volume);
      u.onend = u.onerror = () => {
        if (cur !== u) return;
        cur = null;
        G.audio.play?.('squelch', { vol: 0.5 });
      };
      cur = u;
      S.speak(u);
    } catch {
      cur = null;
    }
  },
  stop() {
    if (!cur) return;
    cur = null;
    try {
      S.cancel();
    } catch {}
  },
};
