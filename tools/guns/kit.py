"""Guns from code, in the look of the ones that came with the game. A gun is a set of parts; a part is solids; every flat face of a solid gets its own little
pixel painting at one pixel per 2.54 mm. numpy and Pillow only. tools/guns/README.md explains it, tools/guns/<gun>.py are the guns.

Space (source gun space): metres, x to the shooter's right, y up, the muzzle points to -z. Bore of a base part: x=0, y=0.
Sides are named by what a face looks at: R +x, L -x, T +y (top), B -y (bottom), F -z (front, muzzle), K +z (back)."""
import base64, json, math, os
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'assets', 'guns') + os.sep
PX = 0.00254            # one texel
SCALE, UVS = 16384, 32  # fixed point of the packed file
TOP = 364               # the first rows of every atlas are the shared parts (optics, grips, lights): same pixels in every family

# tones of a material, dark to light: deep shadow, shadow edge, base, lit edge, glint. Measured from the guns that came with the game
def _m(*t): return [tuple(int(c) for c in x) for x in t]
MAT = dict(
    poly=_m((20, 20, 20), (31, 31, 33), (44, 44, 47), (62, 62, 66), (85, 85, 90)),        # black polymer: grips, stocks, handguards
    rubber=_m((14, 14, 15), (22, 22, 23), (31, 31, 33), (44, 44, 47), (58, 58, 62)),       # butt pads, over-moulds
    steel=_m((19, 20, 23), (31, 33, 38), (45, 48, 55), (64, 68, 77), (92, 97, 108)),       # blued steel: receivers, rails
    grey=_m((31, 33, 38), (49, 53, 59), (69, 74, 82), (93, 99, 108), (122, 128, 138)),     # bright steel: magazines, buffer tubes, bolts
    park=_m((17, 18, 16), (27, 28, 26), (43, 45, 41), (63, 66, 60), (90, 94, 85)),         # parkerised, a little green: barrels, stamped receivers
    olive=_m((30, 33, 24), (43, 47, 33), (66, 71, 50), (92, 98, 70), (120, 126, 94)),      # olive polymer
    fde=_m((74, 60, 42), (104, 86, 60), (143, 121, 88), (172, 149, 112), (199, 178, 141)), # flat dark earth
    blue=_m((10, 12, 16), (17, 20, 27), (28, 33, 43), (50, 57, 72), (92, 102, 124)),        # blue-black polished steel
    worn=_m((21, 20, 20), (35, 34, 33), (55, 54, 53), (90, 88, 86), (138, 135, 130)),        # sheet steel, a little warm, its edges rubbed bright
    black=_m((9, 11, 14), (14, 16, 21), (23, 27, 34), (43, 49, 59), (64, 71, 83)),            # matt black moulding: a little cold, or the warm light of the house makes it brown
    wood=_m((36, 19, 10), (58, 31, 16), (94, 52, 25), (130, 75, 37), (164, 103, 56)),
    bore=_m((6, 6, 7), (8, 8, 9), (12, 12, 13), (18, 18, 20), (26, 26, 28)),               # the inside of holes
    brass=_m((96, 62, 20), (140, 92, 30), (184, 130, 46), (222, 172, 78), (246, 210, 130)),
    shell=_m((92, 20, 16), (132, 28, 22), (176, 40, 30), (206, 66, 50), (232, 106, 84)),   # red hulls
    red=_m((110, 16, 12), (160, 24, 18), (214, 38, 28), (240, 84, 66), (255, 140, 120)),
    white=_m((120, 122, 126), (160, 162, 166), (200, 202, 206), (226, 228, 230), (246, 247, 248)),
)
# class of a face: what the shader does with it (src/arsenal/build.js FA)
CLS = dict(metal=0, dull=1, glass=2, lamp=3, laser=4, glow=5)

FONT = {c: r.split('/') for c, r in {
    '0': '###/#.#/#.#/#.#/###', '1': '.#./##./.#./.#./###', '2': '###/..#/###/#../###', '3': '###/..#/.##/..#/###', '4': '#.#/#.#/###/..#/..#', '5': '###/#../###/..#/###',
    '6': '###/#../###/#.#/###', '7': '###/..#/..#/.#./.#.', '8': '###/#.#/###/#.#/###', '9': '###/#.#/###/..#/###', 'A': '.#./#.#/###/#.#/#.#', 'B': '##./#.#/##./#.#/##.',
    'C': '###/#../#../#../###', 'D': '##./#.#/#.#/#.#/##.', 'E': '###/#../##./#../###', 'F': '###/#../##./#../#..', 'G': '###/#../#.#/#.#/###', 'H': '#.#/#.#/###/#.#/#.#',
    'I': '###/.#./.#./.#./###', 'J': '..#/..#/..#/#.#/###', 'K': '#.#/#.#/##./#.#/#.#', 'L': '#../#../#../#../###', 'M': '#.#/###/###/#.#/#.#', 'N': '##./#.#/#.#/#.#/#.#',
    'O': '###/#.#/#.#/#.#/###', 'P': '###/#.#/###/#../#..', 'Q': '###/#.#/#.#/###/..#', 'R': '##./#.#/##./#.#/#.#', 'S': '###/#../###/..#/###', 'T': '###/.#./.#./.#./.#.',
    'U': '#.#/#.#/#.#/#.#/###', 'V': '#.#/#.#/#.#/#.#/.#.', 'W': '#.#/#.#/###/###/#.#', 'X': '#.#/#.#/.#./#.#/#.#', 'Y': '#.#/#.#/.#./.#./.#.', 'Z': '###/..#/.#./#../###',
    '-': '.../.../###/.../...', '.': '.../.../.../.../.#.', '/': '..#/..#/.#./#../#..', ' ': '.../.../.../.../...', ':': '.../.#./.../.#./...', '+': '.../.#./###/.#./...',
}.items()}

SIDE = dict(R=(0, 1), L=(0, -1), T=(1, 1), B=(1, -1), F=(2, -1), K=(2, 1))
_seed = lambda s: int.from_bytes(__import__('hashlib').md5(s.encode()).digest()[:4], 'little')


