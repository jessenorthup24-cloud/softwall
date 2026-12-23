"""Everything that is not a gunshot: hands on guns, brass, boots, bodies, bullets passing and landing, things breaking, explosions."""
import numpy as np
from kit import *

F = {}  # name -> (number of variants, maker)


def snd(name, k=1):
    def w(fn):
        F[name] = (k, fn)
        return fn

    return w


def seq(sec, *ev):
    """(time, sound, level) put on one line"""
    o = silence(sec)
    for t, x, g in ev:
        add(o, x, t, g)
    return o


def cloth_(r, sec, f0=500, f1=1500, g=1.0):
    n = int(sec * SR)
    x = bp(r.n(n), f0 * 0.5, f1 * 2.2, 1) + 0.5 * bp(r.n(n), 120, 420, 1)
    m = np.abs(lp(r.n(n), 55, 2))
    m = (m / np.max(m)) ** 1.3
    return x / np.max(np.abs(x)) * m * np.sin(np.pi * np.arange(n) / n) ** 0.7 * g


def thump(r, f=95, d=0.045, soft=0.004, dull=420):
    n = int((d * 7 + 0.02) * SR)
    x = sweep(n, f * 2.1, f, d * 0.25, d, soft)
    y = lp(r.n(n), dull, 2) * exp_env(n, d * 0.55, soft)
    return x * 0.8 + y / np.max(np.abs(y)) * 0.6


def click(r, p=1.0, g=1.0):
    return strike('small', r, 0.00009, pitch=p) * g


# ================================================================ hands on guns
@snd('dry', 2)
def _(r):
    return seq(0.09, (0, click(r, 1.0), 0.9), (0.0011, strike('receiver', r, 0.0002, pitch=1.4), 0.45), (0.012, click(r, 1.4), 0.15))


@snd('select', 2)
def _(r):  # safety, selector
    return seq(0.07, (0, click(r, 1.25), 0.5), (0.009 * r.j(), strike('small', r, 0.00008, pitch=0.95), 1.0))


@snd('magOut', 2)
def _(r):  # catch pressed, steel or polymer sliding down the well, free
    return seq(0.34, (0, click(r, 0.9), 0.55), (0.012, scrape(0.10, r, 900, 2300, 0.7, 260), 0.30), (0.018, strike('polymer', r, 0.0004), 0.45), (0.115, strike('polymer', r, 0.0006, pitch=0.8), 0.55), (0.13, cloth_(r, 0.16), 0.12))


@snd('magIn', 2)
def _(r):  # finds the well, slides, seats against the stop, the catch snaps over
    return seq(0.32, (0, strike('polymer', r, 0.0005, pitch=1.1), 0.42), (0.012, scrape(0.075, r, 1100, 2600, 0.65, 300), 0.28), (0.094, strike('polymer', r, 0.0004, pitch=0.7), 0.9), (0.0945, strike('receiver', r, 0.0003, pitch=0.8), 0.6), (0.101, click(r, 0.85), 0.75), (0.096, thump(r, 150, 0.02), 0.45))


@snd('pmagOut', 2)
def _(r):
    return seq(0.26, (0, click(r, 1.3), 0.7), (0.008, scrape(0.07, r, 1500, 3300, 0.6, 340), 0.34), (0.078, strike('polymer', r, 0.0004, pitch=1.5), 0.4))


@snd('pmagIn', 2)
def _(r):
    return seq(0.25, (0, scrape(0.055, r, 1700, 3600, 0.6, 360), 0.3), (0.056, strike('polymer', r, 0.0003, pitch=1.25), 0.85), (0.057, strike('receiver', r, 0.0002, pitch=1.5), 0.55), (0.062, click(r, 1.2), 0.7))


@snd('slap', 2)
def _(r):  # heel of the hand on the magazine
    return seq(0.2, (0, thump(r, 130, 0.02, 0.0015, 900), 0.7), (0.001, strike('polymer', r, 0.0009, pitch=0.75), 0.8), (0.005, strike('small', r, 0.0002, pitch=0.8), 0.22))


@snd('rack', 2)
def _(r):  # handle or slide pulled back, spring working
    return seq(0.24, (0, click(r, 1.0), 0.35), (0.004, scrape(0.10, r, 1300, 3000, 0.6, 420), 0.45), (0.104, strike('receiver', r, 0.0003, pitch=0.9), 0.95), (0.108, strike('small', r, 0.0001, pitch=0.8), 0.3))


@snd('rackfwd', 2)
def _(r):  # let go: it runs home on the round
    return seq(0.26, (0, scrape(0.034, r, 1900, 4200, 0.5, 500), 0.40), (0.034, strike('bolt', r, 0.00016), 1.0), (0.0345, strike('receiver', r, 0.0003, pitch=0.75), 0.6), (0.035, thump(r, 170, 0.014), 0.35), (0.047, strike('small', r, 0.0001, pitch=1.1), 0.22))


@snd('slideBack', 2)
def _(r):
    return seq(0.2, (0, scrape(0.07, r, 2000, 4400, 0.55, 480), 0.45), (0.072, strike('bolt', r, 0.0002, pitch=1.5), 0.9))


@snd('slideFwd', 2)
def _(r):
    return seq(0.2, (0, scrape(0.022, r, 2600, 5200, 0.5, 600), 0.35), (0.022, strike('bolt', r, 0.00013, pitch=1.6), 1.0), (0.023, strike('receiver', r, 0.0002, pitch=1.5), 0.4))


@snd('bolt', 2)
def _(r):  # whole action once, for the old events
    a, b = F['rack'][1](r), F['rackfwd'][1](r)
    return seq(0.42, (0, a, 0.85), (0.15 * r.j(0.05), b, 1))


