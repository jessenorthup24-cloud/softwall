#!/usr/bin/env python3
"""Small sights from the pistol for every gun: Optic_Mini_Dot and Optic_Enclosed_Dot, on a riser that brings the dot to the height of the big red dot (so the
magnifier behind it still looks through it). They become shared parts: geometry in common.bin, pixels in a
strip under every atlas, a picture in shared_icons.png. Run it last, after the script of any gun, which writes that gun's atlas and list anew."""
import base64, json, os
import numpy as np
from PIL import Image
import kit
if json.load(open(kit.OUT + 'manifest.json'))['families']['pistol'].get('pbr'):
    raise SystemExit('The small sights were made from the pistol before the CP-9, which now lies in tools/guns/old. They are in common.bin and need not be made again; for a new\n'
                     'gun of the old kind put its three files back first.')
from kit import Gun, OUT, TOP, SCALE, UVS

G = Gun('pistol', 'x', 'x_')
def small(id, src, lift):
    p = G.borrow('pistol', src, id, cat='Optics', mounts=['optic'], shift=(0, lift, 0)); h = lift
    c = p.box(-.0112, .0112, -.0010, .0058, -.0215, .0215, 'steel', bevel=.0012, gloss=.5, noise=0)                     # clamp on the rail
    c.line('RL', -.0200, .0010, .0200, .0010, 1).screw('L', -.0125, .0028, 0).screw('L', .0125, .0028, 0)
    p.pin('x', 0, .0024, .0046, .0108, .0150, 'grey', n=8, gloss=.6, noise=0).screw('R', 0, .0024, 1)                   # its bolt
    if lift < .015: return p
    n = p.slab([(-.0185, .0050), (.0185, .0050), (.0165, h - .0020), (-.0165, h - .0020)], -.0080, .0080, 'steel', bevel=.0012, gloss=.5, noise=0)   # waist, open in the middle
    n.pocket('RL', -.0100, .0085, .0100, h - .0050)
    p.box(-.0120, .0120, h - .0026, h + .0004, -.0212, .0212, 'steel', bevel=.0010, gloss=.5, noise=0)                  # plate the sight is screwed to
    p.socket('magnifier', (0, 0, .0635)); return p
small('Optic_Mini_Dot', 'Pistol_Optic_Mini_Dot', .01905)
small('Optic_Enclosed_Dot', 'Pistol_Optic_Enclosed_Dot', .02007)
small('Optic_Mini_Dot_Low', 'Pistol_Optic_Mini_Dot', .0058)       # for the revolver and the double: no riser
small('Optic_Enclosed_Dot_Low', 'Pistol_Optic_Enclosed_Dot', .0058)
LOW = ('revolver', 'breakaction')

S = kit.stock(); man = S.man; ids = [p.id for p in G.parts]
FREE = os.path.join(OUT, 'shared_icons.png')
# ---- the pixels: a strip of their own under everything else in every atlas. Where it starts is `strip` of the family, src/arsenal/assets.js adds it
tiles = []; geo = {p.id: kit._join(kit._borrowed(p, tiles), kit._own(p, tiles)) for p in G.parts}
pos, H = kit._pack([t.shape[:2] for t in tiles], top=0); H = -(-H // 64) * 64; strip = np.zeros((H, 512, 4), np.uint8)
for t, (x, y) in zip(tiles, pos): strip[y:y + t.shape[0], x:x + t.shape[1]] = t
for f, F in man['families'].items():
    A = np.array(Image.open(OUT + F['atlas']).convert('RGBA')); A = A[:F.get('strip', F['ah'])]; F['strip'] = len(A); F['ah'] = len(A) + H
    Image.fromarray(np.concatenate([A, strip])).save(OUT + F['atlas'])
# ---- geometry behind what is in common.bin
P = man['common']['parts']; blob = bytearray(S.bin('common')); cut = man['common'].setdefault('cut', len(blob)); blob = blob[:cut]
for p in G.parts:
    g = geo[p.id]; n = len(g['pos']); uv = g['uv'] + np.array([pos[t] for t in g['tile']], float).reshape(-1, 2)
    V = np.zeros((n, 16), np.uint8); V.view(np.int16)[:, 0:3] = np.round(g['pos'] * SCALE); V[:, 6] = g['grp']; V[:, 7] = g['cls']; V[:, 8:11] = np.round(g['nor']).astype(np.int8).view(np.uint8); V[:, 11] = g['gl']
    V.view(np.uint16)[:, 6:8] = np.round(uv * UVS)
    while len(blob) % 4: blob += b'\0'
    v0 = len(blob); blob += V.tobytes(); i0 = len(blob); blob += g['idx'].astype(np.uint16).tobytes(); used = g['pos'][np.unique(g['idx'])]
    P[p.id] = dict(strip=1, v=[v0, n], i=[i0, len(g['idx']), int(g['big'])], s=p.sock, l=p.lenses, b=[round(float(c), 5) for c in [*used.min(0), *used.max(0)]])
json.dump([base64.b64encode(bytes(blob)).decode()], open(OUT + man['common']['file'] + '.json', 'w'))
# ---- on every gun that can carry a sight on a rail
for f, F in man['families'].items():
    L = F['list'] = [e for e in F['list'] if e['id'] not in ids]; o = [e for e in L if e['cat'] == 'Optics']
    like = next((e for e in o if e['id'] == 'Optic_Red_Dot'), None) or next((e for e in o if 'optic' in e['m']), None)
    if f == 'breakaction':   # it had no place for a sight: on the rib, a little in front of where the ghost ring goes. It tips up with the barrels
        for i, q in F['parts'].items():
            if '_Barrel_' in i:
                r = next(x for x in q['s'] if x['n'] == 'rear_sight'); q['s'] = [x for x in q['s'] if x['n'] != 'optic'] + [dict(r, n='optic', p=[0, round(r['p'][1] - .0005, 5), round(r['p'][2] - .110, 5)])]
        like = dict(id='', n='', cat='Optics', m=['optic'], t=0)
    at = L.index(like) + 1 if like in L else len(L)
    for i in [i for i in ids[::-1] if i.endswith('_Low') == (f in LOW)]: L.insert(at, dict(like, id=i, n=F['src'] + '_' + i if f in ('pistol',) else i, t=len(geo[i]['idx']) // 3))
json.dump(man, open(OUT + 'manifest.json', 'w'), separators=(',', ':'))
# ---- pictures for the shop
kit._stock = None; S = kit.stock(); im = [kit._shot(S, 'ar', [(i, np.eye(4))]) for i in ids]; W = sum(a.shape[1] + 2 for a in im); H = max(a.shape[0] for a in im)
A = np.zeros((H, W, 4), np.uint8); r = {}; x = 0
for i, a in zip(ids, im): h, w = a.shape[:2]; A[:h, x:x + w] = a; r[i] = [x, 0, w, h]; x += w + 2
Image.fromarray(A).save(FREE); S.man['common']['icons'] = dict(sheet='shared_icons.png', w=W, h=H, r=r)
json.dump(S.man, open(OUT + 'manifest.json', 'w'), separators=(',', ':'))
print({i: len(geo[i]['idx']) // 3 for i in ids}, 'triangles,', H, 'rows more in every atlas')
