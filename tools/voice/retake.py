#!/usr/bin/env python3
"""Hears every recording and, where the words do not come across, tries other readings of the line until one does. Writes retakes.json.

    MODEL=folder ASR=folder python3 tools/voice/retake.py [voice ...]      then run build.py again

MODEL as for build.py. ASR: an unpacked sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8 from the asr-models release of github.com/k2-fsa/sherpa-onnx."""
import sys, os, json
sys.dont_write_bytecode = True
from multiprocessing import Pool
import numpy as np
import build, check
ROWS = [12, 30, 60, 5, 100]


def init():
    global R
    R = check.ears()
    build.init()


def hear(x):
    return check.off(check.plain(job.key), check.plain(check.hear(R, x)))


def job(a):
    v, k, x, set_, item, had = a
    job.key = k
    w = hear(x)
    best = (w, had)
    if w > 0.1:
        for row in ROWS:
            if row == had:
                continue
            build.RETAKE = {f'{v}|{k}': row}
            r = build.recipe(v, set_, item)
            y = build.decode(build.encode(build.trimmed(r), r[5])[0])
            q = hear(y)
            if q < best[0] - 0.03:
                best = (q, row)
            if q <= 0.05:
                break
    return v, k, w, best


def main():
    lines = build.script()
    where = {}
    for v, c in build.CAST.items():
        for s in c[1]:
            for it in lines[s]:
                where[f'{v}|{it[0]}'] = (s, it)
    T = dict(build.RETAKE)
    L = [(v, k, x, *where[f'{v}|{k}'], T.get(f'{v}|{k}', 0)) for v, k, x in check.clips(sys.argv[1:])]
    left = []
    with Pool(build.JOBS, init) as p:
        for v, k, w, (q, row) in p.imap_unordered(job, L, chunksize=4):
            if row:
                T[f'{v}|{k}'] = row
            if q > 0.1:
                left.append((q, v, k))
    json.dump(T, open(os.path.join(build.HERE, 'retakes.json'), 'w'), indent=0, sort_keys=True, ensure_ascii=False)
    print(len(L), 'heard,', len(T), 'retaken, still unclear to the recogniser:', len(left))
    for q in sorted(left, reverse=True):
        print('%.2f %s|%s' % q)


if __name__ == '__main__':
    main()
