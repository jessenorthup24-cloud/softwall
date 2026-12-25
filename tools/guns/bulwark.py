#!/usr/bin/env python3
"""BWK-12 Bulwark: a heavy combat shotgun that loads itself or is worked by hand. Stamped receiver, perforated shroud over the barrel, ribbed forend, stock that folds
over the top. What it does by mode is in src/arsenal/families/bulwark.js."""
import math
from kit import Gun, PX

G = Gun('bulwark', 'Bulwark combat shotgun', 'Bulwark_')
# ---- the measures everything hangs on (gun space)
FRONT = -.205            # front face of the receiver
TOP, BOT = .019, -.044   # its top, and the bottom of the stamping. The trigger housing reaches lower
W = .0165                # half its width: what the shell carriers were made for
TUBE_Y = -.0249          # axis of the magazine tube
STOCK_Y = -.018          # where stocks go on. Their own space starts there
LINE = .0375             # the line of sight over the bore
BORE_R, BAR_R = .0094, .0122
p_ = lambda n: n * PX    # places on the pixel grid


def mirror(fn):
    for s in (1, -1): fn(s)
def ring(p, r0, r1, z0, z1, mat, x=0, y=0, n=8, **k):
    """a real ring: one can look through it"""
    P = []; at = lambda r, i, z: [x + r * math.cos((i + .5) * 2 * math.pi / n), y + r * math.sin((i + .5) * 2 * math.pi / n), z]
    for i in range(n):
        j = i + 1
        P += [[at(r1, i, z0), at(r1, j, z0), at(r1, j, z1), at(r1, i, z1)], [at(r0, j, z0), at(r0, i, z0), at(r0, i, z1), at(r0, j, z1)],
              [at(r0, i, z1), at(r1, i, z1), at(r1, j, z1), at(r0, j, z1)], [at(r1, i, z0), at(r0, i, z0), at(r0, j, z0), at(r1, j, z0)]]
    return p._solid(P, mat, **k)
def arc(cz, cy, r0, r1, a0, a1, n):
    """outline of a piece of a ring in the side view, degrees, 0 = back, 90 = up"""
    f = lambda r, a: (cz + r * math.cos(math.radians(a)), cy + r * math.sin(math.radians(a)))
    A = [a0 + (a1 - a0) * i / n for i in range(n + 1)]
    return [f(r1, a) for a in A] + [f(r0, a) for a in A[::-1]]
def shell(p, r0, r1, a0, a1, n, z0, z1, mat, **k):
    """part of a tube along z, seen from the front as an arc from a0 to a1 degrees (90 = up)"""
    A = [math.radians(a0 + (a1 - a0) * i / n) for i in range(n + 1)]
    q = [(r1 * math.cos(a), r1 * math.sin(a)) for a in A] + [(r0 * math.cos(a), r0 * math.sin(a)) for a in A[::-1]]
    return p.loft([(z0, q), (z1, q)], mat, **k)


