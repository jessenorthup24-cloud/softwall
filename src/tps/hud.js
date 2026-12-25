// What the player needs on the screen: a dot that says where the bullets go, a cross where the muzzle is stopped, the picture through a scope, and
// a small figure of his body when a part of it is hurt. The rest of the HUD is src/ui/hud.js.
import * as THREE from 'three';
import { G, clamp } from '../core/ctx.js';
import { aim } from './aim.js';
import { arc } from './arc.js';
const v = new THREE.Vector3();
let root = null,
  E = {},
  figT = 0,
  figK = '';
const PARTS = {
  head: 'M12 2h6v7h-6z',
  torso: 'M9 10h12v15H9z',
  armL: 'M22 10h4v14h-4z',
  armR: 'M4 10h4v14H4z',
  legL: 'M15.5 26H21v15h-5.5z',
  legR: 'M9 26h5.5v15H9z',
};
function build() {
  const H = document.getElementById('hud');
  if (!H) return false;
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = new URL('./tps.css', import.meta.url).href;
  document.head.append(css);
  const el = (c, p, h) => {
    const e = document.createElement('div');
    e.className = c;
    if (h) e.innerHTML = h;
    p.append(e);
    return e;
  };
  root = H;
  E.scope = el('t3scope', H, `<div class="coat"></div>${marks()}<div class="eye"></div><div class="rim"></div>`);
  E.eye = E.scope.querySelector('.eye');
  H.querySelector('.marks')?.after(E.scope);
  E.block = el('t3block', H, '<svg viewBox="-10 -10 20 20"><path d="M-6-6L6 6M6-6L-6 6"/></svg>');
  E.fig = el(
    't3fig',
    H.querySelector('.hp') || H,
    `<svg viewBox="0 0 30 43">${Object.entries(PARTS)
      .map(([k, d]) => `<path class="${k}" d="${d}"/>`)
      .join('')}</svg>`,
  );
  E.p = Object.fromEntries(Object.keys(PARTS).map(k => [k, E.fig.querySelector('.' + k)]));
  return true;
}
/* What is etched in the glass, in percent of the picture from its middle. prism: a lit chevron with drop marks under it. scope: thick posts that end in a
   fine cross, lit in the middle. mil: a fine cross with a mark every step, numbers left out, and a tree of dots below for wind */
