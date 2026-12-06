import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {GameMode} from '@minecraft/server';
import {KINGDOM_KEY} from '../addons/hakkai/BehaviorPack/scripts/kingdom_charter.js';
import {MUSEUM_KEY,VAULT_MAX,MUSEUM_INCOME_MAX,setupKingdomMuseum} from '../addons/hakkai/BehaviorPack/scripts/kingdom_museum.js';
import {LUXURY_OFFERS,LUXURY_STOCK_KEY,LUXURY_PERIOD,kingdomMerchantLuxury,luxuryAvailable,luxuryUnlocked,readLuxuryProgress} from '../addons/hakkai/BehaviorPack/scripts/kingdom_merchant_luxury.js';
import {MERCHANT_OFFERS} from '../addons/hakkai/BehaviorPack/scripts/kingdom_merchant.js';

class Item{constructor(typeId,amount=1){Object.assign(this,{typeId,amount,maxAmount:64});}clone(){return new Item(this.typeId,this.amount);}isStackableWith(o){return this.typeId===o.typeId;}}
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,''));

// ---------- museum fixture ----------
function fixture(){
 const props=new Map(),entities=new Map(),notes=[],forms=[],reports=[],credits=[],saved=new Map(),tasks=[];let choices=[],seq=0;
 const bell={x:0,y:80,z:0},desk={x:20,y:80,z:0},corner={x:30,y:86,z:10};
 const blocks=new Map([['0,80,0','minecraft:bell'],['20,80,0','minecraft:lectern']]);
 const d={id:'minecraft:overworld',isChunkLoaded:()=>true,getBlock:p=>({typeId:blocks.get(`${p.x},${p.y},${p.z}`)??'minecraft:air'}),
  getEntities(q){const all=[...entities.values()].filter(e=>e.isValid);
   if(q.volume)return all.filter(e=>['x','y','z'].every(k=>e.location[k]>=q.location[k]&&e.location[k]<q.location[k]+q.volume[k]));
   return all.filter(e=>(!q.type||e.typeId===q.type)&&Math.hypot(e.location.x-q.location.x,e.location.y-q.location.y,e.location.z-q.location.z)<=q.maxDistance);}};
 const slots=[new Item('minecraft:lead',2),undefined],inv={size:2,getItem:i=>slots[i]?.clone(),setItem:(i,x)=>slots[i]=x?.clone()};
 const p={id:'founder',name:'風',typeId:'minecraft:player',isValid:true,dimension:d,location:{...bell},getGameMode:()=>GameMode.Survival};
 const mob=(id,typeId,location,extra={})=>{const e={id,typeId,isValid:true,dimension:d,location:{...location},tags:new Set(),nameTag:'',effects:[],events:[],comps:{},
  hasTag(t){return this.tags.has(t)},getComponent(n){return this.comps[n]},remove(){this.isValid=false},addEffect(t,dur,o){this.effects.push([t,dur,o.amplifier])},teleport(l){this.location={...l}},triggerEvent(ev){this.events.push(ev)},...extra};entities.set(id,e);return e;};
 const structures={
  createFromWorld(id,dim,from,to,o){assert.equal(o.includeBlocks,false);assert.equal(o.includeEntities,true);if(saved.has(id))throw Error('exists');
   const inside=[...entities.values()].filter(e=>e.isValid&&['x','y','z'].every(k=>e.location[k]>=from[k]&&e.location[k]<to[k]+1));saved.set(id,inside.map(e=>({...e,tags:new Set(e.tags),comps:e.comps,offset:{x:e.location.x-from.x,y:e.location.y-from.y,z:e.location.z-from.z}})));return {id};},
  get:id=>saved.has(id)?{id}:undefined,delete:id=>saved.delete(id),
  place(id,dim,at,o){assert.equal(o.includeBlocks,false);const list=saved.get(id);if(!list)throw Error('missing');for(const x of list){const {offset,...rest}=x;mob('placed-'+ ++seq,x.typeId,{x:at.x+offset.x,y:at.y+offset.y,z:at.z+offset.z},{nameTag:rest.nameTag});}}
 };
 const world={getEntity:id=>entities.get(id),getDynamicProperty:k=>props.get(k),setDynamicProperty(k,v){v===undefined?props.delete(k):props.set(k,v)},getAllPlayers:()=>[p]};
 props.set(KINGDOM_KEY,JSON.stringify({v:1,owner:p.id,name:'風の国',dimension:d.id,bell}));
 props.set(MUSEUM_KEY,JSON.stringify({v:1,charter:props.get(KINGDOM_KEY),owner:p.id,dimension:d.id,bell,desk,min:desk,max:corner,exhibits:[]}));
 const museum=setupKingdomMuseum({world,system:{currentTick:0},form:async(_p,title,body,rows)=>{forms.push({title,body,rows});return choices.shift();},menu:(_p,cb)=>tasks.push(cb()),state:()=>({}),
  labels:{'hakkai:wild_0_0':'花角のシカ'},notice:(_p,s)=>notes.push(s),report:(...a)=>reports.push(a),structures,space:()=>inv,credit:(n)=>{credits.push(n);return true;},
  records:()=>({discoveries:5,landmarks:2,frontier:1,gates:3,relics:1,depthFloors:2,dark:4}),realmNames:['始まりの草原']});
 return {props,entities,notes,forms,reports,credits,saved,slots,d,p,desk,corner,world,museum,mob,load:()=>JSON.parse(props.get(MUSEUM_KEY)),choose:x=>choices=x};
}

