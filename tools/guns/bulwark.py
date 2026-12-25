#!/usr/bin/env python3
"""BWK-12 Bulwark: a heavy combat shotgun that loads itself or is worked by hand. Blue-black receiver, sheet steel shroud and folding stock, black mouldings.
What it does by mode is in src/arsenal/families/bulwark.js."""
import math
import numpy as np
from kit import Gun, PX, _flat, Face_n

G = Gun('bulwark', 'Bulwark combat shotgun', 'Bulwark_')
# The outlines are traced on a side view: x to the muzzle, y down, 1 unit = K metres, the back of the receiver at 430, the bore at BORE(x)
K = .000385
BORE = lambda x: 258 + .006 * (x - 940)
X = lambda x: -(x - 430) * K
def at(*q): return [(X(x), (BORE(x) - y) * K) for x, y in q]
def Yv(y, x=940): return (BORE(x) - y) * K
p_ = lambda n: n * PX    # places on the pixel grid

FRONT = -.1945           # where receiver and shroud meet
TOP, BOT = .0192, -.0510
W = .0178                # half the width of the receiver
TUBE_Y = -.0360
LINE = .0335             # line of sight over the bore


def ring(p, r0, r1, z0, z1, mat, x=0, y=0, n=8, **k):
    """a real ring round an axis along z: one can look through it"""
    P = []; a = lambda r, i, z: [x + r * math.cos((i + .5) * 2 * math.pi / n), y + r * math.sin((i + .5) * 2 * math.pi / n), z]
    for i in range(n):
        j = i + 1
        P += [[a(r1, i, z0), a(r1, j, z0), a(r1, j, z1), a(r1, i, z1)], [a(r0, j, z0), a(r0, i, z0), a(r0, i, z1), a(r0, j, z1)],
              [a(r0, i, z1), a(r1, i, z1), a(r1, j, z1), a(r0, j, z1)], [a(r1, i, z0), a(r0, i, z0), a(r0, j, z0), a(r1, j, z0)]]
    return p._solid(P, mat, **k)
def arc(cz, cy, r0, r1, a0, a1, n, sy=1):
    """outline of a piece of a ring in the side view, degrees, 0 = back, 90 = up"""
    f = lambda r, a: (cz + r * math.cos(math.radians(a)), cy + r * sy * math.sin(math.radians(a)))
    A = [a0 + (a1 - a0) * i / n for i in range(n + 1)]
    return [f(r1, a) for a in A] + [f(r0, a) for a in A[::-1]]
def upright(p, rows, mat, **k):
    """a moulding built up from level slices [(y, front z, back z, half width, how much its corners are cut)]: grips"""
    R = []
    for y, f, b, w, c in rows:
        d = min(c * 1.35, (b - f) * .45); R.append([[w - c, y, f], [w, y, f + d], [w, y, b - d], [w - c, y, b], [c - w, y, b], [-w, y, b - d], [-w, y, f + d], [c - w, y, f]])
    P = []
    for a, b in zip(R, R[1:]):
        m = np.mean(a + b, 0)
        for i in range(8):
            j = (i + 1) % 8
            for q in _flat([a[i], a[j], b[j], b[i]]):
                q = [list(v) for v in q]; P.append(q if np.dot(Face_n(q), np.mean(q, 0) - m) > 0 else q[::-1])
    for q, up in ((R[0], R[0][0][1] > R[-1][0][1]), (R[-1], R[-1][0][1] > R[0][0][1])): P.append(q if (Face_n(q)[1] > 0) == up else q[::-1])
    return p._solid(P, mat, **k)
def name(o, side, z, y, tone):
    """BWK-12. A W wants five pixels, the small letters have three"""
    d = 1 if side == 'L' else -1; o.text(side, z, y, 'B', tone).text(side, z + d * 10 * PX, y, 'K-12', tone)
    for i, r in enumerate(('#...#', '#...#', '#.#.#', '#.#.#', '.#.#.')):
        for j, c in enumerate(r): c == '#' and o.dot(side, z + d * (4.5 + j) * PX, y + (4.5 - i) * PX, tone)
def shape(top, w, lo, c0=.0095, c1=.0125, d=.006):
    """cross-section of receiver and shroud: flat top, big cut shoulders, flat sides"""
    q = [(c0, top), (w, top - c1), (w, lo + d), (w - d, lo)]
    return q + [(-x, y) for x, y in q[::-1]]


