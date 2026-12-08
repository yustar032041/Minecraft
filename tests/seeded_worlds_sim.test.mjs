// Run with: node --experimental-loader ./tests/minecraft_stub_loader.mjs --experimental-default-type=module tests/seeded_worlds_sim.test.mjs
// This simulates the minimal block API, not Bedrock import, rendering or physics.
import assert from 'node:assert/strict';
import {seedFunctions} from './seed_terrain_helpers.mjs';
import {extraBiomeAt,newerBiomeAt,grandBiomeAt,wildBiomeAt,vistaBiomeAt,vistaGuard} from '../addons/hakkai/BehaviorPack/scripts/extra_biomes.js';
// 模擬の生成器は名所なし（places=[]）で作るので、絶景の地形帯の禁止区域も名所なしで計算する。
const VG=vistaGuard([]);
import {streamPlan} from '../addons/hakkai/BehaviorPack/scripts/terrain_streams.js';
import {biomes,families} from '../addons/hakkai/BehaviorPack/scripts/data.js';
import { setupSeededWorlds } from '../addons/hakkai/BehaviorPack/scripts/seeded_worlds.js';
const key=(x,y,z)=>`${x},${y},${z}`;
class FakeDimension{
 constructor(realm,cx,cz){this.id=`hakkai:realm_${realm}`;this.cx=cx;this.cz=cz;this.blocks=new Map();this.writes=[];this.inventories=new Map();this.spawned=[];}
 getEntities(){return [];}
 spawnEntity(type,at){this.spawned.push({type,at});}
 isChunkLoaded(p){return Math.floor(p.x/16)===this.cx&&Math.floor(p.z/16)===this.cz;}
 getPlayers(){return this.players??[];}
 getBlock(p){
  const k=key(p.x,p.y,p.z),type=this.blocks.get(k)??'minecraft:air';
  return {typeId:type,isAir:type==='minecraft:air',...(this.noSolid?{}:{isSolid:type!=='minecraft:air'&&type!=='minecraft:water'}),isLiquid:type==='minecraft:water',isWaterlogged:false,
   isLiquidBlocking:liquid=>{assert.equal(liquid,'Water');return type!=='minecraft:air'&&type!=='minecraft:water';},
   getComponent:(name)=>{if(type!=='minecraft:barrel'||name!=='minecraft:inventory')return undefined;
    if(!this.inventories.has(k))this.inventories.set(k,new Map());const items=this.inventories.get(k);
    return {container:{setItem:(slot,item)=>items.set(slot,item)}};}};
 }

