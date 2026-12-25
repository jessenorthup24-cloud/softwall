"""The surfaces of the Calloway Works, one function per name in src/maps/works/look.js. Same rules as surfaces.py: an image is 2 x 2 m, colour (sRGB) and height (m)."""
from kit import *
from surfaces import wood, painted, dirt, tiles, cast

W = {}


def layer(n):
    def w(f):
        W[n] = f
        return f

    return w


def flat(c):
    return np.broadcast_to(hexc(c), (S, S, 3)).astype(np.float32)


def runs(r, k=1.0, lo=6, hi=90):
    """what water leaves on a wall: streaks that hang down, 0 = none"""
    a = noise(r, lo, hi, 1.1, 1, 14)
    return np.clip(a - 0.35, 0, 3) * smooth(-1.2, 1.2, noise(r, 1, 5, 1.4)) * k


def chips(r, amount, fine=0.9):
    """places where paint has come off, 1 = bare; and a rim round them"""
    a = noise(r, 3, 260, fine) + noise(r, 1, 6, 1.4) * 0.7
    t = 2.9 - amount
    return smooth(t, t + 0.10, a), smooth(t - 0.45, t, a)


def rusty(r, base='#46342b'):
    a, b, g = noise(r, 2, 80, 1.15), noise(r, 10, 300, 0.8), noise(r, 90, 480, 0.3)
    q = tint(hexc(base), a * 0.13 + b * 0.10 + g * 0.05)
    q = mixc(q, tint(hexc('#5f3f2b'), b * 0.10), smooth(0.4, 1.8, noise(r, 3, 140, 1.0)) * 0.6)
    q = mixc(q, tint(hexc('#34241d'), g * 0.08), smooth(0.5, 1.9, noise(r, 2, 120, 1.1)) * 0.75)
    return q, a * 0.0003 + b * 0.0005 + g * 0.00015


def painted_steel(r, c, amount=1.0, streak=1.0):
    """gloss paint on steel, sixty years of it: thick, chipped to primer and rust, rust running down"""
    ru, rh = rusty(r)
    a = noise(r, 60, 360, 0.6)
    q = tint(hexc(c), dirt(r) * 0.06 + a * 0.012)
    m, rim = chips(r, amount)
    s = runs(r, 1.0) * streak
    q = mixc(q, q * hexc('#a8876a'), np.clip(s * 0.35, 0, 0.7))
    q = mixc(q, tint(hexc('#7d3f2c'), a * 0.04), rim * 0.35)
    q = mixc(q, ru, m)
    return q, a * 0.00007 + (1 - m) * 0.0006 + rh * m * 0.7


# ================================================================ walls
def bond(r, ny=26, nx=9):
    """English garden wall: three rows of long bricks, one of short ones -> distance to the joint, id"""
    j = np.floor(Y * ny).astype(int)
    head = j % 4 == 3
    n = np.where(head, nx * 2, nx)
    off = np.array([0.5 * (k % 2) + 0.04 * np.sin(k * 7.3) for k in range(ny)], np.float32)[j]
    u = X * n + off
    i = np.floor(u).astype(int) % n
    fu, fv = u - np.floor(u), Y * ny - j
    w = 2.0 / n
    du, dv = np.minimum(fu, 1 - fu) * w, np.minimum(fv, 1 - fv) * 2 / ny
    k = 0.0035
    q = np.hypot(np.maximum(k - du, 0), np.maximum(k - dv, 0))
    d = np.where((du < k) & (dv < k), k - q, np.minimum(du, dv)) - 0.005
    return d.astype(np.float32), j * nx * 2 + i, ny * nx * 2


