import { G, clamp, damp } from '../core/ctx.js';
import * as S from './synth.js';
import { settings } from '../ui/settings.js';
import { pack } from './pack.js';
import { places, reach, refill } from './place.js';
import { KINDS, baseKind, quiet, pitchOf } from './kinds.js';
import { say } from './say.js';
import { talk, initTalk, announce } from './talk.js';
import { tracks } from './music.js';
/* Playback: a pool of voices (lowpass -> gain -> pan) into world / own / ui / music / ambience buses, then ducking, a deafness filter and a limiter.
   Every voice also sends to the room it is made in and the one we stand in (place.js).
   Guns, hands, boots, impacts and blasts are files (pack.js, tools/sound), so is everything that is said (say.js, talk.js, tools/voice) and the music of a round (music.js). Menus,
   music and wind are synthesised here in idle slices;
   the same synth stands in for a file that did not arrive. */
let ctx = null,
  bus = {},
  master,
  mus,
  amb,
  ambF,
  room,
  deaf,
  comp,
  wet,
  voices = [],
  ready = false,
  unlocked = false;
const bank = new Map(),
  queue = [],
  pend = new Set(),
  last = new Map();
let inside = 0,
  insideT = 0,
  insideNow = false,
  slow = 1,
  dw = false,
  low = false,
  lastOwn = -9,
  heartT = 0,
  debrisT = 0,
  boomT = -1,
  boomPend = null,
  music = null,
  musicName = '',
  musicGain = 0,
  dogT = 24,
  tickS = -1,
  lx = 0,
  ly = 0,
  lz = 0,
  rx = 1,
  rz = 0,
  steps = 0,
  ringSrc = null;
const VAR = {
  step_above: 3,
  creak: 2,
  plateHit: 2,
  drywall: 3,
  wood: 3,
  brick: 3,
  metal: 3,
  ricochet: 3,
  glass: 2,
  glassTick: 2,
  fabric: 2,
  dirt: 2,
  plastic: 2,
  flesh: 3,
  casing: 3,
  casingSoft: 2,
  shellDrop: 2,
  step_wood: 5,
  step_hard: 4,
  step_soft: 4,
  step_grass: 4,
  step_metal: 3,
  bounce: 2,
  whizz: 3,
  debris: 2,
  cloth: 3,
  hammer: 2,
  hit: 2,
  swing: 2,
};
// name -> [real sound, volume, rate]. Everything the other systems may ask for lands on something sensible.
const ALIAS = {
  casing: ['casing_hard', 1],
  casingSoft: ['casing_soft', 1],
  shellDrop: ['shell_hard', 1],
  hitarmour: ['plateHit', 1],
  grenadeBounce: ['bounce', 0.8],
  concrete: ['brick', 1],
  stone: ['brick', 1],
  grass: ['dirt', 0.8],
  paper: ['drywall', 0.5],
  shatter: ['glass', 1],
  ui: ['click', 1],
  select: ['click', 1],
  confirm: ['equip', 1],
  hitmarker: ['hit', 1],
  headshot: ['head', 1],
  reload: ['magIn', 1],
  barricade: ['boards', 1],
  board: ['boards', 1],
  metalSlam: ['reinforce', 1],
  plant: ['stick', 1],
  jump: ['cloth', 1],
  vault: ['cloth', 1.3],
  melee: ['sledge', 0.9],
  punch: ['hurt', 0.8],
  radio: ['squelch', 1],
  dryfire: ['dry', 1],
  drill: ['reinforce', 1],
  defuse: ['click', 1],
  shell: ['shell_hard', 1],
  swap: ['draw', 0.9],
  medkit: ['heal', 1],
};
// base loudness per sound
const VOL = {
  select: 0.3,
  slap: 0.5,
  pmagOut: 0.45,
  pmagIn: 0.5,
  slideBack: 0.45,
  slideFwd: 0.55,
  pumpBack: 0.65,
  pumpFwd: 0.7,
  leverDown: 0.55,
  leverUp: 0.6,
  cylOpen: 0.45,
  cylClose: 0.5,
  eject: 0.4,
  open: 0.5,
  closeup: 0.6,
  draw: 0.35,
  magOut: 0.45,
  magIn: 0.55,
  bolt: 0.6,
  shellIn: 0.5,
  pump: 0.7,
  dry: 0.4,
  gunDrop: 0.6,
  casing_wood: 0.2,
  casing_hard: 0.22,
  tink_hard: 0.2,
  tink_wood: 0.18,
  tink_soft: 0.08,
  tink_hull: 0.2,
  magtap: 0.4,
  casing_soft: 0.12,
  shell_hard: 0.22,
  shell_soft: 0.12,
  gear: 0.16,
  thud: 0.7,
  helmet: 0.7,
  tile: 0.5,
  crack: 1,
  pin: 0.4,
  throw: 0.35,
  meleeWall: 0.8,
  wire: 0.4,
  bounce: 0.45,
  stick: 0.45,
  heal: 0.6,
  plate: 0.6,
  plateHit: 0.8,
  ammo: 0.55,
  chargeBeep: 0.6,
  countdown: 0.6,
  steelBuckle: 1.2,
  launch: 0.9,
  ping: 0.5,
  static: 0.4,
  creak: 0.35,
  step_above: 0.8,
  hit: 0.42,
  hitarm: 0.42,
  head: 0.62,
  kill: 0.8,
  click: 0.35,
  back: 0.35,
  equip: 0.35,
  tick: 0.3,
  magdrop: 0.5,
  rack: 0.7,
  rackfwd: 0.75,
  boltup: 0.7,
  boltdown: 0.75,
  belt: 0.7,
  meleeHit: 0.9,
  drywall: 0.5,
  wood: 0.5,
  brick: 0.5,
  metal: 0.45,
  ricochet: 0.3,
  glass: 0.75,
  glassTick: 0.4,
  fabric: 0.4,
  dirt: 0.4,
  plastic: 0.4,
  electronics: 0.5,
  flesh: 0.5,
  step_wood: 0.55,
  step_hard: 0.55,
  step_soft: 0.5,
  step_grass: 0.5,
  step_metal: 0.55,
  whizz: 0.6,
  debris: 0.6,
  squelch: 0.3,
  cloth: 0.2,
  ads: 0.22,
  beep: 0.7,
  ring: 0.5,
  heart: 0.8,
  hurt: 0.6,
  dog: 0.16,
  fire: 0.75,
  mains: 0.16,
  drip: 0.2,
  cooling: 0.16,
  explosion: 1.5,
  bigExplosion: 1.8,
  breach: 1.7,
  flashbang: 1.4,
  reinforce: 0.85,
  sledge: 0.95,
  smoke: 0.6,
  land: 0.5,
  bodyfall: 0.6,
  win: 0.7,
  lose: 0.7,
  start: 0.6,
};
const REF = {
    crack: 6,
    gunDrop: 4,
    bodyfall: 4,
    debris: 5,
    steelBuckle: 6,
    chargeBeep: 5,
    step_above: 4.5,
    launch: 6,
    explosion: 9,
    bigExplosion: 16,
    breach: 9,
    flashbang: 7,
    reinforce: 5,
    sledge: 5,
    beep: 4,
    glass: 4,
    hammer: 4,
  },
  // how much of the room a sound gets. Shots and blasts all of it, a click next to the ear hardly any
  WET = {
    explosion: 1,
    bigExplosion: 1,
    breach: 1,
    flashbang: 1,
    crack: 0.5,
    whizz: 0.15,
    ring: 0,
    heart: 0,
    cloth: 0.08,
    ads: 0.05,
    gear: 0.1,
    casing_hard: 0.45,
    casing_wood: 0.3,
    glass: 0.5,
    reinforce: 0.6,
    sledge: 0.6,
  },
  // everything that is not a gun, against a shot. The distance between them is what makes a shot loud
  LEVEL = [
    [/xplosion|breach|flashbang|crack|ring/, 1],
    [/^(debris|glass|sledge|reinforce|steelBuckle|launch|flesh|plateHit|helmet|meleeHit|ricochet|gunDrop|bodyfall)$/, 0.7],
    [/^(drywall|wood|brick|tile|metal|glassTick|dirt|plastic|electronics)$/, 0.6],
    [/^step/, 0.5],
  ],
  AIR = 343, // m/s: far shots and blasts are heard late
  SPAN = t => performance.now() - t;