# ================================================================ receiver
SH = .0118   # height of its cut shoulder
def base(id, rail):
    p = G.part(id, 'Base')
    sec = lambda t, lo, w=W: shape(t, w, lo, .0100, SH, .0042)
    o = p.loft([(0, sec(.0110, BOT + .003)), (-.0200, sec(.0165, BOT)), (-.0420, sec(TOP, BOT)), (FRONT, sec(TOP, BOT + .0015))], 'blue', gloss=.62, noise=.006, edge=0)
    lit = lambda im, U, V, f: None
    # ejection port high on the right, the slot of the handle runs on behind it. Both open into a dark well
    P0, P1, Y0, Y1 = p_(-70), p_(-41), p_(-6), p_(3)
    S1, T0, T1 = p_(-20), p_(-6), p_(-3)
    o.hole('R', P0, Y0, P1, Y1).hole('R', P1, T0, S1, T1).frame('R', P0 - PX, Y0 - PX, P1 + PX, Y1 + PX, 0, 3).frame('R', P1 + PX, T0 - PX, S1 + PX, T1 + PX, 0, 3)
    p.box(.0004, .0014, Y0 - .002, Y1 + .002, P0 - .002, S1 + .002, 'bore', edge=0, gloss=0)
    for a in ((Y0 - .003, Y0, P0 - .002, S1 + .002), (Y1, Y1 + .003, P0 - .002, P1 + .002), (Y0, Y1, P0 - .003, P0), (T1, Y1, P1, P1 + .003), (T1, T1 + .003, P1, S1 + .002), (T0, T1, S1, S1 + .003)): p.box(.0014, W - .0006, *a, 'bore', edge=0, gloss=0)
    # light along the edge of the shoulder, shadow along the bottom, a seam to the shroud
    for sd in 'RL':
        o.line(sd, FRONT, TOP - SH - .0012, -.020, TOP - SH - .0012, 3).line(sd, FRONT, BOT + .0065, -.004, BOT + .0065, 1).line(sd, FRONT + .0012, -.05, FRONT + .0012, .02, 0)
        o.screw(sd, X(475), Yv(360), 1).screw(sd, X(604), Yv(360), 0)
    ink = (43, 49, 63); name(o, 'R', p_(-9), p_(-14), ink); name(o, 'L', p_(-64), p_(-14), ink)
    # over the irons the end next to the eye is cut away, and a kick brings more of it there: he must see a solid gun then, not a hollow one
    for i in range(11):
        z = -.012 - .016 * i; x1 = .0002 if P0 - .003 < z < S1 + .003 else W - .0015; t = TOP - .005 if z < -.03 else .009
        p._solid([[[-W + .0015, BOT + .004, z], [x1, BOT + .004, z], [x1, t - SH, z], [min(x1, .009), t, z], [-.009, t, z], [-W + .0015, t - SH, z]]], 'bore', edge=0, noise=0, gloss=0)
    # knurled button low in front, both sides
    for s, sd in ((1, 'R'), (-1, 'L')):
        p.pin('x', X(912), Yv(362), .0066, s * (W - .001), s * (W + .0022), 'steel', n=8, gloss=.5).grid(sd, X(912) - .006, Yv(362) - .006, X(912) + .006, Yv(362) + .006, 2, 0, 3, 'ribs_v')
    # loading port underneath, open, with its lifter
    L0, L1 = p_(-74), p_(-44)
    o.hole('B', L0, p_(-4), L1, p_(4)).frame('B', L0 - PX, p_(-5), L1 + PX, p_(5), 3, 1)
    p.box(-.0125, .0125, -.0325, -.0315, L0 - .001, L1 + .001, 'bore', edge=0, gloss=0)
    for s in (1, -1): p.box(s * .0102, s * .0125, BOT + .003, -.0315, L0 - .001, L1 + .001, 'bore', edge=0, gloss=0)
    for a in ((L0 - .002, L0), (L1, L1 + .002)): p.box(-.0102, .0102, BOT + .003, -.0315, *a, 'bore', edge=0, gloss=0)
    p.slab([(L1 - .002, -.0480), (L1 - .002, -.0450), (L0 + .010, -.0400), (L0 + .006, -.0430)], -.0086, .0086, 'grey', gloss=.6).rect('B', L0 + .012, -.0014, L1 - .020, .0014, 0)
    # ---- trigger group: a slim plate, a small round loop, the safety lying in front of it
    g = dict(mat='blue', gloss=.5)
    p.slab(at((468, 386), (745, 386), (735, 402), (600, 404), (480, 404)), -.0105, .0105, bevel=.0012, **g)
    c = at((549, 436))[0]
    p.slab(arc(c[0], c[1], .0185, .0232, 158, 392, 13, .93), -.0058, .0058, bevel=.0010, edge=.6, **g)
    p.slab(at((604, 396), (722, 396), (700, 424), (668, 436), (640, 444), (612, 462), (600, 446)), -.0068, .0068, bevel=.0012, **g).screw('RL', X(672), Yv(420), 0)
    for s in (1, -1): p.slab(at((640, 405), (664, 400), (716, 398), (740, 392), (748, 398), (742, 410), (708, 418), (650, 420)), s * .0060, s * .0125, 'steel', bevel=.0014, gloss=.5).grid('RL', X(744), Yv(420), X(700), Yv(396), 2, 1, 3, 'ribs_v').dot('RL', X(634), Yv(408), 'red')
    p.group('trigger', (0, Yv(394), X(516)))
    p.slab(at((502, 392), (526, 392), (516, 412), (513, 430), (518, 448), (528, 460), (516, 460), (504, 446), (499, 428), (501, 408)), -.0034, .0034, 'steel', bevel=.0008, gloss=.6)
    # ---- bolt with the cocking handle: goes back with every shot
    p.group('charge', (.012, .002, -.135))
    q = [(.0024, -.0142), (.0128, -.0142), (.0152, -.0110), (.0156, -.0030), (.0138, .0035), (.0105, .0068), (.0024, .0068)]
    b = p.loft([(P0 + .0010, q), (P1 + .0010, q)], 'grey', gloss=.85, noise=.01)
    b.line('R', P0, -.0028, P1, -.0028, 4).line('R', P0, -.0053, P1, -.0053, 1).line('R', P0, .0022, P1, .0022, 4).line('R', -.158, -.02, -.158, .01, 0).slots('R', -.120, -.0125, -.108, -.0065, 3, 0)
    p.box(.0125, .0160, .0010, .0045, P0 + .0010, -.158, 'steel', bevel=.0006, gloss=.6)                       # extractor
    h = X(832)
    p.box(.0130, .0250, -.0145, -.0090, h - .0050, h + .0050, 'steel', bevel=.0012, gloss=.6)
    p.slab([(h - .0070, -.0165), (h - .0070, -.0100), (h - .0030, -.0070), (h + .0060, -.0070), (h + .0080, -.0110), (h + .0040, -.0170)], .0225, .0350, 'steel', bevel=.0020, gloss=.55).line('RT', h, -1, h, 1, 1)
    p.main()
    p.socket('stock', (0, 0, 0)).socket('barrel', (0, 0, FRONT)).socket('mag', (0, TUBE_Y, FRONT)).socket('handguard', (0, TUBE_Y, FRONT))
    p.socket('side_saddle', (-W, -.0225, -.0980)).socket('rear_sight', (0, .0150, -.0120))
    p.hand('support', 'pump_wrap', (0, TUBE_Y, -.370), (-.20397, -.67705, .67705, .20397))
    if rail:
        p.box(-.0098, .0098, TOP - .001, TOP + .0012, -.188, -.040, 'blue', gloss=.5)
        p.rail(-.188, -.040, TOP + .0004, 'steel', pitch=.0115, gloss=.5).socket('optic', (0, TOP + .0070, -.1340))
    else: o.grid('T', -.186, -.0060, -.046, .0060, 2, 1, 3, 'ribs_u')
    return p
