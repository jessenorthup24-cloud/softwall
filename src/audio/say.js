// Spoken lines. assets/voice holds one file per voice, many small recordings one behind the other (tools/voice). A line is put together from
// as few of them as possible: "Two" + "in the kitchen" + "by the fridge". What has no recording is not said at all.
import { quicken } from './pace.js';
const BASE = new URL('../../assets/voice/', import.meta.url),
  TH = 0.02, // as in tools/voice/build.py
  PAUSE = { ',': 0.085, ':': 0.1, '.': 0.24, '!': 0.16, '?': 0.24 },
  TIGHT = 0.35, // what is left of a pause when he is in a hurry
  KEEP = 48; // finished lines kept for the next time
let index = null, // voice -> { file, clips: Map(words -> [offset, bytes, lead s, length s, only for a fight]), longest, data }
  loading = null;
const plans = new Map(),
  made = new Map(),
  busy = new Map(),
  words = t =>
    [...t.toLowerCase().replace(/&/g, 'and').matchAll(/([\p{L}\p{N}'’:]*[\p{L}\p{N}'’])([,.!?:]*)/gu)].map(m => ({ w: m[1].replace('’', "'"), p: m[2] }));
const get = async f => {
  const r = await fetch(new URL(f, BASE));
  if (!r.ok) throw new Error(f + ' ' + r.status);
  return r;
};
function unpack(I) {
  const out = new Map();
  for (const v in I.voices) {
    const q = I.voices[v],
      clips = new Map();
    let i = 0,
      at = 0,
      longest = 1;
    for (const s of q.sets)
      for (const k of I.sets[s]) {
        const [n, lead, dur] = q.at[i++],
          L = words(k);
        if (n) {
          clips.set(L.map(x => x.w).join(' '), [at, n, lead / 1000, dur / 1000, s === 'fight']);
          longest = Math.max(longest, L.length);
        }
        at += n;
      }
    out.set(v, { file: q.file, clips, longest, data: null });
  }
  return out;
}
/** the parts a line is made of, or null. Fewest parts win */
function plan(v, text, hurry) {
  const key = v + '|' + text + (hurry ? '|!' : '');
  if (plans.has(key)) return plans.get(key);
  const V = index?.get(v);
  if (!V) return null;
  const L = words(text),
    best = [{ n: 0 }];
  for (let e = 1; e <= L.length; e++)
    for (let s = Math.max(0, e - V.longest); s < e; s++) {
      if (!best[s] || (best[e] && best[e].n <= best[s].n + 1)) continue;
      const c = V.clips.get(
        L.slice(s, e)
          .map(x => x.w)
          .join(' '),
      );
      if (c && (hurry || !c[4])) best[e] = { n: best[s].n + 1, from: s, c };
    }
  let P = null;
  if (L.length && best[L.length]) {
    P = { parts: [] };
    for (let e = L.length; e; e = best[e].from) P.parts.unshift({ c: best[e].c, gap: e < L.length ? (PAUSE[L[e - 1].p.at(-1)] ?? 0) : 0 });
  }
  if (plans.size > 600) plans.clear();
  plans.set(key, P);
  return P;
}
const file = V => (V.data ||= get(V.file).then(r => r.arrayBuffer())).catch(e => ((V.data = null), Promise.reject(e)));
const decode = (ctx, raw) =>
  new Promise((ok, no) => {
    const q = ctx.decodeAudioData(raw, ok, no); // old Safari has only the callbacks
    q?.then?.(ok, no);
  });
/** seconds of a line. pace: 1.2 is a fifth faster, at the same pitch */
const lasts = (P, pace) => P.parts.reduce((s, q) => s + q.c[3] / pace + q.gap * (pace > 1 ? TIGHT : 1), 0);
async function make(ctx, v, P, pace) {
  const V = index.get(v),
    raw = await file(V),
    B = await Promise.all(P.parts.map(q => decode(ctx, raw.slice(q.c[0], q.c[0] + q.c[1]))));
  // nothing in here lies above 8 kHz: every second sample is enough
  const sr = ctx.sampleRate,
    k = sr >= 32000 ? 2 : 1,
    out = ctx.createBuffer(1, Math.max(1, Math.ceil((lasts(P, pace) * sr) / k)), sr / k),
    o = out.getChannelData(0);
  let at = 0;
  P.parts.forEach((q, j) => {
    const x = B[j].getChannelData(0),
      n = Math.round((q.c[3] * sr) / k),
      a = Math.round((at * sr) / k);
    // every decoder leaves its own silence in front: the first loud sample says where the recording lies
    let i = 0;
    while (i < x.length && Math.abs(x[i]) <= TH) i++;
    const s = i >= x.length ? 0 : i - Math.round(q.c[2] * sr);
    let y = new Float32Array(n);
    for (let i = 0; i < n; i++) y[i] = x[s + i * k] || 0;
    if (pace > 1) y = quicken(y, sr / k, pace);
    for (let i = 0; i < y.length && a + i < o.length; i++) o[a + i] += y[i];
    at += q.c[3] / pace + q.gap * (pace > 1 ? TIGHT : 1);
  });
  return out;
}
export const say = {
  get ready() {
    return !!index;
  },
  load() {
    return (loading ||= get('index.json')
      .then(r => r.json())
      .then(I => ((index = unpack(I)), plans.clear())));
  },
  /** fetches a voice before it is needed */
  async warm(...L) {
    await this.load();
    for (const v of L) if (index.has(v)) await file(index.get(v));
  },
  /** seconds this line takes, 0 if nobody recorded it */
  length(v, text, pace = 1) {
    const P = plan(v, text, pace > 1);
    return P ? lasts(P, pace) : 0;
  },
  /** the finished line, or a promise of it, or null */
  line(ctx, v, text, pace = 1) {
    const P = plan(v, text, pace > 1),
      key = v + '|' + text + '|' + pace;
    if (!P) return null;
    const b = made.get(key);
    if (b) {
      made.delete(key);
      made.set(key, b);
      return b;
    }
    if (busy.has(key)) return busy.get(key);
    const p = make(ctx, v, P, pace)
      .then(b => {
        made.set(key, b);
        while (made.size > KEEP) made.delete(made.keys().next().value);
        return b;
      })
      .finally(() => busy.delete(key));
    busy.set(key, p);
    return p;
  },
  /** everything asked for so far has arrived */
  settled: () => Promise.allSettled([...busy.values()]),
  voices: () => (index ? [...index.keys()] : []),
};