function toBuf(b) {
  const a = ctx.createBuffer(b.ch.length, b.ch[0].length, b.sr);
  b.ch.forEach((c, i) => a.copyToChannel(c, i));
  return a;
}
const job = k => {
  const [t, n, v] = k.split('|');
  if (t === 'g')
    return (function* () {
      return S.shot(n, +v, true);
    })();
  if (t === 'f')
    return (function* () {
      return S.shot(n, +v, false);
    })();
  if (t === 't')
    return (function* () {
      return S.tail(n, v === '1');
    })();
  if (t === 'i')
    return (function* () {
      return S.ir(+n, +v);
    })();
  return S.make(n, +v);
};
function get(k, now = true) {
  let b = bank.get(k);
  if (b || !now) return b;
  try {
    b = toBuf(S.run(job(k)));
  } catch (e) {
    console.error('[audio] ' + k, e);
    b = null;
  }
  bank.set(k, b);
  return b;
}
let running = false;
const want = (...ks) => {
  for (const k of ks)
    if (!bank.has(k) && !pend.has(k)) {
      pend.add(k);
      queue.push(k);
    }
};
let cur = null,
  curK = '';
function pumpJobs(ms = 6) {
  const t = performance.now();
  while (SPAN(t) < ms) {
    if (!cur) {
      curK = queue.shift();
      if (!curK) return false;
      pend.delete(curK);
      if (bank.has(curK)) continue;
      cur = job(curK);
    }
    try {
      const r = cur.next();
      if (r.done) {
        bank.set(curK, toBuf(r.value));
        cur = null;
      }
    } catch (e) {
      console.error('[audio] ' + curK, e);
      cur = null;
    }
  }
  return true;
}
function idle() {
  if (running) return;
  running = true;
  const calm = () => G.match?.phase === 'menu' || G.menu?.blocking,
    go = d => {
      if (pumpJobs(calm() ? 9 : d && d.timeRemaining ? clamp(d.timeRemaining(), 2, 8) : 4)) later();
      else running = false;
    },
    later = () => (window.requestIdleCallback ? requestIdleCallback(go, { timeout: calm() ? 40 : 120 }) : setTimeout(go, 24));
  later();
} // bigger bites while a menu is up, crumbs during play
const gunKeys = c => [`g|${c}|0`, `g|${c}|1`, `g|${c}|2`, `f|${c}|0`, `f|${c}|1`, `t|${S.GUNS[c].tail}|0`, `t|${S.GUNS[c].tail}|1`];

// ---------------------------------------------------------------- graph
/** what every sound runs through at the end: the ear's dullness after a blast, a compressor, a limiter, a soft clip. Also used by the replay's export */
export function chain(ctx, volume) {
  const g = v => {
      const n = ctx.createGain();
      n.gain.value = v;
      return n;
    },
    lp = f => {
      const n = ctx.createBiquadFilter();
      n.type = 'lowpass';
      n.frequency.value = f;
      n.Q.value = 0.5;
      return n;
    },
    master = g(volume),
    comp = ctx.createDynamicsCompressor(),
    lim = ctx.createDynamicsCompressor(),
    deaf = lp(20000),
    clip = ctx.createWaveShaper(),
    pre = g(1 / 1.5),
    cv = new Float32Array(1025);
  comp.threshold.value = -15; // lets the edge of a shot through, then leans on what follows, the way an ear does
  comp.knee.value = 10;
  comp.ratio.value = 4;
  comp.attack.value = 0.006;
  comp.release.value = 0.16;
  lim.threshold.value = -2.5;
  lim.knee.value = 0;
  lim.ratio.value = 20;
  lim.attack.value = 0.001;
  lim.release.value = 0.06;
  deaf.connect(comp);
  comp.connect(lim);
  for (let i = 0; i < 1025; i++) {
    const x = ((i - 512) / 512) * 1.5,
      a = Math.abs(x);
    cv[i] = Math.sign(x) * (a < 0.8 ? a : 0.8 + 0.18 * Math.tanh((a - 0.8) / 0.18));
  }
  clip.curve = cv;
  lim.connect(pre);
  pre.connect(clip);
  clip.connect(master);
  return { g, lp, master, comp, lim, deaf };
}
/* While a replay is being exported nothing is played: every sound that would have been is written down instead, with the moment, the loudness and the
   place it would have had. src/replay/edit/mix.js turns the list into the film's sound track.
   tap: {t: seconds into the film, voices: [], moves: [{n: node, v, t, k}]} */
let tap = null;
const clock = () => (tap ? tap.t : ctx.currentTime),
  nodeName = n => (n === bus.world ? 'world' : n === amb ? 'amb' : n === mus ? 'mus' : n === deaf ? 'deaf' : ''),
  busName = b => (b === bus.own ? 'own' : b === bus.boom ? 'boom' : b === bus.ui ? 'ui' : 'world');
