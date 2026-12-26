import { G, clamp } from '../core/ctx.js';
import { el, M, px, py } from './settings.js';
import { icon } from './icons.js';
import { career } from './career.js';
import { setStage } from './stage.js';
import { lo, saveLoadouts, defSpec, gstats, famName, famCls } from './loadouts.js';
const BARS = [
    ['damage', 'Damage'],
    ['fireRate', 'Fire rate'],
    ['range', 'Range'],
    ['accuracy', 'Accuracy'],
    ['control', 'Control'],
    ['mobility', 'Mobility'],
    ['handling', 'Handling'],
  ],
  TOPS = /optic|magnif|irons|front|mount|saddle|rail_side|heat|slide|light|handle|choke|muzzle|barrel/;
const AB = { damage: 'Dmg', fireRate: 'Rate', range: 'Range', accuracy: 'Acc', control: 'Ctrl', mobility: 'Move', handling: 'Hand' },
  SI = {
    optic: 'ads',
    magnifier: 'ads',
    optic_top: 'ads',
    optic_offset: 'ads',
    rail_offset: 'part',
    irons: 'irons',
    front: 'irons',
    muzzle: 'muzzle',
    choke: 'muzzle',
    barrel: 'barrel',
    heatshield: 'barrel',
    slide: 'handguard',
    handguard: 'handguard',
    underbarrel: 'underbarrel',
    rail_side: 'light',
    rail: 'light',
    light: 'light',
    mag: 'mag',
    cylinder: 'mag',
    magwell: 'mag',
    grip: 'grip',
    trigger: 'trigger',
    lever: 'trigger',
    bolt: 'part',
    stock: 'stock',
    buttpad: 'stock',
    cheek: 'stock',
    chassis: 'stock',
    side_saddle: 'bullet',
    ammo: 'bullet',
  };
const SHORT = {
  irons: 'Irons',
  front: 'Front',
  rail_side: 'Laser',
  optic_offset: 'Canted',
  underbarrel: 'Grip rail',
  side_saddle: 'Shells',
  saddle_ring: 'Ring',
};
const val = (b, k) => {
  const v = b?.[k] || 0;
  return clamp(v * (v > 1 ? 1 : 100), 0, 100);
};
const P = () => G.arsenal.preview || null,
  clone = s => JSON.parse(JSON.stringify(s));
