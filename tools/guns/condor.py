#!/usr/bin/env python3
"""CDR-16 Condor: a modular 5.56 rifle. One tall aluminium extrusion from the stock to the front rail, a polymer lower hung under it, a boot of a stock.
Run it to write assets/guns/condor.*   Places are metres in gun space, see kit.py. Rear of the upper z=+.022, magazine -.1625, front of the upper -.392"""
import math
import numpy as np
from kit import Gun, MAT, PX, Face

# Dark earth that is not `warm` for the shader (src/arsenal/build.js FA keeps r > 2.1 b): two tones as it leaves the factory, and still every finish of the shop takes on all of it
MAT['earth'] = [(46, 40, 33), (77, 66, 54), (118, 102, 83), (148, 130, 107), (178, 159, 133)]
E, P, S, G, K = 'earth', 'poly', 'steel', 'grey', 'park'
g = Gun('condor', "Drawn for Softwall by tools/guns/condor.py", 'Condor_')

FOOT, TOP = .0343, .0406                     # rail: where the teeth stand, where sights sit
REAR, FRONT = .022, -.392                    # the upper
HG, MAGZ = -.2450, -.1625
TILT = (-.19081, 0, 0, .98163)
SIDEQ = (0, 0, .70711, .70711)
UNDER = (0, -.70711, .70711, 0)


# ------------------------------------------------------------------ shapes this gun needs more than once
def inside(o, *drop):
    """turns a solid inside out: a hollow one looks into. drop: directions whose wall is left away, that is where one looks in"""
    F = []
    for f in o.faces:
        if any(np.dot(f.n, d) > .7 for d in drop): continue
        f.p, f.n = f.p[::-1], -f.n; F.append(f)
    o.faces = F; return o
def both(pts): return pts + [(-x, y) for x, y in reversed(pts)]
def teeth(p, z0, z1, y, mat, side='T', x=0, w=.0210, pitch=.0127, h=.0066, foot=True):
    """a rail like kit's, with teeth of ten triangles: there are ninety of them on this gun"""
    sg = 1 if side in 'TR' else -1; z0, z1 = sorted((z0, z1)); n = max(1, round((z1 - z0) / pitch)); q = (z1 - z0) / n
    at = (lambda u, v: (x + u, y + sg * v)) if side in 'TB' else (lambda u, v: (y + sg * v, x + u))
    if foot: p.loft([(z, [at(-w * .36, -.0008), at(w * .36, -.0008), at(w * .36, h * .42), at(-w * .36, h * .42)]) for z in (z0, z1)], mat)
    for i in range(n):
        o = p.loft([(z, [at(-w * .5, h * .36), at(w * .5, h * .36), at(w * .42, h), at(-w * .42, h)]) for z in (z0 + q * (i + .24), z0 + q * (i + .80))], mat, noise=0)
        low = np.array([0, -sg, 0]) if side in 'TB' else np.array([-sg, 0, 0])
        o.faces = [f for f in o.faces if f.n @ low < .9]
def hexes(p, zs, y, x=.0165, r=.0042, h=.0018, mat=S):
    """hex bolts through the slab, both sides"""
    for z in zs:
        for sx in (1, -1):
            o = p.pin('x', z, y, r, sx * (x - .0004), sx * (x + h), mat, n=6, noise=0); o.dot('RL', z, y, 0)
def turn180(p, i0, hx, hz):
    """swings everything made since solid i0 half round about an upright axis: the folded stock is the same stock"""
    R = lambda q: np.array([2 * hx - q[0], q[1], 2 * hz - q[2]]); W = dict(R='L', L='R', F='K', K='F', T='T', B='B')
    for o in p.solids[i0:]:
        for f in o.faces: f.p = np.array([R(q) for q in f.p]); f.n = f.n * [-1, 1, -1]
        ops = []
        for side, kind, A in o.ops:
            for sd in ('RLTBFK' if side == '*' else side):
                A2 = list(A)
                mu = (lambda u: 2 * hz - u) if sd in 'RLTB' else (lambda u: 2 * hx - u); mv = (lambda v: 2 * hx - v) if sd in 'TB' else (lambda v: v)
                if kind in ('rect', 'frame', 'pocket', 'line', 'grid', 'hole'): A2[0], A2[1], A2[2], A2[3] = mu(A[0]), mv(A[1]), mu(A[2]), mv(A[3])
                elif kind in ('dot', 'screw', 'text'): A2[0], A2[1] = mu(A[0]), mv(A[1])
                elif kind == 'fn': raise ValueError('fn cannot be turned')
                ops.append((W[sd], kind, tuple(A2)))
        o.ops = ops
def bird(o, side, u, v, tone=4):
    """the mark: a condor, wings out. u v its middle"""
    A = ['##.......##', '.####.####.', '...#####...', '.....#.....']
    for j, row in enumerate(A):
        for i, c in enumerate(row):
            if c == '#': o.dot(side, u + (i - 5) * PX, v + (1.5 - j) * PX, tone)


# ------------------------------------------------------------------ receivers
SECT = [(.0092, .0343), (.0122, .0330), (.0157, .0254), (.0165, .0229), (.0165, .0190), (.0150, .0178), (.0150, .0127), (.0165, .0114),
        (.0165, -.0064), (.0153, -.0076), (.0153, -.0114), (.0165, -.0127), (.0165, -.0152), (.0147, -.0191)]
PORT = (-.2057, 0, -.1397, .0178)            # ejection port z y z y
SLOT = (-.3124, .0127, -.2032, .0178)        # the long slot of the handle

