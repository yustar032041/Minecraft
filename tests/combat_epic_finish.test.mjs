// 戦闘・武器・魔法・ボスの仕上げ（体幹・致命の一撃・ロックオン・吹き飛ばし・
// 管理者の大技・一般MOBの二の手・守護獣の怒りと奥義）。Mock 検査であり、
// Bedrock 実機での表示・物理・マルチは別途確認する。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Difficulty,GameMode} from '@minecraft/server';
import {setupCombatPoise,poiseMax,poiseDamage,fatalBonus,isMajor,poiseLabel,BREAK_TICKS,BOSS_BREAK_TICKS,BOSS_RECOVER} from '../addons/hakkai/BehaviorPack/scripts/combat_poise.js';
import {LAUNCH,GUARD_KEEP,launchVector,launchPlayer,wardenLaunchTier} from '../addons/hakkai/BehaviorPack/scripts/boss_impact.js';
import {FINALE,FINALE_DAMAGE,finalePool,pickFinale,segmentDistance,setupWardenFinale,FIRE_DROPS,TIME_STOP_TICKS,FINALE_FIRST} from '../addons/hakkai/BehaviorPack/scripts/warden_finale.js';
import {setupWardenBoss,WARDEN_HEAL_PER_SECOND,WARDEN_EXTRA} from '../addons/hakkai/BehaviorPack/scripts/warden_boss.js';
import {SECOND_MOVES,secondMove,insideSecond,secondOutline,SECOND_WINDUP} from '../addons/hakkai/BehaviorPack/scripts/mob_second_move.js';
import {setupMobSystem} from '../addons/hakkai/BehaviorPack/scripts/mob_system.js';
import {mobContentList} from '../addons/hakkai/BehaviorPack/scripts/mob_content.js';
import {setupGuardianBoss,GUARDIAN_FINISHER,GUARDIAN_FINISHER_WINDUP,guardianLaunchTier} from '../addons/hakkai/BehaviorPack/scripts/guardian_boss.js';

const SCRIPTS='addons/hakkai/BehaviorPack/scripts';