 containsBlock(volume){
  const {from:a,to:b}=volume;
  for(const [k,type] of this.blocks){
   if(type==='minecraft:air')continue;
   const [x,y,z]=k.split(',').map(Number);
   if(x>=a.x&&x<=b.x&&y>=a.y&&y<=b.y&&z>=a.z&&z<=b.z)return true;
  }
  return false;
 }
 setBlockType(p,type){
  assert.ok(p.x>=this.cx*16&&p.x<this.cx*16+16,`out of chunk x ${JSON.stringify(p)}`);
  assert.ok(p.z>=this.cz*16&&p.z<this.cz*16+16,`out of chunk z ${JSON.stringify(p)}`);
  assert.ok(p.y>=(this.id==='hakkai:realm_6'?40:-64)&&p.y<=152,`out of envelope y ${JSON.stringify(p)}`);
  this.writes.push({x:p.x,y:p.y,z:p.z,type});this.blocks.set(key(p.x,p.y,p.z),type);
 }
 setBlockPermutation(p,perm){this.setBlockType(p,perm.type);}
 fillBlocks(v,type,options){
  const only=options?.blockFilter?.includeTypes;
  for(let x=v.from.x;x<=v.to.x;x++)for(let y=v.from.y;y<=v.to.y;y++)for(let z=v.from.z;z<=v.to.z;z++)
   if(!only||only.includes(this.blocks.get(key(x,y,z))??'minecraft:air'))this.setBlockType({x,y,z},type);
 }
}
function fixture(realm,cx,cz,places=[],buildSite,catalog){
 const dimension=new FakeDimension(realm,cx,cz),props=new Map();
 const player={id:'player',dimension,location:{x:cx*16+8,y:210,z:cz*16+8},sendMessage(){}};
 const world={seed:731,gameRules:{doMobSpawning:true},getAllPlayers:()=>[player],getDynamicProperty:k=>props.get(k.replace(/^hakkai:/,''))};let job;
 const system={currentTick:20,runJob(generator){assert.equal(job,undefined);job=generator;}};
 const num=(entity,key,or=0)=>props.get(key)??or;
 const property=(entity,key,value)=>props.set(key,value);
 const reports=[];
 const generator=setupSeededWorlds({ns:'hakkai:',world,system,num,property,report:(...x)=>reports.push(x),places,biomes:catalog?.biomes??{},families:catalog?.families??{},buildSite});
 const run=()=>{while(job&&!job.next().done){}job=undefined;};
 const step=n=>{for(let i=0;i<n;i++){assert.ok(job);assert.equal(job.next().done,false);}};
 return {dimension,props,player,world,system,generator,reports,run,step,job:()=>job};
}
for(let realm=0;realm<8;realm++){
 const f=fixture(realm,100,100);f.generator.tick(f.player,20);assert.ok(f.job());f.run();
 assert.equal(f.props.get(`seed_land_${realm}_100_100_v1`),1);
 assert.equal(f.reports.length,0);
 // Expanded cave voids intentionally reduce rock writes, especially in a
 // chunk intersecting a junction; still require substantial solid terrain.
 if(realm!==6)assert.ok(f.dimension.writes.length>2000,`not enough ground in realm ${realm}`);
 const prev=f.dimension.writes.length;f.system.currentTick=41;f.generator.tick(f.player,41);
 assert.equal(f.job(),undefined);assert.equal(f.dimension.writes.length,prev);
}
// A pre-existing block no longer leaves the chunk void (v7.2.3): the chunk is
// generated, that block is kept and its column is filled only into air.
{
 const f=fixture(0,100,100);f.dimension.blocks.set(key(1605,80,1605),'minecraft:diamond_block');
 f.generator.tick(f.player,20);f.run();assert.ok(f.dimension.writes.length>2000);
 assert.equal(f.dimension.getBlock({x:1605,y:80,z:1605}).typeId,'minecraft:diamond_block');
 assert.equal(f.props.has('seed_land_0_100_100_skip_v2'),false);
 assert.equal(f.props.get('seed_land_0_100_100_v1'),1);assert.equal(f.props.get('seed_deep_0_100_100_v1'),1);
 assert.ok(f.dimension.writes.some(w=>w.x===1605&&w.z===1605&&w.y<80),'the column under the block is solid');
}
// A player building after the initial scan is protected when its column is reached.
{
 const f=fixture(0,100,100);f.generator.tick(f.player,20);f.step(10);
 const pos={x:1602,y:88,z:1605};f.dimension.blocks.set(key(pos.x,pos.y,pos.z),'minecraft:diamond_block');
 f.run();assert.equal(f.dimension.getBlock(pos).typeId,'minecraft:diamond_block');
 assert.equal(f.props.get('seed_land_0_100_100_v1'),1,'the rest of the chunk is still generated');
 assert.equal(f.reports.length,0);
}
// The old deep landmark was centred on the chunk boundary; no write may
// touch the neighbouring chunk, even with a neighbouring player's build.
{
 const f=fixture(0,34,-10);const adjacent=key(543,100,-160);f.dimension.blocks.set(adjacent,'minecraft:diamond_block');
 f.generator.tick(f.player,20);f.run();assert.equal(f.dimension.blocks.get(adjacent),'minecraft:diamond_block');
 assert.equal(f.props.get('seed_land_0_34_-10_v1'),1);assert.equal(f.reports.length,0);
}
// Avoid generating solid rock around a player who enters the current column.
{
 const f=fixture(0,100,100);f.generator.tick(f.player,20);f.step(10);
 f.dimension.players=[{location:{x:1600.5,y:f.generator.surfaceHeight(0,1600,1610)-2,z:1610.5}}];
 const feet=f.dimension.players[0].location.y;
 f.run();assert.equal(f.props.get('seed_land_0_100_100_v1'),1);
 assert.equal(f.dimension.writes.some(w=>w.x===1600&&w.z===1610&&w.y>=Math.floor(feet)-1&&w.y<=Math.floor(feet+1.8)),false,'the player body stays free');
 assert.ok(f.dimension.writes.some(w=>w.x===1600&&w.z===1610&&w.y<Math.floor(feet)-1),'but the ground under them is made');
}
// Previously completed chunks are never rebuilt, even when their data differs.
{
 const f=fixture(0,100,100);f.props.set('seed_land_0_100_100_v1',1);f.props.set('seed_deep_0_100_100_v1',1);
 f.dimension.blocks.set(key(1602,86,1602),'minecraft:diamond_block');
 f.generator.tick(f.player,20);assert.equal(f.job(),undefined);assert.equal(f.dimension.writes.length,0);
}
// A relic site whose columns were skipped by an older version (a player stood
// there) is finished later, only into air: the hollow relic gets its blocks.
{
 const probe=fixture(0,0,0);const c=probe.generator.monuments.within(0,-2400,-2400,2400,2400).find(m=>m.kind==='relic'&&probe.generator.canGenerate(0,m.x,m.z));
 assert.ok(c,'a generatable relic');
 const cx=Math.floor(c.x/16),cz=Math.floor(c.z/16);
 const f=fixture(0,cx,cz);f.props.set(`seed_land_0_${cx}_${cz}_v1`,1);f.props.set(`seed_deep_0_${cx}_${cz}_v1`,1);
 const top=f.generator.surfaceHeight(0,cx*16+3,cz*16+3),kept=key(cx*16+3,top+1,cz*16+3);f.dimension.blocks.set(kept,'minecraft:diamond_block');
 f.generator.tick(f.player,20);assert.ok(f.job(),'relic chunk is revisited');f.run();
 assert.ok(f.dimension.writes.length>50,'relic blocks written');assert.equal(f.dimension.blocks.get(kept),'minecraft:diamond_block');
 assert.equal(f.props.get(`seed_mon_0_${cx}_${cz}_v1`),1);
 f.system.currentTick=41;f.generator.tick(f.player,41);assert.equal(f.job(),undefined,'only once');
}
// v7.2.12: the great gates are gone, so an old gate place is never revisited.
{
 const probe=fixture(0,0,0);const g=probe.generator.monuments.gate(0);
 const cx=Math.floor(g.x/16),cz=Math.floor(g.z/16);
 const f=fixture(0,cx,cz);f.props.set(`seed_land_0_${cx}_${cz}_v1`,1);f.props.set(`seed_deep_0_${cx}_${cz}_v1`,1);
 f.generator.tick(f.player,20);assert.equal(f.job(),undefined,'no gate to finish');assert.equal(f.dimension.writes.length,0);
}
// Chunks finished by an older version get only the deep underground, once:
// written into air below the old terrain, never replacing anything else.
{
 const f=fixture(0,100,100);f.props.set('seed_land_0_100_100_v1',1);
 const old=key(1602,60,1602);f.dimension.blocks.set(old,'minecraft:diamond_block');
 f.generator.tick(f.player,20);assert.ok(f.job());f.run();
 assert.equal(f.dimension.blocks.get(old),'minecraft:diamond_block');
 assert.equal(f.props.get('seed_deep_0_100_100_v1'),1);
 assert.ok(f.dimension.writes.some(w=>w.y<0),'deep layers added');
 assert.ok(f.dimension.writes.every(w=>w.y<70),'old terrain above is untouched');
 const n=f.dimension.writes.length;f.system.currentTick=41;f.generator.tick(f.player,41);assert.equal(f.job(),undefined);assert.equal(f.dimension.writes.length,n);
}
// An interrupted job resumes on retry without overwriting its own partial
// chunk: written columns are only completed into air.
{
 const f=fixture(1,100,100);f.generator.tick(f.player,20);f.step(12);
 const original=f.dimension.setBlockType.bind(f.dimension);let fail=true;
 f.dimension.setBlockType=(p,type)=>{if(fail){fail=false;throw Error('simulated unload');}return original(p,type);};
 f.run();assert.equal(f.reports.length,1);assert.equal(f.props.has('seed_land_1_100_100_v1'),false);
 const partial=f.dimension.writes.length;assert.ok(partial>0);
 const before=new Map(f.dimension.blocks);
 f.system.currentTick=241;f.generator.tick(f.player,241);assert.ok(f.job());f.run();
 for(const [k,type] of before)if(type!=='minecraft:air')assert.equal(f.dimension.blocks.get(k),type,`kept ${k}`);
 assert.ok(f.dimension.writes.length>partial);assert.equal(f.props.get('seed_land_1_100_100_v1'),1);
}
// The old central connection stays reserved. New frontier chunks can generate.
for(const [cx,cz] of [[2,0]]){
 const f=fixture(0,cx,cz);f.generator.tick(f.player,20);assert.equal(f.job(),undefined);
}
// Find a naturally planned pond, then check that the water is enclosed and
// that a late player placement cancels water rather than being replaced.
{
 let found;
 for(let cx=100;cx<160&&!found;cx++){
  const f=fixture(0,cx,100);f.dimension.noSolid=true;f.generator.tick(f.player,20);f.run();
  const water=f.dimension.writes.filter(w=>w.type==='minecraft:water');
  if(water.length)found={f,water,cx};
 }
 assert.ok(found,'expected at least one bounded pond in sampled chunks');
 const {f,water,cx}=found;
 for(const cell of water){
  const below=f.dimension.getBlock({x:cell.x,y:cell.y-1,z:cell.z});
  assert.ok(below.isLiquidBlocking('Water')||below.typeId==='minecraft:water','no unsupported water');
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const side=f.dimension.getBlock({x:cell.x+dx,y:cell.y,z:cell.z+dz});
   assert.ok(side.isLiquidBlocking('Water')||side.typeId==='minecraft:water','pond wall contains fluid');
  }
 }
 const test=fixture(0,cx,100);test.generator.tick(test.player,20);test.step(256);
 const pos=water[0];test.dimension.blocks.set(key(pos.x,pos.y,pos.z),'minecraft:diamond_block');
 test.run();assert.equal(test.dimension.getBlock(pos).typeId,'minecraft:diamond_block');
 // Ponds cancel entirely; realm water skips that column and dams around it.
 // Either way every placed water block stays enclosed.
 for(const cell of test.dimension.writes.filter(w=>w.type==='minecraft:water')){
  assert.ok(!(cell.x===pos.x&&cell.z===pos.z),'no water in the modified column');
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){const side=test.dimension.getBlock({x:cell.x+dx,y:cell.y,z:cell.z+dz});assert.ok(side.typeId!=='minecraft:air','water stays enclosed');}
 }
 assert.equal(test.props.get(`seed_land_0_${cx}_100_v1`),1);
}
// A naturally selected ruin can contain finite survival supplies. A player
// object placed at the same destination before decoration must not be replaced.
{
 let found;
 for(let cx=101;cx<145&&!found;cx++){
  const f=fixture(0,cx,110);f.generator.tick(f.player,20);f.run();
  const barrel=f.dimension.writes.find(w=>w.type==='minecraft:barrel');
  if(barrel)found={f,barrel,cx};
 }
 assert.ok(found,'expected a supply ruin in sampled chunks');
 const {f,barrel,cx}=found,items=f.dimension.inventories.get(key(barrel.x,barrel.y,barrel.z));
 assert.ok(items?.get(0)?.typeId.startsWith('hakkai:shard_'));assert.equal(items.get(1)?.typeId,'minecraft:bread');
 const test=fixture(0,cx,110);test.generator.tick(test.player,20);test.step(256);
 test.dimension.blocks.set(key(barrel.x,barrel.y,barrel.z),'minecraft:diamond_block');
 test.run();assert.equal(test.dimension.getBlock(barrel).typeId,'minecraft:diamond_block');
 assert.equal(test.dimension.writes.some(w=>w.type==='minecraft:barrel'),false);
}
// A fresh grove grows bamboo on its own grass; no late player block at a
// candidate position may be overwritten. This mock does not model block ticks.
{
 let found;
 for(let cx=100;cx<125&&!found;cx++){
  const f=fixture(7,cx,110);f.generator.tick(f.player,20);f.run();
  const bamboo=f.dimension.writes.filter(w=>w.type==='minecraft:bamboo');
  if(bamboo.length)found={f,bamboo,cx};
 }
 assert.ok(found,'expected a bamboo grove in sampled chunks');
 const {f,bamboo,cx}=found;
 // Old completed chunks do not gain a fictitious grove flag on upgrade.
 const old=fixture(7,cx,110);old.props.set(`seed_land_7_${cx}_110_v1`,1);
 assert.equal(old.generator.isMoonGrove(bamboo[0]),false);
 const plant=bamboo[0];assert.equal(f.dimension.getBlock({x:plant.x,y:plant.y-1,z:plant.z}).typeId,'minecraft:grass_block');
 assert.equal(f.generator.isMoonGrove(plant),true);
 const test=fixture(7,cx,110);test.generator.tick(test.player,20);test.step(256);
 test.dimension.blocks.set(key(plant.x,plant.y,plant.z),'minecraft:diamond_block');
 test.run();assert.equal(test.dimension.getBlock(plant).typeId,'minecraft:diamond_block');
 assert.ok(!test.dimension.writes.some(w=>w.x===plant.x&&w.y===plant.y&&w.z===plant.z&&w.type==='minecraft:bamboo'));
}
console.log('Simulated terrain jobs: 8 realms, pre-existing/mid-job protection, chunk bounds and completion markers OK');

// A real seeded grove candidate can produce the shrine without allowing bamboo
// in its 9x9 footprint. This checks integration, not engine block physics.
{
 const f=fixture(7,91,121);f.generator.tick(f.player,20);f.run();
 assert.equal(f.props.get('seed_land_7_91_121_v1'),1);
 assert.equal(f.dimension.spawned.filter(e=>e.type==='hakkai:fushi_chief').length,1);
 const centre=f.dimension.spawned[0].at;
 assert.equal(f.generator.isMoonGrove(centre),true);
 assert.ok(f.dimension.writes.some(w=>w.type==='hakkai:timeglass'&&Math.abs(w.x-centre.x)<5));
 assert.ok(f.dimension.writes.filter(w=>w.type==='minecraft:bamboo').every(w=>Math.abs(w.x-(91*16+8))>4||Math.abs(w.z-(121*16+8))>4));
 assert.equal(f.reports.length,0);
}
console.log('Seeded moon shrine: real seed candidate, chief, grove flag and bamboo exclusion (mocked)');

