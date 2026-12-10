import {test} from 'node:test';import assert from 'node:assert/strict';
import {setupRushArena} from '../addons/hakkai/BehaviorPack/scripts/rush_arena.js';
import {rushWavePlan} from '../addons/hakkai/BehaviorPack/scripts/rush_session.js';
import {WARDEN_DIMENSION} from '../addons/hakkai/BehaviorPack/scripts/warden_arena.js';
import {readRushRecords} from '../addons/hakkai/BehaviorPack/scripts/rush_records.js';
import {GameMode,Difficulty} from '@minecraft/server';
function fixture(){
 const props=new Map(),messages=[],sounds=[],errors=[],cleaned=[],system={currentTick:0},entities=[];let serial=0,players=[],fail=false,difficulty=Difficulty.Normal,formHandler=async()=>undefined;const restored=[];
 const d={id:WARDEN_DIMENSION,isChunkLoaded:()=>true,getBlock:()=>({isAir:true}),getPlayers:(opts={})=>players.filter(x=>x.dimension===d&&(!opts.location||Math.hypot(x.location.x-opts.location.x,x.location.y-opts.location.y,x.location.z-opts.location.z)<=opts.maxDistance)),getEntities(opts={}){return entities.filter(e=>e.isValid&&(!opts.type||e.typeId===opts.type)&&(!opts.tags||opts.tags.every(t=>e.tags.has(t)))&&(!opts.location||Math.hypot(e.location.x-opts.location.x,e.location.y-opts.location.y,e.location.z-opts.location.z)<=opts.maxDistance));},
 spawnEntity(type,at){const e={id:`mob-${++serial}`,typeId:type,dimension:d,location:at,isValid:true,tags:new Set(),addTag(t){this.tags.add(t)},remove(){this.isValid=false}};entities.push(e);return e;}};
 const world={getAllPlayers:()=>players,getDifficulty:()=>difficulty,getDynamicProperty:k=>props.get(k),setDynamicProperty(k,v){if(fail)throw Error('disk');if(v===undefined)props.delete(k);else props.set(k,v)}};
 const player=(id,clear=1)=>({id,name:id,typeId:'minecraft:player',isValid:true,dimension:d,location:{x:0,y:80,z:12},getGameMode:()=>GameMode.Survival,getDynamicProperty:()=>clear,playMusic:(...x)=>sounds.push([id,'play',...x]),stopMusic:()=>sounds.push([id,'stop'])});
 const a=player('a'),b=player('b');players=[a,b];
 const make=()=>setupRushArena({world,system,safe:()=>true,form:(...args)=>formHandler(...args),restoreResources:(p,n)=>restored.push([p.id,n]),notice:(_p,msg)=>messages.push(msg),report:(_m,e)=>errors.push(e),cleanupBoss:e=>cleaned.push(e.id),damageEventsAvailable:()=>true});
 const ctrl=make(),tick=t=>{system.currentTick=t;ctrl.tick(t)};
 return {world,d,a,b,ctrl,make,tick,system,entities,props,messages,sounds,errors,cleaned,restored,setForm:x=>formHandler=x,setFail:x=>fail=x,setPlayers:x=>players=x,setDifficulty:x=>difficulty=x};
}
test('start requires every participant to have a clear and no living administrator',()=>{
 const f=fixture();f.b.getDynamicProperty=()=>0;assert.equal(f.ctrl.start(f.a),false);assert.equal(f.entities.length,0);
 f.b.getDynamicProperty=()=>1;const boss=f.d.spawnEntity('hakkai:time_warden',{x:0,y:80,z:0});assert.equal(f.ctrl.start(f.a),false);boss.remove();
 f.setDifficulty(Difficulty.Peaceful);assert.equal(f.ctrl.start(f.a),false);f.setDifficulty(Difficulty.Normal);assert.equal(f.ctrl.start(f.a),true);assert.equal(f.ctrl.start(f.a),false);
});
test('real wave spawns, applies escalating damage gates, scores kills, loops music, and saves on request',()=>{
 const f=fixture();assert.equal(f.ctrl.start(f.a),true);f.tick(10);assert.equal(f.sounds.filter(x=>x[1]==='play').length,2);assert.equal(f.sounds[0][3].loop,true);
 const killed=[];for(let i=0;i<3;i++){
  f.tick(40+i*20);const e=f.entities.filter(x=>x.isValid).at(-1);assert.ok(e&&f.ctrl.isEnemy(e.id));
  const hit={hurtEntity:e,damageSource:{damagingEntity:f.a},damage:100,cancel:false};f.ctrl.onHurt(hit);assert.ok(hit.damage<5);
  const strike={hurtEntity:f.b,damageSource:{damagingEntity:e},damage:5,cancel:false};f.ctrl.onHurt(strike);assert.equal(strike.damage,6.75);
  const intruder={...f.a,id:'outsider'};const cheat={hurtEntity:e,damageSource:{damagingEntity:intruder},damage:100};f.ctrl.onHurt(cheat);assert.equal(cheat.cancel,true);
  assert.equal(f.ctrl.onDeath({deadEntity:e,damageSource:{damagingEntity:f.a}}),true);e.isValid=false;killed.push(e);
 }
 f.tick(110);f.tick(170);f.tick(190);assert.equal(f.entities.filter(x=>x.isValid).length,1,'second wave begins');
 assert.equal(f.ctrl.finish(f.a),true);assert.equal(f.ctrl.finish(f.b),false);f.tick(200);assert.equal(f.ctrl.active(),false);
 const records=readRushRecords(f.world);assert.equal(records.players.find(x=>x.id==='a').score,300);assert.equal(records.teams[0].score,300);
 assert.equal(f.props.has('hakkai:rush_pending_v1'),false);assert.ok(f.sounds.some(x=>x[1]==='stop'));f.tick(210);assert.equal(f.entities.filter(x=>x.isValid).length,0);
});
test('write failure is retried and crash checkpoint recovery cannot duplicate a result',()=>{
 const f=fixture();f.ctrl.start(f.a);f.tick(40);const e=f.entities[0];f.ctrl.onDeath({deadEntity:e,damageSource:{damagingEntity:f.a}});e.isValid=false;f.tick(50);
 const other=f.make();assert.equal(other.recover(),true);assert.equal(readRushRecords(f.world).teams.length,1);assert.equal(other.recover(),true);assert.equal(readRushRecords(f.world).teams.length,1);
 // Separate run: an unavailable store keeps the finished state for retry.
 const g=fixture();g.ctrl.start(g.a);g.tick(40);assert.equal(g.ctrl.finish(g.a),true);g.setFail(true);g.tick(50);assert.equal(g.ctrl.active(),true);
 g.setFail(false);g.tick(60);assert.equal(g.ctrl.active(),false);assert.equal(g.props.has('hakkai:rush_pending_v1'),false);
});
test('all participants leaving ends the session; unexpected removal also terminates safely',()=>{
 const f=fixture();f.ctrl.start(f.a);f.ctrl.leave('a');f.ctrl.leave('b');f.setPlayers([]);f.tick(10);f.tick(20);assert.equal(f.ctrl.active(),false);
 const g=fixture();g.ctrl.start(g.a);g.tick(40);g.entities[0].isValid=false;g.tick(50);g.tick(60);assert.equal(g.ctrl.active(),true);g.tick(160);g.tick(170);assert.equal(g.ctrl.active(),false);assert.ok(g.messages.some(x=>x.includes('敵が消えた')));
});
test('remote players in the same dimension do not join or block the party',()=>{
 const f=fixture();f.b.location={x:100,y:80,z:0};f.b.getDynamicProperty=()=>0;
 assert.equal(f.ctrl.start(f.a),true);f.ctrl.finish(f.a);f.tick(10);
 const r=readRushRecords(f.world);assert.deepEqual(r.players.map(x=>x.id),['a']);
});
test('invalid checkpoint is retained and prevents a new run',()=>{
 const f=fixture();f.props.set('hakkai:rush_pending_v1',JSON.stringify({participants:[{id:'a',name:'a',score:1}],wave:1}));
 assert.equal(f.ctrl.start(f.a),false);assert.ok(f.props.has('hakkai:rush_pending_v1'));assert.equal(f.entities.length,0);
});
test('departed players and unattributed projectile entities are handled before the next tick',()=>{
 const f=fixture();f.ctrl.start(f.a);f.tick(40);const mob=f.entities[0];
 const projectile={id:'arrow',getComponent:()=>({owner:mob})};
 const victim={hurtEntity:f.b,damageSource:{damagingEntity:projectile},damage:5};f.ctrl.onHurt(victim);assert.equal(victim.damage,6.75);
 f.a.location={x:30,y:80,z:0};const hit={hurtEntity:mob,damageSource:{damagingEntity:f.a},damage:100};f.ctrl.onHurt(hit);assert.equal(hit.cancel,true);
 const strike={hurtEntity:f.a,damageSource:{damagingEntity:mob},damage:5};f.ctrl.onHurt(strike);assert.equal(strike.cancel,true);
});
test('milestone bosses spawn after the other enemies, scale damage, and an owned warden does not abort the run',()=>{
 const f=fixture();assert.equal(f.ctrl.start(f.a),true);const bossWaves=[];
 for(let t=40;t<15000&&bossWaves.length<4;t+=20){
  f.tick(t);
  for(const e of f.entities.filter(x=>x.isValid)){
   if(e.typeId.startsWith('hakkai:guardian_')){
    const wave=JSON.parse(f.props.get('hakkai:rush_pending_v1')).wave;
    const strike={hurtEntity:f.a,damageSource:{damagingEntity:e},damage:10};f.ctrl.onHurt(strike);
    assert.ok(Math.abs(strike.damage-10*rushWavePlan(wave).guardianDamageMultiplier)<1e-9,'guardian uses boss curve');
    const projectile={id:'boss-shot',getComponent:()=>({owner:e})},shot={hurtEntity:f.a,damageSource:{damagingProjectile:projectile},damage:10};f.ctrl.onHurt(shot);
    assert.ok(Math.abs(shot.damage-strike.damage)<1e-9,'boss projectile uses owner curve');
   }
   if(e.typeId==='hakkai:eclipse_colossus'||e.typeId==='hakkai:time_warden'){
    const cp=JSON.parse(f.props.get('hakkai:rush_pending_v1'));bossWaves.push([cp.wave,e.typeId]);
    assert.equal(f.entities.filter(x=>x.isValid).length,1,'boss waits for all ordinary enemies');
    assert.equal(f.ctrl.healthMultiplier(e.id),rushWavePlan(cp.wave).majorHealthMultiplier);const hit={hurtEntity:e,damageSource:{damagingEntity:f.a},damage:70};f.ctrl.onHurt(hit);assert.ok(Math.abs(hit.damage-70/rushWavePlan(cp.wave).majorHealthMultiplier)<1e-9);const strike={hurtEntity:f.a,damageSource:{damagingEntity:e},damage:5};f.ctrl.onHurt(strike);assert.ok(Math.abs(strike.damage-5*rushWavePlan(cp.wave).bossDamageMultiplier)<1e-9);
    if(e.typeId==='hakkai:time_warden'){
     f.tick(t+10);assert.equal(f.ctrl.active(),true,'owned administrator is not an intruder');
     const blade={id:'blade',typeId:'hakkai:warden_sword_0',getDynamicProperty:key=>key==='hakkai:warden_blade_owner'?e.id:undefined};
     const swordHit={hurtEntity:f.a,damageSource:{damagingEntity:blade},damage:5};f.ctrl.onHurt(swordHit);assert.ok(Math.abs(swordHit.damage-5*rushWavePlan(cp.wave).bossDamageMultiplier)<1e-9);
     const outsider={...f.a,id:'outside'},blocked={hurtEntity:outsider,damageSource:{damagingEntity:blade},damage:5};f.ctrl.onHurt(blocked);assert.equal(blocked.cancel,true);
     const unknown={...blade,getDynamicProperty:()=> 'someone-else'},unscaled={hurtEntity:f.a,damageSource:{damagingEntity:unknown},damage:5};f.ctrl.onHurt(unscaled);assert.equal(unscaled.damage,5);
     const fake={...blade,typeId:'minecraft:zombie'},other={hurtEntity:f.a,damageSource:{damagingEntity:fake},damage:5};f.ctrl.onHurt(other);assert.equal(other.damage,5);
    }
   }
   f.ctrl.onDeath({deadEntity:e,damageSource:{damagingEntity:f.a}});e.isValid=false;
  }
 }
 assert.deepEqual(bossWaves,[[10,'hakkai:eclipse_colossus'],[20,'hakkai:time_warden'],[30,'hakkai:eclipse_colossus'],[40,'hakkai:time_warden']]);
});
test('a remaining tagged administrator is cleaned before deciding if a normal boss blocks entry',()=>{
 const f=fixture();const e=f.d.spawnEntity('hakkai:time_warden',{x:0,y:80,z:0});e.addTag('hakkai_rush_enemy');
 assert.equal(f.ctrl.start(f.a),true);assert.equal(e.isValid,false);assert.ok(f.cleaned.includes(e.id));
});
test('ending during the administrator encounter runs owned-boss cleanup and preserves score',()=>{
 const f=fixture();f.ctrl.start(f.a);let warden;
 for(let t=40;t<10000&&!warden;t+=20){f.tick(t);for(const e of f.entities.filter(x=>x.isValid)){
  if(e.typeId==='hakkai:time_warden'){warden=e;break;}
  f.ctrl.onDeath({deadEntity:e,damageSource:{damagingEntity:f.a}});e.isValid=false;
 }}
 assert.ok(warden);assert.equal(f.ctrl.finish(f.a),true);f.tick(f.system.currentTick+10);
 assert.equal(warden.isValid,false);assert.ok(f.cleaned.includes(warden.id));assert.ok(readRushRecords(f.world).players[0].score>0);
});
test('a separate, unowned administrator still ends the rush',()=>{
 const f=fixture();f.ctrl.start(f.a);f.d.spawnEntity('hakkai:time_warden',{x:2,y:80,z:2});f.tick(10);f.tick(20);
 assert.equal(f.ctrl.active(),false);assert.equal(f.entities[0].isValid,true,'not our enemy to remove');
});

