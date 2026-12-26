"""The surfaces of Villa Dorada, one function per name in src/maps/estate/look.js. Same rules as surfaces.py: an image is 2 x 2 m, colour (sRGB) and height (m)."""
from kit import *
from surfaces import wood, painted, dirt, tiles, cast, weave, slab

W = {}


def layer(n):
    def w(f):
        W[n] = f
        return f

    return w


def flat(c):
    return np.broadcast_to(hexc(c), (S, S, 3)).astype(np.float32)


def fetch(img, u, v):
    """read a tile at free coordinates (u right, v down, in tiles)"""
    c = [(v % 1) * S - 0.5, (u % 1) * S - 0.5]
    if img.ndim == 2:
        return map_coordinates(img, c, order=1, mode='grid-wrap').astype(np.float32)
    return np.stack([map_coordinates(img[..., k], c, order=1, mode='grid-wrap') for k in range(img.shape[2])], -1).astype(np.float32)


# ================================================================ stone
def vein(r, lo, hi, beta, width, w=0.05, wlo=2, whi=30, sx=1.0, sy=1.0):
    """lines where a slow noise crosses zero, bent by another: 1 in the middle of the vein"""
    n = noise(r, lo, hi, beta, sx, sy)
    n = warp(n, noise(r, wlo, whi, 1.5) * w * S, noise(r, wlo, whi, 1.5) * w * S)
    gy, gx = np.gradient(blur(n, 1.2))
    d = np.abs(n) / (np.hypot(gx, gy) * S + 0.35 * np.abs(n).mean() * 6 + 1e-6)  # about a distance in tiles
    return np.exp(-((d / width) ** 1.25))


def ridge(r, off, k, wd, bend=0.05, rough=0.010, lean=(1, 1)):
    """long veins that all run the same way across the plate: k of them per tile, each one wandering"""
    w = noise(r, 1, 4, 2.0) * bend + noise(r, 3, 24, 1.7) * rough + noise(r, 20, 160, 1.2) * rough * 0.10
    t = (X * lean[0] + Y * lean[1]) * k + off + w * k
    d = np.abs((t + 0.5) % 1 - 0.5) / k
    return np.exp(-((d / wd) ** 1.2))


def calacatta(r):
    """white marble, broad grey clouds that run one way, sharp taupe veins with gold in them"""
    where, where2 = smooth(-0.8, 1.2, noise(r, 1, 5, 1.6)), smooth(-0.4, 1.3, noise(r, 1, 6, 1.6))
    s1 = r.bit_generator.state
    core = ridge(r, 0.25, 1, 0.0065, 0.09, 0.014)
    r.bit_generator.state = s1
    halo = ridge(r, 0.25, 1, 0.075, 0.09, 0.014)
    r.bit_generator.state = s1
    side = ridge(r, 0.225, 1, 0.0030, 0.09, 0.014)
    second = ridge(r, 0.7, 1, 0.0035, 0.12, 0.022)
    cross = ridge(r, 0.1, 1, 0.0022, 0.16, 0.030, (2, -1)) * smooth(0.3, 1.5, noise(r, 1, 6, 1.5))
    cloud = np.clip(noise(r, 1, 30, 1.8) * 0.45 + 0.55, 0, 1.5)
    crystal = noise(r, 40, 480, 0.45)
    q = tint(flat('#eae6de'), crystal * 0.006 + noise(r, 1, 12, 1.6) * 0.012)
    q = mixc(q, tint(flat('#b9b6b1'), crystal * 0.01), np.clip(halo * cloud * (0.25 + 0.75 * where) * 0.72, 0, 0.8))
    q = mixc(q, tint(flat('#86817c'), crystal * 0.02), np.clip(core * (0.25 + 0.75 * where) * 0.85 + second * where2 * 0.6 + cross * 0.45, 0, 0.9))
    gold = smooth(-0.2, 1.0, noise(r, 2, 14, 1.5))
    return mixc(q, flat('#a9824a'), np.clip((side * 0.85 + second * where2 * 0.5 + halo * 0.10) * gold, 0, 0.8))


def slabs(r, img, n, gap, line, vary=0.012, book=True):
    """cut an image into n x n plates laid with a hair joint, every second one turned over, so that the veins open like a book"""
    d, i, u, v = rows(n, n, lambda k: 0, gap)
    ix, iy = np.floor(X * n), np.floor(Y * n)
    fu, fv = u, v
    if book:
        fu = np.where(ix % 2 == 0, u, 1 - u)
        fv = np.where(iy % 2 == 0, v, 1 - v)
    a = r.normal(0, 1, (n * n, 3)).astype(np.float32)
    q = fetch(img, fu * (1.0 if n == 2 else 0.6) / 1 + (0 if book else a[i, 0]), fv * (1.0 if n == 2 else 0.6) + (0 if book else a[i, 1]))
    q = tint(q, a[i, 2] * vary)
    k = smooth(-0.0002, 0.0008, d)
    return mixc(flat(line), q, k), smooth(-0.0004, 0.0008, d) * 0.0005 + noise(r, 1, 6, 1.6) * 0.00012, d


@layer('marble')
def _(r):
    q, h, d = slabs(r, calacatta(r), 2, 0.0014, '#a59e93', book=False)
    return q, h


