"""One function per material layer of src/house/layers.js: returns colour (sRGB) and height (m)."""
from kit import *

L = {}


def layer(*names):
    def w(f):
        for n in names:
            L[n] = f
        return f

    return w


def dirt(r, k=1.0):
    """slow uneven dirt and fade every surface has, 0 = none"""
    return (noise(r, 2, 8, 1.3) * 0.35 + noise(r, 5, 40, 1.4) * 0.45) * k


# ================================================================ painted and papered walls
def painted(r, c, wear=1.0, rough=0.00022):
    """roller stipple over a wall that is never quite flat, scuffs, hairlines"""
    orange = noise(r, 90, 420, 0.7)
    trowel = noise(r, 2, 26, 1.7)
    h = orange * rough * 0.55 + trowel * 0.0005
    q = tint(c, dirt(r) * 0.028 * wear + orange * 0.012 + trowel * 0.012)
    q = hsvary(q, noise(r, 1, 5, 1.4) * 0.010, noise(r, 1, 6, 1.4) * 0.05, 0 * h)
    m = np.zeros((S, S), np.float32)
    for _ in range(int(9 * wear)):  # scuffs
        cx, cy, a, l = r.random(), r.random(), r.normal(0, 0.5), r.uniform(0.01, 0.05)
        dx, dy = (X - cx + 0.5) % 1 - 0.5, (Y - cy + 0.5) % 1 - 0.5
        u, v = dx * np.cos(a) + dy * np.sin(a), -dx * np.sin(a) + dy * np.cos(a)
        m += np.exp(-((v / 0.0011) ** 2)) * smooth(l, l * 0.5, np.abs(u)) * r.uniform(0.3, 1)
    q = mixc(q, q * 0.72, np.clip(m, 0, 1) * 0.5)
    k = cracks(r, 9, 0.0006, 0.03) * smooth(0.6, 1.8, noise(r, 1, 5, 1.2))
    return mixc(q, q * 0.55, k * 0.6), h - k * 0.0006


for n, c in dict(paint_sand='#c3ad83', paint_terracotta='#a5624a', paint_teal='#4c7672', paint_lilac='#9689a3', paint_olive='#83865c', paint_slate='#75838f', paint_butter='#cdb67c').items():
    L[n] = lambda r, c=c: painted(r, hexc(c))


@layer('plaster')
def _(r):
    c, h = painted(r, hexc('#cfc5b2'), 1.3, 0.0002)
    return c, h + noise(r, 4, 60, 1.6) * 0.0005


@layer('ceiling')
def _(r):
    c, h = painted(r, hexc('#d3ccbd'), 0.3, 0.0003)
    n = blur(noise(r, 80, 300, 0.2), 0.8)
    b = smooth(0.3, 1.4, n)
    return tint(c, b * 0.035), h + b * 0.0008


def paper(r, base, ink, m, emb=0.00025):
    """printed paper: matt ground with a fibre, ink a little thicker, seams every half metre, faded and rubbed"""
    fib = noise(r, 60, 460, 0.4)
    wear = np.clip(0.93 + 0.10 * noise(r, 2, 90, 1.3), 0.55, 1)
    q = tint(hexc(base), fib * 0.012 + dirt(r) * 0.035)
    h = noise(r, 2, 20, 1.7) * 0.0004 + fib * 0.00005
    for (col, mask) in zip(ink, m):
        k = np.clip(blur(mask.astype(np.float32), 0.7), 0, 1) * wear
        q = mixc(q, tint(hexc(col), fib * 0.02 + dirt(r) * 0.03), k)
        h = h + k * emb
    s = np.abs((X * 4 + 0.03) % 1 - 0.5)
    seam = smooth(0.4992, 0.5, s) * 0.35
    return q * (1 - seam * 0.5)[..., None], h - seam * 0.0003


def leafshape(u, v, l, w):
    """1 inside a leaf that starts at 0,0 and points to +u"""
    t = u / l
    return (t > 0) & (t < 1) & (np.abs(v) < w * np.sin(np.pi * np.clip(t, 0, 1) ** 0.8))


def rot(u, v, a):
    return u * np.cos(a) + v * np.sin(a), -u * np.sin(a) + v * np.cos(a)


@layer('wallpaper_green')
def _(r):
    n = 4
    u, v = (X * n) % 1, (Y * 2) % 1
    cx = 0.5 + 0.20 * np.sin(2 * np.pi * v)
    stem = np.abs(u - cx) < 0.014
    a, b = np.zeros_like(stem), np.zeros_like(stem)
    fl, ce = np.zeros_like(stem), np.zeros_like(stem)
    for i in range(6):
        t = (i + 0.5) / 6
        px, s = 0.5 + 0.20 * np.sin(2 * np.pi * t), 1 if i % 2 else -1
        U, V = u - px, ((v - t + 0.5) % 1 - 0.5) * n / 2
        for da, l in ((0.5, 0.19), (-0.35, 0.15)):
            q = rot(U, V, (0 if s > 0 else np.pi) + da * s)
            le = leafshape(q[0], q[1], l, 0.042)
            a |= le
            b |= le & (np.abs(q[1]) < 0.0045)
        if i % 2 == 0:
            fx, fy = U + s * 0.16, V + 0.10
            R, A = np.hypot(fx, fy), np.arctan2(fy, fx)
            fl |= R < 0.050 * (0.72 + 0.28 * np.cos(5 * A))
            ce |= R < 0.014
    return paper(r, '#7d8d72', ['#5d7356', '#66805c', '#8c9f7c', '#c9bc93', '#a98a4d'], [stem, a, b, fl, ce])


@layer('wallpaper_rose')
def _(r):
    nx, ny = 4, 2
    m, d, o = [np.zeros((S, S), bool) for _i in range(3)]
    for sh in (0, 0.5):
        u, v = ((X * nx + sh) % 1 - 0.5), ((Y * ny + sh) % 1 - 0.5) * nx / ny
        R, A = np.hypot(u, v), np.arctan2(v, u)
        ogee = np.abs(np.abs(u) - 0.5 * np.cos(np.pi * v / 2.0) ** 2)
        o |= (ogee < 0.012) if sh == 0 else False
        for i in range(7):
            q = rot(u, v + 0.05, -np.pi / 2 + (i - 3) * 0.46)
            m |= leafshape(q[0], q[1], 0.30 - abs(i - 3) * 0.035, 0.036)
        for i in range(3):
            q = rot(u, v - 0.06, np.pi / 2 + (i - 1) * 0.6)
            m |= leafshape(q[0], q[1], 0.17, 0.026)
        d |= R < 0.03
    return paper(r, '#94615a', ['#a97a6c', '#b98f7d', '#7c4a47'], [o, m, d], 0.0004)