// Exercise the real adapter, forms, deadlines and before-damage hook.
function reachBlessing(f){
 if(!f.ctrl.active())assert.equal(f.ctrl.start(f.a),true);
 for(let t=f.system.currentTick+10;t<30000;t+=10){f.tick(t);for(const e of f.entities.filter(x=>x.isValid)){f.ctrl.onDeath({deadEntity:e,damageSource:{damagingEntity:f.a}});e.isValid=false;}if(f.ctrl.hudLine(f.a,t).includes('祝福選択'))return t;}
 assert.fail('milestone was not reached');
}
test('milestone choice is team-wide, first valid response wins, and affects only the current run',async()=>{
 const f=fixture();reachBlessing(f);const pending=[];f.setForm(async(_p,title)=>title.includes('節目の祝福')?new Promise(resolve=>pending.push(resolve)):4);
 const a=f.ctrl.open(f.a),b=f.ctrl.open(f.b);await Promise.resolve();await Promise.resolve();assert.equal(pending.length,2);pending[0](0);await a;pending[1](1);await b;
 assert.match(f.ctrl.hudLine(f.a,f.system.currentTick),/攻\+10% 防0%/);assert.match(f.ctrl.hudLine(f.b,f.system.currentTick),/攻\+10% 防0%/);
 const at=f.system.currentTick;f.tick(at+60);f.tick(at+80);const e=f.entities.find(x=>x.isValid);assert.ok(e);
 const hit={hurtEntity:e,damageSource:{damagingEntity:f.a},damage:100};f.ctrl.onHurt(hit);assert.ok(Math.abs(hit.damage-110/f.ctrl.healthMultiplier(e.id))<1e-9);
 const outsider={...f.a,id:'outsider'},blocked={hurtEntity:e,damageSource:{damagingEntity:outsider},damage:100};f.ctrl.onHurt(blocked);assert.equal(blocked.cancel,true);
 const env={hurtEntity:e,damageSource:{},damage:100};f.ctrl.onHurt(env);assert.ok(Math.abs(env.damage-100/f.ctrl.healthMultiplier(e.id))<1e-9);
 f.ctrl.finish(f.a);f.tick(at+90);f.tick(at+100);assert.equal(f.ctrl.start(f.a),true);assert.match(f.ctrl.hudLine(f.a,at+100),/攻\+0% 防0%/);
});
test('heal blessing applies only once to living participants and respects maximum health',async()=>{
 const f=fixture(),hp={a:{currentValue:18,effectiveMax:20},b:{currentValue:8,effectiveMax:20}};for(const p of [f.a,f.b]){const h=hp[p.id];h.setCurrentValue=n=>h.currentValue=n;p.getComponent=()=>h;}
 reachBlessing(f);f.setForm(async(_p,title)=>title.includes('節目の祝福')?2:4);await f.ctrl.open(f.a);await f.ctrl.open(f.b);
 assert.equal(hp.a.currentValue,20);assert.equal(hp.b.currentValue,14);assert.deepEqual(f.restored,[['a',20],['b',20]]);
});
test('expired, departed, finished and stale forms cannot grant a blessing',async()=>{
 for(const mode of ['expired','departed','finished','stale']){const f=fixture();const start=reachBlessing(f);let resolve;f.setForm(async(_p,title)=>title.includes('節目の祝福')?new Promise(r=>resolve=r):4);const promise=f.ctrl.open(f.a);await Promise.resolve();await Promise.resolve();assert.equal(typeof resolve,'function');
  if(mode==='expired')f.tick(start+400);if(mode==='departed')f.a.location.x=40;if(mode==='finished')f.ctrl.finish(f.a);if(mode==='stale'){f.ctrl.finish(f.a);f.tick(start+10);f.tick(start+20);assert.equal(f.ctrl.start(f.a),true);}
  resolve(0);await promise;assert.equal(f.restored.length,0,mode);if(mode==='stale'||mode==='expired')assert.match(f.ctrl.hudLine(f.b,f.system.currentTick),/攻\+0% 防0%/,mode);
 }
});
test('defense applies only to attributed rush damage and upgrades have a three-level cap',async()=>{
 const f=fixture();reachBlessing(f);let selection=1;f.setForm(async(_p,title)=>title.includes('節目の祝福')?selection:4);await f.ctrl.open(f.a);
 const t=f.system.currentTick;f.tick(t+60);f.tick(t+80);const e=f.entities.find(x=>x.isValid),hit={hurtEntity:f.b,damageSource:{damagingEntity:e},damage:5};f.ctrl.onHurt(hit);assert.ok(Math.abs(hit.damage-5*rushWavePlan(6).mobDamageMultiplier*.9)<1e-9);
 const none={hurtEntity:f.b,damageSource:{},damage:5};f.ctrl.onHurt(none);assert.equal(none.damage,5);
 for(let i=0;i<2;i++){reachBlessing(f);await f.ctrl.open(f.a);}reachBlessing(f);await f.ctrl.open(f.a);assert.match(f.ctrl.hudLine(f.a,f.system.currentTick),/防30%/);assert.match(f.ctrl.hudLine(f.a,f.system.currentTick),/祝福選択/);selection=0;await f.ctrl.open(f.a);assert.match(f.ctrl.hudLine(f.a,f.system.currentTick),/攻\+10% 防30%/);
});
test('a participant outside the arena at the final death is not awarded a clear',()=>{
 const f=fixture();f.ctrl.start(f.a);for(let t=40;t<=80;t+=20){f.tick(t);const e=f.entities.filter(x=>x.isValid).at(-1);if(t===80)f.b.location.x=35;f.ctrl.onDeath({deadEntity:e,damageSource:{damagingEntity:f.a}});e.isValid=false;}
 f.ctrl.finish(f.a);f.tick(90);const r=readRushRecords(f.world);assert.equal(r.players.find(p=>p.id==='a').cleared,1);assert.equal(r.players.find(p=>p.id==='b').cleared,0);
});
test('old arena menus cannot start, end, or spend a new run; departed players cannot end it',async()=>{
 for(const choice of [0,1,4]){const f=fixture();reachBlessing(f);let resolve;f.setForm((_p,title)=>title==='§cエンドレス闘技場'?new Promise(r=>resolve=r):Promise.resolve(0));const pending=f.ctrl.open(f.a);assert.equal(typeof resolve,'function');f.ctrl.finish(f.a);const t=f.system.currentTick;f.tick(t+10);f.tick(t+20);assert.equal(f.ctrl.start(f.a),true);resolve(choice);await pending;assert.equal(f.ctrl.active(),true);assert.match(f.ctrl.hudLine(f.b,f.system.currentTick),/W1.*攻\+0% 防0%/);}
 const f=fixture();f.ctrl.start(f.a);f.ctrl.leave(f.a.id);assert.equal(f.ctrl.finish(f.a),false);assert.equal(f.ctrl.finish(f.b),true);
});