base('Bulwark_Base_NoRail', False)
base('Bulwark_Base_Rail', True)


# ================================================================ barrel. Own space: the bore, 0 where it enters the receiver
def barrel(id, L):
    p = G.part(id, 'Barrels', ['barrel']); r = .0136
    b = p.lathe([(0, r), (-(L - .0370), r), (-(L - .0370), .0148), (-(L - .0280), .0148), (-(L - .0280), .0135), (-(L - .0245), .0135), (-(L - .0245), .0155), (-(L - .0030), .0155), (-(L - .0010), .0142), (-L, .0142)], 'blue', n=12, gloss=.55, noise=.006, edge=.35)
    b.grid('RLTB', -(L - .0045), -.03, -(L - .0225), .03, 2, 0, 2, 'ribs_v')
    b.paint(lambda im, U, V, f: im.__setitem__(U * U + V * V < .0098 ** 2, (8, 8, 9)), 'F')
    # front sight: a tall blade on a long ramp
    z = -(L - .0440)
    e = min(.0480, L - .0440 - .3860)      # the ramp ends where the shroud does
    p.slab([(z + e, .0125), (z + e - .003, .0165 if e > .03 else .0205), (z + min(.0140, e - .004), .0225), (z - .0080, .0225), (z - .0080, .0125)], -.0052, .0052, 'blue', bevel=.0012, gloss=.5).grid('T', z + .012, -.004, z + e - .005, .004, 2, 1, 3, 'ribs_v')
    s = p.slab([(z + .0130, .0210), (z + .0075, LINE), (z - .0055, LINE), (z - .0090, LINE - .0040), (z - .0070, .0210)], -.0028, .0028, 'blue', bevel=.0007, gloss=.4)
    s.rect('K', -.0015, LINE - .0052, .0015, LINE - .0012, (214, 216, 220))
    p.irons(front=(0, LINE, z + .006))
    p.socket('muzzle', (0, 0, -L)).socket('heatshield', (0, 0, 0)).socket('front_sight', (0, LINE - .008, z))
barrel('Bulwark_Barrel_Short_17', .4500)
barrel('Bulwark_Barrel_Standard_20', .5200)
barrel('Bulwark_Barrel_Long_23', .5950)


