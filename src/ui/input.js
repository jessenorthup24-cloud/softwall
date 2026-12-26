import { G, clamp } from '../core/ctx.js';
import { settings, saveSettings, M, px, py, el, buzz } from './settings.js';
import { mouse } from './mouse.js';
import { icon, setIcon } from './icons.js';
import '../fx/screen.js';
import { gyro, startGyro, stopGyro, takeGyro, gateGyro, resumeGyro } from './gyro.js';
import { pad, B } from './pad.js';
/* Two-thumb touch, mouse + keyboard and controller (pad.js reads it), all feeding G.input. One layer receives every touch and routes it by pointer id:
   nearest button wins, then the left 42% is the floating stick, the rest is look. Right-hand buttons can be dragged to look while held. */
// layout units: 1 = 1 css px on an 844x390 phone. a: anchor side, x: distance from that side, y: distance from the bottom, r: radius
export const BUTTONS = {
  fire: { a: 'r', x: 116, y: 112, r: 42, ic: 'aimfire', name: 'Aim and fire', big: 1, gun: 1 },
  jump: { a: 'r', x: 36, y: 94, r: 25, ic: 'jump', name: 'Jump / vault' },
  crouch: { a: 'r', x: 58, y: 36, r: 24, ic: 'crouch', name: 'Crouch' },
  reload: { a: 'r', x: 121, y: 32, r: 23, ic: 'reload', name: 'Reload', gun: 1 },
  melee: { a: 'r', x: 180, y: 42, r: 23, ic: 'melee', name: 'Melee', gun: 1 },
  gadget: { a: 'r', x: 197, y: 102, r: 27, ic: 'breach', name: 'Gadget', gun: 1 },
  gadgetNext: { a: 'r', x: 243, y: 69, r: 16, ic: 'flash', name: 'Other gadget', small: 1, gun: 1 },
  alt: { a: 'r', x: 249, y: 111, r: 18, ic: 'launcher', name: 'Launcher', small: 1, gun: 1 },
  swap: { a: 'r', x: 184, y: 162, r: 22, ic: 'swap', name: 'Swap weapon', gun: 1 },
  light: { a: 'r', x: 45, y: 146, r: 17, ic: 'light', name: 'Light and laser', small: 1, gun: 1 },
  leanL: { a: 'l', x: 116, y: 180, r: 20, ic: 'leanl', name: 'Lean left' }, // side by side over the stick
  leanR: { a: 'l', x: 164, y: 180, r: 20, ic: 'leanl', flip: 1, name: 'Lean right' },
  action: { a: 'r', x: 252, y: 162, r: 29, ic: 'hand', name: 'Action', ctx: 1 },
  orders: { a: 'l', x: 58, y: 188, r: 31, ic: 'orders', name: 'Squad orders' },
  go: { a: 'l', x: 224, y: 182, r: 32, ic: 'go', name: 'Squad go', ctx: 1 },
  drone: { a: 'l', x: 46, y: 248, r: 22, ic: 'drone', name: 'Tablet, drone' },
  // the sandbox: what to make, slow time, one step back, and the hand that reaches across the room
  sbMenu: { a: 'l', x: 46, y: 248, r: 25, ic: 'dice', name: 'Spawn menu', sb: 1 },
  sbSlow: { a: 'l', x: 104, y: 248, r: 22, ic: 'clock', name: 'Slow time', sb: 1 },
  sbUndo: { a: 'l', x: 154, y: 248, r: 17, ic: 'undo', name: 'Undo', small: 1, sb: 1 },
  sbGrab: { a: 'r', x: 197, y: 102, r: 29, ic: 'hand', name: 'Grab', sb: 2 },
  fireL: { a: 'l', x: 130, y: 232, r: 28, ic: 'aimfire', name: 'Left aim and fire', opt: 1, gun: 1 },
};
// thumb layouts. claw: index fingers rest on the top corners. left: everything mirrored.
export const PRESETS = {
  thumbs: {},
  left: {},
  claw: {
    fireL: { a: 'l', x: 58, y: 248 },
    drone: { a: 'l', x: 132, y: 236 },
    jump: { a: 'r', x: 38, y: 110 },
    fire: { a: 'r', x: 114, y: 118 },
    light: { a: 'r', x: 46, y: 164 },
  },
};
const lefty = () => settings.layoutPreset === 'left',
  leftFire = () => settings.leftFire || settings.layoutPreset === 'claw';
export const isSafe = () => !!G.player.safe && G.player.view !== 'drone';
const STICK = { x: 128, y: 104, R: 50 },
  PRESS_TTL = 0.28;
const KEYS = { KeyR: 'reload', Space: 'jump', KeyV: 'melee', KeyG: 'gadget', KeyZ: 'gadgetNext', KeyT: 'drone', KeyM: 'map' },
  ORDER_KEYS = { Digit3: 'follow', Digit4: 'hold', Digit5: 'stack', Digit6: 'breach', Digit7: 'clear', Digit8: 'move', Digit9: 'regroup' };
const presses = {},
  ptr = new Map(),
  keys = new Set(),
  btnEl = {},
  geom = {};
let layer,
  stick,
  nub,
  clock = 0,
  fireSrc = 0,
  fireLatch = 0,
  actSrc = 0,
  actLatch = 0,
  adsMouse = false,
  autorun = false,
  stickPtr = null,
  editing = null,
  hid = {};
// The touch fire button aims first: the sights come up, the shot goes as they settle. Held it keeps firing, let go it lowers them again.
const UP = 0.9, // how far up the sights are when the first shot goes
  LATE = 0.4, // s: heavy guns do not make him wait longer than this
  STUCK = 0.6, // s: a tap is forgotten when a reload or a swap keeps the sights down for longer
  LINGER = 0.25, // s: the sights stay up this long after he lets go, so tap after tap does not bounce them
  shoot = { n: 0, on: false, up: false, owe: false, t: 0, stuck: 0, rest: 0 }; // n: fingers on it, owe: a shot not fired yet
function shootDown() {
  const S = shoot;
  S.n++;
  S.on = S.owe = true;
  S.up = false;
  S.t = S.stuck = 0;
}
function shootStop() {
  if (shoot.on) input.toggles.ads = false;
  shoot.on = shoot.up = shoot.owe = false;
}
// true while the trigger is down
function shootTick(dt) {
  const S = shoot;
  if (!S.on) return false;
  if (isSafe() || inDrone() || !G.player.alive) {
    shootStop();
    return false;
  }
  input.toggles.ads = true;
  if (G.gun.free === false) {
    // reloading, swapping, climbing: the sights are down, so he does not fire either
    S.up = false;
    S.t = 0;
    S.stuck += dt;
    if (!S.n && (!S.owe || S.stuck > STUCK)) shootStop();
    return false;
  }
  S.t += dt;
  S.stuck = 0;
  if (!S.up && (S.owe || S.n) && ((G.gun.ads || 0) >= UP || S.t >= LATE)) {
    S.up = true;
    S.owe = false;
    input.press('fire');
  }
  if (S.n) S.rest = LINGER;
  else if (S.up && (S.rest -= dt) <= 0) shootStop();
  return S.up && S.n > 0;
}
let gHeld = false,
  wheel = null,
  lastTap = { t: 0, x: 0, y: 0 };
