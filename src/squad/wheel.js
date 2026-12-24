// The orders wheel. Everything it knows comes from G.squad (context, options, issue); everything it does ends in G.squad.issue().
// Touch: press Orders, slide, let go. A tap leaves it open for tapping. Keys and pad steer the same wheel.
import * as THREE from 'three';
import { G, clamp, rng } from '../core/ctx.js';
import { el, M, settings, buzz } from '../ui/settings.js';
import { icon, iconPic, hasIcon, setIcon } from '../ui/icons.js';
import { input, keyHint } from '../ui/input.js';
// sizes in layout units (1 = 1 css px on an 844x390 phone)
const HUB = 43,
  T0 = 46,
  T1 = 66,
  S0 = 69,
  S1 = 125,
  O0 = 129,
  O1 = 171,
  BOX = 182,
  PICK = 20, // thumb travel that picks a slice
  OUT = 56, // and that reaches the outer ring
  BACK = 42,
  TAP = 230, // ms: shorter than this and barely moved leaves the wheel open
  IDLE = 7000,
  TAU = Math.PI * 2;
const PAPER = '#f2ead9',
  INK = '#1b1712',
  OR = '#ff7a14',
  GROUPS = [
    { id: 'all', name: 'All', c: '#cfc5b1', a: -Math.PI / 2 },
    { id: 'blue', name: 'Blue', c: '#63aef2', a: Math.PI / 6 },
    { id: 'red', name: 'Red', c: '#ff6a55', a: Math.PI * (5 / 6) },
  ],
  KIND = { mate: 'helmet', enemy: 'target', plant: 'bomb', none: 'floor' };
const now = () => performance.now(),
  norm = a => ((((a + Math.PI) % TAU) + TAU) % TAU) - Math.PI,
  sq = () => G.squad;
let root,
  cv,
  g,
  grab,
  chip,
  tag,
  desk,
  mode = '',
  ctx = null,
  opts = [],
  hot = -1, // slice
  sub = -1, // entry of its outer ring
  ring = false, // outer ring in use
  hotAt = 0,
  openAt = 0,
  touchAt = 0, // last sign of life, for the idle close
  dx = 0,
  dy = 0,
  moved = 0,
  dirty = false,
  optT = 0,
  cx = 0,
  cy = 0,
  thumb = null, // pointer working on the open wheel
  sent = null, // the last order, shown on the target for a moment
  lastR = 0,
  why = '',
  obv = null,
  extra = null,
  job,
  seen = '',
  obvT = 0;

const usable = () => typeof sq()?.options === 'function' && typeof sq()?.context === 'function' && !sq().stub;
// may the player give orders right now?
function can() {
  const p = G.match.phase;
  return (
    (p === 'prep' || p === 'action') &&
    usable() &&
    !G.plan?.open &&
    !G.paused &&
    !G.menu?.blocking &&
    !G.replay?.active &&
    !G.brief?.loadoutOpen &&
    G.player.alive &&
    !G.player.downed &&
    G.player.view !== 'drone' &&
    (sq().mates?.().length || 0) > 0
  );
}
const groupOf = id => sq().groups?.find(q => q.id === id),
  groupName = () => groupOf(sq().sel)?.name || 'Everyone';
