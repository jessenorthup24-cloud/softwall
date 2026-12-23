"""Gunshots without a room. The room is added in the game by impulse responses (place.py).
A shot is: the blast at the muzzle, a second push of burning powder, torn gas, the body of it, and the action working."""
import numpy as np
from kit import *

OS = 4  # the blast is made at 192 kHz: its edge is faster than one 48 kHz sample
HSR = SR * OS

# T    length of the pressure phase in ms (calibre and charge)      b  how fast it falls inside that
# gas  rms of the torn gas at the start, blast = 1                  pk its loudest octave, Hz (small bore, high pressure: higher)
# k    how long it lasts (1 = 5.56)     tilt dB per octave above pk  fl second flash: [level, ms later]
# rip  crackle: small shocks per ms in the first ms (short barrels) body [level, Hz start, Hz end, s]
# drive how far the microphone is pushed                            sup suppressed
GUNS = {
    'c556': dict(T=0.42, b=1.5, gas=0.62, pk=1500, k=1.0, tilt=-2.2, fl=[0.50, 0.9], rip=3.2, body=[0.34, 230, 92, 0.026], drive=1.9, len=0.40),
    'bull': dict(T=0.44, b=1.6, gas=0.56, pk=1100, k=0.94, tilt=-2.6, fl=[0.34, 1.2], rip=2.0, body=[0.40, 210, 88, 0.028], drive=1.8, len=0.40),
    'c762': dict(T=0.56, b=1.5, gas=0.66, pk=950, k=1.22, tilt=-2.9, fl=[0.55, 1.1], rip=2.4, body=[0.46, 190, 78, 0.034], drive=2.1, len=0.46),
    'c308': dict(T=0.66, b=1.5, gas=0.66, pk=1050, k=1.42, tilt=-2.5, fl=[0.46, 1.3], rip=2.6, body=[0.52, 175, 70, 0.040], drive=2.2, len=0.52),
    'p9': dict(T=0.34, b=1.7, gas=0.50, pk=1250, k=0.66, tilt=-2.8, fl=[0.36, 0.6], rip=1.6, body=[0.30, 280, 128, 0.018], drive=1.6, len=0.30),
    'smg9': dict(T=0.36, b=1.8, gas=0.46, pk=900, k=0.62, tilt=-3.2, fl=[0.20, 0.9], rip=0.8, body=[0.32, 255, 118, 0.019], drive=1.5, len=0.30),
    'p45': dict(T=0.44, b=1.7, gas=0.46, pk=720, k=0.74, tilt=-3.5, fl=[0.24, 0.8], rip=0.7, body=[0.40, 225, 100, 0.023], drive=1.6, len=0.32),
    'mag': dict(T=0.50, b=1.4, gas=0.70, pk=1350, k=1.05, tilt=-2.2, fl=[0.70, 0.8], rip=4.0, body=[0.42, 215, 86, 0.029], drive=2.2, len=0.44),
    'g12': dict(T=0.86, b=1.5, gas=0.66, pk=560, k=1.55, tilt=-3.0, fl=[0.40, 1.6], rip=1.5, body=[0.68, 160, 60, 0.048], drive=2.3, len=0.56),
    'g12s': dict(T=0.84, b=1.4, gas=0.74, pk=700, k=1.62, tilt=-2.9, fl=[0.66, 1.2], rip=2.6, body=[0.68, 166, 62, 0.048], drive=2.4, len=0.56),
    'c4570': dict(T=0.80, b=1.6, gas=0.56, pk=520, k=1.38, tilt=-3.2, fl=[0.26, 1.8], rip=0.8, body=[0.64, 158, 62, 0.046], drive=2.0, len=0.52),
    'c300': dict(T=0.78, b=1.4, gas=0.70, pk=1100, k=1.66, tilt=-2.3, fl=[0.50, 1.5], rip=3.4, body=[0.60, 160, 60, 0.050], drive=2.3, len=0.60),
    'c50': dict(T=1.25, b=1.4, gas=0.80, pk=620, k=2.35, tilt=-2.5, fl=[0.70, 2.1], rip=4.2, body=[0.86, 128, 44, 0.078], drive=2.7, len=0.85),
    'lmg': dict(T=0.45, b=1.5, gas=0.62, pk=1050, k=1.08, tilt=-2.5, fl=[0.48, 1.0], rip=2.8, body=[0.44, 205, 82, 0.031], drive=2.0, len=0.42),
    's9': dict(sup=1, T=0.9, b=2.4, gas=0.80, pk=620, k=0.60, tilt=-3.4, fl=[0, 1], rip=0, body=[0.36, 240, 112, 0.016], drive=1.1, len=0.24),
    's556': dict(sup=1, T=1.1, b=2.3, gas=0.90, pk=900, k=0.80, tilt=-3.0, fl=[0.1, 1.5], rip=0, body=[0.40, 215, 96, 0.021], drive=1.2, len=0.30),
    's308': dict(sup=1, T=1.4, b=2.2, gas=0.90, pk=700, k=1.10, tilt=-3.2, fl=[0.14, 1.8], rip=0, body=[0.50, 180, 76, 0.030], drive=1.3, len=0.36),
}
# the action: (s after the shot, what it is, level, pitch, contact s). A real cycle at the gun's own rate
MECH = {
    'c556': [(0.004, 'small', 0.10, 1.0, 0.0001), (0.021, 'receiver', 0.17, 0.95, 0.0003), (0.056, 'bolt', 0.26, 1.0, 0.0002)],
    'bull': [(0.004, 'small', 0.12, 1.1, 0.0001), (0.020, 'receiver', 0.24, 0.85, 0.0003), (0.052, 'bolt', 0.34, 0.9, 0.0002)],
    'c762': [(0.005, 'receiver', 0.16, 0.9, 0.0002), (0.027, 'receiver', 0.26, 0.8, 0.0003), (0.071, 'bolt', 0.36, 0.78, 0.0002)],
    'c308': [(0.006, 'receiver', 0.14, 0.85, 0.0002), (0.032, 'receiver', 0.24, 0.75, 0.0003), (0.083, 'bolt', 0.32, 0.72, 0.0002)],
    'p9': [(0.011, 'bolt', 0.20, 1.35, 0.0002), (0.043, 'bolt', 0.26, 1.5, 0.0001)],
    'smg9': [(0.013, 'receiver', 0.24, 1.15, 0.0002), (0.046, 'bolt', 0.32, 1.15, 0.0002)],
    'p45': [(0.010, 'receiver', 0.24, 1.1, 0.0002), (0.038, 'bolt', 0.32, 1.05, 0.0002)],
    'mag': [(0.002, 'small', 0.08, 0.9, 0.0001)],
    'g12': [(0.003, 'receiver', 0.08, 0.7, 0.0003)],
    'g12s': [(0.003, 'small', 0.06, 0.8, 0.0002)],
    'c4570': [(0.003, 'small', 0.06, 0.8, 0.0002)],
    'c300': [(0.003, 'small', 0.06, 0.8, 0.0002)],
    'c50': [(0.008, 'heavy', 0.14, 0.9, 0.0004), (0.055, 'heavy', 0.26, 0.8, 0.0004), (0.140, 'heavy', 0.34, 0.95, 0.0003)],
    'lmg': [(0.005, 'receiver', 0.18, 0.85, 0.0002), (0.024, 'heavy', 0.24, 1.3, 0.0003), (0.062, 'bolt', 0.40, 0.75, 0.0002), (0.034, 'brass', 0.06, 0.8, 0.0001)],
    's9': [(0.012, 'receiver', 0.40, 1.15, 0.0002), (0.045, 'bolt', 0.52, 1.2, 0.0002)],
    's556': [(0.004, 'small', 0.12, 1.0, 0.0001), (0.021, 'receiver', 0.38, 0.95, 0.0003), (0.056, 'bolt', 0.50, 1.0, 0.0002)],
    's308': [(0.006, 'receiver', 0.20, 0.85, 0.0002), (0.032, 'receiver', 0.36, 0.75, 0.0003), (0.083, 'bolt', 0.46, 0.72, 0.0002)],
}
# fade of the gas per octave in s, for k = 1: the top is gone first
TAU = np.array([0.022, 0.022, 0.020, 0.0165, 0.0125, 0.0088, 0.0062, 0.0044, 0.0034])


