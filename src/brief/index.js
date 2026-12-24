// The first 20 seconds: the chief's situation report over the radio, the loadout button, the mark around the staging point.
// Later in the round he comes on the air a few times, one short line each.
import { G } from '../core/ctx.js';
import { el, M as UI } from '../ui/settings.js';
import { icon } from '../ui/icons.js';
import { chiefFace } from '../ui/art.js';
import { drawPlan } from '../ui/plan.js';
import { input, keyHint } from '../ui/input.js';
import { CHIEF, facts, report, memory, call } from './report.js';
import { edge } from './edge.js';
import { field } from './field.js';
import { voice } from './voice.js';
const CPS = 48;
let ui,
  root,
  E = {},
  beats = [],
  i = -1,
  n = 0, // letters out
  hold = 0,
  wait = 0,
  cps = CPS,
  mouth = -1,
  folding = 0,
  said = 0,
  saidAt = -99,
  ticks = 0,
  done = new Set();

export const brief = {
  open: false,
  loadoutOpen: false,
  chief: CHIEF,
  voice,
  log: null, // this round's report, to read again
  reset() {
    this.stop();
    memory.round();
  },
  update(dt) {
    edge.update(dt);
    const M = G.match,
      prep = M.phase === 'prep';
    if (M.phase === 'action') {
      if (++ticks % 6 === 0) memory.watch();
      radioTimes(M);
    }
    if (field.isOpen) {
      field.update(dt);
      if (!prep || !G.player.alive) field.close(true);
    }
    const kit = prep && !field.isOpen && !!G.player.op;
    if (E.kit._on !== kit) {
      E.kit._on = kit;
      E.kit.classList.toggle('on', kit);
      E.plan.classList.toggle('on', kit);
    }
    if (kit && E.key._d !== input.device) {
      E.key._d = input.device;
      E.key.textContent = input.touch ? '' : keyHint('loadout');
    }
    if (folding > 0 && (folding -= dt) <= 0) this.stop(false); // he may finish his sentence
    if (prep && ++ticks % 30 === 1) ui.classList.toggle('chf-tight', (UI.w - UI.sl - UI.sr) / (10 * UI.s) < 73);
    if (this.open && !folding) type(dt);
  },
  // the same words for the loadout screen's strip
  get line() {
    return this.open && beats[i] ? beats[i].text.slice(0, n | 0) : '';
  },
  skip() {
    if (!this.open) return;
    i >= beats.length - 1 ? this.stop() : next();
  },
  stop(hush = true) {
    this.open = false;
    folding = 0;
    if (hush) voice.stop();
    if (!root) return;
    root.classList.remove('on');
    ui.classList.remove('chf-on');
  },
  openLoadout() {
    if (field.isOpen || G.match.phase !== 'prep' || !G.player.op || G.paused || G.replay?.active) return;
    field.open();
  },
  closeLoadout() {
    field.close(true);
  },
  // the whole report again, for the pause screen
  page(p) {
    const L = this.log;
    if (!L) return;
    const c = el('canvas', 'chf-big', p);
    chiefFace(c, false);
    const t = el('div', 'chf-page scroll', p);
    el('h3', '', t).textContent = CHIEF.title;
    for (const b of L.beats) el('p', '', t).textContent = b.text;
    const pl = el('div', 'chf-pp', p),
      cv = el('canvas', '', pl);
    el('span', '', pl).textContent = caption(L);
    requestAnimationFrame(() => cv.isConnected && plan(cv, L));
  },
};
const LEVEL = { [-1]: 'Cellar', 0: 'Ground floor', 1: 'Upstairs' };
const caption = L => `${L.name}, ${(LEVEL[L.level] || '').toLowerCase()}`;
const plan = (cv, L) => drawPlan(cv, { mini: true, side: L.side, level: L.level, site: L.site, spawn: L.from });

function start() {
  const f = facts(),
    M = G.match;
  beats = report(f);
  brief.log = { beats, side: f.side, site: f.site, name: f.siteName, level: M.site?.level ?? 0, from: f.from, round: f.round };
  // read aloud it takes longer than to read: what does not fit is still there on the pause screen
  beats = voice.fit(beats, M.time - 1.6);
  i = -1;
  n = 0;
  wait = 0.9;
  folding = 0;
  brief.open = true;
  E.dots.textContent = '';
  for (const b of beats) el('i', '', E.dots)._b = b;
  E.text.textContent = '';
  root.classList.add('on');
  ui.classList.add('chf-on');
  E.cap.textContent = caption(brief.log);
  requestAnimationFrame(() => brief.log && plan(E.cv, brief.log));
  face(false);
}
function face(open) {
  if (mouth === +open) return;
  mouth = +open;
  chiefFace(E.face, open);
}
function next() {
  i++;
  n = 0;
  const left = beats.slice(i).reduce((s, b) => s + b.text.length / CPS, 0),
    k = beats.length - i;
  hold = G.plan?.open ? 1.5 : Math.max(0.7, Math.min(2.6, (G.match.time - 0.8 - left) / k)); // the whole report fits in what is left of the clock
  [...E.dots.children].forEach((d, q) => (d.className = q < i ? 'was' : q === i ? 'on' : ''));
  G.audio.play?.('squelch', { vol: 0.7 });
  const s = voice.say(beats[i].text)?.dur;
  cps = s ? Math.max(12, (beats[i].text.length / s) * 1.1) : CPS; // the words appear as he says them
  if (s) hold = 0.25;
}
function type(dt) {
  if (wait > 0) {
    if ((wait -= dt) <= 0) next();
    return;
  }
  const b = beats[i];
  if (!b) return brief.stop();
  if (n < b.text.length) {
    const a = n | 0;
    n = Math.min(b.text.length, n + dt * cps);
    if ((n | 0) !== a) E.text.textContent = b.text.slice(0, n | 0);
    face((G.time * 7) % 1 < 0.55);
    return;
  }
  face(voice.speaking && (G.time * 7) % 1 < 0.55);
  if (voice.speaking && hold < 0.35) return; // let him finish the sentence
  if ((hold -= dt) <= 0) i >= beats.length - 1 ? fold() : next();
}
function fold() {
  root.classList.remove('on');
  ui.classList.remove('chf-on');
  folding = 0.25;
}