function look() {
  let c = null;
  try {
    c = sq().context();
  } catch (e) {
    if (!wheel.err) console.error('[orders]', (wheel.err = e));
  }
  if (!c || Array.isArray(c)) return { kind: 'none', label: '' };
  return { ...c, point: c.point?.clone?.() || c.point, normal: c.normal?.clone?.() || c.normal }; // the squad side may reuse its object
}
const list = c => {
  try {
    return sq().options(c, sq().sel) || [];
  } catch (e) {
    if (!wheel.err) console.error('[orders]', (wheel.err = e));
    return [];
  }
};
// Eight places on the wheel, always the same. A ninth order is the job of the moment (plant, disarm, pick him up) and gets a tag of its own.
function take(L) {
  opts = L.slice(0, 8);
  extra = L[8] && L[8].ok !== false ? L[8] : null;
  if (job._t !== (extra?.label || '')) {
    job._t = extra?.label || '';
    job.lastChild.textContent = job._t;
    if (extra) setIcon(job.firstChild, nameOf(extra), INK, { mono: true });
  }
  job.classList.toggle('on', !!extra);
}
// the order most people would give for a target
const WANT = {
  door: ['stack', 'breach', 'clear'],
  window: ['stack', 'cover', 'breach'],
  hatch: ['breach', 'stack'],
  wall: ['breach', 'fortify', 'move'],
  floor: ['move'],
  enemy: ['cover', 'flash', 'clear'],
  mate: ['revive', 'follow'],
  plant: ['plant', 'disarm'],
  none: ['follow'],
};
// the hostage right in front of him: that is who he means
const kid = c => c.op?.civ;
function obvious(c, L) {
  const j = L[8];
  if (j && j.ok !== false && (j.id === 'disarm' || kid(c) || /^(plant|floor|mate|none)$/.test(c.kind))) return j;
  for (const id of [...(WANT[c.kind] || []), 'follow']) {
    const o = L.find(q => q?.id === id) || L.flatMap(q => q?.sub || []).find(q => q.id === id);
    if (o && o.ok !== false) return o;
  }
  return null;
}
function begin(m) {
  if (!can()) return false;
  if (wheel.open) close(true);
  ctx = look();
  take(list(ctx));
  if (!opts.length) return false;
  mode = m;
  hot = sub = -1;
  ring = false;
  dx = dy = moved = 0;
  why = '';
  wheel.open = true;
  wheel.mode = m;
  openAt = touchAt = now();
  optT = 0;
  place();
  root.className = 'owh on ' + (m === 'hold' || m === 'tap' ? m : 'aimed');
  root.parentNode.classList.add('wheeling');
  paintChip();
  dirty = true;
  draw();
  sent = null;
  G.audio.play?.('tick', { vol: 0.7 });
  return true;
}
function close(quiet) {
  if (!wheel.open) return;
  wheel.open = false;
  wheel.mode = mode = '';
  thumb = null;
  root.className = 'owh';
  root.parentNode.classList.remove('wheeling');
  if (!quiet) G.audio.play?.('back', { vol: 0.5 });
}
function place() {
  const s = M.s,
    L = settings.layoutPreset === 'left',
    b = input.spot?.('orders'),
    y = clamp(M.h / 2 + 17 * s, M.st + O1 * s * 0.92, M.h - M.sb * 0.6 - S1 * s - 4 * s);
  let x = M.w / 2 + (L ? 124 : -124) * s; // beside the crosshair: what the order is about stays in sight
  // never under the thumb that opened it
  if (b && (mode === 'hold' || mode === 'tap') && Math.hypot(b.x - x, b.y - y) < (S1 + 26) * s)
    x = b.x < M.w / 2 ? b.x + (S1 + 40) * s : b.x - (S1 + 40) * s;
  cx = x;
  cy = y;
  const z = BOX * s;
  root.style.left = x - z + 'px';
  root.style.top = y - z + 'px';
  root.style.width = root.style.height = 2 * z + 'px';
  grab.style.width = grab.style.height = 2 * S1 * s + 'px';
  chip.style.left = chip.style.right = 'auto';
  if (L) chip.style.right = (BOX + 150) * s + 'px';
  else chip.style.left = (BOX + 150) * s + 'px';
  chip.style.top = (BOX + 92) * s + 'px';
  job.style.left = chip.style.left;
  job.style.right = chip.style.right;
  job.style.top = (BOX - 128) * s + 'px';
  const d = Math.min(2.5, devicePixelRatio || 1),
    n = Math.round(2 * z * d);
  if (cv.width !== n) cv.width = cv.height = n;
}
// ------------------------------------------------------------------ steering
const angOf = i => -Math.PI / 2 + (i * TAU) / opts.length;
const fan = o => {
  const n = o?.sub?.length || 0;
  return n ? Math.min(0.5, 2.6 / n) : 0; // width of one outer slice
};
const subAng = (i, k) => angOf(i) + (k - (opts[i].sub.length - 1) / 2) * fan(opts[i]);
// a = direction, d = distance in layout units (as on the wheel's own scale of thumb travel)
function steer(a, d, slow) {
  const t = now(),
    ph = hot,
    ps = sub;
  touchAt = t;
  if (d < PICK) {
    hot = sub = -1;
    ring = false;
  } else {
    const o = opts[hot];
    if (ring && o?.sub) {
      const w = fan(o),
        off = norm(a - angOf(hot));
      if (d < BACK || Math.abs(off) > (w * o.sub.length) / 2 + 0.3) ring = false;
      else sub = clamp(Math.floor(off / w + o.sub.length / 2), 0, o.sub.length - 1);
    }
    if (!ring) {
      sub = -1;
      const w = TAU / opts.length;
      // stay on a slice until the thumb is clearly on the next one
      if (hot < 0 || Math.abs(norm(a - angOf(hot))) > w / 2 + 0.06) {
        hot = ((Math.round((a + Math.PI / 2) / w) % opts.length) + opts.length) % opts.length;
        if (!opts[hot]) hot = -1;
        hotAt = t;
      }
      // the outer ring opens for a thumb that rests on the slice and goes on, not for a quick flick across it
      if (d > OUT && opts[hot]?.sub?.length && opts[hot].ok !== false && t - hotAt > (slow || 110)) {
        ring = true;
        return steer(a, d, slow);
      }
    }
  }
  changed(ph, ps);
}
function changed(ph, ps) {
  if (hot === ph && sub === ps) return;
  dirty = true;
  const o = sub >= 0 ? opts[hot].sub[sub] : opts[hot];
  why = o && o.ok === false ? o.why || 'Not now' : '';
  if (o) {
    buzz(o.ok === false ? 3 : 7);
    G.audio.play?.('tick', { vol: 0.35, rate: o.ok === false ? 0.7 : 1.25 });
  }
}
const chosen = () => (sub >= 0 ? opts[hot]?.sub?.[sub] : opts[hot]);
function commit(keep) {
  const o = chosen();
  if (!o) return close();
  if (o.ok === false) {
    buzz([5, 40, 5]);
    G.audio.play?.('back', { vol: 0.6 });
    if (keep) return;
    G.hud.toast?.(o.why || 'Not now', 'warn');
    return close(true);
  }
  send(o, ctx);
  close(true);
}
function send(o, c) {
  const wait = wheel.wait && o.id !== 'follow',
    r = sq().issue(o.id, { ctx: c, group: sq().sel, go: wait ? 'wait' : 'now' }) || { ok: false };
  if (r.ok === false) {
    G.hud.toast?.(r.why || 'They cannot do that', 'warn');
    buzz([5, 40, 5]);
    return false;
  }
  buzz(16);
  G.audio.play?.('squelch', { vol: 0.8 });
  sent = { t: now(), c, text: o.label + (wait ? ', on your go' : '') };
  return true;
}
// one direct order at whatever the player looks at
function quick(id) {
  if (!can()) return false;
  const c = look(),
    L = list(c),
    o = id ? L.find(q => q?.id === id) : obvious(c, L);
  if (!o) return false;
  if (o.ok === false) {
    G.hud.toast?.(o.why || 'Not now', 'warn');
    return false;
  }
  return send(o, c);
}
function pick(id) {
  if (!sq()?.select) return;
  sq().select(id);
  buzz(8);
  G.audio.play?.('click', { vol: 0.5 });
  touchAt = now();
  obvT = 0;
  if (wheel.open) refresh();
}
function refresh() {
  const id = opts[hot]?.id;
  take(list(ctx));
  if (!opts.length) return close(true);
  if (opts[hot]?.id !== id) {
    hot = opts.findIndex(o => o?.id === id);
    sub = -1;
    ring = false;
  }
  if (sub >= (opts[hot]?.sub?.length || 0)) sub = -1;
  dirty = true;
}
function toggleWait() {
  wheel.wait = !wheel.wait;
  touchAt = now();
  buzz(8);
  G.audio.play?.('click', { vol: 0.5 });
  paintChip();
}
function paintChip() {
  if (chip._on !== wheel.wait) chip.classList.toggle('on', (chip._on = wheel.wait));
  const k = input.touch ? '' : keyHint('orderWait') || '';
  if (chip.k._t !== k) {
    chip.k._t = chip.k.textContent = k;
    chip.k.style.display = k ? '' : 'none';
  }
}
// what is under a finger on the open wheel
function under(x, y) {
  const s = M.s,
    X = (x - cx) / s,
    Y = (y - cy) / s,
    d = Math.hypot(X, Y),
    a = Math.atan2(Y, X);
  if (d < T0) return { k: 'hub' };
  if (d < S0) return { k: 'group', id: GROUPS.reduce((p, q) => (Math.abs(norm(a - q.a)) < Math.abs(norm(a - p.a)) ? q : p)).id };
  if (ring && hot >= 0 && d > (S1 + O0) / 2 - 2 && d < O1 + 10) {
    const o = opts[hot],
      w = fan(o),
      off = norm(a - angOf(hot));
    if (Math.abs(off) < (w * o.sub.length) / 2 + 0.05) return { k: 'sub', i: clamp(Math.floor(off / w + o.sub.length / 2), 0, o.sub.length - 1) };
  }
  if (d < S1 + 6) {
    const w = TAU / opts.length;
    return { k: 'slice', i: ((Math.round((a + Math.PI / 2) / w) % opts.length) + opts.length) % opts.length };
  }
  return null;
}
function press(x, y, p) {
  const u = under(x, y),
    ph = hot,
    ps = sub;
  touchAt = now();
  if (!u) return;
  if (u.k === 'slice') {
    if (hot !== u.i) {
      ring = false;
      hot = opts[u.i] ? u.i : -1;
      sub = -1;
      p.first = true;
    }
    if (opts[hot]?.sub?.length && opts[hot].ok !== false && !ring) {
      ring = true;
      dirty = true;
    } else if (!p.moved) p.first = false;
  } else if (u.k === 'sub') sub = u.i;
  changed(ph, ps);
}

