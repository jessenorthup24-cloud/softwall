// Loads the baked pixel-art sheet (assets/house/tex.png, 8x8 layers of 128x128) into one sRGB texture array. v=1 is the top of each image.
import * as THREE from 'three';
import { LAYERS, LAYER_SURFACE, LAYER_NAMES, TEXELS as N, COLS, SWATCH } from './layers.js';
export { LAYERS, LAYER_SURFACE, LAYER_NAMES, SWATCH };
export { SPRITES, spriteUV, swatchUV } from './layers.js';
export const LAYER_AVG = LAYER_NAMES.map(() => [0.4, 0.36, 0.3]); // mean albedo (linear) per layer, filled after load; used for bounce light
let tex = null,
  resolve;
export const texturesReady = new Promise(r => {
  resolve = r;
});
export function buildTextures() {
  if (tex) return tex;
  const n = LAYER_NAMES.length,
    data = new Uint8Array(N * N * 4 * n).fill(150);
  for (let i = 3; i < data.length; i += 4) data[i] = 255;
  tex = new THREE.DataArrayTexture(data, N, N, n);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 1;
  tex.needsUpdate = true;
  load(data, n)
    .catch(e => console.error('[house textures]', e))
    .then(() => {
      tex.needsUpdate = true;
      resolve(tex);
    });
  return tex;
}
async function load(data, n) {
  const res = await fetch(new URL('../../assets/house/tex.png', import.meta.url));
  if (!res.ok) throw new Error('tex.png ' + res.status);
  const bmp = await createImageBitmap(await res.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }),
    W = bmp.width,
    rows = Math.ceil(n / COLS);
  const c =
      typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W, N) : Object.assign(document.createElement('canvas'), { width: W, height: N }),
    g = c.getContext('2d', { willReadFrequently: true });
  for (let r = 0; r < rows; r++) {
    g.clearRect(0, 0, W, N);
    g.drawImage(bmp, 0, -r * N);
    const px = new Uint32Array(g.getImageData(0, 0, W, N).data.buffer),
      out = new Uint32Array(data.buffer);
    for (let k = 0; k < COLS; k++) {
      const L = r * COLS + k;
      if (L >= n) break;
      let R = 0,
        G = 0,
        B = 0;
      for (let y = 0; y < N; y++) {
        const o = L * N * N + (N - 1 - y) * N,
          s = y * W + k * N;
        out.set(px.subarray(s, s + N), o);
      }
      for (let i = 0; i < 256; i++) {
        const p = out[L * N * N + ((i * 6151) % (N * N))];
        R += ((p & 255) / 255) ** 2.2;
        G += (((p >> 8) & 255) / 255) ** 2.2;
        B += (((p >> 16) & 255) / 255) ** 2.2;
      }
      LAYER_AVG[L][0] = R / 256;
      LAYER_AVG[L][1] = G / 256;
      LAYER_AVG[L][2] = B / 256;
    }
  }
  bmp.close?.();
}
