import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {spawnWildlife} from '../addons/hakkai/BehaviorPack/scripts/wildlife_spawn.js';
import {possibleWildlifeSite,validWildlifeGround} from '../addons/hakkai/BehaviorPack/scripts/wildlife_ground.js';
import {knownFullCube} from '../addons/hakkai/BehaviorPack/scripts/full_cube_floor.js';
import {darkDungeonColumn} from '../addons/hakkai/BehaviorPack/scripts/dark_dungeon_plan.js';
const block=(typeId)=>({typeId,isAir:typeId==='minecraft:air',isLiquid:false,isWaterlogged:false});
test('all three generated cavern floor materials allow the existing natural spawn footprint checks',()=>{
 const plan=JSON.parse(fs.readFileSync('addons/hakkai/BehaviorPack/blocks/ruin_moonstone.json','utf8'))['minecraft:block'].components;
 assert.equal(plan['minecraft:geometry'],'minecraft:geometry.full_block');assert.equal(plan['minecraft:collision_box'],undefined);
 for(const id of ['hakkai:ruin_moonstone','minecraft:deepslate_tiles','minecraft:polished_deepslate']){
  const d={isChunkLoaded:()=>true,getBlock:p=>block(p.y===-36?id:'minecraft:air'),getBlockFromRay:()=>{throw Error('known full floor requires no rays')}};
  assert.ok(knownFullCube(block(id)));assert.equal(possibleWildlifeSite(d,{x:.5,y:-35,z:.5}),true);assert.equal(validWildlifeGround(d,{x:.5,y:-35,z:.5}),true);
 }
});
test('existing bounded wildlife spawn search finds the generated open cavern without changing terrain',()=>{
 const created=[],writes=[],player={location:{x:.5,y:-35,z:.5}};
 const d={isChunkLoaded:()=>true,getPlayers:q=>q?.location?[]:[player],getBlock(p){const plan=darkDungeonColumn(p.x,p.z,()=>.1);if(p.y===-36)return block(plan.floor);if(p.y>-36&&p.y<=-36+plan.formationHeight)return block(plan.formation);return block('minecraft:air');},spawnEntity(type,at,options){created.push({type,at,options});},setBlockType(...args){writes.push(args)}};player.dimension=d;
 for(let n=0;n<12;n++)assert.equal(spawnWildlife({player,type:`hakkai:foe_5_${n}`,tick:20*n,safe:possibleWildlifeSite,confirm:validWildlifeGround,wideRealmSearch:true,capacity:()=>true}),true,`species ${n}`);
 assert.equal(new Set(created.map(x=>x.type)).size,12);assert.ok(created.every(x=>Math.hypot(x.at.x-player.location.x,x.at.z-player.location.z)>=9));assert.equal(writes.length,0);
 for(const e of created){const path=`addons/hakkai/BehaviorPack/entities/${e.type.slice(7)}.json`,entity=JSON.parse(fs.readFileSync(path,'utf8'))['minecraft:entity'];assert.ok(entity.components['minecraft:type_family'].family.includes('hakkai_wildlife'));}
});
test('peaceful, mob spawning, occupancy and density policies stay connected to the real wildlife loop',()=>{
 const main=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');const section=main.slice(main.indexOf('function wildlifeTick('),main.indexOf("safeSub('world','after','entityHurt'"));
 for(const text of ['world.gameRules.doMobSpawning','world.getDifficulty()===Difficulty.Peaceful','capacity:','safe:possibleWildlifeSite','confirm:validWildlifeGround','protectedIndustry','pickTimedRealmWildlife'])assert.ok(section.includes(text),text);
});