const isPlay = () => !editing && !G.paused && !G.menu?.blocking && !G.sandbox?.open && !(input.device === 'mouse' && G.menu?.screen === 'roundend') && !G.brief?.loadoutOpen && G.match.phase !== 'menu',
  inDrone = () => G.player.view === 'drone';

export const input = {
  move: { x: 0, y: 0 },
  look: { x: 0, y: 0 },
  gyro: { x: 0, y: 0 }, // this frame's turn from the motion sensor, kept apart so aim assist never slows it
  held: { fire: false, sprint: false, action: false },
  toggles: { ads: false, crouch: false },
  get raise() {
    return shoot.on; // the touch fire button is bringing the sights up
  },
  leanDir: 0,
  touch: false,
  device: '',
  settings,
  locked: false,
  zones: [],
  key: c => keys.has(c),
  spot: id => geom[id], // where a button sits, layout px
  feed: e => down(e), // a finger that landed on the open orders wheel
  pressed(n) {
    const t = presses[n];
    if (t === undefined) return false;
    delete presses[n];
    return clock - t < PRESS_TTL;
  },
  press(n) {
    presses[n] = clock;
  },
  update(dt) {
    clock += dt;
    takeGyro(this.gyro);
    padPlay();
    const H = this.held;
    const now = performance.now(); // the hand keeps its own time, also while the game runs slower
    if (!isPlay()) {
      mouse.clear();
      if (ptr.size || fireSrc || keys.size || shoot.on) releaseAll();
      this.move.x = this.move.y = 0;
      H.fire = H.sprint = H.action = false;
      if (!editing) syncButtons();
      return;
    }
    mouse.take(Math.min(0.05, (now - looked) / 1000), this.look);
    looked = now;
    let x = 0,
      y = 0,
      sprint = false;
    if (keys.size) {
      x = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      y = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      const l = Math.hypot(x, y);
      if (l > 1) {
        x /= l;
        y /= l;
      }
      sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
    }
    if (stickPtr) {
      x = stickPtr.mx;
      y = stickPtr.my;
      sprint = stickPtr.sprint || (settings.autoSprint && y > 0.9);
    } else if (autorun) {
      x = 0;
      y = 1;
      sprint = true;
      if (fireSrc || shoot.on || this.toggles.ads || this.toggles.crouch) {
        autorun = false;
        stick.className = 'stick';
      }
    }
    if (padS.on) {
      if (pad.L.m) {
        x = pad.L.x;
        y = -pad.L.y;
      }
      sprint ||= padS.sprint;
    }
    this.move.x = x;
    this.move.y = y;
    H.sprint = sprint && !shoot.on;
    const tf = shootTick(dt);
    H.fire = tf || fireSrc > 0 || fireLatch > 0 || padS.fire;
    if (fireLatch > 0) fireLatch--;
    if (isSafe()) {
      if (H.fire && !this._sf) G.hud.safePulse?.();
      this._sf = H.fire;
      H.fire = false;
      this.toggles.ads = false;
    }
    if (wheel) wheelTick();
    H.gadget = gHeld || !!(wheel && !wheel.on); // a throw is aimed while the button is down and goes when it is let go
    H.action = actSrc > 0 || actLatch > 0 || padS.action;
    if (actLatch > 0) actLatch--; // latches: a tap shorter than one frame still fires once
    if (G.player.sprint) this.leanDir = 0;
    if (!this.locked && noLock && this.device === 'mouse') edgeTurn(dt);
    syncButtons();
  },
  editLayout,
  editSize,
  resetLayout() {
    settings.buttonLayout = {};
    saveSettings();
    place();
  },
  place,
  requestLock,
  releaseAll,
};
function releaseAll() {
  for (const p of ptr.values()) end(p, true);
  ptr.clear();
  keys.clear();
  G.keys?.sheet(false);
  gHeld = false;
  fireSrc = actSrc = fireLatch = actLatch = shoot.n = 0;
  shootStop();
  stickPtr = null;
  autorun = false;
  G.wheel?.close(true);
  if (adsMouse) {
    adsMouse = false;
    input.toggles.ads = false;
  }
  input.held.fire = input.held.action = false;
  padDrop();
  if (wheel) {
    wheel = null;
    G.hud.gadgetWheel?.(null);
  }
  if (stick) stick.className = 'stick';
  for (const k in btnEl) btnEl[k].classList.remove('dn');
}

export function setDevice(d) {
  if (input.device === d) return;
  if (input.device === 'pad') padDrop();
  input.device = d;
  input.touch = d === 'touch';
  const c = document.documentElement.classList;
  c.toggle('touch', input.touch);
  c.toggle('desk', !input.touch);
  c.toggle('pad', d === 'pad');
  G.emit('device', d);
}

// ------------------------------------------------------------------ touch
export function buildInput(root) {
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = new URL('./feel.css', import.meta.url).href;
  document.head.append(css);
  layer = el('div', '', root);
  layer.id = 'touch';
  stick = el('div', 'stick', layer);
  el('div', 'ring', stick);
  const lk = el('div', 'slock', stick);
  lk.append(icon('chev', 16), icon('lock', 12));
  nub = el('div', 'nub', stick);
  for (const id in BUTTONS) {
    const b = BUTTONS[id],
      e = (btnEl[id] = el('div', 'tb ' + id + (b.big ? ' big' : ''), layer));
    e._i = e.appendChild(icon(b.ic, b.big ? 36 : b.small ? 13 : b.r * 1.05, undefined, { flip: !!b.flip }));
    if (id === 'gadget') {
      e._n = el('b', 'cnt', e, '');
      e._l = el('span', 'glbl', e);
    }
    if (id === 'alt') e._n = el('b', 'cnt', e, '');
    if (id === 'jump' || id === 'drone' || id === 'orders' || id === 'go') e._l = el('span', 'blbl', e);
    if (id === 'action') {
      e.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="29.5"/></svg>');
      e._c = e.querySelector('circle');
      e._l = el('span', 'lbl', e);
    }
  }
  const o = { passive: false };
  layer.addEventListener('touchstart', e => e.preventDefault(), o);
  layer.addEventListener('pointerdown', down);
  addEventListener('pointermove', move, o);
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
  // a lost pointerup must never leave a button stuck
  addEventListener('touchend', e => {
    if (e.touches.length === 0)
      for (const [id, p] of [...ptr])
        if (p.type === 'touch') {
          ptr.delete(id);
          end(p, true);
        }
  });
  addEventListener('touchcancel', e => {
    if (e.touches.length === 0) releaseAll();
  });
  for (const t of ['gesturestart', 'gesturechange', 'dblclick', 'contextmenu', 'selectstart', 'dragstart'])
    addEventListener(t, e => e.preventDefault(), o);
  document.addEventListener(
    'touchmove',
    e => {
      if (e.touches.length > 1 || !e.target.closest?.('.scroll,input')) e.preventDefault();
    },
    o,
  );
  addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      releaseAll();
      if (isPlay()) G.menu?.pause?.();
    }
  });
  addEventListener('pointerdown', e => setDevice(e.pointerType === 'mouse' ? 'mouse' : 'touch'), true);
  addEventListener(
    'pointermove',
    e => {
      if (e.pointerType === 'mouse' && Math.abs(e.movementX) + Math.abs(e.movementY) > 3) setDevice('mouse');
    },
    true,
  );
  desktop();
  setDevice(ownDevice());
  if (settings.gyro) resumeGyro();
}
/** what he plays with when the controller is gone */
export const ownDevice = () =>
  matchMedia('(pointer:coarse)').matches || (navigator.maxTouchPoints > 0 && !matchMedia('(any-pointer:fine)').matches) ? 'touch' : 'mouse';
