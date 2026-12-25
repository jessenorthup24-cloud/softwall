#!/usr/bin/env python3
"""WSP-30 Hush: a very short .300 on a machined flat-top receiver. The fat can starts inside the handguard, the stock runs on two rods along the receiver.
Coordinates are those of the carbine (AR_Base_NoFSB): grip, magazine and charging handle sit where its hand poses expect them."""
import math, sys
import numpy as np
from kit import Gun, Part, PX, MAT

g = Gun('hush', 'Hush', 'Hush_')
RAIL = .0229          # foot of the rail
TOPY = .0292          # top of its teeth, where optics land
BUTT = .0226          # back plate: origin of every stock
HG = -.1850           # front of the receiver: origin of every handguard
HGL = .1600           # length of a handguard
MUZ = -.3520          # end of the bare barrel
CAN = .0196           # radius of the suppressor
# Parts of the furniture that stay dark under every finish (rods, buffer tube, magazines) are 'dull': the shader leaves those alone and dims them, so their paint is brighter
for k in ('poly', 'steel', 'grey', 'rubber', 'bore'): MAT[k + '_d'] = [tuple(min(255, round(c * 1.17)) for c in t) for t in MAT[k]]
MAT['bright_d'] = [(74, 79, 88), (104, 110, 120), (140, 147, 158), (176, 183, 194), (208, 214, 224)]      # the trigger: has to read against the receiver
DARK = dict(cls='dull')


# ------------------------------------------------------------------ shapes the kit does not have
def ring(r, n, turn=.5, x=0, y=0): return [(x + r * math.cos((i + turn) * 2 * math.pi / n), y + r * math.sin((i + turn) * 2 * math.pi / n)) for i in range(n)]
def shell(p, z0, z1, out, inn, mat, inmat='bore', **k):
    """a tube with a wall: outline and hole have the same number of corners, counter-clockwise seen from behind. -> outside (with both rims), inside"""
    n = len(out); A, B = [], []
    for i in range(n):
        j = (i + 1) % n; a, b, c, d = out[i], out[j], inn[i], inn[j]
        A.append([[*a, z0], [*b, z0], [*b, z1], [*a, z1]]); B.append([[*d, z0], [*c, z0], [*c, z1], [*d, z1]])
        A.append([[*a, z0], [*c, z0], [*d, z0], [*b, z0]]); A.append([[*a, z1], [*b, z1], [*d, z1], [*c, z1]])
    return p._solid(A, mat, **k), p._solid(B, inmat, noise=0, edge=0, cls='dull')
def bore(p, z, ro, ri, deep, mat, n=12, rb=None, out=None, **k):
    """front end of a muzzle part: a rim and a real hole behind it, with a smaller dark hole at its bottom"""
    O, I = out or ring(ro, n), ring(ri, n); R, H = [], []
    for i in range(n):
        j = (i + 1) % n
        R.append([[*O[i], z], [*I[i], z], [*I[j], z], [*O[j], z]]); H.append([[*I[j], z], [*I[i], z], [*I[i], z + deep], [*I[j], z + deep]])
    s = p._solid(R, mat, noise=0, edge=0, **k); p._solid(H, 'bore_d', noise=0, edge=0, cls='dull')
    b = p._solid([[[*q, z + deep] for q in I[::-1]]], 'poly', noise=0, edge=0, cls='dull')
    rb = rb or ri * .55; b.paint(lambda img, U, V, f: img.__setitem__(np.hypot(U, V) < rb, MAT['bore'][0])); return s
def wide(p, y0, y1, secs, mat, bevel=.0008, x=0, **k):
    """a plate lying flat: secs [(z, half width), ...]"""
    def q(w): b = min(bevel, w * .4); return [(x - w + b, y0), (x + w - b, y0), (x + w, y0 + b), (x + w, y1 - b), (x + w - b, y1), (x - w + b, y1), (x - w, y1 - b), (x - w, y0 + b)]
    return p.loft([(z, q(w)) for z, w in secs], mat, **k)
def both(f):
    for s in (1, -1): f(s)
def X(s, a, b): return sorted((s * a, s * b))
def windows(o, i, side, rows):
    """really open slots in a handguard: hole in the outside and in the inside, a dark cut edge above, a lit one below"""
    opp = {'R': 'L', 'L': 'R', 'T': 'B', 'B': 'T'}
    for u0, v0, u1, v1 in rows:
        lo, hi = min(v0, v1), max(v0, v1); a, b = min(u0, u1), max(u0, u1)
        o.rect(side, a - PX, lo - PX, b + PX, hi + PX, 1); o.rect(side, a, lo - PX, b, lo, 3)
        o.hole(side, a, lo, b, hi)
        if i: i.hole(opp[side], a, lo, b, hi)
def gx(v): return math.floor(v / PX + .5) * PX     # on the pixel grid


