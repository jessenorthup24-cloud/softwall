// Changing kit in the field. One screen, no paging: a saved loadout is one tap, a gun or a gadget is one or two. The clock at the top keeps
// running; when it ends the screen closes by itself with whatever was chosen. Nothing touches the match before it closes.
import { G } from '../core/ctx.js';
import { el, M } from '../ui/settings.js';
import { icon } from '../ui/icons.js';
import { gadgetIcon, input } from '../ui/input.js';
import { lo, saveLoadouts, defSpec, gstats, famName, famCls } from '../ui/loadouts.js';
import { gunPic } from '../ui/gunsmith.js';
import { chiefFace } from '../ui/art.js';
let root,
  E = {},
  D = null, // the draft
  was = '',
  slot = 'primary',
  token = 0;
const click = n => G.audio.play?.(n || 'click', { vol: 0.7 }),
  key = s =>
    s
      ? s.family +
        '|' +
        s.base +
        '|' +
        JSON.stringify(
          Object.entries(s.parts || {})
            .filter(q => q[1])
            .sort(),
        ) +
        '|' +
        (s.finish || 'factory')
      : '',
  secondary = f => (f.slot || (f.cls === 'pistol' ? 'secondary' : 'primary')) === 'secondary',
  same = d => key(d.primary) + key(d.secondary) + d.gadgets.join();
function press(b, f) {
  // a finger answers when it lifts (so the lists can be dragged), a mouse on click
  let at = null;
  b.addEventListener('pointerdown', e => {
    e.stopPropagation();
    at = e.pointerType === 'mouse' ? null : [e.clientX, e.clientY];
  });
  b.addEventListener('pointerup', e => {
    if (!at || Math.hypot(e.clientX - at[0], e.clientY - at[1]) > 14) return void (at = null);
    at = null;
    f();
  });
  b.addEventListener('click', e => {
    e.stopPropagation();
    if (e.pointerType === 'mouse' || (e.detail === 0 && !e.pointerType)) f();
  });
}
const matchSaved = () =>
  lo.list.findIndex(l => key(l.primary) === key(D.primary) && key(l.secondary) === key(D.secondary) && l[D.side].every(g => D.gadgets.includes(g)));