@snd('pumpBack', 2)
def _(r):  # fore-end, twin bars, the shell thrown out
    return seq(0.27, (0, strike('polymer', r, 0.0006, pitch=0.9), 0.3), (0.003, scrape(0.10, r, 800, 2000, 0.6, 240), 0.5), (0.098, strike('receiver', r, 0.0004, pitch=0.62), 1.0), (0.0985, thump(r, 135, 0.022), 0.5), (0.103, strike('bolt', r, 0.0002, pitch=0.8), 0.4), (0.118, strike('hull', r, 0.0003), 0.2))


@snd('pumpFwd', 2)
def _(r):
    return seq(0.28, (0, scrape(0.082, r, 1000, 2500, 0.6, 260), 0.45), (0.05, strike('hull', r, 0.0004, pitch=0.8), 0.22), (0.082, strike('receiver', r, 0.0003, pitch=0.7), 1.0), (0.0825, strike('bolt', r, 0.0002, pitch=0.7), 0.7), (0.083, thump(r, 145, 0.022), 0.6), (0.094, click(r, 0.8), 0.25))


@snd('pump', 2)
def _(r):
    return seq(0.5, (0, F['pumpBack'][1](r), 0.9), (0.155 * r.j(0.05), F['pumpFwd'][1](r), 1))


@snd('leverDown', 2)
def _(r):
    return seq(0.24, (0, click(r, 0.8), 0.5), (0.004, scrape(0.10, r, 1000, 2700, 0.65, 300), 0.42), (0.10, strike('receiver', r, 0.0003, pitch=0.85), 0.9), (0.112, strike('brass', r, 0.0002, pitch=0.7), 0.12))


@snd('leverUp', 2)
def _(r):
    return seq(0.24, (0, scrape(0.085, r, 1200, 3000, 0.6, 320), 0.4), (0.086, strike('receiver', r, 0.00025, pitch=0.8), 0.9), (0.087, strike('steel', r, 0.0003, pitch=1.3, ring=0.12), 0.45), (0.093, click(r, 0.9), 0.5))


@snd('boltup', 2)
def _(r):  # handle up, bolt drawn
    return seq(0.36, (0, click(r, 0.75), 0.75), (0.002, strike('steel', r, 0.0002, pitch=1.5, ring=0.08), 0.35), (0.055, scrape(0.14, r, 1500, 3400, 0.45, 520), 0.42), (0.195, strike('receiver', r, 0.0003, pitch=0.75), 0.85))


@snd('boltdown', 2)
def _(r):
    return seq(0.36, (0, scrape(0.13, r, 1700, 3600, 0.45, 520), 0.40), (0.13, strike('bolt', r, 0.0002, pitch=0.8), 0.85), (0.185, strike('steel', r, 0.0002, pitch=1.4, ring=0.08), 0.5), (0.187, click(r, 0.8), 0.7))


@snd('shellIn', 3)
def _(r):  # pushed past the gate into the tube
    return seq(0.22, (0, strike('hull', r, 0.0004), 0.5), (0.006, scrape(0.05, r, 900, 2300, 0.6, 330), 0.35), (0.057, click(r, 0.95), 0.9), (0.058, strike('receiver', r, 0.0004, pitch=0.95), 0.6))


@snd('cylOpen', 2)
def _(r):
    return seq(0.22, (0, click(r, 0.9), 0.8), (0.03, strike('receiver', r, 0.0004, pitch=1.0), 0.7), (0.031, strike('steel', r, 0.0003, pitch=1.6, ring=0.12), 0.25))


@snd('cylClose', 2)
def _(r):
    o = seq(0.26, (0.0, strike('receiver', r, 0.0003, pitch=1.05), 0.95), (0.001, strike('steel', r, 0.0002, pitch=1.4, ring=0.14), 0.4), (0.004, click(r, 0.95), 0.6))
    for i in range(3):
        add(o, click(r, 1.5), 0.045 + i * 0.026, 0.12)
    return o


@snd('eject', 2)
def _(r):  # rod struck, brass falls out in a bunch
    o = seq(0.55, (0, strike('receiver', r, 0.0004, pitch=1.2), 0.7), (0.004, scrape(0.04, r, 1800, 3600, 0.5), 0.3))
    for i in range(6):
        add(o, strike('brass', r, 0.00012, pitch=0.9), 0.05 + 0.32 * r.u() ** 1.5, r.u(0.12, 0.4))
    return o


@snd('open', 2)
def _(r):  # break action: lever, barrels drop on the hinge
    return seq(0.36, (0, click(r, 0.75), 0.7), (0.02, scrape(0.07, r, 700, 1500, 0.7, 180), 0.25), (0.10, strike('heavy', r, 0.0005, pitch=1.9, ring=0.5), 0.9), (0.101, thump(r, 140, 0.02), 0.4))


@snd('closeup', 2)
def _(r):  # and shut
    return seq(0.36, (0, strike('heavy', r, 0.0003, pitch=1.7, ring=0.5), 1.0), (0.0008, strike('receiver', r, 0.0002, pitch=0.7), 0.7), (0.001, thump(r, 130, 0.025), 0.6), (0.006, click(r, 0.8), 0.5))


@snd('cover', 2)
def _(r):  # LMG top cover up
    return seq(0.36, (0, click(r, 0.7), 0.8), (0.012, strike('sheet', r, 0.0005, 0.25, 2.0, 0.25), 0.4), (0.05, scrape(0.10, r, 700, 1700, 0.75, 150), 0.25), (0.17, strike('receiver', r, 0.0005, pitch=0.7), 0.5))