def upper(p, light=False):
    b = p.loft([(FRONT, both(SECT)), (REAR, both(SECT))], E, noise=.012)
    # openings
    b.hole('R', *PORT); b.hole('R', SLOT[0], SLOT[1], PORT[0], SLOT[3]); b.hole('L', *SLOT)
    b.hole('F', -.0102, -.0102, .0102, .0254).hole('F', -.0127, -.0076, .0127, .0203)
    # dark frame round the port, seams, engraving
    b.rect('R', PORT[0] - PX, PORT[1] - PX, PORT[2] + PX, PORT[1], 3)
    for z in (-.1194, .0102): b.rect('RL', z, -.0191, z + PX * .9, -.0127, 1)
    b.rect('RL', -.2400, -.0076, -.2400 + PX * .9, .0114, 1)
    b.text('L', -.1118, -.0051, 'CDR-16', 0)
    b.text('R', -.0560, -.0051, '2208', 1).rect('R', -.0406, .0051, -.0127, .0076, 1).rect('R', -.0406, -.0025, -.0229, 0, 1)
    b.rect('L', -.0406, .0051, -.0051, .0076, 1).rect('L', -.0406, -.0025, -.0152, 0, 1)
    # what one sees through them
    c = inside(p.box(-.0135, .0135, -.0030, .0205, -.3150, -.1370, 'bore', edge=0), (1, 0, 0), (-1, 0, 0))
    inside(p.box(-.0144, .0144, -.0150, .0285, FRONT, FRONT + .024, 'bore', edge=0), (0, 0, -1))
    p.box(-.0040, .0040, -.0030, .0205, -.3150, -.1370, 'bore', edge=0)            # nobody sees daylight through it, wherever the bolt is
    p.tube(-.2160, -.2065, .0090, G, y=.0060, n=8, noise=0)                       # end of the barrel in the port
    # the row of bolts; the front ones hold the side rails (handguard)
    hexes(p, (-.2265, -.1270), .0025); hexes(p, (.0085,), .0076, r=.0030)
    # brass deflector behind the port, a lip under it
    p.slab([(-.1385, -.0030), (-.1385, .0190), (-.1270, .0190), (-.1180, .0080), (-.1180, -.0030)], .0160, .0202, S, bevel=.0016).line('R', -.1360, .0150, -.1215, .0100, 3)
    p.box(.0160, .0180, -.0036, -.0008, -.2070, -.1390, S)
    # rail. The light one has two short rails and a milled valley between, the sight channel of quick shooters
    if not light: teeth(p, FRONT + .003, REAR - .003, FOOT, E)
    else:
        teeth(p, -.1870, REAR - .003, FOOT, E); teeth(p, FRONT + .003, -.3300, FOOT, E)
        v = p.box(-.0070, .0070, FOOT - .001, FOOT + .0018, -.3270, -.1900, E, bevel=.0016, noise=.01)
        for i in range(6): v.pocket('T', -.3200 + i * .0215, -.0040, -.3200 + i * .0215 + .0127, .0040)
        for i in range(3):                                                         # windows above the side rail, cut right through
            z = -.3835 + i * .0229; b.hole('RL', z, .0191, z + .0152, .0229); b.hole('RL', z + .0025, .0178, z + .0152, .0254)
        inside(p.box(-.0140, .0140, .0140, .0290, -.3900, -.3180, 'bore', edge=0), (1, 0, 0), (-1, 0, 0))
        p.tube(-.3920, -.3180, .0080, S, y=.0215, n=8, caps=(False, False), noise=0)   # gas tube behind them
    # end plate the stock hangs on: seen every time it is folded
    e = p.box(-.0170, .0170, -.0195, .0310, REAR - .001, .0265, S, bevel=.0045)
    e.frame('K', -.0102, -.0127, .0102, .0229, 1, 3).rect('K', -.0076, -.0102, .0076, .0203, 0).screw('K', 0, .0051, 2).screw('K', -.0127, .0178, 1).screw('K', .0127, .0178, 1)
    # bolt and handle
    p.group('charge', (-.0320, .0172, -.2925))
    k = p.box(-.0100, .0118, -.0010, .0162, -.2050, -.1420, G, bevel=.0030, noise=.02)
    k.rect('R', -.1880, .0025, -.1700, .0051, 0).rect('R', -.1600, -.0010, -.1574, .0165, 1).dot('R', -.1500, .0100, 0).rect('R', -.2057, .0127, -.1420, .0152, 4)
    p.box(-.0110, .0110, .0115, .0168, -.3135, -.2040, S, noise=0)                 # rod
    p.box(-.0240, -.0100, .0122, .0178, -.2990, -.2860, S, noise=0)                # shank
    h = p.slab([(-.3015, .0225), (-.3015, .0140), (-.2975, .0112), (-.2885, .0112), (-.2835, .0140), (-.2835, .0225), (-.2885, .0247), (-.2975, .0247)], -.0420, -.0225, P, bevel=.0024)
    h.grid('TBFK', -1, -1, 1, 1, 2, 1, 3, 'ribs_v').screw('L', -.2925, .0178, 1)
    p.main()

