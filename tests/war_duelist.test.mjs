import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {GameMode} from '@minecraft/server';
import {setupWarDuelists,chooseDuelistPattern,duelistPatterns,DUELIST_PATTERNS,GENERAL_PATTERNS,inStrike,duelistDamage,DUELIST_ALLY_TAG,spawnDuelist} from '../addons/hakkai/BehaviorPack/scripts/war_duelist.js';

function fixture({rank=0,arms=0,evading=false,parry=false,tags=[]}={}){
 const jobs=[],anims=[],hits=[],effects=[];
 const system={currentTick:0,runTimeout:(fn,delay)=>jobs.push({fn,at:system.currentTick+delay})};
 const players=[],others=[];
 const d={id:'minecraft:overworld',getPlayers:()=>players,getEntities:()=>[...players,...others],getBlockFromRay:()=>undefined,spawnParticle(){},playSound(){},isChunkLoaded:()=>true,getBlock:()=>({isAir:true})};
 const e={id:'e',typeId:'hakkai:war_duelist',isValid:true,isOnGround:true,dimension:d,location:{x:0,y:64,z:0},nameTag:'',
  getProperty:k=>k==='hakkai:rank'?rank:arms,getComponent:()=>({currentValue:30,effectiveMax:34}),getViewDirection:()=>({x:1,y:0,z:0}),
  playAnimation:a=>anims.push(a),addEffect:(id,n)=>effects.push([id,n]),removeEffect(){},applyImpulse(){},hasTag:t=>tags.includes(t)};
 const p={id:'p',typeId:'minecraft:player',isValid:true,dimension:d,location:{x:2,y:64,z:0},getGameMode:()=>GameMode.Survival,getComponent:()=>({currentValue:20}),
  applyDamage:(n,o)=>{hits.push(['p',n,o.damagingEntity?.id]);return true;},applyKnockback(){},addEffect(){},onScreenDisplay:{setActionBar(){}}};
 players.push(p);
 const ctrl=setupWarDuelists({world:{},system,isEvading:()=>evading,tryParry:()=>parry,random:()=>0});
 ctrl.adopt(e);
 return {e,p,d,others,ctrl,anims,hits,effects,system,
  run(t){while(true){jobs.sort((a,b)=>a.at-b.at);if(!jobs.length||jobs[0].at>t)break;const j=jobs.shift();system.currentTick=j.at;j.fn();}system.currentTick=t;},
  tick(t){this.run(t);ctrl.tick(t);}};
}
test('patterns differ per weapon and rank; generals gain command, five-hit and leap arts',()=>{
 const ids=new Set();for(const arms of [0,1,2,3,4])for(const p of DUELIST_PATTERNS[arms])ids.add(p.id);
 assert.ok(ids.size>=16);
 assert.ok(duelistPatterns(0,2).some(p=>p.id==='general_roar'));assert.ok(!duelistPatterns(0,0).some(p=>p.id==='sword_iai'));
 assert.equal(chooseDuelistPattern(2,0,8,{},0,0).id,'spear_meteor');
 assert.equal(chooseDuelistPattern(2,0,8,{spear_meteor:100},0,0),undefined,'cooldown');
 const rp=['action_arts','war_duelist','action_combat'].map(n=>fs.readFileSync(`addons/hakkai/ResourcePack/animations/${n}.animation.json`,'utf8')).join('');
 for(const arms of [0,1,2,3,4])for(const p of [...DUELIST_PATTERNS[arms],...GENERAL_PATTERNS]){
  assert.ok(rp.includes(`animation.hakkai.${p.pose}"`),p.pose);for(const s of p.steps)if(s.anim)assert.ok(rp.includes(`animation.hakkai.${s.anim}"`),s.anim);
 }
 assert.equal(duelistDamage(2,{damage:2}),38);
 assert.ok(inStrike({shape:'arc',reach:3,cone:.4},{x:0,y:0,z:0},{x:1,z:0},{x:2,y:0,z:0}));
 assert.ok(!inStrike({shape:'arc',reach:3,cone:.4},{x:0,y:0,z:0},{x:1,z:0},{x:-2,y:0,z:0}));
 assert.ok(inStrike({shape:'ring',reach:3},{x:0,y:0,z:0},{x:1,z:0},{x:-2,y:0,z:0}));
});
test('a visible windup precedes the hit; dodging avoids it',()=>{
 const f=fixture();f.tick(20);
 assert.equal(f.anims[0],'animation.hakkai.duelist_windup_sweep');assert.deepEqual(f.hits,[]);
 f.run(29);assert.deepEqual(f.hits,[]);f.run(30);assert.deepEqual(f.hits,[['p',9,'e']]);
 const g=fixture({evading:true});g.tick(20);g.run(80);assert.deepEqual(g.hits,[]);
});
test('a strong hit during the windup interrupts; parry staggers; poise breaks',()=>{
 const f=fixture();f.tick(20);f.ctrl.onHurt({hurtEntity:f.e,damage:8});
 assert.equal(f.ctrl.state('e').mode,'stagger');f.run(60);assert.deepEqual(f.hits,[],'the canceled swing never lands');
 const g=fixture({parry:true});g.tick(20);g.run(30);assert.deepEqual(g.hits,[]);assert.equal(g.ctrl.state('e').mode,'stagger');
 const h=fixture({rank:1});h.ctrl.onHurt({hurtEntity:h.e,damage:20});h.ctrl.onHurt({hurtEntity:h.e,damage:60});assert.equal(h.ctrl.state('e').mode,'stagger');
});
test('only war duelists threaten villagers; wild ones duel players',()=>{
 for(const [tags,expected] of [[[],0],[[DUELIST_ALLY_TAG],1]]){
  const f=fixture({tags});f.p.location={x:30,y:64,z:0};
  const v={id:'v',typeId:'minecraft:villager_v2',isValid:true,dimension:f.d,location:{x:2,y:64,z:0},getComponent:()=>({currentValue:20}),applyDamage:()=>{f.hits.push(['v']);return true;}};
  f.others.push(v);f.tick(20);f.run(60);assert.equal(f.hits.length>0?1:0,expected);
 }
});
test('spawned duelists carry their weapon, rank event and name',()=>{
 const calls=[];const e={setProperty:(k,v)=>calls.push([k,v]),triggerEvent:x=>calls.push(x),addTag:x=>calls.push(x)};
 spawnDuelist({spawnEntity:()=>e},{x:0,y:0,z:0},{arms:3,rank:2,tags:['a']});
 assert.deepEqual(calls,[['hakkai:arms',3],'hakkai:become_general','a']);assert.equal(e.nameTag,'将軍・大槌');
 calls.length=0;spawnDuelist({spawnEntity:()=>e},{x:0,y:0,z:0},{arms:1,rank:1,seed:7});
 assert.deepEqual(calls,[['hakkai:arms',1],'hakkai:become_captain','hakkai_kit_1_7',['hakkai:shield',true]],'装備一式は seed の印で決まり、盾が見える');
 const bp=JSON.parse(fs.readFileSync('addons/hakkai/BehaviorPack/entities/war_duelist.json','utf8'));
 assert.equal(bp['minecraft:entity'].components['minecraft:attack'].damage,0,'script owns every hit');
 const rc=fs.readFileSync('addons/hakkai/ResourcePack/render_controllers/war_duelist.render_controllers.json','utf8');
 for(const w of ['w_sword','w_axe','w_spear','w_hammer','w_fan','w_bow','o_shield','o_flask'])assert.ok(rc.includes(w),w);
 for(const k of ['hakkai:tool','hakkai:shield'])assert.ok(JSON.stringify(bp).includes(k),k);
 const main=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');
 assert.match(main,/setupWarDuelists\(\{world,system,report,isEvading,tryParry:tryScriptParry,findFloor:safeNear,threatened:/);
 assert.match(main,/warDuelists\?\.onHurt/);assert.match(main,/warDuelists\?\.wander\(p,t\)/);
});

// ---- 本物のプレイヤーのような武人：ロール・盾・見切り構え・薬・弓・持ち替え・護符 ----
import {duelistKit,bestArms,patternWindup,DUELIST_STAMINA,COMMON_PATTERNS} from '../addons/hakkai/BehaviorPack/scripts/war_duelist.js';
import {setHint,clearHints} from '../addons/hakkai/BehaviorPack/scripts/combat_hints.js';
function arena({rank=0,arms=0,seed=1,hp=30,max=34,threat=false,broken=false,rnd=()=>0,px=2}={}){
 const jobs=[],anims=[],hits=[],effects=[],props={},arrows=[],sounds=[];
 const system={currentTick:0,run:fn=>jobs.push({fn,at:system.currentTick}),runTimeout:(fn,delay)=>jobs.push({fn,at:system.currentTick+delay})};
 const players=[];
 const stone={isAir:false,isLiquid:false,isWaterlogged:false,typeId:'minecraft:stone'},air={isAir:true};
 const d={id:'minecraft:overworld',getPlayers:()=>players,getEntities:()=>[...players],getBlockFromRay:()=>undefined,spawnParticle(){},playSound:id=>sounds.push(id),isChunkLoaded:()=>true,
  getBlock:l=>l.y<64?stone:air,spawnEntity:(id,at)=>{const a={id:'arrow',at,getComponent:()=>({shoot:v=>arrows.push(v)})};return a;}};
 const health={currentValue:hp,effectiveMax:max,setCurrentValue(v){this.currentValue=v;}};
 const e={id:'e',typeId:'hakkai:war_duelist',isValid:true,isOnGround:true,dimension:d,location:{x:0,y:64,z:0},nameTag:'',
  getProperty:k=>k==='hakkai:rank'?rank:k==='hakkai:arms'?arms:props[k],setProperty:(k,v)=>props[k]=v,getTags:()=>[`hakkai_kit_${arms}_${seed}`],
  getComponent:id=>id==='minecraft:health'?health:undefined,getViewDirection:()=>({x:1,y:0,z:0}),
  playAnimation:a=>anims.push(a),addEffect:(id,n)=>effects.push([id,n]),removeEffect(){},applyImpulse(){},hasTag:()=>false};
 const p={id:'p',typeId:'minecraft:player',isValid:true,isOnGround:true,dimension:d,location:{x:px,y:64,z:0},getGameMode:()=>GameMode.Survival,getComponent:()=>({currentValue:20}),
  applyDamage:(n,o)=>{hits.push(['p',n]);return true;},applyKnockback(){},addEffect(){},onScreenDisplay:{setActionBar(){}}};
 players.push(p);
 const ctrl=setupWarDuelists({world:{},system,random:rnd,threatened:()=>threat,playerBroken:()=>broken});
 ctrl.adopt(e);
 return {e,p,d,ctrl,anims,hits,effects,props,arrows,health,sounds,system,
  run(t){while(true){jobs.sort((a,b)=>a.at-b.at);if(!jobs.length||jobs[0].at>t)break;const j=jobs.shift();system.currentTick=Math.max(system.currentTick,j.at);j.fn();}system.currentTick=t;},
  tick(t){this.run(t);ctrl.tick(t);},s(){return ctrl.state('e');}};
}
test('装備一式と持ち替え：武器2種・弓・盾・薬・投げ物・護符、間合いで武器を選ぶ',()=>{
 const g=duelistKit(0,2,3);assert.deepEqual([...g.arms],[0,4]);assert.equal(g.bow,true);assert.equal(g.shield,true);assert.equal(g.potions,2);assert.equal(g.bombs,2);assert.equal(g.totem,true);
 assert.equal(duelistKit(3,0,1).shield,false,'大槌は両手持ちなので盾なし');assert.equal(duelistKit(0,0,1).totem,false);
 assert.equal(bestArms({arms:[0,2]},6,0),2,'離れたら長物');assert.equal(bestArms({arms:[0,2]},2,2),0,'近づかれたら剣');assert.equal(bestArms({arms:[0,1]},6,0),0,'長物がなければそのまま');
 assert.ok(COMMON_PATTERNS.some(p=>p.id==='jump_slash'));
 const quick=duelistPatterns(0,0).find(p=>(p.traits??[]).includes('quick')),feint=duelistPatterns(0,2).find(p=>(p.traits??[]).includes('feint'));
 assert.ok(quick&&patternWindup(quick)<quick.windup,'早業は構えが短い');assert.ok(feint&&patternWindup(feint)>feint.windup,'溜め外しは構えが長い');
});
test('こちらの振りかぶりを見てロールで避け、ロール中は攻撃がすり抜ける',()=>{
 const f=arena({threat:true});f.tick(20);
 assert.equal(f.s().mode,'roll');assert.ok(f.anims.some(a=>/duelist_roll_(side|back)/.test(a)));
 assert.equal(f.ctrl.evading(f.e,21),true);assert.equal(f.ctrl.evading(f.e,40),false);
 assert.equal(f.s().stamina<DUELIST_STAMINA.max,true,'ロールはスタミナを使う');
 const g=arena({threat:true,broken:true});g.tick(20);assert.notEqual(g.s().mode,'roll','体勢の崩れた相手には避けずに攻める');
});
test('盾：正面の攻撃を防ぐ。重撃・崩しの技では盾が割れて怯む。貫通は盾を抜ける',()=>{
 clearHints();
 const f=arena({rank:1,arms:0,seed:7,threat:true,rnd:()=>.99});f.tick(20);assert.equal(f.s().mode,'shield');assert.equal(f.props['hakkai:shield'],true);
 const src={damagingEntity:f.p};
 assert.equal(f.ctrl.blocks(f.e,src,21),'block');
 setHint('e',{attackerId:'p',traits:['pierce']},22);assert.equal(f.ctrl.blocks(f.e,src,22),false,'貫通');
 setHint('e',{attackerId:'p',traits:['heavy']},23);assert.equal(f.ctrl.blocks(f.e,src,23),'break');f.run(24);assert.equal(f.s().mode,'stagger');
 const back={damagingEntity:{...f.p,location:{x:-3,y:64,z:0}}};const g=arena({rank:1,arms:0,seed:7,threat:true,rnd:()=>.99});g.tick(20);assert.equal(g.ctrl.blocks(g.e,back,21),false,'背後からは防げない');
});
test('見切り構え：打ち込むと受け流して斬り返す（一撃だけ）。重撃なら構えを崩せる',()=>{
 clearHints();
 const stanceOf=()=>duelistPatterns(0,1).find(p=>p.stance);
 assert.ok(stanceOf(),'剣の隊長は見切り構えを持つ');
 const f=arena({rank:1,arms:0,seed:2});
 f.s().ready=Object.fromEntries(duelistPatterns(0,1).filter(p=>!p.stance).map(p=>[p.id,9999]));f.tick(20);
 assert.equal(f.s().stance,true);
 assert.equal(f.ctrl.blocks(f.e,{damagingEntity:f.p},22),'riposte');f.run(200);
 assert.equal(f.hits.length,1,'斬り返しだけが当たり、元の一撃は出ない');assert.ok(f.hits[0][1]>0);
 const g=arena({rank:1,arms:0,seed:2});g.s().ready={...f.s().ready};for(const k of Object.keys(g.s().ready))g.s().ready[k]=9999;
 g.s().ready=Object.fromEntries(duelistPatterns(0,1).filter(p=>!p.stance).map(p=>[p.id,9999]));g.tick(20);
 setHint('e',{attackerId:'p',traits:['guardcrush']},22);assert.equal(g.ctrl.blocks(g.e,{damagingEntity:g.p},22),'break');g.run(23);assert.equal(g.s().mode,'stagger');
});
test('体力が減ると離れて回復薬を飲む。打たれると中断する',()=>{
 const f=arena({hp:8,px:5});f.tick(20);assert.equal(f.s().mode,'drink');assert.equal(f.props['hakkai:tool'],2);
 f.run(60);assert.ok(f.health.currentValue>8);assert.equal(f.props['hakkai:tool'],0);
 const g=arena({hp:8,px:5});g.tick(20);g.ctrl.onHurt({hurtEntity:g.e,damage:4});assert.notEqual(g.s().mode,'drink');g.run(60);assert.equal(g.health.currentValue,8,'飲み終わる前に止められた');
});
test('遠ければ弓に持ち替えて射る。近づくと近接武器に戻す',()=>{
 const f=arena({rank:2,arms:0,seed:3,px:12,rnd:()=>.99});f.tick(20);assert.equal(f.s().mode,'switch');assert.equal(f.props['hakkai:tool'],1);
 f.tick(40);assert.equal(f.s().mode,'bow');f.run(80);assert.equal(f.arrows.length,1);assert.ok(f.arrows[0].x>0);
 f.p.location.x=3;f.tick(100);assert.equal(f.props['hakkai:tool'],0);
});
test('将軍の身代わりの護符：倒れる一撃を1度だけ防ぐ',()=>{
 const f=arena({rank:2,seed:3,hp:5});
 assert.equal(f.ctrl.totem(f.e,3),false,'倒れない一撃では使わない');
 assert.equal(f.ctrl.totem(f.e,9),true);f.run(1);assert.ok(f.health.currentValue>=13);
 assert.equal(f.ctrl.totem(f.e,99),false,'2度目はない');
 const g=arena({rank:0,hp:5});assert.equal(g.ctrl.totem(g.e,9),false,'兵は持たない');
});
