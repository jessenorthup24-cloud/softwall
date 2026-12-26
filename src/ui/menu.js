import { G, clamp } from '../core/ctx.js';
import { kitText } from '../body/dress.js';
import { ENEMY, XH, el, M, settings, setSetting, saveSettings, store, DEFAULTS, px, py } from './settings.js';
import { icon, setIcon } from './icons.js';
import { gyroPanel } from './gyropanel.js';
import { input, keyHint, enableGyro, gadgetIcon, goFullscreen, padTurn } from './input.js';
import { pad, canShake } from './pad.js';
import { hud, drawBoard } from './hud.js';
import { drawLogo } from './logo.js';
import { lo, loadLoadouts, saveLoadouts, cfgOf, famName, famCls, gstats } from './loadouts.js';
import { gunsmith, gunPic } from './gunsmith.js';
import { career } from './career.js';
import { coach, goKey } from './coach.js';
import { setStage, stand } from './stage.js';
import { art } from './art.js';
import { TOUCH_K, accelCurve } from './input.js';
import { drawPlan, planHit } from './plan.js';
import { setTier, detectTier } from '../core/quality.js';
let root,
  cur = null,
  stack = [],
  S = {},
  roundT = 0,
  held = 0, // finger down on Watch replay since
  rePick = null;
const cfg = { mode: 'siege', quiet: true, startSide: 'attack', difficulty: 'veteran', site: null, spawn: 0, ...store.get('setup', {}) };
const click = n => G.audio.play?.(n || 'click'),
  $ = (t, c, p, h) => el(t, c, p, h);
export function btn(p, label, fn, c = '', ic) {
  const b = $('button', 'btn ' + c, p);
  if (ic) b.append(icon(ic, 16, /hot/.test(c) ? '#15130f' : undefined, { mono: /hot/.test(c) }));
  $('span', '', b).textContent = label;
  b.addEventListener('click', e => {
    click();
    fn(e);
  });
  return b;
}
function head(p, title, back, sub) {
  const h = $('header', 'mh', p),
    b = $('button', 'bk', h);
  b.append(icon('back', 18));
  b.setAttribute('aria-label', 'Back');
  b.onclick = () => {
    click('back');
    back ? back() : menu.back();
  };
  $('h2', '', h).textContent = title;
  if (sub) $('span', 'sub', h).textContent = sub;
  return h;
}
export function seg(p, opts, val, fn) {
  const s = $('div', 'seg', p);
  const set = v => {
    for (const b of s.children) b.classList.toggle('on', b._v === v);
  };
  for (const [v, t] of opts) {
    const b = $('button', '', s);
    b.textContent = t;
    b._v = v;
    b.onclick = () => {
      click();
      set(v);
      fn(v);
    };
  }
  set(val);
  s.set = set;
  return s;
}
const L = () => G.world.layout || {},
  sites = () => L().sites || [],
  spawns = () => L().spawns?.attack || [],
  sideName = s => (s === 'attack' ? 'Attack' : 'Defend');

export const menu = {
  blocking: false,
  screen: null,
  cfg,
  show(name, o) {
    if (!root) return;
    if (name !== cur && cur && !o?.back) stack.push(cur);
    if (name === 'title') stack = [];
    S[cur]?.hide?.();
    cur = this.screen = name;
    root.innerHTML = '';
    root.className = 'on s-' + name;
    const p = $('section', 'scr ' + name, root);
    this.blocking = name !== 'roundend';
    root.parentNode.classList.toggle('menuing', this.blocking);
    if (G.match.phase === 'menu') G.vmVisible = false;
    // the round end screen has a button on it, so a mouse player needs his cursor back
    if (this.blocking || input.device === 'mouse') {
      input.releaseAll?.();
      if (document.pointerLockElement) document.exitPointerLock();
    }
    if (settings.hudScale !== 1) this.relayout();
    S[name].build(p, o);
    G.emit('menu', name);
  },
  hide() {
    S[cur]?.hide?.();
    cur = this.screen = null;
    stack = [];
    this.blocking = false;
    if (root) {
      root.className = '';
      root.innerHTML = '';
      root.parentNode.classList.remove('menuing');
    }
    if (settings.hudScale !== 1) this.relayout();
    G.emit('menu', null);
    input.requestLock?.();
  },
  back() {
    const p = stack.pop();
    if (p) this.show(p, { back: true });
    else if (G.match.phase === 'menu') this.show('title');
    else this.resume();
  },
  pause() {
    if (G.match.phase === 'menu' || G.match.phase === 'over' || this.blocking || G.replay?.active) return;
    G.paused = true;
    this.show('pause');
    G.audio.duck?.(true);
  },
  resume() {
    G.paused = false;
    G.audio.duck?.(false);
    this.hide();
  },
  escape() {
    if (cur === 'pause') this.resume();
    else if (cur === 'title' || going) return;
    else if (cur === 'deploy' || cur === 'matchend') return;
    else if (this.blocking) {
      click('back');
      this.back();
    } else this.pause();
  },
  layout() {
    S[cur]?.layout?.();
  },
  // a replay was watched for ms: every running countdown waited
  shift(ms) {
    if (roundT) roundT += ms;
    if (S.redeploy.t) S.redeploy.t += ms;
  },
  update() {
    S[cur]?.update?.();
    if (held && performance.now() - held > 6000) held = 0;
    if (roundT && !held && performance.now() > roundT) {
      roundT = 0;
      if (G.match.phase === 'end' && nextSide()) this.show('redeploy', { back: true });
    }
  },
  relayout() {},
  // the right stick on the strip in the settings. True: it was used
  feel: null,
  onPhase(e) {
    if (e.phase === 'prep' || e.phase === 'action') {
      roundT = 0;
      if (this.blocking && cur !== 'pause' && !(cur === 'settings' || cur === 'how')) this.hide();
      else if (cur === 'roundend') this.hide();
    }
    if (e.phase === 'menu' && cur && !['title', 'setup', 'deploy', 'loadout', 'gunsmith', 'settings', 'how', 'operators', 'career'].includes(cur))
      this.show('title');
  },
};
// a mouse has to be fetched first, so the round end screen stays a little longer for it
const stay = () => (input.device === 'mouse' ? 4800 : 2600);
const nextSide = () => {
  const m = G.match,
    s = m.score || [0, 0];
  if (m.mode !== 'siege') return null;
  if (Math.max(...s) >= (m.winsNeeded || 3) || m.round >= (m.maxRounds || 5)) return null;
  return m.side === 'attack' ? 'defend' : 'attack';
};
export function buildMenu(r) {
  root = $('div', '', r);
  root.id = 'menu';
  loadLoadouts();
  G.on('roundEnd', e => {
    const show = () => {
      if (G.match.phase !== 'end') return;
      menu.show('roundend', { back: true, e });
      roundT = performance.now() + stay();
    };
    if (!G.replay?.finale?.(e, show)) show(); // the deciding kill plays first
  });
  G.on('matchEnd', e => {
    roundT = 0;
    menu.show('matchend', { back: true, e });
  });
  addEventListener('keydown', e => {
    if (e.code !== 'KeyR' || e.repeat || e.ctrlKey || e.metaKey || G.replay?.active || (cur !== 'roundend' && cur !== 'redeploy')) return;
    root.querySelector('.wr')?.click();
  });
  G.on('device', () => S[cur]?.device?.());
  G.on('pad', () => S[cur]?.device?.());
  document.addEventListener('pointerdown', () => G.audio.unlock?.(), true);
  document.addEventListener('keydown', () => G.audio.unlock?.(), true);
}

