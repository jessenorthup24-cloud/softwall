// low: 4GB tablet (Kompanio 540). mid: ordinary Android. high: S24 Ultra / PC.
export const TIERS = {
  low: { name: 'low', dpr: 0.8, shadow: 512, soldiers: 3, lod: 1, particles: 0.4, substeps: 1, shadowEvery: 2, normalMaps: false },
  mid: { name: 'mid', dpr: 1.1, shadow: 1024, soldiers: 4, lod: 0, particles: 0.7, substeps: 2, shadowEvery: 1, normalMaps: true },
  high: { name: 'high', dpr: 1.6, shadow: 2048, soldiers: 5, lod: 0, particles: 1, substeps: 2, shadowEvery: 1, normalMaps: true },
};
export function pickTier() {
  const f = new URLSearchParams(location.search).get('q');
  if (TIERS[f]) return { ...TIERS[f] };
  const m = navigator.deviceMemory || 8,
    c = navigator.hardwareConcurrency || 8;
  let g = '';
  try {
    const x = document.createElement('canvas').getContext('webgl2');
    const e = x.getExtension('WEBGL_debug_renderer_info');
    g = x.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : x.RENDERER) + '';
    x.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {}
  if (m <= 4 || /Mali-G5\d|Mali-G6\d|Mali-T|Adreno \(TM\) [3-6]1\d|PowerVR/i.test(g)) return { ...TIERS.low };
  if (/Adreno \(TM\) (7[3-9]\d|8\d\d)|Mali-G7[1-9]\d|Immortalis|Apple|NVIDIA|Radeon|RTX|Intel.*(Arc|Iris)/i.test(g) && c >= 6)
    return { ...TIERS.high };
  return { ...TIERS.mid };
}
