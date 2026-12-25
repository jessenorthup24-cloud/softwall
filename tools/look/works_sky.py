#!/usr/bin/env python3
"""The night sky over the Calloway Works, assets/works/sky.jpg: azimuth across, elevation -0.12..1.5 rad up. Broken low cloud, the town's sodium glow under it
in the south and west, the moon behind it in the north. Values are final screen colours. The disc of the moon itself is drawn by the game."""
import os
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

W, H, N = 3072, 768, 2048
EL0, EL1 = -0.12, 1.5
moon = np.array([-0.42, 0.62, -0.66])
moon /= np.linalg.norm(moon)
r = np.random.default_rng(23)


def fbm(beta, lo, hi, sx=1.0, sy=1.0):
    f = np.fft.fftfreq(N) * N
    fy, fx = np.meshgrid(f, f, indexing='ij')
    q = np.hypot(fx * sx, fy * sy)
    a = np.where((q >= lo) & (q <= hi), np.maximum(q, 0.5) ** -beta, 0)
    x = np.real(np.fft.ifft2(np.fft.fft2(r.standard_normal((N, N))) * a)).astype(np.float32)
    return (x - x.mean()) / x.std()


look = lambda t, u, v: map_coordinates(t, [(v % 1) * N, (u % 1) * N], order=1, mode='grid-wrap').astype(np.float32)
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
az = (np.arange(W) + 0.5) / W * 2 * np.pi
el = EL1 + (EL0 - EL1) * (np.arange(H) + 0.5) / H
AZ, EL = np.meshgrid(az, el)
D = np.stack([np.sin(AZ) * np.cos(EL), np.sin(EL), np.cos(AZ) * np.cos(EL)], -1).astype(np.float32)
cm = np.arccos(np.clip(D @ moon, -1, 1))
up = np.clip(D[..., 1], 0, 1)
C = lambda *a: np.array(a, np.float32) / 255
mix = lambda a, b, t: a + (b - a) * t[..., None]
full = lambda c: np.broadcast_to(c, D.shape)
# where the town is: south, a second glow in the west
town = 0.62 * (0.5 + 0.5 * np.cos(AZ - 0.15)) ** 1.6 + 0.30 * (0.5 + 0.5 * np.cos(AZ + 1.75)) ** 3 + 0.16
q = mix(full(C(17, 21, 30)), full(C(8, 11, 19)), sm(0.05, 0.8, up))
q = q + (np.exp(-up * 6.5) * town)[..., None] * C(74, 47, 26)
# stars in the gaps
s = np.zeros((H, W), np.float32)
for _ in range(1500):
    e = r.uniform(0.15, 1.45)
    if r.random() > np.cos(e) + 0.12:
        continue
    y, x = int((EL1 - e) / (EL1 - EL0) * H), int(r.integers(W))
    s[y, x] = r.uniform(0.15, 1) ** 3
s = gaussian_filter(s, 0.7, mode=('nearest', 'wrap')) * 4.2
q = q + (s * sm(0.12, 0.5, up))[..., None] * C(170, 180, 200)
q = q + np.exp(-((cm / 0.09) ** 2))[..., None] * C(60, 70, 86) + np.exp(-cm / 0.30)[..., None] * C(30, 36, 46)
b1, b2, band = fbm(1.72, 2, 520), fbm(1.15, 6, 760), fbm(2.0, 1, 5)


def deck(height, scale, tex, k, cover, soft, alpha, under, edge):
    global q
    t = height / np.maximum(D[..., 1] + 0.05, 0.02)
    u, v = D[..., 0] * t * scale, D[..., 2] * t * scale
    d = look(tex, u, v) * 0.85 + look(band, u, v) * 0.5 + k * look(b2, u * 3.1, v * 3.1)
    m = sm(cover, cover + soft, d)
    base = full(C(20, 23, 31)) * 1.0
    c = base + ((0.30 + 0.70 * np.exp(-up * 3.2)) * town * (0.75 + 0.35 * np.clip(d, -1, 1.6)))[..., None] * under
    thin = np.exp(-m * 1.9)
    c = c + (np.exp(-((cm / 0.42) ** 2)) * (0.25 + 1.0 * thin))[..., None] * edge
    c = mix(q, c, 0.35 + 0.65 * sm(0.0, 0.14, D[..., 1]))
    q = mix(q, c, m * alpha * sm(-0.01, 0.05, D[..., 1]))


deck(1.0, 0.13, fbm(1.6, 2, 600, 0.5, 1.8), 0.12, 0.2, 2.4, 0.55, C(38, 28, 20), C(64, 74, 92))
deck(1.0, 0.18, b1, 0.14, -0.62, 1.7, 0.95, C(66, 45, 28), C(92, 104, 124))
q = mix(q, full(C(30, 24, 21)) * (0.6 + 0.6 * town)[..., None], sm(0.025, -0.02, D[..., 1]))
q = q + r.normal(0, 0.0055, D.shape[:2])[..., None]
im = Image.fromarray((np.clip(q, 0, 1) * 255 + 0.5).astype('u1')).resize((2048, 512), Image.LANCZOS)
f = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'works', 'sky.jpg')
im.save(f, quality=90, subsampling=0)
print(os.path.getsize(f) // 1024, 'KB')
im.point(lambda v: min(255, v * 3)).resize((1024, 256)).save('/tmp/sky3x.jpg')