// ---------- 体幹・致命の一撃・ロックオン ----------
function poiseFixture(typeId='hakkai:foe_0_0',maxHealth=40){
 const system={currentTick:100},staggers=[],titles=[],bonus=[];
 const dim={id:'realm',spawnParticle(){},getPlayers:()=>[p]};
 const health={currentValue:maxHealth,effectiveMax:maxHealth};
 const target={id:'t',typeId,isValid:true,dimension:dim,location:{x:0,y:80,z:2},nameTag:'',
  getComponent:k=>k==='minecraft:health'?health:k==='minecraft:type_family'?{hasTypeFamily:f=>f==='monster'}:undefined,
  getHeadLocation(){return {x:0,y:81.5,z:2};},applyDamage:(n,o)=>{bonus.push([n,o.cause]);return true;}};
 const p={id:'p',typeId:'minecraft:player',isValid:true,dimension:dim,location:{x:0,y:80,z:0},playSound(){},onScreenDisplay:{setTitle:(t,o)=>titles.push([t,o?.subtitle])}};
 const ctrl=setupCombatPoise({system,stagger:(e,d)=>staggers.push([e.id,d]),report:(w,e)=>{throw e;}});
 const hit=(damage,cause='magic')=>ctrl.onHurt({hurtEntity:target,damage,damageSource:{cause,damagingEntity:p}});
 return {system,staggers,titles,bonus,target,p,ctrl,hit,health};
}
test('体幹の最大値と削り量：重い武器・3段目・空中・反撃・パリィ',()=>{
 assert.equal(poiseMax('hakkai:time_warden',5000),260);
 assert.equal(poiseMax('hakkai:guardian_3',400),160);
 assert.equal(poiseMax('hakkai:king_guardian_3',400),200);
 assert.equal(poiseMax('hakkai:ender_1',60),60);
 assert.equal(poiseMax('hakkai:foe_0_0',10),12,'small floor');
 assert.equal(poiseMax('hakkai:foe_0_0',500),80,'cap');
 assert.ok(isMajor('hakkai:guardian_0')&&isMajor('hakkai:king_guardian_7')&&isMajor('hakkai:eclipse_colossus')&&!isMajor('hakkai:foe_0_0'));
 const base=poiseDamage({damage:10,kind:'剣'});
 assert.ok(poiseDamage({damage:10,kind:'ハンマー'})>poiseDamage({damage:10,kind:'斧'}));
 assert.ok(poiseDamage({damage:10,kind:'斧'})>base&&base>poiseDamage({damage:10,kind:'扇'}));
 assert.equal(poiseDamage({damage:10,kind:'剣',stage:3}),Math.round(base*1.5*10)/10);
 assert.ok(poiseDamage({damage:10,aerial:true})>base&&poiseDamage({damage:10,counter:true})>base);
 assert.equal(poiseDamage({source:'parry'},100,false),40);
 assert.equal(poiseDamage({source:'parry'},100,true),25);
 assert.equal(fatalBonus(20,false),20);assert.equal(fatalBonus(20,true),12);assert.equal(fatalBonus(500,false),40);
 assert.equal(poiseLabel({typeId:'hakkai:time_warden'}),'時空の管理者');
 assert.equal(poiseLabel({typeId:mobContentList[0].id?`hakkai:${mobContentList[0].id}`:''}),mobContentList[0].name);
});
test('体幹が崩れると共通ひるみ、次の一撃だけが致命の一撃',()=>{
 const f=poiseFixture('hakkai:foe_0_0',40); // max 32
 for(let i=0;i<5;i++)f.hit(10);           // 6 per hit → 30
 assert.equal(f.staggers.length,0);
 f.hit(10);
 assert.deepEqual(f.staggers,[['t',BREAK_TICKS]]);
 assert.ok(!f.titles.some(([,s])=>/体幹が崩れた/.test(s??'')),'no big line for ordinary enemies (v7.2.5)');
 assert.match(f.ctrl.hud(f.p,f.system.currentTick),/体幹崩し！/);
 f.hit(15);
 assert.deepEqual(f.bonus,[[15,'magic']],'fatal bonus equals the hit for ordinary foes');
 // The bonus' own hurt event does not count again.
 f.ctrl.onHurt({hurtEntity:f.target,damage:15,damageSource:{cause:'magic',damagingEntity:f.p}});
 f.hit(15);assert.equal(f.bonus.length,1,'only one fatal hit per break');
 // Recovery: gauge refills after break ends.
 f.system.currentTick+=BREAK_TICKS+1;f.ctrl.tick(f.system.currentTick);
 assert.equal(f.ctrl.gauge('t').value,f.ctrl.gauge('t').max);
});
test('ボスは崩れても短いひるみと立て直し期間、プレイヤー以外の攻撃や味方は対象外',()=>{
 const f=poiseFixture('hakkai:time_warden',5000);
 for(let i=0;i<60&&!f.staggers.length;i++)f.hit(20);
 assert.deepEqual(f.staggers,[['t',BOSS_BREAK_TICKS]]);
 assert.ok(f.titles.some(([,s])=>/体幹が崩れた/.test(s??'')),'bosses keep the big line');
 f.hit(30);assert.deepEqual(f.bonus,[[18,'magic']]);
 f.system.currentTick+=BOSS_BREAK_TICKS+1;
 const before=f.ctrl.gauge('t').value;f.hit(40);assert.equal(f.ctrl.gauge('t').value,before,'recovery window ignores poise damage');
 assert.equal(f.ctrl.hud(f.p,f.system.currentTick),'','the short HUD hides the recovery window');
 f.system.currentTick+=BOSS_RECOVER;f.hit(20);assert.ok(f.ctrl.gauge('t').value<f.ctrl.gauge('t').max);
 // Non-player damage and peaceful targets are ignored.
 const g=poiseFixture('minecraft:cow',10);g.target.getComponent=k=>k==='minecraft:health'?g.health:{hasTypeFamily:()=>false};
 for(let i=0;i<20;i++)g.hit(10);assert.equal(g.staggers.length,0);assert.equal(g.ctrl.gauge('t'),undefined);
 const h=poiseFixture();h.ctrl.onHurt({hurtEntity:h.target,damage:50,damageSource:{cause:'entityAttack',damagingEntity:{typeId:'minecraft:zombie'}}});assert.equal(h.ctrl.gauge('t'),undefined);
});
test('パリィは体幹を大きく削り、ロックオンは最後に当てた敵を6秒保持する',()=>{
 const f=poiseFixture('hakkai:foe_0_0',40);
 f.ctrl.onParry(f.p,f.target);f.ctrl.onParry(f.p,f.target);assert.equal(f.staggers.length,0);
 f.ctrl.onParry(f.p,f.target);assert.equal(f.staggers.length,1,'three parries break an ordinary foe');
 assert.equal(f.ctrl.locked(f.p),f.target);
 f.system.currentTick+=121;assert.equal(f.ctrl.locked(f.p),undefined);
 // action info (stage 3 hammer) is used when delivered just before the hurt event
 const g=poiseFixture('hakkai:foe_0_0',100);
 g.ctrl.note(g.p,g.target,{damage:10,kind:'ハンマー',stage:3});g.hit(10);
 assert.ok(Math.abs(g.ctrl.gauge('t').max-g.ctrl.gauge('t').value-poiseDamage({damage:10,kind:'ハンマー',stage:3}))<1e-9);
 assert.match(g.ctrl.hud(g.p,g.system.currentTick),/HP100%.*体幹/);assert.doesNotMatch(g.ctrl.hud(g.p,g.system.currentTick),/[■□◎]/);
});

