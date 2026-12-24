// The whiteboard at the start of a round. G.plan.open is true while it is up; what was drawn goes to src/squad/queue.js as steps.
import { G } from '../core/ctx.js';
import { settings } from '../ui/settings.js';
import { board } from './board.js';
import { compile } from './acts.js';
// marker on the board, and the brighter twin the squad has in the round
export const MARKERS = [
  { ink: '#1b62c4', lit: '#6fb2ff' },
  { ink: '#15803f', lit: '#6fe08f' },
  { ink: '#8432bd', lit: '#cf9bff' },
  { ink: '#c4215f', lit: '#ff8fb6' },
];
const LOOK = 12; // seconds an attacker has left at least when the board comes down
const YOU = { ink: '#4a4d54', lit: '#ffe08a' };
const mates = () => G.squad.mates();
function veil(on) {
  // nothing behind a full-screen board needs drawing
  if (G.scene) G.scene.visible = !on;
  if (G.vmScene) G.vmScene.visible = !on;
  G.player.control = !on;
  if (on && document.pointerLockElement) document.exitPointerLock();
}
export const plan = {
  open: false,
  skip: false, // tests start without the board: ?noplan, or ?nostart unless ?plan is there too
  mark: null, // the player's own route: where it ends
  get wanted() {
    return !this.skip && settings.whiteboard !== false;
  },
  show() {
    if (this.open) return;
    this.open = true;
    this.mark = null;
    // the defenders' clock and everybody in the house wait for the player; attackers plan while the other side works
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
    G.brief?.stop();
    G.brief?.closeLoadout?.();
    G.emit('plan', { open: false });
    if (!G.menu?.blocking) G.input.requestLock?.();
  },
  // plans: [{op, raw, stops}] straight from the board. finish([]): no plan, everyone follows or takes a post
  finish(plans = []) {
    const M = G.match,
      todo = [];
    for (const p of plans) {
      const r = p.raw.length && compile(p.op, p);
      if (!r) continue;
      if (p.op.isPlayer) this.mark = r.nodes[r.nodes.length - 1].clone();
      else if (r.steps.length) todo.push([p.op, r.steps]);
    }
    this.hide();
    for (const [op, s] of todo) G.squad.plan(op, s);
    if (M.side === 'attack') M.time = Math.max(M.time, LOOK); // however long he drew: time for a look through the tablet
    else G.hud.banner?.('Fortify', todo.length ? 'Your squad works by the plan' : 'Set traps, board up doorways', 'info', 'Round ' + M.round);
  },
  update() {
    if (this.open) return board.update();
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
  const q = location.href;
  plan.skip = /[?&#]noplan\b/.test(q) || (/[?&#]nostart\b/.test(q) && !/[?&#]plan\b/.test(q));
  document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: new URL('./plan.css', import.meta.url).href }));
  const ui = document.getElementById('ui');
  board.build(ui);
  document.addEventListener('pointerlockchange', () => {
    if (plan.open && document.pointerLockElement) document.exitPointerLock();
  });
  G.on('phase', e => {
    if (e.phase === 'prep') {
      plan.mark = null;
      if (plan.wanted && G.player.op) plan.show();
    } else plan.hide();
    if (e.phase === 'menu') plan.mark = null;
  });
}
