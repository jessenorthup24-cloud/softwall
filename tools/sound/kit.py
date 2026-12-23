"""Building blocks for the game's recorded-style sounds: blasts, struck bodies, friction, breakage. numpy/scipy only.
Everything here is computed; no recording of anybody is used, so the results can go anywhere the game goes."""
import numpy as np
from scipy.signal import butter, sosfilt, resample_poly, fftconvolve

SR = 48000
BANDS = np.array([63, 125, 250, 500, 1000, 2000, 4000, 8000, 14000.0])


class Rng:
    def __init__(self, seed):
        self.g = np.random.default_rng(seed)

    def u(self, a=0.0, b=1.0):
        return float(self.g.uniform(a, b))

    def n(self, k):
        return self.g.standard_normal(k)

    def j(self, d=0.08):  # a factor close to 1
        return float(np.exp(self.g.normal(0, d)))

    def pick(self, L):
        return L[int(self.g.integers(len(L)))]


def silence(sec, sr=SR):
    return np.zeros(int(round(sec * sr)))


def add(o, x, t=0.0, g=1.0, sr=SR):
    i = int(round(t * sr))
    if i < 0:
        x, i = x[-i:], 0
    n = min(len(x), len(o) - i)
    if n > 0:
        o[i : i + n] += x[:n] * g
    return o


def filt(x, kind, f, order=2, sr=SR):
    f = np.minimum(np.asarray(f, float), sr * 0.47)
    return sosfilt(butter(order, f, {'lp': 'low', 'hp': 'high', 'bp': 'band'}[kind], fs=sr, output='sos'), x)


def lp(x, f, o=2, sr=SR):
    return filt(x, 'lp', f, o, sr)


def hp(x, f, o=2, sr=SR):
    return filt(x, 'hp', f, o, sr)


def bp(x, a, b, o=2, sr=SR):
    return filt(x, 'bp', [a, b], o, sr)


def T(n, sr=SR):
    return np.arange(n) / sr


def exp_env(n, tau, rise=0.0002, sr=SR):
    t = T(n, sr)
    return np.minimum(1, t / max(rise, 1 / sr)) * np.exp(-t / tau)


def friedlander(n, dur, b=1.6, rise=2e-5, sr=SR):
    """Blast wave: jump, fall through zero after `dur` s, long shallow suction behind it."""
    t = T(n, sr)
    return np.minimum(1, t / rise) * (1 - t / dur) * np.exp(-b * t / dur)


def nwave(n, dur, sr=SR):
    """What a supersonic bullet drags past: up, straight down, up again."""
    t = T(n, sr)
    return np.where(t < dur, 1 - 2 * t / dur, 0.0)


def flutter(n, r, f, depth, sr=SR):
    """Uneven strength of turbulent gas; never a smooth hiss."""
    m = lp(r.n(n + 2000), f, 1, sr)[2000:]
    return np.exp(depth * m / (np.std(m) + 1e-9) - depth * depth / 2)


def bandnoise(n, r, level_db, tau, sr=SR, rise=0.0002, slow=None, flut=0.45):
    """Noise built from octaves; every octave has its own level, fade and (optionally) a slower second fade [share, factor]."""
    o = np.zeros(n)
    t = T(n, sr)
    w = r.n(n)
    for k, f in enumerate(BANDS):
        a, b = f / 1.41, min(f * 1.41, sr * 0.46)
        x = bp(w if k % 2 else r.n(n), a, b, 2, sr)
        x /= np.sqrt(np.mean(x * x)) + 1e-12
        e = np.exp(-t / tau[k])
        if slow:
            e = (1 - slow[0]) * e + slow[0] * np.exp(-t / (tau[k] * slow[1]))
        e *= np.minimum(1, t / max(rise, 0.18 / f))
        o += x * e * 10 ** (level_db[k] / 20)
    return o * flutter(n, r, 380, flut, sr) if flut else o


def sweep(n, f0, f1, k, tau, rise=0.0008, sr=SR, ph=0.0):
    t = T(n, sr)
    f = f1 + (f0 - f1) * np.exp(-t / k)
    return np.sin(2 * np.pi * np.cumsum(f) / sr + ph) * np.minimum(1, t / rise) * np.exp(-t / tau)


# ---------------------------------------------------------------- struck things
# (lowest mode, highest, how many, ring time at 1 kHz, how much shorter high ones ring, tilt in dB per octave, share of dead thump)
BODY = {
    'small': (1700, 13500, 34, 0.0085, 0.55, -1.5, 0.12),  # catches, sears, hammers
    'bolt': (850, 11000, 40, 0.014, 0.6, -2.5, 0.3),  # bolt or slide running home in a receiver
    'receiver': (420, 9000, 42, 0.012, 0.7, -3.0, 0.5),
    'polymer': (240, 5200, 26, 0.0055, 0.6, -4.0, 0.7),  # magazines, stocks
    'heavy': (190, 6500, 44, 0.026, 0.75, -3.0, 0.7),  # .50 bolt, steel plates
    'sheet': (150, 9500, 60, 0.085, 0.8, -1.6, 0.35),  # sheet steel, fridge, car
    'steel': (520, 12500, 40, 0.13, 0.75, -1.0, 0.15),  # pipe, plate, tools
    'brass': (3300, 15500, 14, 0.034, 0.35, -0.6, 0.0),  # rifle case
    'brassbig': (1700, 13000, 16, 0.05, 0.4, -0.8, 0.0),
    'hull': (620, 5200, 14, 0.0065, 0.5, -3.0, 0.4),  # plastic shot shell with a brass foot
    'wood': (150, 3600, 26, 0.014, 0.85, -4.0, 0.7),
    'plank': (85, 2800, 34, 0.03, 0.9, -4.0, 0.8),  # floorboards on joists
    'board': (110, 2600, 20, 0.0085, 0.8, -4.0, 0.9),  # plasterboard
    'stone': (900, 9000, 22, 0.0045, 0.4, -2.0, 0.6),
    'glass': (1500, 16000, 26, 0.045, 0.5, 0.4, 0.1),
    'plastic': (420, 6000, 18, 0.006, 0.6, -3.0, 0.4),
}


