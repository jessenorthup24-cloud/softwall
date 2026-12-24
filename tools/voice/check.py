#!/usr/bin/env python3
"""Listens to the recordings in assets/voice with a speech recogniser and prints those it hears as something else.

    ASR=folder python3 tools/voice/check.py [voice ...]

ASR holds an unpacked sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8 from the asr-models release of github.com/k2-fsa/sherpa-onnx (pip: sherpa-onnx).
Very short parts are often heard wrong although they are fine. retake.py looks for better ones."""
import sys, os, json, re
sys.dont_write_bytecode = True
import numpy as np
from build import OUT, HZ, TH, decode

WORDS = {'0': 'zero', '1': 'one', '2': 'two', '3': 'three', '4': 'four', '5': 'five', '6': 'six', '35': 'thirtyfive', '45': 'fortyfive', '50': 'fifty', 'neighbour': 'neighbor', 'neighbours': 'neighbors', 'favour': 'favor', "can't": 'cannot', "won't": 'will not', "i'm": 'i am', "it's": 'it is', "they're": 'they are', "we've": 'we have', "i've": 'i have', "you're": 'you are', "don't": 'do not', "that's": 'that is', 'ok': 'okay', '&': 'and', 'got': '', 'rec': 'wreck', 'anymore': 'any more', 'everyone': 'every one'}


def plain(t):
    t = re.sub(r'(\d)-(\d)', r'\1 to \2', t.lower()).replace('-', ' ')
    return ''.join(WORDS.get(w, w) for w in re.findall(r"[a-z0-9&']+", t)).replace(' ', '').replace("'", '')


def off(a, b):
    d = list(range(len(b) + 1))
    for i, x in enumerate(a):
        p, d[0] = d[0], i + 1
        for j, y in enumerate(b):
            p, d[j + 1] = d[j + 1], min(d[j + 1] + 1, d[j] + 1, p + (x != y))
    return d[-1] / max(1, len(a))


def clips(voices=None):
    I = json.load(open(os.path.join(OUT, 'index.json')))
    for v, q in I['voices'].items():
        if voices and v not in voices:
            continue
        b, at = open(os.path.join(OUT, q['file']), 'rb').read(), 0
        for k, (n, lead, dur) in zip([k for s in q['sets'] for k in I['sets'][s]], q['at']):
            if n:
                x = decode(b[at : at + n])
                i = max(0, int(np.argmax(np.abs(x) > TH)) - int(lead * HZ / 1000))
                yield v, k, x[i : i + int(dur * HZ / 1000)]
            at += n


def ears():
    import sherpa_onnx

    d = os.environ['ASR'] + '/'
    return sherpa_onnx.OfflineRecognizer.from_transducer(d + 'encoder.int8.onnx', d + 'decoder.int8.onnx', d + 'joiner.int8.onnx', d + 'tokens.txt', num_threads=1, model_type='nemo_transducer')


def hear(r, x):
    s = r.create_stream()
    s.accept_waveform(HZ, np.concatenate([np.zeros(HZ // 3, 'f4'), x, np.zeros(HZ // 2, 'f4')]).astype('f4'))
    r.decode_stream(s)
    return s.result.text


def main():
    r = ears()
    n = bad = 0
    L = {}
    for v, k, x in clips(sys.argv[1:]):
        n += 1
        t = hear(r, x)
        w = off(plain(k), plain(t))
        a = np.abs(x)
        L.setdefault(v, []).append((len(x) / HZ, 20 * np.log10(np.sqrt(np.mean(x[a > a.max() * 0.06] ** 2)))))
        if w > 0.12:
            bad += 1
            print(f'{w:.2f} {len(x) / HZ:.2f}s {v}|{k}  ->  {t}', flush=True)
    for v, q in L.items():
        q = np.array(q)
        print(f'{v}: {len(q)} recordings, {q[:, 0].sum():.0f} s, loudness {q[:, 1].mean():.1f} dB +-{q[:, 1].std():.1f}')
    print(n, 'heard,', bad, 'to look at')


if __name__ == '__main__':
    main()
