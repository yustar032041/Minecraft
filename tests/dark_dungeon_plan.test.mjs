import test from 'node:test';
import assert from 'node:assert/strict';
import {darkDungeonColumn, DARK_DUNGEON_FLOOR, DARK_DUNGEON_CEILING} from '../Hakkai_v7.1.0/BehaviorPack/scripts/dark_dungeon_plan.js';

const hash=(x,z,r,salt)=>{let h=(Math.imul(x,0x9e3779b1)^Math.imul(z,0x85ebca6b)^salt)>>>0;h=Math.imul(h^(h>>>16),0x7feb352d)>>>0;return h/4294967295;};
test('a broad continuous cavern spans the spaces that used to be solid walls, across chunk and sector boundaries',()=>{
 assert.equal(DARK_DUNGEON_FLOOR,-36);assert.ok(DARK_DUNGEON_CEILING-DARK_DUNGEON_FLOOR>=12);
 for(let cx=-4;cx<=4;cx++)for(let cz=-4;cz<=4;cz++){
  const x=cx*64,z=cz*64;
  for(let n=0;n<=64;n++)for(const offset of [-3,-2,-1,0,1,2,3]){
   for(const [xx,zz] of [[x+n,z+offset],[x+offset,z+n]]){const p=darkDungeonColumn(xx,zz,hash);assert.equal(p.inside,true);assert.equal(p.formationHeight,0);assert.ok(p.ceilingY-DARK_DUNGEON_FLOOR>=9);}
  }
  assert.equal(darkDungeonColumn(x+7,z+7,hash).formationHeight,0);
  assert.equal(darkDungeonColumn(x+12,z+12,hash).inside,true);
  assert.equal(darkDungeonColumn(x,z,hash).floor,'minecraft:lodestone');
 }
});
test('seeded formations, lighting and undulating roofs are deterministic, varied and avoid the battle waypoint',()=>{
 const heights=new Set(),floors=new Set(),roof=new Set();let obstacles=0,lights=0;
 for(let x=-128;x<128;x++)for(let z=-128;z<128;z++){
  const p=darkDungeonColumn(x,z,hash);roof.add(p.ceilingY);floors.add(p.floor);heights.add(p.formationHeight);
  if(p.formationHeight)obstacles++;if(p.floor==='hakkai:glow_moss')lights++;
  assert.ok(p.ceilingY-DARK_DUNGEON_FLOOR>=9);assert.ok(p.formationHeight<p.ceilingY-DARK_DUNGEON_FLOOR);
 }
 assert.ok(obstacles>100);assert.ok(lights>100);assert.ok(heights.size>3);assert.ok(roof.size>5);assert.ok(floors.size>4);
 for(const [x,z] of [[0,0],[-64,64],[16,0],[0,-16],[-17,-19]])assert.deepEqual(darkDungeonColumn(x,z,hash),darkDungeonColumn(x,z,hash));
 assert.notEqual(darkDungeonColumn(1,1,()=>0).floor,darkDungeonColumn(1,1,()=>.9).floor);
 assert.equal(darkDungeonColumn(4,4,hash).floor,'hakkai:glow_moss');assert.equal(darkDungeonColumn(NaN,0,hash),undefined);
});
test('three distinct seeded landmarks keep their central marker and walkable approach',async()=>{
 const {DARK_LANDMARK_TYPES}=await import('../Hakkai_v7.1.0/BehaviorPack/scripts/dark_dungeon_plan.js');
 for(let v=0;v<3;v++){
  const h=()=>v/3+.01,center=darkDungeonColumn(18,18,h);assert.equal(center.landmark,true);assert.equal(center.floor,DARK_LANDMARK_TYPES[v]);assert.equal(center.formationHeight,0);
  for(let x=15;x<=21;x++)for(let z=15;z<=21;z++)assert.equal(darkDungeonColumn(x,z,h).formationHeight,0);
  assert.ok(darkDungeonColumn(14,14,h).formationHeight>=3);
  assert.equal(darkDungeonColumn(-46,-46,h).floor,DARK_LANDMARK_TYPES[v]);
 }
});
test('surface switchbacks cross chunk seams and descend one block at a time into the cavern',async()=>{
 const {DARK_ENTRANCE_PATH,darkEntranceColumn}=await import('../Hakkai_v7.1.0/BehaviorPack/scripts/dark_dungeon_plan.js');assert.ok(DARK_ENTRANCE_PATH.length>200);
 for(const [ox,oz] of [[0,0],[-64,128],[1600,1600]])for(const top of [48,76,145]){
  let previous;
  for(const [i,cell] of DARK_ENTRANCE_PATH.entries()){
   const x=ox+cell.x,z=oz+cell.z,p=darkEntranceColumn(x,z,()=>top);assert.equal(p.index,i);assert.ok(p.y>=-36&&p.y<=top);
   if(previous){assert.equal(Math.abs(x-previous.x)+Math.abs(z-previous.z),1);assert.ok(previous.y-p.y>=0&&previous.y-p.y<=1);}previous={x,z,y:p.y};
  }
  assert.equal(previous.y,-36);assert.equal(DARK_ENTRANCE_PATH.at(-1).z,0);
  assert.equal(darkEntranceColumn(ox+18,oz+18,()=>top),undefined);
  assert.equal(darkEntranceColumn(ox,oz,()=>top),undefined);
 }
 assert.equal(darkEntranceColumn(2,-29,()=>200),undefined);assert.equal(darkEntranceColumn(NaN,0,()=>76),undefined);
});
test('marked hazards are deterministic, off the paths and leave a clear warning area',()=>{
 for(const [ox,oz] of [[0,0],[-64,128],[1600,-1600]]){
  const h=()=>.9,center=darkDungeonColumn(ox-12,oz+12,h);assert.equal(center.hazard,true);assert.equal(center.floor,'minecraft:crying_obsidian');
  for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){const q=darkDungeonColumn(ox-12+dx,oz+12+dz,h);assert.equal(q.formationHeight,0);assert.notEqual(q.floor,'minecraft:lodestone');}
  assert.equal(darkDungeonColumn(ox-12,oz+12,()=>.1).hazard,false);assert.notEqual(darkDungeonColumn(ox-12,oz+12,()=>.1).floor,'minecraft:crying_obsidian');
 }
});
