// Exercises real action-combat scheduling and profiles with mocked Bedrock APIs.
// Animation existence/timing is checked; rendering and balance are not.
import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {catalog} from '../addons/hakkai/BehaviorPack/scripts/data.js';
import {WARDEN_BLADES} from '../addons/hakkai/BehaviorPack/scripts/warden_blades.js';
import {ULTIMATE_WEAPONS} from '../addons/hakkai/BehaviorPack/scripts/ultimate_weapons.js';
import {handcraftedCombat} from '../addons/hakkai/BehaviorPack/scripts/combat_handcrafted.js';
import {authoredMove} from '../addons/hakkai/BehaviorPack/scripts/combat_weapon_movesets.js';
import {meleeAirStyle} from '../addons/hakkai/BehaviorPack/scripts/combat_melee_air_styles.js';
import {setupActionCombat} from '../addons/hakkai/BehaviorPack/scripts/combat_action.js';
import {moveTraits,traitTargetBonus} from '../addons/hakkai/BehaviorPack/scripts/combat_traits.js';
// 技の特徴「呼吸」は命中した技ごとにスタミナを4戻す。
const refundGain=(g,upto=3)=>[1,2,3].filter(st=>st<=upto&&tuneTraits(g,st,moveTraits(tuneStage(g,st,authoredMove(g,st)),g,st)).includes('refund')).length*4;
const stageCosts=(g,upto=3)=>[1,2,3].filter(st=>st<=upto).reduce((a,st)=>a+actionStageCost(g,st),0);
import {tuneStage,tuneTraits,actionStageCost,weaponBaseDamage} from '../addons/hakkai/BehaviorPack/scripts/combat_weapon_tuning.js';
import {actionManaCost} from '../addons/hakkai/BehaviorPack/scripts/combat_weapon_mana.js';
const melee=catalog.filter(g=>['剣','斧','槍','ハンマー','扇'].includes(g.kind)),weapons=[...melee,...WARDEN_BLADES,...ULTIMATE_WEAPONS];
const clips=Object.assign({},...['action_handcrafted.animation.json','action_handcrafted_series.animation.json','action_handcrafted_special.animation.json'].map(n=>JSON.parse(fs.readFileSync('addons/hakkai/ResourcePack/animations/'+n)).animations));
function fixture(g){
 const jobs=[],hits=[],effects=[],pushes=[],animations=[],notes=[],s={s:100,m:100},system={currentTick:10,runTimeout:(fn,n)=>jobs.push({fn,at:system.currentTick+n})};let held=`hakkai:${g.id}`,visible=true,loaded=true,friend=false,health=20;
 const d={id:'world',isChunkLoaded:()=>loaded,getEntitiesFromRay:()=>friend?[{entity:{id:'cow',typeId:'minecraft:cow',isValid:true,getComponent:()=>({hasTypeFamily:()=>false})},distance:.5}]:[],spawnParticle(){}};
 const p={id:'p',typeId:'minecraft:player',isValid:true,isOnGround:true,isSneaking:false,dimension:d,location:{x:0,y:80,z:0},selectedSlotIndex:0,getGameMode:()=> 'survival',getComponent:id=>id==='minecraft:health'?{currentValue:health}:undefined,getHeadLocation(){return {...this.location,y:this.location.y+1}},getViewDirection:()=>({x:1,y:0,z:0}),getVelocity:()=>({x:0,y:-.2,z:0}),playAnimation:id=>animations.push(id),playSound(){}};
 const target=(id,x,z=0,type='minecraft:zombie')=>({id,typeId:type,isValid:true,dimension:d,location:{x,y:80,z},getHeadLocation(){return {...this.location,y:this.location.y+1}},getViewDirection:()=>({x:-1,z:0}),getComponent:id=>id==='minecraft:type_family'?{hasTypeFamily:()=>true}:undefined,getEffect:()=>undefined,addEffect:(...x)=>effects.push([id,...x]),applyDamage:n=>(hits.push([id,n]),true),applyKnockback:v=>pushes.push([id,v])});
 let targets=[target('front',2)];d.getEntities=()=>targets;
 const action=setupActionCombat({system,gear:new Map([[held,g]]),selected:()=>({typeId:held}),state:()=>s,enabled:()=>true,visibleFrom:()=>visible,notice:(_p,msg)=>notes.push(msg)});
 const swing=()=>action.swing({player:p,heldItemStack:{typeId:`hakkai:${g.id}`},swingSource:'Attack'}),advance=t=>{while(true){jobs.sort((a,b)=>a.at-b.at);if(!jobs.length||jobs[0].at>t)break;const j=jobs.shift();system.currentTick=j.at;j.fn();}system.currentTick=t;};
 return {g,jobs,hits,effects,pushes,animations,notes,s,system,p,d,action,target,swing,advance,setTargets:x=>targets=x,swap:()=>held='minecraft:stick',visible:x=>visible=x,loaded:x=>loaded=x,friend:x=>friend=x,health:x=>health=x};
}
test('69 melee weapons have 25 series and ten distinct special air styles synchronized to their existing clips',()=>{
 assert.equal(melee.length,59);assert.equal(weapons.length,69);const styles=new Map();
 for(const g of weapons){const h=handcraftedCombat(g),a=meleeAirStyle(g),clip=clips[`animation.hakkai.${h?.airAnimation}`];assert.ok(a&&clip,g.id);
  assert.equal(a.windup,4);assert.equal(a.recovery,15);assert.equal(clip.animation_length,.75);for(const b of Object.values(clip.bones))assert.ok(Object.keys(b.rotation).some(t=>Number(t)===.2),g.id);
  assert.ok(['thrust','cleave','cross','spin','ring'].includes(a.shape));assert.ok(a.reach>=3.4&&a.reach<=5.6);assert.ok((a.inner??.25)>=.25&&(a.inner??.25)<a.reach);assert.ok(a.power>=0&&a.power<=7);assert.ok((a.maxTargets??3)<=4);
  const {name,...mechanics}=a;styles.set(h.airAnimation,JSON.stringify(mechanics));if(g.prev){const prev=weapons.find(x=>x.id===g.prev);assert.deepEqual(a,meleeAirStyle(prev),g.id);}
  assert.equal(meleeAirStyle({...g,modifier:-1}),undefined);
 }
 assert.equal(styles.size,35);assert.equal(new Set(styles.values()).size,35);
});
test('every air style has its actual shape and range on the delayed four-tick strike',()=>{
 const points=[[.5,0],[2,0],[3.3,0],[4.5,0],[5.7,0],[-2,0],[0,2],[1.5,2],[1.5,-2],[2,1],[2,-1]];
 for(const g of weapons){const f=fixture(g),a=meleeAirStyle(g),targets=points.map(([x,z],i)=>f.target(String(i),x,z));f.setTargets(targets);f.action.tick(f.p);f.p.isOnGround=false;assert.equal(f.swing(),true,g.id);assert.equal(f.animations[0],`animation.hakkai.${handcraftedCombat(g).airAnimation}`);assert.equal(f.s.s,91);assert.equal(f.s.m,100-actionManaCost(g,1));
  f.advance(13);assert.equal(f.hits.length,0);f.advance(14);
  const inner=a.inner??.25,cone=['spin','ring'].includes(a.shape)?-1:a.shape==='thrust'?.86:.35,turns=a.shape==='cross'?[.38,-.38]:[a.angle??0];
  const expected=targets.filter(e=>{const x=e.location.x,z=e.location.z,r=Math.hypot(x,z);return r>=inner&&r<=a.reach&&turns.some(t=>(x*Math.cos(t)+z*Math.sin(t))/r>=cone)}).sort((a,b)=>Math.hypot(a.location.x,a.location.z)-Math.hypot(b.location.x,b.location.z)).slice(0,(a.maxTargets??3)+traitTargetBonus(moveTraits(a,g,1))).map(e=>e.id);
  assert.ok(expected.length,g.id);assert.deepEqual(f.hits.map(x=>x[0]),expected,g.id);assert.equal(new Set(f.hits.map(x=>x[0])).size,f.hits.length,g.id+' no double hit');assert.ok(f.notes.some(n=>n.includes(a.name)));
 }
});
test('air stamina, mana, recovery, landing reset and airborne-load rules remain intact',()=>{
 for(const g of weapons){const f=fixture(g),a=meleeAirStyle(g);f.action.tick(f.p);f.p.isOnGround=false;assert.equal(f.swing(),true);const mana=actionManaCost(g,1);assert.equal(f.s.s,91);assert.equal(f.s.m,100-mana);f.advance(14);assert.equal(f.hits.length,1);f.advance(24);assert.equal(f.swing(),false,'recovery');f.advance(25);assert.equal(f.swing(),true);assert.equal(f.s.s,91-actionStageCost(g,1),'without landing it is a normal attack');assert.notEqual(f.animations.at(-1),`animation.hakkai.${handcraftedCombat(g).airAnimation}`);f.advance(80);f.p.isOnGround=true;f.action.tick(f.p);f.p.isOnGround=false;assert.equal(f.swing(),true);assert.equal(f.s.s,82-actionStageCost(g,1));assert.equal(f.animations.at(-1),`animation.hakkai.${handcraftedCombat(g).airAnimation}`);
  const x=fixture(g);x.p.isOnGround=false;x.action.tick(x.p);assert.equal(x.swing(),true);assert.notEqual(x.animations[0],`animation.hakkai.${handcraftedCombat(g).airAnimation}`);assert.equal(x.s.s,100-actionStageCost(g,1));
 }
});
test('pending impacts cancel on identity, movement, mode, health, menu or line-of-sight changes',()=>{
 for(const g of weapons)for(const mode of ['swap','slot','dimension','teleport','creative','dead','busy','menu','invalid','wall','unloaded','friend','invalidate']){const f=fixture(g);f.action.tick(f.p);f.p.isOnGround=false;assert.equal(f.swing(),true);
  if(mode==='swap')f.swap();if(mode==='slot')f.p.selectedSlotIndex=1;if(mode==='dimension')f.p.dimension={id:'other'};if(mode==='teleport')f.p.location.x=5;if(mode==='creative')f.p.getGameMode=()=> 'creative';if(mode==='dead')f.health(0);if(mode==='busy')f.s.busy=true;if(mode==='menu')f.s.menu=true;if(mode==='invalid')f.p.isValid=false;if(mode==='wall')f.visible(false);if(mode==='unloaded')f.loaded(false);if(mode==='friend')f.friend(true);if(mode==='invalidate')f.action.invalidate(f.p.id);
  f.advance(14);assert.deepEqual(f.hits,[],g.id+'/'+mode);assert.equal(f.s.s,91);assert.deepEqual(f.effects,[]);assert.deepEqual(f.pushes,[]);
 }
});
test('effects and knockback apply only to accepted safe hits and do not override strong statuses or pin bosses',()=>{
 for(const g of weapons){const a=meleeAirStyle(g);if(!a.effect&&!a.push)continue;
  for(const mode of ['ok','rejected','boss','strong','swap_on_hit','move_on_hit','move_inside_on_hit','friend_on_hit']){const f=fixture(g),e=f.target('front',2);if(mode==='boss')e.typeId='minecraft:wither';if(mode==='strong')e.getEffect=()=>({amplifier:1,duration:100});if(mode==='rejected')e.applyDamage=n=>(f.hits.push(['front',n]),false);if(['swap_on_hit','move_on_hit','move_inside_on_hit','friend_on_hit'].includes(mode))e.applyDamage=n=>{f.hits.push(['front',n]);if(mode==='swap_on_hit')f.swap();if(mode==='move_on_hit')e.location.x=40;if(mode==='move_inside_on_hit')e.location.z=1;if(mode==='friend_on_hit')f.friend(true);return true;};f.setTargets([e]);f.action.tick(f.p);f.p.isOnGround=false;assert.equal(f.swing(),true);f.advance(14);
   assert.equal(f.hits.length,1,g.id+'/'+mode);const tr=moveTraits(a,g,1);assert.equal(f.effects.length,mode==='ok'?(a.effect?1:0)+(tr.includes('stun')?1:0):0,g.id+'/'+mode);assert.equal(f.pushes.length,(mode==='ok'||mode==='strong')?(a.push?1:0)+(tr.includes('wind')?1:0)+(tr.includes('launch')&&!a.lift?1:0):0,g.id+'/'+mode);
  }
 }
});
test('style-specific range, back bonus and target caps affect actual accepted damage',()=>{
 const shadow=WARDEN_BLADES[5],f=fixture(shadow),a=meleeAirStyle(shadow),front=f.target('front',2);front.getViewDirection=()=>({x:1,z:0});f.setTargets([front]);f.action.tick(f.p);f.p.isOnGround=false;f.swing();f.advance(14);const base=shadow.damage+a.power;assert.equal(f.hits[0][1],base+Math.ceil(base*.25)+a.backBonus);
 const hammer=melee.find(x=>x.id==='gear_004'),h=fixture(hammer);h.setTargets(Array.from({length:6},(_,i)=>h.target('z'+i,1+i*.2)));h.action.tick(h.p);h.p.isOnGround=false;h.swing();h.advance(14);assert.equal(h.hits.length,4);
});
test('insufficient mana or stamina never incorrectly reserves a paid air strike',()=>{
 for(const g of weapons){const mana=actionManaCost(g,1);if(mana){const f=fixture(g);f.action.tick(f.p);f.p.isOnGround=false;f.s.m=mana-1;assert.equal(f.swing(),false,g.id);assert.equal(f.s.s,100);assert.deepEqual(f.animations,[]);f.s.m=mana;assert.equal(f.swing(),true,g.id);assert.equal(f.s.s,91);assert.equal(f.s.m,0);f.advance(14);assert.equal(f.hits.length,1);}
  const low=fixture(g);low.action.tick(low.p);low.p.isOnGround=false;low.s.s=8;assert.equal(low.swing(),true,g.id);assert.equal(low.s.s,8-actionStageCost(g,1));assert.notEqual(low.animations.at(-1),`animation.hakkai.${handcraftedCombat(g).airAnimation}`);
 }
});

