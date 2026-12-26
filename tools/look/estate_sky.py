#!/usr/bin/env python3
"""The sky over Villa Dorada, assets/estate/sky.jpg: azimuth across, elevation -0.12..1.5 rad up. The sun touches the sea in the north-west; gold and rose
above it, violet over the house, the first stars in the south-east. Values are final screen colours. The disc of the sun is drawn by the game."""
import os
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

W, H, N = 3072, 768, 2048
EL0, EL1 = -0.12, 1.5
sun = np.array([-0.52, 0.10, -0.85])
sun /= np.linalg.norm(sun)
r = np.random.default_rng(41)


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
c = np.clip(D @ sun, -1, 1)
ang = np.arccos(c)
flat = np.arccos(np.clip((D[..., 0] * sun[0] + D[..., 2] * sun[2]) / (np.hypot(D[..., 0], D[..., 2]) + 1e-6) / np.hypot(sun[0], sun[2]), -1, 1))
C = lambda *a: np.array(a, np.float32) / 255
mix = lambda a, b, t: a + (b - a) * np.clip(t, 0, 1)[..., None]
up = np.clip(D[..., 1], 0, 1)
west = np.exp(-((flat / 1.15) ** 2))  # 1 towards the sun


def ramp(stops, x):
    q = np.zeros(D.shape, np.float32) + stops[0][1]
    for (a, _), (b, cb) in zip(stops, stops[1:]):
        q = mix(q, np.broadcast_to(cb, D.shape), sm(a, b, x))
    return q


hot = ramp([(0, C(255, 178, 84)), (0.05, C(255, 158, 82)), (0.14, C(236, 112, 86)), (0.27, C(174, 80, 108)), (0.45, C(96, 66, 118)), (0.75, C(48, 52, 100)), (1.0, C(34, 42, 86))], up)
cold = ramp([(0, C(118, 84, 108)), (0.08, C(110, 80, 114)), (0.2, C(76, 68, 112)), (0.42, C(46, 52, 98)), (0.75, C(30, 38, 80)), (1.0, C(26, 34, 74))], up)
q = mix(cold, hot, west)
s = np.zeros((H, W), np.float32)
for _ in range(900):
    e = r.uniform(0.35, 1.45)
    if r.random() > np.cos(e) + 0.12:
        continue
    y, x = int((EL1 - e) / (EL1 - EL0) * H), int(r.integers(W))
    s[y, x] = r.uniform(0.1, 1) ** 3
s = gaussian_filter(s, 0.7, mode=('nearest', 'wrap')) * 4
q = q + (s * sm(0.3, 0.8, up) * (1 - west * 0.9))[..., None] * C(190, 190, 215)
q = q + np.exp(-((ang / 0.22) ** 1.4))[..., None] * C(120, 84, 34) + np.exp(-ang / 0.6)[..., None] * C(40, 22, 10)
b1, b2, band = fbm(1.7, 2, 600), fbm(1.15, 6, 760), fbm(2.0, 1, 5)


def deck(height, scale, tex, k, cover, soft, alpha, turn=0.0, stretch=1.0):
    """clouds on a sheet far above: lit from below by the sun on the horizon"""
    global q
    t = height / np.maximum(D[..., 1] + 0.04, 0.02)
    x, z = D[..., 0] * t * scale, D[..., 2] * t * scale
    u, v = x * np.cos(turn) + z * np.sin(turn), (-x * np.sin(turn) + z * np.cos(turn)) * stretch
    f = lambda u, v: look(tex, u, v) * 0.85 + look(band, u * 0.7, v * 0.7) * 0.55 + k * look(b2, u * 3.1, v * 3.1)
    d = f(u, v)
    # brighter where the cloud is thinner on the sun's side
    su, sv = sun[0] * np.cos(turn) + sun[2] * np.sin(turn), (-sun[0] * np.sin(turn) + sun[2] * np.cos(turn)) * stretch
    edge = np.clip(d - f(u + su * 0.010, v + sv * 0.010), -1.2, 1.2)
    m = sm(cover, cover + soft, d)
    lit = mix(np.broadcast_to(C(92, 62, 98), D.shape), np.broadcast_to(C(255, 128, 78), D.shape), west * sm(0.75, 0.05, up) * 1.05)
    lit = mix(lit, np.broadcast_to(C(214, 96, 112), D.shape), west * sm(0.12, 0.45, up) * 0.8)
    dark = mix(np.broadcast_to(C(44, 42, 76), D.shape), np.broadcast_to(C(98, 52, 82), D.shape), west)
    g = np.clip(0.42 + edge * 1.0 - (m - 0.5) * 0.25, 0, 1)
    c = mix(dark, lit, g)
    c = c + (np.exp(-ang / 0.35) * (1 - m * 0.4))[..., None] * C(110, 78, 40)
    q = mix(q, c, m * alpha * sm(0.0, 0.07, D[..., 1]))


deck(1.0, 0.10, fbm(1.7, 2, 600, 0.6, 2.2), 0.10, 0.15, 1.9, 0.62, 0.5, 1.6)
deck(1.0, 0.15, b1, 0.13, 0.45, 1.3, 0.90, 0.9, 1.5)
q = mix(q, np.broadcast_to(C(150, 86, 70), D.shape) * (0.45 + 0.8 * west)[..., None], sm(0.012, -0.03, D[..., 1]) * 0.8)
q = q + r.normal(0, 0.0045, D.shape[:2])[..., None]
im = Image.fromarray((np.clip(q, 0, 1) * 255 + 0.5).astype('u1')).resize((2048, 512), Image.LANCZOS)
f = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'estate', 'sky.jpg')
im.save(f, quality=90, subsampling=0)
print(os.path.getsize(f) // 1024, 'KB')
