// Which key does what, said at the moment it helps: a short strip at the edge with what is possible right now, small caps on the parts of the HUD that
// have a key, and the whole list while H or F1 is held. Mouse and keyboard, or a pad with its own names. Settings: all, minimal, off.
import { G } from '../core/ctx.js';
import { settings } from '../ui/settings.js';
import { input, keyHint, PAD_KEYS, activeSlot } from '../ui/input.js';
const el = (c, p, h) => {
  const e = document.createElement('div');
  e.className = c;
  if (h != null) e.innerHTML = h;
  p?.append(e);
  return e;
};
let strip = null,
  sheet = null,
  rows = [],
  caps = [],
  t = 0,
  last = '',
  modeT = 0,
  lastGun = null,
  startT = 0;
const THROW = { frag: 'Throw frag', flash: 'Throw flash', smoke: 'Throw smoke', impact: 'Throw impact', c4: 'Throw C4' },
  PLACE = { breach: 'Place charge', hard: 'Place hard charge', mine: 'Place mine', wire: 'Lay wire', hammer: 'Swing hammer' };
/** what can he do right now: [key, words, minimal too] */
function now() {
  const P = G.player,
    M = G.match,
    k = keyHint,
    L = [],
    add = (key, text, min) => key && L.push([key, text, !!min]);
  if (G.replay?.active || G.plan?.open || !(M.phase === 'prep' || M.phase === 'action')) return L;
  if (G.wheel?.open) {
    if (input.device === 'mouse') add('1 to 8', 'Pick an order');
    add(k('orderWait'), 'Wait for my go');
    if (input.device === 'mouse') add(k('orderWho'), 'Who');
    add(input.device === 'pad' ? 'B' : 'ESC', 'Close');
    return L;
  }
  if (P.view === 'drone') {
    add(k('move'), 'Drive', 1);
    add(k('jump'), 'Jump');
    add(k('ping'), 'Ping');
    add(k('drone'), 'Back to your body', 1);
    return L;
  }
  if (!P.alive) {
    if (P.spectating) add(k('fire'), 'Next teammate', 1);
    add(k('scores'), 'Scores');
    return L;
  }
  if (P.downed) {
    add(k('move'), 'Crawl', 1);
    add(k('gadget'), 'Call for help', 1);
    add(k('fire'), 'Fire pistol');
    return L;
  }
  const g = G.gun,
    A = g.ammo,
    st = g.stats || {},
    s = activeSlot(),
    aimd = P.ads > 0.4;
  if (!P.safe) {
    if (s?.armed) add(k('gadget'), 'Set it off', 1);
    if (A.reserve > 0 && !g.busy && A.mag <= (st.mag || 30) * 0.4) add(k('reload'), 'Reload', 1);
    if (G.aim?.blocked) {
      add(k('shoulder'), 'Other shoulder', 1);
      add(k('lean'), 'Lean out', 1);
    }
  }
  if (G.wheel?.waiters?.length) add(k('go'), 'Go', 1);
  if (G.wheel?.can?.()) {
    const c = G.squad?.context?.();
    add('HOLD ' + k('orders'), c && c.kind !== 'none' && c.label ? 'Orders: ' + c.label : 'Orders');
  }
  if (P.safe) return L;
  if (s && s.count > 0 && !s.armed)
    add(k('gadget'), G.input.held.gadget && THROW[s.id] ? 'Let go to throw' : THROW[s.id] || PLACE[s.id] || 'Use ' + s.name);
  if ((G.gadgets.slots || []).filter(q => q.count > 0).length > 1 && !aimd) add(k('gadgetNext'), 'Other gadget');
  if (!G.aim?.blocked && (aimd || P.nearEdge)) {
    add(k('lean'), P.lean ? 'Stop leaning' : 'Lean');
    add(k('shoulder'), 'Other shoulder');
  }
  if (P.crouch > 0.5) add(k('crouch'), 'Stand up');
  if (modeT > 0 && (st.modes?.length || 0) > 1) add(k('mode'), 'Fire mode');
  if (g.altAmmo > 0 && aimd) add(k('alt'), 'Launcher');
  if (M.side === 'attack' && M.phase === 'action' && G.time - startT < 25 && G.gadgets.drone?.left > 0) add(k('drone'), 'Drone');
  if (st.light && aimd) add(k('light'), 'Light');
  return L;
}
const SHEET = [
  [
    'Move',
    [
      ['WASD', 'Move', 'STICK'],
      ['SHIFT', 'Sprint', 'L3'],
      ['C', 'Crouch', 'B'],
      ['SPACE', 'Jump, vault', 'A'],
      ['Q E', 'Lean left, right', 'LEFT RIGHT'],
      ['X', 'Other shoulder', 'L3 aiming'],
    ],
  ],
  [
    'Shoot',
    [
      ['LMB', 'Fire, hold to repeat', 'RT'],
      ['RMB', 'Aim', 'LT'],
      ['R', 'Reload', 'X'],
      ['1 2', 'Swap gun, or scroll', 'Y'],
      ['B', 'Fire mode'],
      ['I', 'Launcher'],
      ['L', 'Light'],
      ['V', 'Melee', 'R3'],
    ],
  ],
  [
    'Gear',
    [
      ['F', 'Pick up, reinforce, plant, revive', 'X'],
      ['G', 'Use gadget, set it off', 'LB'],
      ['Z', 'Other gadget', 'RB tap'],
      ['T', 'Drone', 'UP'],
      ['K', 'Loadout, first 20 s'],
    ],
  ],
  [
    'Squad',
    [
      ['HOLD Y', 'Orders wheel, or middle mouse', 'HOLD RB'],
      ['3 to 9', 'Direct orders'],
      ['U', 'Who gets the order'],
      ['O', 'Wait for my go', 'A in wheel'],
      ['N', 'Go', 'DOWN'],
      ['J', 'Ping'],
    ],
  ],
  [
    'Screen',
    [
      ['TAB', 'Scores', 'BACK'],
      ['M', 'Map'],
      ['H F1', 'This list'],
      ['ESC', 'Pause', 'START'],
    ],
  ],
];
const kbd = s =>
  s
    .replace('/', ' ')
    .split(' ')
    .map(x => (x === 'HOLD' ? '<em>Hold</em>' : /^[A-Z0-9]+$/.test(x) ? `<kbd>${x}</kbd>` : `<em>${x}</em>`))
    .join('');
