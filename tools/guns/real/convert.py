"""A realistic gun (.glb with parts, clips and PBR pictures) -> the packed form of src/arsenal. See cp9.py for how one is described, README.md beside this for what
the .glb must bring. Writes assets/guns/<src>.bin.json (the lite model and what is seen from afar), <src>_full.bin.json, <src>_<n>.webp (colour) and
<src>_<n>d.webp (normal, roughness, metal, occlusion), the same with _full, and the family's entry in manifest.json. The small pictures of the shop: icons.py"""
import base64, ctypes, io, json, os, subprocess, sys
import numpy as np
from PIL import Image
from glbfile import Glb
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '../../../assets/guns')
FULL = 1536  # px of the full pictures: 7 to 8 to the millimetre, as many as a 1440p screen shows with the sights at the eye
def lib():
    so = '/tmp/thin.so'; subprocess.check_call(['gcc', '-O3', '-shared', '-fPIC', '-o', so, os.path.join(HERE, 'thin.c'), '-lm']); return ctypes.CDLL(so)
def thin(L, P, ix, want):
    if len(ix) // 3 <= want: return ix
    k = np.round(P / 2e-6).astype(np.int64); _, first, w = np.unique(k, axis=0, return_index=True, return_inverse=True); w = w.reshape(-1).astype(np.int32)
    pos = P[first].astype(np.float64); ix = ix.astype(np.int32).copy(); v = lambda a: a.ctypes.data_as(ctypes.c_void_p)
    n = L.thin(v(pos), len(pos), v(w), len(P), v(ix), len(ix) // 3, want, ctypes.c_double(1.0)); return ix[:n * 3]
class Pack:
    def __init__(s): s.b = bytearray()
    def put(s, a):
        while len(s.b) % 4: s.b.append(0)
        o = len(s.b); s.b += a.tobytes(); return o
    def save(s, f):
        json.dump([base64.b64encode(bytes(s.b)).decode()], open(os.path.join(OUT, f), 'w')); return len(s.b)
def convert(C):
    L = lib(); shift = np.array(C['shift']); lay = [n for n, _ in C['layers']]; F = dict(src=C['src'], pbr=1, layers=len(lay), paint=[int(p) for _, p in C['layers']], parts={}, list=[], presets=[])
    for level in ('lite', 'full'):
        G = [Glb(f) for f in C['files'][level]]; base = G[0]; own = lambda n: next(g for g in G if n in g.name); pk = Pack(); suf = '' if level == 'lite' else '_full'
        at = lambda n: base.at(n) + shift if n else np.zeros(3)
        for id, p in C['parts'].items():
            O = at(p.get('origin')); gs = ['main']; V = dict(p=[], n=[], t=[], u=[], g=[], c=[], l=[]); idx = []; far = []; nv = 0; tris = 0; weight = []
            for node, grp in p['nodes']:
                g = own(node)
                if grp not in gs: gs.append(grp)
                for mat, a, ix in g.prims(node):
                    cls = C['glass'].get(mat, 0)
                    if mat not in lay and not cls: continue
                    M = g.world(node); P = a['POSITION'] @ M[:3, :3].T + M[:3, 3]
                    P = P - O + (at(p.get('at')) if g is not base else shift)  # what comes from the second file stands at its mount
                    N = a['NORMAL'] @ M[:3, :3].T; n = len(P); T = a.get('TANGENT'); T = np.c_[T[:, :3] @ M[:3, :3].T, T[:, 3]] if T is not None else np.tile([1, 0, 0, 1.], (n, 1))
                    V['p'].append(P); V['n'].append(N); V['t'].append(T); V['u'].append(a.get('TEXCOORD_0', np.zeros((n, 2)))); V['g'].append(np.full(n, gs.index(grp))); V['c'].append(np.full(n, cls)); V['l'].append(np.full(n, lay.index(mat) if mat in lay else 0))
                    idx.append(ix + nv); tris += len(ix) // 3
                    if level == 'lite' and node not in p.get('skip', ()): weight.append((ix, P, nv, len(ix) // 3))
                    nv += n
            P = np.concatenate(V['p']); lo, hi = P.min(0), P.max(0); mid = (lo + hi) / 2; sc = (hi - lo).max() / 2 / 32760
            cat = lambda k, t: np.ascontiguousarray(np.concatenate(V[k])).astype(t)
            e = dict(n=nv, q=[*mid.tolist(), sc], o=[pk.put(np.round((P - mid) / sc).astype('<i2')), pk.put(np.round(np.concatenate(V['n']) * 32767).astype('<i2')), pk.put(np.round(np.concatenate(V['t']) * 127).astype('i1')),
                     pk.put(np.round(np.clip(np.concatenate(V['u']), 0, 1) * 65535).astype('<u2')), pk.put(cat('g', 'u1')), pk.put(cat('c', 'u1')), pk.put(cat('l', 'u1'))])
            I = np.concatenate(idx); assert nv < 65536; e['i'] = [pk.put(I.astype('<u2')), len(I)]
            if level == 'lite':
                s = sum(w[3] for w in weight); far = np.concatenate([thin(L, Q, ix, max(12, int(p['far'] * t / s))) + o for ix, Q, o, t in weight]); e['far'] = [pk.put(far.astype('<u2')), len(far)]
                r = dict(a=e, b=[round(float(x), 5) for x in (*lo, *hi)])
                if len(gs) > 1: r['g'] = [dict(n=n, p=-1 if n == 'main' else gs.index(C['groups'][n][1]), o=[0, 0, 0] if n == 'main' else [round(float(x), 5) for x in at(C['groups'][n][0]) - O]) for n in gs]
                if id in C['sockets']: r['s'] = [dict(n=n, g=0, p=[round(float(x), 5) for x in (at(m) - O if m else -O)]) for n, m in C['sockets'][id].items()]
                if p.get('irons'): r['ir'] = dict(r=[round(float(x), 5) for x in at(C['irons'][0]) - O], f=[round(float(x), 5) for x in at(C['irons'][1]) - O], k='open')
                if 'lens' in p: r['l'] = [[n, list(c), [*s, 0]] for n, c, s in p['lens']]
                if p['cat'] == 'Base': r['h'] = C['hands']
                if p.get('bare'): r['bare'] = 1  # shares its pictures with something that is painted, but stays as it is
                F['parts'][id] = r; F['list'].append(dict(id=id, n=id, cat=p['cat'], m=[p['m']] if 'm' in p else [], t=tris, **({'name': p['name']} if 'name' in p else {})))
            else: F['parts'][id]['f'] = e
            print('%-5s %-34s %6d vertices %6d triangles%s' % (level, id, nv, len(I) // 3, '  %5d from afar' % (len(far) // 3) if level == 'lite' else ''))
        F['bin' if level == 'lite' else 'full'] = C['src'] + suf + '.bin'; print(level, 'bytes', pk.save(C['src'] + suf + '.bin.json')); lum = []
        bor = C.get('borrow', {}); F['pics'] = ['%s|_%d' % bor.get(n, (C['src'], k)) for k, n in enumerate(lay)]
        for k, name in enumerate(lay):
            b, orm, nor = next(g for g in G if any(m['name'] == name for m in g.j['materials'])).pictures(name); S = b.size[0] if level == 'lite' else FULL
            f = lambda im: im.convert('RGB').resize((S, S), Image.LANCZOS) if im.size[0] != S else im.convert('RGB')
            b, o, n = f(b), np.asarray(f(orm)), np.asarray(f(nor)); mine = name not in C.get('borrow', {}); mine and b.save(f"{OUT}/{C['src']}{suf}_{k}.webp", quality=88, method=6)
            # five grey planes in one grey picture, 3 x 2: webp keeps brightness sharp and smears colour
            D = np.zeros((S * 2, S * 3), np.uint8); D[:S, :S] = n[:, :, 0]; D[:S, S:2 * S] = n[:, :, 1]; D[:S, 2 * S:] = o[:, :, 1]; D[S:, :S] = o[:, :, 2]; D[S:, S:2 * S] = o[:, :, 0]
            mine and Image.fromarray(D).save(f"{OUT}/{C['src']}{suf}_{k}d.webp", quality=86, method=6)
            c = (np.asarray(b) / 255.) ** 2.2 @ [.2126, .7152, .0722]; lum.append(round(float(np.median(c[c > .001])), 5))
        F['size' if level == 'lite' else 'fullSize'] = S
        if level == 'lite':
            F['lums'] = lum; F['lum'] = lum[0]; F['eject'] = [round(float(x), 5) for x in at(C['eject'])]
            q = lambda c, n, p='rotation': base.clip(c, n, p)[1]; ang = lambda v: round(float(2 * np.arcsin(v[np.abs(v[:, 0]).argmax(), 0])), 5); s = q('fire', 'slide', 'translation')[:, 2]; t, rk = base.clip('rack', 'slide', 'translation')
            F['rig'] = dict(travel=round(float(s.max()), 5), lock=round(float(q('fire_last', 'slide', 'translation')[-1, 2]), 5), trigger=ang(q('trigger_pull', 'trigger')), safety=ang(q('trigger_pull', 'trigger_safety')) if 'trigger_safety' in base.name else 0, stop=ang(q('fire_last', 'slide_stop')),
                            tilt=0, back=0, free=.01, release=round(float(np.ptp(q('mag_out', 'mag_release', 'translation')[:, 0])), 5))
            if base.clip('fire', 'barrel', 'rotation'):  # it drops out of the slide. Others have a barrel that stays where it is
                bt = q('fire', 'barrel', 'translation'); tb, br = base.clip('rack', 'barrel', 'rotation')
                F['rig'].update(tilt=ang(q('fire', 'barrel')), back=round(float(np.ptp(bt[:, 2])), 5), free=round(float(np.interp(tb[np.abs(br[:, 0]).argmax()], t, rk[:, 2])), 5))
            print('rig', F['rig'])
    first = next(i for i, p in C['parts'].items() if p['cat'] == 'Base')
    F['presets'] = [dict(n=p['n'], base=first, parts={**C['std'], **p['parts']}, fin=p.get('fin', 'factory')) for p in C['presets']]
    m = json.load(open(f'{OUT}/manifest.json')); F['icons'] = m['families'].get(C['family'], {}).get('icons') or dict(sheet='', w=1, h=1, r={}); m['families'][C['family']] = F
    json.dump(m, open(f'{OUT}/manifest.json', 'w'), separators=(',', ':'))
