import * as THREE from 'three';
import { G, clamp, damp, wrapAngle } from '../core/ctx.js';
import { el, M, settings, ENEMY } from './settings.js';
import { icon, setIcon, hasIcon } from './icons.js';
import { activeSlot, gadgetIcon, keyHint, promptIcon, input, wheelPos } from './input.js';
import { career } from './career.js';
import { coach } from './coach.js';
import { killPoints, POINTS } from '../game/match.js';
const E = {},
  v = new THREE.Vector3(),
  w = new THREE.Vector3(),
  fwd = new THREE.Vector3(),
  US = '#8cc4ea',
  PAPER = '#f2ead9',
  OR = '#ff7a14',
  INK = '#15130f';
let THEM = ENEMY.red,
  built = false,
  xs = 12,
  xo = 1,
  hpShown = 100,
  hpLag = 100,
  supp = 0,
  stunMax = 1,
  flashMax = 0,
  lastHp = 100,
  kills = [],
  roundKills = 0,
  sb = false,
  sbT = 0,
  fpsT = 0,
  objT = 0,
  cdN = 0,
  relT = -1,
  relDur = 2,
  found = new Set(),
  pings = [],
  sigT = 0,
  sig = 4,
  lastSlot = null;
const arcs = [],
  mk = [],
  track = {
    shots: 0,
    hits: 0,
    walls: 0,
    wallbangs: 0,
    best: 0,
    reset() {
      this.shots = this.hits = this.walls = this.wallbangs = this.best = 0;
    },
  };
const txt = (e, s) => {
    if (e._t !== s) {
      e._t = s;
      e.textContent = s;
    }
  },
  cls = (e, c, on) => {
    const k = '_c' + c;
    on = !!on;
    if (e[k] !== on) {
      e[k] = on;
      e.classList.toggle(c, on);
    }
  },
  tf = (e, s) => {
    if (e._f !== s) {
      e._f = s;
      e.style.transform = s;
    }
  };
const op = (e, o) => {
  o = o < 0.01 ? 0 : Math.round(o * 50) / 50;
  if (e._o !== o) {
    e._o = o;
    e.style.opacity = o;
    e.style.visibility = o ? 'visible' : 'hidden';
  }
};
const anim = (e, k, o) => {
  try {
    return e.animate(k, { fill: 'both', ...o });
  } catch {
    return null;
  }
};
export const fmt = t => {
  t = Math.max(0, Math.ceil(t));
  return ((t / 60) | 0) + ':' + String(t % 60).padStart(2, '0');
};
export const vest = e => e.zone === 'torso' && !e.op?.downed && !e.op?.civ && !e.melee; // ops.armor is a damage multiplier; heavy vests sound and look different
const team = () => G.match.side,
  isUs = o => o?.team === team(),
  nm = o => (o ? (o.isPlayer ? 'You' : o.name || 'Operator') : ''),
  foes = () => {
    let n = 0;
    for (const o of G.ops.list) if (!isUs(o)) n++;
    return n;
  },
  res = () => (G.rescue?.on ? G.rescue : null), // the hostage job, while it is on
  hun = () => (G.hunt?.on ? G.hunt : null), // the Huntdown
  raid = () => (G.raid?.on ? G.raid : null); // the raid on the estate
const CIV = '#ffd23c',
  GO = '#58e08a',
  STAY = '#ffb347';
const gunCls = o => G.arsenal.families?.[o?.spec?.family]?.cls || 'rifle',
  isSafe = () => !!G.player.safe && G.player.view !== 'drone';

// one small noise tile, reused for the drone static
let stat = '';
const staticURL = () => {
  if (stat) return stat;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'),
    d = g.createImageData(64, 64);
  for (let i = 0; i < 4096; i++) {
    const n = Math.random(),
      k = n * n * 255;
    d.data.set([k, k * 1.02, k * 0.95, 60 + n * 195], i * 4);
  }
  g.putImageData(d, 0, 0);
  return (stat = c.toDataURL());
};