def lower(p, funnel=False):
    b = p.slab([(.0200, -.0185), (.0200, -.0290), (.0090, -.0410), (-.1240, -.0410), (-.2080, -.0410), (-.2130, -.0345), (-.2370, -.0270), (-.2410, -.0185)], -.0150, .0150, P, bevel=.0016, noise=.02)
    b.rect('RL', -.2032, -.0229, -.1270, -.0203, 1)
    # selector marks: safe, one, many
    for sd in 'RL': b.rect(sd, -.0560, -.0255, -.0535, -.0229, 'white').dot(sd, -.0368, -.0216, 'red').dot(sd, -.0267, -.0241, 'red').dot(sd, -.0216, -.0241, 'red').dot(sd, -.0165, -.0241, 'red')
    b.grid('RL', -.0990, -.0381, -.0762, -.0229, 2, 1, 3, 'dots')
    # magazine well: slab sides, slanted mouth, serrated front
    fl = .0030 if funnel else 0
    m = p.slab([(-.1215, -.0290), (-.1215, -.0660), (-.2065, -.0765), (-.2140, -.0690), (-.2115, -.0440), (-.2060, -.0290)], -.0178, .0178, P, bevel=.0022, noise=.02)
    m.hole('B', -.2007, -.0114, -.1270, .0114)
    inside(p.slab([(-.1250, -.0260), (-.1250, -.0664), (-.2030, -.0762), (-.2030, -.0260)], -.0135, .0135, 'bore', edge=0), (0, -1, 0))
    m.frame('RL', -.2032, -.0635, -.1295, -.0356, 1, 3)
    bird(m, 'L', -.1660, -.0500); m.text('R', -.1550, -.0530, '5.56', 3)
    for i in range(6):                                                             # ribs for the off hand
        y = -.0660 + i * .0050; z = -.2136 + (.0019 * max(0, (y + .0690) / .025))
        p.box(-.0140, .0140, y, y + .0026, z - .0024, z + .004, P, noise=0)
    if funnel:
        f = p.slab([(-.1190, -.0630), (-.1160, -.0725), (-.2110, -.0835), (-.2175, -.0755), (-.2140, -.0700)], -.0205, .0205, S, bevel=.0035)
        f.hole('B', -.2032, -.0140, -.1245, .0140); inside(p.slab([(-.1225, -.0660), (-.1225, -.0745), (-.2055, -.0835), (-.2055, -.0760)], -.0150, .0150, 'bore', edge=0), (0, -1, 0))
        f.grid('RL', -.2060, -.0800, -.1200, -.0690, 3, 1, 3, 'ribs_v')
    # guard, wide enough for a glove
    p.slab([(-.1225, -.0600), (-.1225, -.0655), (-.0830, -.0700), (-.0720, -.0620), (-.0705, -.0400), (-.0745, -.0400), (-.0758, -.0600), (-.0840, -.0664), (-.1100, -.0632), (-.1160, -.0560)], -.0055, .0055, P, bevel=.0012, noise=0)
    # controls, the same on both sides but for the bolt catch
    for sx in (1, -1):
        sd = 'R' if sx > 0 else 'L'
        p.pin('x', -.0370, -.0305, .0050, sx * .0145, sx * .0182, S)
        p.slab([(-.0560, -.0262), (-.0545, -.0235), (-.0360, -.0275), (-.0350, -.0330), (-.0400, -.0335)], sx * .0165, sx * (.0215 if sx < 0 else .0200), G, bevel=.0010, noise=0)
        p.slab([(-.1190, -.0290), (-.1190, -.0390), (-.1060, -.0390), (-.1035, -.0350), (-.1060, -.0290)], sx * .0145, sx * .0172, P, bevel=.0010, noise=0)
        p.box(sx * .0150, sx * .0190, -.0372, -.0308, -.1165, -.1085, S, noise=0).grid(sd, -1, -1, 1, 1, 2, 1, 3, 'ribs_v')
        for z, y in ((-.2230, -.0245), (.0085, -.0262)): p.pin('x', z, y, .0040, sx * .0140, sx * .0172, S).dot(sd, z, y, 0)
        p.pin('x', -.0850, -.0262, .0022, sx * .0145, sx * .0158, G, n=6)
    p.slab([(-.1370, -.0225), (-.1370, -.0275), (-.1440, -.0360), (-.1560, -.0360), (-.1560, -.0300), (-.1480, -.0225)], -.0205, -.0165, S, bevel=.0010, noise=0).rect('L', -.1540, -.0340, -.1460, -.0315, 3)
    p.group('trigger', (0, -.0400, -.0935))
    p.slab([(-.0975, -.0390), (-.0900, -.0390), (-.0908, -.0480), (-.0945, -.0555), (-.0995, -.0600), (-.1010, -.0585), (-.0975, -.0520)], -.0030, .0030, G, bevel=.0008, noise=0)
    p.main()

def base(id, light):
    p = g.part(id, 'Base'); upper(p, light); lower(p, light)
    p.socket('optic', (0, TOP, -.1130)).socket('rear_sight', (0, TOP, .0040)).socket('mag', (0, -.0190, MAGZ)).socket('grip', (0, -.0406, -.0500), TILT)
    p.socket('stock', (0, 0, .0265)).socket('barrel', (0, 0, FRONT)).socket('handguard', (0, 0, HG))
    p.hand('support', 'underhand', (0, -.004, -.330), UNDER)
base('Condor_Base_Full_Rail', False)
base('Condor_Base_Light_Funnel', True)


# ------------------------------------------------------------------ side and lower rails: everything under the front half of the upper
def side_rail(p, z0, z1, sides=(1, -1), y=0):
    for sx in sides:
        b = p.box(sx * .0160, sx * .0192, y - .0098, y + .0098, z0 - .004, z1 + .004, P, bevel=.0012, noise=0)
        teeth(p, z0, z1, sx * .0192, P, 'R' if sx > 0 else 'L', x=y, w=.0190, foot=True)
def chin(p, z0, z1, rail=True, r0=None):
    """the lower rail and the block that carries it; its front is cut back"""
    b = p.slab([(z1, -.0180), (z1 - .008, -.0282), (z0 + .004, -.0282), (z0, -.0240), (z0, -.0180)], -.0152, .0152, E, bevel=.0020, noise=.012)
    if rail: teeth(p, r0 if r0 is not None else z0 + .005, z1 - .011, -.0282, P, 'B')
    return b
p = g.part('Condor_Handguard_Standard_Rail', 'Handguards', ['handguard'])
c = chin(p, -.1470, 0); side_rail(p, -.1400, -.0610)
hexes(p, (-.0330,), 0, r=.0036); c.rect('RL', -.0320, -.0254, -.0140, -.0229, 1)
p.socket('underbarrel', (0, -.0345, -.0930)).socket('rail_side', (.0255, 0, -.0980), SIDEQ).hand('support', 'underhand', (0, -.005, -.0800), UNDER)

p = g.part('Condor_Handguard_Extended_Rail', 'Handguards', ['handguard'])
c = chin(p, -.1500, 0, False); side_rail(p, -.1400, -.0610); hexes(p, (-.0330, -.0500), 0, r=.0036)
for sx in (1, -1):                                                                 # two cheeks run on past the gas block, open on top so the sight can stand up
    s = p.slab([(-.1450, -.0190), (-.1450, .0150), (-.2380, .0150), (-.2480, .0060), (-.2480, -.0190)], sx * .0148, sx * .0190, E, bevel=.0012, noise=.012)
    for i in range(3): z = -.1575 - i * .0290; s.pocket('RL', z - .0203, -.0051, z, .0025)
    hexes(p, (), 0); p.pin('x', -.1530, .0100, .0026, sx * .0185, sx * .0200, S, n=6)
f = p.slab([(-.1450, -.0180), (-.1450, -.0282), (-.2420, -.0282), (-.2480, -.0230), (-.2480, -.0180)], -.0190, .0190, E, bevel=.0020, noise=.012)
teeth(p, -.2400, -.0110, -.0282, P, 'B')
p.socket('underbarrel', (0, -.0345, -.1480)).socket('rail_side', (.0255, 0, -.1020), SIDEQ).hand('support', 'underhand', (0, -.005, -.1150), UNDER)

p = g.part('Condor_Handguard_Grip_Panels', 'Handguards', ['handguard'])
for sx in (1, -1):
    s = p.slab([(-.0060, -.0130), (-.0060, .0050), (-.0140, .0085), (-.0950, .0085), (-.1010, .0050), (-.1010, -.0130)], sx * .0160, sx * .0215, P, bevel=.0026, noise=.02)
    s.grid('RL', -.0940, -.0102, -.0127, .0076, 2, 1, 3, 'diamond').frame('RL', -.0965, -.0127, -.0102, .0102, 1, 3)
