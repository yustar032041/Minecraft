import json
from pathlib import Path
r=Path(__file__).resolve().parents[1]/'Hakkai_v7.1.0';bp=r/'BehaviorPack';rp=r/'ResourcePack'
load=lambda p:json.loads(p.read_text(encoding='utf8'))
b=load(bp/'blocks/geothermal_engine.json')['minecraft:block'];assert b['description']['identifier']=='hakkai:geothermal_engine';assert 'hakkai:factory' in b['components'];assert b['components']['minecraft:geometry']=='geometry.hakkai.geothermal_engine';assert 'minecraft:tick' not in b['components']
model=load(rp/'models/blocks/geothermal_engine.geo.json')['minecraft:geometry'][0];assert model['description']['identifier']==b['components']['minecraft:geometry'];assert len(model['bones'][0]['cubes'])>1
atlas=load(rp/'textures/terrain_texture.json')['texture_data'];assert (rp/(atlas['hakkai_geothermal_engine']['textures']+'.png')).exists();assert load(bp/'recipes/geothermal_engine.json')['minecraft:recipe_shapeless']['result']['item']=='hakkai:geothermal_engine';assert (bp/'loot_tables/hakkai/blocks/geothermal_engine.json').exists()
print('Geothermal engine geometry, recipe, texture and component links checked (static only)')