function build() {
  const H = document.getElementById('hud');
  if (!H) return false;
  strip = el('t3keys', H);
  for (let i = 0; i < 6; i++) rows.push(el('t3k', strip, '<span></span><b></b>'));
  // caps on the parts of the HUD that have a key of their own
  for (const [sel, n] of [
    ['.wp .wl', 'swap'],
    ['.wp em', 'mode'],
    ['.clock', 'scores'],
    ['.mm,.mapw,.map', 'map'],
  ]) {
    const p = H.querySelector(sel);
    if (p) caps.push([el('t3cap', p), n]);
  }
  return true;
}
export const keys = {
  open: false,
  /** the whole list, while the key is down */
  sheet(on) {
    on = !!on && input.device !== 'touch' && G.match.phase !== 'menu';
    if (on === this.open) return;
    this.open = on;
    if (on) {
      sheet?.remove();
      const pad = input.device === 'pad';
      sheet = el(
        't3sheet',
        document.getElementById('hud'),
        SHEET.map(([h, r]) => {
          const L = r.filter(x => !pad || x[2]);
          return L.length ? `<section><h4>${h}</h4>${L.map(x => `<p><span>${kbd(pad ? x[2] : x[0])}</span>${x[1]}</p>`).join('')}</section>` : '';
        }).join(''),
      );
    } else {
      sheet?.remove();
      sheet = null;
    }
  },
  now,
  /** the replay's own row of keys, under its buttons */
  viewer(p) {
    if (input.device === 'touch' || (settings.keyHints || 'all') === 'off') return;
    const L =
      input.device === 'pad'
        ? []
        : [
            ['SPACE', 'Pause'],
            ['LEFT RIGHT', '3 seconds'],
            ['&lt; &gt;', 'Last, next event'],
            ['UP DOWN', 'Speed'],
            ['TAB', 'Next man'],
            ['1 2 3 4', 'Follow, helmet, eyes, free'],
            ['R', 'Edit'],
            ['ESC', 'Close'],
          ];
    if (L.length)
      el(
        't3rv',
        p,
        L.map(
          ([k, n]) =>
            `<span>${k
              .split(' ')
              .map(x => `<kbd>${x}</kbd>`)
              .join('')}<b>${n}</b></span>`,
        ).join(''),
      );
  },
  update(dt) {
    if (!strip && !build()) return;
    modeT -= dt;
    if (G.gun.spec !== lastGun) {
      lastGun = G.gun.spec;
      modeT = 6;
    }
    if (G.match.phase !== 'action') startT = G.time;
    if ((t -= dt) > 0) return;
    t = 0.12;
    const mode = settings.keyHints || 'all',
      show = mode !== 'off' && input.device !== 'touch';
    const root = document.documentElement.classList;
    root.toggle('kall', show && mode === 'all');
    const L = show && !this.open ? now().filter(r => mode === 'all' || r[2]) : [];
    if (show && mode === 'all' && L.length && L.length < 6 && input.device === 'mouse' && G.player.alive && !G.wheel?.open)
      L.push(['HOLD H', 'All keys']);
    const k = L.map(r => r[0] + r[1]).join('|') + mode;
    if (k !== last) {
      last = k;
      rows.forEach((e, i) => {
        const r = L[i];
        e.classList.toggle('on', !!r);
        if (r) {
          e.firstChild.innerHTML = kbd(r[0]);
          e.lastChild.textContent = r[1];
        }
      });
      for (const [e, n] of caps) e.innerHTML = kbd(keyHint(n) || '');
    }
  },
};
void PAD_KEYS;
