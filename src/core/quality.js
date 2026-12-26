import { G } from './ctx.js';
// Three tiers. LOW must hold 30+ fps on a 4 GB tablet (Mali-G57 MC2). MED = typical phone 60. HIGH = flagship / PC.
export const TIERS = {
  low: {
    tier: 'low',
    mirror: 0, // polished floors and water show the room: size of that picture, see mirror.js
    dpr: 0.7,
    maxPx: 620e3,
    shadow: 512,
    shadowPCF: 0,
    shadowDynamic: false,
    dynLights: 2,
    torches: 2, // gun lamps that light the place at the same time
    torchMap: 256,
    haze: 4, // steps through a beam of light
    keys: 0, // lamps of the building that light a point themselves, see keys.js. 0: the light grid does it
    keyMap: 0,
    keyLive: 0, // lamps that draw the shadows of people
    particles: 220,
    decals: 90,
    debris: 40,
    casings: 10,
    beams: 14,
    spec: false,
    team: 4,
    props: 0.75,
  },
  med: {
    tier: 'med',
    mirror: 0,
    dpr: 1.0,
    maxPx: 1100e3,
    shadow: 1024,
    shadowPCF: 1,
    shadowDynamic: false,
    dynLights: 3,
    torches: 3,
    torchMap: 512,
    haze: 8,
    keys: 3,
    keyMap: 128,
    keyLive: 1,
    particles: 480,
    decals: 200,
    debris: 90,
    casings: 24,
    beams: 32,
    spec: true,
    team: 5,
    props: 1,
  },
  high: {
    tier: 'high',
    mirror: 0.5,
    dpr: 1.75,
    maxPx: 2600e3,
    shadow: 2048,
    shadowPCF: 2,
    shadowDynamic: true,
    dynLights: 4,
    torches: 4,
    torchMap: 1024,
    haze: 14,
    keys: 4,
    keyMap: 256,
    keyLive: 3,
    particles: 900,
    decals: 400,
    debris: 180,
    casings: 48,
    beams: 64,
    spec: true,
    team: 5,
    props: 1,
  },
};
export function detectTier() {
  const m = /[?&#]q=(low|med|high)/.exec(location.href);
  if (m) return m[1];
  let gpu = '';
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    const e = gl.getExtension('WEBGL_debug_renderer_info');
    gpu = (e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) + '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {}
  G.gpu = gpu;
  const touch = matchMedia('(pointer:coarse)').matches,
    mem = navigator.deviceMemory || 4,
    a = /Adreno.*?(\d{3})/.exec(gpu);
  if (!touch) return /SwiftShader|llvmpipe|Intel.*(HD|UHD)/i.test(gpu) ? 'med' : 'high';
  if (a) return +a[1] >= 740 ? 'high' : +a[1] >= 619 ? 'med' : 'low';
  if (/Apple/.test(gpu)) return 'high';
  if (/Mali-G(7[7-9]|61\d|71\d|72\d)|Immortalis|Xclipse/.test(gpu)) return 'med';
  if (/Mali|PowerVR/.test(gpu)) return 'low';
  return mem <= 4 ? 'low' : 'med';
}
export function setTier(t) {
  G.q = { ...TIERS[t] };
  G.emit('quality', G.q);
  return G.q;
}