// ------------------------------------------------------------------ title
S.title = {
  build(p) {
    const l = $('div', 'tl', p),
      c = $('canvas', 'logo', l);
    const d = () => drawLogo(c);
    d();
    document.fonts?.load('20px SWDisplay').then(d, () => {});
    document.fonts?.ready.then(d, () => {});
    let tries = 0;
    const wait = () => {
      if ([...(document.fonts || [])].some(f => /SWDisplay/.test(f.family) && f.status === 'loaded')) return d();
      document.fonts?.load('20px SWDisplay').catch(() => {});
      if (++tries < 40) setTimeout(wait, 150);
    };
    wait();
    $('p', 'tag', l).textContent = 'Any wall can be a door.';
    const n = $('nav', '', l);
    btn(n, 'Play', () => menu.show('setup'), 'hot big', 'play');
    btn(n, 'Loadout', () => menu.show('loadout'), '', 'bullet');
    btn(n, 'Gunsmith', () => menu.show('gunsmith', { li: lo.attack, slot: 'primary' }), '', 'hammer');
    btn(n, 'Operators', () => menu.show('operators'), '', 'op');
    btn(n, 'Career', () => menu.show('career'), '', 'stats');
    const f = $('div', 'tf', p);
    btn(f, 'Settings', () => menu.show('settings'), 'sm', 'gear');
    btn(f, 'How to play', () => menu.show('how'), 'sm', 'hand');
    const w = $('div', 'ts', p);
    $('b', '', w).textContent = L().name || 'Marlowe Lane';
    $('span', '', w).textContent = `${G.q?.team || 5}v${G.q?.team || 5} siege, hostage rescue or Huntdown${L().id === 'estate' || G.maps?.id === 'estate' ? ', and the Estate raid' : ''}`;
    if (pad.blocked === 'page') $('span', 'np', w).textContent = 'Controllers only work in the web app: ' + WEB;
  },
};
// ------------------------------------------------------------------ setup
const DIFF = [
  ['recruit', 'Recruit', 'Slow to react, sprays wide'],
  ['veteran', 'Veteran', 'Holds angles, pushes noise'],
  ['elite', 'Elite', 'Shoots through what you hide behind'],
];
S.setup = {
  build(p) {
    head(p, 'Match setup');
    const g = $('div', 'cols', p),
      a = $('div', 'col', g),
      b = $('div', 'col', g);
    let place = G.maps.id;
    const all = G.maps.choices();
    if (all.length > 1) {
      $('h3', '', a).textContent = 'Where';
      const w = $('div', 'maps', a);
      p.classList.add('two');
      for (const m of all) {
        const c = $('button', 'map' + (m.id === place ? ' on' : ''), w),
          i = $('img', '', c);
        i.src = new URL(`../../assets/maps/${m.id}.webp`, import.meta.url).href;
        i.alt = '';
        const t = $('span', '', c);
        $('b', '', t).textContent = m.name;
        $('i', '', t).textContent = m.about;
        c.onclick = () => {
          click();
          place = m.id;
          if (m.id === 'estate') cfg.mode = 'raid'; // that is what the place is for
          else if (cfg.mode === 'raid') cfg.mode = 'siege';
          modes();
          for (const q of w.children) q.classList.toggle('on', q === c);
        };
      }
    }
    $('h3', '', a).textContent = 'Play';
    const sc = $('div', 'sides four five', a),
      now = () => (cfg.mode !== 'siege' ? cfg.mode : cfg.startSide),
      under = $('div', 'under', a);
    const rules = () => {
      under.innerHTML = '';
      if (now() === 'hunt' || now() === 'raid') {
        $('p', 'note', under).textContent = now() === 'raid' ? 'Everybody down, all the drugs secured. House, cellar and gardens.' : 'Clear every room, set the defuser, hold for a minute.';
        seg(
          under,
          [
            [false, 'With your squad'],
            [true, 'Solo'],
          ],
          !!cfg.solo,
          v => (cfg.solo = v),
        );
        return;
      }
      if (now() === 'sandbox') return void ($('p', 'note', under).textContent = 'A spawn gun, slow time, light gravity. No clock and nothing to lose.');
      if (now() !== 'rescue') return void ($('p', 'note', under).textContent = 'You swap sides every round. First to three wins.');
      $('p', 'note', under).textContent = 'In unseen, out with the hostage, while more men come.';
      seg(
        under,
        [
          [true, 'Suppressors on'],
          [false, 'Off'],
        ],
        cfg.quiet !== false,
        v => (cfg.quiet = v),
      );
    };
    const modes = () => {
      sc.textContent = '';
      const own = place === 'estate'; // one mission belongs to one map
      if (!own && cfg.mode === 'raid') cfg.mode = 'siege';
      sc.classList.toggle('five', !own);
      for (const [s, n, t, ic] of [
        ...(own ? [['raid', 'Estate raid', 'Everyone down, all drugs secured.', 'evidence']] : []),
        ['attack', 'Attack', 'Plant it, or clear them out.', 'breach'],
        ['defend', 'Defend', 'Fortify and keep them out.', 'reinforce'],
        ['rescue', 'Rescue', 'Bring the hostage out alive.', 'follow'],
        ['hunt', 'Huntdown', 'Clear it out, defuse the bomb.', 'target'],
        ['sandbox', 'Sandbox', 'Spawn anything. Break everything.', 'dice'],
      ]) {
        const c = $('button', 'side ' + s + (now() === s ? ' on' : ''), sc);
        c.append(icon(ic, 40));
        $('b', '', c).textContent = n;
        $('span', '', c).textContent = t;
        c.onclick = () => {
          click();
          cfg.mode = ['rescue', 'hunt', 'raid', 'sandbox'].includes(s) ? s : 'siege';
          if (cfg.mode === 'siege') cfg.startSide = s;
          for (const q of sc.children) q.classList.toggle('on', q === c);
          rules();
        };
      }
      rules();
    };
    modes();
    $('h3', '', b).textContent = 'Opposition';
    const dl = $('div', 'list', b);
    for (const [id, n, t] of DIFF) {
      const c = $('button', 'row' + (cfg.difficulty === id ? ' on' : ''), dl);
      $('b', '', c).textContent = n;
      $('span', '', c).textContent = t;
      c.onclick = () => {
        click();
        cfg.difficulty = id;
        for (const q of dl.children) q.classList.toggle('on', q === c);
      };
    }
    $('h3', '', b).textContent = 'Graphics';
    seg(
      b,
      [
        ['auto', 'Auto'],
        ['low', 'Low'],
        ['med', 'Medium'],
        ['high', 'High'],
      ],
      settings.tier,
      setQuality,
    );
    const f = $('footer', 'mf', p);
    $('span', 'grow', f);
    btn(
      f,
      'Next',
      async () => {
        if (place !== G.maps.id) {
          cfg.site = null; // rooms and starting places of the other map
          cfg.spawn = 0;
          if (!(await travel(place))) return;
        }
        store.set('setup', cfg);
        menu.show('deploy');
      },
      'hot big',
      'play',
    );
  },
};
// to another map: takes the old one apart and builds the new one, which takes some seconds
let going = false;
async function travel(id) {
  if (going) return false;
  going = true;
  const m = G.maps.list.find(q => q.id === id),
    w = $('div', 'travel', root);
  $('b', '', w).textContent = m.name;
  const bar = $('s', '', $('i', '', w)),
    s = $('span', '', w);
  try {
    await G.maps.use(id, async (t, f) => {
      s.textContent = t;
      bar.style.width = f * 100 + '%';
      await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); // let it be seen before the work begins
    });
  } catch (e) {
    console.error(e);
    s.textContent = 'This map did not load. Check the connection and try again.';
    bar.parentNode.remove();
    btn(w, 'Go back', () => location.reload(), 'hot'); // the old map is half taken apart: start it afresh
    return false;
  }
  going = false;
  w.remove();
  return cur === 'setup';
}
function setQuality(t) {
  setSetting('tier', t);
  try {
    setTier(t === 'auto' ? detectTier() : t);
  } catch (e) {
    console.error(e);
  }
}
// ------------------------------------------------------------------ deploy (round 1) and redeploy (between rounds)
function options(side) {
  return side === 'attack' ? spawns().map((s, i) => [i, s.name]) : [[null, 'Any site'], ...sites().map(s => [s.id, s.name])];
}
function deployBody(p, side, compact) {
  const wrap = $('div', 'dep', p),
    pl = $('div', 'plan', wrap),
    cv = $('canvas', '', pl),
    lg = $('div', 'lv', pl),
    r = $('div', 'dr', wrap);
  let level = 0;
  const cur = () => (side === 'attack' ? cfg.spawn : cfg.site);
  const draw = () => {
    const s = side === 'defend' && sites().find(q => q.id === cfg.site);
    if (s) level = s.level ?? 0;
    drawPlan(cv, { side, level, spawn: cfg.spawn, site: side === 'defend' ? cfg.site : undefined });
    for (const b of lg.children) b.classList.toggle('on', b._l === level);
  };
  const pick = v => {
    side === 'attack' ? (cfg.spawn = v) : (cfg.site = v);
    store.set('setup', cfg);
    if (rePick) rePick();
    for (const b of ol.children) b.classList.toggle('on', b._v === v);
    draw();
  };
  for (const l of (L().levels || []).slice().sort((a, b) => b.y - a.y)) {
    const b = $('button', '', lg);
    b._l = l.id;
    b.textContent = G.map.words.LEVEL[l.id];
    b.onclick = () => {
      click();
      if (side === 'defend' && cfg.site && sites().find(q => q.id === cfg.site)?.level !== l.id) pick(null);
      level = l.id;
      draw();
    };
  }
  $('h3', '', r).textContent = side === 'attack' ? 'Start at' : 'Defend';
  const ol = $('div', 'opts', r);
  for (const [v, t] of options(side)) {
    const b = $('button', 'opt' + (v === cur() ? ' on' : ''), ol);
    b._v = v;
    b.textContent = t;
    b.onclick = () => {
      click();
      pick(v);
    };
  }
  cv.addEventListener('pointerdown', e => {
    const h = planHit(cv, e, side);
    if (h !== undefined) {
      click();
      pick(h);
    }
  });
  $('h3', '', r).textContent = 'Loadout';
  const ks = $('div', 'kits scroll', r);
  const drawKits = () => {
    ks.innerHTML = '';
    const own = lo.field[side]; // put together during the last round on this side
    if (own) {
      const c = $('button', 'kit on', ks);
      $('b', '', c).textContent = 'As last time';
      const w = $('div', '', c);
      w.append(gunPic(own.primary, 64, 22) || icon(famCls(own.primary), 14));
      for (const g of own.gadgets) w.append(icon(gadgetIcon(g), 17));
    }
    lo.list.forEach((l, i) => {
      const c = $('button', 'kit' + (i === lo[side] && !own ? ' on' : ''), ks);
      $('b', '', c).textContent = l.name;
      const w = $('div', '', c);
      w.append(gunPic(l.primary, 64, 22) || icon(famCls(l.primary), 14));
      for (const g of l[side]) w.append(icon(gadgetIcon(g), 17));
      c.onclick = () => {
        click();
        lo[side] = i;
        lo.field[side] = null;
        saveLoadouts();
        drawKits();
        if (rePick) rePick();
      };
      if (i === lo[side] && !own)
        requestAnimationFrame(() => {
          ks.scrollLeft = c.offsetLeft - ks.clientWidth / 2 + c.offsetWidth / 2;
        });
    });
  };
  drawKits();
  const gg = $('div', 'gads', r),
    defs = G.gadgets.defs || {};
  const drawG = () => {
    gg.innerHTML = '';
    for (const id of cfgOf(side).gadgets) {
      const d = defs[id] || { name: id, desc: '' },
        c = $('div', 'gd', gg);
      c.append(icon(gadgetIcon(id), 24));
      const t = $('div', '', c);
      $('b', '', t).textContent = d.name + (d.count && d.count < 10 ? ' ×' + d.count : '');
      $('span', '', t).textContent = d.desc || '';
    }
  };
  drawG();
  ks.addEventListener('click', drawG);
  S[compact ? 'redeploy' : 'deploy'].layout = draw;
  requestAnimationFrame(draw);
  return draw;
}
S.deploy = {
  build(p) {
    if (cfg.mode === 'raid' && !G.raid?.here) cfg.mode = 'siege'; // chosen for another map
    const res = cfg.mode !== 'siege',
      raid = cfg.mode === 'raid',
      hunt = cfg.mode === 'hunt' || raid, // both alone or with the squad
      play = cfg.mode === 'sandbox',
      side = res ? 'attack' : cfg.startSide;
    lo.field.attack = lo.field.defend = null; // a new match starts from the saved ones
    head(p, play ? 'Sandbox' : raid ? 'Estate raid' : hunt ? 'Huntdown' : res ? 'Hostage rescue' : side === 'attack' ? 'Attack' : 'Defend', null, play ? 'Free play' : hunt ? (cfg.solo ? 'Solo' : 'With your squad') : res ? 'One mission' : 'Round 1');
    deployBody(p, side);
    const f = $('footer', 'mf', p);
    btn(f, 'Edit loadout', () => menu.show('loadout', { li: lo[side] }), 'sm', 'bullet');
    btn(f, lookOf(side)?.name ? cap(lookOf(side).name) : 'Operator', () => menu.show('operators', { side }), 'sm', 'op');
    $('span', 'grow', f);
    const b = btn(
      f,
      'Start',
      async () => {
        b.disabled = true;
        b.querySelector('span').textContent = 'Loading guns';
        input.toggles.ads = input.toggles.crouch = false;
        store.set('setup', cfg);
        const o = other(side);
        if (o === 'attack') cfg.spawn ||= 0;
        try {
          await G.match.start({
            mode: cfg.mode,
            solo: hunt && !!cfg.solo,
            quiet: cfg.quiet !== false,
            difficulty: cfg.difficulty,
            startSide: side,
            site: side === 'defend' ? cfg.site : null,
            spawn: cfg.spawn,
            attack: cfgOf('attack'),
            defend: cfgOf('defend'),
          });
        } catch (e) {
          console.error(e);
        }
        if (cur === 'deploy') menu.hide();
      },
      'hot big',
      'play',
    );
  },
};
const cap = s => s.charAt(0) + s.slice(1).toLowerCase(),
  lookOf = side => {
    const L = G.ops.LOOKS?.[side] || [];
    return L.find(l => l.id === lo.looks[side]) || L[0];
  };