u = p.slab([(-.0020, -.0175), (-.0050, -.0300), (-.0230, -.0335), (-.0290, -.0315), (-.0480, -.0335), (-.0540, -.0315), (-.0730, -.0335), (-.0790, -.0315), (-.0960, -.0345), (-.1010, -.0300), (-.1010, -.0175)], -.0195, .0195, P, bevel=.0050, noise=.02)
u.grid('B', -.0950, -.0140, -.0080, .0140, 2, 1, 3, 'diamond')
chin(p, -.1470, -.0980, True, -.1440); side_rail(p, -.1420, -.1160)
p.socket('underbarrel', (0, -.0345, -.1230)).socket('rail_side', (.0255, 0, -.1290), SIDEQ).hand('support', 'underhand', (0, -.005, -.0600), UNDER)


# ------------------------------------------------------------------ barrels. z=0 is the front of the upper
def barrel(id, L, gas, r=.0092, kind=''):
    p = g.part(id, 'Barrels', ['barrel']); a, b = -gas, -gas - .034
    if kind == 'fluted':
        p.lathe([(.018, r + .0012), (b - .010, r + .0012), (b - .014, r)], K, noise=.02)
        st = lambda k: [((r if i % 4 < 2 else r - .0022) * math.cos((i + .5) * math.pi / 12) * k, (r if i % 4 < 2 else r - .0022) * math.sin((i + .5) * math.pi / 12) * k) for i in range(24)]
        p.loft([(b - .014, st(1)), (-L + .030, st(.94))], K, noise=0); p.lathe([(-L + .030, r), (-L + .014, r), (-L + .012, .0064), (-L, .0064)], K, noise=.02)
    elif kind == 'heavy':
        pr = [(.018, r)]; z = b - .010
        while z > -L + .040: pr += [(z, r), (z, r - .0022), (z - .0070, r - .0022), (z - .0070, r)]; z -= .0205
        p.lathe(pr + [(-L + .016, r), (-L + .012, .0064), (-L, .0064)], K, n=10, noise=.02)
    else:
        p.lathe([(.018, r), (b - .006, r), (b - .010, r - .0014), (-L + .022, r - .0014), (-L + .020, r), (-L + .014, r), (-L + .012, .0064), (-L, .0064)], K, noise=.02)
    p.tube(-L - .0004, -L + .001, .0030, 'bore', n=8)
    # gas tube over the barrel, block, tower for the sight, regulator with its little lever
    p.tube(.018, a - .002, .0058, S, y=.0190, n=8)
    s = p.slab([(a, -.0125), (a, .0255), (a - .004, .0345), (b + .002, .0345), (b, .0300), (b, .0140), (b + .009, .0100), (b + .009, -.0125)], -.0118, .0118, S, bevel=.0022)
    s.frame('RL', b + .0127, -.0076, a - .0050, .0076, 1, 3).pocket('RL', b + .0102, .0203, a - .0076, .0254)
    s.screw('RL', a - .0125, 0, 1)
    p.pin('x', b + .0120, -.0090, .0030, -.0130, .0130, G, n=6)
    teeth(p, b + .002, a - .002, .0340, S, pitch=.0100)
    p.lathe([(b + .003, .0062), (b - .003, .0062), (b - .003, .0075), (b - .009, .0075), (b - .011, .0050)], G, y=.0200, n=8, noise=0)
    p.slab([(b - .0085, .0200), (b - .0085, .0315), (b - .0045, .0315), (b - .0035, .0200)], -.0022, .0022, S, noise=0)
    p.box(-.0045, .0045, -.0190, -.0110, b + .012, a - .008, S, bevel=.0012)           # sling ear
    p.pin('x', (a + b) / 2 + .003, -.0160, .0022, -.0052, .0052, G, n=6)
    z = (a + b) / 2
    p.socket('muzzle', (0, 0, -L)).socket('front_sight', (0, TOP, z)).irons(front=(0, TOP + .0310, z - .002))
    return p
barrel('Condor_Barrel_CQC_10', .0880, .0120)
barrel('Condor_Barrel_Standard_14', .1650, .0240)
barrel('Condor_Barrel_Heavy_16', .2150, .0240, r=.0112, kind='heavy')
barrel('Condor_Barrel_Long_18', .2650, .0400, r=.0100, kind='fluted')


# ------------------------------------------------------------------ muzzles
def ring(p, prof, mat, n=12, **k): return p.lathe(prof, mat, n=n, **k)
p = g.part('Condor_Muzzle_Prong_Hider', 'Muzzles', ['muzzle'])
ring(p, [(.0125, .0088), (.0100, .0105), (-.0060, .0105), (-.0070, .0095), (-.0100, .0095), (-.0110, .0110), (-.0200, .0110), (-.0230, .0098)], S, n=10, noise=0).rect('RL', -.002, -.0051, .0051, .0051, 1)
for k in range(3):
    a0 = math.pi / 2 + k * 2 * math.pi / 3; A = [a0 - .62, a0 - .22, a0 + .22, a0 + .62]
    q = lambda R, r: [(R * math.cos(a), R * math.sin(a)) for a in A] + [(r * math.cos(a), r * math.sin(a)) for a in A[::-1]]
    p.loft([(-.0225, q(.0108, .0062)), (-.0540, q(.0112, .0070)), (-.0590, q(.0102, .0078))], S, noise=0)
p.tube(-.0245, -.0225, .0070, 'bore', n=8)

p = g.part('Condor_Muzzle_Brake', 'Muzzles', ['muzzle'])
ring(p, [(.0125, .0090), (.0100, .0110), (-.0070, .0110), (-.0080, .0070), (-.0680, .0070)], S, noise=0)
def plate(z0, z1, w=.0168, h=.0118): return p.box(-w, w, -h, h, z0, z1, S, bevel=.0042, noise=0)
plate(-.0150, -.0085, .0140, .0112); [plate(z - .0055, z) for z in (-.0235, -.0375, -.0515)]; plate(-.0730, -.0655, .0150, .0112).rect('F', -.0038, -.0038, .0038, .0038, 'bore')
for sx in (1, -1): p.box(sx * .0030, sx * .0062, .0060, .0104, -.0660, -.0140, S, noise=0)

