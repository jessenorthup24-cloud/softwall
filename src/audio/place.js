// Where a sound happens and where it is heard. One convolver per kind of place; every voice sends to the place it is made in and to the one we are in.
import { G, clamp } from '../core/ctx.js';
const KIND = {
    kitchen: 'tile',
    bath: 'tile',
    laundry: 'tile',
    mud: 'tile',
    pantry: 'tile',
    garage: 'garage',
    hall: 'hall',
    passage: 'hall',
    landing: 'hall',
    landing_w: 'hall',
  },
  inn = new Map(),
  irs = new Map();
let ctx = null,
  out = null,
  low = false;
export const places = {
  here: 'yard',
  init(c, to, lowTier) {
    ctx = c;
    out = to;
    low = lowTier;
  },
  add(name, s, gain) {
    // on weak devices a shorter tail: the end of it is the quiet part, and it costs the most
    const sr = s.buf.sampleRate,
      n = Math.round(s.dur * (low ? (name === 'yard' ? 0.55 : 0.7) : 1) * sr),
      a = Math.round(s.at * sr),
      b = ctx.createBuffer(2, n, sr),
      f = Math.round(n * 0.25);
    for (let ch = 0; ch < 2; ch++) {
      const x = s.buf.getChannelData(Math.min(ch, s.buf.numberOfChannels - 1)),
        y = b.getChannelData(ch);
      for (let i = 0; i < n; i++) y[i] = (x[a + i] || 0) * gain * (low && i > n - f ? (n - i) / f : 1);
    }
    irs.set(name, b);
    const g = ctx.createGain(),
      c = ctx.createConvolver();
    c.normalize = false;
    c.buffer = b;
    g.connect(c);
    c.connect(out);
    inn.set(name, g);
  },
  input: n => inn.get(n) || null,
  /** the answer of a place, for a sound track that is made ahead of time */
  echo: n => irs.get(n) || null,
  of(p) {
    const r = G.world.roomAt?.(p);
    if (!r || r.outdoor) return 'yard';
    return r.level < 0 ? 'cellar' : KIND[r.id] || 'room';
  },
};
// ---------------------------------------------------------------- how much of a sound gets from there to here, 0..1
const seen = new Map();
let budget = 0,
  P = null;
export const refill = n => {
  budget = n;
  if (seen.size > 80) seen.clear();
};
export function reach(x, y, z, now) {
  const W = G.world;
  if (!W.openness) return 1;
  const c = G.camera.position,
    k = `${Math.round(x * 1.5)},${Math.round(y)},${Math.round(z * 1.5)}`,
    s = seen.get(k);
  if (s && (now - s.t < 0.3 || budget <= 0)) return s.q;
  if (budget <= 0) return 0.6;
  budget--;
  P ||= c.clone();
  P.set(x, y, z);
  let q = clamp(W.openness(c, P) ?? 1, 0, 1);
  if (q < 0.35 && G.nav?.openings && W.los) {
    // round the corner: through the door or window that makes the shortest way
    const D = c.distanceTo(P),
      L = [];
    for (const o of G.nav.openings) {
      if (o.barricaded || o.panel?.kind !== 'wall') continue;
      const l = c.distanceTo(o.center) + P.distanceTo(o.center);
      if (l < D * 1.6 + 2.5) L.push([l, o]);
    }
    L.sort((a, b) => a[0] - b[0]);
    for (const [l, o] of L.slice(0, 5))
      if (W.los(c, o.center) && W.los(o.center, P)) {
        q = Math.max(q, (0.62 * (D + 1)) / (l + 1));
        break;
      }
  }
  seen.set(k, { q, t: now });
  return q;
}