# ================================================================ receiver
def base(id, rail):
    p = G.part(id, 'Base')
    # the stamping. Its lower front is cut away for the loading port
    o = p.slab([(0, .010), (-.006, .0155), (-.020, TOP), (FRONT, TOP), (FRONT, -.0405), (-.137, -.0405), (-.131, BOT), (0, BOT)], -W, W, 'park', bevel=.0030, gloss=.42, noise=.016)
    # ejection port, right side: open, with a dark well behind it
    P0, P1, Y0, Y1 = p_(-70), p_(-37), p_(-4), p_(5)
    o.hole('R', P0, Y0, P1, Y1).frame('R', P0 - PX, Y0 - PX, P1 + PX, Y1 + PX, 1, 3)
    p.box(.0004, .0014, Y0 - .002, Y1 + .002, P0 - .002, P1 + .002, 'bore', edge=0)
    for a in ((Y0 - .003, Y0, P0 - .002, P1 + .002), (Y1, Y1 + .003, P0 - .002, P1 + .002), (Y0, Y1, P0 - .003, P0), (Y0, Y1, P1, P1 + .003)): p.box(.0014, W - .0006, *a, 'bore', edge=0)
    # over the irons the end next to the eye is cut away, and a kick brings more of it there: he must see a solid gun then, not a hollow one
    for i in range(12):
        z = -.010 - .016 * i; x1 = .0002 if P0 - .003 < z < P1 + .003 else W - .0012
        p._solid([[[-W + .0012, -.0395, z], [x1, -.0395, z], [x1, TOP - .0025, z], [-W + .0012, TOP - .0025, z]]], 'bore', edge=0, noise=0)
    # pressed ribs and panels of both sides
    for s, sd in ((1, 'R'), (-1, 'L')):
        x0, x1 = s * (W - .0008), s * (W + .0011)
        r = p.box(x0, x1, -.0330, -.0270, -.199, -.030, 'park', bevel=.0010, gloss=.45)                     # long pressed rib
        p.box(x0, x1, .0135, .0168, -.198, -.026, 'park', bevel=.0008, gloss=.45)                            # and the bead under the top edge
        # welded front plate with its rivets
        p.box(s * (W - .001), s * (W + .0016), -.0395, .0165, FRONT + .0008, FRONT + .013, 'park', bevel=.0008, gloss=.45).screw(sd, FRONT + .0068, .0095).screw(sd, FRONT + .0068, -.0215).screw(sd, FRONT + .0068, -.0365, 0)
    # text and marks
    k = dict(bevel=.0012, gloss=.45, noise=.012)
    l = p.box(-W - .0010, -W + .001, -.0225, .0115, -.1650, -.0200, 'park', **k)                              # pressed panels: name on the left, number on the right
    # a W wants five pixels, the small letters have three
    l.text('L', p_(-62), p_(-2), 'B', 4).text('L', p_(-52), p_(-2), 'K-12', 4)
    for i, r in enumerate(('#...#', '#...#', '#.#.#', '#.#.#', '.#.#.')):
        for j, c in enumerate(r): c == '#' and l.dot('L', p_(-57.5 + j), p_(2.5 - i), 4)
    l.text('L', p_(-62), p_(-8), '12 GA 3 IN', 3).screw('L', -.0260, .0060).screw('L', -.0260, -.0170)
    r = p.box(W - .001, W + .0010, -.0225, .0115, -.0760, -.0200, 'park', **k)
    r.text('R', p_(-10), p_(-8), '0417', 3).screw('R', -.0705, .0060, 0).screw('R', -.0255, .0060, 0).line('R', -.0640, .0062, -.0320, .0062, 1).line('R', -.0640, .0036, -.0320, .0036, 1)
    p.slab([(-.0905, -.0130), (-.0905, .0110), (-.0800, .0100), (-.0800, -.0120)], W - .001, W + .0042, 'park', bevel=.0012, gloss=.45).line('R', -.0855, -.011, -.0855, .010, 3)  # turns the cases away from him
    p.slab([(-.1880, -.0120), (-.1720, -.0120), (-.1720, .0040), (-.1760, .0090), (-.1880, .0090)], -W - .0022, -W + .001, 'steel', bevel=.0010, gloss=.5).grid('L', -.186, .0005, -.174, .0065, 2, 1, 3, 'ribs_u').screw('L', -.1800, -.0070, 0)   # bolt release
    o.wear('T', .22)
    # lower front: the loading port with its lifter
    o.hole('B', p_(-78), p_(-4), p_(-55), p_(4)).frame('B', p_(-79), p_(-5), p_(-54), p_(5), 3, 1)
    p.box(-.0125, .0125, -.0235, -.0225, -.200, -.136, 'bore', edge=0)
    for s in (1, -1): p.box(s * .0102, s * .0125, -.0395, -.0225, -.200, -.136, 'bore', edge=0)
    for a in ((-.2005, p_(-78)), (p_(-55), -.136)): p.box(-.0102, .0102, -.0395, -.0225, *a, 'bore', edge=0)
    lf = p.slab([(-.140, -.0375), (-.140, -.0345), (-.192, -.0300), (-.196, -.0330)], -.0086, .0086, 'grey', gloss=.6); lf.rect('B', -.190, -.0014, -.158, .0014, 0)
    # back plate: what he looks at all day
    k = p.box(-.0135, .0135, -.0425, .0085, -.001, .0009, 'park', bevel=.002, gloss=.4)
    k.screw('K', -.0088, .0040).screw('K', .0088, .0040).screw('K', 0, -.036)
    # ---- trigger group: its own housing, held by two cross pins
    h = p.slab([(-.004, -.0405), (-.130, -.0405), (-.130, -.0500), (-.124, -.0535), (-.016, -.0535), (-.004, -.0500)], -.0148, .0148, 'poly', bevel=.0022, gloss=.25)
    h.line('RL', -.126, -.0452, -.008, -.0452, 1).line('RL', -.126, -.0478, -.008, -.0478, 3)
    h.rect('B', -.100, -.0040, -.036, .0040, 0)
    for z, y in ((-.120, -.0405), (-.0200, -.0405)): p.pin('x', z, y, .0036, -W - .0016, W + .0016, 'grey', gloss=.6).screw('RL', z, y)
    # guard: a loop one can look through
    g = dict(mat='poly', gloss=.25)
    p.slab([(-.1170, -.0520), (-.1100, -.0520), (-.1085, -.0770), (-.1130, -.0835), (-.1170, -.0800)], -.0062, .0062, bevel=.0014, **g)
    p.slab([(-.1130, -.0835), (-.1085, -.0785), (-.0360, -.0785), (-.0320, -.0835)], -.0062, .0062, bevel=.0014, **g).grid('B', -.105, -.006, -.040, .006, 2, 1, 3, 'ribs_v')
    p.slab([(-.0380, -.0790), (-.0320, -.0835), (-.0140, -.0600), (-.0130, -.0520), (-.0215, -.0520)], -.0062, .0062, bevel=.0014, **g)
    # safety lever in front of the trigger, both sides
    for s, sd in ((1, 'R'), (-1, 'L')):
        p.pin('x', -.0985, -.0480, .0042, s * .0145, s * .0172, 'grey', gloss=.6).screw(sd, -.0985, -.0480, 1)
        p.slab([(-.1010, -.0495), (-.0965, -.0495), (-.0945, -.0610), (-.0985, -.0625)], s * .0128, s * .0160, 'grey', bevel=.0008, gloss=.6)
        h.dot(sd, -.1065, -.0503, (214, 38, 28)).dot(sd, -.0895, -.0503, (200, 202, 206))
    p.group('trigger', (0, -.0530, -.0746))
    p.slab([(-.0800, -.0520), (-.0700, -.0520), (-.0715, -.0610), (-.0765, -.0700), (-.0800, -.0715), (-.0815, -.0690), (-.0780, -.0610)], -.0030, .0030, 'grey', bevel=.0007, gloss=.6).grid('F', -.003, -.072, .003, -.052, 2, 1, 3, 'ribs_u')
    # ---- bolt with the cocking handle: goes back with every shot
    p.group('charge', (.012, .002, -.135))
    b = p.box(.0024, .0138, -.0096, .0122, P0 + .0010, -.0935, 'grey', bevel=.0022, gloss=.75)
    b.rect('R', P0, -.0010, -.150, .0002, 1).line('R', -.146, -.0090, -.146, .012, 0).line('R', -.1435, -.0090, -.1435, .012, 4).slots('R', -.124, -.006, -.100, .009, 5, 1).text('R', -.130, .0050, '', 4)
    p.box(.0125, .0146, .0052, .0090, P0 + .0010, -.150, 'steel', bevel=.0006, gloss=.6)                    # extractor
    p.box(.0120, .0245, -.0032, .0028, -.1690, -.1590, 'grey', bevel=.0012, gloss=.7)                         # arm of the handle
    p.pin('x', -.1640, -.0002, .0066, .0225, .0245, 'grey', gloss=.7)
    p.pin('x', -.1640, -.0002, .0058, .0245, .0365, 'steel', gloss=.6).grid('TBFK', -1, -1, 1, 1, 2, 1, 3, 'ribs_u').screw('R', -.1640, -.0002, 1)
    p.main()
    # ---- sockets
    p.socket('stock', (0, STOCK_Y, 0)).socket('barrel', (0, 0, FRONT)).socket('mag', (0, TUBE_Y, FRONT)).socket('handguard', (0, TUBE_Y, FRONT))
    p.socket('side_saddle', (-W, -.0215, -.1016)).socket('rear_sight', (0, TOP, -.0150))
    p.hand('support', 'pump_wrap', (0, TUBE_Y, -.310), (-.20397, -.67705, .67705, .20397))
    if rail:
        p.box(-.0098, .0098, TOP - .001, TOP + .0012, -.190, -.040, 'steel', gloss=.5)
        p.rail(-.190, -.040, TOP + .0004, 'steel', pitch=.0115, gloss=.5).socket('optic', (0, TOP + .0070, -.1340))
        for z in (-.183, -.047): p.box(-.0125, .0125, TOP - .002, TOP + .0024, z - .004, z + .004, 'steel', bevel=.001, gloss=.5)
    else:
        # plain top: a matted strip with a groove against glare
        t = p.box(-.0085, .0085, TOP - .001, TOP + .0014, -.196, -.040, 'park', bevel=.0010, gloss=.2)
        t.grid('T', -.193, -.0075, -.043, .0075, 2, 1, 3, 'ribs_u')
    return p
