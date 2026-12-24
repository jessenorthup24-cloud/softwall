#!/usr/bin/env python3
"""The soldiers' jacket has no chest, back and sides: the armour sits there. This closes it with cloth for the hostage and writes
src/body/shirt.js. python3 tools/look/shirt.py [preview.npz]"""
import base64, json, struct, sys
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
raw = (ROOT / 'assets/dw/soldier.bin.json').read_bytes()
hl = struct.unpack('<I', raw[4:8])[0]
H = json.loads(raw[8:8 + hl])
view = lambda k, t: np.frombuffer(raw, t, H['views'][k][1] // np.dtype(t).itemsize, 8 + hl + H['views'][k][0])
pos = np.array(H['min']) + view('position', '<u2').reshape(-1, 4)[:, :3] / 65535 * np.array(H['size'])
nor = view('normal', 'i1').reshape(-1, 4)[:, :3] / 127
sj, sw, index = view('skinIndex', 'u1').reshape(-1, 4), view('skinWeight', 'u1').reshape(-1, 4) / 255, view('index', '<u2')
jacket = [index[p['start']:p['start'] + p['count']].reshape(-1, 3).astype(int) for l in (0, 1) for p in H['parts'] if p['name'] == 'jacket' and p['lod'] == l]
NJ = int(sj.max()) + 1
dense = np.zeros((len(pos), NJ))
for k in range(4):
    np.add.at(dense, (np.arange(len(pos)), sj[:, k]), sw[:, k])
arm = dense[:, [j for j in range(NJ) if j in (7, 8, 26, 27) or j >= 52]].sum(1)

def ragged(t):
    """the frayed edge the armour used to hide: the lip over the waist, and the hem on chest and back. Not the armpits: they move with the arm"""
    c, a = pos[t].mean(1), arm[t].mean(1)
    return (c[:, 1] > 1.157) & (c[:, 1] < 1.345) & (np.abs(c[:, 0]) < .215) & (a < np.where(c[:, 1] < 1.25, .8, .06))

drop = [ragged(t) for t in jacket]

def ease(t):
    """the deep crease under the arm opens like a pocket when the arms go up: smoothed out, bones and all. Points that change, by old number"""
    ids = np.unique(t)
    keys, back = np.unique(np.round(pos[ids], 4), axis=0, return_inverse=True)
    back = back.ravel()
    w = np.zeros(int(ids.max()) + 1, int)
    w[ids] = back
    e = np.vstack([w[t][:, [0, 1]], w[t][:, [1, 2]], w[t][:, [2, 0]]])
    e = np.unique(np.sort(e[e[:, 0] != e[:, 1]], 1), axis=0)
    q, d = keys.copy(), np.zeros((len(keys), NJ))
    d[back] = dense[ids]
    c = np.linalg.norm((keys - [0, 1.335, .02]) * [1, .9, .8] - np.sign(keys[:, :1]) * [.185, 0, 0], axis=1)
    m = np.clip((.135 - c) / .055, 0, 1)
    m = (m * m * (3 - 2 * m))[:, None]
    n = np.bincount(e.ravel(), minlength=len(keys))[:, None]
    def pull(x, times, k):
        for _ in range(times):
            a = np.zeros_like(x)
            np.add.at(a, e[:, 0], x[e[:, 1]])
            np.add.at(a, e[:, 1], x[e[:, 0]])
            x = x + k * m * (a / np.maximum(n, 1) - x)
        return x
    q, d = pull(q, 14, .6), pull(d, 40, .7)
    f = np.cross(q[w[t][:, 1]] - q[w[t][:, 0]], q[w[t][:, 2]] - q[w[t][:, 0]])
    g = np.zeros_like(q)
    for k in range(3):
        np.add.at(g, w[t][:, k], f)
    g /= np.linalg.norm(g, axis=1, keepdims=True) + 1e-12
    out = nor[ids] * (1 - m[back]) + g[back] * m[back]
    new = m[back, 0] > 0
    return ids[new], q[back][new], out[new] / np.linalg.norm(out[new], axis=1, keepdims=True), d[back][new]

eased = [ease(t) for t in jacket]
ids, q, g, d = eased[0]
pos, nor, dense = pos.copy(), nor.copy(), dense.copy()
tri = jacket[0][~drop[0]]
pos0, nor0, dense0 = pos.copy(), nor.copy(), dense.copy()
pos[ids], nor[ids], dense[ids] = q, g, d
trunk = dense[:, :6].sum(1)[tri].mean(1) > .35

# distance from the spine, by angle and height
ZC, NA, Y = .035, 80, np.linspace(1.105, 1.515, 34)
A, B, C = (pos[tri[:, i]] for i in range(3))
R, W, E = np.full((len(Y), NA), np.nan), np.zeros((len(Y), NA, NJ)), np.zeros((len(Y), NA, 3))
ang = np.abs((np.arange(NA) + NA // 2) % NA - NA // 2) / NA * 360  # from the front
side = np.minimum(ang, 180 - ang) > 52
dirs = [np.array([np.sin(a), 0, np.cos(a)]) for a in np.arange(NA) / NA * 2 * np.pi]
for i, y in enumerate(Y):
    for a, d in enumerate(dirs):
        e1, e2, s = B - A, C - A, np.array([0, y, ZC]) - A
        h = np.cross(d, e2)
        det = (e1 * h).sum(1)
        f = np.where(np.abs(det) > 1e-12, 1 / np.where(det == 0, 1, det), 0)
        q = np.cross(s, e1)
        u, v, t = f * (s * h).sum(1), f * (q @ d), f * (e2 * q).sum(1)
        ok = (f != 0) & (u >= -1e-3) & (v >= -1e-3) & (u + v <= 1.001) & (t > .03)
        pit = side[a] and y > 1.18  # the inner wall of the sleeve
        ok &= (t > .12) & (t < .215) & (y > 1.285) if pit else trunk
        if ok.any():
            j = np.where(ok, t, 9).argmin() if pit else np.where(ok, t, -1).argmax()
            R[i, a] = t[j]
            W[i, a] = dense[tri[j]].T @ [1 - u[j] - v[j], u[j], v[j]]
            E[i, a] = nor[tri[j]].T @ [1 - u[j] - v[j], u[j], v[j]]
known = ~np.isnan(R)
# the hole itself: what hangs together with the middle of the chest, without the armholes
hole, todo = np.zeros_like(known), [(int(np.abs(Y - 1.3).argmin()), 0)]
while todo:
    i, a = todo.pop()
    if not 0 <= i < len(Y) or hole[i, a % NA] or known[i, a % NA] or (Y[i] > 1.36 and side[a % NA]):
        continue
    hole[i, a % NA] = True
    todo += [(i + 1, a), (i - 1, a), (i, a + 1), (i, a - 1)]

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
    K = L + stiff * (L @ L)
    k, u = known.ravel(), ~known.ravel()
    F = M.reshape(n, -1).copy()
    F[u] = np.linalg.solve(K[np.ix_(u, u)], -K[np.ix_(u, k)] @ F[k])
    return F.reshape(M.shape)

r = spread(np.where(known, R, 0), 2.5)
w = np.clip(spread(np.where(known[..., None], W, 0), 0), 0, None)

def blur(m, n):
    for _ in range(n):
        p = np.pad(m, ((1, 1), (0, 0)), 'edge')
        m = (m * 2 + p[2:] + p[:-2] + np.roll(m, 1, 1) + np.roll(m, -1, 1)) / 6
    return m

inner = np.clip(blur(hole.astype(float), 5) * 2 - 1, 0, 1)  # 0 at the seam, 1 well inside
th, yy = np.meshgrid(np.arange(NA) / NA * 2 * np.pi, Y)
for i in range(len(Y))[::-1]:
    print('%.3f' % Y[i], ''.join('o' if h else '#' if k else '.' for h, k in zip(np.roll(hole[i], NA // 2), np.roll(known[i], NA // 2))), np.round(r[i, NA // 4 - 4:NA // 4 + 5:2], 3))
# cloth hangs: long soft folds from the shoulders down, a little bunched over the belt
fold = np.sin(th * 7 + 5 * (yy - 1.3) * np.sign(np.sin(th)) + .8 * np.sin(yy * 21)) * .5 + np.sin(th * 13 - yy * 17 + 1.7) * .3 + np.sin(yy * 60 + np.sin(th * 3) * 2) * .25 * np.clip((1.24 - yy) * 10, 0, 1)
r = r + inner * (.0032 * fold + .001)
r = r - .0016 * (1 - np.clip(blur(hole.astype(float), 1) * 1.6, 0, 1))  # under the edge of the jacket
P = np.stack([np.sin(th) * r, yy, ZC + np.cos(th) * r], -1)
du, dv = np.roll(P, -1, 1) - np.roll(P, 1, 1), np.gradient(P, axis=0)
N = np.cross(du, dv)
N /= np.linalg.norm(N, axis=-1, keepdims=True)
# at the seam it catches the light like the jacket next to it
E = spread(np.where(known[..., None], E, 0), 0)
E /= np.linalg.norm(E, axis=-1, keepdims=True) + 1e-9
soft = np.clip(blur(hole.astype(float), 3) * 1.6 - .8, 0, 1)[..., None]
N = E * (1 - soft) + N * soft
N /= np.linalg.norm(N, axis=-1, keepdims=True)
under, use = {}, hole.copy()
for k in range(1, 6):  # how far it goes on under the jacket: further for the coarse one
    p = np.pad(use, ((1, 1), (0, 0)))
    use = use | p[2:] | p[:-2] | np.roll(use, 1, 1) | np.roll(use, -1, 1)
    under[{3: 1, 5: 2}.get(k, 0)] = use

def mesh(step):
    use = under[step]
    rows, cols = sorted({*range(0, len(Y), step), len(Y) - 1}), list(range(0, NA, step))
    ids, V, I = {}, [], []
    def v(i, a):
        if (i, a) not in ids:
            ids[i, a] = len(V)
            V.append((i, a))
        return ids[i, a]
    for i, i2 in zip(rows, rows[1:]):
        for a in cols:
            a2 = (a + step) % NA
            if hole[i:i2 + 1, [x % NA for x in range(a, a + step + 1)]].any() or all(use[c] for c in ((i, a), (i2, a), (i, a2), (i2, a2))):
                p, q, s, t = v(i, a), v(i, a2), v(i2, a2), v(i2, a)
                I += [p, q, s, p, s, t]
    return V, I

out, prev = [], {}
for lod, step in ((0, 1), (1, 2)):
    V, I = mesh(step)
    ids, q, g, d = eased[lod]
    Pn = np.vstack([[P[c] for c in V], q])
    Nn = np.vstack([[N[c] for c in V], g])
    Wn = np.vstack([[w[c] for c in V], d])
    b = bytearray(struct.pack('<HHH', len(Pn), len(I), len(ids)))
    for p, n in zip(Pn, Nn):
        b += struct.pack('<3h3b', *(int(round(x * 1e4)) for x in p), *(int(round(x * 127)) for x in n))
    for x in Wn:
        j = np.argsort(-x)[:4]
        x = np.round(x[j] / x[j].sum() * 255).astype(int)
        x[0] += 255 - x.sum()
        b += bytes([int(k) for k in j]) + bytes([int(k) for k in x])
    b += struct.pack(f'<{len(I)}H', *I) + struct.pack(f'<{len(ids)}H', *ids)
    b += np.packbits(drop[lod], bitorder='little').tobytes()
    out.append(base64.b64encode(bytes(b)).decode())
    look = {int(k): len(V) + n for n, k in enumerate(ids)}
    J = jacket[lod][~drop[lod]]
    prev[f'P{lod}'], prev[f'N{lod}'] = np.vstack([pos0, Pn]), np.vstack([nor0, Nn])
    prev[f'I{lod}'] = np.vstack([np.vectorize(lambda k: len(pos0) + look[k] if k in look else k)(J), np.array(I).reshape(-1, 3) + len(pos0)])
    print('lod', lod, len(Pn), 'points', len(I) // 3, 'triangles', len(b), 'bytes')
(ROOT / 'src/body/shirt.js').write_text(
    '// The front, back and sides of the shirt, where the soldiers\' jacket is open because armour sits there. Written by tools/look/shirt.py.\n'
    '// Each level of detail: counts, then position (0.1 mm) and normal of every point, its bones and weights, the triangles; then the\n// points of the jacket that the last ones replace, and a bit for each of its triangles that is left out.\n'
    'export const SHIRT = [\n' + ''.join(f"  '{s}',\n" for s in out) + '];\n')
if len(sys.argv) > 1:
    np.savez(sys.argv[1], **prev)
