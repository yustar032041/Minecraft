// v7.2.6: builders and the other additive roles also appear in ordinary
// (vanilla) overworld villages, and builders build there.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {foundVanillaRoles,VANILLA_ROLES,vanillaRolesKey} from '../addons/hakkai/BehaviorPack/scripts/vanilla_village_roles.js';
import {vanillaHomeId,vanillaSiteByHome,siteDimension,villageBuilt,villageIdentity} from '../addons/hakkai/BehaviorPack/scripts/resident_spawn.js';
import {villagerJob} from '../addons/hakkai/BehaviorPack/scripts/villager_jobs.js';
import {autoBuilderPlan,builderHome,stepBuilderProject,readBuilderProject,blueprint,groundAt,CLEARABLE_PLANTS} from '../addons/hakkai/BehaviorPack/scripts/village_builders.js';
import {validPlot} from '../addons/hakkai/BehaviorPack/scripts/village_projects.js';

const bell={x:100,y:70,z:-40};
function villager(id,dim,extra={}){
 const props=new Map();
 return {id,typeId:'minecraft:villager_v2',isValid:true,dimension:dim,location:{x:bell.x+2,y:bell.y,z:bell.z+2},nameTag:'',getComponent:()=>undefined,
  getDynamicProperty:k=>props.get(k),setDynamicProperty(k,v){if(v===undefined)props.delete(k);else props.set(k,v);},...extra};
}
function town(dimId='minecraft:overworld'){
 const people=[];const d={id:dimId,getEntities:()=>people};
 return {d,people,town:{d,l:{...bell},key:'town:x'}};
}

test('a vanilla village is identified by its bell and counts as built',()=>{
 const id=vanillaHomeId(bell);assert.equal(id,'vtown_100_70_-40_v1');
 const site=vanillaSiteByHome(id);assert.equal(site.vanilla,true);assert.deepEqual([site.x,site.y,site.z],[100,70,-40]);
 assert.equal(villageIdentity(site),id);assert.equal(siteDimension(site),'minecraft:overworld');assert.equal(siteDimension({dim:3}),'hakkai:realm_3');
 assert.equal(villageBuilt(site,{},()=>0),true);assert.equal(vanillaSiteByHome('seed_repeat_1_2_3_v1'),undefined);
});

test('adult villagers of an ordinary village take the five roles once, keeping their vanilla job',()=>{
 const f=town(),props=new Map(),said=[];
 const world={gameRules:{doMobSpawning:true}};
 const args={town:f.town,world,num:(_,k)=>props.get(k)??0,property:(_,k,v)=>props.set(k,v),tell:m=>said.push(m)};
 f.people.push(villager('baby',f.d,{getComponent:k=>k==='minecraft:is_baby'?{}:undefined}),villager('npc',f.d,{nameTag:'§d風記の案内人§r｜案内'}));
 for(let i=0;i<3;i++)f.people.push(villager('v'+i,f.d));
 assert.equal(foundVanillaRoles(args),3);
 assert.deepEqual(f.people.slice(2).map(e=>villagerJob(e,{})),['builder','guard','healer']);
 assert.equal(villagerJob(f.people[0],{}),undefined);assert.equal(villagerJob(f.people[1],{}),undefined);
 assert.equal(builderHome(f.people[2]),vanillaHomeId(bell));assert.equal(props.get(vanillaRolesKey(bell)),0b00111);
 assert.match(said[0],/建築係・守り手・手当て係/);assert.match(said[0],/交易はそのまま/);
 // More villagers later: the remaining roles are filled, then nothing more.
 f.people.push(villager('v3',f.d),villager('v4',f.d),villager('v5',f.d));
 assert.equal(foundVanillaRoles(args),2);assert.equal(props.get(vanillaRolesKey(bell)),(1<<VANILLA_ROLES.length)-1);
 assert.equal(foundVanillaRoles(args),0);assert.equal(villagerJob(f.people.at(-1),{}),undefined);
});