export function buildHud(root) {
  const H = (E.hud = el('div', 'off', root));
  H.id = 'hud';
  for (const k of ['supp', 'low', 'hurt', 'stun', 'flash', 'feedcam']) E[k] = el('div', 'ov ' + k, H);
  E.feedcam.innerHTML =
    '<div class="scan"></div><div class="nz"></div><div class="fr"><i></i><i></i><i></i><i></i><em></em></div><div class="fi"><b class="dn"></b><span class="bat"><i></i></span><span class="sig"><i></i><i></i><i></i><i></i></span></div><div class="fc"><b></b><span></span></div>';
  E.nz = E.feedcam.querySelector('.nz');
  E.dn = E.feedcam.querySelector('.dn');
  E.bat = E.feedcam.querySelector('.bat i');
  E.sig = [...E.feedcam.querySelectorAll('.sig i')];
  E.fcn = E.feedcam.querySelector('.fc b');
  E.fct = E.feedcam.querySelector('.fc span');
  E.marks = el('div', 'marks', H);
  // crosshair, hitmarker, damage direction
  const c = (E.mid = el('div', 'mid', H));
  E.x = el('div', 'xh', c, '<i></i><i></i><i></i><i></i><b></b>');
  E.xi = [...E.x.children];
  E.hm = el('div', 'hm', c, '<i></i><i></i><i></i><i></i>');
  E.hmr = el('div', 'hmr', c);
  E.cue = el('div', 'cue', c);
  for (let i = 0; i < 4; i++)
    arcs.push({
      e: el(
        'div',
        'arc',
        c,
        '<svg viewBox="-100 -100 200 200"><path d="M-34-78A85 85 0 0 1 34-78L27-68A73 73 0 0 0-27-68Z"/><path class="p" d="M0-98L10-84H-10Z"/></svg>',
      ),
      t: 0,
      a: 0,
      d: 1,
    });
  E.pop = el('div', 'pops', H);
  E.hint = el('div', 'hint', H);
  // top: squads, score, clock, compass, objective
  const top = (E.top = el('div', 'top', H)),
    us = el('div', 'al us', top);
  E.pu = el('div', 'pips us', top);
  const cl = (E.clock = el('div', 'clock', top));
  E.time = el('b', '', cl, '0:00');
  E.ti = cl.appendChild(icon('bomb', 14, OR));
  E.pt = el('div', 'pips them', top);
  const them = el('div', 'al them', top);
  E.aus = [];
  E.ath = [];
  for (let i = 0; i < 5; i++) {
    E.aus.push(us.appendChild(icon('op', 17, US, { accent: '#1b3447' })));
    E.ath.push(them.appendChild(icon('op', 17, THEM, { accent: '#40100b' })));
  }
  E.more = el('em', 'more', them);
  for (const p of [E.pu, E.pt]) for (let i = 0; i < 3; i++) el('i', '', p);
  top.addEventListener('pointerdown', () => hud.scoreboard(!sb));
  const cp = (E.comp = el('div', 'comp', H));
  E.strip = el('canvas', '', cp);
  E.csite = el('u', 'cs', cp);
  el('s', '', cp);
  E.obj = el('div', 'obj tape', H);
  E.ban = el('div', 'ban', H);
  E.cd = el('div', 'cdn', H);
  E.pause = el('button', 'pz', H);
  E.pause.append(icon('pause', 18));
  E.pause.setAttribute('aria-label', 'Pause');
  E.pause.addEventListener('pointerdown', e => {
    e.preventDefault();
    G.menu.pause();
  });
  E.radio = el('div', 'radio', H);
  E.feed = el('div', 'kf', H);
  // bottom: health, weapon card, gadgets (desktop)
  const bt = (E.bot = el('div', 'bot', H)),
    hp = (E.hp = el('div', 'hp', bt));
  hp.append(icon('plus', 15));
  E.hpn = el('b', '', hp, '100');
  E.ar = el('div', 'arm', hp);
  E.ar.append(icon('armor', 12));
  E.arn = el('span', '', E.ar);
  const bar = el('div', 'bar', hp);
  E.hpl = el('i', 'lag', bar);
  E.hpb = el('i', '', bar);
  el('s', '', bar);
  E.pl = el('div', 'plt', hp, '<i></i>');
  E.plb = E.pl.firstChild;
  const wp = (E.wp = el('div', 'wp', bt)),
    l = el('div', 'wl', wp);
  E.wi = l.appendChild(icon('rifle', 13));
  E.wn = el('span', '', l);
  const r = el('div', 'wr', wp);
  E.mag = el('b', '', r, '30');
  E.res = el('span', '', r, '120');
  E.mode = el('em', '', wp);
  E.rel = el('div', 'rel', wp, '<i></i><span>Reloading</span>');
  E.relb = E.rel.firstChild;
  E.mode.addEventListener('pointerdown', e => {
    if (G.gun.cycleMode && (G.gun.stats?.modes?.length || 0) > 1) {
      e.preventDefault();
      e.stopPropagation();
      G.gun.cycleMode();
    }
  });
  wp.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (isSafe()) hud.safePulse();
    else input.press('swap');
  });
  E.safe = el('div', 'wsafe', bt);
  E.safe.append(icon('lock', 18, INK, { mono: true }));
  const st = el('div', '', E.safe);
  el('b', '', st, 'Weapons safe');
  E.sft = el('span', '', st);
  E.gl = el('div', 'gl', bt);
  E.gs = [0, 1].map(() => {
    const d = el('div', 'g', E.gl);
    return { d, k: el('kbd', '', d), i: d.appendChild(icon('frag', 20)), n: el('b', '', d) };
  });
  E.gd = el('div', 'det', E.gl);
  E.pr = el('div', 'prm', H);
  E.prk = el('kbd', '', E.pr, 'F');
  E.pri = E.pr.appendChild(icon('hand', 20));
  E.prt = el('span', '', E.pr);
  E.prb = el('i', '', E.pr);
  E.wheel = el('div', 'gw', H);
  E.toasts = el('div', 'toasts', H);
  E.spec = el('div', 'spec', H);
  E.spi = E.spec.appendChild(icon('rifle', 16));
  const q = el('div', '', E.spec);
  E.spn = el('b', '', q);
  E.spw = el('span', '', q);
  E.sph = el('div', 'sh', q, '<i></i>').firstChild;
  E.sps = el('em', '', E.spec);
  E.sb = el('div', 'sb', H);
  E.fps = el('div', 'fps', H);
  E.nolock = el('div', 'nolock', H, 'Click to take control');
  E.wipe = el('div', 'wipe', H);
  for (let i = 0; i < 16; i++) {
    const m = el('div', 'mk', E.marks);
    m._i = m.appendChild(icon('target', 16));
    m._n = el('span', '', m);
    m._d = el('small', '', m);
    mk.push(m);
    op(m, 0);
  }
  coach.build(H);
  built = true;
  hook();
  applySettings();
}
function applySettings() {
  THEM = ENEMY[settings.enemyColor] || ENEMY.red;
  for (const i of E.ath) setIcon(i, 'op', THEM, { accent: '#40100b' });
  E.fps.style.display = settings.showFps ? '' : 'none';
}
// ---------------------------------------------------------------- events
function hook() {
  G.on('opHit', e => {
    if (!e.own) return;
    track.hits++;
    if (isUs(e.op)) return;
    hitmark(e.killed ? 'kill' : e.zone === 'head' ? 'head' : vest(e) ? 'arm' : 'hit', e.zone === 'head', e.amount);
  });
  G.on('opKilled', e => {
    feed(e);
    if (e.op?.isPlayer) kills = [];
    if (e.op && !isUs(e.op) && e.finish && !e.credit?.isPlayer && e.shooter?.isPlayer) {
      pop(POINTS.finish, nm(e.op), [['Finished', 'skull']]);
      hitmark('kill', false, 60);
    } else if ((e.credit || e.shooter)?.isPlayer && e.op && !isUs(e.op)) {
      roundKills++;
      if (e.wallbang) track.wallbangs++;
      const now = G.time;
      kills = kills.filter(t => now - t < 5);
      kills.push(now);
      track.best = Math.max(track.best, kills.length);
      const head = e.zone === 'head' && !e.finish,
        gad = e.stats?.gadget,
        tags = [];
      if (head) tags.push(['Headshot', 'skull']);
      if (e.wallbang) tags.push(['Wallbang', 'wall']);
      if (e.finish) tags.push(e.bled ? ['Bled out', 'dead'] : ['Finished', 'skull']);
      if (gad && !e.bled) tags.push([G.gadgets.defs?.[gad]?.name || gad, gadgetIcon(gad)]);
      if (e.stats?.melee && !e.bled) tags.push(['Melee', 'melee']);
      pop(
        killPoints(e),
        nm(e.op),
        tags,
        !G.job && foes() > 1 && roundKills >= foes()
          ? 'Whole team'
          : [, , 'Double kill', 'Triple kill', 'Quad kill', 'Five in a row'][Math.min(5, kills.length)],
      );
      if (!e.bled && (!E.hm._k || now - E.hm._k > 0.05)) hitmark('kill', head, 100);
    } else if (e.op && isUs(e.op) && !e.op.isPlayer && e.shooter && !isUs(e.shooter)) hud.callout(nm(e.op), e.bled ? 'bled out' : 'is dead', 'dead');
  });
  G.on('opDowned', e => {
    feed(e, 'down');
    if (e.shooter?.isPlayer && !isUs(e.op)) pop(POINTS.down + (e.wallbang ? 50 : 0), nm(e.op), [['Down', 'dead']]);
    else if (isUs(e.op) && !e.op.isPlayer) hud.callout(nm(e.op), 'is down', 'plus');
  });
  G.on('opRevived', e => {
    feed({ shooter: e.by, op: e.op }, 'up');
    if (e.by?.isPlayer) pop(POINTS.revive, nm(e.op), [['Picked up', 'plus']]);
    else if (isUs(e.op) && !e.op.isPlayer) hud.callout(nm(e.op), 'is back up', 'plus');
  });
  G.on('playerHurt', e => {
    anim(E.hurt, [{ opacity: clamp(0.3 + e.amount / 70, 0.35, 1) }, { opacity: 0 }], { duration: 420, easing: 'ease-out' });
    E.hurt.style.visibility = 'visible';
    if (e.dir) {
      const a = arcs.reduce((p, q) => (p.t < q.t ? p : q));
      a.t = 1.4;
      a.d = clamp(0.8 + e.amount / 120, 0.85, 1.35);
      a.a = Math.atan2(e.dir.x, e.dir.z);
      anim(
        a.e.firstChild,
        [
          { transform: 'scale(1.25)', opacity: 0.4 },
          { transform: 'none', opacity: 1 },
        ],
        { duration: 120 },
      );
    }
  });
  G.on('bulletPath', e => {
    if (e.own || !e.to || e.shooter === G.player.op) return;
    w.copy(e.to).sub(e.from);
    const L = w.lengthSq();
    if (L < 1) return;
    v.copy(G.camera.position).sub(e.from);
    const t = clamp(v.dot(w) / L, 0, 1);
    if (t < 0.02) return;
    v.addScaledVector(w, -t);
    const d = v.length();
    if (d < 1.3 && !isUs(e.shooter)) {
      supp = Math.min(1, supp + 0.3 * (1.35 - d));
      G.emit('nearMiss', { dist: d, pos: v.add(G.camera.position) });
    }
  });
  G.on('flashed', () => {
    flashMax = Math.max(0.1, G.player.flashed || 3);
  });
  G.on('toast', e => hud.toast(e.text, e.kind));
  G.on('callout', e => hud.callout(e.op ? nm(e.op) : e.name || '', e.text, e.icon));
  G.on('bark', e => {
    if (e.op && !isUs(e.op)) return;
    const b = BARK[e.kind];
    hud.callout(e.op ? nm(e.op) : e.name || '', e.text || (b ? b[(Math.random() * b.length) | 0] : ''), BICON[e.kind] || e.icon);
  });
  G.on('shot', e => {
    if (e.own) {
      track.shots++;
      xo += 0.35;
    }
  });
  G.on('worldChanged', e => {
    if (e.big && !e.seal) track.walls++;
  });
  G.on('spotted', e => {
    if (e.op && !found.has(e.op)) {
      found.add(e.op);
      if (G.player.view === 'drone') anim(E.fcn.parentNode, [{ transform: 'scale(1.35)' }, { transform: 'none' }], { duration: 260 });
    }
  });
  G.on('droneView', e => {
    if (G.match.phase !== 'prep' && G.match.phase !== 'action') return;
    wipe();
    if (!e.on) coach.done?.('drone');
  });
  G.on('planted', () => {
    banner('Charge planted', team() === 'attack' ? 'Hold until it blows' : 'Get in there and disarm it', team() === 'attack' ? 'good' : 'bad');
    objT = 9;
  });
  G.on('alarm', () => {
    if (res()?.stage !== 'in') return;
    banner('They know', 'Get to the hostage', 'bad');
    objT = 9;
  });
  G.on('freed', () => {
    banner('Hostage is with you', `The way out opens in ${Math.round(res()?.ride || 0)} seconds. More are coming`, 'good');
    objT = 9;
  });
  G.on('wave', e => e.n > 1 && hud.callout('Strand', 'More of them, from ' + e.name, 'op'));
  G.on('huntFew', e => banner(e.left === 1 ? 'One left' : e.left + ' left', 'They are coming for you', 'hot'));
  G.on('huntClear', e => {
    banner('Building clear', 'Get to the bomb, ' + e.name, 'good');
    objT = 9;
  });
  G.on('huntArmed', () => {
    banner('Defuser is running', 'Hold the room for one minute', 'hot');
    objT = 9;
  });
  G.on('huntWave', e => hud.callout('Strand', (e.n > 1 ? 'More of them, from ' : 'They are coming, from ') + e.name, 'op'));
  G.on('huntTamper', () => hud.callout('Strand', 'Somebody is at the defuser', 'defuse'));
  G.on('huntOff', () => banner('Defuser is off', 'Get to it and restart it', 'bad'));
  G.on('huntOn', () => banner('Running again', 'Keep them off it', 'good'));
  G.on('raidFew', e => banner(e.left === 1 ? 'One left' : e.left + ' left', 'They are coming for you', 'hot'));
  G.on('raidFound', e => hud.callout(e.op?.isPlayer ? 'You' : e.op?.name || 'Strand', 'Drugs here, ' + e.name, 'evidence'));
  G.on('raidGot', e => {
    const n = e.of - e.n;
    banner(`Secured ${e.n} of ${e.of}`, n ? 'That was the one in the ' + e.name : raid()?.left ? raid().left + ' of them still up' : 'That was all of it', 'good');
    objT = 9;
  });
  G.on('raidClear', e => {
    banner('Estate clear', e.left === 1 ? 'One more stash, it is marked' : e.left + ' more to secure, they are marked', 'good');
    objT = 9;
  });
  G.on('rideHere', e => banner('Way out is open', 'Bring the hostage to ' + e.name, 'good'));
  G.on('hostageTold', e => hud.callout('You', e.wait ? 'Stay down, wait here' : 'Come with me', 'orders'));
  G.on('roundEnd', () => {
    E.ban.style.visibility = 'hidden';
  });
  G.on('reload', e => {
    if (!e.own) return;
    if (e.stage === 'out' && relT < 0) {
      relT = 0;
      relDur = e.dur || (G.gun.ammo?.mag ? G.gun.stats?.reload : G.gun.stats?.reloadEmpty || G.gun.stats?.reload) || 2.2;
    }
    if (e.stage === 'done') relT = -1;
  });
  G.on('equip', () => {
    relT = -1;
    anim(
      E.wp,
      [
        { transform: 'translateY(1.4rem)', opacity: 0.2 },
        { transform: 'none', opacity: 1 },
      ],
      { duration: 200, easing: 'cubic-bezier(.2,.9,.2,1)' },
    );
  });
  G.on('pickup', e => {
    const t = { ammo: 'Ammo refilled', medkit: 'Patched up', plate: 'Armor plate fitted' }[e.kind];
    if (t) hud.toast(t, 'good');
  });
  G.on('phase', onPhase);
  G.on('settings', applySettings);
}
function onPhase(e) {
  document.getElementById('hud')?.classList.toggle('sandbox', !!G.sandbox?.on);
  const at = team() === 'attack',
    site = G.match.site?.name || 'the site';
  hud.layout();
  objT = 9;
  if (e.phase === 'prep') {
    if (G.match.round <= 1) track.reset();
    roundKills = 0;
    kills = [];
    supp = 0;
    cdN = 0;
    relT = -1;
    found.clear();
    pings.length = 0;
    lastHp = hpShown = hpLag = 100;
    E.pop.textContent = E.feed.textContent = E.radio.textContent = '';
    if (!at) banner('Fortify', 'Set traps, board up doorways', 'info');
  } else if (e.phase === 'action' && res()) {
    banner('Go quietly', 'Nobody knows you are here', 'hot');
    op(E.cd, 0);
  } else if (e.phase === 'action' && G.sandbox?.on) {
    banner('Sandbox', input.touch ? 'The die has everything you can spawn' : input.device === 'pad' ? 'RB has everything you can spawn' : 'TAB has everything you can spawn', 'hot');
    op(E.cd, 0);
  } else if (e.phase === 'action' && hun()) {
    banner('Huntdown', hun().left + ' of them in the building', 'hot');
    op(E.cd, 0);
  } else if (e.phase === 'action' && raid()) {
    banner('Estate raid', raid().left + ' of them, ' + raid().goods.length + ' stashes', 'hot');
    op(E.cd, 0);
  } else if (e.phase === 'action') {
    banner(at ? 'Breach' : 'Hold', at ? 'Plant in ' + site + ' or clear the ' + G.map.words.it : 'Keep them out of ' + site, at ? 'hot' : 'info');
    op(E.cd, 0);
  }
  coach.onPhase(e);
}
const HM = { hit: 0, arm: 1, head: 2, down: 3, kill: 4 };
function hitmark(k, head, amount = 30) {
  if (G.time - (E.hm._k ?? -9) < 0.06 && HM[k] < HM[E.hm._s]) return; // one shot can report twice: the stronger answer stays
  E.hm._s = k;
  E.hm._k = G.time;
  const e = E.hm,
    kill = k === 'kill' || k === 'down',
    s = 0.94 + (Math.min(amount, 120) / 120) * 0.14; // about the same size every time, so it stays round the dot
  e.className = 'hm ' + k + (head ? ' hs' : '');
  anim(
    e,
    [
      { opacity: 1, transform: `scale(${(s * 1.35).toFixed(2)})` },
      { opacity: 1, transform: `scale(${(s * 0.94).toFixed(2)})`, offset: 0.16, easing: 'ease-out' },
      { opacity: 1, transform: `scale(${s.toFixed(2)})`, offset: 0.62 },
      { opacity: 0, transform: `scale(${s.toFixed(2)})` },
    ],
    { duration: { hit: 230, arm: 260, head: 320, down: 440, kill: 460 }[k] }, // snaps in, holds, then goes
  );
  if (kill || head || k === 'down') {
    E.hmr.className = 'hmr ' + k;
    anim(
      E.hmr,
      [
        { opacity: 0.95, transform: 'scale(.35)' },
        { opacity: 0, transform: `scale(1)` },
      ],
      { duration: kill ? 360 : 240, easing: 'cubic-bezier(.1,.8,.3,1)' },
    );
  }
}
// kill stack: newest on top, multi-kill line rides with it
function pop(pts, name, tags, multi) {
  while (E.pop.children.length > 2) E.pop.lastChild.remove();
  for (const c of E.pop.children) c.classList.add('old');
  const p = document.createElement('div');
  p.className = 'kp';
  E.pop.prepend(p);
  el('b', '', p, '+' + pts);
  el('span', 'nm', p).textContent = name;
  if (multi) el('span', 'tape multi', p).textContent = multi;
  for (const [t, i] of tags) {
    const s = el('span', 'kt', p);
    s.append(icon(i, 13), t);
  }
  anim(
    p,
    [
      { opacity: 0, transform: 'translateY(.8rem) scale(1.2)' },
      { opacity: 1, transform: 'translateY(0) scale(.97)', offset: 0.6 },
      { opacity: 1, transform: 'none' },
    ],
    { duration: 170, easing: 'ease-out', fill: 'none' },
  );
  setTimeout(() => {
    p.classList.add('out');
    setTimeout(() => p.remove(), 240);
  }, 1900);
}
function feed(e, how) {
  const r = el('div', 'kr' + (e.shooter?.isPlayer || e.op?.isPlayer ? ' me' : ''), E.feed),
    side = o => (isUs(o) ? 'us' : 'th');
  if (e.shooter && e.shooter !== e.op && !e.bled) el('span', side(e.shooter), r).textContent = nm(e.shooter);
  const s = e.stats || {},
    cl = s.cls || gunCls(e.shooter),
    gi = s.gadget && gadgetIcon(s.gadget);
  if (how === 'up') r.append(icon('plus', 13));
  else if (!e.bled) r.append(gi ? icon(gi, 15) : s.melee || e.melee ? icon('melee', 12) : s.name === 'Bomb' ? icon('bomb', 15) : icon(hasIcon(cl) ? cl : 'rifle', 12));
  if (e.wallbang) r.append(icon('wall', 14));
  if (e.zone === 'head') r.append(icon('skull', 14));
  el('span', side(e.op), r).textContent = nm(e.op);
  const tag = how === 'down' ? 'down' : how === 'up' ? 'back up' : e.bled ? 'bled out' : e.finish ? 'finished' : '';
  if (tag) el('em', how === 'down' ? 'fdn' : how === 'up' ? 'fup' : '', r).textContent = tag;
  while (E.feed.children.length > (M.h / M.s < 420 ? 3 : 5)) E.feed.firstChild.remove();
  setTimeout(() => {
    r.classList.add('out');
    setTimeout(() => r.remove(), 300);
  }, 4600);
}
const BARK = {
    breaching: ['Breaching, stand clear', 'Charge is on the wall'],
    mandown: ['Man down', 'We lost one'],
    contact: ['Contact', 'Eyes on one', 'I see them'],
    defusing: ['On the defuser, cover me'],
    planting: ['Planting now, cover me'],
    grenade: ['Frag out', 'Throwing'],
    reload: ['Reloading', 'Changing mags'],
    startled: ['That was close', 'What blew up?'],
    wallbang: ['Shooting through the wall'],
    kill: ['Got one', 'Target down', 'That one is done'],
    hurt: ['I am hit', 'Taking fire'],
    stunned: ['Cannot see', 'I am blind'],
    dazzled: ['That light!', 'Cannot see a thing'],
  },
  BICON = {
    breaching: 'breach',
    planting: 'bomb',
    defusing: 'defuse',
    grenade: 'frag',
    wallbang: 'wall',
    mandown: 'dead',
    kill: 'skull',
    reload: 'reload',
    hurt: 'plus',
    stunned: 'flash',
    dazzled: 'flash',
    contact: 'target',
  };
