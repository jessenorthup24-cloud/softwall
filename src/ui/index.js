import { G } from '../core/ctx.js';
import { el, measure, settings, M, px, py } from './settings.js';
import { buildInput, input, place, goFullscreen, ownDevice } from './input.js';
import { buildPadUI } from './padui.js';
import { buildHud, hud } from './hud.js';
import { buildMenu, menu } from './menu.js';
import { setTier } from '../core/quality.js';
export function initUI() {
  for (const f of ['ui.css']) {
    const href = new URL('./' + f, import.meta.url).href;
    if (![...document.styleSheets, ...document.querySelectorAll('link')].some(l => l.href === href)) {
      const l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = href;
      document.head.append(l);
    }
  }
  const root = el('div', '', document.body);
  root.id = 'ui';
  G.input = input;
  G.hud = hud;
  G.menu = menu;
  buildInput(root);
  buildHud(root);
  buildMenu(root);
  buildPadUI(root);
  const rot = el(
    'div',
    '',
    root,
    `<div class="rp"><i></i></div><h1>Turn your phone</h1><p>SOFTWALL is played sideways, two thumbs on the glass.</p><button class="btn hot">Rotation locked? Play sideways</button>`,
  );
  rot.id = 'rotate';
  rot.querySelector('button').onclick = () => {
    M.sideways = true;
    layout();
  };
  let wasP = false;
  const layout = () => {
    measure(root);
    const p = M.portrait && !M.sideways && (input.touch || (input.device === 'pad' && ownDevice() === 'touch'));
    root.classList.toggle('portrait', p);
    if (p && !wasP && G.match.phase !== 'menu') menu.pause?.();
    wasP = p;
    place();
    hud.layout();
    menu.layout();
    G.resize?.();
  };
  let raf = 0;
  const later = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(layout);
  };
  addEventListener('resize', later);
  addEventListener('orientationchange', () => setTimeout(layout, 250));
  visualViewport?.addEventListener('resize', later);
  G.on('device', layout);
  menu.relayout = layout;
  layout();
  // first tap: fullscreen + landscape lock where the browser allows it. Both may be refused inside an embedded page.
  addEventListener('pointerup', e => {
    if (e.pointerType !== 'mouse' && !document.fullscreenElement && !settings.noFull) {
      settings.noFull = true;
      goFullscreen();
    }
  });
  settings.noFull = false;
  if (settings.tier !== 'auto' && !/[?&#]q=/.test(location.href) && G.q?.tier !== settings.tier) setTier(settings.tier);
  if (G.player) G.player.baseFov = settings.fov;
  G.on('settings', s => {
    if (G.player) G.player.baseFov = s.fov;
  });
  G.on('phase', e => menu.onPhase?.(e));
  document.fonts?.ready.then(() => {
    hud.layout();
    menu.layout();
  });
  return root;
}
