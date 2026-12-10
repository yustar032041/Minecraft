// v8.0.0 伝説の銘品：8本の専用武器（立体モデル・動き・伝説技）と、その入手。
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {LEGEND_WEAPONS,LEGEND_NAMES,LEGEND_ARTS,castLegend,legendArtPower,legendIndex,legendOnHit,legendAmbient} from '../addons/hakkai/BehaviorPack/scripts/legend_weapons.js';
import {rollMei,LEGENDS,LEGEND_KINDS,SOURCES,namedProfile,lordProfile,NAMED_ABILITIES,meiName} from '../addons/hakkai/BehaviorPack/scripts/discovery_core.js';
import {specialHandcraftedCombat} from '../addons/hakkai/BehaviorPack/scripts/combat_handcrafted_special.js';

const BP='addons/hakkai/BehaviorPack',RP='addons/hakkai/ResourcePack';
const json=p=>JSON.parse(readFileSync(p,'utf8'));

test('eight legend weapons, one per realm, named after the v7.3.0 legends',()=>{
 assert.equal(LEGEND_WEAPONS.length,8);
 assert.deepEqual(LEGEND_NAMES,LEGENDS.map(l=>l.name));
 for(const [i,g] of LEGEND_WEAPONS.entries()){
  assert.equal(g.id,`legend_${i}`);assert.equal(legendIndex(g),i);assert.equal(g.kind,LEGEND_KINDS[i]);
  assert.ok(g.skill.includes(LEGEND_ARTS[i].name));
 }
 assert.equal(legendIndex({}),-1);
});

test('every legend has its own item, 3D attachable, geometry, texture, icon and particles',()=>{
 const geo=json(`${RP}/models/entity/legend_weapons.geo.json`),ids=new Set(geo['minecraft:geometry'].map(g=>g.description.identifier));
 const atlas=readFileSync(`${RP}/textures/item_texture.json`,'utf8');
 for(let i=0;i<8;i++){
  const item=json(`${BP}/items/legend_${i}.json`)['minecraft:item'];
  assert.equal(item.description.identifier,`hakkai:legend_${i}`);
  assert.ok(item.components['minecraft:durability']);
  const att=json(`${RP}/attachables/legend_${i}.json`)['minecraft:attachable'].description;
  assert.equal(att.identifier,`hakkai:legend_${i}`);
  for(const g of Object.values(att.geometry))assert.ok(ids.has(g),`geometry ${g}`);
  assert.ok(Object.keys(att.animations??{}).length>=1,'animated aura');
  assert.ok(existsSync(`${RP}/textures/entity/hakkai_legend_${i}.png`));
  assert.ok(existsSync(`${RP}/textures/items/hakkai_legend_${i}.png`));
  assert.ok(atlas.includes(`hakkai_legend_${i}`));
  for(const suffix of ['','_trail'])assert.equal(json(`${RP}/particles/legend_${i}${suffix}.json`).particle_effect.description.identifier,`hakkai:legend_${i}${suffix}`);
 }
});

test('legends have handcrafted combos, skill, charged and ultimate motions',()=>{
 const anim=readFileSync(`${RP}/animations/action_handcrafted_special.animation.json`,'utf8');
 for(const g of LEGEND_WEAPONS){
  const h=specialHandcraftedCombat(g);
  assert.equal(h.key,`legend${g.legend}`);
  assert.ok(h.steps.length>=3);
  for(const a of [h.skillAnimation,h.chargedAnimation,h.ultimateAnimation])assert.ok(anim.includes(`"animation.hakkai.${a}"`),a);
  assert.equal(h.skill.particle,`hakkai:legend_${g.legend}`);
 }
});