# ================================================================ the shroud: goes on where the receiver ends and has its shape
def shroud(id, L, kind='slots'):
    p = G.part(id, 'HeatShields', ['heatshield']); w = W + .0008; m = dict(gloss=.66, noise=0, edge=.8)
    T0, T1, C, S = TOP + .0010, .0158, .0128, .1010     # top behind, top in front, height of the shoulder, length of the part that goes all the way round
    a = lambda t, lo, w=w, d=.0065: shape(t, w, lo, .0098, t - .0030, d)
    LO = Yv(415, 1000)
    # behind: a closed box round barrel and tube
    o = p.loft([(0, a(T0, LO)), (-S, a(T0, LO))], 'worn', **m)
    # in front: only the upper half, a little lower, over a pressed step
    f = p.loft([(-S, a(T0, -.0075, d=.002)), (-S - .0120, a(T0, -.0075, d=.002)), (-S - .0350, a(T1, -.0075, d=.002)), (-L + .003, a(T1, -.0075, d=.002)), (-L, a(T1 - .002, -.0075, w - .002, d=.002))], 'worn', **{**m, 'edge': 0})
    f.line('RL', -L, .0024, -S, .0024, 3).line('RL', -L, -.0050, -S, -.0050, 1)
    for q in (o, f):
        for i in range(9 if kind == 'slots' else 0):
            z = round((-.0140 - .0418 * i) / PX); q.hole('RL', p_(z - 13), p_(3), p_(z), p_(6)); 
            q.line('RL', p_(z - 12), p_(2.5), p_(z - 1), p_(2.5), 3).line('RL', p_(z - 12), p_(6.5), p_(z - 1), p_(6.5), 1)
    if kind == 'round':
        for q in (o, f):
            for i in range(20): q.round_hole('RL', p_(-6.5 - 7 * i), p_(3.5), .0041)
    for i, z in enumerate(((-.150, -.160), (-.300, -.310))): f.dot('T', z[0], 0, 0)
    # three rows of slots in the closed part, and the ledge over them
    if kind == 'round':
        for r in range(3):
            for i in range(5): o.round_hole('RL', p_(-6.5 - 7 * i - 3 * (r % 2)), p_(-12.5 - 4 * r), .0041)
    for v, z0 in ((-13, -2), (-17, -9), (-21, -2)) if kind == 'slots' else ():
        for i in range(3):
            z = z0 - 15 * i; e = max(z - 11, round(-S / PX) + 2)
            if z - e < 4: continue
            o.hole('RL', p_(e), p_(v), p_(z), p_(v + 2)).line('RL', p_(e), p_(v - .5), p_(z), p_(v - .5), 3)
    o.line('RL', -S, -.0048, 0, -.0048, 1).line('RL', -S, -.0073, -.004, -.0073, 4).line('RL', -S, -.0245, -.004, -.0245, 1).line('RL', -.0025, -.0245, -.0025, -.0060, 1)
    # what is behind the openings: dark, and in the closed part a glimpse of the tube and its spring
    i = .0016
    dk = dict(edge=0, noise=0, gloss=0, cls='dull')
    d = p.box(-w + i, w - i, LO + i, -.0060, -S + .001, -.001, 'bore', **dk)
    # upright walls: whatever faces up would catch the light
    p.box(-.0094, .0094, -.0062, T0 - .0012, -S, -.001, 'bore', **dk); p.box(-.0094, .0094, -.0062, T1 - .0012, -L + .002, -S, 'bore', **dk)
    # rolled front rim with a screw on top
    p.loft([(-L - .0010, a(T1 + .0004, -.0065, w + .0004, .002)), (-L + .0065, a(T1 + .0009, -.0080, w + .0008, .002))], 'worn', gloss=.6)
    p.pin('y', -L + .0170, 0, .0042, T1 - .001, T1 + .0022, 'blue', n=8, gloss=.6)
    return p
shroud('Bulwark_HeatShield_Slotted', .3840)
shroud('Bulwark_HeatShield_Perforated', .3840, 'round')
shroud('Bulwark_HeatShield_Cutaway', .1720)


# ================================================================ magazine tube. Own space: its axis
def tube(id, L):
    p = G.part(id, 'Mags', ['mag']); r = .0152
    p.tube(-L + .070, 0, r - .0012, 'blue', n=12, gloss=.5, noise=.006, edge=.35)
    c = p.lathe([(-L + .1000, .0150), (-L + .0880, .0168), (-L + .0660, .0168), (-L + .0660, .0156), (-L + .0620, .0156), (-L + .0620, .0166), (-L + .0560, .0166), (-L + .0540, .0158), (-L + .0030, .0158), (-L, .0135)], 'blue', n=12, gloss=.5, noise=.006, edge=.35)
    c.grid('RLTB', -L + .0675, -.03, -L + .0865, .03, 2, 1, 2, 'diamond').line('RLTB', -L + .0590, -1, -L + .0590, 1, 0).rect('F', -.0085, -.0014, .0085, .0014, 0)
    # one clamp to the barrel, right behind the cap
    p.box(-.0085, .0085, .0120, -TUBE_Y - .0110, -L + .0660, -L + .0850, 'blue', bevel=.0015, gloss=.5)
    p.socket('light', (0, 0, -L + .003))
tube('Bulwark_Mag_Tube_5', .4640)
tube('Bulwark_Mag_Tube_8', .5060)
tube('Bulwark_Mag_Tube_10', .5810)


# ================================================================ forend. Own space: axis of the tube, 0 at the receiver. The whole part slides
WRAP = (-.20397, -.67705, .67705, .20397)
def fsec(yb, top, w=.0248, cut=0):
    """cross-section of the moulding with its bottom at yb (gun space)"""
    q = [(.0200, top), (w, top - .0050), (w, yb + .0150), (w - .0035, yb + .0060), (w - .0110, yb)]
    return [(x, y - TUBE_Y) for x, y in q + [(-x, y) for x, y in q[::-1]]]
