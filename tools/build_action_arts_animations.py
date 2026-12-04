#!/usr/bin/env python3
"""武器技（突進・構え・昇り・派生）と武人（hakkai:war_duelist）の動き。

骨の名前はプレイヤーの action_* と同じ rightarm / leftarm / body / head /
rightleg / leftleg。プレイヤーにも武人にも同じアニメを使う。
"""
import argparse, json
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
RP = ROOT / 'addons/hakkai/ResourcePack/animations'

Z = [0, 0, 0]

def key(**bones):
    """bones: name -> {time: [x,y,z]}"""
    return {name: {'rotation': {f'{t:g}': v for t, v in sorted(frames.items())}} for name, frames in bones.items()}

def anim(length, bones, loop=None):
    a = {'animation_length': length, 'bones': key(**bones)}
    if loop is not None:
        a['loop'] = loop
    return a

ARTS = {
    'art_dash_thrust': anim(.8, dict(
        body={0: Z, .1: [-5, 15, 0], .2: [22, -10, 0], .45: [18, -10, 0], .8: Z},
        rightarm={0: Z, .1: [-20, 0, 15], .2: [-95, 0, 0], .45: [-92, 0, 0], .8: Z},
        leftarm={0: Z, .2: [-30, 0, -25], .8: Z},
        rightleg={0: Z, .2: [-32, 0, 0], .45: [-30, 0, 0], .8: Z},
        leftleg={0: Z, .2: [28, 0, 0], .45: [25, 0, 0], .8: Z})),
    'art_follow_x': anim(.75, dict(
        body={0: Z, .1: [0, 25, 0], .2: [10, -25, 0], .3: [0, -25, 0], .42: [10, 25, 0], .75: Z},
        rightarm={0: Z, .1: [-150, 0, 40], .2: [-40, 0, -50], .3: [-150, 0, -40], .42: [-40, 0, 50], .75: Z},
        leftarm={0: Z, .2: [-35, 0, -20], .42: [-35, 0, 20], .75: Z},
        rightleg={0: Z, .2: [-15, 0, 0], .75: Z}, leftleg={0: Z, .2: [15, 0, 0], .75: Z})),
    'art_iai': anim(.95, dict(
        body={0: Z, .3: [15, -35, 0], .45: [15, -38, 0], .55: [8, 40, 0], .75: [5, 35, 0], .95: Z},
        rightarm={0: Z, .3: [10, 0, -35], .45: [5, 0, -40], .55: [-90, 0, 95], .75: [-80, 0, 90], .95: Z},
        leftarm={0: Z, .3: [-20, 0, 20], .55: [-40, 0, -30], .95: Z},
        rightleg={0: Z, .3: [-25, 0, 0], .55: [-35, 0, 0], .95: Z},
        leftleg={0: Z, .3: [22, 0, 0], .55: [30, 0, 0], .95: Z})),
    'art_spin_2': anim(1.0, dict(
        body={0: Z, .1: [0, -30, 0], .45: [0, 330, 0], .8: [0, 720, 0], 1.0: [0, 720, 0]},
        rightarm={0: Z, .1: [-10, 0, 85], .8: [-10, 0, 90], 1.0: Z},
        leftarm={0: Z, .1: [-10, 0, -60], .8: [-10, 0, -60], 1.0: Z})),
    'art_overhead': anim(1.1, dict(
        body={0: Z, .35: [-15, 0, 0], .5: [-18, 0, 0], .6: [35, 0, 0], .85: [32, 0, 0], 1.1: Z},
        rightarm={0: Z, .35: [-170, 0, 0], .5: [-175, 0, 0], .6: [-30, 0, 0], .85: [-32, 0, 0], 1.1: Z},
        leftarm={0: Z, .35: [-170, 0, 0], .5: [-175, 0, 0], .6: [-30, 0, 0], .85: [-32, 0, 0], 1.1: Z},
        head={0: Z, .35: [-15, 0, 0], .6: [10, 0, 0], 1.1: Z},
        rightleg={0: Z, .6: [-25, 0, 0], .85: [-25, 0, 0], 1.1: Z},
        leftleg={0: Z, .6: [20, 0, 0], .85: [20, 0, 0], 1.1: Z})),
    'art_rising': anim(.7, dict(
        body={0: [10, 0, 0], .15: [-20, 0, 0], .4: [-15, 0, 0], .7: Z},
        rightarm={0: [20, 0, 30], .15: [-170, 0, 10], .4: [-165, 0, 5], .7: Z},
        leftarm={0: Z, .15: [-40, 0, -30], .7: Z},
        rightleg={0: Z, .15: [-40, 0, 0], .7: Z}, leftleg={0: Z, .15: [10, 0, 0], .7: Z})),
    'art_dash_cleave': anim(.85, dict(
        body={0: Z, .12: [10, 50, 0], .3: [15, -50, 0], .5: [10, -45, 0], .85: Z},
        rightarm={0: Z, .12: [-80, 0, 90], .3: [-80, 0, -60], .5: [-70, 0, -55], .85: Z},
        leftarm={0: Z, .12: [-50, 0, -40], .3: [-30, 0, 20], .85: Z},
        rightleg={0: Z, .3: [-30, 0, 0], .5: [-28, 0, 0], .85: Z},
        leftleg={0: Z, .3: [25, 0, 0], .5: [22, 0, 0], .85: Z})),
    'art_sweep_low': anim(.9, dict(
        body={0: Z, .15: [30, -20, 0], .6: [30, 340, 0], .75: [28, 360, 0], .9: Z},
        rightarm={0: Z, .15: [-60, 0, 80], .6: [-60, 0, 80], .9: Z},
        leftarm={0: Z, .15: [-30, 0, -40], .9: Z},
        rightleg={0: Z, .15: [-45, 0, 0], .75: [-45, 0, 0], .9: Z},
        leftleg={0: Z, .15: [30, 0, 0], .75: [30, 0, 0], .9: Z})),
    'art_fan_gale': anim(.8, dict(
        body={0: Z, .15: [5, 0, 0], .3: [-10, 0, 0], .8: Z},
        rightarm={0: Z, .15: [-90, 0, -60], .3: [-90, 0, 95], .55: [-85, 0, 90], .8: Z},
        leftarm={0: Z, .15: [-90, 0, 60], .3: [-90, 0, -95], .55: [-85, 0, -90], .8: Z})),
    'art_charge_shoulder': anim(.8, dict(
        body={0: Z, .12: [25, -45, 0], .45: [25, -45, 0], .8: Z},
        rightarm={0: Z, .12: [-20, 0, 10], .45: [-20, 0, 10], .8: Z},
        leftarm={0: Z, .12: [-65, 0, -30], .45: [-65, 0, -30], .8: Z},
        rightleg={0: Z, .12: [-35, 0, 0], .3: [30, 0, 0], .45: [-30, 0, 0], .8: Z},
        leftleg={0: Z, .12: [30, 0, 0], .3: [-30, 0, 0], .45: [30, 0, 0], .8: Z})),
}

