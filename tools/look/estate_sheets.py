"""The sheets of Villa Dorada: doors, paintings, carpets and what the house lives on. src/house/layers.js says where each one sits (ESTATE_SPRITES)."""
import os, re
from kit import *
from PIL import Image, ImageDraw, ImageFont
from sheets import Pic, HERE

K = S // 128
P = {}
SERIF = '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf'
GOLD = '#b98d42'


def pic(*names, bg='#888'):
    def w(f):
        for n in names:
            P[n] = (f, bg)
        return f

    return w


def table():
    t = open(os.path.join(HERE, '..', '..', 'src', 'house', 'layers.js')).read()
    a = t[t.index('ESTATE_SPRITES = {') :]
    a = a[: a.index('\n};')]
    return {m[0]: (m[1], *[int(v) for v in m[2].split(',')]) for m in re.findall(r"(\w+): \['(\w+)', ([\d, ]+)\]", a)}


def W(p):
    return p.w / K, p.h / K


def nz(p, s, a=1.0):
    g = gaussian_filter(p.r.standard_normal((p.h, p.w)), np.array(s if isinstance(s, tuple) else (s, s)) * K / 4).astype(np.float32)
    return g / (g.std() + 1e-9) * a


def put(p, m, c, a=1.0):
    """paint c where the mask m (0..1) is"""
    c = hexc(c) if isinstance(c, str) else c
    k = np.clip(m, 0, 1)[..., None] * a
    p.c = p.c * (1 - k) + c * k


e = lambda d, w=0.12: np.clip(d / w + 0.5, 0, 1)


def seg(p, x0, y0, x1, y1):
    dx, dy = x1 - x0, y1 - y0
    t = np.clip(((p.x - x0) * dx + (p.y - y0) * dy) / (dx * dx + dy * dy + 1e-9), 0, 1)
    return np.hypot(p.x - x0 - t * dx, p.y - y0 - t * dy)


def poly(p, pts, soft=0.0):
    im = Image.new('L', (p.w, p.h))
    ImageDraw.Draw(im).polygon([(x * K, y * K) for x, y in pts], fill=255)
    m = np.asarray(im, np.float32) / 255
    return gaussian_filter(m, 0.8 + soft * K)


def curve(pts, n=14):
    """a smooth closed line through the points"""
    q, N = [], len(pts)
    for i in range(N):
        a, b, c, d = (np.array(pts[(i + k) % N], float) for k in (-1, 0, 1, 2))
        for t in np.arange(n) / n:
            q.append(tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3)))
    return q


def serif(p, x, y, t, size, c, a=1.0):
    im = Image.new('L', (p.w, p.h))
    ImageDraw.Draw(im).text((x * K, y * K), t, 255, ImageFont.truetype(SERIF, max(4, int(size * K))), anchor='mm')
    m = np.asarray(im, np.float32) / 255 * a
    put(p, m, c)
    return m


# ================================================================ doors
@pic('door_iron', bg='#17120f')
def _(p):
    """front and terrace doors: black iron scrolls over amber glass, brass edges"""
    d = p.box(4, 5, 50, 98, 24)
    d = np.minimum(np.where(p.y > 40, p.box(4, 5, 50, 98, 0.5), d), 99)
    g = p.vgrad('#e9bd78', '#8a5a2c') * (0.7 + 0.5 * np.exp(-(((p.x - 29) / 20) ** 2 + ((p.y - 45) / 40) ** 2)))[..., None]
    p.put(d, g, -4, 0.5, ao=0.5)
    p.c *= (1 + nz(p, (6, 1.5)) * 0.03 * e(d))[..., None]
    iron = np.full((p.h, p.w), 9.0, np.float32)
    for x in (16.5, 29, 41.5):
        iron = np.minimum(iron, np.abs(p.x - x) - 0.42)
    for y in (24, 47, 70, 93):
        iron = np.minimum(iron, np.abs(p.y - y) - 0.42)
    for cx in (10.4, 22.8, 35.2, 47.6):  # scrolls, one pair in every field
        for cy in (35.5, 58.5, 81.5):
            for s in (-1, 1):
                x, y = p.x - cx, (p.y - cy) * s
                for m in (-1, 1):
                    u, v = x * m - 0.1, y - 5.2
                    R, A = np.hypot(u - 2.2, v), np.arctan2(v, u - 2.2)
                    for k in range(-1, 3):
                        r_ = 0.55 + 0.30 * (A + 2 * np.pi * k)
                        iron = np.minimum(iron, np.where((r_ > 0.4) & (r_ < 2.5), np.abs(R - r_) - 0.30, 9))
            iron = np.minimum(iron, np.maximum(np.abs(p.x - cx) * 1.0 + np.abs(p.y - cy) * 0.6 - 1.5, 0) - 0.02)
    m = e(-iron) * e(d)
    p.shade(np.exp(-np.maximum(iron, 0) / 0.5) * e(d), -0.35)
    put(p, m, '#15110f')
    p.z += m * 9e-3
    p.shade(np.clip(-iron, 0, 0.4) * 2.0 * e(d), 0.5)
    q = 0.55 - np.abs(d + 0.5)
    p.put(q, GOLD, 5, 0.4)
    b = p.box(6, 107, 46, 15, 0.4)
    p.put(0.35 - np.abs(b - 1), GOLD, 3, 0.3)
    k = p.box(48.6, 56, 2.0, 26, 1.0)
    p.put(k, '#c79a4c', 16, 1.0)
    p.shade(e(k) * np.exp(-(((p.x - 49.3) / 0.35) ** 2)), 0.7)
    p.grit(0.015, 0.04)


