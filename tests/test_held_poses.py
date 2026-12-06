"""Held 3D items sit in the hand (v7.2.2).

v7.2.1 and earlier used the vanilla trident transform for every held model:
swords lay across the chest and guns stuck into the head / the middle of the
screen.  Poses are now solved per geometry by tools/build_held_poses.py; this
test re-runs the game's binding maths (tools/preview_attachable.py) on the
shipped files and checks where the items actually end up.
"""
import json
import math
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
import build_held_poses as hp  # noqa: E402
import preview_attachable as pa  # noqa: E402

RP = ROOT / 'addons' / 'hakkai' / 'ResourcePack'


def test_generated_poses_are_current():
    subprocess.run([sys.executable, str(ROOT / 'tools' / 'build_held_poses.py'), '--check'], check=True)


def test_every_held_item_uses_its_own_pose():
    cat = hp.classify()
    assert len(cat) >= 150
    kinds = {k for k, _ in cat.values()}
    assert {'blade', 'gun', 'bow', 'shield', 'trinket'} <= kinds
    _, anims, atts = pa._index(str(RP))
    for ident in cat:
        d = atts[ident]
        for view in ('first', 'third'):
            name = d['animations'][view]
            assert name == hp.animation_name(ident, view), (ident, view, name)
            assert 'prop' in anims[name]['bones'], name
    used = {v for d in atts.values() for v in d.get('animations', {}).values()}
    assert 'animation.hakkai.equipment.first' not in used and 'animation.hakkai.equipment.third' not in used


def _grip_world(ident, view):
    kind, spec = hp.classify()[ident]
    players, items = pa.held_parts(ident, view)
    geos, anims, atts = pa._index(str(RP))
    geo = geos[atts[ident]['geometry']['default']]
    pose = pa.animation_bones(anims[atts[ident]['animations'][view]])['prop']
    hand = hp._hand_matrix(view)
    ri = pa.flip(pa.PLAYER['rightItem']['pivot'])
    bound = pa.mat_mul(hand, pa.translate((ri[0], ri[1] - 24, ri[2])))
    prop = pa.bone_matrix((0, 24, 0), pose['rotation'], pose['position'], pose['scale'])
    m = pa.mat_mul(bound, pa.mat_mul(prop, hp.bone_chain(geo, spec['bone'])))
    return pa.apply(m, pa.flip(spec['grip'])), pa.apply(bound, (0, 24, 0))


def test_grip_is_in_the_hand():
    for ident in hp.classify():
        for view in ('first', 'third'):
            grip, hand = _grip_world(ident, view)
            assert math.dist(grip, hand) < 2.5, (ident, view, grip, hand)


def test_nothing_sticks_into_the_head_in_third_person():
    for ident in hp.classify():
        assert pa.head_overlap(ident) == 0.0, ident


def test_guns_point_forward_and_leave_the_crosshair_free():
    for ident, (kind, _) in hp.classify().items():
        if kind != 'gun':
            continue
        name = ident.split(':')[1]
        cover = pa.screen_cover(ident)
        assert cover['central'] < 0.35, (ident, cover)
        assert cover['centre'][0] > 0.3 and cover['centre'][1] < -0.2, (ident, cover)   # lower right
        # third person: the muzzle is in front of the player, at hand height
        pts = pa.held_points(ident, 'third')
        assert min(p[2] for p in pts) < -8, ident          # reaches forward (-Z)
        assert max(p[1] for p in pts) < 22, ident          # below the shoulders


def test_swords_point_forward_and_up_in_third_person():
    geos, anims, atts = pa._index(str(RP))
    for ident, (kind, spec) in hp.classify().items():
        if kind != 'blade':
            continue
        players, items = pa.held_parts(ident, 'third')
        pts = [p for _, cs in items for p in cs]
        tip = min(pts, key=lambda p: p[2])
        grip, _ = _grip_world(ident, 'third')
        assert tip[2] < grip[2] - 4, ident                   # blade ahead of the hand
        assert max(p[1] for p in pts) > grip[1] + 2, ident   # and raised


def test_preview_reproduces_the_reported_v721_problem():
    """Sanity check of the preview maths: with the old shared trident pose the
    rifle reaches above the shoulders across the head (what players reported)."""
    old = {'third': {'bones': {'prop': {'position': [1.5, -2.5, -9.5], 'rotation': [96, -1.5, -43]}}},
           'first': {'bones': {'prop': {'position': [-6, -3, -3], 'rotation': [142, -9, 25]}}}}
    pts = pa.held_points('hakkai:war_rifle', 'third', animation=old)
    assert max(p[1] for p in pts) > 28
    new = pa.held_points('hakkai:war_rifle', 'third')
    assert max(p[1] for p in new) < 22


def test_no_duplicate_animate_entries():
    import json
    for path in sorted((ROOT / 'addons/hakkai/ResourcePack/attachables').glob('*.json')):
        animate = json.loads(path.read_text(encoding='utf-8'))['minecraft:attachable']['description'].get('scripts', {}).get('animate', [])
        keys = [next(iter(a)) if isinstance(a, dict) else a for a in animate]
        assert len(keys) == len(set(keys)), (path.name, keys)


def test_firearm_player_motions_keep_guns_out_of_the_head_and_view():
    """v7.2.8: the fire/reload/aim player animations used to swing the gun into
    the camera in first person and through the head in third person."""
    import build_war_firearm_animations as fa
    subprocess.run([sys.executable, str(ROOT / 'tools' / 'build_war_firearm_animations.py'), '--check'], check=True)
    clips = json.loads((RP / 'animations' / 'war_firearms.animation.json').read_text(encoding='utf-8'))['animations']
    base_cover = {}
    for name, clip in clips.items():
        gun = next(g for g in ('machine_gun', 'pistol', 'rifle', 'shotgun', 'cannon', 'sniper') if f'gun_{g}_' in name)
        if gun not in base_cover:
            base_cover[gun] = pa.screen_cover(f'hakkai:war_{gun}')['central']
        for key in clip['bones']['rightarm']['rotation']:
            third = {b: [float(v.split(':')[1]) if isinstance(v, str) else v for v in m['rotation'][key]] for b, m in clip['bones'].items()}
            assert fa.head_hits(gun, third) == 0, (name, key)
            for m in clip['bones'].values():
                for v in m['rotation'][key]:
                    assert v == 0 or (isinstance(v, str) and v.startswith('variable.is_first_person ? 0.0 :')), (name, key)