@snd('coverclose', 2)
def _(r):
    return seq(0.4, (0, strike('heavy', r, 0.0004, pitch=1.3, ring=0.6), 1.0), (0.0006, strike('sheet', r, 0.0004, 0.3, 1.8, 0.25), 0.45), (0.001, thump(r, 115, 0.03), 0.6), (0.008, click(r, 0.7), 0.5))


@snd('belt', 2)
def _(r):  # linked rounds dragged over the tray
    o = silence(0.6)
    t = 0.0
    while t < 0.52:
        add(o, strike(r.pick(['brass', 'brass', 'small']), r, 0.00016, pitch=r.u(0.6, 1.0)), t, r.u(0.2, 0.8))
        t += r.u(0.012, 0.034)
    return add(o, scrape(0.4, r, 1500, 2600, 0.8, 120), 0.05, 0.2)


@snd('draw', 2)
def _(r):
    return seq(0.42, (0, cloth_(r, 0.20, 500, 1700), 0.55), (0.10, strike('polymer', r, 0.0006, pitch=1.1), 0.5), (0.16, strike('small', r, 0.0002, pitch=0.8), 0.25), (0.17, cloth_(r, 0.2, 400, 1100), 0.35))


@snd('ads', 2)
def _(r):  # stock into the shoulder
    return seq(0.24, (0, cloth_(r, 0.17, 380, 1000), 0.8), (0.07, thump(r, 170, 0.012, 0.003), 0.35), (0.075, strike('small', r, 0.0003, pitch=0.9), 0.10))


@snd('magdrop', 2)
def _(r):  # empty magazine on the floor
    o = silence(0.5)
    t, g = 0.0, 1.0
    for i in range(5):
        add(o, strike('polymer', r, 0.0004, pitch=r.u(0.75, 1.15)), t, g)
        add(o, strike('sheet', r, 0.0003, 0.12, 3.2, 0.12), t, g * 0.35)
        t += 0.15 * 0.6**i * r.j(0.1)
        g *= 0.52
    return o


@snd('gunDrop', 2)
def _(r):
    o = silence(0.75)
    t, g = 0.0, 1.0
    for i in range(5):
        add(o, strike(r.pick(['receiver', 'polymer', 'heavy']), r, 0.0005, pitch=r.u(0.7, 1.1), ring=0.7), t, g)
        add(o, thump(r, 110, 0.02), t, g * 0.5)
        add(o, strike('small', r, 0.0002, pitch=0.8), t + r.u(0.004, 0.012), g * 0.35)
        t += r.u(0.07, 0.17) * 0.75**i
        g *= 0.6
    return o


# ================================================================ brass on the floor
def bounce_(r, kind, sec, first, hop, keep, contact, pitch=1.0, floor=None, fg=0.0, n=7):
    o = silence(sec)
    t, g = 0.0, 1.0
    for i in range(n):
        add(o, strike(kind, r, contact * r.j(0.2), pitch=pitch * r.j(0.05)), t, g * r.u(0.7, 1))
        if floor:
            add(o, strike(floor, r, contact * 2.5), t, g * fg)
        t += first * hop**i * r.j(0.12)
        g *= keep
    u = r.u(0.05, 0.16)  # rolls out
    for i in range(int(u * 260)):
        add(o, strike(kind, r, contact, 0.02, pitch * r.j(0.06)), t + i / 260 * r.j(0.05), g * 0.35 * (1 - i / (u * 260)))
    return o


@snd('casing_wood', 3)
def _(r):
    return bounce_(r, 'brass', 0.5, 0.12, 0.60, 0.52, 0.00022, 0.95, 'wood', 0.22, 5)


@snd('casing_hard', 4)
def _(r):  # tile, concrete
    return bounce_(r, 'brass', 0.62, 0.14, 0.66, 0.60, 0.00009, 1.0, None, 0, 7)


@snd('casing_soft', 2)
def _(r):  # carpet, grass: hardly there
    return seq(0.09, (0, lp(strike('brass', r, 0.0008, 0.05), 5200), 0.5), (0, thump(r, 260, 0.006, 0.002), 0.5))


@snd('shell_hard', 3)
def _(r):
    return bounce_(r, 'hull', 0.5, 0.12, 0.62, 0.55, 0.0003, 1.0, 'brass', 0.10, 5)


@snd('shell_soft', 2)
def _(r):
    return seq(0.1, (0, lp(strike('hull', r, 0.0012), 1800), 0.8), (0, thump(r, 190, 0.01, 0.003), 0.4))


# one touch each, for cases and magazines that really fall and bounce in the game
@snd('tink_hard', 5)
def _(r):
    return strike('brass', r, 0.00009, pitch=r.j(0.06))


@snd('tink_wood', 4)
def _(r):
    return seq(0.16, (0, strike('brass', r, 0.00022, pitch=r.j(0.06)), 1.0), (0, strike('wood', r, 0.0005), 0.25))


@snd('tink_soft', 2)
def _(r):
    return lp(strike('brass', r, 0.0008, 0.05), 4200)


@snd('tink_hull', 3)
def _(r):
    return seq(0.12, (0, strike('hull', r, 0.0003), 1.0), (0, strike('brass', r, 0.0002), 0.10))


@snd('magtap', 3)
def _(r):
    return seq(0.16, (0, strike('polymer', r, 0.0004, pitch=r.u(0.75, 1.15)), 1.0), (0, strike('sheet', r, 0.0003, 0.12, 3.2, 0.12), 0.35), (0, thump(r, 150, 0.012), 0.3))