// Site 29 straddles this chunk: it must be generated before surrounding
// terrain, then existing structure columns must never be overwritten.
{
 const site={id:29,dim:0,x:224,z:128,size:51},keyDone='seed_land_0_12_6_v1';
 let f=fixture(0,12,6,[site]);f.generator.tick(f.player,20);assert.equal(f.job(),undefined,'unbuilt site keeps entire border chunk reserved');
 f=fixture(0,12,6,[site]);f.props.set('built_29',1);f.props.set('natural_join_29_v1',1);
 const existing=key(200,87,104);f.dimension.blocks.set(existing,'minecraft:diamond_block');f.generator.tick(f.player,20);assert.ok(f.job());f.run();
 assert.equal(f.props.get(keyDone),1);assert.equal(f.dimension.blocks.get(existing),'minecraft:diamond_block');
 assert.equal(f.dimension.writes.some(w=>w.x===200&&w.z===104),false,'entire occupied column preserved');
 assert.ok(f.dimension.writes.some(w=>w.x<199),'terrain reaches outside site');
 assert.ok(f.dimension.writes.some(w=>w.x>=199&&w.z>=103),'fresh site receives only empty connecting columns');
 assert.ok(f.dimension.writes.filter(w=>w.x===199&&w.z===103).some(w=>w.y===87),'site join meets nominal elevation');
 // Legacy structures have no join marker: even empty columns remain untouched.
 f=fixture(0,12,6,[site]);f.props.set('built_29',1);f.generator.tick(f.player,20);f.run();
 assert.ok(f.dimension.writes.length>0);assert.equal(f.dimension.writes.some(w=>w.x>=199&&w.z>=103),false,'old site remains unchanged');
 // An exterior build no longer aborts the chunk: that block is kept.
 f=fixture(0,12,6,[site]);f.props.set('built_29',1);f.props.set('natural_join_29_v1',1);f.dimension.blocks.set(key(194,90,98),'minecraft:diamond_block');
 f.generator.tick(f.player,20);f.run();assert.ok(f.dimension.writes.length>0);assert.equal(f.dimension.blocks.get(key(194,90,98)),'minecraft:diamond_block');assert.equal(f.props.get('seed_land_0_12_6_v1'),1);
 // A player may place a block after the initial scan: a site column is
 // skipped, while a late block outside the site aborts the rest of the chunk.
 f=fixture(0,12,6,[site]);f.props.set('built_29',1);f.props.set('natural_join_29_v1',1);f.generator.tick(f.player,20);f.step(1);
 const late=key(207,87,110);f.dimension.blocks.set(late,'minecraft:diamond_block');f.run();assert.equal(f.dimension.blocks.get(late),'minecraft:diamond_block');assert.equal(f.dimension.writes.some(w=>w.x===207&&w.z===110),false);
 f=fixture(0,12,6,[site]);f.props.set('built_29',1);f.props.set('natural_join_29_v1',1);f.generator.tick(f.player,20);f.step(1);
 const lateOuter=key(198,90,110);f.dimension.blocks.set(lateOuter,'minecraft:diamond_block');f.run();assert.equal(f.dimension.blocks.get(lateOuter),'minecraft:diamond_block');assert.equal(f.props.get('seed_land_0_12_6_v1'),1);
 // Previous bulk frontier generation is reserved for compatibility.
 f=fixture(0,18,0);f.props.set('frontier_land_0_prepared_v1',1);f.generator.tick(f.player,20);assert.equal(f.job(),undefined);
 f=fixture(0,18,0);f.generator.tick(f.player,20);assert.ok(f.job(),'new frontier belongs to seed generator');f.run();assert.equal(f.props.get('seed_land_0_18_0_v1'),1);
}
console.log('Natural site chunk joins, protected old structures, collisions and frontier migration (mocked)');

// Viewport scanning schedules a site before any of its reserved terrain chunks,
// deduplicates in-flight jobs, and never places a structure around a player.
{
 let resolveSite,calls=0;
 const site={id:29,dim:0,x:200,z:168,size:45};
 const f=fixture(0,10,10,[site],()=>{calls++;return new Promise(resolve=>{resolveSite=resolve;});});
 f.dimension.players=[f.player];f.generator.tick(f.player,20);await Promise.resolve();assert.equal(calls,1);
 f.system.currentTick=41;f.generator.tick(f.player,41);await Promise.resolve();assert.equal(calls,1);
 if(f.job())f.run();resolveSite();await new Promise(resolve=>setTimeout(resolve,0));
 f.system.currentTick=1300;f.player.location.x=200;f.generator.tick(f.player,1300);await Promise.resolve();assert.equal(calls,1,'player in footprint defers placement');
}
console.log('seeded viewport site scheduling and player/in-flight protection (mocked)');