def brickwork(r, P, p, mortar, gap=0.0):
    d, i, n = bond(r)
    d = d + noise(r, 6, 70, 1.2) * 0.0009 - gap
    a = r.normal(0, 1, (n, 4)).astype(np.float32)
    pick = np.stack([hexc(c) for c in P])[r.choice(len(P), n, p=p)]
    face, sand = noise(r, 20, 460, 0.75), noise(r, 80, 480, 0.3)
    pits = smooth(1.5, 2.6, noise(r, 60, 420, 0.4))
    broken = smooth(1.7, 2.2, noise(r, 8, 90, 0.9)) * smooth(0.02, 0.0, d)
    q = hsvary(pick[i], a[i, 0] * 0.02, a[i, 1] * 0.10, a[i, 2] * 0.09 + face * 0.06 + noise(r, 6, 50, 1.2) * 0.06 - pits * 0.22)
    k = smooth(-0.0012, 0.0014, d - broken * 0.006)
    q = mixc(tint(hexc(mortar), sand * 0.07 + dirt(r) * 0.10) * 0.86, q, k)
    h = smooth(-0.001, 0.004, d - broken * 0.006) * 0.0065 + (a[i, 3] * 0.0009 + face * 0.0003 - pits * 0.0009) * k + sand * 0.0003 * (1 - k)
    return q, h, k, a[i, 2]


@layer('brick')
def _(r):
    """outside: a hundred years of soot, washed off where the rain runs"""
    q, h, k, v = brickwork(r, ('#7b4436', '#874f3d', '#683a30', '#92624b', '#4f302a'), [0.32, 0.26, 0.22, 0.10, 0.10], '#7f786c')
    s = np.clip(0.42 + noise(r, 1, 7, 1.3) * 0.16 + noise(r, 4, 80, 1.1) * 0.09 - runs(r, 0.16), 0, 0.8)
    q = mixc(q, tint(hexc('#221e1c'), v * 0.08), s)
    q = mixc(q, tint(hexc('#a69c8e'), v * 0.04), np.clip(noise(r, 3, 60, 1.2, 1, 3) - 1.5, 0, 2) * 0.25)  # salt
    return q, h


@layer('brick_in')
def _(r):
    """inside: limewash over brick, brushed on every ten years and falling off ever since"""
    q, h, k, v = brickwork(r, ('#80483a', '#8c5442', '#6d3d32', '#97674f', '#573630'), [0.32, 0.28, 0.2, 0.12, 0.08], '#8d8577')
    brush = noise(r, 30, 420, 0.7, 7, 1)
    big = noise(r, 1, 7, 1.4)
    wash = tint(hexc('#b8ae9b'), brush * 0.025 + v * 0.015 + dirt(r) * 0.05)
    wash = mixc(wash, wash * hexc('#cdb48f'), np.clip(runs(r) * 0.55, 0, 0.8))
    soot = np.clip(0.18 + big * 0.10 + noise(r, 3, 40, 1.4) * 0.07, 0, 0.6)
    wash = mixc(wash, flat('#4a443d'), soot)
    a = noise(r, 6, 280, 0.95) + big * 0.55 + v * 0.45 - 0.35 * k
    off = smooth(1.05, 1.18, a)
    rim = smooth(0.85, 1.05, a) * (1 - off)
    q = mixc(wash * (0.80 + 0.20 * k)[..., None] * (1 - rim * 0.10)[..., None], mixc(q, flat('#3b322d'), np.clip(soot * 0.9, 0, 1)), off)
    return q, h * 0.85 + (1 - off) * 0.0011 + brush * 0.00008


@layer('corrugated')
def _(r):
    """galvanised sheet, 76 mm wave, laps and screws, rusting from the edges"""
    w = np.sin(X * 26 * 2 * np.pi)
    sp = cells(r, 3000, 1.0, 2)
    lv = r.random(sp[2]).astype(np.float32)[sp[1]]
    q = tint(hexc('#7e8283'), (lv - 0.5) * 0.05 + dirt(r) * 0.08 + noise(r, 20, 200, 0.9, 1, 6) * 0.03)
    ru, rh = rusty(r, '#5f3b28')
    lap = Y * 1
    e = np.exp(-lap / 0.10) + np.exp(-(1 - lap) / 0.05)
    m = smooth(0.9, 1.5, noise(r, 3, 160, 1.05, 1, 3) + noise(r, 1, 5, 1.3) * 0.5 + e * 0.9 + runs(r, 0.35))
    q = mixc(q, q * hexc('#a58d78'), np.clip(runs(r) * 0.4, 0, 0.7))
    q = mixc(q, ru, m)
    h = w * 0.009
    q = q * (0.90 + 0.10 * smooth(-1, 0.2, w))[..., None]
    dx, dy = ((X * 26 - 0.25 + 1.5) % 3 - 1.5) / 13, ((Y + 0.5) % 1 - 0.5 - 0.03) * 2
    R = np.hypot(dx, dy)
    q = q * (1 - 0.5 * np.exp(-((R - 0.012) / 0.004) ** 2))[..., None]
    h = h + smooth(0.011, 0.006, R) * 0.005 - smooth(0.004, 0.0, lap) * 0.003
    return q, h