function geo(id) {
  const b = BUTTONS[id],
    c = settings.buttonLayout?.[id] || PRESETS[settings.layoutPreset]?.[id] || {},
    a0 = c.a || b.a,
    a = lefty() && !settings.buttonLayout?.[id] ? (a0 === 'r' ? 'l' : 'r') : a0,
    x = c.x ?? b.x,
    y = c.y ?? b.y,
    k = c.k || 1;
  return { x: a === 'r' ? M.w - M.sr - x * M.s : M.sl + x * M.s, y: M.h - M.sb * 0.6 - y * M.s, r: b.r * k * M.s, k };
}
export function place() {
  if (!layer) return;
  for (const id in BUTTONS) {
    const g = (geom[id] = geo(id)),
      e = btnEl[id],
      d = e.style.display;
    e.style.cssText = `left:${g.x}px;top:${g.y}px;width:${g.r * 2}px;height:${g.r * 2}px;margin:${-g.r}px 0 0 ${-g.r}px;display:${d}`;
    e._i.style.transform = g.k !== 1 ? `scale(${g.k})` : '';
  }
  layer.style.setProperty('--op', settings.opacity);
  layer.classList.toggle('lefty', lefty());
  layer.classList.toggle('lf', leftFire() && settings.layoutPreset !== 'claw');
  homeStick();
  zones();
}
const homeX = () => (lefty() ? M.w - M.sr - STICK.x * M.s : M.sl + STICK.x * M.s);
// screen areas the thumbs own. World markers stay out of them.
function zones() {
  const Z = input.zones;
  Z.length = 0;
  if (!input.touch) return;
  let x0 = 1e9,
    y0 = 1e9,
    x1 = 0;
  for (const id in BUTTONS) {
    const b = BUTTONS[id],
      g = geom[id];
    if (b.a !== 'r' || b.ctx) continue;
    x0 = Math.min(x0, g.x - g.r);
    x1 = Math.max(x1, g.x + g.r);
    y0 = Math.min(y0, g.y - g.r);
  }
  Z.push({ x0: x0 - 6, x1: x1 + 40, y0: y0 - 6, y1: M.h + 99 });
  const R = STICK.R * M.s;
  Z.push({ x0: homeX() - R - 60, x1: homeX() + R + 6, y0: M.h - M.sb * 0.6 - STICK.y * M.s - R - 6, y1: M.h + 99 });
  for (const id of ['leanL', 'leanR']) {
    const g = geom[id];
    Z.push({ x0: g.x - g.r - 6, x1: g.x + g.r + 6, y0: g.y - g.r - 6, y1: g.y + g.r + 6 });
  }
}
function homeStick() {
  const R = STICK.R * M.s;
  stick.style.cssText = `width:${R * 2}px;height:${R * 2}px;margin:${-R}px 0 0 ${-R}px;transform:translate(${homeX()}px,${M.h - M.sb * 0.6 - STICK.y * M.s}px)`;
  nub.style.transform = '';
}
function visible(id) {
  const b = BUTTONS[id];
  if (b.sb) return !!G.sandbox?.on && G.player.alive && (b.sb < 2 || G.gun.slot === 'tool') && (id !== 'sbUndo' || G.gun.slot === 'tool');
  if (editing) return !b.opt || leftFire();
  if (G.match.phase === 'end') return false;
  if (id === 'orders') return !!G.wheel?.can?.();
  if (id === 'go') return !!G.wheel?.waiters?.length && !G.wheel.open;
  if (b.ctx) return !!G.prompt && (G.player.alive || inDrone());
  if (id === 'drone' && G.sandbox?.on) return false;
  if (G.sandbox?.on && G.gun.slot === 'tool' && ['reload', 'gadget', 'gadgetNext', 'alt', 'light'].includes(id)) return id === 'reload';
  if (id === 'drone') return !!G.tablet?.up || !!G.tablet?.can || inDrone() || (G.match.phase === 'action' && G.match.side === 'attack' && G.player.alive && !G.player.downed && (G.gadgets.drone?.out || G.gadgets.drone?.left > 0));
  if (inDrone()) return id === 'jump';
  if (!G.player.alive) return false;
  if (G.player.downed && !['fire', 'fireL', 'reload'].includes(id)) return false;
  if (b.opt) return leftFire();
  if (id === 'alt') return G.gun.altAmmo != null;
  if (id === 'light') return !!(G.gun.stats?.light || G.gun.stats?.laser);
  if (id === 'gadgetNext') return (G.gadgets.slots?.length || 0) > 1;
  if (id === 'gadget') return (G.gadgets.slots?.length || 0) > 0;
  return true;
}
export const activeSlot = () => {
  const g = G.gadgets,
    a = g.active;
  return g.slots?.[typeof a === 'number' ? a : 0] || null;
};
export const gadgetIcon = id => ({ hard: 'reinforce', mine: 'trap', impact: 'frag', stun: 'flash' })[id] || id;
function syncOrders() {
  const w = G.wheel,
    o = btnEl.orders,
    k = (w.hint() || '') + '|' + w.wait;
  if (o._k !== k) {
    o._k = k;
    o._l.innerHTML = '';
    if (w.hint()) {
      el('small', '', o._l, 'Double tap');
      el('span', '', o._l).textContent = w.hint();
    }
    o.classList.toggle('armed', w.wait);
  }
  if (hid.go) {
    const t = w.setText(w.waiters);
    if (btnEl.go._k !== t) btnEl.go._k = btnEl.go._l.textContent = t;
  }
}
function syncButtons() {
  if (!input.touch) return;
  const T = input.toggles;
  for (const id in BUTTONS) {
    const v = visible(id);
    if (hid[id] !== v) {
      hid[id] = v;
      btnEl[id].style.display = v ? '' : 'none';
    }
  }
  if (hid.orders || hid.go) syncOrders();
  cls('crouch', T.crouch);
  cls('leanL', input.leanDir < 0);
  cls('leanR', input.leanDir > 0);
  const dv = inDrone(),
    sf = isSafe();
  if (layer._dv !== dv) {
    layer._dv = dv;
    layer.classList.toggle('dv', dv);
    btnEl.jump._l.textContent = dv ? 'Jump' : '';
    btnEl.drone._l.textContent = dv ? 'Leave drone' : 'Drone';
  }
  const tb = G.match.phase === 'prep'; // the tablet while the house is shut, the drone after that
  if (btnEl.drone._tb !== tb) {
    btnEl.drone._tb = tb;
    setIcon(btnEl.drone._i, tb ? 'tablet' : 'drone');
  }
  cls('drone', tb && !!G.tablet?.up);
  if (layer._sf !== sf) {
    layer._sf = sf;
    layer.classList.toggle('safe', sf);
  }
  const aa = G.gun.altAmmo;
  if (aa != null && btnEl.alt._v !== aa) {
    btnEl.alt._v = aa;
    btnEl.alt._n.textContent = aa;
    btnEl.alt.classList.toggle('empty', aa <= 0);
  }
  if (T.crouch !== btnEl.crouch._st) {
    btnEl.crouch._st = T.crouch;
    setIcon(btnEl.crouch._i, T.crouch ? 'stand' : 'crouch');
  }
  const s = activeSlot();
  if (s) {
    const g = btnEl.gadget,
      k = s.id + s.count + !!s.armed;
    if (g._k !== k) {
      g._k = k;
      g._n.textContent = s.count == null || s.count === Infinity ? '' : s.count;
      setIcon(g._i, s.armed ? 'boom' : gadgetIcon(s.icon || s.id));
      g.classList.toggle('empty', s.count === 0 && !s.armed);
      g.classList.toggle('hot', !!s.armed);
    }
    const o = G.gadgets.slots.find(q => q !== s),
      N = btnEl.gadgetNext;
    if (o && N._k !== o.id + o.count + !!o.armed) {
      N._k = o.id + o.count + !!o.armed;
      setIcon(N._i, gadgetIcon(o.icon || o.id));
      N.classList.toggle('empty', o.count === 0 && !o.armed);
    }
  }
  const on = !!G.player.op?.lamp;
  if (btnEl.light._v !== on) btnEl.light.classList.toggle('lit', (btnEl.light._v = on));
  const cv = !!G.player.canVault && !T.crouch,
    J = btnEl.jump;
  if (J._v !== cv) {
    J._v = cv;
    setIcon(J._i, cv ? 'vault' : 'jump');
    J.classList.toggle('hot', cv);
  }
  const A = G.gun.ammo,
    low = !!A && !G.gun.busy && A.reserve > 0 && A.mag <= (G.gun.stats?.mag || 30) * 0.25,
    R = btnEl.reload;
  if (R._v !== low) {
    R._v = low;
    R.classList.toggle('hot', low);
  }
  const P = G.prompt;
  if (P) {
    const a = btnEl.action;
    if (a._t !== P.text) {
      a._t = P.text;
      a._l.textContent = P.text;
      setIcon(a._i, promptIcon(P.text, P.kind));
    }
    const q = P.progress == null ? 0 : Math.round(clamp(P.progress, 0, 1) * 100);
    if (a._q !== q) {
      a._q = q;
      a._c.style.strokeDashoffset = 185.4 * (1 - q / 100);
      a._l.style.backgroundSize = q + '% 100%';
    }
  }
}
const KIND = {
  free: 'follow',
  defuse: 'defuse',
  plant: 'bomb',
  reinforce: 'reinforce',
  barricade: 'boards',
  vault: 'vault',
  ammo: 'bullet',
  medkit: 'plus',
  plate: 'armor',
};
export function promptIcon(t, k) {
  if (KIND[k]) return KIND[k];
  t = (t || '').toLowerCase();
  return /defus|disarm(?!.*(trap|mine))/.test(t)
    ? 'defuse'
    : /plant|bomb/.test(t)
      ? 'bomb'
      : /reinforc/.test(t)
        ? 'reinforce'
        : /board|barric|rip|tear/.test(t)
          ? 'boards'
          : /breach|charge/.test(t)
            ? 'breach'
            : /vault|climb/.test(t)
              ? 'vault'
              : /drone/.test(t)
                ? 'drone'
                : /cam/.test(t)
                  ? 'camera'
                  : /disarm|trap/.test(t)
                    ? 'trap'
                    : /reviv|heal/.test(t)
                      ? 'plus'
                      : 'hand';
}
function cls(id, on) {
  const e = btnEl[id];
  if (e._on !== on) {
    e._on = on;
    e.classList.toggle('lit', !!on);
  }
}