// Legacy central connection remains reserved, but a relocated site must not
// prevent the new chunk generator from filling the old connection forever.
{
 let f=fixture(1,2,0);f.generator.tick(f.player,20);assert.ok(f.job());f.run();
 f=fixture(1,2,0);f.props.set('built_20',1);f.generator.tick(f.player,20);assert.equal(f.job(),undefined);
 f=fixture(1,2,0);f.props.set('built_20',1);f.props.set('natural_site_plan_20_v2','{"x":-400,"z":600}');f.generator.tick(f.player,20);assert.ok(f.job());f.run();
 f=fixture(1,2,0);f.props.set('forest_terrain_v1',1);f.generator.tick(f.player,20);assert.equal(f.job(),undefined);
}
console.log('legacy central terrain and relocated-site migration (mocked)');
// A new sky-site branch produces a walkable-width strip in an otherwise
// normal chunk. The same chunk still refuses to touch existing builds.
{
 const site={id:43,dim:6,x:350,z:120,size:51};
 let f=fixture(6,25,7,[site]);f.props.set('built_43',1);f.props.set('natural_join_43_v1',1);
 f.generator.tick(f.player,20);assert.ok(f.job());f.run();
 for(let z=118;z<=122;z++){
  const road=f.dimension.writes.filter(w=>w.x===400&&w.z===z&&w.type==='minecraft:grass_block');
  // Top palette varies by biome; the topmost solid column itself is decisive.
  const column=f.dimension.writes.filter(w=>w.x===400&&w.z===z);assert.ok(column.length,`cloud-route gap at z=${z}`);
  const top=Math.max(...column.map(w=>w.y));assert.ok(top>=87);void road;
  for(let y=top+1;y<=top+3;y++)assert.equal(f.dimension.getBlock({x:400,y,z}).isAir,true,'no decoration in road headroom');
 }
 f=fixture(6,25,7,[site]);f.props.set('built_43',1);f.props.set('natural_join_43_v1',1);
 f.dimension.blocks.set(key(400,90,120),'minecraft:diamond_block');f.generator.tick(f.player,20);f.run();
 assert.ok(f.dimension.writes.length>0);assert.equal(f.dimension.blocks.get(key(400,90,120)),'minecraft:diamond_block');
}
console.log('Sky site route generation and pre-existing block protection (mocked)');
// Find a real seeded candidate among the new larger buildings, then place a
// player block after the 256 terrain columns but before decorations. The
// entire building must be abandoned rather than overwriting that block.
{
 let seedHash=2166136261;for(const c of '731')seedHash=Math.imul(seedHash^c.charCodeAt(0),16777619)>>>0;
 function hash(x,z,r,salt=0){
  let h=(seedHash^Math.imul(x|0,0x9e3779b1)^Math.imul(z|0,0x85ebca6b)^Math.imul(r+1,0xc2b2ae35)^salt)>>>0;
  h=Math.imul(h^(h>>>16),0x7feb352d)>>>0;h=Math.imul(h^(h>>>15),0x846ca68b)>>>0;return ((h^(h>>>16))>>>0)/4294967295;
 }
 let found;
 for(let cx=100;cx<260&&!found;cx++){
  const cz=110,r=0,variant=Math.min(9,Math.floor(hash(cx,cz,r,733)*10));
  if(hash(cx,cz,r,701)>=.32||variant<6)continue;
  const f=fixture(r,cx,cz);f.generator.tick(f.player,20);f.run();
  const barrel=f.dimension.writes.find(w=>w.type==='minecraft:barrel');if(barrel)found={cx,cz,barrel};
 }
 assert.ok(found,'a new building can be placed on a real seeded chunk');
 const {cx,cz,barrel}=found,f=fixture(0,cx,cz);f.generator.tick(f.player,20);f.step(256);
 f.dimension.blocks.set(key(barrel.x,barrel.y,barrel.z),'minecraft:diamond_block');f.run();
 assert.equal(f.dimension.getBlock(barrel).typeId,'minecraft:diamond_block');
 assert.equal(f.dimension.writes.some(w=>w.type==='minecraft:barrel'),false);
 assert.equal(f.reports.length,0);
}
console.log('New seeded building placement and late player block protection (mocked)');
// Exercise the actual generator, not just the mathematical valley profile.
// Find a desert chunk whose central columns lie in the seed-dependent channel.
{
 const {valleyProfile}=await import('../addons/hakkai/BehaviorPack/scripts/terrain_valleys.js');
 let seedHash=2166136261;for(const c of '731')seedHash=Math.imul(seedHash^c.charCodeAt(0),16777619)>>>0;
 const hash=(x,z,r,salt=0)=>{let h=(seedHash^Math.imul(x|0,0x9e3779b1)^Math.imul(z|0,0x85ebca6b)^Math.imul(r+1,0xc2b2ae35)^salt)>>>0;h=Math.imul(h^(h>>>16),0x7feb352d)>>>0;h=Math.imul(h^(h>>>15),0x846ca68b)>>>0;return ((h^(h>>>16))>>>0)/4294967295;};
 const noise=(x,z,scale,r,salt)=>{const fx=x/scale,fz=z/scale,x0=Math.floor(fx),z0=Math.floor(fz),s=t=>t*t*(3-2*t),lerp=(a,b,t)=>a+(b-a)*t,tx=s(fx-x0),tz=s(fz-z0);return lerp(lerp(hash(x0,z0,r,salt)*2-1,hash(x0+1,z0,r,salt)*2-1,tx),lerp(hash(x0,z0+1,r,salt)*2-1,hash(x0+1,z0+1,r,salt)*2-1,tx),tz);};
 const x=1608;let cz;for(let z=1600;z<2000;z++)if(valleyProfile(2,x,z,noise).depth>8.8){cz=Math.floor(z/16);break;}assert.notEqual(cz,undefined);
 const f=fixture(2,100,cz);f.generator.tick(f.player,20);f.run();assert.equal(f.reports.length,0);
 let expected=0,found=0;
 for(let xx=1600;xx<1616;xx++)for(let zz=cz*16;zz<cz*16+16;zz++)if(valleyProfile(2,xx,zz,noise).top&&f.generator.surfaceHeight(2,xx,zz)>f.generator.waterLevel(2)+1){expected++;if(f.dimension.writes.some(w=>w.x===xx&&w.z===zz&&w.type==='minecraft:red_sandstone'))found++;}
 // Columns where a river now crosses the wadi are water instead (realm_hydrology).
 assert.ok(expected>50);assert.ok(found>=expected-6,`${found}/${expected}`);assert.equal(f.props.get(`seed_land_2_100_${cz}_v1`),1);
 console.log('Actual seeded desert job produces continuous dry valley bed (mocked)');
}
{
 // Find a fresh chunk with a real, fully contained water stream.
 const {hash,noise,height}=seedFunctions('731');let candidate;
 for(let cx=95;cx<125&&!candidate;cx++)for(let cz=95;cz<125;cz++){const p=streamPlan(0,cx,cz,hash,height,noise);if(p){candidate={cx,cz,p};break;}}
 assert.ok(candidate);const {cx,cz,p}=candidate,f=fixture(0,cx,cz,[],undefined,{biomes,families});f.dimension.noSolid=true;f.generator.tick(f.player,20);f.run();assert.equal(f.reports.length,0);
 for(const cell of p.cells){assert.equal(f.dimension.getBlock({...cell,y:p.floor}).isLiquidBlocking('Water'),true);for(let y=p.floor+1;y<=p.level;y++)assert.equal(f.dimension.getBlock({...cell,y}).typeId,'minecraft:water');}
 for(const cell of p.rim)for(let y=p.floor+1;y<=p.level;y++){const b=f.dimension.getBlock({...cell,y});assert.ok(b.isLiquidBlocking('Water')&&!b.isLiquid,'intact rim');}
 assert.equal(f.props.get(`seed_extra_0_${cx}_${cz}_v1`),1);
 console.log('Actual generated stream contains real water within verified solid banks (mocked)');
}
{
 const {noise}=seedFunctions('731');let candidate;
 for(let cx=100;cx<400&&!candidate;cx++)for(let cz=100;cz<400;cz++){
  const x=cx*16+8,z=cz*16+8,extra=extraBiomeAt(0,x,z,noise);if(extra&&!vistaBiomeAt(0,x,z,noise,VG)&&!grandBiomeAt(0,x,z,noise)&&!wildBiomeAt(0,x,z,noise)&&newerBiomeAt(0,x,z,noise)?.profile.id===extra.profile.id){candidate={cx,cz,x,z,extra};break;}
 }
 assert.ok(candidate);const {cx,cz,x,z,extra}=candidate,old=fixture(0,cx,cz,[],undefined,{biomes,families});old.props.set(`seed_land_0_${cx}_${cz}_v1`,1);
 assert.notEqual(old.generator.biomeAt(0,{x,z}).id,extra.profile.id,'existing chunks retain old survey identity');
 const fresh=fixture(0,cx,cz,[],undefined,{biomes,families});fresh.generator.tick(fresh.player,20);fresh.run();assert.equal(fresh.generator.biomeAt(0,{x,z}).id,extra.profile.id);assert.equal(fresh.generator.biomeAt(0,{x,z}).profile.name,extra.profile.name);
 assert.equal(fresh.props.get(`seed_land_0_${cx}_${cz}_v1`),1);assert.equal(fresh.props.get(`seed_extra_0_${cx}_${cz}_v1`),1);
 console.log('New biome survey identity only on freshly finished chunks (mocked)');
}
{
 const {hash,noise,height}=seedFunctions('731');let c;
 for(let cx=95;cx<125&&!c;cx++)for(let cz=95;cz<125;cz++){const p=streamPlan(0,cx,cz,hash,height,noise);if(p){c={cx,cz,p};break;}}
 const f=fixture(0,c.cx,c.cz);f.generator.tick(f.player,20);f.step(256);
 const rim=c.p.rim[0],broken=key(rim.x,c.p.level,rim.z);f.dimension.blocks.set(broken,'minecraft:air');f.run();
 assert.equal(f.dimension.writes.filter(w=>w.type==='minecraft:water').length,0,'broken rim prevents water placement');assert.equal(f.dimension.blocks.get(broken),'minecraft:air');
 console.log('Stream skips water when a bank changes during terrain job (mocked)');
}
{
 const {hash,noise,height}=seedFunctions('731');let c;
 for(let cx=95;cx<125&&!c;cx++)for(let cz=95;cz<125;cz++){const p=streamPlan(0,cx,cz,hash,height,noise);if(p){c={cx,cz,p};break;}}
 const f=fixture(0,c.cx,c.cz),original=f.dimension.setBlockType.bind(f.dimension);let failed=false;
 f.dimension.setBlockType=(p,id)=>{original(p,id);if(id==='minecraft:water'&&!failed){failed=true;throw Error('fluid write failed after mutation');}};
 f.generator.tick(f.player,20);f.run();assert.ok(failed);assert.equal(f.reports.length,1);assert.equal(f.props.has(`seed_land_0_${c.cx}_${c.cz}_v1`),false);
 for(const q of c.p.rim)for(let y=c.p.floor+1;y<=c.p.level;y++)assert.ok(f.dimension.getBlock({...q,y}).isSolid,'partial water stays contained');
 const kept=new Map([...f.dimension.blocks].filter(([,t])=>t!=='minecraft:air'));
 f.system.currentTick=300;f.generator.tick(f.player,300);f.run();
 for(const [k,t] of kept)assert.equal(f.dimension.blocks.get(k),t,'partial chunks are preserved, not overwritten');
 console.log('Interrupted stream write remains within banks and partial chunk is preserved (mocked)');
}

