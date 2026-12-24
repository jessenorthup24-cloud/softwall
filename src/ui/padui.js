// The controller outside of the round: a ring that walks over the buttons of every menu, a cursor on the whiteboard, and the replay's
// own controls. Runs once a frame before anything else, also while the match is paused. In the round input.js reads the pad itself.
import { G, clamp } from '../core/ctx.js';
import { el, M, settings } from './settings.js';
import { input, setDevice, ownDevice, PAD_ID } from './input.js';
import { menu } from './menu.js';
import { stand } from './stage.js';
import { pad, B } from './pad.js';
const RIGHT = 0,
  LEFT = 1,
  DOWN = 2,
  UP = 3;
let root,
  ring,
  cursor,
  note,
  bar,
  F = null, // the element the ring is on
  sig = null, // what it looked like, to find it again after a screen has redrawn itself
  screen = '', // the menu F belongs to
  where = '',
  noteT = 0,
  barT = 0,
  barK = '',
  dirWas = -1,
  dirT = 0,
  slid = 0, // a slider is being moved: tell it when that is over
  slideT = 0,
  heard = 0;
const left = new Map(), // the ring's last place on each screen
  tick = () => G.audio.play?.('tick', { vol: 0.3, rate: 1.15 });

// ------------------------------------------------------------------ where things are, in the interface's own pixels (it may be turned sideways)
const box = r => (M.sideways ? { x0: r.top, x1: r.bottom, y0: innerWidth - r.right, y1: innerWidth - r.left } : { x0: r.left, x1: r.right, y0: r.top, y1: r.bottom }),
  boxOf = e => box(e.getBoundingClientRect()),
  mid = b => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2],
  client = (x, y) => (M.sideways ? [innerWidth - y, x] : [x, y]),
  SCROLL = '.scroll,.edp,.edmenu,.edx-in',
  WHAT = 'button,input[type=range],video';
function seen(e) {
  if (e.disabled || e.classList.contains('off')) return false;
  const r = e.getBoundingClientRect();
  if (r.width < 3 || r.height < 3) return false;
  return getComputedStyle(e).visibility !== 'hidden';
}
const list = at => [...at.querySelectorAll(WHAT)].filter(seen);
// out of sight in a list that scrolls
function clipped(e) {
  const s = e.closest(SCROLL);
  if (!s) return false;
  const a = boxOf(e),
    b = boxOf(s),
    [x, y] = mid(a);
  return x < b.x0 - 2 || x > b.x1 + 2 || y < b.y0 - 2 || y > b.y1 + 2;
}
/** the closest thing in a direction. a: box to start from, L: [[box, thing, far]] */
export function nearest(a, L, d) {
  const flat = d < 2,
    sign = d === RIGHT || d === DOWN ? 1 : -1,
    [ax, ay] = mid(a);
  let best = null,
    bs = 1e9;
  for (const [b, e, far] of L) {
    const [bx, by] = mid(b),
      ahead = (flat ? bx - ax : by - ay) * sign;
    if (ahead < 4) continue;
    const gap = flat ? (sign > 0 ? b.x0 - a.x1 : a.x0 - b.x1) : sign > 0 ? b.y0 - a.y1 : a.y0 - b.y1,
      small = flat ? Math.min(a.x1 - a.x0, b.x1 - b.x0) : Math.min(a.y1 - a.y0, b.y1 - b.y0);
    if (gap < -0.5 * small) continue; // beside it, not beyond it
    const off = flat ? Math.max(b.y0 - a.y1, a.y0 - b.y1, 0) : Math.max(b.x0 - a.x1, a.x0 - b.x1, 0),
      mis = Math.abs(flat ? by - ay : bx - ax),
      s = Math.max(0, gap) + off * (flat ? 3 : 0.9) + mis * (flat ? 0.3 : 0.06) + (far ? 4000 : 0);
    if (s < bs) {
      bs = s;
      best = e;
    }
  }
  return best;
}