p = g.part('Condor_Muzzle_Suppressor', 'Muzzles', ['muzzle'])
b = ring(p, [(.0140, .0100), (.0120, .0135), (-.0020, .0135), (-.0040, .0170), (-.0180, .0170), (-.0200, .0192), (-.0420, .0192), (-.0440, .0180), (-.0480, .0180), (-.0500, .0192), (-.1560, .0192), (-.1580, .0180), (-.1620, .0180), (-.1640, .0192), (-.1760, .0192), (-.1800, .0165)], P, n=8, noise=.01)
b.grid('*', -.0180, -1, -.0040, 1, 2, 1, 3, 'ribs_v').text('L', -.0980, -.0064, '5.56', 3).text('R', -.0980, -.0064, '5.56', 3)
bird(b, 'L', -.1250, 0, 3); b.rect('F', -.0064, -.0064, .0064, .0064, 1).rect('F', -.0038, -.0038, .0038, .0038, 'bore')
p.box(.0120, .0162, -.0040, .0040, -.0020, .0100, G, bevel=.0010, noise=0)


# ------------------------------------------------------------------ magazines. y=0 is the top of the well
def magazine(id, H, mat, curve=1.45, win=False, wide=False, rounds='', plate=P, w=.0112):
    p = g.part(id, 'Mags', ['mag']); off = lambda d: -curve * max(0, d - .050) ** 2
    D = [0, .050, .050 + (H - .05) * .33, .050 + (H - .05) * .66, H]
    if wide: D = [0, .050, .066]
    f = [(-.0320 + off(d), -d) for d in D]; k = [(.0295 + off(d), -d) for d in D]
    b = p.slab(f + k[::-1], -w, w, mat, bevel=.0022, noise=.012)
    def window(img, U, V, s):
        """a strip one sees the rounds through; it follows the curve"""
        d = -V; c = U + curve * np.maximum(0, d - .050) ** 2; q = (d > .062) & (d < H - .030) & (np.abs(c - .0040) < PX); img[q] = (16, 24, 30)
        r = q & (((d - .066) / PX).astype(int) % 2 == 0); img[r] = MAT['brass'][2]; img[r & (c > .0040)] = MAT['brass'][3]
    if win: b.paint(window, 'R').paint(window, 'L')
    elif not wide:                                                                 # two pressed ribs on each side
        for a in (-.0190, .0135):
            R = [.056, .050 + (H - .05) * .33, .050 + (H - .05) * .66, H - .010]
            for sx in (1, -1):
                o = p.slab([(a + off(d), -d) for d in R] + [(a + .0045 + off(d), -d) for d in R[::-1]], sx * (w - .0004), sx * (w + .0011), mat, noise=0, edge=0); o.rect('RL', -1, -1, 1, 1, 3)
                o.faces = [f for f in o.faces if f.n[0] * sx > -.9]
    if win:
        for i in range(4): b.rect('RL', -.0350 - i * .0035, -.140 - i * .0080, .0040 - i * .0045, -.1375 - i * .0080, 1)
    b.text('R', .0085 + off(.082), -.0880, rounds, 3).text('L', -.0110 + off(.082), -.0880, rounds, 3) if not (wide or win) else None
    # lips and the first round
    for sx in (1, -1): p.box(sx * .0050, sx * .0100, -.001, .0045, -.0260, .0270, mat, noise=0)
    p.lathe([(-.0290, .0012), (-.0200, .0030), (-.0170, .0044), (.0230, .0047)], 'brass', y=.0042, n=6, noise=0)
    if wide:                                                                       # four columns: shoulders, then a casket
        c = p.slab([(-.0330, -.0600), (.0310, -.0600), (.0300, -.0720), (.0255, -.1200), (.0130, -H), (-.0540, -H + .012), (-.0400, -.1200), (-.0340, -.0720)], -.0218, .0218, mat, bevel=.0070, noise=.02)
        for i in range(5): c.rect('RL', -.0290 - .0034 * i, -.0980 - i * .0178, .0215 - .0028 * i, -.0955 - i * .0178, 1).rect('RL', -.0290 - .0034 * i, -.1005 - i * .0178, .0215 - .0028 * i, -.0980 - i * .0178, 3)
        c.text('R', .0030, -.0860, rounds, 3).text('L', -.0080, -.0860, rounds, 3)
        z0, z1, w = -.0560, .0130, .0218
    else: z0, z1 = f[-1][0], k[-1][0]
    s = .30 if not wide else .17                                                   # floor plate, square to the end of the curve
    y0 = -H + (0 if not wide else .0115)
    if H < .15: s = .12
    p.slab([(z0 - .0040, y0 + s * .0 - .0100 + .0040), (z0 - .0010, y0 + .0060), (z1 + .0010, -H + .0060 if not wide else -H + .003), (z1 + .0035, -H - .0045), (z1 + .0010, -H - .0085), (z0 - .0010, y0 - .0110)], -w - .0022, w + .0022, plate, bevel=.0018, noise=0).rect('RL', z0 + .006, y0 - .0045, z1 - .006, y0 - .0020, 3)
    return p
magazine('Condor_Mag_Steel_30', .182, S, rounds='30')
magazine('Condor_Mag_Steel_20', .122, S, rounds='20')
magazine('Condor_Mag_Window_30', .182, E, win=True)
magazine('Condor_Mag_Quad60', .200, P, wide=True, rounds='60')


# ------------------------------------------------------------------ grips. The socket leans them back
def grip(id):
    p = g.part(id, 'Grips', ['grip']); p.hand('primary', 'pistol_grip', (0, -.0508, .0038), (0, .70711, 0, .70711)); return p
