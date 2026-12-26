// The picker of the sandbox and the line under the crosshair. TAB or the die on the phone opens it; the world all but stands still meanwhile.
import { G } from '../core/ctx.js';
import { el, M } from '../ui/settings.js';
import { icon, setIcon } from '../ui/icons.js';
import { input } from '../ui/input.js';
import { TABS, items } from './catalog.js';
import { thumb } from './thumbs.js';
import { tool } from './tool.js';
let root = null,
  box = null,
  grid = null,
  tabs = null,
  foot = null,
  line = null,
  chips = null,
  tab = 'things',
  opened = 0,
  shownT = 0,
  last = '',
  lastC = '';
const S = () => G.sandbox,
  click = n => G.audio.play(n || 'click', { own: true, vol: 0.6 }),
  SIZES = [
    [0.5, 'Small'],
    [1, 'Normal'],
    [1.6, 'Big'],
    [2.5, 'Huge'],
  ];
export const panel = {
  open: false,
  async init() {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = new URL('./sandbox.css', import.meta.url).href;
    document.head.append(css);
    root = document.getElementById('ui');
    if (!root) return;
    line = el('div', 'sbline', root);
    line._i = icon('hand', 18);
    line.append(line._i);
    line._b = el('b', '', line);
    line._s = el('span', '', line);
    chips = el('div', 'sbchips', root);
    box = el('div', 'sbp', root);
    const top = el('div', 'sbt', box);
    tabs = el('div', 'sbtabs', top);
    for (const [id, name, ic] of TABS) {
      const b = el('button', '', tabs);
      b._id = id;
      b.append(icon(ic, 22));
      el('span', '', b, name);
      b.onclick = () => {
        click();
        this.show(id);
      };
    }
    const x = el('button', 'sbx', top, 'Close');
    x.onclick = () => {
      click();
      this.close();
    };
    grid = el('div', 'sbgrid scroll', box);
    foot = el('div', 'sbfoot', box);
    // a finger on the panel is not a finger on the game
    for (const n of ['pointerdown', 'pointerup', 'touchstart']) box.addEventListener(n, e => e.stopPropagation());
  },
  toggle() {
    this.open ? this.close() : this.start();
  },
  start(id) {
    if (this.open || !S().ready) return;
    this.open = true;
    opened = performance.now();
    input.releaseAll();
    if (document.pointerLockElement) document.exitPointerLock();
    box.classList.add('on');
    root.classList.add('sbopen');
    click('equip');
    this.show(id || tool.item?.tab || tab);
  },
  close() {
    if (!this.open) return;
    this.open = false;
    box.classList.remove('on');
    root.classList.remove('sbopen');
    last = lastC = '';
    if (input.device === 'mouse') input.requestLock?.();
  },
  off() {
    line?.classList.remove('on');
    chips && (chips.innerHTML = '');
    last = lastC = '';
  },
  key(e) {
    if (e.code === 'Tab' || e.code === 'KeyK') {
      if (performance.now() - opened > 150) this.close();
    } else if (/^Digit[1-7]$/.test(e.code)) this.show(TABS[+e.code[5] - 1][0]);
  },
  show(id) {
    tab = id;
    for (const b of tabs.children) b.classList.toggle('on', b._id === id);
    grid.innerHTML = '';
    grid.className = 'sbgrid scroll ' + id;
    grid.scrollTop = 0;
    if (id === 'world') return this.world();
    let fam = null;
    for (const it of items) {
      if (it.tab !== id) continue;
      if (id === 'guns' && it.about !== fam) {
        fam = it.about;
        el('h4', '', grid, fam);
      }
      const b = el('button', 'sbc' + (tool.item === it ? ' on' : ''), grid),
        p = el('div', 'pic', b);
      if (it.icon) sheet(it.icon, p);
      else if (it.ic) p.append(icon(it.ic, 34));
      else {
        const im = el('img', '', p);
        im.alt = '';
        thumb(it, im);
      }
      el('b', '', b).textContent = it.name;
      if (it.about && id !== 'guns') el('span', '', b).textContent = it.about;
      b.onclick = () => {
        tool.pick(it.id);
        click('confirm');
        G.gun.equip('tool');
        this.close();
      };
      if (tool.item === it) requestAnimationFrame(() => b.scrollIntoView({ block: 'center' }));
    }
    this.bar();
  },
  bar() {
    foot.innerHTML = '';
    if (tab === 'tools') return void el('p', '', foot, 'Tools work on what is already there. Point and press fire.');
    seg(
      foot,
      'Comes out',
      [
        ['place', 'Where I point'],
        ['throw', 'Flying'],
      ],
      tool.mode,
      v => (tool.mode = v),
    );
    if (tab === 'things' || tab === 'toys' || tab === 'boom') seg(foot, 'Size', SIZES, tool.size, v => (tool.size = v));
  },
  mode() {
    tool.mode = tool.mode === 'place' ? 'throw' : 'place';
    G.hud.toast(tool.mode === 'place' ? 'Puts it where you point' : 'Shoots it out of the barrel', 'info');
    click();
  },
  fresh() {
    if (this.open && tab === 'world') this.world();
  },
  world() {
    foot.innerHTML = '';
    grid.innerHTML = '';
    const Z = S(),
      A = el('div', 'col', grid),
      B = el('div', 'col', grid);
    seg(
      A,
      'Time',
      [
        [0, 'Normal'],
        [0.5, 'Half'],
        [0.25, 'Quarter'],
        [0.1, 'Tenth'],
        [0.03, 'Nearly still'],
      ],
      Z.slow ? Z.rate : 0,
      v => (v ? Z.setSlow(true, v) : Z.setSlow(false)),
    );
    seg(
      A,
      'Gravity',
      [
        [1, 'Normal'],
        [0.17, 'Moon'],
        [0, 'None'],
        [2.2, 'Heavy'],
      ],
      Z.g,
      v => Z.setGravity(v),
    );
    seg(
      A,
      'Enemies',
      [
        ['guard', 'Shoot on sight'],
        ['hunt', 'Hunt me down'],
        ['off', 'Frozen stiff'],
      ],
      Z.minds,
      v => Z.setMinds(v),
    );
    sw(B, 'Nothing hurts me', Z.god, v => (Z.god = v));
    sw(B, 'No reloading', Z.ammo, v => (Z.ammo = v));
    sw(B, 'Fly', !!G.player.fly, v => Z.setFly(v));
    const C = el('div', 'acts', B),
      act = (t, f, c = '') => {
        const b = el('button', c, C, t);
        b.onclick = () => {
          click();
          f();
          this.close();
        };
      };
    act('Set off every explosive', () => Z.detonate(), 'hot');
    act('Clear things', () => Z.clearAll('things'));
    act('Clear people', () => Z.clearAll('people'));
    act('Rebuild the building', () => Z.rebuild());
  },
  // ---------------------------------------------------------------- while playing
  hud(dt) {
    const has = G.gun.slot === 'tool' && G.player.alive && !this.open && !G.paused,
      it = tool.item,
      h = tool.held,
      k = has ? (h ? 'h' : it?.id + tool.mode + tool.size + (tool.first ? 'w' : '')) + input.device : '';
    if (k !== last) {
      last = k;
      line.classList.toggle('on', !!k);
      if (k) {
        const t = input.device === 'touch',
          pad = input.device === 'pad';
        setIcon(line._i, h ? 'hand' : it.ic || TABS.find(q => q[0] === it.tab)[2]);
        line._b.textContent = h ? h.t?.name || h.o?.name || h.g?.def?.st?.name || 'Got it' : it.spec ? it.about + ', ' + it.name : it.name;
        line._s.textContent = h
          ? t
            ? 'Fire throws it, the hand lets go'
            : pad
              ? 'RT throws it'
              : 'Left button throws, wheel: nearer, further'
          : it.tool
            ? it.about
            : (tool.mode === 'throw' ? 'Comes out flying' : 'Goes where you point') + (tool.size !== 1 && !it.spec && !it.who ? ', ' + SIZES.find(q => q[0] === tool.size)[1].toLowerCase() : '');
        shownT = 0;
      }
    }
    if (k) {
      shownT += dt;
      line.classList.toggle('dim', shownT > 4 && !h);
    }
    const Z = S(),
      c = [Z.slow && 'Time ' + Math.round(Z.rate * 100) + '%', Z.g !== 1 && { 0: 'No gravity', 0.17: 'Moon gravity', 2.2: 'Heavy' }[Z.g], Z.minds === 'off' && 'Enemies frozen', Z.minds === 'hunt' && 'Being hunted', G.player.fly && 'Flying'].filter(Boolean).join('|');
    if (c !== lastC) {
      lastC = c;
      chips.innerHTML = '';
      for (const x of c.split('|')) if (x) el('div', 'tape', chips, x);
    }
    root.classList.toggle('sbslow', Z.slow && !this.open);
  },
};
function sheet(i, p) {
  // a gun out of the big picture of all of them
  const W = 9.6,
    k = Math.min(W / i.w, 3.9 / i.h),
    d = el('i', '', p);
  d.style.cssText = `width:${i.w * k}rem;height:${i.h * k}rem;background:url("${i.sheet}") ${-i.x * k}rem ${-i.y * k}rem/${i.sw * k}rem ${i.sh * k}rem no-repeat${i.fine ? ';image-rendering:auto' : ''}`;
}
function seg(p, name, L, v, f) {
  const w = el('div', 'seg', p);
  el('label', '', w, name);
  const r = el('div', '', w);
  for (const [x, n] of L) {
    const b = el('button', x === v ? 'on' : '', r, n);
    b.onclick = () => {
      click();
      f(x);
      for (const q of r.children) q.classList.toggle('on', q === b);
    };
  }
}
function sw(p, name, v, f) {
  const b = el('button', 'sw' + (v ? ' on' : ''), p, name);
  el('i', '', b);
  b.onclick = () => {
    click();
    f((v = !v));
    b.classList.toggle('on', v);
    S().save();
  };
}
void M;