# ------------------------------------------------------------------ receiver
def receiver(id, low):
    p = g.part(id, 'Base')
    # upper: straight sides, shoulders leaning in to the rail
    U = lambda w=.0135, t=.0226, s=.0092, b=-.0035: [(-w + .001, b), (w - .001, b), (w, b + .001), (w, .0125), (s, t), (-s, t), (-w, .0125), (-w, b + .001)]
    up = p.loft([(-.1790, U()), (.0040, U())], 'steel')
    up.hole('R', -.1255, .0015, -.0690, .0130)
    up.frame('R', -.1300, -.0010, -.0645, .0155, 3, 1)
    up.line('R', -.1760, .0000, -.1330, .0000, 1).line('R', -.0600, .0000, .0020, .0000, 1).line('L', -.1760, .0000, .0020, .0000, 1)
    up.frame('L', -.1650, .0030, -.0990, .0120, 0, 3).frame('L', -.0880, .0030, -.0250, .0120, 0, 3)       # long shallow panels, cut in
    up.screw('R', -.1500, .0075)
    p.loft([(-.1850, U(.0152, .0226, .0104, -.0060)), (-.1785, U(.0152, .0226, .0104, -.0060)), (-.1760, U(.0136, .0226, .0092, -.0036))], 'steel', caps=(False, False)).line('RL', -.1816, -.02, -.1816, .02, 1)   # collar the handguard is bolted to
    p.loft([(HG + .0004, [(x * .93, y * .96) for x, y in OUT]), (-.1795, [(x * .93, y * .96) for x, y in OUT]), (-.1770, [(x * .84, y * .84) for x, y in OUT])], 'steel').screw('B', -.1820, .0, 1)      # flange that closes the back of the handguard
    # what is behind the ejection port: a dark well, the bolt, its lugs and the head of a round
    p.box(-.0050, .0062, -.0030, .0170, -.1400, -.0550, 'bore', noise=0, edge=0)
    b = p.tube(-.1290, -.0600, .0062, 'grey', x=.0034, y=.0070, n=8, gloss=.8, caps=(False, False))
    b.rect('RT', -.1215, -.01, -.1190, .03, 1).rect('RT', -.0990, -.01, -.0965, .03, 0).rect('R', -.0940, .0055, -.0760, .0080, 1).dot('R', -.1050, .0100, 4)
    # dust cover, open: a rod along the port and the door hanging out from it
    p.tube(-.1290, -.0655, .0014, 'grey', x=.0145, y=-.0002, n=6)
    d = p.loft([(z, [(.0142, -.0004), (.0225, -.0052), (.0229, -.0044), (.0148, .0010)]) for z in (-.1255, -.0700)], 'steel', noise=.01)
    d.rect('T', -.1100, .0160, -.0860, .0195, 1)
    # brass deflector, forward assist
    p.loft([(-.0640, [(.0130, .0005), (.0140, .0005), (.0140, .0135), (.0130, .0145)]), (-.0560, [(.0130, -.0005), (.0196, .0020), (.0196, .0105), (.0130, .0150)]), (-.0470, [(.0130, .0005), (.0140, .0020), (.0140, .0110), (.0130, .0140)])], 'steel')
    p.lathe([(-.0400, .0050), (-.0230, .0062), (-.0200, .0062), (-.0200, .0044), (-.0150, .0044), (-.0150, .0060), (-.0110, .0060), (-.0098, .0050)], 'steel', x=.0150, y=.0072, n=8).paint(
        lambda img, U, V, f: img.__setitem__((np.abs(np.floor(U / PX)) % 2 == 0) & (np.hypot(U - .015, V - .0072) < .0050), MAT['steel'][0]), 'K')
    # rail over the whole length
    p.rail(-.1840, .0030, RAIL - .0003, 'steel', h=.0066, pitch=.0117)
    # lower: one outline, magazine well in front, tail that carries the back plate
    lo = p.slab([(-.1690, -.0020), (-.1690, -.0590), (-.0930, -.0590), (-.0925, -.0440), (-.0900, -.0410), (-.0190, -.0410), (-.0130, -.0370), (.0080, -.0230), (.0190, -.0190), (.0190, -.0020)], -.0116, .0116, 'steel', bevel=.0014)
    p.slab([(-.1715, -.0520), (-.1745, -.0680), (-.0922, -.0680), (-.0926, -.0600), (-.0932, -.0520)], -.0150, .0150, 'steel', bevel=.0030).pocket('B', -.1650, -.0098, -.0960, .0098, 0)     # flared mouth
    p.box(-.0126, .0126, -.0060, -.0030, -.1690, .0190, 'steel', bevel=.0008)               # the joint between the halves
    lo.frame('RL', -.1640, -.0500, -.0975, -.0110 if low else -.0270, 0, 3)
    if low: lo.slots('RL', -.1590, -.0470, -.1060, -.0300, 5, 0)
    else: lo.text('L', -.1500, -.0445, 'HUSH', 4).text('R', -.1090, -.0445, '300', 4)
    lo.line('RL', -.0560, -.0400, -.0200, -.0400, 1)
    for z, y in ((-.1610, -.0200), (.0080, -.0165)):                                         # takedown pins
        p.pin('x', z, y, .0032, -.0132, .0132, 'grey').screw('RL', z, y, 1)
    for z, y in ((-.0724, -.0300), (-.0510, -.0300)):                                        # trigger and hammer pins
        p.pin('x', z, y, .0018, -.0124, .0124, 'park', n=6)
    # right: magazine button in its fence, selector stub
    p.box(.0110, .0132, -.0275, -.0165, -.1000, -.0840, 'steel', bevel=.0008).frame('R', -.0985, -.0262, -.0855, -.0178, 0, 1)
    p.pin('x', -.0920, -.0220, .0034, .0120, .0150, 'grey').screw('R', -.0920, -.0220, 1)
    p.pin('x', -.0420, -.0245, .0036, .0110, .0132, 'grey').line('R', -.0440, -.0245, -.0400, -.0245, 0)
    # left: bolt catch, magazine catch, selector with its marks
    p.slab([(-.0935, -.0165), (-.0905, -.0165), (-.0880, -.0215), (-.0855, -.0230), (-.0850, -.0330), (-.0935, -.0330), (-.0950, -.0240)], -.0152, -.0112, 'grey', bevel=.0008).slots('L', -.0935, -.0325, -.0855, -.0240, 3, 1, 'v')
    p.slab([(-.1090, -.0205), (-.1030, -.0175), (-.0985, -.0195), (-.0985, -.0245), (-.1040, -.0265), (-.1090, -.0245)], -.0142, -.0112, 'grey', bevel=.0008)
    p.pin('x', -.0420, -.0245, .0046, -.0142, -.0110, 'grey').screw('L', -.0420, -.0245, 1)
    p.slab([(-.0420, -.0215), (-.0420, -.0275), (-.0560, -.0262), (-.0580, -.0245), (-.0560, -.0228)], -.0166, -.0138, 'grey', bevel=.0006)
    lo.rect('L', -.0660, -.0255, -.0635, -.0230, 'white').rect('L', -.0432, -.0360, -.0407, -.0335, 'red').rect('L', -.0330, -.0255, -.0305, -.0230, 'red').rect('L', -.0280, -.0255, -.0255, -.0230, 'red')
    # trigger guard one can look through, trigger
    p.slab([(-.0950, -.0450), (-.0950, -.0610), (-.0925, -.0660), (-.0870, -.0688), (-.0480, -.0688), (-.0400, -.0655), (-.0350, -.0580), (-.0390, -.0555), (-.0440, -.0610), (-.0500, -.0637), (-.0835, -.0637), (-.0880, -.0615), (-.0903, -.0570), (-.0908, -.0450)], -.0060, .0060, 'steel', bevel=.0012)
    p.group('trigger', (0, -.0400, -.0724))
    p.slab([(-.0775, -.0390), (-.0768, -.0445), (-.0742, -.0500), (-.0740, -.0550), (-.0772, -.0604), (-.0748, -.0616), (-.0702, -.0572), (-.0692, -.0505), (-.0694, -.0440), (-.0685, -.0390)], -.0036, .0036, 'bright_d', bevel=.0010, noise=0, **DARK)
    p.main()
    # back: plate with a sling eye on the left, a screw, the end of the charging handle's channel
    e = p.slab([(.0186, -.0205), (.0186, .0105), (.0226, .0105), (.0226, -.0205)], -.0142, .0142, 'steel', bevel=.0012); e.frame('K', -.0125, -.0185, .0125, .0090, 1, 3)
    p.loft([(.0040, [(-.0115, -.0030), (.0115, -.0030), (.0115, .0110), (-.0115, .0110)]), (.0186, [(-.0110, -.0030), (.0110, -.0030), (.0110, .0085), (-.0110, .0085)])], 'steel').line('RL', .0110, -.0010, .0110, .0080, 1)
    p.slab([(.0195, -.0235), (.0195, -.0155), (.0222, -.0155), (.0222, -.0235)], -.0222, -.0135, 'grey', bevel=.0006).hole('FK', -.0200, -.0215, -.0160, -.0178)
    # charging handle: slides out of the back, a T with a latch on the left
    p.group('charge', (-.0030, .0168, .0098))
    p.box(-.0052, .0052, .0128, .0196, -.0600, .0060, 'steel', bevel=.0008)
    wide(p, .0125, .0200, [(.0045, .0075), (.0070, .0165), (.0125, .0165), (.0150, .0140), (.0150, .0065), (.0180, .0055)], 'steel').rect('K', -.0040, .0145, .0040, .0180, 1)
    c = p.loft([(.0050, [(-.0250, .0132), (-.0140, .0132), (-.0140, .0194), (-.0250, .0194)]), (.0140, [(-.0235, .0132), (-.0140, .0132), (-.0140, .0194), (-.0235, .0194)])], 'grey'); c.grid('KT', -.03, -.03, .03, .03, 2, 1, 3, 'ribs_v')
    p.pin('y', .0085, -.0120, .0018, .0195, .0208, 'grey', n=6)
    p.main()
    # barrel, gas block and tube: seen through the slots and when no can covers them
    p.lathe([(HG, .0140), (-.1960, .0140), (-.1960, .0100), (-.2500, .0098), (-.2500, .0084), (-.3380, .0080), (-.3380, .0066), (MUZ, .0066)], 'park', n=8).grid('RLTB', -.3515, -.02, -.3390, .02, 1, 0, 3, 'ribs_v').rect('F', -.0028, -.0028, .0028, .0028, 'bore')
    p.box(-.0070, .0070, -.0100, .0165, -.2560, -.2400, 'park', bevel=.0020)
    p.tube(-.2400, HG, .0028, 'grey', y=.0140, n=6)
    # low sights machined into the ends of the rail
    if low:
        both(lambda s: p.slab([(-.0170, .0285), (-.0140, .0350), (-.0110, .0380), (-.0010, .0380), (.0020, .0350), (.0030, .0285)], *X(s, .0030, .0100), 'steel', bevel=.0012).rect('K', s * .0055 - .0013, .0345, s * .0055 + .0013, .0370, 'brass'))
        p.box(-.0032, .0032, .0280, .0334, -.0120, .0020, 'steel')
        p.slab([(-.1840, .0285), (-.1840, .0300), (-.1800, .0316), (-.1750, .0316), (-.1700, .0300), (-.1700, .0285)], -.0100, .0100, 'steel', bevel=.0006)
        both(lambda s: p.slab([(-.1815, .0300), (-.1800, .0352), (-.1785, .0364), (-.1762, .0364), (-.1735, .0300)], *X(s, .0076, .0100), 'steel', bevel=.0006))
        p.slab([(-.1800, .0305), (-.1788, .0372), (-.1766, .0372), (-.1745, .0305)], -.0014, .0014, 'grey').rect('K', -.0014, .0347, .0014, .0373, 'brass')
        p.irons(front=(0, .0372, -.1780), rear=(0, .0372, -.0040))
    # sockets
    p.socket('optic', (0, TOPY, -.1090))
    if not low:
        p.socket('rear_sight', (0, TOPY, -.0110)).socket('front_sight', (0, TOPY, HG - HGL + .0170))
    p.socket('mag', (0, -.0152, -.1295)).socket('grip', (0, -.0400, -.0330), (-.19081, 0, 0, .98163)).socket('stock', (0, 0, BUTT)).socket('handguard', (0, 0, HG)).socket('muzzle', (0, 0, MUZ))
    p.hand('support', 'underhand', (0, 0, -.2650), (0, -.70711, .70711, 0))
    return p