p = grip('Condor_Grip_Standard')
b = p.slab([(-.0225, .0080), (-.0215, -.0120), (-.0165, -.0260), (-.0190, -.0310), (-.0160, -.0480), (-.0185, -.0530), (-.0165, -.0990), (.0200, -.1040), (.0215, -.0700), (.0170, -.0350), (.0190, -.0120), (.0290, -.0020), (.0290, .0080)], -.0128, .0128, P, bevel=.0042, noise=.02)
b.frame('RL', -.0127, -.0914, .0152, -.0229, 1, 3).grid('RL', -.0102, -.0889, .0127, -.0254, 2, 1, 3, 'diamond').grid('KF', -.0102, -.0950, .0102, -.0300, 2, 1, 3, 'ribs_u')
p.slab([(-.0185, -.0985), (.0215, -.1035), (.0215, -.1085), (-.0175, -.1035)], -.0138, .0138, 'rubber', bevel=.0014, noise=0)
p = grip('Condor_Grip_Ergo')
b = p.slab([(-.0225, .0080), (-.0215, -.0100), (-.0170, -.0230), (-.0215, -.0330), (-.0180, -.0430), (-.0215, -.0520), (-.0180, -.0620), (-.0205, -.0720), (-.0170, -.1000), (.0215, -.1060), (.0245, -.0780), (.0215, -.0420), (.0185, -.0200), (.0260, -.0080), (.0400, -.0040), (.0400, .0020), (.0260, .0080)], -.0136, .0136, 'rubber', bevel=.0048, noise=.02)
b.grid('RL', -.0127, -.0965, .0178, -.0203, 3, 1, 3, 'dots').grid('K', -.0102, -.1000, .0102, -.0200, 2, 1, 3, 'ribs_u')
p.slab([(-.0190, -.0995), (.0225, -.1058), (.0225, -.1108), (-.0180, -.1045)], -.0146, .0146, P, bevel=.0014, noise=0).screw('B', 0, 0, 1)
p = grip('Condor_Grip_Precision')
b = p.slab([(-.0225, .0080), (-.0200, -.0140), (-.0140, -.0300), (-.0150, -.0920), (.0250, -.0960), (.0270, -.0600), (.0200, -.0300), (.0200, -.0100), (.0320, -.0010), (.0320, .0080)], -.0140, .0140, P, bevel=.0046, noise=.02)
b.grid('RL', -.0090, -.0860, .0190, -.0254, 2, 1, 3, 'diamond').grid('K', -.0102, -.0900, .0102, -.0250, 2, 1, 3, 'ribs_u')
p.slab([(-.0240, -.0880), (-.0240, -.0945), (.0270, -.0995), (.0290, -.0930), (.0100, -.0900)], -.0205, .0205, P, bevel=.0030, noise=.02).grid('T', -1, -1, 1, 1, 2, 1, 3, 'dots')  # shelf
for sx in (1, -1): p.pin('x', .0060, -.0935, .0032, sx * .0195, sx * .0216, S, n=6).dot('RL', .0060, -.0935, 0)


# ------------------------------------------------------------------ stocks. z=0 is the end plate
def hinge(p):
    """block and pin on the left, where it swings; catch on the right"""
    b = p.box(-.0168, .0168, -.0190, .0290, -.0004, .0165, S, bevel=.0040); b.rect('RL', .0051, -.0140, .0076, .0229, 1).frame('K', -.0114, -.0127, .0114, .0229, 1, 3).pocket('K', -.0051, -.0025, .0051, .0127).screw('K', 0, .0178, 1).screw('K', 0, -.0076, 1).screw('R', .0114, .0127, 1).screw('R', .0114, -.0076, 1)
    for y0, y1 in ((-.0185, -.0070), (-.0060, .0150), (.0160, .0275)): p.pin('y', .0080, -.0190, .0052, y0, y1, S, noise=0)
    p.box(.0160, .0196, -.0030, .0070, .0025, .0125, G, bevel=.0012, noise=0).grid('R', -1, -1, 1, 1, 2, 1, 3, 'ribs_v')
def boot(id, out, up=0, fold=False):
    """out: how far it is drawn. up: the cheek piece"""
    p = g.part(id, 'Stocks', ['stock']); hinge(p); i0 = len(p.solids); q = .0190 + out
    n = p.slab([(.0160, .0245), (q + .03, .0245), (q + .03, -.0180), (.0230, -.0180), (.0160, -.0120)], -.0142, .0142, P, bevel=.0024, noise=.02)     # what slides
    n.frame('F', -.0102, -.0102, .0102, .0203, 1, 3).pocket('F', -.0051, -.0025, .0051, .0127)
    for i in range(5): n.rect('RL', .0205 + i * .0076, -.0127, .0230 + i * .0076, -.0076, 0)
    o = [(0, .0262), (.1580, .0262), (.1640, .0225), (.1640, -.1060), (.1580, -.1120), (.1080, -.1120), (.0985, -.1050), (.0940, -.0900), (.1030, -.0660), (.0960, -.0480), (.0800, -.0350), (.0360, -.0350), (.0290, -.0230), (0, -.0230)]
    s = p.slab([(z + q, y) for z, y in o], -.0172, .0172, E, bevel=.0032, noise=.014)
    s.rect('RL', q + .0100, -.0200, q + .0125, .0230, 1).rect('RL', q + .0290, -.0229, q + .0760, -.0203, 1)
    for i in range(4): s.pocket('RL', q + .0330 + i * .0102, -.0102, q + .0385 + i * .0102, .0025)
    s.pocket('RL', q + .1400, -.0025, q + .1500, .0127).screw('RL', q + .0850, .0080, 1).screw('RL', q + .1480, -.0940, 1)
    # the foot is wider than the shaft: a plate on each side with a step round it
    a = [(.0880, -.0140), (.1580, -.0140), (.1580, -.1010), (.1545, -.1050), (.1120, -.1050), (.1035, -.1000), (.1000, -.0900), (.1085, -.0660), (.1010, -.0440), (.0880, -.0310)]
    f = p.slab([(z + q, y) for z, y in a], -.0196, .0196, E, bevel=.0022, noise=.014)
    f.pocket('RL', q + .1420, -.0400, q + .1475, -.0229, 0).text('L', q + .1140, -.0300, 'S2', 1)
    for i in range(4): f.rect('RL', q + .1170, -.0640 - i * .0089, q + .1500, -.0610 - i * .0089, 1).rect('RL', q + .1170, -.0665 - i * .0089, q + .1500, -.0640 - i * .0089, 3)
    # cheek piece on its two posts, wheel on the left
    c0, c1, y = q + .0200, q + .1420, .0262 + up
    if up: [p.box(-.0070, .0070, .0250, y + .002, q + z, q + z + .012, G, noise=0) for z in (.0420, .1100)]
    c = p.slab([(c0, y), (c0 + .004, y + .0085), (c0 + .014, y + .0120), (c1 - .010, y + .0120), (c1, y + .0070), (c1, y)], -.0160, .0160, P, bevel=.0045, noise=.02)
    c.grid('T', c0 + .018, -.0089, c1 - .012, .0089, 3, 1, 3, 'dots')
    for sx in (1, -1): p.slab([(q + .0500, .0140), (q + .0500, y + .002), (q + .0700, y + .002), (q + .0700, .0140), (q + .0660, .0100), (q + .0540, .0100)], sx * .0165, sx * .0186, P, bevel=.0008, noise=0)
    p.pin('x', q + .0600, .0165, .0052, -.0225, -.0180, S, n=8).screw('L', q + .0600, .0165, 1)
    # length catch under the shaft, sling loop, rubber
    p.slab([(q + .0400, -.0340), (q + .0400, -.0385), (q + .0640, -.0400), (q + .0700, -.0340)], -.0070, .0070, S, bevel=.0010, noise=0).grid('B', -1, -1, 1, 1, 2, 1, 3, 'ribs_v')
    r = p.slab([(q + .1630, .0290), (q + .1760, .0290), (q + .1800, .0240), (q + .1800, -.0800), (q + .1740, -.1110), (q + .1690, -.1150), (q + .1630, -.1150)], -.0186, .0186, 'rubber', bevel=.0024, noise=.01)
    r.grid('K', -.0152, -.1080, .0152, .0254, 3, 0, 3, 'ribs_u').rect('RL', q + .1660, -.1120, q + .1680, .0270, 0)
    if fold: turn180(p, i0, -.0205, .0080)
    return p