test('air push is rechecked after effects and uses the current target direction',()=>{
 const g=melee.find(x=>x.id==='gear_004'),a=meleeAirStyle(g);assert.ok(a.push&&a.effect);
 for(const mode of ['move_far','move_near','swap']){const f=fixture(g),e=f.target('front',2);e.addEffect=()=>{if(mode==='move_far')e.location.z=1;if(mode==='move_near')e.location.z=.3;if(mode==='swap')f.swap();};f.setTargets([e]);f.action.tick(f.p);f.p.isOnGround=false;assert.equal(f.swing(),true);f.advance(14);assert.equal(f.hits.length,1);assert.equal(f.pushes.length,mode==='move_near'?1:0,mode);if(mode==='move_near'){assert.ok(f.pushes[0][1].z>0);assert.ok(Math.abs(Math.hypot(f.pushes[0][1].x,f.pushes[0][1].z)-a.push)<1e-10);}}
});

test('rhythm prompts follow the actual recovery window, identity and resource checks',()=>{
 const g=melee.find(x=>x.id==='gear_016'),f=fixture(g);f.action.tick(f.p);assert.equal(f.swing(),true);
 assert.match(f.action.prompt(f.p,10),/待つ/);f.advance(21);assert.match(f.action.prompt(f.p,21),/待つ/);f.advance(22);
 assert.match(f.action.prompt(f.p,22),/今 攻撃 → 2段目/);assert.match(f.action.prompt(f.p,22),/スタミナ8・魔力2/);
 f.s.m=1;assert.match(f.action.prompt(f.p,22),/不足/);f.s.m=100;assert.equal(f.swing(),true);
 f.advance(36);assert.match(f.action.prompt(f.p,36),/今 攻撃 → 3段目/);assert.match(f.action.prompt(f.p,36),/スタミナ12・魔力3/);f.advance(47);assert.equal(f.action.prompt(f.p,47),'');
 const mashed=fixture(g);mashed.action.tick(mashed.p);mashed.swing();mashed.advance(13);mashed.swing();assert.match(mashed.action.prompt(mashed.p,13),/連打/);mashed.advance(22);assert.equal(mashed.action.prompt(mashed.p,22),'');
 const changed=fixture(g);changed.action.tick(changed.p);changed.swing();changed.advance(22);changed.p.selectedSlotIndex=1;assert.equal(changed.action.prompt(changed.p,22),'');
 const air=fixture(g);air.action.tick(air.p);air.p.isOnGround=false;air.swing();assert.match(air.action.prompt(air.p,10),/空中攻撃/);
});