test('rush multiplier is registered before protection and the FUSHI lethal-hit reservation (mock event ordering)',async()=>{
 const fs=await import('node:fs'),vm=(await import('node:vm')).default,{setupFushiTotem}=await import('../addons/hakkai/BehaviorPack/scripts/combat_totem.js');
 const source=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');const a=source.indexOf('let rushHurtAvailable=false;'),b=source.indexOf("safeSub('world','before','entityHurt'",a),end=source.indexOf('const _melee=',b);assert.ok(a>=0&&b>a&&end>b);
 const f=fixture();f.ctrl.start(f.a);f.tick(40);const enemy=f.entities[0],queue=[],handlers=[];const hp={currentValue:10,effectiveMax:20,setCurrentValue(x){this.currentValue=x;}},items={Mainhand:undefined,Offhand:{typeId:'hakkai:fushi_totem',clone(){return {...this};}}};
 const equip={getEquipment:slot=>items[slot],setEquipment:(slot,v)=>(items[slot]=v,true)};f.a.getComponent=id=>id==='minecraft:health'?hp:id==='minecraft:equippable'?equip:undefined;f.a.getEffects=()=>[];f.a.addEffect=()=>{};f.a.playSound=()=>{};
 const system={currentTick:40,run:fn=>queue.push(fn)},totem=setupFushiTotem({system,notice:()=>{}});let dodge=false,shield=false,shieldDamage=0;
 const context={world:{beforeEvents:{entityHurt:{subscribe:fn=>handlers.push(fn)}}},rushArena:f.ctrl,safeSub:(_a,_b,_c,fn)=>handlers.push(fn),system,report:()=>{},EntityDamageCause:{entityAttack:'entityAttack',projectile:'projectile',fall:'fall'},fushiTotem:totem,combatRoll:{blocks:()=>dodge},combatUltimate:{blocks:()=>false},customShield:{blocks:()=>shield,equipped:()=>({}),recordBlock:()=>false},shieldWear:{reserve:(_p,_x,d)=>(shieldDamage=d,true)},deferShieldArrow:()=>{},combatParry:undefined,combatGuard:{scale:(_p,_g,_source,_t,d)=>d*.5},isCreative:()=>false,armorItems:()=>[],num:()=>0,gear:new Map(),selected:()=>undefined,state:()=>({}),_melee:/_sword$/,protectsPlayer:()=>false};
 vm.createContext(context);vm.runInContext(source.slice(a,end),context);assert.equal(handlers.length,2);
 const hit=()=>({cancel:false,hurtEntity:f.a,damage:16,damageSource:{cause:'entityAttack',damagingEntity:enemy}}),dispatch=e=>{for(const h of handlers)h(e);};
 dodge=true;let e=hit();dispatch(e);assert.equal(e.cancel,true);assert.equal(queue.length,0);dodge=false;shield=true;e=hit();dispatch(e);assert.equal(e.cancel,true);assert.ok(Math.abs(shieldDamage-21.6)<1e-9);assert.equal(queue.length,1);queue.shift()();shield=false;
 e=hit();dispatch(e);assert.ok(Math.abs(e.damage-10.8)<1e-9);assert.equal(e.cancel,true,'totem sees scaled and guarded damage');assert.equal(queue.length,1);queue.shift()();assert.equal(hp.currentValue,1);assert.equal(items.Offhand,undefined);
});