// ---------- ボスの吹き飛ばし ----------
test('強攻撃8・必殺15ブロック相当、ガードで7割減、回避は0',()=>{
 assert.equal(LAUNCH.heavy.blocks,8);assert.equal(LAUNCH.finisher.blocks,15);assert.equal(LAUNCH.finisher.slow,60);
 const v=launchVector({x:0,y:0,z:0},{x:3,y:0,z:4},'heavy');
 assert.ok(Math.abs(Math.hypot(v.x,v.z)-LAUNCH.heavy.horizontal)<1e-9);assert.ok(Math.abs(v.x/v.z-.75)<1e-9);
 const g=launchVector({x:0,y:0,z:0},{x:0,y:0,z:1},'finisher',true);
 assert.ok(Math.abs(Math.hypot(g.x,g.z)-LAUNCH.finisher.horizontal*GUARD_KEEP)<1e-9);assert.equal(g.slow,0);
 const knocks=[],effects=[];
 const p={isValid:true,location:{x:1,y:0,z:0},dimension:{spawnParticle(){}},applyKnockback:(h,y)=>knocks.push([h,y]),addEffect:(e,d)=>effects.push([e,d])};
 assert.equal(launchPlayer(p,{x:0,y:0,z:0},'finisher'),true);assert.deepEqual(effects,[['slowness',60]]);
 assert.equal(launchPlayer(p,{x:0,y:0,z:0},'heavy',{evading:true}),false);assert.equal(knocks.length,1);
 assert.equal(wardenLaunchTier({damage:16}),'finisher');assert.equal(wardenLaunchTier({damage:12}),'heavy');
 assert.equal(wardenLaunchTier({damage:20,strikes:3}),undefined);assert.equal(wardenLaunchTier({damage:20,motion:'wave'}),undefined);
 assert.equal(wardenLaunchTier(WARDEN_EXTRA[4][0]),'finisher','月光の審判');
 assert.equal(guardianLaunchTier(GUARDIAN_FINISHER),'finisher');assert.equal(guardianLaunchTier({damage:14}),'heavy');assert.equal(guardianLaunchTier({damage:10}),undefined);
});

