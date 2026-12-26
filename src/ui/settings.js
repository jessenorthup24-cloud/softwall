import { G, clamp } from '../core/ctx.js';
// Storage that never throws (sandboxed iframes may have none).
const mem = {};
let ls = null;
try {
  ls = window.localStorage;
  ls.setItem('sw_t', '1');
  ls.removeItem('sw_t');
} catch {
  ls = null;
}
export const store = {
  get(k, d) {
    try {
      const v = ls ? ls.getItem('softwall.' + k) : mem[k];
      return v == null ? d : JSON.parse(v);
    } catch {
      return d;
    }
  },
  set(k, v) {
    const s = JSON.stringify(v);
    mem[k] = s;
    try {
      ls?.setItem('softwall.' + k, s);
    } catch {}
  },
};
export const DEFAULTS = {
  sens: 1,
  adsSens: 0.8,
  accel: 0.35,
  mouseSens: 1,
  mouseSmooth: 0.5, // src/ui/mouse.js, 0: every report goes straight to the view
  aimAssist: true,
  invert: false,
  leftFire: false,
  adsHold: true,
  autoSprint: false,
  gyro: false,
  gyroSens: 1,
  haptics: true,
  padSens: 1, // controller: right stick
  padAds: 0.6,
  padDead: 0.12, // how far a stick moves before it counts
  padAssist: true,
  padNames: 'auto', // which names the button hints use: auto, xbox, ps
  rumble: true,
  volume: 0.9,
  music: 0.55,
  fov: 74,
  tier: 'auto',
  opacity: 0.85,
  buttonLayout: {},
  touchV: 2, // which set of touch buttons buttonLayout was made for
  hitSound: true,
  reduceMotion: false,
  gunShake: 1, // how much a shot shakes the picture, 0: not at all. Recoil itself stays
  showFps: false,
  brains: false, // src/ui/brains.js: what bots think, over their heads
  scopeSens: 1,
  tapFire: false,
  layoutPreset: 'thumbs',
  hudScale: 1,
  enemyColor: 'red',
  xhColor: 'paper',
  xhSize: 1,
  coach: true,
  keyHints: 'all', // key caps and the context strip on mouse and keyboard, or a pad: all, min, off
  blood: 'full',
  killCam: true,
  voices: 1, // how loud people speak, 0: not at all
  orderSlow: !!globalThis.matchMedia?.('(pointer:coarse)').matches, // time slows a little while the orders wheel is open
};
export const ENEMY = { red: '#ff5140', yellow: '#ffd83a', magenta: '#ff5ad6', cyan: '#3fe6e0' },
  XH = { paper: '#f2ead9', green: '#7dff6a', cyan: '#5ff0ff', yellow: '#ffe24a', magenta: '#ff7ae0' };
const saved = store.get('settings', {});
if (saved.buttonLayout && saved.touchV !== DEFAULTS.touchV) {
  // Aim went into the fire button and the lean pair moved over the stick: places saved for them before that no longer hold
  const { ads, leanL, leanR, ...rest } = saved.buttonLayout;
  saved.buttonLayout = rest;
  delete saved.touchV;
}
export const settings = { ...DEFAULTS, ...saved };
export function saveSettings() {
  store.set('settings', settings);
  G.emit('settings', settings);
}
export function setSetting(k, v) {
  settings[k] = v;
  saveSettings();
}
// ---- UI metrics: one scale for everything (1 = 844x390 phone). Also handles the "sideways" mode for phones with rotation locked.
export const M = { w: 844, h: 390, s: 1, sideways: false, portrait: false, sl: 0, sr: 0, st: 0, sb: 0 };
export function measure(root) {
  const iw = innerWidth,
    ih = innerHeight,
    S = document.documentElement.style;
  M.portrait = ih > iw * 1.05;
  if (!M.portrait) M.sideways = false;
  M.w = M.sideways ? ih : iw;
  M.h = M.sideways ? iw : ih;
  const touch = G.input?.touch !== false;
  M.s = clamp(Math.min(M.w / 844, M.h / 390), 0.78, touch ? 1.45 : 1.3);
  M.s0 = M.s;
  if (G.match && G.match.phase !== 'menu' && !G.menu?.blocking) M.s *= settings.hudScale;
  S.fontSize = 10 * M.s + 'px';
  document.documentElement.classList.toggle('sideways', M.sideways);
  document.documentElement.classList.toggle('compact', M.h / M.s < 500);
  S.setProperty('--vw', M.w + 'px');
  S.setProperty('--vh', M.h + 'px');
  S.setProperty('--th', ENEMY[settings.enemyColor] || ENEMY.red);
  S.setProperty('--xh', XH[settings.xhColor] || XH.paper);
  S.setProperty('--xs', settings.xhSize);
  if (!root) return;
  const p = (root._probe ||= root.appendChild(Object.assign(document.createElement('div'), { id: 'safe' }))),
    c = getComputedStyle(p),
    n = k => parseFloat(c[k]) || 0,
    [t, r, b, l] = [n('paddingTop'), n('paddingRight'), n('paddingBottom'), n('paddingLeft')];
  if (M.sideways) {
    M.sl = t;
    M.sr = b;
    M.st = r;
    M.sb = l;
  } else {
    M.sl = l;
    M.sr = r;
    M.st = t;
    M.sb = b;
  }
  S.setProperty('--sl', M.sl + 'px');
  S.setProperty('--sr', M.sr + 'px');
  S.setProperty('--st', M.st + 'px');
  S.setProperty('--sb', M.sb + 'px');
}
// client coordinates -> UI coordinates
export const px = e => (M.sideways ? e.clientY : e.clientX),
  py = e => (M.sideways ? innerWidth - e.clientX : e.clientY);
export function el(tag, cls, parent, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  if (parent) parent.appendChild(e);
  return e;
}
export function buzz(p) {
  if (G.input?.device === 'pad') return void G.pad?.buzz(p);
  if (!settings.haptics || !G.input?.touch) return;
  try {
    navigator.vibrate?.(p);
  } catch {}
}