// phase banner: lands, holds just over a second, then folds up into the objective tag under the compass
export function banner(t, s, kind = 'info', pre = '') {
  const b = E.ban;
  b.className = 'ban ' + kind;
  b.innerHTML = '';
  const tp = el('div', 'bt', b);
  if (pre) el('em', '', tp).textContent = pre;
  el('b', '', tp).textContent = t;
  if (s) el('span', '', b).textContent = s;
  b.style.visibility = 'visible';
  anim(
    b,
    [
      { transform: 'translateX(-50%) scale(1.25)', opacity: 0 },
      { transform: 'translateX(-50%) scale(.98)', opacity: 1, offset: 0.09 },
      { transform: 'translateX(-50%)', opacity: 1, offset: 0.13 },
      { transform: 'translateX(-50%)', opacity: 1, offset: 0.85, easing: 'ease-in' },
      { transform: 'translate(-50%,-2.2rem) scale(.3)', opacity: 0 },
    ],
    { duration: 1350 },
  );
}
function wipe() {
  E.wipe.style.backgroundImage = `url(${staticURL()})`;
  anim(
    E.wipe,
    [
      { opacity: 1, clipPath: 'inset(0 0 0 0)', backgroundPosition: '0 0', visibility: 'visible' },
      { opacity: 1, clipPath: 'inset(0 0 0 0)', backgroundPosition: '37px 91px', offset: 0.35, visibility: 'visible' },
      { opacity: 0.9, clipPath: 'inset(49.5% 0 49.5% 0)', backgroundPosition: '120px 40px', visibility: 'visible' },
    ],
    { duration: 250, easing: 'steps(7)', fill: 'none' },
  );
  G.audio.play?.('static');
}
// ---------------------------------------------------------------- pings
const ray = new THREE.Vector3(),
  org = new THREE.Vector3();