function build() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  try {
    ctx = new AC({ latencyHint: 'interactive' });
  } catch {
    try {
      ctx = new AC();
    } catch {
      return false;
    }
  }
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
  } catch {}
  const N = chain(ctx, settings.volume),
    g = N.g,
    lp = N.lp,
    lim = N.lim;
  ({ master, comp, deaf } = N);
  master.connect(ctx.destination);
  bus.world = g(1);
  bus.own = g(1);
  bus.boom = g(1);
  bus.ui = g(1);
  mus = g(0);
  amb = g(0);
  amb._v = 0;
  ambF = lp(18000);
  room = g(0);
  bus.world.connect(deaf);
  bus.own.connect(deaf);
  bus.boom.connect(lim);
  bus.ui.connect(comp);
  mus.connect(comp);
  ambF.connect(amb);
  amb.connect(deaf);
  room.connect(deaf);
  low = G.q?.tier === 'low';
  wet = g(1);
  wet.connect(deaf);
  places.init(ctx, wet, low);
  const n = low ? 24 : G.q?.tier === 'high' ? 44 : 32;
  for (let i = 0; i < n; i++) {
    const f = lp(20000),
      v = { f, g: g(0), a: g(0), b: g(0), p: ctx.createStereoPanner ? ctx.createStereoPanner() : null, src: null, end: 0, pr: 0, h: null };
    f.connect(v.g);
    if (v.p) {
      v.g.connect(v.p);
      v.out = v.p;
    } else v.out = v.g;
    v.out.connect(bus.world);
    v.bus = bus.world;
    voices.push(v);
  }
  if (G.q?.tier === 'high' && ctx.createPanner)
    for (const v of voices.slice(0, 16)) {
      const h = ctx.createPanner();
      h.panningModel = 'HRTF';
      h.distanceModel = 'linear';
      h.rolloffFactor = 0;
      h.connect(bus.world);
      v.h = h;
    }
  ready = true;
  if (/audiotap/.test(location.search)) window.__master = master;
  return true;
}
function voice(pr) {
  const t = ctx.currentTime;
  let b = null,
    bs = 1e9;
  for (const v of voices) {
    if (v.end <= t && !v.loop) return v;
    if (v.loop) continue;
    const s = v.pr * 10 + (v.end - t);
    if (s < bs) {
      bs = s;
      b = v;
    }
  }
  if (b && b.pr <= pr) {
    try {
      b.src?.stop();
    } catch {}
    return b;
  }
  return null;
}
let P1 = null;
function start(b, o) {
  // b: a buffer or a slice of one {buf, at, dur}. o: {pos, vol, rate, own, bus, pr, ref, loop, delay, wet, air}
  if (!ready || !b || (!tap && ctx.state !== 'running')) return null;
  const v = tap ? {} : voice(o.pr ?? 1);
  if (!v) return null;
  let t = clock() + (o.delay || 0);
  const s = tap ? null : ctx.createBufferSource(),
    to = o.bus || bus.world,
    ui = to === bus.ui;
  v.rt = o.rate || 1;
  v.ui = ui;
  if (s) {
    s.buffer = b.buf || b;
    s.loop = !!o.loop;
    s.playbackRate.value = v.rt * (ui ? 1 : slow);
  }
  let vol = o.vol ?? 1,
    cut = o.cut || 20000,
    pan = 0,
    hr = false,
    q = 1,
    far = 1, // the room carries further than the straight way
    from = places.here;
  if (o.pos) {
    const dx = o.pos.x - lx,
      dy = o.pos.y - ly,
      dz = o.pos.z - lz,
      d = Math.hypot(dx, dy, dz) || 0.01,
      ref = o.ref || 3.2;
    vol *= ref / (ref + Math.max(0, d - 1) * 0.75);
    far = (ref + Math.max(0, d - 1) * 0.75) / (ref + Math.max(0, d - 1) * 0.3);
    cut = Math.min(cut, 21000 / (1 + d * 0.045));
    if (o.air) t += d / AIR;
    from = places.of(o.pos);
    if (d > 1.2) {
      q = reach(o.pos.x, o.pos.y, o.pos.z, clock());
      vol *= 0.42 + 0.58 * q;
      cut = Math.min(cut, 520 + 19500 * q * q);
    }
    if (dy < -1.7) {
      cut = Math.min(cut, 1500);
      vol *= 0.9;
    } else if (dy > 1.7 && !o.up) cut = Math.min(cut, 5200);
    /* below is dull, above keeps its edge */ pan = clamp((dx * rx + dz * rz) / d, -1, 1) * clamp(d / 2.5, 0, 1) * 0.85;
    if (v.h && d > 1) {
      hr = true;
      v.h.positionX
        ? ((v.h.positionX.value = dx * rx + dz * rz), (v.h.positionY.value = dy), (v.h.positionZ.value = -(dx * rz - dz * rx)))
        : v.h.setPosition?.(dx * rx + dz * rz, dy, -(dx * rz - dz * rx));
    }
    if (vol < 0.004) return null;
  }
  if (tap) {
    if (o.loop) return null;
    const same = from === places.here;
    tap.voices.push({
      buf: b.buf || b,
      at: b.buf ? b.at : 0,
      dur: b.dur || b.duration,
      made: tap.t,
      t,
      rate: v.rt,
      vol,
      cut,
      pan,
      bus: busName(to),
      a: o.wet ? [from, o.wet * far * (same ? 1 : 0.3 + 0.35 * q)] : null,
      b: !o.wet || same || o.wet < 0.5 ? null : [q < 0.3 ? 'wall' : places.here, o.wet * far * 0.6],
    });
    return null;
  }
  v.g.disconnect();
  if (o.wet) {
    // the place it is in answers, and what comes through to us fills ours; through a closed wall the wall itself hums
    const same = from === places.here,
      A = places.input(from),
      B = same || o.wet < 0.5 ? null : places.input(q < 0.3 ? 'wall' : places.here);
    if (A) {
      v.a.disconnect();
      v.a.connect(A);
      v.a.gain.value = o.wet * far * (same ? 1 : 0.3 + 0.35 * q);
      v.g.connect(v.a);
    }
    if (B) {
      v.b.disconnect();
      v.b.connect(B);
      v.b.gain.value = o.wet * far * 0.6;
      v.g.connect(v.b);
    }
  }
  if (hr && to === bus.world) v.g.connect(v.h);
  else if (v.p) {
    v.g.connect(v.p);
    if (v.bus !== to) {
      v.p.disconnect();
      v.p.connect(to);
      v.bus = to;
    }
  } else v.g.connect(to);
  v.f.frequency.cancelScheduledValues(0);
  v.f.frequency.value = Math.min(cut, ctx.sampleRate * 0.48);
  v.g.gain.cancelScheduledValues(0);
  v.g.gain.setValueAtTime(vol, ctx.currentTime);
  if (v.p) v.p.pan.value = pan;
  s.connect(v.f);
  if (b.buf) s.start(t, b.at, b.dur);
  else s.start(t);
  v.src = s;
  v.pr = o.pr ?? 1;
  v.loop = !!o.loop;
  v.end = o.loop ? Infinity : t + (b.dur || b.duration) / s.playbackRate.value;
  v.vol = vol;
  v.id = (v.id || 0) + 1;
  s.onended = () => {
    try {
      s.disconnect();
    } catch {}
    if (v.src === s) {
      v.src = null;
      v.end = 0;
      v.loop = false;
    }
  };
  return v;
}
// what the synth has instead, should the files be missing
const OLD = {
  casing_hard: 'casing',
  casing_wood: 'casing',
  casing_soft: 'casingSoft',
  tink_hard: 'casingSoft',
  tink_wood: 'casingSoft',
  tink_soft: 'casingSoft',
  tink_hull: 'casingSoft',
  magtap: 'magdrop',
  shell_hard: 'shellDrop',
  shell_soft: 'casingSoft',
  crack: 'whizz',
  tile: 'brick',
  pin: 'throw',
  meleeWall: 'sledge',
  eject: 'open',
  slap: 'magIn',
  pmagIn: 'magIn',
  pmagOut: 'magOut',
  slideBack: 'rack',
  slideFwd: 'rackfwd',
  pumpBack: 'rack',
  pumpFwd: 'rackfwd',
  leverDown: 'rack',
  leverUp: 'rackfwd',
  cylOpen: 'open',
  cylClose: 'coverclose',
  closeup: 'coverclose',
  thud: 'bodyfall',
  gear: 'cloth',
  select: 'click',
  helmet: 'plateHit',
  gunDrop: 'magdrop',
};
const rnd = (a, b) => a + Math.random() * (b - a);
const known = n => pack.has(n) || S.isSound(OLD[n] || n);
function pick(n) {
  const f = pack.take(n);
  if (f) return f;
  n = OLD[n] || n;
  if (!S.isSound(n)) return null;
  const k = VAR[n] || 1;
  let i = 0;
  if (k > 1) {
    i = (Math.random() * k) | 0;
    if (last.get(n) === i) i = (i + 1) % k;
    last.set(n, i);
  }
  return get(`s|${n}|${i}`);
}
const rate = new Map();
function limited(n, ms) {
  const t = ctx ? clock() * 1000 : 0,
    p = rate.get(n) ?? -1e9;
  if (t - p < ms) return true;
  rate.set(n, t);
  return false;
}
function duck(node, to, back, at = 0.004) {
  if (tap)
    return void tap.moves.push({ n: nodeName(node), v: to, t: tap.t, k: at }, { n: nodeName(node), v: node._v ?? 1, t: tap.t + 0.05, k: back });
  const g = node.gain,
    t = ctx.currentTime;
  g.cancelScheduledValues(t);
  g.setTargetAtTime(to, t, at);
  g.setTargetAtTime(node._v ?? 1, t + 0.05, back);
}