class Face:
    __slots__ = 'p mat cls grp gloss ops n solid noise edge'.split()

    def __init__(s, p, solid):
        s.p = np.asarray(p, float); s.solid = solid
        s.mat, s.cls, s.grp, s.gloss, s.noise, s.edge = solid.mat, solid.cls, solid.grp, solid.gloss, solid.noise, solid.edge
        a = np.zeros(3)
        for i in range(len(s.p)): a += np.cross(s.p[i], s.p[(i + 1) % len(s.p)])
        L = np.linalg.norm(a); s.n = a / L if L > 1e-14 else a


class Solid:
    """a closed shape. `faces` are its flat polygons, corners counter-clockwise seen from outside. The paint calls below go on its faces that look to `side`"""

    def __init__(s, part, mat, cls='metal', gloss=None, noise=.030, edge=1.0, along=None):
        s.part, s.mat, s.cls, s.grp, s.noise, s.edge = part, mat, CLS[cls], part.cur, noise, edge
        s.gloss = int((.5 if gloss is None else gloss) * 255)
        s.along = along  # (dz, dy): the pixels of its sides run that way. For arms and bars that lie at an angle, whose edges would be stairs otherwise
        s.faces, s.ops = [], []

    # ---- paint. Places are in metres in gun space: on R and L (z, y), on T and B (z, x), on F and K (x, y). tone 0..4 of the solid's own material, or (r,g,b), or a material name
    def rect(s, side, u0, v0, u1, v1, tone=1): s.ops.append((side, 'rect', (u0, v0, u1, v1, tone))); return s
    def frame(s, side, u0, v0, u1, v1, hi=3, lo=0):
        """a sunken or raised panel: one-pixel outline. hi on the top and front edge, lo on the others. Sunken: swap them"""
        s.ops.append((side, 'frame', (u0, v0, u1, v1, hi, lo))); return s
    def pocket(s, side, u0, v0, u1, v1, tone=0):
        """looks cut in: dark ground, shadow under its upper edge, light on its lower lip"""
        s.ops.append((side, 'pocket', (u0, v0, u1, v1, tone))); return s
    def line(s, side, u0, v0, u1, v1, tone=1): s.ops.append((side, 'line', (u0, v0, u1, v1, tone))); return s
    def dot(s, side, u, v, tone=4): s.ops.append((side, 'dot', (u, v, tone))); return s
    def screw(s, side, u, v, r=1):
        """a pin or screw head, r in pixels"""
        s.ops.append((side, 'screw', (u, v, r))); return s
    def slots(s, side, u0, v0, u1, v1, n, tone=0, along='u'):
        """n vents side by side between the corners"""
        for i in range(n):
            if along == 'u': w = (u1 - u0) / n; s.pocket(side, u0 + w * (i + .18), v0, u0 + w * (i + .82), v1, tone)
            else: w = (v1 - v0) / n; s.pocket(side, u0, v0 + w * (i + .18), u1, v0 + w * (i + .82), tone)
        return s
    def grid(s, side, u0, v0, u1, v1, step=2, tone=1, hi=3, kind='diamond'):
        """grip texture: diamond, dots, ribs_u (lines along u), ribs_v"""
        s.ops.append((side, 'grid', (u0, v0, u1, v1, step, tone, hi, kind))); return s
    def text(s, side, u, v, t, tone=4, size=1):
        """5 pixels high, reads from left to right for whoever looks at that side. (u, v) is the lower left corner as he sees it"""
        s.ops.append((side, 'text', (u, v, t, tone, size))); return s
    def wear(s, side, amount=.25): s.ops.append((side, 'wear', (amount,))); return s
    def shade(s, side, v0, v1, tone=1):
        """dithered gradient towards `tone` from v0 (none) to v1 (full)"""
        s.ops.append((side, 'shade', (v0, v1, tone))); return s
    def hole(s, side, u0, v0, u1, v1):
        """really open: nothing is drawn there. Whoever looks in sees what is behind; put something behind it"""
        s.ops.append((side, 'hole', (u0, v0, u1, v1))); return s
    def round_hole(s, side, u, v, r):
        """really open and round, with an even dark rim"""
        s.ops.append((side, 'round', (u, v, r))); return s
    def paint(s, fn, side='*'):
        """fn(img, U, V, face) draws by itself: img h*w*3 uint8, U V the gun-space place of every pixel on this side"""
        s.ops.append((side, 'fn', (fn,))); return s


