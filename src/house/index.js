import { loadPacked } from '../core/bin.js';
// House entry point: layout + texture array + light grid + everything outdoors.
import { G } from '../core/ctx.js';
import { layout } from './layout.js';
import { buildTextures, texturesReady, LAYERS, LAYER_SURFACE } from './textures.js';
import { light } from './light.js';
import { applyMood, buildExterior } from './exterior.js';
// low tier: leave out small clutter and decorative leaf parts (never anything solid, never a lamp, nothing that carries another part)
function thin(layout) {
  if ((G.q?.props ?? 1) >= 1) return;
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
export async function initHouse() {
  thin(layout);
  const textures = buildTextures();
  await texturesReady;
  applyMood();
  G.light = light;
  const lb = await loadPacked(new URL('../../assets/house/light.bin.json', import.meta.url)).catch(() => null);
  light.init(layout, /[?&]nobake/.test(location.search) || !lb ? null : new Uint8Array(lb));
  const exterior = buildExterior(textures, layout);
  G.scene.add(exterior.group);
  G.yard = exterior;
  if (G.shadow) G.shadow.dirty = true;
  return { layout, textures, LAYERS, LAYER_SURFACE, exterior };
}
