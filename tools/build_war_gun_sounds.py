#!/usr/bin/env python3
"""Synthesize firearm sounds (shots, magazine, slide, pump, bolt, breech, cases).

Procedural audio: filtered noise bursts, damped resonances and short echoes,
written as mono Ogg Vorbis to ResourcePack/sounds/hakkai/gun/ and registered
in sound_definitions.json.  Requires numpy, scipy and soundfile.
--check verifies files and definitions exist (Ogg bytes are not reproducible
because the stream serial number is random).
"""
import argparse, json
from pathlib import Path
import numpy as np
from scipy.signal import butter, lfilter

ROOT = Path(__file__).resolve().parents[1]
RP = ROOT / 'addons/hakkai/ResourcePack'
OUT = RP / 'sounds/hakkai/gun'
SR = 44100


def noise(seconds, seed):
    return np.random.default_rng(seed).standard_normal(int(SR * seconds))


def band(x, lo, hi):
    b, a = butter(2, [lo / (SR / 2), min(.99, hi / (SR / 2))], btype='band'); return lfilter(b, a, x)


def low(x, hi):
    b, a = butter(2, hi / (SR / 2), btype='low'); return lfilter(b, a, x)


def env(n, attack, tau):
    t = np.arange(n) / SR
    return np.minimum(1, t / max(attack, 1e-4)) * np.exp(-t / tau)


def pad(x, seconds):
    out = np.zeros(int(SR * seconds)); out[:min(len(x), len(out))] += x[:len(out)]; return out


def place(buf, x, at):
    i = int(at * SR); end = min(len(buf), i + len(x)); buf[i:end] += x[:end - i]; return buf


def echo(x, delays, gains):
    y = x.copy()
    for d, g in zip(delays, gains):
        i = int(d * SR)
        if i < len(y): y[i:] += g * low(x[:len(y) - i], 2400)
    return y


def click(freq, tau, seed, amp=1.0, length=.08):
    n = int(SR * length); t = np.arange(n) / SR
    tone = np.sin(2 * np.pi * freq * t) + .5 * np.sin(2 * np.pi * freq * 1.73 * t)
    return amp * (tone * .6 + band(noise(length, seed), freq * .6, freq * 2.2)) * env(n, .0005, tau)


def scrape(seconds, lo, hi, seed, amp=.5):
    x = band(noise(seconds, seed), lo, hi); n = len(x); t = np.linspace(0, 1, n)
    return amp * x * np.sin(np.pi * t) ** .7


def shot(seed, body_tau, crack, thump_hz, tail, length, bright=6000, boom=1.0):
    n = int(SR * length)
    x = np.zeros(n)
    burst = noise(length, seed) * env(n, .0003, body_tau)
    x += band(burst, 300, bright) * 1.0
    x += low(noise(length, seed + 1) * env(n, .0002, .004), 9000) * crack
    t = np.arange(n) / SR
    x += boom * np.sin(2 * np.pi * thump_hz * t * (1 - .35 * t / length)) * env(n, .001, body_tau * 1.8)
    x = echo(x, [.09, .21, .37], [tail * .5, tail * .3, tail * .18])
    return x


def norm(x, peak=.9):
    x = x - np.mean(x); m = np.max(np.abs(x)) or 1; return (x / m * peak).astype(np.float32)