@layer('shutter')
def _(r):
    """rolling steel shutter: curved slats of 9 cm that hook into each other"""
    v = Y * 22 % 1
    prof = np.clip(np.sin(np.pi * np.clip(v / 0.84, 0, 1)), 0, 1) ** 0.7
    j = np.floor(Y * 22).astype(int)
    a = r.normal(0, 1, 22).astype(np.float32)[j]
    q, h = painted_steel(r, '#55615c', 0.95, 0.7)
    q = tint(q, a * 0.025)
    slot = smooth(0.84, 0.88, v) * smooth(1.0, 0.97, v)
    q = q * (1 - 0.62 * slot)[..., None]
    dirtline = smooth(0.55, 0.0, v) * 0.16  # dust lies on the upper half of a slat
    q = mixc(q, flat('#6f6a60'), dirtline)
    dent = noise(r, 2, 14, 1.6)
    return q, h * 0.6 + prof * 0.011 - slot * 0.003 + dent * 0.0016


@layer('board')
def _(r):
    """match boarding, 11 cm, brown gloss and scuffed"""
    q, h = wood(r, 18, 0.002, '#7d6a50', '#66523a', joints=False, rings=10, bevel=0.004, vary=0.03, along='y', contrast=0.35)
    m, rim = chips(r, 0.75)
    p = tint(hexc('#87806c'), dirt(r) * 0.07 + noise(r, 40, 400, 0.5, 1, 14) * 0.02)
    p = mixc(p, p * hexc('#a38d6e'), np.clip(runs(r) * 0.4, 0, 0.6))
    u = X * 18 % 1
    d = np.minimum(u, 1 - u) * 2 / 18
    bead = smooth(0.0, 0.0035, d)
    p = p * (0.45 + 0.55 * bead)[..., None]
    p = p * (1 - 0.18 * np.exp(-(((d - 0.012) / 0.002) ** 2)))[..., None]
    return mixc(p, q * 0.8, m), h + (1 - m) * 0.0004 + (np.abs(d - 0.007) < 0.004) * 0.0012


@layer('plaster')
def _(r):
    """office wall: distemper gone yellow over a picture rail's worth of smoke, damp, filled holes"""
    c, h = painted(r, hexc('#b8ac91'), 1.8, 0.00025)
    damp = smooth(0.3, 1.7, noise(r, 1, 9, 1.5))
    c = mixc(c, c * hexc('#b79b73'), damp * 0.45)
    ring = np.exp(-(((noise(r, 1, 9, 1.5) - 1.15) / 0.05) ** 2))
    c = mixc(c, c * hexc('#8f7550'), ring * 0.35)
    c = mixc(c, c * hexc('#a08a6a'), np.clip(runs(r) * 0.22, 0, 0.5))
    m, rim = chips(r, 0.35, 1.15)
    c = mixc(c * (1 - rim * 0.10)[..., None], tint(hexc('#c9c3b6'), noise(r, 40, 400, 0.6) * 0.03), m)
    k = cracks(r, 14, 0.0010, 0.04) * smooth(0.0, 1.2, noise(r, 1, 5, 1.2))
    return mixc(c, c * 0.42, k * 0.8), h - m * 0.0014 - k * 0.0012 + noise(r, 4, 60, 1.6) * 0.0006


@layer('plaster_green')
def _(r):
    """the dark gloss half of a corridor wall: src/maps/works/look.js puts it under the plain one"""
    c, h = painted(r, hexc('#3d5546'), 2.2, 0.00030)
    c = mixc(c, c * hexc('#b5a487'), np.clip(runs(r) * 0.35, 0, 0.6))
    m, rim = chips(r, 0.72, 1.0)
    c = mixc(c, tint(hexc('#8d8f7c'), noise(r, 40, 400, 0.6) * 0.03), rim * 0.55)  # the coat before
    c = mixc(c, tint(hexc('#b3a996'), noise(r, 40, 400, 0.6) * 0.04), m)
    sc = smooth(2.1, 2.7, noise(r, 30, 260, 0.5, 14, 1)) * smooth(0, 1.4, noise(r, 1, 6, 1.3))
    c = mixc(c, flat('#777a6a'), sc * 0.5)
    return c, h - m * 0.0011 - rim * 0.0003 + noise(r, 4, 60, 1.6) * 0.0006


