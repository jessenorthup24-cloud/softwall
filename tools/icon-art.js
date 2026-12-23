// The app icon: the S from the wordmark (src/ui/logo.js), cut from drywall and shot through, on dark studs and lath.
// Drawn on a small pixel grid and enlarged by whole steps, so every size stays crisp. Not part of the game.
// To make the files again: open the game in a browser, and in its console run
//   (await import('./tools/icon-art.js')).all().then(L => L.forEach(([n, url]) => { const a = document.createElement('a'); a.download = n; a.href = url; a.click(); }))
// kind: 'any' (rounded tile), 'maskable' (full bleed, everything that matters inside the middle 80% circle), 'mono' (white on clear)
const rng = s => () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export function art(N, kind) {
  const r = rng(5),
    c = document.createElement('canvas'),
    g = c.getContext('2d', { willReadFrequently: true }),
    small = N < 40;
  c.width = c.height = N;
  // letter mask
  const h = N * (kind === 'maskable' ? 0.66 : small ? 0.9 : 0.78);
  g.font = '100px SWDisplay';
  const m = g.measureText('S'),
    up = m.actualBoundingBoxAscent,
    dn = m.actualBoundingBoxDescent,
    k = h / (up + dn),
    wide = kind === 'maskable' ? 1.22 : 1.28,
    w = (m.actualBoundingBoxRight + m.actualBoundingBoxLeft) * k * wide,
    x0 = (N - w) / 2,
    y0 = (N - h) / 2;
  g.setTransform(k * wide, 0, 0, k, x0 + m.actualBoundingBoxLeft * k * wide, y0 + up * k);
  g.fillText('S', 0, 0);
  g.setTransform(1, 0, 0, 1, 0, 0);
  const a = g.getImageData(0, 0, N, N).data,
    S = (x, y) => x >= 0 && y >= 0 && x < N && y < N && a[(y * N + x) * 4 + 3] > 120;
  g.clearRect(0, 0, N, N);
  // holes in letter space
  const H = (
      small
        ? [[0.52, 0.5, 0.12]]
        : [
            [0.5, 0.49, 0.098],
            [0.78, 0.86, 0.052],
            [0.23, 0.2, 0.042],
          ]
    ).map(([u, v, q]) => ({
      x: x0 + u * w,
      y: y0 + v * h,
      r: q * h,
      j: Array.from({ length: 9 }, () => 0.78 + r() * 0.5),
    })),
    hole = (x, y) => {
      let d = 9;
      for (const o of H) {
        const dx = x + 0.5 - o.x,
          dy = y + 0.5 - o.y,
          t = ((Math.atan2(dy, dx) / 6.2832 + 1) % 1) * 9,
          i = t | 0,
          f = t - i;
        d = Math.min(d, Math.hypot(dx, dy) - o.r * (o.j[i] * (1 - f) + o.j[(i + 1) % 9] * f));
      }
      return d;
    },
    on = (x, y) => S(x, y) && hole(x, y) > 0,
    put = (x, y, R, G, B, A = 1) => {
      g.fillStyle = `rgba(${R | 0},${G | 0},${B | 0},${A})`;
      g.fillRect(x, y, 1, 1);
    };
  if (kind === 'mono') {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (on(x, y)) put(x, y, 255, 255, 255);
    return c;
  }
  const u = N / 64,
    sh = Math.max(1, Math.round(3.2 * u));
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      // brick in the evening light, darker towards the edges
      const bh = Math.max(3, Math.round(8 * u)),
        bw = Math.max(6, Math.round(18 * u)),
        row = (y / bh) | 0,
        bx = (x + (row & 1) * (bw >> 1)) % bw,
        mortar = y % bh === bh - 1 || bx === bw - 1,
        t = rng(row * 91 + (((x + (row & 1) * (bw >> 1)) / bw) | 0) * 17)(),
        d = Math.hypot(x / N - 0.5, y / N - 0.5),
        l = (1.12 - d * 0.75) * (0.86 + t * 0.26) * (0.97 + r() * 0.06);
      let R = 122 * l,
        G = 52 * l,
        B = 34 * l;
      if (mortar) ((R *= 0.5), (G *= 0.55), (B *= 0.62));
      if (on(x, y)) {
        let v = 243 - (y - y0) * (26 / h) + (r() - 0.5) * 7;
        const ho = hole(x, y);
        if (!on(x, y - 1)) v = 255;
        ((R = v), (G = v - 9), (B = v - 27));
        if (!on(x, y + 1) || !on(x + 1, y)) ((R *= 0.86), (G *= 0.83), (B *= 0.77));
        if (ho < 1.1 * u + 0.4) ((R = 201), (G = 188), (B = 164));
      } else if (S(x, y)) {
        const ho = -hole(x, y);
        if (ho < 1.1 * u) ((R = 128), (G = 96), (B = 62));
        else {
          const q = Math.min(1, ho / (5 * u));
          ((R = 255), (G = 118 + 88 * q), (B = 18 + 70 * q));
        }
      } else {
        let s = 0;
        for (let i = 1; i <= sh; i++) if (on(x - i, y - i)) s = Math.max(s, i <= sh / 2 ? 2 : 1);
        if (s === 2) ((R = 104), (G = 76), (B = 48));
        else if (s) ((R *= 0.32), (G *= 0.32), (B *= 0.34));
      }
      put(x, y, R, G, B);
    }
  if (!small) {
    // cracks run out of the big hole
    const o = H[0];
    for (let i = 0; i < 6; i++) {
      let t = (i / 6) * 6.28 + r() * 0.7,
        x = o.x + Math.cos(t) * o.r * 1.05,
        y = o.y + Math.sin(t) * o.r * 1.05;
      for (let s = 0; s < (5 + r() * 9) * u; s++) {
        x += Math.cos(t);
        y += Math.sin(t);
        t += (r() - 0.5) * 0.9;
        if (on(x | 0, y | 0)) put(x | 0, y | 0, 176, 158, 130);
      }
    }
  }
  if (kind === 'any') {
    const q = Math.round(N * 0.16);
    for (let y = 0; y < q; y++)
      for (let x = 0; x < q; x++)
        if (Math.hypot(q - x - 0.5, q - y - 0.5) > q)
          for (const [X, Y] of [
            [x, y],
            [N - 1 - x, y],
            [x, N - 1 - y],
            [N - 1 - x, N - 1 - y],
          ])
            g.clearRect(X, Y, 1, 1);
  }
  return c;
}
export function big(src, z) {
  const c = document.createElement('canvas'),
    g = c.getContext('2d');
  c.width = c.height = src.width * z;
  g.imageSmoothingEnabled = false;
  g.drawImage(src, 0, 0, c.width, c.height);
  return c;
}
export async function all() {
  await document.fonts.load('100px SWDisplay');
  return [
    ['icon-192.png', 64, 3, 'any'],
    ['icon-512.png', 64, 8, 'any'],
    ['maskable-192.png', 64, 3, 'maskable'],
    ['maskable-512.png', 64, 8, 'maskable'],
    ['mono-512.png', 64, 8, 'mono'],
    ['apple-touch-icon.png', 60, 3, 'maskable'],
    ['favicon-48.png', 48, 1, 'any'],
    ['favicon-32.png', 32, 1, 'any'],
  ].map(([n, N, z, k]) => [n, big(art(N, k), z).toDataURL('image/png')]);
}