# floors, walls and guns are held and loaded: nothing below a few hundred Hz rings on for long
LONGEST = {'plank': 0.032, 'board': 0.026, 'wood': 0.028, 'heavy': 0.10, 'sheet': 0.17, 'steel': 0.22, 'receiver': 0.02, 'bolt': 0.018, 'polymer': 0.014}


def strike(kind, r, contact=0.00018, sec=None, pitch=1.0, ring=1.0):
    """One knock: a short push (length = how hard the surfaces are) into a set of ringing modes. Peak about 1."""
    lo, hi, k, d1, dp, tilt, dead = BODY[kind]
    lo, hi = lo * pitch, min(hi * pitch, 21000)
    longest = min(d1 * ring * (1000 / lo) ** dp, LONGEST.get(kind, 0.05))
    n = int((sec or min(1.6, longest * 7 + 0.02)) * SR)
    t = T(n)
    o = np.zeros(n)
    f = np.sort(lo * (hi / lo) ** (r.g.uniform(0, 1, k) ** 0.8))
    f[0] = lo * r.j(0.03)
    for q in f:
        tau = min(d1 * ring * (1000 / q) ** dp, LONGEST.get(kind, 0.05) * min(1, ring)) * r.j(0.25)
        push = 1 / (1 + (q * contact * 2.2) ** 2)
        o += 10 ** (tilt * np.log2(q / lo) / 20) * push * r.u(0.35, 1) * np.sin(2 * np.pi * q * t + r.u(0, 6.28)) * np.exp(-t / tau)
    o *= np.minimum(1, t / max(contact * 0.6, 2 / SR))
    o /= np.max(np.abs(o)) + 1e-9
    c = lp(r.n(n), min(18000, 0.55 / contact), 1) * exp_env(n, contact * 5 + 0.0006, contact * 0.4)
    o += c / (np.max(np.abs(c)) + 1e-9) * 0.5
    k = min(n // 3, int(0.03 * SR))
    o[-k:] *= np.linspace(1, 0, k)
    if dead:
        th = sweep(n, lo * 1.1, lo * 0.55, 0.012, 0.011 + 0.9 / lo, contact)
        o += th * dead
    return o / (np.max(np.abs(o)) + 1e-9)


def scrape(sec, r, f0, f1, grain=0.5, rate=420, width=1.1, shape=1.0):
    """Two parts sliding on each other: band noise that moves in pitch, broken up by stick and slip."""
    n = int(sec * SR)
    u = np.arange(n) / n
    x = r.n(n)
    k = 6
    o = np.zeros(n)
    for i in range(k):  # moving band = crossfaded fixed bands
        c = f0 * (f1 / f0) ** (i / (k - 1))
        w = np.clip(1 - np.abs(u * (k - 1) - i), 0, 1)
        o += bp(x, c / (1 + width * 0.45), min(20000, c * (1 + width * 0.55)), 1) * w
    g = np.abs(lp(r.n(n), rate, 1))
    g /= np.mean(g) + 1e-9
    o *= (1 - grain) + grain * g
    o *= np.sin(np.pi * u) ** (0.6 * shape)
    return o / (np.max(np.abs(o)) + 1e-9)


def grains(sec, r, count, make, spread=1.6, fall=1.4, t0=0.0):
    """Many small events, dense first and thinner later: crumbs, shards, splinters."""
    o = silence(sec)
    for _ in range(count):
        t = t0 + (sec - t0) * r.u() ** spread * 0.96
        add(o, make(r), t, r.u(0.15, 1) ** 1.5 * (1 - 0.85 * (t / sec)) ** fall)
    return o


# ---------------------------------------------------------------- what a microphone and its preamp do
def saturate(x, k, bias=0.06):
    y = np.tanh(k * x + bias) - np.tanh(bias)
    return y / np.tanh(k)


def squash(x, thr, ratio, att=0.0004, rel=0.06, sr=SR):
    """Peak compressor; what makes the gas and the room behind a shot audible at all."""
    step = 8
    n = len(x) // step * step
    e = np.abs(x[:n]).reshape(-1, step).max(1)
    a, b = np.exp(-step / (att * sr)), np.exp(-step / (rel * sr))
    y, out = 0.0, np.empty(len(e))
    for i, v in enumerate(e):
        y = a * y + (1 - a) * v if v > y else b * y + (1 - b) * v
        out[i] = y
    g = np.where(out > thr, (np.maximum(out, 1e-9) / thr) ** (1 / ratio - 1), 1.0)
    g = np.interp(np.arange(len(x)), np.arange(len(g)) * step, g)
    return x * g


def finish(x, peak=0.97, fade=0.02, low=28):
    x = hp(x, low)
    a = np.abs(x)
    x = x[: min(len(x), int(np.where(a > a.max() * 0.0022)[0][-1]) + int(0.012 * SR))].copy()  # nothing to hear after that
    n = min(len(x), int(fade * SR))
    x[-n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2
    return x / (np.max(np.abs(x)) + 1e-9) * peak


def down(x, k):
    return resample_poly(x, 1, k)