// ------------------------------------------------------------------ the ring
const sigOf = e => ({ t: e.textContent, a: e.getAttribute('aria-label'), c: e.classList[0] || '', n: e.tagName, b: boxOf(e) });
function focus(e, quiet) {
  if (e === F) return;
  F?.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
  F = e;
  if (!e) return;
  const s = e.closest(SCROLL);
  if (s && clipped(e)) {
    try {
      e.scrollIntoView({ block: 'center', inline: 'center' });
    } catch {}
  }
  sig = sigOf(e);
  left.set(screen, sig);
  e.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' })); // what a mouse resting on it would show
  if (!quiet) tick();
}
// the same button after a redraw: same words first, else whatever sits there now
function again(at, s) {
  const L = list(at);
  let best = null,
    bs = 1e9;
  for (const e of L) {
    const q = sigOf(e),
      d = Math.hypot(mid(q.b)[0] - mid(s.b)[0], mid(q.b)[1] - mid(s.b)[1]),
      v = d + (q.n === s.n && q.c === s.c && q.t === s.t && q.a === s.a ? 0 : 400) + (q.c !== s.c ? 200 : 0);
    if (v < bs) {
      bs = v;
      best = e;
    }
  }
  return best;
}
const FIRST = {
  title: '.btn.hot',
  setup: '.side.on',
  settings: '.set :is(button,input)',
  loadout: '.gc',
  gunsmith: '.cards .pc.on,.cards .pc',
  operators: '.opb.on,.opb',
  field: '.fld-lo.on,.fld-lo',
};
function first(at) {
  const L = list(at),
    q = FIRST[screen] && [...at.querySelectorAll(FIRST[screen])].find(e => L.includes(e));
  return (
    q || L.find(e => e.matches('.btn.hot')) || L.find(e => e.classList.contains('on')) || L.find(e => !e.classList.contains('bk')) || L[0] || null
  );
}
// d-pad or left stick as steps, repeating while held
function step(stick = true) {
  let d = pad.down(B.RIGHT) ? RIGHT : pad.down(B.LEFT) ? LEFT : pad.down(B.DOWN) ? DOWN : pad.down(B.UP) ? UP : -1;
  const L = pad.L;
  if (d < 0 && stick && L.m > (dirWas >= 0 ? 0.4 : 0.6)) d = Math.abs(L.x) > Math.abs(L.y) ? (L.x > 0 ? RIGHT : LEFT) : L.y > 0 ? DOWN : UP;
  if (d < 0) {
    dirWas = -1;
    return -1;
  }
  if (d !== dirWas) {
    dirWas = d;
    dirT = 0.36;
    step.n = 0;
    return d;
  }
  if ((dirT -= pad.dt) > 0) return -1;
  dirT = 0.1;
  step.n++;
  return d;
}
step.n = 0;
function slide(e, d) {
  const st = +e.step || 1,
    k = step.n > 12 ? 4 : step.n > 5 ? 2 : 1,
    v = clamp(+e.value + (d === RIGHT ? 1 : -1) * st * k, +e.min, +e.max);
  if (v === +e.value) return;
  e.value = v;
  e.dispatchEvent(new Event('input', { bubbles: true }));
  slid = e;
  slideT = 0.3;
}
function scroller(at) {
  const c = [F?.closest?.(SCROLL), ...at.querySelectorAll(SCROLL)];
  return c.find(s => s && (s.scrollHeight > s.clientHeight + 4 || s.scrollWidth > s.clientWidth + 4)) || null;
}
function scrollBy(at, x, y) {
  const s = scroller(at);
  if (!s) return;
  // a list that only runs sideways answers to both
  if (s.scrollHeight > s.clientHeight + 4) s.scrollTop += y;
  else s.scrollLeft += Math.abs(x) > Math.abs(y) ? x : y;
}
/** walk over what is in `at`. back: what B does */
function walk(at, back, tabs, stick = true) {
  if (F && (!F.isConnected || !at.contains(F) || !seen(F))) {
    const old = F.isConnected && !at.contains(F) ? null : sig;
    F = null;
    focus((old && again(at, old)) || first(at), true);
  }
  if (!F) {
    const s = left.get(screen);
    focus((s && again(at, s)) || first(at), true);
  }
  const d = step(stick);
  if (d >= 0) {
    if (F?.type === 'range' && d < 2) slide(F, d);
    else {
      const L = list(at),
        mine = F?.closest(SCROLL);
      const to = F && nearest(boxOf(F), L.filter(e => e !== F).map(e => [boxOf(e), e, clipped(e) && e.closest(SCROLL) !== mine]), d);
      if (to) focus(to);
      else scrollBy(at, d === RIGHT ? 90 * M.s : d === LEFT ? -90 * M.s : 0, d === DOWN ? 90 * M.s : d === UP ? -90 * M.s : 0);
    }
  }
  if (slid && (slideT -= pad.dt) <= 0) {
    slid.dispatchEvent(new Event('change', { bubbles: true }));
    slid = 0;
  }
  if (pad.hit(B.A) && F) press(F);
  else if (pad.hit(B.B)) {
    tick();
    back();
  } else if (tabs && (pad.hit(B.LB) || pad.hit(B.RB))) {
    const t = [...tabs.children].filter(seen),
      i = t.findIndex(e => e.classList.contains('on')),
      to = t[(i + (pad.hit(B.RB) ? 1 : -1) + t.length) % t.length];
    to?.click();
  }
}
function press(e) {
  if (e.tagName === 'VIDEO') return void (e.paused ? e.play()?.catch?.(() => {}) : e.pause());
  if (e.type === 'range') return;
  e.click();
}

