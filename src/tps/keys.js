// Which key does what, said at the moment it helps: a short strip at the edge with what is possible right now, small caps on the parts of the HUD that
// have a key, and the whole list while H or F1 is held. Mouse and keyboard, or a pad with its own names. Settings: all, minimal, off.
import { G } from '../core/ctx.js';
import { settings } from '../ui/settings.js';
import { input, keyHint, activeSlot } from '../ui/input.js';
import { pad } from '../ui/pad.js';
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
  PLACE = { breach: 'Place charge', hard: 'Place hard charge', mine: 'Place mine', wire: 'Lay wire' };
/** what can he do right now: [key, words, minimal too] */
function now() {
  const P = G.player,
    M = G.match,
    k = keyHint,
    L = [],
    second = n => (input.device === 'pad' ? 'HOLD ' : '') + k(n), // on a pad these sit behind another job
    add = (key, text, min) => key && L.push([key, text, !!min]);
  if (G.replay?.active || !(M.phase === 'prep' || M.phase === 'action')) return L;
  if (G.wheel?.open) {
    if (input.device === 'mouse') add('1 to 8', 'Pick an order');
    if (input.device === 'pad') add('RIGHT STICK', 'Pick, let go to give it');
    add(k('orderWait'), 'Wait for my go');
    add(k('orderWho'), 'Who');
    if (input.device === 'pad') add(k('orderQuick'), 'The obvious one');
    add(input.device === 'pad' ? k('back') : 'ESC', 'Close');
    return L;
  }
  if (G.sandbox?.on && input.device === 'mouse') {
    const t = G.gun.slot === 'tool',
      h = G.sandbox.tool.held;
    add('TAB', 'Spawn menu', 1);
    if (!t) add('3', 'Spawn gun', 1);
    else if (h) add('LMB', 'Throw it', 1);
    else {
      add('HOLD RMB', 'Grab', 1);
      add('B', G.sandbox.tool.mode === 'place' ? 'Shoot it out instead' : 'Place it instead');
      add('X', 'Undo');
      add('R', 'Turn it');
    }
    add('T', G.sandbox.slow ? 'Normal time' : 'Slow time', 1);
    add('N', P.fly ? 'Stop flying' : 'Fly');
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
    if (P.spectating) add(input.device === 'pad' ? k('ok') : k('fire'), 'Next teammate', 1);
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
  }
  if (G.wheel?.waiters?.length) add(k('go'), 'Go', 1);
  if (G.wheel?.can?.()) {
    const c = G.squad?.context?.();
    add('HOLD ' + k('orders'), c && c.kind !== 'none' && c.label ? 'Orders: ' + c.label : 'Orders');
  }
  if (P.safe) {
    if (G.tablet?.up || G.tablet?.can) add(k('drone'), G.tablet.up ? 'Put the tablet away' : 'Thermal tablet', 1);
    if (M.phase === 'prep' && input.device === 'pad') add(k('loadout'), 'Loadout');
    return L;
  }
  if (s && s.count > 0 && !s.armed)
    add(k('gadget'), G.input.held.gadget && THROW[s.id] ? 'Let go to throw' : THROW[s.id] || PLACE[s.id] || 'Use ' + s.name);
  if ((G.gadgets.slots || []).filter(q => q.count > 0).length > 1 && !aimd) add(k('gadgetNext'), 'Other gadget');
  if (aimd || P.nearEdge) add(k('lean'), P.lean ? 'Stop leaning' : 'Lean');
  if (M.phase === 'prep' && input.device === 'pad') add(k('loadout'), 'Loadout');
  if (P.crouch > 0.5) add(k('crouch'), 'Stand up');
  if (modeT > 0 && (st.modes?.length || 0) > 1) add(second('mode'), 'Fire mode');
  if (g.altAmmo > 0 && aimd) add(second('alt'), 'Launcher');
  if (M.side === 'attack' && M.phase === 'action' && G.time - startT < 25 && G.gadgets.drone?.left > 0) add(k('drone'), 'Drone');
  if ((st.light || st.laser) && (aimd || (G.map?.night && G.time - startT < 25))) add(second('light'), 'Light, laser');
  return L;
}
const SHEET = [
  [
    'Move',
    [
      ['WASD', 'Move'],
      ['SHIFT', 'Sprint'],
      ['C', 'Crouch'],
      ['SPACE', 'Jump, vault'],
      ['Q E', 'Lean left, right'],
    ],
  ],
  [
    'Shoot',
    [
      ['LMB', 'Fire, hold to repeat'],
      ['RMB', 'Aim'],
      ['R', 'Reload'],
      ['1 2', 'Swap gun, or scroll'],
      ['B', 'Fire mode'],
      ['I', 'Launcher'],
      ['L', 'Light, laser'],
      ['V', 'Melee'],
      ['X', 'Look the gun over, or R with a full magazine'],
    ],
  ],
  [
    'Gear',
    [
      ['F', 'Pick up, reinforce, plant, revive'],
      ['G', 'Use gadget, set it off'],
      ['Z', 'Other gadget'],
      ['T', 'Thermal tablet, then drone'],
      ['K', 'Loadout, first 20 s'],
    ],
  ],
  [
    'Squad',
    [
      ['HOLD Y', 'Orders wheel, or middle mouse'],
      ['3 to 9', 'Direct orders'],
      ['U', 'Who gets the order'],
      ['O', 'Wait for my go'],
      ['N', 'Go'],
      ['J', 'Ping'],
    ],
  ],
  [
    'Screen',
    [
      ['TAB', 'Scores'],
      ['M', 'Map'],
      ['H F1', 'This list'],
      ['ESC', 'Pause'],
    ],
  ],
];
const kbd = s =>
  s
    .replace('/', ' ')
    .split(' ')
    .map(x => (x === 'HOLD' ? '<em>Hold</em>' : x === 'STICK' ? '<em>Stick</em>' : /^[^a-z]+$/.test(x) ? `<kbd>${x}</kbd>` : `<em>${x}</em>`))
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
// [mouse and keyboard, controller]
const ROWS = {
  viewer: [
    [
      ['SPACE', 'Pause'],
      ['LEFT RIGHT', '3 seconds'],
      ['&lt; &gt;', 'Last, next event'],
      ['UP DOWN', 'Speed'],
      ['TAB', 'Next man'],
      ['1 2 3 4', 'Follow, helmet, eyes, free'],
      ['R', 'Edit'],
      ['ESC', 'Close'],
    ],
    [
      ['A', 'Pause'],
      ['LEFT RIGHT', '3 seconds'],
      ['LT RT', 'Last, next kill'],
      ['UP DOWN', 'Speed'],
      ['LB RB', 'Man'],
      ['Y', 'Camera'],
      ['X', 'Edit'],
      ['R3', 'Bodycam'],
      ['VIEW', 'Hide'],
    ],
  ],
  editor: [
    [
      ['Space', 'Play'],
      ['C', 'Cut'],
      ['I O', 'Start, end here'],
      ['M', 'Slow motion'],
      ['B', 'Bodycam'],
      ['&lt; &gt;', 'One frame'],
      ['Tab', 'Next man'],
      ['1 2 3 4', 'Camera'],
      ['W A S D Q E', 'Fly'],
    ],
    [
      ['Y', 'Play'],
      ['LT RT', 'Run through'],
      ['X', 'Cut'],
      ['LB RB', 'Clip'],
      ['VIEW', 'Undo'],
      ['L3', 'Slow motion'],
      ['R3', 'Bodycam'],
      ['MENU', 'Export'],
      ['Right stick', 'Camera'],
      ['UP DOWN LEFT RIGHT', 'Buttons'],
      ['B', 'Back'],
    ],
  ],
};
let rv = null; // the row that is up
G.on('device', () => rv?.p.isConnected && keys.viewer(rv.p, rv.what));
export const keys = {
  open: false,
  /** the whole list, while the key is down */
  sheet(on) {
    on = !!on && input.device === 'mouse' && G.match.phase !== 'menu';
    if (on === this.open) return;
    this.open = on;
    if (on) {
      sheet?.remove();
      sheet = el(
        't3sheet',
        document.getElementById('hud'),
        SHEET.map(([h, r]) => `<section><h4>${h}</h4>${r.map(x => `<p><span>${kbd(x[0])}</span>${x[1]}</p>`).join('')}</section>`).join(''),
      );
    } else {
      sheet?.remove();
      sheet = null;
    }
  },
  now,
  /** the replay's own row of keys, under its buttons. what: viewer or editor */
  viewer(p, what = 'viewer') {
    rv = { p, what };
    p.querySelector(':scope>.t3rv')?.remove();
    if (input.device === 'touch' || (settings.keyHints || 'all') === 'off') return;
    const c = input.device === 'pad' ? x => pad.label(x) : x => x;
    el(
      't3rv',
      p,
      ROWS[what][input.device === 'pad' ? 1 : 0]
        .map(
          ([k, n]) =>
            `<span>${k
              .split(' ')
              .map(x => (/^[A-Z][a-z]+$/.test(x) && input.device === 'pad' ? `<em>${x}</em>` : `<kbd>${c(x)}</kbd>`))
              .join('')}<b>${n}</b></span>`,
        )
        .join(''),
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
    const k = L.map(r => r[0] + r[1]).join('|') + mode + input.device;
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