// Existing v1 terrain keeps its original identity, even where the new v2
// profile would now be selected; only freshly generated v2 chunks change.
{
 const {noise}=seedFunctions('731');let pos;
 for(let x=600;x<4000&&!pos;x+=16)for(let z=600;z<4000;z+=16){
  const nx=x+8,nz=z+8,profile=newerBiomeAt(0,nx,nz,noise);
  if(profile?.index===4&&!grandBiomeAt(0,nx,nz,noise)&&!wildBiomeAt(0,nx,nz,noise)&&!vistaBiomeAt(0,nx,nz,noise,VG)){pos={x:nx,z:nz,cx:Math.floor(nx/16),cz:Math.floor(nz/16)};break;}
 }
 assert.ok(pos);const {x,z,cx,cz}=pos;
 const old=fixture(0,cx,cz,[],undefined,{biomes,families});
 old.props.set(`seed_land_0_${cx}_${cz}_v1`,1);old.props.set(`seed_extra_0_${cx}_${cz}_v1`,1);
 assert.equal(old.generator.biomeAt(0,{x,z}).id,extraBiomeAt(0,x,z,noise).profile.id);
 assert.notEqual(old.generator.biomeAt(0,{x,z}).id,newerBiomeAt(0,x,z,noise).profile.id);
 const fresh=fixture(0,cx,cz,[],undefined,{biomes,families});fresh.generator.tick(fresh.player,20);fresh.run();
 assert.equal(fresh.props.get(`seed_extra_0_${cx}_${cz}_v2`),1);
 assert.equal(fresh.generator.biomeAt(0,{x,z}).id,newerBiomeAt(0,x,z,noise).profile.id);
}
// v9.0.0 大建造物と大地形：実際のチャンク生成で、主の立つ場所と宝の樽が書かれる。
{
 const sf=seedFunctions('731',[]);sf.height(0,0,0);
 const c=sf.shape.strongholds.within(0,-1500,-1500,1500,1500)[0];assert.ok(c,'a stronghold');
 const b=sf.shape.strongholds.bossPoint(c),cx=Math.floor(b.x/16),cz=Math.floor(b.z/16);
 const f=fixture(0,cx,cz,[],undefined,{biomes,families});f.generator.tick(f.player,20);f.run();
 assert.notEqual(f.dimension.getBlock({x:b.x,y:b.y-1,z:b.z}).typeId,'minecraft:air',`${c.name} floor`);
 assert.equal(f.dimension.getBlock({x:b.x,y:b.y,z:b.z}).typeId,'minecraft:air',`${c.name} boss feet`);
 assert.ok(f.dimension.writes.some(w=>w.type!=='minecraft:air'&&w.y>c.G),`${c.name} rises above the pad`);
 const m=sf.shape.megaforms.within(0,-2000,-2000,2000,2000).find(q=>q.kind!=='floating');assert.ok(m,'a megaform');
 const q=sf.shape.megaforms.cachePoint(m),mx=Math.floor(q.x/16),mz=Math.floor(q.z/16);
 const g=fixture(0,mx,mz,[],undefined,{biomes,families});g.generator.tick(g.player,20);g.run();
 assert.ok(g.dimension.writes.some(w=>w.x===q.x&&w.z===q.z&&w.type==='minecraft:barrel'),`${m.name} barrel`);
 assert.ok(g.dimension.inventories.size>0,`${m.name} barrel filled`);
 console.log(`Stronghold ${c.name} and megaform ${m.name} written by the chunk job (mocked)`);
}
// v9.0.0 大地の地形帯：v2 で作ったチャンクは前の地形帯のまま、新しいチャンクだけ変わる。
{
 const {noise}=seedFunctions('731');let pos;
 for(let x=600;x<2500&&!pos;x+=16)for(let z=600;z<2500;z+=16){
  const nx=x+8,nz=z+8,g=grandBiomeAt(0,nx,nz,noise);
  if(g&&newerBiomeAt(0,nx,nz,noise)&&g.weight>.9&&!vistaBiomeAt(0,nx,nz,noise,VG)){pos={x:nx,z:nz,cx:Math.floor(nx/16),cz:Math.floor(nz/16)};break;}
 }
 assert.ok(pos);const {x,z,cx,cz}=pos;
 const old=fixture(0,cx,cz,[],undefined,{biomes,families});
 for(const v of ['v1','v2'])old.props.set(`seed_extra_0_${cx}_${cz}_${v}`,1);old.props.set(`seed_land_0_${cx}_${cz}_v1`,1);
 assert.equal(old.generator.biomeAt(0,{x,z}).id,newerBiomeAt(0,x,z,noise).profile.id);
 const fresh=fixture(0,cx,cz,[],undefined,{biomes,families});fresh.generator.tick(fresh.player,20);fresh.run();
 assert.equal(fresh.props.get(`seed_extra_0_${cx}_${cz}_v3`),1);
 assert.equal(fresh.generator.biomeAt(0,{x,z}).id,grandBiomeAt(0,x,z,noise).profile.id);
 console.log('Grand biome identity only on freshly finished v3 chunks (mocked)');
}
// v9.1.0 第二の大地形層・小拠点・秘境の地形帯：実際のチャンク生成で樽が書かれ、v4 の印が付く。
{
 const sf=seedFunctions('731',[]);sf.height(0,0,0);
 const t=sf.shape.terrains.within(0,-2000,-2000,2000,2000).find(q=>q.kind==='lake'||q.kind==='crater'||q.kind==='cavern');assert.ok(t,'a new terrain');
 const q=sf.shape.terrains.cachePoint(t),tx=Math.floor(q.x/16),tz=Math.floor(q.z/16);
 const g=fixture(0,tx,tz,[],undefined,{biomes,families});g.generator.tick(g.player,20);g.run();
 assert.ok(g.dimension.writes.some(w=>w.x===q.x&&w.z===q.z&&w.type==='minecraft:barrel'),`${t.name} barrel`);
 assert.equal(g.props.get(`seed_extra_0_${tx}_${tz}_v4`),1);
 const o=sf.shape.outposts.within(0,-1500,-1500,1500,1500)[0];assert.ok(o,'an outpost');
 const b=sf.shape.outposts.barrelPoints(o)[0],ox=Math.floor(b.x/16),oz=Math.floor(b.z/16);
 const h=fixture(0,ox,oz,[],undefined,{biomes,families});h.generator.tick(h.player,20);h.run();
 assert.ok(h.dimension.writes.some(w=>w.x===b.x&&w.z===b.z&&w.y===b.y&&w.type==='minecraft:barrel'),`${o.name} barrel`);
 assert.ok(h.dimension.inventories.size>0,`${o.name} barrel filled`);
 const {noise}=seedFunctions('731');let pos;
 for(let x=600;x<3000&&!pos;x+=16)for(let z=600;z<3000;z+=16){const nx=x+8,nz=z+8,w=wildBiomeAt(0,nx,nz,noise);if(w&&w.weight>.9&&!grandBiomeAt(0,nx,nz,noise)&&!vistaBiomeAt(0,nx,nz,noise,VG)){pos={x:nx,z:nz,cx:Math.floor(nx/16),cz:Math.floor(nz/16)};break;}}
 assert.ok(pos,'a wild biome');
 const old=fixture(0,pos.cx,pos.cz,[],undefined,{biomes,families});for(const v of ['v1','v2','v3'])old.props.set(`seed_extra_0_${pos.cx}_${pos.cz}_${v}`,1);old.props.set(`seed_land_0_${pos.cx}_${pos.cz}_v1`,1);
 assert.notEqual(old.generator.biomeAt(0,pos).id,wildBiomeAt(0,pos.x,pos.z,noise).profile.id,'v3 chunks keep their old identity');
 const fresh=fixture(0,pos.cx,pos.cz,[],undefined,{biomes,families});fresh.generator.tick(fresh.player,20);fresh.run();
 assert.equal(fresh.generator.biomeAt(0,pos).id,wildBiomeAt(0,pos.x,pos.z,noise).profile.id);
 console.log(`Terrain ${t.name}, outpost ${o.name} and wild biome written by the chunk job (mocked)`);
}
// v10.0.0 絶景の地形帯と超大建造物：新しいチャンクだけ絶景になり（v5 の印）、超大建造物の樽と主の足場が書かれる。
{
 const {noise}=seedFunctions('731');let pos;
 for(let x=1100;x<4000&&!pos;x+=16)for(let z=1100;z<4000;z+=16){const nx=x+8,nz=z+8,v=vistaBiomeAt(0,nx,nz,noise,VG);if(v&&v.weight>.95){pos={x:nx,z:nz,cx:Math.floor(nx/16),cz:Math.floor(nz/16),v};break;}}
 assert.ok(pos,'a vista biome');
 const old=fixture(0,pos.cx,pos.cz,[],undefined,{biomes,families});old.props.set(`seed_land_0_${pos.cx}_${pos.cz}_v1`,1);
 assert.notEqual(old.generator.biomeAt(0,pos).id,pos.v.profile.id,'a region with finished chunks keeps its old identity');
 const fresh=fixture(0,pos.cx,pos.cz,[],undefined,{biomes,families});
 fresh.generator.tick(fresh.player,20);fresh.run();assert.equal(fresh.reports.length,0);
 assert.equal(fresh.props.get(`seed_extra_0_${pos.cx}_${pos.cz}_v5`),1);
 assert.equal(fresh.generator.biomeAt(0,pos).id,pos.v.profile.id,'the region stays a vista region once recorded');
 const sf=seedFunctions('731',[]);sf.height(0,0,0);
 const c=sf.shape.titans.within(0,-3000,-3000,3000,3000)[0];assert.ok(c,'a titan');
 const bp=sf.shape.titans.bossPoint(c),cx=Math.floor(bp.x/16),cz=Math.floor(bp.z/16);
 const f=fixture(0,cx,cz,[],undefined,{biomes,families});f.generator.tick(f.player,20);f.run();assert.equal(f.reports.length,0);
 assert.notEqual(f.dimension.getBlock({x:bp.x,y:bp.y-1,z:bp.z}).typeId,'minecraft:air',`${c.name} floor`);
 assert.equal(f.dimension.getBlock({x:bp.x,y:bp.y,z:bp.z}).typeId,'minecraft:air',`${c.name} boss feet`);
 const b=sf.shape.titans.barrelPoints(c)[0],bx=Math.floor(b.x/16),bz=Math.floor(b.z/16);
 const h=fixture(0,bx,bz,[],undefined,{biomes,families});h.generator.tick(h.player,20);h.run();
 assert.ok(h.dimension.writes.some(w=>w.x===b.x&&w.z===b.z&&w.y===b.y&&w.type==='minecraft:barrel'),`${c.name} barrel`);
 assert.ok(h.dimension.inventories.size>0,`${c.name} barrel filled`);
 console.log(`Vista biome ${pos.v.profile.name} and titan ${c.name} written by the chunk job (mocked)`);
}
// Exercise the actual new large landmark placement on finished terrain in all
// eight realms, not just the pure plans. Try representative seeded candidates.
{
 const {spectaclePlan}=await import('../addons/hakkai/BehaviorPack/scripts/realm_spectacles.js');
 const {darkEntranceColumn}=await import('../addons/hakkai/BehaviorPack/scripts/dark_dungeon_plan.js');
 const {hash,height,noise}=seedFunctions('731');let meadowExample,skyExample;
 for(let realm=0;realm<8;realm++){
  let success,attempts=0;
  for(let cx=100;cx<180&&!success;cx++)for(let cz=100;cz<180&&!success;cz++){
   const plan=spectaclePlan(realm,cx,cz,hash);if(!plan.length)continue;
   if(realm===5&&Array.from({length:256},(_,i)=>darkEntranceColumn(cx*16+Math.floor(i/16),cz*16+i%16,()=>76)).some(Boolean))continue;
   if(realm!==6){const base=height(realm,cx*16+8,cz*16+8);if(base+24>152||plan.some(p=>Math.abs(height(realm,p.x,p.z)-base)>5))continue;}
   if(++attempts>80)break;
   const f=fixture(realm,cx,cz);f.generator.tick(f.player,20);f.run();
   if(f.props.get(`seed_spectacle_${realm}_${cx}_${cz}_v1`))success=f;
  }
  assert.ok(success,`realm ${realm}: real placement after ${attempts} attempts`);
  if(realm===0)meadowExample={cx:success.dimension.cx,cz:success.dimension.cz};
  if(realm===6)skyExample=success;
  assert.equal(success.reports.length,0);
  assert.equal(success.props.get(`seed_land_${realm}_${success.dimension.cx}_${success.dimension.cz}_v1`),1);
 }
 // The sky generator really produces thicker island undersides, rather than
 // just reporting a new plan. Look at contiguous cloudstone, not the labels.
 let deepest=0;
 for(let x=skyExample.dimension.cx*16;x<skyExample.dimension.cx*16+16;x++)for(let z=skyExample.dimension.cz*16;z<skyExample.dimension.cz*16+16;z++){
  let run=0;for(let y=40;y<=145;y++){if(skyExample.dimension.getBlock({x,y,z}).typeId==='hakkai:cloudstone')deepest=Math.max(deepest,++run);else run=0;}
 }
 assert.ok(deepest>8,`deeper floating-island underside ${deepest}`);
 // Find a real suspended cavern formation with an intact roof and clear air.
 const {cavernHangingPlan}=await import('../addons/hakkai/BehaviorPack/scripts/realm_spectacles.js');let hanging=false;
 for(let cx=100;cx<110&&!hanging;cx++)for(let cz=100;cz<110&&!hanging;cz++){
  const cavern=fixture(5,cx,cz);cavern.dimension.noSolid=true;cavern.generator.tick(cavern.player,20);cavern.run();
  for(const p of cavernHangingPlan(cx,cz,hash)){
   const root=124+Math.round(noise(p.x,p.z,23,5,269)*4)-2;
   if(cavern.dimension.getBlock({x:p.x,y:root,z:p.z}).typeId==='minecraft:deepslate'&&cavern.dimension.getBlock({x:p.x,y:root-1,z:p.z}).typeId==='hakkai:abyssal_stone'&&cavern.dimension.getBlock({x:p.x,y:root-p.length,z:p.z}).typeId==='hakkai:glow_moss')hanging=true;
  }
 }
 assert.ok(hanging,'real hanging cave formation');
 // During a yielding landmark build, a late player block is never replaced.
 const {cx,cz}=meadowExample,plan=spectaclePlan(0,cx,cz,hash),late=plan[20];
 const f=fixture(0,cx,cz);f.generator.tick(f.player,20);f.step(256);f.step(1);
 const pos=key(late.x,height(0,late.x,late.z)+late.y,late.z);
 assert.equal(f.dimension.blocks.get(pos)??'minecraft:air','minecraft:air');
 f.dimension.blocks.set(pos,'minecraft:diamond_block');f.run();
 assert.equal(f.dimension.blocks.get(pos),'minecraft:diamond_block');
 assert.equal(f.props.has(`seed_spectacle_0_${cx}_${cz}_v1`),false,'partial landmark is not marked complete');
 const withMob=fixture(0,cx,cz);withMob.generator.tick(withMob.player,20);withMob.step(256);withMob.step(1);
 withMob.dimension.getEntities=()=>[{typeId:'minecraft:villager_v2'}];withMob.run();
 assert.equal(withMob.props.has(`seed_spectacle_0_${cx}_${cz}_v1`),false,'incoming entities stop landmark placement');
 console.log('All eight realm spectacles placed by real terrain jobs and late edits protected (mocked)');
}
// A deep cave sector validates the expanded envelope before writing. The old
// Y<40 player block must not be overwritten by the enlarged 7.1.25 terrain.
{
 const f=fixture(5,100,100),pos={x:1602,y:5,z:1603};f.dimension.blocks.set(key(pos.x,pos.y,pos.z),'minecraft:diamond_block');
 f.generator.tick(f.player,20);f.run();assert.equal(f.dimension.getBlock(pos).typeId,'minecraft:diamond_block');assert.equal(f.props.get('seed_land_5_100_100_v1'),1);
}
{
 const f=fixture(5,100,100);f.generator.tick(f.player,20);f.run();assert.equal(f.reports.length,0);assert.ok(f.dimension.writes.some(w=>w.y<40),'fresh cavern sector is deep');
}
console.log('Deep realm: expanded envelope preserves old blocks, fresh sector extends below Y40 (mocked)');
// Execute an actual fresh grand-ruin tile, then verify that an existing block
// in the same selected tile causes whole-sector refusal before any writes.
{
 const {grandStructureTile}=await import('../addons/hakkai/BehaviorPack/scripts/realm_spectacles.js');const {hash}=seedFunctions('731');let placed;
 for(let cx=100;cx<112&&!placed;cx++)for(let cz=100;cz<112&&!placed;cz++){
  if(!grandStructureTile(0,cx,cz,hash).length)continue;
  const f=fixture(0,cx,cz);f.generator.tick(f.player,20);f.run();
  if(f.props.get(`seed_grand_0_${cx}_${cz}_v1`)){assert.equal(f.reports.length,0);placed={cx,cz};}
 }
 assert.ok(placed,'at least one grand tile placed by the real sector job');
 const f=fixture(0,placed.cx,placed.cz),pos={x:placed.cx*16+8,y:80,z:placed.cz*16+8};f.dimension.blocks.set(key(pos.x,pos.y,pos.z),'minecraft:diamond_block');
 f.generator.tick(f.player,20);f.run();assert.equal(f.dimension.getBlock(pos).typeId,'minecraft:diamond_block');
 console.log('Grand ruin: real tile placement and pre-existing block preservation (mocked)');
}
// A player near an actually planned landmark postpones it without deleting the
// candidate. On departure, only that freshly generated tile is retried.
{
 const {spectaclePlan}=await import('../addons/hakkai/BehaviorPack/scripts/realm_spectacles.js');
 const {hash,height}=seedFunctions('731');let sample;
 for(let cx=100;cx<130&&!sample;cx++)for(let cz=100;cz<130&&!sample;cz++){
  const f=fixture(0,cx,cz);f.generator.tick(f.player,20);f.run();
  if(f.props.get(`seed_spectacle_0_${cx}_${cz}_v1`))sample={cx,cz};
 }
 assert.ok(sample);const {cx,cz}=sample,plan=spectaclePlan(0,cx,cz,hash),a=plan[0];
 for(const blocked of [false,true]){
  const f=fixture(0,cx,cz);f.generator.tick(f.player,20);f.step(256);
  const loc={x:a.x+.5,y:height(0,a.x,a.z)+a.y,z:a.z+.5};f.dimension.players=[{location:loc}];f.run();
  assert.equal(f.props.get(`seed_decor_wait_0_${cx}_${cz}_v1`),'spectacle');
  assert.equal(f.props.get(`seed_land_0_${cx}_${cz}_v1`),1);
  assert.equal(f.props.has(`seed_spectacle_0_${cx}_${cz}_v1`),false);
  f.dimension.players=[];
  if(blocked)f.dimension.blocks.set(key(a.x,loc.y,a.z),'minecraft:diamond_block');
  f.system.currentTick=41;f.generator.tick(f.player,41);assert.ok(f.job());f.run();
  if(blocked){assert.equal(f.dimension.getBlock({x:a.x,y:loc.y,z:a.z}).typeId,'minecraft:diamond_block');assert.notEqual(f.props.get(`seed_spectacle_0_${cx}_${cz}_v1`),1);}
  else assert.equal(f.props.get(`seed_spectacle_0_${cx}_${cz}_v1`),1);
  assert.equal(f.props.get(`seed_decor_wait_0_${cx}_${cz}_v1`),undefined);
 }
 console.log('Near-player landmarks defer and safely retry; modified blocks remain protected (mocked)');
}
// A non-air bank alone does not prove water containment. Missing or rejecting
// stable liquid-blocking data and waterlogging refuse the whole source.
{
 const {hash,noise,height}=seedFunctions('731');let c;
 for(let cx=95;cx<125&&!c;cx++)for(let cz=95;cz<125;cz++){const p=streamPlan(0,cx,cz,hash,height,noise);if(p){c={cx,cz,p};break;}}
 for(const mode of ['nonblocking','missing','throw','waterlogged']){
  const f=fixture(0,c.cx,c.cz);f.dimension.noSolid=true;f.generator.tick(f.player,20);f.step(256);
  const get=f.dimension.getBlock.bind(f.dimension),rim=c.p.rim[0],target={...rim,y:c.p.level};
  f.dimension.getBlock=p=>{const b=get(p);if(p.x===target.x&&p.y===target.y&&p.z===target.z){
   if(mode==='nonblocking')b.isLiquidBlocking=()=>false;
   if(mode==='missing')delete b.isLiquidBlocking;
   if(mode==='throw')b.isLiquidBlocking=()=>{throw Error('unavailable')};
   if(mode==='waterlogged')b.isWaterlogged=true;
  }return b;};
  f.run();assert.equal(f.dimension.writes.filter(w=>w.type==='minecraft:water').length,0,mode);
 }
}

