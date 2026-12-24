// The sound track of an exported film. While the pictures are made, the game's own sound code writes down what it would have played (audio.tape);
// here that list is played into an offline context: same volumes, same rooms, same compressor, exactly on time however slow the export ran.
import { G, clamp } from '../../core/ctx.js';
import { chain } from '../../audio/index.js';
export const RATE = 48000;
/** a hard cut at film time t: what still sounds from before fades out, what was only going to start never does */
export function hush(tape, t) {
  tape.voices = tape.voices.filter(v => {
    if (v.done) return true;
    if (v.t >= t - 0.001) return false;
    v.stop = Math.min(v.stop ?? 1e9, t);
    return (v.done = true);
  });
  tape.moves = tape.moves.filter(m => m.t <= t || m.kept);
  for (const m of tape.moves) m.kept = true;
  tape.moves.push({ n: 'deaf', v: 20000, t, k: 0.01, kept: true }, { n: 'world', v: 1, t, k: 0.01, kept: true });
}
/** -> AudioBuffer of len seconds, or null where the browser can not do it */
export async function mix(tape, len) {
  const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!OC || !tape) return null;
  await G.audio.say.settled(); // a spoken line may still be on its way
  const c = new OC(2, Math.max(1, Math.ceil(len * RATE)), RATE),
    N = chain(c, 0.9),
    P = G.audio.places,
    bus = { world: N.g(1), own: N.g(1), boom: N.g(1), ui: N.g(1) },
    wet = N.g(1),
    amb = N.g(0),
    ambF = N.lp(16000),
    room = N.g(0);
  N.master.connect(c.destination);
  bus.world.connect(N.deaf);
  bus.own.connect(N.deaf);
  bus.boom.connect(N.lim);
  bus.ui.connect(N.comp);
  wet.connect(N.deaf);
  ambF.connect(amb);
  amb.connect(N.deaf);
  room.connect(N.deaf);
  const echo = new Map(),
    into = n => {
      if (echo.has(n)) return echo.get(n);
      const b = P.echo(n);
      let g = null;
      if (b) {
        g = N.g(1);
        const v = c.createConvolver();
        v.normalize = false;
        v.buffer = b;
        g.connect(v);
        v.connect(wet);
      }
      echo.set(n, g);
      return g;
    };
  for (const v of tape.voices) {
    const t = Math.max(0, v.t);
    if (t >= len || !v.buf) continue;
    const s = c.createBufferSource(),
      f = N.lp(Math.min(v.cut, RATE * 0.48)),
      g = N.g(v.vol),
      to = bus[v.bus] || bus.world;
    s.buffer = v.buf;
    s.playbackRate.value = v.rate;
    s.connect(f);
    f.connect(g);
    if (c.createStereoPanner && v.pan) {
      const p = c.createStereoPanner();
      p.pan.value = clamp(v.pan, -1, 1);
      g.connect(p);
      p.connect(to);
    } else g.connect(to);
    for (const w of [v.a, v.b]) {
      const e = w && into(w[0]);
      if (!e) continue;
      const q = N.g(w[1]);
      g.connect(q);
      q.connect(e);
    }
    s.start(t, v.at, v.dur);
    if (v.stop < 1e8) {
      g.gain.setValueAtTime(v.vol, Math.max(t, v.stop));
      g.gain.linearRampToValueAtTime(0, Math.max(t, v.stop) + 0.05);
      s.stop(Math.max(t, v.stop) + 0.06);
    }
  }
  const [wind, hum] = G.audio.beds();
  for (const [b, d] of [
    [wind, ambF],
    [hum, room],
  ])
    if (b) {
      const s = c.createBufferSource();
      s.buffer = b;
      s.loop = true;
      s.connect(d);
      s.start(0);
    }
  const knob = { world: bus.world.gain, amb: amb.gain, room: room.gain, deaf: N.deaf.frequency, ambF: ambF.frequency };
  // in order of time, as the parameters want them
  for (const m of [...tape.moves].sort((a, b) => a.t - b.t))
    if (knob[m.n] && m.t < len) knob[m.n].setTargetAtTime(m.v, Math.max(0, m.t), Math.max(0.001, m.k));
  return new Promise((ok, no) => {
    c.oncomplete = e => ok(e.renderedBuffer); // old Safari returns no promise
    const p = c.startRendering();
    p?.then?.(ok, no);
  });
}
