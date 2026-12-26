#!/usr/bin/env python3
"""Draws every surface of the house and packs them for the game: assets/house/surf_N.webp (colour, 8 layers side by side),
bump_N.webp (normals: x above, y below, grey) and surf.json (which layer has which normal map).

    python3 tools/look/build.py [works|estate] [names...]     needs numpy, scipy, Pillow; about four minutes. With names only those are drawn again

`works` first: the surfaces of the Calloway Works instead (src/maps/works/look.js, works.py), into assets/works; `estate`: those of Villa Dorada"""
import json, os, re, sys, zlib
sys.dont_write_bytecode = True
from multiprocessing import Pool
from PIL import Image
from kit import *
import surfaces, sheets

SET = sys.argv.pop(1) if sys.argv[1:2] in (['works'], ['estate']) else 'house'

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
OUT = os.path.join(ROOT, 'assets', SET)
CACHE = os.path.join(os.environ.get('LOOK_CACHE', '/tmp/look'), '' if SET == 'house' else SET)
N, COLS = 512, 8
SRC = open(os.path.join(ROOT, 'src', 'house', 'layers.js')).read()
NAMES = re.findall(r"^  \['(\w+)', '\w+'\],", SRC, re.M)
if SET != 'house':
    from importlib import import_module

    own, own_sheets = import_module(SET), import_module(SET + '_sheets')
    NAMES = re.findall(r"^    \w+: \['(\w+)'", open(os.path.join(ROOT, 'src', 'maps', SET, 'look.js')).read(), re.M)
FLAT = {'glass', 'plastic', 'plastic_dark', 'metal', 'sheet_art'}  # nothing to feel there


def half(a):
    k = S // N
    return a.reshape(N, k, N, k, *a.shape[2:]).mean((1, 3))


def draw(n):
    f = os.path.join(CACHE, n + '.npz')
    if SET != 'house':
        return keep(f, n, *(own_sheets.sheet(n) if n.startswith('sheet_') else own.W[n](rng(zlib.crc32(n.encode())))), not n.startswith('sheet_'))
    im = np.asarray(Image.open(os.path.join(sheets.HERE, 'masters.png')).convert('RGB'), np.float32) / 255
    if n == 'swatch':
        q, h = sheets.swatches(re.findall(r"^  \w+: '(#\w{6})',", SRC, re.M))
    elif n.startswith('sheet_'):
        i = NAMES.index(n)
        q, h = sheets.sheet(n, {n: im[i // 8 * 128 : i // 8 * 128 + 128, i % 8 * 128 : i % 8 * 128 + 128]})
    else:
        return keep(f, n, *surfaces.L[n](rng(zlib.crc32(n.encode()))), True)
    return keep(f, n, q, h, False)


def keep(f, n, q, h, hollows):
    if hollows and (SET != 'estate' or h.std() > 2.5e-4):  # what is polished flat has no hollows for dirt
        q = q * (1 - 0.30 * np.clip(cavity(h, 5), 0, 1))[..., None]
    nx, ny = normals(h, 0.35 if n in ('spray', 'blade') else 1.0)
    q = half(np.clip(q, 0, 1) ** 2.2) ** (1 / 2.2)  # shrink in light, not in code values
    nx, ny = half(nx), half(ny)
    np.savez_compressed(f, q=(q * 255 + 0.5).astype('u1'), nx=np.clip(nx * 127 + 128, 1, 255).astype('u1'), ny=np.clip(ny * 127 + 128, 1, 255).astype('u1'))
    return n


def main():
    os.makedirs(CACHE, exist_ok=True)
    todo = sys.argv[1:] or [n for n in NAMES if not os.path.exists(os.path.join(CACHE, n + '.npz'))]
    with Pool(4) as p:
        for i, n in enumerate(p.imap_unordered(draw, todo)):
            print(f'{i + 1}/{len(todo)} {n}', flush=True)
    D = {n: np.load(os.path.join(CACHE, n + '.npz')) for n in NAMES}
    tot = 0
    for r in range(0, len(NAMES), COLS):
        im = np.concatenate([D[n]['q'] for n in NAMES[r : r + COLS]], 1)
        f = os.path.join(OUT, f'surf_{r // COLS}.webp')
        Image.fromarray(im).save(f, quality=78, method=6)
        tot += os.path.getsize(f)
    B = [n for n in NAMES if n not in FLAT]
    a = tot
    for r in range(0, len(B), COLS):
        im = np.concatenate([np.concatenate([D[n]['nx'], D[n]['ny']], 0) for n in B[r : r + COLS]], 1)
        f = os.path.join(OUT, f'bump_{r // COLS}.webp')
        Image.fromarray(im).save(f, quality=72, method=6)
        tot += os.path.getsize(f)
    json.dump({**({} if SET == 'house' else {'names': NAMES}), 'size': N, 'cols': COLS, 'surf': -(-len(NAMES) // COLS), 'bump': [B.index(n) if n in B else -1 for n in NAMES], 'avg': [[round(float(v), 4) for v in ((D[n]['q'] / 255.0) ** 2.2).mean((0, 1))] for n in NAMES]}, open(os.path.join(OUT, 'surf.json'), 'w'), separators=(',', ':'))
    print(f'{len(NAMES)} surfaces {a / 1e6:.2f} MB, {len(B)} normal maps {(tot - a) / 1e6:.2f} MB')


if __name__ == '__main__':
    main()