test('third accepted hit grants a single bounded follow-up even on a killing blow',()=>{
 const g=melee.find(x=>x.id==='gear_016');
 function third(mode){const f=fixture(g);f.action.tick(f.p);f.swing();f.advance(22);f.swing();f.advance(36);if(mode==='miss')f.setTargets([]);if(mode==='reject')f.setTargets([{...f.target('no',2),applyDamage:()=>false}]);if(mode==='kill'){const e=f.target('kill',2);e.applyDamage=()=>{e.isValid=false;return true;};f.setTargets([e]);}f.swing();f.advance(40);return f;}
 for(const mode of ['miss','reject']){const f=third(mode);assert.equal(f.action.followup(f.p,g,40),false,mode);}
 for(const mode of ['ok','kill']){const f=third(mode);assert.equal(f.action.followup(f.p,g,40),true,mode);assert.equal(f.action.followup(f.p,g,79),true);assert.equal(f.action.followup(f.p,g,80),false);assert.equal(f.action.followup(f.p,g,40,true),true);assert.equal(f.action.followup(f.p,g,40),false);f.advance(47);assert.equal(f.action.followup(f.p,g,47),false,'later pulse cannot re-award');}
 for(const change of [f=>f.action.invalidate(f.p.id),f=>f.p.selectedSlotIndex++,f=>f.swap(),f=>f.health(0),f=>f.s.menu=true,f=>f.p.dimension={id:'other'}]){const f=third('ok');change(f);assert.equal(f.action.followup(f.p,g,40),false);}
});

