import test from 'node:test';
import assert from 'node:assert/strict';
import {darkDungeonColumn, DARK_DUNGEON_FLOOR, DARK_DUNGEON_CEILING} from '../Hakkai_v7.1.0/BehaviorPack/scripts/dark_dungeon_plan.js';

const hash=(x,z)=>(((x*13+z*7)%100)+100)%100/100;
test('dark dungeon rooms and cross-chunk corridors use global coordinates',()=>{
 assert.equal(DARK_DUNGEON_FLOOR,-36);
 assert.equal(DARK_DUNGEON_CEILING-DARK_DUNGEON_FLOOR,6);
 for(let cx=-20;cx<=20;cx++)for(let cz=-20;cz<=20;cz++){
  const x=cx*64,z=cz*64;
  for(let n=0;n<=64;n++)for(const offset of [-2,-1,0,1,2]){
   assert.equal(darkDungeonColumn(x+n,z+offset,hash)?.inside,true);
   assert.equal(darkDungeonColumn(x+offset,z+n,hash)?.inside,true);
  }
  assert.equal(darkDungeonColumn(x+6,z+6,hash).inside,true);
  assert.equal(darkDungeonColumn(x+7,z+7,hash).inside,false);
  assert.equal(darkDungeonColumn(x+12,z+12,hash),undefined);
 }
});
test('plans are repeatable, seeded, and have lights without passage obstructions',()=>{
 for(const [x,z] of [[0,0],[-64,64],[16,0],[0,-16]]){
  assert.deepEqual(darkDungeonColumn(x,z,hash),darkDungeonColumn(x,z,hash));
 }
 assert.notEqual(darkDungeonColumn(1,1,()=>0).floor,darkDungeonColumn(1,1,()=>.9).floor);
 assert.equal(darkDungeonColumn(0,0,hash).floor,'minecraft:lodestone');
 assert.equal(darkDungeonColumn(4,4,hash).floor,'hakkai:glow_moss');
 assert.equal(darkDungeonColumn(NaN,0,hash),undefined);
});