@pic('door_salon', bg='#dcd3c0')
def _(p):
    p.c *= (1 + nz(p, (18, 0.9)) * 0.006)[..., None]
    for x, y, w, h in ((8, 9, 42, 42), (8, 57, 42, 13), (8, 76, 42, 42)):
        d = p.box(x, y, w, h, 0.2)
        p.put(0.5 - np.abs(d), GOLD, 6, 0.5)
        p.shade(np.exp(-(((d - 0.9) / 0.35) ** 2)), -0.28)
        p.shade(np.exp(-(((d - 3.6) / 0.4) ** 2)), -0.14)
        p.z += smooth(2.6, 4.4, d) * 7e-3 - smooth(0, 0.8, d) * 5e-3
    for y in (30, 97):  # a carved rosette in each big field
        R, A = np.hypot(p.x - 29, p.y - y), np.arctan2(p.y - y, p.x - 29)
        q = 6 * (0.6 + 0.4 * np.abs(np.cos(4 * A))) - R
        p.shade(np.exp(-((q / 0.35) ** 2)), -0.22)
        p.z += smooth(0, 1.2, q) * 5e-3
        p.put(1.5 - R, GOLD, 5, 1)
    d = p.box(50.4, 58, 4.4, 14, 2)
    p.put(d, '#a98243', 3, 0.6)
    k = p.box(45.2, 62.4, 8.6, 1.9, 0.9)
    p.put(k, '#d0a558', 15, 0.9)
    p.shade(e(k) * np.exp(-(((p.y - 63) / 0.3) ** 2)), 0.6)
    p.put(p.disc(52.6, 68.6, 0.6), '#2a2218')
    p.grit(0.008, 0.02)


# ================================================================ paintings: oil, thick enough to feel
def oil(p, k=1.0):
    s = nz(p, (0.8, 4)) * 0.6 + nz(p, (4, 0.8)) * 0.4
    p.c = np.clip(p.c * (1 + s * 0.045 * k)[..., None] + (nz(p, 1.2) * 0.010 * k)[..., None], 0, 1)
    p.z += s * 0.0006 * k
    w, h = W(p)
    v = ((p.x / w - 0.5) ** 2 + (p.y / h - 0.5) ** 2) * 1.1
    p.shade(v, -0.45)


@pic('pt_boss', bg='#2a1d14')
def _(p):
    """the master of the house: white suit, panama hat, a cigar. His face lies in the shade of the brim"""
    p.c = p.vgrad('#4b3420', '#1c130d') * (1 + nz(p, 9) * 0.12 + 0.5 * np.exp(-(((p.x - 25) / 10) ** 2 + ((p.y - 17) / 11) ** 2)))[..., None]
    suit = poly(p, curve([(2, 51), (3.5, 38), (9, 33), (14.5, 30.5), (19, 33.5), (23.5, 30.5), (29, 33), (34.5, 38), (36, 51)]), 0.15)
    put(p, suit, '#cfc3a8')
    p.shade(suit * smooth(14, 34, p.x), -0.42)
    p.shade(suit * np.exp(-((nz(p, 3)) ** 2)), 0.05)
    put(p, poly(p, [(14.6, 30.4), (19, 45), (23.4, 30.4)], 0.05), '#1b1716')  # black shirt
    for pts, k in (([(14.3, 30.2), (10.6, 36), (13.4, 38), (18.8, 45.5)], 0.06), ([(23.7, 30.2), (27.4, 36), (24.6, 38), (19.2, 45.5)], -0.20)):
        m = poly(p, pts, 0.06)
        put(p, m, np.clip(hexc('#d9ceb5') * (1 + k), 0, 1))
        p.shade(np.exp(-(((m - 0.5) / 0.2) ** 2)), -0.35)
    put(p, poly(p, [(15.8, 25), (22.4, 25), (22.8, 32), (19, 36), (15.2, 32)], 0.15), '#7c4e32')
    face = poly(p, curve([(13.9, 15), (14.0, 21), (15.4, 25.6), (18.9, 28.2), (22.5, 25.6), (23.9, 21), (24.1, 15), (19, 12)]), 0.12)
    put(p, face, '#a8714a')
    p.shade(face * smooth(17, 24, p.x), -0.42)
    p.shade(face * smooth(21, 14, p.y), -0.72)
    for x in (16.7, 21.3):
        put(p, np.exp(-(((p.x - x) / 1.2) ** 2 + ((p.y - 18.5) / 0.55) ** 2)), '#0f0a08', 0.9)
    p.shade(np.exp(-(((p.x - 19.7) / 0.5) ** 2 + ((p.y - 21) / 1.8) ** 2)), -0.35)
    for s in (-1, 1):  # moustache
        put(p, e(0.62 - seg(p, 19 + s * 0.2, 23.0, 19 + s * 2.6, 24.2), 0.4), '#17100c')
    put(p, np.exp(-(((p.x - 19) / 1.4) ** 2 + ((p.y - 25.1) / 0.3) ** 2)), '#6b3526', 0.8)
    put(p, e(0.42 - seg(p, 20.4, 25.1, 26, 26.6), 0.2), '#4d3018')
    put(p, np.exp(-(((p.x - 26.2) / 0.5) ** 2 + ((p.y - 26.7) / 0.5) ** 2)), '#ff9a4a')
    for i in range(24):
        t = i / 24
        put(p, np.exp(-((np.hypot(p.x - 26.4 - 1.8 * np.sin(t * 5), p.y - 26 + t * 22) / (0.5 + t * 1.8)) ** 2)), '#a59a88', 0.10 * (1 - t))
    hat = poly(p, curve([(13.6, 14), (14.2, 7.2), (17, 5.4), (19, 6.4), (21, 5.4), (23.8, 7.2), (24.5, 14)]), 0.08)
    put(p, hat, '#d8cba9')
    p.shade(hat * smooth(17, 24, p.x), -0.38)
    put(p, hat * e(1.1 - np.abs(p.y - 12.7 - 0.02 * (p.x - 19) ** 2), 0.2), '#1a1513')
    brim = 1 - np.hypot((p.x - 19) / 11.6, (p.y - 14.9 + 0.012 * (p.x - 19) ** 2) / 2.1)
    put(p, e(brim, 0.1), '#d3c6a4')
    p.shade(e(brim, 0.1) * smooth(14.2, 16.4, p.y), -0.55)
    p.shade(e(brim, 0.1) * smooth(16, 30, p.x), -0.25)
    oil(p)