function ping(sx, sy) {
  if (!G.player.op || G.match.phase === 'end') return;
  ray.set((sx / M.w) * 2 - 1, 1 - (sy / M.h) * 2, 0.5).unproject(G.camera);
  org.copy(G.camera.position);
  ray.sub(org).normalize();
  let foe = null,
    best = 0.07;
  const wh = G.world.raycast(org, ray, 60, {}),
    max = wh ? wh.dist : 60;
  for (const o of G.ops.list) {
    if (!o.alive || isUs(o)) continue;
    w.copy(o.pos);
    w.y += o.downed ? 0.3 : 1.1;
    w.sub(org);
    const d = w.length();
    if (d > max + 0.6) continue;
    const a = Math.acos(clamp(w.dot(ray) / d, -1, 1)) - 0.35 / d;
    if (a < best) {
      best = a;
      foe = o;
    }
  }
  if (foe) {
    if (!(foe.spotted > G.time)) G.emit('spotted', { op: foe });
    foe.spotted = Math.max(foe.spotted || 0, G.time + 5);
    foe.spotPos = null;
  }
  const pos = foe ? foe.pos.clone().setY(foe.pos.y + 1.1) : wh ? wh.point.clone() : null;
  if (!pos) return;
  if (!foe) {
    pings.push({ pos, t: 5.5 });
    if (pings.length > 3) pings.shift();
  }
  G.audio.play?.('ping');
  G.emit('ping', { pos, op: foe, by: G.player.op, team: team() });
}
// ---------------------------------------------------------------- update
export const hud = {
  track,
  banner,
  hitmark,
  ping,
  found,
  toast(t, kind = 'info') {
    if (!built) return;
    const e0 = E.toasts.lastChild;
    if (e0 && e0.textContent === t && !e0.classList.contains('out')) return;
    const e = el('div', 'to ' + kind, E.toasts);
    e.textContent = t;
    while (E.toasts.children.length > 2) E.toasts.firstChild.remove();
    setTimeout(() => {
      e.classList.add('out');
      setTimeout(() => e.remove(), 250);
    }, 2000);
  },
  callout(name, text, ic) {
    if (!built || !text) return;
    const r = el('div', 'rc', E.radio);
    r.append(icon(ic || 'helmet', 14, US));
    el('b', '', r).textContent = name;
    el('span', '', r).textContent = text;
    while (E.radio.children.length > 3) E.radio.firstChild.remove();
    setTimeout(() => {
      r.classList.add('out');
      setTimeout(() => r.remove(), 300);
    }, 3600);
    G.emit('radio', { name, text });
  },
  safePulse() {
    if (!built) return;
    anim(
      E.safe,
      [{ transform: 'none' }, { transform: 'translateX(-.6rem) scale(1.08)' }, { transform: 'translateX(.6rem) scale(1.08)' }, { transform: 'none' }],
      { duration: 240, fill: 'none' },
    );
    hud.toast('Hold until the breach', 'warn');
    G.audio.play?.('dry', { vol: 0.5 });
  },
  gadgetWheel(o) {
    const W = E.wheel;
    if (!o) {
      W.classList.remove('on');
      W._b = null;
      return;
    }
    if (!W._b) {
      W.innerHTML = '';
      const S = G.gadgets.slots;
      W._b = S.map((s, i) => {
        const [x, y] = wheelPos(i, S.length),
          d = el('div', '', W);
        d.style.transform = `translate(${x}px,${y}px)`;
        const q = el('u', '', d);
        q.append(icon(gadgetIcon(s.icon || s.id), 26));
        el('b', '', q).textContent = s.count ?? '';
        el('span', '', d).textContent = s.name;
        return d;
      });
      W.style.left = o.x + 'px';
      W.style.top = o.y + 'px';
      W.classList.add('on');
    }
    W._b.forEach((d, i) => (d.className = i === (o.i ?? G.gadgets.active) ? 'on' : ''));
  },
  scoreboard(on) {
    sb = on;
    cls(E.sb, 'on', on);
    sbT = 0;
    if (on) drawBoard(E.sb);
  },
  suppress(a) {
    supp = Math.min(1, supp + a);
  },
  prompt() {},
  layout() {
    if (built) drawStrip();
  },
  update(dt) {
    if (!built) return;
    const m = G.match,
      P = G.player,
      on = m.phase !== 'menu' && m.phase !== 'over';
    cls(E.hud, 'off', !on);
    G.menu?.update?.(dt);
    if (!on) return;
    const dr = P.view === 'drone',
      live = P.alive && !dr,
      safe = isSafe() && live,
      gun = G.gun,
      ads = gun.ads ?? P.ads ?? 0,
      end = m.phase === 'end',
      planted = m.plant?.state === 'planted';
    cls(E.hud, 'dron', dr);
    cls(E.hud, 'dead', !P.alive);
    cls(E.hud, 'issafe', safe);
    cls(E.hud, 'end', end);
    op(E.feedcam, dr ? 1 : 0);
    // clock, pips, squads
    txt(E.time, end ? '0:00' : fmt(m.time));
    cls(E.clock, 'red', m.phase === 'action' && (m.time < 30 || planted));
    cls(E.clock, 'bomb', planted);
    cls(E.clock, 'prep', m.phase === 'prep');
    const s0 = m.score?.[0] || 0,
      s1 = m.score?.[1] || 0;
    if (E.pu._s !== s0) {
      E.pu._s = s0;
      [...E.pu.children].forEach((x, i) => x.classList.toggle('on', 2 - i < s0));
    }
    if (E.pt._s !== s1) {
      E.pt._s = s1;
      [...E.pt.children].forEach((x, i) => x.classList.toggle('on', i < s1));
    }
    if ((G.frame & 7) === 0) {
      let a = 0,
        b = 0;
      const L = G.ops.list,
        Z = G.job;
      cls(E.top, 'solo', !!Z);
      for (let i = 0; i < L.length; i++) {
        const o = L[i],
          us = isUs(o);
        if (o.civ || (Z && !us && !o.alive)) continue; // in a rescue only those still about are counted
        const
          k = us ? a++ : b++,
          ic = (us ? E.aus : E.ath)[us ? 4 - k : k];
        if (!ic) continue;
        cls(ic, 'x', !o.alive);
        cls(ic, 'dn', o.downed);
        cls(ic, 'gone', false);
        cls(ic, 'seen', !us && o.alive && o.spotted > G.time);
      }
      for (; a < 5; a++) cls(E.aus[4 - a], 'gone', true);
      txt(E.more, b > 5 ? '+' + (b - 5) : '');
      for (; b < 5; b++) cls(E.ath[b], 'gone', true);
      objective(m, planted);
    }
    objT -= dt;
    op(E.obj, end || (E.ban.style.visibility === 'visible' && objT > 7.7) ? 0 : dr || planted || m.phase === 'prep' || G.job ? 0.95 : clamp(objT, 0, 1) * 0.9);
    // last three seconds before the breach
    const n = m.phase === 'prep' ? Math.ceil(m.time) : 0;
    if (n !== cdN) {
      cdN = n;
      if (n > 0 && n <= 3) {
        txt(E.cd, String(n));
        E.cd._o = -1;
        E.cd.style.visibility = 'visible';
        anim(
          E.cd,
          [
            { opacity: 0, transform: 'translateX(-50%) scale(2)' },
            { opacity: 1, transform: 'translateX(-50%) scale(1)', offset: 0.18 },
            { opacity: 1, transform: 'translateX(-50%)', offset: 0.7 },
            { opacity: 0, transform: 'translateX(-50%) scale(.8)' },
          ],
          { duration: 950 },
        );
      }
    }
    // compass
    const yaw = P.viewYaw ?? P.yaw,
      cy = dr || !P.alive ? G.camera.rotation.y : yaw,
      deg = (((-cy * 57.29578) % 360) + 360) % 360,
      pd = 2.2 * M.s;
    tf(E.strip, `translate3d(${(-(deg + 180) * pd + 100 * M.s).toFixed(1)}px,0,0)`);
    const Z = res(),
      tgt = hun() ? hun().spot : raid() ? (raid().next?.seen && !raid().next.done ? raid().spot : null) : Z ? (Z.stage === 'out' ? Z.exit.pos : Z.seen ? Z.host.pos : sitePos(m.site)) : planted ? m.plant.pos : m.site && (m.phase !== 'prep' || team() === 'defend') ? sitePos(m.site) : null;
    if (tgt) {
      const c = G.camera.position,
        b = wrapAngle(Math.atan2(-(tgt.x - c.x), -(tgt.z - c.z)) - cy) * -57.29578;
      tf(E.csite, `translate(${clamp(b * pd, -92 * M.s, 92 * M.s).toFixed(1)}px,0)`);
      op(E.csite, 1);
    } else op(E.csite, 0);
    // crosshair
    const half = M.h / 2 / Math.tan((G.camera.fov || 74) * 0.00872665);
    xo = damp(xo, 0, 16, dt);
    xs = damp(xs, clamp(Math.tan(gun.spread ?? 0.03) * half, 3 * M.s, 90 * M.s) + xo * 5 * M.s, 28, dt);
    const xr = Math.round(xs * 2) / 2;
    if (E._xr !== xr) {
      E._xr = xr;
      const [a, b, c, d] = E.xi;
      a.style.transform = `translate(0,${-xr}px)`;
      b.style.transform = `translate(0,${xr}px)`;
      c.style.transform = `translate(${-xr}px,0)`;
      d.style.transform = `translate(${xr}px,0)`;
    }
    op(E.x, live && !end && !safe && !(G.cam3?.scope > 0.3) ? (P.sprint || P.busy ? 0.12 : gun.ready ? 1 - clamp((ads - 0.35) / 0.4, 0, 1) : 0.5) : 0); // the sights take over
    cls(E.x, 'sg', (gun.stats?.pellets || 1) > 1);
    cls(E.x, 'foe', !!P.aimFoe);
    for (const a of arcs) {
      if (a.t > 0) {
        a.t -= dt;
        tf(a.e, `rotate(${((yaw - a.a) * 57.29578).toFixed(1)}deg) scale(${a.d.toFixed(2)})`);
      }
      op(a.e, a.t > 0 && live && !end ? Math.min(1, a.t * 1.6) : 0);
    }
    // health, plate, overlays
    const o = P.op,
      hp = o ? Math.max(0, o.hp) : 100,
      mx = o?.maxHp || 100;
    if (hp < lastHp)
      anim(
        E.hpn,
        [
          { color: '#ff5140', transform: 'scale(1.25)' },
          { color: PAPER, transform: 'none' },
        ],
        { duration: 350, fill: 'none' },
      );
    else if (hp > lastHp + 1)
      anim(
        E.hpn,
        [
          { color: '#9fd05a', transform: 'scale(1.2)' },
          { color: PAPER, transform: 'none' },
        ],
        { duration: 450, fill: 'none' },
      );
    lastHp = hp;
    hpShown = damp(hpShown, hp, 22, dt);
    hpLag = hp > hpLag ? hp : damp(hpLag, hp, 3, dt);
    txt(E.hpn, hp > 999 ? '999' : String(Math.ceil(hp)));
    tf(E.hpb, `scaleX(${clamp(hpShown / mx, 0, 1).toFixed(3)})`);
    tf(E.hpl, `scaleX(${clamp(hpLag / mx, 0, 1).toFixed(3)})`);
    cls(E.bot, 'crit', hp <= 35);
    const pl = P.plate || 0;
    cls(E.hp, 'plated', pl > 0);
    if (pl > 0) {
      tf(E.plb, `scaleX(${clamp(pl / 50, 0, 1).toFixed(2)})`);
      txt(E.arn, String(Math.ceil(pl)));
    }
    op(E.low, live && hp < 50 ? (1 - hp / 50) * (0.72 + 0.28 * Math.pow(Math.abs(Math.sin(G.time * (4.4 - hp * 0.03))), 3)) : 0);
    supp = Math.max(0, supp - dt * 0.75);
    op(E.supp, live ? supp : 0);
    const fl = P.flashed || 0;
    if (fl > flashMax) flashMax = fl;
    if (fl <= 0) flashMax = 0;
    op(E.flash, fl > 0 && P.alive && !dr ? clamp(fl / Math.max(0.6, flashMax * 0.55), 0, 1) : 0);
    const st = P.stunned || 0;
    if (st > stunMax) stunMax = st;
    if (st <= 0) stunMax = 0.5;
    op(E.stun, st > 0 && live ? clamp(st / stunMax, 0, 1) : 0);
    // weapon card
    const A = gun.ammo,
      S = gun.stats,
      mg = S?.mag || 30;
    if (A) {
      const T = gun.slot === 'tool',
        free = T || (G.sandbox?.on && G.sandbox.ammo);
      txt(E.mag, T ? '' : String(A.mag));
      txt(E.res, T ? '' : free ? '∞' : String(A.reserve));
      cls(E.wp, 'lowm', A.mag <= mg * 0.25 && A.mag > 0);
      cls(E.wp, 'empty', A.mag === 0);
    }
    if (S) {
      txt(E.wn, gun.slot === 'tool' ? 'Spawn gun' : S.name || '');
      txt(
        E.mode,
        gun.slot === 'tool' ? (G.sandbox.tool.mode === 'place' ? 'Place' : 'Throw') : (typeof gun.mode === 'string' ? gun.mode : S.burst > 1 ? 'burst' : S.auto === false ? 'semi' : 'auto').replace(/^./, c => c.toUpperCase()),
      );
      const fc = gun.spec?.family === 'revolver' ? 'revolver' : G.arsenal.families?.[gun.spec?.family]?.cls || S.cls || 'rifle';
      if (E.wi._c !== fc) {
        E.wi._c = fc;
        setIcon(E.wi, fc);
      }
    }
    if (relT >= 0) {
      relT += dt;
      if (relT > relDur + 0.5 || (relT > 0.3 && gun.busy === false)) relT = -1;
    }
    cls(E.wp, 'rel', relT >= 0);
    if (relT >= 0) tf(E.relb, `scaleX(${clamp(relT / relDur, 0, 1).toFixed(2)})`);
    const cue =
      !A || !live || safe || end || relT >= 0 || P.busy
        ? ''
        : A.mag === 0
          ? A.reserve > 0
            ? 'Reload'
            : 'No ammo'
          : A.mag <= mg * 0.25 && A.reserve > 0
            ? 'Low ammo'
            : '';
    txt(E.cue, cue);
    cls(E.cue, 'on', !!cue);
    cls(E.cue, 'bad', !!cue && A.mag === 0);
    if (safe) txt(E.sft, (Z ? 'Go in ' : 'Breach in ') + fmt(m.time)); // attackers in prep
    const D = G.gadgets.drone;
    // gadgets on desktop
    const gs = G.gadgets.slots || [],
      act = activeSlot();
    let det = '';
    for (let i = 0; i < 2; i++) {
      const g = E.gs[i],
        s = gs[i];
      cls(g.d, 'no', !s);
      if (!s) continue;
      setIcon(g.i, gadgetIcon(s.icon || s.id));
      txt(g.n, s.count == null || s.count === Infinity ? '' : String(s.count));
      cls(g.d, 'act', s === act);
      cls(g.d, 'emp', s.count === 0 && !s.armed);
      txt(g.k, (s === act ? keyHint('gadget') : keyHint('gadgetNext')) || '');
      if (s.armed) det = s.label || 'DETONATE';
    }
    txt(E.gd, det);
    cls(E.gd, 'on', !!det);
    // context prompt on desktop; on touch the action button carries text and progress
    const Q = live && !end ? G.prompt : null,
      sp = !!Q && !input.touch;
    cls(E.pr, 'on', sp);
    if (sp) {
      txt(E.prt, Q.text);
      txt(E.prk, keyHint('action'));
      setIcon(E.pri, promptIcon(Q.text, Q.kind));
      tf(E.prb, `scaleX(${clamp(Q.progress || 0, 0, 1).toFixed(2)})`);
    }
    const as = activeSlot(),
      H = live && !end && !safe && !Q ? G.gadgets.preview || (as?.armed ? ARMED : null) : null;
    if (as?.armed) ARMED.text = (input.touch ? 'Tap the gadget' : 'Press ' + (keyHint('gadget') || '')) + ' to detonate';
    cls(E.hint, 'on', !!H);
    if (H) {
      txt(E.hint, H.text);
      const c = 'hint on ' + (H.tone || 'good');
      if (E.hint.className !== c) E.hint.className = c;
    }
    if (dr) drone(m, P, D, dt);
    for (let i = pings.length - 1; i >= 0; i--) if ((pings[i].t -= dt) <= 0) pings.splice(i, 1);
    markers(m, P, dr, planted);
    spectate(m, P);
    if (objT < 7.6 || end || !P.alive) coach.update(dt);
    cls(E.nolock, 'on', input.device === 'mouse' && !input.locked && !input.noLock && !G.menu?.blocking && !G.paused);
    if (sb && (sbT -= dt) < 0) {
      sbT = 0.5;
      drawBoard(E.sb);
    }
    if (settings.showFps && (fpsT -= dt) < 0) {
      fpsT = 0.5;
      txt(
        E.fps,
        Math.round(G.fps || 0) +
          ' fps  ' +
          (G.renderer?.info.render.calls || 0) +
          ' dc  ' +
          (((G.renderer?.info.render.triangles || 0) / 1000) | 0) +
          'k',
      );
    }
  },
};
function drone(m, P, D, dt) {
  // feed furniture: battery follows the round clock, signal follows distance and walls
  const b = clamp(m.time / 165, 0.03, 1);
  tf(E.bat, `scaleX(${b.toFixed(2)})`);
  cls(E.bat.parentNode, 'lo', b < 0.25);
  if ((sigT -= dt) < 0) {
    sigT = 0.4;
    const d = D?.pos && P.pos ? D.pos.distanceTo(P.pos) : 5,
      o = G.world.openness?.(G.camera.position, P.eye) ?? 1;
    sig = clamp(4.6 - d / 11 - (1 - o) * 1.2, 1, 4) | 0;
    E.sig.forEach((x, i) => cls(x, 'on', i < sig));
    E.nz.style.backgroundImage ||= `url(${staticURL()})`;
    op(E.nz, 0.05 + (4 - sig) * 0.05);
  }
  if ((G.frame & 1) === 0) E.nz.style.backgroundPosition = `${(Math.random() * 64) | 0}px ${(Math.random() * 64) | 0}px`;
  const n = foes();
  let f = 0;
  for (const o of found) if (G.ops.list.includes(o)) f++;
  txt(E.dn, 'Drone ' + (2 - (D?.left ?? 1)));
  txt(E.fcn, f + ' of ' + n);
  txt(E.fct, f >= n ? 'found, all of them' : 'found');
  cls(E.fcn.parentNode, 'all', n > 0 && f >= n);
}
function spectate(m, P) {
  const on = !P.alive && m.phase === 'action',
    s = on && P.spectating?.alive ? P.spectating : null;
  cls(E.spec, 'on', on);
  if (!on) return;
  cls(E.spec, 'none', !s);
  if (s) {
    txt(E.spn, nm(s));
    txt(E.spw, s.stats?.name || G.arsenal.families?.[s.spec?.family]?.name || '');
    setIcon(E.spi, gunCls(s));
    tf(E.sph, `scaleX(${clamp(s.hp / (s.maxHp || 100), 0, 1).toFixed(2)})`);
    txt(E.sps, (input.touch ? 'Tap' : input.device === 'pad' ? keyHint('ok') : 'Click') + ' to switch');
  } else {
    txt(E.spn, P.killer ? nm(P.killer) + ' got you' : 'You are out');
    txt(E.spw, P.killer?.stats?.name || '');
    setIcon(E.spi, 'skull');
    txt(E.sps, '');
  }
}
const sp0 = new THREE.Vector3();
let spFor = null;
function sitePos(s) {
  if (spFor !== s) {
    spFor = s;
    const p = s.plant?.[0] || [0, 0, 0];
    sp0.set(p[0], p[1] + 1, p[2]);
  }
  return sp0;
}
function objective(m, planted) {
  const at = team() === 'attack',
    site = m.site?.name || 'the site',
    Q = hun(),
    X = raid(),
    Z = res();
  txt(
    E.obj,
    X
      ? m.phase === 'prep'
        ? `${X.total} of them, drugs in ${X.goods.length} places`
        : (X.left ? X.left + ' left' : 'All down') + `, ${X.got} of ${X.goods.length} secured`
    : Q
      ? m.phase === 'prep'
        ? Q.total + ' of them. Bomb: ' + site
        : Q.stage === 'clear'
          ? 'Clear the building, ' + Q.left + ' left'
          : Q.stage === 'arm'
            ? 'Set the defuser: ' + site
            : Q.off
              ? 'Restart the defuser'
              : 'Hold out, ' + fmt(Q.holdT)
    : Z
      ? m.phase === 'prep'
        ? (G.tablet?.up ? 'Look through the walls: ' : 'Hostage: ') + site
        : Z.stage === 'in'
          ? Z.seen
            ? 'Free the hostage'
            : 'Find the hostage: ' + site
          : Z.here
            ? Z.home
              ? 'Go'
              : 'Bring them to the flare'
            : (Z.home ? 'Hold out at the flare, ' : 'Keep them alive, way out in ') + fmt(Z.ride)
    : planted
      ? at
        ? 'Guard the charge'
        : 'Disarm the charge'
      : m.phase === 'prep'
        ? at
          ? G.tablet?.up
            ? 'Look for them through the walls'
            : 'Get ready to breach'
          : 'Fortify ' + site + (m.reinforcements ? ', ' + m.reinforcements + ' steel left' : '')
        : (at ? 'Attack ' : 'Defend ') + site,
  );
  cls(E.obj, 'atk', at);
}
// ---------------------------------------------------------------- world markers
const ARMED = { text: '', tone: 'warn' };
let mi = 0;
const inZone = (x, y) => {
  for (const z of input.zones) if (x > z.x0 && x < z.x1 && y > z.y0 && y < z.y1) return z;
  return null;
};
function mark(pos, dy, kind, ic, col, name, dist, edge, alpha = 1) {
  const m = mk[mi];
  if (!m) return;
  v.set(pos.x, pos.y + dy, pos.z);
  w.copy(v).sub(G.camera.position);
  const d = w.length();
  v.applyMatrix4(G.camera.matrixWorldInverse);
  const behind = v.z > -0.05;
  v.applyMatrix4(G.camera.projectionMatrix);
  let x = v.x,
    y = v.y;
  if (behind) {
    x = -x;
    y = -Math.abs(y) - 1;
  }
  const ex = 1 - (76 * M.s) / M.w,
    ey = 1 - (92 * M.s) / M.h,
    out = behind || Math.abs(x) > ex || Math.abs(y) > ey;
  if (out) {
    if (!edge) return;
    const k = Math.max(Math.abs(x) / ex, Math.abs(y) / ey, 1e-3);
    x /= k;
    y /= k;
  }
  let X = (x * 0.5 + 0.5) * M.w,
    Y = (-y * 0.5 + 0.5) * M.h;
  const z = inZone(X, Y),
    topY = 104 * M.s + M.st;
  if (z) {
    if (!edge) return;
    const l = X - z.x0,
      r = z.x1 - X,
      t = Y - z.y0;
    if (t < l && t < r) Y = z.y0;
    else X = l < r ? z.x0 : z.x1;
  }
  if (edge && Y < topY && Math.abs(X - M.w / 2) < 200 * M.s) Y = topY;
  if (edge && Y > M.h - 84 * M.s) Y = M.h - 84 * M.s;
  mi++;
  tf(m, `translate3d(${X.toFixed(1)}px,${Y.toFixed(1)}px,0)`);
  const cN = 'mk ' + kind + (out || z ? ' edge' : '');
  if (m._k !== cN) {
    m._k = cN;
    m.className = cN;
  }
  setIcon(m._i, ic, col);
  if (m._nc !== cN + col) {
    m._nc = cN + col;
    m._n.style.color = kind === 'mate' ? col : '';
  }
  txt(m._n, name || '');
  txt(m._d, dist ? Math.round(d) + 'm' : '');
  const r = Math.hypot(X - M.w / 2, Y - M.h / 2) / M.h; // fade near the sights, in ADS and with distance
  op(m, alpha * clamp(1.25 - d / 70, 0.45, 1) * (!kind.startsWith('mate') && !out ? (1 - 0.8 * (G.gun.ads || 0)) * clamp(r * 3.2 - 0.12, 0.12, 1) : 1));
}
function markers(m, P, dr, planted) {
  mi = 0;
  if (m.phase === 'end') {
    for (const e of mk) op(e, 0);
    return;
  }
  const Z = res();
  if (Z) {
    const H = Z.host,
      on = m.phase === 'action' && !P.downed;
    if (on && Z.stage === 'in' && !Z.seen) mark(sitePos(m.site), 0.3, 'site', 'target', PAPER, m.site.name, true, true);
    if (on && H?.alive && (Z.seen || Z.stage === 'out')) {
      const D = H.pos.distanceTo(P.pos),
        hp = Math.ceil(H.hp);
      mark(H.pos, 2 - (H.crouch || 0) * 0.45, hp < 45 ? 'host bad' : 'host', 'heart', CIV, hp < 100 ? String(hp) : Z.stage === 'out' && D < 6 ? '' : H.brain.wait ? 'Waiting' : 'Hostage', D > 6, true);
    }
    if (Z.exit && (Z.stage === 'out' || m.phase === 'prep'))
      mark(Z.exit.pos, 1.2, 'way', 'go', Z.here ? GO : STAY, Z.stage !== 'out' ? 'Way out' : Z.here ? 'Way out' : fmt(Z.ride), true, Z.stage === 'out');
    if (on && !dr)
      for (const o of Z.warn) if (o.alive && !o.downed) mark(o.pos, 2.05 - (o.crouch || 0) * 0.5, o.brain.calm ? 'warn' : 'warn bad', 'orders', o.brain.calm ? STAY : THEM, o.brain.calm ? '?' : '!', false, false);
  } else if (hun()) {
    const Q = hun();
    if (!P.downed && m.phase === 'action')
      mark(Q.spot, 0.5, Q.off ? 'site hot' : 'site', Q.stage === 'clear' ? 'bomb' : 'defuse', Q.off ? THEM : Q.stage === 'hold' ? GO : Q.stage === 'arm' ? OR : PAPER, Q.stage === 'hold' ? (Q.off ? 'Off' : fmt(Q.holdT)) : Q.stage === 'arm' ? 'Set the defuser' : 'Bomb', true, true);
  } else if (raid()) {
    if (!P.downed && m.phase === 'action')
      for (const s of raid().goods) if (s.seen && !s.done) mark(s.pos, 0.45, 'site', 'evidence', OR, s === raid().next ? s.name : '', true, s === raid().next && !raid().left);
  } else if (planted) mark(m.plant.pos, 0.5, 'bomb', 'bomb', OR, fmt(m.plant.timer), true, true);
  else if (m.site && !G.sandbox?.on && !P.downed && (m.phase === 'action' || team() === 'defend')) mark(sitePos(m.site), 0.3, 'site', 'target', PAPER, m.site.name, true, true);
  for (const p of pings) mark(p.pos, 0, 'ping', 'pin', '#ffe08a', '', true, true, Math.min(1, p.t));
  const L = G.ops.list;
  fwd.set(0, 0, -1).applyQuaternion(G.camera.quaternion);
  for (let i = 0; i < L.length; i++) {
    const o = L[i];
    if (!o.alive || o.isPlayer || o === P.spectating || o.civ) continue;
    if (isUs(o)) {
      if (dr) continue;
      w.copy(o.pos).sub(G.camera.position);
      w.y += 1;
      const d = w.length();
      if (o.downed) {
        const mine = o.dn.by === P.op;
        if (!mine) mark(o.pos, 0.75, o.bleed < 10 ? 'mate dn late' : 'mate dn', 'plus', OR, o.dn.by ? 'Picking up' : o.name + ' ' + Math.ceil(o.bleed), true, true);
        continue;
      }
      const doing = G.squad?.statusOf?.(o); // orders: his marker colour and what he is up to
      mark(
        o.pos,
        1.95 - (o.crouch || 0) * 0.5,
        'mate',
        'arrow',
        G.squad?.colorOf?.(o) || US,
        w.dot(fwd) / d > (doing ? 0.96 : 0.93) && d < (doing ? 26 : 14) ? (doing ? o.name + ', ' + doing : o.name) : '',
        false,
        false,
        d > 30 ? 0.5 : 0.9,
      );
    } else if (o.spotted > G.time) mark(o.spotPos || o.pos, o.downed ? 0.5 : 1.1, 'foe', 'op', THEM, '', true, true);
  }
  for (let i = mi; i < mk.length; i++) op(mk[i], 0);
}
function drawStrip() {
  const c = E.strip,
    d = Math.min(2, devicePixelRatio || 1),
    k = 2.2 * M.s,
    W = 720 * k,
    H = 20 * M.s,
    F = document.fonts?.check?.('20px SWDisplay'),
    key = W + '|' + d + F;
  if (c._w === key) return;
  c._w = key;
  c.width = W * d;
  c.height = H * d;
  c.style.width = W + 'px';
  c.style.height = H + 'px';
  const g = c.getContext('2d');
  g.scale(d, d);
  g.fillStyle = '#e9dfca';
  g.fillRect(0, 0, W, H);
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  const N = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  for (let a = -180; a <= 540; a += 5) {
    const x = (a + 180) * k,
      q = (a + 360) % 360,
      big = a % 45 === 0,
      mid = a % 15 === 0;
    g.fillStyle = '#1b1712';
    g.fillRect(x - 0.5 * M.s, 0, M.s * (big ? 1.5 : 1), H * (big ? 0.24 : mid ? 0.3 : 0.18));
    if (N[q] && big) {
      g.fillStyle = q % 90 === 0 ? '#d2450a' : '#1b1712';
      g.font = `${12.5 * M.s}px SWDisplay,Impact,sans-serif`;
      g.fillText(N[q], x, H * 0.9);
    } else if (mid && M.s > 0.95) {
      g.fillStyle = 'rgba(27,23,18,.62)';
      g.font = `700 ${9.5 * M.s}px SWText,sans-serif`;
      g.fillText(q, x, H * 0.84);
    }
  }
}
export function drawBoard(root) {
  const rows = t =>
    G.ops.list
      .filter(o => (o.team === team()) === t && !o.civ)
      .sort((a, b) => (b.kills || 0) - (a.kills || 0))
      .map(
        o =>
          `<tr class="${o.alive ? (o.downed ? 'dn' : '') : 'x'}${o.isPlayer ? ' me' : ''}"><td>${nm(o)}</td><td>${(o.main?.stats || o.stats)?.name || G.arsenal.families?.[o.spec?.family]?.name || ''}</td><td>${o.alive ? (o.downed ? 'Down ' + Math.ceil(o.bleed) : 'Up') : 'Dead'}</td><td>${o.kills || 0}</td></tr>`,
      )
      .join('');
  root.innerHTML = `<div class="sbh">${G.job ? `<span>${hun() ? 'Huntdown' : raid() ? 'Estate raid' : G.sandbox?.on ? 'Sandbox' : 'Hostage rescue'}</span>` : `<b>${G.match.score?.[0] || 0}</b><span>Round ${G.match.round || 1} of ${G.match.maxRounds || 5}</span><b>${G.match.score?.[1] || 0}</b>`}</div><div class="sbt"><table class="us"><tr><th>Your team</th><th>Weapon</th><th></th><th>Kills</th></tr>${rows(true)}</table>${G.purge || G.match.mode === 'hunt' || G.match.mode === 'raid' ? '' : `<table class="th"><tr><th>Opponents</th><th>Weapon</th><th></th><th>Kills</th></tr>${rows(false)}</table>`}</div>`;
}