// ---------- 管理者の大技 ----------
function finaleFixture({count=1,parry=()=>false,evade=()=>false,allowSummon=true,fixedRandom}={}){
 const particles=[],spawned=[],damage=[],effects=[],titles=[],messages=[],knocks=[],parried=[],removed=[];
 const dim={id:'hakkai:warden_arena',spawnParticle:(id,l)=>particles.push([id,{...l}]),spawnEntity:(id,l)=>{spawned.push([id,{...l}]);return {setDynamicProperty(){}};},
  getEntities:()=>[],isChunkLoaded:()=>true,getBlock:l=>l.y<80?{typeId:'minecraft:stone',isAir:false,isLiquid:false,isWaterlogged:false}:{typeId:'minecraft:air',isAir:true,isLiquid:false,isWaterlogged:false},
  getBlockFromRay:(o)=>({block:{location:{x:Math.floor(o.x),y:Math.floor(o.y)-1,z:Math.floor(o.z)}},faceLocation:{x:.5,y:1,z:.5},face:'Up'})};
 const players=[];
 for(let i=0;i<count;i++){
  const health={currentValue:100,effectiveMax:100,setCurrentValue(v){this.currentValue=v;}};
  players.push({id:`p${i}`,typeId:'minecraft:player',isValid:true,dimension:dim,location:{x:i*1.5,y:80,z:6},health,getGameMode:()=>GameMode.Survival,
   sendMessage(m){messages.push([this.id,m]);},onScreenDisplay:{setTitle:t=>titles.push(t)},playSound(){},
   applyDamage(n,o){damage.push([this.id,n,o?.cause]);this.health.setCurrentValue(Math.max(0,this.health.currentValue-n));return true;}, // magic は防具で減らないのでそのまま反映（実機どおり）
   addEffect(e,d){effects.push([this.id,e,d]);},removeEffect(e){removed.push([this.id,e]);},
   applyKnockback(h,y){knocks.push([this.id,h,y]);},getComponent:k=>k==='minecraft:health'?health:undefined,setOnFire(){}});
 }
 const boss={id:'w',typeId:'hakkai:time_warden',isValid:true,dimension:dim,location:{x:0,y:80,z:0},playAnimation(){},teleport(l){this.location={...l};},addEffect(){}};
 const world={getAllPlayers:()=>players},system={currentTick:0};
 let seq=0;const random=fixedRandom!==undefined?()=>fixedRandom:()=>{seq=(seq*9301+49297)%233280;return seq/233280;};
 const ctrl=setupWardenFinale({world,system,dimensionId:dim.id,valid:p=>p.isValid,isEvading:evade,tryParry:parry,isGuarding:()=>false,allowSummon:()=>allowSummon,
  onParried:(e,t)=>parried.push(t),report:(w,e)=>{throw e;},random});
 const s={nextAt:0};
 const run=(id,phase=4,from=0,to=from+500)=>{assert.equal(ctrl.force(boss,s,id,phase,from,players),true,id);for(let t=from+1;t<=to&&ctrl.active(boss);t++){system.currentTick=t;ctrl.tick(boss,s,phase,t,players);}};
 return {ctrl,players,boss,dim,particles,spawned,damage,effects,titles,messages,knocks,parried,removed,run,s};
}
test('大技の一覧：設計書の不足技すべてと形態・連携の条件',()=>{
 const ids=FINALE.map(f=>f.id);
 for(const id of ['uplift','summon','lightning','fixed_laser','clones','gravity','fire_rain','time_stop','omni_laser','parry_ult','share_star'])assert.ok(ids.includes(id),id);
 assert.equal(finalePool(0,1).length,0);
 assert.deepEqual(finalePool(1,2).map(f=>f.id),['share_star']);
 assert.ok(!finalePool(4,1).some(f=>f.coop),'co-op needs two players');
 assert.ok(finalePool(4,1).some(f=>f.id==='time_stop')&&!finalePool(3,1).some(f=>f.id==='time_stop'));
 const used=new Map([['uplift',10]]);assert.equal(pickFinale(finalePool(2,1),used).id,'summon');
 assert.equal(segmentDistance({x:1,z:5},{x:0,z:0},{x:0,z:1},10),1);assert.equal(segmentDistance({x:0,z:-1},{x:0,z:0},{x:0,z:1},10),Infinity);
 for(const f of FINALE)assert.ok(f.warn>=30&&f.hint.length>8,`${f.id} has a readable warning`);
});
test('予告：警告を受けた人だけが対象、予告前にはダメージなし',()=>{
 const f=finaleFixture({count:2});
 f.players[1].sendMessage=()=>{throw Error('offline');};
 f.ctrl.force(f.boss,f.s,'lightning',4,0,f.players);
 for(let t=1;t<40;t++)f.ctrl.tick(f.boss,f.s,4,t,f.players);
 assert.equal(f.damage.length,0);assert.ok(f.particles.some(([id])=>id==='hakkai:warden_thunder'));
 f.players[1].location={...f.players[0].location};
 f.ctrl.tick(f.boss,f.s,4,40,f.players);
 assert.ok(f.spawned.filter(([id])=>id==='minecraft:lightning_bolt').length>=6,'real lightning');
 assert.deepEqual(f.damage.map(d=>d[0]),['p0']);
 assert.equal(f.ctrl.active(f.boss),undefined);
});
test('時間停止：3秒止まり、解除後に動けば刃を避けられる',()=>{
 const stay=finaleFixture();stay.run('time_stop');
 assert.ok(stay.effects.some(([,e,d])=>e==='slowness'&&d===TIME_STOP_TICKS));
 assert.deepEqual(stay.damage.map(d=>[d[0],d[1]]),[['p0',FINALE_DAMAGE.time_stop]]);assert.equal(stay.knocks.length,1,'heavy launch');
 const move=finaleFixture();assert.equal(move.ctrl.force(move.boss,move.s,'time_stop',4,0,move.players),true);
 for(let t=1;t<=200&&move.ctrl.active(move.boss);t++){if(t===50+TIME_STOP_TICKS+5)move.players[0].location.x+=3;move.ctrl.tick(move.boss,move.s,4,t,move.players);}
 assert.equal(move.damage.length,0);
 // Cancel always lifts the freeze.
 const c=finaleFixture();c.ctrl.force(c.boss,c.s,'time_stop',4,0,c.players);for(let t=1;t<=55;t++)c.ctrl.tick(c.boss,c.s,4,t,c.players);c.ctrl.cancel(c.boss);
 assert.ok(c.removed.some(([,e])=>e==='slowness'));
});
test('重力反転：10秒浮いて最後は落下ダメージを防ぐ。弾の輪から動けば当たらない',()=>{
 const f=finaleFixture();f.ctrl.force(f.boss,f.s,'gravity',3,0,f.players);
 for(let t=1;t<=400&&f.ctrl.active(f.boss);t++){f.players[0].location.x=t%30<15?0:4;f.ctrl.tick(f.boss,f.s,3,t,f.players);}
 const lev=f.effects.filter(([,e])=>e==='levitation').length,fall=f.effects.filter(([,e])=>e==='slow_falling');
 assert.equal(lev,3);assert.ok(fall.some(([,,d])=>d>=160),'long slow falling at the end');
 const g=finaleFixture();g.run('gravity',3);assert.ok(g.damage.length>=1,'standing still in the rings is hit');
});
test('劫火百雨：100発、床に印、同じ人へは0.5秒に1回まで',()=>{
 const f=finaleFixture();f.run('fire_rain');
 const marks=f.particles.filter(([id])=>id==='hakkai:warden_hellfire').length;
 assert.ok(marks>=FIRE_DROPS*8,'each drop is marked twice before landing');
 assert.ok(f.damage.length>=1&&f.damage.length<=11,'at most once per 10 ticks over 5 s');
 for(const d of f.damage)assert.equal(d[1],FINALE_DAMAGE.fire_rain);
});
test('裁きの光線は防具無視の固定ダメージ、回避では消えないがパリィで防げる',()=>{
 // v2.2.4: 固定ダメージも magic で当たる——吸収（黄色いハート）を消費し、防具では減らない。
 const f=finaleFixture({evade:()=>true});f.players[0].location={x:0,y:80,z:8};f.run('fixed_laser',3);
 assert.equal(f.players[0].health.currentValue,100-FINALE_DAMAGE.fixed_laser);
 assert.deepEqual(f.damage.map(d=>[d[1],d[2]]),[[FINALE_DAMAGE.fixed_laser,'magic']]);
 const p=finaleFixture({parry:()=>true});p.players[0].location={x:0,y:80,z:8};p.run('fixed_laser',3);assert.equal(p.players[0].health.currentValue,100);
 const o=finaleFixture();o.players[0].location={x:0,y:80,z:8};o.ctrl.force(o.boss,o.s,'fixed_laser',3,0,o.players);o.players[0].location.x=4;
 for(let t=1;t<=60;t++)o.ctrl.tick(o.boss,o.s,3,t,o.players);assert.equal(o.players[0].health.currentValue,100,'stepping off the line');
});
test('全方位光線は12本が回り、間に入って回る方向へ歩けば当たらない',()=>{
 const at=deg=>({x:Math.cos(deg*Math.PI/180)*10,y:80,z:Math.sin(deg*Math.PI/180)*10});
 const stand=finaleFixture({fixedRandom:0});stand.players[0].location=at(15);stand.run('omni_laser');
 assert.ok(stand.damage.length>=1,'standing still between beams is caught by the rotation');
 const walk=finaleFixture({fixedRandom:0});walk.players[0].location=at(15);
 walk.ctrl.force(walk.boss,walk.s,'omni_laser',4,0,walk.players);
 for(let t=1;t<=200&&walk.ctrl.active(walk.boss);t++){const k=Math.max(0,t-40);walk.players[0].location=at(15+k*.8);walk.ctrl.tick(walk.boss,walk.s,4,t,walk.players);}
 assert.equal(walk.damage.length,0);
 assert.ok(stand.particles.filter(([id])=>id==='hakkai:warden_front_sky').length>100);
});
test('絶対審判：パリィ成功で10秒停止の合図、失敗は回避も無効で必殺の吹き飛ばし',()=>{
 const ok=finaleFixture({parry:()=>true});ok.run('parry_ult');
 assert.equal(ok.damage.length,0);assert.equal(ok.parried.length,1);assert.ok(ok.messages.some(([,m])=>/10秒間 動けない/.test(m)));
 const fail=finaleFixture({evade:()=>true});fail.run('parry_ult');
 assert.deepEqual(fail.damage.map(d=>[d[1],d[2]]),[[FINALE_DAMAGE.parry_ult,'magic']]);
 assert.equal(fail.knocks.length,1);assert.ok(fail.effects.some(([,e,d])=>e==='slowness'&&d===60));
 assert.ok(fail.titles.some(t=>/パリィ/.test(t)),'just-in-time cue');
});
test('分かち星：輪の中の人数で割る（2人以上専用）',()=>{
 const f=finaleFixture({count:2});f.run('share_star',2);
 assert.deepEqual(f.damage.map(d=>d[1]),[FINALE_DAMAGE.share_star/2,FINALE_DAMAGE.share_star/2]);
 const solo=finaleFixture({count:1});assert.equal(solo.ctrl.force(solo.boss,solo.s,'share_star',4,0,solo.players),false);
});
test('分身・地殻隆起・召喚',()=>{
 const c=finaleFixture();c.run('clones',3);
 assert.ok(c.boss.location.x!==0||c.boss.location.z!==0,'the real boss moves to one clone point');
 assert.ok(c.damage.length===1,'four lines, at most one hit');
 const u=finaleFixture();u.players[0].location={x:0,y:80,z:6};u.run('uplift',2);
 assert.equal(u.damage.length,1);assert.ok(u.knocks.some(([,h,y])=>y>=.9),'knock-up');
 const s=finaleFixture();s.run('summon',2);assert.equal(s.spawned.filter(([id])=>/king_guardian_/.test(id)).length,2);
 const r=finaleFixture({allowSummon:false});assert.equal(r.ctrl.force(r.boss,r.s,'summon',2,0,r.players),false,'no summons in the rush arena');
});
test('管理者本体：回復は秒5、戦闘開始20秒後から大技が通常攻撃と交互に入る',()=>{
 assert.equal(WARDEN_HEAL_PER_SECOND,5);
 const messages=[],damage=[];
 const health={currentValue:900,effectiveMax:5000,setCurrentValue(v){this.currentValue=v;}};
 const dim={id:'hakkai:warden_arena',spawnParticle(){},spawnEntity:()=>({setDynamicProperty(){}}),isChunkLoaded:()=>true,getBlock:()=>({isAir:true}),getBlockFromRay:()=>undefined};
 const p={id:'p',typeId:'minecraft:player',isValid:true,dimension:dim,location:{x:0,y:80,z:5},getGameMode:()=>GameMode.Survival,sendMessage:m=>messages.push(m),
  onScreenDisplay:{setTitle(){}},playSound(){},applyDamage:n=>{damage.push(n);return true;},addEffect(){},removeEffect(){},applyKnockback(){},getComponent:()=>({currentValue:20,effectiveMax:20,setCurrentValue(){}}),setOnFire(){},getVelocity:()=>({x:0,y:0,z:0}),isOnGround:true};
 const props=new Map();
 const boss={id:'b',typeId:'hakkai:time_warden',isValid:true,dimension:dim,location:{x:0,y:80,z:0},getComponent:()=>health,getDynamicProperty:k=>props.get(k),setDynamicProperty:(k,v)=>props.set(k,v),setProperty(){},playAnimation(){},teleport(l){this.location={...l};},addEffect(){},isOnGround:true,getVelocity:()=>({x:0,y:0,z:0}),applyImpulse(){},clearVelocity(){}};
 dim.getEntities=q=>q?.type==='hakkai:time_warden'?[boss]:[];dim.getPlayers=()=>[p];
 const world={getDifficulty:()=>Difficulty.Normal,getAllPlayers:()=>[p]},system={currentTick:0,runTimeout(){}};
 const ctrl=setupWardenBoss({world,system,property(){},report(){},spendParry:()=>true});
 for(let t=0;t<=FINALE_FIRST+200;t++){system.currentTick=t;health.currentValue=900;ctrl.tick(p,t);}
 assert.ok(messages.some(m=>FINALE.some(f=>m.includes(`§6§l${f.name}`))),'a finale was announced');
});

