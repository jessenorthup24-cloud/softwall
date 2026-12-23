import { G, clamp, damp } from '../core/ctx.js';
import * as S from './synth.js';
import { settings } from '../ui/settings.js';
/* Playback: a pool of voices (lowpass -> gain -> pan) into world / own / ui / music / ambience buses, then ducking, a deafness filter and a limiter.
   Sounds are synthesised in idle slices after load, or on the spot the first time one is needed early. */
let ctx = null,
  bus = {},
  master,
  mus,
  amb,
  ambF,
  room,
  deaf,
  comp,
  sendIn,
  sendOut,
  revIn,
  revOut,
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
  ownTail = null,
  occBudget = 6,
  heartT = 0,
  debrisT = 0,
  boomT = -1,
  boomPend = null,
  music = null,
  musicName = '',
  musicGain = 0,
  shotN = 0,
  dogT = 24,
  tickS = -1,
  lx = 0,
  ly = 0,
  lz = 0,
  rx = 1,
  rz = 0,
  steps = 0,
  radioT = 0,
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
  bark: 6,
  cloth: 3,
  hammer: 2,
  hit: 2,
  swing: 2,
};
// name -> [real sound, volume, rate]. Everything the other systems may ask for lands on something sensible.
const ALIAS = {
  grenadeBounce: ['bounce', 0.8],
  tile: ['brick', 0.9],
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
  pin: ['throw', 0.6],
  jump: ['cloth', 1],
  vault: ['cloth', 1.3],
  melee: ['sledge', 0.9],
  punch: ['hurt', 0.8],
  radio: ['squelch', 1],
  dryfire: ['dry', 1],
  drill: ['reinforce', 1],
  defuse: ['click', 1],
  eject: ['open', 0.8, 1.2],
  shell: ['shellDrop', 1],
  meleeWall: ['sledge', 0.85, 1.12],
  swap: ['cloth', 1.2],
  medkit: ['heal', 1],
};
// base loudness per sound
const VOL = {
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
  equip: 0.5,
  tick: 0.3,
  casing: 0.3,
  casingSoft: 0.25,
  magdrop: 0.5,
  rack: 0.7,
  rackfwd: 0.75,
  boltup: 0.7,
  boltdown: 0.75,
  belt: 0.7,
  meleeHit: 0.9,
  shellDrop: 0.2,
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
  whizz: 0.75,
  debris: 0.6,
  bark: 0.42,
  squelch: 0.3,
  cloth: 0.4,
  ads: 0.5,
  beep: 0.7,
  ring: 0.5,
  heart: 0.8,
  hurt: 0.6,
  dog: 0.16,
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
const urgent = (...ks) => {
  for (const k of ks.reverse())
    if (!bank.has(k)) {
      const i = queue.indexOf(k);
      if (i >= 0) queue.splice(i, 1);
      pend.add(k);
      queue.unshift(k);
    }
  if (!running) idle();
};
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
    };
  master = g(settings.volume);
  comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -13;
  comp.knee.value = 9;
  comp.ratio.value = 7;
  comp.attack.value = 0.0025;
  comp.release.value = 0.13;
  const lim = ctx.createDynamicsCompressor();
  lim.threshold.value = -2.5;
  lim.knee.value = 0;
  lim.ratio.value = 20;
  lim.attack.value = 0.001;
  lim.release.value = 0.06;
  deaf = lp(20000);
  deaf.connect(comp);
  comp.connect(lim);
  const clip = ctx.createWaveShaper(),
    cv = new Float32Array(1025);
  for (let i = 0; i < 1025; i++) {
    const x = ((i - 512) / 512) * 1.5,
      a = Math.abs(x);
    cv[i] = Math.sign(x) * (a < 0.8 ? a : 0.8 + 0.18 * Math.tanh((a - 0.8) / 0.18));
  }
  clip.curve = cv;
  const pre = g(1 / 1.5);
  lim.connect(pre);
  pre.connect(clip);
  clip.connect(master);
  master.connect(ctx.destination);
  bus.world = g(1);
  bus.own = g(1);
  bus.boom = g(1);
  bus.ui = g(1);
  mus = g(0);
  amb = g(0);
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
  sendIn = g(0);
  sendOut = g(0);
  const conv = b => {
    const c = ctx.createConvolver();
    c.normalize = true;
    c.buffer = b;
    return c;
  };
  const low = G.q?.tier === 'low';
  revIn = conv(toBuf(S.ir(low ? 0.32 : 0.55, 0.5, ctx.sampleRate)));
  sendIn.connect(revIn);
  revIn.connect(deaf);
  bus.world.connect(sendIn);
  bus.boom.connect(sendIn);
  if (!low) {
    revOut = conv(toBuf(S.ir(1.1, 0.22, ctx.sampleRate)));
    sendOut.connect(revOut);
    revOut.connect(deaf);
    bus.world.connect(sendOut);
  }
  const n = low ? 24 : G.q?.tier === 'high' ? 44 : 32;
  for (let i = 0; i < n; i++) {
    const f = lp(20000),
      v = { f, g: g(0), p: ctx.createStereoPanner ? ctx.createStereoPanner() : null, src: null, end: 0, pr: 0, h: null };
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
const occ = (x, y, z) => {
  if (!G.world.openness || occBudget <= 0) return 1;
  occBudget--;
  P1.set(x, y, z);
  return clamp(G.world.openness(G.camera.position, P1) ?? 1, 0, 1);
};
let P1 = null;
function start(b, o) {
  // o: {pos, vol, rate, own, bus, pr, ref, loop, delay}
  if (!ready || !b || ctx.state !== 'running') return null;
  const v = voice(o.pr ?? 1);
  if (!v) return null;
  const t = ctx.currentTime + (o.delay || 0),
    s = ctx.createBufferSource();
  s.buffer = b;
  s.loop = !!o.loop;
  s.playbackRate.value = o.rate || 1;
  let vol = o.vol ?? 1,
    cut = o.cut || 20000,
    pan = 0,
    hr = false;
  if (o.pos) {
    const dx = o.pos.x - lx,
      dy = o.pos.y - ly,
      dz = o.pos.z - lz,
      d = Math.hypot(dx, dy, dz) || 0.01,
      ref = o.ref || 3.2;
    vol *= ref / (ref + Math.max(0, d - 1) * 0.75);
    cut = Math.min(cut, 21000 / (1 + d * 0.045));
    if (d > 1.2) {
      const q = occ(o.pos.x, o.pos.y, o.pos.z);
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
  const to = o.bus || bus.world;
  v.g.disconnect();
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
  s.start(t);
  v.src = s;
  v.pr = o.pr ?? 1;
  v.loop = !!o.loop;
  v.end = o.loop ? Infinity : t + b.duration / (o.rate || 1);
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
const rnd = (a, b) => a + Math.random() * (b - a);
function pick(n) {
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
  const t = performance.now(),
    p = rate.get(n) || -1e9;
  if (t - p < ms) return true;
  rate.set(n, t);
  return false;
}
function duck(node, to, back, at = 0.004) {
  const g = node.gain,
    t = ctx.currentTime;
  g.cancelScheduledValues(t);
  g.setTargetAtTime(to, t, at);
  g.setTargetAtTime(node._v ?? 1, t + 0.05, back);
}

export const audio = {
  get ctx() {
    return ctx;
  },
  bank,
  names: S.NAMES,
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
    let vol = 1,
      rt = 1;
    const al = ALIAS[name];
    let n = al ? al[0] : name;
    if (al) {
      vol = al[1];
      rt = al[2] || 1;
    }
    if (!S.isSound(n)) {
      if (!last.has('?' + n)) {
        last.set('?' + n, 1);
        console.warn('[audio] unknown sound ' + name);
      }
      return null;
    }
    const boom = n === 'explosion' || n === 'bigExplosion' || n === 'breach';
    if (boom) {
      boomT = performance.now();
      blast(o.pos, n === 'bigExplosion' ? 1.6 : 1);
    }
    if (n === 'flashbang') duckAll(0.35, 0.5);
    const ui = !o.pos && !o.own && /^(click|back|equip|tick|squelch|bark|win|lose|start|countdown|ping|static|hit|hitarm|head|kill)$/.test(n);
    return start(pick(n), {
      pos: o.own && !boom ? null : o.pos,
      vol: vol * (VOL[n] ?? 0.6) * (o.vol ?? 1),
      rate: rt * (o.rate || 1) * (ui ? 1 : rnd(0.96, 1.04)),
      up: o.up,
      bus: ui ? bus.ui : boom || n === 'flashbang' ? bus.boom : o.own ? bus.own : bus.world,
      pr: boom ? 9 : ui ? 5 : o.own ? 4 : 2,
      ref: REF[n],
      delay: o.delay,
    });
  },
  gunshot({ stats = {}, pos, own, op } = {}) {
    if (!ready || ctx.state !== 'running') return;
    const cls = S.gunClass(stats, stats.cls || G.arsenal.families?.[op?.spec?.family]?.cls),
      g = S.GUNS[cls],
      d = own || !pos ? 0 : Math.hypot(pos.x - lx, pos.y - ly, pos.z - lz),
      sm = stats.suppressed;
    if (own) {
      if (limited('own', 14)) return;
      shotN = (shotN + 1 + ((Math.random() * 2) | 0)) % 3;
      start(get(`g|${cls}|${shotN}`), { vol: g.vol * 0.95, rate: rnd(0.975, 1.025), bus: bus.own, pr: 9 }); // one rolling tail per gun: the newest shot takes over so full-auto stays tight
      const T = get(`t|${g.tail}|${insideNow ? 0 : 1}`);
      if (ownTail && ownTail.v.id === ownTail.id) ownTail.v.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.035);
      const v = start(T, { vol: (sm ? 0.3 : 0.62) * (insideNow ? 0.9 : 0.7), rate: rnd(0.95, 1.05), bus: bus.own, pr: 6 });
      ownTail = v ? { v, id: v.id } : null;
      if (!sm) {
        duck(bus.world, 0.5, 0.14);
        duck(amb, (amb._v || 0) * 0.3, 0.5);
        if (musicName) duck(mus, (mus._v || 0) * 0.55, 0.4);
      }
      return;
    }
    if (limited('g' + (op?.id ?? cls), 28)) return;
    start(get(`f|${cls}|${(Math.random() * 2) | 0}`), { pos, vol: g.vol * (sm ? 0.7 : 1.05), rate: rnd(0.95, 1.04), pr: 5, ref: sm ? 3 : 10 });
    if (!sm && (G.q?.tier !== 'low' || d > 8))
      start(get(`t|${g.tail}|${insideNow ? 0 : 1}`), { pos, vol: 0.34 + Math.min(0.3, d * 0.012), rate: rnd(0.92, 1.02), pr: 1, ref: 14 });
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
    occBudget = 6;
    P1 ||= c.position.clone();
    for (const h of loops) h.tick();
    if (ctx.state !== 'running') return;
    const t = ctx.currentTime,
      P = G.player,
      ph = G.match.phase;
    if (boomPend && performance.now() - boomPend.t > 60) {
      const b = boomPend;
      boomPend = null;
      if (Math.abs(b.t - boomT) > 400) audio.play(b.power > 2 ? 'bigExplosion' : 'explosion', { pos: b.pos });
    }
    insideT -= dt;
    if (insideT <= 0) {
      insideT = 0.3;
      insideNow = !!G.world.roomAt?.(c.position) && ph !== 'menu';
      const q = insideNow ? 1 : 0;
      if (q !== inside) {
        inside = q;
        sendIn.gain.setTargetAtTime(q ? 0.32 : 0.03, t, 0.2);
        sendOut.gain.setTargetAtTime(q ? 0.04 : 0.2, t, 0.2);
        amb._v = q ? 0.34 : 0.62;
        amb.gain.setTargetAtTime(amb._v, t, 0.4);
        ambF.frequency.setTargetAtTime(q ? 620 : 16000, t, 0.3);
        room.gain.setTargetAtTime(q ? 0.16 : 0, t, 0.4);
      }
    }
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
    setMusic(ph === 'menu' ? 'mTitle' : ph === 'prep' ? 'mPrep' : ph === 'action' && (m.time < 30 || pl) ? 'mTense' : '');
  },
};
const loops = new Set();
function setMusic(n) {
  if (n === musicName) return;
  if (n && !bank.has(`s|${n}|0`)) {
    want(`s|${n}|0`);
    idle();
    return;
  }
  const t = ctx.currentTime;
  musicName = n;
  if (music) {
    const [s, g] = music;
    g.gain.setTargetAtTime(0, t, 0.35);
    try {
      s.stop(t + 2.4);
    } catch {}
    music = null;
  }
  if (!n) return;
  const s = ctx.createBufferSource(),
    g = ctx.createGain();
  s.buffer = bank.get(`s|${n}|0`);
  s.loop = true;
  g.gain.value = 0;
  g.gain.setTargetAtTime(1, t, n === 'mTense' ? 0.2 : 0.8);
  s.connect(g);
  g.connect(mus);
  s.start();
  music = [s, g];
  mus._v = settings.music * 0.5;
  mus.gain.setTargetAtTime(mus._v, t, 0.1);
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
      t = ctx.currentTime;
    if (!(G.player.flashed > 0)) {
      f.cancelScheduledValues(t);
      f.setTargetAtTime(700, t + 0.12, 0.03);
      f.setTargetAtTime(20000, t + 0.35 + a * 0.9, 0.35);
    }
  }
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
    's|windOut|0',
    ...gunKeys('rifle'),
    ...gunKeys('pistol'),
    's|hit|0',
    's|hit|1',
    's|head|0',
    's|kill|0',
    's|equip|0',
    's|roomTone|0',
    's|mPrep|0',
    's|start|0',
  );
  for (const c of ['smg', 'shotgun', 'rifle762', 'sniper', 'supp', 'dmr', 'lmg', 'revolver', 'suppbig', 'fifty']) want(...gunKeys(c));
  for (const n of ['explosion', 'breach', 'flashbang', 'reinforce']) want(`s|${n}|0`);
  for (const n of S.NAMES) for (let i = 0; i < (VAR[n] || 1); i++) want(`s|${n}|${i}`);
  idle();
  const amb0 = () => {
    const w = bank.get('s|windOut|0'),
      r = bank.get('s|roomTone|0');
    if (!w || !r) return void setTimeout(amb0, 400);
    for (const [b, d] of [
      [w, ambF],
      [r, room],
    ]) {
      const s = ctx.createBufferSource();
      s.buffer = b;
      s.loop = true;
      s.connect(d);
      s.start();
    }
    amb._v = 0.62;
    amb.gain.setTargetAtTime(0.62, ctx.currentTime, 1);
    inside = -1;
  };
  amb0();
  document.addEventListener('visibilitychange', () => {
    if (!ready) return;
    if (document.hidden) ctx.suspend?.().catch(() => {});
    else if (unlocked) ctx.resume?.().catch(() => {});
  });
  addEventListener('pageshow', () => unlocked && ctx.resume?.().catch(() => {}));
  for (const t of ['touchend', 'pointerup', 'click', 'keydown']) addEventListener(t, () => audio.unlock(), { capture: true, passive: true });
  G.on('settings', () => audio.setVolumes());
  G.on('equip', e => {
    const c = e?.spec && S.gunClass(G.arsenal.stats?.(e.spec) || {}, G.arsenal.families?.[e.spec.family]?.cls);
    if (c) urgent(...gunKeys(c));
    audio.play('equip', { own: true, vol: 0.8 });
  });
  // ---- game events
  G.on('shot', e => {
    audio.gunshot(e);
    if (!e.own) return;
    if (!G.gun.stub) return;
    const st = e.stats || {},
      fam = G.arsenal.families?.[G.gun.spec?.family]?.action,
      cls = S.gunClass(st, st.cls);
    if (st.casing !== false && cls !== 'revolver' && fam !== 'break') {
      const soft = /fabric|grass|dirt/.test(G.player.surface || '');
      start(pick(cls === 'shotgun' ? 'shellDrop' : soft ? 'casingSoft' : 'casing'), {
        vol: VOL.casing * (cls === 'shotgun' ? 1.3 : 1),
        rate: cls === 'fifty' ? 0.6 : rnd(0.94, 1.08),
        bus: bus.own,
        pr: 0,
        delay: rnd(0.42, 0.56) + (fam === 'pump' || fam === 'boltgun' || fam === 'lever' ? 0.3 : 0),
      });
    }
    if (fam === 'pump' || fam === 'lever')
      start(pick('pump'), { vol: 0.5, rate: fam === 'lever' ? 1.18 : 1, bus: bus.own, pr: 5, delay: fam === 'lever' ? 0.13 : 0.2 });
    else if (fam === 'boltgun') start(pick('bolt'), { vol: 0.55, rate: 0.9, bus: bus.own, pr: 5, delay: 0.34 });
  });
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
        plate = e.zone === 'torso' && e.op?.armor < 0.9;
      audio.play('flesh', { pos: e.point, vol: plate ? v * 0.6 : v });
      if (plate) audio.play('metal', { pos: e.point, vol: v * 0.4, rate: 1.35 }); // plate rings over the thud
      else if (e.zone === 'head' || e.killed) audio.play('flesh', { pos: e.point, vol: v * 0.7, rate: 0.72, delay: 0.05 });
    }
  });
  G.on('opKilled', e => {
    if (settings.hitSound !== false && (e.own || e.shooter?.isPlayer) && e.op && e.op.team !== G.match.side) {
      audio.play('kill');
      if (e.zone === 'head') audio.play('head', { vol: 1.1 });
    }
    if (e.op?.pos) audio.play('bodyfall', { pos: e.op.pos, own: e.op.isPlayer, delay: 0.28 });
  });
  G.on('playerHurt', e => {
    audio.play('hurt', { own: true, vol: clamp(0.55 + (e.amount || 10) / 70, 0.6, 1.3) });
  });
  G.on('nearMiss', e => {
    if (!limited('wz', 55)) audio.play('whizz', { pos: e.pos, vol: clamp(1.3 - e.dist * 0.7, 0.3, 1) });
  });
  G.on('impact', e => {
    const s = e.surface || 'drywall';
    if (limited('im' + s, 26) || limited('imp', 9)) return;
    const n = s === 'glass' ? 'glassTick' : S.isSound(s) && !/^step/.test(s) ? s : ALIAS[s] ? s : 'drywall';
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
          : S.isSound(e.surface || '')
            ? e.surface
            : ALIAS[e.surface]
              ? e.surface
              : 'wood',
      { pos: e.point, vol: 0.9, rate: 0.85 },
    );
  });
  G.on('glassBroken', e => audio.play('glass', { pos: e.point || e.pos }));
  G.on('worldChanged', e => {
    if (!e.big || !e.min || limited('deb', 160)) return;
    P1 ||= G.camera.position.clone();
    const p = P1.clone().set((e.min[0] + e.max[0]) / 2, (e.min[1] + e.max[1]) / 2, (e.min[2] + e.max[2]) / 2);
    audio.play('debris', { pos: p, delay: 0.1 });
  });
  G.on('explosion', e => {
    if (e.pos) boomPend = { t: performance.now(), pos: e.pos.clone ? e.pos.clone() : e.pos, power: e.power || 1 };
  });
  G.on('flashed', e => {
    start(get('s|ring|0'), { vol: 0.3 + 0.5 * (e?.amount ?? 1), bus: bus.own, pr: 7 });
  });
  G.on('footstep', e => {
    if (!e.own && limited('ft' + (e.op?.id ?? 0), 90)) return;
    const up = !e.own && e.pos && e.pos.y - G.player.pos.y > 1.7,
      n = e.land && e.own ? 'land' : up ? 'step_above' : stepOf(e.surface || 'wood'),
      foe = e.op && e.op.team !== G.match.side;
    audio.play(n, { pos: e.pos, own: e.own, up, vol: (e.loud ?? 0.5) * (e.own ? 0.45 : foe ? 2 : 0.7) });
    if (up && Math.random() < 0.22) audio.play('creak', { pos: e.pos, up, vol: e.loud ?? 0.5 });
    if (e.own && ++steps % 3 === 0) audio.play('cloth', { own: true, vol: 0.35 * (e.loud ?? 0.5) });
  });
  G.on('reload', e => {
    const n = { out: 'magOut', in: 'magIn', bolt: 'bolt', shell: 'shellIn' }[
      e.stage === 'in' && (e.cls === 'shotgun' || e.family === 'lever' || e.family === 'revolver') ? 'shell' : e.stage
    ];
    if (n) audio.play(n, { own: e.own, pos: e.pos, vol: e.own ? 0.9 : 0.7 });
  });
  G.on('dryfire', () => audio.play('dry', { own: true }));
  G.on('ads', () => audio.play('ads', { own: true }));
  G.on('vault', e => {
    audio.play('cloth', { own: e.own, pos: e.pos, vol: 1.4 });
    audio.play('step_wood', { own: e.own, pos: e.pos, vol: 0.5, delay: 0.28 });
  });
  G.on('bark', e => {
    if (e.op && e.op.team !== G.match.side && !limited('eb', 700)) audio.play('bark', { pos: e.op.eye || e.op.pos, vol: 0.9, rate: 0.9 });
  });
  G.on('radio', () => {
    const t = performance.now();
    if (t - radioT < 900) return;
    radioT = t;
    audio.play('bark', { vol: 0.9 });
  });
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