// ------------------------------------------------------------------ menus
function menus() {
  const m = document.getElementById('menu'),
    over = m.querySelector('.gpick') || m.querySelector('.pwi'),
    at = over || m,
    q = s => at.querySelector(s),
    name = (over ? '+' : '') + menu.screen;
  if (name !== screen) {
    screen = name;
    F = null;
    legend();
  }
  // the right stick turns whatever can be turned, else it scrolls
  const R = pad.R,
    dt = pad.dt;
  if (menu.screen === 'gunsmith' && !over) {
    const V = G.arsenal.preview;
    if (R.m) V?.rotate?.(R.x * dt * 2.8, R.y * dt * 1.7);
    const z = pad.pull(B.RT) - pad.pull(B.LT);
    if (Math.abs(z) > 0.1) V?.zoom?.(1 + z * dt * 1.4);
  } else if (menu.screen === 'operators') {
    if (R.m) stand.rotate(R.x * dt * 3);
  } else if (R.m) {
    if (!menu.feel?.(R, dt)) scrollBy(at, R.x * 900 * M.s * dt, R.y * 900 * M.s * dt);
  } else menu.feel?.(null, dt);
  if (pad.hit(B.Y)) q('.wr')?.click();
  if (pad.hit(B.MENU)) {
    if (menu.screen === 'pause') return void menu.resume();
    const b = q('.btn.hot.big:not(:disabled)');
    if (b && !over) return void b.click();
  }
  walk(
    at,
    () => {
      const b = over && !q('.bk') ? q('button') : q('.bk');
      if (b) b.click();
      else if (menu.screen !== 'redeploy') menu.escape();
    },
    q('.tabs') || q('.fams') || q('.tray .tt .seg') || q('.mh .seg'),
  );
}
function loadout() {
  const at = document.querySelector('.fld');
  if (screen !== 'field') {
    screen = 'field';
    F = null;
    legend();
  }
  if (pad.hit(B.VIEW) || pad.hit(B.MENU)) return void G.brief.closeLoadout();
  if (pad.R.m) scrollBy(at, pad.R.x * 900 * M.s * pad.dt, pad.R.y * 900 * M.s * pad.dt);
  walk(at, () => G.brief.closeLoadout(), at.querySelector('.seg'));
}

