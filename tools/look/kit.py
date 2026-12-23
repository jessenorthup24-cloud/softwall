"""Tileable surfaces from nothing but noise and geometry. An image is 2 x 2 m, row 0 is the top. Colours are sRGB 0..1, heights are metres."""
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree

S = 1024  # drawn at this size, stored at half
PX = 2.0 / S
Y, X = np.mgrid[0:S, 0:S].astype(np.float32) / S  # 0..1


def rng(seed):
    return np.random.default_rng(seed)


def hexc(h):
    h = str(h).lstrip('#')
    if len(h) == 3:
        h = h[0] * 2 + h[1] * 2 + h[2] * 2
    return np.array([int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)


_f = np.fft.fftfreq(S) * S
FY, FX = np.meshgrid(_f, _f, indexing='ij')


def noise(r, lo=1, hi=64, beta=1.8, sx=1.0, sy=1.0):
    """Seamless noise, mean 0, deviation 1. lo..hi = waves per tile, beta = how fast fine detail fades, sx/sy stretch (3 = three times longer)"""
    q = np.hypot(FX * sx, FY * sy)
    a = np.where((q >= lo * 0.7) & (q <= hi * 1.3), np.maximum(q, 0.5) ** (-beta / 1.0), 0)
    w = np.fft.fft2(r.standard_normal((S, S)))
    x = np.real(np.fft.ifft2(w * a)).astype(np.float32)
    return (x - x.mean()) / (x.std() + 1e-9)


def blur(x, s):
    return gaussian_filter(x, s, mode='wrap')


def warp(img, dx, dy):
    """dx, dy in pixels"""
    yy, xx = np.mgrid[0:S, 0:S]
    c = [yy + dy, xx + dx]
    if img.ndim == 2:
        return map_coordinates(img, c, order=1, mode='grid-wrap').astype(np.float32)
    return np.stack([map_coordinates(img[..., k], c, order=1, mode='grid-wrap') for k in range(img.shape[2])], -1).astype(np.float32)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def cells(r, n, jitter=1.0, k=2, sx=1.0, sy=1.0):
    """n random points on the tile -> distances to the k nearest (in tile units) and the index of the nearest"""
    m = int(np.sqrt(n))
    g = (np.stack(np.meshgrid(np.arange(m), np.arange(m)), -1).reshape(-1, 2) + 0.5 + (r.random((m * m, 2)) - 0.5) * jitter) / m
    P = np.concatenate([g + [i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)])
    d, i = cKDTree(P * [sx, sy]).query(np.stack([X.ravel() * sx, Y.ravel() * sy], -1), k=k, workers=2)
    return d.reshape(S, S, k).astype(np.float32), (i[:, 0] % (m * m)).reshape(S, S), m * m


def mixc(a, b, t):
    return a + (b - a) * t[..., None]


def tint(c, x):
    """colour c with brightness 1 + x"""
    return c * (1 + x)[..., None]


def hsvary(rgb, dh, ds, dv):
    """cheap change of warmth, saturation, value; arrays of the image size"""
    l = rgb.mean(-1, keepdims=True)
    q = l + (rgb - l) * (1 + ds)[..., None]
    q = q * np.stack([1 + dh, np.ones_like(dh), 1 - dh], -1)
    return q * (1 + dv)[..., None]


# ---------------------------------------------------------------- layouts
def rows(ny, nx, shift, gap, r=None, jit=0.0, round_=0.0):
    """Bricks, tiles, boards: ny rows of nx, every row pushed by shift(row). -> distance to the joint (m), id, local u, local v (0..1)"""
    j = np.floor(Y * ny).astype(int)
    off = np.array([shift(i) for i in range(ny)], np.float32)[j]
    u = X * nx + off
    i = np.floor(u).astype(int) % nx
    fu, fv = u - np.floor(u), Y * ny - np.floor(Y * ny)
    w, h = 2.0 / nx, 2.0 / ny
    du, dv = np.minimum(fu, 1 - fu) * w, np.minimum(fv, 1 - fv) * h
    if round_:
        q = np.hypot(np.maximum(round_ - du, 0), np.maximum(round_ - dv, 0))
        d = np.where((du < round_) & (dv < round_), round_ - q, np.minimum(du, dv))
    else:
        d = np.minimum(du, dv)
    return (d - gap / 2).astype(np.float32), j * nx + i, fu.astype(np.float32), fv.astype(np.float32)


def boards(r, ny, gap, lens=(2, 3), joints=True):
    """Long boards along x with random butt joints -> distance to an edge, id, local u in metres, local v 0..1"""
    j = np.floor(Y * ny).astype(int)
    fv = Y * ny - j
    dv = np.minimum(fv, 1 - fv) * 2 / ny
    idm, du, um = np.zeros((S, S), int), np.full((S, S), 9.0, np.float32), np.zeros((S, S), np.float32)
    k = 0
    for q in range(ny):
        m = j == q
        n = int(r.integers(lens[0], lens[1] + 1)) if joints else 1
        c = np.sort((np.arange(n) + r.uniform(0.15, 0.85, n)) / n) if joints else np.array([r.random()])
        x = X[m]
        i = np.searchsorted(c, x) % n
        a, b = c[(i - 1) % n], c[i]
        L = (b - a) % 1.0
        L = np.where(L == 0, 1.0, L)
        l = (x - a) % 1.0
        idm[m] = k + i
        um[m] = l * 2
        if joints:
            du[m] = np.minimum(l, L - l) * 2
        k += n
    return np.minimum(du, dv).astype(np.float32) - gap / 2, idm, um, fv.astype(np.float32), k


def grain(r, idm, n, rings=22, wild=1.0, along='x', ny=8):
    """Wood: slow rings seen along the cut, fine pores, a knot here and there. Every board (idm) is cut from another place"""
    A, B = (X, Y) if along == 'x' else (Y, X)
    o = r.random((n, 3)).astype(np.float32)
    s = 7.0
    sx, sy = (s, 1.0) if along == 'x' else (1.0, s)
    w1, w2 = noise(r, 1, 14, 1.9, 1 / sx if along == 'x' else 1, 1), None
    lowx = noise(r, 1, 10, 1.7, *(5, 1) if along == 'x' else (1, 5))
    lowy = noise(r, 2, 30, 1.6, *(9, 1) if along == 'x' else (1, 9))
    v = B * ny * 0.5 + o[idm, 0] * 7 + (lowx * 0.10 + lowy * 0.03) * wild + o[idm, 1] * 0.2 * np.sin(2 * np.pi * (A + o[idm, 2]))
    x = v * rings
    ring = x - np.floor(x)
    late = smooth(0.30, 0.95, ring) * (1 - smooth(0.95, 1.0, ring))
    pores = noise(r, 60, 480, 0.35, *(26, 1) if along == 'x' else (1, 26))
    streak = noise(r, 8, 200, 0.9, *(30, 1) if along == 'x' else (1, 30))
    return late.astype(np.float32), pores, streak


def scatter(r, n, make):
    """n small stamps (make(r) -> small rgba/height arrays) dropped anywhere, wrapping round. returns nothing, make draws itself"""
    for _ in range(n):
        make(int(r.integers(S)), int(r.integers(S)))


def stamp(img, small, cx, cy, op):
    h, w = small.shape[:2]
    ys, xs = (np.arange(h) + cy - h // 2) % S, (np.arange(w) + cx - w // 2) % S
    img[np.ix_(ys, xs)] = op(img[np.ix_(ys, xs)], small)


def cracks(r, n, width=0.0016, wob=0.02, fine=1.0):
    """thin wandering cracks -> 0..1"""
    d, _, _ = cells(r, n, 1.0, 2)
    a, b = noise(r, 2, 40, 1.4) * wob * S, noise(r, 2, 40, 1.4) * wob * S
    e = warp(d[..., 1] - d[..., 0], a, b)
    return (1 - smooth(0, width * 2, e * 2)) * fine


def normals(h, k=1.0):
    """height in metres -> tangent normal x (right), y (up) in -1..1"""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * PX) * k
    dy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) / (2 * PX) * k
    l = np.sqrt(dx * dx + dy * dy + 1)
    return -dx / l, -dy / l


def cavity(h, s=6):
    """how much a point lies below what is around it, about -1..1"""
    q = blur(h, s) - h
    return q / (np.abs(q).max() + 1e-9)