def forend(id, kind='ribs'):
    p = G.part(id, 'Forends', ['handguard']); m = dict(gloss=.08, noise=0, edge=0)
    z = lambda x: X(x) - FRONT
    top = -.0022; yb = lambda x, y: Yv(y, x)
    # the lip behind, the handle, the belly, the slanted nose
    S = [(1217, yb(1217, 440), top - .020, .0245), (1222, yb(1222, 455), top - .018, .0262), (1240, yb(1240, 460), top - .001, .0268), (1262, yb(1262, 456), top, .0262), (1284, yb(1284, 440), top, .0240)]
    S += [(1545, yb(1545, 440), top, .0240), (1600, yb(1600, 452), top, .0246), (1650, yb(1650, 470), top, .0254), (1720, yb(1720, 480), top, .0260), (1840, yb(1840, 480), top, .0260), (1935, yb(1935, 470), top, .0258), (2005, yb(2005, 463), top - .0140, .0252), (2050, yb(2050, 461), top - .0560, .0240)]
    o = p.loft([(z(x), fsec(b, t, w)) for x, b, t, w in S], 'black', **m)
    n = 12
    o.rect('RL', z(1286), -1, z(1545), 1, 0).rect('RL', z(1545), Yv(425, 1700) - TUBE_Y, z(1765), 1, 0)
    # ribs: broad, upright, raised from the surface
    for i in range(n):
        a = 1292 + 40.5 * i; b = 440 if a < 1540 else 440 + (a - 1540) * .02
        lo = yb(a, b); w = .0240 + .0024 if a < 1560 else .0268 + (a - 1560) * .000006
        q = [(.0195, top + .0006), (w - .0008, top - .0046), (w, lo + .0150), (w - .0032, lo + .0050), (w - .0110, lo - .0016)] if a < 1560 else [(.0195, top + .0006), (w - .0008, top - .0046), (w, lo + .0230), (w - .0010, lo + .0160)]
        q = [(x, y - TUBE_Y) for x, y in q]
        if a < 1560: p.loft([(z(a), q + [(-x, y) for x, y in q[::-1]]), (z(a + 26), q + [(-x, y) for x, y in q[::-1]])], 'black', gloss=.10, noise=0, edge=1)
        else:
            for s in (1, -1):
                r = [(s * x, y) for x, y in q] + [(s * .0195, q[-1][1])]; p.loft([(z(a), r), (z(a + 26), r)], 'black', gloss=.10, noise=0, edge=1)
    o.rect('RL', z(1980), Yv(446, 1970) - TUBE_Y, z(1958), Yv(422, 1970) - TUBE_Y, 0)
    # action bars
    for s in (1, -1): p.box(s * .0140, s * .0158, .0040, .0140, z(1240), z(1000), 'grey', gloss=.6)
    if kind == 'rail':
        # a short rail on the smooth front, right side, for a lamp or a laser
        y = -.0140; w = .0258
        p.box(w - .0020, w + .0022, y - .0100, y + .0100, z(1958), z(1782), 'steel', bevel=.0012, gloss=.5).screw('R', z(1790), y, 0)
        p.rail(z(1950), z(1800), w + .0016, 'steel', 'R', x=y, gloss=.5).socket('rail_side', (w + .0082, y, z(1880)), (0, 0, .70711, .70711))
    p.hand('support', 'pump_wrap', (0, -.0080, -.1750), WRAP)
    return p
forend('Bulwark_Forend_Ribbed')
forend('Bulwark_Forend_Side_Rail', 'rail')


# ================================================================ stocks. Own space = gun space
def grip(p):
    """rear cap, neck and grip, one moulding"""
    rows = [(249, 404, 332, .0095, .004), (256, 416, 304, .0150, .006), (272, 424, 281, .0186, .008), (300, 430, 269, .0198, .009), (330, 434, 268, .0198, .009), (358, 440, 275, .0194, .009), (380, 452, 288, .0186, .009), (400, 476, 312, .0172, .008), (424, 488, 340, .0158, .007),
            (450, 489, 353, .0150, .007), (478, 480, 349, .0152, .007), (505, 470, 332, .0162, .008), (540, 460, 309, .0172, .008), (585, 446, 292, .0178, .008), (625, 436, 286, .0180, .008), (648, 448, 287, .0180, .008), (672, 456, 291, .0176, .008), (692, 450, 304, .0160, .008), (703, 428, 326, .0120, .006)]
    g = upright(p, [(Yv(y, 400), X(a), X(b), w, c) for y, a, b, w, c in rows], 'black', gloss=.08, noise=0, edge=0)
    # finger grooves: shadow in them, light on their lower lip
    for y, a, b in ((498, 408, 352), (528, 402, 336), (558, 395, 322), (588, 391, 311), (618, 388, 304), (650, 386, 302)):
        g.rect('RL', X(a), Yv(y + 5, 400), X(b), Yv(y - 5, 400), 0).line('RL', X(a), Yv(y + 9, 400), X(b), Yv(y + 9, 400), 3)
    # the lever along its front edge
    p.slab(at((488, 474), (495, 492), (489, 520), (470, 632), (454, 638), (430, 630), (436, 590), (456, 520)), -.0060, .0060, 'steel', bevel=.0014, gloss=.4, noise=.01)
    for s in (1, -1): p.pin('x', X(292), Yv(320, 400), .0042, s * .0130, s * .0176, 'blue', n=8, gloss=.6).screw('RL', X(292), Yv(320, 400), 1)
    p.hand('primary', 'pistol_grip', (0, -.1060, .0070), (-.1106, .6984, -.1106, .6984))