@layer('panel')
def _(r):
    """oak panels, a frame every half metre, nearly black with polish and smoke"""
    q, h = wood(r, 16, 0.0, '#5b3c26', '#38220f', joints=False, rings=16, bevel=1e-6, vary=0.10, along='y', groove=1, pore=0.10)
    qh, hh = wood(r, 16, 0.0, '#543722', '#33200f', joints=False, rings=16, bevel=1e-6, vary=0.05, groove=1, pore=0.10)
    u, v = (X * 4) % 1 * 0.5, (Y * 2) % 1 * 1.0
    du, dv = np.minimum(u, 0.5 - u), np.minimum(v, 1.0 - v)
    d = np.minimum(du - 0.045, dv - 0.055)  # inside the frame
    rail = (dv < 0.055) & (du > 0.045)
    q = np.where(rail[..., None], qh, q)
    h = np.where(rail, hh, h)
    q = q * (1 - 0.55 * np.exp(-((d / 0.003) ** 2)) - 0.22 * np.exp(-(((d - 0.016) / 0.004) ** 2)) + 0.12 * np.exp(-(((d - 0.009) / 0.003) ** 2)))[..., None]
    j = np.exp(-((du - 0.045) / 0.0012) ** 2) * (dv < 0.055)
    q = q * (1 - 0.5 * j)[..., None]
    mould = smooth(0, 0.007, d) * smooth(0.020, 0.010, d) * 0.004
    field = smooth(0.030, 0.052, d) * 0.005
    return tint(q, dirt(r) * 0.07), h - smooth(0, 0.004, d) * 0.009 + mould + field


@layer('tile_wall')
def _(r):
    q, h, d, i = tiles(r, 13, 13, lambda k: 0, 0.0030, lambda i, nx: flat('#c3c2b2'), '#7b7364', 0.005, 0.030, 0.0030)
    a = r.random(169).astype(np.float32)
    cr = cracks(r, 260, 0.0006, 0.01) * (a[i] > 0.7)
    q = q * (1 - 0.18 * cr)[..., None]
    q = mixc(q, q * hexc('#b49f7a'), np.clip(runs(r) * 0.45 + 0.08, 0, 0.7))
    gone = smooth(0, 0.001, d) * (a[i] > 0.985)
    cement = tint(hexc('#857d70'), noise(r, 20, 400, 0.7) * 0.07)
    return mixc(q, cement, gone), h - gone * 0.004


# ================================================================ floors
@layer('floor_cast')
def _(r):
    """foundry floor: iron-hard earth, burnt sand, soot and beads of spilt brass"""
    a, b, g = noise(r, 2, 120, 1.2), noise(r, 20, 480, 0.7), noise(r, 120, 490, 0.1)
    q = tint(hexc('#393430'), a * 0.12 + b * 0.10 + g * 0.06)
    sand = smooth(0.4, 2.0, noise(r, 2, 60, 1.3))
    q = mixc(q, tint(hexc('#6e5d47'), b * 0.10 + g * 0.08), sand * 0.55)
    burn = smooth(0.8, 2.0, noise(r, 1, 12, 1.5))
    q = mixc(q, tint(hexc('#1e1b1a'), b * 0.12), burn * 0.7)
    d, i, n = cells(r, 5200, 1.0, 2)
    d = d[..., 0]
    rad = (np.where(r.random(n) < 0.35, r.random(n) ** 3 * 0.0040 + 0.0006, 0)).astype(np.float32)[i]
    p = smooth(rad, rad * 0.5, d) * (rad > 0)
    metal = r.random(n).astype(np.float32)[i]
    q = mixc(q, np.where((metal > 0.72)[..., None], hexc('#9a7b45'), tint(hexc('#5c5148'), (metal - 0.5) * 0.4)), p * 0.9)
    return q, a * 0.0022 + b * 0.0007 + p * 0.0030 + g * 0.0002