// The dark realm's first dungeon level is produced inside fresh terrain
// columns, rather than requiring players to build rooms. Adjacent chunk plans
// agree; old chunks and site/reservation gaps remain outside this test.
{
 const f=fixture(5,100,100);f.generator.tick(f.player,20);f.run();
 const at=(x,y,z)=>f.dimension.getBlock({x,y,z}).typeId;
 assert.equal(at(1600,-48,1600),'minecraft:deepslate');
 assert.equal(at(1600,-36,1600),'minecraft:lodestone');
 const {darkDungeonColumn}=await import('../addons/hakkai/BehaviorPack/scripts/dark_dungeon_plan.js');
 const roof=darkDungeonColumn(1600,1600).ceilingY;
 for(let y=-35;y<roof;y++)assert.equal(at(1600,y,1600),'minecraft:air');
 assert.equal(at(1600,roof,1600),'minecraft:deepslate');
 assert.equal(at(1607,-33,1607),'minecraft:air');
 assert.notEqual(at(1612,-36,1602),'minecraft:air');
 assert.equal(at(1612,-35,1602),'minecraft:air');
 assert.equal(f.reports.length,0);
}

// Exercise the actual generated marker through the real dungeon entry logic,
// not just an independently mocked marker plan.
{
 const {setupDarkDungeon}=await import('../addons/hakkai/BehaviorPack/scripts/dark_dungeon.js');
 const f=fixture(5,100,100);f.generator.tick(f.player,20);f.run();
 const personal=new Map(),p=f.player;p.typeId='minecraft:player';p.isValid=true;p.getGameMode=()=> 'survival';
 p.getDynamicProperty=k=>personal.get(k);p.setDynamicProperty=(k,v)=>v===undefined?personal.delete(k):personal.set(k,v);
 p.tryTeleport=at=>{p.location={...at};return true;};
 const notices=[];const safe=(d,at)=>at.y===210||(!d.getBlock({x:Math.floor(at.x),y:Math.floor(at.y)-1,z:Math.floor(at.z)}).isAir&&d.getBlock({x:Math.floor(at.x),y:Math.floor(at.y),z:Math.floor(at.z)}).isAir&&d.getBlock({x:Math.floor(at.x),y:Math.floor(at.y)+1,z:Math.floor(at.z)}).isAir);
 const dungeon=setupDarkDungeon({world:f.world,system:f.system,generated:at=>f.generator.isGenerated(5,at),safe,safeNear:(_d,at)=>at,loaded:async(_d,_a,_b,fn)=>fn(),form:async()=>0,claim:()=> 'ok',notice:(_p,s)=>notices.push(s),report:(...a)=>f.reports.push(a)});
 await dungeon.open(p);assert.equal(p.location.y,-35);assert.equal(p.location.x,1600.5);assert.equal(p.location.z,1600.5);assert.equal(dungeon.read(p).depth,1);assert.equal(f.reports.length,0);
}