def shot(kind, v):
    G = GUNS[kind]
    r = Rng(sum(map(ord, kind)) * 131 + v * 7717)
    n = int(G['len'] * HSR)
    k = G['k'] * r.j(0.05)
    T0 = G['T'] * 1e-3 * r.j(0.05)
    o = friedlander(n, T0, G['b'], 6e-6 if not G.get('sup') else 1.8e-4, HSR) * 1.5
    lv, at = G['fl']
    if lv:  # unburnt powder goes off in front of the muzzle
        x = friedlander(n, T0 * 1.7, 1.3, 1.2e-4, HSR)
        add(o, x, at * 1e-3 * r.j(0.12), lv * r.j(0.15), HSR)
    if G['rip']:  # shocks inside the jet
        c = int(G['rip'] * 5 * k)
        for _ in range(c):
            t = r.g.exponential(0.0016 * k) + 0.0002
            add(o, nwave(int(0.0006 * HSR), r.u(0.00005, 0.00022), HSR), t, r.u(-0.5, 0.75) * np.exp(-t / (0.0022 * k)), HSR)
    if G.get('sup'):
        o = lp(o, 2600, 2, HSR)
    up = np.log2(BANDS / G['pk'])
    lvl = np.where(up > 0, G['tilt'] * up, 5.5 * up) + np.array([r.g.normal(0, 0.8) for _ in BANDS])
    gas = bandnoise(n, r, lvl, TAU * k * np.array([r.j(0.07) for _ in BANDS]), HSR, 0.0003, [0.10, 3.4])
    m = int(0.003 * HSR)
    o += gas * G['gas'] / np.sqrt(np.mean(gas[m // 6 : m] ** 2)) * (0.62 if not G.get('sup') else 0.42)
    x = saturate(o, G['drive'])
    # the body: chest, ground and microphone answer the push
    g, f0, f1, d = G['body']
    j = r.j(0.04)
    b = sweep(n, f0 * j * 1.5, f1 * j, d * 0.33, d, 0.0012, HSR) + 0.45 * sweep(n, f0 * j * 2.7, f1 * j * 2.02, d * 0.3, d * 0.6, 0.001, HSR, 0.6)
    b *= flutter(n, r, 60, 0.18, HSR)
    x += saturate(b, 1.9, 0.15) * g * 0.8
    y = down(x, OS)
    y = squash(y / np.max(np.abs(y)), 0.30, 1.9, 0.0015, 0.030)
    y = saturate(y / np.max(np.abs(y)), 1.15, 0.03)
    y /= np.max(np.abs(y))
    for t, body, g, p, c in MECH[kind]:
        t *= r.j(0.04)
        add(y, strike(body, r, c * r.j(0.2), pitch=p * r.j(0.03)), t, g * r.j(0.12) * 0.62)
        if t > 0.015:
            add(y, scrape(min(0.03, t), r, 1800, 3600, 0.6), t - min(0.026, t * 0.8), g * 0.10)
    return finish(y, 0.97, 0.05, 32)


VARIANTS = {k: (3 if GUNS[k].get('sup') or k in ('c50', 'c300', 'c4570', 'g12s') else 4) for k in GUNS}