/** A spoken line. o: {who: whose recordings, line, radio: in the ear and not in the room, pos, vol, rate}. Returns {on, dur, stop()}, or null if there
   is no recording of it */
function speak(o) {
  if (!(settings.voices > 0) || (!tap && ctx?.state !== 'running')) return null;
  const b = say.take(o.who, o.line);
  if (!b) return null;
  const rate = o.rate || 1,
    v = start(b, {
      pos: o.radio ? null : o.pos,
      vol: (o.radio ? 0.62 : 1.15) * (o.vol ?? 1) * settings.voices,
      rate,
      bus: o.radio ? bus.own : bus.world,
      wet: o.radio ? 0 : 0.45,
      pr: o.radio ? 7 : 6,
      ref: 4,
    }),
    id = v?.id;
  if (!v || tap) return null;
  let off = false;
  return {
    dur: b.dur / rate,
    get on() {
      return !off && v.id === id && !!v.src;
    },
    stop(t = 0.05) {
      if (off) return;
      off = true;
      if (v.id !== id || !v.src) return;
      v.g.gain.setTargetAtTime(0.0001, ctx.currentTime, t / 3);
      try {
        v.src.stop(ctx.currentTime + t * 2);
      } catch {}
    },
  };
}
// the synth's shot, for the first seconds and for a missing file
function oldShot(stats, pos, own, op, sm, pace = 1) {
  const cls = S.gunClass({ ...stats, suppressed: sm }, stats.cls || G.arsenal.families?.[op?.spec?.family]?.cls),
    g = S.GUNS[cls];
  start(get(`${own ? 'g' : 'f'}|${cls}|${(Math.random() * 2) | 0}`), {
    pos: own ? null : pos,
    vol: g.vol,
    rate: rnd(0.97, 1.03) * pace,
    bus: own ? bus.own : bus.world,
    pr: own ? 9 : 5,
    ref: sm ? 3 : 10,
    wet: 1,
  });
}
const landing = (n, s) =>
  /fabric|carpet|grass|dirt/.test(s || '')
    ? n.replace('hard', 'soft')
    : n === 'casing_hard' && /wood|boards|osb|deck/.test(s || '')
      ? 'casing_wood'
      : n;
