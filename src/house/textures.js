// Loads the surfaces of a map (surf_*.webp and bump_*.webp, made by tools/look) into texture arrays, one layer per material. v=1 is the top of each image.
// The arrays are made once and keep their size. A map with a look of its own puts its layers in the place of house layers it has no use for, so a
// change of map costs no memory, and everything that holds the arrays (guns on a wall, rubble, trim) follows by itself.
import * as THREE from 'three';
import { G } from '../core/ctx.js';
import { LAYERS, LAYER_SURFACE, LAYER_NAMES, LAYER_BASE, setLayers, SWATCH } from './layers.js';
export { LAYERS, LAYER_SURFACE, LAYER_NAMES, SWATCH };
export { SPRITES, spriteUV, swatchUV } from './layers.js';
export const LAYER_AVG = LAYER_NAMES.map(() => [0.4, 0.36, 0.3]); // mean albedo (linear) per layer, filled after load; used for bounce light
// how smooth, how metallic, how strong the relief. What is not here is matt: [0.12, 0, 1]
const FEEL = {
  wood_floor: [0.56, 0, 0.8],
  wood_dark: [0.52, 0, 0.6],
  wood_light: [0.42, 0, 0.6],
  wood_white: [0.42, 0, 0.7],
  wood_panel: [0.38, 0, 0.8],
  tile_kitchen: [0.66, 0, 0.9],
  tile_bath: [0.7, 0, 0.9],
  tile_wall: [0.76, 0, 0.9],
  concrete_floor: [0.3, 0, 0.9],
  concrete: [0.14, 0, 1],
  metal: [0.6, 0.85, 0.8],
  metal_dark: [0.45, 0.5, 0.8],
  steel_reinforce: [0.46, 0.45, 1],
  copper: [0.5, 0.75, 1],
  garage_door: [0.38, 0, 1],
  plastic: [0.42, 0, 0.8],
  plastic_dark: [0.48, 0, 0.8],
  leather: [0.44, 0, 0.9],
  swatch: [0.36, 0, 0.9],
  sheet_app: [0.6, 0.1, 1],
  sheet_art: [0.4, 0, 0.6],
  sheet_books: [0.26, 0, 1],
  sheet_misc: [0.26, 0, 0.8],
  sheet_veh: [0.72, 0.05, 1],
  sheet_tools: [0.42, 0, 1],
  sheet_door: [0.4, 0, 1],
  sheet_yard: [0.4, 0, 1],
  siding: [0.26, 0, 1],
  glass: [0.9, 0, 0],
  asphalt: [0.2, 0, 1],
  paving: [0.16, 0, 1],
  roof_tiles: [0.18, 0, 1],
  leaves: [0.3, 0, 1],
  spray: [0.28, 0, 1],
  blade: [0.42, 0, 1],
  grass: [0.1, 0, 1],
  carpet: [0.02, 0, 1],
  scorch: [0.05, 0, 1],
};
let tex = null;
const arr = (data, n, layers, format, aniso) => {
  const t = new THREE.DataArrayTexture(data, n, n, layers);
  t.format = format;
  t.type = THREE.UnsignedByteType;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.unpackAlignment = 1;
  t.anisotropy = aniso;
  return t;
};
// colour array; .bump (normals, two channels) and .feel (per layer: bump layer, gloss, metal, relief) ride along on it
export function buildTextures() {
  if (tex) return tex;
  const tier = G.q?.tier,
    n = LAYER_NAMES.length,
    N = tier === 'low' ? 256 : 512,
    data = new Uint8Array(N * N * 4 * n).fill(150);
  for (let i = 3; i < data.length; i += 4) data[i] = 255;
  tex = arr(data, N, n, THREE.RGBAFormat, tier === 'low' ? 1 : tier === 'high' ? 8 : 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.feel = LAYER_NAMES.map(() => new THREE.Vector4(-1, 0.12, 0, 1));
  tex.bump = null;
  tex.tier = tier;
  if (tier !== 'low') {
    const M = tier === 'high' ? 512 : 256;
    tex.bump = arr(new Uint8Array(M * M * 2 * BUMPS).fill(128), M, BUMPS, THREE.RGFormat, tier === 'high' ? 4 : 1);
  }
  return tex;
}
const BUMPS = 70, // relief layers there is room for
  dir = d => f => new URL('../../assets/' + d + '/' + f, import.meta.url),
  info = d => fetch(dir(d)('surf.json')).then(r => r.json());
/** the surfaces of a map. look: null for the house, or { dir, put: { houseLayer: [name, surface, [gloss, metal, relief]] } } */
export async function loadLook(look) {
  const t = buildTextures();
  setLayers(look);
  try {
    const sets = { house: await info('house') };
    if (look) sets[look.dir] = await info(look.dir);
    await load(t, look, sets);
  } catch (e) {
    console.error('[textures]', e);
  }
  t.needsUpdate = true;
  if (t.bump) t.bump.needsUpdate = true;
  return t;
}
/** the mean colours alone, for the light: also what tools/bake.mjs needs. sets: the surf.json of the house and of the map's own folder */
export function averages(look, sets) {
  LAYER_NAMES.forEach((name, i) => {
    const mine = !!look?.put[LAYER_BASE[i]],
      J = mine ? sets[look.dir] : sets.house;
    LAYER_AVG[i].splice(0, 3, ...J.avg[mine ? J.names.indexOf(name) : i]);
  });
}
async function load(t, look, sets) {
  const data = t.image.data,
    N = t.image.width,
    out = new Uint32Array(data.buffer),
    files = new Map(), // file -> [[column, layer]]
    want = (file, col, layer) => (files.get(file) || files.set(file, []).get(file)).push([col, layer]),
    H = sets.house;
  let nb = 0;
  LAYER_NAMES.forEach((name, i) => {
    const mine = !!look?.put[LAYER_BASE[i]],
      J = mine ? sets[look.dir] : H,
      k = mine ? J.names.indexOf(name) : i,
      d = mine ? look.dir : 'house';
    if (k < 0) throw new Error('no picture for ' + name);
    want(`${d}/surf_${(k / J.cols) | 0}`, k % J.cols, i);
    const b = t.bump ? J.bump[k] : -1;
    t.feel[i].set(b < 0 ? -1 : nb, ...((mine && look.put[LAYER_BASE[i]][2]) || FEEL[name] || [0.12, 0, 1]));
    if (b >= 0) want(`${d}/bump_${(b / J.cols) | 0}`, b % J.cols, nb++);
  });
  averages(look, sets);
  if (nb > BUMPS) console.error('[textures] ' + nb + ' relief layers');
  const strip = async (file, list) => {
    const [d, f] = file.split('/'),
      bump = f.startsWith('bump'),
      size = bump ? t.bump.image.width : N,
      res = await fetch(dir(d)(f + '.webp'));
    if (!res.ok) throw new Error(f + ' ' + res.status);
    const bmp = await createImageBitmap(await res.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }),
      w = size * Math.round(bmp.width / sets[d].size),
      h = size * (bump ? 2 : 1),
      c =
        typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }),
      g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    g.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const px = new Uint32Array(g.getImageData(0, 0, w, h).data.buffer);
    if (!bump) {
      for (const [i, l] of list) for (let y = 0; y < N; y++) out.set(px.subarray(y * w + i * N, y * w + i * N + N), l * N * N + (N - 1 - y) * N);
      return;
    }
    const nd = t.bump.image.data,
      M = size;
    for (const [i, l] of list)
      for (let y = 0; y < M; y++) {
        let o = (l * M * M + (M - 1 - y) * M) * 2,
          a = y * w + i * M,
          b = a + M * w;
        for (let x = 0; x < M; x++, a++, b++) {
          nd[o++] = px[a] & 255;
          nd[o++] = px[b] & 255;
        }
      }
  };
  // two at a time: a decoded strip is 8 MB
  const jobs = [...files],
    next = async () => {
      while (jobs.length) await strip(...jobs.shift());
    };
  await Promise.all([next(), next()]);
}