// ------------------------------------------------------------------ the whiteboard: a cursor for the pen, steps for the buttons
const C = { x: 0, y: 0, on: false, down: null, btn: null, vx: 0, vy: 0, far: 0 };
function send(type, to) {
  const [x, y] = client(C.x, C.y);
  to.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId: PAD_ID,
      pointerType: 'mouse',
      isPrimary: true,
      button: 0,
      buttons: type === 'pointerup' || type === 'pointercancel' ? 0 : 1,
      clientX: x,
      clientY: y,
    }),
  );
}
const under = () => {
  const e = document.elementFromPoint(...client(C.x, C.y));
  return e && root.contains(e) ? e : null;
};
function board() {
  const p = document.getElementById('plan'),
    b = G.plan.board,
    L = pad.L,
    dt = pad.dt;
  if (screen !== 'board') {
    screen = 'board';
    F = null;
    legend();
    const s = b.spots()[0];
    [C.x, C.y] = s || [M.w / 2, M.h / 2];
    C.down = C.btn = null;
  }
  const spots = b.spots();
  // slow for the pen, quicker for the way between
  if (L.m) {
    const v = (C.down ? 300 : 560) * M.s * L.m * L.m * dt;
    C.x += (L.x / L.m) * v;
    C.y += (L.y / L.m) * v;
  } else if (!C.down && !C.btn) {
    // at rest next to a man, a stop or a dot: it settles on it
    for (const [x, y] of spots) {
      const d = Math.hypot(x - C.x, y - C.y);
      if (d < 20 * M.s && d > 0.5) {
        const k = 1 - Math.exp(-14 * dt);
        C.x += (x - C.x) * k;
        C.y += (y - C.y) * k;
        break;
      }
    }
  }
  C.x = clamp(C.x, 4, M.w - 4);
  C.y = clamp(C.y, 4, M.h - 4);
  if (C.down) {
    if (L.m) send('pointermove', C.down);
    if (pad.hit(B.B)) {
      send('pointercancel', C.down);
      C.down = null;
    } else if (!pad.down(B.A)) {
      send('pointerup', C.down);
      C.down = null;
    }
    return hover(null);
  }
  // steps: over the picker when it is open, else over the buttons and what is on the board
  const d = step(false),
    pick = p.querySelector('.pick.on');
  if (d >= 0) {
    const T = list(pick || p).map(e => [boxOf(e), boxOf(e)]);
    if (!pick) for (const [x, y] of spots) T.push([{ x0: x - 9, x1: x + 9, y0: y - 9, y1: y + 9 }, { x0: x, x1: x, y0: y, y1: y }]);
    const at = under()?.closest('button'),
      from = at && at.contains?.(under()) ? boxOf(at) : { x0: C.x - 2, x1: C.x + 2, y0: C.y - 2, y1: C.y + 2 };
    let to = nearest(from, T, d);
    if (!to && pick) to = T[0]?.[1]; // coming from outside of it
    if (to) {
      [C.x, C.y] = mid(to);
      tick();
    }
  }
  const e = under(),
    btn = e?.closest('button');
  hover(btn && !btn.disabled ? btn : null);
  if (pad.hit(B.A) && e) {
    if (btn) {
      C.btn = btn;
      send('pointerdown', btn);
    } else {
      send('pointerdown', e);
      C.down = p.contains(e) ? e : null;
    }
  }
  if (C.btn && !pad.down(B.A)) {
    if (C.btn.isConnected) {
      send('pointerup', C.btn);
      if (C.btn === btn) C.btn.click();
    }
    C.btn = null;
  }
  if (!G.plan.open || G.paused || G.brief?.loadoutOpen) return;
  const key = k => b.key(k),
    zoom = pad.R.y;
  if (pad.R.m > 0.2 && Math.abs(zoom) > 0.2) b.zoom(C.x, C.y, 1 - zoom * dt * 1.8);
  // the board moves along when the cursor pushes against its edge
  if (L.m) b.push(C.x, C.y, L.x * 420 * M.s * dt, L.y * 420 * M.s * dt);
  if (pad.hit(B.B)) pick ? pick.querySelector('.px')?.click() : G.brief?.open && G.brief.stop();
  else if (pad.hit(B.X)) key('Z');
  else if (pad.hit(B.Y)) key('Enter');
  else if (pad.hit(B.VIEW)) key('K');
  else if (pad.hit(B.MENU)) menu.pause();
  else if (pad.hit(B.LB) || pad.hit(B.RB)) b.man(pad.hit(B.RB) ? 1 : -1);
  else if (pad.hit(B.LT) || pad.hit(B.RT)) key(pad.hit(B.RT) ? 'E' : 'Q');
}
function hover(e) {
  if (F !== e) F = e;
}

