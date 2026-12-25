#!/usr/bin/env python3
"""Cuts the recordings of real people into assets/voice.   python3 tools/voice/build.py <folder with the sources>

Every line comes from a pack that its author gave away (CC0). CREDITS.md names them. The folder holds one directory per pack, named as in SRC,
taken from opengameart.org or its mirror github.com/zuujis-cc0. Needs numpy, scipy and ffmpeg.

Three files come out, decoded once by the game and played as slices (src/audio/say.js):
  mates.mp3   our own people, through a radio
  foes.mp3    the enemy, as he is, from where he stands
  few.mp3     the hostage, and what hurts sounds like"""
import json, os, subprocess, sys
import numpy as np
from scipy.signal import butter, sosfiltfilt

SR = 24000
SRC = {
    'k': 'voiceover-pack-40-lines/Voiceover Pack',
    'x': 'steampunk-fantasy-voices/Steampunk Fantasy Voices/Meatshield',
    'w': 'voice-clip-pack-male-adventurer-rpg/RPG Male Adventurer/RPG Male Adventurer',
    's': 'scorchers-voice-overs',
    'm': 'aggressive-npc-sounds-hey-i-will-kill-you',
    'y': 'male-gruntyelling-sounds/yelling sounds/yelling sounds',
    'p': 'pain-sounds-by-emopreben/painsounds',
    'n': '',
}
# file -> speaker -> line -> takes. (path, semitones) lowers or raises a take
K = lambda who, n: ('k', f'{who}/{n}.ogg', 0)
X = lambda n, st=0: ('x', f'{n}.wav', st)
W = lambda n, st=0: ('w', f'{n}.wav', st)
N = lambda n: ('n', f'{n}/{n.replace("-", "_")}.ogg', 0)


def kenney(who, supp):
    names = dict(engaged='war_target_engaged', destroyed='war_target_destroyed', reload='war_reloading', cover='war_cover_me', back='war_watch_my_back',
                 fire='war_fire_in_the_hole', down='war_get_down', look='war_look_out', go='war_go_go_go', medic='war_medic', backup='war_call_for_backup',
                 suppress=supp, sniper='war_sniper', ready='ready', hurry='hurry_up', done='mission_completed', failed='mission_failed',
                 objective='objective_achieved')
    names['hold'] = 'war_hold' if who == 'Female' else 'hold'
    return {k: [K(who, v)] for k, v in names.items()}


BANK = {
    'mates': {
        'male': kenney('Male', 'war_suppressing_fire'),
        'female': kenney('Female', 'war_supressing_fire'),
        'third': {
            'destroyed': [X('Archer_Kill_001'), X('Archer_Kill_002'), X('Crossbowman_Kill_001')],
            'engaged': [X('Archer_See_001')],
            'shot': [X('Archer_Attack_002')],
            'suppress': [X('Crossbowman_Attack_002')],
            'backup': [X('Crossbowman_Overwhelmed_001')],
            'hold': [X('Pikeman_Attack_001')],
            'look': [X('Pikeman_Bomb_002')],
            'what': [('s', 'WhatTheHell.wav', 0), X('Knight_Bomb_001')],
            'blind': [X('Minion_Blind_001', -2)],
            'yes': [W('yes0'), W('yes1')],
            'no': [W('no0'), W('no1')],
            'good': [W('victory0'), W('victory1')],
        },
    },
    'foes': {
        'any': {
            'what': [X('Knight_Bomb_001'), ('s', 'WhatTheHell.wav', 0), ('s', 'theHell.wav', 0)],
            'hey': [('m', 'hey_aggressive_mujtaba.wav', 0), ('s', 'hey.wav', 0)],
            'contact': [X('Townsperson_Attack_001', -2), X('Guard_Attack_001', -1), X('Knight_Taunt_001'), X('Guard_See_002', -1), ('m', 'i_will_kill_you_aggressive_mujtaba.wav', 0)],
            'kill': [X('Guard_Kill_001', -1), X('Crossbowman_Kill_002'), X('Pikeman_Kill_001', -1)],
            'look': [X('Pikeman_Bomb_002', -1)],
            'hold': [X('Pikeman_Attack_001', -1)],
            'blind': [X('Minion_Blind_001', -3)],
            'yell': [('y', f'{n}.wav', 0) for n in ('1yell8', '3yell4', '3yell5', '3yell8', '1yell9', 'yell12')],
            'hurt': [W(f'hurt{i}', -1) for i in (0, 1, 2, 3, 5, 7)] + [('p', f, 0) for f in ('Painsounds v2 - Track 1 - Arrrch.ogg', 'Painsounds v2 - Track 2 - Hurgh.ogg', 'Painsounds v2 - Track 5 - Urggh.ogg')],
            'die': [X('Guard_Die_001', -1), W('death1', -1), X('Minion_DieSpike_002', -4), X('Minion_DieSword_001', -4), ('p', 'Painsounds v2 - Track 3 - Huuurh.ogg', -1), ('p', 'Painsounds v2 - Track 6 - hyyrdhh.ogg', -1), ('y', '1yell4.wav', 0)],
        },
    },
    'few': {
        'host': {
            'fear': [N('female-distressed-no-no-no'), N('what-no-no-that-cant-happen')],
            'noise': [N('did-you-hear-that')],
            'go': [N('come-on-lets-run'), N('im-coming-with-you'), N('lets-go-i-cant-stand-another-minute-here')],
        },
        'own': {'hurt': [('p', f, 0) for f in ('Painsounds v2 - Track 1 - Arrrch.ogg', 'Painsounds v2 - Track 2 - Hurgh.ogg', 'Painsounds v2 - Track 4 - Arrggh .ogg', 'Painsounds v2 - Track 5 - Urggh.ogg')]},
    },
}
LONGEST = 2.6


