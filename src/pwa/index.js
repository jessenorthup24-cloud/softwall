// Installable app: the offline store (sw.js), install and update buttons on the title screen, and how the game behaves as an app.
// Anything the page is not allowed to do here is simply left out: inside another page, over http or in an old browser none of this shows.
import { G } from '../core/ctx.js';
import { el } from '../ui/settings.js';
import { btn } from '../ui/menu.js';
const mm = q => {
  try {
    return matchMedia(q).matches;
  } catch {
    return false;
  }
};
const framed = (() => {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
})();
// fullscreen counts as "app" only when the page started that way: the game also goes fullscreen inside a tab
const appMode = !framed && !document.fullscreenElement && mm('(display-mode: fullscreen)');
export const isApp = () => appMode || mm('(display-mode: standalone)') || navigator.standalone === true;
const iOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
  iSafari = iOS && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA|DuckDuckGo/.test(navigator.userAgent);
export const pwa = {
  state: 'none', // none, filling, ready, failed
  progress: 0,
  version: '',
  updateReady: false,
  get canInstall() {
    return !!prompt_ && !isApp();
  },
  isApp,
  update() {},
  install,
  apply,
  check,
};
let reg = null,
  prompt_ = null,
  applying = false,
  stale = false,
  tries = 0,
  box = null,
  fresh = 0; // just became ready for offline play: say so once
const onTitle = () => G.match.phase === 'menu';