function hit(x, y) {
  let best = null,
    bd = 1e9;
  for (const id in BUTTONS) {
    if (!visible(id)) continue;
    const g = geom[id],
      d = Math.hypot(x - g.x, y - g.y),
      reach = Math.max(g.r, 22) + 7 * M.s;
    if (d < reach && d - g.r < bd) {
      bd = d - g.r;
      best = id;
    }
  }
  return best;
}
function down(e) {
  if (e.pointerType === 'mouse' && !editing) return;
  e.preventDefault();
  const x = px(e),
    y = py(e);
  if (editing) return editDown(e, x, y);
  if (!isPlay()) return;
  if (G.wheel?.open && hit(x, y) !== 'orders' && G.wheel.down(x, y)) {
    ptr.set(e.pointerId, { type: e.pointerType, role: 'wheel', x, y });
    return grabPtr(e);
  }
  const id = hit(x, y),
    p = {
      type: e.pointerType,
      x,
      y,
      sx: x,
      sy: y,
      t: performance.now(),
      btn: id,
      role: id ? 'btn' : (lefty() ? x > M.w * 0.58 : x < M.w * 0.42) && !stickPtr ? 'stick' : 'look',
      far: 0,
      mx: 0,
      my: 0,
    };
  ptr.set(e.pointerId, p);
  grabPtr(e);
  if (p.role === 'stick') {
    autorun = false;
    stickPtr = p;
    const R = STICK.R * M.s;
    p.cx = lefty() ? clamp(x, M.w * 0.58, M.w - R - M.sr * 0.5) : clamp(x, R + M.sl * 0.5, M.w * 0.42);
    p.cy = clamp(y, R * 2.4, M.h - R * 0.75);
    stick.style.transform = `translate(${p.cx}px,${p.cy}px)`;
    stick.className = 'stick on';
    stickMove(p, x, y);
  } else if (id === 'orders') {
    btnEl.orders.classList.add('dn');
    ordersDown(p);
  } else if (id) btnDown(id);
}
const grabPtr = e => {
  try {
    layer.setPointerCapture(e.pointerId);
  } catch {}
};
// Orders: slide and let go for one motion, a tap leaves the wheel open, a second tap right after gives the order written beside the button
let ordT = 0;
function ordersDown(p) {
  const w = G.wheel,
    t = performance.now(),
    again = t - ordT < 330;
  ordT = t;
  if (w.open) {
    w.close(again);
    if (again) w.quick();
    ordT = 0;
    p.role = 'none';
    return;
  }
  w.begin('hold') ? (p.role = 'orders') : (p.role = 'none');
}
function btnDown(id) {
  if (isSafe() && BUTTONS[id].gun) {
    btnEl[id].classList.add('dn');
    G.hud.safePulse?.();
    buzz([6, 40, 6]);
    return;
  }
  btnEl[id].classList.add('dn');
  const T = input.toggles;
  switch (id) {
    case 'fire':
    case 'fireL':
      if (G.gun.slot === 'tool') {
        fireSrc = 1; // nothing to aim, it works at once
        fireLatch = 2;
        input.press('fire');
      } else shootDown();
      break;
    case 'action':
      actSrc++;
      actLatch = 2;
      input.press('action');
      buzz(8);
      break;
    case 'go':
      G.wheel.go();
      break;
    case 'crouch':
      T.crouch = !T.crouch;
      buzz(6);
      break;
    case 'leanL':
      input.leanDir = input.leanDir < 0 ? 0 : -1;
      buzz(5);
      break;
    case 'leanR':
      input.leanDir = input.leanDir > 0 ? 0 : 1;
      buzz(5);
      break;
    case 'gadget':
      wheel = { t: performance.now(), on: false, i: null };
      break;
    default:
      input.press(id);
      buzz(6);
  }
}
function move(e) {
  const p = ptr.get(e.pointerId);
  if (!p) return;
  const x = px(e),
    y = py(e);
  if (editing) return editMove(p, x, y);
  if (e.cancelable) e.preventDefault();
  const dx = x - p.x,
    dy = y - p.y,
    now = performance.now(),
    dt = Math.max(4, now - (p.lt || p.t));
  p.lt = now;
  p.x = x;
  p.y = y;
  p.far = Math.max(p.far, Math.hypot(x - p.sx, y - p.sy));
  if (p.role === 'stick') return stickMove(p, x, y);
  if (p.role === 'orders') return G.wheel.drag(x - p.sx, y - p.sy);
  if (p.role === 'wheel') return G.wheel.slide(x, y);
  if (wheel?.on && p.btn === 'gadget') return wheelMove(x, y);
  if (p.role === 'btn' && BUTTONS[p.btn].a === 'l' && p.btn !== 'fireL') return;
  if (p.role === 'btn' && !BUTTONS[p.btn].big && p.far < 7 * M.s) return; // small dead zone so a tap never nudges the view
  // css px are close to 1/160 inch on every phone and tablet, so sensitivity is physical. Fast flicks turn a little further.
  const v = Math.hypot(dx, dy) / dt,
    k = TOUCH_K * settings.sens * accelCurve(v) * adsK();
  input.look.x -= dx * k;
  input.look.y -= dy * k * 0.86 * (settings.invert ? -1 : 1);
}
// flat for slow aiming, then a smooth rise for flicks (v in css px per ms)
export const TOUCH_K = 0.0062,
  accelCurve = v => {
    const t = clamp((v - 0.25) / 1.6, 0, 1);
    return 1 + settings.accel * t * t * (3 - 2 * t) * 1.4;
  };