# ------------------------------------------------------------------ handguards. Origin: front face of the receiver, they reach to -HGL
OUT = [(.0245, -.0100), (.0245, .0100), (.0108, .0228), (-.0108, .0228), (-.0245, .0100), (-.0245, -.0100), (-.0108, -.0236), (.0108, -.0236)]
INN = [(.0216, -.0088), (.0216, .0088), (.0094, .0202), (-.0094, .0202), (-.0216, .0088), (-.0216, -.0088), (-.0094, -.0206), (.0094, -.0206)]
def guard(id, side=(-.1330, -.0930), under=(-.1370, -.0630)):
    p = g.part('Hush_Handguard_' + id, 'Handguards', ['handguard'])
    p.rail(-HGL + .001, -.001, RAIL - .0002, 'steel', h=.0065)
    if side: p.rail(side[0], side[1], .0240, 'steel', side='R', h=.0052, w=.0205); p.socket('rail_side', (.0292, 0, sum(side) / 2), (0, 0, .70711, .70711))
    if under: p.rail(under[0], under[1], -.0231, 'steel', side='B', h=.0061); p.socket('underbarrel', (0, -.0292, sum(under) / 2))
    p.hand('support', 'underhand', (0, .0060, -.0850), (0, -.70711, .70711, 0)); return p          # slimmer than the carbine's: the palm comes up to it
def slotted():
    p = guard('Slotted_Short', side=(-.1450, -.1050))
    o, i = shell(p, -HGL, -.0010, OUT, INN, 'poly')
    for a in range(5):
        z = -.0230 - a * .0285
        windows(o, i, 'L', [(gx(z - .0190), -.0051, gx(z), .0051)])
        if a < 3: windows(o, i, 'R', [(gx(z - .0190), -.0051, gx(z), .0051)])
        for s in (1, -1):
            windows(o, i, 'T', [(gx(z - .0190), s * .0140, gx(z), s * .0215)]); windows(o, i, 'B', [(gx(z - .0190), s * .0140, gx(z), s * .0215)])
    shell(p, -.0150, .0006, [(x * 1.055, y * 1.055 if y < .02 else .0229) for x, y in OUT], INN, 'poly')[0].screw('RL', -.0070, .0, 1)
    shell(p, -HGL - .0004, -HGL + .0060, [(x * 1.03, y * 1.03 if y < .02 else .0229) for x, y in OUT], INN, 'poly')
    return p
def quad():
    p = g.part('Hush_Handguard_Quad_Rail', 'Handguards', ['handguard'])
    o, i = shell(p, -HGL, -.0010, OUT, INN, 'steel')
    for a in range(9):
        z = -.0140 - a * .0158
        for s in (1, -1):
            windows(o, i, 'T', [(gx(z - .0070), s * .0140, gx(z), s * .0215)]); windows(o, i, 'B', [(gx(z - .0070), s * .0140, gx(z), s * .0215)])
    for sd, at in (('T', RAIL - .0002), ('B', -.0233), ('R', .0238), ('L', -.0238)): p.rail(-HGL + .001, -.0055, at, 'steel', side=sd, h=.0060 if sd != 'T' else .0065, pitch=.0128)
    shell(p, -.0055, .0006, [(x * 1.075, y * 1.075 if y < .02 else .0229) for x, y in OUT], INN, 'steel')[0].screw('RL', -.0030, .0, 1)
    p.socket('rail_side', (.0296, 0, -.1000), (0, 0, .70711, .70711)).socket('underbarrel', (0, -.0292, -.0980)); p.hand('support', 'underhand', (0, 0, -.0850), (0, -.70711, .70711, 0)); return p