// ------------------------------------------------------------------ replays
function viewer(v) {
  const R = pad.R,
    L = pad.L,
    dt = pad.dt,
    free = v.mode === 'free',
    key = c => v.key({ code: c }, true);
  if (R.m) v.turn(R.x * R.m * 620 * dt * settings.padSens, R.y * R.m * 420 * dt * settings.padSens * (settings.invert ? -1 : 1));
  v.hand = !!R.m;
  v.stick.x = free ? L.x : 0;
  v.stick.y = free ? L.y : 0;
  v.lift = free ? pad.pull(B.RT) - pad.pull(B.LT) : 0;
  v.fast = free && pad.down(B.L3);
  if (!free && Math.abs(L.y) > 0.2) v.dist = clamp(v.dist * (1 + L.y * dt * 1.6), 1.2, 9);
  const d = step(false);
  if (d === LEFT || d === RIGHT) key(d === LEFT ? 'ArrowLeft' : 'ArrowRight');
  else if ((d === UP || d === DOWN) && !step.n) key(d === UP ? 'ArrowUp' : 'ArrowDown');
  if (pad.hit(B.A)) key('Space');
  else if (pad.hit(B.B)) v.root.classList.contains('bare') ? v.root.classList.remove('bare') : v.exit();
  else if (pad.hit(B.X)) v.onEdit && v.edit();
  else if (pad.hit(B.Y)) {
    const m = ['follow', 'helmet', 'eyes', 'free'];
    key('Digit' + (((m.indexOf(v.mode) + 1) % 4) + 1));
  } else if (pad.hit(B.LB) || pad.hit(B.RB)) v.next(pad.hit(B.RB) ? 1 : -1);
  else if (!free && (pad.hit(B.LT) || pad.hit(B.RT))) v.jump(pad.hit(B.RT) ? 1 : -1);
  else if (pad.hit(B.VIEW)) v.root.classList.toggle('bare');
  else if (pad.hit(B.R3)) v.bodycam.click();
  else if (!free && pad.hit(B.L3)) v.outlines.click();
}
let scrub = false;
function editor(d) {
  const R = pad.R,
    L = pad.L,
    dt = pad.dt,
    X = d.box;
  if (X.open) {
    place('export');
    return walk(X.el, () => (X.job ? X.cancel() : X.hide()), null);
  }
  if (d.menu) {
    place('edmenu');
    return walk(d.menu, () => d.pop(), null);
  }
  place('editor');
  const free = d.mode === 'free';
  if (R.m) {
    d.turn(R.x * R.m * 620 * dt * settings.padSens, R.y * R.m * 420 * dt * settings.padSens * (settings.invert ? -1 : 1));
    d.held = true;
  } else if (d.held) {
    d.held = false;
    if (d.touched) d.settleCam();
  }
  d.stick = free ? [L.x, L.y] : [0, 0];
  d.fast = free && pad.down(B.L3);
  if (!free && Math.abs(L.y) > 0.2) d.near(1 + L.y * dt * 1.6);
  // the triggers run through the film, and the left stick too when it has nothing to fly
  let s = pad.pull(B.RT) - pad.pull(B.LT);
  if (Math.abs(s) < 0.1) s = !free && Math.abs(L.x) > 0.25 && Math.abs(L.x) > Math.abs(L.y) ? L.x : 0;
  if (s) {
    d.toggle(false);
    d.go((d.want?.x ?? d.f.x) + s * Math.abs(s) * 7 * dt, false);
    scrub = d.scrubbing = true;
  } else if (scrub) {
    scrub = d.scrubbing = false;
    d.go(d.want?.x ?? d.f.x);
  }
  if (pad.hit(B.X)) d.cut();
  else if (pad.hit(B.Y)) d.toggle();
  else if (pad.hit(B.VIEW)) d.undo();
  else if (pad.hit(B.MENU)) d.export();
  else if (pad.hit(B.R3)) d.bodyMenu();
  else if (!free && pad.hit(B.L3)) d.slowMenu();
  else if (pad.hit(B.LB) || pad.hit(B.RB)) d.clip(pad.hit(B.RB) ? 1 : -1);
  else walk(d.root, () => d.exit(), null, false);
}
function place(n) {
  if (screen === n) return;
  screen = n;
  F = null;
  legend();
}