base('Bulwark_Base_NoRail', False)
base('Bulwark_Base_Rail', True)


# ================================================================ barrels. Own space: the axis, 0 where it enters the receiver
def barrel(id, L, shields):
    p = G.part(id, 'Barrels', ['barrel'])
    zs = -(L - .032)  # front sight
    n = p.lathe([(.002, .0168), (-.0105, .0168), (-.0125, .0148), (-.0185, .0148)], 'park', n=12, gloss=.45)
    n.grid('RLTB', -.010, -.02, -.001, .02, 3, 1, 3, 'ribs_v')
    b = p.lathe([(0, BAR_R), (-(L - .0125), BAR_R), (-(L - .0125), .0107), (-L, .0107)], 'park', n=12, gloss=.5, noise=.02)
    b.grid('RLTB', -L, -.02, -(L - .0115), .02, 2, 1, 3, 'ribs_v')
    # muzzle: a bright crown round a dark bore
    b.paint(lambda im, U, V, f: im.__setitem__(U * U + V * V < BORE_R ** 2, (9, 9, 10)), 'F')
    # front sight: a tower on two bands, ears either side of the post
    f = LINE
    for z in (zs + .0155, zs - .0095): p.tube(z - .0040, z + .0040, .0146, 'steel', n=12, gloss=.5)
    t = p.slab([(zs + .0210, .0110), (zs + .0205, .0150), (zs + .0050, .0290), (zs - .0105, .0290), (zs - .0140, .0250), (zs - .0140, .0110)], -.0068, .0068, 'steel', bevel=.0012, gloss=.45)
    t.pocket('RL', zs - .0075, .0165, zs + .0010, .0225).screw('RL', zs + .0065, .0150, 0)
    t.grid('K', -.006, .012, .006, .0285, 2, 1, 3, 'ribs_u')
    for s in (1, -1): p.slab([(zs + .0040, .0270), (zs + .0010, .0385), (zs - .0070, .0405), (zs - .0105, .0385), (zs - .0105, .0270)], s * .0052, s * .0080, 'steel', bevel=.0006, gloss=.45).screw('RL', zs - .0035, .0325, 0)
    p.slab([(zs - .0010, .0285), (zs - .0022, f), (zs - .0048, f), (zs - .0048, .0285)], -.0013, .0013, 'grey', gloss=.3).rect('K', -.002, f - .0040, .002, f, (200, 202, 206))
    p.irons(front=(0, f, zs - .0035))
    p.socket('muzzle', (0, 0, -L)).socket(shields, (0, 0, -.0185)).socket('front_sight', (0, .0290, zs - .0035))
barrel('Bulwark_Barrel_Short_15', .385, 'heatshield_short')   # too short for the long shroud
barrel('Bulwark_Barrel_Standard_19', .480, 'heatshield')
barrel('Bulwark_Barrel_Long_22', .560, 'heatshield')


# ================================================================ the shroud
def shroud(id, L, rows, fill, short=True):
    p = G.part(id, 'HeatShields', ['heatshield', 'heatshield_short'][:1 + short])   # the first name is the slot
    n, r = 5, .0198
    a = shell(p, r - .0013, r, -5, 185, n, -L + .004, -.004, 'steel', gloss=.45, noise=.02)
    a.vents('RLTB', -L + .012, -.012, rows, fill, 1, 0)
    # rolled ends and folded lower edges, both proud of the sheet
    for z0, z1 in ((-.008, 0), (-L, -L + .008)): shell(p, r - .0016, r + .0013, -9, 189, 5, z0, z1, 'steel', gloss=.5)
    if L > .25: shell(p, r - .0016, r + .0010, -7, 187, 5, -L / 2 - .003, -L / 2 + .003, 'steel', gloss=.5)
    for s in (1, -1):
        p.box(s * (r - .0022), s * (r + .0016), -.0062, -.0012, -L + .001, -.001, 'steel', bevel=.0010, gloss=.5)
        # stand-offs to the barrel, with their screws
        for z in (-.004, -L + .004):
            p.box(s * .0100, s * (r - .0012), -.0045, .0030, z - .0036, z + .0036, 'park', edge=.6)
            p.pin('x', z, .0002, .0030, s * (r - .001), s * (r + .0026), 'grey', n=6, gloss=.6).screw('RL', z, .0002, 0)