// ---------- 一般MOBの二の手 ----------
test('敵対MOBは全系統が二の手を持つ（予備動作つき）',()=>{
 const hostile=mobContentList.filter(p=>p.temper==='hostile');
 assert.equal(hostile.length,104);
 for(const p of hostile)assert.ok(secondMove(p),`${p.id} ${p.talent}`);
 assert.equal(secondMove(mobContentList.find(p=>p.temper==='passive')),undefined);
 assert.ok(SECOND_WINDUP>=12,'reactable windup');
 const o={x:0,y:0,z:0},f={x:0,z:1};
 assert.ok(insideSecond(SECOND_MOVES.thorns,o,f,{x:0,y:0,z:2}));assert.ok(!insideSecond(SECOND_MOVES.thorns,o,f,{x:0,y:0,z:-2}));
 assert.ok(insideSecond(SECOND_MOVES.gust,o,f,{x:0,y:0,z:-2}),'ring covers behind');
 assert.ok(!insideSecond(SECOND_MOVES.charge,o,f,{x:1.5,y:0,z:2}),'thrust is narrow');
 assert.ok(secondOutline(SECOND_MOVES.thorns,o,f).length>=9);
});
function mobFixture(profile,{parry=false}={}){
 const hits=[],particles=[],queue=[];
 const d={id:'realm',isChunkLoaded:()=>true,getBlock:()=>({isAir:true,isLiquid:false}),getBlockFromRay:()=>undefined,getEntities:q=>q.families?[mob]:[],getPlayers:()=>[p],spawnParticle:(id,at)=>particles.push(id),playSound(){}};
 const p={id:'p',typeId:'minecraft:player',isValid:true,dimension:d,location:{x:0,y:80,z:2},getGameMode:()=>GameMode.Survival,sendMessage(){},applyDamage:n=>{hits.push(n);return true;},addEffect(){},applyImpulse(){}};
 const mob={id:'m',typeId:`hakkai:${profile.id}`,isValid:true,dimension:d,location:{x:0,y:80,z:0},playAnimation(){},applyImpulse(){},addEffect(){},getComponent:()=>({currentValue:10,effectiveMax:20,setCurrentValue(){}})};
 const system={currentTick:0,runTimeout:(fn,delay)=>queue.push({at:system.currentTick+delay,fn})};
 const world={getDifficulty:()=>Difficulty.Normal,getAllPlayers:()=>[p]};
 const ctrl=setupMobSystem({ns:'hakkai:',world,system,num:()=>0,property(){},report(){},isEvading:()=>false,tryParry:()=>parry});
 const run=t=>{for(let k=system.currentTick+1;k<=t;k++){system.currentTick=k;for(const q of queue.filter(q=>q.at===k)){queue.splice(queue.indexOf(q),1);q.fn();}if(k%10===0)ctrl.tick(p,k);}};
 return {p,mob,hits,particles,queue,run,ctrl,system};
}
test('二の手：構えの後に扇形で命中、離れる・パリィ・ひるみで外れる',()=>{
 const profile=mobContentList.find(p=>p.temper==='hostile'&&p.talent==='frost');
 const f=mobFixture(profile);f.ctrl.tick(f.p,0);f.run(70);
 assert.ok(f.particles.filter(id=>id==='hakkai:warning_marker').length>=9,'visible outline');
 assert.equal(f.queue.length>0||f.hits.length>0,true);
 f.run(70+SECOND_WINDUP+1);assert.equal(f.hits.length,1);
 const away=mobFixture(profile);away.ctrl.tick(away.p,0);away.run(70);away.p.location.z=6;away.run(100);assert.equal(away.hits.length,0);
 const par=mobFixture(profile,{parry:true});par.ctrl.tick(par.p,0);par.run(100);assert.equal(par.hits.length,0);
 const st=mobFixture(profile);st.ctrl.tick(st.p,0);st.run(70);st.ctrl.stagger(st.mob,70);st.run(100);assert.equal(st.hits.length,0);
});

