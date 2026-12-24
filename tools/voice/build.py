#!/usr/bin/env python3
"""Speaks every line of lines.mjs and packs the recordings into assets/voice: one file per voice and one index.

    MODEL=folder python3 tools/voice/build.py [voice ...]

MODEL holds kokoro-v1.0.onnx and voices-v1.0.bin from the releases of github.com/thewh1teagle/kokoro-onnx (Kokoro-82M by hexgrad, Apache
licence 2.0). Needs pip packages kokoro-onnx, misaki, spacy (with en_core_web_sm), num2words, scipy, and node and ffmpeg.

Only what has changed is spoken again: made.json remembers how each recording came about, everything else is taken over from the old files.
A file is simply many small mp3 one after the other. The game cuts them apart by the lengths in the index and decodes a line when it is said."""
import sys, os, json, subprocess, hashlib, re
sys.dont_write_bytecode = True
from multiprocessing import Pool
import numpy as np
from scipy.signal import butter, sosfilt, sosfiltfilt, resample_poly

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'assets', 'voice')
MODEL = os.environ.get('MODEL', '.')
SR, HZ = 24000, 16000  # the model speaks at SR, the files hold HZ
JOBS = int(os.environ.get('JOBS', '4'))

# Nobody here is a real person: every voice is mixed from the model's own. mix, sets, how it sounds, kbit/s, speed
CAST = {
    'mate1': ({'am_michael': 1}, ['common', 'fight', 'mate'], 'radio', 24, 1.0),
    'mate2': ({'am_fenrir': 1}, ['common', 'fight', 'mate'], 'radio', 24, 0.93),
    'mate3': ({'am_puck': 1}, ['common', 'fight', 'mate'], 'radio', 24, 0.9),
    'mate4': ({'am_onyx': 0.6, 'am_michael': 0.4}, ['common', 'fight', 'mate'], 'radio', 24, 1.0),
    'foe1': ({'bm_fable': 0.7, 'bm_lewis': 0.3}, ['common', 'fight', 'foe'], 'room', 24, 1.04),
    'foe2': ({'bm_daniel': 0.7, 'bm_fable': 0.3}, ['common', 'fight', 'foe'], 'room', 24, 1.0),
    'foe3': ({'bm_lewis': 0.75, 'bm_daniel': 0.25}, ['common', 'fight', 'foe'], 'room', 24, 1.04),
    'few': (None, ['host', 'you'], '', 24, 1.0),
    'chief': ({'bm_george': 0.75, 'bm_lewis': 0.25}, ['chief'], 'base', 16, 1.0),
}
FEW = {'host': ({'am_eric': 0.6, 'am_liam': 0.4}, 'room', 1.0), 'you': ({'am_puck': 0.5, 'am_michael': 0.5}, 'room', 1.0)}
SPEED = [1.12, 1.2, 1.25]  # by heat
REV = {'base': 1}  # raise to speak everything of a kind again
LEAD = '... '  # the model swallows the first sound of what it begins with: this gives it a run-up, and is itself silent


# ------------------------------------------------------------------ the voice
T = None


def init():
    global T
    import onnxruntime as ort, espeakng_loader
    os.environ['PHONEMIZER_ESPEAK_LIBRARY'] = espeakng_loader.get_library_path()
    os.environ['ESPEAK_DATA_PATH'] = espeakng_loader.get_data_path()
    from misaki import en, espeak
    from kokoro_onnx import Kokoro
    so = ort.SessionOptions()
    so.intra_op_num_threads = so.inter_op_num_threads = 1
    k = Kokoro.from_session(ort.InferenceSession(os.path.join(MODEL, 'kokoro-v1.0.onnx'), so, providers=['CPUExecutionProvider']), os.path.join(MODEL, 'voices-v1.0.bin'))
    T = {'k': k, 'g': {b: en.G2P(trf=False, british=b, fallback=espeak.EspeakFallback(british=b)) for b in (False, True)}}


# names and words the dictionary gets wrong
WORDS = {'Kova': 'kˈOvə', 'Halden': 'hˈɔldᵊn', 'Juno': 'ʤˈunO', 'Wren': 'ɹˈɛn', 'Tully': 'tˈʌli', 'Sable': 'sˈAbᵊl', 'Frag': 'fɹˈæɡ', 'frag': 'fɹˈæɡ', 'defuser': 'difjˈuzəɹ'}


def phonemes(t, british):
    if not t.strip():
        return ''
    t = re.sub(r"[A-Za-z]+", lambda m: f'[{m[0]}](/{WORDS[m[0]]}/)' if m[0] in WORDS else m[0], t)
    return T['g'][british](t)[0].strip()


def quiet(x, lo, hi):
    """the calmest moment between two samples"""
    lo, hi = max(0, int(lo)), min(len(x), int(hi))
    if hi - lo < 240:
        return (lo + hi) // 2
    w = 120
    e = np.convolve(x[lo:hi] ** 2, np.ones(w) / w, 'same')
    return lo + int(np.argmin(e))