test('roles are not given in the realms, without mob spawning, or twice when already present',()=>{
 const props=new Map(),num=(_,k)=>props.get(k)??0,property=(_,k,v)=>props.set(k,v);
 const realm=town('hakkai:realm_2');realm.people.push(villager('a',realm.d));
 assert.equal(foundVanillaRoles({town:realm.town,world:{gameRules:{doMobSpawning:true}},num,property}),0);
 const f=town();f.people.push(villager('a',f.d));
 assert.equal(foundVanillaRoles({town:f.town,world:{gameRules:{doMobSpawning:false}},num,property}),0);
 // A builder from a workstation block already lives here: it counts as given.
 const g=town(),q=new Map();const old=villager('old',g.d);old.setDynamicProperty('hakkai:work_role_v1',JSON.stringify({role:'builder',dim:g.d.id,source:'settlement'}));
 g.people.push(old,villager('b',g.d));
 assert.equal(foundVanillaRoles({town:g.town,world:{gameRules:{doMobSpawning:true}},num:(_,k)=>q.get(k)??0,property:(_,k,v)=>q.set(k,v)}),1);
 assert.equal(villagerJob(g.people[1],{}),'guard');
});

test('a vanilla-village builder finds the ground, cuts grass and flowers, and builds',()=>{
 const blocks=new Map(),key=p=>`${p.x},${p.y},${p.z}`;
 const ground=bell.y-1;
 const d={id:'minecraft:overworld',isChunkLoaded:()=>true,getEntities:()=>[],getPlayers:()=>[],getBlock(p){
  const v=blocks.get(key(p))??(p.y===ground?'minecraft:grass_block':p.y<ground?'minecraft:dirt':(p.y===bell.y&&(p.x+p.z)%3===0?'minecraft:short_grass':'minecraft:air'));
  return {typeId:v,isAir:v==='minecraft:air',isLiquid:false,setType(t){blocks.set(key(p),t);},setPermutation(perm){blocks.set(key(p),perm.type);}};
 }};
 assert.ok(CLEARABLE_PLANTS.has('minecraft:short_grass'));
 assert.deepEqual(groundAt(d,bell.x+4,bell.z+4,bell.y),{x:bell.x+4,y:bell.y,z:bell.z+4});
 const id=vanillaHomeId(bell),site=vanillaSiteByHome(id);
 const b=villager('builder',d,{location:{x:bell.x+4,y:bell.y,z:bell.z+4}});
 b.setDynamicProperty('hakkai:work_role_v1',JSON.stringify({role:'builder',dim:d.id,source:'settlement'}));b.setDynamicProperty('hakkai:builder_home_v1',id);
 assert.equal(builderHome(b),id);
 const props=new Map();
 assert.equal(autoBuilderPlan(b,{sites:[site],world:{},num:(_,k)=>props.get(k)??0,property:(_,k,v)=>props.set(k,v)}),'started');
 const job=readBuilderProject(b);assert.equal(job.kind,'house');assert.equal(job.at.y,bell.y);assert.equal(job.homeId,id);
 b.location={x:job.at.x+5,y:bell.y,z:job.at.z};
 const plan=blueprint('house');let done=0;
 for(let i=0;i<=plan.length;i++)assert.ok(['placed','complete'].includes(stepBuilderProject(b,{resolve:(type,states)=>({type,states}),completed:()=>done++})),`step ${i}`);
 assert.equal(done,1);
 // Recorded vanilla plots stay valid near the bell height.
 assert.equal(validPlot({at:job.at,stage:0,kind:'house'},site,blueprint),true);
 assert.equal(validPlot({at:{...job.at,y:bell.y+30},stage:0,kind:'house'},site,blueprint),false);
});

test('wiring: the bell routine gives the roles and runs the builders; workstation builders get a village home',()=>{
 const main=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');
 assert.match(main,/townRoutine\(town\);foundVanillaRoles\(\{town,world,num,property/);
 assert.match(main,/foundVanillaRoles\(.*\r?\n\s*builderWorkTick\(p,t\);/);
 assert.match(main,/if\(d\.id!=='minecraft:overworld'\)return;const t=townNear\(d,at\);return t\?vanillaHomeId\(t\.l\):undefined;/);
 assert.match(main,/site\.vanilla\?townGet\(e\.dimension,site,true\)/);
 assert.match(main,/function villageSiteByHome\(id\)\{if\(typeof id==='string'&&id\.startsWith\('vtown_'\)\)return vanillaSiteByHome\(id\);/);
});