// ---------- 守護獣：怒りと奥義 ----------
test('守護獣は体力半分で怒り、4回に1回は3秒構えの奥義（全周・15ブロック吹き飛び）',()=>{
 const hits=[],knocks=[],messages=[],queue=[];
 const health={currentValue:100,effectiveMax:400};
 const d={id:'realm_0',isChunkLoaded:()=>true,getBlock:()=>({isAir:true}),getBlockFromRay:()=>undefined,getPlayers:()=>[p],spawnParticle(){}};
 const p={id:'p',typeId:'minecraft:player',isValid:true,dimension:d,location:{x:0,y:80,z:3},getGameMode:()=>GameMode.Survival,sendMessage:m=>messages.push(m),onScreenDisplay:{setTitle(){}},
  applyDamage:n=>{hits.push(n);return true;},addEffect(){},applyKnockback:(h,y)=>knocks.push(y)};
 const e={id:'g',typeId:'hakkai:guardian_0',isValid:true,dimension:d,location:{x:0,y:80,z:0},nameTag:'',getComponent:()=>health,playAnimation(){}};
 d.getEntities=()=>[e];
 const system={currentTick:0,runTimeout:(fn,delay)=>queue.push({at:system.currentTick+delay,fn})};
 const ctrl=setupGuardianBoss({world:{getDifficulty:()=>Difficulty.Normal},system,report:(w,err)=>{throw err;}});
 let finisherAt;
 for(let t=0;t<1200;t++){system.currentTick=t;for(const q of queue.filter(q=>q.at===t)){queue.splice(queue.indexOf(q),1);q.fn();}ctrl.tick(p,t);
  if(finisherAt===undefined&&messages.some(m=>/奥義/.test(m)))finisherAt=t;}
 assert.ok(finisherAt!==undefined,'finisher announced');
 assert.ok(knocks.some(y=>y>=.5),'finisher launch');
 assert.ok(GUARDIAN_FINISHER_WINDUP>=60&&GUARDIAN_FINISHER.radius>=8);
});

