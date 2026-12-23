// The computed recordings: assets/sound/*.mp3, many sounds in each, made by tools/sound/build.py. Decoded once, then played as slices of one buffer.
const BASE = new URL('../../assets/sound/', import.meta.url),
  bank = new Map(), // name -> [{ buf, at, dur }]
  last = new Map();
export const pack = {
  ready: false,
  bank,
  has: n => bank.has(n),
  names: () => [...bank.keys()],
  /** a take of this sound, never the same one twice running */
  take(n) {
    const L = bank.get(n);
    if (!L) return null;
    let i = 0;
    if (L.length > 1) {
      i = (Math.random() * L.length) | 0;
      if (last.get(n) === i) i = (i + 1) % L.length;
      last.set(n, i);
    }
    return L[i];
  },
  async load(ctx, onPlace) {
    const get = async f => {
      const r = await fetch(new URL(f, BASE));
      if (!r.ok) throw new Error(f + ' ' + r.status);
      return r;
    };
    const idx = await (await get('index.json')).json();
    // the small one with the rooms last: nothing sounds wrong without it, only dry
    for (const p of idx) {
      const raw = await (await get(p.file)).arrayBuffer(),
        buf = await new Promise((ok, no) => {
          const q = ctx.decodeAudioData(raw, ok, no); // old Safari has only the callbacks
          q?.then?.(ok, no);
        }),
        x = buf.getChannelData(0),
        sr = buf.sampleRate;
      // every decoder leaves its own silence in front: the tick says where the file really starts
      let k = 0;
      for (let i = 1, n = (p.tick * 1.7 * sr) | 0; i < n; i++) if (x[i] > x[k]) k = i;
      const t0 = x[k] > 0.3 ? k / sr : p.tick;
      for (const n in p.sounds) {
        const L = p.sounds[n].map(([at, dur]) => ({ buf, at: t0 + at, dur }));
        if (p.gain) onPlace(n, L[0], p.gain[n]);
        else bank.set(n, L);
      }
    }
    this.ready = true;
  },
};