export const audio = {
  get ctx() {
    return ctx;
  },
  bank,
  get names() {
    return [...new Set([...S.NAMES, ...pack.names()])];
  },
  pack,
  places,
  /** t: seconds into a film to write sounds down for, null to play them again. Returns the list */
  tape(on) {
    if (!ready) return null;
    rate.clear();
    lastOwn = -9;
    boomT = -1;
    boomPend = null;
    return (tap = on ? { t: 0, voices: [], moves: [], inside: null } : null);
  },
  /** what is heard right now as a track for a recorder: {track, end()}, or null */
  live() {
    if (!ready || !ctx.createMediaStreamDestination) return null;
    const d = ctx.createMediaStreamDestination();
    master.connect(d);
    return { track: d.stream.getAudioTracks()[0], end: () => master.disconnect(d) };
  },
  /** the wind outside and the hum of a room, for the same list */
  beds: () => [bank.get(`s|${air()}|0`), bank.get('s|roomTone|0')],
  // is anything to be heard, or does the browser still wait for a first click?
  get running() {
    return ready && ctx.state === 'running';
  },
  unlock() {
    if (!ready && !build()) return;
    if (ctx.state !== 'running') {
      ctx.resume?.().catch(() => {});
    }
    if (!unlocked) {
      unlocked = true;
      try {
        const s = ctx.createBufferSource();
        s.buffer = ctx.createBuffer(1, 1, 22050);
        s.connect(ctx.destination);
        s.start();
      } catch {}
    }
  },
  setVolumes() {
    if (!ready) return;
    master.gain.setTargetAtTime(settings.volume, ctx.currentTime, 0.03);
    mus._v = settings.music * 0.5;
    if (music) mus.gain.setTargetAtTime(mus._v, ctx.currentTime, 0.1);
  },
  play(name, o = {}) {
    if (!ready) return null;
    if (name === 'say') return speak(o);
    let vol = 1,
      rt = 1;
    const al = ALIAS[name];
    let n = al ? al[0] : name;
    if (al) {
      vol = al[1];
      rt = al[2] || 1;
    }
    if (n === 'casing_hard' || n === 'shell_hard') n = landing(n, G.player.surface);
    if (!known(n)) {
      if (!last.has('?' + n)) {
        last.set('?' + n, 1);
        console.warn('[audio] unknown sound ' + name);
      }
      return null;
    }
    const boom = n === 'explosion' || n === 'bigExplosion' || n === 'breach';
    if (boom) {
      boomT = clock();
      blast(o.pos, n === 'bigExplosion' ? 1.6 : 1);
    }
    if (n === 'flashbang') duckAll(0.35, 0.5);
    const ui = !o.pos && !o.own && /^(click|back|equip|tick|squelch|win|lose|start|countdown|ping|static|hit|hitarm|head|kill)$/.test(n);
    return start(pick(n), {
      pos: o.own && !boom ? null : o.pos,
      vol:
        vol * (VOL[n] ?? 0.6) * (ui || !pack.has(n) ? 1 : (LEVEL.find(q => q[0].test(n))?.[1] ?? 0.42)) * (o.vol ?? 1) * (ui ? 1 : rnd(0.88, 1.08)),
      rate: rt * (o.rate || 1) * (ui ? 1 : rnd(0.96, 1.04)),
      wet: ui || (low && (WET[n] ?? 0.3) < 0.5) ? 0 : (WET[n] ?? 0.3),
      air: boom || n === 'flashbang' || n === 'crack',
      up: o.up,
      bus: ui ? bus.ui : boom || n === 'flashbang' ? bus.boom : o.own ? bus.own : bus.world,
      pr: boom ? 9 : ui ? 5 : o.own ? 4 : 2,
      ref: REF[n],
      delay: o.delay,
    });
  },
  gunshot({ stats = {}, pos, own, op, gun, rate: pace = 1 } = {}) {
    if (!ready || (!tap && ctx.state !== 'running')) return;
    const base = baseKind((own ? G.gun?.spec?.family : op?.spec?.family) || gun?.id, stats),
      sm = stats.suppressed ?? gun?.supp,
      kind = sm ? quiet(base) : base,
      K = KINDS[kind],
      t = clock(),
      take = pack.take(kind);
    if (own ? limited('own', 14) : limited('g' + (op?.id ?? kind), 28)) return;
    if (!take) return oldShot(stats, pos, own, op, sm, pace);
    const snub = (gun?.id === 'snub' ? 1.12 : pitchOf(own ? G.gun?.spec?.family : op?.spec?.family)) * pace;
    if (own) {
      // held down: each round adds its answer to the ones still in the room, so each one asks for a little less
      const run = t - lastOwn < 0.13;
      lastOwn = t;
      start(take, { vol: K.vol * rnd(0.93, 1), rate: rnd(0.978, 1.022) * snub, bus: bus.own, pr: 9, wet: run ? 0.72 : 1 });
      // what is felt in the chest rather than heard: a short low blow under the recording, and in a long burst the edge of each round
      const heavy = clamp(0.55 + (stats.kick || 1) * 0.22, 0.6, 1.25);
      start(thump(), { vol: 0.62 * heavy * (sm ? 0.35 : 1) * (run ? 0.8 : 1), rate: rnd(0.95, 1.06) / Math.pow(heavy, 0.7), bus: bus.own, pr: 8 });
      if (!sm) {
        duck(bus.world, 0.5, 0.14);
        duck(amb, (amb._v || 0) * 0.3, 0.5);
        if (musicName) duck(mus, (mus._v || 0) * 0.55, 0.4);
      }
      return;
    }
    start(take, { pos, vol: K.vol * rnd(0.98, 1.12), rate: rnd(0.965, 1.03) * snub, pr: 5, ref: sm ? 3 : 10, wet: 1, air: true });
  },
  loop(name, o = {}) {
    if (!ready) return { stop() {}, setVol() {}, setPos() {}, setRate() {} };
    const n = ALIAS[name]?.[0] || name,
      base = VOL[n] ?? 0.5;
    let v = null,
      dead = false,
      vol = o.vol ?? 1,
      pos = o.pos,
      rt = o.rate || 1;
    const h = {
      name: n,
      stop(t = 0.08) {
        if (dead) return;
        dead = true;
        loops.delete(h);
        if (v && v.id === h.id) {
          v.g.gain.setTargetAtTime(0.0001, ctx.currentTime, t);
          const s = v.src;
          try {
            s.stop(ctx.currentTime + t * 6);
          } catch {}
        }
      },
      setVol(x) {
        vol = x;
      },
      setPos(p) {
        pos = p;
      },
      setRate(r) {
        rt = r;
      },
      tick() {
        if (!v || v.id !== h.id || !v.src) {
          v = start(get(`s|${n}|0`), { pos, vol: base * vol, loop: true, rate: rt, bus: pos ? bus.world : bus.own, pr: 3 });
          h.id = v?.id;
          return;
        }
        let g = base * vol,
          p = 0;
        if (pos) {
          const dx = pos.x - lx,
            dz = pos.z - lz,
            d = Math.hypot(dx, pos.y - ly, dz) || 0.01;
          g *= 3.2 / (3.2 + Math.max(0, d - 1) * 0.75);
          p = clamp((dx * rx + dz * rz) / d, -1, 1) * Math.min(1, d / 2.5) * 0.85;
        }
        v.g.gain.setTargetAtTime(g, ctx.currentTime, 0.04);
        if (v.p) v.p.pan.setTargetAtTime(p, ctx.currentTime, 0.04);
        v.src.playbackRate.setTargetAtTime(rt, ctx.currentTime, 0.05);
      },
    };
    loops.add(h);
    return h;
  },
  duck(on) {
    if (ready) deaf.frequency.setTargetAtTime(on ? 420 : 20000, ctx.currentTime, 0.06);
  },
  listener() {},
  music: setMusic,
  say,
  announce,
  speak,
  update(dt) {
    if (!ready) return;
    const c = G.camera,
      e = c.matrixWorld.elements;
    lx = c.position.x;
    ly = c.position.y;
    lz = c.position.z;
    rx = e[0];
    rz = e[2];
    const rl = Math.hypot(rx, rz) || 1;
    rx /= rl;
    rz /= rl;
    refill(8);
    P1 ||= c.position.clone();
    if (tap) {
      places.here = places.of(c.position);
      const q = !!G.world.roomAt?.(c.position);
      if (q !== tap.inside) {
        tap.inside = q;
        tap.moves.push(
          { n: 'amb', v: q ? 0.05 : 0.12, t: tap.t, k: 0.25 },
          { n: 'ambF', v: q ? 620 : 16000, t: tap.t, k: 0.2 },
          { n: 'room', v: q ? 0.05 : 0, t: tap.t, k: 0.25 },
        );
        amb._v = q ? 0.05 : 0.12;
        insideT = 0;
        inside = -1; // the live graph finds its own way again afterwards
      }
      return;
    }
    for (const h of loops) h.tick();
    if (ctx.state !== 'running') return;
    talk.tick();
    // slow motion drags everything down with it, not quite as far as the picture
    const sl = Math.max(0.4, Math.pow((G.timeScale ?? 1) * (G.slow ?? 1), 0.7));
    if (Math.abs(sl - slow) > 0.015) {
      slow = sl;
      for (const v of voices) if (v.src && !v.ui && !v.loop) v.src.playbackRate.setTargetAtTime(v.rt * slow, ctx.currentTime, 0.05);
    }
    const t = ctx.currentTime,
      P = G.player,
      ph = G.match.phase;
    if (boomPend && t - boomPend.t > 0.06) {
      const b = boomPend;
      boomPend = null;
      if (Math.abs(b.t - boomT) > 0.4) audio.play(b.power > 2 ? 'bigExplosion' : 'explosion', { pos: b.pos });
    }
    insideT -= dt;
    if (insideT <= 0) {
      insideT = 0.3;
      insideNow = !!G.world.roomAt?.(c.position) && ph !== 'menu';
      places.here = places.of(c.position);
      const q = insideNow ? 1 : 0;
      if (q !== inside) {
        inside = q;
        amb._v = q ? 0.05 : 0.12;
        amb.gain.setTargetAtTime(amb._v, t, 0.4);
        ambF.frequency.setTargetAtTime(q ? 620 : 16000, t, 0.3);
        room.gain.setTargetAtTime(q ? 0.05 : 0, t, 0.4);
      }
    }
    machines(dt);
    dogT -= dt;
    if (dogT < 0) {
      dogT = rnd(28, 70);
      const a = Math.random() * 6.28;
      P1.set(lx + Math.cos(a) * 40, ly, lz + Math.sin(a) * 40);
      start(get('s|dog|0'), { pos: P1.clone(), vol: 0.6, ref: 30, pr: 0 });
    }
    // body: heartbeat, deafness after a flash or a blast
    const hp = P.op?.hp ?? 100;
    const dn = P.alive && P.op?.downed ? P.op.dn : null;
    if (ph === 'action' && P.alive && ((hp < 35 && hp > 0) || dn)) {
      heartT -= dt;
      if (heartT <= 0) {
        heartT = dn ? 0.62 + 0.6 * clamp(P.op.bleed / dn.max, 0, 1) : 0.5 + hp / 70;
        start(get('s|heart|0'), { vol: dn ? 1 : 1 - hp / 60, bus: bus.own, pr: 6 });
      }
    }
    const df = Math.max(P.flashed || 0, (P.stunned || 0) * 0.8);
    if (df > 0 || dn || deaf._on) {
      deaf._on = df > 0 || !!dn;
      deaf.frequency.setTargetAtTime(Math.min(dn ? 1500 : 20000, df > 0 ? 500 + 15000 * clamp(1 - df / 1.6, 0, 1) : 20000), t, 0.08); // everything is muffled on the floor
    }
    // clock ticks and music
    const m = G.match,
      s = Math.ceil(m.time || 0),
      pl = m.plant?.state === 'planted';
    if (s !== tickS) {
      tickS = s;
      if (ph === 'prep' && s <= 3 && s > 0) audio.play('countdown', { rate: 1 + (3 - s) * 0.122 });
      else if (((ph === 'prep' && s <= 6) || (ph === 'action' && s <= 10 && !pl)) && s > 0) start(get('s|tick|0'), { vol: 0.4, bus: bus.ui, pr: 4 });
    }
    setMusic(score(m, ph, pl));
  },
};
const loops = new Set();
const air = () => (G.map?.night ? 'nightOut' : 'windOut');
// what a map keeps running: furnaces, transformers, and now and then a drop or a tick of cooling iron. pack.machines { loops: [[sound, x, y, z, reach m, loudness]], now: [[sound, x, y, z]] }
const MA = { map: null, L: [], t: 0, once: 5 };
function machines(dt) {
  const M = G.map?.machines;
  if (MA.map !== M) {
    for (const q of MA.L) q.h?.stop();
    MA.map = M;
    MA.L = (M?.loops || []).map(([n, x, y, z, r, v]) => ({ n, r, v, h: null, p: { x, y, z } }));
  }
  if (!M) return;
  if ((MA.t -= dt) <= 0) {
    MA.t = 0.4;
    for (const q of MA.L) {
      const d = Math.hypot(q.p.x - lx, (q.p.y - ly) * 1.6, q.p.z - lz),
        on = d < q.r + (q.h ? 1 : 0);
      if (on && !q.h) q.h = audio.loop(q.n, { pos: q.p, vol: 0 });
      else if (!on && q.h) q.h = void q.h.stop(0.3);
      // through a wall much less of it arrives
      if (q.h) q.h.setVol(q.v * Math.min(1, (q.r - d) / (q.r * 0.4)) * (0.25 + 0.75 * reach(q.p.x, q.p.y, q.p.z, clock())));
    }
  }
  if ((MA.once -= dt) <= 0 && M.now.length) {
    MA.once = rnd(1.5, 7);
    const [n, x, y, z] = M.now[(Math.random() * M.now.length) | 0];
    if (Math.hypot(x - lx, z - lz) < 16) audio.play(n, { pos: P1.set(x, y, z).clone(), rate: rnd(0.75, 1.3) });
  }
}
// what is played when. Dark and quiet while they wait, something that creeps along while a building is searched, and a pulse when it counts.
// In a siege the action itself has no music: there the ears are needed
const SPARE = { prep: 'mPrep', hold: 'mTense', house: '', works: '' }, // the synth's, for a missing file
  LOUD = { prep: 0.9, hold: 1, house: 0.75, works: 0.75 };
