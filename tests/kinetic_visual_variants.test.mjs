import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {KINETIC_VISUAL_TYPES,syncKineticVisual} from '../addons/hakkai/BehaviorPack/scripts/factory_visual.js';
test('all machine blocks select unique stable texture indices and an existing overlay is resynchronized',()=>{
 assert.equal(KINETIC_VISUAL_TYPES.length,20);assert.equal(new Set(KINETIC_VISUAL_TYPES).size,20);
 const props=new Map(),visual={location:{x:.5,y:30.01,z:.5},setRotation(){},remove(){},getProperty:k=>props.get(k),setProperty:(k,v)=>props.set(k,v)},d={getEntities:()=>[visual],spawnEntity:()=>{throw Error('existing overlay must be reused')}};
 for(let i=0;i<KINETIC_VISUAL_TYPES.length;i++){syncKineticVisual({typeId:KINETIC_VISUAL_TYPES[i],dimension:d,x:0,y:30,z:0},{status:'running',rpm:-16});assert.equal(props.get('hakkai:visual_variant'),i,KINETIC_VISUAL_TYPES[i]);assert.equal(props.get('hakkai:rpm'),-16);}
 syncKineticVisual({typeId:'hakkai:shaft',dimension:d,x:0,y:30,z:0},{status:'overload',rpm:20});assert.equal(props.get('hakkai:visual_variant'),0);assert.equal(props.get('hakkai:rpm'),0);
});
test('client property, render array and UV images are indexed exactly like the runtime list',()=>{
 const bp='addons/hakkai/BehaviorPack/',rp='addons/hakkai/ResourcePack/';const load=p=>JSON.parse(fs.readFileSync(p,'utf8'));
 const prop=load(bp+'entities/kinetic_visual.json')['minecraft:entity'].description.properties['hakkai:visual_variant'];assert.deepEqual(prop,{type:'int',range:[0,KINETIC_VISUAL_TYPES.length-1],default:0,client_sync:true});
 const textures=load(rp+'entity/kinetic_visual.entity.json')['minecraft:client_entity'].description.textures,controller=load(rp+'render_controllers/kinetic.render_controllers.json').render_controllers['controller.render.hakkai.kinetic'];
 const arr=controller.arrays.textures['Array.machine'];assert.equal(arr.length,KINETIC_VISUAL_TYPES.length);assert.deepEqual(controller.textures,["Array.machine[query.property('hakkai:visual_variant')]"]);
 for(let i=0;i<arr.length;i++){const short=KINETIC_VISUAL_TYPES[i].slice(7),alias=i===0?'default':short;assert.equal(arr[i],'Texture.'+alias);assert.equal(textures[alias],'textures/entity/hakkai_kinetic_'+short);assert.ok(fs.existsSync(rp+textures[alias]+'.png'));}
});
test('legacy kinetic asset generator reapplies unique synced visual assets',()=>{
 const src=fs.readFileSync('tools/build_kinetic_assets.py','utf8');assert.match(src,/build_unique_kinetic_visuals\.py/);assert.match(src,/build_unique_kinetic_housings\.py/);assert.match(src,/check=True/);
});