def arms(p, parts, pivot, rib, holes, x0=.0150, x1=.0186):
    """the two stamped arms, in pieces from the pivot forward: (outline, its top edge, its bottom edge), with the pressed rib round the pivot and a row of holes"""
    a, b = rib[1]; al = (b[0] - a[0], b[1] - a[1]); l = math.hypot(*al); n = (-al[1] / l, al[0] / l); n = n if n[1] > 0 else (-n[0], -n[1])
    off = lambda q, d: [(z + n[0] * d, y + n[1] * d) for z, y in q]
    for s in (1, -1):
        for q, top, low in parts:
            d = (top[1][0] - top[0][0], top[1][1] - top[0][1]); o = p.slab(q, s * x0, s * x1, 'worn', bevel=.0010, gloss=.66, noise=0, edge=0, along=d if abs(d[1]) > .05 * abs(d[0]) else None)
            o.line('RL', *off(top, -.0022)[0], *off(top, -.0022)[1], 3).line('RL', *off(low, .0022)[0], *off(low, .0022)[1], 1)
            o.rect('T', -1, -1, 1, 1, 3).rect('L' if s > 0 else 'R', -1, -1, 1, 1, 0)      # dark between them, so that the holes are
            for z, y, r in holes: o.round_hole('RL', z, y, r)
        p.slab(rib[2], s * (x1 - .0005), s * (x1 + .0003), 'worn', gloss=.3, noise=0, edge=0, along=al).rect('*', -1, -1, 1, 1, 0)      # the shadow round the rib
        r = p.slab(rib[0], s * (x1 - .0005), s * (x1 + .0022), 'worn', bevel=.0011, gloss=.7, noise=0, edge=0, along=al).rect('T', -1, -1, 1, 1, 3)
        r.line('RL', *a, *b, 0).line('RL', *off([a], -PX)[0], *off([b], -PX)[0], 3)
        p.pin('x', *pivot, .0128, s * (x1 - .001), s * (x1 + .0034), 'worn', n=12, gloss=.7, noise=0, edge=.6)
        p.pin('x', *pivot, .0076, s * x1, s * (x1 + .0048), 'steel', n=10, gloss=.6, noise=0).screw('RL', *pivot, 1)
PIV = at((368, 283))[0]
def racetrack(a, b, r, n=6):
    """a bar with round ends from a to b"""
    d = math.atan2(b[1] - a[1], b[0] - a[0]); f = lambda c, t: (c[0] + r * math.cos(t), c[1] + r * math.sin(t))
    return [f(b, d - math.pi / 2 + math.pi * i / n) for i in range(n + 1)] + [f(a, d + math.pi / 2 + math.pi * i / n) for i in range(n + 1)]

T_ = [(372, 238), (560, 176), (690, 138), (765, 119), (1130, 112)]                    # upper edge of the arm, pivot to butt plate
U_ = [(400, 322), (560, 268), (700, 226), (765, 214), (1130, 210)]                    # and the lower one
def armparts(f=at):
    o = []
    for i in range(len(T_) - 1):
        q = [T_[i], T_[i + 1], U_[i + 1], U_[i]]
        if i == 0: q += [(372, 328), (343, 318), (328, 294), (330, 264), (346, 246)]
        o.append((f(*q), f(T_[i], T_[i + 1]), f(U_[i], U_[i + 1])))
    return o
HOLES = [((430 + (55.5 + 10 * i) * PX / K, 162.5), 3.65 * PX) for i in range(4)]      # ten pixels apart, seven wide
RIB, GROOVE = (690, 184), ((470, 243), (672, 184))
p = G.part('Bulwark_Stock_Folded', 'Stocks', ['stock'])
grip(p)
arms(p, armparts(), PIV, (racetrack(PIV, at(RIB)[0], .0126), at(*GROOVE), racetrack(PIV, at(RIB)[0], .0146)), [(*at(q)[0], r) for q, r in HOLES])
# joined over the top in front of the bend
bz, by = at((1395, 100))[0]
p.slab(at((738, 128), (766, 120), (1130, 111), (1130, 119), (768, 128), (742, 136)), -.0158, .0158, 'worn', gloss=.6, noise=0).grid('T', X(1090), -.010, X(800), .010, 3, 1, 3, 'ribs_v')
# butt plate, folded on: a box one can see through from end to end, dipping towards the shroud
for s in (1, -1):
    b = p.slab(at((1096, 110), (1330, 124), (1372, 140), (1396, 172), (1396, 206), (1376, 222), (1106, 212), (1096, 202)), s * .0165, s * .0212, 'worn', bevel=.0020, gloss=.7, noise=0, edge=.8)
    b.rect('L' if s > 0 else 'R', -1, -1, 1, 1, 0).line('RL', X(1100), Yv(205), X(1376), Yv(214), 1)
    b.round_hole('RL', *at((1166, 178))[0], .0036)
    for q in at((1124, 134), (1124, 182), (1330, 150), (1330, 200)): p.pin('x', *q, .0040, s * .0205, s * .0228, 'grey', n=8, gloss=.7, noise=0).screw('RL', *q, 0)
    for q in at((1210, 146), (1210, 188)): b.rect('RL', q[0] - .0050, q[1] - .0012, q[0] + .0050, q[1] + .0012, 1)
t = p.slab(at((1096, 108), (1330, 122), (1368, 137), (1364, 146), (1326, 133), (1096, 120)), -.0190, .0190, 'worn', bevel=.0014, gloss=.7, noise=0)
t.grid('T', X(1320), -.013, X(1190), .013, 3, 1, 3, 'ribs_v')
# the carry hook, turned in, on its boss
p.pin('x', *at((1150, 110))[0], .0125, -.0105, .0105, 'blue', n=12, gloss=.45, noise=.01)
p.socket('optic', (0, Yv(111, 900) + .0022, X(985)))        # an optic sits on the folded arms, high enough to look over everything behind it