export const wheel = {
  open: false,
  mode: '',
  wait: false, // "on my go"
  can,
  begin,
  close,
  quick,
  pick,
  toggleWait,
  // thumb slide from the Orders button, layout px
  drag(x, y) {
    if (mode !== 'hold') return;
    dx = x / M.s;
    dy = y / M.s;
    const d = Math.hypot(dx, dy);
    moved = Math.max(moved, d);
    steer(Math.atan2(dy, dx), d);
  },
  release() {
    if (mode !== 'hold') return;
    if (moved < PICK && now() - openAt < TAP) {
      mode = wheel.mode = 'tap';
      root.className = 'owh on tap';
      return;
    }
    hot < 0 ? close() : commit();
  },
  // a finger landing anywhere while the wheel is open. true: it belongs to the wheel
  down(x, y) {
    if (!wheel.open || (mode !== 'tap' && mode !== 'hold')) return false;
    const u = under(x, y);
    if (!u) return false;
    if (u.k === 'group') {
      pick(sq().sel === u.id && u.id !== 'all' ? 'all' : u.id);
      return true;
    }
    if (mode === 'hold' || u.k === 'hub') {
      close();
      return true;
    }
    thumb = { moved: false, first: false };
    press(x, y, thumb);
    return true;
  },
  slide(x, y) {
    if (!thumb || !wheel.open) return;
    const u = under(x, y),
      ph = hot,
      ps = sub;
    if (u?.k === 'slice' && u.i !== hot) {
      thumb.moved = thumb.first = true;
      press(x, y, thumb);
    } else if (u?.k === 'sub' && u.i !== sub) {
      sub = u.i;
      changed(ph, ps);
    } else if (u?.k === 'slice' && sub >= 0) {
      sub = -1;
      changed(ph, ps);
    } else if (!u || u.k === 'hub') thumb.off = !u ? thumb.off : true;
  },
  up(x, y) {
    if (!thumb || !wheel.open) return;
    const p = thumb,
      u = under(x, y);
    thumb = null;
    if (!u || u.k === 'hub' || u.k === 'group') {
      hot = sub = -1;
      ring = false;
      dirty = true;
      return;
    }
    // a slice with an outer ring opens it first; tapped again it gives the plain order
    if (u.k === 'slice' && p.first && opts[hot]?.sub?.length && opts[hot].ok !== false) return;
    commit(true);
  },
  // mouse travel or right stick, in the same units as the thumb
  nudge(x, y) {
    if (mode !== 'mouse') return;
    dx += x * 0.42;
    dy += y * 0.42;
    const d = Math.hypot(dx, dy);
    if (d > 92) {
      dx *= 92 / d;
      dy *= 92 / d;
    }
    steer(Math.atan2(dy, dx), Math.min(d, 92), 160);
  },
  stick(x, y) {
    if (mode !== 'pad') return;
    const m = Math.hypot(x, y);
    if (m > 0.45) {
      moved = 1;
      steer(Math.atan2(y, x), m > 0.93 ? 80 : 30, 420);
      wheel.held = now();
    }
  },
  done() {
    if (mode === 'mouse' || mode === 'pad') hot < 0 ? close() : commit();
  },
  special() {
    if (!wheel.open || !extra) return;
    send(extra, ctx);
    close(true);
  },
  number(i) {
    if (i === 8) return wheel.special();
    if (!wheel.open || !opts[i]) return;
    hot = i;
    sub = -1;
    ring = false;
    commit();
  },
  cycle(k = 1) {
    const L = sq().groups || [];
    if (L.length) pick(L[(L.findIndex(q => q.id === sq().sel) + k + L.length) % L.length].id);
  },
  go() {
    if (!G.squad?.waiting?.().length) return false;
    sq().go?.();
    buzz([12, 30, 24]);
    G.audio.play?.('squelch', { vol: 1 });
    return true;
  },
  // text for the button: what a double tap would do
  hint: () => obv?.label || '',
  waiters: [],
  update() {
    const t = now(),
      rdt = Math.min(0.1, (t - lastR) / 1000);
    lastR = t;
    const ok = can();
    if (wheel.open) {
      if (!ok || (mode === 'tap' && !thumb && t - touchAt > IDLE)) close(true);
      else if (t - optT > 250) {
        optT = t;
        const n = list(ctx),
          k = JSON.stringify(n);
        if (n.length && k !== seen) {
          seen = k;
          refresh();
        }
      }
      if (mode === 'hold' && hot >= 0 && !ring) steer(Math.atan2(dy, dx), Math.hypot(dx, dy)); // resting on Breach opens its ring
    }
    if (dirty && wheel.open) draw();
    // time runs on, a little slower. Kept apart from G.timeScale, which belongs to the match
    const want = wheel.open && settings.orderSlow && G.match.phase === 'action' ? 0.35 : 1;
    const sl = G.slow ?? 1;
    G.slow = want === 1 && !ok ? 1 : Math.abs(want - sl) < 0.02 ? want : sl + (want - sl) * (1 - Math.exp(-rdt * (want < 1 ? 16 : 24)));
    if ((G.frame & 7) === 0) {
      const w = (wheel.waiters = usable() && ok ? sq().waiting?.() || [] : []);
      desk.classList.toggle('on', w.length > 0);
      if (w.length) {
        const s = setText(w),
          k = keyHint('go') || '';
        if (desk._t !== s + k) {
          desk._t = s + k;
          desk.lastChild.textContent = s;
          desk.firstChild.textContent = k;
        }
      }
    }
    if (ok && !wheel.open && t - obvT > 220) {
      obvT = t;
      const c = look();
      obv = obvious(c, list(c));
    } else if (!ok) obv = null;
    mark(t);
  },
  setText,
  reset() {
    close(true);
    wheel.wait = false;
    wheel.waiters = [];
    sent = null;
    G.slow = 1;
    if (chip) paintChip();
  },
};
function setText(w) {
  const n = w.map(o => o.name || 'Man');
  return 'Go: ' + (n.length > 2 ? n.slice(0, -1).join(', ') + ' and ' + n.at(-1) : n.join(' and ')) + (n.length > 1 ? ' are set' : ' is set');
}
// ------------------------------------------------------------------ the picture
const JIT = (() => {
  const r = rng(91);
  return Array.from({ length: 400 }, () => r());
})();
// a slice of torn paper: straight cuts at the sides, ragged outer edge
function slice(a0, a1, r0, r1, seed, gap = 1.6) {
  const n = Math.max(6, Math.round((a1 - a0) * 12)),
    g0 = gap / r0,
    g1 = gap / r1;
  g.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = a0 + g1 + ((a1 - a0 - 2 * g1) * i) / n,
      r = r1 - (i % n ? JIT[(seed * 31 + i) % 400] * 3.2 : 0);
    g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  for (let i = n; i >= 0; i--) {
    const a = a0 + g0 + ((a1 - a0 - 2 * g0) * i) / n;
    g.lineTo(Math.cos(a) * r0, Math.sin(a) * r0);
  }
  g.closePath();
}
// the wheel's own pictures for the orders that have one
const PICS = {
  stack: 'stack',
  clear: 'clear',
  hold: 'hold',
  cover: 'cover',
  follow: 'follow',
  regroup: 'regroup',
  revive: 'revive',
  'breach:kick': 'kick',
  move: 'floor',
};
const nameOf = o => PICS[o.id] || (hasIcon(o.icon) ? o.icon : hasIcon(o.id) ? o.id : 'target');
function words(t, x, y, w, lh, max = 2) {
  const W = String(t || '').split(' '),
    L = [''];
  for (const q of W) {
    const s = L.at(-1) ? L.at(-1) + ' ' + q : q;
    if (g.measureText(s).width > w && L.at(-1) && L.length < max) L.push(q);
    else L[L.length - 1] = s;
  }
  L.forEach((s, i) => g.fillText(s, x, y + (i - (L.length - 1) / 2) * lh, w + 6));
  return L.length;
}
function pic(n, x, y, z, tint, o) {
  const p = iconPic(n, tint, o),
    k = z / Math.max(p.width, p.height);
  g.imageSmoothingEnabled = false;
  g.drawImage(p, x - (p.width * k) / 2, y - (p.height * k) / 2, p.width * k, p.height * k);
}
function piece(o, a, w, r0, r1, seed, lit, sel) {
  const off = o.ok === false,
    push = lit && !off ? 5 : 0,
    rm = (r0 + r1) / 2 + push,
    x = Math.cos(a) * rm,
    y = Math.sin(a) * rm,
    big = r1 - r0 > 48;
  slice(a - w / 2, a + w / 2, r0 + push * 0.4, r1 + push, seed);
  g.fillStyle = off ? (lit ? 'rgba(92,40,24,.94)' : 'rgba(34,29,23,.86)') : lit ? OR : sel ? '#ffc48f' : PAPER;
  g.fill();
  if (!off && !lit) {
    // the paper's fibre shows along the torn edge
    g.strokeStyle = 'rgba(120,96,62,.55)';
    g.lineWidth = 1;
    g.stroke();
  }
  g.globalAlpha = off ? (lit ? 0.9 : 0.5) : 1;
  const ink = off ? PAPER : INK;
  g.fillStyle = ink;
  g.font = `800 ${big ? 12 : 10.5}px SWText,"Arial Narrow",sans-serif`;
  const two = words(o.label, x, y + (big ? 13 : 8), Math.min(big ? 62 : 44, w * rm * 0.94), big ? 11 : 10, 2) > 1;
  pic(nameOf(o), x, y - (big ? (two ? 12 : 8) : two ? 10 : 7), big ? (two ? 22 : 26) : 16, ink, lit || off ? { mono: true } : { accent: '#d2560a' });
  g.globalAlpha = 1;
  if (big && o.sub?.length && !off) {
    // there is more further out
    const q = r1 + push - 5;
    g.fillStyle = lit ? INK : '#d2560a';
    g.beginPath();
    g.moveTo(Math.cos(a) * (q + 3), Math.sin(a) * (q + 3));
    g.lineTo(Math.cos(a - 0.045) * (q - 2.5), Math.sin(a - 0.045) * (q - 2.5));
    g.lineTo(Math.cos(a + 0.045) * (q - 2.5), Math.sin(a + 0.045) * (q - 2.5));
    g.fill();
  }
}
function draw() {
  dirty = false;
  const k = cv.width / (2 * BOX),
    n = opts.length,
    w = TAU / n,
    sel = sq().sel;
  g.setTransform(k, 0, 0, k, cv.width / 2, cv.height / 2);
  g.clearRect(-BOX, -BOX, 2 * BOX, 2 * BOX);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(20,17,13,.5)';
  g.beginPath();
  g.arc(0, 0, S1 + 4, 0, TAU);
  g.fill();
  for (let i = 0; i < n; i++) if (opts[i]) piece(opts[i], angOf(i), w, S0, S1, i + 1, i === hot && sub < 0, i === hot);
  if (mode === 'mouse') {
    // the digit that gives it straight away
    g.fillStyle = 'rgba(27,23,18,.6)';
    g.font = '700 9px SWText,sans-serif';
    for (let i = 0; i < n; i++) if (opts[i]) g.fillText(i + 1, Math.cos(angOf(i) - w * 0.38) * (S1 - 9), Math.sin(angOf(i) - w * 0.38) * (S1 - 9));
  }
  if (ring && opts[hot]?.sub) {
    const o = opts[hot],
      f = fan(o),
      m = o.sub.length;
    slice(angOf(hot) - (f * m) / 2 - 0.03, angOf(hot) + (f * m) / 2 + 0.03, O0 - 3, O1 + 4, 7, 0);
    g.fillStyle = 'rgba(20,17,13,.62)';
    g.fill();
    o.sub.forEach((q, j) => piece(q, subAng(hot, j), f, O0, O1, 20 + j, j === sub));
  }
  // who it is for
  for (const q of GROUPS) {
    const on = sel === q.id;
    slice(q.a - Math.PI / 3, q.a + Math.PI / 3, T0, T1, 3, 1.2);
    g.fillStyle = on ? q.c : 'rgba(27,23,18,.95)';
    g.fill();
    g.fillStyle = on ? INK : q.c;
    g.font = '800 11.5px SWText,"Arial Narrow",sans-serif';
    g.fillText(q.name, Math.cos(q.a) * 56, Math.sin(q.a) * 56);
  }
  // what it is about
  g.fillStyle = '#1b1712';
  g.beginPath();
  g.arc(0, 0, HUB, 0, TAU);
  g.fill();
  const who = groupOf(sel),
    man = who?.op;
  g.fillStyle = why ? '#ff9a7d' : PAPER;
  g.font = '800 11.5px SWText,"Arial Narrow",sans-serif';
  if (why) words(why, 0, man ? -4 : 0, 68, 12, 3);
  else {
    pic(KIND[ctx.kind] || (hasIcon(ctx.kind) ? ctx.kind : 'target'), 0, -21, 18, '#cfc5b1');
    words(ctx.label || 'Around you', 0, man ? 2 : 6, 72, 12, 2);
  }
  if (man) {
    g.fillStyle = sq().colorOf?.(man) || '#8cc4ea';
    g.fillText(who.name, 0, 26, 56);
  }
  if (hot >= 0 && mode !== 'tap') {
    const a = sub >= 0 ? subAng(hot, sub) : angOf(hot);
    g.fillStyle = OR;
    g.beginPath();
    g.moveTo(Math.cos(a) * (HUB + 1), Math.sin(a) * (HUB + 1));
    g.lineTo(Math.cos(a - 0.2) * (HUB - 7), Math.sin(a - 0.2) * (HUB - 7));
    g.lineTo(Math.cos(a + 0.2) * (HUB - 7), Math.sin(a + 0.2) * (HUB - 7));
    g.fill();
  }
}
// ------------------------------------------------------------------ the target in the world: marching tape around the door, wall or spot
const CAP = 220,
  pos = new Float32Array(CAP * 18),
  run = new Float32Array(CAP * 6),
  A = new THREE.Vector3(),
  B = new THREE.Vector3(),
  C = new THREE.Vector3(),
  N = new THREE.Vector3(),
  X = new THREE.Vector3(),
  Y = new THREE.Vector3(),
  O = new THREE.Vector3();
