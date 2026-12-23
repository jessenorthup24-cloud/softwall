"""What the house does with a sound: impulse responses, made with mirror images of the source in box-shaped rooms
(every octave has its own wall losses) and a scattered tail behind them. Two channels = two ears 17 cm apart.
The direct sound is NOT in here, the game plays that dry."""
import numpy as np
from kit import *

B = np.array([125, 250, 500, 1000, 2000, 4000, 8000.0])
C = 343.0
# size m, share of energy lost per bounce for floor, ceiling, walls (octaves 125..8k), decay time s (same octaves), length s, how loud the scattered tail is
R_ = lambda *a: np.array(a, float)
ROOMS = {
    # carpet or boards, sofa, curtains, plasterboard: short, dull, boxy
    'room': dict(size=(5.6, 6.3, 2.75), f=R_(0.15, 0.2, 0.3, 0.4, 0.45, 0.5, 0.55), c=R_(0.25, 0.15, 0.1, 0.1, 0.1, 0.12, 0.15), w=R_(0.28, 0.2, 0.16, 0.16, 0.2, 0.25, 0.3), rt=R_(0.46, 0.42, 0.36, 0.32, 0.29, 0.25, 0.18), len=0.55, tail=0.9),
    # kitchen, bath, laundry: hard and bright
    'tile': dict(size=(4.2, 4.9, 2.75), f=R_(0.02, 0.02, 0.03, 0.03, 0.04, 0.05, 0.08), c=R_(0.2, 0.12, 0.08, 0.06, 0.06, 0.08, 0.1), w=R_(0.12, 0.08, 0.06, 0.06, 0.07, 0.08, 0.1), rt=R_(0.62, 0.70, 0.78, 0.80, 0.72, 0.56, 0.36), len=0.95, tail=1.0),
    # hall and landing with the open stairwell: tall, bare plaster and wood, a flutter between the walls
    'hall': dict(size=(5.4, 7.8, 5.75), f=R_(0.14, 0.1, 0.08, 0.08, 0.08, 0.1, 0.12), c=R_(0.25, 0.15, 0.08, 0.06, 0.06, 0.08, 0.1), w=R_(0.22, 0.14, 0.08, 0.07, 0.07, 0.09, 0.12), rt=R_(0.80, 0.86, 0.88, 0.84, 0.74, 0.58, 0.38), len=1.1, tail=0.9),
    # concrete box under the ground
    'cellar': dict(size=(6.4, 6.3, 2.75), f=R_(0.01, 0.01, 0.02, 0.02, 0.02, 0.03, 0.05), c=R_(0.25, 0.2, 0.15, 0.12, 0.12, 0.12, 0.15), w=R_(0.02, 0.02, 0.03, 0.04, 0.05, 0.06, 0.08), rt=R_(1.25, 1.15, 1.02, 0.92, 0.80, 0.60, 0.36), len=1.35, tail=1.15),
    # concrete floor, block walls and a sheet door
    'garage': dict(size=(5.8, 6.3, 2.75), f=R_(0.01, 0.01, 0.02, 0.02, 0.02, 0.03, 0.05), c=R_(0.25, 0.18, 0.12, 0.1, 0.1, 0.1, 0.12), w=R_(0.1, 0.07, 0.06, 0.06, 0.06, 0.08, 0.1), rt=R_(0.95, 0.98, 1.02, 0.98, 0.86, 0.66, 0.42), len=1.2, tail=1.0),
}


def octave(x, f):
    lo, hi = f / 1.414, min(f * 1.414, SR * 0.46)
    if f <= 125:
        return lp(x, hi, 2)
    if f >= 8000:
        return hp(x, lo, 2)
    return bp(x, lo, hi, 2)


def ears(az, el, t, g):
    """arrival time and strength at each ear for a wave from azimuth az (0 = ahead, + = right)"""
    s = np.sin(az) * np.cos(el)
    return [(t - e * 0.00026 * s, g * (1 + e * 0.32 * s)) for e in (-1, 1)]


