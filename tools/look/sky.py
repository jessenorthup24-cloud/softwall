#!/usr/bin/env python3
"""The evening sky, assets/house/sky.jpg: azimuth across, elevation -0.12..1.5 rad up. Air, two decks of cloud lit from the low sun, haze. Values are final screen colours."""
import os
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

W, H = 3072, 768
EL0, EL1 = -0.12, 1.5
sun = np.array([-0.74, 0.37, 0.56])
sun /= np.linalg.norm(sun)
r = np.random.default_rng(11)
N = 2048


def fbm(beta, lo, hi, sx=1.0, sy=1.0):
    f = np.fft.fftfreq(N) * N
    fy, fx = np.meshgrid(f, f, indexing='ij')
    q = np.hypot(fx * sx, fy * sy)
    a = np.where((q >= lo) & (q <= hi), np.maximum(q, 0.5) ** -beta, 0)
    x = np.real(np.fft.ifft2(np.fft.fft2(r.standard_normal((N, N))) * a)).astype(np.float32)
    return (x - x.mean()) / x.std()


def look(t, u, v):
    return map_coordinates(t, [(v % 1) * N, (u % 1) * N], order=1, mode='grid-wrap').astype(np.float32)


sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
az = (np.arange(W) + 0.5) / W * 2 * np.pi
el = EL1 + (EL0 - EL1) * (np.arange(H) + 0.5) / H
AZ, EL = np.meshgrid(az, el)
D = np.stack([np.sin(AZ) * np.cos(EL), np.sin(EL), np.cos(AZ) * np.cos(EL)], -1).astype(np.float32)
cs = np.clip(D @ sun, -1, 1)
up = np.clip(D[..., 1], 0, 1)
C = lambda *a: np.array(a, np.float32) / 255
mix = lambda a, b, t: a + (b - a) * t[..., None]
# clear air: blue-grey above, straw and rose towards the horizon, warmer round the sun, a dusky band opposite
warm = 0.5 + 0.5 * cs
q = mix(np.broadcast_to(C(196, 178, 158), D.shape), np.broadcast_to(C(118, 136, 158), D.shape), sm(0.0, 0.42, up))
q = mix(q, np.broadcast_to(C(74, 98, 132), D.shape), sm(0.30, 1.0, up))
q = mix(q, np.broadcast_to(C(232, 188, 138), D.shape), (warm**3) * np.exp(-up * 4.2) * 0.85)
q = mix(q, np.broadcast_to(C(150, 142, 156), D.shape), (1 - warm) ** 2 * np.exp(-up * 7) * 0.7)
q = q + np.exp(-(np.arccos(cs) / 0.22) ** 2)[..., None] * C(70, 48, 22) + np.exp(-(np.arccos(cs) / 0.62) ** 2)[..., None] * C(34, 22, 8)


def deck(height, scale, tex, detail, cover, soft, thick, col_lit, col_dark, alpha):
    """a sheet of cloud: seen flat overhead, squeezed at the horizon; lit where it is thinner towards the sun"""
    global q
    t = height / np.maximum(D[..., 1] + 0.045, 0.02)
    u, v = D[..., 0] * t * scale, D[..., 2] * t * scale
    d = look(tex, u, v) + detail[0] * look(detail[1], u * 3.1, v * 3.1)
    m = sm(cover, cover + soft, d)
    s = 0.012
    e = 0
    for k in (1, 2.2, 4):
        w = look(tex, u + sun[0] * s * k, v + sun[2] * s * k) + detail[0] * look(detail[1], (u + sun[0] * s * k) * 3.1, (v + sun[2] * s * k) * 3.1)
        e = e + sm(cover, cover + soft * 1.6, w)
    lit = np.exp(-e / 3 * thick) * 1.15 + 0.30 * np.exp(-m * 2.2)
    lit = np.clip(lit * (0.72 + 0.55 * warm**2), 0, 1.15)
    c = mix(np.broadcast_to(col_dark, D.shape), np.broadcast_to(col_lit, D.shape), lit)
    c = c + (np.exp(-(np.arccos(cs) / 0.35) ** 2) * (1 - m))[..., None] * C(60, 40, 16)
    fade = sm(0.015, 0.16, D[..., 1])
    c = mix(q, c, 0.30 + 0.70 * fade)  # far cloud sinks into the haze
    q = mix(q, c, m * alpha * sm(0.0, 0.05, D[..., 1]))


b1, b2 = fbm(1.75, 2, 500), fbm(1.2, 6, 700)
ci = fbm(1.55, 2, 600, 0.35, 2.2)
band = fbm(2.0, 1, 5)
deck(1.0, 0.11, ci * 0.8 + band * 0.5, (0.12, b2), 0.35, 2.6, 0.5, C(222, 196, 172), C(140, 138, 150), 0.62)
deck(1.0, 0.16, b1 * 0.85 + band * 0.55, (0.13, b2), 0.55, 1.35, 1.7, C(238, 206, 168), C(104, 102, 116), 0.92)
q = mix(q, np.broadcast_to(C(172, 156, 144), D.shape), sm(0.02, -0.02, D[..., 1]))
q = q + r.normal(0, 0.006, D.shape)
im = Image.fromarray((np.clip(q, 0, 1) * 255).astype('u1')).resize((2048, 512), Image.LANCZOS)
f = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'house', 'sky.jpg')
im.save(f, quality=88)
print(os.path.getsize(f) // 1024, 'KB')