let scene = null,
  mesh = null,
  nq = 0,
  built = null,
  head = null;
function setup() {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('run', new THREE.BufferAttribute(run, 1).setUsage(THREE.DynamicDrawUsage));
  mesh = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { t: { value: 0 }, a: { value: 1 }, c: { value: new THREE.Vector3(1, 0.48, 0.08) } },
      vertexShader: 'attribute float run; varying float r; void main(){ r=run; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader:
        'uniform float t,a; uniform vec3 c; varying float r; void main(){ vec3 k=r<0.?c:mix(vec3(.95,.92,.85),c,step(.5,fract(r*2.6-t))); gl_FragColor=vec4(k,a*(r<0.?.2:.95)); }',
    }),
  );
  mesh.frustumCulled = false;
  scene = new THREE.Scene();
  scene.add(mesh);
  G.postRender?.push(r => {
    if (mesh.visible && nq && G.match.phase !== 'menu' && !G.replay?.active) r.render(scene, G.camera);
  });
}
function quad(p, q, u, v, r0, r1, r2, r3) {
  if (nq >= CAP) return;
  const k = nq * 18,
    V = [p, q, v, p, v, u],
    R = [r0, r1, r2, r0, r2, r3];
  for (let i = 0; i < 6; i++) {
    pos[k + i * 3] = V[i].x;
    pos[k + i * 3 + 1] = V[i].y;
    pos[k + i * 3 + 2] = V[i].z;
    run[nq * 6 + i] = R[i];
  }
  nq++;
}
// rectangle: corner o, sides x (length w) and y (length h), tape t wide outside it
const c4 = [0, 0, 0, 0].map(() => new THREE.Vector3()),
  d4 = [0, 0, 0, 0].map(() => new THREE.Vector3());