export function partIcon(ic, w, h) {
  const d = el('i', 'pi');
  if (!ic?.sheet) return d;
  const k = Math.min(w / ic.w, h / ic.h, 2);
  const sw = ic.sw,
    sh = ic.sh;
  d.style.cssText =
    `width:${(ic.w * k) / 10}rem;height:${(ic.h * k) / 10}rem;background-image:url("${ic.sheet}");background-position:${(-ic.x * k) / 10}rem ${(-ic.y * k) / 10}rem;` +
    (sw ? `background-size:${(sw * k) / 10}rem ${(sh * k) / 10}rem;` : '') +
    (ic.fine ? 'image-rendering:auto;filter:brightness(1.15) drop-shadow(0 0 .1rem rgba(240,232,216,.28))' : '');
  return d;
}
// picture of a build: the closest preset thumbnail of its family
export function gunPic(spec, w, h) {
  const F = G.arsenal.families?.[spec?.family],
    ps = F?.presets || [];
  let b = null,
    bs = -1;
  for (const p of ps) {
    if (!p.icon) continue;
    let n = p.spec?.base === spec.base ? 1 : 0;
    for (const k in spec.parts) if (p.spec?.parts[k] === spec.parts[k]) n += k === 'stock' || k === 'optic' || k === 'handguard' ? 2 : 1;
    if (p.spec?.finish === spec.finish) n += 2;
    if (n > bs) {
      bs = n;
      b = p;
    }
  }
  return b ? partIcon(b.icon, w, h) : null;
}
export function gunsmith(menu, U) {
  let li = 0,
    which = 'primary',
    spec = null,
    slot = null,
    mode = 'presets',
    E = {},
    base = null,
    shown = {},
    chips = [],
    rest = 0,
    hist = [],
    view = { l: 0, t: 0, k: 1 },
    relayout = 0;
  const F = () => G.arsenal.families?.[spec?.family],
    fam = () => Object.values(G.arsenal.families || {}).filter(f => (f.slot || (f.cls === 'pistol' ? 'secondary' : 'primary')) === which);
  function apply(s, keep) {
    const old = gstats(spec);
    try {
      const v = G.arsenal.validate?.(s);
      if (v && v.family) s = v;
    } catch (e) {
      console.error(e);
    }
    if (!keep) {
      hist.push(clone(spec));
      if (hist.length > 20) hist.shift();
    }
    const nf = s.family !== spec?.family;
    spec = s;
    lo.list[li][which] = spec;
    saveLoadouts();
    base = nf ? null : old;
    const r = P()?.setSpec?.(spec);
    relayout = 1;
    r?.then?.(() => {
      relayout = 1;
    });
    bars();
    chipsBuild();
    tray(true);
    title();
  }
  const with_ = (sl, id) => {
    try {
      const r = G.arsenal.apply?.(spec, sl, id);
      if (r?.spec) return r.spec;
    } catch (e) {
      console.error(e);
    }
    const w = clone(spec);
    if (sl === 'base') w.base = id;
    else if (id) w.parts[sl] = id;
    else delete w.parts[sl];
    return w;
  };
  function part(sl, id) {
    let msg = '';
    try {
      const r = G.arsenal.apply?.(spec, sl, id);
      msg = (r?.changes || []).map(c => c.text).join('. ');
    } catch {}
    apply(with_(sl, id));
    if (msg) {
      E.msg.textContent = msg;
      try {
        E.msg.animate([{ opacity: 1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: 2600, fill: 'both' });
      } catch {}
    }
  }
  function title() {
    E.name.textContent = famName(spec);
    const f = F();
    E.role.textContent = [f?.role, f?.cal].filter(Boolean).join(', ');
    E.undo.disabled = !hist.length;
  }
  function bars(hover) {
    // desktop: bar list. phones: radar plus the few numbers that changed
    const s = gstats(hover || spec),
      b = s.bars || {},
      o = (hover ? gstats(spec) : base)?.bars || null,
      ch = [];
    for (const [k, n] of BARS) {
      const r = E.bars[k],
        v = val(b, k),
        w = o ? val(o, k) : v,
        d = Math.round(v) - Math.round(w);
      r.f.style.transform = `scaleX(${(Math.min(v, w) / 100).toFixed(3)})`;
      r.d.style.cssText = `left:${Math.min(v, w)}%;width:${Math.abs(v - w)}%`;
      r.d.className = d >= 0 ? 'up' : 'dn';
      r.n.textContent = Math.round(v);
      r.x.textContent = d ? (d > 0 ? '+' : '\u2212') + Math.abs(d) : '';
      r.x.className = d > 0 ? 'up' : 'dn';
      if (d) ch.push([Math.abs(d), n, d]);
    }
    E.nums.innerHTML = [
      ['Hit', s.damage && Math.round(s.damage) + (s.pellets > 1 ? '×' + s.pellets : '')],
      ['RPM', s.rpm && Math.round(s.rpm)],
      ['Mag', s.mag],
      ['Aim', s.adsTime && Math.round(s.adsTime * (s.adsTime < 5 ? 1000 : 1)) + 'ms'],
    ]
      .map(([a, v]) => (v ? `<div><span>${a}</span><b>${v}</b></div>` : ''))
      .join('');
    ch.sort((a, b) => b[0] - a[0]);
    E.delta.innerHTML = ch
      .slice(0, 3)
      .map(([, n, d]) => `<li class="${d > 0 ? 'p' : 'c'}">${d > 0 ? '+' : '\u2212'}${Math.abs(d)} ${n}</li>`)
      .join('');
    rose(b, o);
  }
  function rose(b, o) {
    const c = E.rose,
      S = c.clientWidth,
      d = Math.min(2, devicePixelRatio || 1);
    if (!S) return;
    c.width = c.height = S * d;
    const g = c.getContext('2d');
    g.scale(d, d);
    const fs = Math.max(12, 1.15 * M.s * 10),
      R = S / 2 - fs * 1.55,
      X = (i, r) => S / 2 + Math.sin((i / 7) * 6.2832) * r,
      Y = (i, r) => S / 2 + fs * 0.2 - Math.cos((i / 7) * 6.2832) * r,
      poly = f => {
        g.beginPath();
        BARS.forEach(([k], i) => {
          const r = R * (0.1 + (0.9 * f(k)) / 100);
          i ? g.lineTo(X(i, r), Y(i, r)) : g.moveTo(X(i, r), Y(i, r));
        });
        g.closePath();
      };
    g.strokeStyle = 'rgba(242,234,217,.22)';
    g.lineWidth = 1;
    for (const q of [100, 50]) {
      poly(() => q);
      g.stroke();
    }
    if (o) {
      poly(k => val(o, k));
      g.setLineDash([3, 3]);
      g.strokeStyle = 'rgba(242,234,217,.7)';
      g.stroke();
      g.setLineDash([]);
    }
    poly(k => val(b, k));
    g.fillStyle = 'rgba(255,122,20,.5)';
    g.fill();
    g.strokeStyle = '#ff7a14';
    g.lineWidth = 1.6;
    g.stroke();
    g.font = `700 ${fs}px SWText,sans-serif`;
    g.textBaseline = 'middle';
    BARS.forEach(([k], i) => {
      const a = (i / 7) * 6.2832,
        dl = o ? Math.round(val(b, k) - val(o, k)) : 0;
      g.textAlign = Math.abs(Math.sin(a)) < 0.2 ? 'center' : Math.sin(a) > 0 ? 'left' : 'right';
      const r = R + 4,
        x = X(i, r),
        y = Y(i, r) + (i === 0 ? -fs * 0.5 : Math.cos(a) < -0.6 ? fs * 0.5 : 0),
        w = g.measureText(AB[k]).width,
        x2 = g.textAlign === 'left' ? Math.min(x, S - w) : g.textAlign === 'right' ? Math.max(x, w) : x;
      g.fillStyle = dl > 0 ? '#9fd05a' : dl < 0 ? '#ff8073' : '#e2d8c3';
      g.fillText(AB[k], x2, y);
    });
  }
  const partName = s => {
    const id = spec.parts?.[s];
    return id ? F()?.slots[s]?.options.find(o => o.id === id)?.name || id : 'None';
  };
  function chipsBuild() {
    const f = F();
    E.chips.innerHTML = '';
    chips = [];
    if (!f) return;
    const all = Object.keys(f.slots).filter(
      s => f.slots[s].options.length > (f.slots[s].required ? 1 : 0) && (spec.parts?.[s] || !G.arsenal.canFit || G.arsenal.canFit(spec, s) !== false),
    );
    for (const s of all) {
      const on = !!spec.parts?.[s],
        c = el('button', 'chip' + (on ? ' f' : '') + (slot === s && mode === 'slot' ? ' on' : ''), E.chips),
        sel = slot === s && mode === 'slot';
      c.append(icon(SI[s] || 'part', 14, sel ? '#15130f' : undefined, { mono: sel }));
      el('b', '', c).textContent = SHORT[s] || f.slots[s].name || s;
      c.setAttribute('aria-label', (f.slots[s].name || s) + ', ' + partName(s));
      c.title = partName(s);
      c.onclick = () => {
        U.click();
        slot = s;
        mode = 'slot';
        P()?.focusSlot?.(s);
        rest = performance.now() + 60;
        chipsBuild();
        tray();
        relayout = 1;
      };
      chips.push({ s, c, x: 0, y: 0, ax: 0, ay: 0 });
    }
    relayout = 1;
  }
  const sock = s => {
    try {
      const p = P()?.socketScreenPos?.(s);
      return p && isFinite(p.x) ? { x: view.l + p.x * view.k, y: view.t + p.y * view.k } : null;
    } catch {
      return null;
    }
  };
  function chipsPlace() {
    // two rows, ordered like the sockets on the gun so lines never cross much
    const R = E.box;
    if (!R || !chips.length) return;
    const pts = chips.map((c, i) => {
      const p = sock(c.s);
      return { c, x: p ? p.x : R.x + (R.w * (i + 0.5)) / chips.length, y: p ? p.y : 0, top: TOPS.test(c.s) };
    });
    const n = Math.max(Math.ceil(chips.length / 2), Math.min(chips.length, 4));
    let T = pts.filter(p => p.top),
      B = pts.filter(p => !p.top);
    const mv = (a, b) => {
        a.sort((p, q) => q.y - p.y);
        b.push(a.shift());
      },
      mv2 = (a, b) => {
        a.sort((p, q) => p.y - q.y);
        b.push(a.shift());
      };
    while (T.length > n) mv(T, B);
    while (B.length > n) mv2(B, T);
    for (const [row, y] of [
      [T, R.t],
      [B, R.b],
    ]) {
      row.sort((a, b) => a.x - b.x);
      const gap = 5 * M.s,
        w = Math.min(112 * M.s, (R.w - gap * (row.length - 1)) / Math.max(1, row.length));
      const xs = row.map(p => p.x - w / 2);
      for (let i = 0; i < xs.length; i++) xs[i] = Math.max(xs[i], i ? xs[i - 1] + w + gap : R.x);
      for (let i = xs.length - 1; i >= 0; i--) xs[i] = Math.min(xs[i], i < xs.length - 1 ? xs[i + 1] - w - gap : R.x + R.w - w);
      row.forEach((p, i) => {
        const c = p.c;
        c.x = xs[i];
        c.y = y;
        c.w = w;
        c.c.style.cssText = `left:${xs[i]}px;top:${y}px;width:${w}px`;
        c.ax = xs[i] + w / 2;
        c.ay = y === R.t ? y + R.ch : y;
      });
    }
  }
  function lines() {
    const c = E.lines,
      g = E.lg;
    if (!g) return;
    const d = c._d;
    g.clearRect(0, 0, c.width, c.height);
    g.save();
    g.scale(d, d);
    for (const q of chips) {
      const p = sock(q.s);
      if (!p) continue;
      const on = q.s === slot && mode === 'slot',
        f = !!spec.parts?.[q.s];
      g.globalAlpha = on ? 1 : f ? 0.8 : 0.3;
      g.strokeStyle = on ? '#ff7a14' : '#f2ead9';
      g.lineWidth = (on ? 2 : 1) * Math.max(1, M.s);
      const my = q.ay + (p.y - q.ay) * 0.35;
      const A = g.globalAlpha,
        sw = g.lineWidth,
        sc = g.strokeStyle;
      g.beginPath();
      g.moveTo(q.ax, q.ay);
      g.lineTo(q.ax, my);
      g.lineTo(p.x, p.y);
      g.globalAlpha = A * 0.6;
      g.lineWidth = sw + 2;
      g.strokeStyle = '#15130f';
      g.stroke();
      g.globalAlpha = A;
      g.lineWidth = sw;
      g.strokeStyle = sc;
      g.stroke();
      g.fillStyle = g.strokeStyle;
      const r = (on ? 3.5 : 2) * M.s;
      g.fillRect(p.x - r, p.y - r, r * 2, r * 2);
    }
    g.restore();
  }
  function tray(keep) {
    const f = F(),
      t = E.cards,
      sc = keep ? t.scrollLeft : 0;
    t.innerHTML = '';
    for (const b of E.tabs.children) b.classList.toggle('on', b._m === mode);
    E.slotTab.style.display = slot && f?.slots[slot] ? '' : 'none';
    if (slot && f?.slots[slot]) E.slotTab.textContent = f.slots[slot].name;
    let sel = null;
    if (!f) return;
    const now = gstats(spec).bars || {};
    const card = (name, ic, on, fn, lines, cls = '', to = null) => {
      const c = el('button', 'pc ' + cls + (on ? ' on' : ''), t),
        h = el('div', '', c);
      if (ic) h.append(ic);
      el('b', '', h).textContent = name;
      if (to && !on) {
        const nb = gstats(to).bars || {},
          q = el('u', 'cmp', c);
        for (const [k] of BARS) {
          const d = val(nb, k) - val(now, k),
            i = el('i', d > 0.6 ? 'up' : d < -0.6 ? 'dn' : '', q);
          if (Math.abs(d) >= 0.6) q.classList.add('any');
          i.style.height = Math.abs(d) < 0.6 ? '.2rem' : clamp(0.35 + Math.abs(d) * 0.05, 0.4, 1.1) + 'rem';
        }
      }
      if (lines) {
        const u = el('ul', '', c);
        for (const [k, x] of lines) el('li', k, u).textContent = x;
      }
      c.onclick = () => {
        U.click('equip');
        fn();
      };
      if (on) sel = c;
      return c;
    };
    if (mode === 'presets') {
      for (const p of f.presets || []) {
        const s = p.spec || p,
          st = gstats(s);
        card(
          p.name,
          partIcon(p.icon, 120, 40),
          same(s, spec),
          () => apply({ ...clone(s), finish: spec.finish !== 'factory' ? spec.finish : s.finish }),
          null,
          'pre',
          s,
        );
      }
      if (f.bases?.length > 1)
        for (const b of f.bases) card(b.name, partIcon(b.icon, 90, 40), spec.base === b.id, () => part('base', b.id), [['', 'Receiver']]);
    } else if (mode === 'finish')
      for (const q of G.arsenal.finishes || []) {
        const sw = el('i', 'sw');
        sw.style.background = q.c
          ? `conic-gradient(${q.c.map((c, i) => `${c} ${i * 25}% ${i * 25 + 25}%`).join(',')}) 0 0/50% 50%`
          : q.a
            ? `linear-gradient(135deg,${q.a} 55%,${q.b || q.a} 55%)`
            : 'linear-gradient(135deg,#4b4d53 55%,#8a5a34 55%)';
        card(
          q.name,
          sw,
          (spec.finish || 'factory') === q.id,
          () => {
            const s = clone(spec);
            s.finish = q.id;
            apply(s);
          },
          null,
          'fin',
        );
      }
    else if (slot && f.slots[slot]) {
      const S = f.slots[slot],
        cur = spec.parts?.[slot] || null;
      if (!S.required) card('None', null, !cur, () => part(slot, null), [['', 'Leave it off']], 'none', with_(slot, null));
      for (const o of S.options) {
        const ls = [...(o.pros || []).slice(0, 2).map(x => ['p', x]), ...(o.cons || []).slice(0, 2).map(x => ['c', x])].slice(0, 3);
        if (!ls.length) ls.push(['', o.requires?.[0] || 'Standard part']);
        const w = with_(slot, o.id);
        const c = card(o.name, partIcon(o.icon, 58, 27), cur === o.id, () => part(slot, o.id), ls, '', w);
        c.addEventListener('pointerenter', e => {
          if (e.pointerType === 'mouse') bars(w);
        });
        c.addEventListener('pointerleave', e => {
          if (e.pointerType === 'mouse') bars();
        });
      }
    }
    if (keep) t.scrollLeft = sc;
    else if (sel) t.scrollLeft = sel.offsetLeft - t.clientWidth / 2 + sel.offsetWidth / 2;
  }
  const same = (a, b) =>
    a &&
    b &&
    a.family === b.family &&
    a.base === b.base &&
    JSON.stringify(
      Object.entries(a.parts || {})
        .filter(x => x[1])
        .sort(),
    ) ===
      JSON.stringify(
        Object.entries(b.parts || {})
          .filter(x => x[1])
          .sort(),
      );
  function gallery() {
    // tap the gun's name: every gun of this slot with its picture
    E.pick?.remove();
    const g = (E.pick = el('div', 'gpick', E.p)),
      h = el('header', 'mh', g),
      x = el('button', 'bk', h);
    x.append(icon('back', 18));
    x.setAttribute('aria-label', 'Back');
    x.onclick = () => {
      U.click('back');
      g.remove();
    };
    el('h2', '', h).textContent = which === 'primary' ? 'Primary guns' : 'Sidearms';
    const l = el('div', 'gal scroll', g);
    for (const f of fam()) {
      const c = el('button', 'gcard' + (f.id === spec.family ? ' on' : ''), l),
        k = career.guns[f.id] || 0;
      c.append(partIcon((f.presets || [])[0]?.icon, 150, 52));
      el('b', '', c).textContent = f.name;
      el('span', '', c).textContent = f.role || '';
      if (k) {
        const q = el('em', '', c);
        q.textContent = k;
        q.append(icon('skull', 12));
      }
      c.onclick = () => {
        U.click('equip');
        g.remove();
        if (f.id !== spec.family) {
          slot = null;
          mode = 'presets';
          apply(defSpec(f.id));
        }
      };
      if (f.id === spec.family)
        requestAnimationFrame(() => {
          l.scrollTop = c.offsetTop - l.clientHeight / 3;
        });
    }
  }
  function setup() {
    spec = clone(lo.list[li][which] || defSpec(which === 'primary' ? 'ar' : 'pistol') || { family: '', parts: {} });
    hist = [];
    base = null;
    slot = null;
    mode = 'presets';
    const r = P()?.setSpec?.(spec);
    r?.then?.(() => {
      relayout = 1;
    });
    P()?.focusSlot?.(null);
    title();
    bars();
    chipsBuild();
    tray();
  }
  return {
    get spec() {
      return spec;
    },
    apply,
    pick(s) {
      slot = s;
      mode = 'slot';
      P()?.focusSlot?.(s);
      chipsBuild();
      tray();
    },
    build(p, o) {
      li = o?.li ?? lo.edit;
      which = o?.slot || 'primary';
      E = { p, bars: {} };
      E.stage = el('div', 'stage', p);
      E.lines = el('canvas', 'lines', p);
      E.lg = E.lines.getContext('2d');
      E.chips = el('div', 'chips', p);
      const h = U.head(p, '', null);
      const gn = el('button', 'gname', h);
      E.name = h.querySelector('h2');
      gn.append(E.name, icon('swap', 14));
      gn.setAttribute('aria-label', 'Choose another gun');
      gn.onclick = () => {
        U.click();
        gallery();
      };
      E.role = el('span', 'sub', h);
      el('span', 'grow', h);
      const ks = el('div', 'seg kn', h);
      lo.list.forEach((l, i) => {
        const b = el('button', i === li ? 'on' : '', ks, String(i + 1));
        b.title = l.name;
        b.setAttribute('aria-label', 'Loadout ' + l.name);
        b.onclick = () => {
          U.click();
          li = lo.edit = i;
          [...ks.children].forEach((q, j) => q.classList.toggle('on', j === i));
          setup();
        };
      });
      U.seg(
        h,
        [
          ['primary', 'Primary'],
          ['secondary', 'Secondary'],
        ],
        which,
        v => {
          which = v;
          setup();
        },
      );
      const rb = el('div', 'rose', p);
      E.rose = el('canvas', '', rb);
      E.delta = el('ul', '', rb);
      const sp = el('div', 'stats', p);
      for (const [k, n] of BARS) {
        const r = el('div', 'b', sp);
        el('span', '', r).textContent = n;
        const x = el('em', '', r),
          nn = el('b', '', r),
          tr = el('div', '', r),
          f = el('i', '', tr),
          d = el('u', '', tr);
        E.bars[k] = { f, d, n: nn, x };
      }
      E.nums = el('div', 'nums', sp);
      E.msg = el('div', 'gmsg', p);
      const t = (E.tray = el('div', 'tray', p)),
        tt = el('div', 'tt', t);
      E.tabs = el('div', 'seg', tt);
      for (const [m, n] of [
        ['presets', 'Builds'],
        ['finish', 'Finish'],
        ['slot', 'Part'],
      ]) {
        const b = el('button', '', E.tabs);
        b._m = m;
        b.textContent = n;
        b.onclick = () => {
          U.click();
          mode = m;
          if (m !== 'slot') P()?.focusSlot?.(null);
          chipsBuild();
          tray();
        };
        if (m === 'slot') E.slotTab = b;
      }
      el('span', 'grow', tt);
      E.undo = U.btn(
        tt,
        'Undo',
        () => {
          const s = hist.pop();
          if (s) {
            if (s.family !== spec.family) slot = null;
            apply(s, true);
          }
        },
        'sm',
        'back',
      );
      U.btn(
        tt,
        'Randomize',
        () => {
          let s = null;
          try {
            const f = spec.family;
            for (let i = 0; i < 12 && !s; i++) {
              const r = G.arsenal.randomize?.(f) || G.arsenal.randomSpec?.('attack', i, f);
              if (r && r.family === f) s = r;
            }
          } catch {}
          if (!s) {
            s = clone(spec);
            for (const k in F()?.slots || {}) {
              const S = F().slots[k],
                n = S.options.length;
              const i = Math.floor(Math.random() * (n + (S.required ? 0 : 1.5)));
              if (i < n) s.parts[k] = S.options[i].id;
              else delete s.parts[k];
            }
            const q = G.arsenal.finishes;
            if (q?.length) s.finish = q[Math.floor(Math.random() * q.length)].id;
          }
          apply(s);
        },
        'sm',
        'dice',
      );
      E.cards = el('div', 'cards scroll', t);
      E.cards.addEventListener(
        'wheel',
        e => {
          E.cards.scrollLeft += e.deltaY + e.deltaX;
        },
        { passive: true },
      );
      const st = E.stage,
        pts = new Map();
      let pd = 0;
      st.addEventListener('pointerdown', e => {
        pts.set(e.pointerId, [px(e), py(e)]);
        try {
          st.setPointerCapture(e.pointerId);
        } catch {}
      });
      st.addEventListener('pointermove', e => {
        const q = pts.get(e.pointerId);
        if (!q) return;
        const x = px(e),
          y = py(e);
        if (pts.size === 1) P()?.rotate?.((x - q[0]) * 0.01, (y - q[1]) * 0.008);
        q[0] = x;
        q[1] = y;
        if (pts.size === 2) {
          const [a, b] = [...pts.values()],
            d = Math.hypot(a[0] - b[0], a[1] - b[1]);
          if (pd) P()?.zoom?.(d / pd);
          pd = d;
        }
      });
      const up = e => {
        pts.delete(e.pointerId);
        pd = 0;
      };
      st.addEventListener('pointerup', up);
      st.addEventListener('pointercancel', up);
      st.addEventListener('wheel', e => P()?.zoom?.(e.deltaY < 0 ? 1.08 : 0.93), { passive: true });
      if (P()?.render)
        setStage(() => {
          const r = G.renderer;
          r.setViewport(view.l, G.h - view.t - G.h * view.k, G.w * view.k, G.h * view.k);
          P().render();
          r.setViewport(0, 0, G.w, G.h);
          if (relayout) {
            relayout = 0;
            chipsPlace();
          }
          lines();
        });
      P()?.show?.(true);
      setup();
      this.layout();
    },
    layout() {
      if (!E.p) return;
      const d = Math.min(2, devicePixelRatio || 1),
        c = E.lines,
        s = M.s,
        small = document.documentElement.classList.contains('compact');
      c._d = d;
      c.width = M.w * d;
      c.height = M.h * d;
      const x = M.sl + (small ? 134 : 184) * s,
        w = M.w - M.sr - 12 * s - x,
        t = E.p.querySelector('.mh').offsetHeight + 4 * s,
        b = M.h - E.tray.offsetHeight - 3 * s,
        ch = Math.max(30, 34 * s);
      E.box = { x, w, t, b: b - ch, ch };
      const cx = x + w / 2,
        cy = (t + b) / 2 + 2 * s,
        k = Math.max(1 + (2 * Math.abs(cx - M.w / 2)) / M.w, 1 + (2 * Math.abs(cy - M.h / 2)) / M.h);
      view.k = k;
      view.l = cx - (M.w * k) / 2;
      view.t = cy - (M.h * k) / 2;
      P()?.setView?.((w * 1.08) / k, ((b - t) * 0.94) / k);
      relayout = 1;
      if (!P()) chipsPlace();
      bars();
    },
    update() {},
    hide() {
      setStage(null);
      P()?.show?.(false);
      E = {};
      chips = [];
      saveLoadouts();
    },
  };
}
