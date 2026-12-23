// Loads the house surfaces (assets/house/surf_*.webp and bump_*.webp, made by tools/look) into texture arrays, one layer per material. v=1 is the top of each image.
import * as THREE from 'three';
import { G } from '../core/ctx.js';
import { LAYERS, LAYER_SURFACE, LAYER_NAMES, SWATCH } from './layers.js';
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
let tex = null,
  resolve;
export const texturesReady = new Promise(r => {
  resolve = r;
});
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
  tex.feel = LAYER_NAMES.map(k => new THREE.Vector4(-1, ...(FEEL[k] || [0.12, 0, 1])));
  tex.bump = null;
  load(data, N, tier)
    .catch(e => console.error('[house textures]', e))
    .then(() => {
      tex.needsUpdate = true;
      if (tex.bump) tex.bump.needsUpdate = true;
      resolve(tex);
    });
  return tex;
}
const url = f => new URL('../../assets/house/' + f, import.meta.url);
async function load(data, N, tier) {
  const J = await (await fetch(url('surf.json'))).json();
  J.avg.forEach((c, i) => LAYER_AVG[i].splice(0, 3, ...c));
  const strip = async (f, rows, size, each) => {
    const res = await fetch(url(f));
    if (!res.ok) throw new Error(f + ' ' + res.status);
    const bmp = await createImageBitmap(await res.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }),
      k = Math.round(bmp.width / J.size),
      w = size * k,
      h = size * rows,
      c =
        typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }),
      g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    g.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    each(new Uint32Array(g.getImageData(0, 0, w, h).data.buffer), k, w);
  };
  const out = new Uint32Array(data.buffer),
    n = LAYER_NAMES.length,
    jobs = [];
  for (let s = 0; s < J.surf; s++)
    jobs.push(() =>
      strip(`surf_${s}.webp`, 1, N, (px, k, w) => {
        for (let i = 0; i < k && s * J.cols + i < n; i++)
          for (let y = 0; y < N; y++) out.set(px.subarray(y * w + i * N, y * w + i * N + N), (s * J.cols + i) * N * N + (N - 1 - y) * N);
      }),
    );
  if (tier !== 'low') {
    const m = Math.max(...J.bump) + 1,
      M = tier === 'high' ? 512 : 256,
      nd = new Uint8Array(M * M * 2 * m).fill(128);
    tex.bump = arr(nd, M, m, THREE.RGFormat, tier === 'high' ? 4 : 1);
    J.bump.forEach((b, i) => (tex.feel[i].x = b));
    for (let s = 0; s * J.cols < m; s++)
      jobs.push(() =>
        strip(`bump_${s}.webp`, 2, M, (px, k, w) => {
          for (let i = 0; i < k && s * J.cols + i < m; i++)
            for (let y = 0; y < M; y++) {
              let o = ((s * J.cols + i) * M * M + (M - 1 - y) * M) * 2,
                a = y * w + i * M,
                b = a + M * w;
              for (let x = 0; x < M; x++, a++, b++) {
                nd[o++] = px[a] & 255;
                nd[o++] = px[b] & 255;
              }
            }
        }),
      );
  }
  // two at a time: a decoded strip is 8 MB
  const next = async () => {
    while (jobs.length) await jobs.shift()();
  };
  await Promise.all([next(), next()]);
}