// ---------- 配線 ----------
test('main.js の配線：体幹・ロックオン・ガード判定・召喚制限',()=>{
 const main=fs.readFileSync(`${SCRIPTS}/main.js`,'utf8');
 for(const s of ["import { setupCombatPoise } from './combat_poise.js';","combatPoise=gate('combat',()=>setupCombatPoise(",'beforeHit:(p,e,info)=>combatPoise?.note(p,e,info)','assist:p=>combatPoise?.locked(p)',
  'combatPoise?.onHurt(','combatPoise?.onParry(p,attacker)','combatPoise?.tick(t)','combatPoise?.forget(','combatPoise?.hud?.(p,t)','isGuarding,tryParry:tryScriptParry',"wardenBoss=gate('realms',()=>setupWardenBoss({world,system,property,report,isGuarding,allowSummon:()=>!rushArena?.active(),"])
  assert.ok(main.includes(s),s);
 const action=fs.readFileSync(`${SCRIPTS}/combat_action.js`,'utf8');
 assert.ok(action.includes("beforeHit(p,target,{damage,kind:g.kind,stage,aerial,counter,source:art?'skill':'hit',poiseScale:traitPoiseScale(traits)*weaponImpact(g),traits})"));
 assert.ok(action.includes('const lock=assist(p)'));
});
