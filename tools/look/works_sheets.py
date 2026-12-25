"""The sheets of the Calloway Works: doors, name plates, warnings, panels with gauges. src/house/layers.js says where each one sits (its layer names start here)."""
import os, re
from kit import *
from sheets import Pic, handle, HERE
from works import painted_steel, rusty

K = S // 128
P = {}


def pic(*names, bg='#888'):
    def w(f):
        for n in names:
            P[n] = (f, bg)
        return f

    return w


def table():
    t = open(os.path.join(HERE, '..', '..', 'src', 'house', 'layers.js')).read()
    b = t[t.index('const PLATES') :]
    a = b[b.index('WORKS_SPRITES = {') :]
    a = a[: a.index('\n};')]
    T = {m[0]: (m[1], *[int(v) for v in m[2].split(',')]) for m in re.findall(r"(\w+): \['(\w+)', ([\d, ]+)\]", a)}
    names = re.findall(r"'([A-Z ]+)'", b[: b.index('];')])
    for i, n in enumerate(names):
        T['plate_' + n] = ('sheet_sign', (i % 3) * 42, (i // 3) * 8, 40, 8)
    return T


def age(p, k=1.0, rust=0.5):
    """chips at the edges, dirt in the corners, drips"""
    H, Wd = p.h, p.w
    n = lambda s, a=1: (lambda g: g / (g.std() + 1e-9))(gaussian_filter(p.r.standard_normal((H, Wd)), s)).astype(np.float32)
    e = np.minimum(np.minimum(p.x, p.w / K - p.x), np.minimum(p.y, p.h / K - p.y))
    c = n(3) + n(9) * 0.8 + 1.7 * np.exp(-e / 0.9) - 0.2 + 0.0
    m = smooth(3.4 - k, 3.55 - k, c)
    rim = smooth(2.7 - k, 3.4 - k, c) * (1 - m)
    p.c = mixc(p.c, p.c * hexc('#8a5a3c'), rim * 0.6 * rust)
    p.c = mixc(p.c, np.broadcast_to(hexc('#4a2c1e'), p.c.shape) * (1 + n(1.5) * 0.12)[..., None], m * (0.4 + 0.6 * rust))
    d = np.clip(n((30, 2)) * 0.6 + n(16) * 0.5, 0, 3)
    p.c = p.c * (1 - 0.10 * d * k)[..., None]
    p.grit(0.012, 0.05)


def plate(p, t):
    """enamel plate: white on black-green, screw at each end"""
    W_, H_ = p.w / K, p.h / K
    p.c[:] = hexc('#1f2a26')
    p.put(-p.box(0.45, 0.45, W_ - 0.9, H_ - 0.9, 0.5), '#c9c4b2', ao=0)
    p.text(W_ / 2, H_ / 2 + 0.15, t, min(H_ * 0.58, W_ * 1.32 / max(len(t), 6)), '#d8d3c2')
    for x in (1.5, W_ - 1.5):
        p.put(p.disc(x, H_ / 2, 0.42), '#77756c', 1, 0.3)
    age(p, 0.75, 0.9)


# ================================================================ doors
def leaf(p, c, wired=True):
    p.c[:] = hexc(c)
    n = gaussian_filter(p.r.standard_normal((p.h, p.w)), (30, 1.2)).astype(np.float32)
    p.c *= (1 + n / n.std() * 0.025)[..., None]


def pull(p, x, y):
    d = p.box(x, y, 3.2, 13, 0.4)
    p.put(d, '#8f7a45', 2, 0.5)
    handle(p, x + 0.6, y + 2, 2.0, 8.5, '#b39a5a')


def kick(p, y, h=12):
    d = p.box(2, y, p.w / K - 4, h, 0.2)
    p.put(d, '#8b7743', 1.2, 0.4)
    sc = gaussian_filter(p.r.standard_normal((p.h, p.w)), (0.6, 14)).astype(np.float32)
    p.shade(np.clip(d / 0.2, 0, 1) * np.clip(sc / sc.std(), -2, 3), 0.10)
    p.shade(np.clip(d / 0.2, 0, 1) * smooth(y + h * 0.4, y + h, p.y), -0.35)


@pic('door_office')
def _(p):
    """half glazed office door, obscured glass with wire in it"""
    leaf(p, '#4b3522')
    d = p.box(8, 9, 42, 52, 0.4)
    p.shade(np.exp(-((d + 0.2) ** 2) / 0.5), -0.5)
    g = p.vgrad('#6f7566', '#4b5148')
    p.put(d, g, -4, 0.6, ao=0.6)
    wx, wy = (p.x * 0.52) % 1 - 0.5, (p.y * 0.52) % 1 - 0.5
    w = smooth(0.06, 0.02, np.minimum(np.abs(wx), np.abs(wy))) * np.clip(d / 0.3, 0, 1)
    p.c = mixc(p.c, np.broadcast_to(hexc('#2e312c'), p.c.shape), w * 0.55)
    p.shade(np.clip(d / 0.3, 0, 1) * np.exp(-((p.x - p.y * 0.45 - 6) ** 2) / 60), 0.35)
    for x, w_ in ((8, 19.5), (30.5, 19.5)):
        e = p.box(x, 72, w_, 36, 0.2)
        p.z += (-smooth(0, 0.8, e) * 8 + smooth(1.8, 4, e) * 6) * 1e-3
        p.shade(np.exp(-((e - 0.3) ** 2) / 0.3), -0.45)
        p.shade(np.exp(-((e - 3.6) ** 2) / 0.2), 0.10)
    pull(p, 51.5, 63)
    kick(p, 113)
    age(p, 0.35, 0.1)


@pic('door_steel')
def _(p):
    """sheet steel over a frame, rivets round the edge, a hazard band and a lever"""
    q, h = painted_steel(p.r, '#4c5752', 1.0, 0.8)
    q, h = np.concatenate([q, q], 0)[: p.h, : p.w], np.concatenate([h, h], 0)[: p.h, : p.w]
    p.c, p.z = q.copy(), h.copy()
    for y in (4, 62, 121):
        d = p.box(1, y, 56, 5, 0.1)
        p.shade(np.exp(-(d**2) / 0.12), -0.35)
        p.z += smooth(0, 0.3, d) * 4e-3
    for x in (1, 52):
        d = p.box(x, 4, 5, 120, 0.1)
        p.shade(np.exp(-(d**2) / 0.12) * (d < 3), -0.35)
        p.z += smooth(0, 0.3, d) * 3e-3
    for y in np.arange(6.5, 124, 5.75):
        for x in (3.5, 54.5):
            d = p.disc(x, y, 0.75)
            p.shade(np.exp(-(d**2) / 0.08), -0.35)
            p.z += smooth(0, 0.7, d) * 3e-3
    d = p.box(7, 51, 44, 9)
    st = ((p.x + p.y) * 0.16) % 1 < 0.5
    wear = gaussian_filter(p.r.standard_normal((p.h, p.w)), 4).astype(np.float32)
    p.put(np.where(wear / wear.std() < 1.3, d, -9), np.where(st[..., None], hexc('#a98122'), hexc('#1c1b1b')).astype(np.float32), ao=0, a=0.92)
    b = p.box(46, 66, 6, 16, 0.6)
    p.put(b, '#33383a', 6, 0.6)
    handle(p, 34, 72.5, 16, 2.6, '#8d9091')
    age(p, 0.6, 1)


# ================================================================ warnings
def tri(p, cx, cy, r, c, mark):
    yy, xx = p.y - cy, p.x - cx
    d = lambda k: np.minimum(k * 0.5 - yy, np.minimum(0.866 * xx + 0.5 * yy, -0.866 * xx + 0.5 * yy) + k * 0.5)
    p.put(d(r), '#181716', ao=0)
    p.put(d(r * 0.78), c, ao=0)
    if mark == 'bolt':
        for a, b in (((0.10, -0.62), (-0.24, 0.10)), ((-0.24, 0.06), (0.22, 0.02)), ((0.22, 0.0), (-0.10, 0.52))):
            seg(p, cx + a[0] * r, cy + a[1] * r * 0.8 + r * 0.05, cx + b[0] * r, cy + b[1] * r * 0.8 + r * 0.05, r * 0.075, '#181716')
    else:
        p.text(cx, cy + r * 0.02, mark, r * 0.95, '#181716')


def seg(p, x0, y0, x1, y1, w, c):
    dx, dy = x1 - x0, y1 - y0
    t = np.clip(((p.x - x0) * dx + (p.y - y0) * dy) / (dx * dx + dy * dy), 0, 1)
    p.put(w - np.hypot(p.x - x0 - t * dx, p.y - y0 - t * dy), c, ao=0)


@pic('warn_volt', bg='#d8d2bd')
def _(p):
    tri(p, 10, 9.4, 11, '#c99a1c', 'bolt')
    p.text(10, 20, 'DANGER', 3.9, '#8e2018')
    p.text(10, 23.6, 'HIGH VOLTAGE', 2.05, '#26221f')
    age(p, 0.5, 1)


@pic('warn_hot', bg='#c99a1c')
def _(p):
    d = p.box(0.8, 0.8, 18.4, 24.4, 0.6)
    p.put(-d, '#181716', ao=0)
    p.text(10, 6, 'HOT', 6.2, '#181716')
    p.text(10, 12, 'METAL', 4.6, '#181716')
    p.put(p.box(3, 15.6, 14, 0.5), '#181716', ao=0)
    p.text(10, 18.6, 'LEATHERS AND', 1.75, '#181716')
    p.text(10, 21.4, 'VISORS ONLY', 1.75, '#181716')
    age(p, 0.8, 1)


@pic('warn_smoke', bg='#ddd7c4')
def _(p):
    r = 6.4
    cx, cy = 7.6, 8
    p.put(p.box(3.4, 7.2, 7.4, 1.5, 0.1), '#26221f', ao=0)
    p.put(0.75 - np.abs(np.hypot(p.x - cx, p.y - cy) - r + 0.8), '#9c241b', ao=0)
    seg(p, cx - 3.9, cy - 3.9, cx + 3.9, cy + 3.9, 0.6, '#9c241b')
    p.text(21.5, 6, 'NO', 4.4, '#9c241b')
    p.text(21.5, 11, 'SMOKING', 2.6, '#9c241b')
    age(p, 0.45, 1)


@pic('exit_sign', bg='#0f5a35')
def _(p):
    p.text(12, 6.2, 'EXIT', 7.0, '#e8efe2')
    seg(p, 23.5, 6, 31, 6, 0.75, '#e8efe2')
    seg(p, 28, 3, 31, 6, 0.75, '#e8efe2')
    seg(p, 28, 9, 31, 6, 0.75, '#e8efe2')


@pic('keep_clear', bg='#a9811f')
def _(p):
    st = ((p.x + p.y) * 0.2) % 1 < 0.5
    e = p.box(1.6, 1.6, 36.8, 6.8, 0)
    p.c[:] = np.where(st[..., None], hexc('#a9811f'), hexc('#1c1b1b'))
    p.put(e, '#c6c0ab', ao=0)
    p.text(20, 5.1, 'KEEP CLEAR', 5.0, '#1c1b1b')
    age(p, 0.7, 1)


@pic('firm', bg='#1b2723')
def _(p):
    W_, H_ = 96, 14
    p.put(0.35 - np.abs(p.box(1, 1, W_ - 2, H_ - 2, 0.6) - 0.35), '#b79a55', ao=0)
    p.text(W_ / 2, 5.6, 'CALLOWAY WORKS', 7.6, '#c4a55c')
    p.text(W_ / 2, 10.9, 'BRASS AND BRONZE FOUNDERS   SINCE 1911', 2.7, '#c9c4b2')
    age(p, 0.7, 0.8)


@pic('notices', bg='#6d5133')
def _(p):
    n = p.r.standard_normal((p.h, p.w))
    g = gaussian_filter(n, 1.2)
    p.c *= (1 + g / g.std() * 0.07)[..., None]
    p.put(-p.box(1, 1, 38, 24, 0), '#3f2d1c', 5, 0.5)
    x = 2.6
    i = 0
    for w, h, y, c in ((7, 9.5, 2.5, '#cfc8b4'), (6, 8, 3.2, '#c5b98f'), (8, 6, 2.2, '#b7c0b4'), (6.5, 9, 2.8, '#cfc8b4'), (6, 7, 14, '#c8a79a'), (8, 9, 13.4, '#cfc8b4'), (9, 6.4, 15, '#c9bf9c')):
        if x + w > 37:
            x = 3.4
        d = p.box(x, y, w, h)
        p.shade(np.exp(-np.maximum(-p.box(x + 0.3, y + 0.4, w, h), 0) / 0.5), -0.3)
        p.put(d, c, 0.8, 0.2, ao=0)
        for k in range(int(h * 1.1) - 3):
            l = p.r.uniform(0.5, 0.92) * (w - 1.4)
            p.put(p.box(x + 0.7, y + 2.4 + k * 0.8, l, 0.2), '#5a564e', ao=0, a=0.6)
        p.put(p.box(x + 0.8, y + 0.8, w * 0.6, 0.7), '#8e2f24' if i % 2 else '#2d3a47', ao=0, a=0.85)
        p.put(p.disc(x + w / 2, y + 0.4, 0.35), '#9c3a2c', 3, 0.3)
        x += w + 1.0
        i += 1
    p.grit(0.015, 0.05)


@pic('tally', bg='#22312b')
def _(p):
    p.put(-p.box(0.8, 0.8, 34.4, 22.4, 0.4), '#a59c84', ao=0)
    p.text(18, 5, 'DAYS SINCE THE', 3.0, '#cfc9b6')
    p.text(18, 8.6, 'LAST ACCIDENT', 3.0, '#cfc9b6')
    for x, t in ((11, '1'), (18.6, '1')):
        p.put(p.box(x, 11.4, 7, 9.4, 0.4), '#d8d2bd', 1.5, 0.3)
        p.text(x + 3.5, 16.3, t, 8.4, '#1c1b1b')
    age(p, 0.5, 0.6)


@pic('extinguisher', bg='#8b1f18')
def _(p):
    p.shade(np.cos((p.x / (p.w / K) - 0.5) * 3.0), 0.15)
    p.put(p.box(1.6, 5, 8.8, 9, 0.2), '#d6d0bc', ao=0)
    p.text(6, 7, 'FIRE', 2.5, '#8b1f18')
    for k in range(4):
        p.put(p.box(2.4, 9 + k * 1.1, 7.2 * (0.9 if k % 2 else 0.75), 0.35), '#4a4640', ao=0, a=0.7)
    p.grit(0.02, 0.06)


# ================================================================ panels
def dial(p, x, y, r, a, c='#d9d3bf', red=True):
    d = p.disc(x, y, r)
    p.shade(np.exp(-np.maximum(-p.disc(x + 0.3, y + 0.4, r), 0) / 0.4), -0.35)
    p.put(d, '#2a2c2b', 6, 0.5, ao=0)
    p.put(p.disc(x, y, r * 0.84), c, ao=0)
    if red:
        ang = np.arctan2(p.y - y, p.x - x)
        p.put(np.where((ang > -0.7) & (ang < 0.75), 0.35 - np.abs(np.hypot(p.x - x, p.y - y) - r * 0.68), -1), '#a3281c', ao=0)
    for i in range(11):
        t = np.pi * (0.75 + 1.5 * i / 10)
        seg(p, x + np.cos(t) * r * 0.62, y + np.sin(t) * r * 0.62, x + np.cos(t) * r * 0.78, y + np.sin(t) * r * 0.78, max(0.06, r * 0.022), '#1b1a19')
    t = np.pi * (0.75 + 1.5 * a)
    seg(p, x - np.cos(t) * r * 0.15, y - np.sin(t) * r * 0.15, x + np.cos(t) * r * 0.62, y + np.sin(t) * r * 0.62, max(0.10, r * 0.045), '#1b1a19')
    p.put(p.disc(x, y, r * 0.12), '#1b1a19', ao=0)
    p.shade(np.clip(d / 0.3, 0, 1) * np.exp(-((p.x - x + p.y - y + r * 0.5) ** 2) / (r * r * 0.10)), 0.16)


def bulb(p, x, y, c, lit):
    p.put(p.disc(x, y, 0.95), '#6b6a62', 3, 0.3)
    p.put(p.disc(x, y, 0.65), hexc(c) * (1.0 if lit else 0.28), 4, 0.5, ao=0)


@pic('switchboard', bg='#23272a')
def _(p):
    """slate board of the switch room: ammeters above, knife switches below"""
    n = gaussian_filter(p.r.standard_normal((p.h, p.w)), (5, 9)).astype(np.float32)
    p.c *= (1 + n / n.std() * 0.05)[..., None]
    for y in (0.6, 31.6):
        p.put(0.25 - np.abs(p.box(0.6, y, 46.8, 31 if y < 9 else 31.8, 0.2) - 0.25), '#0e1011', ao=0)
    for i, a in enumerate((0.42, 0.55, 0.36)):
        dial(p, 9 + i * 15, 9.5, 6.2, a)
        p.put(p.box(4.5 + i * 15, 17.6, 9, 2.2, 0.2), '#a58c4f', 0.6, 0.2)
        p.text(9 + i * 15, 18.75, ('FURNACE', 'BLOWER', 'CRANE')[i], 1.5, '#22201c')
        bulb(p, 5.6 + i * 15, 24, '#d63a22', i == 1)
        bulb(p, 12.4 + i * 15, 24, '#4fae5a', i != 1)
    for i in range(6):
        x = 4.2 + i * 7.0
        p.put(p.box(x, 35, 5.0, 22, 0.3), '#15181a', 2, 0.3)
        for y in (36.2, 53):
            p.put(p.box(x + 0.7, y, 1.2, 2.6, 0.1), '#a9744a', 3, 0.2)
            p.put(p.box(x + 3.1, y, 1.2, 2.6, 0.1), '#a9744a', 3, 0.2)
        up = i not in (1, 4)
        for u in (0.95, 3.35):
            p.put(p.box(x + u, 38 if up else 46, 0.7, 16 if up else 8, 0.1), '#b98352', 6, 0.2)
        p.put(p.box(x + 0.4, 37.4 if up else 44.6, 4.2, 1.8, 0.6), '#0b0c0d', 10, 0.5)
        p.put(p.box(x + 0.4, 58.4, 4.2, 1.7, 0.1), '#cfc8b4', ao=0)
        p.text(x + 2.5, 59.3, str(i + 1), 1.4, '#26221f')
    p.grit(0.015, 0.06)


@pic('controls', bg='#58645d')
def _(p):
    dial(p, 8, 9, 5.6, 0.6)
    dial(p, 21, 9, 5.6, 0.35)
    for i in range(3):
        bulb(p, 31.5 + i * 4.6, 6, ('#d63a22', '#e0a32a', '#4fae5a')[i], i == 2)
        p.put(p.disc(31.5 + i * 4.6, 12, 1.5), ('#8d2218', '#2a2c2b', '#2f6b3c')[i], 5, 0.7)
    for i in range(5):
        x = 4 + i * 8.6
        p.put(p.box(x, 18.5, 5.4, 2.4, 0.2), '#c9c2ac', 0.4, 0.2)
        p.put(p.box(x + 0.6, 19.4, 4.0, 0.35), '#3a3833', ao=0, a=0.7)
        p.put(p.disc(x + 2.7, 25, 1.8), '#191b1b', 7, 0.8)
        p.put(p.box(x + 2.4, 23.3, 0.6, 2), '#d6d0bc', ao=0)
    age(p, 0.25, 0.7)


@pic('breakers', bg='#4d5753')
def _(p):
    p.put(p.box(2, 2, 24, 32, 0.4), '#3a4340', -3, 0.4)
    for r in range(4):
        for c in range(4):
            x, y = 4 + c * 5.4, 4.6 + r * 7
            p.put(p.box(x, y, 3.8, 5, 0.2), '#17191a', 3, 0.3)
            p.put(p.box(x + 1.1, y + (0.8 if (r * 4 + c) % 5 else 2.6), 1.6, 1.6, 0.2), '#c9c2ac' if (r * 4 + c) % 5 else '#a3281c', 6, 0.4)
    age(p, 0.35, 0.8)


@pic('gauge', bg='#4c5651')
def _(p):
    p.c[:] = 0
    dial(p, 6, 6, 5.9, 0.52)


@pic('timeclock', bg='#3d2a1a')
def _(p):
    n = gaussian_filter(p.r.standard_normal((p.h, p.w)), (24, 0.9)).astype(np.float32)
    p.c *= (1 + n / n.std() * 0.07)[..., None]
    p.put(p.disc(10, 9.5, 7.4), '#97813f', 5, 0.6)
    p.put(p.disc(10, 9.5, 6.5), '#d8d2bd', ao=0)
    for i in range(12):
        t = i * np.pi / 6
        seg(p, 10 + np.cos(t) * 5.1, 9.5 + np.sin(t) * 5.1, 10 + np.cos(t) * 5.9, 9.5 + np.sin(t) * 5.9, 0.16, '#1b1a19')
    seg(p, 10, 9.5, 10 - 2.7, 9.5 - 2.1, 0.32, '#1b1a19')
    seg(p, 10, 9.5, 10 + 1.4, 9.5 + 4.5, 0.22, '#1b1a19')
    p.put(p.box(5, 19, 10, 2, 0.3), '#0f0e0d', -5, 0.4)
    p.put(p.box(4, 22, 12, 4, 0.3), '#97813f', 1, 0.3)
    p.text(10, 24, 'IN   OUT', 1.7, '#22201c')
    p.grit(0.02, 0.06)


@pic('cards', bg='#4a3521')
def _(p):
    for r in range(8):
        for c in range(4):
            x, y = 1.4 + c * 5.7, 1.2 + r * 4.8
            p.put(p.box(x, y, 5.0, 4.0, 0.1), '#20160d', -4, 0.3)
            if p.r.random() > 0.2:
                p.put(p.box(x + 0.4, y + 0.3 + p.r.uniform(0, 0.8), 4.2, 3.4, 0.1), ('#c8bf9f', '#c9b48f', '#b9bfae')[int(p.r.integers(3))], 1, 0.2)
                p.put(p.box(x + 0.9, y + 1.6, 2.6, 0.3), '#4a4640', ao=0, a=0.7)
    p.grit(0.02, 0.05)


@pic('locker', bg='#4d5f63')
def _(p):
    W_, H_ = p.w / K, p.h / K
    p.put(0.3 - np.abs(p.box(0.3, 0.3, W_ - 0.6, H_ - 0.6, 0.2) - 0.1), '#1c2224', ao=0)
    for y in (4, 5.6, 7.2, H_ - 9.2, H_ - 7.6, H_ - 6):
        d = p.box(3.5, y, W_ - 7, 0.7, 0.3)
        p.put(d, '#151a1b', -3, 0.3, ao=0.2)
        p.shade(np.exp(-((p.y - y - 1.0) ** 2) / 0.05) * (np.abs(p.x - W_ / 2) < W_ / 2 - 3.5), 0.3)
    p.put(p.box(W_ / 2 - 2.4, 11.5, 4.8, 2.6, 0.2), '#c9c2ac', 0.6, 0.2)
    p.text(W_ / 2, 12.9, str(int(p.r.integers(10, 99))), 2.0, '#26221f')
    p.put(p.box(W_ - 3.6, H_ * 0.47, 1.6, 5, 0.3), '#8f9393', 4, 0.4)
    dent = gaussian_filter(p.r.standard_normal((p.h, p.w)), 26).astype(np.float32)
    p.z += dent / dent.std() * 0.0009
    age(p, 0.75, 0.9)


@pic('firebox', bg='#2b2a29')
def _(p):
    """iron furnace door with a peep-hole, glowing round the rim"""
    g = np.exp(-(((p.box(4, 4, 24, 24, 3)) / 0.55) ** 2))
    p.put(p.box(0, 0, 32, 32, 1), '#302e2c')
    d = p.box(4, 4, 24, 24, 3)
    p.put(d, '#35322f', 14, 1.0)
    p.c = mixc(p.c, np.broadcast_to(hexc('#ff8a2a'), p.c.shape), np.clip(g * 1.2, 0, 1))
    for y in (8.5, 21):
        p.put(p.box(1, y, 27, 2.4, 0.4), '#232120', 12, 0.5)
    p.put(p.disc(16, 15.6, 3.4), '#232120', 10, 0.6)
    p.put(p.disc(16, 15.6, 2.0), '#ffd27a', ao=0)
    p.put(p.box(26, 14, 4, 4, 0.6), '#4a4642', 12, 0.6)
    n = gaussian_filter(p.r.standard_normal((p.h, p.w)), 5).astype(np.float32)
    p.c = mixc(p.c, p.c * hexc('#a5623c') * 1.4, np.clip(n / n.std() - 0.3, 0, 1) * 0.5 * (1 - np.clip(g, 0, 1)))
    p.grit(0.03, 0.08)


@pic('drumlabel', bg='#b99a34')
def _(p):
    p.put(-p.box(0.6, 0.6, 22.8, 14.8, 0.3), '#1b1a19', ao=0)
    p.text(12, 4.4, 'QUENCH OIL', 3.0, '#1b1a19')
    p.put(p.box(2, 7, 20, 0.35), '#1b1a19', ao=0)
    tri(p, 5.2, 11.6, 5.2, '#c99a1c', '!')
    for k in range(4):
        p.put(p.box(9, 8.6 + k * 1.5, 12 * (0.95 - 0.13 * k), 0.5), '#3a3833', ao=0, a=0.8)
    age(p, 0.7, 0.8)


@pic('stencil', bg='#8a6a42')
def _(p):
    from surfaces import wood

    q, h = wood(p.r, 8, 0.006, '#8e6d45', '#6a4c2c', joints=False, rings=9, vary=0.10, knots=4, groove=0.15)
    p.c, p.z = q[: p.h, : p.w].copy(), h[: p.h, : p.w].copy()
    n = gaussian_filter(p.r.standard_normal((p.h, p.w)), 1.6).astype(np.float32)
    a = np.clip(0.75 - np.clip(n / n.std() - 0.8, 0, 1), 0, 1)
    p.text(14, 6.5, 'CALLOWAY', 4.0, '#1f1b17', a=a)
    p.text(14, 11.6, 'VALVES  Nº 7', 2.7, '#1f1b17', a=a)
    p.text(14, 16.2, 'THIS SIDE UP', 2.4, '#7c2a1e', a=a)


@pic('blueprint', bg='#20405f')
def _(p):
    W_, H_ = p.w / K, p.h / K
    w = '#a9bccb'
    n = gaussian_filter(p.r.standard_normal((p.h, p.w)), 20).astype(np.float32)
    p.c *= (1 + n / n.std() * 0.06)[..., None]
    p.put(0.10 - np.abs(p.box(1.2, 1.2, W_ - 2.4, H_ - 2.4)), w, ao=0, a=0.8)
    for cx, cy, r in ((11, 12, 6.5), (11, 12, 4.4), (11, 12, 1.6)):
        p.put(0.12 - np.abs(np.hypot(p.x - cx, p.y - cy) - r), w, ao=0, a=0.9)
    for i in range(6):
        t = i * np.pi / 3
        p.put(0.10 - np.abs(np.hypot(p.x - 11 - np.cos(t) * 5.4, p.y - 12 - np.sin(t) * 5.4) - 0.5), w, ao=0, a=0.9)
    seg(p, 2.6, 12, 19.4, 12, 0.05, w)
    seg(p, 11, 3.6, 11, 20.4, 0.05, w)
    for x0, y0, x1, y1 in ((23, 6, 37, 6), (23, 18, 37, 18), (23, 6, 23, 18), (37, 6, 37, 18), (26, 6, 26, 18), (34, 6, 34, 18), (23, 9, 26, 9), (23, 15, 26, 15), (34, 9, 37, 9), (34, 15, 37, 15), (22, 12, 38, 12)):
        seg(p, x0, y0, x1, y1, 0.10, w)
    for k in range(5):
        p.put(p.box(28.4, 21.4 + k * 1.0, 8 * (0.95 - 0.1 * (k % 3)), 0.25), w, ao=0, a=0.7)
    p.put(0.08 - np.abs(p.box(27.6, 20.6, 10.4, 5.8)), w, ao=0, a=0.8)


@pic('town_lit', bg='#141210')
def _(p):
    """a window of the town behind, seen from a hundred metres"""
    d = p.box(1, 1, 16, 28)
    p.put(d, p.vgrad('#ffcf86', '#c97c36'), ao=0)
    c = np.sin(p.x * 1.9 + np.sin(p.y * 0.3)) * 0.5 + 0.5
    p.c = mixc(p.c, p.c * hexc('#8a5a34'), np.clip(d / 0.3, 0, 1) * (np.abs(p.x - 9) > 4.5) * (0.4 + 0.5 * c))
    for x, y, w, h in ((8.5, 1, 1, 28), (1, 14, 16, 1)):
        p.put(p.box(x, y, w, h), '#141210', ao=0)


@pic('town_blue', bg='#101214')
def _(p):
    d = p.box(1, 1, 16, 28)
    p.put(d, p.vgrad('#5d7f9d', '#324a63'), ao=0)
    p.put(p.box(8.5, 1, 1, 28), '#101214', ao=0)
    p.put(p.box(1, 10, 16, 1), '#101214', ao=0)


def sheet(name):
    q, h = np.zeros((S, S, 3), np.float32) + 0.12, np.zeros((S, S), np.float32)
    for k, (sh, x, y, w, hh) in table().items():
        if sh != name:
            continue
        f, bg = ((lambda t: lambda p: plate(p, t))(k[6:]), '#222') if k.startswith('plate_') else P[k]
        p = Pic(w, hh, bg)
        p.r = rng(sum(ord(c) * (i + 3) for i, c in enumerate(k)))
        f(p)
        s = np.s_[y * K : (y + hh) * K, x * K : (x + w) * K]
        q[s] = np.clip(p.c, 0, 1)
        h[s] = p.z
    return q, h
