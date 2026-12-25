// What the spawn gun can make. An item is {id, name, tab, ...} and one of: parts (a thing), who (a person), spec (a gun), tool (what the gun does instead).
import * as THREE from 'three';
import { G } from '../core/ctx.js';
import { Build, D as DESIGNS } from '../house/props.js';
import { swatchUV } from '../house/layers.js';
import { MODELS } from '../game/boxkit.js';
import { fit } from './things.js';
import * as bang from './bang.js';
export const TABS = [
  ['people', 'People', 'helmet'],
  ['guns', 'Guns', 'rifle'],
  ['boom', 'Explosives', 'frag'],
  ['things', 'Things', 'boards'],
  ['toys', 'Toys', 'dice'],
  ['tools', 'Tools', 'hammer'],
  ['world', 'World', 'gear'],
];
export const items = [];
export const byId = new Map();
const put = o => (items.push(o), byId.set(o.id, o), o);
const E = new THREE.Euler(),
  m4 = new THREE.Matrix4();
/** half of what a part takes up along x, y and z */
function half(p) {
  if (!p.rot) return p.s.map(v => v / 2);
  const e = m4.makeRotationFromEuler(E.set(p.rot[0], p.rot[1], p.rot[2], 'XYZ')).elements;
  return [0, 1, 2].map(r => (Math.abs(e[r]) * p.s[0] + Math.abs(e[4 + r]) * p.s[1] + Math.abs(e[8 + r]) * p.s[2]) / 2);
}
export const box3 = parts => {
  const lo = new THREE.Vector3(1e9, 1e9, 1e9),
    hi = new THREE.Vector3(-1e9, -1e9, -1e9);
  for (const p of parts) {
    const h = half(p);
    for (let i = 0; i < 3; i++) {
      lo.setComponent(i, Math.min(lo.getComponent(i), p.p[i] - h[i]));
      hi.setComponent(i, Math.max(hi.getComponent(i), p.p[i] + h[i]));
    }
  }
  return { lo, hi };
};
/** its own middle over the origin, its foot on the floor */
function centre(parts) {
  const { lo, hi } = box3(parts);
  return parts.map(p => ({ ...p, p: [p.p[0] - (lo.x + hi.x) / 2, p.p[1] - lo.y, p.p[2] - (lo.z + hi.z) / 2] }));
}
/** a fresh list of parts, made for the map that is loaded */
export function partsOf(it) {
  const B = new Build(it.id);
  if (it.draw) it.draw(B);
  else DESIGNS[it.design]?.(B, ...(it.args || []));
  return fit(it.raw ? B.parts : centre(B.parts));
}
const ball = (d, c, o = {}) => B => {
  B.b(0, 0, 0, d, d, d, 'swatch', { sf: 'plastic', hp: 1e9 });
  const q = B.parts[0];
  Object.assign(q, { ball: true, tex: 'swatch', uv: swatchUV(c), surface: o.sf || 'plastic' });
  if (o.tone) q.tone = swatchUV(o.tone).rect;
  if (o.em) q.emissive = o.em;
};
const thing = (id, name, design, args, o) => put({ id, name, tab: 'things', design, args, ...o });
const toy = (id, name, draw, o) => put({ id, name, tab: 'toys', draw, ...o });
const SWC = { sf: 'metal' };
export async function fill() {
  if (items.length) return;
  await import('../maps/works/designs.js').catch(e => console.error('[sandbox] designs', e));
  // ───────── people
  for (const o of [
    ['enemy', 'Enemy', 'Shoots at you', { team: 'defend' }],
    ['elite', 'Elite enemy', 'Fast and accurate', { team: 'defend', skill: 'elite' }],
    ['heavy', 'Heavy', 'Machine gun, takes a lot', { team: 'defend', family: 'lmg', hp: 320 }],
    ['sniper', 'Sniper', 'One round at a time', { team: 'defend', family: 'sniper', skill: 'elite' }],
    ['shot', 'Shotgunner', 'Bad news up close', { team: 'defend', family: 'pump' }],
    ['mate', 'Squadmate', 'Fights with you, takes orders', { team: 'attack' }],
    ['civ', 'Bystander', 'Has nothing to do with this', { team: 'attack', civ: true }],
    ['dummy', 'Target dummy', 'Stands there. That is all', { team: 'defend', still: true }],
  ])
    put({ id: 'p_' + o[0], name: o[1], about: o[2], tab: 'people', who: o[3], ic: { heavy: 'armor', sniper: 'sniper', shot: 'shotgun', mate: 'follow', civ: 'op', dummy: 'target', elite: 'skull' }[o[0]] || 'helmet' });
  // ───────── guns
  const F = G.arsenal.families || {};
  for (const f in F) for (const p of F[f].presets) put({ id: 'g_' + f + '_' + p.id, name: p.name, about: F[f].name || f, tab: 'guns', spec: p.spec, icon: p.icon });
  // ───────── explosives
  const nade = (id, name, about, kind) => put({ id: 'b_' + id, name, about, tab: 'boom', ...bang.grenade(kind) });
  nade('frag', 'Frag grenade', 'Throw it, shoot it, stack it', 'frag');
  nade('impact', 'Impact grenade', 'Goes off when it lands', 'impact');
  nade('flash', 'Flashbang', '', 'flash');
  nade('smoke', 'Smoke grenade', '', 'smoke');
  put({ id: 'b_c4', name: 'C4', about: 'Sticks. Detonate it from the World tab, or shoot it', tab: 'boom', stick: 'c4', mesh: () => MODELS.c4() });
  put({ id: 'b_mine', name: 'Trip mine', about: 'A laser that nobody should cross', tab: 'boom', stick: 'mine', mesh: () => MODELS.mine() });
  put({
    id: 'b_drum',
    name: 'Fuel drum',
    about: 'Everybody knows what a red barrel does',
    tab: 'boom',
    draw(B) {
      const d = B.b(0, 0, 0, 0.57, 0.86, 0.57, '#red', { round: 'y', solid: true, ...SWC });
      for (const y of [0, 0.28, 0.56, 0.845]) B.b(0, y, 0, 0.6, 0.026, 0.6, '#crimson', { p: d, round: 'y', solid: false, ...SWC });
      B.b(0.16, 0.87, 0.05, 0.07, 0.02, 0.07, '#black', { p: d, round: 'y', solid: false, ...SWC });
      B.b(0, 0.3, 0, 0.576, 0.24, 0.576, '#gold', { p: d, round: 'y', solid: false, ...SWC });
    },
    mass: 45,
    boom: bang.DRUM,
  });
  put({
    id: 'b_gas',
    name: 'Gas bottle',
    about: 'Shoot it and get out of its way',
    tab: 'boom',
    draw(B) {
      const b = B.b(0, 0, 0, 0.24, 0.95, 0.24, '#silver', { round: 'y', solid: true, ...SWC });
      B.b(0, 0.95, 0, 0.24, 0.13, 0.24, '#orange', { p: b, round: 'y', taper: 0.4, solid: false, ...SWC });
      B.b(0, 0.5, 0, 0.246, 0.16, 0.246, '#orange', { p: b, round: 'y', solid: false, ...SWC });
      B.b(0, 1.08, 0, 0.06, 0.09, 0.06, '#brass', { p: b, round: 'y', solid: false, ...SWC });
    },
    mass: 22,
    boom: bang.GAS,
  });
  put({
    id: 'b_big',
    name: 'The big one',
    about: 'Five seconds. Run',
    tab: 'boom',
    draw(B) {
      const b = B.b(0, 0.12, 0, 0.62, 0.62, 1.5, '#olive', { round: 'z', solid: true, ...SWC });
      B.b(0, 0.12, 0.86, 0.62, 0.62, 0.24, '#gold', { p: b, round: 'z', taper: 0.35, solid: false, ...SWC });
      for (const r of [0, 1]) B.b(0, 0.12 - 0.08, -0.82, r ? 0.9 : 0.03, 0.78, 0.36, '#olive', { p: b, solid: false, ...SWC, ...(r ? { rot: [0, 0, 0] } : {}) });
      B.parts[3].s = [0.9, 0.03, 0.36];
      B.parts[3].p[1] = 0.43;
      for (const z of [-0.4, 0.45]) B.b(0, 0, z, 0.5, 0.14, 0.12, '#umber', { p: b, solid: true, sf: 'wood' });
      B.b(0, 0.735, 0.1, 0.2, 0.03, 0.28, '#black', { p: b, solid: false, sf: 'electronics' });
      B.b(0, 0.765, 0.1, 0.14, 0.01, 0.12, '#red', { p: b, em: 3, solid: false, sf: 'electronics' });
    },
    mass: 180,
    boom: bang.BIG,
    armed: true,
  });
  put({
    id: 'b_hole',
    name: 'Black hole',
    about: 'Pulls everything in, then lets go',
    tab: 'boom',
    draw: ball(0.22, 'ink', { em: 0, sf: 'metal' }),
    mass: 2,
    boom: bang.HOLE,
    armed: true,
  });
  // ───────── furniture
  for (const q of [
    ['crate', 'Wooden crate', 'crate', [0.8]],
    ['boxes', 'Moving boxes', 'boxes'],
    ['barrel', 'Wine barrel', 'barrel'],
    ['pallet', 'Loaded pallet', 'pallet'],
    ['chair', 'Kitchen chair', 'chair'],
    ['office', 'Office chair', 'office'],
    ['armchair', 'Armchair', 'armchair'],
    ['sofa', 'Sofa', 'sofa'],
    ['dining', 'Dining table', 'dining'],
    ['coffee', 'Coffee table', 'coffee'],
    ['book', 'Bookcase', 'bookcase'],
    ['wardrobe', 'Wardrobe', 'wardrobe'],
    ['tv', 'Television', 'tvstand'],
    ['fridge', 'Fridge', 'fridge'],
    ['washer', 'Washing machine', 'washer'],
    ['oven', 'Oven', 'oven'],
    ['toilet', 'Toilet', 'toilet'],
    ['bath', 'Bathtub', 'bath'],
    ['piano', 'Piano', 'piano'],
    ['grandfather', 'Grandfather clock', 'grandfather'],
    ['jukebox', 'Jukebox', 'jukebox'],
    ['arcade', 'Arcade machine', 'arcade'],
    ['pool', 'Pool table', 'pool'],
    ['bin', 'Wheelie bin', 'bin'],
    ['toolchest', 'Tool chest', 'toolchest'],
    ['filing', 'Filing cabinet', 'filing'],
    ['ladder', 'Stepladder', 'ladder'],
    ['bbq', 'Barbecue', 'bbq'],
    ['tyres', 'Stack of tyres', 'tyres'],
    ['bike', 'Bicycle', 'bike'],
    ['canoe', 'Canoe', 'canoe'],
    ['tent', 'Tent', 'tent'],
    ['bear', 'Teddy bear', 'bear'],
    ['telescope', 'Telescope', 'telescope'],
    ['globe', 'Globe', 'globe'],
    ['safe', 'Safe', 'safe', [], { mass: 420 }],
    ['trolley', 'Hand cart', 'trolley'],
    ['forklift', 'Forklift', 'forklift', [], { mass: 850 }],
    ['car', 'Car', 'car', [], { mass: 800 }],
  ])
    if (DESIGNS[q[2]]) thing('t_' + q[0], q[1], q[2], q[3], q[4]);
  // ───────── toys
  toy('bouncy', 'Bouncy ball', ball(0.26, 'pink'), { bounce: 0.9, mass: 0.9, grip: 0.7 });
  toy('beach', 'Beach ball', ball(0.6, 'snow', { tone: 'red' }), { bounce: 0.72, mass: 0.5, grip: 0.6 });
  toy('bowl', 'Bowling ball', ball(0.24, 'navy', { sf: 'concrete' }), { bounce: 0.08, mass: 7, grip: 0.25 });
  toy('wreck', 'Wrecking ball', ball(1.0, 'iron', { sf: 'metal' }), { mass: 420, grip: 0.7 });
  const PIN = B => {
    const b = B.b(0, 0, 0, 0.12, 0.22, 0.12, '#snow', { round: 'y', solid: true, hp: 400 });
    B.b(0, 0.22, 0, 0.12, 0.07, 0.12, '#snow', { p: b, round: 'y', taper: 0.5, solid: true, hp: 400 });
    B.b(0, 0.285, 0, 0.062, 0.03, 0.062, '#red', { p: b, round: 'y', solid: true, hp: 400 });
    B.b(0, 0.31, 0, 0.072, 0.07, 0.072, '#snow', { p: b, round: 'y', taper: 0.75, solid: true, hp: 400 });
  };
  toy('pins', 'Ten pins', PIN, {
    mass: 1.4,
    many() {
      const L = [];
      for (let r = 0; r < 4; r++) for (let i = 0; i <= r; i++) L.push({ x: (i - r / 2) * 0.32, y: 0, z: r * 0.28 });
      return L;
    },
  });
  toy('domino', 'Dominoes', B => B.b(0, 0, 0, 0.4, 0.8, 0.1, '#bone', { solid: true, hp: 260, sf: 'plastic', f: '#snow' }), {
    mass: 5,
    many: () => Array.from({ length: 12 }, (_, i) => ({ x: 0, y: 0, z: i * 0.42 })),
  });
  toy('tower', 'Crate tower', B => B.b(0, 0, 0, 0.5, 0.5, 0.5, 'wood_light', { sd: 'crate', t: 'crate', hp: 70, solid: true }), {
    mass: 9,
    many() {
      const L = [];
      for (let y = 0; y < 5; y++) for (let i = 0; i < 5 - y; i++) L.push({ x: (i - (4 - y) / 2) * 0.53, y: y * 0.502, z: 0 });
      return L;
    },
  });
  toy('die', 'Giant die', B => {
    const b = B.b(0, 0, 0, 0.7, 0.7, 0.7, '#red', { solid: true, hp: 500 });
    const dot = (f, u, v) => {
      const p = [0, 0.35, 0],
        s = [0.12, 0.12, 0.12],
        A = Math.abs(f) - 1,
        U = (A + 1) % 3,
        W = (A + 2) % 3;
      p[A] += Math.sign(f) * 0.35;
      p[U] += u * 0.2;
      p[W] += v * 0.2;
      s[A] = 0.012;
      B.b(p[0], p[1] - s[1] / 2, p[2], ...s, '#snow', { p: b, solid: false, hp: 1e9 });
    };
    const N = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, 1], [-1, 1], [1, -1]], 5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], 6: [[-1, -1], [1, 1], [-1, 1], [1, -1], [-1, 0], [1, 0]] };
    for (const [f, n] of [[1, 3], [-1, 4], [2, 1], [-2, 6], [3, 2], [-3, 5]]) for (const [u, v] of N[n]) dot(f, u, v);
  }, { mass: 14, bounce: 0.25 });
  toy('plank', 'Long plank', B => B.b(0, 0, 0, 0.35, 0.06, 3.0, 'wood_light', { solid: true, hp: 120 }), { mass: 14 });
  toy('ramp', 'Ramp', B => {
    B.b(0, 0.32, 0, 1.5, 0.08, 2.2, 'wood_light', { solid: true, hp: 260, rot: [0.35, 0, 0] });
    for (const x of [-0.65, 0.65]) B.b(x, 0, -0.9, 0.08, 0.66, 0.08, 'wood_dark', { p: 0, solid: true, hp: 120 });
  }, { mass: 60, turn: Math.PI });
  toy('seesaw', 'Seesaw base', B => B.b(0, 0, 0, 1.0, 0.4, 0.4, '#teal', { round: 'x', solid: true, hp: 1e9, sf: 'metal' }), { mass: 90 });
  toy('brick', 'Brick wall', B => {
    for (let y = 0; y < 5; y++) for (let i = 0; i < 4; i++) B.b((i - 1.5) * 0.45 + (y % 2 ? 0.1 : -0.1), y * 0.35, 0, 0.45, 0.35, 0.22, 'brick', { solid: true, hp: 130 });
  }, { mass: 260 });
  toy('glass', 'Pane of glass', B => {
    for (const x of [-1, 1]) B.b(x * 0.63, 0, 0, 0.06, 1.8, 0.06, 'metal_dark', { solid: true, hp: 160 });
    B.b(0, 0, 0, 1.2, 0.06, 0.3, 'metal_dark', { solid: true, hp: 160 });
    B.b(0, 1.74, 0, 1.2, 0.06, 0.06, 'metal_dark', { solid: true, hp: 160 });
    for (let y = 0; y < 3; y++) for (const x of [-0.3, 0.3]) B.b(x, 0.06 + y * 0.56, 0, 0.6, 0.56, 0.02, '#ice', { solid: true, hp: 6, sf: 'glass' });
  }, { mass: 34 });
  toy('plate', 'Steel plate', B => B.b(0, 0, 0, 1.4, 1.9, 0.06, 'metal', { solid: true, hp: 1e9 }), { mass: 120, turnUp: true });
  toy('block', 'Concrete block', B => B.b(0, 0, 0, 1.0, 0.6, 0.6, 'concrete', { solid: true, hp: 900 }), { mass: 320 });
  toy('pad', 'Launch pad', B => {
    const b = B.b(0, 0, 0, 1.1, 0.12, 1.1, '#gunmetal', { solid: true, hp: 1e9, sf: 'metal' });
    B.b(0, 0.12, 0, 0.94, 0.02, 0.94, '#orange', { p: b, solid: true, hp: 1e9, em: 0.5, sf: 'metal' });
    for (const [x, z, w, d] of [[0, 0.18, 0.5, 0.1], [0, -0.06, 0.5, 0.1]]) B.b(x, 0.14, z, w, 0.006, d, '#snow', { p: b, solid: false, hp: 1e9, em: 1 });
  }, { mass: 160, tick: bang.pad });
  // ───────── tools: they work on what is already there
  for (const [id, name, about, ic] of [
    ['remove', 'Eraser', 'Makes one thing go away', 'dead'],
    ['freeze', 'Freeze', 'Nails it to the air. Again: lets go', 'hold'],
    ['weld', 'Weld', 'First one thing, then the other', 'lock'],
    ['balloon', 'Balloon', 'Tie on enough of them and it flies', 'pin'],
    ['rocket', 'Rocket', 'Sticks on and burns for six seconds', 'launcher'],
    ['push', 'Air cannon', 'Blows away whatever is in front of you', 'kick'],
    ['blast', 'Air strike', 'An explosion where you point', 'boom'],
    ['big', 'Grow', 'Half as big again', 'plus'],
    ['small', 'Shrink', 'A third off', 'part'],
  ])
    put({ id: 'x_' + id, name, about, tab: 'tools', tool: id, ic });
}