# ================================================================ boots, cloth, bodies
def boot(r, kind, heel, grit, dull, roll=0.055):
    """heel, then the ball of the foot; under both the give of the floor and whatever lies on it"""
    o = silence(0.32)
    d = roll * r.j(0.15)
    add(o, thump(r, 92 * r.j(0.06), 0.022, 0.0025, dull), 0, 0.55 * heel)
    if kind:
        add(o, lp(strike(kind, r, 0.0011 * r.j(0.2)), dull * 5), 0.001, 0.8 * heel)
        add(o, lp(strike(kind, r, 0.0015 * r.j(0.2), pitch=1.12), dull * 4), d, 0.34)
    add(o, thump(r, 120, 0.014, 0.004, dull), d, 0.25)
    if grit:
        n = int(0.10 * SR)
        x = bp(r.n(n), grit[0], grit[1], 1) * np.sin(np.pi * np.arange(n) / n) ** 0.8
        g = np.abs(lp(r.n(n), grit[2], 1))
        x *= (g / np.mean(g)) ** 1.4
        add(o, x / np.max(np.abs(x)), 0.012, grit[3])
    return o


@snd('step_wood', 6)
def _(r):
    o = boot(r, 'plank', 1, [1200, 4200, 90, 0.10], 1100)
    if r.u() < 0.35:
        n = int(0.09 * SR)  # one board gives
        f = r.u(240, 420)
        p = np.cumsum(f * (1 + 0.12 * np.sin(np.arange(n) / n * 5))) / SR
        add(o, bp(np.sign(np.sin(2 * np.pi * p)) * r.u(0.4, 1), 500, 1900, 1) * np.sin(np.pi * np.arange(n) / n), 0.03, 0.035)
    return o


@snd('step_hard', 5)
def _(r):
    return boot(r, 'stone', 1, [2200, 7800, 210, 0.16], 1300, 0.05)


@snd('step_soft', 4)
def _(r):
    return lp(boot(r, None, 1, [500, 2600, 60, 0.34], 620), 3200, 1)


@snd('step_grass', 5)
def _(r):
    o = boot(r, None, 0.75, [1500, 7000, 45, 0.42], 380, 0.07)
    return add(o, grains(0.16, r, 14, lambda q: hp(q.n(220), 2400) * exp_env(220, 0.001), 1.2), 0.01, 0.10)


@snd('step_metal', 3)
def _(r):
    return seq(0.42, (0, boot(r, None, 1, [2500, 8000, 200, 0.1], 900), 0.8), (0.001, strike('sheet', r, 0.0013, 0.35, 1.3, 0.55), 0.55), (0.055, strike('sheet', r, 0.0016, 0.25, 1.5, 0.5), 0.2))


@snd('step_above', 4)
def _(r):  # through joists and a plasterboard ceiling
    n = int(0.42 * SR)
    o = seq(0.42, (0, thump(r, 82 * r.j(0.05), 0.045, 0.004, 300), 1.0), (0.002, lp(strike('plank', r, 0.002, pitch=0.8, ring=1.6), 1100), 0.6), (0.062 * r.j(0.1), thump(r, 98, 0.03, 0.005, 260), 0.4))
    return o + grains(0.42, r, 5, lambda q: strike('board', q, 0.0004, 0.05), 1.4, 1.5, 0.03)[:n] * 0.05


@snd('creak', 3)
def _(r):  # stick-slip of a nail in dry timber
    n = int(r.u(0.35, 0.6) * SR)
    o = np.zeros(n)
    t = 0.01
    rate = r.u(70, 120)
    while t < n / SR - 0.03:
        u = t * SR / n
        add(o, strike('wood', r, 0.0003, 0.025, 1.9 * r.j(0.03), 1.2), t, np.sin(np.pi * u) * r.u(0.5, 1))
        t += 1 / (rate * (0.6 + 0.9 * np.sin(np.pi * u))) * r.j(0.10)
    return o


@snd('land', 2)
def _(r):
    return seq(0.5, (0, thump(r, 72, 0.055, 0.003, 420), 1.0), (0.001, lp(strike('plank', r, 0.0015, ring=1.3), 2200), 0.6), (0.028, boot(r, 'plank', 0.8, None, 600), 0.6), (0.01, cloth_(r, 0.28, 400, 1500), 0.22), (0.03, gear_(r), 0.35))


def gear_(r):  # slings, pouches, a buckle
    o = silence(0.3)
    add(o, cloth_(r, 0.24, 500, 1800), 0, 0.6)
    for _i in range(3):
        add(o, strike(r.pick(['small', 'polymer', 'polymer']), r, 0.0004, pitch=r.u(0.7, 1.2)), r.u(0.01, 0.17), r.u(0.12, 0.4))
    return o


@snd('gear', 4)
def _(r):
    return gear_(r)


@snd('cloth', 4)
def _(r):
    return cloth_(r, r.u(0.18, 0.30), 450, 1500)


@snd('bodyfall', 3)
def _(r):  # knees, hip and shoulder, kit, a hand
    o = silence(0.9)
    add(o, thump(r, 88, 0.035, 0.005, 420), 0, 0.6)
    t = r.u(0.10, 0.18)
    add(o, thump(r, 62, 0.075, 0.005, 360), t, 1.0)
    add(o, lp(strike('plank', r, 0.003, ring=1.4), 900), t, 0.4)
    add(o, gear_(r), t, 0.45)
    add(o, thump(r, 110, 0.03, 0.004, 500), t + r.u(0.08, 0.16), 0.45)
    add(o, cloth_(r, 0.45, 350, 1100), t, 0.25)
    return o