function score(m, ph, pl) {
  if (ph === 'menu') return 'mTitle';
  if (ph === 'prep') return 'prep';
  if (ph !== 'action') return '';
  if (G.raid?.on) return G.raid.left && G.raid.left <= 4 ? 'hold' : 'house';
  if (G.hunt?.on) return G.hunt.stage === 'hold' ? 'hold' : G.maps?.id === 'works' ? 'works' : 'house';
  if (G.rescue?.on) return G.rescue.stage === 'out' || G.rescue.alarm ? 'hold' : G.maps?.id === 'works' ? 'works' : 'house';
  return m.time < 30 || pl ? 'hold' : '';
}
function setMusic(n) {
  if (n === musicName) return;
  let q = null;
  if (n && n in SPARE) {
    q = settings.music > 0 ? tracks.get(n) : undefined;
    if (q === undefined && !musicName) return; // on its way
    if (q === null) return setMusic(SPARE[n]);
  }
  if (n && !q && !(n in SPARE) && !bank.has(`s|${n}|0`)) {
    want(`s|${n}|0`);
    idle();
    return;
  }
  const t = ctx.currentTime,
    wait = n && n in SPARE && !q; // the old one goes, the new one follows when it is there
  musicName = wait ? '' : n;
  if (music) {
    const [s, g] = music;
    g.gain.setTargetAtTime(0, t, 0.5);
    try {
      s.stop(t + 3);
    } catch {}
    music = null;
  }
  if (!n || wait) return;
  const s = ctx.createBufferSource(),
    g = ctx.createGain();
  s.buffer = q ? q.buf : bank.get(`s|${n}|0`);
  s.loop = true;
  if (q) {
    s.loopStart = q.from;
    s.loopEnd = q.from + q.len;
  }
  g.gain.value = 0;
  g.gain.setTargetAtTime(LOUD[n] ?? 1, t, /^(mTense|hold)$/.test(n) ? 0.25 : 1.2);
  s.connect(g);
  g.connect(mus);
  s.start(0, q ? q.from : 0);
  music = [s, g];
  mus._v = settings.music * 0.5;
  mus.gain.setTargetAtTime(mus._v, t, 0.1);
}
let blow = null;
/** the low blow of the player's own shot: 170 Hz falling to 52 in a blink. Overdriven, so that a phone's small speaker has something to play too */
function thump() {
  if (blow) return blow;
  const sr = ctx.sampleRate,
    n = (sr * 0.17) | 0,
    b = ctx.createBuffer(1, n, sr),
    x = b.getChannelData(0);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    ph += (6.2832 * (52 + 118 * Math.exp(-t * 34))) / sr;
    x[i] = Math.tanh(Math.sin(ph) * 2.6) * Math.min(1, t / 0.0012) * Math.exp(-t * 26) * Math.min(1, (0.17 - t) / 0.02);
  }
  return (blow = b);
}
function duckAll(k, back) {
  duck(bus.world, k, back);
  if (musicName) duck(mus, (mus._v || 0) * k, back);
}
function blast(pos, k) {
  const d = pos ? Math.hypot(pos.x - lx, pos.y - ly, pos.z - lz) : 0;
  duckAll(0.4, 0.5);
  if (d < 6.5 * k && G.player.alive && G.match.phase !== 'menu') {
    const a = clamp(1 - d / (7 * k), 0.1, 1);
    start(get('s|ring|0'), { vol: 0.5 * a, bus: bus.own, pr: 6, delay: 0.06 });
    const f = deaf.frequency,
      t = clock();
    if (tap) tap.moves.push({ n: 'deaf', v: 700, t: t + 0.12, k: 0.03 }, { n: 'deaf', v: 20000, t: t + 0.35 + a * 0.9, k: 0.35 });
    else if (!(G.player.flashed > 0)) {
      f.cancelScheduledValues(t);
      f.setTargetAtTime(700, t + 0.12, 0.03);
      f.setTargetAtTime(20000, t + 0.35 + a * 0.9, 0.35);
    }
  }
}
const feet = new Map();
// what Deadweight's soldiers and guns report (forwarded as dw:*): real contacts instead of guesses
function bodies(brass) {
  let real = false; // cases fall and bounce for themselves
  const mine = e => !!e.op?.isPlayer,
    at = p => (p ? (p.x === undefined ? { x: p[0], y: p[1], z: p[2] } : p) : null),
    kind = e => KINDS[baseKind(e.gun?.family && e.op?.spec ? e.op.spec.family : e.gun?.id, {})],
    pistol = e => /slide/.test(e.gun?.act || '');
  const live = n => (e, f) => ((dw = true), n(e, f));
  const shots = new Map(),
    now = () => ctx?.currentTime ?? 0;
  G.on('shot', e => e.op && shots.set(e.op, now()));
  // the game's own shot event says the same thing; whichever comes first is heard
  G.on(
    'dw:shot',
    live(e => {
      const t = shots.get(e.op) ?? -9;
      if (now() - t < 0.03) return;
      shots.set(e.op, now());
      audio.gunshot({ stats: e.op?.stats || {}, pos: at(e.muzzle), own: mine(e), op: e.op, gun: e.gun });
    }),
  );
  const MECH = {
    magout: e => (pistol(e) ? 'pmagOut' : 'magOut'),
    magin: e => (pistol(e) ? 'pmagIn' : 'magIn'),
    slap: () => 'slap',
    rack: e => (pistol(e) ? 'slideBack' : 'rack'),
    bolt: e => (pistol(e) ? 'slideFwd' : 'rackfwd'),
    latch: e =>
      e.gun?.act === 'revolver'
        ? e.gun._cyl
          ? ((e.gun._cyl = 0), 'cylClose')
          : ((e.gun._cyl = 1), 'cylOpen')
        : e.gun?.act === 'break'
          ? 'open'
          : 'cover',
    cover: e => (e.gun?.act === 'break' ? 'closeup' : 'coverclose'),
    belt: () => 'belt',
    shell: () => 'shellIn',
    shells: () => 'shellIn',
    eject: e => (e.gun?.act === 'break' ? null : 'eject'),
    pump1: () => 'pumpBack',
    pump2: () => 'pumpFwd',
    lever1: () => 'leverDown',
    lever2: () => 'leverUp',
    bolt1: () => 'boltup',
    bolt2: () => 'boltdown',
    draw: () => 'draw',
    holster: () => 'cloth',
  };
  G.on(
    'dw:mech',
    live(e => {
      const n = MECH[e.kind]?.(e);
      if (n) audio.play(n, { own: mine(e), pos: at(e.point) || e.op?.pos, vol: mine(e) ? 1 : 0.8 });
    }),
  );
  G.on(
    'dw:empty',
    live(e => (mine(e) ? limited('dry', 90) : 0) || audio.play('dry', { own: mine(e), pos: at(e.point) })),
  );
  G.on(
    'dw:casing',
    live(e => {
      const p = at(e.p);
      if (real || !p || (!mine(e) && Math.hypot(p.x - lx, p.y - ly, p.z - lz) > 9)) return;
      brass(kind(e), e.op?.surface || (mine(e) ? G.player.surface : ''), mine(e) ? null : p, 0.42, mine(e) ? 1 : 1.4);
    }),
  );
  G.on(
    'dw:foot',
    live(e => {
      if (!e.op) return;
      feet.set(e.op, now());
      const own = mine(e),
        up = !own && e.op.pos.y - G.player.pos.y > 1.7,
        foe = e.op.team !== G.match.side,
        k = clamp(0.25 + (e.speed || 0) * 0.17, 0.2, 1.1);
      if (limited('ft' + e.op.id, 120)) return;
      audio.play(up ? 'step_above' : stepOf(e.op.surface || (own && G.player.surface) || 'wood'), {
        pos: e.op.pos,
        own,
        up,
        vol: k * (own ? 0.5 : foe ? 1.7 : 0.75),
      });
      if (Math.random() < 0.2 + (e.speed || 0) * 0.09) audio.play('gear', { pos: e.op.pos, own, vol: k * (own ? 0.7 : 0.8), delay: 0.03 });
      if (up && Math.random() < 0.2) audio.play('creak', { pos: e.op.pos, up, vol: k });
    }),
  );
  G.on(
    'dw:tink',
    live(e => {
      real = true;
      const p = at(e.p);
      if (!p || limited('tk', 22)) return;
      const s = G.world.surfaceAt?.(p) || (P1 && Math.hypot(p.x - lx, p.z - lz) < 5 ? G.player.surface : '') || 'wood',
        n = e.big ? 'tink_hull' : /fabric|carpet|grass|dirt/.test(s) ? 'tink_soft' : /wood|boards|osb|deck/.test(s) ? 'tink_wood' : 'tink_hard';
      audio.play(n, { pos: p, vol: 1 / Math.max(1, e.k || 1) });
    }),
  );
  G.on(
    'dw:thud',
    live(e => {
      if (e.mag) return void audio.play('magtap', { pos: at(e.point), vol: clamp((e.speed || 1) * 0.3, 0.2, 1) });
      if (e.speed < 1.2 || limited('th' + (e.op?.id ?? 0), 90)) return;
      const heavy = e.speed > 3.2 && !limited('bf' + (e.op?.id ?? 0), 700);
      audio.play(heavy ? 'bodyfall' : 'thud', { pos: e.op?.pos || at(e.point), vol: clamp(e.speed * 0.2, 0.2, 1.1) });
    }),
  );
  G.on(
    'dw:drop',
    live(e => audio.play('gunDrop', { pos: at(e.handle?.pos) || e.op?.pos, delay: 0.38 })),
  );
  G.on(
    'dw:pickup',
    live(e => audio.play('draw', { pos: e.op?.pos, own: mine(e) })),
  );
  G.on(
    'dw:state',
    live(e => (e.to === 'crawl' || e.to === 'getup') && audio.play('gear', { pos: e.op?.pos, own: mine(e), vol: 1.6 })),
  );
}
const stepOf = s =>
  /wood|boards|osb/.test(s)
    ? 'step_wood'
    : /tile|concrete|brick|glass|plastic|electronics/.test(s)
      ? 'step_hard'
      : /grass|dirt/.test(s)
        ? 'step_grass'
        : /metal/.test(s)
          ? 'step_metal'
          : 'step_soft';

