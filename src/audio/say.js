// Spoken lines, recorded by real people (tools/voice/build.py, CREDITS.md). assets/voice holds three files with many short takes each:
// our own men through a radio, the enemy as he is, the hostage. A line is a name ("reload", "contact") and a speaker; who it fits is up to talk.js.
const BASE = new URL('../../assets/voice/', import.meta.url),
  bank = new Map(), // speaker -> line -> [{ buf, at, dur }]
  last = new Map();
let loading = null;
const get = async f => {
  const r = await fetch(new URL(f, BASE));
  if (!r.ok) throw new Error(f + ' ' + r.status);
  return r;
};
export const say = {
  ready: false,
  load(ctx) {
    return (loading ||= (async () => {
      const I = await (await get('index.json')).json();
      for (const f in I) {
        const q = I[f],
          raw = await (await get(q.file)).arrayBuffer(),
          buf = await new Promise((ok, no) => {
            const p = ctx.decodeAudioData(raw, ok, no); // old Safari has only the callbacks
            p?.then?.(ok, no);
          }),
          x = buf.getChannelData(0),
          sr = buf.sampleRate;
        // every decoder leaves its own silence in front: the tick says where the file really starts
        let k = 0;
        for (let i = 1, n = (q.tick * 2 * sr) | 0; i < n; i++) if (Math.abs(x[i]) > Math.abs(x[k])) k = i;
        const t0 = Math.abs(x[k]) > 0.3 ? k / sr - q.tick : 0;
        for (const w in q.who) {
          const L = new Map();
          for (const n in q.who[w]) L.set(n, q.who[w][n].map(([at, dur]) => ({ buf, at: t0 + at, dur })));
          bank.set(w, L);
        }
        this.ready = true;
      }
    })());
  },
  has: (who, line) => !!bank.get(who)?.has(line),
  /** a take of this line, not the same one twice running, or null */
  take(who, line) {
    const L = bank.get(who)?.get(line);
    if (!L) return null;
    const key = who + '|' + line;
    let i = (Math.random() * L.length) | 0;
    if (L.length > 1 && last.get(key) === i) i = (i + 1) % L.length;
    last.set(key, i);
    return L[i];
  },
};
