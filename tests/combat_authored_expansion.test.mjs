import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {catalog} from '../addons/hakkai/BehaviorPack/scripts/data.js';
import {WARDEN_BLADES} from '../addons/hakkai/BehaviorPack/scripts/warden_blades.js';
import {ULTIMATE_WEAPONS} from '../addons/hakkai/BehaviorPack/scripts/ultimate_weapons.js';
import {isActionWeapon} from '../addons/hakkai/BehaviorPack/scripts/combat_action.js';
import {catalogFamily,CATALOG_FAMILY_COUNT} from '../addons/hakkai/BehaviorPack/scripts/combat_weapon_families.js';
import {authoredMove} from '../addons/hakkai/BehaviorPack/scripts/combat_weapon_movesets.js';
import {authoredUltimate,ultimateContains,authoredUltimateBonus,AUTHORED_ULTIMATE_IDS} from '../addons/hakkai/BehaviorPack/scripts/combat_ultimate_authored.js';
import {ULTIMATE_FAMILY_COUNT} from '../addons/hakkai/BehaviorPack/scripts/combat_ultimate_families.js';
import {isTraceWeapon} from '../addons/hakkai/BehaviorPack/scripts/combat_weapon_trace.js';
import {setupCombatUltimate} from '../addons/hakkai/BehaviorPack/scripts/combat_ultimate.js';

const melee=catalog.filter(isActionWeapon);
test('every catalog weapon of the five action classes resolves to a deliberate family',()=>{
 assert.equal(melee.length,59);assert.equal(CATALOG_FAMILY_COUNT,25);
 const families=new Set();
 for(const g of melee){
  assert.ok(catalogFamily(g),g.id);families.add(`${g.kind}:${g.a}`);
  for(let stage=1;stage<=3;stage++){
   const m=authoredMove(g,stage);assert.ok(m?.name,g.id);assert.ok(['thrust','cleave','cross','ring','spin'].includes(m.shape),g.id);
   assert.ok(m.reach>=2&&m.reach<=7,g.id);assert.ok((m.pulses??[0]).every(n=>Number.isInteger(n)&&n>=0&&n<=12));
  }
 }
 assert.equal(families.size,25);
 for(const g of melee.filter(x=>x.rank>=2)){const {familyAnimation:_,...upgraded}=authoredMove(g,3),{familyAnimation:__,...basic}=authoredMove({...g,rank:1},3);assert.notDeepEqual(upgraded,basic,g.id);}
 assert.equal(isActionWeapon({id:'gear_002',kind:'弓'}),false);
});
test('family choreography exists at every real weapon stage and matches hit timing',()=>{
 const animations=JSON.parse(fs.readFileSync('addons/hakkai/ResourcePack/animations/action_families.animation.json','utf8')).animations;
 const hand={...JSON.parse(fs.readFileSync('addons/hakkai/ResourcePack/animations/action_handcrafted.animation.json','utf8')).animations,...JSON.parse(fs.readFileSync('addons/hakkai/ResourcePack/animations/action_handcrafted_series.animation.json','utf8')).animations};
 assert.equal(Object.keys(animations).length,261);const winding={'剣':4,'斧':6,'槍':5,'ハンマー':7,'扇':4};
 const examples=new Set();for(const g of melee)for(let stage=1;stage<=3;stage++){
  const m=authoredMove(g,stage),a=m.handAnimation?hand[`animation.hakkai.${m.handAnimation}`]:animations[`animation.hakkai.${m.familyAnimation}`];assert.ok(a,g.id);
  assert.ok(a.bones.rightarm&&a.bones.rightitem&&a.bones.body,g.id);
  const impact=(m.windup??winding[g.kind])/20;assert.ok(Object.keys(a.bones.rightarm.rotation).some(t=>Number(t)===impact),g.id);
  const last=impact+Math.max(...(m.pulses??[0]))/20;assert.ok(a.animation_length>last,g.id);
  if(stage===3&&g.rank===1)examples.add(JSON.stringify(a.bones));
 }
 assert.ok(examples.size>=8,'patterns are not one pose for every family');
});