p = G.part('Bulwark_Stock_Unfolded', 'Stocks', ['stock'])
grip(p)
back = lambda *q: at(*[(736 - x, 566 - y) for x, y in q])              # the same arms, half a turn round their pivot
END = 1070                                                             # where the butt takes over
cut = lambda q: [(min(x, END), y) for x, y in q]
arms(p, [(q, low, top) for q, top, low in armparts(lambda *q: back(*cut(q)))], PIV, (racetrack(PIV, back(RIB)[0], .0126), back((470, 240), (672, 181)), racetrack(PIV, back(RIB)[0], .0146)), [(*back(q)[0], r) for q, r in HOLES])
p.slab(back((738, 128), (766, 120), (END, 111), (END, 119), (768, 128), (742, 136)), -.0158, .0158, 'worn', gloss=.6, noise=0).grid('B', back((800, 0))[0][0], -.010, back((1000, 0))[0][0], .010, 3, 1, 3, 'ribs_v')
# the butt hangs straight down from their end: a closed box of sheet steel
(z0, yt), z1 = back((1026, 214))[0], back((1131, 0))[0][0]; yt -= .0010; yb = yt - .1240
b = p.slab([(z0, yt - .0030), (z0 + .0030, yt), (z1 - .0060, yt), (z1, yt - .0060), (z1, yb + .0040), (z1 - .0040, yb), (z0 + .0040, yb), (z0, yb + .0040)], -.0212, .0212, 'worn', bevel=.0022, gloss=.7, noise=0, edge=.8)
b.grid('K', -.0160, yb + .0100, .0160, yt - .0100, 3, 1, 3, 'ribs_u').frame('K', -.0180, yb + .0070, .0180, yt - .0070, 3, 1)
b.pocket('F', -.0090, yb + .0180, .0090, yt - .0480)                                                              # the slot the hook folds into
b.line('RL', z1 - .0105, yb + .0040, z1 - .0105, yt - .0040, 3).line('RL', z1 - .0130, yb + .0040, z1 - .0130, yt - .0040, 1)
for q in ((z0 + .0085, yt - .0100), (z0 + .0085, yt - .0290), (z0 + .0085, yb + .0110)): p.pin('x', *q, .0040, -.0228, .0228, 'grey', n=8, gloss=.7, noise=0).screw('RL', *q, 0)
b.round_hole('RL', z0 + .0200, yt - .0195, .0036)
p.slab([(z0 + .0030, yt - .0520), (z0 - .0030, yt - .0540), (z0 - .0046, yt - .0620), (z0 - .0046, yb + .0300), (z0 - .0020, yb + .0230), (z0 + .0030, yb + .0220)], -.0060, .0060, 'blue', bevel=.0012, gloss=.5, noise=0)      # and the hook


# ================================================================ sights
p = G.part('Bulwark_Sight_Flip_Rear', 'Sights', ['rear_sight']); h = LINE - .0150
p.slab([(.0110, -.0060), (.0110, .0020), (.0070, .0050), (-.0080, .0050), (-.0120, .0030), (-.0120, -.0010)], -.0088, .0088, 'blue', bevel=.0009, gloss=.5)
p.box(-.0030, .0030, .0040, h - .0062, -.0020, .0012, 'blue', gloss=.5)
for s in (1, -1): p.slab([(-.0080, .0040), (-.0040, h - .002), (.0010, h + .002), (.0040, h - .002), (.0075, .0040)], s * .0086, s * .0106, 'blue', bevel=.0006, gloss=.5)
ring(p, .0052, .0080, -.0026, .0016, 'blue', y=h, n=10, gloss=.45)
p.irons(rear=(0, h, 0), kind='ring')
p = G.part('Bulwark_Sight_Flip_Rear_Folded', 'Sights', ['rear_sight'])
p.slab([(.0110, -.0060), (.0110, .0020), (.0070, .0050), (-.0080, .0050), (-.0120, .0030), (-.0120, -.0010)], -.0088, .0088, 'blue', bevel=.0009, gloss=.5); p.box(-.0070, .0070, .0050, .0070, -.0060, .0070, 'blue', bevel=.001)

p = G.part('Bulwark_Sight_Open_Notch', 'Sights', ['rear_sight'])
b = p.slab([(.0110, -.0060), (.0110, h - .0050), (.0060, h - .0050), (-.0140, .0060), (-.0140, -.0010)], -.0100, .0100, 'blue', bevel=.0010, gloss=.45); b.grid('T', -.013, -.007, .004, .007, 2, 1, 3, 'ribs_v')
for s in (1, -1): p.box(s * .0024, s * .0100, h - .0056, h, .0070, .0104, 'blue', gloss=.3).rect('K', s * .0056 - .0013, h - .0042, s * .0056 + .0013, h - .0016, (214, 216, 220))
p.irons(rear=(0, h, .0088), kind='open')
p = G.part('Bulwark_FrontSight_Fiber_Rod', 'FrontSights', ['front_sight'])
p.box(-.0044, .0044, -.0020, .0040, -.0070, .0110, 'steel', bevel=.0008, gloss=.5); p.tube(-.0060, .0135, .0024, 'red', y=.0062, n=8, cls='glow')
for z in (-.0060, .0070): p.box(-.0036, .0036, .0030, .0086, z, z + .0030, 'steel', gloss=.5)
p.irons(front=(0, .0086, 0))
p = G.part('Bulwark_FrontSight_Big_Dot', 'FrontSights', ['front_sight'])
p.slab([(.0110, -.0020), (.0085, .0088), (-.0065, .0088), (-.0095, -.0020)], -.0036, .0036, 'steel', bevel=.0008, gloss=.4).paint(lambda im, U, V, f: im.__setitem__(U * U + (V - .0050) ** 2 < .0033 ** 2, (246, 247, 248)), 'K')
p.irons(front=(0, .0086, 0))