export async function initAudio() {
  G.audio = audio;
  try {
    if (!build()) return audio;
  } catch (e) {
    console.error('[audio] init', e);
    ready = false;
    return audio;
  }
  const ph = G.q?.tier === 'low';
  // order = when a player can first need it
  want(
    's|click|0',
    's|back|0',
    's|mTitle|0',
    `s|${air()}|0`,
    's|hit|0',
    's|hit|1',
    's|head|0',
    's|kill|0',
    's|equip|0',
    's|roomTone|0',
    's|mPrep|0',
    's|start|0',
  );
  const rest = () => {
    for (const n of S.NAMES) if (!pack.has(n) && !/^(windOut|nightOut)$/.test(n)) for (let i = 0; i < (VAR[n] || 1); i++) want(`s|${n}|${i}`);
    idle();
  };
  pack
    .load(ctx, (n, s, g) => places.add(n, s, g))
    .then(rest, e => {
      console.warn('[audio] files missing, using the synth: ' + e.message);
      for (const c of ['rifle', 'pistol', 'smg', 'shotgun', 'rifle762', 'sniper', 'supp', 'dmr', 'lmg', 'revolver', 'suppbig', 'fifty'])
        want(...gunKeys(c));
      rest();
    });
  idle();
  let beds = [];
  const amb0 = () => {
    const w = bank.get(`s|${air()}|0`),
      r = bank.get('s|roomTone|0');
    if (!w || !r) return void setTimeout(amb0, 400);
    for (const s of beds) s.stop();
    beds = [];
    for (const [b, d] of [
      [w, ambF],
      [r, room],
    ]) {
      const s = ctx.createBufferSource();
      s.buffer = b;
      s.loop = true;
      s.connect(d);
      s.start();
      beds.push(s);
    }
    amb._v = 0.12;
    amb.gain.setTargetAtTime(0.12, ctx.currentTime, 1);
    inside = -1;
  };
  amb0();
  G.on('map', () => {
    want(`s|${air()}|0`);
    idle();
    amb0();
  });
  document.addEventListener('visibilitychange', () => {
    if (!ready) return;
    if (document.hidden) ctx.suspend?.().catch(() => {});
    else if (unlocked) ctx.resume?.().catch(() => {});
  });
  addEventListener('pageshow', () => unlocked && ctx.resume?.().catch(() => {}));
  for (const t of ['touchend', 'pointerup', 'click', 'keydown']) addEventListener(t, () => audio.unlock(), { capture: true, passive: true });
  G.on('settings', () => audio.setVolumes());
  G.on('equip', e => {
    audio.play('equip', { own: true, vol: 0.8 });
  });
  // ---- game events
  G.on('shot', e => {
    audio.gunshot(e);
    if (!e.own) return;
    if (!G.gun.stub) return;
    const k = KINDS[baseKind(G.gun.spec?.family, e.stats)];
    if (!dw && k.brass !== undefined && k.act !== 'revolver')
      brass(k, G.player.surface, null, k.act === 'lever' || k.act === 'boltgun' ? 0.75 : 0.45);
    else if (!dw && k.act === 'pump') brass(k, G.player.surface, null, 0.8);
    if (dw) return;
    const cyc = { pump: ['pump', 0.2], lever: ['leverDown', 0.14, 'leverUp', 0.34], boltgun: ['boltup', 0.34, 'boltdown', 0.8] }[k.act];
    if (cyc) for (let i = 0; i < cyc.length; i += 2) audio.play(cyc[i], { own: true, delay: cyc[i + 1] });
  });
  const brass = (k, surface, pos, delay, vol = 1) => {
    const n = landing(k.shell ? 'shell_hard' : 'casing_hard', surface);
    start(pick(n), {
      pos,
      vol: VOL[n] * 0.6 * vol,
      rate: (k.brass || 1) * rnd(0.94, 1.07),
      bus: pos ? bus.world : bus.own,
      pr: 0,
      delay: delay + rnd(0, 0.1),
      wet: low ? 0 : 0.35,
    });
  };
  G.on('opHit', e => {
    if (e.own) {
      if (e.op?.team === G.match.side || settings.hitSound === false) return;
      if (!e.killed) {
        if (e.zone === 'head') audio.play('head');
        else if (!limited('hit', 22)) audio.play(e.zone === 'torso' && (e.op?.armor > 2 || e.op?.armor < 0.9) ? 'hitarm' : 'hit');
      }
    }
    if (e.point && !limited('flesh', 40)) {
      const v = e.own ? 0.7 : 1,
        plate = e.zone === 'torso' && e.op?.armor < 1 && !e.op.downed;
      audio.play(plate ? 'plateHit' : e.zone === 'head' && e.op?.armor < 1 ? 'helmet' : 'flesh', { pos: e.point, vol: v });
      if (!plate && (e.zone === 'head' || e.killed)) audio.play('flesh', { pos: e.point, vol: v * 0.7, rate: 0.72, delay: 0.05 });
    }
  });
  G.on('opKilled', e => {
    if (settings.hitSound !== false && (e.own || e.shooter?.isPlayer) && e.op && e.op.team !== G.match.side) {
      audio.play('kill');
      if (e.zone === 'head') audio.play('head', { vol: 1.1 });
    }
    if (e.op?.pos && !(dw && e.op.human)) audio.play('bodyfall', { pos: e.op.pos, own: e.op.isPlayer, delay: 0.28 });
  });
  G.on('playerHurt', e => {
    audio.play('hurt', { own: true, vol: clamp(0.55 + (e.amount || 10) / 70, 0.6, 1.3) });
  });
  // a round going past: the whip of a fast one comes before the report of the gun, a slow one only hisses
  G.on('bulletPath', e => {
    if (!ready || e.own || !e.to || limited('bp', 24)) return;
    P1 ||= G.camera.position.clone();
    const P2 = P1.copy(e.to).sub(e.from),
      L = P2.length();
    if (L < 2) return;
    P2.divideScalar(L);
    const ax = lx - e.from.x,
      ay = ly - e.from.y,
      az = lz - e.from.z,
      k = ax * P2.x + ay * P2.y + az * P2.z;
    if (k < 1.5 || k > L + 1.5) return;
    const p = P1.clone().multiplyScalar(Math.min(k, L)).add(e.from),
      d = Math.hypot(p.x - lx, p.y - ly, p.z - lz),
      st = e.shooter?.stats || {},
      K = KINDS[baseKind(e.shooter?.spec?.family, st)],
      fast = K.v > 420;
    if (fast && d < 9)
      start(pick('crack'), { pos: p, vol: 0.95 / (1 + d * 0.45), rate: rnd(0.9, 1.12), pr: 4, ref: 9, wet: 0.5, delay: k / K.v + d / AIR });
    if (d < (fast ? 1.1 : 2.4))
      start(pick('whizz'), {
        pos: p,
        vol: 0.55 / (1 + d * 0.6),
        rate: rnd(0.9, 1.15) * (fast ? 1.25 : 1),
        pr: 3,
        ref: 4,
        wet: 0.12,
        delay: Math.max(0, k / K.v - 0.09),
      });
  });
  G.on('impact', e => {
    const s = e.surface || 'drywall';
    if (limited('im' + s, 26) || limited('imp', 9)) return;
    const n = s === 'glass' ? 'glassTick' : known(s) && !/^step/.test(s) ? s : ALIAS[s] ? s : 'drywall';
    audio.play(n, { pos: e.point, vol: clamp(0.55 + (e.energy ?? 1) * 0.45, 0.4, 1.1) });
    if ((s === 'metal' || s === 'brick' || s === 'concrete') && Math.random() < (s === 'metal' ? 0.5 : 0.16))
      audio.play('ricochet', { pos: e.point });
  });
  G.on('propBroken', e => {
    if (limited('pb', 40)) return;
    audio.play(
      /lamp|light|tv|screen|pc|oven|fridge|micro/i.test(e.type || '')
        ? 'electronics'
        : /glass|window|mirror|vase|bottle/i.test((e.type || '') + (e.surface || ''))
          ? 'glass'
          : known(e.surface || '')
            ? e.surface
            : ALIAS[e.surface]
              ? e.surface
              : 'wood',
      { pos: e.point, vol: 0.9, rate: 0.85 },
    );
  });
  G.on('glassBroken', e => audio.play('glass', { pos: e.point || e.pos }));
  G.on('worldChanged', e => {
    if (!e.big || !e.min || e.seal || limited('deb', 160)) return;
    P1 ||= G.camera.position.clone();
    const p = P1.clone().set((e.min[0] + e.max[0]) / 2, (e.min[1] + e.max[1]) / 2, (e.min[2] + e.max[2]) / 2);
    audio.play('debris', { pos: p, delay: 0.1 });
  });
  G.on('explosion', e => {
    if (e.pos && ctx) boomPend = { t: ctx.currentTime, pos: e.pos.clone ? e.pos.clone() : e.pos, power: e.power || 1 };
  });
  G.on('flashed', e => {
    start(get('s|ring|0'), { vol: 0.3 + 0.5 * (e?.amount ?? 1), bus: bus.own, pr: 7 });
  });
  G.on('footstep', e => {
    if (!e.land && feet.get(e.op) > ctx?.currentTime - 1) return; // his real feet are heard already
    if (!e.own && limited('ft' + (e.op?.id ?? 0), 90)) return;
    const up = !e.own && e.pos && e.pos.y - G.player.pos.y > 1.7,
      n = e.land && e.own ? 'land' : up ? 'step_above' : stepOf(e.surface || 'wood'),
      foe = e.op && e.op.team !== G.match.side;
    audio.play(n, { pos: e.pos, own: e.own, up, vol: (e.loud ?? 0.5) * (e.own ? 0.45 : foe ? 2 : 0.7) });
    if (up && Math.random() < 0.22) audio.play('creak', { pos: e.pos, up, vol: e.loud ?? 0.5 });
    if (e.own && ++steps % 3 === 0) audio.play('cloth', { own: true, vol: 0.35 * (e.loud ?? 0.5) });
  });
  G.on('reload', e => {
    if (dw) return; // the hands report every part themselves
    const n = { out: 'magOut', in: 'magIn', bolt: 'bolt', shell: 'shellIn' }[
      e.stage === 'in' && (e.cls === 'shotgun' || e.family === 'lever' || e.family === 'revolver') ? 'shell' : e.stage
    ];
    if (n) audio.play(n, { own: e.own, pos: e.pos, vol: e.own ? 0.9 : 0.7 });
  });
  G.on('dryfire', () => limited('dry', 90) || audio.play('dry', { own: true }));
  bodies(brass);
  G.on('ads', () => audio.play('ads', { own: true }));
  G.on('vault', e => {
    audio.play('cloth', { own: e.own, pos: e.pos, vol: 1.4 });
    audio.play('step_wood', { own: e.own, pos: e.pos, vol: 0.5, delay: 0.28 });
  });
  initTalk(ctx);
  G.on('spotted', () => {
    if (!limited('sp', 600)) audio.play('ping', { vol: 0.8 });
  });
  G.on('planted', () => audio.play('start', { vol: 0.8 }));
  G.on('roundEnd', e => audio.play(e.winner === 'us' ? 'win' : 'lose'));
  G.on('phase', e => {
    if (e.phase === 'action') audio.play('start');
    if (e.phase === 'prep') audio.play('squelch');
  });
  return audio;
}