@layer('wallpaper_stripe')
def _(r):
    u = (X * 4) % 1
    a = (u > 0.10) & (u < 0.40)
    e = (np.abs(u - 0.085) < 0.008) | (np.abs(u - 0.415) < 0.008)
    f = (np.abs(u - 0.16) < 0.004) | (np.abs(u - 0.34) < 0.004)
    U, V = u - 0.70, (Y * 8 % 1 - 0.5) / 2
    R, A = np.hypot(U, V), np.arctan2(V, U)
    p = R < 0.045 * (0.62 + 0.38 * np.cos(4 * A))
    return paper(r, '#c2b695', ['#7f9190', '#a48f58', '#97a6a2', '#a39367'], [a, e, f, p])


@layer('wallpaper_kids')
def _(r):
    st, cl = np.zeros((S, S), bool), np.zeros((S, S), bool)
    for i in range(26):
        cx, cy, k = r.random(), r.random(), r.uniform(0.008, 0.016)
        U, V = (X - cx + 0.5) % 1 - 0.5, (Y - cy + 0.5) % 1 - 0.5
        R, A = np.hypot(U, V), np.arctan2(V, U) + r.random() * 6
        st |= R < k * (0.62 + 0.38 * np.cos(5 * A))
    for i in range(6):
        cx, cy = ((i % 3) + r.uniform(0.3, 0.7)) / 3, ((i // 3) + r.uniform(0.3, 0.7)) / 2
        for q in range(5):
            U, V = (X - cx - (q - 2) * 0.018 + 0.5) % 1 - 0.5, (Y - cy + 0.012 * np.cos((q - 2) * 0.8) + 0.5) % 1 - 0.5
            cl |= (np.hypot(U, V) < 0.021 - abs(q - 2) * 0.004) & (V < 0.010)
    return paper(r, '#6d8aa5', ['#d8cfae', '#d5d9d8'], [st, cl])


# ================================================================ wood
def wood(r, ny, gap, col, late, lens=(2, 3), joints=True, rings=20, bevel=0.002, vary=0.12, along='x', pore=0.05, contrast=0.55, wild=1.0, groove=0.35, knots=0, depth=0.0022):
    d, i, u, v, n = boards(r, ny, gap, lens, joints)
    g, p, st = grain(r, i, n, rings, wild, 'x', ny)
    a = r.normal(0, 1, (n, 3)).astype(np.float32)
    fine = noise(r, 60, 470, 0.5, 24, 1)
    q = mixc(np.broadcast_to(hexc(col), (S, S, 3)), np.broadcast_to(hexc(late), (S, S, 3)), np.clip(blur(g, 1.6) * contrast * (0.62 + 0.25 * st) + st * 0.13 + fine * 0.07 + 0.12, 0, 1))
    q = hsvary(q, a[i, 0] * 0.035, a[i, 1] * 0.08, a[i, 2] * vary + st * 0.05 - np.clip(p - 0.9, 0, 2) * pore)
    h = -np.clip(p - 0.8, 0, 2) * 0.00012 - g * 0.00010 + a[i, 0] * 0.0002
    for _i in range(knots):
        cx, cy, k = r.random(), (r.integers(ny) + r.uniform(0.3, 0.7)) / ny, r.uniform(0.004, 0.009)
        U, V = (X - cx + 0.5) % 1 - 0.5, (Y - cy + 0.5) % 1 - 0.5
        R = np.hypot(U * 0.75, V) + noise(r, 4, 40, 1.4) * 0.0006
        q = mixc(q, hexc(late) * (0.42 + 0.25 * np.sin(R / k * 9)[..., None]), smooth(k * 1.5, k * 0.8, R) * 0.85)
    e = smooth(0, bevel, d)
    q = q * (groove + (1 - groove) * smooth(-gap * 0.3, bevel * 0.6, d))[..., None]
    h = h + e * depth
    if along == 'y':
        q, h = np.rot90(q, 1).copy(), np.rot90(h, 1).copy()
    return q, h


def aged(r, q, k):
    return tint(q, dirt(r) * k)


@layer('wood_floor')
def _(r):
    q, h = wood(r, 16, 0.0010, '#a27748', '#74502c', (1, 2), rings=9, bevel=0.0012, vary=0.10, contrast=0.6, groove=0.45, depth=0.0006)
    return aged(r, q, 0.05), h


@layer('wood_panel')
def _(r):
    q, h = wood(r, 16, 0.004, '#80603c', '#553a21', joints=False, rings=8, bevel=0.006, vary=0.07, along='y', knots=5, groove=0.3, depth=0.004)
    return aged(r, q, 0.06), h


@layer('deck')
def _(r):
    q, h = wood(r, 14, 0.007, '#82705c', '#5b4c3d', (1, 2), rings=10, bevel=0.004, vary=0.09, knots=4, groove=0.10, depth=0.012)
    q = hsvary(q, 0 * h - 0.01, 0 * h - 0.25, dirt(r) * 0.08)
    return q, h + noise(r, 20, 300, 0.7, 22, 1) * 0.00035


@layer('boards')
def _(r):
    q, h = wood(r, 10, 0.010, '#a98455', '#7b5933', (1, 2), rings=8, bevel=0.004, vary=0.12, knots=9, groove=0.12, depth=0.012)
    for j in range(10):  # nails
        for cx in (0.05, 0.45, 0.55, 0.95):
            for o in (0.28, 0.72):
                R = np.hypot((X - cx + 0.5) % 1 - 0.5, (Y - (j + o) / 10 + 0.5) % 1 - 0.5) * 2
                q = mixc(q, np.broadcast_to(hexc('#5d5a55'), q.shape), smooth(0.0046, 0.0034, R))
                q = mixc(q, q * 0.6, np.exp(-((R - 0.0055) ** 2) / 1.5e-6) * 0.7)
    return aged(r, q, 0.05), h


@layer('stud')
def _(r):
    q, h = wood(r, 8, 0.001, '#c0a071', '#9a7746', joints=False, rings=6, bevel=0.002, vary=0.07, along='y', knots=7, groove=0.5)
    return aged(r, q, 0.04), h


@layer('rafter')
def _(r):
    q, h = wood(r, 8, 0.002, '#8a6b45', '#5f4529', joints=False, rings=7, bevel=0.003, vary=0.10, knots=7, groove=0.3)
    return aged(r, q, 0.07), h


def slab(r, c, l, rings, vary=0.03, contrast=0.5):
    """furniture wood: no boards, one veneer"""
    q, h = wood(r, 1, 0.0, c, l, joints=False, rings=rings, bevel=1e-6, vary=vary, contrast=contrast, groove=1.0, depth=0.0)
    return aged(r, q, 0.035), h * 0.5


L['wood_dark'] = lambda r: slab(r, '#573824', '#37200f', 40)
L['wood_light'] = lambda r: slab(r, '#a88255', '#805c34', 36)


@layer('wood_white')
def _(r):
    b = noise(r, 60, 420, 0.5, 14, 1)
    q = tint(hexc('#d2cbbb'), b * 0.012 + dirt(r) * 0.03)
    chip = smooth(2.1, 2.5, noise(r, 6, 120, 1.0))
    return mixc(q, np.broadcast_to(hexc('#a99a80'), q.shape), chip * 0.5), b * 0.00008 - chip * 0.0003


@layer('siding')
def _(r):
    n = 12
    j = np.floor(Y * n).astype(int)
    f = Y * n - j  # 0 at the top of a board: it leans out towards its lower edge
    b = noise(r, 40, 460, 0.6, 26, 1)
    a = r.normal(0, 1, (n, 2)).astype(np.float32)
    q = tint(hexc('#cdc4b1'), a[j, 0] * 0.018 + b * 0.016 + dirt(r) * 0.045)
    run = np.clip(noise(r, 8, 90, 0.8, 1, 16), 0, 3) * smooth(0.0, 0.5, f)
    q = mixc(q, np.broadcast_to(hexc('#8e8676'), q.shape), run * 0.07)
    q = q * (1 - 0.62 * np.exp(-f * 2 / n / 0.0045) - 0.12 * np.exp(-f * 2 / n / 0.022))[..., None]  # shadow under the board above
    joint = np.zeros((S, S), np.float32)
    for k in range(n):
        joint = np.maximum(joint, (j == k) * np.exp(-(((X - r.random() + 0.5) % 1 - 0.5) * 2 / 0.0014) ** 2))
    chip = smooth(1.9, 2.3, noise(r, 5, 130, 1.05)) * smooth(0.4, 1, f)
    q = mixc(q * (1 - 0.5 * joint)[..., None], np.broadcast_to(hexc('#8f7a5e'), q.shape), chip * 0.75)
    return q, f * 0.012 + b * 0.00010 - joint * 0.001 - chip * 0.0004


@layer('garage_door')
def _(r):
    nx, ny = 4, 4
    u, v = X * nx % 1, Y * ny % 1
    b = noise(r, 60, 460, 0.6, 16, 1)
    U, V = np.minimum(u, 1 - u) * 2 / nx, np.minimum(v, 1 - v) * 2 / ny
    d = np.minimum(U - 0.055, V - 0.075)
    pan = smooth(0, 0.014, d) - smooth(0.022, 0.040, d) * 0.85
    seam = smooth(0.004, 0.0015, V)
    q = tint(hexc('#c9c0ad'), b * 0.010 + dirt(r) * 0.05)
    q = q * (1 - 0.18 * pan - 0.65 * seam)[..., None]
    q = mixc(q, np.broadcast_to(hexc('#84796a'), q.shape), np.clip(noise(r, 3, 60, 1.2), 0, 3) * smooth(0.72, 1, Y) * 0.16)
    return q, -pan * 0.006 - seam * 0.006 + b * 0.00008


# ================================================================ masonry and stone
@layer('brick')
def _(r):
    nx, ny = 9, 26
    wob = noise(r, 6, 60, 1.3)
    d, i, u, v = rows(ny, nx, lambda k: 0.5 * (k % 2) + 0.03 * np.sin(k * 7.3), 0.010, round_=0.003)
    d = d + wob * 0.0008
    a = r.normal(0, 1, (nx * ny, 4)).astype(np.float32)
    P = [hexc(c) for c in ('#8f4f3a', '#9c5a41', '#7d4233', '#a5664b', '#6c3a30')]
    pick = np.stack(P)[r.choice(5, nx * ny, p=[0.32, 0.28, 0.2, 0.12, 0.08])]
    face = noise(r, 20, 460, 0.75)
    pits = smooth(1.5, 2.6, noise(r, 60, 420, 0.4))
    q = hsvary(pick[i], a[i, 0] * 0.02, a[i, 1] * 0.10, a[i, 2] * 0.07 + face * 0.055 + noise(r, 6, 50, 1.2) * 0.05 - pits * 0.22)
    sand = noise(r, 80, 480, 0.3)
    mort = tint(hexc('#9d9484'), sand * 0.06 + dirt(r) * 0.08)
    k = smooth(-0.0012, 0.0014, d)
    q = mixc(mort * 0.86, q, k)
    lime = np.clip(noise(r, 2, 40, 1.3) - 1.0, 0, 2) * 0.16
    q = mixc(q, np.broadcast_to(hexc('#b7aa98'), q.shape), lime)
    q = tint(q, dirt(r) * 0.06)
    h = smooth(-0.001, 0.004, d) * 0.0065 + (a[i, 3] * 0.0007 + face * 0.0003 - pits * 0.0009) * k + sand * 0.0003 * (1 - k)
    return q, h


@layer('brick_core')
def _(r):
    """inside of a broken wall: torn clay, crumbs, smears of mortar"""
    a, b = noise(r, 3, 160, 1.05), noise(r, 40, 480, 0.55)
    d, i, n = cells(r, 1500, 1.0, 2, 1.0, 1.7)
    lv = r.random(n).astype(np.float32)[i]
    e = smooth(0, 0.004, warp(d[..., 1] - d[..., 0], b * 3, a * 3))
    q = tint(hexc('#8a4c38'), a * 0.10 + b * 0.11 + (lv - 0.5) * 0.30) * (0.70 + 0.30 * e)[..., None]
    m = smooth(0.7, 1.3, noise(r, 3, 90, 1.1))
    q = mixc(q, tint(hexc('#a3988a'), b * 0.09), m * 0.8)
    return q, e * 0.003 + lv * 0.007 + a * 0.003 + b * 0.0008


@layer('stone')
def _(r):
    d, i, u, v = rows(8, 5, lambda k: 0.5 * (k % 2) + 0.21 * np.sin(k * 2.7), 0.016, round_=0.022)
    d = d + noise(r, 4, 40, 1.4) * 0.006
    a = r.normal(0, 1, (40, 3)).astype(np.float32)
    f, g = noise(r, 6, 300, 1.05), noise(r, 40, 460, 0.6)
    q = hsvary(np.broadcast_to(hexc('#877e70'), (S, S, 3)), a[i, 0] * 0.012, a[i, 1] * 0.10, a[i, 2] * 0.09 + f * 0.09 + g * 0.05)
    k = smooth(-0.004, 0.004, d)
    q = mixc(tint(hexc('#6b6458'), g * 0.08), q, k)
    moss = np.clip(noise(r, 3, 50, 1.3) - 0.9, 0, 2) * 0.35
    q = mixc(q, np.broadcast_to(hexc('#5f6440'), q.shape), moss * (1.2 - 0.6 * k))
    return q, smooth(-0.005, 0.03, d) * 0.018 + f * 0.0022 * k + g * 0.0005


@layer('paving')
def _(r):
    d, i, u, v = rows(4, 3, lambda k: 0.5 * (k % 2), 0.012, round_=0.008)
    d = d + noise(r, 5, 60, 1.4) * 0.0014
    a = r.normal(0, 1, (12, 3)).astype(np.float32)
    f, g = noise(r, 4, 300, 1.1), noise(r, 90, 480, 0.3)
    q = hsvary(np.broadcast_to(hexc('#918675'), (S, S, 3)), a[i, 0] * 0.02, a[i, 1] * 0.10, a[i, 2] * 0.05 + f * 0.055 + g * 0.06)
    st = np.clip(noise(r, 1, 14, 1.5), 0, 3) * 0.10
    q = q * (1 - st)[..., None]
    k = smooth(-0.004, 0.003, d)
    soil = mixc(tint(hexc('#4d4335'), g * 0.12), np.broadcast_to(hexc('#4c5a30'), q.shape), smooth(0.2, 1.4, noise(r, 4, 60, 1.2)))
    q = mixc(soil, q, k)
    q = q * (0.86 + 0.14 * smooth(0, 0.03, d))[..., None]
    return q, k * 0.008 + smooth(0, 0.008, d) * 0.002 + f * 0.0010 + g * 0.0004 + a[i, 2] * 0.0012


def cast(r, c, k=1.0):
    f, g = noise(r, 3, 200, 1.25), noise(r, 90, 480, 0.35)
    pores = smooth(2.2, 2.9, noise(r, 40, 260, 0.3))
    q = tint(hexc(c), f * 0.045 * k + g * 0.03 - pores * 0.35)
    st = np.clip(noise(r, 1, 10, 1.5) - 0.2, 0, 3)
    q = mixc(q, q * hexc('#b3a898'), np.clip(st * 0.22, 0, 1))
    return q, f * 0.0007 + g * 0.0002 - pores * 0.0015


@layer('concrete')
def _(r):
    q, h = cast(r, '#87837b')
    seam = np.exp(-(((Y * 2 % 1) - 0.5) * 2 / 2 / 0.003) ** 2) + np.exp(-(((X + 0.25) % 1 - 0.5) * 2 / 0.003) ** 2)
    hole = np.zeros((S, S), np.float32)
    for cx in (0.25, 0.75):
        for cy in (0.25, 0.75):
            hole = np.maximum(hole, smooth(0.013, 0.010, np.hypot(X - cx, Y - cy) * 2))
    c = cracks(r, 6, 0.0011, 0.035) * smooth(0.4, 1.4, noise(r, 1, 5, 1.2))
    drip = np.clip(noise(r, 4, 60, 1.2, 1, 7) - 0.6, 0, 3) * 0.06
    q = q * (1 - np.clip(seam * 0.35 + hole * 0.55 + c * 0.6 + drip, 0, 0.85))[..., None]
    return q, h - seam * 0.002 - hole * 0.010 - c * 0.002


@layer('concrete_floor')
def _(r):
    q, h = cast(r, '#7d766d', 1.2)
    swirl = noise(r, 2, 120, 1.0)
    q = tint(q, swirl * 0.03)
    c = cracks(r, 5, 0.0013, 0.04) * smooth(0.0, 1.0, noise(r, 1, 4, 1.2))
    oil = smooth(1.3, 2.3, noise(r, 1, 9, 1.7))
    return mixc(q * (1 - c * 0.6)[..., None], q * 0.55, oil * 0.55), h * 0.5 - c * 0.002


@layer('asphalt')
def _(r):
    d, i, n = cells(r, 26000, 1.0, 2)
    lv = r.random(n).astype(np.float32)[i]
    e = smooth(0.0002, 0.0026, d[..., 1] - d[..., 0])
    q = tint(hexc('#4a4845'), (lv - 0.5) * 0.55 + dirt(r) * 0.09) * (0.55 + 0.45 * e)[..., None]
    c = cracks(r, 5, 0.0030, 0.03) * smooth(0.0, 1.2, noise(r, 1, 5, 1.2))
    return q * (1 - c * 0.7)[..., None], e * 0.0022 + lv * 0.0014 - c * 0.005


# ================================================================ roof
@layer('roof_tiles')
def _(r):
    ny, nx = 14, 7
    d, i, u, v = rows(ny, nx, lambda k: 0.5 * (k % 2) + 0.12 * np.sin(k * 4.1), 0.003)
    a = r.normal(0, 1, (nx * ny, 3)).astype(np.float32)
    g, f = noise(r, 120, 490, 0.15), noise(r, 4, 60, 1.2)
    q = hsvary(np.broadcast_to(hexc('#5c5a5a'), (S, S, 3)), a[i, 0] * 0.03, a[i, 1] * 0.2, a[i, 2] * 0.10 + g * 0.13 + f * 0.05)
    h = v * 0.007 + g * 0.0005 + a[i, 0] * 0.0004
    slot = smooth(0.003, 0.0, d + 0.0015) * (np.minimum(u, 1 - u) * 2 / nx < 0.004)
    q = q * (1 - 0.70 * np.exp(-v * 2 / ny / 0.006) - 0.55 * slot)[..., None]
    moss = np.clip(noise(r, 3, 60, 1.3) - 1.2, 0, 2) * 0.4
    return mixc(q, np.broadcast_to(hexc('#5d6140'), q.shape), moss), h - slot * 0.004


@layer('roof_flat')
def _(r):
    g = noise(r, 140, 495, 0.1)
    q = tint(hexc('#4b4949'), g * 0.16 + dirt(r) * 0.10)
    s = np.exp(-(((Y * 2) % 1 - 0.5) * 1 / 0.004) ** 2)
    return q * (1 - 0.5 * s)[..., None], g * 0.0006 + smooth(0.5, 0.52, (Y * 2) % 1) * 0.002


# ================================================================ tiles
def tiles(r, ny, nx, shift, gap, col, grout, rnd=0.004, vary=0.03, h0=0.0020, bow=0.0004):
    d, i, u, v = rows(ny, nx, shift, gap, round_=rnd)
    a = r.normal(0, 1, (nx * ny, 4)).astype(np.float32)
    c = col(i, nx)
    f = noise(r, 2, 60, 1.6)
    q = tint(c, a[i, 0] * vary + f * 0.014 + dirt(r) * 0.02)
    k = smooth(-0.0006, 0.0006, d)
    s = noise(r, 90, 490, 0.3)
    g = tint(hexc(grout), s * 0.06 + dirt(r) * 0.12)
    q = mixc(g, q * (0.90 + 0.10 * smooth(0, 0.004, d))[..., None], k)
    tilt = ((u - 0.5) * a[i, 1] + (v - 0.5) * a[i, 2]) * 0.0009
    return q, smooth(-0.0005, 0.0028, d) * h0 + (tilt + f * bow * 0.3) * k + s * 0.00015 * (1 - k), d, i


@layer('tile_kitchen')
def _(r):
    A, B = hexc('#cabd9f'), hexc('#4a635a')

    def col(i, nx):
        m = ((i % nx) + (i // nx)) % 2
        return mixc(np.broadcast_to(A, (S, S, 3)), np.broadcast_to(B, (S, S, 3)), m.astype(np.float32))

    q, h, d, i = tiles(r, 6, 6, lambda k: 0, 0.004, col, '#81786a', 0.003)
    m = noise(r, 3, 90, 1.25)
    q = tint(q, m * 0.035)
    ch = smooth(1.6, 2.0, noise(r, 6, 90, 1.0)) * smooth(0.012, 0.0, d)
    return mixc(q, q * 0.62, ch), h - ch * 0.001


@layer('tile_bath')
def _(r):
    B = hexc('#53798a')

    def col(i, nx):
        x, y = i % nx, i // nx
        m = ((x % 10 < 2) & (y % 10 < 2)) | (((x + 5) % 10 < 2) & ((y + 5) % 10 < 2))
        return mixc(np.broadcast_to(hexc('#cfd0c8'), (S, S, 3)), np.broadcast_to(B, (S, S, 3)), m.astype(np.float32))

    return tiles(r, 40, 40, lambda k: 0, 0.004, col, '#97948b', 0.004, 0.035, 0.0014)[:2]


@layer('tile_wall')
def _(r):
    return tiles(r, 26, 13, lambda k: 0.5 * (k % 2), 0.0028, lambda i, nx: np.broadcast_to(hexc('#d2d2c8'), (S, S, 3)), '#a39e92', 0.005, 0.022, 0.0026)[:2]


# ================================================================ inside the walls
@layer('ceiling_joist')
def _(r):
    q, h = wood(r, 14, 0.003, '#7e6546', '#594328', (1, 2), rings=8, bevel=0.003, vary=0.10, knots=8, groove=0.25)
    b, bh = wood(r, 8, 0.0, '#a5835a', '#7c5c38', joints=False, rings=7, bevel=1e-6, vary=0.05, along='y', groove=1)
    u = (X * 4 + 0.35) % 1 * 0.5  # joists every half metre, 5 cm wide
    m = u < 0.052
    sh = np.exp(-np.maximum(u - 0.052, 0) / 0.05) * 0.6 + np.exp(-np.maximum(0.5 - u, 0) / 0.02) * 0.35
    q = np.where(m[..., None], b * (0.86 + 0.14 * smooth(0, 0.004, np.minimum(u, 0.052 - u)))[..., None], q * (1 - np.clip(sh, 0, 0.8))[..., None])
    return aged(r, q, 0.06), np.where(m, 0.03 + bh, h)


@layer('osb')
def _(r):
    q, h = np.zeros((S, S, 3), np.float32) + hexc('#a58453'), np.zeros((S, S), np.float32)
    z = np.zeros((S, S), np.float32)
    n = noise(r, 60, 480, 0.4)
    for k in range(2600):
        w, l, a = r.uniform(5, 15), r.uniform(18, 60), r.normal(0, 0.9)
        m = int(l) + 4
        yy, xx = np.mgrid[-m : m + 1, -m : m + 1]
        u, v = xx * np.cos(a) + yy * np.sin(a), -xx * np.sin(a) + yy * np.cos(a)
        e = np.minimum(l - np.abs(u) + 3 * np.sin(v), w - np.abs(v))
        s = smooth(0, 1.6, e).astype(np.float32)
        c = hexc('#b59361') * r.uniform(0.72, 1.12) * np.array([1, r.uniform(0.95, 1.02), r.uniform(0.86, 1.02)])
        g = 1 + 0.07 * np.sin(v * r.uniform(0.8, 1.7) + r.random() * 6)
        cy, cx = int(r.integers(S)), int(r.integers(S))
        stamp(q, np.dstack([c[0] * g, c[1] * g, c[2] * g, s]), cx, cy, lambda o, t: o * (1 - t[..., 3:]) + t[..., :3] * t[..., 3:] * (0.75 + 0.25 * smooth(0, 4, e))[..., None])
        zv = r.uniform(0, 0.0011)
        stamp(h, s, cx, cy, lambda o, t: o * (1 - t) + zv * t)
    return tint(q, n * 0.03 + dirt(r) * 0.04), h + n * 0.00006


@layer('insulation')
def _(r):
    a, b = noise(r, 3, 60, 1.2), noise(r, 40, 420, 0.7)
    ang = noise(r, 2, 14, 1.4)
    f = warp(noise(r, 60, 460, 0.4, 12, 1), ang * 60, ang * 30)
    q = tint(hexc('#c29a90'), a * 0.09 + b * 0.05 + f * 0.07)
    return hsvary(q, 0 * a, a * 0.15, 0 * a), a * 0.004 + f * 0.0005


@layer('gypsum')
def _(r):
    """broken plasterboard, chalk and crumbs"""
    a, b = noise(r, 3, 120, 1.15), noise(r, 40, 460, 0.6)
    d, i, n = cells(r, 2600, 1.0, 2)
    e = smooth(-0.004, 0.004, d[..., 1] - d[..., 0])
    lv = r.random(n).astype(np.float32)[i]
    q = tint(hexc('#c5c0b5'), a * 0.045 + b * 0.05 + (lv - 0.5) * 0.10) * (0.80 + 0.20 * e)[..., None]
    pap = smooth(1.2, 1.6, a)
    return mixc(q, np.broadcast_to(hexc('#a08d72'), q.shape), pap * 0.45), e * 0.0006 + lv * 0.0012 + a * 0.0016 + b * 0.0003


@layer('scorch')
def _(r):
    a, b = noise(r, 2, 80, 1.3), noise(r, 40, 460, 0.6)
    d, i, n = cells(r, 1600, 1.0, 2)
    e = smooth(0, 0.006, d[..., 1] - d[..., 0])
    q = tint(hexc('#27231f'), a * 0.22 + b * 0.10) * (0.6 + 0.4 * e)[..., None]
    ash = smooth(1.2, 2.4, noise(r, 3, 90, 1.1))
    return mixc(q, np.broadcast_to(hexc('#6d675f'), q.shape), ash * 0.6), e * 0.002 + a * 0.001


# ================================================================ metal, plastic, cloth
@layer('metal')
def _(r):
    b = noise(r, 60, 490, 0.35, 60, 1)
    sc = smooth(2.5, 3.0, noise(r, 30, 300, 0.4, 24, 1))
    q = tint(hexc('#96989a'), b * 0.03 + dirt(r) * 0.05 + sc * 0.12)
    return q, b * 0.00003


@layer('metal_dark')
def _(r):
    b, f = noise(r, 80, 490, 0.3), noise(r, 3, 90, 1.2)
    q = tint(hexc('#40444a'), b * 0.04 + f * 0.06)
    rub = smooth(1.5, 2.6, noise(r, 4, 200, 1.0))
    return mixc(q, np.broadcast_to(hexc('#7b7e80'), q.shape), rub * 0.4), b * 0.00010


@layer('steel_reinforce')
def _(r):
    b, f = noise(r, 60, 480, 0.4), noise(r, 3, 120, 1.2)
    q = tint(hexc('#565c61'), b * 0.04 + f * 0.07)
    h = b * 0.00008
    v = Y * 4 % 1
    dv = np.minimum(v, 1 - v) * 0.5
    seam = smooth(0.004, 0.001, dv)
    fold = smooth(0.030, 0.045, dv) - smooth(0.055, 0.070, dv) * 0.9
    dx, dy = ((X * 16) % 1 - 0.5) / 8, (((Y * 4) % 1) - 0.5) / 2
    for oy in (-0.205, 0.205):
        R = np.hypot(dx, dy - oy)
        riv = smooth(0.0105, 0.004, R)
        h = h + riv * 0.004
        q = q * (1 - 0.35 * np.exp(-(((R - 0.0115) / 0.0022) ** 2)))[..., None]
    sc = smooth(2.0, 2.6, noise(r, 20, 300, 0.6, 1, 10))
    q = mixc(q, np.broadcast_to(hexc('#a2a4a4'), q.shape), sc * 0.55)
    rust = smooth(1.1, 2.2, noise(r, 3, 160, 1.05))
    q = mixc(q, tint(hexc('#6d452c'), b * 0.1), rust * 0.65)
    hz = (np.abs(Y - 0.5) < 0.030)
    st = ((X * 10 + Y * 10) % 1) < 0.5
    y = np.where(st[..., None], hexc('#b98f2c'), hexc('#26262a'))
    w = np.clip(0.95 - smooth(0.6, 1.8, noise(r, 4, 200, 0.95)), 0, 1) * hz
    q = mixc(q, tint(y, b * 0.05), w)
    q = q * (1 - 0.7 * seam)[..., None]
    return q, h - seam * 0.004 + fold * 0.003


@layer('copper')
def _(r):
    b, f = noise(r, 60, 480, 0.4), noise(r, 2, 100, 1.3)
    q = tint(hexc('#8c5a3c'), b * 0.03 + f * 0.12)
    q = mixc(q, np.broadcast_to(hexc('#5f8676'), q.shape), smooth(1.3, 2.4, noise(r, 3, 120, 1.1)) * 0.6)
    s = smooth(0.004, 0.001, np.abs((Y * 4 % 1) - 0.5) * 0.5)
    return q * (1 - 0.5 * s)[..., None], b * 0.00008 + f * 0.0006 - s * 0.003


def weave(r, c, n=300, k=0.10, twill=False, slub=0.05):
    """threads over and under"""
    u, v = X * n, Y * n
    a = (np.floor(u) + (np.floor(v) if not twill else np.floor(v / 2) * 1)) % (2 if not twill else 4)
    over = (a < (1 if not twill else 2)).astype(np.float32)
    pu, pv = np.sin(np.pi * (u % 1)), np.sin(np.pi * (v % 1))
    h = over * pu * (0.6 + 0.4 * pv) + (1 - over) * pv * (0.6 + 0.4 * pu)
    s = noise(r, 40, 400, 0.4, 20, 1) * over + noise(r, 40, 400, 0.4, 1, 20) * (1 - over)
    q = tint(hexc(c), (h - 0.6) * k * 2 + s * slub + noise(r, 1, 12, 1.5) * 0.035)
    return q, h * 0.0006 + s * 0.0001 + noise(r, 2, 16, 1.7) * 0.0012


L['fabric_teal'] = lambda r: weave(r, '#46686a', 230)
L['fabric_mustard'] = lambda r: weave(r, '#a07a35', 230)
L['fabric_linen'] = lambda r: weave(r, '#b3a78e', 200, 0.12, slub=0.07)


@layer('carpet')
def _(r):
    d, i, n = cells(r, 30000, 1.0, 2)
    lv = r.random(n).astype(np.float32)[i]
    t = 1 - np.clip(d[..., 0] * S / 5.0, 0, 1)
    lay = noise(r, 2, 40, 1.4)
    q = tint(hexc('#94826d'), (lv - 0.5) * 0.26 + (t - 0.5) * 0.30 + lay * 0.05 + dirt(r) * 0.05)
    return q, t * 0.0030 + lv * 0.0012 + lay * 0.0008


def rug(r, ground, parts):
    """parts: (colour, mask). Short pile, a little uneven, worn in the middle"""
    d, i, n = cells(r, 26000, 0.9, 2)
    lv = r.random(n).astype(np.float32)[i]
    t = 1 - np.clip(d[..., 0] * S / 5.2, 0, 1)
    jx, jy = (r.random(n).astype(np.float32)[i] - 0.5) * 5, (r.random(n).astype(np.float32)[i] - 0.5) * 5
    q = np.broadcast_to(hexc(ground), (S, S, 3)).copy()
    for c, m in parts:
        q = mixc(q, np.broadcast_to(hexc(c), q.shape), warp(m.astype(np.float32), jx, jy))
    return tint(q, (lv - 0.5) * 0.18 + (t - 0.5) * 0.26 + dirt(r) * 0.05), t * 0.0026 + lv * 0.0008


def dia(u, v):
    return np.abs(u - 0.5) + np.abs(v - 0.5)


@layer('rug')
def _(r):
    a = dia(X * 2 % 1, Y * 2 % 1)
    b = dia((X * 2 + 0.5) % 1, (Y * 2 + 0.5) % 1)
    return rug(r, '#6f2f2e', [('#2f4150', (a < 0.44) & (a > 0.35)), ('#b9a679', np.abs(a - 0.445) < 0.012), ('#b9a679', np.abs(a - 0.34) < 0.010), ('#8c4334', (a < 0.24)), ('#b9a679', np.abs(a - 0.245) < 0.010), ('#2f4150', a < 0.11), ('#b08a4a', a < 0.04), ('#2f4150', b < 0.16), ('#b9a679', np.abs(b - 0.165) < 0.010), ('#8c4334', b < 0.07)])


@layer('rug_blue')
def _(r):
    u, v = X * 4 % 1, Y * 4 % 1
    a = dia(u, v)
    e = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))
    return rug(r, '#33475c', [('#b0a27d', (e > 0.045) & (e < 0.065)), ('#61786f', a < 0.36), ('#b0a27d', np.abs(a - 0.36) < 0.018), ('#33475c', a < 0.25), ('#a5593a', a < 0.17), ('#b0a27d', a < 0.05)])


@layer('rug_runner')
def _(r):
    v = Y * 2 % 1
    a = dia(X * 8 % 1, (v * 4 - 1.3) % 4) if False else np.abs(X * 8 % 1 - 0.5) + np.abs(v - 0.45) * 4
    st = lambda p, w: np.abs(v - p) < w
    return rug(r, '#692c30', [('#2c3a49', st(0.97, 0.055) | st(0.03, 0.035)), ('#b39b62', st(0.905, 0.010) | st(0.075, 0.010)), ('#52706c', st(0.885, 0.007) | st(0.098, 0.007)), ('#2c3a49', a < 0.42), ('#b39b62', a < 0.24)])


@layer('rug_retro')
def _(r):
    R = np.hypot(X * 2 % 1 - 0.5, Y * 2 % 1 - 0.5)
    return rug(r, '#3b2d35', [('#9b4f2c', R < 0.45), ('#b57f3e', R < 0.36), ('#c8b689', R < 0.26), ('#5e2d38', R < 0.13)])


@layer('rug_green')
def _(r):
    u, v = X * 4 % 1, Y * 4 % 1
    a = np.abs(np.abs(u - 0.5) + np.abs(v - 0.5) - 0.5)
    p = (np.abs(u - 0.5) < 0.02) & (np.abs(v - 0.5) < 0.12) | (np.abs(v - 0.5) < 0.02) & (np.abs(u - 0.5) < 0.12)
    return rug(r, '#3d5242', [('#a48f56', a < 0.018), ('#6c8468', p)])


@layer('leather')
def _(r):
    d, i, n = cells(r, 24000, 1.0, 2)
    e = smooth(0, 0.0028, d[..., 1] - d[..., 0])
    c = cracks(r, 90, 0.0009, 0.02) * smooth(0, 1.5, noise(r, 2, 12, 1.4))
    f = noise(r, 2, 20, 1.5)
    q = tint(hexc('#5c3a28'), f * 0.09 + (e - 0.5) * 0.10)
    rub = smooth(1.0, 2.4, noise(r, 2, 60, 1.3))
    return mixc(q * (1 - c * 0.35)[..., None], np.broadcast_to(hexc('#8a6446'), q.shape), rub * 0.4), e * 0.0004 - c * 0.0005 + f * 0.0008


@layer('plastic')
def _(r):
    b = noise(r, 120, 490, 0.2)
    return tint(hexc('#cbc7bc'), b * 0.010 + dirt(r) * 0.03), b * 0.00006


@layer('plastic_dark')
def _(r):
    b = noise(r, 120, 490, 0.2)
    return tint(hexc('#2b2c30'), b * 0.05 + dirt(r) * 0.06), b * 0.00008


@layer('cardboard')
def _(r):
    fl = np.sin(X * 2 * np.pi * 250) * 0.5 + 0.5
    b, f = noise(r, 40, 460, 0.6), noise(r, 3, 60, 1.4)
    q = tint(hexc('#9f7c53'), b * 0.03 + f * 0.05 + fl * 0.018)
    tp = smooth(0.047, 0.045, np.abs(Y - 0.55))
    q = mixc(q, tint(hexc('#ad9468'), b * 0.02), tp * 0.75)
    return q, fl * 0.00012 + tp * 0.0002 + f * 0.0008


@layer('glass')
def _(r):
    f = noise(r, 1, 12, 1.6)
    return tint(hexc('#a9b8b9'), f * 0.03), f * 0.0002


# ================================================================ outside
def leafmass(r, n, size, cols, bg, flat=0.0):
    """heaps of small leaves, the later ones on top"""
    q = np.zeros((S, S, 3), np.float32) + hexc(bg) * 0.55
    h = np.zeros((S, S), np.float32)
    for k in range(n):
        t = k / n
        l = r.uniform(*size) * S / 2
        w = l * r.uniform(0.40, 0.58)
        a = r.random() * 6.283
        m = int(l * 0.6) + 2
        yy, xx = np.mgrid[-m : m + 1, -m : m + 1].astype(np.float32)
        u, v = (xx * np.cos(a) + yy * np.sin(a)) / l + 0.5, (-xx * np.sin(a) + yy * np.cos(a)) / w
        uu = np.clip(u, 0, 1)
        e = 0.5 * np.sin(np.pi * uu**0.85) - np.abs(v)
        s = smooth(0, 0.10, e) * ((u > 0) & (u < 1))
        c = r.choice(len(cols))
        c = hexc(cols[c]) * r.uniform(0.75, 1.15) * (0.42 + 0.66 * t)
        vein = 1 + 0.16 * np.exp(-((v / 0.035) ** 2)) - 0.06 * np.cos((np.abs(v) * 1.2 + u * 1.0) * 40) * (np.abs(v) > 0.05)
        side = 1 + 0.10 * np.sign(v) * np.cos(a)
        g = (vein * side)[..., None] * c
        cx, cy = int(r.integers(S)), int(r.integers(S))
        stamp(q, np.dstack([g, s]), cx, cy, lambda o, z: o * (1 - z[..., 3:]) + z[..., :3] * z[..., 3:])
        tiltx, tilty = r.normal(0, 1, 2)
        z0 = t * 0.02 + (xx * tiltx + yy * tilty) / l * 0.006 - np.abs(v) * 0.004
        stamp(h, np.dstack([z0, s]), cx, cy, lambda o, z: o * (1 - z[..., 1]) + z[..., 0] * z[..., 1])
    return q, h


@layer('leaves')
def _(r):
    q, h = leafmass(r, 5200, (0.045, 0.085), ['#4d6a30', '#5b7a38', '#3f5a2b', '#6d8842', '#4a6431'], '#26351b')
    return q, h


@layer('grass')
def _(r):
    q = np.zeros((S, S, 3), np.float32) + hexc('#3b3d22')
    h = np.zeros((S, S), np.float32)
    P = [hexc(c) for c in ('#5a7132', '#6a7f3b', '#4c6229', '#7f8a48', '#8f8a55', '#55702f')]
    N = 15000
    big = noise(r, 1, 8, 1.4)
    for k in range(N):
        t = k / N
        l, a = r.uniform(14, 40), r.normal(-np.pi / 2, 0.95)
        cv = r.normal(0, 0.35)
        m = int(l * 0.62) + 2
        yy, xx = np.mgrid[-m : m + 1, -m : m + 1].astype(np.float32)
        u, v = (xx * np.cos(a) + yy * np.sin(a)) / l + 0.5, -xx * np.sin(a) + yy * np.cos(a)
        v = v - cv * l * (u - 0.5) ** 2
        wd = 1.7 * (1 - np.clip(u, 0, 1) ** 2) + 0.35
        s = smooth(0.8, -0.6, np.abs(v) - wd) * ((u > 0) & (u < 1))
        cx, cy = int(r.integers(S)), int(r.integers(S))
        c = P[r.choice(6, p=[0.28, 0.22, 0.22, 0.1, 0.06, 0.12])] * r.uniform(0.8, 1.12) * (0.45 + 0.6 * t) * (1 + 0.07 * big[cy, cx])
        g = (0.62 + 0.5 * np.clip(u, 0, 1))[..., None] * c
        stamp(q, np.dstack([g, s]), cx, cy, lambda o, z: o * (1 - z[..., 3:]) + z[..., :3] * z[..., 3:])
        stamp(h, np.dstack([t * 0.012 + np.clip(u, 0, 1) * 0.006, s]), cx, cy, lambda o, z: o * (1 - z[..., 1]) + z[..., 0] * z[..., 1])
    return tint(q, big * 0.05), blur(h, 0.7)


@layer('dirt')
def _(r):
    a, b = noise(r, 2, 120, 1.25), noise(r, 40, 470, 0.6)
    q = tint(hexc('#584836'), a * 0.12 + b * 0.09)
    d, i, n = cells(r, 2500, 1.0, 2)
    rad = (r.random(n) ** 3 * 0.011 + 0.001).astype(np.float32)[i]
    p = smooth(rad, rad * 0.6, d[..., 0])
    lv = r.random(n).astype(np.float32)[i]
    q = mixc(q, tint(hexc('#85796a'), (lv - 0.5) * 0.4 + b * 0.05), p * 0.85)
    return q, a * 0.003 + b * 0.0008 + p * 0.004


@layer('bark')
def _(r):
    a = noise(r, 2, 40, 1.2, 1, 5)
    w = noise(r, 2, 16, 1.4)
    ridge = np.abs(np.sin((X * 11 + w * 0.10 + a * 0.22) * np.pi))
    brk = smooth(0.2, 1.1, warp(noise(r, 6, 60, 0.9, 4, 1), w * 20, w * 20))
    b = noise(r, 40, 460, 0.7, 1, 4)
    h = smooth(0.05, 0.7, ridge) * (1 - brk * 0.4)
    q = mixc(np.broadcast_to(hexc('#2f261e'), (S, S, 3)), tint(hexc('#74614d'), b * 0.10 + a * 0.06), h)
    return mixc(q, np.broadcast_to(hexc('#666b4c'), q.shape), np.clip(noise(r, 2, 40, 1.3) - 1, 0, 1) * 0.35 * h), h * 0.020 + b * 0.0010


@layer('spray')
def _(r):
    """four twigs full of leaves, black around them: the game cuts the black away"""
    q, h = np.zeros((S, S, 3), np.float32), np.zeros((S, S), np.float32)
    C = [hexc(c) for c in ('#5c7a3a', '#6a8843', '#4d6a32', '#7b9450', '#567238')]
    H2 = S // 2
    for cell in range(4):
        ox, oy = cell % 2 * H2 + H2 / 2, cell // 2 * H2 + H2 / 2
        L_ = []
        for _t in range(9):
            a0, bend, ln = r.uniform(0, 6.283), r.normal(0, 0.5), H2 * r.uniform(0.26, 0.41)
            for k in range(13):
                t = (k + 1) / 13
                a = a0 + bend * t
                x, y = ox + np.cos(a) * ln * t, oy + np.sin(a) * ln * t
                for s in (-1, 1):
                    L_.append((x, y, a + s * r.uniform(0.5, 1.25), r.uniform(0.045, 0.075) * H2 * (1.15 - 0.4 * t), t))
        r.shuffle(L_)
        L_.sort(key=lambda v: -v[4] + r.normal(0, 0.35))
        for i, (x, y, a, l, t) in enumerate(L_):
            z = i / len(L_)
            w = l * r.uniform(0.44, 0.58)
            m = int(l * 1.1) + 2
            yy, xx = np.mgrid[-m : m + 1, -m : m + 1].astype(np.float32)
            u, v = (xx * np.cos(a) + yy * np.sin(a)) / l, (-xx * np.sin(a) + yy * np.cos(a)) / w
            uu = np.clip(u, 0, 1)
            e = 0.5 * np.maximum(np.sin(np.pi * uu**0.8), 0) - np.abs(v)
            al = (e > 0) & (u > 0) & (u < 1)
            c = C[int(r.integers(5))] * r.uniform(0.85, 1.12) * (0.62 + 0.45 * z)
            g = (1 + 0.18 * np.exp(-((v / 0.04) ** 2)) - 0.10 * np.abs(v) + 0.08 * np.sign(v))[..., None] * c
            stamp(q, np.dstack([g, al]), int(x), int(y), lambda o, k: np.where(k[..., 3:] > 0, k[..., :3], o))
            stamp(h, np.dstack([z * 0.02 - np.abs(v) * 0.004, al]), int(x), int(y), lambda o, k: np.where(k[..., 1] > 0, k[..., 0], o))
    return np.where(q.max(-1, keepdims=True) > 0.02, q, 0), h


@layer('blade')
def _(r):
    """four single leaves of houseplants, tip to the right"""
    q, h = np.zeros((S, S, 3), np.float32), np.zeros((S, S), np.float32)
    f = noise(r, 6, 200, 0.9, 6, 1)
    for i, (c, w, k) in enumerate((('#4f6b34', 0.96, 0.75), ('#5f7c3e', 0.80, 0.55), ('#3f5a30', 0.92, 1.0), ('#6d8445', 0.70, 0.65))):
        v = (Y * 4 - i) * 2 - 1
        u = np.clip((X - 0.02) / 0.96, 0, 1)
        e = w * np.maximum(np.sin(np.pi * u**k), 0) ** 0.8 * (1 + 0.03 * np.sin(u * 40 + i)) - np.abs(v)
        m = (v > -1) & (v < 1) & (e > 0) & (X > 0.02) & (X < 0.98)
        rib = np.exp(-((v / 0.05) ** 2))
        side = np.abs(((u * 11 - np.abs(v) * 1.6) % 1) - 0.5)
        g = (0.92 + 0.30 * rib - 0.16 * smooth(0.10, 0.0, side) + 0.10 * np.sign(v) + f * 0.05 - 0.2 * smooth(0.12, 0, e))[..., None] * hexc(c)
        q = np.where(m[..., None], g, q)
        h = np.where(m, -np.abs(v) * 0.03 + rib * 0.01 + smooth(0, 0.3, side) * 0.004, h)
    return q, h