const adsK = () => 1 + (settings.adsSens * ((G.gun.zoom || 1) >= 2 ? settings.scopeSens : 1) - 1) * (G.player.ads || 0); // the player code already divides by zoom
function stickMove(p, x, y) {
  const R = STICK.R * M.s,
    dx = x - p.cx,
    dy = y - p.cy,
    d = Math.hypot(dx, dy),
    k = d > R ? R / d : 1,
    fwd = dy < 0 && Math.abs(dx) < -dy * 1.15;
  p.sprint = fwd && d > R * 1.18;
  p.lock = fwd && d > R * 1.95;
  const m = clamp((d / R - 0.14) / 0.72, 0, 1);
  p.mx = d ? (dx / d) * m : 0;
  p.my = d ? (-dy / d) * m : 0;
  if (p.my > 0.92) p.mx *= 0.5;
  nub.style.transform = `translate(${dx * k}px,${dy * k}px)`;
  const c = p.lock ? 'stick on spr lk' : p.sprint ? 'stick on spr' : 'stick on';
  if (stick.className !== c) {
    stick.className = c;
    if (p.sprint) buzz(5);
  }
}
function up(e) {
  const p = ptr.get(e.pointerId);
  if (!p) return;
  ptr.delete(e.pointerId);
  if (editing) return saveSettings();
  end(p, e.type === 'pointercancel');
}
function end(p, cancelled) {
  if (p.role === 'stick') {
    if (stickPtr === p) stickPtr = null;
    autorun = !cancelled && !!p.lock;
    stick.className = autorun ? 'stick auto' : 'stick';
    homeStick();
    return;
  }
  if (p.role === 'look') {
    if (!cancelled) tapped(p);
    return;
  }
  if (p.btn === 'orders') btnEl.orders.classList.remove('dn');
  if (p.role === 'wheel') cancelled ? G.wheel.close() : G.wheel.up(p.x, p.y);
  if (p.role === 'orders') cancelled ? G.wheel.close() : G.wheel.release();
  if (p.role !== 'btn') return;
  const id = p.btn;
  btnEl[id].classList.remove('dn');
  if (id === 'fire' || id === 'fireL') {
    fireSrc = 0;
    shoot.n = Math.max(0, shoot.n - 1);
    if (cancelled && !shoot.n && !shoot.up) shootStop(); // the system took the finger away: no shot
  }
  if (id === 'action') actSrc = Math.max(0, actSrc - 1);
  if (id === 'gadget' && wheel) {
    const w = wheel;
    wheel = null;
    G.hud.gadgetWheel?.(null);
    if (cancelled) return;
    if (w.on) {
      if (w.i != null && w.i !== G.gadgets.active) {
        G.gadgets.active = w.i;
        buzz(12);
        G.audio.play?.('equip', { vol: 0.5 });
      }
    } else if (p.far < 16 * M.s) {
      input.press('gadget');
      buzz(8);
    }
  } // tap = use, hold = pick
}

// hold the gadget button: a small fan opens, slide to one and let go
function wheelTick() {
  if (G.gadgets.throwable?.()) return; // held: he aims the throw
  if (!wheel.on && performance.now() - wheel.t > 260 && (G.gadgets.slots?.length || 0) > 1) {
    wheel.on = true;
    buzz(10);
    const g = geom.gadget;
    G.hud.gadgetWheel?.({ x: g.x, y: g.y, i: null });
  }
}
function wheelMove(x, y) {
  const g = geom.gadget,
    n = G.gadgets.slots.length;
  let best = null,
    bd = 60 * M.s;
  for (let i = 0; i < n; i++) {
    const [ox, oy] = wheelPos(i, n),
      d = Math.hypot(x - g.x - ox, y - g.y - oy);
    if (d < bd) {
      bd = d;
      best = i;
    }
  }
  if (best !== wheel.i) {
    wheel.i = best;
    buzz(5);
    G.hud.gadgetWheel?.({ x: g.x, y: g.y, i: best });
  }
}
export const wheelPos = (i, n) => {
  const a = Math.PI * (1.04 + (0.34 * i) / Math.max(1, n - 1)),
    R = 84 * M.s;
  return [Math.cos(a) * R * (lefty() ? -1 : 1), Math.sin(a) * R];
};
// taps on the look area: next teammate while spectating, ping from the drone, double-tap to ping on foot, or tap-to-fire if enabled
function tapped(p) {
  const now = performance.now();
  if (now - p.t > 230 || p.far > 10 * M.s) return;
  if (!G.player.alive) {
    input.press('fire');
    return;
  }
  if (inDrone()) {
    G.hud.ping?.(p.x, p.y);
    return;
  }
  if (settings.tapFire && !isSafe()) {
    fireLatch = 2;
    input.press('fire');
    return;
  }
  if (now - lastTap.t < 330 && Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < 46 * M.s) {
    lastTap.t = 0;
    G.hud.ping?.(p.x, p.y);
  } else lastTap = { t: now, x: p.x, y: p.y };
}

