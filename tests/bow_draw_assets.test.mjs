import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {catalog} from '../Hakkai_v7.1.0/BehaviorPack/scripts/data.js';
const rp='Hakkai_v7.1.0/ResourcePack/',bp='Hakkai_v7.1.0/BehaviorPack/';
const load=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const models=new Map(load(rp+'models/entity/weapon_3d.geo.json')['minecraft:geometry'].map(g=>[g.description.identifier,g]));
const near=(a,b)=>Math.abs(a-b)<.005;
function endpoint(c){const a=c.rotation[2]*Math.PI/180;return [c.pivot[0]-Math.sin(a)*c.size[1],c.pivot[1]+Math.cos(a)*c.size[1]];}
test('all twelve native bows select four distinct draw geometries using the vanilla frame query',()=>{
 const bows=catalog.filter(g=>g.kind==='弓');assert.equal(bows.length,12);
 const ctrl=load(rp+'render_controllers/hakkai_bow.render_controllers.json').render_controllers['controller.render.hakkai_bow'];
 assert.deepEqual(ctrl.arrays.geometries['array.bow_frames'],['geometry.default','geometry.pull_1','geometry.pull_2','geometry.pull_3']);assert.equal(ctrl.geometry,'array.bow_frames[query.get_animation_frame]');assert.match(ctrl.materials[0]['*'],/is_enchanted/);
 const anim=load(rp+'animations/bow_draw.animation.json').animations['animation.hakkai.bow.draw_first'];assert.equal(anim.loop,true);assert.ok(anim.bones.prop.position&&anim.bones.prop.rotation);
 for(const g of bows){const a=load(rp+`attachables/${g.id}.json`)['minecraft:attachable'].description,item=load(bp+`items/${g.id}.json`)['minecraft:item'];
  assert.equal(a.render_controllers[0],'controller.render.hakkai_bow');assert.equal(a.animations.draw_first,'animation.hakkai.bow.draw_first');assert.match(a.scripts.animate.find(x=>x.draw_first).draw_first,/main_hand_item_use_duration.*is_first_person/);
  assert.equal(item.components['minecraft:use_animation'],'bow');assert.equal(item.components['minecraft:shooter'].scale_power_by_draw_duration,true);assert.equal(item.components['minecraft:shooter'].max_draw_duration,1.1);assert.ok(item.components['minecraft:shooter'].ammunition.some(x=>x.item==='minecraft:arrow'));
  const body=[];for(let f=0;f<4;f++){const id=a.geometry[f?`pull_${f}`:'default'],geo=models.get(id);assert.ok(geo,g.id+'/'+f);assert.equal(geo.bones[0].binding,'q.item_slot_to_bone_name(c.item_slot)');const weapon=geo.bones.find(x=>x.name==='weapon'),string=geo.bones.find(x=>x.name==='bow_string');assert.equal(string.parent,'weapon');assert.equal(string.cubes.length,f?7:2);body.push(JSON.stringify(weapon));
   const nock=[8+f*1.35,29.75];for(const line of string.cubes.slice(0,2)){const end=endpoint(line);assert.ok(near(end[0],nock[0])&&near(end[1],nock[1]),g.id+'/'+f);assert.deepEqual(line.uv.north.uv,[59,30]);assert.ok(line.size.every(x=>x>0));}
   if(f){const arrow=string.cubes[2];assert.deepEqual(arrow.pivot.slice(0,2),nock);const tip=endpoint(arrow);assert.ok(near(tip[0],nock[0]-8.5)&&near(tip[1],nock[1]));}
  }
  assert.equal(new Set(body).size,1,'same recognizable bow in every frame: '+g.id);
 }
});
