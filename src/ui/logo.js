import { rng } from '../core/ctx.js';
// SOFTWALL wordmark: letters cut from drywall, shot through. Drawn on a coarse pixel grid and scaled with nearest-neighbour.
export function drawLogo(c) {
  const W = 268,
    H = 74,
    g = c.getContext('2d', { willReadFrequently: true }),
    r = rng(11);
  c.width = W;
  c.height = H;
  const L = document.createElement('canvas');
  L.width = W;
  L.height = H;
  const l = L.getContext('2d', { willReadFrequently: true });
  l.font = "66px SWDisplay,Impact,'Arial Narrow',sans-serif";
  l.textBaseline = 'alphabetic';
  const m = l.measureText('SOFTWALL').width;
  l.setTransform((W - 8) / m, 0, 0, 1, 2, 0);
  l.fillStyle = '#fff';
  l.fillText('SOFTWALL', 0, 65);
  l.setTransform(1, 0, 0, 1, 0, 0);
  const a = l.getImageData(0, 0, W, H).data,
    on = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) on[i] = a[i * 4 + 3] > 110 ? 1 : 0;
  // holes: x, y, radius
  const holes = [
      [141, 24, 8.5],
      [184, 52, 4],
      [33, 40, 3],
      [60, 16, 2.6],
      [221, 30, 3.4],
      [96, 44, 2.6],
      [250, 56, 5.5],
      [150, 54, 2.4],
      [12, 58, 2.6],
    ],
    hole = new Float32Array(W * H).fill(9);
  for (const [hx, hy, hr] of holes) {
    const j = Array.from({ length: 11 }, () => 0.72 + r() * 0.6);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const dx = x - hx,
          dy = y - hy,
          d = Math.hypot(dx, dy),
          t = ((Math.atan2(dy, dx) / 6.2832 + 1) % 1) * 11,
          k = t | 0,
          f = t - k,
          rr = hr * (j[k] * (1 - f) + j[(k + 1) % 11] * f);
        hole[y * W + x] = Math.min(hole[y * W + x], d - rr);
      }
  }
  const im = g.createImageData(W, H),
    D = im.data,
    put = (i, R, G, B, A = 255) => {
      i *= 4;
      D[i] = R;
      D[i + 1] = G;
      D[i + 2] = B;
      D[i + 3] = A;
    },
    at = (x, y) => x >= 0 && y >= 0 && x < W && y < H && on[y * W + x] && hole[y * W + x] > 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (at(x, y)) {
        const n = r(),
          ho = hole[i];
        let v = 238 - y * 0.42 + (n - 0.5) * 9;
        if (n > 0.985) v -= 26;
        if (!at(x, y - 1)) v += 14;
        let R = v,
          G = v - 8,
          B = v - 25;
        if (ho < 1.6) {
          R = 206;
          G = 196;
          B = 178;
        } else if (ho < 2.8 && n > 0.5) {
          R -= 20;
          G -= 22;
          B -= 24;
        }
        if (!at(x - 1, y) && ho > 2) {
          R -= 12;
          G -= 12;
          B -= 10;
        }
        put(i, R, G, B);
      } else if (on[i] && hole[i] <= 0) {
        if (hole[i] > -1.3) put(i, 150, 128, 98);
        else put(i, 255, 122 - (y & 1) * 10, 20);
      } else {
        let d = 0;
        for (let k = 1; k <= 4; k++)
          if (at(x - k, y - k)) {
            d = k;
            break;
          }
        if (d) d < 3 ? put(i, 120, 92, 62) : put(i, 40, 28, 20, 235);
      }
    }
  for (const [hx, hy, hr] of holes.slice(0, 7))
    for (let k = 0; k < hr * 2.2; k++) {
      const t = r() * 6.28,
        d = hr * (1.1 + r() * 1.5);
      let x = hx + Math.cos(t) * hr,
        y = hy + Math.sin(t) * hr;
      for (let s = 0; s < d; s++) {
        x += Math.cos(t) + (r() - 0.5) * 0.9;
        y += Math.sin(t) + (r() - 0.5) * 0.9;
        const X = x | 0,
          Y = y | 0;
        if (k < hr * 0.8 && at(X, Y)) {
          const q = (Y * W + X) * 4;
          D[q] *= 0.72;
          D[q + 1] *= 0.7;
          D[q + 2] *= 0.66;
        }
      }
    }
  g.putImageData(im, 0, 0);
}
