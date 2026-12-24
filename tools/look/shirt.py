#!/usr/bin/env python3
"""The hostage's shirt. The soldiers' jacket has no chest, back and sides, as the armour sits there, and its sleeves tear open under the arm when the
arms go up. So the shirt is made anew in one piece: trunk after the jacket, shoulders and sleeves around the bones, one skin over all of it.
Writes src/body/shirt.js. python3 tools/look/shirt.py [preview.npz]"""
import base64, json, struct, sys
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
# an ordinary chest, not one that carries plates: narrower, and much less deep
r *= 1 - (.02 * np.sin(th) ** 2 + .17 * np.cos(th) ** 2) * step(yy, 1.10, 1.24) * (1 - step(yy, 1.42, 1.52))
# cloth hangs: long soft folds from the shoulders down, a little bunched over the belt
fold = np.sin(th * 7 + 5 * (yy - 1.3) * np.sign(np.sin(th)) + .8 * np.sin(yy * 21)) * .5 + np.sin(th * 13 - yy * 17 + 1.7) * .3 + np.sin(yy * 60 + np.sin(th * 3) * 2) * .25 * np.clip((1.24 - yy) * 10, 0, 1)
r += .0032 * fold * step(yy, 1.1, 1.16) * (1 - step(yy, 1.40, 1.48))
r -= .007 * (1 - step(yy, 1.06, 1.09))  # tucked in behind the belt

def radial(p):
    """how far outside the trunk"""
    x, z = p[:, 0], p[:, 2] - ZC
    rho, a = np.hypot(x, z), (np.arctan2(x, z) / (2 * np.pi) * NA) % NA
    b = np.clip((p[:, 1] - Y[0]) / (Y[1] - Y[0]), 0, len(Y) - 1.001)
    i, j = b.astype(int), a.astype(int) % NA
    f, g, j2 = b - i, a - np.floor(a), (j + 1) % NA
    r0, r1 = r[i, j] * (1 - g) + r[i, j2] * g, r[i + 1, j] * (1 - g) + r[i + 1, j2] * g
    return (rho - r0 * (1 - f) - r1 * f) / np.sqrt(1 + ((r1 - r0) / (Y[1] - Y[0])) ** 2)

# ---- shoulders and sleeves
def limb(p):
    """how far outside the sleeve, and how far down the arm"""
    x = p * [1, 1, 1]
    x[:, 0] = np.abs(x[:, 0])
    out, along, base = np.full(len(p), 9.), np.zeros(len(p)), 0
    for a, b in zip(JOINT, JOINT[1:]):
        u, L = (b - a) / np.linalg.norm(b - a), np.linalg.norm(b - a)
        s = np.clip((x - a) @ u, 0, L if not base else 1)
        w = s + base
        c = np.interp(w, [0, .08, .16, .25, .30, .40, .47, .53], [.047, .048, .048, .047, .045, .043, .040, .036])
        c = c + .0042 * np.sin(w * 95 + 9 * x[:, 2] + np.sign(p[:, 0])) * np.exp(-((w - .27) / .06) ** 2) + .0022 * np.sin(w * 60 + 14 * x[:, 1]) * step(w, .1, .2)
        d = np.linalg.norm(x - a - s[:, None] * u, axis=1) - c
        k = d < out
        out[k], along[k] = d[k], w[k]
        base += L
    return out, along

def yoke(p):
    """collar bone and shoulder blade"""
    a, b = np.array([.07, 1.487, .012]), JOINT[0] + [-.012, -.004, 0]
    x = np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], 1)
    s = np.clip((x - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
    return np.linalg.norm(x - a - s[:, None] * (b - a), axis=1) - (.052 - .004 * s)

def join(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)

field = lambda p: join(join(radial(p), yoke(p), .06), limb(p)[0], .042)
def slope(p, e=.002):
    return np.stack([field(p + e * d) - field(p - e * d) for d in np.eye(3)], 1) / (2 * e)

# ---- one skin over it
TOP, HEM, CUFF = 1.572, 1.035, .527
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
sx, sl = pos[src], limb(pos[src])[1]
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
    fixed = (arm & (along > .085)) | (~arm & ((np.abs(V[:, 0]) < .12) | (V[:, 1] < 1.33)))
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
        o = limb(pos[own])[1]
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

out, prev = [], {}
for lod, cell in ((0, .0165), (1, .031)):
    V, N, I = skin(cell)
    W = bones(V, I)
    b = bytearray(struct.pack('<HH', len(V), I.size))
    for p, n in zip(V, N):
        b += struct.pack('<3h3b', *(int(round(x * 1e4)) for x in p), *(int(round(x * 127)) for x in n))
    for x in W:
        j = np.argsort(-x)[:4]
        x = np.round(x[j] / x[j].sum() * 255).astype(int)
        x[0] += 255 - x.sum()
        b += bytes([int(k) for k in j]) + bytes([int(k) for k in x])
    b += struct.pack(f'<{I.size}H', *I.ravel())
    out.append(base64.b64encode(bytes(b)).decode())
    prev.update({f'P{lod}': V, f'N{lod}': N, f'W{lod}': W, f'I{lod}': I})
    print('lod', lod, len(V), 'points', len(I), 'triangles', len(b), 'bytes')
(ROOT / 'src/body/shirt.js').write_text(
    '// The hostage\'s shirt, one piece. Written by tools/look/shirt.py.\n'
    '// Each level of detail: counts, then position (0.1 mm) and normal of every point, its bones and weights, the triangles.\n'
    'export const SHIRT = [\n' + ''.join(f"  '{s}',\n" for s in out) + '];\n')
if len(sys.argv) > 1:
    np.savez(sys.argv[1], **prev)
