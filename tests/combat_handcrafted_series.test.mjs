// Simulates the real combat controllers and validates the authored animation
// data. This is not a Bedrock client rendering test.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {catalog} from '../Hakkai_v7.1.0/BehaviorPack/scripts/data.js';
import {handcraftedCombat} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_handcrafted.js';
import {authoredMove} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_weapon_movesets.js';
import {tuneStage} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_weapon_tuning.js';
const tunedMove=(g,s)=>tuneStage(g,s,authoredMove(g,s));
import {authoredUltimate} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_ultimate_authored.js';
import {catalogSignatureSkill,signatureSkillContains,signatureSkillLineClear,showSignatureSkill} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_catalog_signatures.js';
import {setupHandcraftedTiming} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_handcrafted_timing.js';
import {setupActionCombat} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_action.js';
import {setupCombatUltimate} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_ultimate.js';
import {setupCombatGuard} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_guard.js';
import {setupCombatParry} from '../Hakkai_v7.1.0/BehaviorPack/scripts/combat_parry.js';
const pairs=[['001','081','161'],['004','084','164'],['005','085','165'],['007','087','167'],['032','112'],['016','096','176'],['017','097','177'],['020','100','180'],['021','101','181'],['023','103','183'],['048','128'],['033','113'],['036','116'],['037','117'],['039','119'],['064','144'],['049','129'],['052','132'],['053','133'],['055','135'],['065','145'],['068','148'],['069','149'],['071','151'],['080','160']].map(pair=>pair.map(n=>catalog.find(x=>x.id==='gear_'+n)));
const animations={...JSON.parse(fs.readFileSync('Hakkai_v7.1.0/ResourcePack/animations/action_handcrafted.animation.json')).animations,...JSON.parse(fs.readFileSync('Hakkai_v7.1.0/ResourcePack/animations/action_handcrafted_series.animation.json')).animations};
function fixture(g){
 const jobs=[],hits=[],played=[],s={s:100,m:100,cd:new Map()},system={currentTick:0,runTimeout:(f,n)=>jobs.push({f,at:system.currentTick+n})};let held='hakkai:'+g.id;
 const d={id:'world',isChunkLoaded:()=>true,getBlock:()=>({isAir:true}),getBlockFromRay:()=>undefined,getEntitiesFromRay:()=>[],spawnParticle(){}};
 const p={id:'p',typeId:'minecraft:player',isValid:true,isOnGround:true,isSneaking:false,dimension:d,location:{x:0,y:80,z:0},selectedSlotIndex:0,getGameMode:()=> 'survival',getComponent:()=>undefined,getHeadLocation:()=>({x:0,y:81,z:0}),getViewDirection:()=>({x:1,y:0,z:0}),inputInfo:{getMovementVector:()=>({x:0,y:0})},playAnimation:x=>played.push(x),playSound(){},applyImpulse(){},getEffect:()=>undefined,addEffect(){}};
 const enemy={id:'enemy',typeId:'minecraft:zombie',isValid:true,dimension:d,location:{x:2,y:80,z:0},getHeadLocation:()=>({x:2,y:81,z:0}),getViewDirection:()=>({x:1,y:0,z:0}),getComponent:()=>({hasTypeFamily:()=>true}),applyDamage:n=>(hits.push({t:system.currentTick,n}),true),getEffect:()=>undefined,addEffect(){},applyKnockback(){}};d.getEntities=()=>[enemy];
 const selected=()=>({typeId:held}),timing=setupHandcraftedTiming({system,selected,state:()=>s});
 const action=setupActionCombat({system,gear:new Map([['hakkai:'+g.id,g]]),selected,state:()=>s,enabled:()=>true,visibleFrom:()=>true});
 const advance=t=>{while(true){jobs.sort((a,b)=>a.at-b.at);if(!jobs.length||jobs[0].at>t)break;const j=jobs.shift();system.currentTick=j.at;j.f();}system.currentTick=t;};
 return {g,jobs,hits,played,s,system,p,d,enemy,selected,timing,action,advance,swap:()=>held='minecraft:stick',swing:()=>action.swing({player:p,heldItemStack:{typeId:'hakkai:'+g.id},swingSource:'Attack'})};
}
test('twenty-five explicit series share only their tier motion, with distinct clips and impact keys',()=>{
 const sets=new Set();
 for(const [one,...tiers] of pairs){
  const h=handcraftedCombat(one);assert.ok(h,one.id);for(const tier of tiers)assert.equal(handcraftedCombat(tier),h);assert.equal(handcraftedCombat({...one,rank:2}),undefined);assert.equal(handcraftedCombat({...one,modifier:-1}),undefined);
  for(let stage=1;stage<=3;stage++){
   const move=authoredMove(one,stage),clip=animations['animation.hakkai.'+move.handAnimation];for(const tier of tiers)assert.equal(authoredMove(tier,stage).handAnimation,move.handAnimation);assert.ok(clip,one.id);assert.equal(clip.animation_length,move.recovery/20);
   for(const bone of Object.values(clip.bones)){const times=Object.keys(bone.rotation).map(Number);for(const pulse of move.pulses)assert.ok(times.includes((move.windup+pulse)/20),`${one.id}/${stage}/${pulse}`);assert.deepEqual(Object.entries(bone.rotation).find(([t])=>Number(t)===clip.animation_length)?.[1],[0,0,0]);}
   sets.add(JSON.stringify(clip.bones));
  }
  for(const [id,impact] of [[h.airAnimation,4],[h.guardAnimation,3],[h.parryAnimation,4],[h.skillAnimation,h.skillImpact],[h.chargedAnimation,h.chargedImpact],[h.ultimateAnimation,h.ultimateImpact]]){
   const clip=animations['animation.hakkai.'+id];assert.ok(clip,one.id+'/'+id);for(const bone of Object.values(clip.bones)){assert.ok(Object.keys(bone.rotation).map(Number).includes(impact/20));assert.deepEqual(Object.entries(bone.rotation).find(([t])=>Number(t)===clip.animation_length)?.[1],[0,0,0]);}sets.add(JSON.stringify(clip.bones));
  }
 }
 assert.equal(sets.size,225,'no identical motion across the 225 series clips');
});
test('all tiers execute their three combos at the authored pulses',()=>{
 for(const g of pairs.flat()){
  const f=fixture(g);
  for(let stage=1;stage<=3;stage++){
   const m=tunedMove(g,stage),t=f.system.currentTick,before=f.hits.length;assert.equal(f.swing(),true,g.id+'/'+stage);assert.equal(f.played.at(-1),'animation.hakkai.'+m.handAnimation);
   f.advance(t+m.windup-1);assert.equal(f.hits.length,before);f.advance(t+m.windup);assert.equal(f.hits.length,before+1,g.id+'/'+stage);
   for(const [i,pulse] of m.pulses.slice(1).entries()){f.advance(t+m.windup+pulse);assert.equal(f.hits.length,before+i+2,g.id+'/'+stage+'/pulse');}
   f.advance(t+m.recovery);
  }
 }
});
test('all new series skill and crouch skill spend then hit only at their own impact; swapping cancels',()=>{
 const src=fs.readFileSync('Hakkai_v7.1.0/BehaviorPack/scripts/main.js','utf8'),code=src.slice(src.indexOf('function cast(p,g,charged=false){'),src.indexOf('function castElement('));
 for(const g of pairs.flat())for(const charged of [false,true])for(const swap of [false,true]){
  const f=fixture(g),h=handcraftedCombat(g),hits=[];
  const ctx={handcraftedCombat,handTiming:f.timing,actionCombat:f.action,catalogSignatureSkill,signatureSkillContains,signatureSkillLineClear,showSignatureSkill,system:f.system,state:()=>f.s,notice(){},isCreative:()=>false,combatResonance:undefined,num:()=>0,property(){},currentPlace:()=>undefined,world:{getTimeOfDay:()=>0},home:[],aspect:()=>0,enemies:()=>[f.enemy],visibleFrom:()=>true,hit:()=>{hits.push(f.system.currentTick);return true;},combatEffectAllowed:()=>true,effects:Array(20).fill('speed'),ns:'hakkai:',dist:()=>0,along(){}};
  vm.createContext(ctx);vm.runInContext(code,ctx);ctx.cast(f.p,g,charged);assert.equal(f.s.m,100-g.cost-(charged?3:0),g.id);assert.equal(f.played[0],`animation.hakkai.${charged?h.chargedAnimation:h.skillAnimation}`);
  if(swap)f.swap();const delay=charged?h.chargedImpact:h.skillImpact;f.advance(delay-1);assert.deepEqual(hits,[]);f.advance(delay);assert.deepEqual(hits,swap?[]:[delay],g.id);assert.equal(f.s.m,100-g.cost-(charged?3:0));
 }
});
test('all ultimates use the dedicated impact frame and stop on equipment change',()=>{
 for(const g of pairs.flat())for(const swap of [false,true]){
  const f=fixture(g),h=handcraftedCombat(g),ctrl=setupCombatUltimate({system:f.system,notice(){},visibleFrom:()=>true,selected:f.selected,handTiming:f.timing});
  assert.ok(authoredUltimate(g));assert.equal(ctrl.cast(f.p,f.s,g),true,g.id);assert.equal(f.played[0],`animation.hakkai.${h.ultimateAnimation}`);assert.equal(f.s.s,80);assert.equal(f.s.m,90);if(swap)f.swap();
  f.advance(h.ultimateImpact-1);assert.equal(f.hits.length,0);f.advance(h.ultimateImpact);assert.equal(f.hits.length,swap?0:1,g.id);
 }
});
test('each authored series can use its own paid guard and successful parry',()=>{
 for(const g of pairs.flat()){
  const f=fixture(g),h=handcraftedCombat(g);f.p.isSneaking=true;
  const guard=setupCombatGuard({notice(){}});let success=0;const parry=setupCombatParry({guard,onSuccess:()=>success++});
  assert.equal(guard.tick(f.p,g,f.s,1),true,g.id);assert.equal(guard.isActive(f.p,g,1),true,g.id);assert.equal(f.played[0],`animation.hakkai.${h.guardAnimation}`);parry.tick(f.p,g,f.s,1);
  f.p.isSneaking=false;parry.tick(f.p,g,f.s,2);assert.equal(parry.tryHit(f.p,g,f.s,{cause:'entityAttack',damagingEntity:f.enemy},3),true,g.id);parry.flush(4);assert.equal(success,1,g.id);
 }
});
test('later pulses and airborne impacts cannot survive a weapon swap',()=>{
 for(const g of pairs.flat()){
  const f=fixture(g);f.action.tick(f.p);f.p.isOnGround=false;f.p.getVelocity=()=>({y:-.3});assert.equal(f.swing(),true,g.id);assert.equal(f.played[0],`animation.hakkai.${handcraftedCombat(g).airAnimation}`);f.swap();f.advance(4);assert.equal(f.hits.length,0,g.id+' air');
  const two=authoredMove(g,3);if(two.pulses.length<2)continue;
  const k=fixture(g);for(let stage=1;stage<=2;stage++){const m=tunedMove(g,stage);assert.equal(k.swing(),true);k.advance(k.system.currentTick+m.recovery);}
  const start=k.system.currentTick;assert.equal(k.swing(),true);k.advance(start+two.windup);const before=k.hits.length;k.swap();k.advance(start+two.windup+two.pulses[1]);assert.equal(k.hits.length,before,g.id+' second pulse');
 }
});
test('guard eligibility is expanded only for the authored hammer and fan series',()=>{
 for(const [id,expected] of [['gear_004',true],['gear_084',true],['gear_007',true],['gear_087',true],['gear_020',true],['gear_023',true],['gear_036',true],['gear_039',true],['gear_052',true],['gear_055',true],['gear_068',true],['gear_071',true]]){
  const g=catalog.find(x=>x.id===id),f=fixture(g),guard=setupCombatGuard({notice(){}});f.p.isSneaking=true;assert.equal(guard.tick(f.p,g,f.s,1),expected,id);assert.equal(guard.isActive(f.p,g,1),expected,id);
 }
});
test('new series use deliberate three-step paths identically on both tiers',()=>{
 const cases=[
  [['017','097'],['left','right','back']],
  [['020','100'],['forward','left','right']],
  [['021','101'],['back','right','forward']],
  [['023','103'],['right','left','back']],
  [['048','128'],['forward','right','left']],
  [['033','113'],['forward','left','forward']],
  [['036','116'],['forward','back','forward']],
  [['037','117'],['forward','back','forward']],
  [['039','119'],['left','right','back']],
  [['064','144'],['forward','left','forward']],
  [['049','129'],['right','left','back']],
  [['052','132'],['forward','back','forward']],
  [['053','133'],['back','left','forward']],
  [['055','135'],['forward','right','left']],
  [['065','145'],['forward','right','forward']],
  [['068','148'],['forward','back','forward']],
  [['069','149'],['back','right','left']],
  [['071','151'],['left','right','back']],
  [['080','160'],['forward','right','left']]
 ];
 const unit={forward:[1,0],back:[-1,0],left:[0,-1],right:[0,1]};
 for(const [ids,dirs] of cases)for(const id of ids){
  const g=catalog.find(x=>x.id==='gear_'+id),f=fixture(g),impulses=[];f.p.applyImpulse=v=>impulses.push(v);
  f.d.getBlockFromRay=({x,z})=>({block:{location:{x:Math.floor(x),y:79,z:Math.floor(z)}},face:'Up',faceLocation:{y:1}});
  for(let stage=1;stage<=3;stage++){
   const m=tunedMove(g,stage);assert.equal(m.stepDirection,dirs[stage-1]);assert.equal(f.swing(),true,`${id}/${stage}`);const v=impulses.at(-1),[dx,dz]=unit[dirs[stage-1]];
   assert.ok(Math.abs(v.x-dx*m.move)<1e-9);assert.ok(Math.abs(v.z-dz*m.move)<1e-9);assert.equal(v.y,m.hop??0);f.advance(f.system.currentTick+m.recovery);
  }
 }
});
test('manual direction overrides an authored path; unsupported terrain blocks the impulse',()=>{
 for(const id of ['017','020','021','023','048','033','036','037','039','064','049','052','053','055','065','068','069','071','080']){
  const g=catalog.find(x=>x.id==='gear_'+id),f=fixture(g),impulses=[];f.p.applyImpulse=v=>impulses.push(v);f.p.inputInfo={getMovementVector:()=>({x:0,y:-1})};
  f.d.getBlockFromRay=({x,z})=>({block:{location:{x:Math.floor(x),y:79,z:Math.floor(z)}},face:'Up',faceLocation:{y:1}});
  assert.equal(f.swing(),true,id);assert.ok(impulses[0].x<0,id+' manual back');assert.ok(Math.abs(impulses[0].z)<1e-9);
  const k=fixture(g),stopped=[];k.p.applyImpulse=v=>stopped.push(v);k.d.isChunkLoaded=()=>false;assert.equal(k.swing(),true);assert.deepEqual(stopped,[],id+' unloaded');
  const edge=fixture(g),atEdge=[];edge.p.applyImpulse=v=>atEdge.push(v);edge.d.getBlockFromRay=()=>undefined;assert.equal(edge.swing(),true);assert.deepEqual(atEdge,[],id+' unsupported');
 }
});
test('new series attacks fail closed when the path becomes unloaded or a friend enters it',()=>{
 for(const id of ['017','097','020','100','021','101','023','103','048','128','033','113','036','116','037','117','039','119','064','144','049','129','052','132','053','133','055','135','065','145','068','148','069','149','071','151','080','160'])for(const mode of ['friend','unloaded']){
  const g=catalog.find(x=>x.id==='gear_'+id),f=fixture(g),m=authoredMove(g,1);assert.equal(f.swing(),true,id);
  if(mode==='unloaded')f.d.isChunkLoaded=()=>false;
  else f.d.getEntitiesFromRay=()=>[{entity:{id:'friend',typeId:'minecraft:cow',isValid:true,getComponent:()=>({hasTypeFamily:()=>false})},distance:1}];
  f.advance(m.windup);assert.deepEqual(f.hits,[],id+' '+mode);
 }
});
test('launched combo hops keep their next stages while falling; a blocked hop does not',()=>{
 for(const id of ['036','116','064','144']){
  const g=catalog.find(x=>x.id==='gear_'+id),f=fixture(g),impulses=[];f.p.applyImpulse=v=>impulses.push(v);f.d.getBlockFromRay=({x,z})=>({block:{location:{x:Math.floor(x),y:79,z:Math.floor(z)}},face:'Up',faceLocation:{y:1}});f.action.tick(f.p);
  assert.equal(f.swing(),true,id);assert.ok(impulses[0].y>0);f.advance(tunedMove(g,1).recovery);f.p.isOnGround=false;f.p.getVelocity=()=>({y:-.1});
  assert.equal(f.swing(),true,id);assert.equal(f.played.at(-1),`animation.hakkai.${authoredMove(g,2).handAnimation}`);f.advance(f.system.currentTick+tunedMove(g,2).recovery);
  assert.equal(f.swing(),true,id);assert.equal(f.played.at(-1),`animation.hakkai.${authoredMove(g,3).handAnimation}`);
  const blocked=fixture(g);blocked.action.tick(blocked.p);blocked.d.isChunkLoaded=()=>false;assert.equal(blocked.swing(),true);blocked.advance(tunedMove(g,1).recovery);blocked.p.isOnGround=false;blocked.p.getVelocity=()=>({y:-.1});assert.equal(blocked.swing(),true);assert.equal(blocked.played.at(-1),`animation.hakkai.${handcraftedCombat(g).airAnimation}`,id+' blocked hop uses ordinary aerial');
 }
});
test('hopping chain requires the same weapon and does not survive invalidation',()=>{
 for(const interrupt of ['swap','invalidate','late']){
  const g=catalog.find(x=>x.id==='gear_036'),f=fixture(g);f.d.getBlockFromRay=({x,z})=>({block:{location:{x:Math.floor(x),y:79,z:Math.floor(z)}},face:'Up',faceLocation:{y:1}});f.action.tick(f.p);assert.equal(f.swing(),true);
  if(interrupt==='invalidate')f.action.invalidate(f.p.id);
  f.advance(tunedMove(g,1).recovery+(interrupt==='late'?11:0));f.p.isOnGround=false;f.p.getVelocity=()=>({y:-.1});
  if(interrupt==='swap'){f.swap();assert.equal(f.swing(),false);continue;}
  assert.equal(f.swing(),true);const expected=interrupt==='invalidate'?authoredMove(g,1).handAnimation:handcraftedCombat(g).airAnimation;assert.equal(f.played.at(-1),`animation.hakkai.${expected}`,interrupt);
 }
});
test('a thrust-to-ring or thrust-to-cleave finisher changes the actual hit region on its second impact',()=>{
 for(const [id,lastShape] of [['053','ring'],['133','ring'],['055','ring'],['135','ring'],['065','cleave'],['145','cleave'],['068','ring'],['148','ring'],['069','cleave'],['149','cleave']])for(const blocked of [false,true]){
  const g=catalog.find(x=>x.id==='gear_'+id),f=fixture(g),hits=[];
  f.d.getEntities=()=>[];for(let stage=1;stage<=2;stage++){assert.equal(f.swing(),true);f.advance(f.system.currentTick+tunedMove(g,stage).recovery);}
  const make=(id,x,z)=>({id,typeId:'minecraft:zombie',isValid:true,dimension:f.d,location:{x,y:80,z},getHeadLocation(){return {...this.location,y:81}},getComponent:()=>({hasTypeFamily:()=>true}),applyDamage:()=>{hits.push(id);return true;},getEffect:()=>undefined,addEffect(){},applyKnockback(){}});
  const front=make('front',4,0),back=make('back',-3,0),inside=make('inside',.5,0),side=make('side',0,-3);f.d.getEntities=()=>[front,back,inside,side];
  const m=authoredMove(g,3),t=f.system.currentTick;assert.deepEqual(m.pulseGeometry.map(x=>x.shape),['thrust',lastShape]);assert.equal(f.swing(),true);f.advance(t+m.windup);
  assert.ok(hits.includes('front'));assert.ok(!hits.includes('back'));assert.ok(!hits.includes('side'));hits.length=0;
  if(blocked)f.d.getEntitiesFromRay=()=>[{entity:{id:'cow',typeId:'minecraft:cow',isValid:true,getComponent:()=>({hasTypeFamily:()=>false})},distance:.5}];
  f.advance(t+m.windup+m.pulses[1]);
  if(blocked)assert.deepEqual(hits,[]);else if(lastShape==='ring'){assert.ok(hits.includes('back'),id+' ring behind');assert.ok(hits.includes('side'));assert.ok(!hits.includes('inside'),id+' ring inner gap');}
  else {assert.ok(hits.includes('side'),id+' swept side');assert.ok(!hits.includes('back'),id+' cleave excludes behind');}
 }
});
test('snow fan switches from an outer circle to a directional close sweep',()=>{
 for(const id of ['071','151'])for(const blocked of [false,true]){
  const g=catalog.find(x=>x.id==='gear_'+id),f=fixture(g),hits=[];f.d.getEntities=()=>[];
  for(let stage=1;stage<=2;stage++){assert.equal(f.swing(),true);f.advance(f.system.currentTick+tunedMove(g,stage).recovery);}
  const make=(id,x,z)=>({id,typeId:'minecraft:zombie',isValid:true,dimension:f.d,location:{x,y:80,z},getHeadLocation(){return {...this.location,y:81}},getComponent:()=>({hasTypeFamily:()=>true}),applyDamage:()=>{hits.push(id);return true;},getEffect:()=>undefined,addEffect(){},applyKnockback(){}});
  f.d.getEntities=()=>[make('front',3,0),make('back',-3,0),make('inner',.5,0),make('right',0,3),make('left',0,-3)];const m=authoredMove(g,3),t=f.system.currentTick;
  assert.equal(f.swing(),true);f.advance(t+m.windup);assert.ok(hits.includes('back'));assert.ok(hits.includes('right'));assert.ok(!hits.includes('inner'));hits.length=0;
  if(blocked)f.d.isChunkLoaded=()=>false;f.advance(t+m.windup+8);
  if(blocked)assert.deepEqual(hits,[]);else {assert.ok(hits.includes('front'));assert.ok(hits.includes('right'));assert.ok(hits.includes('inner'));assert.ok(!hits.includes('back'));assert.ok(!hits.includes('left'));}
 }
});
test('every ordinary melee catalog tier has an exact-match authored series',()=>{
 const melee=catalog.filter(g=>['剣','斧','ハンマー','槍','扇'].includes(g.kind));
 assert.equal(melee.length,59);assert.deepEqual(new Set(pairs.flat().map(g=>g.id)),new Set(melee.map(g=>g.id)));
 for(const g of melee){const h=handcraftedCombat(g);assert.ok(h,g.id);assert.equal(handcraftedCombat({...g,id:'gear_999'}),undefined,g.id);assert.equal(handcraftedCombat({...g,modifier:-1}),undefined,g.id);}
 for(const kind of ['ハンマー','扇']){
  const g={...melee.find(x=>x.kind===kind),id:'gear_999'},f=fixture(g),guard=setupCombatGuard({notice(){}});f.p.isSneaking=true;assert.equal(guard.tick(f.p,g,f.s,1),false,'unknown weapons do not gain authored guard');
 }
});