@pic('pt_bull', bg='#7a2d1c')
def _(p):
    """a black bull in the dust of the ring"""
    p.c = p.vgrad('#c9803e', '#7c3a1c') * (1 + nz(p, (4, 14)) * 0.07 + nz(p, 5) * 0.06)[..., None]
    p.shade(np.exp(-(((p.x - 43) / 15) ** 2 + ((p.y - 9) / 9) ** 2)), 0.55)
    put(p, smooth(29, 40, p.y + nz(p, 5) * 0.8), '#a5602f', 0.7)
    put(p, np.exp(-(((p.x - 30) / 22) ** 2 + ((p.y - 34.5) / 2.0) ** 2)), '#2d130a', 0.85)
    body = curve([(8.5, 17), (13, 12.6), (20, 12.4), (28, 11.8), (35.5, 8.6), (41, 9.6), (45, 13.6), (48.5, 16.4), (51, 21), (49.6, 24.4), (46.4, 23.6), (43.6, 20.6), (41.6, 23.5), (37, 25.6), (28, 24.6), (20, 23.6), (14, 24.8), (9.6, 23)])
    legs = [[(11, 21), (15.5, 23), (14.4, 28), (16.2, 33.6), (13.8, 34), (11.4, 29)], [(15, 22), (19.4, 23), (17.4, 28), (20.6, 33.4), (18.2, 34), (14.6, 28.6)], [(34.6, 22), (39.6, 22), (39.4, 28), (42.6, 33.2), (40.2, 34), (36.4, 28.8)], [(38.4, 21), (42.4, 21), (44.4, 26), (43.0, 31), (41, 30.6), (41.4, 27)]]
    m = poly(p, body, 0.1)
    for l in legs:
        m = np.maximum(m, poly(p, curve(l), 0.05))
    put(p, m, '#120d0c')
    lit = np.clip(m - np.roll(np.roll(m, int(0.9 * K), 0), -int(0.5 * K), 1), 0, 1)
    put(p, gaussian_filter(lit, 2.5) * m, '#c2703a', 0.9)
    p.shade(m * np.clip(nz(p, 2.5), 0, 2) * np.exp(-(((p.y - 17) / 5) ** 2)), 0.6)
    for a, b, c in (((46.6, 15.4), (50.6, 13.2), (51.6, 8.4)), ((43.6, 14.0), (46.0, 11.4), (48.4, 6.6))):
        for t in np.linspace(0, 1, 26):
            x, y = (1 - t) ** 2 * a[0] + 2 * t * (1 - t) * b[0] + t * t * c[0], (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * b[1] + t * t * c[1]
            put(p, e(0.75 * (1 - t) + 0.12 - np.hypot(p.x - x, p.y - y), 0.2), '#e0d2b0')
    for t in np.linspace(0, 1, 30):
        put(p, e(0.35 + 0.35 * (t > 0.85) - np.hypot(p.x - (8.6 - 3.2 * np.sin(t * 3)), p.y - (17 - 5 * t + 9 * t * t)), 0.3), '#120d0c')
    put(p, np.exp(-(((p.x - 47.4) / 0.5) ** 2 + ((p.y - 17.2) / 0.4) ** 2)), '#d8552a')
    oil(p, 1.3)


@pic('pt_sunset', bg='#d0763d')
def _(p):
    s = p.y / 36
    for a, b, c in ((-0.1, 0.35, ('#33294f', '#9c4a5e')), (0.3, 0.62, ('#9c4a5e', '#f0a052'))):
        t = smooth(a, b, s)[..., None]
        p.c = np.where((s >= a)[..., None], hexc(c[0]) * (1 - t) + hexc(c[1]) * t, p.c)
    R = np.hypot(p.x - 36, p.y - 19.5)
    put(p, np.exp(-((R / 9) ** 2)), '#ffcf7a', 0.75)
    put(p, e(2.5 - R, 0.3), '#fff0c0')
    c = nz(p, (1.2, 9))
    put(p, smooth(0.5, 1.6, c) * smooth(19, 9, p.y), '#5b3350', 0.55)
    sea = e(p.y - 22.2, 0.15)
    put(p, sea, p.vgrad('#c9743f', '#1c2c44') * (1 + nz(p, (0.5, 5)) * 0.16)[..., None])
    put(p, sea * np.exp(-(((p.x - 36) / (1.2 + (p.y - 22) * 0.45)) ** 2)) * smooth(-0.4, 0.8, nz(p, (0.5, 4))), '#ffd68a', 0.9)
    for x0, h, l in ((9, 23, 3.4), (14.5, 18, 2.8)):  # palms against the light
        for t in np.linspace(0, 1, 40):
            put(p, e(0.62 - 0.28 * t - np.hypot(p.x - (x0 + l * t * t), p.y - (34 - h * t)), 0.2), '#130d12')
        for i in range(9):
            a = -np.pi * (i / 8) * 1.1 + 0.15
            for t in np.linspace(0, 1, 22):
                x, y = x0 + l + np.cos(a) * 7 * t, 34 - h + np.sin(a) * 4.4 * t + 4.6 * t * t
                put(p, e(0.72 * np.sin(np.pi * min(1, 0.12 + t * 0.88)) - np.hypot((p.x - x) * 0.7, p.y - y), 0.25), '#130d12')
    put(p, smooth(31.5, 33.5, p.y + 1.2 * np.sin(p.x * 0.2) + 0.05 * (30 - p.x)), '#120d10')
    oil(p)


@pic('pt_skull', bg='#1b7f86')
def _(p):
    """pop art: a painted skull on turquoise"""
    x, y = p.x - 13, p.y - 16
    p.shade(((p.x * 0.7) % 2 < 1) * ((p.y * 0.7) % 2 < 1), 0.10)
    sk = np.maximum(1 - np.hypot(x / 9.4, (y + 2.5) / 9.6), 0.9 * (1 - np.maximum(np.abs(x) / 5.2, np.abs(y - 8) / 4.6)))
    put(p, e(sk + 0.05, 0.03), '#141014')
    put(p, e(sk, 0.03), '#f1ead8')
    for s in (-1, 1):
        R, A = np.hypot(x - s * 3.9, y + 0.6), np.arctan2(y + 0.6, x - s * 3.9)
        put(p, e(3.2 * (0.86 + 0.14 * np.cos(8 * A)) - R), '#e0358a')
        put(p, e(2.3 - R), '#141014')
        put(p, e(0.7 - R), '#f7b52c')
        put(p, e(1.2 * (0.6 + 0.4 * np.cos(5 * np.arctan2(y - 5, x - s * 6.2))) - np.hypot(y - 5, x - s * 6.2)), '#2fa7a0')
    put(p, e(1.7 - np.abs(x) * 1.6 - np.abs(y - 3.6)), '#141014')
    R, A = np.hypot(x, y + 7.8), np.arctan2(y + 7.8, x)
    put(p, e(2.6 * (0.62 + 0.38 * np.cos(6 * A)) - R), '#f7b52c')
    put(p, e(0.8 - R), '#e0358a')
    for i in range(-3, 4):
        put(p, e(0.16 - np.abs(x - i * 1.35)) * e(2.2 - np.abs(y - 8.4)), '#141014')
    put(p, e(0.16 - np.abs(y - 8.4)) * e(4.6 - np.abs(x)), '#141014')
    oil(p, 0.5)


@pic('pt_gold', bg='#141214')
def _(p):
    """abstract: gold leaf torn over black"""
    n = nz(p, (7, 4)) + nz(p, 2.2) * 0.35 + (p.x - 19) * 0.05 - (p.y - 24) * 0.05
    p.c = hexc('#17161a') * (1 + nz(p, (1, 6)) * 0.25)[..., None]
    m = smooth(0.25, 0.32, n) * (1 - smooth(1.5, 1.56, n))
    put(p, m, np.clip(hexc('#c4923d') * (1 + nz(p, 1.2) * 0.10 + nz(p, 5) * 0.10)[..., None], 0, 1))
    p.z += m * 0.0012
    put(p, smooth(1.9, 1.95, n), '#e8dfcc')
    for k in range(5):
        x0, y0, a = p.r.uniform(4, 34), p.r.uniform(4, 44), p.r.uniform(-0.6, 0.6)
        put(p, e(0.14 - np.abs((p.x - x0) * np.cos(a) - (p.y - y0) * np.sin(a) * 0.4), 0.2) * smooth(-0.5, 0.6, nz(p, 5)), '#e6c98a', 0.7)
    oil(p, 0.9)


@pic('pt_waves', bg='#19384a')
def _(p):
    """a storm breaking on rocks"""
    p.c = p.vgrad('#59616b', '#10222e') * (1 + nz(p, (3, 9)) * 0.10)[..., None]
    for k, (y0, a, c) in enumerate(((17, 3.0, '#2c5264'), (24, 4.2, '#1f4254'), (32, 4.6, '#153140'))):
        l = y0 + a * np.sin(p.x * 0.16 + k * 2.1) + nz(p, 3) * 0.6
        put(p, e(p.y - l, 0.4), hexc(c) * (1 + nz(p, (1, 5)) * 0.12)[..., None])
        foam = np.exp(-np.maximum(p.y - l, 0) / (1.4 + k * 0.5)) * e(p.y - l, 0.4)
        put(p, foam * smooth(-0.5, 0.8, nz(p, 1.4)), '#dfe3df')
    s = np.exp(-(((p.x - 31) / 8) ** 2 + ((p.y - 21) / 9) ** 2)) * smooth(-0.3, 0.9, nz(p, 1.6))
    put(p, s, '#eceeea')
    put(p, poly(p, curve([(24, 46), (27, 35), (32, 30), (37, 34), (44, 33), (45, 47)]), 0.1), hexc('#16171a') * (1 + nz(p, 1.5) * 0.3)[..., None])
    oil(p, 1.4)


@pic('pt_tiger', bg='#c07225')
def _(p):
    """the tiger he keeps, very close"""
    x, y = p.x - 21, p.y - 22
    p.c = hexc('#c9772a') * (1 + nz(p, (1.5, 0.5)) * 0.10)[..., None]
    put(p, np.exp(-((x / 6.5) ** 2 + ((y - 13) / 8) ** 2)), '#e8dcc6', 0.95)
    for s in (-1, 1):
        put(p, np.exp(-(((x - s * 9) / 4.5) ** 2 + ((y + 8) / 2.8) ** 2)), '#efe3cd', 0.95)
        put(p, np.exp(-(((x - s * 14) / 4) ** 2 + ((y - 9) / 6) ** 2)), '#e8dcc6', 0.8)
        for i, (y0, l, b) in enumerate(((-19, 9, 0.30), (-15.5, 8, 0.25), (-12, 6.5, 0.2), (4, 8, -0.25), (8, 8, -0.1), (12.5, 7, 0.1), (17, 6, 0.3))):
            x0 = 3.0 if i < 3 else 12.5
            u = (x * s - x0) / l
            q = 1.25 * np.sin(np.pi * np.clip(u, 0, 1)) - np.abs(y - y0 - b * (x * s - x0) - 1.2 * np.sin(u * 3))
            put(p, e(q, 0.5) * (u > 0) * (u < 1), '#17100d')
        ex, ey = x - s * 8.2, y + 3.4 + s * 0
        eye = 1 - np.hypot(ex / 4.0, (ey + s * ex * 0.12) / 2.3)
        put(p, e(eye + 0.35, 0.12), '#120d0b')
        put(p, e(eye, 0.08), np.clip(hexc('#d9b23a') * (1.1 - 0.35 * np.hypot(ex, ey) / 3)[..., None], 0, 1))
        put(p, e(1.0 - np.hypot(ex, ey), 0.2), '#0c0908')
        put(p, e(0.38 - np.hypot(ex + 0.7, ey + 0.8), 0.15), '#ffffff')
    put(p, e(2.0 - np.abs(x) * 0.62 - np.abs(y - 10.4) * 0.9, 0.3), '#b0665a')
    put(p, e(0.25 - np.abs(x), 0.3) * smooth(11, 12, y) * smooth(17, 16, y), '#2a1712')
    p.shade(np.exp(-((x / 3.4) ** 2)) * smooth(-18, 8, y) * smooth(11, 8, y), 0.12)
    for i in range(3):
        put(p, e(0.5 - np.abs(y + 17.5 - i * 2.9 + 0.02 * x * x), 0.4) * (np.abs(x) < 2.6), '#17100d')
    oil(p, 0.7)


@pic('pt_agave', bg='#d9c9a5')
def _(p):
    p.c *= (1 + nz(p, 6) * 0.03)[..., None]
    for i in range(15):
        a = -np.pi / 2 + (i - 7) * 0.205
        l = 24 - 0.10 * (i - 7) ** 2
        u, v = (p.x - 13) * np.cos(a) + (p.y - 34) * np.sin(a), -(p.x - 13) * np.sin(a) + (p.y - 34) * np.cos(a)
        q = 1.9 * np.sin(np.pi * np.clip(u / l, 0, 1) ** 0.6 * 0.96 + 0.03) - np.abs(v)
        m = e(q, 0.2) * (u > 0) * (u < l)
        put(p, m, np.clip(hexc('#4b7a6c' if i % 2 else '#5f8f7d') * (1 + 0.25 * np.sign(v) * np.cos(a) + 0.1)[..., None], 0, 1))
        p.shade(np.exp(-((q / 0.2) ** 2)) * (u > 0) * (u < l), -0.35)
    put(p, e(p.box(6, 33, 14, 3.4, 0.5)), '#a5512f')
    oil(p, 0.6)


@pic('reef', bg='#1a7f9c')
def _(p):
    """what one sees through the glass of the big tank: rock, coral, weed, fish, light from above"""
    w, h = W(p)
    p.c = p.vgrad('#5fd0dc', '#0e4a78') * (1 + nz(p, 6) * 0.05)[..., None]
    for x0, k in ((6, 1.6), (15, 2.4), (24, 1.8), (33, 2.6)):
        p.c += (np.exp(-(((p.x - x0 - p.y * 0.22) / k) ** 2)) * np.exp(-p.y / 13) * 0.22)[..., None] * hexc('#c8fbff')
    g = 21.5 + 1.2 * np.sin(p.x * 0.35) + nz(p, 3) * 0.2
    put(p, e(p.y - g, 0.3), hexc('#c9b17c') * (0.75 + nz(p, 0.6) * 0.08)[..., None])
    for cx, cy, R, c in ((7, 22, 5.2, '#3d3a52'), (12, 23, 3.4, '#4b4058'), (28, 22, 6.0, '#3a3c50'), (34, 23, 3.6, '#4a3f55')):
        d = R + nz(p, 1.2) * 0.4 - np.hypot((p.x - cx) * 0.9, p.y - cy)
        put(p, e(d, 0.4), hexc(c) * (0.8 + 0.5 * smooth(cy, cy - R, p.y) + nz(p, 0.8) * 0.12)[..., None])
    q = rng(6)
    for i in range(54):  # corals and anemones on the rock
        a = q.uniform(0, 1)
        cx = (7 if a < 0.4 else 28.5) + q.normal(0, 3.4)
        cy = 19.4 + abs(cx - (7 if a < 0.4 else 28.5)) * 0.55 + q.uniform(-1, 1.6)
        c = ('#ff6f61', '#ffb03a', '#e84a8a', '#a06be0', '#7fe0a0', '#ffd9c0')[int(q.integers(6))]
        for k in range(7):
            t = -np.pi / 2 + (k - 3) * 0.33 + q.normal(0, 0.1)
            l = q.uniform(0.8, 2.0)
            put(p, e(0.24 - seg(p, cx, cy, cx + np.cos(t) * l, cy + np.sin(t) * l), 0.2), c, 0.95)
    for i in range(16):  # weed
        x0, l, f = q.uniform(1, 37), q.uniform(6, 14), q.uniform(0, 6)
        for t in np.linspace(0, 1, 34):
            put(p, e(0.34 * (1 - t) + 0.12 - np.hypot(p.x - (x0 + np.sin(t * 5 + f) * 0.9 * t), p.y - (24 - l * t)), 0.2), '#2f9e5b' if i % 3 else '#a7c040', 0.9)
    for x, y, s, c, c2 in ((10, 9, 1.0, '#ff8a1e', '#fff4e0'), (13.4, 11.2, 0.8, '#ff8a1e', '#fff4e0'), (25, 6.4, 1.3, '#ffe13a', '#2b2f77'), (20, 14.5, 0.9, '#3a63ff', '#ffd83a'), (31.5, 11.6, 1.1, '#ff4d6d', '#fff0f0'), (5, 5.4, 0.7, '#3a63ff', '#ffd83a'), (17.4, 5.0, 0.6, '#ffe13a', '#2b2f77'), (34.5, 6.2, 0.6, '#ff8a1e', '#fff4e0')):
        u, v = (p.x - x) / s, (p.y - y) / s
        d = 1 - np.hypot(u / 1.9, v / (1.0 + 0.15 * u))
        put(p, e(np.minimum(0.7 - np.abs(v) * 0.7 + (-u - 1.6) * 0.55, np.minimum(-u - 1.3, u + 3.0)), 0.15), c)
        put(p, e(d, 0.08), c)
        for k in (-0.5, 0.6):
            put(p, e(d, 0.08) * e(0.16 - np.abs(u - k), 0.1), c2)
        put(p, e(0.16 - np.hypot(u - 1.25, v + 0.2), 0.08), '#101010')
    for i in range(40):
        put(p, np.exp(-(((np.hypot(p.x - 22 - np.sin(i) * 0.7, p.y - i * 0.55) - 0.2) / 0.08) ** 2)), '#e9ffff', 0.6)


# ================================================================ the goods
def tape(p, base):
    """packing film pulled tight: creases, a shine, tape round it"""
    p.c = hexc(base) * np.ones_like(p.c)
    n = nz(p, (0.5, 3)) * 0.6 + nz(p, (3, 0.5)) * 0.5
    p.c *= (1 + n * 0.05)[..., None]
    p.c += (np.clip(n - 1.0, 0, 2) * 0.10)[..., None]
    p.z += n * 0.0007


def sunmark(p, cx, cy, k, c):
    R, A = np.hypot(p.x - cx, p.y - cy), np.arctan2(p.y - cy, p.x - cx)
    put(p, e(k * 0.42 - R), c)
    put(p, e(k * (0.72 + 0.28 * np.abs(np.cos(6 * A))) - R) * e(R - k * 0.54), c)


@pic('brick_top', 'brick_blue')
def _(p):
    blue = p.r.random() < 0.0
    tape(p, '#d8d2c2')
    w, h = W(p)
    for x in (4.6, w - 4.6):
        put(p, e(1.7 - np.abs(p.x - x)), '#b48f5a', 0.85)
        p.shade(np.exp(-(((np.abs(p.x - x) - 1.7) / 0.15) ** 2)), -0.3)
    p.put(p.box(9, 3.4, w - 18, h - 6.8, 0.4), '#e9e3d2', 0.4, 0.2)
    c = p.stamp_
    sunmark(p, w / 2, h / 2 - 1.6, 3.6, c)
    serif(p, w / 2, h - 5.4, 'DORADA', 2.3, c)
    p.put(0.12 - np.abs(p.box(9.8, 4.2, w - 19.6, h - 8.4, 0.3)), c, ao=0)
    p.shade(1 - smooth(0, 1.2, p.box(0, 0, w, h, 0.6)), -0.35)


@pic('brick_side')
def _(p):
    tape(p, '#d3ccbb')
    for x in (4.6, 27.4):
        put(p, e(1.7 - np.abs(p.x - x)), '#b48f5a', 0.85)
    for i in range(7):
        a = p.r.uniform(0, 30)
        p.shade(np.exp(-((np.abs(p.x - a - (p.y - 4) * p.r.uniform(-1.5, 1.5)) / 0.18) ** 2)), 0.22)
    p.shade(1 - smooth(0, 1.0, p.box(0, 0, 32, 8, 0.6)), -0.4)


@pic('cash', bg='#a9b493')
def _(p):
    """a bundle of notes of no country at all"""
    w, h = W(p)
    p.c *= (1 + nz(p, 2) * 0.02)[..., None]
    p.put(0.18 - np.abs(p.box(1, 1, w - 2, h - 2, 0.3)), '#4a5f45', ao=0)
    g = np.sin(p.x * 5) * np.sin(p.y * 5 + np.sin(p.x))
    p.shade(g * (p.box(1.5, 1.5, w - 3, h - 3) > 0), 0.05)
    R = np.hypot((p.x - w / 2) / 0.82, p.y - h / 2)
    put(p, e(4.4 - R), '#c4ccb0')
    put(p, np.exp(-(((R - 4.4) / 0.2) ** 2)), '#3f5540')
    sunmark(p, w / 2, h / 2, 2.8, '#566a52')
    for x in (4.6, w - 4.6):
        serif(p, x, 3.2, '100', 2.4, '#3c5038')
        serif(p, x, h - 3.4, '100', 2.4, '#3c5038')
    b = e(2.6 - np.abs(p.x - w * 0.5 + 0))
    put(p, b * 0.0, '#d9cda5')
    m = e(1.9 - np.abs(p.x - 9.4))
    put(p, m, '#d9c78f')
    p.shade(np.exp(-(((np.abs(p.x - 9.4) - 1.9) / 0.15) ** 2)), -0.35)


@pic('cash_side', bg='#b9bfa6')
def _(p):
    p.shade(gaussian_filter(p.r.standard_normal((p.h, 1)), (0.7, 0)).astype(np.float32) * np.ones((1, p.w), np.float32), 0.16)
    put(p, e(1.9 - np.abs(p.x - 9.4)), '#d9c78f')
    p.shade(np.exp(-(((np.abs(p.x - 9.4) - 1.9) / 0.15) ** 2)), -0.35)


@pic('crest', bg='#141113')
def _(p):
    """the mark of the house: a sun over V and D"""
    c = np.clip(hexc('#c99a48') * (1 + nz(p, 1.5) * 0.07 + (14 - p.y) * 0.012)[..., None], 0, 1)
    R, A = np.hypot(p.x - 14.5, p.y - 14.5), np.arctan2(p.y - 14.5, p.x - 14.5)
    for d in (0.5 - np.abs(R - 13.4), 0.2 - np.abs(R - 12.2)):
        put(p, e(d), c)
        p.z += e(d) * 2e-3
    for i in range(24):
        a = i * np.pi / 12
        put(p, e((0.42 if i % 2 else 0.6) - np.hypot(p.x - 14.5 - np.cos(a) * 10.9, p.y - 14.5 - np.sin(a) * 10.9)), c)
    m = serif(p, 14.5, 15.2, 'VD', 10.5, c)
    p.z += m * 2e-3


@pic('cctv', bg='#0c0d0f')
def _(p):
    """nine cameras, one of them dead"""
    for j in range(3):
        for i in range(3):
            x, y, w, h = 1.4 + i * 20.8, 1.4 + j * 14.2, 19.6, 13
            d = p.box(x, y, w, h, 0.3)
            m = e(d)
            u, v = (p.x - x) / w, (p.y - y) / h
            k = i + j * 3
            g = 0.16 + 0.16 * smooth(0.45, 1, v) + 0.05 * nz(p, 2)
            if k == 4:
                g = 0.10 + 0.28 * p.r.random((p.h, p.w)).astype(np.float32)
            else:
                hz = 0.42 + 0.06 * np.sin(k * 2)
                g = np.where(v < hz, 0.10 + 0.10 * v, 0.20 + 0.30 * (v - hz))
                for q in range(3):  # walls, a doorway, a lamp
                    x0 = 0.1 + 0.33 * q + 0.07 * np.sin(k * 3 + q)
                    g = np.where((np.abs(u - x0) < 0.07) & (v > hz - 0.25) & (v < hz + 0.12), 0.05 + 0.10 * ((q + k) % 3), g)
                g = g + 0.55 * np.exp(-(((u - 0.2 - 0.1 * (k % 5)) / 0.06) ** 2 + ((v - 0.2) / 0.09) ** 2)) + 0.03 * nz(p, 1)
                if k in (1, 5, 6):  # somebody walks there
                    cx = 0.35 + 0.08 * k % 0.4
                    g = np.where((np.hypot((u - cx) / 0.03, (v - 0.42) / 0.05) < 1) | ((np.abs(u - cx) < 0.045) & (v > 0.47) & (v < 0.78)), 0.55, g)
            g = g * (0.88 + 0.12 * np.sin(p.y * 12))
            put(p, m, np.stack([g * 0.62, g * 0.95, g * 0.86], -1))
            p.text(x + 3.2, y + 1.4, 'CAM %d' % (k + 1), 1.2, '#cfe8df')
            if k % 2:
                put(p, e(0.4 - np.hypot(p.x - x - w + 1.2, p.y - y - 1.3)), '#e04030')


@pic('ledger', bg='#e1d6bb')
def _(p):
    p.shade(np.exp(-((np.abs(p.x - 15) / 1.6) ** 2)), -0.35)
    for s in (0, 1):
        for y in np.arange(3, 20, 1.25):
            put(p, e(0.04 - np.abs(p.y - y - 0.5), 0.08) * e(6.4 - np.abs(p.x - 7.4 - s * 15.2)), '#7c93a5', 0.5)
            for x, l in ((1.6 + s * 15.2, p.r.uniform(2, 6)), (9.6 + s * 15.2, p.r.uniform(1.5, 3.4))):
                q = np.abs(p.y - y - 0.22 * np.sin(p.x * 9 + y * 7) * np.sin(p.x * 3.7)) - 0.10
                put(p, e(-q, 0.12) * (p.x > x) * (p.x < x + l), '#22252f' if p.r.random() < 0.85 else '#a32a1e', 0.85)


@pic('scaleface', bg='#c9cbc8')
def _(p):
    p.put(p.box(2, 2, 16, 5.4, 0.4), '#1b2a18', -0.5)
    p.text(10, 4.8, '1.000', 4.4, '#8fe07a')
    for i in range(4):
        p.put(p.box(2.4 + i * 4, 8.6, 3, 2, 0.4), '#7d8180', 1)


@pic('keypad', bg='#3a3d40')
def _(p):
    p.put(p.box(1, 1, 7, 2.4, 0.2), '#3b0f0c')
    p.text(4.5, 2.3, '----', 2, '#ff5a3c')
    for j in range(4):
        for i in range(3):
            p.put(p.box(1.2 + i * 2.35, 4.2 + j * 1.9, 1.8, 1.4, 0.3), '#8c9092', 1)


@pic('neon_dorada', bg='#0b090c')
def _(p):
    f = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSerif-BoldItalic.ttf', int(12.5 * K))
    im = Image.new('L', (p.w, p.h))
    ImageDraw.Draw(im).text((p.w / 2, p.h / 2 - K * 0.4), 'Dorada', 255, f, anchor='mm')
    a = np.asarray(im, np.float32) / 255
    edge = np.clip(gaussian_filter(a, 1.4) * (1 - gaussian_filter(a, 1.4)) * 4, 0, 1) ** 1.5
    p.c += (gaussian_filter(a, 16) * 0.5)[..., None] * hexc('#ff3f8e') + (gaussian_filter(a, 5) * 0.35)[..., None] * hexc('#ff3f8e')
    put(p, edge, '#ffd4e4')


@pic('vaultdoor', bg='#6f767a')
def _(p):
    b = nz(p, (0.4, 12)) * 0.05
    p.c *= (1 + b)[..., None]
    c = 25
    R, A = np.hypot(p.x - c, p.y - c), np.arctan2(p.y - c, p.x - c)
    p.put(24.6 - R, hexc('#7d8589') * (1 + nz(p, 3) * 0.03)[..., None], 8, 1.4)
    p.put(0.5 - np.abs(R - 21), '#3d4245', -3, 0.4)
    p.put(20 - R, hexc('#969da0') * (1 + 0.08 * np.cos(2 * A + 0.6) + b)[..., None], 4, 1)
    for i in range(16):
        a = i * np.pi / 8
        p.put(1.05 - np.hypot(p.x - c - np.cos(a) * 22.8, p.y - c - np.sin(a) * 22.8), '#a9b0b2', 7, 0.8)
    for i in range(5):
        a = i * np.pi * 0.4 - np.pi / 2
        p.put(0.75 - seg(p, c, c, c + np.cos(a) * 11.5, c + np.sin(a) * 11.5), '#c39a4c', 16, 0.7)
        p.put(1.5 - np.hypot(p.x - c - np.cos(a) * 11.5, p.y - c - np.sin(a) * 11.5), '#d5ac5c', 18, 1.3)
    p.put(3.4 - R, '#b98d42', 20, 2)
    p.put(1.6 - np.hypot(p.x - c, p.y - 40), '#2b2e30', 6, 0.8)
    p.grit(0.012, 0.04)


@pic('wine_ends', bg='#1c120b')
def _(p):
    """bottles lying in a rack, seen from the neck"""
    for j in range(8):
        for i in range(12):
            x, y = 2 + i * 4, 2 + j * 4
            a = np.minimum(np.abs(p.x - x), 9)
            m = p.box(x - 2, y - 2, 4, 4)
            put(p, e(0.22 - np.abs(m)), '#4d321e')
            R = np.hypot(p.x - x, p.y - y - 0.3)
            if p.r.random() < 0.93:
                c = ('#16211a', '#241318', '#1a1a14')[int(p.r.integers(3))]
                put(p, e(1.55 - R), c)
                put(p, e(0.75 - R), ('#8c1f24', '#b98d42', '#2c2c30', '#d8cba9')[int(p.r.integers(4))])
                put(p, np.exp(-((np.hypot(p.x - x + 0.8, p.y - y + 0.5) / 0.3) ** 2)), '#9fb0a0', 0.6)


@pic('wine_label', bg='#e6dcc2')
def _(p):
    p.put(0.12 - np.abs(p.box(0.8, 0.8, 10.4, 14.4)), GOLD, ao=0)
    sunmark(p, 6, 5, 2.4, GOLD)
    serif(p, 6, 9.6, 'Dorada', 2.4, '#3a1c18')
    for y in (12, 13):
        put(p, e(0.1 - np.abs(p.y - y)) * e(3.4 - np.abs(p.x - 6)), '#6b5a48')


@pic('chips', bg='#2a1c13')
def _(p):
    for i, c in enumerate(('#a3222a', '#1d2a50', '#1f5b3a', '#17151a', '#c8b98f')):
        p.put(p.box(1.2 + i * 4.5, 1.4, 3.8, 11, 0.3), c, -1)
        for y in np.arange(1.8, 12, 0.62):
            put(p, e(0.06 - np.abs(p.y - y), 0.1) * e(1.9 - np.abs(p.x - 3.1 - i * 4.5)), '#efe8d8', 0.55)


@pic('roulette', bg='#3a2114')
def _(p):
    c = 9.5
    R, A = np.hypot(p.x - c, p.y - c), (np.arctan2(p.y - c, p.x - c) / (2 * np.pi) * 36) % 36
    p.put(9.3 - R, '#6b3f22', 2, 1)
    i = np.floor(A).astype(int)
    col = np.where((i == 0)[..., None], hexc('#1f6b3c'), np.where((i % 2 == 0)[..., None], hexc('#a3222a'), hexc('#161417')))
    p.put(7.8 - R, col, 0)
    put(p, e(0.10 - np.abs(np.abs(A - i - 0.5) - 0.5) * R * 0.17, 0.05) * e(7.8 - R) * e(R - 5.2), '#c9a050')
    p.put(5.2 - R, '#7a4a28', 2, 2)
    p.put(1.4 - R, GOLD, 8, 1.2)
    for a in range(4):
        p.put(0.25 - seg(p, c, c, c + 3.4 * np.cos(a * np.pi / 2), c + 3.4 * np.sin(a * np.pi / 2)), GOLD, 5, 0.3)


@pic('playcards', bg='#1f5b3a')
def _(p):
    p.c *= (1 + nz(p, 0.5) * 0.05)[..., None]
    for i, (t, c) in enumerate((('A', '#1a1a1a'), ('K', '#a3222a'), ('Q', '#1a1a1a'), ('J', '#a3222a'))):
        x = 1.6 + i * 6.4
        p.put(p.box(x, 3 + (i % 2) * 1.5, 5.4, 8, 0.5), '#efe9da', 0.6, 0.3)
        serif(p, x + 1.4, 5 + (i % 2) * 1.5, t, 2.6, c)
        d = 1.2 - np.abs(p.x - x - 3) * 1.1 - np.abs(p.y - 8.2 - (i % 2) * 1.5) * 0.8
        put(p, e(d), c)


@pic('plan', bg='#31506e')
def _(p):
    """the estate, somebody's guard posts marked"""
    p.c *= (1 + nz(p, 4) * 0.05)[..., None]
    w = '#c3d3e2'
    for b in ((3, 4, 14, 9), (17, 8, 6, 5), (7, 4, 6, 5), (3, 8, 4, 5)):
        p.put(0.12 - np.abs(p.box(*b)), w, ao=0)
    for x, y in ((5, 3), (20, 6), (10, 15), (22, 15)):
        put(p, e(0.7 - np.hypot(p.x - x, p.y - y)), '#e0402c')


# ================================================================ carpets
def knots(p):
    n = p.r.standard_normal((p.h // 2 + 1, p.w // 2 + 1)).astype(np.float32).repeat(2, 0).repeat(2, 1)[: p.h, : p.w]
    f = nz(p, 14)
    p.c = np.clip(p.c * (1 + n * 0.055 + f * 0.035 + gaussian_filter(p.r.standard_normal((p.h, 1)), (1.5, 0)).astype(np.float32) * 0.03)[..., None], 0, 1)
    p.z += n * 0.0004


def carpet(p, ground, field, border, gold, light, k=1.0):
    """a knotted carpet: medallion, corner pieces, a field full of flowers, a wide border between guard stripes"""
    w, h = W(p)
    cx, cy = w / 2, h / 2
    x, y = np.abs(p.x - cx), np.abs(p.y - cy)
    d = np.minimum(w / 2 - x, h / 2 - y)
    p.c[:] = hexc(field)

    def flowers(m, step, c1, c2, r0, sh=0.5):
        j = np.floor(y / step)
        u, v = (x + (j % 2) * sh * step) % step - step / 2, y % step - step / 2
        R, A = np.hypot(u, v), np.arctan2(v, u)
        put(p, m * e(r0 * (0.62 + 0.38 * np.cos(6 * A)) - R), c1)
        put(p, m * e(r0 * 0.34 - R), c2)
        put(p, m * np.exp(-(((np.abs(np.sin(x / step * np.pi) * step * 0.5 - (y % step - step / 2))) / 0.16) ** 2)), c2, 0.55)

    flowers(np.ones_like(x), 5.2 * k, gold, light, 1.5 * k)
    flowers(np.ones_like(x), 2.6 * k, ground, gold, 0.6 * k, 0.25)
    # medallion and corners share one lobed outline
    A = np.arctan2(y / h * w * 0.8, x)
    lobes = lambda R, L: L * (0.90 + 0.10 * np.abs(np.cos(8 * A))) - R
    R = np.hypot(x, y * 1.35)
    M = lobes(R, h * 0.40)
    for q, c in ((M, ground), (M - 1.0 * k, gold), (M - 1.5 * k, border)):
        put(p, e(q), c)
    flowers(e(M - 2.0 * k), 3.6 * k, light, gold, 1.05 * k)
    for q, c in ((M - h * 0.17, gold), (M - h * 0.18, field), (M - h * 0.26, light), (M - h * 0.275, ground)):
        put(p, e(q), c)
    B0 = 8.5 * k
    RC = np.hypot(w / 2 - B0 - x, (h / 2 - B0 - y) * 1.2)
    C_ = h * 0.30 * (0.9 + 0.1 * np.abs(np.cos(6 * np.arctan2(h / 2 - B0 - y, w / 2 - B0 - x)))) - RC
    put(p, e(C_), gold)
    put(p, e(C_ - 0.5 * k), border)
    flowers(e(C_ - 1.2 * k), 3.0 * k, light, gold, 0.9 * k)
    # border
    put(p, e(B0 - d), ground)
    put(p, e(B0 - 0.5 * k - d), gold)
    put(p, e(B0 - 1.0 * k - d), border)
    m = e(B0 - 1.4 * k - d) * e(d - 2.2 * k)
    flowers(m, 4.4 * k, gold, light, 1.5 * k)
    flowers(m, 2.2 * k, field, gold, 0.55 * k, 0.25)
    for a, c in ((2.2, gold), (1.8, ground), (0.8, gold), (0.5, '#2a2018')):
        put(p, e(a * k - d), c)
    knots(p)


@pic('rug_grand')
def _(p):
    carpet(p, '#1a2138', '#6e1a20', '#1f2b4a', '#b98f4f', '#d9c9a4')


@pic('rug_dark')
def _(p):
    carpet(p, '#17181c', '#2a3a36', '#1c1d22', '#a88448', '#cbb98f', 0.9)


@pic('rug_round')
def _(p):
    carpet(p, '#d8cbb0', '#c9b795', '#8c6a4a', '#a8834a', '#efe6d2', 0.8)


def sheet(name):
    q, h = np.zeros((S, S, 3), np.float32) + 0.12, np.zeros((S, S), np.float32)
    for k, (sh, x, y, w, hh) in table().items():
        if sh != name:
            continue
        f, bg = P[k]
        p = Pic(w, hh, bg)
        p.stamp_ = '#1d3f7c' if k == 'brick_blue' else '#9c2a22'
        p.r = rng(sum(ord(c) * (i + 3) for i, c in enumerate(k)))
        f(p)
        s = np.s_[y * K : (y + hh) * K, x * K : (x + w) * K]
        q[s] = np.clip(p.c, 0, 1)
        h[s] = p.z
    return q, h
