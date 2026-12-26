// Loads and decodes the packed gun data. Everything that touches the network goes through loadBin / loadImage.
import * as THREE from 'three';
export const ROOT = new URL('../../assets/guns/', import.meta.url).href;
import { loadPacked } from '../core/bin.js';
import { loadSet, decode as decodeReal, FAR, LITE, FULL } from './pbr.js';
export async function loadBin(url) {
  if (url.endsWith('.bin')) return loadPacked(url + '.json');
  const r = await fetch(url);
  if (!r.ok) throw new Error('gun asset ' + url + ' ' + r.status);
  return r.arrayBuffer();
}
export async function loadImage(url) {
  const im = new Image();
  im.src = url;
  await im.decode();
  return im;
}
export const assets = { man: null, common: null, fam: {}, geometryBytes: 0 };
let cp = null;
export async function loadManifest() {
  if (!assets.man) {
    assets.man = JSON.parse(new TextDecoder().decode(await loadBin(ROOT + 'manifest.json')));
  }
  return assets.man;
}
export const iconSheetUrl = f => ROOT + assets.man.families[f].icons.sheet;
function decode(buf, e, m) {
  const n = e.v[1],
    i16 = new Int16Array(buf, e.v[0], n * 8),
    u8 = new Uint8Array(buf, e.v[0], n * 16),
    i8 = new Int8Array(buf, e.v[0], n * 16),
    u16 = new Uint16Array(buf, e.v[0], n * 8),
    k = 1 / m.scale,
    uk = 1 / m.uvScale;
  const pos = new Float32Array(n * 3),
    nor = new Int8Array(n * 3),
    uv = new Float32Array(n * 2),
    grp = new Uint8Array(n),
    cls = new Uint8Array(n),
    gl = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const a = i * 8,
      b = i * 16;
    pos[i * 3] = i16[a] * k;
    pos[i * 3 + 1] = i16[a + 1] * k;
    pos[i * 3 + 2] = i16[a + 2] * k;
    grp[i] = u8[b + 6];
    cls[i] = u8[b + 7];
    nor[i * 3] = i8[b + 8];
    nor[i * 3 + 1] = i8[b + 9];
    nor[i * 3 + 2] = i8[b + 10];
    gl[i] = u8[b + 11];
    uv[i * 2] = u16[a + 6] * uk;
    uv[i * 2 + 1] = u16[a + 7] * uk;
  }
  return { n, pos, nor, uv, grp, cls, gl, idx: new Uint16Array(buf, e.i[0], e.i[1]), big: e.i[2] };
}
export async function loadFamily(f) {
  const man = await loadManifest(),
    F = man.families[f];
  if (!F) throw new Error('unknown gun family ' + f);
  if (assets.fam[f]?.ready) return assets.fam[f];
  if (assets.fam[f]) return assets.fam[f].p;
  const h = (assets.fam[f] = { ready: false });
  h.p = (async () => {
    cp ||= loadBin(ROOT + man.common.file);
    if (F.pbr) {
      const [c, s] = await Promise.all([cp, loadSet(ROOT, F, false)]);
      assets.common = c;
      Object.assign(h, s, { pbr: true, tex: s.a, parts: new Map(), aw: 1, ah: 1, lums: F.lums, paint: F.paint, rig: F.rig, eject: F.eject, full: null });
      h.ready = true;
      return h;
    }
    const [c, b, im] = await Promise.all([cp, loadBin(ROOT + F.bin), loadImage(ROOT + F.atlas)]);
    assets.common = c;
    h.bin = b;
    h.parts = new Map();
    const t = (h.tex = new THREE.Texture(im));
    t.flipY = false;
    t.magFilter = t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    h.aw = F.aw;
    h.ah = F.ah;
    h.ready = true;
    return h;
  })();
  h.p.catch(() => {
    delete assets.fam[f];
  });
  return h.p;
}
/** the large pictures and every triangle of a realistic gun, for the one in front of his eyes. Not on the list for offline play: null when it cannot be had */
const fulls = [];
export async function loadFull(f) {
  const h = await loadFamily(f);
  if (!h.pbr) return null;
  h.fullP ||= loadSet(ROOT, assets.man.families[f], true).then(
    s => (h.full = s),
    e => {
      console.warn('full', f, e.message);
      setTimeout(() => (h.fullP = null), 60000);
      return null;
    },
  );
  const s = await h.fullP;
  if (s && fulls[fulls.length - 1] !== f) {
    if (fulls.includes(f)) fulls.splice(fulls.indexOf(f), 1);
    fulls.push(f);
    // two at a time on the graphics card. three.js brings one back by itself should it be drawn again
    if (fulls.length > 2) {
      const o = assets.fam[fulls.shift()]?.full;
      o?.a.dispose();
      o?.b.dispose();
    }
  }
  return s;
}
export function rec(f, id) {
  const m = assets.man;
  return m.families[f]?.parts[id] || m.common.parts[id] || null;
}
export function geo(f, id, fine = LITE) {
  const h = assets.fam[f];
  if (h.pbr) {
    const k = id + '|' + fine,
      e = assets.man.families[f].parts[id];
    let g = h.parts.get(k);
    if (!g) h.parts.set(k, (g = fine === FULL && h.full ? decodeReal(h.full.bin, e.f, false) : decodeReal(h.bin, e.a, fine === FAR)));
    return g;
  }
  let g = h.parts.get(id);
  if (!g) {
    const own = assets.man.families[f].parts[id];
    const e = own || assets.man.common.parts[id];
    g = decode(own ? h.bin : assets.common, e, assets.man);
    // the small sights (tools/guns/share.py): their pixels lie in a strip at the foot of every gun's picture
    if (e.strip) for (let i = 1; i < g.uv.length; i += 2) g.uv[i] += assets.man.families[f].strip;
    h.parts.set(id, g);
  }
  return g;
}