@layer('concrete_floor')
def _(r):
    q, h = cast(r, '#67625a', 1.3)
    q = tint(q, noise(r, 2, 120, 1.0) * 0.05)
    c = cracks(r, 5, 0.0014, 0.04) * smooth(-0.2, 1.0, noise(r, 1, 4, 1.2))
    oil = smooth(0.9, 2.0, noise(r, 1, 12, 1.6))
    q = mixc(q, tint(hexc('#26221f'), noise(r, 10, 200, 1.0) * 0.06), oil * 0.72)
    drops = np.zeros((S, S), np.float32)
    for _ in range(90):
        cx, cy, k = r.random(), r.random(), r.uniform(0.002, 0.011)
        R = np.hypot((X - cx + 0.5) % 1 - 0.5, (Y - cy + 0.5) % 1 - 0.5)
        drops = np.maximum(drops, smooth(k, k * 0.75, R) * r.uniform(0.3, 0.9))
    q = q * (1 - 0.5 * drops)[..., None]
    pop = smooth(1.75, 1.95, noise(r, 5, 140, 0.95))
    q = mixc(q, tint(hexc('#8a8174'), noise(r, 60, 460, 0.4) * 0.10), pop * 0.8)
    return q * (1 - c * 0.65)[..., None], h * 0.6 - c * 0.002 - pop * 0.0028


@layer('checker')
def _(r):
    """tread plate: lozenges in pairs, bright where boots go"""
    n = 24
    u, v = X * n, Y * n
    i, j = np.floor(u), np.floor(v)
    a = np.where((i + j) % 2 == 0, 0.7854, -0.7854)
    fu, fv = (u - i - 0.5) * 2 / n, (v - j - 0.5) * 2 / n
    s, t = fu * np.cos(a) + fv * np.sin(a), -fu * np.sin(a) + fv * np.cos(a)
    loz = 1 - np.hypot(s / 0.034, t / 0.0088)
    up = smooth(-0.05, 0.45, loz)
    q, h = painted_steel(r, '#3c4240', 1.1, 0)
    wear = smooth(-0.9, 1.4, noise(r, 1, 8, 1.4))
    q = mixc(q, tint(hexc('#24211f'), dirt(r) * 0.1), smooth(0.4, 1.8, noise(r, 2, 40, 1.2)) * 0.5)
    q = mixc(q, tint(hexc('#8b8b87'), noise(r, 30, 300, 0.6) * 0.06), up * (0.25 + 0.6 * wear))
    q = q * (1 - 0.35 * np.exp(-((loz + 0.12) / 0.10) ** 2))[..., None]
    seam = np.exp(-((np.minimum(X, 1 - X) * 2) / 0.003) ** 2)
    return q * (1 - 0.6 * seam)[..., None], h * 0.5 + up * 0.0022 - seam * 0.003


@layer('lino')
def _(r):
    """linoleum squares, two browns, polished through to the backing where people turn"""
    n = 7
    d, i, u, v = rows(n, n, lambda k: 0, 0.0010)
    a = r.normal(0, 1, (n * n, 2)).astype(np.float32)
    j = (np.floor(X * n) + np.floor(Y * n)) % 2
    m = warp(noise(r, 3, 160, 1.1, 5, 1), noise(r, 2, 14, 1.5) * 26, noise(r, 2, 14, 1.5) * 26)
    c = np.where((i % 2 == 0)[..., None], hexc('#5b4a3a'), hexc('#4a4338'))
    q = tint(c, m * 0.055 + a[i, 0] * 0.035 + dirt(r) * 0.09)
    sc = smooth(2.0, 2.6, noise(r, 24, 260, 0.55, 5, 1))
    q = mixc(q, flat('#7b705f'), sc * 0.30)
    heel = smooth(2.4, 2.8, noise(r, 14, 160, 0.7, 1, 4))
    q = mixc(q, flat('#1d1a18'), heel * 0.55)
    w = smooth(1.2, 2.2, noise(r, 1, 14, 1.4))
    q = mixc(q, tint(hexc('#83725a'), m * 0.05), w * 0.45)
    e = smooth(-0.0004, 0.0008, d)
    return q * (0.45 + 0.55 * e)[..., None], e * 0.0006 + a[i, 1] * 0.00025 + noise(r, 2, 40, 1.5) * 0.0005 - w * 0.0004