function rect(o, x, y, w, h, t = 0.055) {
  const at = (v, a, b) => v.copy(o).addScaledVector(x, a).addScaledVector(y, b);
  at(c4[0], 0, 0);
  at(c4[1], w, 0);
  at(c4[2], w, h);
  at(c4[3], 0, h);
  at(d4[0], -t, -t);
  at(d4[1], w + t, -t);
  at(d4[2], w + t, h + t);
  at(d4[3], -t, h + t);
  let r = 0;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4,
      l = i & 1 ? h : w;
    quad(c4[i], c4[j], d4[i], d4[j], r, r + l, r + l, r);
    r += l;
  }
  quad(c4[0], c4[1], c4[3], c4[2], -1, -1, -1, -1);
}
function disc(o, r, t = 0.05) {
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * TAU,
      b = ((i + 1) / 28) * TAU;
    c4[0].set(o.x + Math.cos(a) * r, o.y, o.z + Math.sin(a) * r);
    c4[1].set(o.x + Math.cos(b) * r, o.y, o.z + Math.sin(b) * r);
    d4[0].set(o.x + Math.cos(a) * (r + t), o.y, o.z + Math.sin(a) * (r + t));
    d4[1].set(o.x + Math.cos(b) * (r + t), o.y, o.z + Math.sin(b) * (r + t));
    quad(c4[0], c4[1], d4[0], d4[1], a * r, b * r, b * r, a * r);
    quad(o, c4[0], o, c4[1], -1, -1, -1, -1);
  }
}
// world size of an opening or panel, however the squad side names it
function shape(c) {
  nq = 0;
  head = head || new THREE.Vector3();
  const id = c.opening?.id ?? (typeof c.opening === 'string' ? c.opening : null),
    op = id != null ? G.world.opens?.get(id) : null,
    p = op?.p;
  if (op && p?.O) {
    X.set(...p.U);
    Y.set(...p.V);
    N.set(...p.N);
    const side =
      A.copy(G.camera.position)
        .sub(O.set(...p.O))
        .dot(N) >= 0
        ? 1
        : -1;
    O.addScaledVector(X, op.u0)
      .addScaledVector(Y, op.v0)
      .addScaledVector(N, side * ((p.hw || 0.08) + 0.012));
    rect(O, X, Y, op.w, op.h);
    head
      .copy(O)
      .addScaledVector(X, op.w / 2)
      .addScaledVector(Y, op.h);
    return;
  }
  if (c.op) return;
  if (!c.point) return;
  O.copy(c.point);
  N.copy(c.normal || Y.set(0, 1, 0)).normalize();
  if (Math.abs(N.y) > 0.6 || c.kind === 'floor' || c.kind === 'plant') {
    O.y += 0.03;
    disc(O, c.kind === 'plant' ? 0.5 : 0.36);
    head.copy(O);
    head.y += 0.12;
    return;
  }
  // a stretch of wall about as big as the hole a charge makes
  X.set(0, 1, 0).cross(N).normalize();
  Y.set(0, 1, 0);
  const f = G.world.floorAt?.(O.x + N.x * 0.3, O.z + N.z * 0.3, O.y) ?? O.y - 1,
    fy = O.y - f < 2.6 ? f : O.y - 1;
  B.copy(O).addScaledVector(N, 0.02).addScaledVector(X, -0.6);
  B.y = fy + 0.04;
  rect(B, X, Y, 1.2, 2.05);
  head.copy(B).addScaledVector(X, 0.6);
  head.y += 2.05;
}
function mark(t) {
  const c = wheel.open ? ctx : sent && t - sent.t < 1300 ? sent.c : null;
  if (!mesh) return;
  mesh.visible = !!c && c.kind !== 'none';
  if (!c || c.kind === 'none') {
    built = null;
    tag.classList.remove('on');
    return;
  }
  if (c.op) {
    // people move: brackets follow them
    nq = 0;
    const h = c.op.downed ? 0.55 : 1.9 - (c.op.crouch || 0) * 0.6;
    X.set(1, 0, 0).applyQuaternion(G.camera.quaternion);
    Y.set(0, 1, 0);
    O.copy(c.op.pos).addScaledVector(X, -0.42);
    rect(O, X, Y, 0.84, h, 0.035);
    head = (head || new THREE.Vector3()).copy(c.op.pos);
    head.y += h;
    mesh.geometry.attributes.position.needsUpdate = mesh.geometry.attributes.run.needsUpdate = true;
  } else if (built !== c) {
    built = c;
    shape(c);
    mesh.geometry.attributes.position.needsUpdate = mesh.geometry.attributes.run.needsUpdate = true;
  }
  mesh.geometry.setDrawRange(0, nq * 6);
  const U = mesh.material.uniforms,
    left = wheel.open ? 1 : clamp((1300 - (t - sent.t)) / 400, 0, 1);
  U.t.value = t / 700;
  U.a.value = left;
  // its name, or the order just given, at the top edge
  const s = wheel.open ? '' : sent.text;
  tag.classList.toggle('on', !!s && !!head);
  tag.classList.toggle('sent', !!s);
  if (!s || !head) return;
  if (tag._t !== s) tag._t = tag.firstChild.textContent = s;
  C.copy(head).project(G.camera);
  const vis = C.z < 1;
  tag.style.transform = `translate(${(clamp(C.x * 0.5 + 0.5, 0.12, 0.88) * M.w).toFixed(1)}px,${(clamp(0.5 - C.y * 0.5, 0.2, 0.8) * M.h).toFixed(1)}px)`;
  tag.style.opacity = vis ? left : 0;
}
export function init() {
  G.wheel = wheel;
  const ui = document.getElementById('ui');
  if (!ui) return;
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = new URL('./wheel.css', import.meta.url).href;
  document.head.append(css);
  tag = el('div', 'otg', ui, '<span class="tape"></span>');
  root = el('div', 'owh', ui);
  cv = el('canvas', '', root);
  g = cv.getContext('2d');
  grab = el('div', 'grab', root);
  chip = el('div', 'ogc', root);
  chip.append(icon('clock', 16));
  el('span', '', chip, 'On my go');
  chip.k = el('kbd', '', chip);
  job = el('div', 'ogc job', root);
  job.append(icon('bomb', 18));
  el('span', '', job);
  desk = el('div', 'ogo', document.getElementById('hud') || ui, '<kbd></kbd><span></span>');
  chip.addEventListener('pointerdown', e => {
    e.preventDefault();
    e.stopPropagation();
    toggleWait();
  });
  job.addEventListener('pointerdown', e => {
    e.preventDefault();
    e.stopPropagation();
    wheel.special();
  });
  grab.addEventListener('pointerdown', e => input.feed?.(e));
  document.fonts?.ready.then(() => (dirty = true));
  setup();
  G.on('phase', e => {
    if (e.phase !== 'action') wheel.reset();
    else close(true);
  });
  G.on('squadGo', () => {
    // the plan is running: the next order is meant at once again
    wheel.wait = false;
    paintChip();
  });
}
