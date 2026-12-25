// What the soldiers are thinking, for tuning: over every head what he is doing, how long he is bound to it and the three things he weighed up, and on the
// left what each side has called out and still believes. F3 or Settings, "Show what bots think". It shows men through walls: not for playing.
import * as THREE from 'three';
import { G, standing, clamp } from '../core/ctx.js';
import { settings, setSetting } from './settings.js';
import { contactsOf } from '../ops/ai.js';
import { placeName, radius } from '../ops/know.js';
import { outside, peeks } from '../ops/habits.js';
const v = new THREE.Vector3(),
  tags = new Map(),
  said = [];
let root = null,
  side = null,
  t = 0;
const CSS = `.brains{position:absolute;inset:0;pointer-events:none;z-index:40;font:600 10px/1.25 ui-monospace,Menlo,Consolas,monospace;color:#f2ead9;overflow:hidden}
.brains .thk{position:absolute;left:0;top:0;width:11.5rem;margin:-4.6rem 0 0 -5.75rem;padding:.25rem .4rem;background:rgba(12,14,18,.72);border-left:3px solid #6fb7ff;will-change:transform}
.brains .thk.d{border-color:#ff7a5c}.brains .thk b{color:#fff;font-size:11px}.brains .thk i{font-style:normal;opacity:.62}
.brains .hb{height:3px;margin:2px 0;background:rgba(255,255,255,.14)}.brains .hb u{display:block;height:100%;background:#ffd257}
.brains .blf{position:absolute;left:.5rem;top:4.2rem;width:15rem;max-height:72%;overflow:hidden;padding:.35rem .45rem;font-size:9px;background:rgba(12,14,18,.72);white-space:pre-wrap}
.brains .blf h6{margin:.3rem 0 .1rem;font:inherit;color:#ffd257}`;
const esc = s => String(s).replace(/[<&]/g, c => (c === '<' ? '&lt;' : '&amp;'));
function build() {
  root = document.createElement('div');
  root.className = 'brains';
  const st = document.createElement('style');
  st.textContent = CSS;
  side = document.createElement('div');
  side.className = 'blf';
  root.append(st, side);
  document.body.append(root);
}
G.on('bark', e => {
  if (!settings.brains || !e.op) return;
  said.push({ t: G.time, team: e.op.team, name: e.op.name || e.op.id, text: e.text || e.kind });
  if (said.length > 9) said.shift();
});
addEventListener('keydown', e => {
  if (e.code !== 'F3') return;
  e.preventDefault();
  setSetting('brains', !settings.brains);
});
const why = B => (B.kept ? `<i>stays, would rather ${esc(B.kept)}</i>` : B.broke && G.time - B.broke.t < 2 ? `<i>dropped it: ${esc(B.broke.why)}</i>` : '');
function text(o, B) {
  const g = B.goal || {},
    left = Math.max(0, (B.holdT || 0) - G.time),
    all = Math.max(0.1, (B.holdT || 0) - (g.t || 0)),
    st = [B.target && 'sees him', B.glare > 0.3 && 'dazzled', o.stunT > 0 && 'blind', B.supp > 0.6 && 'pinned', B.reloadT > 0 && 'reloading', B.hole && 'making a hole', G.time < (B.winT || 0) && 'ducks under window', (B.flashAt || 0) > G.time && 'looks away', B.calm && 'suspects nothing']
      .filter(Boolean)
      .join(', ');
  return `<b>${esc(g.k || '-')}</b> ${left > 0 ? left.toFixed(1) + 's' : ''}<div class="hb"><u style="width:${clamp((left / all) * 100, 0, 100).toFixed(0)}%"></u></div>${(B.top || []).map(q => `${esc(q.k)} ${q.u.toFixed(2)}`).join('  ')}<br>${st ? esc(st) : ''} ${why(B)}`;
}
function board(team) {
  const L = [...contactsOf(team).values()].filter(k => standing(k.op) && G.time - k.t < 20).sort((x, y) => y.t - x.t);
  return (
    `<h6>${team === 'attack' ? 'Attackers' : 'Defenders'} believe</h6>` +
    (L.length ? L.slice(0, 5).map(k => `${esc(placeName(k.pos))}, ${(G.time - k.t).toFixed(0)}s ago, within ${radius(k).toFixed(0)} m, ${Math.round(100 * (k.conf || 0) * Math.exp(-(G.time - k.t) / 9))}%${k.snd ? ', only heard' : ''}`).join('\n') : '<i>nothing</i>')
  );
}
export const brains = {
  update(dt) {
    const on = settings.brains && G.match.phase !== 'menu' && !G.replay?.active;
    if (!on) {
      if (root) root.style.display = 'none';
      return;
    }
    if (!root) build();
    root.style.display = '';
    const fresh = (t -= dt) < 0;
    if (fresh) t = 0.2;
    const W = innerWidth,
      H = innerHeight;
    for (const [o, e] of tags)
      if (!G.ops.list.includes(o) || !standing(o)) {
        e.remove();
        tags.delete(o);
      }
    for (const o of G.ops.list) {
      const B = o.brain;
      if (!standing(o) || !B?.mem) continue;
      let e = tags.get(o);
      if (!e) {
        e = document.createElement('div');
        e.className = 'thk' + (o.team === 'defend' ? ' d' : '');
        root.append(e);
        tags.set(o, e);
      }
      v.copy(o.eye).project(G.camera);
      const seen = v.z < 1 && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.3;
      e.style.display = seen ? '' : 'none';
      if (!seen) continue;
      e.style.transform = `translate(${(((v.x + 1) / 2) * W).toFixed(0)}px,${(((1 - v.y) / 2) * H).toFixed(0)}px)`;
      if (fresh || !e.innerHTML) e.innerHTML = text(o, B);
    }
    if (fresh)
      side.innerHTML =
        board('attack') +
        board('defend') +
        `<h6>Said</h6>${said.slice(-7).map(s => `${s.team === 'attack' ? 'A' : 'D'} ${esc(s.name)}: ${esc(s.text)}`).join('\n')}` +
        `<h6>House</h6>${outside() ? 'somebody may be outside, windows cost' : 'nobody outside that they know of'}\n${peeks.size} holes in boards`;
  },
};
