#!/usr/bin/env python3
"""Build three exclusive epidemic raid mobs from independent original art.

Box projections approximate the unseen sides and back; not a turnaround or a
Bedrock renderer. No generated enemy has natural spawning, XP or loot.
"""
import argparse
import io
import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
BP = ROOT / 'Hakkai_v7.1.0/BehaviorPack'
RP = ROOT / 'Hakkai_v7.1.0/ResourcePack'
ART = ROOT / 'art_sources/pandemic'
SPECS = {
    'plague_revenant': dict(head=[428, 110, 590, 338], body=[375, 415, 650, 665], arm_l=[145, 570, 220, 840], arm_r=[805, 570, 880, 840], leg_l=[265, 1080, 370, 1370], leg_r=[655, 1080, 760, 1370], detail=[190, 320, 300, 500], width=8, arm=3.5, speed=.19, attack=3, shape='shoulders'),
    'ash_stalker': dict(head=[448, 60, 575, 245], body=[420, 420, 610, 620], arm_l=[210, 550, 260, 780], arm_r=[770, 550, 820, 780], leg_l=[300, 1120, 370, 1400], leg_r=[660, 1120, 730, 1400], detail=[350, 285, 450, 430], width=6, arm=2.5, speed=.27, attack=3, shape='mantle'),
    'blight_captain': dict(head=[435, 230, 590, 420], body=[395, 545, 640, 760], arm_l=[135, 605, 225, 885], arm_r=[800, 605, 890, 885], leg_l=[285, 1100, 390, 1360], leg_r=[635, 1100, 740, 1360], detail=[400, 450, 480, 550], width=8.5, arm=3.5, speed=.17, attack=5, shape='crown'),
}


def cube(origin, size, uv):
    x, y, xx, yy = uv
    return {'origin': origin, 'size': size, 'uv': {face: {'uv': [x, y], 'uv_size': [xx-x, yy-y]} for face in ('north', 'south', 'east', 'west', 'up', 'down')}}


def definitions(name, s):
    ident = 'hakkai:' + name
    gid = 'geometry.hakkai.' + name
    w, arm = s['width'], s['arm']
    body = [cube([-w/2, 12, -2], [w, 12, 4], s['body'])]
    head = [cube([-3.7, 24, -3.7], [7.4, 8, 7.4], s['head'])]
    if s['shape'] in ('shoulders', 'crown'):
        body += [cube([x, 21, -2.5], [2, 2.5, 5], s['detail']) for x in (-w/2-2, w/2)]
    if s['shape'] == 'mantle':
        body.append(cube([-w/2-.7, 15, 2], [w+1.4, 8, .5], s['detail']))
    if s['shape'] == 'crown':
        head += [cube([x, 29, -2], [1.2, 3, 1.5], s['detail']) for x in (-4.5, 3.3)]
    bones = [
        {'name':'body','pivot':[0,18,0],'cubes':body},
        {'name':'head','parent':'body','pivot':[0,24,0],'cubes':head},
        {'name':'left_arm','parent':'body','pivot':[-w/2,23,0],'cubes':[cube([-w/2-arm,12,-2],[arm,11,4],s['arm_l'])]},
        {'name':'right_arm','parent':'body','pivot':[w/2,23,0],'cubes':[cube([w/2,12,-2],[arm,11,4],s['arm_r'])]},
        {'name':'left_leg','pivot':[-2,12,0],'cubes':[cube([-4,0,-2],[4,12,4],s['leg_l'])]},
        {'name':'right_leg','pivot':[2,12,0],'cubes':[cube([0,0,-2],[4,12,4],s['leg_r'])]},
    ]
    geo = {'format_version':'1.12.0','minecraft:geometry':[{'description':{'identifier':gid,'texture_width':1024,'texture_height':1536,'visible_bounds_width':3,'visible_bounds_height':3,'visible_bounds_offset':[0,1,0]},'bones':bones}]}
    targets = [{'filters':{'test':'is_family','subject':'other','value':family},'max_dist':distance} for family, distance in [('player',14),('villager',20)]]
    components = {'minecraft:type_family':{'family':['mob','monster','undead','hakkai_pandemic_enemy']},
        'minecraft:health':{'value':20,'max':20},'minecraft:collision_box':{'width':.6,'height':1.95},'minecraft:physics':{},
        'minecraft:movement':{'value':s['speed']},'minecraft:movement.basic':{},'minecraft:jump.static':{},
        'minecraft:navigation.walk':{'avoid_water':True,'avoid_damage_blocks':True},'minecraft:behavior.float':{'priority':0},
        'minecraft:behavior.hurt_by_target':{'priority':1},'minecraft:behavior.nearest_attackable_target':{'priority':2,'must_see':True,'entity_types':targets},
        'minecraft:behavior.melee_attack':{'priority':3,'speed_multiplier':1.0,'track_target':True},
        'minecraft:behavior.random_stroll':{'priority':6,'speed_multiplier':.75},'minecraft:behavior.look_at_player':{'priority':7,'look_distance':8,'probability':.04},
        'minecraft:behavior.random_look_around':{'priority':8},'minecraft:nameable':{},'minecraft:attack':{'damage':s['attack']}}
    bp = {'format_version':'1.21.90','minecraft:entity':{'description':{'identifier':ident,'is_spawnable':False,'is_summonable':True},'components':components}}
    animation = f'animation.hakkai.{name}.walk'
    client = {'format_version':'1.10.0','minecraft:client_entity':{'description':{'identifier':ident,'materials':{'default':'entity_alphatest'},'textures':{'default':f'textures/entity/{name}'},'geometry':{'default':gid},'render_controllers':['controller.render.hakkai.beast'],'animations':{'walk':animation},'scripts':{'animate':[{'walk':'query.modified_move_speed > 0.01'}]}}}}
    anim = {'loop':True,'bones':{part:{'rotation':[f'math.cos(query.anim_time * 420 + {phase}) * 25',0,0]} for part,phase in [('left_arm',180),('right_arm',0),('left_leg',0),('right_leg',180)]}}
    return bp, client, geo, animation, anim


def main():
    ap=argparse.ArgumentParser(); group=ap.add_mutually_exclusive_group(required=True);group.add_argument('--write',action='store_true');group.add_argument('--check',action='store_true');args=ap.parse_args()
    outputs = {}; anims = {}
    def add_json(path, value): outputs[path] = (json.dumps(value,ensure_ascii=False,indent=2)+'\n').encode()
    for name, spec in SPECS.items():
        with Image.open(ART / f'{name}.png') as image:
            if image.mode != 'RGB' or image.size != (1024,1536): raise ValueError(f'invalid original {name}')
            out=io.BytesIO(); image.save(out,format='PNG',optimize=True);outputs[RP/'textures/entity'/f'{name}.png']=out.getvalue()
        bp,client,geo,animation,anim=definitions(name,spec);anims[animation]=anim
        add_json(BP/'entities'/f'{name}.json',bp);add_json(RP/'entity'/f'{name}.entity.json',client);add_json(RP/'models/entity'/f'{name}.geo.json',geo)
    add_json(RP/'animations/pandemic_enemies.animation.json',{'format_version':'1.8.0','animations':anims})
    for path, data in outputs.items():
        if args.write:path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(data)
        elif not path.exists() or path.read_bytes()!=data:raise SystemExit(f'stale {path}')
    print('Three original epidemic mobs and images', 'written' if args.write else 'verified')
if __name__ == '__main__':main()