test('founder captures an outside mob: structure first, record, then the original is removed and one lead used',async()=>{
 const f=fixture(),cow=f.mob('cow1','minecraft:cow',{x:50.3,y:80,z:5.6});f.p.location={x:51,y:80,z:5};
 assert.equal(f.museum.canCapture(f.p,cow),true);f.choose([0]);await f.museum.capture(f.p,cow);
 assert.equal(cow.isValid,false);const c=f.load();assert.deepEqual(c.vault,[{s:'hakkai:mv_1',type:'minecraft:cow'}]);assert.equal(c.seq,1);assert.ok(f.saved.has('hakkai:mv_1'));assert.equal(f.slots[0].amount,1);assert.match(f.notes.at(-1),/収容庫へ送りました/);
});
test('capture is refused for visitors, mobs inside the venue, pets of others, leashed or crowded mobs, missing lead and a full vault',async()=>{
 for(const why of ['visitor','inside','pet','leash','crowd','lead','full','enemy']){
  const f=fixture(),cow=f.mob('cow1','minecraft:cow',why==='inside'?{x:24,y:81,z:2}:{x:50.3,y:80,z:5.6});f.p.location={...cow.location};
  if(why==='visitor')f.p.id='visitor';if(why==='pet')cow.comps['minecraft:tameable']={isTamed:true,tamedToPlayerId:'someone'};if(why==='leash')cow.comps['minecraft:leashable']={isLeashed:true};
  if(why==='crowd')f.mob('item','minecraft:item',{x:50.9,y:80.2,z:5.1});if(why==='lead')f.slots[0]=undefined;if(why==='enemy')cow.tags.add('hakkai_rush_enemy');
  if(why==='full'){const c=f.load();c.vault=Array.from({length:VAULT_MAX},(_,i)=>({s:`hakkai:mv_${i+1}`,type:'minecraft:pig'}));f.props.set(MUSEUM_KEY,JSON.stringify(c));}
  const before=f.props.get(MUSEUM_KEY);f.choose([0]);if(f.museum.canCapture(f.p,cow))await f.museum.capture(f.p,cow);
  assert.equal(cow.isValid,true,why);assert.equal(f.props.get(MUSEUM_KEY),before,why);assert.equal(f.saved.size,0,why);
 }
});
test('if removing the original fails, the record and the saved copy are both rolled back',async()=>{
 const f=fixture(),cow=f.mob('cow1','minecraft:cow',{x:50.3,y:80,z:5.6},{remove(){throw Error('cannot remove')}});f.p.location={...cow.location};const before=f.props.get(MUSEUM_KEY);
 f.choose([0]);await f.museum.capture(f.p,cow);assert.equal(f.props.get(MUSEUM_KEY),before);assert.equal(f.saved.size,0);assert.equal(cow.isValid,true);assert.equal(f.slots[0].amount,2);assert.match(f.notes.at(-1),/そのまま/);
});
test('releasing at the desk places the mob once inside the venue, registers it and keeps it from despawning',async()=>{
 const f=fixture(),wild=f.mob('w1','hakkai:wild_0_0',{x:50.3,y:80,z:5.6});f.p.location={...wild.location};f.choose([0]);await f.museum.capture(f.p,wild);
 f.p.location={x:21.5,y:80,z:1.5};f.choose([8,0]);await f.museum.visit(f.p,f.desk);
 const placed=[...f.entities.values()].find(e=>e.id.startsWith('placed-'));assert.ok(placed);assert.equal(placed.typeId,'hakkai:wild_0_0');assert.deepEqual(placed.events,['hakkai:exhibit']);
 const c=f.load();assert.deepEqual(c.vault,[]);assert.deepEqual(c.exhibits,[{id:placed.id,type:'hakkai:wild_0_0'}]);assert.equal(f.saved.size,0);
 f.choose([8,0]);await f.museum.visit(f.p,f.desk);assert.equal([...f.entities.values()].filter(e=>e.id.startsWith('placed-')).length,1);
});
test('a failed placement keeps the capsule; standing outside the venue does not release',async()=>{
 const f=fixture(),cow=f.mob('cow1','minecraft:cow',{x:50.3,y:80,z:5.6});f.p.location={...cow.location};f.choose([0]);await f.museum.capture(f.p,cow);
 f.p.location={x:19,y:80,z:-1};f.choose([8,0]);await f.museum.visit(f.p,f.desk);assert.equal(f.load().vault.length,1);
 const f2=fixture(),c2=f2.mob('cow1','minecraft:cow',{x:50.3,y:80,z:5.6});f2.p.location={...c2.location};f2.choose([0]);await f2.museum.capture(f2.p,c2);
 f2.saved.clear();f2.p.location={x:21.5,y:80,z:1.5};f2.choose([8,0]);await f2.museum.visit(f2.p,f2.desk);assert.equal(f2.load().vault.length,1);assert.match(f2.notes.at(-1),/収容庫に残っています/);
});
test('registration tags only unnamed vanilla hostiles and triggers the exhibit event for realm wildlife',async()=>{
 const f=fixture(),z=f.mob('z','minecraft:zombie',{x:24,y:81,z:2}),named=f.mob('n','minecraft:zombie',{x:25,y:81,z:2},{nameTag:'ゾン太'}),cow=f.mob('c','minecraft:cow',{x:26,y:81,z:2});
 for(const e of [z,named,cow]){f.p.location={...e.location};f.choose([0]);await f.museum.exhibit(f.p,e);}
 assert.equal(z.nameTag,'展示・ゾンビ');assert.equal(named.nameTag,'ゾン太');assert.equal(cow.nameTag,'');assert.equal(f.load().exhibits.length,3);
});
test('protection: immunity inside, walked back from just outside, nothing far away or when switched off',async()=>{
 const f=fixture(),a=f.mob('a','minecraft:cow',{x:24,y:81,z:2}),b=f.mob('b','minecraft:pig',{x:25,y:81,z:3});
 for(const e of [a,b]){f.p.location={...e.location};f.choose([0]);await f.museum.exhibit(f.p,e);}
 f.p.location={x:21,y:80,z:1};f.museum.tick(5);assert.deepEqual(a.effects.map(x=>x[0]).sort(),['fire_resistance','resistance']);assert.equal(a.effects.find(x=>x[0]==='resistance')[2],4);
 a.location={x:40,y:81,z:2};f.museum.tick(5);assert.deepEqual(a.location,{x:24,y:81,z:2});
 b.location={x:200,y:81,z:3};f.museum.tick(5);assert.deepEqual(b.location,{x:200,y:81,z:3});
 f.choose([9]);await f.museum.visit(f.p,f.desk);assert.equal(f.load().guard,false);a.effects=[];a.location={x:40,y:81,z:2};f.museum.tick(6);assert.deepEqual(a.effects,[]);assert.deepEqual(a.location,{x:40,y:81,z:2});
});
test('museum pays an entrance income to the treasury once per game day while exhibits are present',async()=>{
 const f=fixture(),a=f.mob('a','minecraft:cow',{x:24,y:81,z:2});f.p.location={...a.location};f.choose([0]);await f.museum.exhibit(f.p,a);
 f.p.location={x:21,y:80,z:1};f.museum.tick(10);f.museum.tick(10);assert.deepEqual(f.credits,[4]);f.museum.tick(11);assert.deepEqual(f.credits,[4,4]);
 a.location={x:500,y:81,z:2};f.museum.tick(12);assert.equal(f.credits.length,2);assert.ok(4<=MUSEUM_INCOME_MAX);
 f.p.location={x:5000,y:80,z:0};a.location={x:24,y:81,z:2};f.museum.tick(13);assert.equal(f.credits.length,2);
});
test('desk shows the discovery exhibit and the species still wanted with where to find them',async()=>{
 const f=fixture();f.p.location={x:21,y:80,z:1};f.choose([10]);await f.museum.visit(f.p,f.desk);assert.match(f.forms.at(-1).body,/到達した界：3\/8/);assert.match(f.forms.at(-1).body,/地下遠征の階：2\/3/);
 f.choose([11]);await f.museum.visit(f.p,f.desk);const body=f.forms.at(-1).body;assert.match(body,/花角のシカ｜始まりの草原の野生/);assert.match(body,/パンダ｜竹林/);assert.match(body,/0\/27/);
});
test('old museum records without new fields still load; corrupt vault entries are rejected',()=>{
 const f=fixture();assert.ok(f.museum.load());const c=f.load();c.vault=[{s:'../evil',type:'minecraft:cow'}];f.props.set(MUSEUM_KEY,JSON.stringify(c));assert.throws(()=>f.museum.load());
});

