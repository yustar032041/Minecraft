// main.js の before entityHurt を実際に動かす：危はガードを抜け、体幹が削れ、崩れると被ダメージが増える。武人の盾・ロール・護符。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {EntityDamageCause as Cause,GameMode} from '@minecraft/server';
import {setupPlayerPoise,PLAYER_POISE} from '../addons/hakkai/BehaviorPack/scripts/player_poise.js';
import {setHint,peekHint,hasTrait,clearHints} from '../addons/hakkai/BehaviorPack/scripts/combat_hints.js';
import {FLOOR_CAUSES} from '../addons/hakkai/BehaviorPack/scripts/hostile_pressure.js';
const src=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');
const code=src.slice(src.indexOf("safeSub('world','before','entityHurt'"),src.indexOf('const _melee='));
function harness(extra={}){
 let handler;const queue=[],s={s:50};
 const system={currentTick:100,run:fn=>queue.push(fn)};
 const p={id:'p',typeId:'minecraft:player',isValid:true,location:{x:0,y:64,z:0},dimension:{spawnParticle(){}},getGameMode:()=>GameMode.Survival,
  getComponent:id=>id==='minecraft:health'?{currentValue:20,effectiveMax:20}:undefined,addEffect(){},playSound(){},onScreenDisplay:{setTitle(){}}};
 const playerPoise=setupPlayerPoise({system});
 const ctx={safeSub:(a,b,c,fn)=>handler=fn,system,EntityDamageCause:Cause,isCreative:()=>false,armorItems:()=>[],num:()=>0,gear:new Map(),selected:()=>undefined,state:()=>s,_melee:/_sword$/,
  combatGuard:{scale:(_p,_g,_s,_t,n)=>n*.3},guardStaminaHit:()=>{},hostilePressure:{beforePlayerHurt(){},beforeMobHurt(){},forget(){}},FLOOR_CAUSES,playerPoise,PLAYER_POISE,peekHint,hasTrait,...extra};
 vm.createContext(ctx);vm.runInContext(code,ctx);
 const foe={id:'foe',typeId:'hakkai:war_duelist',isValid:true,location:{x:2,y:64,z:0}};
 const hit=(damage=10,victim=p,attacker=foe,cause=Cause.entityAttack)=>{const e={hurtEntity:victim,damage,cancel:false,damageSource:{cause,damagingEntity:attacker}};handler(e);return e;};
 return {p,foe,hit,playerPoise,system,queue};
}
test('ガードは被ダメージを減らすが体幹は1.6倍削れる。危はガードを抜ける',()=>{
 clearHints();
 const h=harness();let e=h.hit(4);assert.equal(e.cancel,false);assert.ok(Math.abs(e.damage-1.2)<1e-9,'ガードで3割に');
 assert.equal(h.playerPoise.value(h.p).value,100-32);
 setHint('p',{attackerId:'foe',traits:['unblockable']},h.system.currentTick);e=h.hit(4);assert.equal(e.damage,4,'危はガードで減らない');
 assert.equal(h.playerPoise.value(h.p).value,100-32-20,'ガードしていないので通常の削れ');
});
test('体幹が尽きると体勢崩れ：ガードできず、被ダメージ1.25倍',()=>{
 clearHints();
 const h=harness();setHint('p',{attackerId:'foe',traits:['heavy']},h.system.currentTick);h.hit(10);
 assert.equal(h.playerPoise.broken(h.p),true,'重撃で一気に崩れる（ガード中×1.6×2）');
 const e=h.hit(8);assert.equal(e.damage,8*PLAYER_POISE.brokenDamage,'ガードが効かず1.25倍');
 const fall=h.hit(10,h.p,undefined,Cause.fall);assert.equal(fall.damage,10,'落下には体幹も倍率も関係しない');
});
test('武人：ロール中はすり抜け、盾で防ぎ、護符で踏みとどまる。落下はすり抜けない',()=>{
 let evading=true,block='block',totem=false;
 const warDuelists={evading:()=>evading,blocks:()=>block,totem:()=>totem};
 const h=harness({warDuelists,DUELIST_TYPE:'hakkai:war_duelist'});
 const duel={id:'d',typeId:'hakkai:war_duelist',isValid:true,location:{x:0,y:64,z:0}};
 assert.equal(h.hit(5,duel,h.p).cancel,true,'ロール');
 assert.equal(h.hit(5,duel,undefined,Cause.fall).cancel,false,'落下はロールで消えない');
 evading=false;assert.equal(h.hit(5,duel,h.p).cancel,true,'盾');
 block='break';assert.equal(h.hit(5,duel,h.p).cancel,false,'盾が割れたら通る');
 block=false;totem=true;assert.equal(h.hit(50,duel,h.p).cancel,true,'護符');
});