@layer('quarry')
def _(r):
    q, h, d, i = tiles(r, 13, 13, lambda k: 0, 0.005, lambda i, nx: flat('#63392c'), '#4c463e', 0.004, 0.10, 0.0026)
    f = noise(r, 20, 460, 0.7)
    q = tint(q, f * 0.05)
    q = mixc(q, tint(hexc('#2c2622'), f * 0.05), np.clip(0.18 + noise(r, 1, 10, 1.4) * 0.16, 0, 0.7))
    a = r.random(169).astype(np.float32)
    br = smooth(0.45, 0.8, noise(r, 4, 60, 1.1)) * (a[i] > 0.86) * smooth(0, 0.001, d)
    q = mixc(q, tint(hexc('#8a5f4a'), f * 0.08), br * 0.7)
    return q, h + f * 0.00025 - br * 0.0018


@layer('planks')
def _(r):
    """wide floor boards, never varnished, black with oil between the nails"""
    q, h = wood(r, 11, 0.004, '#6d5238', '#4a3420', (1, 2), rings=13, bevel=0.0035, vary=0.13, contrast=0.6, groove=0.10, knots=6)
    g = noise(r, 2, 40, 1.3)
    q = mixc(q, q * hexc('#7c6c5c'), np.clip(0.45 + g * 0.2, 0, 1))
    q = mixc(q, tint(hexc('#8a7356'), noise(r, 40, 460, 0.5, 20, 1) * 0.08), smooth(0.6, 2.0, noise(r, 1, 9, 1.4)) * 0.4)
    v = Y * 11 % 1
    dx = ((X * 4 + 0.13) % 1 - 0.5) * 0.5
    dy = np.minimum(np.abs(v - 0.2), np.abs(v - 0.8)) * 2 / 11
    R = np.hypot(dx, dy)
    nail = smooth(0.0042, 0.0028, R)
    q = q * (1 - 0.45 * np.exp(-(R / 0.010) ** 2))[..., None]
    return mixc(q, flat('#2b2624'), nail), h - nail * 0.0008


# ================================================================ steel, stone, sand
W['steel'] = lambda r: painted_steel(r, '#4d5a54', 0.95, 0.8)
W['yellow'] = lambda r: painted_steel(r, '#a87d22', 1.05, 0.7)
W['red'] = lambda r: painted_steel(r, '#7e2a20', 0.9, 0.5)
W['rust'] = lambda r: rusty(r)


@layer('hazard')
def _(r):
    q, h = painted_steel(r, '#b58a24', 1.0, 0.3)
    b = smooth(-0.02, 0.02, np.abs(((X + Y) * 6) % 1 - 0.5) - 0.25)
    wear = np.clip(b - chips(r, 0.9)[0], 0, 1)
    return mixc(q, tint(hexc('#1d1c1c'), dirt(r) * 0.15), wear), h + wear * 0.0002


@layer('galv')
def _(r):
    """galvanised steel: the frost flowers of zinc, dull with age"""
    d, i, n = cells(r, 2600, 1.0, 2)
    lv = r.random(n).astype(np.float32)[i]
    ang = r.random(n).astype(np.float32)[i] * 6.283
    st = np.sin((X * np.cos(ang) + Y * np.sin(ang)) * 900)
    q = tint(hexc('#74797a'), (lv - 0.5) * 0.10 + st * 0.012 + dirt(r) * 0.08)
    ox = smooth(1.0, 2.2, noise(r, 3, 120, 1.1))
    q = mixc(q, flat('#a3a6a3'), ox * 0.35)
    return mixc(q, rusty(r)[0], chips(r, 0.35)[0] * 0.8), noise(r, 4, 60, 1.5) * 0.0003