shroud('Bulwark_HeatShield_Full', .3650, 18, .62, False)
shroud('Bulwark_HeatShield_Carbine', .2900, 14, .62)
shroud('Bulwark_HeatShield_Half', .1700, 8, .62)


# ================================================================ magazine tubes. Own space: their axis
def tube(id, L, zc):
    p = G.part(id, 'Mags', ['mag'])
    t = p.tube(-L + .020, .004, .0130, 'park', n=12, gloss=.5, noise=.02)
    t.line('RL', -L + .05, -.0010, zc - .012 if L > .4 else -L + .034, -.0010, 1)
    # end cap: stout, fluted, a step in front, with a notch for a coin
    c = p.lathe([(-L + .0260, .0143), (-L + .0245, .0157), (-L + .0045, .0157), (-L + .0025, .0140), (-L + .0025, .0105), (-L, .0095)], 'steel', n=12, gloss=.55)
    c.grid('RLTB', -L + .0060, -.02, -L + .0225, .02, 3, 0, 3, 'ribs_v').rect('F', -.0070, -.0014, .0070, .0014, 0)
    # sling loop below it
    p.box(-.0030, .0030, -.0195, -.0145, -L + .010, -L + .018, 'steel', bevel=.0008, gloss=.5)
    ring(p, .0042, .0062, -L + .0125, -L + .0152, 'grey', y=-.0240, n=6, gloss=.6)
    # clamp that holds barrel and tube together: two bands, a waist and its bolt
    a, b = zc - .0060, zc + .0060
    p.tube(a, b, .0155, 'steel', n=10, gloss=.5).line('RLTB', zc, -.02, zc, .02, 1)
    p.tube(a, b, .0147, 'steel', y=-TUBE_Y, n=10, gloss=.5)
    p.box(-.0125, .0125, .0050, -TUBE_Y - .0050, a, b, 'steel', bevel=.0015, gloss=.5)
    p.pin('x', zc, -TUBE_Y / 2, .0038, -.0152, .0152, 'grey', n=6, gloss=.6).screw('RL', zc, -TUBE_Y / 2, 1)
    p.socket('light', (0, 0, -L + .003))
tube('Bulwark_Mag_Tube_5', .352, -.3245)
tube('Bulwark_Mag_Tube_8', .447, -.3950)
tube('Bulwark_Mag_Tube_10', .535, -.4850)


# ================================================================ forends. Own space: axis of the tube, 0 at the receiver. The whole part slides
WRAP = (-.20397, -.67705, .67705, .20397)
def body(p, z0, z1, mat='poly', x=.0212, lo=-.0300, up=.0125, b=.0070, side=True, **k):
    """the block round the tube, and the two walls that reach up beside the shroud"""
    q = [(-x + b, lo), (x - b, lo), (x, lo + b), (x, up), (-x, up), (-x, lo + b)]
    o = p.loft([(z0, q), (z1, q)], mat, gloss=.22, **k)
    if side:
        for s in (1, -1): p.box(s * .0165, s * x, up - .001, up + .0085, z0 + .002, z1 - .002, mat, bevel=.0016, gloss=.22)
    return o
def ribs(p, z0, z1, n, x=.0238, lo=-.0325, up=.0160, b=.0080, mat='poly', w=.52):
    """bands all the way round: what the hand gets hold of"""
    q = [(-x + b, lo), (x - b, lo), (x, lo + b), (x, up), (x - .003, up + .003), (.0165, up + .003), (.0165, .0118), (-.0165, .0118), (-.0165, up + .003), (-x + .003, up + .003), (-x, up), (-x, lo + b)]
    d = (z1 - z0) / n
    for i in range(n):
        a = z0 + d * (i + .5 - w / 2); p.loft([(a, q), (a + d * w, q)], mat, gloss=.25)
def ends(p, z0, z1, x=.0245, lo=-.0335, up=.0210):
    """thicker lips in front and behind"""
    for a, b in ((z0, z0 + .012), (z1 - .010, z1)):
        q = lambda k: [(-x + .009 + k, lo + k), (x - .009 - k, lo + k), (x - k, lo + .009 + k), (x - k, up - .003), (x - .003, up - k), (.0168, up - k), (.0168, .0118), (-.0168, .0118), (-.0168, up - k), (-x + .003, up - k), (-x + k, up - .003), (-x + k, lo + .009 + k)]
        c = .0018; p.loft([(a, q(c)), (a + c, q(0)), (b - c, q(0)), (b, q(c))], 'poly', gloss=.25).screw('RL', (a + b) / 2, .0065, 0)
def bars(p, z=-.012):
    """action bars: they run back into the receiver"""
    for s in (1, -1): p.box(s * .0140, s * .0158, -.0040, .0060, z, .030, 'grey', gloss=.6)
Z0, Z1 = -.2090, -.0080

p = G.part('Bulwark_Forend_Ribbed', 'Forends', ['handguard'])
body(p, Z0 + .003, Z1 - .003); ribs(p, Z0 + .014, Z1 - .012, 12); ends(p, Z0, Z1); bars(p)
# the catch that locks it for self-loading, underneath
p.box(-.0075, .0075, -.0362, -.0315, -.1130, -.0930, 'steel', bevel=.0014, gloss=.5).grid('B', -.111, -.006, -.095, .006, 2, 1, 3, 'ribs_v')
p.hand('support', 'pump_wrap', (0, .0045, -.1050), WRAP)

