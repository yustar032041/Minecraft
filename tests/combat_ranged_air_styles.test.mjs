// Profile and real attack path checks; these simulate, not render, Bedrock.
import {test} from 'node:test';import assert from 'node:assert/strict';
import {catalog} from '../addons/hakkai/BehaviorPack/scripts/data.js';
import {rangedAirStyle,applyRangedAirEffect} from '../addons/hakkai/BehaviorPack/scripts/combat_ranged_air_styles.js';
import {catalogBowSignature} from '../addons/hakkai/BehaviorPack/scripts/combat_ranged_signatures.js';
import {catalogStaffShieldSignature} from '../addons/hakkai/BehaviorPack/scripts/combat_staff_shield_signatures.js';
import {setupAirStrike} from '../addons/hakkai/BehaviorPack/scripts/combat_air_strike.js';
import {setupWeaponTrace} from '../addons/hakkai/BehaviorPack/scripts/combat_weapon_trace.js';
const weapons=catalog.filter(g=>['弓','杖','盾'].includes(g.kind));
function fixture(g,{x=1,z=0,landed=true}={}){
 const jobs=[],hits=[],effects=[],particles=[],s={s:50},system={currentTick:10,runTimeout:(fn,n)=>jobs.push({fn,at:system.currentTick+n})};let selected=`hakkai:${g.id}`,block=false,loaded=true,friend=false,existing;
 const d={id:'d',isChunkLoaded:()=>loaded,getBlockFromRay:()=>block?{block:{location:{x:0,y:81,z:0}},faceLocation:{x:0,y:0,z:0}}:undefined,spawnParticle:id=>particles.push(id)};
 const p={id:'p',typeId:'minecraft:player',isValid:true,isOnGround:true,isSneaking:false,dimension:d,location:{x:0,y:80,z:0},selectedSlotIndex:0,getVelocity:()=>({x:0,y:-.2,z:0}),getHeadLocation:()=>({x:0,y:81,z:0}),getViewDirection:()=>({x:1,y:0,z:0}),getGameMode:()=> 'survival',getComponent:()=>undefined,playAnimation(){},playSound(){}};
 const e={id:'e',typeId:'minecraft:zombie',isValid:true,dimension:d,location:{x,y:80,z},getHeadLocation(){return {...this.location,y:81}},getComponent:()=>({hasTypeFamily:()=>true}),getEffect:()=>existing,addEffect:(...a)=>effects.push(a),applyDamage:n=>(hits.push(n),landed),applyKnockback(){}};
 const cow={id:'cow',typeId:'minecraft:cow',isValid:true,dimension:d,location:{x:.5,y:80,z:0},getComponent:()=>({hasTypeFamily:()=>false})};
 d.getEntities=()=>[e];d.getEntitiesFromRay=(pos,dir,opts)=>{
  if(friend)return [{entity:cow,distance:.4}];if(g.kind!=='杖')return [];
  const delta=e.location.x-pos.x;return Math.abs(e.location.z-pos.z)<.01&&delta>=0&&delta<=opts.maxDistance?[{entity:e,distance:delta}]:[];
 };
 const gear=new Map([[selected,g]]),sel=()=>({typeId:selected}),air=setupAirStrike({notice(){},visibleFrom:()=>!block}),trace=setupWeaponTrace({system,gear,selected:sel,state:()=>s,visibleFrom:()=>!block,airAttack:(p,s,g,t)=>air.beginSwing(p,s,g,t)});
 const swing=()=>trace.swing({player:p,heldItemStack:{typeId:`hakkai:${g.id}`},swingSource:'Attack'});const advance=t=>{while(true){jobs.sort((a,b)=>a.at-b.at);if(!jobs.length||jobs[0].at>t)break;const j=jobs.shift();system.currentTick=j.at;j.fn();}system.currentTick=t;};
 return {g,system,p,d,e,s,air,trace,swing,advance,hits,effects,particles,swap:()=>selected='minecraft:stick',block:v=>block=v,load:v=>loaded=v,friend:v=>friend=v,effect:v=>existing=v};
}
test('all 36 ranged/shield weapons select 15 bounded, mechanically distinct air styles with shared tiers',()=>{
 assert.equal(weapons.length,36);const seen=new Map();for(const g of weapons){const a=rangedAirStyle(g);assert.ok(a,g.id);assert.ok(a.name);assert.ok(a.range>=.25&&a.range<=2.5);assert.ok(a.widen>=0&&a.widen<=.22);assert.ok(a.bonus>=0&&a.bonus<=3);if(a.effect){assert.ok(['weakness','slowness'].includes(a.effect));assert.ok(a.duration>=15&&a.duration<=30);}const {name,...mechanics}=a;seen.set(g.kind+':'+name,JSON.stringify(mechanics));if(g.prev)assert.equal(a,rangedAirStyle(weapons.find(x=>x.id===g.prev)));assert.equal(rangedAirStyle({...g,modifier:-1}),undefined);}
 assert.equal(seen.size,15);assert.equal(new Set(seen.values()).size,15);assert.equal(rangedAirStyle({kind:'弓',id:'minecraft:bow'}),undefined);
});
test('each paid falling trace uses its own damage and range while ground attacks remain unchanged',()=>{
 for(const g of weapons){const a=rangedAirStyle(g),base=(catalogBowSignature(g)??catalogStaffShieldSignature(g)).trace.range;
  for(const [air,offset,expect] of [[true,-.05,true],[true,.05,false],[false,-.05,true],[false,.05,false]]){
   const distance=base+(air?a.range:0)+offset,f=fixture(g,{x:distance});f.air.tick(f.p,0);f.p.isOnGround=!air;assert.equal(f.swing(),true,g.id);f.advance(100);
   assert.deepEqual(f.hits,expect?[g.damage+(air?a.bonus:0)]:[],`${g.id}/${air}/${offset}`);assert.equal(f.s.s,air?41:50);
  }
 }
});
test('air fan width follows the chosen bow or shield profile rather than a cosmetic-only difference',()=>{
 for(const g of weapons.filter(g=>g.kind!=='杖')){const a=rangedAirStyle(g),base=(catalogBowSignature(g)??catalogStaffShieldSignature(g)).trace,angle=Math.acos(Math.max(.2,base.cone-a.widen));
  for(const [delta,expect] of [[-.03,true],[.03,false]]){const f=fixture(g,{x:2*Math.cos(angle+delta),z:2*Math.sin(angle+delta)});f.air.tick(f.p,0);f.p.isOnGround=false;assert.equal(f.swing(),true);f.advance(14);assert.equal(f.hits.length,expect?1:0,g.id+'/'+delta);}
 }
});
test('statuses only follow accepted hits on eligible enemies, never replacing stronger effects or pinning bosses',()=>{
 for(const g of weapons){const a=rangedAirStyle(g);if(!a.effect)continue;
  for(const mode of ['hit','rejected','strong','boss','friend','unloaded','wall','swap','change_item','move','invalid','new_friend']){
   const f=fixture(g,{landed:mode!=='rejected'});f.air.tick(f.p,0);f.p.isOnGround=false;
   if(mode==='strong')f.effect({amplifier:1,duration:200});if(mode==='boss')f.e.typeId='hakkai:time_warden';if(mode==='friend')f.friend(true);if(mode==='unloaded')f.load(false);if(mode==='wall')f.block(true);
   if(['change_item','move','invalid','new_friend'].includes(mode)){f.e.applyDamage=n=>{f.hits.push(n);if(mode==='change_item')f.swap();if(mode==='move')f.e.location.x=30;if(mode==='invalid')f.e.isValid=false;if(mode==='new_friend')f.friend(true);return true;};}
   assert.equal(f.swing(),true);if(mode==='swap')f.swap();f.advance(20);
   assert.deepEqual(f.effects.map(x=>x[0]),mode==='hit'?[a.effect]:[],g.id+'/'+mode);if(mode==='hit'){assert.equal(f.effects[0][1],a.duration);assert.equal(f.hits[0],g.damage+a.bonus);}
  }
 }
});
test('direct native hits are not given another air damage instance or extra air status',()=>{
 for(const g of weapons){const f=fixture(g);f.air.tick(f.p,0);f.p.isOnGround=false;assert.equal(f.swing(),true);f.trace.record(f.p,f.e,5);f.advance(20);assert.deepEqual(f.hits,[],g.id);assert.deepEqual(f.effects,[],g.id);}
});
test('effect helper refuses invalid and friendly targets and preserves longer equivalent statuses',()=>{
 const g=weapons.find(g=>rangedAirStyle(g).effect),f=fixture(g),a=rangedAirStyle(g);assert.equal(applyRangedAirEffect(f.p,f.e,a,false),false);f.e.isValid=false;assert.equal(applyRangedAirEffect(f.p,f.e,a,true),false);f.e.isValid=true;f.e.typeId='minecraft:cow';f.e.getComponent=()=>({hasTypeFamily:()=>false});assert.equal(applyRangedAirEffect(f.p,f.e,a,true),false);f.e.typeId='minecraft:zombie';f.e.getComponent=()=>({hasTypeFamily:()=>true});f.effect({amplifier:0,duration:a.duration});assert.equal(applyRangedAirEffect(f.p,f.e,a,true),false);assert.deepEqual(f.effects,[]);
});
