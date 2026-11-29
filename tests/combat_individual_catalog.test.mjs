import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {catalog} from '../Hakkai_v7.1.0/BehaviorPack/scripts/data.js';
import {authoredMove} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_weapon_movesets.js';
import {handcraftedCombat} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_handcrafted.js';
import {authoredUltimate,ultimateContains} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_ultimate_authored.js';
import {CATALOG_ACTION_STYLE_COUNT} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_catalog_action_styles.js';
import {CATALOG_ULTIMATE_STYLE_COUNT} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_catalog_ultimate_styles.js';
import {setupCombatUltimate} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_ultimate.js';
const kinds=['剣','斧','槍','ハンマー','扇'],weapons=catalog.filter(g=>[...kinds,'弓','杖','盾'].includes(g.kind));
const melee=weapons.filter(g=>kinds.includes(g.kind)),byId=new Map(weapons.map(g=>[g.id,g]));
const winding={'剣':4,'斧':6,'槍':5,'ハンマー':7,'扇':4};

test('59 melee weapons have actual selectable, distinct per-item three-stage tracks',()=>{
 const file=JSON.parse(fs.readFileSync('Hakkai_v7.1.0/ResourcePack/animations/action_individual.animation.json','utf8')).animations;
 assert.equal(melee.length,59);assert.equal(CATALOG_ACTION_STYLE_COUNT,25);assert.equal(Object.keys(file).length,177);
 const motion=new Set();
 for(const g of melee)for(let stage=1;stage<=3;stage++){
  const move=authoredMove(g,stage),animation=file[`animation.hakkai.${move.individualAnimation}`];
  assert.equal(move.individualAnimation,`action_weapon_${g.id}_${stage}`);assert.ok(animation,`${g.id}/${stage}`);
  assert.ok(animation.bones.body&&animation.bones.rightarm&&animation.bones.rightitem);
  const times=Object.keys(animation.bones.rightarm.rotation).map(Number),first=(move.windup??winding[g.kind])/20;
  const last=first+Math.max(...(move.pulses??[0]))/20;
  assert.ok(times.some(x=>Math.abs(x-first)<1e-9));assert.ok(times.some(x=>Math.abs(x-last)<1e-9));
  assert.ok(animation.animation_length>last);motion.add(JSON.stringify(animation.bones));
 }
 assert.equal(motion.size,177,'all entries differ in keyframes, even though poses are shared');
});
test('second-stage upgrades change real technique properties, not just names',()=>{
 const first=authoredMove(byId.get('gear_080'),1),upgraded=authoredMove(byId.get('gear_160'),1);assert.equal(first.handAnimation,upgraded.handAnimation,'tiers share authored motion');
 assert.notDeepEqual(authoredUltimate(byId.get('gear_080')),authoredUltimate(byId.get('gear_160')),'tiers retain distinct ultimates');
 const base=authoredMove(byId.get('gear_037'),2),upgrade=authoredMove(byId.get('gear_117'),2);
 assert.equal(base.effect,undefined);assert.ok(upgrade.pulses.length===2);
 for(const g of melee.filter(g=>g.rank>1)){
  const previous=byId.get(g.prev);assert.ok(previous,g.id);
  if(handcraftedCombat(g)&&handcraftedCombat(g)===handcraftedCombat(previous))continue; // Intentional series-level shared moves.
  const a=authoredMove(previous,2),b=authoredMove(g,2);
  const pick=x=>({shape:x.shape,reach:x.reach,pulses:x.pulses??[0],effect:x.effect,push:x.push,backBonus:x.backBonus,power:x.power});
  assert.notDeepEqual(pick(a),pick(b),g.id);
 }
});
test('all 95 ordinary weapons have named bounded ultimate profiles and tiers alter tactics',()=>{
 assert.equal(weapons.length,95);assert.equal(CATALOG_ULTIMATE_STYLE_COUNT,40);
 const names=new Set();
 for(const g of weapons){
  const s=authoredUltimate(g);assert.ok(s,g.id);assert.ok(!names.has(s.name),s.name);names.add(s.name);
  assert.ok(['fan','ring','cross'].includes(s.shape));assert.ok(s.range>=(g.kind==='盾'?4:5)&&s.range<=15);
  assert.ok((s.inner??0)<s.range);if(s.shape!=='ring')assert.ok(s.cone>=-1&&s.cone<=1);
  if(g.rank>1){const prev=authoredUltimate(byId.get(g.prev));
   const mechanics=x=>({shape:x.shape,range:x.range,cone:x.cone,inner:x.inner,angle:x.angle,effect:x.effect,push:x.push,bonus:x.bonus});
   assert.notDeepEqual(mechanics(s),mechanics(prev),g.id);
  }
 }
 assert.equal(names.size,95);
});
test('wind sword I and II use different real target shapes in ultimate cast',()=>{
 const one=authoredUltimate(byId.get('gear_080')),two=authoredUltimate(byId.get('gear_160'));
 const origin={x:0,y:0,z:0},view={x:1,z:0},behind={x:-2,y:0,z:0};
 assert.equal(ultimateContains(one,origin,view,behind),false);assert.equal(ultimateContains(two,origin,view,behind),true);
 function cast(g){
  let hits=0;const d={id:'d',isChunkLoaded:()=>true,getEntitiesFromRay:()=>[],spawnParticle(){}};
  const p={id:'p',typeId:'minecraft:player',isValid:true,dimension:d,selectedSlotIndex:0,location:origin,getHeadLocation:()=>({x:0,y:1,z:0}),getViewDirection:()=>({x:1,y:0,z:0}),getGameMode:()=> 'survival',getEffect:()=>undefined,addEffect(){},playAnimation(){},playSound(){}};
  const target={id:'z',typeId:'minecraft:zombie',isValid:true,dimension:d,location:behind,getHeadLocation:()=>({x:-2,y:1,z:0}),getComponent:()=>({hasTypeFamily:()=>true}),applyDamage:()=>(hits++,true),applyKnockback(){},getEffect:()=>undefined,addEffect(){}};
  d.getEntities=()=>[target];const state={s:20,m:10};const jobs=[],handTiming={canStart:()=>true,start:(_p,_g,_delay,fn)=>(jobs.push(fn),true)};const ctrl=setupCombatUltimate({system:{currentTick:10},notice(){},visibleFrom:()=>true,selected:()=>({typeId:`hakkai:${g.id}`}),handTiming});
  const result=ctrl.cast(p,state,g);assert.equal(hits,0,'hand-authored cast waits for impact');if(jobs.length)jobs.shift()();return {result,hits,state};
 }
 assert.deepEqual(cast(byId.get('gear_080')),{result:false,hits:0,state:{s:20,m:10}});
 assert.deepEqual(cast(byId.get('gear_160')),{result:true,hits:1,state:{s:0,m:0}});
});