// A requested, loaded dark chunk uses the same terrain queue and creates a
// surface lodestone that can lead to its matching generated underground room.
{
 const f=fixture(5,100,100);const at={x:1600,y:-36,z:1600};
 assert.equal(f.generator.prepareDarkRoom(f.dimension,at),'waiting');assert.ok(f.job());f.run();
 assert.equal(f.generator.prepareDarkRoom(f.dimension,at),'ready');
 const markers=f.dimension.writes.filter(w=>w.x===1600&&w.z===1600&&w.type==='minecraft:lodestone'&&w.y>=0);
 assert.equal(markers.length,1,'surface entrance generated');
 assert.equal(f.dimension.getBlock(at).typeId,'minecraft:lodestone');assert.equal(f.reports.length,0);
}
{
 const {setupDarkDungeon}=await import('../addons/hakkai/BehaviorPack/scripts/dark_dungeon.js');
 const f=fixture(5,100,100);f.generator.tick(f.player,20);f.run();
 const marker=f.dimension.writes.find(w=>w.x===1600&&w.z===1600&&w.y>=0&&w.type==='minecraft:lodestone');assert.ok(marker);
 const p=f.player,personal=new Map();p.typeId='minecraft:player';p.isValid=true;p.location={x:1600.5,y:marker.y+1,z:1600.5};p.getGameMode=()=> 'survival';
 p.getDynamicProperty=k=>personal.get(k);p.setDynamicProperty=(k,v)=>personal.set(k,v);p.tryTeleport=at=>{p.location={...at};return true;};
 const safe=(d,at)=>!d.getBlock({x:Math.floor(at.x),y:Math.floor(at.y)-1,z:Math.floor(at.z)}).isAir&&d.getBlock({x:Math.floor(at.x),y:Math.floor(at.y),z:Math.floor(at.z)}).isAir&&d.getBlock({x:Math.floor(at.x),y:Math.floor(at.y)+1,z:Math.floor(at.z)}).isAir;
 const dungeon=setupDarkDungeon({world:f.world,system:f.system,generated:at=>f.generator.isGenerated(5,at),safe,safeNear:(_d,at)=>at,loaded:async(_d,_a,_b,fn)=>fn(),form:async()=>0,claim:()=> 'ok',report:(...a)=>f.reports.push(a)});
 await dungeon.openAt(p,{x:marker.x,y:marker.y,z:marker.z});assert.equal(p.location.y,-35);assert.equal(dungeon.read(p).depth,1);assert.equal(f.reports.length,0);
}

// The real generation path creates a landmark in the open cavern. Its actual
// floor block can be investigated by the real exploration and reward code.
{
 const {setupDarkDungeon,DARK_SESSION}=await import('../addons/hakkai/BehaviorPack/scripts/dark_dungeon.js');
 const {DARK_LANDMARK_TYPES}=await import('../addons/hakkai/BehaviorPack/scripts/dark_dungeon_plan.js');
 const {claimDarkDiscovery,readDarkFinds}=await import('../addons/hakkai/BehaviorPack/scripts/dark_progress.js');
 const f=fixture(5,101,101),at={x:1618,y:-36,z:1618};f.generator.tick(f.player,20);f.run();const type=DARK_LANDMARK_TYPES.indexOf(f.dimension.getBlock(at).typeId);assert.ok(type>=0);assert.equal(f.dimension.getBlock({x:1618,y:-35,z:1618}).isAir,true);assert.equal(f.dimension.getBlock({x:1622,y:-35,z:1622}).isAir,false);
 const p=f.player,data=new Map(),slots=Array(4);p.typeId='minecraft:player';p.isValid=true;p.getGameMode=()=> 'survival';p.location={x:1618.5,y:-35,z:1618.5};p.getDynamicProperty=k=>data.get(k);p.setDynamicProperty=(k,v)=>v===undefined?data.delete(k):data.set(k,v);
 data.set(DARK_SESSION,JSON.stringify({v:1,x:1600,z:1600,origin:[1600,1600],depth:1,return:{id:f.dimension.id,x:1600,y:75,z:1600}}));
 class Item{constructor(typeId,amount=1){Object.assign(this,{typeId,amount,maxAmount:64})}clone(){return new Item(this.typeId,this.amount)}isStackableWith(o){return this.typeId===o.typeId}}
 const inv={size:4,getItem:i=>slots[i]?.clone(),setItem(i,v){slots[i]=v?.clone()}};
 const dungeon=setupDarkDungeon({world:f.world,system:f.system,generated:pos=>f.generator.isGenerated(5,pos),form:async()=>0,claimDiscovery:(p,x,z,t,products,eligible)=>claimDarkDiscovery(p,x,z,t,products,{space:()=>inv,ItemStack:Item,eligible}),report:(...a)=>f.reports.push(a)});
 await dungeon.discoverAt(p,at);assert.equal(readDarkFinds(p),1<<type);assert.equal(data.get('hakkai:dark_find_1618_1618_v1'),1);assert.equal(slots[0].typeId,'hakkai:chronicle_fragment');assert.equal(f.dimension.getBlock(at).typeId,DARK_LANDMARK_TYPES[type]);assert.equal(f.reports.length,0);
}