@snd('thud', 4)
def _(r):  # one limb or the trunk on the floor (dw:thud)
    return seq(0.36, (0, thump(r, r.u(70, 105), 0.045, 0.004, 420), 1.0), (0.002, lp(strike('plank', r, 0.0025), 900), 0.3), (0, cloth_(r, 0.16, 350, 1100), 0.18))


# ================================================================ bullets in the air
@snd('crack', 5)
def _(r):  # supersonic, close: a whip, then the air closing behind it, and its bounce off the ground
    n = int(0.14 * SR * 4)
    hs = SR * 4
    d = r.u(0.00016, 0.0003)
    o = nwave(n, d, hs)
    add(o, nwave(2000, d * 1.1, hs), r.u(0.0016, 0.005), -0.42, hs)
    x = down(o, 4)
    k = len(x)
    x += bandnoise(k, r, np.array([-40, -34, -28, -20, -14, -11, -10, -12, -16.0]), np.array([0.01, 0.01, 0.01, 0.010, 0.008, 0.006, 0.004, 0.003, 0.002])) * 0.55
    x += sweep(k, 3400, 900, 0.01, 0.012, 0.0004) * 0.05
    return saturate(x, 2.2)


@snd('whizz', 5)
def _(r):  # slower or tumbling: a torn hiss that drops as it passes
    n = int(0.30 * SR)
    t = T(n)
    c = 0.095
    e = 1 / (1 + ((t - c) / 0.020) ** 2)
    f = 1550 * r.j(0.15) * (1 - 0.32 * np.tanh((t - c) / 0.018))
    p = 2 * np.pi * np.cumsum(f) / SR
    m = lp(r.n(n), 260, 1)
    tone = np.sin(p + 1.2 * m / np.std(m)) * 0.5
    x = bp(r.n(n), 1300, 5200, 1)
    return (tone + x / np.std(x) * 0.42) * e * np.clip(t / 0.01, 0, 1)


@snd('ricochet', 5)
def _(r):  # knocked out of shape and spinning away
    n = int(r.u(0.5, 0.8) * SR)
    t = T(n)
    f0, f1 = r.u(2600, 4600), r.u(700, 1500)
    f = f1 + (f0 - f1) * np.exp(-t * r.u(3, 6))
    spin = r.u(38, 85) * np.exp(-t * 1.1)
    p = 2 * np.pi * np.cumsum(f) / SR
    q = 2 * np.pi * np.cumsum(spin) / SR
    jit = lp(r.n(n), 500, 1)
    x = np.sin(p + 0.8 * jit / np.std(jit) + 0.9 * np.sin(q)) * (0.55 + 0.45 * np.sin(q))
    h = bp(r.n(n), 1800, 6500, 1)
    o = (x * 0.7 + h / np.std(h) * 0.25) * np.exp(-t / 0.13) * np.clip(t / 0.003, 0, 1)
    return add(o, strike('stone', r, 0.00008), 0, 0.8)


# ================================================================ where they land
def hit(r, body, g_body, crack, low, dust, sec=0.4, contact=0.00012):
    """entry: a crack at the surface, the thing itself ringing, a low knock, then what falls down"""
    o = silence(sec)
    n = int(0.05 * SR)
    c = hp(r.n(n), crack[0], 1) * exp_env(n, crack[1], 0.00005)
    add(o, c / np.max(np.abs(c)), 0, crack[2])
    add(o, strike(body, r, contact), 0.0002, g_body)
    add(o, thump(r, low[0], low[1], 0.0006, low[0] * 5), 0, low[2])
    if dust:
        add(o, grains(sec - 0.02, r, dust[0], dust[1], 1.7, 1.5), 0.015, dust[2])
    return saturate(o, 1.7)


def bit(body, c=0.0002, sec=0.03, lo=0.7, hi=1.6):
    return lambda r: strike(body, r, c, sec, r.u(lo, hi))


def crumb(lo, hi, d):
    def f(r):
        n = int(d * 6 * SR) + 32
        return bp(r.n(n), lo, hi, 1) * exp_env(n, d * r.u(0.6, 1.5), 0.0001)

    return f


@snd('drywall', 4)
def _(r):
    return hit(r, 'board', 0.8, [1500, 0.0045, 0.8], [165, 0.016, 0.5], [30, crumb(1500, 7000, 0.0012), 0.30], 0.45, 0.0002)


@snd('wood', 4)
def _(r):
    return hit(r, 'wood', 0.9, [1800, 0.0028, 0.9], [190, 0.014, 0.45], [14, bit('wood', 0.0002, 0.03, 2, 5), 0.30], 0.36)


@snd('brick', 4)
def _(r):  # brick, concrete, plaster over brick
    return hit(r, 'stone', 0.7, [1300, 0.0065, 1.0], [150, 0.012, 0.35], [44, crumb(2200, 11000, 0.0008), 0.34], 0.5, 0.00008)


@snd('tile', 3)
def _(r):
    return hit(r, 'glass', 0.45, [2200, 0.004, 1.0], [180, 0.010, 0.3], [30, bit('glass', 0.00008, 0.05, 0.9, 1.8), 0.30], 0.55, 0.00006)


@snd('metal', 4)
def _(r):
    return seq(0.6, (0, hit(r, 'sheet', 0.9, [2600, 0.0018, 0.7], [210, 0.014, 0.35], None, 0.55, 0.00008), 1.0), (0.0003, strike('steel', r, 0.00006, 0.5, r.u(0.8, 1.6), 0.5), 0.45))


@snd('glassTick', 3)
def _(r):  # a hole through a pane that holds
    return hit(r, 'glass', 0.9, [3200, 0.0022, 0.8], [260, 0.008, 0.2], [12, bit('glass', 0.00006, 0.04, 1, 2.2), 0.35], 0.4, 0.00005)


