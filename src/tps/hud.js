// What third person needs on the screen: a dot that says where the bullets go, a cross where the muzzle is stopped, the picture through a scope, and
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
  E.scope = el('t3scope', H, '<i></i><i></i><u></u>');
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
      live = P.alive && P.view === 'player' && !G.replay?.active && !G.plan?.open && (G.match.phase === 'action' || G.match.phase === 'prep'),
      sc = live ? G.cam3.scope : 0;
    arc.update(dt, live);
    // ---- scope
    on(E.scope, sc > 0.02);
    if (sc > 0.02) {
      const o = clamp((sc - 0.35) / 0.5, 0, 1).toFixed(2);
      if (E.scope._a !== o) E.scope.style.opacity = E.scope._a = o;
      const n = G.gun.stats?.nv ? 'nv' : '';
      if (E.scope.dataset.k !== n) E.scope.dataset.k = n;
    }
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
