// Prep-phase whiteboard and squad orders. G.plan.open is true while the board is up; op.orders holds what a teammate was drawn to do.
import * as THREE from 'three';
import { G, standing } from '../core/ctx.js';
import { el, buzz } from '../ui/settings.js';
import { icon } from '../ui/icons.js';
import { nav } from '../ops/nav.js';
import { replan, plan as teamPlan } from '../ops/ai.js';
import { board } from './board.js';
import { compile, goal, run, release, sync, waiting, DOING } from './orders.js';
// marker on the board, and a brighter twin for tags over the dark game view
export const MARKERS = [
  { ink: '#1b62c4', lit: '#6fb2ff' },
  { ink: '#15803f', lit: '#6fe08f' },
  { ink: '#8432bd', lit: '#cf9bff' },
  { ink: '#c4215f', lit: '#ff8fb6' },
];
const YOU = { ink: '#4a4d54', lit: '#ffe08a' };
let btn = null,
  cnt = null,
  who = null,
  shown = false,
  last = '';
const mates = () => G.ops.list.filter(o => o.team === G.match.side && !o.isPlayer);
// the other side had the whole prep to work in. If the board was closed early, finish their jobs now instead of making the player wait.
function settle() {
  const P = teamPlan('defend'),
    T = G.match.time,
    L = G.ops.list.filter(o => o.team === 'defend' && o.brain && standing(o)),
    clock = new Map(L.map(o => [o, T]));
  if (T < 1 || !L.length) return;
  for (let guard = 0; guard < 60; guard++) {
    let o = null;
    for (const [q, t] of clock) if (t > 0 && (!o || t > clock.get(o))) o = q;
    if (!o) break;
    G.match.time = clock.get(o);
    const B = o.brain,
      t = B.task && !B.task.done ? B.task : B.claim(P);
    if (!t) {
      clock.set(o, 0);
      continue;
    }
    clock.set(o, clock.get(o) - (Math.hypot(t.pos.x - o.pos.x, t.pos.z - o.pos.z) + Math.abs(t.pos.y - o.pos.y) * 3) / 4.5 - t.dur - 0.5);
    t.done = true;
    t.by = null;
    B.task = null;
    if (clock.get(o) < 0) continue;
    o.pos.copy(t.pos);
    if (t.kind === 'reinforce') {
      if (G.match.aiReinforce(o, t.p.id)) nav.setReinforced(t.p.id);
    } else {
      G.world.barricade(t.o.id, o.pos);
      nav.touchOpening(t.o);
      if (o.gear?.wire > 0 && !t.o.outside && Math.random() < 0.7)
        G.gadgets.aiUse(o, 'wire', { point: t.pos.clone(), normal: new THREE.Vector3(0, 1, 0) });
    }
  }
  const S = G.match.site.rooms;
  for (const o of L) {
    const B = o.brain,
      p = nav.random(S[(Math.random() * S.length) | 0], 10);
    if (p) o.pos.copy(p);
    B.stop();
    B.goal = B.task = null;
    o.job = null;
    B.rethink = 0;
    B.lastP.copy(o.pos);
    o.vel.set(0, 0, 0);
    o.rig.place(o.pos, o.yaw);
    o.animPos.copy(o.pos);
  }
}
function veil(on) {
  // nothing behind a full-screen board needs drawing
  if (G.scene) G.scene.visible = !on;
  if (G.vmScene) G.vmScene.visible = !on;
  G.player.control = !on;
  if (on && document.pointerLockElement) document.exitPointerLock();
}
export const plan = {
  open: false,
  skip: false,
  mark: null,
  goal,
  run,
  waiting,
  release,
  colorOf: o => o?.orders?.color?.lit || (o ? MARKERS[mates().indexOf(o)]?.lit : null) || null,
  statusOf: o => (o?.orders && !o.orders.done ? DOING[o.orders.st] || '' : ''),
  keepsMine: o => !!o.orders && !o.orders.done && o.orders.nodes.some(n => n.stop?.k === 'mine'),
  show() {
    if (this.open) return;
    this.open = true;
    this.mark = null;
    G.ops.frozen = G.match.side === 'defend';
    veil(true);
    board.show({
      side: G.match.side,
      site: G.match.site,
      mates: mates(),
      you: G.player.op,
      markers: MARKERS,
      youInk: YOU,
      done: p => this.finish(p),
    });
    G.emit('plan', { open: true });
  },
  hide() {
    if (!this.open) return;
    this.open = false;
    G.ops.frozen = false;
    veil(false);
    board.hide();
    G.emit('plan', { open: false });
    if (!G.menu?.blocking) G.input.requestLock?.();
  },
  // plans: [{op, raw, stops}] straight from the board. Also the way for scripts to start a round: G.plan.finish([])
  finish(plans = []) {
    const M2 = G.match,
      side = M2.side;
    let any = false;
    for (const p of plans) {
      if (p.op.isPlayer) {
        const r = p.raw.length && compile(p.op, p, YOU);
        if (r) this.mark = r.nodes[r.nodes.length - 1].clone();
        continue;
      }
      const od = compile(p.op, p, p.color);
      if (!od) continue;
      p.op.orders = od;
      any = true;
    }
    if (side === 'attack') settle();
    this.hide();
    if (any) replan(side);
    if (side === 'attack') M2.beginAction();
    else this.fortify();
  },
  fortify() {
    G.hud.banner?.('Fortify', 'Reinforce walls, board up doors', 'info', 'Round ' + G.match.round);
  },
  call() {
    sync.t = G.time;
    buzz(18);
    G.audio.play?.('radio');
    G.emit('squadGo', {});
  },
  update() {
    if (this.open) return board.update();
    const W = G.match.phase === 'action' || G.match.phase === 'prep' ? waiting() : [],
      on = W.length > 0 && standing(G.player.op) && !G.replay?.active && !G.menu?.blocking;
    if (on !== shown) {
      shown = on;
      btn.classList.toggle('on', on);
    }
    if (on) {
      const k = W.map(o => o.id).join();
      if (k !== last) {
        last = k;
        cnt.textContent = W.length;
        who.innerHTML = '';
        for (const o of W) el('i', '', who).style.background = o.orders.color.lit;
      }
    }
    const m = this.mark,
      p = G.player.pos;
    if (m && Math.hypot(m.x - p.x, m.z - p.z) < 1.4 && Math.abs(m.y - p.y) < 1) this.mark = null;
  },
  reset() {
    this.hide();
    this.mark = null;
  },
  board,
};
export function init() {
  G.plan = plan;
  plan.skip = /[?&#]noplan/.test(location.href);
  const href = new URL('./plan.css', import.meta.url).href;
  document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href }));
  const root = document.getElementById('ui');
  board.build(root);
  btn = el('button', 'sqgo', root);
  btn.append(icon('play', 18, '#15130f', { mono: true }));
  el('b', '', btn, 'Go');
  cnt = el('em', '', btn);
  who = el('span', '', btn);
  btn.addEventListener('pointerdown', e => {
    e.preventDefault();
    e.stopPropagation();
    plan.call();
  });
  addEventListener('keydown', e => {
    if (e.code === 'KeyN' && shown && !e.repeat) plan.call();
  });
  document.addEventListener('pointerlockchange', () => {
    if (plan.open && document.pointerLockElement) document.exitPointerLock();
  });
  // a kill cam or replay freezes the round, so the button goes at once instead of on the next update
  const hide = () => {
    shown = false;
    last = '';
    btn.classList.remove('on');
  };
  for (const n of ['opKilled', 'opDowned']) G.on(n, e => e.op?.isPlayer && hide());
  G.on('phase', e => {
    hide();
    if (e.phase === 'prep') {
      if (plan.skip) {
        if (e.side === 'defend') plan.fortify();
      } else plan.show();
    } else if (plan.open) plan.hide();
  });
}