// ------------------------------------------------------------------ on the air during the round: three times at most, never on top of each other
function onAir(kind, prio = 0) {
  if (done.has(kind) || G.replay?.active) return;
  if (!prio && (said >= 3 || G.time - saidAt < 9)) return;
  const t = call(kind);
  done.add(kind);
  if (!t) return;
  said++;
  saidAt = G.time;
  G.hud.callout(CHIEF.call, t, 'shield');
  ui.querySelector('.radio .rc:last-child')?.classList.add('chf-r');
  voice.say(t);
}
function radioTimes(M) {
  if (ticks % 12) return;
  if (M.mode === 'rescue') {
    if (M.time < 60 && M.time > 50) onAir('z_minute', 1);
    return;
  }
  if (M.time < 60 && M.time > 50 && M.plant.state !== 'planted') onAir('minute_' + M.side);
  let us = 0,
    them = 0;
  for (const o of G.ops.list) if (o.alive && !o.downed && !o.civ) o.team === M.side ? us++ : them++;
  if (us === 1 && G.player.alive && !G.player.downed && G.ops.list.length > 4) onAir('alone');
  else if (them === 1 && us > 1) onAir('one');
}

export function init() {
  G.brief = brief;
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = new URL('./brief.css', import.meta.url).href;
  document.head.append(css);
  ui = document.getElementById('ui');
  const menu = document.getElementById('menu');
  root = el('div', 'chf');
  ui.insertBefore(root, menu);
  E.face = el('canvas', 'chf-f', root);
  const t = el('div', 'chf-t', root),
    h = el('div', 'chf-h', t);
  el('b', '', h).textContent = CHIEF.title;
  E.dots = el('span', 'chf-d', h);
  E.text = el('p', '', t);
  const x = el('button', 'chf-x', root);
  x.textContent = 'Skip';
  x.setAttribute('aria-label', 'Skip the report');
  // answers on finger down, like every other control in play
  const down = (b, f) =>
    b.addEventListener('pointerdown', e => {
      e.preventDefault();
      e.stopPropagation();
      G.audio.play?.('click');
      f();
    });
  down(root, () => brief.skip());
  down(x, () => brief.stop());
  E.kit = el('button', 'chf-kit');
  E.kit.append(icon('swap', 18));
  el('span', '', E.kit).textContent = 'Loadout';
  E.key = el('kbd', '', E.kit);
  ui.insertBefore(E.kit, menu);
  E.kit.setAttribute('aria-label', 'Change loadout');
  down(E.kit, () => brief.openLoadout());
  E.plan = el('div', 'chf-plan');
  E.cv = el('canvas', '', E.plan);
  E.cap = el('span', '', E.plan);
  ui.insertBefore(E.plan, menu);
  face(false);
  field.build(ui, menu);
  addEventListener(
    'keydown',
    e => {
      if (e.repeat || G.replay?.active) return;
      if (field.isOpen && !G.paused) {
        if (e.code === 'Escape' || e.code === 'KeyK' || e.code === 'Enter') field.close(true);
        else if (e.code !== 'Tab') return;
        e.preventDefault();
        e.stopImmediatePropagation();
      } else if (e.code === 'KeyK' && G.match.phase === 'prep' && !G.paused && !G.menu.blocking) {
        e.preventDefault();
        brief.openLoadout();
      }
    },
    true,
  );
  G.on('phase', e => {
    if (e.phase === 'prep') {
      if (G.match.round <= 1) memory.reset();
      memory.round();
      said = 0;
      saidAt = -99;
      done.clear();
      start();
    } else {
      field.close(true);
      if (brief.open && e.phase === 'action') fold();
      else brief.stop();
    }
    if (e.phase === 'menu') {
      brief.log = null;
      edge.hide();
    }
  });
  G.on('roundEnd', e => memory.end(e));
  G.on('menu', n => n && n !== 'roundend' && voice.stop());
  G.on('planted', () => onAir('planted_' + G.match.side, 1));
  G.on('alarm', () => G.rescue.stage === 'in' && onAir('z_alarm', 1));
  G.on('freed', () => onAir('z_freed', 1));
  G.on('rideHere', () => onAir('z_ride', 1));
  G.on('hostageHurt', e => e.op.hp < 60 && onAir('z_hurt', 1));
  addEventListener('resize', () => setTimeout(() => brief.log && G.match.phase === 'prep' && plan(E.cv, brief.log), 300));
}
