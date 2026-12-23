// Screen furniture for the downed state: vignette, bleed-out clock in place of health, who is coming, shout button, pick-up ring.
import { G, clamp, standing } from '../core/ctx.js';
import { el } from '../ui/settings.js';
import { icon } from '../ui/icons.js';
import { input, keyHint } from '../ui/input.js';
const E = {};
let built = false,
  api = null,
  txT = 0,
  shown = false,
  C = 2 * Math.PI * 44;
const set = (e, s) => {
    if (e._t !== s) e.textContent = e._t = s;
  },
  cls = (e, c, on) => {
    if (e['_' + c] !== !!on) e.classList.toggle(c, (e['_' + c] = !!on));
  };
export function buildDownedHud(downed) {
  api = downed;
  const H = document.getElementById('hud');
  if (!H) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = new URL('./downed.css', import.meta.url).href;
  document.head.append(l);
  E.H = H;
  E.w = el('div', 'dnw');
  E.v = el('div', 'dnv', E.w);
  H.prepend(E.w);
  // bleed-out clock: sits exactly where the health bar was
  E.b = el('div', 'dnb');
  H.querySelector('.bot').prepend(E.b);
  E.b.append(icon('heart', 15, '#ff7a14'));
  E.n = el('b', '', E.b, '35');
  E.u = el('span', '', E.b, 'Bleeding out');
  E.f = el('i', '', el('div', 'bar', E.b));
  const p = (E.p = el('div', 'dnp', H));
  E.t = el('b', 'tape', p, 'You are down');
  E.s = el('span', '', p, '');
  E.c = el('button', 'btn dnc', H);
  E.c.append(icon('helmet', 18));
  el('span', '', E.c, 'Call for help');
  E.k = el('kbd', '', E.c, 'G');
  E.c.addEventListener('pointerdown', e => {
    e.preventDefault();
    e.stopPropagation();
    api.call();
    txT = 0;
  });
  E.r = el(
    'div',
    'dnr',
    H,
    `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44"/><circle class="p" cx="50" cy="50" r="44" stroke-dasharray="${C}" stroke-dashoffset="${C}"/></svg>`,
  );
  E.rc = E.r.querySelector('.p');
  E.r.append(icon('plus', 22, '#f2ead9'));
  E.rt = el('span', '', E.r);
  built = true;
}
// the helmet cams stay clear of the dark: he needs them now to see who is coming
function window4() {
  let x0 = 1e9,
    y0 = 1e9,
    x1 = 0,
    y1 = 0;
  if (E.H.classList.contains('hcon'))
    for (const e of E.H.querySelectorAll('.hc')) {
      if (!e.offsetWidth) continue;
      x0 = Math.min(x0, e.offsetLeft);
      y0 = Math.min(y0, e.offsetTop);
      x1 = Math.max(x1, e.offsetLeft + e.offsetWidth);
      y1 = Math.max(y1, e.offsetTop + e.offsetHeight);
    }
  const c =
    x1 > x0 ? `polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,${x0}px ${y0}px,${x1}px ${y0}px,${x1}px ${y1}px,${x0}px ${y1}px,${x0}px ${y0}px)` : '';
  if (E.w._p !== c) E.w.style.clipPath = E.w._p = c;
}
// the man the player is picking up, or the man picking up the player
function pair(op) {
  if (op.downed) return op.dn.by ? op : null;
  if (G.player.busy !== 'revive') return null;
  for (const o of G.ops.list) if (o.downed && o.dn.by === op) return o;
  return null;
}
export function hudReset() {
  if (!built) return;
  cls(E.H, 'isdown', false);
  for (const e of [E.v, E.r, E.p, E.c]) cls(e, 'on', false);
  E.v.style.opacity = 0;
  shown = false;
}
export function hudUpdate(dt) {
  if (!built) return;
  const op = G.player.op,
    on = !!op?.downed && G.match.phase === 'action',
    lie = !!op?.downed && op.alive;
  cls(E.H, 'isdown', lie);
  cls(E.v, 'on', lie);
  const low = G.player.low;
  if (lie) {
    const k = clamp(op.bleed / op.dn.max, 0, 1),
      beat = Math.pow(Math.abs(Math.sin(G.time * (3.4 - k * 1.2))), 6);
    E.v.style.transform = `scale(${(0.86 + k * 0.42 - beat * 0.035).toFixed(3)})`;
    E.v.style.opacity = (low * (0.96 - k * 0.12)).toFixed(2);
    set(E.n, String(Math.ceil(op.bleed)));
    E.f.style.transform = `scaleX(${k.toFixed(3)})`;
    cls(E.b, 'late', op.bleed < 10);
  } else if (shown) E.v.style.opacity = 0;
  shown = lie;
  const q = on || G.player.busy === 'revive' ? pair(op) : null;
  cls(E.r, 'on', q);
  if (q) {
    E.rc.setAttribute('stroke-dashoffset', (C * (1 - q.dn.prog)).toFixed(1));
    set(E.rt, op.downed ? q.dn.by.name + ' has you' : input.touch ? '' : 'Picking up ' + q.name);
  }
  const panel = on && low > 0.6;
  cls(E.p, 'on', panel);
  if (!panel) cls(E.c, 'on', false);
  if (!panel || (txT -= dt) > 0) return;
  txT = 0.2;
  window4();
  const d = op.dn,
    who = d.claim && standing(d.claim) ? d.claim : null,
    wait = G.time - d.called < api.RULES.shoutEvery;
  set(E.t, d.by ? 'Hold on' : 'You are down');
  set(
    E.s,
    d.by
      ? ''
      : who
        ? `${who.name} is coming, ${Math.round(who.pos.distanceTo(op.pos))} m`
        : G.time - d.called < 1.2
          ? 'Shouting for help'
          : wait
            ? 'Nobody can get to you yet'
            : 'Crawl to cover or call a teammate',
  );
  cls(E.c, 'on', !d.by && !who);
  cls(E.c, 'wait', wait);
  set(E.k, input.touch ? '' : keyHint('gadget') || '');
}
