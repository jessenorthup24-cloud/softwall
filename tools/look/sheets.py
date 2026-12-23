"""The sheets of single things (doors, appliances, vehicles, books, pictures, lit windows): src/house/layers.js says where each one sits, in 1/128 of the layer.
What people look at closely is drawn here; small print-like things are rebuilt smoothly from small colour masters (masters.png)."""
import os, re
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from kit import *

K = S // 128
HERE = os.path.dirname(os.path.abspath(__file__))
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'


def table():
    t = open(os.path.join(HERE, '..', '..', 'src', 'house', 'layers.js')).read()
    a = t[t.index('export const SPRITES') : t.index('const H =')]
    T = {m[0]: (m[1], *[int(v) for v in m[2].split(',')]) for m in re.findall(r"(\w+): \['(sheet_\w+)', ([\d, ]+)\]", a)}
    names = re.findall(r"^\s+'([A-Z ]+)',$", a, re.M)
    for i, n in enumerate(names):
        T['sign_' + n] = ('sheet_yard', (i % 3) * 42, 80 + (i // 3) * 8, 40, 8)
    return T


class Pic:
    """one thing: colour, height; coordinates in texels (1/128 layer = 15.6 mm)"""

    def __init__(self, w, h, c='#888'):
        self.w, self.h = w * K, h * K
        self.c = np.zeros((self.h, self.w, 3), np.float32) + hexc(c)
        self.z = np.zeros((self.h, self.w), np.float32)
        y, x = np.mgrid[0 : self.h, 0 : self.w].astype(np.float32)
        self.x, self.y = (x + 0.5) / K, (y + 0.5) / K
        self.r = rng(w * 131 + h)

    def box(self, x, y, w, h, rd=0.0):  # signed distance in texels, inside positive
        dx, dy = np.abs(self.x - x - w / 2) - w / 2 + rd, np.abs(self.y - y - h / 2) - h / 2 + rd
        return rd - np.hypot(np.maximum(dx, 0), np.maximum(dy, 0)) - np.minimum(np.maximum(dx, dy), 0)

    def disc(self, x, y, r):
        return r - np.hypot(self.x - x, self.y - y)

    def put(self, d, c, up=0.0, bev=0.5, a=1.0, ao=0.35):
        """paint colour c where d > 0; raise by `up` mm with a rounded edge `bev` texels wide; a dark line where it meets the rest"""
        e = 0.12
        if ao:
            self.c *= (1 - ao * np.exp(-np.maximum(-d, 0) / 0.5) * (d <= 0))[..., None]
        m = np.clip(d / e + 0.5, 0, 1) * a
        c = hexc(c) if isinstance(c, str) else c
        self.c = self.c * (1 - m[..., None]) + c * m[..., None]
        if up:
            self.z += smooth(0, bev, d) * up * 1e-3
        return m

    def shade(self, m, v):
        self.c *= (1 + m * v)[..., None]

    def vgrad(self, a, b):
        return hexc(a) + (hexc(b) - hexc(a)) * (self.y / (self.h / K))[..., None]

    def text(self, x, y, t, size, c, anchor='mm', a=1.0):
        im = Image.new('L', (self.w, self.h))
        ImageDraw.Draw(im).text((x * K, y * K), t, 255, ImageFont.truetype(FONT, int(size * K)), anchor=anchor)
        m = np.asarray(im, np.float32) / 255 * a
        self.c = self.c * (1 - m[..., None]) + hexc(c) * m[..., None]
        return m

    def grit(self, k=0.02, dirt_=0.05):
        n = self.r.standard_normal((self.h, self.w)).astype(np.float32)
        s = gaussian_filter(self.r.standard_normal((self.h, self.w)), 14).astype(np.float32)
        self.c *= (1 + gaussian_filter(n, 0.7) * k + s / (s.std() + 1e-9) * dirt_ * 0.5)[..., None]


P = {}


def pic(*names, bg='#888'):
    def w(f):
        for n in names:
            P[n] = (f, bg)
        return f

    return w


def handle(p, x, y, w, h, c='#a9adb0'):
    p.shade(np.exp(-np.maximum(-p.box(x + 0.4, y + 0.6, w, h, min(w, h) / 2), 0) / 0.6), -0.35)
    d = p.box(x, y, w, h, min(w, h) / 2)
    p.put(d, c, 10, min(w, h) / 2, ao=0)
    p.shade(np.clip(d / 0.12 + 0.5, 0, 1) * ((p.x - x) / w if w < h else (p.y - y) / h) ** 2, -0.45)


def panels(p, L, up=-7):
    """raised and fielded panels of a door"""
    for x, y, w, h in L:
        d = p.box(x, y, w, h, 0.2)
        p.z += (-smooth(0, 0.8, d) * 9 + smooth(1.6, 3.4, d) * 7) * 1e-3
        p.shade(np.exp(-((d - 0.4) ** 2) / 0.25), -0.30)
        p.shade(np.exp(-((d - 1.7) ** 2) / 0.12), -0.12)
        p.shade(np.exp(-((d - 3.4) ** 2) / 0.10), 0.05)


@pic('door_white', bg='#c9c2b2')
def _(p):
    n = gaussian_filter(p.r.standard_normal((p.h, p.w)), (18, 0.8)).astype(np.float32)
    p.c *= (1 + n / n.std() * 0.012)[..., None]
    panels(p, [(7, 8, 19, 44), (32, 8, 19, 44), (7, 60, 19, 58), (32, 60, 19, 58)])
    d = p.disc(53, 64, 2.4)
    p.put(d, '#8d7440', 3, 0.6)
    b = p.disc(53, 64, 1.5)
    p.put(b, '#b39555', 14, 1.4)
    p.shade(np.exp(-(((p.x - 52.4) ** 2 + (p.y - 63.3) ** 2) / 0.35)), 0.6)
    g = np.exp(-(((p.x - 50) ** 2) / 30 + ((p.y - 66) ** 2) / 90))
    p.c = mixc(p.c, p.c * hexc('#b5a58c'), g * 0.35)
    p.c = mixc(p.c, p.c * hexc('#9d9180'), smooth(112, 128, p.y) * 0.4)
    p.grit(0.012, 0.03)


@pic('door_front', bg='#2f4c49')
def _(p):
    n = gaussian_filter(p.r.standard_normal((p.h, p.w)), (24, 0.8)).astype(np.float32)
    p.c *= (1 + n / n.std() * 0.05)[..., None]
    for x in (7, 23, 39):
        d = p.box(x, 8, 12, 27, 0.3)
        p.z -= smooth(0, 0.5, d) * 8e-3
        p.put(d, p.vgrad('#b98a4e', '#e8c07d') * (0.62 + 0.45 * np.exp(-(((p.x - x - 6) / 7) ** 2)))[..., None] * (1 - 0.35 * smooth(20, 36, p.y))[..., None], ao=0.55)
        p.shade(np.exp(-((p.x - x - 4 - p.y * 0.16) ** 2) / 1.2) * smooth(0, 0.3, d), 0.22)
        p.shade(np.exp(-((d - 0.4) ** 2) / 0.2), -0.35)
    panels(p, [(7, 44, 19, 36), (32, 44, 19, 36), (7, 88, 19, 32), (32, 88, 19, 32)])
    handle(p, 21, 82.2, 16, 2.6, '#a98b4c')
    d = p.box(51.2, 62, 4, 14, 1)
    p.put(d, '#8a7040', 3, 0.6)
    p.put(p.disc(53.2, 66, 1.7), '#b69a58', 14, 1.5)
    p.put(p.disc(53.2, 72.6, 0.7), '#2a2620')
    p.c = mixc(p.c, p.c * hexc('#a09080'), smooth(108, 128, p.y) * 0.5)
    p.grit(0.02, 0.05)


def appliance(p, c='#c4c4bf'):
    p.c[:] = hexc(c)
    d = p.box(0.3, 0.3, p.w / K - 0.6, p.h / K - 0.6, 1.0)
    p.z += smooth(0, 1.0, d) * 6e-3
    p.shade(1 - smooth(0, 0.8, d), -0.45)


def window(p, x, y, w, h, c='#15181a', rd=1.0, glow=None):
    d = p.box(x, y, w, h, rd)
    p.z -= smooth(0, 0.4, d) * 3e-3
    p.put(d, c)
    if glow is not None:
        p.c += glow[..., None] * np.clip(d / 0.12, 0, 1)[..., None] * hexc('#c8853a') * 0.35
    k = np.clip(d / 0.12, 0, 1)
    p.c += (np.exp(-(((p.x - x) - (p.y - y) * 0.5 - w * 0.55) ** 2) / (w * 0.5)) * 0.045 * k)[..., None]


@pic('oven')
def _(p):
    appliance(p, '#8d8f90')
    b = p.r.standard_normal((p.h, p.w)).astype(np.float32)
    p.c *= (1 + gaussian_filter(b, (0.4, 20)) * 0.25)[..., None]
    d = p.box(1.2, 1.2, 37.6, 7.6, 0.5)
    p.put(d, '#1c1e20', 1)
    p.put(p.box(15, 2.7, 10, 4.4, 0.4), '#07100d')
    p.text(20, 5, '18:47', 3.4, '#58c7a4')
    for x in (5, 10, 30, 35):
        p.put(p.disc(x, 5, 1.7), '#a5a7a8', 9, 0.8)
        p.put(p.box(x - 0.2, 3.5, 0.4, 1.6), '#25282a')
    handle(p, 4, 11, 32, 1.8)
    p.put(p.box(2.5, 14.2, 35, 23.6, 1), '#54575a', 1.5)
    gl = np.exp(-(((p.x - 20) / 12) ** 2 + ((p.y - 20) / 8) ** 2))
    window(p, 5.5, 17, 29, 17, '#120f0d', 1.2, gl)
    for y in (22, 27.5):
        p.shade(np.exp(-((p.y - y) ** 2) / 0.05) * (p.box(6.5, 18, 27, 15) > 0), 1.4)
    p.grit(0.01, 0.03)


def drum(p, tone):
    appliance(p, '#c9c9c4')
    p.put(p.box(1.2, 1.2, 37.6, 6.4, 0.5), '#b4b5b2', 1)
    p.put(p.box(2.5, 2.2, 11, 4.4, 0.3), '#a2a3a0', 0.6)
    p.put(p.box(23, 2.4, 9, 3.8, 0.3), '#0c1413')
    p.text(27.5, 4.4, '0:42', 2.6, '#6ec4b0')
    p.put(p.disc(18, 4.4, 1.9), '#dcdcd8', 8, 0.8)
    p.put(p.disc(35.5, 4.4, 1.0), '#8b8d8c', 2)
    p.put(p.disc(20, 23, 13.2), '#8e9193', 5, 1.4)
    p.put(p.disc(20, 23, 11.2), '#45484b', -3, 1.0)
    R = np.hypot(p.x - 20, p.y - 23)
    A = np.arctan2(p.y - 23, p.x - 20)
    ins = np.clip(1.15 - R / 11, 0.1, 1) * 0.16
    holes = smooth(0.35, 0.2, np.hypot((p.x % 1.6) - 0.8, (p.y % 1.6) - 0.8)) * smooth(9.6, 9.2, R)
    c = np.stack([ins * tone[0], ins * tone[1], ins * tone[2]], -1) * (1 - 0.5 * holes[..., None])
    p.put(p.disc(20, 23, 9.8), c, 0)
    m = smooth(26.5, 29, p.y + 1.6 * np.sin(p.x * 0.8)) * (R < 9.6)
    p.c = mixc(p.c, np.broadcast_to(hexc('#6d6f7c'), p.c.shape) * (0.6 + 0.4 * np.sin(p.x * 1.7 + p.y * 0.9))[..., None], m * 0.55)
    p.c += (np.exp(-((A + 2.2) ** 2) / 0.12) * np.exp(-((R - 7.6) ** 2) / 1.2) * 0.35)[..., None]
    p.put(p.box(33.4, 20.6, 1.8, 5, 0.8), '#7a7d7f', 6)
    p.put(p.box(2.5, 36.6, 9, 2, 0.3), '#b1b2af', 0.6)
    p.grit(0.008, 0.03)


P['washer'] = (lambda p: drum(p, (0.8, 1.0, 1.1)), '#888')
P['dryer'] = (lambda p: drum(p, (1.0, 0.9, 0.8)), '#888')


@pic('fridge')
def _(p):
    appliance(p, '#7c9490')
    p.shade(np.exp(-((p.y - 27.5) ** 2) / 0.35), -0.75)
    p.z -= np.exp(-((p.y - 27.5) ** 2) / 0.35) * 5e-3
    p.c *= (1.06 - 0.16 * np.abs(p.x / 40 - 0.35))[..., None]
    handle(p, 35.4, 8, 1.7, 16, '#b9bcbc')
    handle(p, 35.4, 32, 1.7, 26, '#b9bcbc')
    p.put(p.box(5, 4, 9, 1.8, 0.3), '#c3c6c4', 0.8)
    for x, y, w, h, c in ((7, 34, 10, 13, '#ddd8c8'), (20, 38, 7, 7, '#d3bd62'), (21, 50, 8, 10, '#d6d3ca')):
        p.shade(np.exp(-np.maximum(-p.box(x + 0.3, y + 0.5, w, h), 0) / 0.6), -0.22)
        p.put(p.box(x, y, w, h), c, ao=0)
        for i in range(int(h / 1.6) - 2):
            p.put(p.box(x + 1, y + 2.4 + i * 1.5, (w - 2) * p.r.uniform(0.5, 1), 0.3), '#77726a', ao=0, a=0.6)
        p.put(p.disc(x + w / 2, y + 0.9, 0.7), p.r.choice(['#8e3b32', '#35506b', '#3a3a3a']), 3, 0.4)
    p.grit(0.008, 0.035)


@pic('microwave')
def _(p):
    appliance(p, '#7f8284')
    window(p, 1.5, 2, 21.5, 14, '#14171a', 0.8)
    dots = smooth(0.3, 0.15, np.hypot(p.x % 0.8 - 0.4, p.y % 0.8 - 0.4)) * (p.box(3.5, 4, 17.5, 10) > 0)
    p.shade(dots, 0.8)
    p.put(p.box(24.2, 1.5, 6.6, 15, 0.4), '#232628', 0.6)
    p.put(p.box(24.9, 2.4, 5.2, 2.6), '#07110e')
    p.text(27.5, 3.8, '6:47', 2.0, '#59c39f')
    for i in range(12):
        p.put(p.box(25 + (i % 3) * 1.75, 6 + (i // 3) * 1.9, 1.35, 1.4, 0.2), '#6f7375', 0.6)
    p.grit(0.01, 0.02)


@pic('hob')
def _(p):
    p.c[:] = hexc('#17191b')
    for i, (x, y, q) in enumerate(((8, 8, 5.4), (23.6, 8, 4.4), (8, 23.6, 4.4), (23.6, 23.6, 5.4))):
        R = np.hypot(p.x - x, p.y - y)
        for k in (1, 0.66, 0.33):
            p.shade(np.exp(-((R - q * k) ** 2) / 0.05), 2.2)
        if i == 1:
            p.c += (smooth(q, q - 0.6, R) * (0.5 + 0.5 * np.cos(R * 6)))[..., None] * hexc('#a32c12') * 0.7
    p.c += (np.exp(-((p.x - p.y * 0.7 - 8) ** 2) / 20) * 0.03)[..., None]
    p.grit(0.02, 0.02)


def screen(p, x, y, w, h):
    p.c[:] = hexc('#17181b')
    d = p.box(0.2, 0.2, p.w / K - 0.4, p.h / K - 0.4, 0.6)
    p.shade(1 - smooth(0, 0.5, d), -0.4)
    return p.box(x, y, w, h)


@pic('monitor')
def _(p):
    d = screen(p, 1.2, 1.2, 31.6, 16.4)
    p.put(d, '#16222c', ao=0)
    p.put(p.box(1.2, 1.2, 31.6, 1.4), '#2c3b46', ao=0)
    for i in range(8):
        for j in range(int(p.r.integers(2, 5))):
            p.put(p.box(3 + j * 4.2 + p.r.uniform(0, 1), 4 + i * 1.5, p.r.uniform(1.4, 3.6), 0.5), p.r.choice(['#7fa3b5', '#a9886a', '#6f9a7d', '#8d8fa8']), ao=0, a=0.8)
    p.put(p.box(23, 4, 9, 7), p.vgrad('#c98a55', '#3c4a63'), ao=0)
    p.grit(0.01, 0.0)


@pic('laptop')
def _(p):
    d = screen(p, 1, 1, 22, 13.6)
    p.put(d, p.vgrad('#37536b', '#a5785a'), ao=0)
    p.put(p.box(3, 3, 11, 8), '#c9c9c4', ao=0)
    for i in range(6):
        p.put(p.box(4, 4 + i * 1.1, p.r.uniform(4, 9), 0.4), '#6b6f73', ao=0)


@pic('tv')
def _(p):
    d = screen(p, 1, 1, 54, 29.4)
    y = p.y / 32
    sky = hexc('#2c4460') + (hexc('#d79a58') - hexc('#2c4460')) * smooth(0.0, 0.62, y)[..., None]
    p.put(d, sky, ao=0)
    p.c += (np.exp(-(((p.x - 38) ** 2 + (p.y - 15) ** 2) / 14)))[..., None] * hexc('#ffcf8a') * 0.6
    for b, a, c in ((17, 3.0, '#5a6157'), (20.5, 2.4, '#3f4a3e'), (25, 2.0, '#27312a')):
        ln = b + a * np.sin(p.x * 0.13 + b) + a * 0.4 * np.sin(p.x * 0.37 + b * 2)
        p.put(np.minimum(p.y - ln, d), c, ao=0)
    p.c += (np.exp(-((p.x - p.y * 0.8 - 12) ** 2) / 60) * 0.03)[..., None]


@pic('clock', bg='#5a4632')
def _(p):
    p.put(p.disc(8, 8, 7.6), '#8a7a58', 8, 1.0)
    p.put(p.disc(8, 8, 6.4), '#d9d3c2', -3, 0.4)
    for i in range(12):
        a = i * np.pi / 6
        p.put(p.disc(8 + np.sin(a) * 5.3, 8 - np.cos(a) * 5.3, 0.42 if i % 3 else 0.62), '#2a2622', ao=0)
    for a, l, w in ((5.6, 3.2, 0.5), (1.2, 4.6, 0.34)):
        u, v = (p.x - 8) * np.sin(a) - (p.y - 8) * np.cos(a), (p.x - 8) * np.cos(a) + (p.y - 8) * np.sin(a)
        p.put(np.minimum(np.minimum(u + 0.8, l - u), w - np.abs(v)), '#1d1a18', ao=0.2)


@pic('fusebox')
def _(p):
    appliance(p, '#8f9496')
    p.put(p.box(2.5, 3, 15, 18, 0.4), '#2c3033', -3)
    for i in range(12):
        x, y = 3.6 + (i % 4) * 3.3, 4.4 + (i // 4) * 5.4
        p.put(p.box(x, y, 2.6, 4.2, 0.2), '#17191b', 3)
        p.put(p.box(x + 0.7, y + 0.8, 1.2, 1.5, 0.2), '#b2632f' if i in (5,) else '#c5c6c2', 3, 0.3)
    p.grit(0.02, 0.05)


@pic('boiler')
def _(p):
    appliance(p, '#c1bfb7')
    p.put(p.box(2.5, 25, 25, 8.5, 0.6), '#aeada6', 1.2)
    p.put(p.disc(8, 29, 2.9), '#e1dfd6', 4)
    p.put(p.box(7.8, 26.8, 0.4, 2.4), '#a03328', ao=0)
    p.put(p.box(14, 27, 6, 4, 0.3), '#0a1211')
    p.text(17, 29, '1.5', 2.8, '#66c6ab')
    p.put(p.disc(24, 29, 1.8), '#7d7f7e', 7)
    p.put(p.box(12, 6, 6, 3, 0.3), '#8c4438')
    p.grit(0.012, 0.05)


@pic('dishwasher')
def _(p):
    appliance(p, '#939698')
    b = p.r.standard_normal((p.h, p.w)).astype(np.float32)
    p.c *= (1 + gaussian_filter(b, (0.4, 20)) * 0.25)[..., None]
    p.put(p.box(1, 1, 34, 5, 0.4), '#232628', 0.8)
    p.put(p.box(22, 2.2, 7, 2.6), '#08110f')
    p.text(25.5, 3.6, '1:12', 2.2, '#5fc6a6')
    handle(p, 4, 8, 28, 1.7)
    p.grit(0.01, 0.03)


@pic('vent')
def _(p):
    appliance(p, '#a7a8a3')
    for i in range(6):
        p.put(p.box(2, 1.6 + i * 1.6, 16, 0.8, 0.2), '#1d1e1f', -3, 0.3)


@pic('socket')
def _(p):
    p.c[:] = hexc('#d0ccc0')
    p.z += smooth(0, 0.6, p.box(0.2, 0.2, 7.6, 7.6, 0.8)) * 5e-3
    for x in (2.6, 5.4):
        p.put(p.box(x - 0.35, 2.4, 0.7, 1.7, 0.1), '#1b1b1b')
    p.put(p.disc(4, 5.6, 0.6), '#1b1b1b')


@pic('switch')
def _(p):
    p.c[:] = hexc('#d0ccc0')
    p.z += smooth(0, 0.6, p.box(0.2, 0.2, 7.6, 7.6, 0.8)) * 5e-3
    p.put(p.box(2.6, 1.8, 2.8, 4.4, 0.3), '#dcd9cf', 4)
    p.shade((p.box(2.6, 1.8, 2.8, 2.2) > 0) * 1.0, -0.12)


@pic('thermostat')
def _(p):
    p.c[:] = hexc('#bfbbb0')
    p.put(p.disc(4, 4, 3.5), '#dad7ce', 6)
    p.put(p.disc(4, 4, 2.1), '#1a2422')
    p.text(4, 4.2, '19', 2.2, '#9fd1c1')


# ---------------------------------------------------------------- vehicles
def rim(p, cx, cy, R, spokes, tyre='#1b1c1d'):
    d = np.hypot(p.x - cx, p.y - cy)
    A = np.arctan2(p.y - cy, p.x - cx)
    p.put(R - d, tyre, 8, 1.5)
    p.shade(np.exp(-((d - R * 0.86) ** 2) / 0.10), -0.4)
    p.shade((np.sin(A * 60) > 0) * smooth(R * 0.90, R * 0.94, d), -0.3)
    p.put(R * 0.68 - d, '#74787b', 5, 0.6)
    p.put(R * 0.60 - d, '#1b1d1f', -5, 0.6)
    s = np.abs(((A / (2 * np.pi) * spokes) % 1) - 0.5) * 2 * np.pi * d / spokes
    p.put(np.minimum(R * 0.62 - d, R * 0.085 + 0.02 * d - (np.pi * d / spokes - s) * 1.0), '#8d9194', 6, 0.5)
    p.put(R * 0.17 - d, '#a2a6a8', 4, 0.5)
    p.grit(0.03, 0.08)


P['wheel'] = (lambda p: rim(p, 16, 16, 15.7, 5), '#1b1c1d')


@pic('bikewheel', bg='#000000')
def _(p):
    d = np.hypot(p.x - 14, p.y - 14)
    A = np.arctan2(p.y - 14, p.x - 14)
    p.put(13.6 - d, '#1b1c1d', 6)
    p.put(12.3 - d, '#8d9194', 3)
    p.c = np.where((d < 11.5)[..., None], 0, p.c)
    p.c = np.where((d > 13.7)[..., None], 0, p.c)
    s = np.abs(((A / (2 * np.pi) * 24) % 1) - 0.5) * 2 * np.pi * d / 24
    p.put(np.minimum(11.6 - d, 0.10 - (np.pi * d / 24 - s)), '#a9adaf', ao=0.1)
    p.put(1.4 - d, '#8d9194', 5)


@pic('headlight', bg='#4b1f1b')
def _(p):
    p.put(p.box(0.6, 0.8, 14.8, 8.4, 3), '#a9b0b3', -2)
    p.put(p.disc(5, 5, 3.2), '#d9dcd6', 4)
    p.put(p.disc(11, 5, 2.4), '#c9c3ae', 4)
    p.c += (np.exp(-((p.x - 4) ** 2 + (p.y - 3.8) ** 2) / 1.5) * 0.3)[..., None]
    p.shade((np.sin(p.x * 14) > 0) * (p.box(0.6, 0.8, 14.8, 8.4, 3) > 0), -0.05)


@pic('taillight', bg='#4b1f1b')
def _(p):
    p.put(p.box(0.8, 0.6, 8.4, 10.8, 1.2), p.vgrad('#7d1c18', '#a32a22'), 3)
    p.put(p.box(1.6, 7.6, 6.8, 2.6, 0.5), '#c7b69b')
    p.shade((np.sin(p.y * 12) > 0) * 1.0, -0.10)


@pic('grille', bg='#1a1b1d')
def _(p):
    for i in range(7):
        p.put(p.box(1.5, 1.2 + i * 1.75, 37, 0.9, 0.3), '#7f8385' if i % 6 == 0 else '#3b3e41', 5, 0.4)
    p.put(p.disc(20, 6.8, 2.3), '#a7abad', 6)


@pic('plate', bg='#c9c4b0')
def _(p):
    p.z += smooth(0, 0.4, p.box(0.2, 0.2, 21.6, 7.6, 0.8)) * 3e-3
    p.text(11, 4.2, 'SW 714', 4.6, '#26303c')


def carglass(p, x, y, w, h, rd):
    d = p.box(x, y, w, h, rd)
    p.put(d, p.vgrad('#4d5a66', '#171c22'), -2)
    p.c += (np.exp(-((p.x - p.y * 1.1 - w * 0.4) ** 2) / 22) * 0.10 * np.clip(d / 0.2, 0, 1))[..., None]
    p.c += (smooth(h * 0.55, 0, p.y) * 0.18 * np.clip(d / 0.2, 0, 1))[..., None] * hexc('#d99a62')


P['windscreen'] = (lambda p: carglass(p, 0.6, 0.6, 46.8, 18.8, 2), '#1b1c1e')


@pic('sidewin', bg='#1b1c1e')
def _(p):
    carglass(p, 0.6, 0.6, 22.6, 16.8, 1.5)
    carglass(p, 24.8, 0.6, 22.6, 16.8, 1.5)


@pic('cardoor', bg='#6d2620')
def _(p):
    p.c *= (1.10 - 0.35 * smooth(6, 24, p.y))[..., None]
    p.c += (np.exp(-((p.y - 5) ** 2) / 2.5) * 0.10)[..., None]
    for x in (0.6, 21, 42, 63.2):
        p.shade(np.exp(-((p.x - x) ** 2) / 0.05), -0.8)
        p.z -= np.exp(-((p.x - x) ** 2) / 0.05) * 4e-3
    for x in (15.5, 36.5):
        handle(p, x, 5.5, 4.4, 1.3, '#7c2c25')
    p.z += np.exp(-((p.y - 13) ** 2) / 3) * 6e-3
    p.c = mixc(p.c, np.broadcast_to(hexc('#6b5b4a'), p.c.shape), smooth(17, 24, p.y) * 0.45)
    p.grit(0.01, 0.05)


@pic('vanside', bg='#c3c0b5')
def _(p):
    p.c *= (1.04 - 0.22 * smooth(18, 44, p.y))[..., None]
    p.put(p.box(0, 26, 80, 3.2), '#3f6f73', ao=0)
    p.put(p.box(0, 30, 80, 1.0), '#b26a35', ao=0)
    p.text(5, 9, 'TIDY', 7.5, '#33565b', 'lm')
    p.text(5, 17, 'PIPES', 7.5, '#33565b', 'lm')
    p.text(6, 23, 'heating and water', 2.6, '#5c6b6c', 'lm')
    for x in (40, 79.4):
        p.shade(np.exp(-((p.x - x) ** 2) / 0.06), -0.75)
    p.z += (np.exp(-((p.y - 22) ** 2) / 4)) * 5e-3
    handle(p, 72, 20, 4.5, 1.5, '#3a3d3f')
    p.c = mixc(p.c, np.broadcast_to(hexc('#6f6352'), p.c.shape), smooth(33, 44, p.y) * 0.6)
    p.grit(0.012, 0.06)


@pic('vandoors', bg='#c3c0b5')
def _(p):
    carglass(p, 3, 4, 17, 17, 1.5)
    carglass(p, 24, 4, 17, 17, 1.5)
    p.shade(np.exp(-((p.x - 22) ** 2) / 0.08), -0.8)
    handle(p, 23.6, 27, 1.7, 7, '#2f3234')
    p.put(p.box(0, 34, 44, 3), '#3f6f73', ao=0)
    p.c = mixc(p.c, np.broadcast_to(hexc('#6f6352'), p.c.shape), smooth(36, 48, p.y) * 0.6)
    p.grit(0.012, 0.06)


# ---------------------------------------------------------------- windows seen from outside
def houselight(p, lit, curtain):
    W, H = p.w / K, p.h / K
    p.c[:] = hexc('#b9b2a2')
    p.z += 6e-3
    for x, w in ((2, W / 2 - 2.8), (W / 2 + 0.8, W / 2 - 2.8)):
        for y, h in ((2, H * 0.42 - 2), (H * 0.42 + 1.2, H * 0.58 - 3.4)):
            d = p.box(x, y, w, h)
            if lit:
                g = 0.55 + 0.6 * np.exp(-(((p.x - W * 0.55) / 9) ** 2 + ((p.y - H * 0.36) / 11) ** 2))
                c = hexc('#d18f4c') * g[..., None]
                f = 0.72 + 0.28 * np.abs(np.sin(p.x * 1.9 + 0.6 * np.sin(p.y * 0.2)))
                m = np.clip(1 - np.minimum(p.x - 2, W - 2 - p.x) / (W * curtain), 0, 1) > 0
                c = np.where(m[..., None], c * hexc('#e0b080') * f[..., None] * 0.8, c)
                c = c * (1 - 0.45 * smooth(H * 0.62, H * 0.9, p.y))[..., None]
            else:
                c = p.vgrad('#5b5a62', '#20242b') * (0.8 + 0.25 * np.sin(p.x * 0.4 + p.y * 0.21))[..., None]
            p.put(d, c, -8, 0.3, ao=0.5)
    p.grit(0.01, 0.03)


P['win_lit'] = (lambda p: houselight(p, 1, 0.24), '#b9b2a2')
P['win_lit2'] = (lambda p: houselight(p, 1, 0.05), '#b9b2a2')
P['win_dark'] = (lambda p: houselight(p, 0, 0), '#b9b2a2')
P['shedwin'] = (lambda p: houselight(p, 0, 0), '#b9b2a2')


# ---------------------------------------------------------------- cupboards and boxes
def front(p, c, rowsn, colsn, kn='#8d7440', bar=False, groove=0.5):
    W, H = p.w / K, p.h / K
    n = gaussian_filter(p.r.standard_normal((p.h, p.w)), (0.7, 14)).astype(np.float32)
    p.c = hexc(c) * (1 + n / n.std() * 0.05)[..., None]
    for i in range(colsn):
        for j in range(rowsn):
            x, y, w, h = i * W / colsn + groove, j * H / rowsn + groove, W / colsn - 2 * groove, H / rowsn - 2 * groove
            d = p.box(x, y, w, h, 0.3)
            p.shade(1.0 * (d < 0) * (p.box(i * W / colsn, j * H / rowsn, W / colsn, H / rowsn) > 0), -0.6)
            p.z += smooth(0, 0.6, d) * 8e-3
            p.shade(np.exp(-((d - 0.3) ** 2) / 0.06), 0.10)
            if bar:
                handle(p, x + w * 0.3, y + h * 0.42, w * 0.4, 1.3, kn)
            else:
                p.shade(np.exp(-((p.x - x - w / 2 - 0.3) ** 2 + (p.y - y - h / 2 - 0.5) ** 2) / 1.6), -0.35)
                p.put(p.disc(x + w / 2, y + h / 2, 1.0), kn, 12, 0.9)
    p.grit(0.02, 0.05)


P['chest'] = (lambda p: front(p, '#80613f', 4, 1), '#888')
P['dresser'] = (lambda p: front(p, '#b5ad9b', 4, 2, '#7c6a45'), '#888')
P['drawers'] = (lambda p: front(p, '#7c2a24', 6, 1, '#a3a7a9', True, 0.35), '#888')
P['ladderbox'] = (lambda p: front(p, '#565d63', 7, 1, '#9da1a3', True), '#888')
P['cabinet2'] = (lambda p: front(p, '#6f8480', 3, 1, '#a9adab', True), '#888')


@pic('cabinet', bg='#6f8480')
def _(p):
    panels(p, [(3, 3, 26, 26)])
    handle(p, 27.2, 13, 1.4, 7, '#a9adab')
    p.grit(0.015, 0.05)


@pic('cabglass', bg='#6f8480')
def _(p):
    for x in (3, 17):
        d = p.box(x, 3, 12, 26)
        p.put(d, '#1c2221', -6, 0.4)
        for y in (11, 20):
            p.put(np.minimum(p.box(x, y, 12, 0.7), d), '#77847f', ao=0)
            for k in range(3):
                p.put(np.minimum(p.box(x + 1.2 + k * 3.5, y - p.r.uniform(3, 5), 2.4, 5, 0.6), np.minimum(d, y - p.y)), p.r.choice(['#c8c2b1', '#8aa0a0', '#a9763c', '#7e8f6f']), ao=0.2)
        p.c += (np.exp(-((p.x - x - p.y * 0.4) ** 2) / 5) * 0.06 * np.clip(d, 0, 1))[..., None]
    p.grit(0.015, 0.04)


@pic('suitcase', bg='#5f4129')
def _(p):
    p.z += smooth(0, 1.5, p.box(0.2, 0.2, 31.6, 23.6, 1.5)) * 8e-3
    for x in (6, 23):
        p.put(p.box(x, 0, 3, 24), '#3b2718', 2)
        p.put(p.box(x - 0.4, 9, 3.8, 3.6, 0.4), '#a48b55', 5)
    p.put(p.box(12, 1.5, 8, 2, 0.8), '#3b2718', 6)
    p.put(p.box(12.5, 13, 7, 5), '#c2b48f')
    p.grit(0.05, 0.12)


@pic('crate', bg='#8a6c45')
def _(p):
    n = gaussian_filter(p.r.standard_normal((p.h, p.w)), (0.7, 16)).astype(np.float32)
    p.c *= (1 + n / n.std() * 0.10)[..., None]
    for i in range(6):
        p.shade(np.exp(-((p.y - i * 4.7) ** 2) / 0.05), -0.8)
        p.shade((np.floor(p.y / 4.7) == i) * 1.0, p.r.normal(0, 0.10))
    q = 3 - np.abs(p.x - (28 - p.y)) / 1.1
    p.put(q * 0.7, hexc('#957650') * (1 + n / n.std() * 0.08)[..., None], 9, 0.5)
    for d in (p.box(0, 0, 28, 4), p.box(0, 24, 28, 4), p.box(0, 0, 4, 28), p.box(24, 0, 4, 28)):
        p.put(d, hexc('#9b7b52') * (1 + n / n.std() * 0.08)[..., None], 12, 0.5)
    for x in (2, 26):
        for y in (2, 26):
            p.put(p.disc(x, y, 0.4), '#3d3a36', ao=0.2)
    p.grit(0.03, 0.08)


@pic('postbox', 'letterbox', bg='#842d26')
def _(p):
    W, H = p.w / K, p.h / K
    p.z += smooth(0, 1, p.box(0.2, 0.2, W - 0.4, H - 0.4, 0.8)) * 6e-3
    p.put(p.box(2, 2.4, W - 4, 1.4, 0.4), '#1a1412', -5)
    if H > 16:
        p.put(p.box(4, 7, 8, 6), '#cfc8b4')
        for i in range(4):
            p.put(p.box(5, 8 + i * 1.2, 6, 0.35), '#5f5a50', ao=0)
        p.put(p.disc(12.5, 17, 0.8), '#9c854c', 4)
    else:
        p.text(W / 2, 8, '27', 5, '#ddd6c3')
    p.grit(0.02, 0.08)


@pic('bbq', bg='#1e1f21')
def _(p):
    p.put(p.box(1, 9, 26, 2, 0.4), '#7f8385', 6)
    for x in (7, 14, 21):
        p.put(p.disc(x, 15, 1.6), '#8e9294', 6)
    p.put(p.disc(14, 4.5, 1.8), '#c9c4b4', 3)
    p.put(p.box(13.8, 3.2, 0.4, 1.4), '#8f2e25', ao=0)
    p.grit(0.03, 0.08)


@pic('drain', 'manhole', bg='#3a3b3c')
def _(p):
    W, H = p.w / K, p.h / K
    if W > H:
        for i in range(9):
            p.put(p.box(1.6 + i * 1.95, 1.6, 1.0, H - 3.2, 0.3), '#0c0d0d', -8, 0.3)
    else:
        R = np.hypot(p.x - 8, p.y - 8)
        p.put(7.8 - R, '#4a4b4b', 3)
        p.put(6.9 - R, hexc('#434445') * (1 + 0.25 * ((np.sin(p.x * 3) * np.sin(p.y * 3)) > 0.1))[..., None], 1)
    p.grit(0.08, 0.12)


@pic('piano', bg='#cfccc2')
def _(p):
    for i in range(33):
        p.shade(np.exp(-((p.x - i * 96 / 33) ** 2) / 0.012), -0.7)
    for i in range(33):
        if i % 7 not in (2, 6):
            p.put(p.box((i + 1) * 96 / 33 - 0.8, 0, 1.6, 6.2, 0.2), '#15151a', 9, 0.4)


@pic('keyboard', bg='#2a2c2f')
def _(p):
    for j in range(5):
        for i in range(14):
            if j == 4 and 3 < i < 9:
                continue
            p.put(p.box(0.8 + i * 1.62, 0.7 + j * 1.8, 1.35, 1.5, 0.25), '#46494d', 3, 0.3, ao=0.2)
    p.put(p.box(7.3, 7.9, 8, 1.5, 0.25), '#46494d', 3, 0.3, ao=0.2)


@pic('fire', bg='#0f0c0b')
def _(p):
    n = [gaussian_filter(p.r.standard_normal((p.h, p.w)), (s * 1.8, s)).astype(np.float32) for s in (24, 11, 5)]
    n = sum(a / a.std() * w for a, w in zip(n, (1, 0.6, 0.35)))
    h = (26 - p.y) / 22
    f = np.clip(1.15 - h + n * 0.22 - ((p.x - 20) / 19) ** 2 * 0.7, 0, 1.4)
    p.c = np.stack([np.clip(f * 1.6, 0, 1), np.clip(f * 1.25 - 0.38, 0, 1) * 0.85, np.clip(f * 1.3 - 0.95, 0, 1) * 0.6], -1).astype(np.float32) + 0.03
    p.put(np.minimum(2.2 - np.abs(p.y - 22.5 - 0.05 * p.x), p.box(3, 18, 34, 8)), hexc('#241812') * (1 + 0.4 * n)[..., None], ao=0)


@pic('logs', bg='#17110d')
def _(p):
    for j in range(5):
        for i in range(6):
            x, y, R = i * 5.6 + (j % 2) * 2.8 + p.r.normal(0, 0.3), 2.6 + j * 4.9 + p.r.normal(0, 0.3), p.r.uniform(2.3, 2.8)
            d = np.hypot(p.x - x, p.y - y)
            p.put(R - d, '#3f3024', 10, 1)
            p.put(R * 0.88 - d, hexc('#a98458') * (0.80 + 0.10 * np.sin(d * 11) + p.r.normal(0, 0.06))[..., None], 0, ao=0)


# ---------------------------------------------------------------- shelves full of things
def spines(p, pal, wmin, wmax, hmin, titles=True, base='#15110e'):
    p.c[:] = hexc(base)
    x, W, H = 0.2, p.w / K, p.h / K
    while x < W - 0.6:
        w, h, t = p.r.uniform(wmin, wmax), H * p.r.uniform(hmin, 0.97), p.r.random()
        w = min(w, W - 0.1 - x)
        c = hexc(p.r.choice(pal)) * p.r.uniform(0.75, 1.1)
        d = p.box(x, H - h, w - 0.08, h + 1, 0.15)
        u = (p.x - x) / w
        p.put(d, c * (0.62 + 0.5 * np.maximum(np.sin(np.pi * np.clip(u, 0, 1)), 0) ** 0.7)[..., None], 8, 0.4, ao=0.5)
        if titles and w > 1.4:
            g = p.r.choice(['#c9b98a', '#d8d3c4', '#1f1c1a'])
            for y in (H - h + 1.6, H - 3.0):
                p.put(np.minimum(d, 0.16 - np.abs(p.y - y)), g, ao=0, a=0.8)
            for k in range(int(p.r.integers(1, 4))):
                p.put(np.minimum(d, p.box(x + w * 0.35, H - h + 3 + k * 2.6, w * 0.3, 2.0)), g, ao=0, a=0.6)
        x += w + (p.r.uniform(0, 2.0) if p.r.random() < 0.05 else 0)


BK = ['#5a2a26', '#2c3e4e', '#3d4a35', '#7a6a4c', '#6f4a2f', '#8b8371', '#2a2a2e', '#7d3f2d', '#45566a', '#a08c62']
P['books_a'] = P['books_b'] = P['books_c'] = P['books_d'] = (lambda p: spines(p, BK, 1.4, 3.6, 0.72), '#15110e')
P['books_kids'] = (lambda p: spines(p, ['#a34a3c', '#3f7488', '#b98f3f', '#5d8056', '#7c5b86', '#c0b9a6'], 0.9, 2.6, 0.62), '#15110e')
P['records'] = (lambda p: spines(p, BK + ['#c0b9a6'], 0.35, 0.6, 0.93, False), '#15110e')
P['binders'] = (lambda p: spines(p, ['#2d3a4a', '#2a2a2e', '#3d5a4a', '#6d2f2a', '#8b8371'], 4.2, 5.4, 0.92), '#15110e')


def jarrow(p, kind):
    W, H = p.w / K, p.h / K
    p.c[:] = hexc('#15110e')
    n = 10
    for i in range(n):
        w = W / n - 0.7
        x, c = 0.4 + i * W / n, p.r.choice({'jars': ['#8a5a2e', '#7c2f24', '#a08a3c', '#5a6a38', '#b59a6a'], 'cans': ['#7d2b26', '#36566e', '#4c6a42', '#a5823a', '#b5b0a2'], 'bottles': ['#25402f', '#4a2f1c', '#3b2a22', '#5d6b52']}[kind])
        u = np.clip((p.x - x) / w, 0, 1)
        sh = (0.45 + 0.75 * np.maximum(np.sin(np.pi * u), 0) ** 0.8 + 0.5 * np.exp(-((u - 0.28) ** 2) / 0.004) * (kind != 'cans'))[..., None]
        if kind == 'bottles':
            p.put(np.maximum(p.box(x, H - 11, w, 12, 1.0), p.box(x + w * 0.33, H - 17.5, w * 0.34, 9, 0.3)), hexc(c) * sh, 8)
            p.put(p.box(x, H - 7.5, w, 4.6), hexc('#c3b897') * sh, ao=0)
        else:
            h = 13 if kind == 'cans' else 12
            p.put(p.box(x, H - h, w, h + 1, 0.5), hexc(c) * sh, 8)
            p.put(p.box(x + 0.1, H - h - (1.6 if kind == 'jars' else 0), w - 0.2, 1.8 if kind == 'jars' else 0.9, 0.3), hexc('#a7a294') * sh, 2)
            p.put(p.box(x, H - h * 0.7, w, h * 0.40), hexc('#cfc8b4') * sh, ao=0)
            p.put(p.box(x + w * 0.25, H - h * 0.62, w * 0.5, 1.2), hexc(c) * 0.8, ao=0)


for k_ in ('jars', 'cans', 'bottles'):
    P[k_] = ((lambda k: lambda p: jarrow(p, k))(k_), '#15110e')


@pic('clothes', bg='#15110e')
def _(p):
    x = 0.0
    while x < 64:
        w = p.r.uniform(2.6, 4.6)
        c = hexc(p.r.choice(['#3b4a5c', '#6a5a48', '#7b3b34', '#a39a85', '#2c2c30', '#5b6b55', '#8a7a9a', '#b08a5a'])) * p.r.uniform(0.8, 1.1)
        L = p.r.uniform(20, 28)
        d = np.minimum(p.box(x, 1.4, w, L, 0.6), (p.y - 1.2) * 0.9 + 0.2)
        u = (p.x - x) / w
        p.put(d, c * (0.6 + 0.45 * np.sin(np.pi * np.clip(u + 0.06 * np.sin(p.y * 0.5 + x), 0, 1)))[..., None], 9, 0.8, ao=0.5)
        x += w * 0.86
    p.put(p.box(0, 0.5, 64, 0.8), '#8d9194', ao=0)
    p.grit(0.05, 0.05)


# ---------------------------------------------------------------- signs
def sign(p, t, bg='#2f4a40', fg='#d6d0bd'):
    W, H = p.w / K, p.h / K
    p.c[:] = hexc(bg)
    p.put(-p.box(0.35, 0.35, W - 0.7, H - 0.7, 0.4), fg, ao=0)
    p.text(W / 2, H / 2 + 0.2, t, min(H * 0.62, W * 1.35 / max(len(t), 5)), fg)
    p.grit(0.02, 0.05)


P['street'] = (lambda p: sign(p, 'MARLOWE LN'), '#2f4a40')

SHEETS = ['sheet_app', 'sheet_art', 'sheet_books', 'sheet_misc', 'sheet_veh', 'sheet_tools', 'sheet_door', 'sheet_yard']


def master(old, name):
    """small master -> smooth picture: edges follow the shapes, not the squares; then the grain of a print"""
    a = old[name]
    im = Image.fromarray((a * 255).astype('u1'))
    for _i in range(3):  # doubling with smoothing keeps edges sharp
        im = im.resize((im.width * 2, im.height * 2), Image.BICUBIC).filter(ImageFilter.MedianFilter(5))
    x = np.asarray(im.resize((S, S), Image.BICUBIC), np.float32) / 255
    l = x.mean(-1, keepdims=True)
    return np.clip(l + (x - l) * 0.72, 0, 1) * 0.90


def swatches(cols):
    q, h = np.zeros((S, S, 3), np.float32), np.zeros((S, S), np.float32)
    n = noise(rng(5), 90, 480, 0.3)
    c = S // 8
    v = np.minimum(np.arange(c) + 0.5, c - np.arange(c) - 0.5) / c
    e = smooth(0, 0.05, np.minimum(v[None], v[:, None]))
    for i, k in enumerate(cols):
        y, x = divmod(i, 8)
        s = np.s_[y * c : (y + 1) * c, x * c : (x + 1) * c]
        b = hexc(k)
        b = b.mean() + (b - b.mean()) * 0.74
        q[s] = b * 0.90 * (0.86 + 0.14 * e)[..., None]
        h[s] = e * 0.003
    return q * (1 + n * 0.012)[..., None], h + n * 0.00005


def sheet(name, old):
    q = master(old, name)
    l = q.mean(-1)
    h = blur(l, 1.0) * 0.0010
    for k, (sh, x, y, w, hh) in table().items():
        if sh != name:
            continue
        f = P.get(k)
        if k.startswith('sign_'):
            f = ((lambda t: lambda p: sign(p, t, ['#2f4a40', '#6b4030', '#3f4e63', '#6a5a30'][len(t) % 4]))(k[5:]), '#2f4a40')
        if not f:
            continue
        p = Pic(w, hh, f[1])
        p.r = rng(sum(map(ord, k)))
        f[0](p)
        s = np.s_[y * K : (y + hh) * K, x * K : (x + w) * K]
        q[s] = np.clip(p.c, 0, 1)
        h[s] = p.z
    return q, h