# ================================================================ lamp on the cap of the tube
p = G.part('Bulwark_Light_Cap_Clamp', 'Lights', ['light'])
p.tube(.0060, .0200, .0178, 'steel', n=12, gloss=.5, noise=0); p.box(.0130, .0230, -.0065, .0065, .0070, .0190, 'steel', bevel=.0015, gloss=.5); p.pin('x', .0130, 0, .0034, .0200, .0360, 'grey', n=8)
x = .0305
p.lathe([(.0480, .0090), (.0460, .0108), (-.0080, .0108), (-.0100, .0118), (-.0200, .0140), (-.0320, .0140), (-.0330, .0128)], 'steel', x=x, n=12, gloss=.55, noise=0).grid('RLTB', .0200, -1, .0440, 1, 3, 1, 2, 'ribs_v').grid('RLTB', -.0290, -1, -.0220, 1, 2, 1, 2, 'ribs_v')
p.tube(-.0338, -.0322, .0112, 'white', x=x, n=12, cls='lamp', noise=0); p.tube(.0470, .0520, .0060, 'rubber', x=x, n=8)

p = G.part('Bulwark_Muzzle_Flush_Choke', 'Muzzles', ['muzzle'])
p.lathe([(.0020, .0118), (-.0016, .0118), (-.0030, .0106)], 'steel', n=12, gloss=.6, noise=0).paint(lambda im, U, V, f: im.__setitem__(U * U + V * V < .0093 ** 2, (6, 6, 7)), 'F')
def blued(p):
    """borrowed steel in the colour of this barrel"""
    t = p.raw['tex'].copy(); l = t[..., :3].astype(float) @ [.3, .6, .1]; t[..., :3] = np.clip(l[..., None] * [.72, .84, 1.08], 0, 255); p.raw['tex'] = t
for i in ('Extended_Ported', 'Duckbill', 'Breacher_Standoff', 'Brake'): blued(G.borrow('pump', 'Shotgun_Muzzle_' + i, 'Bulwark_Muzzle_' + i))
for i in ('4', '6', 'Slug', 'Hook_Loop_Card'): G.borrow('pump', 'Shotgun_Saddle_' + i, 'Bulwark_Saddle_' + i)
G.use_all(); G.shared = [i for i in G.shared if not i.startswith('Foregrip')]      # nothing hangs under this forend
B = 'Bulwark_'
def preset(n, base, fin='black', **k):
    q = dict(barrel='Barrel_Standard_20', heatshield='HeatShield_Slotted', muzzle='Muzzle_Flush_Choke', handguard='Forend_Ribbed', mag='Mag_Tube_8', stock='Stock_Folded'); q.update(k)
    G.preset(B + n, B + base, {s: (i if i.split('_')[0] in ('Optic', 'RailAccessory', 'Foregrip', 'Magnifier', 'Piggyback', 'OffsetOptic') else B + i) for s, i in q.items() if i}, fin)
preset('Standard', 'Base_NoRail', rear_sight='Sight_Flip_Rear')
preset('Watchman', 'Base_NoRail', stock='Stock_Unfolded', rear_sight='Sight_Flip_Rear', front_sight='FrontSight_Big_Dot', side_saddle='Saddle_4')
preset('Siege', 'Base_Rail', barrel='Barrel_Long_23', muzzle='Muzzle_Brake', handguard='Forend_Side_Rail', rail_side='RailAccessory_Light_Laser_Combo', mag='Mag_Tube_10', stock='Stock_Unfolded', optic='Optic_Holo')
preset('Entry', 'Base_NoRail', barrel='Barrel_Short_17', muzzle='Muzzle_Breacher_Standoff', mag='Mag_Tube_5', light='Light_Cap_Clamp', optic='Optic_Red_Dot')
preset('Marksman', 'Base_Rail', heatshield='HeatShield_Perforated', muzzle='Muzzle_Extended_Ported', stock='Stock_Unfolded', optic='Optic_Prism_4x_NoDot', side_saddle='Saddle_Slug')
preset('Warden', 'Base_NoRail', 'od', barrel='Barrel_Short_17', heatshield='HeatShield_Cutaway', muzzle='Muzzle_Duckbill', handguard='Forend_Side_Rail', rail_side='RailAccessory_Compact_Light', mag='Mag_Tube_5', rear_sight='Sight_Open_Notch', front_sight='FrontSight_Fiber_Rod', side_saddle='Saddle_6')
if __name__ == '__main__': G.build()
