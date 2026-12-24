#!/usr/bin/env python3
"""The hostage's shirt. The soldiers' jacket has no chest, back and sides, as the armour sits there, and its sleeves tear open under the arm when the
arms go up. So the shirt is made anew in one piece: trunk after the jacket, shoulders and sleeves around the bones, one skin over all of it.
Writes src/body/shirt.js. python3 tools/look/shirt.py [preview.npz]"""
import base64, ctypes, json, struct, subprocess, sys, tempfile
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
raw = (ROOT / 'assets/dw/soldier.bin.json').read_bytes()
hl = struct.unpack('<I', raw[4:8])[0]
H = json.loads(raw[8:8 + hl])
view = lambda k, t: np.frombuffer(raw, t, H['views'][k][1] // np.dtype(t).itemsize, 8 + hl + H['views'][k][0])
pos = np.array(H['min']) + view('position', '<u2').reshape(-1, 4)[:, :3] / 65535 * np.array(H['size'])
sj, sw, index = view('skinIndex', 'u1').reshape(-1, 4), view('skinWeight', 'u1').reshape(-1, 4) / 255, view('index', '<u2')
jacket = next(index[p['start']:p['start'] + p['count']].reshape(-1, 3).astype(int) for p in H['parts'] if p['name'] == 'jacket' and p['lod'] == 0)
NJ, TURN, SHOULDER = 68, {1: 66, -1: 67}, {1: 60, -1: 63}  # TURN: halfway through the twist of the upper arm; three bones each: a quarter, half and three quarters of the way from collar bone to arm, src/dw/body/index.js makes them
CLAV = {1: 6, -1: 25}
dense = np.zeros((len(pos), NJ))
for k in range(4):
    np.add.at(dense, (np.arange(len(pos)), sj[:, k]), sw[:, k])
LIMB = {1: [7, 8, 53, 58, 52, 66], -1: [26, 27, 55, 59, 54, 67]}  # arm, forearm, its twist, elbow; arm without twist, with half of it
JOINT = np.array([[.19607, 1.45336, .02018], [.37025, 1.25374, .01789], [.51059, 1.11988, .21717]])  # shoulder, elbow, wrist
step = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

# ---- the trunk: distance from the spine, by angle and height
ZC, NA, Y = .035, 80, np.linspace(1.03, 1.58, 56)
trunk = jacket[dense[:, :6].sum(1)[jacket].mean(1) > .35]
A, B, C = (pos[trunk[:, i]] for i in range(3))
mid = (A + B + C) / 3
frayed = (mid[:, 1] > 1.157) & (mid[:, 1] < 1.345) & (np.abs(mid[:, 0]) < .215)  # the edge the armour used to hide
A, B, C = A[~frayed], B[~frayed], C[~frayed]
R = np.full((len(Y), NA), np.nan)
TH = np.arange(NA) / NA * 2 * np.pi
for i, y in enumerate(Y):
    for a, t in enumerate(TH):
        d = np.array([np.sin(t), 0, np.cos(t)])
        e1, e2, s = B - A, C - A, np.array([0, y, ZC]) - A
        h = np.cross(d, e2)
        det = (e1 * h).sum(1)
        f = np.where(np.abs(det) > 1e-12, 1 / np.where(det == 0, 1, det), 0)
        q = np.cross(s, e1)
        u, v, t = f * (s * h).sum(1), f * (q @ d), f * (e2 * q).sum(1)
        ok = (f != 0) & (u >= -1e-3) & (v >= -1e-3) & (u + v <= 1.001) & (t > .03) & (t < .2)
        if ok.any() and not (abs(np.sin(TH[a])) > .72 and 1.18 < y < 1.5):  # not where the sleeve begins
            R[i, a] = t[ok].max()
for i, y in enumerate(Y):  # how wide it is there
    for a in (NA // 4, NA * 3 // 4):
        if 1.3 < y < 1.47:
            R[i, a] = np.interp(y, [1.3, 1.36, 1.42, 1.47], [.156, .156, .146, .126])
R = np.where(np.isnan(R), R[:, -np.arange(NA) % NA], R)
known = ~np.isnan(R)

def spread(M, stiff):
    """fills the unknown cells smoothly; stiff: 0 like a drumhead, more like sheet metal"""
    n, idx = known.size, np.arange(known.size).reshape(known.shape)
    L = np.zeros((n, n))
    ky = (2 * np.pi / NA * .14 / (Y[1] - Y[0])) ** 2
    for i in range(len(Y)):
        for a in range(NA):
            for di, da, k in ((1, 0, ky), (-1, 0, ky), (0, 1, 1), (0, -1, 1)):
                if 0 <= i + di < len(Y):
                    L[idx[i, a], idx[i, a]] += k
                    L[idx[i, a], idx[i + di, (a + da) % NA]] -= k
    k, u = known.ravel(), ~known.ravel()
    F = np.where(known, M, 0).ravel()
    K = L[u] + stiff * (L[u] @ L)
    F[u] = np.linalg.solve(K[:, u], -K[:, k] @ F[k])
    return F.reshape(M.shape)

def blur(m, n):
    for _ in range(n):
        p = np.pad(m, ((1, 1), (0, 0)), 'edge')
        m = (m * 2 + p[2:] + p[:-2] + np.roll(m, 1, 1) + np.roll(m, -1, 1)) / 6
    return m

r = spread(R, 2.5)
r = (r + r[:, -np.arange(NA) % NA]) / 2
th, yy = np.meshgrid(TH, Y)
r = blur(r, 2) + (blur(r, 14) - blur(r, 2)) * step(yy, 1.15, 1.2)
r *= 1 - .16 * step(yy, 1.49, 1.55)
# an ordinary chest, not one that carries plates: narrower, and much less deep
r *= 1 - (.02 * np.sin(th) ** 2 + .17 * np.cos(th) ** 2) * step(yy, 1.10, 1.24) * (1 - step(yy, 1.42, 1.52))
def radial(p):
    """how far outside the trunk"""
    x, z = p[:, 0], p[:, 2] - ZC
    rho, a = np.hypot(x, z), (np.arctan2(x, z) / (2 * np.pi) * NA) % NA
    b = np.clip((p[:, 1] - Y[0]) / (Y[1] - Y[0]), 0, len(Y) - 1.001)
    i, j = b.astype(int), a.astype(int) % NA
    f, g, j2 = b - i, a - np.floor(a), (j + 1) % NA
    r0, r1 = r[i, j] * (1 - g) + r[i, j2] * g, r[i + 1, j] * (1 - g) + r[i + 1, j2] * g
    return (rho - r0 * (1 - f) - r1 * f) / np.sqrt(1 + ((r1 - r0) / (Y[1] - Y[0])) ** 2)

# ---- body and shirt, arms half raised as in the body file
NARROW = .022  # the hostage's arms are nearer to the neck, src/dw/body/index.js
JOINT[:, 0] -= NARROW
NECK = np.array([.040, 1.497, .010])
FLESH = [.050, .049, .046, .042, .040, .039, .036, .034]
BENT = [.050, .050, .047, .037, .037, .040, .034, .030]  # raised and bent: a pointed elbow, the muscle below it, a thin wrist
SLEEVE = [.053, .054, .053, .050, .048, .045, .041, .039]
def limb(p, joints=(JOINT, JOINT * [-1, 1, 1]), thick=SLEEVE):
    """how far outside the arm, and how far down it"""
    out, along = np.full(len(p), 9.), np.zeros(len(p))
    for J in joints:
        base = 0
        for a, b in zip(J, J[1:]):
            L = np.linalg.norm(b - a)
            u = (b - a) / L
            s = np.clip((p - a) @ u, 0, L if not base else 1)
            d = np.linalg.norm(p - a - s[:, None] * u, axis=1) - np.interp(s + base, [0, .08, .16, .25, .30, .40, .47, .53], thick)
            k = d < out
            out[k], along[k] = d[k], (s + base)[k]
            base += L
    return out, along

def stick(p, a, b, ra, rb):
    s = np.clip((p - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
    return np.linalg.norm(p - a - s[:, None] * (b - a), axis=1) - ra - (rb - ra) * s

def join(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)

MIRROR = np.array([-1, 1, 1])
def yoke(p, thick):
    """from the neck down to the shoulders"""
    return np.minimum(*(stick(p, NECK * m, (JOINT[0] + [0, -.004, 0]) * m, thick, thick + .004) for m in (1, MIRROR)))

field = lambda p: join(join(radial(p) - .012 * (1 - step(p[:, 1], 1.44, 1.53)) * step(p[:, 1], 1.08, 1.12) + .009 * (1 - step(p[:, 1], 1.07, 1.105)), yoke(p, .036), .05), limb(p)[0], .03)
def slope(p, e=.002):
    return np.stack([field(p + e * d) - field(p - e * d) for d in np.eye(3)], 1) / (2 * e)

# ---- one skin over it
TOP, HEM, CUFF = 1.560, 1.035, .527
def skin(cell):
    lo, hi = np.array([-.60, .98, -.20]), np.array([.60, 1.62, .34])
    n = np.ceil((hi - lo) / cell).astype(int) + 1
    n[0] += 1 - n[0] % 2
    lo[0] = -(n[0] - 1) / 2 * cell
    g = np.stack(np.meshgrid(*(np.arange(k) for k in n), indexing='ij'), -1).reshape(-1, 3)
    F = field(lo + g * cell).reshape(n)
    cid, V, I = {}, [], []
    corner = np.array([[a, b, c] for a in (0, 1) for b in (0, 1) for c in (0, 1)])
    edge = [(i, j) for i in range(8) for j in range(i) if np.abs(corner[i] - corner[j]).sum() == 1]
    neg = F < 0
    S = sum(neg[a:n[0] - 1 + a, b:n[1] - 1 + b, c:n[2] - 1 + c].astype(int) for a, b, c in corner)
    for c in np.argwhere((S > 0) & (S < 8)):
        f = np.array([F[tuple(c + k)] for k in corner])
        x = [corner[i] + (corner[j] - corner[i]) * (f[i] / (f[i] - f[j])) for i, j in edge if (f[i] < 0) != (f[j] < 0)]
        cid[tuple(c)] = len(V)
        V.append(lo + (c + np.mean(x, 0)) * cell)
    for ax in range(3):
        b, c = (ax + 1) % 3, (ax + 2) % 3
        s = [slice(None)] * 3
        s[ax] = slice(0, -1)
        s2 = [slice(None)] * 3
        s2[ax] = slice(1, None)
        for e in np.argwhere(neg[tuple(s)] != neg[tuple(s2)]):
            quad = []
            for db, dc in ((0, 0), (-1, 0), (-1, -1), (0, -1)):
                k = e.copy()
                k[b] += db
                k[c] += dc
                quad.append(cid.get(tuple(k)))
            if None in quad:
                continue
            p, q, s_, t = quad if neg[tuple(e)] else quad[::-1]
            P_ = [V[k] for k in (p, q, s_, t)]
            if np.linalg.norm(P_[0] - P_[2]) < np.linalg.norm(P_[1] - P_[3]):
                I += [(p, q, s_), (p, s_, t)]
            else:
                I += [(p, q, t), (q, s_, t)]
    V, I = np.array(V), np.array(I)
    E = np.unique(np.sort(np.vstack([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]), 1), axis=0)
    num = np.bincount(E.ravel(), minlength=len(V))[:, None]
    for _ in range(12):  # even triangles, on the surface
        a = np.zeros_like(V)
        np.add.at(a, E[:, 0], V[E[:, 1]])
        np.add.at(a, E[:, 1], V[E[:, 0]])
        V = V + .5 * (a / num - V)
        for _ in range(2):
            G = slope(V)
            V = V - np.clip(field(V), -.02, .02)[:, None] * G / np.maximum((G * G).sum(1), .3)[:, None]
    # open at neck, waist and cuffs
    end = limb(V)[1]
    out = (V[:, 1] > TOP) | (V[:, 1] < HEM) & (np.abs(V[:, 0]) < .3) | (end > CUFF)
    I = I[~out[I].all(1)]
    V[(V[:, 1] > TOP), 1] = TOP
    V[(V[:, 1] < HEM) & (np.abs(V[:, 0]) < .3), 1] = HEM
    u = (JOINT[2] - JOINT[1]) / np.linalg.norm(JOINT[2] - JOINT[1])
    for k in np.nonzero(end > CUFF)[0]:
        V[k] -= (end[k] - CUFF) * u * [np.sign(V[k, 0]), 1, 1]
    ids = np.unique(I)
    new = np.zeros(len(V), int)
    new[ids] = np.arange(len(ids))
    V, I = V[ids], new[I]
    N = slope(V)
    return V, N / np.linalg.norm(N, axis=1, keepdims=True), I

# ---- which bone moves what
src = np.unique(jacket)
OLD = JOINT + [NARROW, 0, 0]  # where the jacket has its arms
reach = lambda p: limb(p, (OLD, OLD * MIRROR))[1]
def bones(V, I):
    d = np.zeros((len(V), NJ))
    away, along = limb(V)
    # trunk: like the jacket at this height
    mid = src[(dense[src][:, :6].sum(1) > .9) & (np.abs(pos[src, 0]) < .2)]
    body = np.zeros((len(V), 6))
    for k, y in enumerate(V[:, 1]):
        g = np.exp(-((pos[mid, 1] - y) / .018) ** 2) + 1e-9
        body[k] = g @ dense[mid, :6]
    body /= body.sum(1, keepdims=True)
    # from the ribs to the arm: evenly over the cloth in between
    arm = away < radial(V)
    s = np.where(arm, 1., 0.)
    fixed = (arm & (along > .10)) | (~arm & ((np.abs(V[:, 0]) < .11) | (V[:, 1] < 1.32)))
    E = np.unique(np.sort(np.vstack([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]), 1), axis=0)
    k = 1 / np.maximum(np.linalg.norm(V[E[:, 0]] - V[E[:, 1]], axis=1), 1e-4)
    for _ in range(600):
        a, n = np.zeros(len(V)), np.zeros(len(V))
        np.add.at(a, E[:, 0], k * s[E[:, 1]])
        np.add.at(a, E[:, 1], k * s[E[:, 0]])
        np.add.at(n, E.ravel(), np.repeat(k, 2))
        s = np.where(fixed, s, a / n)
    s = step(s, 0, 1) * .5 + s * .5
    for g in (1, -1):
        m = V[:, 0] * g > 0 if g > 0 else V[:, 0] <= 0
        own = src[(pos[src, 0] * g > .15)]
        o = reach(pos[own])
        lw = np.zeros((len(V), 6))
        for v in np.nonzero(m & (s > 0))[0]:
            w = np.exp(-((o - along[v]) / .012) ** 2) + 1e-12
            lw[v, :4] = w @ dense[own][:, LIMB[g][:4]]
            lw[v] /= lw[v].sum()
            a, b_ = np.interp(along[v], [.02, .11], [1, 0]), np.interp(along[v], [.11, .20], [0, 1])  # the twist, bit by bit
            lw[v] = np.r_[lw[v, :4] * b_, a, 1 - a - b_]
        c = .75 * step(V[:, 1], 1.36, 1.47) * step(np.abs(V[:, 0]), .03, .13) * (1 - step(V[:, 1], 1.5, 1.54))
        b = np.zeros((len(V), NJ))
        b[:, :6] = body * (1 - c)[:, None]
        b[:, CLAV[g]] += c
        at = 4 * s
        lo = np.minimum(at.astype(int), 3)
        f = at - lo
        for v in np.nonzero(m)[0]:
            for n_, z in ((lo[v], 1 - f[v]), (lo[v] + 1, f[v])):
                if n_ == 0:
                    d[v] += b[v] * z
                elif n_ == 4:
                    d[v, LIMB[g]] += lw[v] * z
                else:
                    d[v, SHOULDER[g] + n_ - 1] += z
    return d

# ---- the cloth: it settles on the body twice, with the arms hanging and with the hands behind the head
POSES = json.loads((ROOT / 'tools/look/shirt-poses.json').read_text())
HERE = Path(__file__).resolve().parent
lib = Path(tempfile.gettempdir()) / 'softwall-cloth.so'
subprocess.run(['gcc', '-O3', '-ffast-math', '-shared', '-fPIC', '-o', str(lib), str(HERE / 'cloth.c'), '-lm'], check=True)
settle = ctypes.CDLL(str(lib)).settle
ptr = lambda a: a.ctypes.data_as(ctypes.c_void_p)

def carry(d, B, p):
    """points of the body file into a pose"""
    M = np.einsum('vb,bij->vij', d, B[:, :3])
    return np.einsum('vij,vj->vi', M[:, :, :3], p) + M[:, :, 3], M[:, :, :3]

def body(B, p, flesh):
    """how far outside the bare upper body in this pose"""
    mid = src[(dense[src][:, :6].sum(1) > .9) & (np.abs(pos[src, 0]) < .2)]
    inv = np.linalg.inv(B[:6])
    g = np.exp(-((pos[mid, 1][None] - Y[:, None]) / .018) ** 2) + 1e-9
    prof = g @ dense[mid, :6]
    prof /= prof.sum(1, keepdims=True)
    q = np.einsum('ij,vj->vi', inv[3][:3, :3], p) + inv[3][:3, 3]
    for _ in range(4):
        w = np.stack([np.interp(q[:, 1], Y, prof[:, k]) for k in range(6)], 1)
        q = np.einsum('vb,bij,vj->vi', w, inv[:, :3], np.c_[p, np.ones(len(p))])
    F = radial(q) + .014 * (1 - step(q[:, 1], 1.09, 1.14))
    J = []
    for g, (c, a, f, h) in {1: (6, 7, 8, 9), -1: (25, 26, 27, 28)}.items():
        m = [g, 1, 1]
        put = lambda b, x: B[b, :3, :3] @ x + B[b, :3, 3]
        o = (JOINT + [NARROW, 0, 0]) * m
        J.append(np.array([put(a, o[0]), put(f, o[1]), put(h, o[2])]))
        n = put(c, NECK * m) * .5 + put(3, NECK * m) * .5 + [0, .025 if flesh is BENT else 0, 0]
        F = join(F, stick(p, n, J[-1][0], .043, .046), .05)
    if flesh is BENT:  # the crook of the arm is soft
        arm = np.minimum(*(join(*(limb(p, [np.array(j[k:k + 2])], [np.interp(s + (k and np.linalg.norm(j[1] - j[0])), [0, .08, .16, .25, .30, .40, .47, .53], flesh) for s in [0, .08, .16, .25, .30, .40, .47, .53]])[0] for k in (0, 1)), .03) for j in J))
        return join(F, arm, .035)
    return join(F, limb(p, J, flesh)[0], .035)

def pulled(x, B, sleeve):
    """raised arms pull the shirt: soft folds run from each shoulder down across chest and back"""
    out = np.zeros_like(x)
    far = x - (B[3, :3, :3] @ [0, 1.30, ZC] + B[3, :3, 3])
    n = far * [1, 0, 1]
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
    for g, a in ((1, 7), (-1, 26)):
        s = B[a, :3, :3] @ ((JOINT[0] + [NARROW, 0, 0]) * [g, 1, 1]) + B[a, :3, 3]
        q = x - s
        side = np.where(far[:, 2] > 0, 1, -1)
        l = np.linalg.norm(q[:, :2], axis=1)
        turn = np.arctan2(-q[:, 0] * g, -q[:, 1])  # 0 straight down, more towards the other side
        wave = np.sin(turn * 9.5 + .9 * np.sin(l * 11 + side) + side * 2 + g) * .6 + np.sin(turn * 16 + 1.2 * np.sin(l * 8) - side + g * 2) * .4
        ridge = np.clip(wave + .15, 0, 1) ** 1.3
        amp = step(l, .09, .19) * (1 - step(l, .28, .46)) * step(turn, -.35, -.1) * (1 - step(turn, .75, 1.15)) * ~sleeve
        out += n * (SOFT * ridge * amp)[:, None]
    return out

def cloth(V, I, d):
    n = len(V)
    E = np.unique(np.sort(np.vstack([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]), 1), axis=0)
    far = {}
    for t in I:
        for k in range(3):
            far.setdefault(tuple(sorted((t[k], t[(k + 1) % 3]))), []).append(t[(k + 2) % 3])
    S = np.array([v for v in far.values() if len(v) == 2])
    away, along = limb(V)
    sleeve = (away < radial(V)) & (along > .02)
    edge = lambda k: np.linalg.norm(V[k[:, 0]] - V[k[:, 1]], axis=1)
    more = np.where(sleeve, .05 - .035 * step(along, .18, .30), .02) * (1 - step(V[:, 1], 1.42, 1.50) * ~sleeve)
    pit = np.exp(-(((np.abs(V[:, 0]) - .17) / .05) ** 2 + ((V[:, 1] - 1.34) / .06) ** 2))
    more += .10 * pit
    more *= (1 - step(along, .49, .515) * sleeve) * step(V[:, 1], 1.08, 1.14)
    size = lambda k, x: edge(k) * (1 + x * more[k].mean(1))
    con = np.vstack([E, S]).astype(np.int32)
    order = np.random.default_rng(1).permutation(len(con))
    ln = np.r_[size(E, 1), size(S, .9)].astype(np.float32)
    kin, kout = np.r_[np.full(len(E), .6), np.full(len(S), BEND)].astype(np.float32), np.r_[np.full(len(E), .95), np.full(len(S), BEND * .5)].astype(np.float32)
    band = np.maximum(np.maximum(step(V[:, 1], 1.545, 1.556) * ~sleeve, step(-V[:, 1], -1.105, -1.085)), step(along, .505, .52) * sleeve).astype(np.float32)
    band = np.maximum(band, .02 * step(along, .36, .46) * sleeve).astype(np.float32)  # friction: a sleeve does not slide back over its cuff
    out = []
    x = v = None
    nE = len(E)
    twice = np.vstack([con, E]).astype(np.int32)
    mix = np.random.default_rng(1).permutation(len(twice))
    f32 = lambda *k: np.concatenate(k).astype(np.float32)
    all_ = lambda n, k: np.full(n, k)
    for name in POSES:  # from the hanging arms up behind the head, so that the shirt comes along as it would
        B = np.array(POSES[name]['m']).reshape(-1, 4, 4).transpose(0, 2, 1)
        want, M = carry(d, B, V + SHIFT(V, d))
        if x is None:
            x, v = want.astype(np.float32).copy(), np.zeros(want.shape, np.float32)
        lo, hi = np.minimum(want.min(0), x.min(0)) - .06, np.maximum(want.max(0), x.max(0)) + .06
        cell = .01
        dim = np.ceil((hi - lo) / cell).astype(np.int32) + 1
        g = np.stack(np.meshgrid(*(np.arange(k) for k in dim), indexing='ij'), -1).reshape(-1, 3) * cell + lo
        G = body(B, g, FLESH if name == 'hang' else BENT).astype(np.float32)
        aim, org, down, zero = want.astype(np.float32), lo.astype(np.float32), np.array(POSES[name]['down'], np.float32), np.zeros(3, np.float32)
        def run(con, order, ln, kin, kout, grip, down, steps):
            h = [k[order].copy() for k in (con, ln, kin, kout)]
            settle(n, ptr(x), ptr(grip), ptr(aim), len(con), *(ptr(k) for k in h), ptr(G), ptr(dim), ptr(org), ctypes.c_float(cell), ptr(down),
                   ctypes.c_float(.004), steps, 5, ptr(v))
        if name == 'hang':
            run(con, order, ln, kin, kout, band, down, STEPS)
            # where it lies over itself, at elbow and armpit, it is drawn out once and settles again
            run(twice, mix, f32(ln, all_(nE, 0)), f32(all_(nE, 0), all_(len(S), 0), all_(nE, .01)), f32(all_(nE, .95), all_(len(S), 0), all_(nE, .01)), band, down, 120)
            now = np.linalg.norm(x[con[:, 0]] - x[con[:, 1]], axis=1)
            run(con, order, f32(np.clip(now * 1.12, ln * .3, ln)), kin, kout, band, down, 700)
        else:
            # on the way up it is drawn smooth: where shoulder and elbow close, knitwear gives way instead of crumpling like paper
            grip = np.maximum(np.where(band > .021, band, 0), .12 * step(along, .29, .36) * sleeve).astype(np.float32)  # the sleeve turns with the forearm in it
            run(twice, mix, f32(ln, all_(nE, 0)), f32(all_(nE, 0), all_(len(S), 0), all_(nE, FILM)), f32(all_(nE, .95), all_(len(S), 0), all_(nE, FILM)), grip, down * .3, 110 if name != 'up' else 500)
            if name != 'up':
                continue
            slack = np.where(sleeve, 1.09 + .03 * step(along, .28, .36), 1.12 - .12 * step(V[:, 1], 1.26, 1.38))  # nothing sags below the collar
            now = np.linalg.norm(x[con[:, 0]] - x[con[:, 1]], axis=1)
            own = f32(np.clip(now * slack[con].mean(1), ln * .3, ln * 1.02))
            run(con, order, own, f32(all_(nE, .3), all_(len(S), .06)), f32(all_(nE, .95), all_(len(S), .04)), np.where(band > .9, grip, grip * .2).astype(np.float32), down, 900)
        keep, x = x, x.astype(float)
        if name == 'up':
            x += pulled(x, B, sleeve)
        st = np.linalg.norm(x[E[:, 0]] - x[E[:, 1]], axis=1) / ln[:len(E)]
        print(name, 'stretch', np.percentile(st, [1, 10, 50, 90, 99]).round(2), 'pinned', int((band > .9).sum()), 'hem', x[V[:, 1] < 1.05].mean(0).round(2), want[V[:, 1] < 1.05].mean(0).round(2))
        f = np.cross(x[I[:, 1]] - x[I[:, 0]], x[I[:, 2]] - x[I[:, 0]])
        N = np.zeros_like(x)
        for k in range(3):
            np.add.at(N, I[:, k], f)
        N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
        # hollows are darker
        a = np.zeros(n)
        c = np.zeros(n)
        for i, j in ((0, 1), (1, 0)):
            e = x[E[:, j]] - x[E[:, i]]
            np.add.at(a, E[:, i], (e * N[E[:, i]]).sum(1) / np.linalg.norm(e, axis=1))
            np.add.at(c, E[:, i], 1)
        a /= c
        inv = np.linalg.inv(M)
        rest = np.einsum('vij,vj->vi', inv, x - carry(d, B, np.zeros_like(x))[0])
        nr = np.einsum('vij,vj->vi', inv, N)
        out.append((rest, nr / np.linalg.norm(nr, axis=1, keepdims=True), a, x))
        print(name, 'off', np.round(np.linalg.norm(x - want, axis=1).max() * 100, 1), 'cm at most; still', np.round(np.abs(v).max(), 2), 'smallest', np.round(np.abs(np.linalg.det(M)).min(), 2))
        x = keep
    return out

SHIFT = lambda V, d: (d[:, [7, 8, 52, 53, 58, 66, 60, 61, 62]].sum(1) - d[:, [26, 27, 54, 55, 59, 67, 63, 64, 65]].sum(1))[:, None] * [NARROW, 0, 0]
BEND, STEPS, FILM, SOFT = .02, 1500, .015, .0085
out, prev = [], {}
for lod, cell in ((0, .013), (1, .031)):
    V, N, I = skin(cell)
    W = bones(V, I)
    top = np.argsort(-W, 1)[:, 4:]
    np.put_along_axis(W, top, 0, 1)
    W /= W.sum(1, keepdims=True)
    if lod == 0:
        fine = V, cloth(V, I, W)
        shape = fine[1]
    else:  # the coarse one takes its places from the fine one
        near = np.array([np.argsort(((fine[0] - v) ** 2).sum(1))[:4] for v in V])
        shape = []
        for rest, nr, a, _ in fine[1]:
            n2 = nr[near].mean(1)
            shape.append((V + (rest - fine[0])[near].mean(1), n2 / np.linalg.norm(n2, axis=1, keepdims=True), a[near].mean(1), None))
    (P0, N0, hollow, _), (P1, N1, hollow1, _) = shape
    away, along = limb(V)
    sleeve = away < radial(V)
    trim = np.maximum(np.clip((V[:, 1] - 1.516) / .032, 0, 1) * ~sleeve, np.clip((along - .462) / .032, 0, 1) * sleeve)
    dark, dark1 = (np.clip(.5 - h * 2.2, 0, 1) for h in (hollow, hollow1))
    b = bytearray(struct.pack('<HH', len(V), I.size))
    for p, n in ((P0, N0), (P1, N1)):
        b += np.round(p * 1e4).astype('<i2').tobytes() + np.round(n * 127).astype('i1').tobytes()
    b += np.round(np.stack([dark, trim], 1) * 255).astype('u1').tobytes()
    J = np.argsort(-W, 1)[:, :4]
    X = np.round(np.take_along_axis(W, J, 1) * 255).astype(int)
    X[:, 0] += 255 - X.sum(1)
    b += J.astype('u1').tobytes() + X.astype('u1').tobytes() + I.astype('<u2').tobytes() + np.round(dark1 * 255).astype('u1').tobytes()
    out.append(base64.b64encode(bytes(b)).decode())
    prev.update({f'P{lod}': P0, f'N{lod}': N0, f'U{lod}': P1, f'M{lod}': N1, f'W{lod}': W, f'I{lod}': I, f'D{lod}': dark, f'E{lod}': dark1, f'T{lod}': trim})
    print('lod', lod, len(V), 'points', len(I), 'triangles', len(b), 'bytes')
(ROOT / 'src/body/shirt.js').write_text(
    '// The hostage\'s shirt, one piece of cloth. Written by tools/look/shirt.py.\n'
    '// Each level of detail: counts, then position (0.1 mm) and normal of every point with the arms hanging, the same with the arms up, how\n'
    '// bright and whether it is collar or cuff, its bones and weights, the triangles, how bright with the arms up.\n'
    'export const SHIRT = [\n' + ''.join(f"  '{s}',\n" for s in out) + '];\n')
if len(sys.argv) > 1:
    np.savez(sys.argv[1], **prev)