test('real skill cast spends follow-up only after successful scheduling and boosts delayed impact once',async()=>{
 const vm=(await import('node:vm')).default,{setupHandcraftedTiming}=await import('../addons/hakkai/BehaviorPack/scripts/combat_handcrafted_timing.js');
 const source=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8'),code=source.slice(source.indexOf('function cast(p,g,charged=false){'),source.indexOf('function castElement('));
 const g=melee.find(x=>x.id==='gear_016');
 function setup(){const f=fixture(g),skillHits=[],messages=[];f.s.cd=new Map();f.p.addEffect=()=>{};const enemy=f.target('front',2);
  f.setTargets([enemy]);const handTiming=setupHandcraftedTiming({system:f.system,selected:()=>({typeId:`hakkai:${g.id}`}),state:()=>f.s});
  const c={system:f.system,state:()=>f.s,notice:(_p,msg)=>messages.push(msg),isCreative:()=>false,handcraftedCombat,handTiming,actionCombat:f.action,isTraceWeapon:()=>true,weaponTrace:undefined,combatResonance:undefined,num:()=>0,property:()=>{},home:[],aspect:()=>0,currentPlace:()=>undefined,world:{getTimeOfDay:()=>6000},enemies:()=>[enemy],visibleFrom:()=>true,hit:(_p,_e,str)=>{skillHits.push(str);return true;},signatureSkillContains:()=>true,signatureSkillLineClear:()=>true,combatEffectAllowed:()=>true,effects:Array(20).fill('speed'),ns:'hakkai:',dist:()=>0,along:()=>{}};
  vm.createContext(c);vm.runInContext(code,c);f.action.tick(f.p);f.swing();f.advance(22);f.swing();f.advance(36);f.swing();f.advance(40);assert.ok(f.action.followup(f.p,g,40));return {f,c,handTiming,skillHits,messages};}
 const baseline=setup();baseline.f.action.invalidate(baseline.f.p.id);baseline.c.cast(baseline.f.p,g);baseline.f.advance(45);assert.deepEqual(baseline.skillHits,[Math.round(3+g.damage*.28+g.power*.05+1.4+Math.ceil(Math.min(40,g.damage)*.6))]);
 const linked=setup();linked.f.s.m=0;linked.c.cast(linked.f.p,g);assert.ok(linked.f.action.followup(linked.f.p,g,40));linked.f.s.m=100;linked.f.s.cd.set(g.id,50);linked.c.cast(linked.f.p,g);assert.ok(linked.f.action.followup(linked.f.p,g,40));linked.f.s.cd.clear();
 linked.c.cast(linked.f.p,g);assert.equal(linked.f.action.followup(linked.f.p,g,40),false);assert.equal(linked.skillHits.length,0);linked.f.advance(45);assert.deepEqual(linked.skillHits,[Math.round((3+g.damage*.28+g.power*.05+1.4+Math.ceil(Math.min(40,g.damage)*.6))*1.25)]);assert.ok(linked.skillHits[0]>baseline.skillHits[0]);assert.ok(linked.messages.some(x=>x.includes('連撃追撃')));
 const interrupted=setup();interrupted.c.cast(interrupted.f.p,g);interrupted.handTiming.clear(interrupted.f.p.id);interrupted.f.advance(45);assert.deepEqual(interrupted.skillHits,[]);assert.equal(interrupted.f.action.followup(interrupted.f.p,g,45),false);
 const failed=setup();failed.handTiming.canStart=()=>false;failed.c.cast(failed.f.p,g);assert.ok(failed.f.action.followup(failed.f.p,g,40));
});

test('all 69 melee weapons apply stage bonuses to actual hits without changing mana and stamina costs',()=>{
 for(const g of weapons){const f=fixture(g);f.action.tick(f.p);let t=10,totalMana=0;for(let stage=1;stage<=3;stage++){const m=tuneStage(g,stage,authoredMove(g,stage)),before=f.hits.length;assert.ok(m,g.id);assert.equal(f.swing(),true,g.id+'/'+stage);totalMana+=actionManaCost(g,stage);assert.equal(f.s.m,100-totalMana,g.id);assert.equal(f.s.s,100-stageCosts(g,stage)+refundGain(g,stage-1),g.id);f.advance(t+m.windup);assert.ok(f.hits.length>before,g.id+'/'+stage);const base=Math.max(1,(weaponBaseDamage(g)??Math.min(40,g.damage))+(stage-1)*3+(m.power??0));const sweet=['剣','斧','ハンマー'].includes(g.kind);const expected=base+(stage===2?Math.ceil(base*.25):stage===3?Math.ceil(base*.5):0)+(sweet?Math.ceil(base*.25):0);const sundered=[1,2].some(st=>st<stage&&tuneTraits(g,st,moveTraits(tuneStage(g,st,authoredMove(g,st)),g,st)).includes('sunder'));assert.equal(f.hits[before][1],sundered?Math.max(1,Math.round(expected*1.15)):expected,g.id+'/'+stage);const recovery=Math.max(m.recovery,m.windup+Math.max(...(m.pulses??[0]))+1);t+=recovery;f.advance(t);}}
});

test('all 69 handcrafted normal skills gain bounded attack-stat power on their real delayed cast',async()=>{
 const vm=(await import('node:vm')).default,{setupHandcraftedTiming}=await import('../addons/hakkai/BehaviorPack/scripts/combat_handcrafted_timing.js');
 const source=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8'),code=source.slice(source.indexOf('function cast(p,g,charged=false){'),source.indexOf('function castElement('));
 for(const g of weapons){const f=fixture(g),hits=[],enemy=f.target('front',2);f.s.cd=new Map();f.p.addEffect=()=>{};const handTiming=setupHandcraftedTiming({system:f.system,selected:()=>({typeId:`hakkai:${g.id}`}),state:()=>f.s});
 const c={system:f.system,state:()=>f.s,notice:()=>{},isCreative:()=>false,handcraftedCombat,handTiming,actionCombat:undefined,isTraceWeapon:()=>true,weaponTrace:undefined,combatResonance:undefined,num:()=>0,property:()=>{},home:[],aspect:()=>0,currentPlace:()=>undefined,world:{getTimeOfDay:()=>6000},enemies:()=>[enemy],visibleFrom:()=>true,hit:(_p,_e,str)=>{hits.push(str);return true;},signatureSkillContains:()=>true,signatureSkillLineClear:()=>true,combatEffectAllowed:()=>true,wardenBladeOnHit:()=>{},wardenBladeOnCast:()=>{},effects:Array(20).fill('speed'),ns:'hakkai:',dist:()=>0,along:()=>{}};
 vm.createContext(c);vm.runInContext(code,c);c.cast(f.p,g);assert.equal(f.s.s,95,g.id);assert.equal(f.s.m,100-g.cost,g.id);assert.equal(hits.length,0);f.advance(10+handcraftedCombat(g).skillImpact);const str=Math.round(3+g.damage*.28+g.power*.05+1.4+(g.a===4?3:0)+Math.ceil(Math.min(40,g.damage)*.6));assert.deepEqual(hits,[g.kind==='扇'?Math.max(2,str-2):str],g.id);
 }
});
