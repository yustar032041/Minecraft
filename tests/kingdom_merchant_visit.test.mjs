import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {GameMode} from '@minecraft/server';
import {KINGDOM_KEY} from '../Hakkai_v7.1.0/BehaviorPack/scripts/kingdom_charter.js';
import {AUTO_RETRY,VISIT_KEY,VISIT_AUTO_KEY,VISIT_TAG,VISIT_TYPE,VISIT_DURATION,setupMerchantVisit} from '../Hakkai_v7.1.0/BehaviorPack/scripts/kingdom_merchant_visit.js';
function fixture(){
 const props=new Map(),entities=[],msgs=[],errors=[],forms=[],bell={x:0,y:64,z:0};let t=200,seq=0,answers=[],hook=()=>{},ground=true,occupied=false,loaded=true,fail=false;
 const dim={id:'minecraft:overworld',isChunkLoaded:()=>loaded,getBlock:()=>({typeId:'minecraft:bell'}),getPlayers:()=>occupied?[{}]:[],getEntities:()=>occupied?[{}]:[],spawnEntity(type,at){const tags=new Set(),e={id:'merchant-'+ ++seq,typeId:type,isValid:true,location:{...at},dimension:dim,addTag:s=>tags.add(s),hasTag:s=>tags.has(s),remove(){this.isValid=false}};entities.push(e);return e;}};
 const p={id:'owner',typeId:'minecraft:player',isValid:true,dimension:dim,location:{...bell},getGameMode:()=>GameMode.Survival};const town={d:dim,l:bell};
 const charter=JSON.stringify({v:1,owner:p.id,name:'国',dimension:dim.id,bell});props.set(KINGDOM_KEY,charter);
 const world={getAbsoluteTime:()=>t,getDynamicProperty:k=>props.get(k),setDynamicProperty(k,v){if(fail){fail=false;throw Error('write')}if(v===undefined)props.delete(k);else props.set(k,v)},getEntity:id=>entities.find(e=>e.id===id&&e.isValid&&loaded),getAllPlayers:()=>[p]};
 const deps={world,form:async(_p,title,body,rows)=>{forms.push({title,body,rows});hook(forms.length);return answers.shift()},space:()=>{},safeNear:(_d,pos)=>ground?{x:pos.x+.5,y:pos.y,z:pos.z+.5}:undefined,notice:(_p,s)=>msgs.push(s),report:(...args)=>errors.push(args)};
 const visit=setupMerchantVisit(deps);return {props,entities,msgs,errors,forms,dim,p,town,charter,world,visit,deps,answers:a=>answers=a,hook:f=>hook=f,clock:n=>t=n,ground:v=>ground=v,occupied:v=>occupied=v,loaded:v=>loaded=v,fail:()=>fail=true};
}
function invite(f){assert.equal(f.visit.invite(f.p,f.town,f.charter),'ok');return f.entities.at(-1)}
test('only founder can invite one temporary merchant on a clear safe floor, without changing blocks',()=>{
 const f=fixture();f.p.id='visitor';assert.equal(f.visit.invite(f.p,f.town,f.charter),'invalid');f.p.id='owner';f.occupied(true);assert.equal(f.visit.invite(f.p,f.town,f.charter),'space');f.occupied(false);f.ground(false);assert.equal(f.visit.invite(f.p,f.town,f.charter),'space');f.ground(true);const e=invite(f);assert.equal(e.typeId,VISIT_TYPE);assert.ok(e.hasTag(VISIT_TAG));assert.equal(f.visit.load().expires,200+VISIT_DURATION);assert.equal(f.visit.invite(f.p,f.town,f.charter),'active');assert.equal(f.entities.length,1);
});
test('interaction is limited to current tagged real visitor, valid charter, six blocks, and a live visit',()=>{
 const f=fixture(),e=invite(f);f.p.location={...e.location};assert.equal(f.visit.canInteract(f.p,e),true);
 f.p.location.x+=7;assert.equal(f.visit.canInteract(f.p,e),false);f.p.location={...e.location};f.p.getGameMode=()=>GameMode.Spectator;assert.equal(f.visit.canInteract(f.p,e),false);f.p.getGameMode=()=>GameMode.Survival;
 f.props.delete(KINGDOM_KEY);assert.equal(f.visit.canInteract(f.p,e),false);f.props.set(KINGDOM_KEY,f.charter);f.clock(200+VISIT_DURATION);assert.equal(f.visit.canInteract(f.p,e),false);f.visit.tick();assert.equal(e.isValid,false);
});
test('unloaded visitor is never taken as dead; after expiry an old visitor is retired only on load',()=>{
 const f=fixture(),old=invite(f);f.loaded(false);assert.equal(f.visit.invite(f.p,f.town,f.charter),'invalid');f.loaded(true);assert.equal(f.visit.invite(f.p,f.town,f.charter),'active');
 f.clock(200+VISIT_DURATION);const newer=invite(f);assert.equal(old.isValid,false);assert.equal(newer.isValid,true);
 const orphan={typeId:VISIT_TYPE,id:'old-unloaded',isValid:true,hasTag:t=>t===VISIT_TAG,remove(){this.isValid=false}};f.visit.onLoad(orphan);assert.equal(orphan.isValid,false);f.visit.onLoad(newer);assert.equal(newer.isValid,true);
 const natural={typeId:VISIT_TYPE,isValid:true,hasTag:()=>false,remove(){this.isValid=false}};f.visit.onLoad(natural);assert.equal(natural.isValid,true);
});
test('cancel, stale charter, moving or stale visit record during the invitation form never spawn',async()=>{
 for(const change of ['cancel','charter','move','race']){const f=fixture();f.answers(change==='cancel'?[0,1]:[0,0]);f.hook(n=>{if(n===2){if(change==='charter')f.props.delete(KINGDOM_KEY);if(change==='move')f.p.location.x=60;if(change==='race')f.props.set(VISIT_KEY,'other')}});await f.visit.openAtBell(f.p,f.town);assert.equal(f.entities.length,0,change);}
});
test('only founder can end a visit, including one not currently loaded',async()=>{
 const f=fixture(),e=invite(f);f.p.id='visitor';f.answers([0,0]);await f.visit.openAtBell(f.p,f.town);assert.ok(f.props.has(VISIT_KEY));f.p.id='owner';
 // Entity itself is not resolvable, while the home remains loaded.
 f.world.getEntity=()=>undefined;f.answers([0,0]);await f.visit.openAtBell(f.p,f.town);assert.equal(f.props.has(VISIT_KEY),false);assert.equal(e.isValid,true);f.visit.onLoad(e);assert.equal(e.isValid,false);
});
test('write failure after spawn retires the new merchant and prevents a phantom visit',()=>{
 const f=fixture();f.fail();assert.equal(f.visit.invite(f.p,f.town,f.charter),'error');assert.equal(f.entities.length,1);assert.equal(f.entities[0].isValid,false);assert.equal(f.props.has(VISIT_KEY),false);
});
test('the trade window revalidates merchant identity and distance after every form',async()=>{
 const f=fixture(),e=invite(f);f.p.location={...e.location};f.answers([0,0]);f.hook(()=>{f.p.location.x+=12});let spaces=0;f.deps.space=()=>{spaces++;return {}};const v=setupMerchantVisit(f.deps);await v.trade(f.p,e);assert.equal(spaces,0);assert.equal(f.forms.length,1);
});
test('main lifecycle wiring uses compass interaction, bounded polling, and late-load cleanup',()=>{
 const s=fs.readFileSync('Hakkai_v7.1.0/BehaviorPack/scripts/main.js','utf8');for(const phrase of ['merchantVisit.openAtBell(p,t)','merchantVisit.canInteract(p,e.target)','merchantVisit.trade(p,target)','merchantVisit.onLoad(entity)','merchantVisit.tick()'])assert.ok(s.includes(phrase),phrase);
});
test('merchant has independent procedural model, non-spawning non-hostile entity and coherent material assets',()=>{
 const b=JSON.parse(fs.readFileSync('Hakkai_v7.1.0/BehaviorPack/entities/kingdom_merchant.json'))['minecraft:entity'];assert.equal(b.description.is_spawnable,false);assert.equal(b.components['minecraft:type_family'].family.includes('monster'),false);assert.ok(!b.components['minecraft:attack']);
 const g=JSON.parse(fs.readFileSync('Hakkai_v7.1.0/ResourcePack/models/entity/kingdom_merchant.geo.json'))['minecraft:geometry'][0];assert.equal(g.description.texture_width,1024);assert.equal(g.description.texture_height,1024);for(const bone of ['head','hat','pack','arm_l','arm_r','leg_0','leg_1'])assert.ok(g.bones.some(x=>x.name===bone));
 for(const suffix of ['.png','_mer.png','_n.png','.texture_set.json'])assert.ok(fs.existsSync(`Hakkai_v7.1.0/ResourcePack/textures/entity/kingdom_merchant${suffix}`));
});
test('failed merchant tagging removes only the new entity and does not claim a visit',()=>{
 const f=fixture(),original=f.dim.spawnEntity;f.dim.spawnEntity=(type,pos)=>{const e=original(type,pos);e.addTag=()=>false;e.hasTag=()=>false;return e};assert.equal(f.visit.invite(f.p,f.town,f.charter),'error');assert.equal(f.entities[0].isValid,false);assert.equal(f.props.has(VISIT_KEY),false);
});
test('an expired old unloaded visitor cannot trade after a new one is invited',()=>{
 const f=fixture(),old=invite(f);f.world.getEntity=()=>undefined;f.clock(200+VISIT_DURATION);const newer=invite(f);f.p.location={...old.location};assert.equal(f.visit.canInteract(f.p,old),false);assert.equal(f.visit.canInteract(f.p,newer),true);f.visit.onLoad(old);assert.equal(old.isValid,false);assert.equal(newer.isValid,true);
});
test('actual interaction path exchanges the verified item and keeps daily stock after visitor leaves',async()=>{
 const f=fixture(),e=invite(f);f.p.location={...e.location};
 class Item{constructor(typeId,amount=1,enchant){Object.assign(this,{typeId,amount,enchant,maxAmount:typeId==='minecraft:enchanted_book'?1:64})}clone(){return new Item(this.typeId,this.amount,this.enchant)}isStackableWith(o){return this.typeId===o.typeId&&this.enchant===o.enchant}getComponent(){return this.enchant&&{getEnchantments:()=>[{type:{id:'minecraft:swift_sneak'},level:3}]}}}
 const slots=[new Item('minecraft:emerald',64),new Item('minecraft:book',2),undefined],container={size:3,getItem:i=>slots[i]?.clone(),setItem:(i,x)=>slots[i]=x?.clone()};f.deps.space=()=>container;
 f.world.getLootTableManager=()=>({getLootTable:()=>({}),generateLootFromTable:()=>[new Item('minecraft:enchanted_book',1,true)]});const v=setupMerchantVisit(f.deps);f.answers([0,0]);await v.trade(f.p,e);assert.equal(slots[0].amount,24);assert.equal(slots[1].amount,1);assert.equal(slots[2].typeId,'minecraft:enchanted_book');const stock=f.props.get('hakkai:kingdom_merchant_v1');assert.equal(JSON.parse(stock).sold,1);f.clock(200+VISIT_DURATION);v.tick();assert.equal(e.isValid,false);assert.equal(f.props.get('hakkai:kingdom_merchant_v1'),stock);
});
test('visit does not spawn if its expiration cannot be represented safely',()=>{
 const f=fixture();f.clock(Number.MAX_SAFE_INTEGER-1);assert.equal(f.visit.invite(f.p,f.town,f.charter),'error');assert.equal(f.entities.length,0);
});
test('an entity lookup error cannot be mistaken for an unloaded old visitor',()=>{
 const f=fixture(),old=invite(f);f.clock(200+VISIT_DURATION);f.world.getEntity=()=>{throw Error('lookup failure')};assert.equal(f.visit.invite(f.p,f.town,f.charter),'error');assert.equal(f.entities.length,1);assert.equal(old.isValid,true);assert.equal(f.visit.load().entity,old.id);
});
test('live merchant interaction opens the discovery-and-museum material trade without changing book stock',async()=>{
 const f=fixture(),e=invite(f);f.p.location={...e.location};
 class Item{constructor(typeId,amount=1){Object.assign(this,{typeId,amount,maxAmount:64})}clone(){return new Item(this.typeId,this.amount)}isStackableWith(o){return this.typeId===o.typeId}}
 const slots=[new Item('minecraft:emerald',32),new Item('hakkai:chronicle_fragment',5),undefined,undefined],container={size:4,getItem:i=>slots[i]?.clone(),setItem:(i,x)=>slots[i]=x?.clone()};
 f.deps.space=()=>container;f.deps.ItemStack=Item;let seen;f.deps.getProgress=(p,charter)=>{seen=[p.id,charter];return {discoveries:3,species:2}};
 const v=setupMerchantVisit(f.deps);f.answers([6,1,0]);await v.trade(f.p,e);assert.deepEqual(seen,['owner',f.charter]);assert.deepEqual(slots.map(x=>x&&[x.typeId,x.amount]),[['minecraft:emerald',28],['hakkai:chronicle_fragment',4],['hakkai:display_lamp',2],undefined]);assert.equal(f.props.has('hakkai:kingdom_merchant_v1'),false);assert.equal(JSON.parse(f.props.get('hakkai:merchant_supplies_v1')).sold,2);assert.equal(e.isValid,true);
});
test('material offer is cancelled if the merchant disappears while confirmation is open',async()=>{
 const f=fixture(),e=invite(f);f.p.location={...e.location};f.deps.getProgress=()=>({discoveries:3,species:2});f.deps.ItemStack=class{constructor(){throw Error('must not create items')}};let inventory=0;f.deps.space=()=>{inventory++};const v=setupMerchantVisit(f.deps);f.answers([3,0,0]);f.hook(n=>{if(n===3)e.isValid=false});await v.trade(f.p,e);assert.equal(inventory,0);assert.equal(f.props.has('hakkai:merchant_supplies_v1'),false);
});
test('invitation refuses native-query changes and concurrent reentrant invitations',()=>{
 for(const why of ['charter','owner','distance','record','time','ground','occupied','reentrant']){
  const f=fixture(),original=f.deps.safeNear;let calls=0,nested;f.deps.safeNear=(...args)=>{const at=original(...args);if(++calls===1){if(why==='charter')f.props.delete(KINGDOM_KEY);if(why==='owner')f.p.id='other';if(why==='distance')f.p.location.x=100;if(why==='record')f.props.set(VISIT_KEY,'other');if(why==='time')f.clock(200+VISIT_DURATION);if(why==='ground')f.ground(false);if(why==='occupied')f.occupied(true);if(why==='reentrant')nested=v.invite(f.p,f.town,f.charter);}return at};const v=setupMerchantVisit(f.deps),result=v.invite(f.p,f.town,f.charter);
  if(why==='reentrant'){assert.equal(nested,'active');assert.equal(result,'ok');assert.equal(f.entities.filter(e=>e.isValid).length,1);}else{assert.notEqual(result,'ok',why);assert.equal(f.entities.filter(e=>e.isValid).length,0,why);if(why==='record')assert.equal(f.props.get(VISIT_KEY),'other');else assert.equal(f.props.has(VISIT_KEY),false,why);}
 }
});
test('merchant spawn callbacks cannot commit after changed visitor, world or clearance',()=>{
 for(const why of ['moved','despawn','charter','record','ground','occupied']){
  const f=fixture(),spawn=f.dim.spawnEntity;f.dim.spawnEntity=(...args)=>{const e=spawn(...args);if(why==='moved')e.location.x++;if(why==='despawn')e.isValid=false;if(why==='charter')f.props.delete(KINGDOM_KEY);if(why==='record')f.props.set(VISIT_KEY,'other');if(why==='ground')f.ground(false);if(why==='occupied')f.occupied(true);return e};
  assert.equal(f.visit.invite(f.p,f.town,f.charter),'error',why);assert.ok(f.entities.every(e=>!e.isValid),why);if(why==='record')assert.equal(f.props.get(VISIT_KEY),'other');else assert.equal(f.props.has(VISIT_KEY),false,why);
 }
});
test('an ambiguous visit write after mutation rolls back only the new record and retires the new visitor',()=>{
 const f=fixture(),write=f.world.setDynamicProperty;let thrown=false;f.world.setDynamicProperty=(k,v)=>{write(k,v);if(k===VISIT_KEY&&!thrown){thrown=true;throw Error('after mutation')}};
 assert.equal(f.visit.invite(f.p,f.town,f.charter),'error');assert.equal(f.props.has(VISIT_KEY),false);assert.ok(f.entities.every(e=>!e.isValid));
});
test('post-write changes are not announced as a successful visit and never overwrite another visit',()=>{
 for(const why of ['charter','record','distance','moved']){const f=fixture(),write=f.world.setDynamicProperty;let once=false;f.world.setDynamicProperty=(k,v)=>{write(k,v);if(k!==VISIT_KEY||once)return;once=true;if(why==='charter')f.props.delete(KINGDOM_KEY);if(why==='record')f.props.set(VISIT_KEY,'another visit');if(why==='distance')f.p.location.x=100;if(why==='moved')f.entities[0].location.x++};assert.equal(f.visit.invite(f.p,f.town,f.charter),'error',why);assert.ok(f.entities.every(e=>!e.isValid),why);assert.equal(f.props.get(VISIT_KEY),why==='record'?'another visit':undefined,why);}
});
test('a second manager committing during spawn does not cause the first to overwrite its record',()=>{
 const f=fixture(),other=setupMerchantVisit(f.deps),spawn=f.dim.spawnEntity;let called=false;f.dim.spawnEntity=(...args)=>{const e=spawn(...args);if(!called){called=true;assert.equal(other.invite(f.p,f.town,f.charter),'ok');}return e};assert.equal(f.visit.invite(f.p,f.town,f.charter),'error');const live=f.entities.filter(e=>e.isValid);assert.equal(live.length,1);assert.equal(f.visit.load().entity,live[0].id);
});
test('ending a visitor rechecks the charter and record across native entity lookup',async()=>{
 for(const change of ['record','charter','distance']){const f=fixture(),e=invite(f),get=f.world.getEntity;f.world.getEntity=id=>{const result=get(id);if(change==='record')f.props.set(VISIT_KEY,'replacement');if(change==='charter')f.props.delete(KINGDOM_KEY);if(change==='distance')f.p.location.x=100;return result};f.answers([0,0]);await f.visit.openAtBell(f.p,f.town);assert.equal(e.isValid,true,change);assert.equal(f.props.get(VISIT_KEY),change==='record'?'replacement':JSON.stringify({v:1,charter:f.charter,owner:'owner',entity:e.id,dimension:f.dim.id,bell:f.town.l,expires:200+VISIT_DURATION}),change);assert.ok(!f.msgs.some(m=>m.includes('終了しました')),change);}
});
test('ending a visitor never erases a newer record created during entity retirement',async()=>{
 const f=fixture(),e=invite(f),remove=e.remove;e.remove=function(){remove.call(this);f.props.set(VISIT_KEY,'replacement')};f.answers([0,0]);await f.visit.openAtBell(f.p,f.town);assert.equal(e.isValid,false);assert.equal(f.props.get(VISIT_KEY),'replacement');assert.ok(!f.msgs.some(m=>m.includes('終了しました')));
});
test('ending a visitor reports no success if writing the deletion fails',async()=>{
 const f=fixture(),e=invite(f);f.fail();f.answers([0,0]);await f.visit.openAtBell(f.p,f.town);assert.equal(e.isValid,false);assert.ok(f.props.has(VISIT_KEY));assert.ok(!f.msgs.some(m=>m.includes('終了しました')));assert.ok(f.errors.length);
});
test('visitor ledger displays approximate remaining time without promising the merchant is loaded',async()=>{
 const f=fixture();invite(f);f.clock(1200);f.answers([1]);await f.visit.openAtBell(f.p,f.town);assert.match(f.forms[0].body,/残り約250秒/);assert.match(f.forms[0].body,/読込中・生存中とは限りません/);assert.equal(f.props.get(VISIT_KEY)!==undefined,true);
 f.clock(200+VISIT_DURATION);f.forms.length=0;f.answers([1]);await f.visit.openAtBell(f.p,f.town);assert.match(f.forms[0].body,/現在は訪問していません/);
});
test('founder may opt into one automatic visit on subsequent days, and turn it off',async()=>{
 const f=fixture();f.answers([2,0]);await f.visit.openAtBell(f.p,f.town);assert.equal(f.visit.loadAuto().day,0);f.visit.tick();assert.equal(f.entities.length,0);f.clock(24000);f.visit.tick();assert.equal(f.entities.length,1);assert.equal(f.visit.loadAuto().day,1);f.visit.tick();assert.equal(f.entities.length,1);f.clock(24000+VISIT_DURATION);f.visit.tick();assert.equal(f.entities[0].isValid,false);f.visit.tick();assert.equal(f.entities.length,1);f.clock(48000);f.visit.tick();assert.equal(f.entities.length,2);
 f.answers([2,0]);await f.visit.openAtBell(f.p,f.town);assert.equal(f.props.has(VISIT_AUTO_KEY),false);assert.equal(f.entities[1].isValid,true);
});
test('automatic visits require owner, loaded bell, consent and a safe floor; a day without free floor is retried a minute later',async()=>{
 for(const why of ['owner-away','not-loaded','ground','occupied','stale-charter']){const f=fixture();f.answers([2,0]);await f.visit.openAtBell(f.p,f.town);f.clock(24000);if(why==='owner-away')f.p.location.x=100;if(why==='not-loaded')f.loaded(false);if(why==='ground')f.ground(false);if(why==='occupied')f.occupied(true);if(why==='stale-charter')f.props.delete(KINGDOM_KEY);f.visit.tick();assert.equal(f.entities.length,0,why);if(why==='ground'||why==='occupied'){f.ground(true);f.occupied(false);f.visit.tick();assert.equal(f.entities.length,0,why);for(let i=0;i<AUTO_RETRY/20;i++)f.visit.tick();assert.equal(f.entities.length,1,why);assert.equal(f.msgs.filter(m=>/空いた床がありません/.test(m)).length,1,why);}}
});
test('automatic opt-in requires confirmation and rechecks consent and charter',async()=>{
 for(const why of ['cancel','charter','moved','race','non-owner']){const f=fixture();if(why==='non-owner')f.p.id='other';f.answers(why==='cancel'?[2,1]:[2,0]);f.hook(n=>{if(n!==2)return;if(why==='charter')f.props.delete(KINGDOM_KEY);if(why==='moved')f.p.location.x=100;if(why==='race')f.props.set(VISIT_AUTO_KEY,'other')});await f.visit.openAtBell(f.p,f.town);if(why==='race')assert.equal(f.props.get(VISIT_AUTO_KEY),'other');else assert.equal(f.props.has(VISIT_AUTO_KEY),false,why);}
});
test('automatic visit never overwrites a consent change during player lookup',async()=>{
 const f=fixture();f.answers([2,0]);await f.visit.openAtBell(f.p,f.town);f.clock(24000);f.world.getAllPlayers=()=>{f.props.delete(VISIT_AUTO_KEY);return [f.p]};f.visit.tick();assert.equal(f.props.has(VISIT_AUTO_KEY),false);assert.equal(f.entities.length,0);
});
test('withdrawing consent during automatic spawn removes the new visitor and preserves changed consent',async()=>{
 const f=fixture();f.answers([2,0]);await f.visit.openAtBell(f.p,f.town);const spawn=f.dim.spawnEntity;f.dim.spawnEntity=(type,at)=>{const e=spawn(type,at);f.props.delete(VISIT_AUTO_KEY);return e};f.clock(24000);f.visit.tick();assert.equal(f.entities.length,1);assert.equal(f.entities[0].isValid,false);assert.equal(f.props.has(VISIT_KEY),false);assert.equal(f.props.has(VISIT_AUTO_KEY),false);
});