function take(i) {
  const l = lo.list[i],
    lock = D.gadgets.filter(g => G.gadgets.used(g));
  D.primary = l.primary;
  D.secondary = l.secondary;
  D.gadgets = [...lock, ...l[D.side].filter(g => !lock.includes(g))].slice(0, 2);
}
export const field = {
  isOpen: false,
  build(ui, before) {
    root = el('div', 'fld');
    ui.insertBefore(root, before);
    for (const t of ['pointerdown', 'mousedown', 'mouseup', 'touchstart', 'touchmove', 'click', 'wheel', 'contextmenu'])
      root.addEventListener(t, e => e.stopPropagation(), { passive: true });
    this.ui = ui;
  },
  open() {
    const m = G.match,
      c = m.cfg[m.side];
    D = { side: m.side, primary: c.primary, secondary: c.secondary, gadgets: G.gadgets.slots.map(s => s.id), look: c.look };
    was = same(D);
    slot = 'primary';
    this.isOpen = G.brief.loadoutOpen = true;
    input.releaseAll?.();
    input.toggles.ads = false;
    G.gadgets.cancel?.();
    if (document.pointerLockElement) document.exitPointerLock();
    this.ui.classList.add('fld-on');
    root.classList.add('on');
    draw();
  },
  close(apply) {
    if (!this.isOpen) return;
    this.isOpen = G.brief.loadoutOpen = false;
    this.ui.classList.remove('fld-on');
    root.classList.remove('on');
    root.textContent = '';
    E = {};
    if (apply && D && same(D) !== was) use(D);
    D = null;
    if (!G.paused && G.match.phase !== 'menu') input.requestLock?.();
  },
  update() {
    const s = Math.max(0, Math.ceil(G.match.time));
    if (E.t && E.t._s !== s) {
      E.t._s = s;
      E.t.textContent = '0:' + String(s).padStart(2, '0');
      E.t.classList.toggle('hurry', s <= 5);
    }
    const l = G.brief.line;
    if (E.l && E.l._s !== l) {
      E.l._s = l;
      E.l.textContent = l;
      E.c.style.visibility = l ? '' : 'hidden';
    }
  },
};
// ------------------------------------------------------------------ the change itself
async function use(d) {
  const m = G.match,
    P = G.player,
    tk = ++token,
    round = m.round,
    cfg = m.cfg,
    c = cfg?.[d.side];
  if (!c || !P.op) return;
  const guns = key(c.primary) !== key(d.primary) || key(c.secondary) !== key(d.secondary);
  d.gadgets = G.gadgets.swapSlots(d.gadgets, d.side);
  cfg[d.side] = { primary: d.primary, secondary: d.secondary, gadgets: d.gadgets, look: d.look };
  const i = lo.list.findIndex(
    l => key(l.primary) === key(d.primary) && key(l.secondary) === key(d.secondary) && l[d.side].join() === d.gadgets.join(),
  );
  if (i >= 0) lo[d.side] = i; // it is one of his saved ones: use that from now on
  lo.field[d.side] = i >= 0 ? null : cfg[d.side]; // otherwise a kit for the rest of this match
  if (i >= 0) saveLoadouts();
  G.emit('loadout', { side: d.side, guns });
  if (!guns) return;
  await G.arsenal.load?.([d.primary.family, d.secondary.family]).catch(() => {});
  const live = () => tk === token && m.round === round && m.cfg === cfg && P.op && P.alive && (m.phase === 'prep' || m.phase === 'action');
  if (!live()) return;
  const gun1 = m.hush(d.primary);
  await G.gun.setLoadout(gun1, m.hush(d.secondary)); // emits 'equip': the model others see and the recorder follow from there
  if (!live()) return;
  P.op.spec = gun1;
  P.op.stats = gstats(gun1);
}
// ------------------------------------------------------------------ screen
function draw() {
  root.textContent = '';
  const box = el('div', 'fld-in', root),
    g = el('div', 'fld-g', box);
  box.style.zoom = M.s0 ? M.s0 / M.s : 1; // the HUD size setting is for the match; here everything has to fit
  // saved loadouts
  const a = el('div', 'fld-s', g),
    now = matchSaved();
  lo.list.forEach((l, i) => {
    const b = el('button', 'fld-lo' + (i === now ? ' on' : ''), a);
    el('b', '', b).textContent = l.name;
    const w = el('div', '', b);
    w.append(gunPic(l.primary, 56, 19) || icon(famCls(l.primary), 14));
    for (const q of l[D.side]) w.append(icon(gadgetIcon(q), 15));
    press(b, () => {
      click('equip');
      take(i);
      warm();
      draw();
    });
  });
  // guns
  const c = el('div', 'fld-w', g),
    tabs = el('div', 'seg', c);
  for (const [k, t] of [
    ['primary', 'Primary'],
    ['secondary', 'Sidearm'],
  ]) {
    const b = el('button', k === slot ? 'on' : '', tabs);
    b.textContent = t;
    press(b, () => {
      click();
      slot = k;
      draw();
    });
  }
  const s = D[slot],
    st = gstats(s),
    big = el('div', 'fld-gun', c);
  big.append(gunPic(s, 190, 58) || icon(famCls(s), 48));
  const bi = el('div', '', big);
  el('b', '', bi).textContent = famName(s);
  const q = el('span', '', bi);
  q.textContent = [
    st.damage && Math.round(st.damage) + (st.pellets > 1 ? '×' + st.pellets : '') + ' damage',
    st.rpm && Math.round(st.rpm) + ' rpm',
    st.mag && st.mag + ' rounds',
  ]
    .filter(Boolean)
    .join(', ');
  const F = el('div', 'fld-r scroll', c);
  let on = null;
  for (const f of Object.values(G.arsenal.families || {})) {
    if (secondary(f) !== (slot === 'secondary')) continue;
    const b = el('button', 'fld-f' + (f.id === s.family || f === G.arsenal.families[s.family] ? ' on' : ''), F),
      id = f.id || Object.keys(G.arsenal.families).find(k => G.arsenal.families[k] === f),
      mine = lo.list.map(l => l[slot]).find(x => x?.family === id) || defSpec(id);
    b.append(gunPic(mine, 78, 26) || icon(f.cls, 22));
    el('span', '', b).textContent = f.name;
    if (id === s.family) on = b;
    press(b, () => {
      click('equip');
      if (id !== D[slot].family) D[slot] = mine;
      warm();
      draw();
    });
  }
  // builds of that gun: his own first, then the ones it comes with
  const B = el('div', 'fld-r fld-b scroll', c),
    fam = G.arsenal.families?.[s.family],
    seen = new Set();
  let on2 = null;
  for (const [n, x] of [
    ...lo.list.map(l => [l.name, l[slot]]).filter(x => x[1]?.family === s.family),
    ...(fam?.presets || []).map(p => [p.name, p.spec || p]),
  ]) {
    if (seen.has(key(x))) continue;
    seen.add(key(x));
    const b = el('button', key(x) === key(s) ? 'on' : '', B);
    b.textContent = n;
    if (key(x) === key(s)) on2 = b;
    press(b, () => {
      click('equip');
      D[slot] = x;
      draw();
    });
  }
  // gadgets
  const r = el('div', 'fld-k', g),
    G2 = el('div', 'fld-kg', r);
  let info = '';
  for (const d of Object.values(G.gadgets.defs || {})) {
    if (d.side !== D.side) continue;
    const has = D.gadgets.includes(d.id),
      lock = has && G.gadgets.used(d.id),
      b = el('button', 'fld-gb' + (has ? ' on' : '') + (lock ? ' lock' : ''), G2);
    b.append(icon(gadgetIcon(d.id), 22));
    el('span', '', b).textContent = d.name;
    if (lock) info = d.name + ' is already in use, so it stays.';
    press(b, () => {
      if (has) return;
      const L = D.gadgets.filter(x => G.gadgets.used(x)),
        free = D.gadgets.filter(x => !G.gadgets.used(x));
      if (L.length >= 2) return void G.hud.toast?.('Both gadgets are already in use', 'warn');
      click('equip');
      D.gadgets = [...L, ...(L.length ? [] : free.slice(-1)), d.id];
      draw();
      E.n.textContent = d.name + '. ' + d.desc;
    });
  }
  E.n = el('p', '', r);
  E.n.textContent = info || 'You carry two. Tap one to swap it in.';
  // the chief goes on talking; the clock runs
  const f = el('div', 'fld-ft', box);
  E.c = el('div', 'fld-c', f);
  chiefFace(el('canvas', '', E.c), false);
  E.l = el('span', '', E.c);
  E.t = el('b', 'fld-t', f);
  const ok = el('button', 'btn hot big', f);
  el('span', '', ok).textContent = 'Done';
  press(ok, () => {
    click();
    field.close(true);
  });
  field.update();
  if (on) F.scrollLeft = on.offsetLeft - F.clientWidth / 2 + on.offsetWidth / 2;
  if (on2) B.scrollLeft = on2.offsetLeft - B.clientWidth / 2 + on2.offsetWidth / 2;
}
// start loading the guns he looks at, so the swap is instant when the screen closes
function warm() {
  G.arsenal.load?.([D.primary.family, D.secondary.family])?.catch?.(() => {});
}