test('main.js registers the legends as gear and casts the legend art with the weapon skill',()=>{
 const src=readFileSync(`${BP}/scripts/main.js`,'utf8');
 assert.match(src,/\.\.\.WARDEN_BLADES,\.\.\.LEGEND_WEAPONS\]/);
 assert.match(src,/if\(Number\.isInteger\(g\.legend\)&&valid\(\)&&typeof castLegend!==.undefined.\)try\{castLegend\(p,g,str,/);
 assert.match(src,/legendOnHit\(p,e,g,landed\)/);
 assert.match(src,/legendAmbient\(p,g,system\.currentTick\)/);
});

function arena(count=6){
 const hits=[],timers=[],effects=[];
 const foes=Array.from({length:count},(_,k)=>({id:`f${k}`,typeId:'hakkai:foe_0_0',isValid:true,location:{x:2+k*.5,y:64,z:.3*k},
  addEffect:(id)=>effects.push(id),getViewDirection:()=>({x:1,y:0,z:0}),applyKnockback(){},teleport(){},hasTag:()=>false}));
 const d={id:'hakkai:realm_0',spawnParticle(){},playSound(){},getBlock:()=>({isAir:true}),getEntities:()=>foes};
 const p={id:'p',isValid:true,location:{x:0,y:64,z:0},dimension:d,getViewDirection:()=>({x:1,y:0,z:0}),addEffect:(id)=>effects.push(id),
  teleport(){},applyKnockback(){},playSound(){},getVelocity:()=>({x:0,y:0,z:0}),isOnGround:true,hasTag:()=>false};
 const ctx={hit:(pp,e,dmg)=>{hits.push([e.id,dmg]);return true;},enemies:()=>foes,system:{runTimeout:(fn,t)=>timers.push(fn),currentTick:0},along(){}};
 return {p,foes,ctx,hits,timers,effects,flush(){for(let n=0;n<8&&timers.length;n++){const list=timers.splice(0);for(const fn of list)fn();}}};
}

test('every legend art hurts enemies through main.js hit() and never throws',()=>{
 for(const g of LEGEND_WEAPONS){
  const a=arena();
  assert.equal(castLegend(a.p,g,30,a.ctx),true,g.id);
  a.flush();
  assert.ok(a.hits.length>=1,`${g.id} hit something`);
  for(const [,dmg] of a.hits)assert.ok(dmg>=4&&dmg<=80,`${g.id} damage ${dmg}`);
  assert.doesNotThrow(()=>legendOnHit(a.p,a.foes[0],g,true));
  assert.doesNotThrow(()=>legendAmbient(a.p,g,8));
 }
 assert.equal(castLegend(arena().p,{id:'gear_1'},30,arena().ctx),false);
});

test('legend art power follows the weapon skill strength',()=>{
 for(let i=0;i<8;i++){assert.ok(legendArtPower(i,40)>legendArtPower(i,20));assert.ok(legendArtPower(i,0)>=4);}
});

test('a legend 銘品 is the legend weapon itself, not a renamed catalog item',()=>{
 for(let r=0;r<8;r++){
  const m=rollMei(r,'relic',()=>.999);
  assert.equal(m.rarity,3);assert.equal(m.legend,r);assert.equal(m.gear,`legend_${r}`);
  assert.ok(meiName(m).includes(LEGENDS[r].name));
  assert.equal(m.affixes.length,3);
 }
});

test('balance: named elites hit harder, last longer and have special abilities; ruin lords far more',()=>{
 const sp={id:'foe_3_1',name:'テスト'};
 const early=namedProfile(0,sp,()=>.1),late=namedProfile(7,sp,()=>.1);
 assert.ok(early.boost>=6&&late.boost>=early.boost+10);
 assert.ok(early.strength>=1&&late.strength>=4);
 assert.equal(late.resistance,1);
 assert.equal(early.abilities.length,1);assert.equal(late.abilities.length,2);
 for(const k of late.abilities)assert.ok(NAMED_ABILITIES[k]);
 const lord=lordProfile(7,sp,'刻の地下回廊');
 assert.ok(lord.boost>late.boost&&lord.strength>late.strength);
 assert.deepEqual(lord.abilities,Object.keys(NAMED_ABILITIES));
 assert.ok(lord.name.includes('刻の地下回廊の覇者'));
 assert.ok(SOURCES.lord[3]>SOURCES.relic[3]);
});