p = G.part('Bulwark_Forend_Rail', 'Forends', ['handguard'])
o = body(p, Z0 + .003, Z1 - .003, x=.0200, lo=-.0255, mat='poly'); o.slots('RL', -.118, -.0120, -.022, .0040, 6, 0)
o.grid('RL', -.110, -.0200, -.024, -.0140, 2, 1, 3, 'dots')
ends(p, Z0, Z1, x=.0218, lo=-.0280, up=.0205); bars(p)
p.rail(-.195, -.022, -.0255, 'steel', 'B', pitch=.0123, gloss=.5)
p.box(.0190, .0214, -.0095, .0095, -.197, -.128, 'steel', bevel=.0010, gloss=.5).screw('R', -.1320, 0, 0)
p.rail(-.195, -.136, .0208, 'steel', 'R', x=0, gloss=.5)
p.box(-.0214, -.0190, -.0095, .0095, -.197, -.128, 'steel', bevel=.0010, gloss=.5).text('L', -.180 + .008, -.0055, 'PULL', 3)
p.socket('rail_side', (.0274, 0, -.1650), (0, 0, .70711, .70711)).socket('underbarrel', (0, -.0318, -.1150))
p.hand('support', 'pump_wrap', (0, .0040, -.1050), WRAP)

p = G.part('Bulwark_Forend_Vertical_Grip', 'Forends', ['handguard'])
body(p, Z0 + .003, Z1 - .003, lo=-.0270).slots('RL', -.1220, -.0130, -.0720, .0030, 4, 0).grid('RL', -.1220, -.0205, -.0720, -.0160, 2, 1, 3, 'dots'); ribs(p, Z0 + .014, -.128, 4, lo=-.0290); ribs(p, -.068, Z1 - .012, 3, lo=-.0290); ends(p, Z0, Z1, lo=-.0300); bars(p)
g = p.slab([(-.1240, -.0250), (-.0720, -.0250), (-.0800, -.0360), (-.0805, -.1080), (-.0835, -.1160), (-.1115, -.1160), (-.1145, -.1080), (-.1125, -.0900), (-.1150, -.0740), (-.1120, -.0580), (-.1145, -.0420)], -.0145, .0145, 'poly', bevel=.0050, gloss=.22)
g.grid('RL', -.1080, -.1020, -.0860, -.0460, 2, 1, 3, 'diamond').grid('K', -.010, -.106, .010, -.042, 3, 1, 3, 'ribs_u')
p.slab([(-.1135, -.1150), (-.0820, -.1150), (-.0810, -.1205), (-.1145, -.1205)], -.0155, .0155, 'rubber', bevel=.0014, gloss=.15)
p.hand('support', 'vwrap', (0, -.0660, -.0975), (0, -.70711, 0, .70711))

p = G.part('Bulwark_Forend_Angled_Fore', 'Forends', ['handguard'])
body(p, Z0 + .003, Z1 - .003, lo=-.0250); ribs(p, Z0 + .014, -.152, 3, lo=-.0275); ribs(p, -.062, Z1 - .012, 3, lo=-.0275); ends(p, Z0, Z1, lo=-.0285); bars(p)
g = p.slab([(-.1880, -.0200), (-.0600, -.0200), (-.0640, -.0560), (-.0720, -.0620), (-.0820, -.0600), (-.1840, -.0290)], -.0165, .0165, 'poly', bevel=.0050, gloss=.22)
g.grid('B', -.180, -.011, -.090, .011, 3, 1, 3, 'ribs_v').grid('RL', -.150, -.0330, -.072, -.0240, 2, 1, 3, 'dots').grid('K', -.011, -.055, .011, -.026, 3, 1, 3, 'ribs_u')
for sg in (1, -1): p.slab([(-.1460, -.0110), (-.1460, .0060), (-.0680, .0060), (-.0680, -.0160), (-.0900, -.0160)], sg * .0205, sg * .0226, 'rubber', bevel=.0010, gloss=.15).grid('RL', -.1420, -.0080, -.0720, .0035, 2, 1, 3, 'dots')
p.hand('support', 'pump_wrap', (0, -.0030, -.1120), WRAP)


# ================================================================ stocks. Own space: the socket at the back of the receiver
Y = lambda y: y - STOCK_Y                                   # gun space -> stock space
cz = lambda y: .0318 + (-.0762 - y) * .287                 # middle of the grip at a height
HAND = ('primary', 'pistol_grip', (0, -.0762, .03175), (-.1, .7, -.1, .7))
def grip(p):
    """pistol grip, and the block that carries it"""
    f = lambda y, d: (cz(y) + d, y)
    g = p.slab([f(-.030, -.0200), f(-.046, -.0165), f(-.056, -.0185), f(-.074, -.0165), f(-.090, -.0185), f(-.106, -.0170), f(-.122, -.0185), f(-.1295, -.0170), f(-.1295, .0175), f(-.112, .0165), f(-.080, .0150), f(-.052, .0165), f(-.040, .0230), f(-.030, .0240)], -.0145, .0145, 'poly', bevel=.0048, gloss=.22)
    g.paint(tilted, 'RL').grid('F', -.0095, -.120, .0095, -.050, 3, 1, 3, 'ribs_u').grid('K', -.0095, -.120, .0095, -.050, 2, 1, 3, 'diamond')
    p.slab([f(-.1265, -.0190), f(-.1265, .0190), f(-.1325, .0205), f(-.1325, -.0170)], -.0150, .0150, 'rubber', bevel=.0014, gloss=.15).screw('B', cz(-.133), 0)
    p.hand(*HAND); return g
def tilted(im, U, V, f):
    """chequering in a panel that leans with the grip"""
    from kit import MAT
    T = MAT[f.mat]; u = U - (.0318 + (-.0762 - V) * .287); m = (abs(u) < .0095) & (V > -.121) & (V < -.052); e = (abs(u) < .0120) & (V > -.1235) & (V < -.0495) & ~m
    import numpy as np
    a, b = np.floor(U / PX + 1e-6).astype(int), np.floor(V / PX + 1e-6).astype(int)
    im[m & (((a + b) % 4 == 0) | ((a - b) % 4 == 0))] = T[1]; im[m & ((a + b) % 4 == 2) & ((a - b) % 4 == 2)] = T[3]; im[e & (np.abs(u) > .0095)] = T[1]
