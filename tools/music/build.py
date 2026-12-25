#!/usr/bin/env python3
"""Cuts endless loops out of the music in CREDITS.md and writes them to assets/music.   python3 tools/music/build.py <folder with the sources>

Of each track the stretch is taken whose end sounds most like its beginning, and the two are blended. What comes out carries a second of itself
on both ends, so that the silence an mp3 decoder adds never falls into the loop (src/audio/music.js). Needs numpy, scipy and ffmpeg."""
import json, os, subprocess, sys
import numpy as np
from scipy.signal import stft

SR, PAD = 32000, 1.0
# name: file, seconds from and to where to look, shortest and longest loop, loudness (dB rms)
TRACKS = {
    'prep': ('insistent-background-loop/Insistent.ogg', 8, 120, 55, 72, -20),
    'house': ('covert-action/covert_action_0.ogg', 18, 146, 58, 76, -20),
    'works': ("tension/Komiku - It's time for adventure vol 2 - 12 Tension_0.mp3", 10, 180, 58, 76, -20),
    'hold': ('dark-sci-fi-audio-pack/ogg/ogg/urgent.ogg', 0, 57, 40, 52, -17.5),
}


def main(root, out):
    idx = {}
    for name, (f, lo, hi, short, long, db) in TRACKS.items():
        p = os.path.join(root, f)
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
        x = np.frombuffer(raw, 'f4').reshape(-1, 2).astype('f8')
        hop = 1024
        _, _, S = stft(x.mean(1), SR, nperseg=4096, noverlap=4096 - hop, boundary=None)
        P = np.log1p(np.abs(S[2:400]) * 300)
        P = P - P.mean(0)
        P /= np.linalg.norm(P, axis=0) + 1e-9
        n, w = P.shape[1], int(3 * SR / hop)
        t = lambda s: int(s * SR / hop)
        best = (-1, 0, 0)
        for a in range(t(lo), min(t(hi), n) - t(short) - w, 6):
            for d in range(t(short), min(t(long), min(t(hi), n) - a - w), 2):
                q = (P[:, a:a + w:6] * P[:, a + d:a + d + w:6]).sum(0).mean() + d / t(long) * 0.02
                if q > best[0]:
                    best = (q, a, d)
        q, a, d = best
        # to the sample: the lag at which both ends fit best
        A = a * hop
        L = d * hop
        m = x.mean(1)
        ref = m[A:A + SR]
        c = [np.dot(ref, m[A + L + k:A + L + k + SR]) for k in range(-hop, hop, 4) if A + L + k + SR < len(m)]
        L += -hop + 4 * int(np.argmax(c))
        fade = int(1.2 * SR)
        fade = min(fade, len(x) - A - L)
        y = x[A:A + L].copy()
        k = np.linspace(0, 1, fade)[:, None]
        y[:fade] = y[:fade] * np.sqrt(k) + x[A + L:A + L + fade] * np.sqrt(1 - k) if q < 0.9 else y[:fade] * k + x[A + L:A + L + fade] * (1 - k)
        y *= 10 ** (db / 20) / np.sqrt(np.mean(y**2))
        y = np.tanh(y * 1.1) / 1.1
        pad = int(PAD * SR)
        z = np.concatenate([y[-pad:], y, y[:pad]]).astype('f4')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '80k', '-map_metadata', '-1', os.path.join(out, name + '.mp3')], input=z.tobytes(), check=True)
        idx[name] = [round(PAD / 2, 3), round(len(y) / SR, 4)]
        print(name, 'match', round(q, 3), 'from', round(A / SR, 1), 'length', round(L / SR, 2))
    json.dump(idx, open(os.path.join(out, 'index.json'), 'w'))


if __name__ == '__main__':
    here = os.path.dirname(os.path.abspath(__file__))
    main(sys.argv[1], os.path.join(here, '..', '..', 'assets', 'music'))