def ribbed():
    """covered: a polymer shell with finger ribs, swollen towards the front, closed sides"""
    p = guard('Ribbed_Cover', side=(-.1480, -.1080), under=(-.1430, -.0830))
    o, i = shell(p, -HGL, -.0010, [(x * .985, y) for x, y in OUT], INN, 'poly')
    for a in range(9):
        z = -.0190 - a * .0098; q = [(x * 1.05, y * 1.05 if y < 0 else y) for x, y in OUT]
        p.loft([(z - .0062, [(x * .985, y * .985) for x, y in OUT]), (z - .0050, q), (z - .0014, q), (z, [(x * .985, y * .985) for x, y in OUT])], 'poly', caps=(False, False), noise=.015)
    shell(p, -HGL - .0010, -HGL + .0110, [(x * 1.045, y * 1.05 if y < .02 else .0229) for x, y in OUT], INN, 'poly')[0].screw('RL', -HGL + .0050, 0, 1)
    shell(p, -.0140, .0006, [(x * 1.055, y * 1.055 if y < .02 else .0229) for x, y in OUT], INN, 'poly')[0].screw('RL', -.0070, 0, 1)
    return p


# ------------------------------------------------------------------ muzzles. Origin: end of the bare barrel; +z reaches back over it
def flutes(p, z0, z1, r, deep, n, mat, **k):
    q = []
    for i in range(n):
        for d, a in ((0, .10), (0, .52), (deep, .66), (deep, .96)): t = (i + a) * 2 * math.pi / n; q.append(((r - d) * math.cos(t), (r - d) * math.sin(t)))
    return p.loft([(z0, q), (z1, q)], mat, caps=(False, False), **k)
def signature():
    p = g.part('Hush_Muzzle_Fluted_Suppressor', 'Muzzles', ['muzzle'])
    p.lathe([(-.0060, CAN - .0004), (.1150, CAN - .0004), (.1190, .0150), (.1190, .0090)], 'steel').rect('RLTB', .1060, -.03, .1085, .03, 1).rect('RLTB', .0200, -.03, .0225, .03, 1)   # the half that hides in the handguard
    p.lathe([(-.0170, CAN - .0010), (-.0160, CAN + .0010), (-.0070, CAN + .0010), (-.0060, CAN)], 'steel').grid('RLTB', -.0150, -.03, -.0080, .03, 2, 0, 3, 'ribs_v')     # wrench collar
    flutes(p, -.0620, -.0170, CAN, .0026, 10, 'steel', noise=.012)
    s = p.lathe([(-.0780, CAN), (-.0620, CAN)], 'steel'); s.line('RLTB', -.0700, -.03, -.0700, .03, 1)
    flutes(p, -.1130, -.0780, CAN, .0026, 10, 'steel', noise=.012)
    p.lathe([(-.1370, .0128), (-.1345, .0140), (-.1345, .0168), (-.1300, .0178), (-.1300, CAN - .0004), (-.1130, CAN)], 'steel', caps=(False, True)).rect('RLTB', -.1255, -.03, -.1230, .03, 1)
    bore(p, -.1370, .0128, .0066, .0120, 'steel'); return p
def short():
    p = g.part('Hush_Muzzle_Short_Suppressor', 'Muzzles', ['muzzle'])
    p.lathe([(-.0060, CAN - .0010), (.0900, CAN - .0010), (.0930, .0140), (.0930, .0090)], 'steel')
    p.lathe([(-.0180, .0180), (-.0170, CAN), (-.0070, CAN), (-.0060, .0186)], 'steel', caps=(False, False)).grid('RLTB', -.0160, -.03, -.0080, .03, 2, 0, 3, 'ribs_v')
    prof = []
    for a in range(4): z = -.0180 - a * .0092; prof += [(z, .0188), (z - .0060, .0188), (z - .0060, .0162), (z - .0092, .0162)]
    p.lathe(prof, 'steel', caps=(False, False), noise=.01)
    p.lathe([(-.0670, .0130), (-.0648, .0142), (-.0648, .0180), (-.0620, .0190), (-.0548, .0190)], 'steel', caps=(False, False))
    bore(p, -.0670, .0130, .0066, .0110, 'steel'); return p
def comp():
    p = g.part('Hush_Muzzle_Compensator', 'Muzzles', ['muzzle'])
    p.lathe([(-.0120, .0098), (.0140, .0098), (.0140, .0082)], 'steel').grid('RLTB', .0040, -.02, .0120, .02, 2, 0, 3, 'ribs_v')
    b = p.box(-.0128, .0128, -.0118, .0128, -.0640, -.0120, 'steel', bevel=.0040, gloss=.6)
    b.slots('RL', -.0570, -.0062, -.0170, .0074, 3, 0).slots('T', -.0560, -.0060, -.0260, .0060, 2, 0)
    for z in (-.0565, -.0430, -.0300): both(lambda s: p.box(*X(s, .0120, .0136), -.0068, .0080, z - .0068, z - .0052, 'steel'))
    q = [(.0116, .0085), (.0084, .0117), (-.0084, .0117), (-.0116, .0085), (-.0116, -.0075), (-.0084, -.0107), (.0084, -.0107), (.0116, -.0075)]
    p.loft([(-.0670, q), (-.0638, q)], 'steel', caps=(False, False)); bore(p, -.0670, 0, .0060, .0100, 'steel', n=8, out=q, rb=.0040); return p
def hider():
    p = g.part('Hush_Muzzle_Prong_Hider', 'Muzzles', ['muzzle'])
    p.lathe([(-.0200, .0104), (-.0070, .0104), (-.0060, .0118), (.0020, .0118), (.0020, .0094), (.0130, .0094), (.0130, .0080)], 'park').grid('RLTB', -.0050, -.02, .0010, .02, 2, 0, 3, 'ribs_v')
    p.tube(-.0230, -.0200, .0050, 'bore', n=8)
    for k in range(4):                      # four open prongs, each a bent plate
        a0 = math.pi / 2 * k + .28; A = [a0, a0 + .51, a0 + 1.02]; c = lambda r: [(r * math.cos(t), r * math.sin(t)) for t in A]
        p.loft([(-.0580, c(.0116) + c(.0086)[::-1]), (-.0520, c(.0120) + c(.0072)[::-1]), (-.0200, c(.0108) + c(.0064)[::-1])], 'park')
    return p