def marquina(r):
    """black marble with lightning in it"""
    w, w2 = smooth(-0.6, 1.2, noise(r, 1, 5, 1.6)), smooth(0.0, 1.4, noise(r, 1, 7, 1.5))
    q = tint(flat('#17161a'), noise(r, 3, 200, 1.0) * 0.10 + noise(r, 1, 10, 1.4) * 0.12)
    s1 = r.bit_generator.state
    a = ridge(r, 0.3, 1, 0.0042, 0.13, 0.022, (1, -1))
    r.bit_generator.state = s1
    f = ridge(r, 0.3, 1, 0.050, 0.13, 0.022, (1, -1))
    b = ridge(r, 0.8, 1, 0.0022, 0.18, 0.030, (1, -1)) * w2
    c = ridge(r, 0.1, 1, 0.0016, 0.18, 0.034, (1, 2)) * smooth(0.1, 1.4, noise(r, 1, 7, 1.5))
    q = mixc(q, flat('#4b484a'), np.clip(f * w * 0.25, 0, 0.5))
    q = mixc(q, flat('#cfc8ba'), np.clip(a * (0.2 + 0.8 * w) * 0.85 + b * 0.6 + c * 0.5, 0, 0.88))
    return mixc(q, flat('#a8813f'), np.clip((a + b) * smooth(0.2, 1.3, noise(r, 2, 12, 1.4)) * 0.8, 0, 0.8))


@layer('marble_black')
def _(r):
    q, h, d = slabs(r, marquina(r), 2, 0.0012, '#0b0a0b', 0.05, book=False)
    return q, h