def load(root, pack, name, st):
    p = os.path.join(root, SRC[pack], name)
    if not os.path.exists(p):
        sys.exit('missing: ' + p)
    r = SR * 2 ** (st / 12)
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-af', f'aresample=48000,asetrate={48000 * 2 ** (st / 12):.0f},aresample={SR}', '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, 'f4').astype('f8')


def trim(x):
    """without the silence round it, and only the first thing said when he goes on for long"""
    n = SR // 100
    e = np.sqrt(np.array([np.mean(q**2) for q in np.array_split(x, max(1, len(x) // n))]) + 1e-12)
    on = np.where(e > e.max() * 0.035)[0]
    a, b = on[0], on[-1]
    if (b - a) / 100 > LONGEST:
        # the last pause before the limit
        q = np.convolve(e, np.ones(8) / 8, 'same')
        lim = a + int(LONGEST * 100)
        b = a + 60 + int(np.argmin(q[a + 60:lim]))
    a, b = max(0, a - 2) * n, min(len(x), (b + 5) * n)
    y = x[a:b].copy()
    k = min(len(y) // 4, SR // 60)
    y[:k // 4] *= np.linspace(0, 1, k // 4)
    y[-k:] *= np.linspace(1, 0, k)
    return y


def level(y, to=-17.0):
    s = sosfiltfilt(butter(2, 200, 'hp', fs=SR, output='sos'), y)
    n = SR // 50
    e = np.array([np.mean(q**2) for q in np.array_split(s, max(1, len(s) // n))])
    loud = np.sqrt(np.mean(np.sort(e)[len(e) // 2:]) + 1e-12)
    y = y * (10 ** (to / 20) / loud)
    return np.tanh(y * 1.05) / np.tanh(1.05) if np.abs(y).max() > 0.9 else y


def radio(y, rng):
    """what a small radio leaves of it: a narrow band, a little grit, the key going down and up"""
    s = sosfiltfilt(butter(3, [330, 3500], 'bp', fs=SR, output='sos'), y)
    s = np.tanh(s / (np.abs(s).max() + 1e-9) * 2.4)
    hiss = sosfiltfilt(butter(2, [700, 4200], 'bp', fs=SR, output='sos'), rng.standard_normal(len(s) + SR // 6))
    hiss *= 0.02 / (hiss.std() + 1e-9)
    out = hiss.copy()
    at = SR // 25
    out[at:at + len(s)] += s * 0.62
    tail = hiss[at + len(s):]
    out[at + len(s):] = tail * np.linspace(5, 1.5, len(tail))
    out[: SR // 200] *= np.linspace(0, 1, SR // 200)
    out[-SR // 100:] *= np.linspace(1, 0, SR // 100)
    return out


def main(root, out):
    rng = np.random.default_rng(7)
    idx = {}
    TICK = 0.1
    for f, who in BANK.items():
        buf = [np.zeros(int(TICK * SR))]
        buf[0] = np.concatenate([buf[0], [0.95, -0.95], np.zeros(int(0.15 * SR))])  # says where the file really starts
        at = len(buf[0])
        idx[f] = {'file': f + '.mp3', 'tick': TICK, 'who': {}}
        for w, lines in who.items():
            for name, takes in lines.items():
                for pack, path, st in takes:
                    y = trim(load(root, pack, path, st))
                    y = radio(level(y), rng) if f == 'mates' else level(y)
                    y = np.clip(y, -0.98, 0.98)
                    if f != 'mates':
                        y = y * min(1.0, 0.7 / (np.abs(y).max() + 1e-9)) if np.abs(y).max() > 0.7 else y * min(1.8, 0.62 / (np.abs(y).max() + 1e-9))
                    idx[f]['who'].setdefault(w, {}).setdefault(name, []).append([round(at / SR, 4), round(len(y) / SR, 3)])
                    gap = np.zeros(int(0.06 * SR))
                    buf += [y, gap]
                    at += len(y) + len(gap)
        x = np.concatenate(buf).astype('f4')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '56k', '-map_metadata', '-1', os.path.join(out, f + '.mp3')], input=x.tobytes(), check=True)
        print(f, round(len(x) / SR, 1), 's', sum(len(t) for l in who.values() for t in l.values()), 'takes')
    json.dump(idx, open(os.path.join(out, 'index.json'), 'w'), separators=(',', ':'))


if __name__ == '__main__':
    here = os.path.dirname(os.path.abspath(__file__))
    main(sys.argv[1], os.path.join(here, '..', '..', 'assets', 'voice'))