def cap():
    p = g.part('Hush_Muzzle_Thread_Cap', 'Muzzles', ['muzzle'])
    p.lathe([(-.0030, .0062), (-.0015, .0084), (.0135, .0084)], 'grey', caps=(False, True)).grid('RLTB', .0010, -.02, .0110, .02, 2, 1, 4, 'ribs_v'); bore(p, -.0030, .0062, .0040, .0060, 'grey', n=8, rb=.003); return p


# ------------------------------------------------------------------ magazines. Origin: where the well's roof is; 53 mm of it are inside
BEND, POW, TILT = .74, 1.9, -.30
def curve(t, L): return -L * t, -BEND * (L * t) ** POW          # how far down, how far forward
def magazine(id, L, window=True, base='poly_d', n=6, mat='poly_d'):
    p = g.part(id, 'Mags', ['mag']); at = lambda t: curve(t, L)
    F, B = -.0300, .0310
    def band(t0, t1, f, b, x, mat, n=1, bevel=.0008, **k):
        T = [t0 + (t1 - t0) * i / n for i in range(n + 1)]; q = [(at(t)[1] + f, at(t)[0] + (f * TILT * t)) for t in T]; w = [(at(t)[1] + b, at(t)[0] + (b * TILT * t)) for t in T]
        return p.slab(q + w[::-1], -x, x, mat, bevel=bevel, **DARK, **k)
    m = band(0, .955, F, B, .0112, mat, n, .0022)
    pt = lambda t, u: (at(t)[1] + u, at(t)[0] + u * TILT * t)
    # ribs that stand out on both sides, a spine in front and behind
    t0 = .058 / L; step = .0125 / L; t = t0; k = 0
    while t < .90:
        if window: band(t, t + .0062 / L, -.0080, B - .0030, .0124, mat, 1, .0010, noise=0, edge=0)
        elif k % 2 == 0: band(t, t + .0062 / L, F + .0030, B - .0030, .0124, mat, 1, .0010, noise=0, edge=0)
        t += step; k += 1
    band(t0, .93, F - .0012, F + .0045, .0098, mat, n, .0010); band(t0, .93, B - .0040, B + .0012, .0098, mat, n, .0010)
    if window:                                                       # a strip that shows how full it is, with the rounds behind it
        def strip(img, U, V, f):
            t = np.clip(-V / L, 0, 1)
            for _ in range(3): t = np.clip(-(V - (U + BEND * (L * t) ** POW) * TILT * t) / L, 0, 1)
            u = U + BEND * (L * t) ** POW; d = t * L; on = (d > .0600) & (d < .905 * L)
            img[on & (u > -.0262) & (u < -.0118)] = MAT[mat][0]; img[on & (u >= -.0118) & (u < -.0092)] = MAT[mat][3]
            for k in range(int((.93 * L - .062) / .00762)):              # every round on whole pixels
                y = gx(-.0590) - k * 3 * PX; z = gx(-.0190 - BEND * (-y) ** POW - 1.5 * PX)
                q = (U > z) & (U < z + 3 * PX) & (V > y) & (V < y + 2 * PX); img[q] = MAT['brass'][2]; img[q & (V > y + PX)] = MAT['brass'][3]; img[q & (U < z + PX)] = MAT['brass'][1]
        m.paint(strip, 'RL')
    b = band(.945, 1.0, F - .0045, B + .0030, .0142, base, 1, .0018, noise=.01, edge=0)
    band(.930, .950, F - .0018, B + .0014, .0128, 'rubber_d', 1, .0010, noise=0, edge=0)
    return p


# ------------------------------------------------------------------ grips. Origin on the receiver, tilted by the socket
TAIL = [(.0200, .0085), (.0400, .0065), (.0436, .0020), (.0440, -.0018), (.0385, -.0048), (.0295, -.0078), (.0230, -.0132)]      # beaver tail: its top is inside the receiver, whose slope it follows
def grip(id, front, back, x, panel, cap, tex='diamond'):
    """front: the strap from the receiver down, with finger shelf and grooves. back: from under the tail down. panel: raised textured cheek on both sides. cap: rubber foot"""
    p = g.part('Hush_Grip_' + id, 'Grips', ['grip'])
    s = p.slab([(-.0150, .0085)] + TAIL + back + front[::-1], -x, x, 'poly', bevel=.0042, noise=.015)
    low = max(y for z, y in cap) - .002; s.grid('K', -.02, low, .02, -.0300, 3, 1, 3, 'ribs_u').screw('RL', .0040, -.0070, 2)
    z0, z1, y0, y1 = min(z for z, y in panel), max(z for z, y in panel), min(y for z, y in panel), max(y for z, y in panel)
    for sg in (1, -1):
        c = p.slab(panel, *X(sg, x - .0010, x + .0020), 'poly', bevel=.0014, noise=0); inner = [((z - (z0 + z1) / 2) * .78 + (z0 + z1) / 2, (y - (y0 + y1) / 2) * .90 + (y0 + y1) / 2) for z, y in panel]
        def cut_in(img, U, V, f, q=np.array(inner)):                       # checkering inside a smooth frame, both follow the lean
            m = np.ones(U.shape, bool)
            for i in range(len(q)):
                a, b = q[i], q[(i + 1) % len(q)]; m &= ((b[0] - a[0]) * (V - a[1]) - (b[1] - a[1]) * (U - a[0])) * SG <= 0
            i, j = np.floor(U / PX + 1e-6).astype(int), np.floor(V / PX + 1e-6).astype(int); T = MAT['poly']
            img[m] = T[1]; img[m & ((i + j) % 2 == 0)] = T[2]; img[m & (i % 2 == 0) & (j % 2 == 0)] = T[3]
        SG = 1 if sum(panel[i][0] * panel[(i + 1) % len(panel)][1] - panel[(i + 1) % len(panel)][0] * panel[i][1] for i in range(len(panel))) < 0 else -1
        c.paint(cut_in, 'R' if sg > 0 else 'L')
    p.slab(cap, -x - .0024, x + .0024, 'rubber_d', bevel=.0020, noise=0, **DARK)
    p.hand('primary', 'pistol_grip', (0, -.0508, .0038), (0, .70711, 0, .70711)); return p
