import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {GameMode,Difficulty} from '@minecraft/server';
import {setupNineWorldWar,initialWorldTheater,simulateTheater,WORLD_WAR_FACTIONS,WORLD_WAR_DIMENSIONS,bossCleared} from '../addons/hakkai/BehaviorPack/scripts/nine_world_war.js';
import {territoryAt,territoryCenter,bordering} from '../addons/hakkai/BehaviorPack/scripts/territory_war.js';
import {setupVillageCampaign} from '../addons/hakkai/BehaviorPack/scripts/village_campaign.js';
function fixture(){
 const props=new Map(),players=[],entities=[],errors=[],messages=[];let absolute=0,other=false,loaded=true,fail=false,sequence=0,peace=false;
 const dimensions=Object.fromEntries(WORLD_WAR_DIMENSIONS.map(id=>[id,{id,isChunkLoaded:()=>loaded,getBlock:()=>({typeId:'minecraft:bell'}),getBlockFromRay:()=>undefined,getPlayers(q){return players.filter(p=>p.isValid&&p.dimension.id===id&&Math.hypot(p.location.x-q.location.x,p.location.y-q.location.y,p.location.z-q.location.z)<=q.maxDistance)},getEntities(q={}){return entities.filter(e=>e.isValid&&e.dimension.id===id&&(!q.tags||q.tags.every(x=>e.tags.has(x)))&&(!q.families||q.families.every(x=>e.families.includes(x)))&&(!q.location||Math.hypot(e.location.x-q.location.x,e.location.y-q.location.y,e.location.z-q.location.z)<=q.maxDistance))},spawnEntity(type,location){if(fail)throw Error('spawn failure');const e={id:`e${++sequence}`,isValid:true,typeId:type,dimension:this,location:{...location},families:type==='minecraft:villager_v2'?['villager']:[],tags:new Set(),events:[],effects:[],damage:[],addTag(x){this.tags.add(x)},hasTag(x){return this.tags.has(x)},triggerEvent(x){this.events.push(x)},addEffect(...x){this.effects.push(x)},getComponent(){return {effectiveMax:60,setCurrentValue(){}}},applyDamage(n){this.damage.push(n)},applyImpulse(v){this.impulse=v},remove(){this.isValid=false}};entities.push(e);return e;}}]));
 const d=dimensions['minecraft:overworld'],p={id:'player',isValid:true,dimension:d,location:{x:0,y:80,z:0},cleared:true,getGameMode:()=>GameMode.Survival,getDynamicProperty:k=>k==='hakkai:time_warden_clear'&&p.cleared?1:undefined,sendMessage:m=>messages.push(m)};players.push(p);
 const town={key:'town:minecraft:overworld:0:80:0',d,l:{x:0,y:80,z:0}};
 const world={getAllPlayers:()=>players,getDynamicProperty:k=>props.get(k),getDynamicPropertyIds:()=>[...props.keys()],setDynamicProperty:(k,v)=>v===undefined?props.delete(k):props.set(k,v),getDimension:id=>dimensions[id],getAbsoluteTime:()=>absolute,getDifficulty:()=>peace?Difficulty.Peaceful:Difficulty.Normal,gameRules:{doMobSpawning:true}};
 const args={world,safeNear:(_d,at)=>at,random:()=>.25,otherActive:()=>other,report:(...x)=>errors.push(x)},war=setupNineWorldWar(args);
 return {props,players,entities,errors,messages,dimensions,p,town,world,args,war,tick:t=>war.tick(t),setAbs:x=>absolute=x,setOther:x=>other=x,setLoaded:x=>loaded=x,setFail:x=>fail=x,setPeace:x=>peace=x};
}
function replace(f,fn){const a=f.war.load();fn(a);f.world.setDynamicProperty('hakkai:nine_world_war_v1',JSON.stringify(a));}
function setupBattle(f,attacker,defender,industry={alliance:0,raiders:0}){assert.ok(f.war.create(f.p,f.town));replace(f,a=>{a.industry=industry;const m=a.worlds[0],ai=m.factions.indexOf(attacker),di=m.factions.indexOf(defender);m.owners.fill(di);m.owners[1]=ai;m.due=100000;m.realDue=0;});const pos=territoryCenter(f.war.load().worlds[0],0);f.p.location={...pos,y:80};for(let t=0;t<=1200;t+=10)f.tick(t);assert.equal(f.war.active(),true,JSON.stringify(f.errors.map(x=>String(x[1]))));}
function kill(f,e){f.war.onDeath({deadEntity:e});e.isValid=false;}
function fullFight(f,defender){for(let t=1210;t<=1600;t+=10){f.tick(t);const live=f.entities.filter(x=>x.isValid);assert.ok(live.length<=6);if(f.entities.length===10)break;if(live.length===6){const targets=live.filter(x=>defender(x));for(const e of targets.slice(0,2))kill(f,e);}}assert.equal(f.entities.length,10);for(const e of f.entities.filter(e=>e.isValid&&defender(e)))kill(f,e);f.tick(1610);f.tick(1620);}
test('all nine worlds start with all 11 forces, randomly located capturable capitals',()=>{
 const layouts=new Set();for(let seed=1;seed<120;seed++){const m=initialWorldTheater(seed,WORLD_WAR_DIMENSIONS[0],{x:0,y:80,z:0});assert.equal(new Set(m.factions).size,11);assert.equal(new Set(m.owners).size,11);assert.equal(new Set(m.capitals).size,11);for(let i=0;i<11;i++)assert.equal(m.owners[m.capitals[i]],i);layouts.add(JSON.stringify(m.owners));}assert.ok(layouts.size>100);
 const f=fixture();assert.ok(f.war.create(f.p,f.town));const a=f.war.load();assert.equal(a.worlds.length,9);assert.deepEqual(a.worlds.map(w=>w.dimension),WORLD_WAR_DIMENSIONS);for(const w of a.worlds)assert.deepEqual([...w.factions].sort(),[...WORLD_WAR_FACTIONS].sort());
});
test('every vanished army reliably takes a sector back, including after losing its own initial capital',()=>{
 for(let i=0;i<11;i++){let m=initialWorldTheater(345,'minecraft:overworld',{x:0,y:80,z:0});m.owners.fill((i+1)%11);m.round=i;m=simulateTheater(m);assert.equal(m.owners.filter(x=>x===i).length,1);assert.equal(m.history.at(-1).mode,'return');}
 // Capitals are not protected during ordinary invasions either.
 let captured=false;for(let seed=1;seed<100&&!captured;seed++){let m=initialWorldTheater(seed,'minecraft:overworld',{x:0,y:80,z:0});for(let n=0;n<500;n++){m=simulateTheater(m);if(m.capitals.some((c,i)=>m.owners[c]!==i)){captured=true;break;}}}assert.equal(captured,true);
});
test('background wars continue in all worlds without spawning, capped per tick and pause safely',()=>{
 const f=fixture();assert.ok(f.war.create(f.p,f.town));f.players.length=0;f.setAbs(6000);f.tick(0);assert.deepEqual(f.war.load().worlds.map(m=>m.round),Array(9).fill(1));assert.equal(f.entities.length,0);f.setAbs(9999999);f.tick(10);assert.deepEqual(f.war.load().worlds.map(m=>m.round),Array(9).fill(2));f.tick(20);assert.deepEqual(f.war.load().worlds.map(m=>m.round),Array(9).fill(2));const id=f.war.load().id;assert.ok(f.war.enable(false,id));f.setAbs(10009999);f.tick(30);assert.equal(f.war.load().worlds[0].round,2);assert.ok(f.war.clear(id));
});
test('v7.2.5: any player can create or resume (no boss clear needed); legacy-facing village controller does not raid for allied territory',()=>{
 const f=fixture();f.p.cleared=false;assert.equal(bossCleared(f.p),false);assert.ok(f.war.create(f.p,f.town));const id=f.war.load().id;assert.ok(f.war.enable(false,id));assert.ok(f.war.enable(true,id,f.p));
 replace(f,a=>{const m=a.worlds[0];m.owners[territoryAt(m,f.town.l)]=m.factions.indexOf('alliance');});let ledger={goods:0,warWins:0};const campaign=setupVillageCampaign({world:f.world,system:{},read:()=>ledger,save:(_t,v)=>ledger=v,war:{active:()=>false},getTerritory:t=>f.war.viewTown(t)});assert.equal(campaign.configure(f.town,true,{faction:'territory',tier:1}),false);
});
test('alliance soldiers and villagers fight undead, can take enemy territory and never target each other in scripted combat',()=>{
 const f=fixture();setupBattle(f,'alliance','undead');for(let t=1210;t<=1370;t+=10)f.tick(t);let allies=f.entities.filter(e=>e.typeId==='minecraft:villager_v2'||e.typeId==='minecraft:iron_golem'),undead=f.entities.filter(e=>e.typeId==='minecraft:zombie'||e.typeId==='minecraft:husk'||e.typeId==='minecraft:skeleton');assert.ok(allies.some(e=>e.typeId==='minecraft:villager_v2'));assert.ok(undead.length);assert.ok(allies.every(e=>e.effects.some(x=>x[0]==='resistance')));assert.ok(undead.every(e=>e.effects.some(x=>x[0]==='strength')));
 // Move two opponents close and verify script damage targets the opposite side.
 allies[0].location={x:-191,y:80,z:-192};undead[0].location={x:-190,y:80,z:-192};f.tick(1380);f.tick(1420);assert.ok(allies[0].damage.length>0);assert.ok(undead[0].damage.length>0);
 // Fill slots, eliminating only defenders; the assault awards the sector.
 fullFight(f,e=>['minecraft:zombie','minecraft:husk','minecraft:skeleton'].includes(e.typeId));const m=f.war.load().worlds[0];assert.equal(m.factions[m.owners[0]],'alliance');assert.equal(m.history.at(-1).mode,'real');assert.ok(f.entities.every(e=>!e.isValid));
});
test('raiders and undead both spawn native units and fight as opposing sides',()=>{
 const f=fixture();setupBattle(f,'raiders','undead');fullFight(f,e=>['minecraft:zombie','minecraft:husk','minecraft:skeleton'].includes(e.typeId));assert.ok(f.entities.some(e=>e.typeId==='minecraft:vindicator'));assert.ok(f.entities.some(e=>e.typeId==='minecraft:pillager'));assert.ok(f.entities.some(e=>e.typeId==='minecraft:skeleton'));const m=f.war.load().worlds[0];assert.equal(m.factions[m.owners[0]],'raiders');
});
test('stop, restart and failed spawn do not award territory',()=>{
 for(const mode of ['stop','restart','unloaded','spawn']){const f=fixture();if(mode==='uncleared'){assert.ok(f.war.create(f.p,f.town));replace(f,a=>{a.worlds[0].due=100000;a.worlds[0].realDue=0;});const m=f.war.load().worlds[0],i=m.owners.findIndex((_,i)=>i!==12&&bordering(m,i).length),c=territoryCenter(m,i);f.p.location={...c,y:80};const q={...f.p,id:'uncleared',getDynamicProperty:()=>undefined};f.players.push(q);for(let t=0;t<=1500;t+=10)f.tick(t);assert.equal(f.war.active(),false);continue;}
 setupBattle(f,'alliance','undead');const old=f.war.load().worlds[0].owners.slice();if(mode==='stop')f.war.enable(false,f.war.load().id);if(mode==='unloaded')f.setLoaded(false);if(mode==='spawn')f.setFail(true);
 if(mode==='restart'){f.tick(1210);const fresh=setupNineWorldWar(f.args);fresh.tick(1220);assert.equal(fresh.load().phase,'ready');assert.deepEqual(fresh.load().worlds[0].owners,old);assert.ok(f.entities.every(e=>!e.isValid));continue;}
 for(let t=1210;t<=2300;t+=10)f.tick(t);assert.equal(f.war.active(),false,mode);assert.deepEqual(f.war.load().worlds[0].owners,old,mode);
 }
});
test('menu requires consent (no clear record since v7.2.5) and revalidates location after confirmation',async()=>{
 const src=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8'),code=src.slice(src.indexOf('async function nineWorldWarMenu('),src.indexOf('async function warStrategyMenu('));for(const mode of ['accept','decline','moved','locked']){const f=fixture();let count=0,created=0;f.p.cleared=mode!=='locked';const ctx={nineWorldWar:{load:()=>undefined,create:()=>{created++;return true}},bossCleared,ns:'hakkai:',refreshTown:()=>true,notice:()=>{},report:()=>{},dist:(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),form:async(_p,_title,body)=>{if(++count===1)return 0;assert.match(body,/無人/);if(mode==='moved')f.p.location.x=100;return mode==='decline'?1:0;}};vm.createContext(ctx);vm.runInContext(code,ctx);await ctx.nineWorldWarMenu(f.p,f.town);assert.equal(created,mode==='accept'||mode==='locked'?1:0);}
});
test('all nine dimensions can hold a witnessed battle and never run simultaneous fights',()=>{
 for(let d=0;d<9;d++){const f=fixture();assert.ok(f.war.create(f.p,f.town));replace(f,a=>{const m=a.worlds[d];m.owners.fill(m.factions.indexOf('undead'));m.owners[1]=m.factions.indexOf('alliance');m.due=100000;m.realDue=0;});const m=f.war.load().worlds[d],at=territoryCenter(m,0);f.p.dimension=f.dimensions[m.dimension];f.p.location={...at,y:80};for(let t=0;t<=1200;t+=10)f.tick(t);assert.equal(f.war.active(),true,m.dimension);for(let t=1210;t<1320;t+=10)f.tick(t);assert.ok(f.entities.length);assert.ok(f.entities.every(e=>e.dimension.id===m.dimension));}
});
test('v7.2.5: a newcomer without a boss record joins the battle instead of stopping it',()=>{
 const f=fixture();setupBattle(f,'alliance','undead');f.tick(1210);const before=f.war.load().worlds[0].owners;const q={...f.p,id:'newcomer',getDynamicProperty:()=>undefined};f.players.push(q);f.tick(1220);f.tick(1230);assert.equal(f.war.active(),true);assert.deepEqual(f.war.load().worlds[0].owners,before);
});
test('ambiguous battle reservation and ambiguous result are recovered without repeat conquest',()=>{
 for(const mode of ['start','finish']){const f=fixture();if(mode==='start'){assert.ok(f.war.create(f.p,f.town));replace(f,a=>{const m=a.worlds[0];m.owners.fill(m.factions.indexOf('undead'));m.owners[1]=m.factions.indexOf('alliance');m.due=100000;m.realDue=0;});const at=territoryCenter(f.war.load().worlds[0],0);f.p.location={...at,y:80};for(let t=0;t<1200;t+=10)f.tick(t);}else setupBattle(f,'alliance','undead');
 const old=f.world.setDynamicProperty;let once=true;f.world.setDynamicProperty=(key,value)=>{old(key,value);if(once&&key==='hakkai:nine_world_war_v1'&&JSON.parse(value).phase===(mode==='start'?'battle':'ready')){once=false;throw Error('written then failed');}};
 if(mode==='start'){f.tick(1200);assert.equal(f.war.active(),false);assert.equal(f.war.load().phase,'battle');f.tick(1210);assert.equal(f.war.load().phase,'ready');assert.equal(f.entities.length,0);}
 else{fullFight(f,e=>['minecraft:zombie','minecraft:husk','minecraft:skeleton'].includes(e.typeId));assert.equal(f.war.active(),true);assert.equal(f.war.load().worlds[0].history.length,1);f.tick(1630);assert.equal(f.war.active(),false);assert.equal(f.war.load().worlds[0].history.length,1);}
 }
});
test('realm forces can attack and capture the player-allied sector, with the special realm soldier events',()=>{
 const f=fixture();setupBattle(f,'realm_0','alliance');fullFight(f,e=>e.typeId==='minecraft:villager_v2'||e.typeId==='minecraft:iron_golem');const realm=f.entities.filter(e=>e.typeId.startsWith('hakkai:foe_0_'));assert.equal(realm.length,5);assert.ok(realm.every(e=>e.events.includes('hakkai:frontline')));assert.equal(realm.filter(e=>e.events.includes('hakkai:territory_captain')).length,1);const m=f.war.load().worlds[0];assert.equal(m.factions[m.owners[0]],'realm_0');
});
test('squad scripted attacks respect blocking terrain',()=>{
 const f=fixture();setupBattle(f,'alliance','undead');for(let t=1210;t<=1370;t+=10)f.tick(t);const ally=f.entities.find(e=>e.typeId==='minecraft:villager_v2'),enemy=f.entities.find(e=>e.typeId==='minecraft:zombie');ally.location={x:-191,y:80,z:-192};enemy.location={x:-190,y:80,z:-192};f.p.dimension.getBlockFromRay=()=>({block:{}});for(let t=1380;t<=1460;t+=10)f.tick(t);assert.equal(ally.damage.length,0);assert.equal(enemy.damage.length,0);
});
test('industry upgrades both armies from active world events and ally-controlled physical factory production',()=>{
 const f=fixture();assert.ok(f.war.create(f.p,f.town));const old=f.war.load();assert.equal(f.war.gunTier(),4,'v2.3 銃の使用条件は撤廃');assert.equal(f.war.factoryCanProduce({industryTier:1}),false);f.setAbs(6000);f.players.length=0;f.tick(0);const after=f.war.load();assert.ok(after.industry.raiders>0);assert.ok(after.industry.alliance>0);assert.deepEqual(after.worlds.map(x=>x.round),Array(9).fill(1));
 const m=after.worlds[0],i=m.factions.indexOf('alliance'),cell=m.owners.indexOf(i),c=territoryCenter(m,cell),block={dimension:f.town.d,location:{...c,y:80}};f.war.factoryProduced(block,100);assert.equal(f.war.load().industry.alliance,after.industry.alliance+1);f.war.factoryProduced(block,101);assert.equal(f.war.load().industry.alliance,after.industry.alliance+1);f.war.factoryProduced({dimension:f.town.d,location:{x:9999,y:80,z:9999}},200);assert.equal(f.war.load().industry.alliance,after.industry.alliance+1);
 replace(f,a=>{a.industry.alliance=8});assert.equal(f.war.gunTier(),4);assert.ok(f.war.factoryCanProduce({industryTier:1}));assert.equal(f.war.factoryCanProduce({industryTier:2}),false);replace(f,a=>{delete a.industry});assert.equal(f.war.gunTier(),4,'銃の段階はいつも解放');
});
test('advanced villagers and raiders aim before shooting, with faction-safe ray damage',()=>{
 for(const side of ['alliance','raiders']){const f=fixture();f.p.typeId='minecraft:player';f.p.damage=[];f.p.applyDamage=function(n){this.damage.push(n);return true;};setupBattle(f,side,'undead',{alliance:80,raiders:80});f.tick(1210);f.tick(1240);const shooter=f.entities.find(e=>side==='alliance'?e.typeId==='minecraft:villager_v2':e.typeId==='minecraft:vindicator'),victim=side==='alliance'?f.entities.find(e=>e.typeId==='minecraft:zombie'):f.p;assert.ok(shooter?.nameTag.includes('狙撃銃'));f.p.dimension.getEntitiesFromRay=()=>[{entity:victim,distance:10}];for(let t=1250;t<=1300;t+=10)f.tick(t);assert.ok((side==='alliance'?victim.damage:f.p.damage).length>0,side);}
});
test('factory recipe tier gates match the guide and machine-only items',async()=>{
 const {LINE_RECIPES}=await import('../addons/hakkai/BehaviorPack/scripts/factory_line_recipes.js');const {findLineRecipe}=await import('../addons/hakkai/BehaviorPack/scripts/factory_lines.js');const {MACHINE_RECIPES}=await import('../addons/hakkai/BehaviorPack/scripts/machine_recipe_guide.js');const f=fixture();assert.ok(f.war.create(f.p,f.town));
 const CRAFTING=new Set(['war_ammo','war_shell','war_pistol','war_shotgun','war_rifle','war_machine_gun','war_cannon','war_sniper']);
 for(const r of LINE_RECIPES.assembler.filter(x=>x.industryTier)){const input={items:r.costs.map(x=>({typeId:x.id,amount:x.count}))},total=(c,id)=>c.items.filter(x=>x.typeId===id).reduce((n,x)=>n+x.amount,0);replace(f,a=>{a.industry.alliance=0});assert.equal(findLineRecipe('assembler',input,total,x=>f.war.factoryCanProduce(x)),undefined,r.name);replace(f,a=>{a.industry.alliance=[0,8,25,50,80][r.industryTier]});assert.equal(findLineRecipe('assembler',input,total,x=>f.war.factoryCanProduce(x))?.output,r.output);assert.ok(MACHINE_RECIPES.find(x=>x.out===r.output).details.includes(`段階${r.industryTier}`));assert.equal(fs.existsSync(`addons/hakkai/BehaviorPack/recipes/${r.name}.json`),CRAFTING.has(r.name),r.name);}
});

test('expanded theater coordinates, edges and simulated invasions use the full 21 by 21 grid',()=>{
 const m=initialWorldTheater(13,'minecraft:overworld',{x:100,y:80,z:-200});assert.equal(m.owners.length,441);assert.equal(m.side,21);
 for(let i=0;i<441;i++){const c=territoryCenter(m,i);assert.equal(territoryAt(m,c),i);for(const n of bordering(m,i))assert.ok(Math.abs(n%21-i%21)+Math.abs(Math.floor(n/21)-Math.floor(i/21))===1);}
 assert.equal(territoryAt(m,{x:100-1008,z:-200-1008}),0);assert.equal(territoryAt(m,{x:100+1008,z:-200}),-1);assert.equal(territoryAt(m,{x:100-1008.01,z:-200}),-1);
 m.owners.fill(1);m.owners[440]=0;m.round=0;const next=simulateTheater(m);assert.ok([419,439].includes(next.history.at(-1).index));
 m.owners.fill(1);let seenOutsideOld=false;for(let r=0;r<100;r++){m.round=r*11;const i=simulateTheater(m).history.at(-1).index;if(i>=25)seenOutsideOld=true;}assert.ok(seenOutsideOld);
});
test('legacy migration is explicitly gated and preserves each old sector location, ownership, capitals and history',()=>{
 const f=fixture();assert.ok(f.war.create(f.p,f.town));replace(f,a=>{a.worlds=a.worlds.map((m,i)=>{const old=initialWorldTheater(i+123,m.dimension,m.bell,5);delete old.side;old.round=12;old.due=98765;old.realDue=12345;old.owners[3]=old.factions.indexOf('raiders');old.history=[{mode:'sim',index:3,attacker:'raiders',defender:'undead',winner:'raiders'}];return old;});});
 const before=f.war.load(),id=before.id;assert.equal(f.war.expand(id,f.p),false,'must stop first');assert.ok(f.war.enable(false,id));assert.equal(f.war.expand(id+1,f.p),false);assert.ok(f.war.expand(id,f.p));const after=f.war.load();assert.equal(after.enabled,false);assert.equal(f.war.expand(id,f.p),false);
 for(let w=0;w<9;w++){const old=before.worlds[w],m=after.worlds[w];assert.equal(m.side,21);assert.equal(m.round,old.round);assert.equal(m.due,old.due);assert.equal(m.realDue,old.realDue);assert.deepEqual(m.factions,old.factions);for(let i=0;i<25;i++){const pos=territoryCenter(old,i),n=territoryAt(m,pos);assert.deepEqual(territoryCenter(m,n),pos);assert.equal(m.owners[n],old.owners[i]);}for(let i=0;i<11;i++)assert.deepEqual(territoryCenter(old,old.capitals[i]),territoryCenter(m,m.capitals[i]));assert.deepEqual(territoryCenter(old,3),territoryCenter(m,m.history[0].index));}
 assert.ok(f.war.enable(true,id,f.p));
});
test('legacy expansion rejects invalid history or world-edge coordinates without changing the atlas',()=>{
 for(const mode of ['history','edge']){const f=fixture();assert.ok(f.war.create(f.p,f.town));const id=f.war.load().id;assert.ok(f.war.enable(false,id));replace(f,a=>{a.worlds=a.worlds.map((m,i)=>{const old=initialWorldTheater(i+3,m.dimension,m.bell,5);delete old.side;return old;});if(mode==='history')a.worlds[3].history=[{index:99}];else a.worlds[3].bell.x=29999000;});const before=f.props.get('hakkai:nine_world_war_v1');assert.equal(f.war.expand(id,f.p),false);assert.equal(f.props.get('hakkai:nine_world_war_v1'),before);}
});
test('new theaters with maximum normal histories remain below Bedrock string property limit',()=>{
 const f=fixture();assert.ok(f.war.create(f.p,f.town));replace(f,a=>{for(const m of a.worlds)m.history=Array.from({length:20},()=>({mode:'return',index:440,attacker:'alliance',defender:'raiders',winner:'alliance'}));});assert.ok(Buffer.byteLength(f.props.get('hakkai:nine_world_war_v1'),'utf8')<32767);
});

test('distant explored land advances on return, excludes paused time and survives a controller restart',async()=>{
 const {createStreamedLand,streamSectorAt,streamPageAddress}=await import('../addons/hakkai/BehaviorPack/scripts/war_streamed_land.js');const f=fixture();assert.ok(f.war.create(f.p,f.town));f.setOther(true);const atlas=f.war.load(),m=atlas.worlds[0];f.p.location={x:9600,y:80,z:0};f.tick(0);const s=streamSectorAt(m.bell,f.p.location),land=createStreamedLand(f.world),first=land.get(atlas.id,0,s.x,s.z);assert.notEqual(first,undefined);assert.equal(f.war.localSector(f.p).core,false);assert.equal(f.war.localSector(f.p).owner,m.factions[first]);
 const nb=land.visit(atlas.id,0,m.seed,s.x+1,s.z,0,()=>undefined).owner;land.conquer(atlas.id,0,s.x+1,s.z,nb,(first+1)%11,1);
 const stamp=()=>{const a=streamPageAddress(atlas.id,0,s.x,s.z),p=JSON.parse(f.props.get(a.key));return parseInt(p.stamps[a.index],36);};assert.equal(stamp(),0);f.players.length=0;f.setAbs(120000);f.tick(10);assert.equal(stamp(),0,'unloaded locations do not run a background job');f.players.push(f.p);f.tick(20);assert.equal(stamp(),100);const after=land.get(atlas.id,0,s.x,s.z);assert.notEqual(after,first,'elapsed fighting changes this recorded territory');
 assert.ok(f.war.enable(false,atlas.id));f.setAbs(1200000);f.tick(30);assert.equal(stamp(),100);assert.ok(f.war.enable(true,atlas.id,f.p));const restarted=setupNineWorldWar(f.args);restarted.tick(40);assert.equal(stamp(),100,'paused time is excluded');f.setAbs(1201200);restarted.tick(50);assert.equal(stamp(),101);
});
test('discovered remote enemy borders support a warned battle and durable real conquest',async()=>{
 const {createStreamedLand}=await import('../addons/hakkai/BehaviorPack/scripts/war_streamed_land.js');const f=fixture();assert.ok(f.war.create(f.p,f.town));const atlas=f.war.load(),m=atlas.worlds[0],land=createStreamedLand(f.world),x=100,z=0,attacker=m.factions.indexOf('alliance'),defender=m.factions.indexOf('undead');land.visit(atlas.id,0,m.seed,x,z,0,()=>undefined);land.visit(atlas.id,0,m.seed,x-1,z,0,()=>undefined);
 // Set up the two discovered owners without consuming the global battle serial.
 const {streamPageAddress}=await import('../addons/hakkai/BehaviorPack/scripts/war_streamed_land.js');for(const [xx,owner] of [[x,defender],[x-1,attacker]]){const a=streamPageAddress(atlas.id,0,xx,z),p=JSON.parse(f.props.get(a.key));p.cells=p.cells.slice(0,a.index)+'0123456789a'[owner]+p.cells.slice(a.index+1);f.props.set(a.key,JSON.stringify(p));}
 replace(f,a=>{a.worlds[0].realDue=0;a.worlds[0].due=100000;});f.p.location={x:x*96,y:80,z:0};for(let t=0;t<=1200;t+=10)f.tick(t);assert.equal(f.war.active(),true,JSON.stringify(f.errors.map(x=>String(x[1]))));fullFight(f,e=>['minecraft:zombie','minecraft:husk','minecraft:skeleton'].includes(e.typeId));assert.equal(land.get(atlas.id,0,x,z),attacker);const event=f.war.load().worlds[0].history.at(-1);assert.equal(event.mode,'real');assert.equal(event.sx,x);assert.equal(event.sz,z);assert.equal(f.war.localSector(f.p).owner,'alliance');
});
test('streamed deletion is stopped and budgeted, blocks restart, and resumes after a controller restart',async()=>{
 const {createStreamedLand}=await import('../addons/hakkai/BehaviorPack/scripts/war_streamed_land.js');const f=fixture();assert.ok(f.war.create(f.p,f.town));const id=f.war.load().id,land=createStreamedLand(f.world);for(let i=0;i<40;i++)land.visit(id,0,1,1000+i*32,0,0,()=>undefined);assert.ok(f.war.enable(false,id));assert.ok(f.war.clear(id));assert.equal(f.war.load().deleting,true);assert.equal(f.war.enable(true,id,f.p),false);let restarted=setupNineWorldWar(f.args);for(let t=0;t<50&&restarted.load();t+=10)restarted.tick(t);assert.equal(restarted.load(),undefined);assert.equal([...f.props.keys()].filter(x=>x.startsWith(`hakkai:war_land_v2_${id}_`)).length,0);
});

test('known external forces can attack across the fixed-core boundary',async()=>{
 const {createStreamedLand}=await import('../addons/hakkai/BehaviorPack/scripts/war_streamed_land.js');const f=fixture();assert.ok(f.war.create(f.p,f.town));const a=f.war.load(),m=a.worlds[0],land=createStreamedLand(f.world),attacker=m.factions.indexOf('alliance'),defender=m.factions.indexOf('undead'),pos={x:960,y:80,z:0},target=territoryAt(m,pos);replace(f,a=>{a.worlds[0].owners.fill(defender);a.worlds[0].realDue=0;a.worlds[0].due=100000;});const initial=land.visit(a.id,0,m.seed,11,0,0,()=>undefined).owner;
 // Seed the fixture without consuming a battle operation id.
 const {streamPageAddress}=await import('../addons/hakkai/BehaviorPack/scripts/war_streamed_land.js');const addr=streamPageAddress(a.id,0,11,0),page=JSON.parse(f.props.get(addr.key));page.cells=page.cells.slice(0,addr.index)+'0123456789a'[attacker]+page.cells.slice(addr.index+1);f.props.set(addr.key,JSON.stringify(page));assert.ok(initial>=0);f.p.location=pos;
 for(let t=0;t<=1200;t+=10)f.tick(t);assert.equal(f.war.active(),true,JSON.stringify(f.errors.map(x=>String(x[1]))));fullFight(f,e=>['minecraft:zombie','minecraft:husk','minecraft:skeleton'].includes(e.typeId));assert.equal(f.war.load().worlds[0].owners[target],attacker);
});

test('remote battle occupation recovers an ambiguous write without repeating the result',async()=>{
 const {createStreamedLand,streamPageAddress}=await import('../addons/hakkai/BehaviorPack/scripts/war_streamed_land.js');const f=fixture();assert.ok(f.war.create(f.p,f.town));const a=f.war.load(),m=a.worlds[0],land=createStreamedLand(f.world),attacker=m.factions.indexOf('alliance'),defender=m.factions.indexOf('undead');for(const [x,owner] of [[100,defender],[99,attacker]]){land.visit(a.id,0,m.seed,x,0,0,()=>undefined);const ad=streamPageAddress(a.id,0,x,0),page=JSON.parse(f.props.get(ad.key));page.cells=page.cells.slice(0,ad.index)+'0123456789a'[owner]+page.cells.slice(ad.index+1);f.props.set(ad.key,JSON.stringify(page));}replace(f,a=>{a.worlds[0].realDue=0;a.worlds[0].due=100000;});f.p.location={x:9600,y:80,z:0};for(let t=0;t<=1200;t+=10)f.tick(t);assert.ok(f.war.active());
 const old=f.world.setDynamicProperty;let once=true;f.world.setDynamicProperty=(key,value)=>{old(key,value);if(once&&key.startsWith(`hakkai:war_land_v2_${a.id}_`)&&value&&JSON.parse(value).last>0){once=false;throw Error('written then failed');}};fullFight(f,e=>['minecraft:zombie','minecraft:husk','minecraft:skeleton'].includes(e.typeId));assert.equal(once,false);assert.equal(f.war.load().phase,'battle');assert.equal(land.get(a.id,0,100,0),attacker);f.tick(1630);assert.equal(f.war.active(),false);assert.equal(f.war.load().phase,'ready');assert.equal(f.war.load().worlds[0].history.filter(x=>x.sx===100).length,1);
});

test('advanced allied villagers and raiders pilot their mechs and can shoot the opposing vehicle safely',()=>{
 const f=fixture(),pilots=new Map(),created=[];const mech={spawnNpc(pilot,faction,battleId){const m={id:`machine-${pilot.id}`,isValid:true,dimension:pilot.dimension,location:{...pilot.location},damage:[],applyDamage(n){this.damage.push(n)},applyImpulse(v){this.impulse=v},hasTag:()=>true,remove(){this.isValid=false}};pilots.set(pilot.id,m);created.push({pilot,faction,battleId,m});return m;},pilotMachine:p=>pilots.get(p?.id),isMech:e=>created.some(x=>x.m.id===e?.id)};
 f.war=setupNineWorldWar({...f.args,mech});f.tick=t=>f.war.tick(t);setupBattle(f,'alliance','raiders',{alliance:80,raiders:80});f.tick(1210);f.tick(1240);assert.equal(created.length,2);assert.ok(created.some(x=>x.pilot.typeId==='minecraft:villager_v2'));assert.ok(created.some(x=>x.pilot.typeId==='minecraft:vindicator'));const ally=created.find(x=>x.faction==='alliance'),enemy=created.find(x=>x.faction==='raiders');assert.equal(ally.battleId,enemy.battleId);f.war.onLoad(ally.m);assert.ok(ally.m.isValid,'active mech must not be treated as an orphan');
 f.p.dimension.getEntitiesFromRay=(from)=>from.x<0?[{entity:ally.m,distance:1},{entity:enemy.m,distance:15}]:[{entity:enemy.m,distance:1},{entity:ally.m,distance:15}];for(let t=1250;t<=1340;t+=10)f.tick(t);assert.ok(ally.m.damage.length||enemy.m.damage.length);assert.ok(created.every(x=>x.m.damage.every(n=>n===38)));assert.ok(created.every(x=>x.pilot.damage.length===0));
});

test('bounded current-position map combines core and already discovered sectors without writes or discovery',async()=>{
 const {createStreamedLand}=await import('../addons/hakkai/BehaviorPack/scripts/war_streamed_land.js');const f=fixture();assert.ok(f.war.create(f.p,f.town));const a=f.war.load(),m=a.worlds[0],land=createStreamedLand(f.world),owner=land.visit(a.id,0,m.seed,11,0,0,()=>undefined).owner;f.p.location={x:960,y:80,z:0};const before=JSON.stringify([...f.props]);const view=f.war.localMap(f.p,a.id);assert.equal(view.x,10);assert.equal(view.z,0);assert.equal(view.cells.length,5);assert.ok(view.cells.every(r=>r.length===5));assert.equal(view.cells[2][2],m.factions[m.owners[10*21+20]]);assert.equal(view.cells[2][3],m.factions[owner]);assert.equal(view.cells[2][4],undefined);assert.equal(JSON.stringify([...f.props]),before);assert.equal(f.war.localMap(f.p,a.id+1),undefined);
});

test('local map keeps legacy war edges unknown and does not invent streamed territory',()=>{
 const f=fixture();assert.ok(f.war.create(f.p,f.town));replace(f,a=>{delete a.streamClock;});const a=f.war.load();f.p.location={x:960,y:80,z:0};const before=JSON.stringify([...f.props]),view=f.war.localMap(f.p,a.id);assert.ok(view.cells[2][2]);assert.equal(view.cells[2][3],undefined);assert.equal(JSON.stringify([...f.props]),before);
});

test('sentry targets only live registered enemy forces during safe witnessed real battles',()=>{
 const f=fixture();assert.ok(f.war.create(f.p,f.town));assert.deepEqual(f.war.sentryTargets(f.p,f.p.location),[]);
 const g=fixture();setupBattle(g,'alliance','undead');for(let t=1210;t<=1350;t+=10)g.tick(t);const targets=g.war.sentryTargets(g.p,g.p.location);assert.ok(targets.length);assert.ok(targets.every(e=>['minecraft:zombie','minecraft:husk','minecraft:skeleton'].includes(e.typeId)));assert.ok(!targets.some(e=>e.typeId==='minecraft:villager_v2'||e.typeId==='minecraft:iron_golem'));
 const outsider={...g.p,id:'uncleared',getDynamicProperty:()=>undefined};g.players.push(outsider);assert.ok(g.war.sentryTargets(g.p,g.p.location).length);g.players.pop();g.setPeace(true);assert.deepEqual(g.war.sentryTargets(g.p,g.p.location),[]);g.setPeace(false);g.p.cleared=false;assert.ok(g.war.sentryTargets(g.p,g.p.location).length);g.p.cleared=true;g.p.location.x+=100;assert.deepEqual(g.war.sentryTargets(g.p,g.p.location),[]);
});

test('remote windows read discovered cells and core without discovery or updates, including negative coordinates and borders',async()=>{
 const {createStreamedLand}=await import('../addons/hakkai/BehaviorPack/scripts/war_streamed_land.js');const f=fixture();assert.ok(f.war.create(f.p,f.town));const a=f.war.load(),land=createStreamedLand(f.world),m=a.worlds[0];const saved=land.visit(a.id,0,m.seed,-32,-32,0,()=>undefined).owner;const before=JSON.stringify([...f.props]);const map=f.war.localMap(f.p,a.id,{x:-32,z:-32});assert.equal(map.x,-32);assert.equal(map.z,-32);assert.equal(map.anchorX,0);assert.equal(map.anchorZ,0);assert.equal(map.cells[2][2],m.factions[saved]);assert.equal(map.cells[0][0],undefined);assert.equal(JSON.stringify([...f.props]),before);assert.equal(f.war.localMap(f.p,a.id,{x:257,z:0}),undefined);assert.equal(f.war.localMap(f.p,a.id,{x:1.1,z:0}),undefined);f.p.location.x=30000000;const edge=f.war.localMap(f.p,a.id,{x:256,z:0});assert.ok(edge.cells.flat().every(x=>x===undefined));assert.equal(JSON.stringify([...f.props]),before);
});

test('map rows explicitly preserve unknown positions and use at most four page reads at a page corner',async()=>{
 const {createStreamedLand}=await import('../addons/hakkai/BehaviorPack/scripts/war_streamed_land.js'),f=fixture();assert.ok(f.war.create(f.p,f.town));const a=f.war.load(),land=createStreamedLand(f.world);land.discover(a.id,0,a.worlds[0].seed,31,31);f.p.location={x:31*96,y:80,z:31*96};const get=f.world.getDynamicProperty;let reads=0;f.world.getDynamicProperty=k=>{if(k.startsWith('hakkai:war_land_v2_'))reads++;return get(k)};const view=f.war.localMap(f.p,a.id);assert.ok(reads<=4);for(const row of view.cells){assert.equal(row.length,5);for(let i=0;i<5;i++)assert.ok(Object.hasOwn(row,i));}assert.ok(view.cells[2][2]);assert.equal(view.cells[0][0],undefined);
});

test('remote windows never show forged stored cells entirely beyond the world coordinate border',async()=>{
 const {createStreamedLand,streamSectorAt}=await import('../addons/hakkai/BehaviorPack/scripts/war_streamed_land.js'),f=fixture();assert.ok(f.war.create(f.p,f.town));const a=f.war.load(),m=a.worlds[0];f.p.location={x:30000000,y:80,z:0};const center=streamSectorAt(m.bell,f.p.location).x+256,land=createStreamedLand(f.world);land.discover(a.id,0,m.seed,center,0);assert.notEqual(land.get(a.id,0,center,0),undefined);const before=JSON.stringify([...f.props]);const map=f.war.localMap(f.p,a.id,{x:256,z:0});assert.equal(map.cells[2][2],undefined);assert.equal(JSON.stringify([...f.props]),before);
});

test('工房値: 戦争を始めなくても加工で段階に届く（戦争派はそのまま最速）',()=>{
 const f=fixture();
 // 戦争の記録が一切ない状態でも、工房値で銃の段階が上がる。
 f.props.set('hakkai:workshop_v1',JSON.stringify({v:1,ws:12}));
 assert.equal(f.war.gunTier(),4);
 assert.equal(f.war.factoryCanProduce({industryTier:1}),true);
 assert.equal(f.war.factoryCanProduce({industryTier:2}),false);
 // 加工成功は戦争なしでも工房値を積む（40 ティックの間隔）。
 f.props.delete('hakkai:workshop_v1');
 f.war.factoryProduced({dimension:f.town.d,location:{x:9999,y:80,z:9999}},10);
 assert.equal(JSON.parse(f.props.get('hakkai:workshop_v1')).ws,1);
 // 戦争派: 同じ 8 成功なら戦争値で届き、工房値も上乗せされる。
 f.props.set('hakkai:workshop_v1',JSON.stringify({v:1,ws:0}));
 assert.ok(f.war.create(f.p,f.town));
 replace(f,a=>{a.industry.alliance=8});
 assert.equal(f.war.gunTier(),4);
 f.war.factoryProduced({dimension:f.town.d,location:{x:9999,y:80,z:9999}},1000);
 assert.equal(f.war.gunTier(),4); // 銃の段階は v2.3 から常時解放（工房値は組立機の段階に効く）
});