const other = s => (s === 'attack' ? 'defend' : 'attack');
S.redeploy = {
  build(p) {
    const side = nextSide() || 'attack';
    const h = $('header', 'mh', p);
    $('h2', '', h).textContent = 'Next: ' + (side === 'attack' ? 'Attack' : 'Defend');
    $('span', 'sub', h).textContent = 'Round ' + (G.match.round + 1);
    this.c = $('span', 'cd', h);
    watchBtn(p, h);
    this.t = performance.now() + 9000 - stay();
    const apply = () => {
      const c = G.match.cfg;
      if (!c) return;
      c.site = side === 'defend' ? cfg.site : null;
      c.spawn = cfg.spawn;
      c[side] = cfgOf(side);
    };
    rePick = apply;
    apply();
    deployBody(p, side, true);
  },
  update() {
    const s = Math.max(0, Math.ceil((this.t - performance.now()) / 1000));
    if (this.c && this.c._s !== s) {
      this.c._s = s;
      this.c.textContent = s ? 'Starts in ' + s : 'Moving out';
    }
  },
  hide() {
    rePick = null;
  },
};
// "Watch replay" for the round just played
function watchBtn(p, at, c = 'sm') {
  const r = G.replay?.rounds?.at(-1);
  if (!r || r.round !== G.match.round) return;
  const b = btn(at, input.device === 'mouse' ? 'Watch replay (R)' : input.device === 'pad' ? `Watch replay (${pad.label('Y')})` : 'Watch replay', () => G.replay.watch(r), c + ' wr', 'play');
  void p;
  b.addEventListener('pointerenter', e => e.pointerType === 'mouse' && (held = performance.now()));
  b.addEventListener('pointerleave', e => e.pointerType === 'mouse' && (held = 0));
  // a slow, held press counts too: browsers send no click after one. The next screen waits while the finger is down
  let at0 = null;
  b.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') return;
    at0 = [e.clientX, e.clientY];
    held = performance.now();
  });
  b.addEventListener('pointerup', e => {
    const a = at0;
    at0 = null;
    held = 0;
    if (a && Math.hypot(e.clientX - a[0], e.clientY - a[1]) < 30) b.click();
  });
  b.addEventListener('pointercancel', () => (held = 0));
  b.addEventListener('touchend', e => e.cancelable && e.preventDefault(), { passive: false });
  return b;
}
// ------------------------------------------------------------------ round end (does not block the game)
const WHY = {
  eliminated: ['Every defender down', 'Every attacker down'],
  time: 'Time ran out',
  detonated: 'The charge went off',
  defused: 'The charge was defused',
  rescued: 'The hostage is safe',
  hostage: 'The hostage was killed',
  disarmed: 'The bomb is dead',
  exploded: 'The bomb went off',
  secured: 'Everybody down, everything secured',
};
// missions: what they are called, and what it says when they went well
const JOB = { rescue: ['Hostage rescue', 'Hostage rescued'], hunt: ['Huntdown', 'Bomb defused'], raid: ['Estate raid', 'Estate secured'], sandbox: ['Sandbox', 'Sandbox'] };
S.roundend = {
  build(p, { e } = {}) {
    const us = e?.winner === 'us',
      b = $('div', 're ' + (us ? 'win' : 'lose'), p);
    const res = G.match.mode !== 'siege';
    $('em', '', b).textContent = JOB[G.match.mode]?.[0] || 'Round ' + G.match.round;
    $('h1', '', b).textContent = res ? (us ? JOB[G.match.mode][1] : 'Mission failed') : us ? 'Round won' : 'Round lost';
    const y = WHY[e?.reason] || '';
    $('p', '', b).textContent = Array.isArray(y) ? (us ? 'You wiped them out' : 'Your squad was wiped out') : y;
    if (!res) {
      const s = $('div', 'rs', b);
      $('b', 'us', s).textContent = G.match.score[0];
      $('i', '', s);
      $('b', 'th', s).textContent = G.match.score[1];
    }
    watchBtn(p, b, 'hot');
  },
};
// ------------------------------------------------------------------ match end
S.matchend = {
  build(p, { e } = {}) {
    const m = G.match,
      s = e?.stats || m.stats || {},
      t = hud.track,
      sc = e?.score || m.score || [0, 0];
    p.classList.add(e?.won ? 'win' : 'lose');
    const a = $('div', 'ml', p);
    const res = m.mode !== 'siege';
    $('h1', '', a).textContent = res ? (e?.won ? JOB[m.mode][1] : 'Mission failed') : e?.won ? 'House secured' : 'House lost';
    if (res) {
      const y = WHY[m.result?.reason];
      $('p', 'why', a).textContent = Array.isArray(y) ? 'Your squad was wiped out' : y || '';
    } else {
      const q = $('div', 'rs', a);
      $('b', 'us', q).textContent = sc[0];
      $('i', '', q);
      $('b', 'th', q).textContent = sc[1];
    }
    const pt = $('div', 'pts', a);
    $('b', '', pt).textContent = (s.score || 0).toLocaleString('en-US');
    $('span', '', pt).textContent = 'points';
    const g = $('div', 'st', a),
      acc = t.shots ? Math.round(Math.min(1, t.hits / t.shots) * 100) : 0;
    for (const [n, v] of [
      ['Kills', s.kills || 0],
      ['Deaths', s.deaths || 0],
      ['Headshots', s.headshots || 0],
      ['Wallbangs', t.wallbangs],
      ['Accuracy', acc + '%'],
      ['Damage', Math.round(s.damage || 0)],
      ['Breaches', s.breaches || 0],
      ['Downs', s.downs || 0],
      ['Revives', s.revives || 0],
      ['Best streak', t.best],
    ]) {
      const d = $('div', '', g);
      $('b', '', d).textContent = v;
      $('span', '', d).textContent = n;
    }
    const r = $('div', 'mr', p);
    const bd = $('div', 'sb on in', r);
    drawBoard(bd);
    bd.querySelector('.sbh').remove();
    const rs = G.replay?.rounds || [];
    if (rs.length) {
      const w = $('div', 'wrs', r);
      $('b', '', w).textContent = 'Watch replay';
      for (const q of rs) {
        const b = btn(w, res ? 'The mission' : 'Round ' + q.round, () => G.replay.watch(q), 'sm ' + (q.result?.winner === 'us' ? 'won' : 'lost'));
        b.setAttribute('aria-label', 'Watch replay of round ' + q.round);
      }
      if (G.replay.dropped) $('span', '', w).textContent = 'Earlier rounds were cleared to save memory';
    }
    const f = $('footer', 'mf', p);
    btn(
      f,
      'Main menu',
      () => {
        G.match.quit();
        menu.show('title');
      },
      '',
    );
    btn(
      f,
      'Change loadout',
      () => {
        G.match.quit();
        stack = ['title', 'setup', 'deploy'];
        menu.show('loadout', { back: true, li: lo.attack });
      },
      '',
      'helmet',
    );
    $('span', 'grow', f);
    btn(
      f,
      'Play again',
      () => {
        if (!res) cfg.startSide = other(cfg.startSide);
        G.match.quit();
        stack = ['title', 'setup'];
        menu.show('deploy', { back: true });
      },
      'hot big',
      'play',
    );
  },
};
// ------------------------------------------------------------------ pause
S.pause = {
  build(p) {
    const l = $('div', 'pl', p);
    $('h1', '', l).textContent = 'Paused';
    $('p', '', l).textContent = JOB[G.match.mode] ? JOB[G.match.mode][0] : `Round ${G.match.round}, ${G.match.score?.[0] || 0} to ${G.match.score?.[1] || 0}`;
    btn(l, 'Resume', () => menu.resume(), 'hot big', 'play');
    if (G.brief?.log && !G.sandbox?.on) btn(l, "Chief's report", () => menu.show('report'), '', 'shield');
    btn(l, 'Settings', () => menu.show('settings'), '', 'gear');
    btn(l, 'How to play', () => menu.show('how'), '', 'hand');
    const q = btn(
      l,
      'Leave match',
      () => {
        if (!q._a) {
          q._a = 1;
          q.classList.add('warn');
          q.querySelector('span').textContent = input.touch ? 'Tap again to leave' : 'Press again to leave';
          return;
        }
        G.paused = false;
        G.audio.duck?.(false);
        G.match.quit();
        menu.show('title');
      },
      'quiet',
      'dead',
    );
    const b = $('div', 'sb on in', p);
    drawBoard(b);
  },
};
// ------------------------------------------------------------------ the chief's report, to read again
S.report = {
  build(p) {
    head(p, "Chief's report", null, JOB[G.match.mode]?.[0] || 'Round ' + G.match.round);
    G.brief?.page($('div', 'chf-wrap', p));
  },
};
// ------------------------------------------------------------------ settings
const pct = v => Math.round(v * 100) + '%';
S.settings = {
  tab: 'controls',
  build(p) {
    const h = head(p, 'Settings'),
      body = $('div', 'set scroll', p);
    const T = seg(
      h,
      [
        ['controls', 'Controls'],
        ['audio', 'Sound'],
        ['video', 'Picture'],
      ],
      this.tab,
      v => {
        this.tab = v;
        fill();
      },
    );
    T.classList.add('tabs');
    const row = (n, d) => {
      const r = $('div', 'sr', body),
        t = $('div', 'n', r);
      $('b', '', t).textContent = n;
      if (d) $('span', '', t).textContent = d;
      return r;
    };
    const slide = (n, k, a, b, st, f = pct, d, cb) => {
      const r = row(n, d),
        i = $('input', '', r);
      i.type = 'range';
      i.min = a;
      i.max = b;
      i.step = st;
      i.value = settings[k];
      i.setAttribute('aria-label', n);
      const o = $('output', '', r);
      const u = () => {
        o.textContent = f(+i.value);
        i.style.setProperty('--p', ((i.value - a) / (b - a)) * 100 + '%');
      };
      i.oninput = () => {
        settings[k] = +i.value;
        u();
        cb?.(+i.value);
      };
      i.onchange = () => {
        saveSettings();
        click();
      };
      u();
    };
    const tog = (n, k, d, cb) => {
      const r = row(n, d),
        b = $('button', 'tg' + (settings[k] ? ' on' : ''), r, '<i></i>');
      b.setAttribute('aria-label', n);
      b.onclick = () => {
        setSetting(k, !settings[k]);
        b.classList.toggle('on', !!settings[k]);
        click();
        cb?.(settings[k]);
      };
    };
    const choice = (n, k, o, d, cb) =>
      seg(row(n, d), o, settings[k], v => {
        setSetting(k, v);
        cb?.(v);
      });
    const sw = (n, k, map, d) => {
        const s = $('div', 'sws', row(n, d));
        for (const c in map) {
          const b = $('button', settings[k] === c ? 'on' : '', s);
          b.style.setProperty('--c', map[c]);
          b.setAttribute('aria-label', n + ' ' + c);
          b.onclick = () => {
            click();
            setSetting(k, c);
            for (const q of s.children) q.classList.toggle('on', q === b);
            menu.relayout();
          };
        }
      },
      group = t => {
        $('h3', 'grp', body).textContent = t;
      };
    const fill = keep => {
      const at = body.scrollTop;
      body.innerHTML = '';
      menu.feel = null;
      body.scrollTop = 0;
      const t = input.touch,
        stick = input.device === 'pad',
        rl = () => menu.relayout();
      if (this.tab === 'controls') {
        testPad(body);
        if (stick) controller();
        else if (t) {
          slide('Look sensitivity', 'sens', 0.3, 2.5, 0.05);
          slide('Aiming sensitivity', 'adsSens', 0.3, 1.6, 0.05, pct, 'Any sight');
        } else {
          slide('Mouse sensitivity', 'mouseSens', 0.2, 3, 0.05);
          slide('Mouse smoothing', 'mouseSmooth', 0, 1, 0.05, v => (v ? pct(v) : 'Off'), 'Evens out small jumps. More is softer, less is more direct');
          slide('Aiming sensitivity', 'adsSens', 0.3, 1.6, 0.05, pct, 'Any sight');
        }
        slide('Scope sensitivity', 'scopeSens', 0.4, 1.6, 0.05, pct, 'On top of that, for 2x and stronger');
        if (t) {
          slide('Flick boost', 'accel', 0, 1, 0.05, pct, 'Fast swipes turn further');
          tog('Aim assist', 'aimAssist', 'Slows the view near an enemy you can see');
          choice(
            'Layout',
            'layoutPreset',
            [
              ['thumbs', 'Two thumbs'],
              ['claw', 'Claw'],
              ['left', 'Left-handed'],
            ],
            'Claw adds aim and fire under your left index finger',
            () => {
              setSetting('buttonLayout', {});
              input.place();
            },
          );
          const e = row('Button layout', 'Move, resize and fade every button');
          btn(e, 'Edit', () => menu.show('editor'), 'sm', 'move');
          tog('Left fire button', 'leftFire', 'A second aim and fire button for the left thumb', () => input.place());
          tog('Tap to fire', 'tapFire', 'A quick tap on the look side shoots once');
          tog('Auto sprint', 'autoSprint', 'Push the stick all the way to run');
          choice(
            'Gyro aim',
            'gyro',
            [
              [false, 'Off'],
              ['ads', 'Aiming'],
              [true, 'Always'],
            ],
            'Turn the phone to turn the view',
            v => enableGyro(v),
          );
          gyroPanel(body);
          slide('Gyro sensitivity', 'gyroSens', 0.25, 3, 0.05, pct, '100% turns the view as far as you turn the phone. Sights slow it by their zoom');
          tog('Vibration', 'haptics');
        } else tog('Hold to aim', 'adsHold', stick ? `Off makes ${pad.label('LT')} a toggle` : 'Off makes right mouse a toggle');
        if (stick) tog('Auto sprint', 'autoSprint', 'Push the stick all the way to run');
        else if (pad.on) controller();
        else noPad();
        tog('Slow time for orders', 'orderSlow', 'The match runs slower while the orders wheel is open');
        tog('Invert vertical look', 'invert');
        const c = row('Tips', 'The first-match prompts');
        btn(
          c,
          'Show again',
          e => {
            coach.reset();
            e.currentTarget.querySelector('span').textContent = 'On for next match';
          },
          'sm',
        );
      }
      if (this.tab === 'audio') {
        const v = () => G.audio.setVolumes?.();
        slide('Master volume', 'volume', 0, 1, 0.05, pct, '', v);
        slide('Music', 'music', 0, 1, 0.05, pct, 'Title, prep, and the search in Rescue and Huntdown', v);
        tog('Hit sounds', 'hitSound', 'Tick on hit, ding on headshot, crunch on kill');
        slide('Voices', 'voices', 0, 1, 0.05, pct, 'Your team, the enemy and the hostage');
        const e = row('Test', 'Your gun, then a headshot');
        btn(
          e,
          'Play',
          () => {
            G.audio.unlock?.();
            G.audio.gunshot?.({ own: true, stats: gstats(lo.list[lo.attack].primary), family: lo.list[lo.attack].primary?.family });
            setTimeout(() => G.audio.play?.('head'), 420);
            setTimeout(() => G.audio.play?.('kill'), 700);
          },
          'sm',
          'play',
        );
      }
      if (this.tab === 'video') {
        choice(
          'Graphics',
          'tier',
          [
            ['auto', 'Auto'],
            ['low', 'Low'],
            ['med', 'Med'],
            ['high', 'High'],
          ],
          'Now running ' + ({ low: 'low', med: 'medium', high: 'high' }[G.q?.tier] || ''),
          setQuality,
        );
        choice(
          'Blood',
          'blood',
          [
            ['full', 'Full'],
            ['reduced', 'Reduced'],
            ['off', 'Off'],
          ],
          'Off shows dust and sparks where shots land',
        );
        slide('Field of view', 'fov', 60, 95, 1, v => v + '°');
        slide('Shot shake', 'gunShake', 0, 1, 0.1, pct, 'How much the picture jolts when you fire. The recoil stays the same');
        choice(
          'Key hints',
          'keyHints',
          [
            ['all', 'All'],
            ['min', 'Minimal'],
            ['off', 'Off'],
          ],
          'For mouse and keyboard or a pad. Hold H for every key',
        );
        slide('HUD size', 'hudScale', 0.85, 1.2, 0.05, pct, 'In a match');
        sw('Enemy color', 'enemyColor', ENEMY, 'Markers, names and killfeed');
        sw('Crosshair color', 'xhColor', XH);
        slide('Crosshair size', 'xhSize', 0.7, 1.6, 0.1);
        if (t) slide('Button opacity', 'opacity', 0.25, 1, 0.05, pct, '', () => input.place());
        tog('Kill cam', 'killCam', 'How you died, seen by whoever did it. Tap to skip');
        tog('Show frame rate', 'showFps');
        tog('Show what bots think', 'brains', 'Their action, its timer and what they weighed up, seen through walls. F3 on a keyboard. For tuning, not for playing');
        if (document.documentElement.requestFullscreen) btn(row('Full screen'), 'Go full screen', goFullscreen, 'sm');
      }
      btn(
        $('div', 'sr end', body),
        'Restore defaults',
        () => {
          Object.assign(settings, DEFAULTS, { buttonLayout: settings.buttonLayout, coach: settings.coach });
          saveSettings();
          G.audio.setVolumes?.();
          rl();
          fill();
        },
        'sm quiet',
      );
      void rl;
      if (keep) body.scrollTop = at;
    };
    const controller = () => {
      group('Controller');
      row(pad.name, 'Connected. ' + (canShake() ? 'It can vibrate.' : 'This browser can not make it vibrate.'));
      slide('Stick sensitivity', 'padSens', 0.3, 2.5, 0.05, pct, 'Right stick');
      slide('Stick sensitivity, aiming', 'padAds', 0.2, 1.5, 0.05, pct, 'On top of that, with the sights up');
      slide('Dead zone', 'padDead', 0.04, 0.35, 0.01, pct, 'Raise it if the view drifts by itself');
      tog('Aim assist on the stick', 'padAssist', 'Slows the view near an enemy you can see');
      tog('Controller vibration', 'rumble', '', on => on && pad.buzz([44, 24, 26]));
      choice(
        'Button names',
        'padNames',
        [
          ['auto', 'Auto'],
          ['xbox', 'Xbox'],
          ['ps', 'PlayStation'],
        ],
        'What the hints on screen call the buttons',
      );
      if (input.device !== 'pad') group('Everything else');
    };
    const noPad = () => {
      if (!pad.blocked) return void row('Controller', 'None yet. Connect it by cable or Bluetooth and press a button on it');
      const r = row(
        'Controller',
        pad.blocked === 'page' ? 'This page is not allowed to read controllers. The web app is: ' + WEB : 'This browser can not read controllers. Chrome and Edge can',
      );
      if (pad.blocked === 'page') btn(r, 'Open the web app', () => window.open('https://' + WEB, '_blank', 'noopener'), 'sm');
    };
    this.device = () => fill(true);
    fill();
  },
  hide() {
    menu.feel = null;
  },
};
const WEB = 'jessenorthup24-cloud.github.io/softwall/';
// drag here to feel the sensitivity: a strip of the street slides exactly as far as the view would turn
function testPad(p) {
  const w = $('div', 'tp', p),
    c = $('canvas', '', w),
    o = $('span', '', w);
  let a = 0,
    id = null,
    lx = 0,
    lt = 0,
    from = 0,
    dist = 0;
  const g = c.getContext('2d'),
    draw = () => {
      const W = c.clientWidth,
        H = c.clientHeight;
      if (!W) return;
      if (c.width !== W) {
        c.width = W;
        c.height = H;
      }
      g.fillStyle = '#2b3547';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#4b4434';
      g.fillRect(0, H * 0.72, W, H);
      const f = (74 * W) / H > 200 ? 100 : 74,
        k = W / f;
      for (let d = -180; d < 540; d += 15) {
        let x = ((((d - a) % 360) + 540) % 360) - 180;
        x = W / 2 + x * k;
        if (x < -80 || x > W + 80) continue;
        const n = ((d % 360) + 360) % 360;
        g.fillStyle = n % 90 === 0 ? '#efe6d4' : n % 45 === 0 ? '#a4573d' : '#7a5232';
        const h = n % 90 === 0 ? 0.62 : n % 45 === 0 ? 0.46 : 0.3,
          bw = n % 90 === 0 ? 44 : 22;
        g.fillRect(Math.round(x - bw / 2), Math.round(H * (0.72 - h)), bw, Math.round(H * h));
        if (n % 90 === 0) {
          g.fillStyle = '#ff7a14';
          g.fillRect(Math.round(x - 5), Math.round(H * 0.3), 10, 10);
        }
      }
      g.fillStyle = 'rgba(242,234,217,.9)';
      g.fillRect(W / 2 - 7, H / 2 - 1, 14, 2);
      g.fillRect(W / 2 - 1, H / 2 - 7, 2, 14);
    };
  const K = (dx, dt) => (input.touch ? TOUCH_K * settings.sens * accelCurve(Math.abs(dx) / dt) : 0.0021 * settings.mouseSens) * 57.296;
  const idleText = () => {
    o.textContent = input.device === 'pad'
      ? 'Right stick turns it. All the way over is ' + Math.round(padTurn(1)) + '° a second'
      : input.touch
      ? 'Drag to test. A slow 3 cm swipe turns ' + Math.round(189 * TOUCH_K * settings.sens * 57.296) + '°'
      : 'Drag to test. 10 cm at 800 DPI turns ' + Math.round(3150 * 0.0021 * settings.mouseSens * 57.296) + '°';
  };
  idleText();
  requestAnimationFrame(draw);
  p.addEventListener('input', idleText);
  c.addEventListener('pointerdown', e => {
    id = e.pointerId;
    lx = px(e);
    lt = e.timeStamp;
    from = a;
    dist = 0;
    try {
      c.setPointerCapture(id);
    } catch {}
    e.preventDefault();
  });
  c.addEventListener('pointermove', e => {
    if (e.pointerId !== id) return;
    const x = px(e),
      dx = x - lx,
      dt = Math.max(4, e.timeStamp - lt);
    lx = x;
    lt = e.timeStamp;
    a -= dx * K(dx, dt);
    dist += Math.abs(dx);
    o.textContent = Math.round(Math.abs(a - from)) + '° turned';
    draw();
  });
  const up = e => {
    if (e.pointerId === id) {
      id = null;
    }
  };
  c.addEventListener('pointerup', up);
  c.addEventListener('pointercancel', up);
  menu.feel = (R, dt) => {
    if (!c.isConnected || w.offsetTop + w.offsetHeight < p.scrollTop) return false; // scrolled away: the stick scrolls
    if (R) {
      a += (R.x / R.m) * padTurn(R.m) * dt;
      draw();
    }
    return !!R && Math.abs(R.x) > Math.abs(R.y);
  };
}
// ------------------------------------------------------------------ button layout editor
S.editor = {
  build(p) {
    root.classList.add('through');
    const b = $('div', 'eb', p),
      n = $('b', '', b);
    n.textContent = 'Drag a button to move it';
    const s = $('label', '', b, '<span>Size</span>'),
      i = $('input', '', s);
    i.type = 'range';
    i.min = 0.6;
    i.max = 1.7;
    i.step = 0.05;
    i.value = 1;
    const fx = q => q.style.setProperty('--p', ((q.value - q.min) / (q.max - q.min)) * 100 + '%');
    fx(i);
    i.oninput = () => {
      fx(i);
      input.editSize(+i.value);
    };
    const o = $('label', '', b, '<span>Opacity</span>'),
      j = $('input', '', o);
    j.type = 'range';
    j.min = 0.25;
    j.max = 1;
    j.step = 0.05;
    j.value = settings.opacity;
    fx(j);
    j.oninput = () => {
      fx(j);
      setSetting('opacity', +j.value);
      input.place();
    };
    btn(b, 'Reset', () => input.resetLayout(), 'sm');
    btn(b, 'Done', () => menu.back(), 'sm hot');
    input.editLayout((name, k) => {
      n.textContent = name;
      i.value = k;
      fx(i);
    });
  },
  hide() {
    input.editLayout(null);
  },
};
// ------------------------------------------------------------------ how to play
const KEYS = [
  ['W A S D', 'Move'],
  ['Shift', 'Sprint'],
  ['Right mouse', 'Aim'],
  ['Q  E', 'Lean'],
  ['Hold Y', 'Orders wheel'],
  ['3 to 9', 'Direct orders'],
  ['U', 'Who'],
  ['O', 'On my go'],
  ['C', 'Crouch'],
  ['Space', 'Jump, vault'],
  ['R', 'Reload'],
  ['1  2', 'Swap gun'],
  ['F', 'Interact'],
  ['G', 'Gadget'],
  ['Z', 'Other gadget'],
  ['I', 'Launcher'],
  ['L', 'Light, laser'],
  ['M', 'Map'],
  [() => keyHint('melee'), 'Melee'],
  [goKey, 'Squad go'],
  ['K', 'Loadout, first 20 s'],
  ['T', 'Tablet, drone'],
  ['J', 'Ping'],
  ['B', 'Fire mode'],
  ['Tab', 'Scores'],
  ['Hold H', 'All keys'],
];
// the same for a controller, in the names of pad.js
const PADKEYS = [
  ['Left stick', 'Move'],
  ['Right stick', 'Look'],
  ['LT', 'Aim'],
  ['RT', 'Fire'],
  ['L3', 'Sprint'],
  ['A', 'Jump, vault'],
  ['B', 'Crouch'],
  ['X', 'Reload'],
  ['Hold X', 'Interact'],
  ['Y', 'Swap gun'],
  ['Hold Y', 'Launcher'],
  ['LB', 'Gadget, hold to aim'],
  ['RB', 'Other gadget'],
  ['Hold RB', 'Orders, right stick'],
  ['LEFT RIGHT', 'Lean'],
  ['R3', 'Melee'],
  ['UP', 'Tablet, drone'],
  ['Hold UP', 'Light, laser'],
  ['DOWN', 'Squad go, ping'],
  ['Hold DOWN', 'Fire mode'],
  ['VIEW', 'Scores, early: loadout'],
  ['MENU', 'Pause'],
];
const CARDS = [
  ['thumbs', 'Two thumbs', 'Left thumb moves; push past the ring to sprint. Right thumb looks, and fire keeps looking while you hold it.'],
  ['start', 'Twenty seconds', 'The house is boarded up and nobody goes in yet. Attackers look at it through a thermal tablet, defenders use the time for traps, steel and the doorways inside. You can change your loadout until it is over.'],
  ['squad', 'Give orders', 'Your squad follows you. Look at a door, open Orders and pick one: stack up, breach, smoke, hold. Tell them to wait and they move on your Go.'],
  ['tablet', 'Look through the walls', 'Attacking, you wait outside with a thermal tablet. Hold it to the house: a faint red smudge is somebody in there, more or less where you see it.'],
  ['light', 'Light and laser', 'Most guns carry both, on one switch. A light finds people in the dark and dazzles whoever looks into it. It also shows them where you are, so switch it off to wait.'],
  ['soft', 'Walls are soft', 'Drywall, floors and hatches take bullets, blows and blasts. A single hole is a sight line, for both sides.'],
  ['drone', 'Send a drone', 'Attacking, you carry two drones for use once the round is on. Anyone they see stays marked for your team. Tap to ping.'],
  ['breach', 'Make your own door', 'Stick a charge on any surface, step back, set it off. Steel buckles first and opens on the second. Boards also come off by hand or with the butt of your gun.'],
  ['fortify', 'Fortify', 'Defending, you get two steel plates and all the boards you want for the doorways inside. Your squad sets traps and closes the rooms by itself.'],
  ['plant', 'Plant and guard', 'Hold in the marked room to plant, then keep them off it. Defenders have 40 seconds to disarm.'],
  ['squad', 'Rescue a hostage', 'Pick Rescue in the setup. Crouch and take the boards off by hand so the guards hear nothing, stop whoever sees you before he gets on the radio, and hold the action button to cut the hostage loose. They follow you to the flare while more men come.'],
  ['evidence', 'Estate raid', 'Only at Villa Dorada. His men are all over the house, the cellar and the gardens, and so are the drugs. Take everybody down and hold the action button next to every stash to secure it, in any order. What your squad sees gets marked.'],
  ['plant', 'Huntdown', 'Pick Huntdown in the setup, alone or with your squad. Men are spread over the whole building and the clock on the bomb is running. Clear every room, set the defuser, and keep them off it for one minute. If they switch it off, get back and restart it.'],
];
S.how = {
  build(p) {
    head(p, 'How to play');
    const w = $('div', 'hw scroll', p);
    this.device = () => {
      p.innerHTML = '';
      this.build(p);
    };
    for (const [a, t, d] of CARDS) {
      const c = $('div', 'hcard', w);
      if (a === 'thumbs' && !input.touch) {
        c.classList.add('keys');
        for (const [k, n] of input.device === 'pad' ? PADKEYS : KEYS) {
          const q = $('div', '', c);
          $('kbd', '', q).textContent = input.device === 'pad' ? k.replace(/[A-Z0-9]{1,5}(?![a-z])/g, x => pad.label(x)) : typeof k === 'function' ? k() : k;
          $('span', '', q).textContent = n;
        }
        continue;
      }
      c.append(art(a));
      $('b', '', c).textContent = t;
      $('p', '', c).textContent = d;
    }
    w.addEventListener(
      'wheel',
      e => {
        w.scrollLeft += e.deltaY;
      },
      { passive: true },
    );
  },
};
// ------------------------------------------------------------------ career
S.career = {
  build(p) {
    head(p, 'Career');
    const c = career,
      w = $('div', 'cr', p),
      g = $('div', 'crg', w),
      r = $('div', 'crl', w),
      pc = (a, b) => (b ? Math.round((a / b) * 100) + '%' : '0%');
    if (!c.rounds) $('p', 'note crn', g).textContent = 'Play a match and your numbers land here.';
    for (const [n, v] of [
      ['Matches', c.matches],
      ['Wins', c.wins],
      ['Rounds won', pc(c.roundWins, c.rounds)],
      ['Kills', c.kills],
      ['K/D', (c.kills / Math.max(1, c.deaths)).toFixed(2)],
      ['Headshots', pc(c.headshots, c.kills)],
      ['Accuracy', pc(Math.min(c.hits, c.shots), c.shots)],
      ['Wallbangs', c.wallbangs],
      ['Best streak', c.streak],
      ['Breaches', c.breaches],
      ['Plants', c.plants],
      ['Disarms', c.defuses],
    ]) {
      const d = $('div', 'crt', g);
      $('b', '', d).textContent = v;
      $('span', '', d).textContent = n;
    }
    $('h3', '', r).textContent = 'Kills by weapon';
    const l = $('div', 'gl2 scroll', r),
      F = G.arsenal.families || {},
      L = Object.keys(F)
        .map(k => [c.guns[k] || 0, F[k]])
        .sort((a, b) => b[0] - a[0]),
      mx = Math.max(1, L[0]?.[0] || 1);
    for (const [k, f] of L) {
      const d = $('div', 'gr' + (k ? '' : ' z'), l);
      d.append(icon(f.id === 'revolver' ? 'revolver' : f.cls, 12));
      $('span', '', d).textContent = f.name;
      const q = $('div', '', d);
      $('i', '', q).style.width = (k / mx) * 100 + '%';
      $('b', '', d).textContent = k;
    }
  },
};
// ------------------------------------------------------------------ operators
S.operators = {
  side: 'attack',
  build(p, o) {
    this.side = o?.side || this.side;
    const h = head(p, 'Operators'),
      st = $('div', 'opst', p),
      info = $('div', 'opi', p),
      nm = $('b', '', info),
      ds = $('span', '', info),
      list = $('div', 'opl scroll', p);
    $('span', 'grow', h);
    seg(
      h,
      [
        ['attack', 'Attack'],
        ['defend', 'Defend'],
      ],
      this.side,
      v => {
        this.side = v;
        stand.reset();
        fill();
      },
    );
    const put = () => {
      const L = lookOf(this.side);
      if (!L) return;
      nm.textContent = cap(L.name);
      ds.textContent = kitText(this.side, L.id);
      stand.set(this.side, L.id, lo.list[lo[this.side]].primary);
    };
    const fill = () => {
      list.innerHTML = '';
      for (const L of G.ops.LOOKS?.[this.side] || []) {
        const b = $('button', 'opb' + (lookOf(this.side) === L ? ' on' : ''), list),
          d = $('i', 'dot', b);
        d.style.background = `linear-gradient(135deg,#${(L.cloth >>> 0).toString(16).padStart(6, '0')} 50%,#${(L.vest >>> 0).toString(16).padStart(6, '0')} 50%)`;
        $('span', '', b).textContent = cap(L.name);
        b.onclick = () => {
          click('equip');
          lo.looks[this.side] = L.id;
          saveLoadouts();
          for (const q of list.children) q.classList.toggle('on', q === b);
          put();
        };
      }
      put();
    };
    let id = null,
      lx = 0;
    st.addEventListener('pointerdown', e => {
      id = e.pointerId;
      lx = px(e);
      try {
        st.setPointerCapture(id);
      } catch {}
    });
    st.addEventListener('pointermove', e => {
      if (e.pointerId !== id) return;
      const x = px(e);
      stand.rotate((x - lx) * 0.012);
      lx = x;
    });
    const up = e => {
      if (e.pointerId === id) id = null;
    };
    st.addEventListener('pointerup', up);
    st.addEventListener('pointercancel', up);
    fill();
    setStage(() => stand.render(0.4, 0.535, 1));
  },
  hide() {
    setStage(null);
    stand.free();
  },
};
// ------------------------------------------------------------------ loadout
S.loadout = {
  build(p, o) {
    let li = o?.li ?? lo.edit;
    lo.edit = li;
    let pick = null;
    const h = head(p, 'Loadout'),
      tabs = $('div', 'fams scroll', h),
      bd = $('div', 'ld', p);
    const draw = () => {
      lo.edit = li;
      tabs.innerHTML = '';
      lo.list.forEach((l, i) => {
        const b = $('button', i === li ? 'on' : '', tabs);
        b.textContent = l.name;
        b.onclick = () => {
          click();
          li = i;
          pick = null;
          draw();
        };
      });
      bd.innerHTML = '';
      const l = lo.list[li],
        a = $('div', 'guns', bd);
      for (const k of ['primary', 'secondary']) {
        const s = l[k],
          st = gstats(s),
          c = $('button', 'gc', a);
        $('em', '', c).textContent = k === 'primary' ? 'Primary' : 'Secondary';
        c.append(gunPic(s, k === 'primary' ? 240 : 150, 66) || icon(famCls(s), k === 'primary' ? 46 : 36));
        $('b', '', c).textContent = famName(s);
        const f = G.arsenal.families?.[s?.family];
        $('span', '', c).textContent = f?.role || f?.cls || '';
        const q = $('div', 'q', c);
        for (const [n, v] of [
          ['DMG', st.damage && Math.round(st.damage) + (st.pellets > 1 ? '×' + st.pellets : '')],
          ['RPM', st.rpm && Math.round(st.rpm)],
          ['MAG', st.mag],
        ])
          if (v) $('i', '', q, `${n} <b>${v}</b>`);
        const g = $('u', '', c);
        g.append(icon('hammer', 15, '#15130f', { mono: true }), 'Customize');
        c.onclick = () => {
          click();
          menu.show('gunsmith', { li, slot: k });
        };
      }
      const r = $('div', 'gk', bd);
      for (const s of ['attack', 'defend']) {
        const x = $('div', 'gs', r),
          hd = $('div', 'gh', x);
        $('h3', '', hd).textContent = sideName(s) + ' gadgets';
        const u = $('button', 'use' + (lo[s] === li ? ' on' : ''), hd);
        u.textContent = lo[s] === li ? 'Kit in use' : 'Use on ' + s;
        u.onclick = () => {
          click();
          lo[s] = li;
          saveLoadouts();
          draw();
        };
        const g = $('div', 'gg', x);
        const D = Object.values(G.gadgets.defs || {}).filter(d => d.side === s);
        for (const d of D) {
          const n = l[s].indexOf(d.id),
            b = $('button', 'gb' + (n >= 0 ? ' on' : ''), g);
          b.append(icon(gadgetIcon(d.id), 24));
          $('span', '', b).textContent = d.name;
          b.onclick = () => {
            click();
            if (n < 0) {
              l[s] = [l[s][1], d.id];
              saveLoadouts();
            }
            pick = d;
            draw();
          };
        }
      }
      const ds = $('p', 'note', r);
      ds.textContent = pick ? pick.name + '. ' + pick.desc : 'Carry two gadgets on each side. Tap one to swap it in.';
    };
    draw();
    this.draw = draw;
  },
};
S.gunsmith = gunsmith(menu, { btn, seg, head, click });