def grips():
    neck = [(-.0138, -.0040), (-.0140, -.0125), (-.0208, -.0185)]                                                                 # slim behind the trigger guard, then a shelf for the finger
    grip('Stipple', neck + [(-.0216, -.0240), (-.0180, -.0320), (-.0176, -.0400), (-.0208, -.0480), (-.0174, -.0570), (-.0172, -.0680), (-.0178, -.0860), (-.0208, -.0965)],
         [(.0198, -.0210), (.0194, -.0300), (.0226, -.0430), (.0252, -.0560), (.0256, -.0680), (.0248, -.0800), (.0262, -.0890), (.0288, -.0955)], .0122,
         [(-.0130, -.0220), (.0128, -.0220), (.0166, -.0430), (.0186, -.0600), (.0184, -.0850), (-.0118, -.0865), (-.0122, -.0560)],
         [(.0290, -.0925), (.0306, -.0985), (.0288, -.1035), (-.0210, -.1060), (-.0232, -.1005), (-.0216, -.0945)])
    grip('Ergo_Swell', neck + [(-.0218, -.0240), (-.0178, -.0310), (-.0178, -.0390), (-.0216, -.0460), (-.0176, -.0540), (-.0176, -.0620), (-.0214, -.0690), (-.0174, -.0770), (-.0176, -.0880), (-.0214, -.0965)],
         [(.0214, -.0210), (.0222, -.0300), (.0270, -.0430), (.0302, -.0580), (.0300, -.0740), (.0284, -.0860), (.0304, -.0955)], .0134,
         [(-.0126, -.0220), (.0142, -.0220), (.0188, -.0400), (.0222, -.0580), (.0208, -.0720), (-.0120, -.0720), (-.0118, -.0500)],
         [(.0308, -.0925), (.0324, -.0985), (.0306, -.1035), (-.0220, -.1050), (-.0238, -.0990), (-.0222, -.0940)])
    grip('Stub_Boot', neck + [(-.0216, -.0240), (-.0180, -.0320), (-.0178, -.0410), (-.0206, -.0490), (-.0176, -.0570), (-.0204, -.0680)],
         [(.0200, -.0210), (.0200, -.0300), (.0230, -.0430), (.0238, -.0540), (.0266, -.0670)], .0124,
         [(-.0128, -.0220), (.0130, -.0220), (.0166, -.0400), (.0172, -.0570), (-.0120, -.0580)],
         [(.0268, -.0640), (.0312, -.0690), (.0294, -.0745), (-.0206, -.0770), (-.0228, -.0715), (-.0212, -.0660)])