test('special weapons have stage one and two tracks synchronized to their gameplay timings',()=>{
 const animations=JSON.parse(fs.readFileSync('addons/hakkai/ResourcePack/animations/action_handcrafted_special.animation.json','utf8')).animations;
 for(const g of [...WARDEN_BLADES,...ULTIMATE_WEAPONS])for(let stage=1;stage<=2;stage++){
  const m=authoredMove(g,stage),a=animations[`animation.hakkai.${m.handAnimation}`];assert.ok(a,g.id);
  assert.ok(a.bones.body&&a.bones.rightarm&&a.bones.rightitem,g.id);
  const first=(m.windup??(g.kind==='斧'?6:4))/20,last=first+Math.max(...(m.pulses??[0]))/20;
  assert.ok(Object.keys(a.bones.rightarm.rotation).some(t=>Number(t)===first),g.id);
  assert.ok(Object.keys(a.bones.rightarm.rotation).some(t=>Math.abs(Number(t)-last)<1e-9),g.id);
  assert.ok(a.animation_length>last,g.id);
 }
});
test('ordinary melee families select distinct geometry and improved tiers',()=>{
 const find=id=>melee.find(g=>g.id===id);
 assert.equal(authoredMove(find('gear_080'),3).shape,'spin');
 assert.equal(authoredMove(find('gear_016'),3).shape,'cross');
 assert.equal(authoredMove(find('gear_037'),3).shape,'thrust');
 assert.deepEqual(authoredMove(find('gear_160'),3).pulses,[0,7]);
 assert.equal(authoredMove(find('gear_181'),3).effect,'slowness');
});
test('always-on action integration retains event-registration fail-safe and has no toggle',()=>{
 const s=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');
 assert.match(s,/enabled:\(\)=>weaponSwingAvailable&&actionHurtAvailable/);
 assert.doesNotMatch(s,/action_prototype/);
 assert.match(s,/if\(actionCombat\?\.controls\(e.player\)\)actionCombat.swing\(e\);else\{weaponTrace\?\.swing/);
});
test('all 95 catalog weapons resolve to 40 ultimate families with progression reach',()=>{
 const weapons=catalog.filter(isTraceWeapon);assert.equal(weapons.length,95);assert.equal(ULTIMATE_FAMILY_COUNT,40);
 const families=new Set();for(const g of weapons){
  const m=authoredUltimate(g);assert.ok(m,g.id);assert.ok(m.name.startsWith('極式'));families.add(`${g.kind}:${g.a}`);
  assert.ok(m.range>=(g.kind==='盾'?4:5)&&m.range<=15);assert.ok(ultimateContains(m,{x:0,y:0,z:0},{x:1,z:0},{x:2,y:0,z:0}),g.id);
  if(g.rank>1)assert.ok(m.range>authoredUltimate(catalog.find(x=>x.id===g.prev)).range,g.id);
 }
 assert.equal(families.size,40);
});
test('ten finisher animations track the action windup, extra hit and recovery',()=>{
 const animations=JSON.parse(fs.readFileSync('addons/hakkai/ResourcePack/animations/action_handcrafted_special.animation.json','utf8')).animations;
 for(const g of [...WARDEN_BLADES,...ULTIMATE_WEAPONS]){
  const m=authoredMove(g,3),a=animations[`animation.hakkai.${m.handAnimation}`];
  const first=m.windup??(g.kind==='斧'?6:4),last=first+Math.max(...(m.pulses??[0]));
  assert.ok(a.bones.rightitem,g.id);assert.ok(Object.keys(a.bones.rightarm.rotation).some(t=>Number(t)===first/20),g.id);
  assert.ok(Object.keys(a.bones.rightarm.rotation).some(t=>Number(t)===last/20),g.id);assert.ok(a.animation_length>last/20,g.id);
 }
});
test('ten authored ultimates and the eight legends have bounded and meaningfully different sectors',()=>{
 assert.equal(AUTHORED_ULTIMATE_IDS.length,18);
 for(const g of [...WARDEN_BLADES,...ULTIMATE_WEAPONS])assert.ok(authoredUltimate(g),g.id);
 const o={x:0,y:0,z:0},v={x:1,z:0},p=(x,z,y=0)=>({x,y,z});
 const wind=authoredUltimate(WARDEN_BLADES[0]),ice=authoredUltimate(WARDEN_BLADES[3]),cloud=authoredUltimate(WARDEN_BLADES[6]);
 assert.equal(ultimateContains(wind,o,v,p(4,2)),true);assert.equal(ultimateContains(ice,o,v,p(4,2)),false);
 assert.equal(ultimateContains(cloud,o,v,p(.8,0)),false);assert.equal(ultimateContains(cloud,o,v,p(-3,0)),true);
 assert.equal(ultimateContains(cloud,o,v,p(2,0,4)),false);assert.equal(ultimateContains(cloud,o,{x:0,z:0},p(2,0)),false);
 const shadow=authoredUltimate(WARDEN_BLADES[5]);
 assert.equal(authoredUltimateBonus(shadow,o,{location:p(2,0),getViewDirection:()=>({x:1,z:0})}),6);
 assert.equal(authoredUltimateBonus(shadow,o,{location:p(2,0),getViewDirection:()=>({x:-1,z:0})}),0);
 assert.equal(authoredUltimateBonus(shadow,o,{location:p(2,0)}),0);
});
function combatFixture(g){
 let item=`hakkai:${g.id}`,visible=true,block=false;const hits=[],effects=[],anim=[];
 const d={id:'realm',isChunkLoaded:()=>true,getEntitiesFromRay:()=>block?[{entity:{id:'cow',typeId:'minecraft:cow',isValid:true,getComponent:()=>({hasTypeFamily:()=>false})},distance:1}]:[],spawnParticle(){}};
 const p={id:'p',typeId:'minecraft:player',isValid:true,dimension:d,selectedSlotIndex:0,location:{x:0,y:0,z:0},getHeadLocation:()=>({x:0,y:1,z:0}),getViewDirection:()=>({x:1,y:0,z:0}),getGameMode:()=> 'survival',getEffect:()=>undefined,addEffect(){},playAnimation:id=>anim.push(id),playSound(){}};
 const enemy=(id,x,z,type='minecraft:zombie')=>({id,typeId:type,isValid:true,dimension:d,location:{x,y:0,z},getHeadLocation(){return {...this.location,y:1};},getComponent:()=>({hasTypeFamily:()=>true}),getEffect:()=>undefined,addEffect:id=>effects.push(id),applyDamage:n=>(hits.push([id,n]),true),applyKnockback(){}});
 const s={s:20,m:10},jobs=[],handTiming={canStart:()=>true,start:(_p,_g,_delay,fn)=>(jobs.push(fn),true)};const ctrl=setupCombatUltimate({system:{currentTick:10},notice(){},visibleFrom:()=>visible,selected:()=>({typeId:item}),handTiming});
 return {p,d,s,ctrl,enemy,hits,effects,anim,impact:()=>jobs.shift()?.(),setItem:x=>item=x,setVisible:x=>visible=x,setBlock:x=>block=x};
}
test('authored ultimate performs the selected actual shape with costs and boss protections',()=>{
 const g=WARDEN_BLADES[3],f=combatFixture(g),front=f.enemy('front',4,0),side=f.enemy('side',4,2),boss=f.enemy('boss',3,0,'hakkai:king_guardian_0');let pushes=0;boss.applyKnockback=()=>pushes++;
 f.d.getEntities=()=>[front,side,boss];assert.equal(f.ctrl.cast(f.p,f.s,g),true);assert.deepEqual(f.hits,[]);f.impact();
 assert.deepEqual(f.hits.map(x=>x[0]),['front','boss']);assert.deepEqual(f.s,{s:0,m:0});assert.deepEqual(f.effects,['slowness']);assert.equal(pushes,0);assert.equal(f.anim[0],'animation.hakkai.hand_special_mirror_ultimate');
});
test('authored ultimate checks equipment, walls, and synchronous swap before applying extra effects or other hits',()=>{
 const g=WARDEN_BLADES[1],f=combatFixture(g),a=f.enemy('one',2,0),b=f.enemy('two',3,0);f.d.getEntities=()=>[a,b];
 f.setBlock(true);assert.equal(f.ctrl.cast(f.p,f.s,g),false);assert.deepEqual(f.s,{s:20,m:10});
 f.setBlock(false);a.applyDamage=()=>{f.hits.push(['one']);f.setItem('minecraft:stone');return true;};
 assert.equal(f.ctrl.cast(f.p,f.s,g),true);assert.deepEqual(f.hits,[]);f.impact();assert.deepEqual(f.hits,[['one']]);assert.deepEqual(f.effects,[]);
 const h=combatFixture(g);h.d.getEntities=()=>[h.enemy('x',2,0)];h.setItem('minecraft:stone');assert.equal(h.ctrl.cast(h.p,h.s,g),false);assert.deepEqual(h.s,{s:20,m:10});
});
