#!/usr/bin/env python3
"""Generate firearm world particles and their small pixel textures.

hakkai:gun_muzzle_flash  bright star burst at the muzzle (0.06 s)
hakkai:gun_smoke         grey puff drifting up after a shot
hakkai:gun_tracer        one fast streak along the shot (variable.dir / variable.life)
hakkai:gun_impact        sparks and dust where a shot stops
hakkai:gun_hit           red-orange flinders when a target is struck
hakkai:gun_casing        brass case that falls, bounces and rests briefly
hakkai:gun_hull          red shotgun hull (pump ejection)
hakkai:gun_mag_drop      empty magazine falling from the gun, resting on the floor
hakkai:gun_backblast     smoke cone behind the shoulder cannon
"""
import argparse, io, json
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
RP = ROOT / 'addons/hakkai/ResourcePack'


def png(im):
    b = io.BytesIO(); im.save(b, format='PNG', optimize=True); return b.getvalue()


def textures():
    t = {}
    im = Image.new('RGBA', (16, 16), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.polygon([(8, 0), (10, 6), (16, 8), (10, 10), (8, 16), (6, 10), (0, 8), (6, 6)], fill=(255, 170, 50, 255))
    d.polygon([(8, 3), (9.5, 6.5), (13, 8), (9.5, 9.5), (8, 13), (6.5, 9.5), (3, 8), (6.5, 6.5)], fill=(255, 230, 140, 255))
    d.ellipse((6, 6, 10, 10), fill=(255, 255, 235, 255)); t['hakkai_gun_flash'] = im
    im = Image.new('RGBA', (4, 16), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for y in range(16):
        a = int(255 * (y / 15) ** 1.5); d.line((1, y, 2, y), fill=(255, 236, 170, a))
    t['hakkai_gun_tracer'] = im
    im = Image.new('RGBA', (8, 8), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rectangle((3, 0, 4, 7), fill=(255, 210, 120, 255)); d.rectangle((0, 3, 7, 4), fill=(255, 210, 120, 255)); d.rectangle((3, 3, 4, 4), fill=(255, 255, 230, 255))
    t['hakkai_gun_spark'] = im
    im = Image.new('RGBA', (16, 16), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for (x, y, r, g) in [(8, 8, 7, 120), (5, 6, 4, 140), (11, 9, 4, 105), (8, 11, 4, 130)]:
        d.ellipse((x - r, y - r, x + r, y + r), fill=(g, g, g, 170))
    t['hakkai_gun_smoke'] = im
    im = Image.new('RGBA', (4, 8), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rectangle((1, 1, 2, 7), fill=(205, 162, 70, 255)); d.rectangle((1, 1, 1, 7), fill=(240, 205, 120, 255)); d.rectangle((1, 6, 2, 7), fill=(160, 118, 48, 255))
    t['hakkai_gun_casing'] = im
    im = Image.new('RGBA', (4, 8), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rectangle((1, 0, 2, 5), fill=(176, 38, 34, 255)); d.rectangle((1, 5, 2, 7), fill=(205, 162, 70, 255)); t['hakkai_gun_hull'] = im
    im = Image.new('RGBA', (8, 16), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rectangle((2, 1, 5, 14), fill=(62, 64, 66, 255)); d.rectangle((2, 1, 2, 14), fill=(96, 100, 104, 255)); d.rectangle((1, 13, 6, 15), fill=(84, 88, 92, 255))
    d.rectangle((3, 0, 4, 1), fill=(205, 162, 70, 255)); t['hakkai_gun_mag'] = im
    return t


def billboard(tex, w, h, size, facing='lookat_xyz', color=None, flip=None):
    a = {'size': size, 'facing_camera_mode': facing, 'uv': {'texture_width': w, 'texture_height': h, 'uv': [0, 0], 'uv_size': [w, h]}}
    return a


def effect(ident, tex, components, material='particles_alpha'):
    return {'format_version': '1.10.0', 'particle_effect': {
        'description': {'identifier': ident, 'basic_render_parameters': {'material': material, 'texture': f'textures/particle/{tex}'}},
        'components': components}}


def particles():
    p = {}
    p['gun_muzzle_flash'] = effect('hakkai:gun_muzzle_flash', 'hakkai_gun_flash', {
        'minecraft:emitter_rate_instant': {'num_particles': 3},
        'minecraft:emitter_lifetime_once': {'active_time': .02},
        'minecraft:emitter_shape_sphere': {'radius': .05, 'direction': 'outwards'},
        'minecraft:particle_lifetime_expression': {'max_lifetime': .07},
        'minecraft:particle_initial_speed': .4,
        'minecraft:particle_initial_spin': {'rotation': 'math.random(0, 360)'},
        'minecraft:particle_appearance_billboard': billboard('', 16, 16, ['0.32 - v.particle_age * 2', '0.32 - v.particle_age * 2']),
        'minecraft:particle_appearance_lighting': {}}, 'particles_blend')
    p['gun_smoke'] = effect('hakkai:gun_smoke', 'hakkai_gun_smoke', {
        'minecraft:emitter_rate_instant': {'num_particles': 4},
        'minecraft:emitter_lifetime_once': {'active_time': .05},
        'minecraft:emitter_shape_sphere': {'radius': .08, 'direction': 'outwards'},
        'minecraft:particle_lifetime_expression': {'max_lifetime': 'math.random(0.6, 1.1)'},
        'minecraft:particle_initial_speed': .35,
        'minecraft:particle_motion_dynamic': {'linear_acceleration': [0, .35, 0], 'linear_drag_coefficient': 2.2},
        'minecraft:particle_initial_spin': {'rotation': 'math.random(0, 360)', 'rotation_rate': 'math.random(-40, 40)'},
        'minecraft:particle_appearance_billboard': billboard('', 16, 16, ['0.12 + v.particle_age * 0.35', '0.12 + v.particle_age * 0.35']),
        'minecraft:particle_appearance_tinting': {'color': [1, 1, 1, '0.75 - v.particle_age / v.particle_lifetime * 0.75']}})
    p['gun_backblast'] = effect('hakkai:gun_backblast', 'hakkai_gun_smoke', {
        'minecraft:emitter_rate_instant': {'num_particles': 14},
        'minecraft:emitter_lifetime_once': {'active_time': .05},
        'minecraft:emitter_shape_point': {'direction': ['v.dir.x + math.random(-0.3, 0.3)', 'v.dir.y + math.random(-0.2, 0.3)', 'v.dir.z + math.random(-0.3, 0.3)']},
        'minecraft:particle_lifetime_expression': {'max_lifetime': 'math.random(0.6, 1.2)'},
        'minecraft:particle_initial_speed': 'math.random(3, 7)',
        'minecraft:particle_motion_dynamic': {'linear_acceleration': [0, .4, 0], 'linear_drag_coefficient': 3.2},
        'minecraft:particle_appearance_billboard': billboard('', 16, 16, ['0.2 + v.particle_age * 0.6', '0.2 + v.particle_age * 0.6']),
        'minecraft:particle_appearance_tinting': {'color': [1, 1, 1, '0.8 - v.particle_age / v.particle_lifetime * 0.8']}})
    p['gun_tracer'] = effect('hakkai:gun_tracer', 'hakkai_gun_tracer', {
        'minecraft:emitter_rate_instant': {'num_particles': 1},
        'minecraft:emitter_lifetime_once': {'active_time': .01},
        'minecraft:emitter_shape_point': {'direction': ['v.dir.x', 'v.dir.y', 'v.dir.z']},
        'minecraft:particle_lifetime_expression': {'max_lifetime': 'math.max(0.02, v.life)'},
        'minecraft:particle_initial_speed': 140,
        'minecraft:particle_motion_dynamic': {},
        'minecraft:particle_appearance_billboard': {'size': [.035, .9], 'facing_camera_mode': 'lookat_direction',
                                                    'direction': {'mode': 'derive_from_velocity'},
                                                    'uv': {'texture_width': 4, 'texture_height': 16, 'uv': [0, 0], 'uv_size': [4, 16]}}}, 'particles_blend')
    p['gun_impact'] = effect('hakkai:gun_impact', 'hakkai_gun_spark', {
        'minecraft:emitter_rate_instant': {'num_particles': 7},
        'minecraft:emitter_lifetime_once': {'active_time': .02},
        'minecraft:emitter_shape_sphere': {'radius': .05, 'direction': 'outwards'},
        'minecraft:particle_lifetime_expression': {'max_lifetime': 'math.random(0.12, 0.3)'},
        'minecraft:particle_initial_speed': 'math.random(2, 4.5)',
        'minecraft:particle_motion_dynamic': {'linear_acceleration': [0, -14, 0], 'linear_drag_coefficient': 1.5},
        'minecraft:particle_motion_collision': {'collision_radius': .03, 'coefficient_of_restitution': .3, 'collision_drag': 2},
        'minecraft:particle_appearance_billboard': billboard('', 8, 8, [.06, .06])}, 'particles_blend')
    p['gun_hit'] = effect('hakkai:gun_hit', 'hakkai_gun_spark', {
        'minecraft:emitter_rate_instant': {'num_particles': 6},
        'minecraft:emitter_lifetime_once': {'active_time': .02},
        'minecraft:emitter_shape_sphere': {'radius': .15, 'direction': 'outwards'},
        'minecraft:particle_lifetime_expression': {'max_lifetime': .25},
        'minecraft:particle_initial_speed': 2.5,
        'minecraft:particle_motion_dynamic': {'linear_acceleration': [0, -8, 0]},
        'minecraft:particle_appearance_billboard': billboard('', 8, 8, [.09, .09]),
        'minecraft:particle_appearance_tinting': {'color': [1, .45, .3, 1]}}, 'particles_blend')
    for name, tex, w, h, size, life, bounce in [('gun_casing', 'hakkai_gun_casing', 4, 8, [.05, .1], 1.6, .45),
                                                 ('gun_hull', 'hakkai_gun_hull', 4, 8, [.06, .12], 1.8, .35),
                                                 ('gun_mag_drop', 'hakkai_gun_mag', 8, 16, [.11, .22], 2.6, .2)]:
        side = name != 'gun_mag_drop'
        p[name] = effect(f'hakkai:{name}', tex, {
            'minecraft:emitter_rate_instant': {'num_particles': 1},
            'minecraft:emitter_lifetime_once': {'active_time': .01},
            'minecraft:emitter_shape_point': {'direction': ['v.dir.x', 'v.dir.y', 'v.dir.z'] if side else [0, -1, 0]},
            'minecraft:particle_lifetime_expression': {'max_lifetime': life},
            'minecraft:particle_initial_speed': 2.6 if side else .6,
            'minecraft:particle_initial_spin': {'rotation': 'math.random(0, 360)', 'rotation_rate': 'math.random(-720, 720)' if side else 'math.random(-90, 90)'},
            'minecraft:particle_motion_dynamic': {'linear_acceleration': [0, -18, 0], 'linear_drag_coefficient': .4,
                                                  'rotation_drag_coefficient': 2.5},
            'minecraft:particle_motion_collision': {'collision_radius': .04, 'coefficient_of_restitution': bounce, 'collision_drag': 6},
            'minecraft:particle_appearance_billboard': billboard('', w, h, size),
            'minecraft:particle_appearance_lighting': {},
            'minecraft:particle_appearance_tinting': {'color': [1, 1, 1, f'math.clamp(({life} - v.particle_age) * 4, 0, 1)']}})
    return p


def generate():
    out = {}
    for name, im in textures().items():
        out[RP / f'textures/particle/{name}.png'] = png(im)
    for name, data in particles().items():
        out[RP / f'particles/{name}.json'] = (json.dumps(data, indent=2) + '\n').encode()
    return out


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument('--write', action='store_true'); g.add_argument('--check', action='store_true'); a = ap.parse_args()
    out = generate()
    if a.check:
        stale = [str(p) for p, d in out.items() if not p.exists() or p.read_bytes() != d]
        if stale: raise SystemExit('gun effects out of date: ' + ', '.join(stale))
    else:
        for p, d in out.items(): p.parent.mkdir(parents=True, exist_ok=True); p.write_bytes(d)
    print(f'{len(out)} firearm effect files ' + ('verified' if a.check else 'written'))