test('death removes only that player; a wipe freezes score, cleans enemies, saves once and stops music',()=>{
 const f=fixture(),chat=[];for(const p of [f.a,f.b])p.sendMessage=text=>chat.push([p.id,text]);
 assert.equal(f.ctrl.start(f.a),true);f.tick(10);f.tick(40);
 const killed=f.entities[0];f.ctrl.onDeath({deadEntity:killed,damageSource:{damagingEntity:f.a}});killed.isValid=false;
 f.tick(60);const remaining=f.entities.at(-1);assert.equal(remaining.isValid,true);
 f.ctrl.onDeath({deadEntity:f.a});assert.equal(f.ctrl.active(),true,'another participant remains');
 // Respawn does not restore participation; an identified rush hit is blocked.
 const hit={hurtEntity:f.a,damageSource:{damagingEntity:remaining},damage:5};f.ctrl.onHurt(hit);assert.equal(hit.cancel,true);
 f.ctrl.onDeath({deadEntity:f.b});assert.ok(chat.some(([,m])=>m.includes('全滅')));
 f.ctrl.onDeath({deadEntity:remaining,damageSource:{damagingEntity:f.b}}); // already frozen
 f.tick(70);assert.equal(remaining.isValid,false);assert.equal(f.ctrl.active(),false);
 const r=readRushRecords(f.world);assert.equal(r.players.find(x=>x.id==='a').score,100);assert.equal(r.teams.length,1);assert.equal(r.teams[0].score,100);
 f.tick(80);assert.equal(readRushRecords(f.world).teams.length,1);assert.equal(f.sounds.filter(x=>x[1]==='stop').length,2);
});
test('a mixed disconnect and death ends without falsely reporting a full death wipe',()=>{
 const f=fixture(),chat=[];f.a.sendMessage=f.b.sendMessage=x=>chat.push(x);f.ctrl.start(f.a);f.tick(40);f.ctrl.leave(f.a.id);f.ctrl.onDeath({deadEntity:f.b});
 assert.ok(chat.some(x=>x.includes('死亡または離脱')));assert.ok(chat.every(x=>!x.includes('全滅')));f.tick(50);assert.equal(f.ctrl.active(),false);
});
test('scoreboard pages individual and team records and can be opened outside the arena',async()=>{
 const f=fixture();const {saveRushResult}=await import('../addons/hakkai/BehaviorPack/scripts/rush_records.js');
 for(let i=0;i<7;i++)saveRushResult(f.world,[{id:'x'+i,name:'player'+i,score:i*100,cleared:i},{id:'buddy'+i,name:'buddy'+i,score:10,cleared:i}],i+1,'score-'+i);
 f.a.dimension={id:'minecraft:overworld'};const screens=[],choices=[0,1,2,1,3];
 f.setForm(async(_p,title,body,buttons)=>{screens.push({title,body,buttons});return choices.shift()});await f.ctrl.openScoreboard(f.a);
 assert.equal(screens.length,5);assert.match(screens[1].body,/1位/);assert.match(screens[2].body,/4位/);assert.match(screens[4].body,/チーム合計点/);assert.match(screens[4].body,/到達W/);assert.equal(f.entities.length,0);
});
test('scoreboard does not erase or hide an invalid checkpoint',async()=>{
 const f=fixture();f.props.set('hakkai:rush_pending_v1','{');let forms=0;f.setForm(async()=>{forms++});await f.ctrl.openScoreboard(f.a);
 assert.equal(forms,0);assert.equal(f.props.get('hakkai:rush_pending_v1'),'{');assert.ok(f.messages.some(x=>x.includes('読み取れません')));
});