def tang(p, mat='poly'):
    """from the back of the receiver down into the grip"""
    t = p.slab([(-.0005, Y(.0060)), (.0080, Y(.0060)), (.0150, Y(-.0040)), (.0215, Y(-.0220)), (.0300, Y(-.0360)), (.0430, Y(-.0440)), (.0440, Y(-.0490)), (.0360, Y(-.0560)), (-.0005, Y(-.0560))], -.0150, .0150, mat, bevel=.0036, gloss=.25)
    t.screw('RL', .0090, Y(-.0470)).screw('RL', .0070, Y(-.0080)).line('RL', .0040, Y(-.0400), .0230, Y(-.0400), 1); return t
def hinge(p):
    """the block the folding stock turns in, on the upper back of the receiver"""
    b = p.slab([(-.0010, Y(.0140)), (-.0010, Y(.0250)), (.0040, Y(.0300)), (.0140, Y(.0300)), (.0185, Y(.0260)), (.0185, Y(.0130)), (.0110, Y(.0040)), (.0005, Y(.0040))], -.0164, .0164, 'park', bevel=.0016, gloss=.45)
    b.grid('T', .0045, -.0095, .0135, .0095, 3, 1, 3, 'ribs_v').pocket('K', -.0050, Y(.0150), .0050, Y(.0265)).screw('RL', .0060, Y(.0120), 0)
    for s in (1, -1): p.slab([(.0010, Y(.0170)), (.0010, Y(.0290)), (.0040, Y(.0312)), (.0150, Y(.0312)), (.0174, Y(.0290)), (.0174, Y(.0170)), (.0150, Y(.0155)), (.0040, Y(.0155))], s * .0211, s * .0232, 'park', bevel=.0008, gloss=.45)
    p.pin('x', .0100, Y(.0235), .0046, -.0246, .0246, 'grey', n=8, gloss=.65).screw('RL', .0100, Y(.0235), 1)
def rails(p, a, b, h=.0056):
    """two stamped arms from the pin at a to b, each (z, y)"""
    d = (b[0] - a[0], b[1] - a[1]); l = math.hypot(*d); d = (d[0] / l, d[1] / l); n = (-d[1], d[0]) if d[0] > 0 else (d[1], -d[0])
    at = lambda t, s: (a[0] + d[0] * t + n[0] * s, a[1] + d[1] * t + n[1] * s)
    for s in (1, -1):
        o = p.slab([at(-.0075, -.0035), at(-.0075, .0035), at(-.0040, .0074), at(.0060, .0074), at(.0130, h), at(l, h), at(l, -h), at(.0130, -h), at(.0060, -.0074), at(-.0040, -.0074)], s * .0168, s * .0208, 'park', bevel=.0009, gloss=.45)
        # a rib pressed into the sheet, and lightening holes
        q = [at(.030, -.0021), at(.030, .0021), at(l - .020, .0021), at(l - .020, -.0021)]
        p.slab(q, s * .0205, s * .0218, 'park', bevel=.0005, gloss=.5)
        for k in (.021, l - .011): o.screw('RL', *at(k, 0), 0)
    return at
def hook(p, c, a0, a1, x=.0060):
    return p.slab(arc(*c, .0185, .0225, a0, a1, 9), -x, x, 'grey', bevel=.0008, gloss=.55)

p = G.part('Bulwark_Stock_Top_Folder', 'Stocks', ['stock'])
grip(p); tang(p); hinge(p)
at = rails(p, (.0100, Y(.0235)), (.2440, Y(.0235)), .0068)
p.box(-.0170, .0170, Y(.0238), Y(.0256), .2000, .2520, 'park', gloss=.4).frame('TB', .2060, -.0110, .2440, .0110, 1, 3)     # tie plate at the butt
back = [(.2660, Y(.0270)), (.2600, Y(.0080)), (.2575, Y(-.0150)), (.2580, Y(-.0420)), (.2620, Y(-.0680)), (.2690, Y(-.0890)), (.2740, Y(-.0980))]
bp = p.slab(back + [(z - .0062, y + .0010) for z, y in back[::-1]], -.0195, .0195, 'park', bevel=.0014, gloss=.45, noise=.012)
bp.grid('K', -.0150, Y(-.0930), .0150, Y(.0200), 3, 1, 3, 'ribs_u').frame('K', -.0170, Y(-.0955), .0170, Y(.0235), 3, 1)
p.slab([(.2690, Y(.0310)), (.2520, Y(.0310)), (.2480, Y(.0280)), (.2480, Y(.0230)), (.2640, Y(.0230))], -.0195, .0195, 'park', bevel=.0014, gloss=.45)   # rolled top
p.slab([(.2670, Y(-.0960)), (.2700, Y(-.1050)), (.2760, Y(-.1060)), (.2800, Y(-.1000)), (.2760, Y(-.0940))], -.0195, .0195, 'park', bevel=.0014, gloss=.45)  # and toe
for s in (1, -1):  # gussets, one with the sheet of the arms
    q = p.slab([(.1980, Y(.0290)), (.2560, Y(.0290)), (.2560, Y(-.0100)), (.2560, Y(-.0400)), (.2600, Y(-.0720)), (.2500, Y(-.0700)), (.2400, Y(-.0480)), (.2360, Y(-.0220)), (.2290, Y(-.0010)), (.2160, Y(.0130)), (.1980, Y(.0185))], s * .0180, s * .0214, 'park', bevel=.0010, gloss=.45, noise=.012)
    q.screw('RL', .2420, Y(.0215), 1).screw('RL', .2130, Y(.0235), 0).screw('RL', .2480, Y(-.0230), 0)
# the carry hook on its pivot
p.pin('x', .2490, Y(-.0530), .0050, -.0236, .0236, 'grey', gloss=.6).screw('RL', .2490, Y(-.0530), 1)
hook(p, (.2285, Y(-.0530)), -200, 0, .0075).grid('B', 0, -.004, .3, .004, 2, 1, 3, 'ribs_v')