class Part:
    """id: name with the family's prefix; what comes after it decides name, effect and slot in the shop (src/arsenal/data.js R, slots by `mounts`).
    mounts: names of the sockets it goes on. Its own origin is where it touches that socket"""

    def __init__(s, id, cat, mounts=()):
        s.id, s.cat, s.mounts = id, cat, list(mounts)
        s.solids, s.groups, s.cur = [], [dict(n='main', p=-1, o=[0, 0, 0])], 0
        s.sock, s.hands, s.lenses, s.ir = [], [], [], None
        s.raw = None  # borrowed geometry

    # ---- what moves: trigger, charge (bolt or charging handle, slides back), bolt, hammer, cover ... names as in src/tps/guns.js NAMES
    def group(s, name, origin, parent=0):
        """solids made from now on belong to this moving piece, until .main()"""
        s.groups.append(dict(n=name, p=parent, o=[round(float(c), 5) for c in origin])); s.cur = len(s.groups) - 1; return s
    def main(s): s.cur = 0; return s
    # ---- where other parts and hands go
    def socket(s, name, p, q=None, g=0):
        e = dict(n=name, g=g, p=[round(float(c), 5) for c in p])
        if q: e['q'] = [round(float(c), 5) for c in q]
        s.sock.append(e); return s
    def hand(s, role, style, p, q, g=0):
        """role primary (shooting hand) or support. style: pistol_grip | underhand | c_clamp | afg | vwrap | pump_wrap | forend"""
        s.hands.append(dict(r=role, s=style, g=g, p=[round(float(c), 5) for c in p], q=[round(float(c), 5) for c in q])); return s
    def irons(s, front=None, rear=None, kind='open'):
        """the top of the front post and the notch or ring to look through. kind: open | ring"""
        s.ir = {**({'f': [round(float(c), 5) for c in front]} if front else {}), **({'r': [round(float(c), 5) for c in rear], 'k': kind} if rear else {})}; return s
    def lens(s, name, p, w, h):
        """glass of a sight: name must end in _front or _rear"""
        s.lenses.append([name, [round(float(c), 5) for c in p], [w, h, 0.0]]); return s

    # ---- shapes. Every one returns its Solid
    def _solid(s, polys, mat, **k):
        o = Solid(s, mat, **k)
        o.faces = [f for f in (Face(p, o) for p in polys) if np.linalg.norm(f.n) > .5]
        s.solids.append(o); return o
    def loft(s, secs, mat, caps=(True, True), **k):
        """secs: [(z, [(x, y), ...]), ...] from front to back or back to front, all with the same number of corners in the same order. For barrels, tubes, receivers"""
        secs = sorted(((z, np.asarray(p, float)) for z, p in secs), key=lambda q: q[0])
        a = secs[0][1]; ar = sum(a[i][0] * a[(i + 1) % len(a)][1] - a[(i + 1) % len(a)][0] * a[i][1] for i in range(len(a)))
        if ar < 0: secs = [(z, p[::-1]) for z, p in secs]
        n = len(a); P = []
        for (z0, p0), (z1, p1) in zip(secs, secs[1:]):
            for i in range(n):
                j = (i + 1) % n
                P += _flat([[*p0[i], z0], [*p0[j], z0], [*p1[j], z1], [*p1[i], z1]])
        if caps[0]: P.append([[x, y, secs[0][0]] for x, y in secs[0][1][::-1]])
        if caps[1]: P.append([[x, y, secs[-1][0]] for x, y in secs[-1][1]])
        return s._solid(P, mat, **k)
    def box(s, x0, x1, y0, y1, z0, z1, mat, bevel=0, **k):
        """bevel: metres cut off the four long edges (along z)"""
        x0, x1 = sorted((x0, x1)); y0, y1 = sorted((y0, y1)); b = min(bevel, (x1 - x0) * .49, (y1 - y0) * .49)
        q = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)] if b <= 0 else [(x0 + b, y0), (x1 - b, y0), (x1, y0 + b), (x1, y1 - b), (x1 - b, y1), (x0 + b, y1), (x0, y1 - b), (x0, y0 + b)]
        return s.loft([(min(z0, z1), q), (max(z0, z1), q)], mat, **k)
    def tube(s, z0, z1, r, mat, x=0, y=0, n=12, r1=None, caps=(True, True), turn=.5, **k):
        """round, along z. r1: other radius at z1. n corners; turn .5 puts a flat on top"""
        ring = lambda r: [(x + r * math.cos((i + turn) * 2 * math.pi / n), y + r * math.sin((i + turn) * 2 * math.pi / n)) for i in range(n)]
        return s.loft([(z0, ring(r)), (z1, ring(r if r1 is None else r1))], mat, caps, **k)
    def lathe(s, prof, mat, x=0, y=0, n=12, turn=.5, caps=(True, True), **k):
        """prof: [(z, r), ...]: a turned piece with any number of steps (repeat a z for a sharp step)"""
        prof = sorted(prof, key=lambda q: q[0]) if prof[0][0] < prof[-1][0] else prof[::-1]
        ring = lambda r: np.array([(x + r * math.cos((i + turn) * 2 * math.pi / n), y + r * math.sin((i + turn) * 2 * math.pi / n)) for i in range(n)])
        P = []
        for (z0, a), (z1, b) in zip(prof, prof[1:]):
            A, B = ring(a), ring(b)
            for i in range(n):
                j = (i + 1) % n
                P += _flat([[*A[i], z0], [*A[j], z0], [*B[j], z1], [*B[i], z1]])
        if caps[0] and prof[0][1] > 1e-5: P.append([[*q, prof[0][0]] for q in ring(prof[0][1])[::-1]])
        if caps[1] and prof[-1][1] > 1e-5: P.append([[*q, prof[-1][0]] for q in ring(prof[-1][1])])
        return s._solid(P, mat, **k)
    def slab(s, prof, x0, x1, mat, bevel=0, **k):
        """a side view [(z, y), ...], any simple outline, given thickness from x0 to x1. bevel rounds its rim. For grips, stocks, magazines, receivers, triggers"""
        q = np.asarray(prof, float); x0, x1 = sorted((x0, x1))
        if sum(q[i][0] * q[(i + 1) % len(q)][1] - q[(i + 1) % len(q)][0] * q[i][1] for i in range(len(q))) < 0: q = q[::-1]
        n = len(q); b = min(bevel, (x1 - x0) * .49); P = []
        inn = _inset(q, b) if b > 0 else q
        # (z, y) counter-clockwise: seen from +x with z to the left it runs clockwise, so the right side takes it reversed
        P.append([[x1, y, z] for z, y in inn[::-1]]); P.append([[x0, y, z] for z, y in inn])
        rings = [(x0, inn), (x0 + b, q), (x1 - b, q), (x1, inn)] if b > 0 else [(x0, q), (x1, q)]
        for (xa, A), (xb, B) in zip(rings, rings[1:]):
            for i in range(n):
                j = (i + 1) % n
                P += _flat([[xa, A[j][1], A[j][0]], [xa, A[i][1], A[i][0]], [xb, B[i][1], B[i][0]], [xb, B[j][1], B[j][0]]])
        return s._solid(P, mat, **k)
    def pin(s, axis, a, b, r, u0, u1, mat, n=8, **k):
        """a short round along x ('x': a=z, b=y) or y ('y': a=z, b=x): selector hubs, knobs, takedown pins"""
        ring = [(r * math.cos((i + .5) * 2 * math.pi / n), r * math.sin((i + .5) * 2 * math.pi / n)) for i in range(n)]
        u0, u1 = sorted((u0, u1))
        at = (lambda u, p: [u, b + p[1], a + p[0]]) if axis == 'x' else (lambda u, p: [b + p[1], u, a + p[0]])
        P = []
        for i in range(n):
            j = (i + 1) % n
            f = [at(u0, ring[i]), at(u0, ring[j]), at(u1, ring[j]), at(u1, ring[i])]; P.append(f)
        P += [[at(u0, p) for p in ring], [at(u1, p) for p in ring]]
        c = np.mean([at((u0 + u1) / 2, p) for p in ring], 0)
        P = [p if np.dot(Face_n(p), np.mean(p, 0) - c) > 0 else p[::-1] for p in P]
        return s._solid(P, mat, **k)
    def rail(s, z0, z1, y, mat='steel', side='T', x=0, w=.0210, h=.0066, pitch=.0100, base=True, **k):
        """a picatinny rail between z0 and z1 that stands on height y (side T or B) or on x=y (side R or L; `x` is then its height). Teeth are real"""
        z0, z1 = sorted((z0, z1)); g = {'T': 1, 'B': -1, 'R': 1, 'L': -1}[side]
        def bar(a0, a1, lo, hi, z0, z1, q=None):
            # profile across: wide in the middle, the dovetail of the real thing
            pr = [(-a0, lo), (a0, lo), (a1, (lo + hi) / 2), (a0, hi), (-a0, hi), (-a1, (lo + hi) / 2)]
            if side in 'TB': pts = [(x + u, y + g * v) for u, v in pr]
            else: pts = [(y + g * v, x + u) for u, v in pr]
            return s.loft([(z0, pts), (z1, pts)], mat, **k)
        if base: bar(w * .36, w * .36, 0, h * .45, z0, z1)
        n = max(1, round((z1 - z0) / pitch)); p = (z1 - z0) / n
        for i in range(n): bar(w * .43, w * .5, h * .40, h, z0 + p * i + p * .22, z0 + p * (i + 1) - p * .22)
        return s

    # ---- cost
    def tris(s): return (len(s.raw['idx']) // 3 if s.raw else 0) + sum(len(f.p) - 2 for o in s.solids for f in o.faces)


def Face_n(p):
    p = np.asarray(p, float); a = np.zeros(3)
    for i in range(len(p)): a += np.cross(p[i], p[(i + 1) % len(p)])
    return a
def _flat(q):
    q = np.asarray(q, float)
    if np.linalg.norm(q[0] - q[1]) < 1e-9: return [q[[0, 2, 3]]]
    if np.linalg.norm(q[2] - q[3]) < 1e-9: return [q[[0, 1, 2]]]
    n = np.cross(q[1] - q[0], q[2] - q[0]); L = np.linalg.norm(n)
    if L < 1e-14 or abs(np.dot(n / L, q[3] - q[0])) < 2e-5: return [q]
    return [q[[0, 1, 2]], q[[0, 2, 3]]]
def _inset(q, b):
    n = len(q); o = []
    for i in range(n):
        a, c, d = q[i - 1], q[i], q[(i + 1) % n]
        e0, e1 = (c - a) / (np.linalg.norm(c - a) + 1e-12), (d - c) / (np.linalg.norm(d - c) + 1e-12)
        n0, n1 = np.array([-e0[1], e0[0]]), np.array([-e1[1], e1[0]]); m = n0 + n1; k = b / max(.35, 1 + np.dot(n0, n1))
        o.append(c + m * k)
    return np.array(o)
def _ears(p2):
    """triangles of a simple polygon, counter-clockwise"""
    idx = list(range(len(p2))); T = []
    cr = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    guard = 0
    while len(idx) > 3 and guard < 5000:
        guard += 1; best = None
        for k in range(len(idx)):
            i, j, l = idx[k - 1], idx[k], idx[(k + 1) % len(idx)]; a, b, c = p2[i], p2[j], p2[l]; A = cr(a, b, c)
            if A <= 1e-13: continue
            if any(cr(a, b, p2[m]) >= -1e-13 and cr(b, c, p2[m]) >= -1e-13 and cr(c, a, p2[m]) >= -1e-13 for m in idx if m not in (i, j, l)): continue
            e = max(np.hypot(*(a - b)), np.hypot(*(b - c)), np.hypot(*(c - a))); q = A / (e * e)
            if best is None or q > best[0]: best = (q, k)
        if best is None:  # straight corners only
            idx = [m for k, m in enumerate(idx) if abs(cr(p2[idx[k - 1]], p2[m], p2[idx[(k + 1) % len(idx)]])) > 1e-13] or idx[:3]
            if len(idx) <= 3: break
            if guard > 200: break
            continue
        k = best[1]; T.append((idx[k - 1], idx[k], idx[(k + 1) % len(idx)])); idx.pop(k)
    if len(idx) == 3: T.append(tuple(idx))
    return T


# ------------------------------------------------------------------ painting
def _axes(n):
    """right and up on the face as somebody sees it who looks at it, and which side it counts as"""
    ax = int(np.argmax(np.abs(n) * [1, 1.0001, .9999])); sg = 1 if n[ax] > 0 else -1
    side = {(0, 1): 'R', (0, -1): 'L', (1, 1): 'T', (1, -1): 'B', (2, -1): 'F', (2, 1): 'K'}[(ax, sg)]
    up = np.array([0, 1., 0]) if ax != 1 else np.array([1., 0, 0])
    if ax != 1:
        r = np.cross(up, n); r /= np.linalg.norm(r); u = np.cross(n, r)
    else:  # from above: the muzzle to the right
        r = np.array([0, 0, -1.]); r = r - n * np.dot(r, n); r /= np.linalg.norm(r); u = np.cross(n, r)
    return r, u, side
def _tone(solid, t):
    if isinstance(t, str): return MAT[t][2]
    if isinstance(t, (tuple, list)): return tuple(t) if not isinstance(t[0], str) else MAT[t[0]][t[1]]
    return MAT[solid.mat][int(t)]
def paint(face, name):
    """-> (tile h*w*4 uint8, uv of the corners in pixels of the tile)"""
    r, u, side = _axes(face.n); s = face.solid
    if s.along and side in 'RL':
        q = np.array([0., s.along[1], s.along[0]]); q = q - face.n * np.dot(q, face.n); q /= np.linalg.norm(q); r = q if q @ r > 0 else -q; u = np.cross(face.n, r)
    a, b = face.p @ r, face.p @ u
    x0, y0 = math.floor(a.min() / PX + 1e-6), math.floor(b.min() / PX + 1e-6)
    w, h = max(1, math.ceil(a.max() / PX - 1e-6) - x0), max(1, math.ceil(b.max() / PX - 1e-6) - y0)
    uv = np.stack([a / PX - x0, h - (b / PX - y0)], 1)
    T = np.array(MAT[face.mat], float); rng = np.random.default_rng(_seed(f'{name}{x0},{y0},{w},{h},{side}'))
    img = np.empty((h, w, 3)); img[:] = T[2]
    cx, cy = np.arange(w) + .5, np.arange(h) + .5
    # speckle
    if face.noise > 0 and w * h > 12:
        q = rng.random((h, w)); img[q < face.noise * .6] = T[1]; img[q > 1 - face.noise * .4] = T[3]
    # shadow lying under the top of tall faces that lean down, light on those that lean up
    if face.edge > 0 and w > 2 and h > 2:
        E = np.full((h, w), 2)
        gx, gy = np.meshgrid(cx, cy)
        for i in range(len(uv)):
            p, q = uv[i], uv[(i + 1) % len(uv)]; e = q - p; L = np.hypot(*e)
            if L < 1.2: continue
            e = e / L; nx, ny = e[1], -e[0]                       # out of the face, in pixels (y down)
            if (uv.mean(0) - p) @ [nx, ny] > 0: nx, ny = -nx, -ny
            t = (gx - p[0]) * e[0] + (gy - p[1]) * e[1]; d = (gx - p[0]) * -nx + (gy - p[1]) * -ny
            on = (d >= -.1) & (d < 1) & (t > -.6) & (t < L + .6)
            k = -ny * 1.0 + nx * .35 * (1 if side in 'RTL' else 0)
            E[on] = np.where(E[on] == 2, 3 if k > .3 else 1 if k < -.3 else 2, E[on])
        for k in (1, 3): img[E == k] = T[2] + (T[k] - T[2]) * face.edge
    # gun-space place of every pixel, for the paint calls
    gx, gy = np.meshgrid(cx, cy)
    W = (x0 + gx)[..., None] * PX * r + (y0 + h - gy)[..., None] * PX * u
    off = face.p[0] @ face.n; W = W + face.n * off
    U, V = {'R': (W[..., 2], W[..., 1]), 'L': (W[..., 2], W[..., 1]), 'T': (W[..., 2], W[..., 0]), 'B': (W[..., 2], W[..., 0]), 'F': (W[..., 0], W[..., 1]), 'K': (W[..., 0], W[..., 1])}[side]
    alpha = np.full((h, w), 255, np.uint8)
    for sd, kind, A in s.ops:
        if sd != '*' and side not in sd: continue
        _op(img, alpha, U, V, r, u, side, s, kind, A, rng, x0, y0, h)
    return np.dstack([np.clip(img, 0, 255).astype(np.uint8), alpha]), uv
def _box(U, V, u0, v0, u1, v1):
    u0, u1 = sorted((u0, u1)); v0, v1 = sorted((v0, v1)); return (U >= u0) & (U < u1) & (V >= v0) & (V < v1)
def _op(img, alpha, U, V, r, up, side, s, kind, A, rng, x0, y0, h):
    ix = {'R': 2, 'L': 2, 'T': 2, 'B': 2, 'F': 0, 'K': 0}[side]; iv = {'R': 1, 'L': 1, 'T': 0, 'B': 0, 'F': 1, 'K': 1}[side]
    fu = 1 if r[ix] > 0 else -1; fv = 1 if up[iv] > 0 else -1     # does u grow to the right, v upwards, for the eye?
    C = lambda t: _tone(s, t)
    def rim(m, dx, dy):
        q = np.zeros_like(m); H, W = m.shape
        ys, xs = np.nonzero(m); y2, x2 = ys + dy, xs + dx; ok = (y2 >= 0) & (y2 < H) & (x2 >= 0) & (x2 < W)
        out = ~ok; out[ok] = ~m[y2[ok], x2[ok]]; q[ys[out], xs[out]] = True; return q
    if kind == 'rect': m = _box(U, V, *A[:4]); img[m] = C(A[4])
    elif kind == 'hole': alpha[_box(U, V, *A[:4])] = 0
    elif kind == 'round':
        cu, cv = ((math.floor(c / PX + 1e-6) + .5) * PX for c in A[:2])          # its middle in the middle of a pixel, or it is not round
        d = np.hypot(U - cu, V - cv); img[d < A[2] + PX * .95] = C(1); alpha[d < A[2]] = 0
    elif kind == 'frame':
        m = _box(U, V, *A[:4]); hi, lo = A[4], A[5]
        img[rim(m, 0, 1) | rim(m, -1, 0)] = C(lo); img[rim(m, 0, -1) | rim(m, 1, 0)] = C(hi)
    elif kind == 'pocket':
        m = _box(U, V, *A[:4])
        if not m.any(): return
        img[m] = C(A[4]); img[rim(m, 0, -1)] = np.array(C(A[4])) * .55
        low = np.zeros_like(m); low[1:] = m[:-1] & ~m[1:]; img[low] = C(3)
    elif kind == 'line':
        u0, v0, u1, v1, t = A; L = math.hypot(u1 - u0, v1 - v0) + 1e-12; du, dv = (u1 - u0) / L, (v1 - v0) / L
        q = (U - u0) * du + (V - v0) * dv; d = np.abs((U - u0) * -dv + (V - v0) * du)
        img[(d < PX * .56) & (q > -PX * .3) & (q < L + PX * .3)] = C(t)
    elif kind == 'dot':
        m = (np.abs(U - A[0]) < PX * .51) & (np.abs(V - A[1]) < PX * .51); img[m] = C(A[2])
    elif kind == 'screw':
        d = np.hypot(U - A[0], V - A[1]) / PX; R = A[2] + .35
        img[(d < R + .9) & (d >= R)] = C(1); img[d < R] = C(3)
        k = ((U - A[0]) * fu < 0) & ((V - A[1]) * fv > 0); img[(d < R) & k] = C(4)
        if A[2] >= 2: img[(np.abs((V - A[1])) < PX * .5) & (d < R - .4)] = C(0)
    elif kind == 'grid':
        u0, v0, u1, v1, st, t, hi, kd = A; m = _box(U, V, u0, v0, u1, v1)
        a, b = np.floor(U / PX + 1e-6).astype(int), np.floor(V / PX + 1e-6).astype(int)
        if kd == 'diamond': x = (a + b) % (st * 2) == 0; y = (a - b) % (st * 2) == 0; img[m & (x | y)] = C(t); img[m & ((a + b) % (st * 2) == st) & ((a - b) % (st * 2) == st)] = C(hi)
        elif kd == 'dots': img[m & (a % st == 0) & ((b + (a // st) % 2) % st == 0)] = C(t); img[m & (a % st == 0) & ((b + (a // st) % 2) % st == 1)] = C(hi) if st > 2 else C(t)
        elif kd == 'ribs_v': img[m & (a % st == 0)] = C(t); img[m & (a % st == 1)] = C(hi)
        else: img[m & (b % st == 0)] = C(t); img[m & (b % st == st - 1)] = C(hi)
    elif kind == 'text':
        u, v, t, tone, size = A; q = PX * size; col = C(tone)
        for k, ch in enumerate(t.upper()):
            G = FONT.get(ch, FONT[' '])
            for y, row in enumerate(G):
                for x, c in enumerate(row):
                    if c != '#': continue
                    cu, cv = u + fu * (k * 4 + x + .5) * q, v + fv * (4 - y + .5) * q
                    img[(np.abs(U - cu) < q * .5) & (np.abs(V - cv) < q * .5)] = col
    elif kind == 'wear':
        T = [np.array(C(i), float) for i in range(5)]; e = np.abs(img - T[3]).sum(2) < 6; img[e & (rng.random(e.shape) < A[0])] = T[4]
    elif kind == 'shade':
        v0, v1, t = A; k = np.clip((V - v0) / (v1 - v0 + 1e-12), 0, 1); B = np.array([[0, .5], [.75, .25]])
        H, W = k.shape; th = B[np.arange(H)[:, None] % 2, np.arange(W)[None] % 2]; img[k > th + .12] = C(t)
    elif kind == 'fn': A[0](img, U, V, s)


# ------------------------------------------------------------------ what is already in the game
class Stock:
    """the packed guns: to look things up and to borrow parts"""
    def __init__(s):
        s.man = json.load(open(OUT + 'manifest.json')); s.bins, s.at = {}, {}
    def rec(s, f, i):
        p = s.man['families'][f]['parts']; return (f, p[i]) if i in p else ('common', s.man['common']['parts'][i])
    def bin(s, k):
        if k not in s.bins: s.bins[k] = base64.b64decode(json.load(open(OUT + (s.man['common']['file'] if k == 'common' else s.man['families'][k]['bin']) + '.json'))[0])
        return s.bins[k]
    def atlas(s, f):
        if f not in s.at: s.at[f] = np.array(Image.open(OUT + s.man['families'][f]['atlas']).convert('RGBA'))
        return s.at[f]
    def geo(s, f, i):
        k, e = s.rec(f, i); b = s.bin(k); n = e['v'][1]
        a = np.frombuffer(b, np.int16, n * 8, e['v'][0]).reshape(n, 8); u = np.frombuffer(b, np.uint8, n * 16, e['v'][0]).reshape(n, 16)
        up = [0, s.man['families']['ar']['strip'] if e.get('strip') else 0]   # the small sights of share.py
        return dict(pos=a[:, :3] / SCALE, grp=u[:, 6].copy(), cls=u[:, 7].copy(), nor=u[:, 8:11].astype(np.int8), gl=u[:, 11].copy(), uv=a[:, 6:8].astype(np.uint16) / UVS + up,
                    idx=np.frombuffer(b, np.uint16, e['i'][1], e['i'][0]).astype(int), big=e['i'][2], tex=s.atlas('ar' if k == 'common' else k))
_stock = None
def stock():
    global _stock
    _stock = _stock or Stock(); return _stock


class Gun:
    def __init__(s, fam, src, prefix):
        """fam: id of the family. prefix: how its own part ids start"""
        s.fam, s.src, s.prefix, s.parts, s.shared, s.presets = fam, src, prefix, [], [], []

    def part(s, id, cat, mounts=()):
        p = Part(id, cat, mounts); s.parts.append(p); return p
    def use(s, *ids):
        """shared parts (Optic_*, Foregrip_*, RailAccessory_*, Magnifier_*, OffsetOptic_*, Piggyback_*, Rangefinder_*): they fit wherever their socket is offered"""
        for i in ids:
            assert i in stock().man['common']['parts'], i
            s.shared.append(i)
        return s
    def use_all(s):
        """every shared part except the long-range scopes"""
        return s.use(*[i for i, q in stock().man['common']['parts'].items() if not q.get('strip') and not any(k in i for k in ('Fixed_10x', 'LR_Scope', 'NV_ClipOn', 'Vintage', 'Rangefinder', 'Round_', 'Shell'))])
    def borrow(s, fam, id, new, cat=None, mounts=None, shift=(0, 0, 0), keep=None):
        """a part of another family with its own pixels, under a new id (keep the words after the prefix: the shop reads them). shift moves it, sockets and all.
        keep(centre xyz of a triangle, its group) -> bool leaves triangles out. Shapes made on the returned part are added to it (an adapter for a stock ...)"""
        S = stock(); k, e = S.rec(fam, id); g = S.geo(fam, id); L = next(q for q in S.man['families'][fam]['list'] if q['id'] == id)
        p = Part(new, cat or L['cat'], L['m'] if mounts is None else mounts); d = np.array(shift, float); g['pos'] = g['pos'] + d
        if keep:
            t = g['idx'].reshape(-1, 3); ok = np.array([keep(g['pos'][q].mean(0), int(g['grp'][q[0]])) for q in t]); g['big'] = int(ok[:g['big'] // 3].sum() * 3); g['idx'] = t[ok].reshape(-1)
        p.raw = g; mv = lambda q: [round(float(a + b), 5) for a, b in zip(q, d)]
        p.groups = [dict(x, o=mv(x['o']) if i else x['o']) for i, x in enumerate(e.get('g', p.groups))]
        p.sock = [dict(x, p=mv(x['p'])) for x in e.get('s', [])]; p.hands = [dict(x, p=mv(x['p'])) for x in e.get('h', [])]
        p.lenses = [[x[0], mv(x[1]), x[2]] for x in e.get('l', [])]
        if 'ir' in e: p.ir = {q: (mv(v) if q != 'k' else v) for q, v in e['ir'].items()}
        s.parts.append(p); return p
    def preset(s, name, base, parts, fin='black'):
        """a finished gun for the shop and the bots. parts: {socket name: part id}. fin: black | fde | od | grey | silver, or the id of a finish in src/arsenal/data.js (twotone: only the furniture is tan)"""
        s.presets.append(dict(n=name, base=base, parts=parts, fin=fin)); return s

    # ------------------------------------------------------------ build
    def build(s, icons=True):
        S = stock(); tiles = []; geos = {}
        for p in s.parts:
            if p.raw and p.solids: geos[p.id] = _join(_borrowed(p, tiles), _own(p, tiles))
            elif p.raw: geos[p.id] = _borrowed(p, tiles)
            else: geos[p.id] = _own(p, tiles)
        pos, H = _pack([t.shape[:2] for t in tiles])
        H = math.ceil(H / 64) * 64; assert H <= 2048, f'atlas is {H} high: fewer or simpler parts'
        A = np.zeros((H, 512, 4), np.uint8); A[:TOP] = S.atlas('ar')[:TOP]
        for t, (x, y) in zip(tiles, pos):
            h, w = t.shape[:2]; A[y:y + h, x:x + w] = t
        blob = bytearray(); recs = {}
        for p in s.parts:
            g = geos[p.id]; off = np.array([pos[t] for t in g['tile']], float).reshape(-1, 2); uv = g['uv'] + off
            n = len(g['pos']); V = np.zeros((n, 16), np.uint8); I = V.view(np.int16); I[:, 0:3] = np.clip(np.round(g['pos'] * SCALE), -32768, 32767); V[:, 6] = g['grp']; V[:, 7] = g['cls']
            V[:, 8:11] = np.round(g['nor']).astype(np.int8).view(np.uint8); V[:, 11] = g['gl']; V.view(np.uint16)[:, 6:8] = np.clip(np.round(uv * UVS), 0, 65535)
            while len(blob) % 4: blob += b'\0'
            v0 = len(blob); blob += V.tobytes(); i0 = len(blob); blob += g['idx'].astype(np.uint16).tobytes()
            e = dict(v=[v0, n], i=[i0, len(g['idx']), g['big']])
            if len(p.groups) > 1: e['g'] = p.groups
            if p.sock: e['s'] = p.sock
            if p.hands: e['h'] = p.hands
            if p.lenses: e['l'] = p.lenses
            if p.ir: e['ir'] = p.ir
            used = g['pos'][np.unique(g['idx'])]; e['b'] = [round(float(c), 5) for c in [*used.min(0), *used.max(0)]]; recs[p.id] = e
        a = A[TOP:]; a = a[a[..., 3] > 127][:, :3] / 255.; lin = np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
        Image.fromarray(A).save(OUT + s.fam + '.png'); json.dump([base64.b64encode(bytes(blob)).decode()], open(OUT + s.fam + '.bin.json', 'w'))
        common = S.man['common']['parts']; ent = lambda i, cat, m, t: dict(id=i, n=i, cat=cat, m=m, t=t); lst = [ent(p.id, p.cat, p.mounts, p.tris()) for p in s.parts]
        src = {q['id']: q for F in S.man['families'].values() for q in F['list'] if q['id'] in common}
        lst += [dict(src[i], n=s.prefix + i) for i in s.shared]
        F = dict(src=s.src, bin=s.fam + '.bin', atlas=s.fam + '.png', aw=512, ah=H, lum=round(float((lin @ [.2126, .7152, .0722]).mean()), 5), parts=recs, list=lst, presets=s.presets, icons=dict(sheet=s.fam + '_icons.png', w=1, h=1, r={}))
        man = json.load(open(OUT + 'manifest.json')); man['families'][s.fam] = F
        json.dump(man, open(OUT + 'manifest.json', 'w'), separators=(',', ':'))
        global _stock; _stock = None
        if icons: s.icons()
        print(f"{s.fam}: {len(s.parts)} own parts, {len(s.shared)} shared, atlas 512x{H}, {len(blob) // 1024} kB")
        for q in s.presets: print('  ', q['n'], sum(next(z['t'] for z in lst if z['id'] == i) for i in [q['base'], *q['parts'].values()]), 'triangles')
        for p in s.parts: 
            if p.tris() > 1500: print('   heavy:', p.id, p.tris())
        return s
    def icons(s):
        """side view of every part and preset, one pixel per texel, muzzle to the right"""
        S = stock(); F = S.man['families'][s.fam]; ims = {}
        for e in F['list']: ims[e['id']] = _shot(S, s.fam, [(e['id'], np.eye(4))])
        for q in s.presets: ims[q['n']] = _shot(S, s.fam, place(S, s.fam, q), q['fin'])
        ids = list(ims); pos, H = _pack([(ims[i].shape[0], ims[i].shape[1]) for i in ids], top=1, gap=2); W = np.zeros((H + 1, 512, 4), np.uint8); r = {}
        for i, (x, y) in zip(ids, pos): h, w = ims[i].shape[:2]; W[y:y + h, x:x + w] = ims[i]; r[i] = [int(x), int(y), int(w), int(h)]
        Image.fromarray(W).save(OUT + F['icons']['sheet']); man = json.load(open(OUT + 'manifest.json')); man['families'][s.fam]['icons'] = dict(sheet=F['icons']['sheet'], w=512, h=H + 1, r=r)
        json.dump(man, open(OUT + 'manifest.json', 'w'), separators=(',', ':'))
        global _stock; _stock = None


def _own(p, tiles):
    V, I, small = [], [], []
    key = {}
    for o in p.solids:
        for k, f in enumerate(o.faces):
            t, uv = paint(f, p.id); kk = (t.shape, t.tobytes())
            if kk in key: ti = key[kk]
            else: ti = key[kk] = len(tiles); tiles.append(t)
            r, u, _ = _axes(f.n); q = np.stack([f.p @ r, f.p @ u], 1); T = _ears(q); b = len(V)
            for c, w in zip(f.p, uv): V.append((c, f.n * 127, w, ti, f.grp, f.cls, f.gloss))
            for a in T:
                e = f.p[list(a)]; big = np.linalg.norm(np.cross(e[1] - e[0], e[2] - e[0])) / 2 > 9e-6
                (I if big else small).append([b + c for c in a])
    assert len(V) < 65535
    return dict(pos=np.array([v[0] for v in V]), nor=np.array([v[1] for v in V]), uv=np.array([v[2] for v in V]), tile=[v[3] for v in V], grp=np.array([v[4] for v in V]), cls=np.array([v[5] for v in V]),
                gl=np.array([v[6] for v in V]), idx=np.array(I + small).reshape(-1), big=len(I) * 3)
def _borrowed(p, tiles):
    g = p.raw; t = g['idx'].reshape(-1, 3); par = list(range(len(g['pos'])))
    def f(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    for a, b, c in t: par[f(a)] = f(b); par[f(b)] = f(c)
    isl = {}
    for v in np.unique(t): isl.setdefault(f(int(v)), []).append(int(v))
    tile = [0] * len(g['pos']); uv = g['uv'].copy(); key = {}; H, W = g['tex'].shape[:2]
    for L in isl.values():
        q = g['uv'][L]; x0, y0 = np.floor(q.min(0) + 1e-3).astype(int); x1, y1 = np.ceil(q.max(0) - 1e-3).astype(int); x1, y1 = min(W, max(x1, x0 + 1)), min(H, max(y1, y0 + 1)); k = (x0, y0, x1, y1)
        if k not in key: key[k] = len(tiles); tiles.append(g['tex'][y0:y1, x0:x1].copy())
        for v in L: tile[v] = key[k]; uv[v] = g['uv'][v] - [x0, y0]
    if not tiles: tiles.append(np.zeros((1, 1, 4), np.uint8))
    return dict(pos=g['pos'], nor=g['nor'].astype(float), uv=uv, tile=tile, grp=g['grp'], cls=g['cls'], gl=g['gl'], idx=g['idx'], big=g['big'])
def _join(a, b):
    """two geometries as one, big triangles of both first"""
    n = len(a['pos']); i, j, A, B = a['idx'], b['idx'] + n, a['big'], b['big']; o = {k: np.concatenate([a[k], b[k]]) for k in ('pos', 'nor', 'uv', 'grp', 'cls', 'gl')}
    return dict(o, tile=[*a['tile'], *b['tile']], idx=np.concatenate([i[:A], j[:B], i[A:], j[B:]]), big=A + B)
def _pack(sz, top=TOP, gap=1, W=512):
    """shelves, tallest first"""
    o = sorted(range(len(sz)), key=lambda i: (-sz[i][0], -sz[i][1])); pos = [None] * len(sz); sh = []; y = top
    for i in o:
        h, w = sz[i]; assert w <= W, 'a face is longer than 1.3 m'
        for s in sh:
            if s[2] + w <= W and h <= s[1]: pos[i] = (s[2], s[0]); s[2] += w + gap; break
        else: pos[i] = (0, y); sh.append([y, h, w + gap]); y += h + gap
    return pos, y
def quat(q):
    x, y, z, w = q; return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
def place(S, fam, preset):
    """like place() in src/arsenal/rules.js, enough for pictures"""
    at = [(preset['base'], np.eye(4))]; av = []
    def give(i, M):
        for q in S.rec(fam, i)[1].get('s', []):
            m = np.eye(4); m[:3, 3] = q['p']
            if 'q' in q: m[:3, :3] = quat(q['q'])
            av.append([q['n'], M @ m])
    give(*at[0]); todo = dict(preset['parts']); L = {e['id']: e for e in S.man['families'][fam]['list']}
    for _ in range(9):
        for k, i in list(todo.items()):
            c = [a for a in av if a[0] in L[i]['m']]
            if c:
                M = c[-1][1]; av = [a for a in av if a[0] != c[-1][0]]
                if any(w in i for w in ('Angled_Grip', 'Handstop')): M = M @ np.diag([-1., 1, -1, 1])
                at.append((i, M)); give(i, M); todo.pop(k)
    if todo: print('   !! no place for', preset['n'], todo)
    return at
def _shot(S, fam, parts, fin='black'):
    X = []; tint = {'fde': (1.0, .86, .62), 'twotone': (1.0, .86, .62), 'od': (.80, .86, .60)}.get(fin)
    for i, M in parts:
        g = S.geo(fam, i); p = g['pos'] @ M[:3, :3].T + M[:3, 3]; n = (g['nor'] / 127.) @ M[:3, :3].T; furn = tint and any(w in i for w in ('Grip', 'Stock', 'Handguard', 'Forend', 'Mag_'))
        X.append((p, n, g, furn))
    lo = np.min([x[0][np.unique(x[2]['idx'])].min(0) for x in X], 0); hi = np.max([x[0][np.unique(x[2]['idx'])].max(0) for x in X], 0)
    W, H = int(math.ceil((hi[2] - lo[2]) / PX)) + 2, int(math.ceil((hi[1] - lo[1]) / PX)) + 2; W = min(W, 510)
    Z = np.full((H, W), -9.); O = np.zeros((H, W, 4), np.uint8)
    for p, n, g, furn in X:
        sx = (hi[2] - p[:, 2]) / PX + 1; sy = (hi[1] - p[:, 1]) / PX + 1; tex = g['tex']; th, tw = tex.shape[:2]
        for a, b, c in g['idx'].reshape(-1, 3):
            nn = n[a]
            if nn[0] <= .02: continue
            x, y = sx[[a, b, c]], sy[[a, b, c]]; d = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0])
            if abs(d) < 1e-9: continue
            i0, i1, j0, j1 = max(0, int(x.min())), min(W - 1, int(x.max())), max(0, int(y.min())), min(H - 1, int(y.max()))
            if i1 < i0 or j1 < j0: continue
            gx, gy = np.meshgrid(np.arange(i0, i1 + 1) + .5, np.arange(j0, j1 + 1) + .5)
            w1 = ((gx - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (gy - y[0])) / d; w2 = ((x[1] - x[0]) * (gy - y[0]) - (gx - x[0]) * (y[1] - y[0])) / d; w0 = 1 - w1 - w2
            ok = (w0 >= -1e-4) & (w1 >= -1e-4) & (w2 >= -1e-4)
            if not ok.any(): continue
            z = w0 * p[a, 0] + w1 * p[b, 0] + w2 * p[c, 0]; uv = w0[..., None] * g['uv'][a] + w1[..., None] * g['uv'][b] + w2[..., None] * g['uv'][c]
            t = tex[np.clip(uv[..., 1].astype(int), 0, th - 1), np.clip(uv[..., 0].astype(int), 0, tw - 1)]
            ok &= (t[..., 3] > 127) & (z > Z[j0:j1 + 1, i0:i1 + 1])
            q = t[..., :3].astype(float) * (1.32 + .30 * nn[1])
            if g['cls'][a] == 1: q = q * .84  # dull: dimmed, and no finish touches it
            elif furn and np.ptp(t[..., :3].astype(int), axis=2).mean() < 24: q = q * 2.1 * np.array(tint)
            sl = np.s_[j0:j1 + 1, i0:i1 + 1]; Z[sl][ok] = z[ok]; O[sl][ok] = np.dstack([np.clip(q, 0, 255), np.full(z.shape, 255)])[ok].astype(np.uint8)
    ys, xs = np.nonzero(O[..., 3]); 
    return O[ys.min():ys.max() + 1, xs.min():xs.max() + 1] if len(ys) else np.zeros((1, 1, 4), np.uint8)