test('wipe results survive failed writes and are saved once on retry',()=>{
 const f=fixture();f.ctrl.start(f.a);f.tick(40);const first=f.entities[0];f.ctrl.onDeath({deadEntity:first,damageSource:{damagingEntity:f.a}});first.isValid=false;
 f.ctrl.onDeath({deadEntity:f.a});f.ctrl.onDeath({deadEntity:f.b});f.setFail(true);f.tick(50);assert.equal(f.ctrl.active(),true);
 f.setFail(false);f.tick(60);assert.equal(f.ctrl.active(),false);const records=readRushRecords(f.world);assert.equal(records.teams.length,1);assert.equal(records.teams[0].score,100);f.tick(70);assert.equal(readRushRecords(f.world).teams.length,1);
});

test('long run applies three separate maximum multipliers to real tracked spawns and owned attacks',()=>{
 const f=fixture(),seen=new Set();assert.equal(f.ctrl.start(f.a),true);
 for(let t=40;t<250000&&seen.size<3;t+=20){
  f.tick(t);const wave=JSON.parse(f.props.get('hakkai:rush_pending_v1')).wave;
  for(const enemy of f.entities.filter(e=>e.isValid)){
   let kind;if(wave>=134&&enemy.typeId.startsWith('hakkai:foe_'))kind='mob';
   if(wave>=205&&enemy.typeId.startsWith('hakkai:guardian_'))kind='guardian';
   if(wave>=200&&enemy.typeId==='hakkai:time_warden')kind='warden';
   if(kind&&!seen.has(kind)){
    seen.add(kind);const expected={mob:8,guardian:4,warden:2}[kind];
    const hit={hurtEntity:f.a,damageSource:{damagingEntity:enemy},damage:5};f.ctrl.onHurt(hit);assert.equal(hit.damage,5*expected,kind);
    const shot={hurtEntity:f.a,damageSource:{damagingProjectile:{getComponent:()=>({owner:enemy})}},damage:5};f.ctrl.onHurt(shot);assert.equal(shot.damage,5*expected,`${kind} projectile`);
    if(kind==='warden'){
     const blade={id:'blade',typeId:'hakkai:warden_sword_0',getDynamicProperty:k=>k==='hakkai:warden_blade_owner'?enemy.id:undefined};
     const swordHit={hurtEntity:f.a,damageSource:{damagingEntity:blade},damage:5};f.ctrl.onHurt(swordHit);assert.equal(swordHit.damage,10);
    }
   }
   f.ctrl.onDeath({deadEntity:enemy,damageSource:{damagingEntity:f.a}});enemy.isValid=false;
  }
 }
 assert.deepEqual([...seen].sort(),['guardian','mob','warden']);
});
