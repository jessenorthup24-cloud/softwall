// The controller itself: finds it, reads it once a frame, names its buttons the way they are printed on it, shakes it.
// Nothing here knows what a button does; that is padui.js (menus, whiteboard, replays) and input.js (the round).
import { G, clamp } from '../core/ctx.js';
import { settings } from './settings.js';
// the browser's standard order, the same for Xbox and PlayStation pads
export const B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, MENU: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const N = 16,
  ON = 0.35, // a trigger counts as pressed from here
  OFF = 0.22, // and as let go from here, so a resting finger does not make it flutter
  WAKE = 0.4; // how far a stick has to go before it takes over from mouse or touch
const LABELS = {
    xbox: { VIEW: 'VIEW', MENU: 'MENU' },
    ps: { A: '×', B: '○', X: '□', Y: '△', LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2', VIEW: 'CREATE', MENU: 'OPTIONS' },
    nintendo: { A: 'B', B: 'A', X: 'Y', Y: 'X', LB: 'L', RB: 'R', LT: 'ZL', RT: 'ZR', VIEW: '−', MENU: '+' },
  },
  ARROWS = { UP: '↑', DOWN: '↓', LEFT: '←', RIGHT: '→' },
  MAKE = { xbox: 'Xbox controller', ps: 'PlayStation controller', nintendo: 'Nintendo controller', other: 'Controller' };
const val = new Float32Array(N),
  now = new Uint8Array(N),
  was = new Uint8Array(N),
  mute = new Uint8Array(N), // held while something else took over: silent until it is let go
  since = new Float64Array(N),
  ax = new Float32Array(4);
let index = -1,
  eaten = false,
  clock = 0,
  kindOf = 'xbox';
export const pad = {
  on: false, // there is one
  blocked: '', // 'page': whoever embeds the game keeps controllers from it. 'browser': this browser has none of it
  play: false, // this frame belongs to the round
  live: false, // he did something with it this frame
  id: '',
  dt: 0,
  L: { x: 0, y: 0, m: 0 }, // sticks after the dead zone, y down, m 0..1
  R: { x: 0, y: 0, m: 0 },
  get kind() {
    return settings.padNames && settings.padNames !== 'auto' ? settings.padNames : kindOf;
  },
  get name() {
    return MAKE[kindOf] && /xbox|ps|nintendo/.test(kindOf) && this.known ? MAKE[kindOf] : MAKE.other;
  },
  known: false,
  /** 0..1, how far a trigger is pulled */
  pull: i => (mute[i] ? 0 : val[i]),
  down: i => !!now[i] && !mute[i],
  hit: i => !eaten && !!now[i] && !was[i] && !mute[i],
  up: i => !eaten && !now[i] && !!was[i] && !mute[i],
  /** seconds since it went down, or came up */
  held: i => clock - since[i],
  /** the rest of this frame is used up */
  eat() {
    eaten = true;
  },
  /** whatever is down now belongs to what was there before */
  hush() {
    for (let i = 0; i < N; i++) if (now[i]) mute[i] = 1;
    eaten = true;
  },
  /** what is printed on it. Accepts the names in B */
  label(n) {
    return ARROWS[n] || LABELS[this.kind]?.[n] || n;
  },
  poll,
  buzz,
};
const clear = () => {
  val.fill(0);
  ax.fill(0);
};
// Pads the browser has no table for. Sony's own order, as old browsers hand it over
function sony(g) {
  const b = g.buttons,
    v = i => (b[i] ? Math.max(b[i].value, b[i].pressed ? 1 : 0) : 0);
  [1, 2, 0, 3, 4, 5, 6, 7, 8, 9, 10, 11].forEach((from, to) => (val[to] = v(from)));
  ax[0] = g.axes[0] || 0;
  ax[1] = g.axes[1] || 0;
  ax[2] = g.axes[2] || 0;
  ax[3] = g.axes[5] || 0;
  hat(g.axes[9]);
}
// a direction pad that reports as one axis: eight steps clockwise from up, anything else is nothing
function hat(h) {
  if (h === undefined || Math.abs(h) > 1.02) return;
  const d = Math.round((h + 1) * 3.5);
  val[B.UP] = d === 0 || d === 1 || d === 7 ? 1 : 0;
  val[B.RIGHT] = d >= 1 && d <= 3 ? 1 : 0;
  val[B.DOWN] = d >= 3 && d <= 5 ? 1 : 0;
  val[B.LEFT] = d >= 5 && d <= 7 ? 1 : 0;
}
function standard(g) {
  for (let i = 0; i < N; i++) {
    const b = g.buttons[i];
    val[i] = b ? (i === B.LT || i === B.RT ? b.value || (b.pressed && !b.value ? 1 : 0) : Math.max(b.value || 0, b.pressed ? 1 : 0)) : 0;
  }
  for (let i = 0; i < 4; i++) ax[i] = g.axes[i] || 0;
  if (g.mapping !== 'standard' && g.axes.length > 9) hat(g.axes[9]);
}
const busy = g => g.buttons.some(b => b.pressed || b.value > 0.5),
  isPad = g => g && g.connected !== false && (g.mapping === 'standard' || (g.buttons.length >= 10 && g.axes.length >= 4));
function find() {
  let L = null;
  if (!navigator.getGamepads) {
    pad.blocked = 'browser';
    return null;
  }
  try {
    L = navigator.getGamepads();
  } catch {
    pad.blocked = 'page'; // the policy of the page around us: every call throws
    return null;
  }
  let cur = null,
    other = null;
  for (const g of L || []) {
    if (!isPad(g)) continue;
    if (g.index === index) cur = g;
    // another one is picked up when a button on it is pressed. Things that only look like a pad (some keyboards) never do that
    else if (!other && (busy(g) || (index < 0 && g.mapping === 'standard'))) other = g;
  }
  if (cur && (!other || busy(cur))) return cur;
  return other || cur;
}
function identify(g) {
  const s = (pad.id = g.id || '');
  pad.known = true;
  if (/045e|xbox|xinput|x-box/i.test(s)) kindOf = 'xbox';
  else if (/054c|sony|playstation|dual ?(shock|sense)|\bps[345]\b|^wireless controller/i.test(s)) kindOf = 'ps';
  else if (/057e|nintendo|joy-?con|pro controller/i.test(s)) kindOf = 'nintendo';
  else {
    kindOf = 'xbox'; // most others copy its letters
    pad.known = false;
  }
}
function stick(o, x, y) {
  const l = Math.hypot(x, y),
    dz = settings.padDead ?? 0.12;
  if (l <= dz) {
    o.x = o.y = o.m = 0;
    return;
  }
  const m = clamp((l - dz) / (0.95 - dz), 0, 1); // few sticks reach their corners
  o.x = (x / l) * m;
  o.y = (y / l) * m;
  o.m = m;
}
/** once a frame, before anything asks. dt: real seconds */
function poll(dt) {
  pad.dt = Math.min(dt, 0.05);
  clock += dt;
  eaten = false;
  pad.play = pad.live = false;
  was.set(now);
  if (pad.blocked) return false;
  const g = find();
  if (!g) {
    clear();
    now.fill(0);
    mute.fill(0);
    stick(pad.L, 0, 0);
    stick(pad.R, 0, 0);
    if (pad.on) {
      pad.on = false;
      index = -1;
      G.emit('pad', { on: false });
    }
    return false;
  }
  if (g.index !== index || !pad.on || g.id !== pad.id) {
    index = g.index;
    identify(g);
    const first = !pad.on;
    pad.on = true;
    if (first) G.emit('pad', { on: true });
  }
  clear();
  g.mapping !== 'standard' && kindOf === 'ps' ? sony(g) : standard(g);
  for (let i = 0; i < N; i++) {
    const d = val[i] > (now[i] ? OFF : ON) ? 1 : 0;
    if (d !== now[i]) since[i] = clock;
    now[i] = d;
    if (d && !was[i]) pad.live = true;
    if (!d && !was[i]) mute[i] = 0; // one frame later, so letting go is silent too
  }
  stick(pad.L, ax[0], ax[1]);
  stick(pad.R, ax[2], ax[3]);
  if (Math.hypot(ax[0], ax[1]) > WAKE || Math.hypot(ax[2], ax[3]) > WAKE) pad.live = true;
  pad.pads = g;
  return true;
}
// ---- shaking. p as in navigator.vibrate: milliseconds, or on, off, on
function buzz(p) {
  const g = pad.pads;
  if (!pad.on || !settings.rumble || !g) return;
  const a = Array.isArray(p) ? p : [p];
  let sum = 0,
    top = 0;
  a.forEach((x, i) => {
    sum += x;
    if (!(i & 1)) top = Math.max(top, x);
  });
  // a phone says it with length alone, a pad has a heavy motor for blows and a light one for ticks
  const k = clamp(top / 70, 0, 1),
    ms = Math.round(clamp(sum * 2.2, 30, 340));
  try {
    if (g.vibrationActuator?.playEffect)
      g.vibrationActuator
        .playEffect('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: top > 14 ? 0.15 + 0.85 * k : 0, weakMagnitude: clamp(0.12 + k * 1.1, 0, 1) })
        ?.catch?.(() => {});
    else g.hapticActuators?.[0]?.pulse?.(clamp(0.15 + k, 0, 1), ms)?.catch?.(() => {});
  } catch {}
}
export const canShake = () => !!(pad.pads?.vibrationActuator?.playEffect || pad.pads?.hapticActuators?.length);
// Asked once at the start: Chrome can say it without throwing
try {
  const p = document.permissionsPolicy || document.featurePolicy;
  if (p?.allowsFeature && p.features?.().includes('gamepad') && !p.allowsFeature('gamepad')) pad.blocked = 'page';
} catch {}
G.pad = pad;