// ------------------------------------------------------------------ offline store
const wanted = () =>
  !framed && window.isSecureContext && 'serviceWorker' in navigator && 'caches' in window && !/[?&#](nostart|nosw)\b/.test(location.href);
async function register() {
  try {
    reg = await navigator.serviceWorker.register(new URL('../../sw.js', import.meta.url), { updateViaCache: 'none' });
  } catch {
    return; // refused here: the game plays on without it
  }
  if (reg.waiting && navigator.serviceWorker.controller) ready();
  if (reg.installing) watch(reg.installing);
  reg.addEventListener('updatefound', () => watch(reg.installing));
}
function watch(w) {
  if (!w || w._seen) return;
  w._seen = true;
  const first = !navigator.serviceWorker.controller && !reg.active;
  if (first) pwa.state = 'filling';
  paint();
  w.addEventListener('statechange', () => {
    if (w.state === 'installed' && !first) ready();
    if (w.state === 'activated') {
      tries = 0;
      if (first) fresh = performance.now();
      pwa.state = 'ready';
      paint();
    }
    if (w.state === 'redundant' && !applying) {
      // cut off or a file did not match. What arrived is kept, so the next go only loads the rest
      if (first) pwa.state = 'failed';
      paint();
      if (++tries < 6) setTimeout(again, 4000 * 2 ** tries);
    }
  });
}
const again = () => (navigator.onLine === false ? addEventListener('online', again, { once: true }) : reg && !reg.active ? register() : check());
function ready() {
  pwa.updateReady = true;
  paint();
}
let last = performance.now();
const look = () => {
  last = performance.now();
  check();
};
async function check() {
  try {
    await reg?.update();
  } catch {}
}
// The new version takes over on a tap, on the title screen only. Everything saved is in localStorage and stays.
function apply() {
  if (!reg?.waiting) return;
  applying = true;
  paint();
  reg.waiting.postMessage({ softwall: 1, t: 'apply' });
  setTimeout(() => applying && location.reload(), 5000);
}

// ------------------------------------------------------------------ install
async function install() {
  if (!prompt_) return;
  const p = prompt_;
  prompt_ = null;
  try {
    p.prompt();
    await p.userChoice;
  } catch {}
  paint();
}
function iosHelp() {
  const o = el('div', 'pwi', document.querySelector('#menu .title')),
    c = el('div', '', o);
  el('b', '', c, 'Install Softwall');
  const l = el('ul', '', c);
  [
    'Tap the Share button in Safari’s bar.',
    'Choose Add to Home Screen, then Add.',
    'Open Softwall from its icon. After the first start it also works offline.',
  ].forEach((t, i) => {
    const q = el('li', '', l);
    el('s', '', q, i + 1);
    el('span', '', q).textContent = t;
  });
  btn(c, 'Close', () => o.remove(), 'sm');
}
const keep = () => navigator.storage?.persist?.().catch(() => {});

// ------------------------------------------------------------------ title screen
function paint() {
  const t = document.querySelector('#menu .scr.title');
  if (!t || framed) return;
  if (!box || !box.isConnected) box = el('div', 'pwn', t);
  box.textContent = '';
  if (pwa.updateReady) {
    const b = btn(box, applying ? 'Updating' : 'Update ready', apply, 'hot sm', 'install');
    b.disabled = applying;
  }
  const ios = iSafari && !navigator.standalone && window.isSecureContext;
  if (pwa.canInstall || ios) btn(box, 'Install app', () => (ios && !prompt_ ? iosHelp() : install()), 'sm', 'install');
  if (pwa.state === 'filling') {
    const q = el('div', 'off', box);
    el('span', '', q).textContent = 'Saving for offline play';
    pwa.bar = el('i', '', el('u', '', q));
    pwa.bar.style.transform = `scaleX(${pwa.progress})`;
  } else if (fresh && performance.now() - fresh < 6000) {
    const q = el('div', 'off ok', box);
    el('span', '', q).textContent = 'Ready to play offline';
    setTimeout(paint, 6100 - (performance.now() - fresh));
  }
}

// ------------------------------------------------------------------ as an app
let lock = null;
async function awake() {
  const on = !framed && G.match.phase !== 'menu' && document.visibilityState === 'visible';
  try {
    if (on && !lock) {
      lock = await navigator.wakeLock?.request('screen');
      lock?.addEventListener('release', () => (lock = null));
    } else if (!on && lock) {
      const l = lock;
      lock = null;
      await l.release();
    }
  } catch {
    lock = null;
  }
}
// Android's back button: pause, or one screen back. Only the title screen lets go of the page.
function backButton() {
  const arm = () => {
    try {
      if (!history.state?.softwall) history.pushState({ softwall: 1 }, '');
    } catch {}
  };
  // browsers skip entries made without a tap
  addEventListener('pointerup', arm, true);
  addEventListener('popstate', () => {
    if (history.state?.softwall) return;
    if (G.wheel?.open) G.wheel.close();
    const s = G.menu?.screen;
    if (s === 'title' && !document.querySelector('.pwi')) return; // the next press leaves
    document.querySelector('.pwi')?.remove();
    if (s === 'deploy') G.menu.back();
    else if (s !== 'title' && s !== 'matchend') dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' }));
    arm();
  });
}
export function init() {
  G.pwa = pwa;
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = new URL('./pwa.css', import.meta.url).href;
  document.head.append(css);
  if (/[?&#]nosw\b/.test(location.href) && !framed && 'serviceWorker' in navigator)
    // for work on the game itself: forget the stored copy
    (async () => {
      try {
        const clear = async () => {
          for (const k of await caches.keys()) if (k.startsWith('softwall|')) await caches.delete(k);
        };
        await clear();
        for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
        await clear();
      } catch {}
    })();
  if (framed) return;
  prompt_ = window.__install || null; // caught in index.html, it can come before the game has loaded
  addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    prompt_ = e;
    paint();
  });
  addEventListener('appinstalled', () => {
    prompt_ = window.__install = null;
    keep();
    paint();
  });
  if (isApp()) keep();
  G.on('menu', n => {
    if (n !== 'title') return;
    if (stale) location.reload(); // another tab moved this one to the new version while a match was on
    paint();
  });
  G.on('phase', awake);
  document.addEventListener('visibilitychange', () => {
    awake();
    if (!document.hidden && onTitle() && performance.now() - last > 6e5) look();
  });
  if (navigator.maxTouchPoints > 0) backButton();
  if (!wanted()) return;
  const had = !!navigator.serviceWorker.controller;
  if (had) pwa.state = 'ready';
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (applying) return location.reload();
    if (!had && !stale && !pwa.updateReady) return; // the very first version taking charge of the page that loaded it
    stale = true;
    if (G.menu?.screen === 'title') location.reload();
  });
  navigator.serviceWorker.addEventListener('message', e => {
    const m = e.data;
    if (m?.softwall !== 1) return;
    pwa.version = m.version;
    if (m.t === 'progress') {
      pwa.progress = m.total ? m.done / m.total : 0;
      if (pwa.bar?.isConnected) pwa.bar.style.transform = `scaleX(${pwa.progress})`;
    }
  });
  navigator.serviceWorker.startMessages?.();
  setInterval(() => onTitle() && look(), 18e5);
  // let the first screen settle, then fill the store
  setTimeout(register, 1200);
}