@layer('setts')
def _(r):
    """granite setts, crowned, sand and moss between"""
    d, i, u, v = rows(16, 10, lambda k: 0.5 * (k % 2) + 0.13 * np.sin(k * 2.9), 0.010, round_=0.022)
    d = d + noise(r, 5, 70, 1.2) * 0.0035
    a = r.normal(0, 1, (160, 4)).astype(np.float32)
    f, g = noise(r, 20, 460, 0.7), noise(r, 90, 480, 0.3)
    q = hsvary(np.stack([hexc(c) for c in ('#5f5d5b', '#6d6862', '#54504e', '#66605f')])[r.integers(0, 4, 160)][i], a[i, 0] * 0.01, a[i, 1] * 0.1, a[i, 2] * 0.07 + f * 0.06 + g * 0.06)
    k = smooth(-0.004, 0.004, d)
    soil = mixc(tint(hexc('#2f2a24'), g * 0.12), flat('#3a4127'), smooth(0.4, 1.6, noise(r, 3, 50, 1.2)) * 0.7)
    q = mixc(soil, q, k)
    crown = smooth(-0.004, 0.045, d)
    return q, k * 0.004 + crown * 0.010 + f * 0.0006 + a[i, 3] * 0.0015


@layer('asphalt')
def _(r):
    d, i, n = cells(r, 26000, 1.0, 2)
    lv = r.random(n).astype(np.float32)[i]
    e = smooth(0.0002, 0.0026, d[..., 1] - d[..., 0])
    q = tint(hexc('#383735'), (lv - 0.5) * 0.45 + dirt(r) * 0.10) * (0.55 + 0.45 * e)[..., None]
    c = cracks(r, 6, 0.0030, 0.03) * smooth(-0.2, 1.2, noise(r, 1, 5, 1.2))
    tar = smooth(1.5, 1.6, noise(r, 1, 6, 1.6) + noise(r, 8, 60, 1.0) * 0.06)
    q = mixc(q, tint(hexc('#1f1e1e'), (lv - 0.5) * 0.2), tar * 0.8)
    return q * (1 - c * 0.7)[..., None], (e * 0.0022 + lv * 0.0014) * (1 - tar * 0.7) - c * 0.005


@layer('ballast')
def _(r):
    """broken stone between the rails, oil-brown"""
    q, h = np.zeros((S, S, 3), np.float32), np.zeros((S, S), np.float32)
    g = noise(r, 40, 460, 0.5)
    for k, (n, z) in enumerate(((1500, 0.0), (1300, 0.014), (700, 0.026))):
        d, i, m = cells(r, n, 1.0, 2)
        e = d[..., 1] - d[..., 0]
        keep = (r.random(m) < (1.0, 0.75, 0.4)[k]).astype(np.float32)[i]
        body = smooth(0.0015, 0.004, e) * keep
        nx, ny = r.normal(0, 1, m).astype(np.float32)[i], r.normal(0, 1, m).astype(np.float32)[i]
        lv = r.random(m).astype(np.float32)[i]
        face = np.stack([hexc(c) for c in ('#5e5a55', '#6b6156', '#4b4643', '#74685a')])[r.integers(0, 4, m)][i]
        up = smooth(0, 0.020, e)
        c = tint(face, (lv - 0.5) * 0.25 + g * 0.05) * (0.35 + 0.65 * up)[..., None]
        zz = z + up * 0.012 + (nx * (X - 0.5) % 0.05 + ny * (Y - 0.5) % 0.05) * 0.05
        q = mixc(q, c, body)
        h = h * (1 - body) + zz * body
    return mixc(q, q * hexc('#7a6047'), np.clip(0.4 + noise(r, 1, 8, 1.4) * 0.25, 0, 1)), h


@layer('sand')
def _(r):
    """moulding sand: black, damp, shovelled"""
    a, b, g = noise(r, 2, 90, 1.35), noise(r, 30, 470, 0.6), noise(r, 150, 495, 0.0)
    q = tint(hexc('#3d332a'), a * 0.10 + b * 0.08 + g * 0.10)
    d, i, n = cells(r, 1800, 1.0, 2)
    rad = (r.random(n) ** 3 * 0.014 + 0.001).astype(np.float32)[i]
    p = smooth(rad, rad * 0.5, d[..., 0])
    return mixc(q, tint(hexc('#564838'), g * 0.1), p * 0.6), a * 0.006 + b * 0.0012 + p * 0.005 + g * 0.0004


