// The maps. One is loaded at a time: choosing another one takes the first apart and builds the second in its place, so a map costs memory only while
// it is played and nothing is fetched for a map nobody plays. (The installed app keeps the files of all of them, for playing offline.)
//
// Its picture in the menu is assets/maps/<id>.webp. A map is a "pack", src/maps/<id>/index.js:
//   layout  what is where: panels, rooms, stairs, props, lamps, sites, spawns (see src/house/layout.js)
//   mood    where the sun or moon stands, its colour, the haze        look   surfaces of its own (src/house/textures.js), null: those of the house
//   yard    builds everything outdoors that nobody can break          light  size of the light grid and what the sky gives (src/house/light.js)
//   words   how people call its places                                sound  how its rooms sound
import { G } from '../core/ctx.js';
import { loadPacked } from '../core/bin.js';
import { U } from '../core/materials.js';
import { LAYERS, LAYER_SURFACE } from '../house/layers.js';
import { loadLook } from '../house/textures.js';
import { applyMood } from '../house/exterior.js';
import { light } from '../house/light.js';
import { store } from '../ui/settings.js';
export const MAPS = [
  { id: 'house', name: 'Marlowe Lane', about: 'Family house, evening sun', load: () => import('./house/index.js') },
  { id: 'works', name: 'Calloway Works', about: 'Brass foundry, night', load: () => import('./works/index.js') },
  { id: 'estate', name: 'Villa Dorada', about: 'Cartel mansion, sunset', load: () => import('./estate/index.js') },
];
// low tier: leave out small clutter and decorative leaf parts (never anything solid, never a lamp, nothing that carries another part)
function thin(layout) {
  if (layout.thin || (G.q?.props ?? 1) >= 1) return;
  layout.thin = true;
  layout.props = layout.props.filter(p => !p.clutter);
  for (const p of layout.props) {
    const used = new Set(p.parts.flatMap(q => [q.parent, ...(q.needs || [])])),
      keep = p.parts.map((q, i) => !(q.fine && !q.lamp && !q.solid && !used.has(i)));
    if (keep.every(Boolean)) continue;
    const map = [];
    let n = 0;
    keep.forEach((k, i) => {
      map[i] = k ? n++ : -1;
    });
    p.parts = p.parts
      .filter((_, i) => keep[i])
      .map(q => ({ ...q, parent: q.parent >= 0 ? map[q.parent] : -1, ...(q.needs ? { needs: q.needs.map(i => map[i]) } : {}) }));
  }
}
const known = id => MAPS.find(m => m.id === id),
  // ?map=works in the address, else the one played last
  first = () => (known(/[?&#]map=(\w+)/.exec(location.href)?.[1]) || known(store.get('map')) || MAPS[0]).id;
let lookOf; // whose surfaces are in the arrays
// everything that can be seen of a map but the building itself: surfaces, light, outdoors
async function dress(pack) {
  thin(pack.layout);
  if (lookOf !== pack.look) G.surfaces = await loadLook(pack.look);
  lookOf = pack.look;
  // a wall in two paints, and how grimy walls are (materials.js)
  const w = pack.walls;
  U.uWall.value.set(w?.low ? LAYERS[w.low] : -1, w?.low ? LAYERS[w.high] : -1, w?.at || 0, w?.grime || 0);
  U.uWallLine.value.set(...(w?.line || [0.022, 0.018, 0.015]));
  if (w?.low) U.uWallFeel.value.copy(G.surfaces.feel[LAYERS[w.high]]);
  applyMood(pack.mood);
  G.shadow.frame(pack.shadow);
  G.light = light;
  const lb = /[?&]nobake/.test(location.search) || !pack.light.baked ? null : await loadPacked(pack.light.baked).catch(() => null);
  light.init(pack.layout, pack.light, lb && new Uint8Array(lb));
  const yard = pack.yard(G.surfaces, pack.layout);
  G.scene.add(yard.group);
  G.yard = yard;
  G.shadow.dirty = true;
  return { layout: pack.layout, textures: G.surfaces, LAYERS, LAYER_SURFACE };
}
let job = null;
export const maps = {
  list: MAPS,
  id: null,
  get name() {
    return known(this.id)?.name || '';
  },
  /** what the menu offers: the finished maps, and an unfinished one only while somebody is in it by its address */
  choices() {
    return MAPS.filter(m => !m.soon || m.id === this.id);
  },
  /** at the start of the game: main.js builds the rest itself, one system after the other */
  async first() {
    this.id = first();
    G.map = (await known(this.id).load()).default;
    return dress(G.map);
  },
  /** another map, from the menu. step(text) shows how far it is */
  use(id, step = async () => {}) {
    const to = known(id);
    if (!to || (id === this.id && !job)) return Promise.resolve();
    return (job = (job || Promise.resolve()).then(() => change(to, step)).finally(() => (job = null)));
  },
};
async function change(to, step) {
  if (to.id === maps.id || G.match.phase !== 'menu') return;
  await step('Fetching the plans', 0.1);
  const pack = (await to.load()).default,
    { initDestruct } = await import('../destruct/index.js'),
    ground = await import('../body/house.js');
  G.stop();
  try {
    await step('Clearing the ground', 0.25);
    G.world.clear();
    G.yard.dispose();
    G.map = pack;
    maps.id = to.id;
    await step('Hanging the lamps', 0.4);
    const m = await dress(pack);
    await step('Putting up the walls', 0.65);
    await initDestruct(m);
    ground.rebuild();
    await step('Walking the rooms', 0.85);
    G.nav.init(pack.layout);
    G.emit('map', pack);
    store.set('map', to.id); // only now: after a failure the page starts again with the old one
    G.step(1 / 30);
    G.render();
  } finally {
    G.start();
  }
}
G.maps = maps;
