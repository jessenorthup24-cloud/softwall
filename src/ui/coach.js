import { G } from '../core/ctx.js';
import { el, settings, setSetting, store } from './settings.js';
import { icon, setIcon } from './icons.js';
import { input, keyHint } from './input.js';
// First-match prompts. One line at a time, each clears when the player has done it. Skippable, never shown again once finished.
const T = () => input.touch,
  A = () => (settings.layoutPreset === 'left' ? 'Right' : 'Left'),
  B = () => (settings.layoutPreset === 'left' ? 'left' : 'right'),
  C = () => input.device === 'pad',
  k = n => keyHint(n) || '';
// the orders wheel and the Go: input.js names the keys
export const ordersKey = () => keyHint('orders') || keyHint('wheel') || 'V',
  goKey = () => keyHint('go') || 'N';
const mates = () => G.wheel && G.squad?.mates?.().some(o => o.alive);
let root,
  card,
  cur = null,
  t = 0,
  moved = 0,
  looked = 0,
  yaw0 = 0,
  hold = 0,
  given = {}; // orders given since the tips started
const got = new Set(store.get('coach', []));
const job = () => (live() && G.rescue?.on && G.match.phase === 'action' ? G.rescue : null);
const STEPS = [
  {
    id: 'h_clear',
    ic: 'target',
    when: () => live() && G.hunt?.on && G.match.phase === 'action' && G.hunt.stage === 'clear',
    text: () => 'They are in every part of the building, and each room only hears what happens next door. Go slowly, one door at a time.',
    done: () => t > 9,
  },
  {
    id: 'h_hold',
    ic: 'defuse',
    when: () => live() && G.hunt?.on && G.hunt.stage === 'hold',
    text: () => 'One of them always goes for the defuser. Stay close enough to see it.',
    done: () => t > 8,
  },
  {
    id: 'r_goods',
    ic: 'evidence',
    when: () => live() && G.raid?.on && G.match.phase === 'action',
    text: () => `Two jobs, in any order: everybody down, and all the drugs secured. Stand next to a stash and hold ${T() ? 'the orange button' : k('action')}.`,
    done: () => t > 10,
  },
  {
    id: 'z_quiet',
    ic: 'stand',
    when: () => job()?.quiet,
    text: () => (T() ? 'Crouch and they will not hear you. Your team fires when you do.' : `Crouch with ${k('crouch')} and they will not hear you. Your team fires when you do.`),
    done: () => t > 9 || !job()?.quiet,
  },
  {
    id: 'z_out',
    ic: 'follow',
    when: () => job()?.stage === 'out',
    text: () => (T() ? 'The hostage follows you. Look at them and hold the orange button to make them wait.' : `The hostage follows you. Look at them and hold ${k('action')} to make them wait.`),
    done: () => t > 10 || G.rescue?.host?.brain?.wait,
  },
  {
    id: 'tablet',
    ic: 'tablet',
    when: () => !!G.tablet?.up,
    text: () => `Red smudges are people inside, roughly. ${T() ? 'Drag to look around.' : 'Look around with it.'} ${T() ? 'The tablet button' : k('drone')} puts it away.`,
    done: () => t > 9 || (G.tablet?.left != null && !G.tablet.up),
  },
  {
    id: 'drone',
    ic: 'drone',
    when: () => G.player.view === 'drone',
    text: () =>
      T() ? `${A()} thumb drives, ${B()} thumb looks. You stand still while you drive it.` : C() ? 'Left stick drives, right stick looks. You stand still while you drive it.' : 'WASD drives, the mouse looks. You stand still while you drive it.',
    done: () => moved > 5,
  },
  {
    id: 'ping',
    ic: 'pin',
    when: () => G.player.view === 'drone' && got.has('drone'),
    text: () => (T() ? 'Defenders you look at stay marked. Tap to ping a spot.' : `Defenders you look at stay marked. ${k('ping')} pings a spot.`),
    done: () => t > 7,
  },
  {
    id: 'fort',
    ic: 'reinforce',
    when: () => live() && G.match.side === 'defend' && G.match.phase === 'prep',
    text: () => (T() ? 'Face a wall or doorway and hold the orange button.' : `Face a wall or doorway and hold ${k('action')}.`),
    done: () => G.prompt?.progress > 0.5,
  },
  {
    id: 'move',
    ic: 'move',
    when: () => live() && !G.player.safe,
    text: () => (T() ? `${A()} thumb moves. Push past the ring to sprint.` : C() ? `Left stick moves. Press it in (${k('sprint')}) to sprint.` : 'WASD moves, Shift sprints.'),
    done: () => moved > 4,
  },
  {
    id: 'look',
    ic: 'ads',
    when: () => live() && !G.player.safe && got.has('move'),
    text: () => (T() ? `Drag the ${B()} side to look. Hold the bullet button to aim, then fire.` : C() ? `Right stick looks. ${k('ads')} aims, ${k('fire')} fires.` : 'Right mouse aims, left mouse fires.'),
    done: () => looked > 2.5 && t > 1.5,
  },
  {
    id: 'lean',
    ic: 'leanl',
    when: () => live() && !G.player.safe && got.has('look'),
    text: () => (T() ? `The two buttons over the stick lean left and right. Look round a corner with them.` : `${k('lean')} leans left and right. Look round a corner with it.`),
    done: () => t > 9 || Math.abs(G.player.lean) > 0.5,
  },
  {
    id: 'keys',
    ic: 'pin',
    when: () => live() && !T() && input.device === 'mouse' && settings.keyHints !== 'off' && got.has('lean'),
    text: () => `Hold ${k('keys')} any time to see every key.`,
    done: () => t > 7 || G.keys?.open,
  },
  {
    id: 'orders',
    ic: 'hand',
    when: () => live() && !G.player.safe && got.has('move') && mates(),
    text: () => {
      const p = 'Your squad follows you.';
      return T() ? `${p} Open Orders to tell them something else.` : `${p} Hold ${ordersKey()} to give an order.`;
    },
    done: () => given.any || G.wheel?.open,
  },
  {
    id: 'stack',
    ic: 'helmet',
    when: () => live() && G.match.phase === 'action' && got.has('orders') && mates(),
    text: () => (T() ? 'Look at a door, open Orders, pick Stack up.' : `Look at a door, hold ${ordersKey()}, pick Stack up.`),
    done: () => given.stack,
  },
  {
    id: 'go',
    ic: 'chev',
    when: () => live() && G.squad?.waiting?.().length > 0,
    text: () => (T() ? 'Your squad is set and waiting. Tap Go when you are ready.' : `Your squad is set and waiting. Press ${goKey()} when you are ready.`),
    done: () => !G.squad.waiting().length,
  },
  {
    id: 'breach',
    ic: 'breach',
    when: () => live() && !G.job && G.match.side === 'attack' && G.match.phase === 'action' && G.gadgets.slots?.some(s => s.id === 'breach' || s.id === 'hard'),
    text: () =>
      T()
        ? 'Tap the gadget to stick a charge on a wall, step back, tap again.'
        : `${k('gadget')} sticks a charge on a wall. Step back, press it again.`,
    done: () => (G.match.stats?.breaches || 0) > 0,
  },
  {
    id: 'plant',
    ic: 'bomb',
    when: () => live() && G.match.side === 'attack' && G.match.phase === 'action' && G.prompt?.kind === 'plant',
    text: () => 'This is the spot. Hold to plant, then guard it.',
    done: () => G.match.plant?.state === 'planted',
  },
];
const live = () => G.player.alive && !G.player.downed && G.player.view !== 'drone';
export const coach = {
  build(H) {
    G.on('squadOrder', e => {
      if (e?.ok !== false) given.any = given[e.id] = true;
    });
    root = el('div', 'coach', H);
    card = { i: root.appendChild(icon('move', 22)), t: el('span', '', root), s: el('button', '', root, 'Skip tips') };
    card.s.addEventListener('pointerdown', e => {
      e.preventDefault();
      setSetting('coach', false);
      this.clear();
    });
  },
  onPhase(e) {
    this.clear();
    if (e.phase === 'action') hold = 3.4; // the start banner has that spot first
    if (e.phase === 'menu' && got.size >= STEPS.length) setSetting('coach', false);
  },
  clear() {
    cur = null;
    root.classList.remove('on');
  },
  done() {},
  reset() {
    got.clear();
    store.set('coach', []);
    setSetting('coach', true);
  },
  update(dt) {
    if (!settings.coach || G.match.phase === 'end' || G.sandbox?.on) {
      if (cur) this.clear();
      return;
    }
    hold -= dt;
    if (hold > 0) return;
    if (cur && !cur.when()) this.clear();
    if (!cur) {
      cur = STEPS.find(s => !got.has(s.id) && s.when());
      if (!cur) return;
      t = moved = looked = 0;
      yaw0 = G.player.yaw;
      card.t.textContent = cur.text();
      setIcon(card.i, cur.ic);
      root.classList.add('on');
      return;
    }
    t += dt;
    moved += Math.hypot(input.move.x, input.move.y) * dt * 3;
    const y = G.player.yaw;
    looked += Math.abs(Math.atan2(Math.sin(y - yaw0), Math.cos(y - yaw0)));
    yaw0 = y;
    if ((t > 1.2 && cur.done()) || t > 22) {
      got.add(cur.id);
      store.set('coach', [...got]);
      this.clear();
      hold = 1.2;
    }
  },
};