@layer('marble_star')
def _(r):
    """floor of the entrance hall, laid by hand: an eight-pointed star of black and gold-brown stone in a ring, white between, every two metres"""
    white, black = calacatta(r), marquina(r)
    b = noise(r, 2, 60, 1.3)
    brown = mixc(tint(flat('#8a5f2e'), b * 0.10), flat('#d9b06a'), vein(r, 2, 16, 1.5, 0.006) * 0.55)
    x, y = (X - 0.5) * 2, (Y - 0.5) * 2  # metres from the middle
    R, A = np.hypot(x, y), np.arctan2(y, x)
    q = white.copy()
    e = lambda d, w=0.0007: smooth(-w, w, d)

    def put(d, c):
        nonlocal q
        q = mixc(q, c, e(d))

    put(0.036 - np.abs(np.maximum(np.abs(x), np.abs(y)) - 0.955), black)
    put(0.006 - np.abs(np.maximum(np.abs(x), np.abs(y)) - 0.895), brown)
    put(0.82 - R, brown * 0.9)
    put(0.80 - R, white)
    put(0.012 - np.abs(R - 0.745), black)
    # points: a kite from the centre to radius L, half dark and half light, which makes it stand up
    for L, wd, n, o in ((0.60, 0.115, 8, np.pi / 8), (0.72, 0.165, 4, np.pi / 4), (0.725, 0.185, 4, 0.0)):
        k = 2 * np.pi / n
        t = (A - o + k / 2) % k - k / 2
        a, c = R * np.cos(t), R * np.sin(t)
        ac = np.abs(c)
        m = np.minimum(a * np.tan(k / 2) * 0.96 - ac, (L - a) * wd / (L - wd / np.tan(k / 2)) - ac)
        put(m, black if n == 4 and o == 0 else (brown if n == 4 else tint(flat('#5d5a57'), b * 0.06)))
        put(np.minimum(m - 0.003, c), white if n == 4 and o == 0 else (tint(flat('#c79a55'), b * 0.06) if n == 4 else tint(flat('#b8b3aa'), b * 0.05)))
    put(0.088 - R, black)
    put(0.070 - R, brown * 1.2)
    for cx, cy in ((0, 0), (0, 1), (1, 0), (1, 1)):
        dx, dy = np.abs(X - cx) * 2, np.abs(Y - cy) * 2
        put(0.10 - (dx + dy) * 0.75, brown)
    q = np.roll(q, S // 2, 0)  # whole stars where the hall meets the great room
    return q, noise(r, 1, 6, 1.6) * 0.00012


@layer('travertine')
def _(r):
    """pale limestone with the holes the water left, plates of 50 x 100"""
    band = noise(r, 3, 90, 1.25, 9, 1)
    pit = smooth(1.25, 1.9, noise(r, 24, 300, 0.6, 4, 1) + band * 0.25)
    base = tint(flat('#cbb693'), band * 0.045 + noise(r, 2, 40, 1.4) * 0.03 + noise(r, 60, 480, 0.4) * 0.02)
    base = mixc(base, flat('#e0d2b6'), np.clip(noise(r, 2, 50, 1.3, 7, 1) * 0.3, 0, 0.6))
    d, i, u, v = rows(4, 2, lambda k: 0.5 * (k % 2), 0.004)
    a = r.random((8, 3)).astype(np.float32)
    q = fetch(base, X + a[i, 0], Y + a[i, 1])
    p = fetch(pit, X + a[i, 0], Y + a[i, 1])
    q = tint(q, (a[i, 2] - 0.5) * 0.10)
    q = mixc(q, tint(flat('#8d7857'), 0 * p), p * 0.62)
    k = smooth(-0.0004, 0.0016, d)
    q = mixc(flat('#8f7f63'), q, k)
    return q, k * 0.0022 - p * 0.0022 + noise(r, 3, 60, 1.5) * 0.0004


@layer('terracotta')
def _(r):
    """hand-made Mexican floor tiles, waxed"""
    P = np.stack([hexc(c) for c in ('#9c5535', '#ab6340', '#8d4a30', '#b57349', '#7f4530')])
    k = r.integers(0, 5, 49)
    q, h, d, i = tiles(r, 7, 7, lambda j: 0, 0.012, lambda i, nx: P[k[i]], '#8a7a66', 0.018, 0.05, 0.0035, 0.0016)
    n = noise(r, 2, 90, 1.3)
    q = mixc(q, tint(flat('#c78b5e'), n * 0.05), smooth(0.5, 2.0, noise(r, 2, 24, 1.4)) * 0.35 * smooth(0, 0.002, d))
    return tint(q, n * 0.05), h


@layer('stone_wall')
def _(r):
    """wine cellar: rough limestone blocks in thick mortar"""
    d, i, u, v = rows(7, 4, lambda k: 0.5 * (k % 2) + 0.13 * np.sin(k * 5), 0.014, round_=0.028)
    n = noise(r, 3, 120, 1.15)
    d = d + noise(r, 5, 50, 1.2) * 0.0035
    a = r.normal(0, 1, (28, 3)).astype(np.float32)
    P = np.stack([hexc(c) for c in ('#a8936f', '#9a8767', '#b5a17d', '#8a7858', '#a58a63')])[r.integers(0, 5, 28)]
    k = smooth(-0.001, 0.005, d)
    q = hsvary(tint(P[i], n * 0.09), a[i, 0] * 0.02, a[i, 1] * 0.08, a[i, 2] * 0.05)
    q = q * (0.72 + 0.28 * smooth(0, 0.03, d))[..., None]
    q = mixc(tint(flat('#8f846f'), noise(r, 30, 460, 0.5) * 0.09), q, k)
    return q, smooth(-0.002, 0.024, d) * 0.018 + n * 0.0032 * k + noise(r, 60, 460, 0.4) * 0.0005


@layer('cobble')
def _(r):
    """the drive: small granite setts laid in scallops"""
    n = 20
    j = np.floor(Y * n)
    row = Y * n + 0.42 * np.abs(np.sin(X * 4 * np.pi)) * 1.0
    j = np.floor(row).astype(int) % n
    d, i, m = cells(r, 20 * 20, 0.34, 3)
    # cells drawn along arcs: warp the plane first
    yy = np.abs(np.sin(X * 2 * np.pi)) * 0.055
    d2 = d[..., 1] - d[..., 0]
    e = warp(d2, np.zeros_like(yy), yy * S)
    ii = map_coordinates(i, [np.mgrid[0:S, 0:S][0] + yy * S, np.mgrid[0:S, 0:S][1]], order=0, mode='grid-wrap')
    a = r.normal(0, 1, (m, 3)).astype(np.float32)
    P = np.stack([hexc(c) for c in ('#7f7a74', '#8f8981', '#6d6a68', '#9a9184', '#837566')])[r.integers(0, 5, m)]
    g = noise(r, 40, 480, 0.5)
    k = smooth(0.0035, 0.0085, e + noise(r, 20, 200, 1.0) * 0.0006)
    q = tint(P[ii], a[ii, 0] * 0.07 + g * 0.06 + dirt(r) * 0.08)
    q = mixc(tint(flat('#4d463b'), noise(r, 40, 480, 0.4) * 0.12), q, k)
    return q, smooth(0.002, 0.022, e) * 0.012 + a[ii, 1] * 0.0012 * k + g * 0.0004


@layer('mosaic')
def _(r):
    """glass mosaic of the pool, 25 mm, blues with gold strewn in"""
    n = 72
    P = np.stack([hexc(c) for c in ('#1f6f8c', '#2b86a0', '#195a7a', '#3c9fb0', '#17486a', '#59b4bd', '#c9a24a')])
    k = r.choice(7, n * n, p=[0.24, 0.22, 0.17, 0.14, 0.12, 0.09, 0.02])
    d, i, u, v = rows(n, n, lambda j: 0, 0.0030, round_=0.003)
    a = r.normal(0, 1, (n * n, 4)).astype(np.float32)
    q = tint(P[k[i]], a[i, 0] * 0.06 + ((u - 0.5) * a[i, 1] + (v - 0.5) * a[i, 2]) * 0.10)
    e = smooth(-0.0002, 0.0012, d)
    return mixc(tint(flat('#a9b7b6'), noise(r, 60, 480, 0.4) * 0.04), q, e), e * 0.0016 + ((u - 0.5) * a[i, 1] + (v - 0.5) * a[i, 2]) * 0.0007 * e


# ================================================================ wood and panels
def veneer(r, a, b, rings=18, contrast=0.6):
    q, h = wood(r, 1, 0.0, a, b, joints=False, rings=rings, bevel=1e-6, vary=0.02, contrast=contrast, groove=1.0, depth=0.0, pore=0.08)
    return q, h * 0.4


@layer('parquet')
def _(r):
    """oak in herringbone, 7 x 35 cm, oiled dark"""
    N, k = 20, 5
    u, v = (X + Y) * N, (X - Y) * N
    i, j = np.floor(u).astype(int), np.floor(v).astype(int)
    t = (i - j) % (2 * k)
    hor = t < k
    oi, oj = np.where(hor, i - t, i), np.where(hor, j, j - (2 * k - 1 - t))
    along, across = np.where(hor, u - oi, v - oj), np.where(hor, v - oj, u - oi)
    d = np.minimum(np.minimum(along, k - along), np.minimum(across, 1 - across)) * (2 / N / 1.4142)
    key = ((oi % N) * 131 + (oj % N) * 7 + hor * 3571) % 9973  # the same plank on both sides of the seam
    ta = r.random((9973, 4)).astype(np.float32)[key]
    Q, H = veneer(r, '#a27443', '#6b4524', 26, 0.7)
    q = fetch(Q, along / N / 1.4142 + ta[..., 0], across / N / 1.4142 + ta[..., 1])
    q = hsvary(q, (ta[..., 2] - 0.5) * 0.06, (ta[..., 3] - 0.5) * 0.2, (ta[..., 2] - 0.5) * 0.30 + np.where(hor, 0.02, -0.02))
    e = smooth(0.0002, 0.0016, d)
    return aged_(r, q) * (0.42 + 0.58 * e)[..., None], e * 0.0006 + fetch(H, along / N / 1.4142 + ta[..., 0], across / N / 1.4142 + ta[..., 1]) * 0.6


def aged_(r, q, k=0.05):
    return tint(q, dirt(r) * k)


def frames(xs, ys):
    """distance to the edge of the nearest rectangle (metres, inside positive). xs, ys: lists of (from, to) in metres from the left and from the floor"""
    x, y = X * 2, (1 - Y) * 2
    d = np.full((S, S), -9.0, np.float32)
    for a, b in xs:
        for c, e in ys:
            for o in (-2, 0, 2):
                for p in (-2, 0, 2):
                    d = np.maximum(d, np.minimum(np.minimum(x + o - a, b - x - o), np.minimum(y + p - c, e - y - p)))
    return d


def lacquer(r, c):
    b = noise(r, 40, 400, 0.6, 1, 14)
    return tint(flat(c), b * 0.006 + dirt(r) * 0.014), b * 0.00003 + noise(r, 2, 20, 1.7) * 0.0002


GOLD = '#b98d42'


def bead(q, h, d, at, w, gold=True, r=None):
    """a half-round moulding on the line d = at"""
    p = 1 - ((d - at) / w) ** 2
    m = smooth(0, 0.12, p)
    if gold:
        q = mixc(q, tint(flat(GOLD), noise(r, 20, 300, 0.7) * 0.10 + p * 0.10), m)
    q = q * (1 - 0.45 * np.exp(-((np.abs(d - at) - w) / 0.0022) ** 2))[..., None]
    return q, h + np.sqrt(np.clip(p, 0, 1)) * w * 0.9


@layer('wainscot')
def _(r):
    """the lower part of the white walls, up to 92 cm: raised fields, a heavy rail on top"""
    q, h = lacquer(r, '#ddd4c2')
    d = frames([(0.07, 0.93), (1.07, 1.93)], [(0.20, 0.76)])
    q, h = bead(q, h, d, 0.0, 0.009, True, r)
    q = q * (1 - 0.16 * np.exp(-(((d - 0.055) / 0.004) ** 2)))[..., None]
    h = h + smooth(0.045, 0.075, d) * 0.010
    y = (1 - Y) * 2
    for a, w, g in ((0.86, 0.018, False), (0.895, 0.010, True)):
        q, h = bead(q, h, y, a, w, g, r)
    return q, h


@layer('panel_white')
def _(r):
    """above it: tall frames from 98 cm to 2.60 m (the picture starts again at 2 m), a gilt bead and a thin inner line"""
    q, h = lacquer(r, '#e0d8c7')
    d = frames([(0.07, 0.93), (1.07, 1.93)], [(1.00, 2.58)])
    q, h = bead(q, h, d, 0.0, 0.011, True, r)
    q, h = bead(q, h, d, 0.040, 0.004, False, r)
    m = smooth(0.045, 0.047, d)
    q = mixc(q, q * hexc('#f6f1e6'), m * 0.6)
    y = (1 - Y) * 2
    # little corner flourishes
    x = (X * 2) % 1.0
    for cx in (0.07, 0.93):
        for cy, s in ((1.00, 1), (0.58, -1)):
            u, v = np.abs(x - cx), (y - cy) * s
            R = np.hypot(u - 0.10, v - 0.10)
            a = (np.abs(R - 0.055) < 0.0055) & ((u < 0.13) & (v < 0.13)) & (x > 0.07) & (x < 0.93)
            q = mixc(q, flat(GOLD), blur(a.astype(np.float32), 0.8))
            h = h + blur(a.astype(np.float32), 1.0) * 0.004
    return q, h


@layer('panel_dark')
def _(r):
    """walnut, book-matched, frames with a brass line let in"""
    Q, H = veneer(r, '#6a4426', '#35200f', 14, 0.95)
    u = X * 4 % 1
    s = np.floor(X * 4).astype(int)
    o = np.repeat(r.random(2).astype(np.float32), 2)[s]  # neighbours are cut from one block and turned over
    x = np.where(s % 2 == 0, u, 1 - u)
    q, h = fetch(Q, Y * 1.0 + o, x * 0.25 + o * 0.7), fetch(H, Y + o, x * 0.25 + o * 0.7)
    d = frames([(0.06, 0.94), (1.06, 1.94)], [(0.16, 0.92), (1.04, 1.94)])
    rail = d < 0
    Q2, H2 = veneer(r, '#59381f', '#2c1a0c', 14, 0.7)
    q = np.where(rail[..., None], np.where((np.abs((X * 2 + 0.06) % 1 - 0.06) < 0.06)[..., None], np.rot90(Q2, 1), Q2), q)
    h = np.where(rail, H2, h)
    q, h = bead(q, h, d, 0.0, 0.008, False, r)
    q = mixc(q, flat('#b8903f'), smooth(0.0026, 0.0014, np.abs(d - 0.045)))
    return tint(q, dirt(r) * 0.05), h - smooth(0, 0.004, d) * 0.006 - (np.abs(d - 0.045) < 0.0022) * 0.0004


@layer('coffer')
def _(r):
    """ceiling in deep square boxes, white with gold leaf in the hollows"""
    q, h = lacquer(r, '#dbd1bd')
    x, y = np.abs((X * 2) % 1 - 0.5), np.abs((Y * 2) % 1 - 0.5)
    d = 0.40 - np.maximum(x, y)
    leaf_ = tint(flat('#a57e3b'), noise(r, 4, 60, 1.2) * 0.10 + noise(r, 40, 400, 0.5) * 0.05)
    q = mixc(q, leaf_, smooth(0.075, 0.078, d))
    for a, w, g in ((0.0, 0.010, True), (0.030, 0.014, False), (0.066, 0.009, True)):
        q, h = bead(q, h, d, a, w, g, r)
    q = q * (1 - 0.38 * smooth(0.0, 0.03, d) * smooth(0.12, 0.05, d))[..., None]
    h = h - smooth(-0.005, 0.07, d) * 0.045
    R, A = np.hypot(x, y), np.arctan2(y, x)
    ro = 0.13 * (0.62 + 0.38 * np.abs(np.cos(4 * A)) ** 0.7) - R
    q = mixc(q, tint(flat('#e3d9c4'), 0 * R), smooth(0, 0.004, ro))
    q, h = bead(q, h, 0.045 - R, 0, 0.010, True, r)
    return q, h + smooth(0, 0.03, ro) * 0.014


@layer('beams')
def _(r):
    """dark beams over whitewashed boards"""
    Q, H = wood(r, 10, 0.004, '#8d7252', '#66503a', joints=False, rings=9, bevel=0.003, vary=0.07, knots=4, groove=0.25)
    Q = mixc(Q, flat('#c9bda3'), np.clip(0.62 + noise(r, 4, 200, 1.1) * 0.12, 0, 0.9))
    B_, HB = wood(r, 8, 0.0, '#4a3120', '#2b1a0f', joints=False, rings=9, bevel=1e-6, vary=0.05, along='y', knots=4, groove=1.0)
    x = np.abs((X * 3) % 1 - 0.5) * 2 / 3
    d = 0.085 - x
    m = smooth(0, 0.002, d)
    q = mixc(Q * (1 - 0.6 * np.exp(-np.maximum(-d, 0) / 0.03))[..., None], B_, m)
    return q, H + smooth(-0.002, 0.012, d) * 0.055 + HB * m


@layer('garage_door')
def _(r):
    """bronze slats"""
    v = Y * 12 % 1
    q = tint(flat('#4a3a2c'), noise(r, 40, 480, 0.4, 30, 1) * 0.05 + dirt(r) * 0.05)
    d = np.minimum(v, 1 - v) * 2 / 12
    q = q * (0.35 + 0.65 * smooth(0.001, 0.006, d))[..., None]
    return q, smooth(0, 0.007, d) * 0.012


# ================================================================ walls
@layer('stucco')
def _(r):
    """outside: white lime render, floated by hand"""
    t = noise(r, 3, 60, 1.3)
    g = noise(r, 60, 480, 0.45)
    s = noise(r, 6, 200, 1.0, 3, 1)
    q = tint(flat('#d9cfbc'), t * 0.018 + g * 0.022 + s * 0.012 + dirt(r) * 0.03)
    return q, t * 0.0012 + g * 0.00045 + s * 0.0006


@layer('plaster')
def _(r):
    """Venetian plaster: thin coats laid on with a steel trowel and polished, warm sand"""
    q = flat('#c6ad85').copy()
    h = np.zeros((S, S), np.float32)
    for k in range(4):
        a = warp(noise(r, 3, 24, 1.1, 1.8, 1), noise(r, 2, 14, 1.4) * 22, noise(r, 2, 14, 1.4) * 22)
        e = smooth(0.0, 0.35, a)
        q = mixc(q, tint(flat(('#d2bb95', '#bda176', '#ccb48c', '#d9c5a2')[k]), a * 0.02), e * 0.42)
        h += e * 0.00007
    return tint(q, noise(r, 2, 90, 1.2) * 0.012), h


def damaskmask(n=2):
    """a big ogee figure, mirrored left and right, half a step over in the next column"""
    m, e = np.zeros((S, S), np.float32), np.zeros((S, S), np.float32)
    for sh in (0, 0.5):
        u, v = ((X * n + sh) % 1 - 0.5), ((Y * 2 + sh) % 1 - 0.5)
        u, v = np.abs(u) / n * 2, v  # metres, symmetrical
        R = lambda cx, cy, a, l, w: (lambda p, q: smooth(0, 0.004, w * np.sin(np.pi * np.clip(p / l, 0, 1) ** 0.75) - np.abs(q + 0.22 * w * np.sin(np.pi * p / l))) * (p > 0) * (p < l))((u - cx) * np.cos(a) + (v - cy) * np.sin(a), -(u - cx) * np.sin(a) + (v - cy) * np.cos(a))
        for a, l, w, cy in ((-1.57, 0.36, 0.055, 0.02), (-1.05, 0.30, 0.040, 0.06), (-0.55, 0.26, 0.036, 0.10), (-0.05, 0.22, 0.032, 0.12), (0.55, 0.20, 0.030, 0.12), (1.15, 0.17, 0.026, 0.14), (1.57, 0.20, 0.030, 0.16)):
            m = np.maximum(m, R(0, cy, a, l, w))
        for cy, r0 in ((-0.10, 0.030), (0.12, 0.040)):
            q = r0 - np.hypot(u, v - cy)
            e = np.maximum(e, smooth(0, 0.003, q))
        o = np.abs(u - 0.235 * np.cos(np.pi * v) ** 2 - 0.012)
        e = np.maximum(e, smooth(0.008, 0.004, o) * 0.9)
        for t in np.arange(-0.44, 0.45, 0.08):
            q = 0.013 - np.hypot(u - 0.235 * np.cos(np.pi * t) ** 2 - 0.012, v - t)
            e = np.maximum(e, smooth(0, 0.003, q))
    return m, np.clip(e, 0, 1)


@layer('damask')
def _(r):
    """silk on the wall: midnight teal, the figure woven in old gold"""
    m, e = damaskmask()
    n = noise(r, 60, 480, 0.4, 1, 18)
    n2 = noise(r, 60, 480, 0.4, 18, 1)
    q = tint(flat('#1f3a3c'), n * 0.05 + dirt(r) * 0.05)
    k = np.clip(m + e, 0, 1)
    q = mixc(q, tint(flat('#a88447'), n2 * 0.07 + dirt(r) * 0.04), k * 0.92)
    q = q * (1 - 0.35 * np.exp(-(((k - 0.5) / 0.22) ** 2)))[..., None]
    return q, k * 0.0006 + n * 0.00005


@layer('blush')
def _(r):
    m, e = damaskmask()
    n = noise(r, 60, 480, 0.4, 1, 18)
    q = tint(flat('#d3aba0'), n * 0.02 + dirt(r) * 0.03)
    q = mixc(q, tint(flat('#e6cbbf'), n * 0.02), np.clip(m, 0, 1) * 0.85)
    q = mixc(q, flat('#c39a57'), e * 0.85)
    return q, (m + e) * 0.0004


@layer('emerald')
def _(r):
    """grass cloth in bottle green"""
    q, h = weave(r, '#1f4a38', 160, 0.16, slub=0.14)
    return tint(q, noise(r, 2, 9, 1.4) * 0.05), h


def tufts(n, k=1.0):
    """buttons on a lozenge grid, folds between them -> height 0..1, fold 0..1, button distance"""
    a, b = X * n, Y * n
    u, v = (a + b), (a - b)
    du, dv = np.abs((u + 0.5) % 1 - 0.5), np.abs((v + 0.5) % 1 - 0.5)
    fold = np.minimum(du, dv)
    R = np.hypot(du, dv)
    h = (np.sin(np.pi * np.clip(du, 0, 0.5)) * np.sin(np.pi * np.clip(dv, 0, 0.5))) ** 0.45
    return h.astype(np.float32), np.exp(-((fold / 0.035) ** 1.0)).astype(np.float32), R.astype(np.float32)


@layer('velvet')
def _(r):
    """the bar and the cinema: walls upholstered in oxblood velvet, tall padded channels"""
    u = np.abs((X * 10) % 1 - 0.5) * 2
    p = np.sqrt(np.clip(1 - u**2.4, 0, 1))
    nap = noise(r, 60, 480, 0.35)
    crush = noise(r, 3, 40, 1.3, 1, 3)
    q = tint(flat('#5c1420'), nap * 0.07 + crush * 0.10)
    q = mixc(q, tint(flat('#8e2f38'), nap * 0.06), np.clip((1 - p) * 0.0 + (1 - p**0.6) * 0.55 * smooth(0.99, 0.80, u) + np.clip(crush, 0, 2) * 0.08, 0, 1))
    q = q * (0.25 + 0.75 * smooth(1.0, 0.86, u))[..., None]
    return q, p * 0.022 + nap * 0.0002 + crush * 0.0006


def plush(r, c, light, k=0.045):
    nap = noise(r, 60, 480, 0.35)
    crush = warp(noise(r, 2, 16, 1.7), noise(r, 2, 8, 1.6) * 16, noise(r, 2, 8, 1.6) * 16)
    q = tint(flat(c), nap * 0.05 + crush * k)
    return mixc(q, flat(light), np.clip(crush * 0.07, 0, 0.25)), nap * 0.0002 + crush * 0.0005


W['velvet_green'] = lambda r: plush(r, '#154539', '#3d7d68')
W['velvet_gold'] = lambda r: plush(r, '#93702f', '#c9a558')


@layer('fabric_linen')
def _(r):
    """cream boucle: loops of thick yarn"""
    d, i, n = cells(r, 14000, 1.0, 2)
    lv = r.random(n).astype(np.float32)[i]
    t = 1 - np.clip(d[..., 0] * S / 8.0, 0, 1)
    q = tint(flat('#d8cdb8'), (t - 0.55) * 0.22 + (lv - 0.5) * 0.08 + dirt(r) * 0.02)
    return q, t * 0.0045 + lv * 0.001


@layer('leather')
def _(r):
    """cognac leather, buttoned"""
    h, f, R = tufts(6)
    d, i, n = cells(r, 24000, 1.0, 2)
    e = smooth(0, 0.0028, d[..., 1] - d[..., 0])
    q = tint(flat('#6f3a1f'), noise(r, 2, 30, 1.4) * 0.07 + (e - 0.5) * 0.07 + (h - 0.7) * 0.42)
    q = q * (1 - 0.45 * f)[..., None]
    b = smooth(0.075, 0.060, R)
    q = mixc(q, flat('#7d4526'), b)
    return q, h * 0.016 - f * 0.002 + b * 0.006 + e * 0.0003


@layer('carpet')
def _(r):
    """deep pile, charcoal with a gold thread lattice"""
    d, i, n = cells(r, 26000, 1.0, 2)
    lv = r.random(n).astype(np.float32)[i]
    jx, jy = (r.random(n).astype(np.float32)[i] - 0.5) * 6, (r.random(n).astype(np.float32)[i] - 0.5) * 6
    t = 1 - np.clip(d[..., 0] * S / 5.2, 0, 1)
    u, v = (X * 8 + Y * 8), (X * 8 - Y * 8)
    g = np.minimum(np.abs((u + 0.5) % 1 - 0.5), np.abs((v + 0.5) % 1 - 0.5))
    m = warp(((g < 0.035) | (np.hypot((u + 0.5) % 1 - 0.5, (v + 0.5) % 1 - 0.5) < 0.13)).astype(np.float32), jx, jy)
    q = mixc(flat('#2f2a2c'), flat('#8a6a35'), m)
    return tint(q, (lv - 0.5) * 0.30 + (t - 0.5) * 0.42 + noise(r, 2, 30, 1.4) * 0.05), t * 0.0040 + lv * 0.0014


@layer('persian')
def _(r):
    """what small rugs and runners are cut from: a dense field of palmettes on red"""
    m, e = damaskmask(4)
    d, i, n = cells(r, 30000, 0.9, 2)
    lv = r.random(n).astype(np.float32)[i]
    jx, jy = (r.random(n).astype(np.float32)[i] - 0.5) * 4, (r.random(n).astype(np.float32)[i] - 0.5) * 4
    t = 1 - np.clip(d[..., 0] * S / 5.0, 0, 1)
    q = flat('#5e1c1e').copy()
    q = mixc(q, flat('#1f2c46'), warp(m, jx, jy))
    q = mixc(q, flat('#c2a268'), warp(e, jx, jy) * 0.9)
    return tint(q, (lv - 0.5) * 0.16 + (t - 0.5) * 0.24 + dirt(r) * 0.05), t * 0.0024 + lv * 0.0006


@layer('zebra')
def _(r):
    n = warp(np.sin((X * 7 + 0.9 * np.sin(Y * 2 * np.pi) * 0.6 + noise(r, 1, 6, 1.5) * 0.30) * 2 * np.pi) + noise(r, 2, 30, 1.4) * 0.35, noise(r, 8, 80, 1.1) * 6, noise(r, 8, 80, 1.1) * 6)
    hair = noise(r, 50, 480, 0.4, 1, 10)
    q = mixc(tint(flat('#d8ccb4'), hair * 0.05), tint(flat('#1f1a17'), hair * 0.12), smooth(0.02, 0.22, n))
    return q, hair * 0.0004


@layer('gold')
def _(r):
    """polished brass with the finest of scratches"""
    b, n = noise(r, 120, 490, 0.2, 16, 1), noise(r, 1, 10, 1.6)
    return tint(flat('#cfa562'), b * 0.022 + n * 0.022), b * 0.00001 + n * 0.00012


@layer('ceiling')
def _(r):
    """smooth plaster, painted this year"""
    n = noise(r, 30, 420, 0.5, 1, 6)
    return tint(flat('#e4ddcf'), n * 0.010 + noise(r, 1, 5, 1.6) * 0.012), n * 0.00006


@layer('lacquer')
def _(r):
    """frames of doors and windows, skirting, the edges of what is white: sprayed and rubbed down, not a brush mark in it"""
    return lacquer(r, '#e6dfd0')


@layer('steel_wall')
def _(r):
    """the vault: brushed plates, a rim of bolts"""
    b = noise(r, 30, 480, 0.35, 1, 40)
    q = tint(flat('#7d8488'), b * 0.06 + dirt(r) * 0.06)
    d, i, u, v = rows(2, 2, lambda k: 0, 0.006, round_=0.02)
    q = q * (0.3 + 0.7 * smooth(-0.001, 0.003, d))[..., None]
    x, y = np.minimum(u, 1 - u), np.minimum(v, 1 - v)
    t = (np.maximum(u, v) * 0)
    B1 = np.hypot((u * 8 % 1 - 0.5) / 8, y - 0.045)
    B2 = np.hypot((v * 8 % 1 - 0.5) / 8, x - 0.045)
    R = np.minimum(B1, B2)
    q = q * (1 - 0.5 * np.exp(-(((R - 0.013) / 0.003) ** 2)))[..., None]
    return q, smooth(0, 0.004, d) * 0.004 + smooth(0.012, 0.004, R) * 0.006 + b * 0.00005


@layer('epoxy')
def _(r):
    """garage: poured resin, pearl grey. Also what the paint of the cars is made from, so there is next to nothing in it"""
    return tint(flat('#5d6165'), noise(r, 1, 6, 1.8) * 0.012 + noise(r, 200, 490, 0.1) * 0.012), noise(r, 1, 5, 1.8) * 0.00006


@layer('tile_white')
def _(r):
    """zellige: glazed by hand, no two alike"""
    q, h, d, i = tiles(r, 18, 18, lambda k: 0, 0.0018, lambda i, nx: flat('#d8d2c4'), '#a79f90', 0.004, 0.045, 0.0024, 0.0016)
    n = noise(r, 3, 60, 1.4)
    return tint(q, n * 0.025), h + n * 0.0003 * smooth(0, 0.003, d)


# ================================================================ palms
@layer('bark')
def _(r):
    """trunk of a royal palm: grey, ringed where fronds have fallen"""
    y = Y * 11 + noise(r, 2, 10, 1.4) * 0.08
    f = y % 1
    ring = np.exp(-((np.minimum(f, 1 - f) / 0.06) ** 2))
    n = noise(r, 20, 460, 0.7, 1, 5)
    q = tint(flat('#8f8270'), n * 0.09 + noise(r, 2, 40, 1.3) * 0.08 - ring * 0.40)
    return q, n * 0.0012 - ring * 0.008 + (1 - f) * 0.006


@layer('blade')
def _(r):
    """two single leaves, two fronds of a palm (stem in the middle, leaflets to both sides), tips to the right, black around"""
    import surfaces

    q, h = surfaces.L['blade'](r)
    top = Y >= 0.5
    q, h = np.where(top[..., None], 0, q), np.where(top, 0, h)
    for row, (cols, lean) in enumerate(((('#5f7a3a', '#6f8a45', '#4c6a30'), 0.85), (('#56713a', '#7d8f4a', '#465f2c'), 1.05))):
        y0 = 0.75 - 0.125 + row * 0.25 + 0.0
        cy = 0.5 + 0.125 + row * 0.25
        C = [hexc(c) for c in cols]
        n = 58
        for side in (-1, 1):
            for k in range(n):
                t = 0.05 + 0.92 * k / (n - 1)
                L_ = 0.118 * np.sin(np.pi * np.clip(0.18 + 0.80 * t, 0, 1)) ** 0.6 * r.uniform(0.92, 1.04)
                a = lean * r.uniform(0.9, 1.1) * (1.0 - 0.45 * t)
                dx, dy = np.cos(a), np.sin(a) * side
                l = L_ / max(np.sin(a), 0.35) * 0.96
                x0 = 0.02 + 0.94 * t
                u, v = (X - x0) * dx + (Y - cy) * dy, -(X - x0) * dy + (Y - cy) * dx
                w = 0.0060 * np.sin(np.pi * np.clip(u / l, 0, 1) ** 0.55 * 0.98 + 0.02)
                m = (u > 0) & (u < l) & (np.abs(v) < w) & (np.abs(Y - cy) < 0.1225) & (X < 0.985)
                g = C[int(r.integers(3))] * r.uniform(0.85, 1.12)
                s = (1.0 + 0.25 * np.exp(-((v / 0.0009) ** 2)) + 0.18 * np.sign(v) - 0.25 * (u / l - 0.4))[..., None] * g
                q = np.where(m[..., None], s, q)
                h = np.where(m, 0.004 - np.abs(v) * 0.5, h)
        st = (np.abs(Y - cy) < 0.0052 * (1.15 - X)) & (X > 0.004) & (X < 0.97)
        q = np.where(st[..., None], hexc('#8d8a4e') * (1.1 - np.abs(Y - cy) * 60)[..., None], q)
        h = np.where(st, 0.012, h)
    return q.astype(np.float32), h.astype(np.float32)