// The route objective is generated in the intended neighbouring sector and
// the actual marker can advance the shared route through its real puzzle.
{
 const {setupDarkDungeon,DARK_SESSION}=await import('../addons/hakkai/BehaviorPack/scripts/dark_dungeon.js');
 const {DARK_LANDMARK_TYPES}=await import('../addons/hakkai/BehaviorPack/scripts/dark_dungeon_plan.js');
 const {readDarkRoute,routePuzzle}=await import('../addons/hakkai/BehaviorPack/scripts/dark_expedition.js');
 const f=fixture(5,105,101),at={x:1682,y:-36,z:1618};f.generator.tick(f.player,20);f.run();const type=DARK_LANDMARK_TYPES.indexOf(f.dimension.getBlock(at).typeId);assert.ok(type>=0);
 const p=f.player,data=new Map(),answers=[1,routePuzzle(type,0).correct];p.typeId='minecraft:player';p.isValid=true;p.getGameMode=()=> 'survival';p.location={x:1682.5,y:-35,z:1618.5};p.getDynamicProperty=k=>data.get(k);p.setDynamicProperty=(k,v)=>v===undefined?data.delete(k):data.set(k,v);
 data.set(DARK_SESSION,JSON.stringify({v:1,x:1600,z:1600,origin:[1600,1600],depth:1,return:{id:f.dimension.id,x:1600,y:75,z:1600}}));f.world.setDynamicProperty=(k,v)=>v===undefined?f.props.delete(k.replace(/^hakkai:/,'')):f.props.set(k.replace(/^hakkai:/,''),v);
 const dungeon=setupDarkDungeon({world:f.world,system:f.system,generated:pos=>f.generator.isGenerated(5,pos),form:async()=>answers.shift(),report:(...a)=>f.reports.push(a)});
 await dungeon.discoverAt(p,at);assert.equal(readDarkRoute(f.world,[1600,1600]).value.scans,1);assert.equal(f.dimension.getBlock(at).typeId,DARK_LANDMARK_TYPES[type]);assert.equal(f.reports.length,0);
}

// Generate every chunk touched by a surface switchback with the real terrain
// generator, and check the full centreline's floor, headroom and grade.
{
 const {DARK_ENTRANCE_PATH,darkEntranceColumn}=await import('../addons/hakkai/BehaviorPack/scripts/dark_dungeon_plan.js');const ox=1600,oz=1600,dimensions=new Map();
 for(const cx of [100,101])for(const cz of [98,99,100]){const f=fixture(5,cx,cz);f.generator.tick(f.player,20);f.run();assert.equal(f.props.get(`seed_land_5_${cx}_${cz}_v1`),1);assert.equal(f.reports.length,0);dimensions.set(`${cx},${cz}`,f.dimension);}
 const dim=(x,z)=>dimensions.get(`${Math.floor(x/16)},${Math.floor(z/16)}`),start=dim(ox+2,oz-29);const mouth=start.writes.filter(w=>w.x===ox+2&&w.z===oz-29&&w.type==='hakkai:glow_moss'&&w.y>=48).at(-1);assert.ok(mouth,'surface mouth');const top=mouth.y;let last;
 for(const [i,cell] of DARK_ENTRANCE_PATH.entries()){
  const x=ox+cell.x,z=oz+cell.z,p=darkEntranceColumn(x,z,()=>top),d=dim(x,z);assert.ok(d,`missing chunk ${x} ${z}`);assert.equal(p.index,i);
  assert.ok(['hakkai:glow_moss','minecraft:deepslate_tiles'].includes(d.getBlock({x,y:p.y,z}).typeId),`floor ${i} ${x} ${p.y} ${z}`);
  for(let h=1;h<=2;h++)assert.equal(d.getBlock({x,y:p.y+h,z}).typeId,'minecraft:air',`headroom ${i}`);
  if(last!==undefined)assert.ok(last-p.y>=0&&last-p.y<=1);last=p.y;
 }
 assert.equal(last,-36);
 // Register at the real surface marker, walk the actual generated centreline,
 // reach the underground marker without teleporting, then use normal return.
 const {setupDarkDungeon,DARK_SESSION}=await import('../addons/hakkai/BehaviorPack/scripts/dark_dungeon.js');
 const d={id:'hakkai:realm_5',isChunkLoaded:p=>Boolean(dim(p.x,p.z)),getBlock:p=>dim(p.x,p.z)?.getBlock(p),getPlayers:()=>[]};
 const markerDim=dim(ox,oz),marker=markerDim.writes.find(w=>w.x===ox&&w.z===oz&&w.type==='minecraft:lodestone'&&w.y>=0);assert.ok(marker);
 const data=new Map(),answers=[2,4,3,0],p={id:'walker',isValid:true,typeId:'minecraft:player',dimension:d,location:{x:ox+.5,y:marker.y+1,z:oz+.5},getGameMode:()=> 'survival',getDynamicProperty:k=>data.get(k),setDynamicProperty(k,v){if(v===undefined)data.delete(k);else data.set(k,v)},tryTeleport(at){this.location={...at};this.teleports=(this.teleports??0)+1;return true}};
 const world={gameRules:{doMobSpawning:true},getDifficulty:()=> 'normal',getDynamicProperty:()=>undefined},safe=(d,l)=>{const x=Math.floor(l.x),y=Math.floor(l.y),z=Math.floor(l.z);return !!d.getBlock({x,y:y-1,z})&&!d.getBlock({x,y:y-1,z}).isAir&&d.getBlock({x,y,z})?.isAir&&d.getBlock({x,y:y+1,z})?.isAir;};
 const dungeon=setupDarkDungeon({world,system:{currentTick:0},form:async()=>answers.shift(),safe,safeNear:(_d,l)=>l,loaded:async(_d,_a,_b,fn)=>fn(),generated:at=>!!dim(at.x,at.z),claim:()=> 'ok'});
 await dungeon.openAt(p,{x:ox,y:marker.y,z:oz});assert.ok(data.get(DARK_SESSION));assert.equal(p.teleports,undefined);
 for(const cell of DARK_ENTRANCE_PATH){const pos=darkEntranceColumn(ox+cell.x,oz+cell.z,()=>top);p.location={x:ox+cell.x+.5,y:pos.y+1,z:oz+cell.z+.5};assert.ok(safe(d,p.location));}
 for(let x=ox+29;x>=ox;x--){p.location={x:x+.5,y:-35,z:oz+.5};assert.ok(safe(d,p.location),`cavern approach ${x}`);}
 await dungeon.openAt(p,{x:ox,y:-36,z:oz});assert.equal(p.teleports,undefined);await dungeon.open(p);assert.equal(p.teleports,1);assert.equal(p.location.y,marker.y+1);assert.equal(data.get(DARK_SESSION),undefined);
}
// v7.2.5: in the game the current terrain job is also stepped for a few ms per
// tick (jobBoostMs), so a chunk no longer waits for the engine's small slice.
// Chunks ahead of a moving player are queued first.
{
 const dimension=new FakeDimension(0,100,100),props=new Map();
 const player={id:'player',dimension,location:{x:100*16+8,y:210,z:100*16+8},sendMessage(){},getVelocity:()=>({x:0,y:0,z:0})};
 const world={seed:731,gameRules:{doMobSpawning:true},getAllPlayers:()=>[player],getDynamicProperty:k=>props.get(k.replace(/^hakkai:/,''))};
 let jobs=0;const system={currentTick:20,runJob(){jobs++;}};
 const g=setupSeededWorlds({ns:'hakkai:',world,system,num:(e,k,o=0)=>props.get(k)??o,property:(e,k,v)=>props.set(k,v),report:()=>{},places:[],biomes:{},families:{},jobBoostMs:5000});
 g.tick(player,20);
 assert.equal(jobs,1);assert.equal(props.get('seed_land_0_100_100_v1'),1,'the boost finished the chunk in the same tick');
 // Look-ahead: a player moving east has the chunks east of it queued before
 // the ones behind it.
 const d2=new FakeDimension(0,103,100);d2.isChunkLoaded=()=>true;
 const p2={id:'p2',dimension:d2,location:{x:1608,y:210,z:1608},sendMessage(){},getVelocity:()=>({x:1.2,y:0,z:0})};
 const props2=new Map([['seed_land_0_100_100_v1',1]]);
 const w2={seed:731,gameRules:{doMobSpawning:true},getAllPlayers:()=>[p2],getDynamicProperty:k=>props2.get(k.replace(/^hakkai:/,''))};
 let first;const s2={currentTick:20,runJob(j){first??=j;}};
 const g2=setupSeededWorlds({ns:'hakkai:',world:w2,system:s2,num:(e,k,o=0)=>props2.get(k)??o,property:(e,k,v)=>props2.set(k,v),report:()=>{},places:[],biomes:{},families:{}});
 g2.tick(p2,20);assert.ok(first);while(!first.next().done){}
 assert.equal(props2.get('seed_land_0_103_100_v1'),1,'the chunk 3 ahead of the running player is built first');
}