// ------------------------------------------------------------------ layout editor
let sel = null;
function editLayout(onSelect) {
  releaseAll();
  editing = onSelect ? { onSelect } : null;
  layer.classList.toggle('edit', !!onSelect);
  if (sel) btnEl[sel].classList.remove('sel');
  sel = null;
  hid = {};
  if (onSelect) {
    for (const id in BUTTONS) {
      const v = visible(id);
      hid[id] = v;
      btnEl[id].style.display = v ? '' : 'none';
      btnEl[id].classList.remove('hot', 'empty', 'lit');
      btnEl[id]._on = false;
    }
    btnEl.action._l.textContent = 'ACTION';
    btnEl.action._t = null;
    btnEl.go._l.textContent = 'Go';
    btnEl.go._k = btnEl.orders._k = null;
    btnEl.orders._l.textContent = 'Orders';
  }
  place();
}
function editDown(e, x, y) {
  const id = hit(x, y);
  if (!id) return;
  const g = geom[id];
  ptr.set(e.pointerId, { btn: id, ox: x - g.x, oy: y - g.y });
  if (sel) btnEl[sel].classList.remove('sel');
  sel = id;
  btnEl[id].classList.add('sel');
  editing.onSelect(BUTTONS[id].name, settings.buttonLayout[id]?.k || 1);
}
function editMove(p, x, y) {
  const r = geom[p.btn].r,
    X = clamp(x - p.ox, r + 4, M.w - r - 4),
    Y = clamp(y - p.oy, r + 4, M.h - r - 4),
    a = X > M.w / 2 ? 'r' : 'l';
  settings.buttonLayout = {
    ...settings.buttonLayout,
    [p.btn]: {
      ...(settings.buttonLayout[p.btn] || {}),
      a,
      x: Math.round((a === 'r' ? M.w - M.sr - X : X - M.sl) / M.s),
      y: Math.round((M.h - M.sb * 0.6 - Y) / M.s),
    },
  };
  place();
}
function editSize(k) {
  if (!sel) return;
  const b = BUTTONS[sel];
  settings.buttonLayout = {
    ...settings.buttonLayout,
    [sel]: {
      x: b.x,
      y: b.y,
      a: lefty() ? (b.a === 'r' ? 'l' : 'r') : b.a,
      ...(PRESETS[settings.layoutPreset]?.[sel] || {}),
      ...(settings.buttonLayout[sel] || {}),
      k,
    },
  };
  place();
  saveSettings();
}

// ------------------------------------------------------------------ mouse + keyboard
let noLock = false,
  hadLock = false,
  refused = 0,
  mx = 0,
  looked = 0;