boot('Condor_Stock_Boot_Extended', .0360)
boot('Condor_Stock_Boot_High_Cheek', .0360, up=.0130)
boot('Condor_Stock_Boot_Compact', .0040)
boot('Condor_Stock_Boot_Folded', .0040, fold=True)

p = g.part('Condor_Stock_Fixed_Marksman', 'Stocks', ['stock'])                      # solid beam, open belly, comb and pad on wheels
hinge(p)
b = p.slab([(.0160, .0262), (.2000, .0262), (.2050, .0220), (.2050, -.0180), (.0700, -.0180), (.0560, -.0260), (.0220, -.0220), (.0160, -.0170)], -.0172, .0172, E, bevel=.0032, noise=.014)
b.rect('RL', .0305, -.0200, .0330, .0230, 1); [b.pocket('RL', .0432 + i * .0178, -.0051, .0559 + i * .0178, .0051) for i in range(4)]
p.slab([(.0560, -.0240), (.0760, -.0160), (.1850, -.0800), (.1850, -.0990)], -.0130, .0130, E, edge=0, noise=0)
q = p.slab([(.1700, -.0150), (.2050, -.0150), (.2050, -.1060), (.1990, -.1120), (.1500, -.1120), (.1500, -.1000), (.1740, -.0940), (.1760, -.0300)], -.0186, .0186, E, bevel=.0030, noise=.014)
q.screw('RL', .1900, -.0400, 1).screw('RL', .1900, -.0850, 1); teeth(p, .1530, .1960, -.1115, P, 'B', w=.0180)
for z in (.0850, .1500): p.box(-.0060, .0060, .0240, .0400, z, z + .012, G, noise=0)
c = p.slab([(.0560, .0360), (.0600, .0450), (.0700, .0490), (.1780, .0490), (.1860, .0440), (.1860, .0360)], -.0165, .0165, P, bevel=.0050, noise=.02); c.grid('T', .0720, -.0089, .1760, .0089, 3, 1, 3, 'dots')
for z in (.0910, .1560): p.pin('x', z, .0190, .0062, -.0222, -.0160, S, n=10).grid('T', -1, -1, 1, 1, 2, 1, 3, 'ribs_v').screw('L', z, .0190, 1)
for y in (.0060, -.0850): p.pin('x', .2120, y, .0052, -.0200, .0200, S, n=8)
p.box(-.0060, .0060, -.0950, .0160, .2040, .2160, G, noise=0)
r = p.slab([(.2140, .0310), (.2260, .0310), (.2330, .0250), (.2330, -.0850), (.2270, -.1130), (.2140, -.1190)], -.0190, .0190, 'rubber', bevel=.0026, noise=.01); r.grid('K', -.0152, -.1100, .0152, .0254, 3, 0, 3, 'ribs_u').rect('RL', .2175, -.1160, .2195, .0290, 0)


# ------------------------------------------------------------------ sights. Origin: top of the rail
def clamp(p, z0, z1):
    p.box(-.0125, .0125, -.0010, .0050, z0, z1, S, bevel=.0014, noise=0); [p.box(sx * .0100, sx * .0140, -.0060, .0020, z0 + .001, z1 - .001, S, bevel=.0010, noise=0) for sx in (1, -1)]
    p.pin('x', (z0 + z1) / 2, -.0020, .0030, .0135, .0168, G, n=6)
def U(p, z0, z1, w, t, y0, y1, bridge, mat=S, inn=0):
    """two ears and the bridge between them"""
    q = [(-w, y0), (w, y0), (w - .0012, y1 - .002), (w - .003, y1), (w - t, y1 - .001), (w - t - inn, bridge), (-w + t + inn, bridge), (-w + t, y1 - .001), (-w + .003, y1), (-w + .0012, y1 - .002)]
    return p.loft([(z0, q), (z1, q)], mat, noise=0)
def rear(id, up, drum):
    p = g.part(id, 'Sights', ['rear_sight']); clamp(p, -.0120, .0120)
    for sx in (1, -1): p.box(sx * .0088, sx * .0118, .0040, .0100, -.0070, .0030, S, bevel=.0008, noise=0)
    p.pin('x', -.0020, .0075, .0024, -.0140, .0140, G, n=6)
    if up:
        U(p, -.0040, 0, .0115, .0030, .0060, .0385, .0180)
        o = p.box(-.0076, .0076, .0170, .0370, -.0010, .0020, K, bevel=.0030, noise=0); o.hole('FK', -.0025, .0275, .0025, .0326)
        if drum: p.pin('x', .0005, .0215, .0060, .0100, .0165, G, n=10).grid('TB', -1, -1, 1, 1, 2, 1, 3, 'ribs_v').dot('R', .0005, .0265, 'white'); 
        else: p.pin('x', -.0020, .0215, .0030, -.0128, .0128, G, n=6)
        p.irons(rear=(0, .0300, .0010), kind='ring')
    else:
        p.box(-.0112, .0112, .0078, .0118, -.0330, -.0030, S, bevel=.0010, noise=0).pocket('T', -.0300, -.0051, -.0127, .0051)
        if drum: p.pin('x', -.0200, .0098, .0055, .0100, .0165, G, n=10).grid('TB', -1, -1, 1, 1, 2, 1, 3, 'ribs_v')