def room(name):
    G = ROOMS[name]
    r = Rng(40 + len(name) * 7 + ord(name[0]))
    n = int(G['len'] * SR)
    Lx, Ly, Lz = G['size']
    src, ear = np.array([Lx * 0.44, Ly * 0.56, 1.45]), np.array([Lx * 0.55, Ly * 0.43, 1.6])
    tr = np.zeros((2, len(B), n))
    N = 9
    tmax = 0.075
    al = {k: np.sqrt(1 - G[k]) for k in 'fcw'}
    for ix in range(-N, N + 1):
        x = 2 * Lx * ((ix + 1) // 2) + (1 if ix % 2 == 0 else -1) * src[0]
        for iy in range(-N, N + 1):
            y = 2 * Ly * ((iy + 1) // 2) + (1 if iy % 2 == 0 else -1) * src[1]
            for iz in range(-N, N + 1):
                if ix == iy == iz == 0:
                    continue
                z = 2 * Lz * ((iz + 1) // 2) + (1 if iz % 2 == 0 else -1) * src[2]
                d = np.array([x, y, z]) - ear
                D = np.linalg.norm(d)
                t = D / C
                if t > tmax * 1.4:
                    continue
                nf = abs(iz) // 2 + (1 if iz < 0 and iz % 2 else 0)
                g = al['w'] ** (abs(ix) + abs(iy)) * al['f'] ** nf * al['c'] ** (abs(iz) - nf) / D
                g = g * (-1 if r.u() < 0.12 else 1) * np.exp(-max(0, t - tmax * 0.6) / 0.012)
                order = abs(ix) + abs(iy) + abs(iz)
                t += r.g.normal(0, 0.00012 * order)  # walls are not mirrors: shelves, frames, furniture
                for e, (te, ge) in enumerate(ears(np.arctan2(d[0], d[1]), np.arcsin(d[2] / D), t, g)):
                    p = te * SR
                    i = int(p)
                    if 0 <= i < n - 1:
                        tr[e, :, i] += ge * (1 - (p - i))
                        tr[e, :, i + 1] += ge * (p - i)
    out = []
    tt = T(n)
    for e in (0, 1):
        o = np.zeros(n)
        common = Rng(9).n(n)
        w = r.n(n) * 0.85 + common * 0.35
        for k, f in enumerate(B):
            o += octave(tr[e, k], f)
            q = octave(w, f)
            q /= np.sqrt(np.mean(q * q))
            i0, i1 = int(0.02 * SR), int(0.05 * SR)
            ref = np.sqrt(np.mean(octave(tr[e, k], f)[i0:i1] ** 2))
            env = np.exp(-6.91 * (tt - 0.035) / G['rt'][k]) * np.clip((tt - 0.006) / 0.045, 0, 1) ** 1.3
            o += q * env * ref * 0.8 * G['tail']
        out.append(o)
    x = np.array(out)
    if name == 'garage':  # the big door shakes
        for e in (0, 1):
            q = strike('sheet', Rng(5 + e), 0.0012, 1.0, 0.9, 0.8)
            add(x[e], q * np.linspace(1, 0, len(q)), 0.013, 0.035 * np.max(np.abs(x[e])))
    return tailoff(x)


def tailoff(x):
    n = x.shape[1]
    k = n // 5
    x[:, -k:] *= np.cos(np.linspace(0, np.pi / 2, k)) ** 2
    return np.array([hp(q, 45) for q in x])


def yard():
    """Lawn between houses: the ground at once, the house front, fences and sheds, trees all around, houses over the road, then the open."""
    r = Rng(77)
    n = int(2.1 * SR)
    t = T(n)
    walls = [  # metres to the source and back, strength, spread s, brightness Hz, direction
        (3.1, 0.62, 0.0002, 6000, 0.0), (15, 0.60, 0.0022, 5200, 0.5), (21, 0.34, 0.0032, 4300, -1.2), (31, 0.36, 0.0040, 3900, 2.3), (43, 0.30, 0.0055, 3400, -2.2),
        (58, 0.34, 0.0070, 3000, 1.3), (76, 0.32, 0.0090, 2600, -0.7), (104, 0.30, 0.0130, 2200, 1.9), (141, 0.25, 0.0180, 1800, -1.7), (190, 0.22, 0.0260, 1450, 0.3), (262, 0.17, 0.0400, 1150, -2.7), (365, 0.11, 0.0600, 900, 2.6),
    ]
    out = np.zeros((2, n))
    for m, g, sp, br, az in walls:
        k = int(sp * 14 * SR) + 64
        base = r.n(k)
        for e, (te, ge) in enumerate(ears(az, 0, m / C, g / (m / 6 + 1) ** 0.62)):
            w = (base * 0.75 + r.n(k) * 0.65) * (T(k) / sp) * np.exp(1 - T(k) / sp)
            w /= np.sqrt(np.sum(w * w)) + 1e-9
            if m < 5:
                w = np.zeros(k)
                w[0] = 1
            add(out[e], lp(w, br, 1), te, ge)
    for e in (0, 1):  # leaves and hedges: a fine wash, bright at first; far away only the low part comes back
        a = bp(r.n(n), 700, 6500, 1) * np.exp(-t / 0.13) * np.clip(t / 0.02, 0, 1)
        b = bp(r.n(n), 90, 900, 1) * np.exp(-t / 0.34) * np.clip(t / 0.09, 0, 1)
        c = bp(r.n(n), 60, 320, 1) * np.exp(-t / 0.5) * np.clip(t / 0.25, 0, 1)
        out[e] += a * 0.0060 + b * flutter(n, r, 9, 0.35) * 0.0050 + c * 0.0032
    return tailoff(out)


def muffle():
    """Heard through boards and plaster: the wall itself sings low and long."""
    r = Rng(12)
    n = int(0.32 * SR)
    o = np.zeros((2, n))
    for e in (0, 1):
        for f in (74, 96, 131, 168, 215, 262, 330, 410):
            o[e] += sweep(n, f * r.j(0.03), f, 1, 0.05 * (110 / f) ** 0.5, 0.003, ph=r.u(0, 6)) * (100 / f) ** 0.5
        o[e] += lp(r.n(n), 380, 2) * exp_env(n, 0.04, 0.002) * 3
    return tailoff(o)


# how loud the place answers a 5.56 shot, dB against the dry shot. By energy a bare cellar would be far louder; a microphone, and
# an ear, close up after the first blow, so the spread is kept but made smaller
WET = {'room': -4.5, 'tile': -1.5, 'hall': -3.0, 'cellar': 0.0, 'garage': -0.5, 'yard': -6.0, 'wall': -5.0}


def all_places(ref):
    P = {k: room(k) for k in ROOMS}
    P['yard'] = yard()
    P['wall'] = muffle()
    dry = np.sqrt(np.sum(ref * ref))
    for k, x in P.items():
        wet = np.sqrt(np.mean([np.sum(fftconvolve(ref, q) ** 2) for q in x]))
        P[k] = x * dry / wet * 10 ** (WET[k] / 20)
    return P