// ---------- luxury merchant ----------
function shop(progress){
 const props=new Map(),notes=[],reports=[];let answers=[],t=10*24000;
 const slots=[new Item('minecraft:emerald',64),new Item('hakkai:chronicle_fragment',10),new Item('minecraft:gold_block',4),new Item('minecraft:diamond',8),undefined,undefined];
 const container={size:slots.length,getItem:i=>slots[i]?.clone(),setItem:(i,x)=>slots[i]=x?.clone()};
 const world={getAbsoluteTime:()=>t,getDynamicProperty:k=>props.get(k),setDynamicProperty(k,v){v===undefined?props.delete(k):props.set(k,v)}};
 const deps={world,charter:'C',eligible:()=>true,form:async()=>answers.shift(),space:()=>container,ItemStack:Item,getProgress:()=>progress,notice:(_p,s)=>notes.push(s),report:(...a)=>reports.push(a)};
 return {props,notes,reports,slots,deps,run:()=>kingdomMerchantLuxury({},deps),answers:a=>answers=a,clock:n=>t=n};
}
const all={gates:8,relics:8,landmarks:9,frontier:3,species:24,members:12};
test('luxury offers are real rare vanilla items with append-safe stock bits and exploration conditions',()=>{
 assert.ok(LUXURY_OFFERS.length<31);for(const o of LUXURY_OFFERS){assert.ok(Object.keys(o.need).length>=1);for(const [id] of o.products)assert.match(id,/^minecraft:/);}
 const ids=LUXURY_OFFERS.map(o=>o.products[0][0]);for(const id of ['minecraft:enchanted_golden_apple','minecraft:netherite_upgrade_smithing_template','minecraft:heavy_core','minecraft:sniffer_egg','minecraft:trident'])assert.ok(ids.includes(id),id);
 assert.equal(luxuryUnlocked(LUXURY_OFFERS[0],readLuxuryProgress({relics:1,members:2})),false);assert.equal(luxuryUnlocked(LUXURY_OFFERS[0],readLuxuryProgress({relics:2,members:2})),true);
 assert.throws(()=>readLuxuryProgress({gates:9}));
});
test('a luxury purchase takes emeralds, fragments and extra goods, and is shared until the next restock',async()=>{
 const f=shop(all);f.answers([0,0]);await f.run();
 assert.deepEqual(f.slots.map(x=>x&&[x.typeId,x.amount]),[['minecraft:emerald',16],['hakkai:chronicle_fragment',7],['minecraft:gold_block',2],['minecraft:diamond',8],['minecraft:enchanted_golden_apple',1],undefined]);
 assert.equal(JSON.parse(f.props.get(LUXURY_STOCK_KEY)).sold,1);f.answers([0,0]);await f.run();assert.match(f.notes.at(-1),/売り切れ/);
 f.clock((Math.floor(10/LUXURY_PERIOD)+1)*LUXURY_PERIOD*24000);f.slots[0]=new Item('minecraft:emerald',64);f.answers([0,0]);await f.run();assert.equal(f.slots[4].amount,2);
});
test('unmet conditions, missing payment or a changed record never trade',async()=>{
 const f=shop({...all,relics:1});f.answers([0,0]);await f.run();assert.equal(f.slots[0].amount,64);assert.match(f.notes.at(-1),/条件/);
 const g=shop(all);g.slots[2]=undefined;g.answers([0,0]);await g.run();assert.equal(g.slots[0].amount,64);assert.match(g.notes.at(-1),/支払いが足りません/);assert.equal(g.props.has(LUXURY_STOCK_KEY),false);
 const live={...all},h=shop(live);let n=0;h.deps.form=async()=>{if(++n===2)live.relics=0;return 0;};await h.run();assert.equal(h.slots[0].amount,64);
 assert.equal(luxuryAvailable(shop(all).deps.world,'C',all),LUXURY_OFFERS.length);assert.equal(luxuryAvailable(shop(all).deps.world,'C',{}),0);
});
test('rare books are appended after the original three and each has a matching vanilla loot table',()=>{
 assert.deepEqual(MERCHANT_OFFERS.slice(0,3).map(x=>x.id),['swift_sneak','soul_speed','wind_burst']);
 for(const id of ['mending','breach','density']){const o=MERCHANT_OFFERS.find(x=>x.id===id);assert.ok(o,id);const e=read(`addons/hakkai/BehaviorPack/loot_tables/hakkai/merchant/${id}.json`).pools[0].entries[0];assert.deepEqual(e.functions[0].enchants,[{id,level:o.level}]);}
});
test('merchant cannot be hurt, burned or pushed; realm wildlife has an exhibit event that removes its despawn group',()=>{
 const m=read('addons/hakkai/BehaviorPack/entities/kingdom_merchant.json')['minecraft:entity'].components;assert.deepEqual(m['minecraft:damage_sensor'].triggers,[{cause:'all',deals_damage:'no'}]);assert.ok(m['minecraft:fire_immune']);assert.equal(m['minecraft:pushable'].is_pushable,false);
 for(let r=0;r<8;r++)for(let i=0;i<3;i++){const e=read(`addons/hakkai/BehaviorPack/entities/wild_${r}_${i}.json`)['minecraft:entity'];assert.deepEqual(e.events['hakkai:exhibit'],{remove:{component_groups:['hakkai:wild']}});assert.ok(e.component_groups['hakkai:wild']['minecraft:despawn']);}
});
test('main wires capture, the museum patrol, treasury income and the luxury menu',()=>{
 const s=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');
 for(const x of ['kingdomMuseum.canCapture(p,e.target)','kingdomMuseum.capture(p,target)','kingdomMuseum.tick(','credit:museumIncome','getProgress:travelRecords','realmNames:MONUMENT_REALMS'])assert.ok(s.includes(x),x);
 const v=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/kingdom_merchant_visit.js','utf8');assert.ok(v.includes('openLuxury:(p)=>kingdomMerchantLuxury('));
});