# ------------------------------------------------------------------ stocks. Origin: the back plate of the receiver
ROD = (.0180, -.0112)         # where the two rods run
def buffer(p, z1, cap_=True, r=.0143):
    """the tube the bolt runs into"""
    e = [(z1 - .0040, r), (z1 - .0010, r - .0022), (z1 - .0010, .0082), (z1 + .0012, .0074)] if cap_ else [(z1, r)]
    t = p.lathe([(-.0005, .0166), (.0060, .0166), (.0060, r)] + e, 'steel_d', **DARK); t.rect('RLTB', .0015, -.03, .0040, .03, 1)
    for i in range(24):                                                                    # notches of the castle nut
        if i % 3 == 0: t.rect('RLTB'[i % 4], .0040, -.0013 + (i // 4 - 2.5) * .0060, .0062, .0013 + (i // 4 - 2.5) * .0060, 0)
    if cap_: t.rect('RLTB', z1 - .0110, -.03, z1 - .0085, .03, 0).rect('RLTB', z1 - .0085, -.03, z1 - .0060, .03, 3).rect('K', -.0040, -.0040, .0040, .0040, 0).rect('K', -.0013, -.0060, .0013, .0060, 0)
    return t
def twin(id, d):
    """d: how far it is pushed in"""
    p = g.part(id, 'Stocks', ['stock']); rx, ry = ROD
    t = buffer(p, .0480); t.slots('B', .0120, -.004, .0420, .004, 3, 0)
    def side(s):
        x = X(s, .0112, .0222)
        c = p.box(*x, -.0172, -.0052, -.0800, .0060, 'steel_d', bevel=.0022, **DARK); sd = 'R' if s > 0 else 'L'                      # the channel it runs in, along the receiver
        c.pocket(sd, -.0740, -.0128, -.0120, -.0096, 0).screw(sd, -.0060, -.0112, 1)
        rod = p.tube(-.0880 - d, .1780 - d, .0034, 'grey_d', x=s * rx, y=ry, n=8, gloss=.8, **DARK)
        for k in range(4): rod.rect('RL', .040 + k * .024 - d, -.02, .0425 + k * .024 - d, 0, 0)
        p.lathe([(.1560 - d, .0050), (.1590 - d, .0064), (.1700 - d, .0064)], 'poly', x=s * rx, y=ry, n=8)                       # where it is clamped into the butt
    both(side)
    Z = lambda q: [(z - d, y) for z, y in q]
    y = p.slab(Z([(.1690, -.0200), (.1690, -.0030), (.1720, .0040), (.1790, .0060), (.1810, .0000), (.1810, -.0260), (.1770, -.0290)]), -.0235, .0235, 'poly', bevel=.0028)       # yoke
    y.screw('RL', .1745 - d, -.0112, 1)
    f = p.slab(Z([(.1735, .0190), (.1775, .0245), (.1840, .0265), (.1880, .0215), (.1845, .0060), (.1828, -.0200), (.1838, -.0480), (.1880, -.0720), (.1960, -.0900), (.1930, -.0965), (.1830, -.0930), (.1765, -.0790), (.1730, -.0560), (.1725, -.0250), (.1735, .0000)]), -.0135, .0135, 'poly', bevel=.0026)   # butt plate, hooked at both ends
    f.pocket('RL', .1757 - d, -.0640, .1790 - d, -.0360, 0)
    pad = p.slab(Z([(.1850, .0250), (.1905, .0262), (.1930, .0200), (.1892, .0040), (.1876, -.0210), (.1890, -.0490), (.1935, -.0720), (.2010, -.0900), (.1965, -.0965), (.1890, -.0800), (.1838, -.0480), (.1826, -.0200), (.1845, .0060)]), -.0150, .0150, 'rubber_d', bevel=.0016, noise=.01, **DARK)
    pad.grid('K', -.0125, -.0880, .0125, .0200, 3, 0, 3, 'ribs_u')
    return p
def folder(id, folded):
    """a skeleton on a hinge"""
    p = g.part(id, 'Stocks', ['stock'])
    b = p.lathe([(-.0005, .0166), (.0070, .0166), (.0070, .0148), (.0180, .0148)], 'steel_d', **DARK); b.rect('RLTB', .0020, -.03, .0045, .03, 1)
    p.box(-.0240, .0120, -.0140, .0140, .0140, .0260, 'steel_d', bevel=.0022, **DARK).frame('K', -.0100, -.0110, .0100, .0110, 1, 3)
    p.pin('y', .0220, -.0230, .0050, -.0165, .0165, 'grey_d', **DARK).screw('TB', .0220, -.0230, 1)
    A = []                                                                                 # as unfolded: z from the hinge backwards
    L = lambda q, x0, x1, m, bv, **k: A.append((q, x0, x1, m, bv, k))
    L([(.0260, .0115), (.0260, -.0115), (.0400, -.0125), (.1850, -.0800), (.1850, -.0700), (.0540, -.0070), (.0540, .0010), (.1850, .0035), (.1850, .0140)], -.0075, .0075, 'steel_d', .0020, slot=1)
    L([(.0960, -.0310), (.1040, -.0350), (.1040, .0020), (.0960, .0020)], -.0050, .0050, 'steel_d', .0010)
    L([(.0700, .0125), (.0760, .0190), (.1600, .0190), (.1660, .0125)], -.0095, .0095, 'poly', .0025, grid=1)
    L([(.1820, .0200), (.1960, .0200), (.1960, -.0960), (.1880, -.0960), (.1820, -.0850)], -.0135, .0135, 'poly', .0025, plate=1)
    L([(.1955, .0190), (.2035, .0170), (.2035, -.0920), (.1955, -.0950)], -.0130, .0130, 'rubber_d', .0018, pad=1)
    for q, x0, x1, m, bv, k in A:
        s = p.slab(q, x0, x1, m, bevel=bv, cls='dull' if m.endswith('_d') else 'metal')
        if k.get('slot'): s.line('RL', .0650, -.0110, .1750, -.0660, 0).line('RL', .0650, .0050, .1750, .0085, 1).screw('RL', .0340, .0000, 2)
        if k.get('grid'): s.slots('RL', .0800, .0140, .1580, .0175, 6, 1)
        if k.get('plate'): s.pocket('RL', .1870, -.0700, .1920, -.0100, 0)
        if k.get('pad'): s.grid('K', -.0115, -.0880, .0115, .0140, 3, 0, 3, 'ribs_u')
        if folded:                                                                         # turned half round about the hinge pin, to lie along the left side
            hz, hx = .0220, -.0230
            for f in s.faces: f.p = np.stack([2 * hx - f.p[:, 0], f.p[:, 1], 2 * hz - f.p[:, 2]], 1); f.n = f.n * [-1, 1, -1]
            sw = {'R': 'L', 'L': 'R', 'F': 'K', 'K': 'F'}; flip = lambda sd: ''.join(sw.get(c, c) for c in sd); O = []
            for sd, kind, a in s.ops:
                a = list(a)
                if kind in ('rect', 'pocket', 'line', 'grid'):
                    if set(sd) <= set('RL'): a[0], a[2] = 2 * hz - a[0], 2 * hz - a[2]
                    else: a[0], a[2] = 2 * hx - a[0], 2 * hx - a[2]
                elif kind == 'screw': a[0] = 2 * hz - a[0]
                O.append((flip(sd), kind, tuple(a)))
            s.ops = O
    return p
def solid():
    p = g.part('Hush_Stock_Adjustable_Solid', 'Stocks', ['stock']); buffer(p, .1000)
    b = p.slab([(.0560, .0190), (.0560, -.0165), (.0800, -.0200), (.0920, -.0290), (.1500, -.0650), (.1880, -.0920), (.2010, -.0950), (.2010, .0190)], -.0165, .0165, 'poly', bevel=.0045)
    b.line('RL', .0640, .0035, .1640, .0035, 0).line('RL', .0640, .0010, .1640, .0010, 3)
    both(lambda s: p.slab([(.0600, -.0010), (.0600, -.0135), (.0830, -.0170), (.1080, -.0320), (.1080, -.0010)], *X(s, .0150, .0190), 'poly', bevel=.0022).grid('RL', .0660, -.0125, .1020, -.0045, 3, 1, 3, 'dots'))      # clamp around the tube
    both(lambda s: p.slab([(.1660, .0165), (.1660, -.0730), (.1880, -.0880), (.1985, -.0910), (.1985, .0165)], *X(s, .0150, .0188), 'poly', bevel=.0022).slots('RL', .1740, -.0640, .1920, -.0100, 5, 0, 'v').screw('RL', .1830, .0060, 2))      # end the pad is screwed to
    b.pocket('RL', .1180, -.0360, .1560, -.0150, 0).rect('RL', .1210, -.0330, .1530, -.0305, 1)
    p.pin('x', .1140, -.0085, .0050, -.0182, .0182, 'grey_d', **DARK).rect('RL', .1127, -.0100, .1153, -.0070, 0)       # sling button
    p.slab([(.0700, .0170), (.0740, .0260), (.0820, .0290), (.1620, .0290), (.1700, .0250), (.1720, .0170)], -.0160, .0160, 'rubber_d', bevel=.0050, **DARK).slots('RL', .0880, .0195, .1540, .0230, 5, 0)     # cheek piece
    p.box(-.0060, .0060, -.0300, -.0185, .0600, .0880, 'grey_d', bevel=.0015, **DARK).grid('B', .0600, -.006, .0800, .006, 2, 1, 3, 'ribs_v')                      # lever that lets it slide
    pad = p.slab([(.2005, .0200), (.2120, .0170), (.2090, -.0350), (.2130, -.0900), (.2010, -.0970)], -.0165, .0165, 'rubber_d', bevel=.0030, **DARK); pad.grid('K', -.0140, -.0900, .0140, .0140, 3, 0, 3, 'ribs_u')
    return p
def endcap():
    p = g.part('Hush_Stock_End_Cap', 'Stocks', ['stock'])
    t = p.lathe([(-.0005, .0166), (.0060, .0166), (.0060, .0143), (.0440, .0143), (.0440, .0168), (.0520, .0168), (.0550, .0140)], 'steel_d', **DARK); t.rect('RLTB', .0015, -.03, .0040, .03, 1).rect('RLTB', .0465, -.03, .0490, .03, 1)
    t.rect('K', -.0060, -.0060, .0060, .0060, 0); p.pin('x', .0300, 0, .0050, -.0155, .0155, 'grey_d', **DARK).rect('RL', .0285, -.0015, .0315, .0015, 0); return p


# ------------------------------------------------------------------ flip sights. Origin: top of the rail
def foot(p):
    p.box(-.0140, .0140, -.0068, -.0005, -.0120, .0120, 'steel', bevel=.0016).pocket('RL', -.0070, -.0050, .0070, -.0025, 0)
    p.box(-.0120, .0120, -.0008, .0040, -.0120, .0120, 'steel', bevel=.0012)
    p.pin('x', .0050, -.0036, .0036, .0130, .0172, 'grey').rect('R', .0036, -.0050, .0064, -.0024, 0)
def rear(folded):
    p = g.part('Hush_Sight_Flip_Rear' + ('_Folded' if folded else ''), 'Sights', ['rear_sight']); foot(p)
    both(lambda s: p.slab([(.0020, .0035), (.0020, .0085), (.0050, .0110), (.0100, .0110), (.0120, .0085), (.0120, .0035)], *X(s, .0075, .0110), 'steel', bevel=.0008))
    p.pin('x', .0070, .0075, .0020, -.0130, .0130, 'grey')
    if folded:
        p.box(-.0070, .0070, .0045, .0095, -.0190, .0090, 'steel', bevel=.0014).pocket('T', -.0140, -.0040, -.0060, .0040, 0)
        both(lambda s: p.box(*X(s, .0060, .0085), .0045, .0115, -.0215, -.0120, 'steel', bevel=.0008))
    else:
        s = p.box(-.0070, .0070, .0060, .0215, .0040, .0092, 'steel', bevel=.0012); s.line('K', -.0045, .0120, .0045, .0120, 1).line('K', -.0045, .0170, .0045, .0170, 1)
        O, I = ring(.0098, 12, y=.0302), ring(.0046, 12, y=.0302); o, i = shell(p, .0044, .0082, O, I, 'steel', 'steel')
        both(lambda s: p.slab([(.0030, .0200), (.0030, .0375), (.0050, .0395), (.0084, .0395), (.0094, .0360), (.0094, .0200)], *X(s, .0098, .0122), 'steel', bevel=.0008))
        p.irons(rear=(0, .0302, .0063), kind='ring')
    return p
def front(folded):
    p = g.part('Hush_FrontSight_Front_Flip' + ('_Folded' if folded else ''), 'FrontSights', ['front_sight']); foot(p)
    both(lambda s: p.slab([(-.0100, .0035), (-.0100, .0085), (-.0070, .0110), (-.0030, .0110), (.0000, .0085), (.0000, .0035)], *X(s, .0075, .0110), 'steel', bevel=.0008))
    p.pin('x', -.0050, .0075, .0020, -.0130, .0130, 'grey')
    if folded:
        p.box(-.0070, .0070, .0045, .0095, -.0070, .0200, 'steel', bevel=.0014).pocket('T', .0060, -.0040, .0140, .0040, 0)
        both(lambda s: p.box(*X(s, .0060, .0085), .0045, .0115, .0100, .0220, 'steel', bevel=.0008))
    else:
        p.box(-.0070, .0070, .0060, .0210, -.0080, -.0028, 'steel', bevel=.0012).line('K', -.0045, .0120, .0045, .0120, 1)
        p.box(-.0012, .0012, .0200, .0302, -.0066, -.0044, 'grey').rect('K', -.0013, .0275, .0013, .0302, 'white')
        both(lambda s: p.slab([(-.0085, .0200), (-.0085, .0330), (-.0070, .0362), (-.0040, .0362), (-.0025, .0330), (-.0025, .0200)], *X(s, .0092, .0116), 'steel', bevel=.0008))
        both(lambda s: p.loft([(z, [(s * .0060, .0200), (s * .0116, .0200), (s * .0116, .0245), (s * .0095, .0245)][::s]) for z in (-.0080, -.0030)], 'steel'))
        p.irons(front=(0, .0302, -.0055))
    return p


receiver('Hush_Base_Flat', False); receiver('Hush_Base_Integral', True)
slotted(); quad(); ribbed()
signature(); short(); comp(); hider(); cap()
g.borrow('ar', 'AR_Muzzle_Birdcage', 'Hush_Muzzle_Birdcage')
magazine('Hush_Mag_Window_30', .1880); magazine('Hush_Mag_Short_20', .1330, window=False, n=4, mat='grey_d', base='steel_d'); magazine('Hush_Mag_Long_45', .2350, n=7)
g.borrow('ar', 'AR_Mag_Drum50', 'Hush_Mag_Drum50'); g.borrow('ar', 'AR_Mag_Drum50_Upright', 'Hush_Mag_Drum50_Upright')
grips(); g.borrow('ar', 'AR_Grip_Classic', 'Hush_Grip_Classic')
twin('Hush_Stock_Twin_Rod', 0); twin('Hush_Stock_Twin_Rod_Collapsed', .1130)
folder('Hush_Stock_Skeleton_Folder', False); folder('Hush_Stock_Skeleton_Folder_Folded', True); solid(); endcap()
for a, b in (('Collapsible_Enhanced', 'Collapsible_Enhanced'), ('Collapsible_Slim', 'Collapsible_Slim')): buffer(g.borrow('ar', 'AR_Stock_' + a, 'Hush_Stock_' + b, shift=(0, 0, .0300)), .0900)
for f in (False, True): rear(f); front(f)
g.use_all()

IR = dict(rear_sight='Hush_Sight_Flip_Rear', front_sight='Hush_FrontSight_Front_Flip')
g.preset('Hush_Nightfall', 'Hush_Base_Flat', dict(handguard='Hush_Handguard_Slotted_Short', muzzle='Hush_Muzzle_Fluted_Suppressor', mag='Hush_Mag_Window_30', grip='Hush_Grip_Stipple', stock='Hush_Stock_Twin_Rod', optic='Optic_Holo',
         rear_sight='Hush_Sight_Flip_Rear_Folded', front_sight='Hush_FrontSight_Front_Flip_Folded'), 'twotone')
g.preset('Hush_Backpack', 'Hush_Base_Integral', dict(handguard='Hush_Handguard_Slotted_Short', muzzle='Hush_Muzzle_Short_Suppressor', mag='Hush_Mag_Short_20', grip='Hush_Grip_Stipple', stock='Hush_Stock_Twin_Rod_Collapsed', underbarrel='Foregrip_Handstop'), 'black')
g.preset('Hush_Room_Clearer', 'Hush_Base_Flat', dict(handguard='Hush_Handguard_Quad_Rail', muzzle='Hush_Muzzle_Fluted_Suppressor', mag='Hush_Mag_Window_30', grip='Hush_Grip_Ergo_Swell', stock='Hush_Stock_Adjustable_Solid', optic='Optic_Red_Dot', magnifier='Magnifier_Flip_3x', underbarrel='Foregrip_Vertical_Grip', rail_side='RailAccessory_Light_Laser_Combo'), 'black')
g.preset('Hush_Loud_Mouth', 'Hush_Base_Integral', dict(handguard='Hush_Handguard_Quad_Rail', muzzle='Hush_Muzzle_Compensator', mag='Hush_Mag_Drum50', grip='Hush_Grip_Ergo_Swell', stock='Hush_Stock_Skeleton_Folder', underbarrel='Foregrip_Angled_Grip', rail_side='RailAccessory_Laser_Box'), 'od')
g.preset('Hush_Long_Watch', 'Hush_Base_Flat', dict(handguard='Hush_Handguard_Ribbed_Cover', muzzle='Hush_Muzzle_Fluted_Suppressor', mag='Hush_Mag_Short_20', grip='Hush_Grip_Ergo_Swell', stock='Hush_Stock_Adjustable_Solid', optic='Optic_LPVO', optic_offset='OffsetOptic_Offset_Dot_45', underbarrel='Foregrip_Angled_Grip'), 'grey')
g.preset('Hush_Sandstorm', 'Hush_Base_Flat', dict(handguard='Hush_Handguard_Ribbed_Cover', muzzle='Hush_Muzzle_Prong_Hider', mag='Hush_Mag_Long_45', grip='Hush_Grip_Stipple', stock='Hush_Stock_Twin_Rod', **IR), 'fde')
if __name__ == '__main__': g.build(icons='fast' not in sys.argv)