p = G.part('Bulwark_Stock_Top_Folder_Folded', 'Stocks', ['stock'])
grip(p); tang(p); hinge(p)
rails(p, (.0100, Y(.0235)), (-.2140, Y(.0235)), h=.0055)
p.box(-.0170, .0170, Y(.0222), Y(.0240), -.2160, -.1960, 'park', gloss=.4)
# the butt plate lies on the shroud, its hollow side down
q = [(-.1980, Y(.0255)), (-.2160, Y(.0282)), (-.2400, Y(.0290)), (-.2700, Y(.0290)), (-.2960, Y(.0275)), (-.3180, Y(.0240))]
bp = p.slab(q + [(z, y - .0045) for z, y in q[::-1]], -.0190, .0190, 'park', bevel=.0014, gloss=.45); bp.grid('T', -.3120, -.0150, -.2060, .0150, 3, 1, 3, 'ribs_v').frame('T', -.3150, -.0165, -.2030, .0165, 3, 1)
for s in (1, -1):
    p.slab([(-.2000, Y(.0275)), (-.2920, Y(.0265)), (-.3060, Y(.0225)), (-.2800, Y(.0195)), (-.2000, Y(.0195))], s * .0172, s * .0196, 'park', bevel=.0008, gloss=.45).screw('RL', -.2120, Y(.0235), 1)
p.pin('x', -.2660, Y(.0238), .0040, -.0212, .0212, 'grey', gloss=.6).screw('RL', -.2660, Y(.0238), 1)

p = G.part('Bulwark_Stock_Fixed', 'Stocks', ['stock'])
grip(p)
o = p.slab([(-.0005, Y(.0075)), (.0140, Y(.0075)), (.0340, Y(-.0070)), (.0700, Y(-.0100)), (.0900, Y(.0010)), (.2580, Y(.0000)), (.2580, Y(-.1290)), (.2380, Y(-.1290)), (.2000, Y(-.0980)), (.1280, Y(-.0690)), (.0820, Y(-.0610)), (.0560, Y(-.0560)), (.0450, Y(-.0500)), (-.0005, Y(-.0530))], -.0168, .0168, 'poly', bevel=.0050, gloss=.22)
o.line('RL', .0860, Y(-.0140), .2480, Y(-.0140), 1).line('RL', .0860, Y(-.0165), .2480, Y(-.0165), 3).screw('RL', .0100, Y(-.0420)).screw('RL', .0100, Y(-.0060))
for sd in 'RL': o.slots(sd, .1500, Y(-.0560), .2200, Y(-.0290), 4, 0)
o.pocket('RL', .2330, Y(-.1130), .2430, Y(-.1040)).frame('RL', .1400, Y(-.0630), .2300, Y(-.0220), 1, 3).grid('RL', .0560, Y(-.0500), .0860, Y(-.0220), 2, 1, 3, 'dots')
c = p.slab([(.0960, Y(-.0010)), (.1040, Y(.0110)), (.2260, Y(.0110)), (.2340, Y(-.0010)), (.2340, Y(-.0100)), (.0960, Y(-.0100))], -.0182, .0182, 'rubber', bevel=.0045, gloss=.15); c.grid('T', .1060, -.0120, .2250, .0120, 4, 1, 3, 'ribs_v')   # cheek rest
for z in (.1180, .2120): p.pin('x', z, Y(-.0060), .0030, -.0192, .0192, 'grey', n=6, gloss=.6)
b = p.slab([(.2570, Y(.0030)), (.2720, Y(.0030)), (.2790, Y(-.0040)), (.2770, Y(-.0600)), (.2790, Y(-.1270)), (.2740, Y(-.1330)), (.2570, Y(-.1330))], -.0185, .0185, 'rubber', bevel=.0035, gloss=.12)
b.grid('K', -.0150, Y(-.1280), .0150, Y(-.0010), 3, 0, 3, 'ribs_u').line('RL', .2640, Y(-.1300), .2640, Y(.0010), 3).line('RL', .2690, Y(-.1300), .2690, Y(.0010), 1)
p.box(-.0040, .0040, Y(-.1240), Y(-.1080), .2180, .2260, 'steel', gloss=.5); ring(p, .0045, .0066, .2205, .2232, 'grey', y=Y(-.1300), n=8, gloss=.6)

p = G.part('Bulwark_Stock_Pistol_Grip_End_Cap', 'Stocks', ['stock'])
grip(p); tang(p)
e = p.box(-.0140, .0140, Y(-.0300), Y(.0130), -.0010, .0060, 'steel', bevel=.0035, gloss=.5)
e.screw('K', 0, Y(.0060)); p.box(-.0052, .0052, Y(.0045), Y(.0110), .0050, .0130, 'steel', bevel=.0010, gloss=.5)
ring(p, .0070, .0094, .0085, .0115, 'grey', y=Y(-.0010), n=8, gloss=.6)


# ================================================================ sights
p = G.part('Bulwark_Sight_Flip_Rear', 'Sights', ['rear_sight']); h = LINE - TOP
def foot(p):
    b = p.slab([(-.0120, 0), (-.0120, .0040), (-.0090, .0062), (.0090, .0062), (.0120, .0040), (.0120, -.0005)], -.0102, .0102, 'steel', bevel=.0009, gloss=.5)
    b.screw('T', .0085, .0055, 0); p.pin('x', -.0010, .0068, .0030, -.0126, .0126, 'grey', n=6, gloss=.6); return b