Object.defineProperty(input, 'noLock', { get: () => noLock });
function requestLock() {
  if (input.device !== 'mouse' || noLock || input.locked || G.replay?.mode === 'viewer') return;
  const c = G.renderer?.domElement;
  if (!c?.requestPointerLock) {
    noLock = true;
    return;
  }
  // Browsers also refuse for passing reasons: no click yet, or too soon after Escape. Only a page that has never let us, asked twice by a
  // real click, is taken as one that never will. Until then the "Click to take control" prompt stands and the next click asks again.
  const clicked = !!navigator.userActivation?.isActive,
    no = () => {
      if (clicked && !hadLock && ++refused > 1) noLock = true;
    };
  const plain = () => {
    try {
      const q = c.requestPointerLock();
      q?.catch?.(no);
    } catch {
      no();
    }
  };
  try {
    const r = c.requestPointerLock({ unadjustedMovement: true });
    if (r?.catch) r.catch(plain);
  } catch {
    plain();
  }
}
function edgeTurn(dt) {
  const u = mx / Math.max(1, M.w),
    k = u < 0.06 ? 1 - u / 0.06 : u > 0.94 ? -(u - 0.94) / 0.06 : 0;
  if (k) input.look.x += k * 2.6 * dt;
} // pointer lock refused by the embedding page: turn at the screen edges
function desktop() {
  document.addEventListener('pointerlockchange', () => {
    const was = input.locked;
    input.locked = !!document.pointerLockElement;
    mouse.clear();
    hadLock ||= input.locked;
    if (was && !input.locked && isPlay()) G.menu?.pause?.();
  });
  addEventListener('mousemove', e => {
    mx = e.clientX;
    if (input.touch || !isPlay() || (!input.locked && !noLock)) return;
    if (G.wheel?.mode === 'mouse') return G.wheel.nudge(e.movementX, e.movementY);
    const k = 0.0021 * settings.mouseSens * adsK();
    mouse.move(e.movementX, e.movementY, k, settings.invert ? -k : k, e.timeStamp);
  });
  addEventListener('mousedown', e => {
    if (input.touch || !isPlay() || !(e.target === layer || e.target === G.renderer?.domElement || input.locked)) return;
    if (!input.locked && !noLock) {
      requestLock();
      return;
    }
    if (G.wheel?.open && (e.button === 0 || e.button === 2)) {
      e.button ? G.wheel.close() : G.wheel.done();
      return;
    }
    if (isSafe() && (e.button === 0 || e.button === 2)) {
      G.hud.safePulse?.();
      return;
    }
    if (e.button === 2 && gHeld) {
      gHeld = false; // changed his mind
      return;
    }
    if (e.button === 0) {
      fireSrc = 1;
      fireLatch = 2;
      input.press('fire');
    } else if (e.button === 2) {
      if (settings.adsHold) {
        adsMouse = true;
        input.toggles.ads = true;
      } else input.toggles.ads = !input.toggles.ads;
    } else if (e.button === 1) {
      if (!G.wheel?.begin('mouse')) G.hud.ping?.(M.w / 2, M.h / 2);
      e.preventDefault();
    } else if (e.button === 3 || e.button === 4) {
      e.preventDefault();
      G.hud.ping?.(M.w / 2, M.h / 2);
    }
  });
  addEventListener('mouseup', e => {
    if (input.touch) return;
    if (e.button === 0) fireSrc = 0;
    if (e.button === 1 && G.wheel?.mode === 'mouse') G.wheel.done();
    if (e.button === 2 && adsMouse) {
      adsMouse = false;
      input.toggles.ads = false;
    }
  });
  let wheelT = 0;
  addEventListener(
    'wheel',
    e => {
      if (!isPlay() || clock - wheelT < (G.wheel?.open || G.sandbox?.on ? 0.05 * (G.timeScale ?? 1) : 0.18)) return;
      wheelT = clock;
      if (G.sandbox?.roll(e.deltaY < 0 ? 1 : -1)) return;
      if (G.wheel?.open) return G.wheel.cycle(e.deltaY < 0 ? -1 : 1);
      input.press('swap');
    },
    { passive: true },
  );
  addEventListener('keydown', e => {
    if (/TEXTAREA|SELECT/.test(e.target.tagName) || (e.target.tagName === 'INPUT' && e.target.type === 'text')) return;
    if (e.code === 'Escape') {
      if (G.sandbox?.open) return G.sandbox.panel.close();
      if (G.wheel?.open) return G.wheel.close();
      if (!e.repeat) G.menu?.escape?.();
      return;
    }
    if (e.metaKey) return;
    setDevice('mouse');
    if (!isPlay()) {
      if (e.code === 'Tab' && G.match.phase !== 'menu') e.preventDefault();
      if (G.sandbox?.open && !e.repeat) G.sandbox.panel.key(e);
      return;
    }
    if (/^(Space|Tab|Arrow|Key|Digit|Alt|F1$)/.test(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    const T = input.toggles;
    if (G.wheel?.open && /^Digit[1-9]$/.test(e.code)) return G.wheel.number(+e.code[5] - 1);
    if (G.sandbox?.on) {
      const b = { Tab: 'sbMenu', KeyT: 'sbSlow', KeyK: 'sbMenu' }[e.code];
      if (b) return input.press(b);
      if (e.code === 'Digit3') return void G.gun.equip('tool');
      if (e.code === 'KeyB' && G.gun.slot === 'tool') return G.sandbox.panel.mode();
      if (e.code === 'KeyN') return G.sandbox.setFly();
    }
    if (ORDER_KEYS[e.code]) return void G.wheel?.quick(ORDER_KEYS[e.code]);
    switch (e.code) {
      case 'KeyY':
        G.wheel?.begin('mouse');
        break;
      case 'KeyU':
        G.wheel?.can() && G.wheel.cycle();
        break;
      case 'KeyO':
        G.wheel?.can() && G.wheel.toggleWait();
        break;
      case 'KeyN':
        G.wheel?.go();
        break;
      case 'KeyC':
      case 'ControlLeft':
        T.crouch = !T.crouch;
        break;
      case 'KeyQ':
        input.leanDir = input.leanDir < 0 ? 0 : -1;
        break;
      case 'KeyE':
        input.leanDir = input.leanDir > 0 ? 0 : 1;
        break;
      case 'KeyF':
        actSrc = 1;
        actLatch = 2;
        input.press('action');
        break;
      case 'Tab':
        G.hud.scoreboard?.(true);
        input.press('scoreboard');
        break;
      case 'KeyJ':
        G.hud.ping?.(M.w / 2, M.h / 2);
        break;
      case 'KeyI':
        input.press('alt');
        break;
      case 'KeyH':
      case 'F1':
        G.keys?.sheet(true);
        break;
      case 'KeyR':
      case 'KeyV':
      case 'KeyG':
      case 'KeyZ':
        if (isSafe()) G.hud.safePulse?.();
        else if (e.code === 'KeyG' && G.gadgets.throwable?.()) gHeld = true;
        else input.press(KEYS[e.code]);
        break;
      case 'KeyX':
        if (!isSafe()) input.press('inspect');
        break;
      case 'KeyB':
        G.gun.cycleMode?.();
        break;
      case 'KeyL':
        G.gun.toggleLight?.();
        break;
      case 'KeyP':
        G.menu?.pause?.();
        break;
      case 'Digit1':
      case 'Digit2':
        if (G.sandbox?.on) G.gun.equip(e.code === 'Digit1' ? 'primary' : 'secondary');
        else if (G.gun.slot !== (e.code === 'Digit1' ? 'primary' : 'secondary')) input.press('swap');
        break;
      default:
        if (KEYS[e.code]) input.press(KEYS[e.code]);
    }
  });
  addEventListener('keyup', e => {
    keys.delete(e.code);
    if (e.code === 'KeyF') actSrc = 0;
    if (e.code === 'KeyG' && gHeld) {
      gHeld = false;
      input.press('gadget');
    }
    if (e.code === 'KeyH' || e.code === 'F1') G.keys?.sheet(false);
    if (e.code === 'KeyY' && G.wheel?.mode === 'mouse') G.wheel.done();
    if (e.code === 'Tab') G.hud.scoreboard?.(false);
  });
}
// ------------------------------------------------------------------ controller, in the round. Everything outside of it is padui.js
const padS = { on: false, fire: false, action: false, sprint: false, ads: false, scores: false, rb: 0, edge: 0 },
  LONG = 0.35, // s: held this long, some buttons do their second job
  TURN = 3.3, // radians a second at full stick
  REST = 0.14; // s: X shorter than this reloads, longer it works on what is in front of him
// let go of everything it holds
function padDrop() {
  const S = padS;
  if (S.ads && settings.adsHold) input.toggles.ads = false;
  if (S.scores) G.hud.scoreboard?.(false);
  if (G.wheel?.mode === 'pad') G.wheel.close(true);
  S.on = S.fire = S.action = S.sprint = S.ads = S.scores = false;
  S.rb = S.edge = 0;
  gHeld = false;
}
function padPlay() {
  const S = padS,
    P = G.player,
    T = input.toggles,
    W = G.wheel;
  if (!pad.play || input.device !== 'pad' || !isPlay()) {
    if (S.on) padDrop();
    return;
  }
  S.on = true;
  S.fire = S.action = false;
  const { hit, up, down, held } = pad;
  if (hit(B.MENU)) return void G.menu?.pause?.();
  // scores while it is held. In the first 20 seconds a short press opens the loadout instead
  const prep = G.match.phase === 'prep',
    sc = down(B.VIEW) && (!prep || held(B.VIEW) > 0.22);
  if (sc !== S.scores) G.hud.scoreboard?.((S.scores = sc));
  if (prep && up(B.VIEW) && !S.shown) G.brief?.openLoadout?.();
  S.shown = sc;
  if (!P.alive) {
    if (hit(B.A) || hit(B.RT) || hit(B.RB)) input.press('fire'); // the next teammate
    else if (hit(B.LB)) input.press('fire');
    padLook(false);
    return;
  }
  if (G.sandbox?.on) {
    const t = G.gun.slot === 'tool';
    if (hit(B.RB)) return input.press('sbMenu');
    if (hit(B.UP)) return input.press('sbSlow');
    if (t && hit(B.LEFT)) return G.sandbox.roll(1);
    if (t && hit(B.RIGHT)) return G.sandbox.roll(-1);
    if (t && hit(B.DOWN)) return input.press('sbUndo');
  }
  // right bumper: held it is the orders wheel, a short press is the other gadget
  if (hit(B.RB)) S.rb = 1;
  if (S.rb === 1 && down(B.RB) && (held(B.RB) > 0.13 || pad.R.m > 0.5)) S.rb = W?.begin('pad') ? 2 : 3;
  if (S.rb === 2 && !W?.open) S.rb = 4; // closed again while he still holds it
  if (up(B.RB) || (S.rb && !down(B.RB))) {
    if (S.rb === 2) W.done();
    else if (S.rb === 1 || S.rb === 3) input.press('gadgetNext');
    S.rb = 0;
  }
  if (W?.mode === 'pad') {
    W.stick(pad.R.x, pad.R.y);
    if (hit(B.LEFT)) W.cycle(-1);
    if (hit(B.RIGHT)) W.cycle(1);
    if (hit(B.A)) W.toggleWait();
    if (hit(B.UP)) W.special();
    if (hit(B.X)) {
      W.close(true);
      W.quick();
    } else if (hit(B.B)) W.close();
    return;
  }
  padLook(T.ads);
  const drone = inDrone(),
    safe = isSafe();
  if (safe && (hit(B.LB) || hit(B.R3) || hit(B.Y) || (hit(B.X) && !G.prompt))) G.hud.safePulse?.();
  // aim and fire, each on its own trigger
  if (hit(B.RT)) {
    input.press('fire');
    fireLatch = 2;
    S.sprint = false;
  }
  S.fire = down(B.RT);
  if (settings.adsHold) {
    const a = down(B.LT);
    if (a !== S.ads) T.ads = S.ads = a;
  } else if (hit(B.LT)) T.ads = !T.ads;
  if (hit(B.LT)) S.sprint = false;
  if (hit(B.A)) input.press('jump');
  if (hit(B.B)) {
    if (gHeld) gHeld = false; // changed his mind about the throw
    else {
      T.crouch = !T.crouch;
      S.sprint = false;
    }
  }
  // X: work on what is in front of him while it is held, else reload
  if (hit(B.X)) {
    S.x = G.prompt ? 1 : 2;
    if (S.x === 2) input.press('reload');
  }
  S.action = down(B.X) && !!G.prompt && held(B.X) > REST;
  if (S.action) S.x = 2;
  if (up(B.X)) {
    if (S.x === 1) input.press(G.prompt?.kind === 'vault' ? 'action' : 'reload');
    S.x = 0;
  }
  // Y: swap. Held, the launcher under the barrel, when there is one
  if (G.gun.altAmmo == null) hit(B.Y) && input.press('swap');
  else tapHold(B.Y, 'y', () => input.press('swap'), () => input.press('alt'));
  // left bumper: use the gadget. Something to throw is aimed while it is held
  if (hit(B.LB) && !safe) {
    if (G.gadgets.throwable?.()) gHeld = S.lb = true;
    else input.press('gadget');
  }
  if (up(B.LB)) {
    if (gHeld) {
      gHeld = false;
      input.press('gadget');
    }
    S.lb = false;
  }
  if (hit(B.R3)) input.press('melee');
  if (hit(B.L3) && P.ads <= 0.4) {
    S.sprint = true;
    T.crouch = false;
  }
  if (settings.autoSprint && -pad.L.y > 0.96 && !T.ads && !T.crouch && !down(B.RT)) S.sprint = true;
  if (-pad.L.y < 0.5) S.sprint = false;
  if (hit(B.LEFT)) input.leanDir = input.leanDir < 0 ? 0 : -1;
  if (hit(B.RIGHT)) input.leanDir = input.leanDir > 0 ? 0 : 1;
  tapHold(B.UP, 'u', () => input.press('drone'), drone ? null : () => G.gun.toggleLight?.());
  if (hit(B.DOWN) && W?.go()) S.d = 2;
  else tapHold(B.DOWN, 'd', () => G.hud.ping?.(M.w / 2, M.h / 2), drone ? null : () => G.gun.cycleMode?.());
}
// one button, two jobs: the first when it is let go early, the second once it has been held
function tapHold(b, k, tap, long) {
  if (pad.hit(b)) padS[k] = 1;
  if (padS[k] === 1 && long && pad.down(b) && pad.held(b) > LONG) {
    padS[k] = 2;
    long();
  }
  if (!pad.down(b)) {
    if (padS[k] === 1 && pad.up(b)) tap();
    padS[k] = 0;
  }
}
// the right stick: fine near the middle, quick at the edge, and quicker still when it is kept there
function padLook(ads) {
  const R = pad.R,
    dt = pad.dt;
  padS.edge = R.m > 0.97 && !ads ? Math.min(1, padS.edge + dt / 0.4) : 0;
  if (!R.m) return;
  const c = R.m * (0.35 + 0.65 * R.m * R.m),
    aim = 1 + (settings.padAds * ((G.gun.zoom || 1) >= 2 ? settings.scopeSens : 1) - 1) * (G.player.ads || 0),
    k = (c / R.m) * TURN * settings.padSens * aim * (1 + 0.6 * padS.edge) * dt;
  input.look.x -= R.x * k;
  input.look.y -= R.y * k * 0.72 * (settings.invert ? -1 : 1);
}
/** degrees a second with the stick all the way over, for the settings screen */
export const padTurn = m => m * (0.35 + 0.65 * m * m) * TURN * settings.padSens * 57.296;
// ------------------------------------------------------------------ gyro aim (off by default). gyro.js reads the sensor and says why when it cannot
gateGyro(() => settings.gyro && isPlay() && !G.replay?.active && (settings.gyro !== 'ads' || input.toggles.ads));
export async function enableGyro(v) {
  settings.gyro = v;
  saveSettings();
  if (!v) {
    stopGyro();
    return true;
  }
  return gyro.state === 'live' || startGyro();
}
// ------------------------------------------------------------------ haptics driven by events
const HAP = { pistol: 9, revolver: 20, smg: 6, rifle: 10, dmr: 18, lmg: 12, shotgun: 30, sniper: 36 };
let lastFire = -1;
G.on('shot', e => {
  if (!e.own) return;
  const f = G.arsenal.families?.[G.gun.spec?.family],
    c = f?.id === 'revolver' ? 'revolver' : f?.cls || 'rifle',
    big = (e.stats?.caliber || 1) > 1.9;
  if (G.time - lastFire < (c === 'smg' ? 0.09 : 0.075)) return;
  lastFire = G.time;
  buzz(big ? [44, 24, 26] : Math.round((HAP[c] || 10) * (e.stats?.suppressed ? 0.6 : 1)));
});
G.on('reload', e => {
  if (e.own && e.stage !== 'done') buzz(e.stage === 'bolt' ? 14 : 7);
});
G.on('opHit', e => {
  if (e.own) buzz(e.killed ? [18, 28, 34] : e.zone === 'head' ? 16 : 7);
});
G.on('playerHurt', e => buzz(e.amount > 40 ? 70 : 36));
G.on('explosion', e => {
  const d = G.camera?.position.distanceTo(e.pos) ?? 99;
  if (d < 14) buzz(d < 6 ? 110 : 50);
});
// what does what on the controller, by the names in pad.js
const PAD_KEYS = {
  action: 'X',
  gadget: 'LB',
  gadgetNext: 'RB',
  swap: 'Y',
  reload: 'X',
  drone: 'UP',
  ping: 'DOWN',
  pause: 'MENU',
  orders: 'RB',
  go: 'DOWN',
  orderWait: 'A',
  orderWho: 'LEFT RIGHT',
  orderQuick: 'X',
  crouch: 'B',
  jump: 'A',
  melee: 'R3',
  ads: 'LT',
  fire: 'RT',
  lean: 'LEFT RIGHT',
  sprint: 'L3',
  scores: 'VIEW',
  light: 'UP',
  mode: 'DOWN',
  alt: 'Y',
  move: 'STICK',
  loadout: 'VIEW',
  ok: 'A',
  back: 'B',
};
export const keyHint = n =>
  input.device === 'pad'
    ? PAD_KEYS[n]?.split(' ')
        .map(x => pad.label(x))
        .join(' ')
    : {
        action: 'F',
        gadget: 'G',
        gadgetNext: 'Z',
        swap: '1/2',
        reload: 'R',
        drone: 'T',
        pause: 'ESC',
        crouch: 'C',
        jump: 'SPACE',
        melee: 'V',
        ads: 'RMB',
        lean: 'Q/E',
        ping: 'J',
        alt: 'I',
        fire: 'LMB',
        sprint: 'SHIFT',
        mode: 'B',
        light: 'L',
        scores: 'TAB',
        map: 'M',
        loadout: 'K',
        keys: 'H',
        move: 'WASD',
        orders: 'Y',
        orderWho: 'U',
        orderWait: 'O',
        go: 'N',
      }[n];
export async function goFullscreen() {
  try {
    const d = document.documentElement;
    if (!document.fullscreenElement && !G.pwa?.isApp?.()) await (d.requestFullscreen?.({ navigationUI: 'hide' }) ?? d.webkitRequestFullscreen?.());
  } catch {}
  try {
    await screen.orientation?.lock?.('landscape');
  } catch {}
}