DUELIST = {
    'duelist_walk': anim(1.0, dict(
        rightleg={0: [30, 0, 0], .5: [-30, 0, 0], 1.0: [30, 0, 0]},
        leftleg={0: [-30, 0, 0], .5: [30, 0, 0], 1.0: [-30, 0, 0]},
        leftarm={0: [20, 0, 0], .5: [-20, 0, 0], 1.0: [20, 0, 0]},
        body={0: [3, 0, 0], .25: [3, 4, 0], .5: [3, 0, 0], .75: [3, -4, 0], 1.0: [3, 0, 0]}), loop=True),
    'duelist_idle': anim(2.0, dict(
        rightarm={0: [-22, 0, 4], 1.0: [-26, 0, 6], 2.0: [-22, 0, 4]},
        leftarm={0: [-10, 0, -6], 1.0: [-12, 0, -8], 2.0: [-10, 0, -6]},
        head={0: Z, 1.0: [3, 0, 0], 2.0: Z}), loop=True),
    'duelist_windup_heavy': anim(.3, dict(
        body={0: Z, .3: [-14, 10, 0]},
        rightarm={0: Z, .3: [-172, 0, 5]}, leftarm={0: Z, .3: [-160, 0, -5]},
        rightleg={0: Z, .3: [12, 0, 0]}, leftleg={0: Z, .3: [-18, 0, 0]}), loop='hold_on_last_frame'),
    'duelist_windup_thrust': anim(.3, dict(
        body={0: Z, .3: [-5, 32, 0]},
        rightarm={0: Z, .3: [12, 0, 22]}, leftarm={0: Z, .3: [-55, 0, -10]},
        rightleg={0: Z, .3: [18, 0, 0]}, leftleg={0: Z, .3: [-22, 0, 0]}), loop='hold_on_last_frame'),
    'duelist_windup_sweep': anim(.3, dict(
        body={0: Z, .3: [8, 55, 0]},
        rightarm={0: Z, .3: [-70, 0, 95]}, leftarm={0: Z, .3: [-40, 0, -30]},
        rightleg={0: Z, .3: [-20, 0, 0]}, leftleg={0: Z, .3: [20, 0, 0]}), loop='hold_on_last_frame'),
    'duelist_guard': anim(.2, dict(
        body={0: Z, .2: [10, 0, 0]},
        rightarm={0: Z, .2: [-75, -40, -25]}, leftarm={0: Z, .2: [-65, 35, 20]},
        rightleg={0: Z, .2: [-12, 0, 0]}, leftleg={0: Z, .2: [14, 0, 0]}), loop='hold_on_last_frame'),
    'duelist_stagger': anim(.9, dict(
        body={0: Z, .1: [-28, 0, 12], .5: [-20, 0, 8], .9: Z},
        head={0: Z, .1: [-25, 0, 0], .9: Z},
        rightarm={0: Z, .1: [-40, 0, 65], .5: [-30, 0, 50], .9: Z},
        leftarm={0: Z, .1: [-40, 0, -65], .5: [-30, 0, -50], .9: Z},
        rightleg={0: Z, .1: [20, 0, 0], .9: Z}, leftleg={0: Z, .1: [-15, 0, 0], .9: Z})),
    'duelist_backstep': anim(.5, dict(
        body={0: Z, .12: [-15, 0, 0], .5: Z},
        rightarm={0: Z, .12: [-50, 0, 20], .5: Z}, leftarm={0: Z, .12: [-30, 0, -20], .5: Z},
        rightleg={0: Z, .12: [25, 0, 0], .5: Z}, leftleg={0: Z, .12: [-10, 0, 0], .5: Z})),
    'duelist_roar': anim(1.2, dict(
        body={0: Z, .25: [-18, 0, 0], .9: [-15, 0, 0], 1.2: Z},
        head={0: Z, .25: [-28, 0, 0], .9: [-25, 0, 0], 1.2: Z},
        rightarm={0: Z, .25: [-172, 0, 25], .9: [-170, 0, 22], 1.2: Z},
        leftarm={0: Z, .25: [-20, 0, -45], .9: [-20, 0, -40], 1.2: Z})),
    # ここから「本物のプレイヤーのように」装備を使う動き。
    'duelist_roll_back': {'animation_length': .5, 'bones': {
        'root': {'rotation': {'0': Z, '.1': [-60, 0, 0], '.22': [-170, 0, 0], '.34': [-280, 0, 0], '.5': [-360, 0, 0]},
                 'position': {'0': Z, '.18': [0, 4, 3], '.3': [0, 5, 6], '.5': [0, 0, 8]}},
        'rightarm': {'rotation': {'0': Z, '.1': [-60, 0, 20], '.4': [-50, 0, 20], '.5': Z}},
        'leftarm': {'rotation': {'0': Z, '.1': [-60, 0, -20], '.4': [-50, 0, -20], '.5': Z}},
        'rightleg': {'rotation': {'0': Z, '.1': [-70, 0, 0], '.4': [-60, 0, 0], '.5': Z}},
        'leftleg': {'rotation': {'0': Z, '.1': [-70, 0, 0], '.4': [-60, 0, 0], '.5': Z}}}},
    'duelist_roll_side': {'animation_length': .5, 'bones': {
        'root': {'rotation': {'0': Z, '.1': [0, 0, 60], '.22': [0, 0, 170], '.34': [0, 0, 280], '.5': [0, 0, 360]},
                 'position': {'0': Z, '.2': [0, 5, 0], '.5': Z}},
        'rightarm': {'rotation': {'0': Z, '.1': [-40, 0, 40], '.4': [-30, 0, 30], '.5': Z}},
        'leftarm': {'rotation': {'0': Z, '.1': [-40, 0, -40], '.4': [-30, 0, -30], '.5': Z}},
        'rightleg': {'rotation': {'0': Z, '.1': [-60, 0, 0], '.4': [-50, 0, 0], '.5': Z}},
        'leftleg': {'rotation': {'0': Z, '.1': [-60, 0, 0], '.4': [-50, 0, 0], '.5': Z}}}},
    'duelist_bow_draw': anim(.6, dict(
        body={0: Z, .6: [0, 35, 0]}, head={0: Z, .6: [0, -35, 0]},
        leftarm={0: Z, .6: [-90, 35, 0]}, rightarm={0: Z, .3: [-90, -20, 0], .6: [-90, 25, 0]},
        rightleg={0: Z, .6: [10, 0, 0]}, leftleg={0: Z, .6: [-12, 0, 0]}), loop='hold_on_last_frame'),
    'duelist_bow_release': anim(.4, dict(
        body={0: [0, 35, 0], .4: Z}, head={0: [0, -35, 0], .4: Z},
        leftarm={0: [-90, 35, 0], .1: [-95, 35, 0], .4: Z}, rightarm={0: [-90, 25, 0], .08: [-80, 60, -30], .4: Z})),
    'duelist_drink': anim(1.6, dict(
        head={0: Z, .3: [-25, 0, 0], 1.3: [-28, 0, 0], 1.6: Z},
        rightarm={0: Z, .3: [-120, 30, 0], .8: [-125, 30, 0], 1.3: [-120, 30, 0], 1.6: Z},
        body={0: Z, .3: [-5, 0, 0], 1.6: Z})),
    'duelist_throw': anim(.6, dict(
        body={0: Z, .2: [-10, -30, 0], .35: [15, 25, 0], .6: Z},
        leftarm={0: Z, .2: [-170, 0, -10], .35: [-40, 0, -5], .6: Z},
        rightleg={0: Z, .35: [-20, 0, 0], .6: Z}, leftleg={0: Z, .35: [20, 0, 0], .6: Z})),
    'duelist_shield': anim(.15, dict(
        body={0: Z, .15: [8, -15, 0]},
        leftarm={0: Z, .15: [-80, 40, 10]}, rightarm={0: Z, .15: [-30, 0, 15]},
        rightleg={0: Z, .15: [-10, 0, 0]}, leftleg={0: Z, .15: [12, 0, 0]}), loop='hold_on_last_frame'),
    'duelist_switch': anim(.5, dict(
        body={0: Z, .25: [10, 30, 0], .5: Z},
        rightarm={0: Z, .2: [-20, 0, 60], .3: [-150, 0, 20], .5: Z},
        leftarm={0: Z, .25: [-30, 0, -20], .5: Z})),
    'duelist_jump': anim(.45, dict(
        body={0: Z, .15: [-15, 0, 0], .45: [20, 0, 0]},
        rightarm={0: Z, .15: [-175, 0, 0], .35: [-175, 0, 0], .45: [-20, 0, 0]},
        leftarm={0: Z, .15: [-150, 0, 0], .45: [-20, 0, 0]},
        rightleg={0: Z, .15: [-40, 0, 0], .45: Z}, leftleg={0: Z, .15: [-10, 0, 0], .45: Z}), loop='hold_on_last_frame'),
}

def files():
    out = {}
    for name, group in (('action_arts', ARTS), ('war_duelist', DUELIST)):
        obj = {'format_version': '1.8.0', 'animations': {f'animation.hakkai.{k}': v for k, v in group.items()}}
        out[RP / f'{name}.animation.json'] = (json.dumps(obj, ensure_ascii=False, indent=1) + '\n').encode()
    return out

def main():
    p = argparse.ArgumentParser(); p.add_argument('--write', action='store_true'); p.add_argument('--check', action='store_true'); a = p.parse_args()
    if a.write == a.check: p.error('choose exactly one of --write or --check')
    for path, data in files().items():
        if a.write: path.write_bytes(data)
        elif not path.exists() or path.read_bytes() != data: raise SystemExit('stale: ' + str(path))
    print('action arts and duelist animations ' + ('written' if a.write else 'verified'))

if __name__ == '__main__':
    main()