def speak(text, mix, speed, row, lead=''):
    british = next(iter(mix))[0] == 'b'
    m = re.match(r'(.*?)\{(.*)\}(.*)$', text, re.S)
    pre, core, post = m.groups() if m else ('', text, '')
    if lead:
        # the model makes no pause at a mark, so there is nothing to cut in: such a part is spoken by itself, with the mark for its melody
        if re.search(r'[,.!?]\s*$', pre):
            pre = ''
        if re.match(r'[,.!?]', post):
            core, post = core + post[0], ''
    k = T['k']
    tok = k.tokenizer.tokenize
    a, b, c = (phonemes(p, british) for p in (pre, core, post))
    a = (lead + a).strip()
    # marks at the start of what follows belong to the word before
    q = re.match(r'[,.!?]*', c)[0]
    full = (a + ' ' if a else '') + b + (q + ' ' + c[len(q):].strip() if c else '')
    ids = tok(full.strip())
    n0, n1 = len(tok(a + ' ')) if a else 0, len(tok((a + ' ' if a else '') + b))
    style = sum(w * k.voices[v] for v, w in mix.items())
    x, d = k._infer(ids, style[min(len(ids) - 1 + row, 509)], speed)
    edge = np.concatenate([[0], np.cumsum(d)]) * 600  # edge[i + 1]: where token i starts
    edge = edge * len(x) / edge[-1]
    s, e = 0, len(x)
    own = edge[n1 + 1] - edge[n0 + 1]
    if a:
        # after a mark there is a pause to cut in, inside a phrase only the seam between two sounds
        gap = a[-1] in ',.!?' and a != lead.strip()
        alone = a == lead.strip()
        s = quiet(x, edge[max(0, n0 - 2) + 1] if gap else edge[n0 + 1] - 700, edge[n0 + 1] + (200 if gap else min(500, own * 0.15))) if not alone else max(0, int(edge[n0 + 1]) - 960)
    if c:
        gap = bool(q)
        e = quiet(x, edge[n1 + 1] + (300 if gap else -min(500, own * 0.15)), edge[min(n1 + len(q) + 1, len(ids)) + 1] if gap else edge[n1 + 1] + 900)
    return np.asarray(x[s:e], 'f8')


def trim(x, tight):
    """tight: the last breath goes too. Up to a third of a second of it made every line slower than it was spoken"""
    w = 120
    e = np.sqrt(np.convolve(x**2, np.ones(w) / w, 'same'))
    L = np.flatnonzero(e > e.max() * 0.007)
    s, t = max(0, L[0] - 360), min(len(x), L[-1] + 720)
    if tight:
        t = min(t, np.flatnonzero(e > e.max() * 0.03)[-1] + 960)
    x = x[s:t].copy()
    n = 96
    x[:n] *= np.linspace(0, 1, n)
    m = min(480, len(x) // 4)
    x[-m:] *= np.linspace(1, 0, m) ** 1.5
    return x


# ------------------------------------------------------------------ the microphone
def shelf(x, f, db):
    """more of what lies above f: a raised voice is a brighter one"""
    hi = sosfilt(butter(1, f, 'hp', fs=SR, output='sos'), x)
    return x + hi * (10 ** (db / 20) - 1)


def squeeze(x, ratio, at=0.25):
    """evens out loud and soft"""
    env = np.sqrt(sosfiltfilt(butter(1, 14, fs=SR, output='sos'), x**2).clip(1e-9))
    ref = np.percentile(env, 95) * at
    return x * np.where(env > ref, (env / ref) ** (1 / ratio - 1), 1)


def sound(x, kind, heat):
    x = x / np.max(np.abs(x))
    bp = lambda lo, hi, y, n=2: sosfiltfilt(butter(n, [lo, hi], 'bp', fs=SR, output='sos'), y)
    if heat == 2:
        x = shelf(x, 1400, 4)
    if kind == 'radio':  # a good headset: no chest, a little edge, the words stay clear
        x = squeeze(bp(210, 7000, shelf(x, 1800, 4), 1), 2.5)
        x = np.tanh(x / np.max(np.abs(x)) * 1.6)
    elif kind == 'base':  # the chief, further off
        x = squeeze(bp(260, 4200, shelf(x, 1800, 2)), 2.5)
        x = np.tanh(x / np.max(np.abs(x)) * 1.8)
    else:
        x = squeeze(sosfiltfilt(butter(1, 90, 'hp', fs=SR, output='sos'), x), 2 if heat == 2 else 1.6)
    # all equally loud where they speak
    a = np.abs(x)
    loud = np.sqrt(np.mean(x[a > a.max() * 0.06] ** 2))
    x = x * 0.2 / loud
    p = np.max(np.abs(x))
    if p > 0.8:
        x = np.tanh(x / 0.8) * 0.8
    return x


TH = 0.02  # the game looks for the first sample louder than this, as every decoder leaves a different silence in front


def encode(x, kbps):
    y = resample_poly(x, 2, 3)
    pcm = (np.clip(y, -1, 1) * 32767).astype('<i2').tobytes()
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-f', 's16le', '-ar', str(HZ), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-abr', '1', '-compression_level', '0', '-map_metadata', '-1', '-id3v2_version', '0', '-write_xing', '0', '-f', 'mp3', '-'], input=pcm, capture_output=True, check=True).stdout
    back = decode(raw)
    i = int(np.argmax(np.abs(back) > TH))
    # how far into the recording that sample lies
    c = np.correlate(back[: i + 4000], y[:3000], 'valid')
    lag = int(np.argmax(c))
    return raw, max(0, round((i - lag) / HZ * 1000)), round(len(y) / HZ * 1000)


