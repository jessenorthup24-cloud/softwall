// The music that comes from files: assets/music, loops cut by tools/music/build.py (CREDITS.md). One is in memory at a time, at 24 kHz, which is all
// that dark music needs: a loop is some 14 MB there instead of 28.
const BASE = new URL('../../assets/music/', import.meta.url),
  RATE = 24000;
let index = null;
const failed = new Set();
export const tracks = {
  name: '',
  buf: null,
  /** is it there? Otherwise it is fetched, and asked for again in a while. null: it will never come */
  get(n) {
    if (failed.has(n)) return null;
    if (this.name === n) return this.buf ? { buf: this.buf, from: index[n][0], len: index[n][1] } : undefined;
    this.name = n;
    this.buf = null;
    (async () => {
      const get = async f => {
        const r = await fetch(new URL(f, BASE));
        if (!r.ok) throw new Error(f + ' ' + r.status);
        return r;
      };
      index ||= await (await get('index.json')).json();
      const raw = await (await get(n + '.mp3')).arrayBuffer(),
        OC = window.OfflineAudioContext || window.webkitOfflineAudioContext,
        c = new OC(2, 1, RATE),
        b = await new Promise((ok, no) => {
          const p = c.decodeAudioData(raw, ok, no);
          p?.then?.(ok, no);
        });
      if (this.name === n) this.buf = b;
    })().catch(e => {
      failed.add(n);
      if (this.name === n) this.name = '';
      console.warn('[audio] no music: ' + e.message);
    });
    return undefined;
  },
};