def sounds():
    s = {}
    s['pistol_fire'] = shot(11, .05, .9, 140, .35, .7, 7000, .8)
    s['shotgun_fire'] = shot(21, .11, .7, 80, .55, 1.1, 4200, 1.4)
    s['rifle_fire'] = shot(31, .045, 1.2, 120, .45, .8, 8500, .9)
    s['machine_gun_fire'] = shot(41, .035, 1.1, 110, .35, .55, 8000, .9)
    s['sniper_fire'] = shot(51, .07, 1.5, 95, .8, 1.6, 9000, 1.2)
    cannon = shot(61, .22, .6, 52, .9, 2.2, 3000, 1.8)
    cannon = place(cannon, scrape(1.2, 400, 2600, 62, .35), .05)       # rocket whoosh
    s['cannon_fire'] = cannon
    s['mag_out'] = place(place(pad(click(3200, .01, 71), .45), scrape(.22, 900, 4000, 72, .35), .04), click(1400, .03, 73, .5), .28)
    s['mag_in'] = place(place(pad(scrape(.12, 800, 3500, 74, .3), .4), click(2600, .012, 75, 1.0), .12), click(1100, .05, 76, .7), .13)
    s['slide_rack'] = place(place(pad(click(3000, .008, 77, .6), .45), scrape(.1, 1500, 6000, 78, .5), .02), click(2200, .02, 79, 1.0), .2)
    s['charge'] = place(place(pad(scrape(.14, 1200, 5000, 80, .5), .5), click(2800, .01, 81, .7), .13), click(2000, .02, 82, 1.0), .28)
    s['pump'] = place(place(pad(click(1800, .02, 83, .9), .5), scrape(.09, 700, 3000, 84, .5), .01), click(1500, .03, 85, 1.0), .2)
    s['shell_in'] = place(pad(scrape(.07, 600, 2500, 86, .4), .25), click(1300, .03, 87, .8), .06)
    s['bolt_open'] = place(place(pad(click(2400, .015, 88, .8), .45), scrape(.18, 1000, 4500, 89, .5), .08), click(1700, .02, 90, .5), .28)
    s['bolt_close'] = place(place(pad(scrape(.16, 1000, 4500, 91, .5), .45), click(2100, .02, 92, 1.0), .16), click(2900, .01, 93, .6), .27)
    s['cover_open'] = place(place(pad(click(1500, .03, 94, .8), .5), scrape(.2, 500, 2500, 95, .3), .05), click(900, .05, 96, .6), .3)
    s['cover_close'] = place(pad(scrape(.12, 500, 2500, 97, .3), .45), click(1000, .06, 98, 1.0), .12)
    s['breech_open'] = place(place(pad(click(900, .05, 99, .8), .6), scrape(.3, 300, 1800, 100, .35), .05), click(600, .08, 101, .5), .4)
    s['breech_close'] = place(pad(scrape(.15, 300, 1800, 102, .3), .6), click(700, .09, 103, 1.0), .15)
    s['shell_load'] = place(pad(scrape(.35, 300, 2000, 104, .4), .7), click(800, .06, 105, .9), .36)
    s['empty'] = pad(click(3800, .006, 106, 1.0, .05), .15)
    tink = pad(np.zeros(1), .6)
    for k, (at, f) in enumerate([(0, 5200), (.16, 6100), (.27, 5700), (.33, 6400)]):
        tink = place(tink, click(f, .03, 107 + k, .9 / (1 + k * .7)), at)
    s['casing'] = tink
    return {k: norm(v, .95 if k.endswith('fire') else .8) for k, v in s.items()}


def definitions():
    defs = {}
    for name in sounds_keys():
        fire = name.endswith('_fire')
        entry = {'category': 'player', 'min_distance': 4.0 if fire else 1.0, 'max_distance': 72.0 if fire else 16.0,
                 'sounds': [{'name': f'sounds/hakkai/gun/{name}', 'volume': 1.0 if fire else .8, 'load_on_low_memory': True}]}
        if fire:
            entry['sounds'] = [{'name': f'sounds/hakkai/gun/{name}', 'volume': 1.0, 'pitch': p, 'load_on_low_memory': True} for p in (.96, 1.0, 1.04)]
        defs[f'hakkai.gun.{name}'] = entry
    return defs


def sounds_keys():
    return ['pistol_fire', 'shotgun_fire', 'rifle_fire', 'machine_gun_fire', 'sniper_fire', 'cannon_fire', 'mag_out', 'mag_in',
            'slide_rack', 'charge', 'pump', 'shell_in', 'bolt_open', 'bolt_close', 'cover_open', 'cover_close', 'breech_open',
            'breech_close', 'shell_load', 'empty', 'casing']


def main():
    ap = argparse.ArgumentParser(); g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument('--write', action='store_true'); g.add_argument('--check', action='store_true'); args = ap.parse_args()
    path = RP / 'sounds/sound_definitions.json'; data = json.loads(path.read_text())
    if args.check:
        missing = [k for k in sounds_keys() if not (OUT / f'{k}.ogg').exists()]
        defs = definitions(); bad = [k for k, v in defs.items() if data['sound_definitions'].get(k) != v]
        if missing or bad: raise SystemExit(f'gun sounds out of date: {missing} {bad}')
        print('21 firearm sounds verified'); return
    import soundfile as sf
    OUT.mkdir(parents=True, exist_ok=True)
    generated = sounds(); assert sorted(generated) == sorted(sounds_keys())
    for k, v in generated.items():
        sf.write(OUT / f'{k}.ogg', v, SR, format='OGG', subtype='VORBIS')
    data['sound_definitions'].update(definitions())
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + '\n')
    print('21 firearm sounds written')


if __name__ == '__main__':
    main()