// ------------------------------------------------------------------ what is up right now
function context() {
  const r = G.replay;
  if (document.getElementById('ui').classList.contains('portrait')) return ['turn', () => pad.hit(B.A) && document.querySelector('#rotate button').click()];
  if (r?.active) {
    const s = r.show;
    if (r.mode === 'killcam')
      return [
        'killcam',
        () => {
          if (r.age() > 350 && [B.A, B.B, B.X, B.Y, B.MENU].some(pad.hit)) r.skip();
        },
      ];
    return s?.box ? ['editor', () => editor(s)] : ['viewer', () => (place('viewer'), viewer(s))];
  }
  if (menu.blocking) return ['menu', menus];
  if (G.match.phase === 'menu') return ['none', () => {}];
  if (G.brief?.loadoutOpen) return ['field', loadout];
  if (G.plan?.open) return ['board', board];
  return ['play', play];
}
function play() {
  screen = '';
  if (menu.screen === 'roundend' && pad.hit(B.Y)) {
    const b = document.querySelector('#menu .wr');
    if (b) {
      b.click();
      return pad.eat();
    }
  }
  pad.play = true;
}
/** real: seconds since the last one */
export function frame(real) {
  if (noteT > 0 && (noteT -= real) <= 0) note.classList.remove('on');
  if (barT > 0 && (barT -= real) <= 0) bar.classList.remove('on');
  const there = pad.poll(real);
  let woke = false;
  if (there && pad.live && input.device !== 'pad') {
    setDevice('pad');
    woke = true;
  }
  if (!there || input.device !== 'pad') {
    if (where) {
      where = '';
      screen = '';
      F = null;
      if (C.down) {
        send('pointercancel', C.down);
        C.down = null;
      }
      show(false);
    }
    return;
  }
  if (pad.live) sound();
  const [n, f] = context();
  if (n !== where) {
    where = n;
    if (C.down) {
      send('pointercancel', C.down);
      C.down = null;
    }
    // what is still held belongs to the screen before. The press that wakes the pad up only shows where the ring is, except in the round
    if (!(woke && n === 'play')) pad.hush();
    if (n === 'play') {
      screen = '';
      legend();
    }
  }
  f();
  if (n !== 'play') pad.eat();
  show(true);
}
// the ring and the cursor, where they belong this frame
function show(on) {
  const r = on && F && F.isConnected && where !== 'play' && where !== 'viewer' ? boxOf(F) : null;
  ring.classList.toggle('on', !!r);
  if (r) {
    const g = 3 * M.s,
      t = `translate(${(r.x0 - g).toFixed(1)}px,${(r.y0 - g).toFixed(1)}px)`,
      w = (r.x1 - r.x0 + 2 * g).toFixed(1) + 'px',
      h = (r.y1 - r.y0 + 2 * g).toFixed(1) + 'px';
    if (ring._k !== t + w + h) {
      ring._k = t + w + h;
      ring.style.transform = t;
      ring.style.width = w;
      ring.style.height = h;
    }
  }
  const c = on && where === 'board' && G.plan?.open;
  cursor.classList.toggle('on', !!c);
  if (c) {
    cursor.classList.toggle('dn', !!C.down);
    cursor.style.transform = `translate(${C.x.toFixed(1)}px,${C.y.toFixed(1)}px)`;
  }
}
// browsers keep a page silent until it is touched once. A pad counts in some and not in others
function sound() {
  if (heard > 40) return;
  G.audio.unlock?.();
  if (G.audio.running || !settings.volume) heard = 99;
  else if (++heard === 40) say('Click or tap the screen once to hear the game');
}