def front(id, up, hood):
    p = g.part(id, 'FrontSights', ['front_sight']); clamp(p, -.0130, .0110)
    for sx in (1, -1): p.box(sx * .0086, sx * .0116, .0040, .0100, -.0070, .0030, S, bevel=.0008, noise=0)
    p.pin('x', -.0020, .0075, .0024, -.0138, .0138, G, n=6)
    if up:
        if hood:                                                                   # a ring round the post
            U(p, -.0040, 0, .0085, .0024, .0060, .0230, .0190); n = 10
            for i in range(n):
                a, b = (i * 2 * math.pi / n - math.pi / 2 for i in (i - .02, i + 1.02)); q = lambda r, t: (r * math.cos(t), .0305 + r * math.sin(t))
                p.loft([(z, [q(.0112, a), q(.0112, b), q(.0092, b), q(.0092, a)]) for z in (-.0055, .0015)], S, caps=(True, True), noise=0)
        else: U(p, -.0040, 0, .0110, .0026, .0060, .0390, .0180, inn=.002)
        p.box(-.0011, .0011, .0170, .0310, -.0031, -.0009, K, noise=0).rect('K', -1, .0290, 1, .0310, 'white'); p.pin('y', -.0020, 0, .0032, .0170, .0205, G, n=6)
        p.irons(front=(0, .0310, -.0020))
    else:
        p.box(-.0108, .0108, .0078, .0118, -.0010, .0290, S, bevel=.0010, noise=0).pocket('T', .0080, -.0051, .0260, .0051)
for d, n in ((False, 'Condor_Sight_Flip_Rear'), (True, 'Condor_Sight_Diopter_Flip_Rear')): rear(n, True, d); rear(n + '_Folded', False, d)
for h, n in ((False, 'Condor_FrontSight_Front_Flip'), (True, 'Condor_FrontSight_Hooded_Front_Flip')): front(n, True, h); front(n + '_Folded', False, h)


# ------------------------------------------------------------------ from the other rifles, with our own beside them
g.use_all()
g.borrow('ar', 'AR_Mag_Drum50', 'Condor_Mag_Drum50', shift=(0, -.0060, 0))
g.borrow('ar', 'AR_Muzzle_Compensator', 'Condor_Muzzle_Compensator', shift=(0, 0, .0115)); g.borrow('ar', 'AR_Muzzle_Birdcage', 'Condor_Muzzle_Birdcage', shift=(0, 0, .0115)); g.borrow('br', 'BR_Muzzle_Linear_Comp', 'Condor_Muzzle_Linear_Comp')
g.borrow('ar', 'AR_Underbarrel_GL', 'Condor_Underbarrel_GL')
for i in ('Bipod_Grip', 'Bipod_Rail', 'Bipod_Rail_Folded', 'Bipod_Sporting_Rail', 'Bipod_Sporting_Rail_Folded'): g.borrow('br', 'BR_' + i, 'Condor_' + i)
g.borrow('ar', 'AR_Grip_Classic', 'Condor_Grip_Classic')
g.borrow('br', 'BR_Stock_Skeleton', 'Condor_Stock_Skeleton')

A = lambda **k: dict(k)
SI = dict(rear_sight='Condor_Sight_Flip_Rear', front_sight='Condor_FrontSight_Front_Flip')
g.preset('Condor_Standard', 'Condor_Base_Full_Rail', dict(SI, barrel='Condor_Barrel_Standard_14', handguard='Condor_Handguard_Standard_Rail', muzzle='Condor_Muzzle_Prong_Hider', mag='Condor_Mag_Steel_30',
         grip='Condor_Grip_Standard', stock='Condor_Stock_Boot_Extended', optic='Optic_Holo', underbarrel='Foregrip_Vertical_Grip'))
g.preset('Condor_Close_Quarters', 'Condor_Base_Light_Funnel', dict(SI, barrel='Condor_Barrel_CQC_10', handguard='Condor_Handguard_Grip_Panels', muzzle='Condor_Muzzle_Brake', mag='Condor_Mag_Window_30',
         grip='Condor_Grip_Ergo', stock='Condor_Stock_Boot_Compact', optic='Optic_Red_Dot', underbarrel='Foregrip_Handstop'))
g.preset('Condor_Marksman', 'Condor_Base_Full_Rail', dict(barrel='Condor_Barrel_Long_18', handguard='Condor_Handguard_Extended_Rail', muzzle='Condor_Muzzle_Compensator', mag='Condor_Mag_Steel_20',
         grip='Condor_Grip_Precision', stock='Condor_Stock_Fixed_Marksman', optic='Optic_LPVO', optic_offset='OffsetOptic_Offset_Dot_45', underbarrel='Condor_Bipod_Rail'))
g.preset('Condor_Night_Watch', 'Condor_Base_Full_Rail', dict(rear_sight='Condor_Sight_Diopter_Flip_Rear', front_sight='Condor_FrontSight_Hooded_Front_Flip', barrel='Condor_Barrel_Standard_14', handguard='Condor_Handguard_Extended_Rail', muzzle='Condor_Muzzle_Suppressor', mag='Condor_Mag_Window_30',
         grip='Condor_Grip_Ergo', stock='Condor_Stock_Boot_Compact', optic='Optic_Red_Dot', magnifier='Magnifier_Flip_3x', underbarrel='Foregrip_Angled_Grip'), 'od')
g.preset('Condor_Support', 'Condor_Base_Full_Rail', dict(SI, barrel='Condor_Barrel_Heavy_16', handguard='Condor_Handguard_Extended_Rail', muzzle='Condor_Muzzle_Linear_Comp', mag='Condor_Mag_Quad60',
         grip='Condor_Grip_Standard', stock='Condor_Stock_Boot_High_Cheek', optic='Optic_Prism_4x', underbarrel='Condor_Bipod_Grip'))
g.preset('Condor_Grenadier', 'Condor_Base_Full_Rail', dict(SI, barrel='Condor_Barrel_Standard_14', handguard='Condor_Handguard_Standard_Rail', muzzle='Condor_Muzzle_Birdcage', mag='Condor_Mag_Steel_30',
         grip='Condor_Grip_Standard', stock='Condor_Stock_Boot_Folded', underbarrel='Condor_Underbarrel_GL'))

if __name__ == '__main__': g.build()
