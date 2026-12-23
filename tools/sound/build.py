#!/usr/bin/env python3
"""Computes every recorded-style sound of the game and packs them into assets/sound (three mp3 and one index).

    python3 tools/sound/build.py            needs numpy, scipy and ffmpeg with libmp3lame; about a minute

One file holds many sounds with silence between them. Each file starts with a tick: the game looks for it after decoding,
because every browser puts a different bit of silence in front of an mp3."""
import json, subprocess, sys, os
sys.dont_write_bytecode = True
import numpy as np
from kit import SR
import guns, foley, place

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'sound')
GAP = 0.045
TICK = 0.10


def pack(name, items, ch, kbps):
    """items: [(key, array n or 2 x n)] -> index {key: [[start, length], ...]} in seconds from the tick"""
    parts, idx, at = [np.zeros((ch, int(TICK * SR) * 2))], {}, TICK * 2
    parts[0][:, int(TICK * SR)] = 0.9
    parts[0][:, int(TICK * SR) + 1] = -0.9
    for k, x in items:
        x = np.atleast_2d(x)
        if x.shape[0] != ch:
            x = np.repeat(x, ch, 0)
        n = x.shape[1]
        idx.setdefault(k, []).append([round(at - TICK, 5), round(n / SR, 4)])
        m = int(round((n / SR + GAP) * SR))
        parts.append(np.pad(x, ((0, 0), (0, m - n))))
        at += m / SR
    x = np.concatenate(parts, 1)
    pcm = (np.clip(x.T, -1, 1) * 32767).astype('<i2').tobytes()
    f = os.path.join(OUT, name + '.mp3')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', str(ch), '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-compression_level', '0', '-map_metadata', '-1', '-id3v2_version', '0', f], input=pcm, check=True)
    print(f'{name}: {len(items)} sounds, {x.shape[1] / SR:.1f} s, {os.path.getsize(f) / 1024:.0f} KB')
    return {'file': name + '.mp3', 'tick': TICK, 'sounds': idx}


def main():
    os.makedirs(OUT, exist_ok=True)
    G = [(k, guns.shot(k, v)) for k in guns.GUNS for v in range(guns.VARIANTS[k])]
    F = [(k, foley.make(k, v)) for k, (n, _) in foley.F.items() for v in range(n)]
    P = place.all_places(guns.shot('c556', 0))
    gain = {k: float(np.max(np.abs(x))) for k, x in P.items()}
    idx = [
        pack('guns', G, 1, 128),
        pack('foley', F, 1, 96),
        pack('place', [(k, x / gain[k] * 0.9) for k, x in P.items()], 2, 160),
    ]
    idx[2]['gain'] = {k: round(v / 0.9, 5) for k, v in gain.items()}
    with open(os.path.join(OUT, 'index.json'), 'w') as f:
        json.dump(idx, f, separators=(',', ':'))


if __name__ == '__main__':
    main()
