// The same words in less time and at the same pitch: short overlapping pieces are laid closer together, each one moved a little so that its waves
// fall in with the piece before (WSOLA). x: samples, sr, k: 1.2 is a fifth faster. Returns new samples.
export function quicken(x, sr, k) {
  const H = Math.round(sr * 0.012), // half a piece: what overlaps
    S = Math.round(sr * 0.008), // how far a piece may be moved, more than one wave of a deep voice
    n = Math.floor(x.length / k),
    st = Math.max(1, Math.round(sr / 8000)); // the comparison needs no more than 8 kHz
  if (k <= 1.01 || n < H * 4) return x;
  const o = new Float32Array(n + H * 2),
    win = Float32Array.from({ length: H }, (_, i) => 0.5 - 0.5 * Math.cos((Math.PI * (i + 0.5)) / H));
  let at = 0; // where the last piece was taken from
  for (let i = 0; i < H * 2; i++) o[i] = x[i] * (i < H ? 1 : 1 - win[i - H]);
  for (let p = H; p < n; p += H) {
    const want = Math.round(p * k),
      go = at + H; // what would have followed by itself
    let best = want,
      bs = -Infinity;
    const look = (d, st) => {
      const q = want + d;
      if (q < 0) return;
      let c = 0,
        e = 1e-6;
      for (let i = 0; i < H; i += st) {
        const v = x[q + i] || 0;
        c += v * (x[go + i] || 0);
        e += v * v;
      }
      c = (c / Math.sqrt(e)) * (1 - (0.1 * Math.abs(d)) / S);
      if (c > bs) {
        bs = c;
        best = q;
      }
    };
    // roughly first, then closely around the best place
    for (let d = -S; d <= S; d += st * 2) look(d, st * 2);
    const m = best - want;
    bs = -Infinity;
    for (let d = m - st * 2; d <= m + st * 2; d += st) look(d, st);
    at = best;
    for (let i = 0; i < H; i++) {
      o[p + i] += (x[at + i] || 0) * win[i];
      if (p + H + i < o.length) o[p + H + i] += (x[at + H + i] || 0) * (1 - win[i]);
    }
  }
  return o.subarray(0, n);
}