// ------------------------------------------------------------------ words
export function say(t, s = 4) {
  note.textContent = t;
  note.classList.add('on');
  noteT = s;
}
const LEGEND = {
  gunsmith: [['LB RB', 'Builds, finish, parts'], ['RIGHT STICK', 'Turn'], ['LT RT', 'Zoom'], ['B', 'Back']],
  settings: [['LB RB', 'Tabs'], ['LEFT RIGHT', 'Change'], ['B', 'Back']],
  loadout: [['LB RB', 'Loadouts'], ['A', 'Pick'], ['B', 'Back']],
  operators: [['LB RB', 'Side'], ['RIGHT STICK', 'Turn'], ['B', 'Back']],
  field: [['LB RB', 'Primary, sidearm'], ['A', 'Pick'], ['B', 'Done']],
  setup: [['A', 'Pick'], ['MENU', 'Next'], ['B', 'Back']],
  deploy: [['A', 'Pick'], ['MENU', 'Start'], ['B', 'Back']],
  redeploy: [['A', 'Pick'], ['Y', 'Watch replay']],
  title: [['A', 'Pick']],
  editor: [['LT RT', 'Run through'], ['X', 'Cut'], ['Y', 'Play'], ['LB RB', 'Clip'], ['RIGHT STICK', 'Camera'], ['VIEW', 'Undo'], ['MENU', 'Export'], ['B', 'Back']],
};
const cap = k =>
  /STICK/.test(k)
    ? `<em>${k[0] + k.slice(1).toLowerCase()}</em>`
    : k
        .split(' ')
        .map(x => `<kbd>${pad.label(x)}</kbd>`)
        .join('');
function legend() {
  const L = settings.keyHints === 'off' ? null : LEGEND[screen],
    k = L ? screen + pad.kind : '';
  if (k === barK && barT > 0) return;
  barK = k;
  bar.classList.toggle('on', !!L);
  if (!L) return;
  bar.innerHTML = L.map(([c, t]) => `<span>${cap(c)}<b>${t}</b></span>`).join('');
  bar.className = 'on ' + screen;
  barT = 7;
}
export function buildPadUI(ui) {
  root = ui;
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = new URL('./pad.css', import.meta.url).href;
  document.head.append(css);
  ring = el('div', '', ui);
  ring.id = 'padring';
  cursor = el('div', '', ui, '<i></i>');
  cursor.id = 'padcur';
  bar = el('div', '', ui);
  bar.id = 'padbar';
  note = el('div', '', ui);
  note.id = 'padnote';
  note.setAttribute('role', 'status');
  G.on('pad', e => {
    if (e.on) return say(pad.name + ' connected');
    const mine = input.device === 'pad';
    say('Controller disconnected');
    if (!mine) return;
    setDevice(ownDevice());
    // nobody should be shot because a battery ran out
    if (!menu.blocking && !G.replay?.active && ['prep', 'action'].includes(G.match.phase)) menu.pause();
  });
  G.on('settings', () => (barK = ''));
  G.pad.frame = frame;
  G.pad.say = say;
}