function marks() {
  const p = (d, w, c = '') => `<path class="${c}" stroke-width="${w}" d="${d}"/>`,
    dot = (x, y, r, c = '') => `<circle cx="${x}" cy="${y}" r="${r}" ${c ? `class="${c}"` : 'fill="#07080a" stroke="none"'}/>`,
    F = 0.13;
  let bars = '',
    mil = '',
    tree = '';
  for (const [y, w] of [
    [6, 3.4],
    [10, 2.6],
    [15, 1.9],
    [21, 1.3],
  ])
    bars += `M${-w} ${y}H${w}`;
  for (let i = 1; i <= 10; i++) {
    const a = i * 3.2,
      l = i % 5 ? 0.55 : 1.1;
    mil += `M${a} ${-l}V${l}M${-a} ${-l}V${l}M${-l} ${a}H${l}` + (i < 9 ? `M${-l} ${-a}H${l}` : '');
    if (i > 1 && i < 9 && i % 2 === 0) for (let k = 1; k <= i / 2 + 1; k++) tree += dot(k * 3.2, a, 0.2) + dot(-k * 3.2, a, 0.2);
  }
  return `<svg viewBox="-43 -43 86 86">
    <g class="r1">${p('M-2.6 3.1L0 0L2.6 3.1', 0.62, 'lit')}${p('M0 3.2V24' + bars, F * 1.4)}${p('M-41 0H-15M15 0H41', 0.34)}</g>
    <g class="r2">${p('M-41 0H-13M13 0H41M0 41V13', 0.9)}${p('M-13 0H-1M13 0H1M0 13V1M0 -1V-9', F * 1.3)}${p('M-1 4H1M-.8 7H.8M-.6 10H.6M4 -.7V.7M8 -.7V.7M-4 -.7V.7M-8 -.7V.7', F * 1.3)}${dot(0, 0, 0.42, 'lit f')}</g>
    <g class="r3">${p('M-41 0H-34M34 0H41M0 41V34M0 -41V-30', 0.9)}${p('M-34 0H-.8M34 0H.8M0 34V.8M0 -30V-.8', F)}${p(mil, F)}${tree}${p('M-5 0H-.8M5 0H.8M0 5V.8M0 -5V-.8', F * 1.3, 'lit')}${dot(0, 0, 0.3, 'lit f')}</g></svg>`;
}
const ey = { x: 0, y: 0, vx: 0, vy: 0, yaw: 0, pitch: 0 }; // where his eye is behind the scope
const tone = x => (x > 0.82 ? '' : x > 0.55 ? 'a' : x > 0.28 ? 'b' : 'c');
const on = (e, x) => {
  if (e._o !== x) {
    e._o = x;
    e.classList.toggle('on', x);
  }
};
export const hud3 = {
  update(dt) {
    if (!root && !build()) return;
    const P = G.player,
      live = P.alive && P.view === 'player' && !G.replay?.active && (G.match.phase === 'action' || G.match.phase === 'prep'),
      sc = live ? G.cam3.scope : 0;
    arc.update(dt, live);
    // ---- scope
    on(E.scope, sc > 0.02);
    if (sc > 0.02) {
      const o = clamp((sc - 0.35) / 0.5, 0, 1).toFixed(2);
      if (E.scope._a !== o) E.scope.style.opacity = E.scope._a = o;
      const n = G.gun.stats?.nv ? 'nv' : '';
      if (E.scope.dataset.k !== n) E.scope.dataset.k = n;
      const q = G.gun.stats?.sight,
        kind = q === 'prism' || q === 'mil' ? q : 'scope';
      if (E.scope.dataset.r !== kind) E.scope.dataset.r = kind;
      // his eye trails the gun when he swings it and is thrown off the middle by a shot, so the shadow comes in from one side
      const t = Math.max(dt, 1 / 240),
        wy = clamp(Math.atan2(Math.sin(P.viewYaw - ey.yaw), Math.cos(P.viewYaw - ey.yaw)) / t, -4, 4),
        wp = clamp((P.viewPitch - ey.pitch) / t, -4, 4),
        z = Math.sqrt(G.gun.zoom || 3);
      const tx = clamp(wy * 1.5 * z, -5, 5) + (P.swayX || 0) * 900 + (1 - sc) * 9,
        ty = clamp(wp * 1.1 * z, -6, 6) + (P.swayY || 0) * 900 + (1 - sc) * 6;
      for (let m = Math.ceil(t / 0.012), d = t / m; m--; ) {
        ey.vx += ((tx - ey.x) * 190 - ey.vx * 21) * d;
        ey.vy += ((ty - ey.y) * 190 - ey.vy * 21) * d;
        ey.x += ey.vx * d;
        ey.y += ey.vy * d;
      }
      E.eye.style.transform = `translate(${ey.x.toFixed(2)}vmin,${ey.y.toFixed(2)}vmin)`;
    }
    ey.yaw = P.viewYaw;
    ey.pitch = P.viewPitch;
    // ---- the muzzle meets something the dot does not
    const b = live && aim.blocked && !P.sprint && sc < 0.3;
    on(E.block, b);
    root.classList.toggle('blk', b);
    if (b) {
      v.copy(aim.block).project(G.camera);
      if (v.z < 1)
        E.block.style.transform = `translate(${(((v.x + 1) / 2) * root.clientWidth).toFixed(1)}px,${(((1 - v.y) / 2) * root.clientHeight).toFixed(1)}px)`;
    }
    // ---- where he is hurt
    if ((figT -= dt) < 0) {
      figT = 0.2;
      const w = P.op?.human?.body?.vitals;
      let k = '';
      if (w && live) {
        const q = { head: w.head, torso: w.torso, armL: w.arm.L, armR: w.arm.R, legL: w.leg.L, legR: w.leg.R };
        for (const n in q) k += tone(q[n]) + '|';
        if (k !== figK) {
          let any = false;
          for (const n in q) {
            const c = tone(q[n]);
            E.p[n].setAttribute('class', n + ' ' + c);
            any ||= !!c;
          }
          on(E.fig, any);
        }
      } else on(E.fig, false);
      figK = k;
    }
  },
};