@snd('glass', 3)
def _(r):  # the pane goes, and lands
    o = silence(1.5)
    add(o, hit(r, 'glass', 0.8, [2400, 0.012, 1.0], [170, 0.02, 0.4], None, 0.3, 0.00005), 0, 1)
    add(o, grains(0.35, r, 60, bit('glass', 0.00005, 0.09, 0.8, 2.6), 1.4, 1.0), 0.004, 0.55)
    add(o, grains(1.05, r, 80, bit('glass', 0.00006, 0.12, 0.7, 2.4), 1.0, 1.6), 0.36, 0.65)
    return saturate(o, 1.3)


@snd('fabric', 3)
def _(r):
    return lp(hit(r, 'polymer', 0.2, [700, 0.004, 0.5], [130, 0.02, 0.9], None, 0.2, 0.0008), 3200, 1)


@snd('dirt', 3)
def _(r):
    return hit(r, 'polymer', 0.1, [500, 0.010, 0.8], [105, 0.024, 0.9], [26, crumb(900, 5200, 0.0016), 0.35], 0.42, 0.0012)


@snd('plastic', 3)
def _(r):
    return hit(r, 'plastic', 0.9, [2000, 0.002, 0.7], [220, 0.010, 0.3], [8, bit('plastic', 0.0002, 0.03, 1.2, 2.5), 0.3], 0.3)


@snd('electronics', 2)
def _(r):
    o = hit(r, 'plastic', 0.8, [2200, 0.004, 0.8], [180, 0.012, 0.35], [26, bit('glass', 0.00008, 0.05, 0.9, 2.0), 0.4], 0.8)
    for _i in range(9):  # sparks
        add(o, hp(r.n(260), 3500) * exp_env(260, 0.0008), r.u(0.02, 0.5) ** 1.3, r.u(0.05, 0.2))
    return o


@snd('flesh', 5)
def _(r):  # a wet slap on a full sack: no ring at all
    o = silence(0.26)
    n = int(0.06 * SR)
    a = bp(r.n(n), 700, 3000, 1) * exp_env(n, 0.0045, 0.0004)
    add(o, a / np.max(np.abs(a)), 0, 0.75)
    add(o, thump(r, 128 * r.j(0.08), 0.024, 0.0012, 640), 0.0005, 1.0)
    k = int(0.09 * SR)
    m = np.abs(lp(r.n(k), 130, 1))
    w = bp(r.n(k), 380, 1700, 1) * (m / np.max(m)) ** 2 * exp_env(k, 0.03, 0.004)
    add(o, w / np.max(np.abs(w)), 0.009, 0.38)
    return saturate(o, 1.6)


@snd('plateHit', 3)
def _(r):  # ceramic or steel under cloth
    return seq(0.4, (0, F['flesh'][1](r), 0.5), (0, strike('heavy', r, 0.0002, pitch=1.7, ring=0.7), 0.9), (0.0005, strike('stone', r, 0.0001), 0.5), (0, thump(r, 105, 0.03, 0.001), 0.6))


@snd('helmet', 2)
def _(r):
    return seq(0.3, (0, strike('polymer', r, 0.00015, pitch=1.6, ring=1.6), 1.0), (0.0004, strike('sheet', r, 0.0001, 0.2, 3.0, 0.3), 0.4), (0, thump(r, 160, 0.018, 0.0008), 0.6))


@snd('meleeHit', 2)
def _(r):
    return seq(0.4, (0, F['flesh'][1](r), 1.0), (0.001, strike('wood', r, 0.0009, pitch=0.9), 0.5), (0.01, gear_(r), 0.25))