foot(p); p.box(-.0034, .0034, .0055, h - .0056, -.0022, .0008, 'steel', gloss=.5)
ring(p, .0050, .0074, -.0026, .0012, 'steel', y=h, n=8, gloss=.4)
for s in (1, -1): p.slab([(-.0060, .0040), (-.0040, .0175), (.0010, .0205), (.0040, .0175), (.0060, .0040)], s * .0094, s * .0114, 'steel', bevel=.0006, gloss=.5)
p.irons(rear=(0, h, 0), kind='ring')
p = G.part('Bulwark_Sight_Flip_Rear_Folded', 'Sights', ['rear_sight'])
foot(p); p.box(-.0034, .0034, .0062, .0080, -.0010, .0060, 'steel', gloss=.5); p.box(-.0070, .0070, .0062, .0084, .0050, .0170, 'steel', bevel=.001, gloss=.5).rect('T', .0080, -.0030, .0140, .0030, 0)
p = G.part('Bulwark_Sight_Open_Notch', 'Sights', ['rear_sight'])
b = p.slab([(-.0150, 0), (-.0150, .0030), (.0060, .0130), (.0095, .0130), (.0095, 0)], -.0092, .0092, 'steel', bevel=.0010, gloss=.45); b.grid('T', -.014, -.007, .004, .007, 2, 1, 3, 'ribs_v')
for s in (1, -1): p.box(s * .0022, s * .0092, .0125, h, .0062, .0094, 'steel', gloss=.3).rect('K', s * .0045 - .0013, h - .0050, s * .0045 + .0013, h - .0024, (200, 202, 206))
p.irons(rear=(0, h, .0080), kind='open')
p = G.part('Bulwark_FrontSight_Fiber_Rod', 'FrontSights', ['front_sight'])
p.box(-.0042, .0042, -.0010, .0030, -.0050, .0055, 'steel', bevel=.0006, gloss=.5); p.tube(-.0040, .0070, .0021, 'red', y=.0066, n=6, cls='glow'); p.box(-.0030, .0030, .0025, .0050, -.0040, .0010, 'steel', gloss=.5)
p.irons(front=(0, .0085, 0))
p = G.part('Bulwark_FrontSight_Big_Dot', 'FrontSights', ['front_sight'])
p.slab([(.0050, -.0010), (.0030, .0085), (-.0050, .0085), (-.0060, -.0010)], -.0032, .0032, 'steel', bevel=.0006, gloss=.4).paint(lambda im, U, V, f: im.__setitem__(U * U + (V - .0050) ** 2 < .0031 ** 2, (246, 247, 248)), 'K')
p.irons(front=(0, .0085, 0))


# ================================================================ what fits from the game's other pump gun, and everything shared
for i in ('Flush_Choke', 'Extended_Ported', 'Duckbill', 'Breacher_Standoff', 'Brake'): G.borrow('pump', 'Shotgun_Muzzle_' + i, 'Bulwark_Muzzle_' + i)
for i in ('4', '6', 'Slug', 'Hook_Loop_Card', 'Rail'): G.borrow('pump', 'Shotgun_Saddle_' + i, 'Bulwark_Saddle_' + i)
for i in ('Light', 'Slotted', 'Wood'): G.borrow('pump', 'Shotgun_Pump_' + i, 'Bulwark_Pump_' + i)
for i in ('Pistol_Grip_Collapsible', 'Wood_Classic', 'Birdshead_Grip'): G.borrow('pump', 'Shotgun_Stock_' + i, 'Bulwark_Stock_' + i)
G.borrow('pump', 'Shotgun_Light_Cap_Clamp', 'Bulwark_Light_Cap_Clamp')
G.use_all()

# ================================================================ presets. The first is the gun as it is known
B = 'Bulwark_'
def preset(n, base, fin='black', **k): G.preset(B + n, B + base, {s: (i if i.split('_')[0] in ('Optic', 'RailAccessory', 'Foregrip', 'Magnifier', 'Piggyback', 'OffsetOptic') else B + i) for s, i in k.items()}, fin)
preset('Standard', 'Base_NoRail', barrel='Barrel_Standard_19', heatshield='HeatShield_Full', muzzle='Muzzle_Flush_Choke', handguard='Forend_Ribbed', mag='Mag_Tube_8', stock='Stock_Top_Folder', rear_sight='Sight_Flip_Rear')
preset('Entry', 'Base_Rail', barrel='Barrel_Short_15', heatshield='HeatShield_Carbine', muzzle='Muzzle_Breacher_Standoff', handguard='Forend_Vertical_Grip', mag='Mag_Tube_5', light='Light_Cap_Clamp', stock='Stock_Top_Folder_Folded', optic='Optic_Red_Dot')
preset('Siege', 'Base_Rail', barrel='Barrel_Long_22', heatshield='HeatShield_Full', muzzle='Muzzle_Brake', handguard='Forend_Rail', underbarrel='Foregrip_Angled_Grip', rail_side='RailAccessory_Light_Laser_Combo', mag='Mag_Tube_10', stock='Stock_Fixed', optic='Optic_Holo', side_saddle='Saddle_6')
preset('Warden', 'Base_NoRail', 'od', barrel='Barrel_Short_15', heatshield='HeatShield_Half', muzzle='Muzzle_Duckbill', handguard='Forend_Angled_Fore', mag='Mag_Tube_5', stock='Stock_Pistol_Grip_End_Cap', rear_sight='Sight_Open_Notch', front_sight='FrontSight_Fiber_Rod', side_saddle='Saddle_Hook_Loop_Card')
preset('Marksman', 'Base_Rail', 'fde', barrel='Barrel_Standard_19', heatshield='HeatShield_Half', muzzle='Muzzle_Extended_Ported', handguard='Forend_Rail', rail_side='RailAccessory_Compact_Light', underbarrel='Foregrip_Handstop', mag='Mag_Tube_8', stock='Stock_Pistol_Grip_Collapsible', optic='Optic_Prism_4x', side_saddle='Saddle_Slug')
preset('Heirloom', 'Base_NoRail', barrel='Barrel_Long_22', muzzle='Muzzle_Extended_Ported', handguard='Pump_Wood', mag='Mag_Tube_8', stock='Stock_Wood_Classic', rear_sight='Sight_Open_Notch', front_sight='FrontSight_Big_Dot')

if __name__ == '__main__': G.build()