def decode(raw):
    return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-f', 'mp3', '-i', '-', '-f', 'f32le', '-ac', '1', '-ar', str(HZ), '-'], input=raw, capture_output=True, check=True).stdout, '<f4')


# takes that did not come out right: another row of the model's style table reads the same words with another melody. See retake.py
RETAKE = json.load(open(os.path.join(HERE, 'retakes.json'))) if os.path.exists(os.path.join(HERE, 'retakes.json')) else {}


def recipe(voice, set_, item):
    mix, _, kind, kbps, pace = CAST[voice]
    if voice == 'few':
        mix, kind, pace = FEW[set_]
    row = RETAKE.get(f'{voice}|{item[0]}', RETAKE.get(f'*|{item[0]}', 0))
    return [REV.get(kind, 4), item[1], item[2], mix, kind, kbps, round(SPEED[item[2]] * pace, 3), row]


def trimmed(r):
    base = r[4] == 'base'
    return sound(trim(speak(r[1], r[3], r[6], r[7], '' if base else LEAD), not base), r[4], r[2])


def job(a):
    vk, r = a
    return vk, encode(trimmed(r), r[5])


def script():
    return json.loads(subprocess.run(['node', os.path.join(HERE, 'lines.mjs')], capture_output=True, check=True, text=True).stdout)


def main():
    os.makedirs(OUT, exist_ok=True)
    lines = script()
    mp, ip = os.path.join(HERE, 'made.json'), os.path.join(OUT, 'index.json')
    made = json.load(open(mp)) if os.path.exists(mp) else {}
    old = {}
    if os.path.exists(ip):
        I = json.load(open(ip))
        for v, q in I['voices'].items():
            b, at = open(os.path.join(OUT, q['file']), 'rb').read(), 0
            keys = [f'{s}|{k}' for s in q['sets'] for k in I['sets'][s]]
            for k, (n, lead, dur) in zip(keys, q['at']):
                if n:
                    old[f'{v}|{k}'] = (b[at : at + n], lead, dur)
                at += n
    only = set(sys.argv[1:])
    todo, have, want = [], {}, {}
    for v, c in CAST.items():
        for s in c[1]:
            for it in lines[s]:
                vk = f'{v}|{s}|{it[0]}'
                r = recipe(v, s, it)
                h = hashlib.sha1(json.dumps(r, sort_keys=True).encode()).hexdigest()[:10]
                if vk in old and (made.get(vk) == h or (only and v not in only)):
                    have[vk] = old[vk]
                    want[vk] = made.get(vk)
                elif not only or v in only:
                    todo.append((vk, r))
                    want[vk] = h
    print(len(have), 'kept,', len(todo), 'to speak', flush=True)

    def save():
        idx = {'sets': {s: [it[0] for it in lines[s]] for s in lines}, 'voices': {}}
        for v, c in CAST.items():
            blob, at = [], []
            for s in c[1]:
                for it in lines[s]:
                    q = have.get(f'{v}|{s}|{it[0]}')
                    at.append([len(q[0]), q[1], q[2]] if q else [0, 0, 0])
                    if q:
                        blob.append(q[0])
            if not blob:
                continue
            with open(os.path.join(OUT, v + '.mp3'), 'wb') as f:
                f.write(b''.join(blob))
            idx['voices'][v] = {'file': v + '.mp3', 'sets': c[1], 'at': at}
        with open(ip, 'w') as f:
            json.dump(idx, f, separators=(',', ':'), ensure_ascii=False)
        with open(mp, 'w') as f:
            json.dump({k: want[k] for k in sorted(have) if want.get(k)}, f, indent=0, ensure_ascii=False)

    if todo:
        # longest first keeps the workers busy to the end
        todo.sort(key=lambda q: -len(q[1][1]))
        with Pool(JOBS, init) as p:
            for i, (vk, q) in enumerate(p.imap_unordered(job, todo)):
                have[vk] = q
                if i % 100 == 99:
                    print(i + 1, flush=True)
                    save()
    save()
    for v in CAST:
        f = os.path.join(OUT, v + '.mp3')
        if os.path.exists(f):
            print(f'{v}: {os.path.getsize(f) / 1024:.0f} KB')


if __name__ == '__main__':
    main()