@layer('ember')
def _(r):
    """metal just poured: light, with a skin that forms and tears"""
    a = warp(noise(r, 1, 30, 1.5), noise(r, 1, 10, 1.6) * 60, noise(r, 1, 10, 1.6) * 60)
    f = noise(r, 6, 200, 1.1)
    hot = np.clip(0.62 + a * 0.20 + f * 0.05, 0, 1)
    skin = smooth(0.9, 1.7, noise(r, 2, 60, 1.25) + f * 0.2)
    q = mixc(flat('#ff6a14'), flat('#ffd98a'), hot)
    return mixc(q, tint(hexc('#8a2a0c'), f * 0.2), skin * 0.85), skin * 0.004


@layer('tarp')
def _(r):
    n = 210
    u, v = X * n, Y * n
    o = (np.floor(u) + np.floor(v)) % 2
    t = o * np.sin(np.pi * (u % 1)) + (1 - o) * np.sin(np.pi * (v % 1))
    fold = noise(r, 1, 14, 1.7)
    cr = 1 - np.abs(noise(r, 3, 40, 1.4))
    q = tint(hexc('#3f4736'), (t - 0.6) * 0.14 + fold * 0.05 + cr * 0.03 + dirt(r) * 0.10)
    return mixc(q, q * hexc('#8d8472'), np.clip(noise(r, 2, 40, 1.2) - 0.6, 0, 1) * 0.6), t * 0.0005 + fold * 0.006 + cr * 0.0018


@layer('ceiling')
def _(r):
    """lath and plaster after a century of drips"""
    c, h = painted(r, hexc('#aea590'), 0.8, 0.00028)
    a = noise(r, 1, 12, 1.5)
    st = smooth(0.9, 1.3, a)
    c = mixc(c, c * hexc('#b9966a'), st * 0.5)
    c = mixc(c, c * hexc('#7f6340'), np.exp(-(((a - 1.0) / 0.06) ** 2)) * 0.55)
    k = cracks(r, 16, 0.0010, 0.04) * smooth(-0.3, 1.0, noise(r, 1, 5, 1.2))
    m, rim = chips(r, 0.45, 1.1)
    c = mixc(c * (1 - rim * 0.12)[..., None], tint(hexc('#8b8272'), noise(r, 40, 400, 0.6) * 0.06), m)
    return mixc(c, c * 0.4, k * 0.8), h - k * 0.001 - m * 0.002


@layer('mesh')
def _(r):
    """chain link on black: the game cuts the black away. 5 cm squares standing on a corner"""
    q, h = np.zeros((S, S, 3), np.float32), np.zeros((S, S), np.float32)
    n = 20
    ru = rusty(r)[0]
    for s in (1, -1):
        t = ((X + s * Y) * n) % 1
        d = np.abs(t - 0.5) * 2 / n / 1.4142  # metres from the wire
        m = smooth(0.0052, 0.0036, d)
        lit = np.sqrt(np.clip(1 - (d / 0.0052) ** 2, 0, 1))
        wv = 0.5 + 0.5 * np.sin((X - s * Y) * n * np.pi + (0 if s > 0 else np.pi))
        c = mixc(flat('#8f9391'), ru * 1.4, smooth(0.2, 1.4, noise(r, 3, 120, 1.0)) * 0.7) * (0.55 + 0.45 * lit)[..., None]
        z = m * (0.004 + lit * 0.003 + wv * 0.004)
        q = np.where((z > h)[..., None], q * (1 - m)[..., None] + c * m[..., None], q)
        h = np.maximum(h, z)
    return np.maximum(q, 0.0), h


@layer('grate')
def _(r):
    """open steel flooring on black: bearing bars every 4 cm, twisted rods across every 10"""
    q, h = np.zeros((S, S, 3), np.float32), np.zeros((S, S), np.float32)
    ps = painted_steel(r, '#4a4f4d', 1.2, 0)[0]
    a = np.abs((X * 50 % 1) - 0.5) / 50 * 2
    b = np.abs((Y * 20 % 1) - 0.5) / 20 * 2
    ma, mb = smooth(0.0046, 0.0032, a), smooth(0.0046, 0.0032, b)
    m = np.maximum(ma, mb)
    top = 0.8 + 0.5 * smooth(0.0035, 0.001, np.minimum(a, b))
    return np.maximum(ps * top[..., None], 0.17) * m[..., None], m * 0.01