# ================================================================ explosions
def boom(r, sec, T0, gas, pk, k, low, debris, drive):
    hs = SR * 2
    n = int(sec * hs)
    o = friedlander(n, T0 * 1e-3, 1.4, 1e-5, hs) * 1.5
    add(o, friedlander(n, T0 * 2.6e-3, 1.2, 4e-4, hs), T0 * 1.6e-3, 0.8, hs)
    up = np.log2(BANDS / pk)
    g = bandnoise(n, r, np.where(up > 0, -3.0 * up, 4 * up), TAU_B * k, hs, 0.0008, [0.12, 3.6])
    m = int(0.006 * hs)
    o += g * gas / np.sqrt(np.mean(g[m // 6 : m] ** 2))
    f0, f1, d, a = low
    b = sweep(n, f0, f1, d * 0.3, d, 0.002, hs) + 0.5 * sweep(n, f0 * 2.1, f1 * 2.02, d * 0.25, d * 0.6, 0.002, hs, 0.8)
    x = saturate(o, drive) + saturate(b * flutter(n, r, 24, 0.25, hs), 2.0, 0.2) * a
    x = down(x, 2)
    x = squash(x / np.max(np.abs(x)), 0.34, 1.7, 0.004, 0.07)
    if debris is not None:
        add(x, debris, 0.12, 0.24)
    return saturate(x / np.max(np.abs(x)), 1.3, 0.03)


TAU_B = np.array([0.075, 0.075, 0.066, 0.052, 0.038, 0.026, 0.017, 0.011, 0.008])


def rubble(r, sec, k=1.0):
    o = grains(sec, r, int(70 * k), bit('stone', 0.0002, 0.03, 0.5, 1.5), 1.0, 1.4) * 0.5
    o += grains(sec, r, int(26 * k), bit('board', 0.0009, 0.10, 0.7, 1.4), 1.0, 1.2) * 0.8
    o += grains(sec, r, int(14 * k), bit('wood', 0.0007, 0.10, 0.6, 1.4), 1.0, 1.2) * 0.8
    n = len(o)
    d = bp(r.n(n), 700, 5200, 1) * np.sin(np.pi * np.clip(T(n) / sec, 0, 1)) ** 0.7 * np.exp(-T(n) / (sec * 0.4))
    return o + d / np.max(np.abs(d)) * 0.10


@snd('explosion', 2)
def _(r):  # hand grenade
    return boom(r, 1.7, 1.5, 0.75, 520, 0.95, (112, 38, 0.105, 0.95), rubble(r, 1.4, 1), 2.7)


@snd('bigExplosion', 1)
def _(r):
    return boom(r, 2.6, 3.0, 0.85, 300, 1.8, (86, 28, 0.21, 1.1), rubble(r, 2.2, 2), 3.2)


@snd('breach', 2)
def _(r):  # sheet charge: harder and shorter, then the wall comes down
    return boom(r, 1.7, 1.0, 0.75, 900, 0.72, (132, 48, 0.075, 0.85), rubble(r, 1.45, 1.8), 2.8)


@snd('flashbang', 1)
def _(r):  # a thin hard bang, all edge
    return boom(r, 0.8, 0.7, 0.8, 1700, 0.62, (150, 62, 0.045, 0.5), None, 3.0)


@snd('launch', 1)
def _(r):  # 40 mm: a hollow thump
    n = int(0.45 * SR)
    x = bandnoise(n, r, np.array([-10, -3, 0, -3, -9, -15, -22, -30, -36.0]), np.array([0.03, 0.035, 0.03, 0.022, 0.014, 0.01, 0.007, 0.005, 0.004]), SR, 0.0006)
    x = x / np.max(np.abs(x)) + sweep(n, 260, 88, 0.018, 0.045, 0.001) * 0.9
    return add(saturate(x, 1.8), strike('receiver', r, 0.0004, pitch=0.8), 0.06, 0.16)


@snd('ring', 1)
def _(r):  # what is left in the ears
    n = int(3.6 * SR)
    t = T(n)
    o = np.zeros(n)
    for f, a in ((3950, 1), (4025, 0.6), (6120, 0.35), (7900, 0.16)):
        o += np.sin(2 * np.pi * f * t + r.u(0, 6)) * a * (1 + 0.12 * np.sin(2 * np.pi * r.u(3, 6) * t))
    return o * np.clip(t / 0.05, 0, 1) * np.exp(-t / 1.15) * np.clip((3.6 - t) / 0.8, 0, 1)


# ================================================================ breaking the house
@snd('debris', 3)
def _(r):
    return rubble(r, 1.2, 1.0)


def splinter(r, sec, k):
    o = grains(sec, r, k, bit('wood', 0.00012, 0.05, 0.8, 3.2), 1.3, 0.8)
    n = int(sec * SR)
    c = np.abs(lp(r.n(n), 160, 1)) ** 2
    x = hp(r.n(n), 1100, 1) * c / np.max(c) * np.exp(-T(n) / (sec * 0.4))
    return o + x / np.max(np.abs(x)) * 0.5


@snd('sledge', 3)
def _(r):  # hammer through plasterboard and stud
    return saturate(seq(0.75, (0, thump(r, 78, 0.06, 0.002, 500), 1.0), (0.0005, strike('board', r, 0.0008, pitch=0.8, ring=1.8), 0.8), (0.002, splinter(r, 0.22, 22), 0.6), (0.03, rubble(r, 0.65, 0.5), 0.6)), 1.6)


@snd('meleeWall', 2)
def _(r):
    return seq(0.4, (0, thump(r, 105, 0.035, 0.002, 520), 0.9), (0.0005, strike('board', r, 0.0012, ring=1.4), 0.9), (0.03, grains(0.3, r, 14, crumb(1500, 6000, 0.001), 1.5), 0.25))


@snd('boards', 3)
def _(r):  # a plank set against the frame
    return seq(0.42, (0, strike('plank', r, 0.0008, pitch=1.3, ring=1.2), 1.0), (0.002, thump(r, 120, 0.03, 0.002), 0.5), (0.07 * r.j(0.15), strike('plank', r, 0.0008, pitch=1.6), 0.45))


@snd('hammer', 3)
def _(r):
    return seq(0.36, (0, strike('steel', r, 0.0001, pitch=1.5, ring=0.35), 0.8), (0.0003, strike('plank', r, 0.0005, pitch=1.2, ring=1.2), 0.9), (0, thump(r, 135, 0.02, 0.001), 0.4))


@snd('reinforce', 1)
def _(r):  # steel panels slammed together, bolts driven home
    o = silence(1.15)
    add(o, strike('sheet', r, 0.0009, 0.9, 0.7, 0.9), 0, 0.9)
    add(o, strike('heavy', r, 0.0005, pitch=0.7, ring=1.4), 0.001, 1.0)
    add(o, thump(r, 66, 0.07, 0.002), 0, 0.7)
    add(o, scrape(0.22, r, 900, 1700, 0.5, 300), 0.16, 0.3)
    add(o, strike('heavy', r, 0.0003, pitch=1.2, ring=1.0), 0.40, 0.9)
    for i in range(3):
        add(o, strike('steel', r, 0.0001, pitch=1.1, ring=0.35), 0.56 + i * 0.14, 0.5)
        add(o, strike('sheet', r, 0.0004, 0.3, 0.9, 0.4), 0.56 + i * 0.14, 0.4)
    return saturate(o, 1.5)


@snd('steelBuckle', 1)
def _(r):
    o = seq(1.5, (0, strike('heavy', r, 0.0004, pitch=0.6, ring=2.6), 1.0), (0, strike('sheet', r, 0.0006, 1.3, 0.5, 1.8), 0.9), (0, thump(r, 58, 0.09, 0.002), 0.8))
    n = int(0.7 * SR)
    f = 330 + 90 * lp(r.n(n), 9, 2) / 0.02 * 0.02
    p = np.cumsum(f + 60 * np.sin(np.arange(n) / SR * 40)) / SR
    g = np.sin(2 * np.pi * p) + 0.5 * np.sin(2 * np.pi * p * 2.71) + 0.3 * np.sin(2 * np.pi * p * 4.9)
    return saturate(add(o, g * np.sin(np.pi * np.arange(n) / n) * 0.12 * flutter(n, r, 60, 0.6), 0.12, 1), 1.4)


@snd('gadgetBreak', 2)
def _(r):
    return seq(0.5, (0, strike('plastic', r, 0.0002), 1.0), (0, crumb(1500, 9000, 0.004)(r), 0.4), (0.01, grains(0.45, r, 16, bit('plastic', 0.0002, 0.03, 1, 2.6), 1.5), 0.6))


@snd('wire', 2)
def _(r):  # barbed coil dragged and shaken
    return grains(0.7, r, 36, bit('steel', 0.0001, 0.10, 1.6, 3.4), 0.9, 0.8) + 0.12 * np.resize(scrape(0.7, r, 2600, 4200, 0.8, 90), int(0.7 * SR))


# ================================================================ things in the hand
@snd('bounce', 3)
def _(r):  # grenade body on the floor
    return seq(0.4, (0, strike('steel', r, 0.0003, pitch=0.9, ring=0.10), 0.9), (0, thump(r, 170, 0.014, 0.001), 0.5), (0.13 * r.j(0.1), strike('steel', r, 0.0003, pitch=0.95, ring=0.10), 0.35), (0.20, strike('steel', r, 0.0003, pitch=1.0, ring=0.08), 0.15))


@snd('pin', 2)
def _(r):  # ring pulled, spoon flies
    return seq(0.36, (0, scrape(0.05, r, 3000, 5200, 0.5, 700), 0.4), (0.05, strike('small', r, 0.0001, pitch=1.2), 0.7), (0.13, strike('steel', r, 0.0001, pitch=2.0, ring=0.35), 0.6))


@snd('throw', 2)
def _(r):
    n = int(0.3 * SR)
    t = T(n)
    w = bp(r.n(n), 350, 1500, 1) * np.exp(-(((t - 0.12) / 0.045) ** 2))
    return seq(0.36, (0, w / np.max(np.abs(w)), 0.7), (0.0, cloth_(r, 0.3, 500, 1700), 0.6))


@snd('swing', 2)
def _(r):
    n = int(0.32 * SR)
    t = T(n)
    w = bp(r.n(n), 250, 1100, 1) * np.exp(-(((t - 0.14) / 0.05) ** 2))
    return add(w / np.max(np.abs(w)), cloth_(r, 0.25, 400, 1300), 0, 0.4)


@snd('stick', 2)
def _(r):  # charge pressed to a wall
    return seq(0.3, (0, thump(r, 140, 0.02, 0.002, 700), 0.8), (0.001, strike('polymer', r, 0.0007), 0.8), (0.11, click(r, 0.9), 0.6))


@snd('smoke', 1)
def _(r):  # fuse pops, the can empties itself
    n = int(2.4 * SR)
    t = T(n)
    x = bp(r.n(n), 1400, 8500, 1) + 0.6 * bp(r.n(n), 350, 1300, 1)
    x = x / np.std(x) * 0.22 * np.clip(t / 0.08, 0, 1) * np.exp(-t / 0.95) * flutter(n, r, 40, 0.3)
    return add(x, strike('sheet', r, 0.0003, 0.2, 2.2, 0.2), 0, 0.7)


@snd('heal', 1)
def _(r):  # packet torn, bandage pulled round
    n = int(0.16 * SR)
    tear = hp(r.n(n), 1900, 1) * (np.abs(lp(r.n(n), 240, 1)) ** 1.5)
    return seq(1.1, (0, tear / np.max(np.abs(tear)), 0.55), (0.24, cloth_(r, 0.3, 700, 2500), 0.7), (0.52, cloth_(r, 0.26, 600, 2200), 0.6), (0.82, tear[::-1] / np.max(np.abs(tear)), 0.3))


@snd('plate', 1)
def _(r):  # armour plate into its pocket
    return seq(0.75, (0, cloth_(r, 0.25, 500, 1600), 0.5), (0.2, scrape(0.16, r, 500, 1300, 0.7, 130), 0.35), (0.36, strike('heavy', r, 0.0008, pitch=1.4, ring=0.4), 0.7), (0.362, thump(r, 110, 0.03), 0.6), (0.52, cloth_(r, 0.18, 900, 3500), 0.5))


@snd('ammo', 1)
def _(r):
    o = seq(0.7, (0.4, strike('sheet', r, 0.0005, 0.25, 1.8, 0.25), 0.5), (0.401, thump(r, 130, 0.025), 0.4))
    return add(o, grains(0.4, r, 16, bit('brass', 0.00015, 0.10, 0.7, 1.0), 0.9, 0.6), 0, 0.7)


@snd('equip', 2)
def _(r):
    return F['draw'][1](r)


def make(name, v):
    r = Rng(sum(ord(c) * (i + 3) for i, c in enumerate(name)) * 17 + v * 9973)
    return finish(F[name][1](r), 0.97, 0.015, 30)
