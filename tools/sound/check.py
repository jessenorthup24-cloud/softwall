#!/usr/bin/env python3
"""Measures the packed sounds (after mp3!) against what recordings of such guns look like close up.

    python3 tools/sound/check.py

The ranges are for a microphone a metre or two from the gun, without the room:
  edge    ms from silence to the first peak. A blast wave rises in microseconds; the file has one sample
  d10,d20 ms until the 4 ms level is 10 and 20 dB under its top. The blast itself is over in under 3 ms, the rest is gas and microphone
  crest   dB between peak and level of the first 50 ms. Low = squashed and tiring, high = a thin tick
  centre  Hz, centre of gravity of the spectrum of the first 60 ms: small bore and high pressure is bright, big and slow is dark
  phone   dB, share above 300 Hz: what is left on the speaker of a phone"""
import json, os, subprocess, sys
import numpy as np

D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'sound')
SR = 48000
#            edge     d10        d20         crest       centre        phone
WANT = {
    'c556': ((0, 0.2), (12, 45), (35, 85), (10.5, 15), (1400, 2600), (-3, 0)),
    'bull': ((0, 0.2), (12, 48), (35, 90), (10.5, 15), (1200, 2300), (-3, 0)),
    'c762': ((0, 0.2), (18, 60), (50, 115), (9.5, 14), (900, 1700), (-4, 0)),
    'c308': ((0, 0.2), (20, 75), (60, 130), (9, 14), (900, 1900), (-5, 0)),
    'p9': ((0, 0.2), (6, 32), (20, 65), (11, 16), (1200, 2500), (-4, 0)),
    'smg9': ((0, 0.2), (6, 32), (20, 70), (11, 17), (850, 1900), (-5, 0)),
    'p45': ((0, 0.2), (8, 40), (25, 80), (10.5, 16), (700, 1600), (-5, 0)),
    'mag': ((0, 0.2), (12, 50), (40, 95), (10, 15), (1200, 2500), (-4, 0)),
    'g12': ((0, 0.2), (30, 95), (80, 170), (8, 13), (500, 1200), (-6, 0)),
    'g12s': ((0, 0.2), (30, 95), (80, 170), (8, 13), (600, 1400), (-6, 0)),
    'c4570': ((0, 0.2), (25, 90), (75, 165), (8, 13), (500, 1200), (-6, 0)),
    'c300': ((0, 0.2), (30, 100), (80, 175), (8.5, 13), (900, 1900), (-6, 0)),
    'c50': ((0, 0.2), (60, 180), (150, 320), (7, 12), (550, 1300), (-6, 0)),
    'lmg': ((0, 0.2), (15, 60), (45, 105), (9.5, 14), (1000, 2100), (-5, 0)),
    's9': ((0, 1.0), (10, 60), (30, 90), (9, 16), (500, 1500), (-6, 0)),
    's556': ((0, 1.0), (15, 70), (45, 100), (9, 16), (600, 1700), (-6, 0)),
    's308': ((0, 1.0), (15, 95), (60, 130), (8, 14), (450, 1400), (-7, 0)),
}


def load(p):
    ch = 2 if p['file'] == 'place.mp3' else 1
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.join(D, p['file']), '-f', 'f32le', '-ar', str(SR), '-ac', str(ch), '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, '<f4').reshape(-1, ch).T
    off = int(np.argmax(x[0, : int(p['tick'] * 1.7 * SR)])) - int(p['tick'] * SR)
    return {k: [x[:, int((s + p['tick']) * SR) + off : int((s + p['tick'] + d) * SR) + off] for s, d in v] for k, v in p['sounds'].items()}, x, off


def measure(x):
    a = np.abs(x)
    i0 = int(np.argmax(a > 0.12 * a.max()))
    first = next(i for i in range(i0, len(a) - 1) if a[i] > 0.45 * a.max() and a[i] >= a[i + 1])
    w = int(0.004 * SR)
    e = np.sqrt(np.convolve(x * x, np.ones(w) / w, 'same'))
    m = int(np.argmax(e))
    fall = lambda db: np.where(e[m:] > e[m] * 10 ** (-db / 20))[0][-1] / SR * 1e3
    s = x[i0 : i0 + int(0.06 * SR)]
    S = np.abs(np.fft.rfft(s, 16384)) ** 2
    f = np.fft.rfftfreq(16384, 1 / SR)
    q = x[i0 : i0 + int(0.05 * SR)]
    return [(first - i0) / SR * 1e3, fall(10), fall(20), 20 * np.log10(np.max(np.abs(q)) / np.sqrt(np.mean(q * q))), (S * f).sum() / S.sum(), 10 * np.log10(S[f > 300].sum() / S.sum())]


def main():
    idx = json.load(open(os.path.join(D, 'index.json')))
    G, _, off = load(idx[0])
    bad = 0
    print(f"mp3 offset {off} samples\n{'gun':7s}{'edge ms':>9s}{'d10 ms':>8s}{'d20 ms':>8s}{'crest':>7s}{'centre':>8s}{'phone':>7s}  variants differ by (dB rms of difference)")
    for k, v in G.items():
        M = np.mean([measure(x[0]) for x in v], 0)
        out = [n for n, q, (a, b) in zip(('edge', 'd10', 'd20', 'crest', 'centre', 'phone'), M, WANT[k]) if not a <= q <= b]
        n = min(len(x[0]) for x in v)
        dif = np.mean([20 * np.log10(np.sqrt(np.mean((v[i][0][:n] - v[i - 1][0][:n]) ** 2)) / np.sqrt(np.mean(v[i][0][:n] ** 2))) for i in range(1, len(v))])
        bad += len(out)
        print(f'{k:7s}{M[0]:9.2f}{M[1]:8.0f}{M[2]:8.0f}{M[3]:7.1f}{M[4]:8.0f}{M[5]:7.1f}  {dif:5.1f}  {"OUT: " + " ".join(out) if out else "ok"}')
    print('all inside' if not bad else f'{bad} values outside')


if __name__ == '__main__':
    sys.dont_write_bytecode = True
    main()
