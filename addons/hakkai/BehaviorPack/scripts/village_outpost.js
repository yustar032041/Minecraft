import {Difficulty,GameMode} from '@minecraft/server';
import {warPlan} from './village_war.js';
import {safeBuilderGround} from './village_builders.js';
import {settleMissing,isLive} from './war_missing.js';

// One explicitly placed outpost per world. Construction never clears blocks;
// all enemy forces and cleanup have their own tags and a durable battle marker.
const KEY='hakkai:war_outpost_v1',SERIAL='hakkai:war_outpost_serial_v1',TAG='hakkai_war_outpost_enemy';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const coord=p=>p&&['x','y','z'].every(k=>Number.isSafeInteger(p[k])&&Math.abs(p[k])<30000000);
const offsets=()=>{
 const a=[{x:0,y:0,z:0,type:'minecraft:stone_bricks'}];
 for(let x=-3;x<=3;x++)for(let z=-3;z<=3;z++)if((Math.abs(x)===3||Math.abs(z)===3)&&!(x===0&&z===3))a.push({x,y:0,z,type:'minecraft:oak_fence'});
 for(const [x,z] of [[-3,-3],[3,-3],[-3,3],[3,3]])a.push({x,y:1,z,type:'minecraft:oak_fence'});
 a.push({x:0,y:1,z:0,type:'minecraft:oak_log'},{x:0,y:2,z:0,type:'minecraft:oak_log'});return a;
};
const PLAN=offsets(),pos=(c,b)=>({x:c.at.x+b.x,y:c.at.y+b.y,z:c.at.z+b.z});
export function setupVillageOutpost({world,system,getTown,readTown,saveTown,safeNear,otherActive=()=>false,notice=()=>{},report=()=>{}}){
 let fight,spawning=false;
 const tag=id=>`hakkai_outpost_${id}`;
 function load(){
  const raw=world.getDynamicProperty(KEY);if(raw===undefined)return undefined;const c=JSON.parse(String(raw));
  if(c.v!==1||!Number.isSafeInteger(c.id)||c.id<=0||typeof c.dimension!=='string'||!(/^(minecraft:overworld|hakkai:realm_[0-7])$/.test(c.dimension))||!coord(c.at)||!coord(c.bell)||typeof c.townKey!=='string'||!['building','ready','combat','defeated'].includes(c.phase)||!Number.isInteger(c.index)||c.index<0||c.index>PLAN.length||typeof c.pending!=='boolean')throw Error('invalid outpost record');
  if(c.townKey!==`town:${c.dimension}:${c.bell.x}:${c.bell.y}:${c.bell.z}`||dist(c.at,c.bell)<48||dist(c.at,c.bell)>160)throw Error('invalid outpost binding');warPlan(c.faction,1);return c;
 }
 function save(c){world.setDynamicProperty(KEY,c===undefined?undefined:JSON.stringify(c));}
 function register(p,t,faction,floor){
  try{
   if(load()||fight||otherActive()||!p?.isValid||p.dimension.id!==t.d.id||![GameMode.Survival,GameMode.Adventure].includes(p.getGameMode())||!coord(floor)||dist(p.location,floor)>7||dist(floor,t.l)<48||dist(floor,t.l)>159)return 'invalid';
   warPlan(faction,1);const d=p.dimension,at={x:floor.x,y:floor.y+1,z:floor.z};if(dist(at,t.l)<48||dist(at,t.l)>160)return 'invalid';
   for(let x=-4;x<=4;x++)for(let z=-4;z<=4;z++){
    const ground={x:at.x+x,y:at.y-1,z:at.z+z};if(!d.isChunkLoaded(ground))return 'unloaded';if(Math.abs(x)<=3&&Math.abs(z)<=3&&!safeBuilderGround(d.getBlock(ground)))return 'ground';
    for(let y=0;y<=3;y++){const q={x:at.x+x,y:at.y+y,z:at.z+z};if(!d.isChunkLoaded(q))return 'unloaded';if(!d.getBlock(q)?.isAir)return 'blocked';}
   }
   if(d.getEntities({location:at,maxDistance:6}).some(e=>e.isValid&&e.id!==p.id&&Math.abs(e.location.x-at.x)<4&&Math.abs(e.location.z-at.z)<4))return 'occupied';
   const old=world.getDynamicProperty(SERIAL)??0;if(!Number.isSafeInteger(old)||old<0||old>=Number.MAX_SAFE_INTEGER)return 'invalid';
   const id=old+1;world.setDynamicProperty(SERIAL,id);save({v:1,id,dimension:d.id,at,bell:{...t.l},townKey:t.key,faction,phase:'building',index:0,pending:false});return 'ok';
  }catch(err){report('敵拠点登録',err);return 'error';}
 }
 function cleanup(c){const d=world.getDimension(c.dimension);for(const e of d.getEntities({tags:[TAG,tag(c.id)]}))if(e.isValid)e.remove();}
 function recover(){
  const c=load();if(!c||c.phase!=='combat'||fight)return;
  cleanup(c);save({...c,phase:'ready'});
 }
 function clear(){const c=load();if(fight||!c||c.phase==='combat')return false;save(undefined);return true;}
 function nearAnchor(p,at){try{const c=load();return !!(c&&p.dimension.id===c.dimension&&at.x===c.at.x&&at.y===c.at.y&&at.z===c.at.z);}catch{return false;}}
 function start(p){
  try{
   recover();const c=load();if(!c||c.phase!=='ready'||fight||otherActive()||!p?.isValid||p.dimension.id!==c.dimension||dist(p.location,c.at)>12||![GameMode.Survival,GameMode.Adventure].includes(p.getGameMode())||world.getDifficulty()===Difficulty.Peaceful||!world.gameRules.doMobSpawning)return false;
   const d=p.dimension;if(!d.isChunkLoaded(c.at)||d.getBlock(c.at)?.typeId!=='minecraft:stone_bricks')return false;
   // Mark active before spawning: reloading can never yield a free victory.
   save({...c,phase:'combat'});fight={camp:c,d,wave:1,pending:warPlan(c.faction,1).forces[0].slice(0,3),enemies:new Map(),next:system.currentTick+100,deadline:system.currentTick+7200,emptySince:undefined,failures:0};
   tell(fight,'§c敵拠点の守備隊が接近！ 5秒後に第一陣が現れます。');return true;
  }catch(err){report('敵拠点への遠征',err);return false;}
 }
 function tell(f,text){try{for(const p of f.d.getPlayers({location:f.camp.at,maxDistance:48}))if(p.isValid){p.sendMessage(text);notice(p,text,100);}}catch{}}
 function onDeath({deadEntity}){if(fight?.enemies.has(deadEntity?.id))fight.enemies.delete(deadEntity.id);}
 function onLoad(e){try{if(e?.isValid&&e.hasTag(TAG)&&!spawning&&!fight?.enemies.has(e.id))e.remove();}catch(err){report('敵拠点の残敵',err);}}
 function spawn(f,t){
  for(const [x,z] of [[8,0],[-8,0],[0,8],[0,-8],[7,7],[-7,-7]]){
   const q={x:f.camp.at.x+x,y:f.camp.at.y,z:f.camp.at.z+z};if(!f.d.isChunkLoaded(q))continue;const at=safeNear(f.d,q,2);if(!at||!f.d.isChunkLoaded(at)||dist(at,f.camp.at)>18||f.d.getPlayers({location:at,maxDistance:5}).length||f.d.getEntities({families:['villager'],location:at,maxDistance:5}).length)continue;
   let e;try{spawning=true;e=f.d.spawnEntity(f.pending[0],at);if(!e?.isValid)throw Error('invalid enemy');e.addTag(TAG);e.addTag(tag(f.camp.id));if(f.wave===2&&f.pending.length===1)e.nameTag='§c拠点守備隊長';f.enemies.set(e.id,e);f.pending.shift();f.next=t+30;return true;}catch(err){try{if(e?.isValid)e.remove();}catch{}report('拠点守備隊',err);return false;}finally{spawning=false;}
  }return false;
 }
 function end(outcome){if(!fight||fight.outcome)return;fight.outcome=outcome;tell(fight,outcome==='victory'?'§a拠点の守備隊を撃破！':'§e遠征は中断されました');}
 function finish(){
  const f=fight;if(!f?.outcome)return;
  try{
   cleanup(f.camp);const c=load();
   if(c?.id===f.camp.id&&((f.outcome==='victory'&&c.phase==='defeated')||(f.outcome==='interrupted'&&c.phase==='ready'))){fight=undefined;return;}
   if(!c||c.id!==f.camp.id||c.phase!=='combat')throw Error('outpost changed');
   if(f.outcome==='victory'){
    const t=getTown(f.d,c.bell),old=readTown(t);
    if(old.outpostRewardId!==c.id)saveTown(t,{...old,goods:Math.min(200,Math.max(0,old.goods)+15),outpostRewardId:c.id,warSuppressed:{faction:c.faction,until:Math.max(0,world.getAbsoluteTime())+48000}});
   }
   save({...c,phase:f.outcome==='victory'?'defeated':'ready'});fight=undefined;
  }catch(err){report('遠征結果の保存',err);}
 }
 function tick(t){
  try{
   if(fight){
    const f=fight;if(f.outcome){finish();return;}const c=load();
    if(!c||c.id!==f.camp.id||!f.d.isChunkLoaded(c.at)||f.d.getBlock(c.at)?.typeId!=='minecraft:stone_bricks'||world.getDifficulty()===Difficulty.Peaceful||!world.gameRules.doMobSpawning||t>=f.deadline){end('interrupted');return;}
    if(!f.d.getPlayers({location:c.at,maxDistance:80}).some(p=>p.isValid&&[GameMode.Survival,GameMode.Adventure].includes(p.getGameMode()))){f.emptySince??=t;if(t-f.emptySince>=600){end('interrupted');return;}}else f.emptySince=undefined;
    if(settleMissing(world,f,t)){end('interrupted');return;} // 一時的に読み込み外れの敵は30秒待つ
    if(f.pending.length&&f.enemies.size<3&&t>=f.next){if(!spawn(f,t)){f.next=t+40;if(++f.failures>=15)end('interrupted');}else f.failures=0;}
    if(!f.pending.length&&!f.enemies.size){if(f.wave===2){end('victory');return;}f.wave=2;const plan=warPlan(c.faction,1);f.pending=[...plan.forces[1].slice(0,3),plan.forces[2].at(-1)];f.next=t+100;tell(f,'§c守備隊の第二陣が5秒後に接近！');}return;
   }
   const c=load();if(!c)return;if(c.phase==='combat'){recover();return;}if(c.phase!=='building')return;
   const d=world.getDimension(c.dimension);if(!d.isChunkLoaded(c.at)||!d.getPlayers({location:c.at,maxDistance:40}).some(p=>p.isValid))return;
   // Previous placements must remain intact. Never finish a silently altered
   // construction or replace the player's edits in the reserved footprint.
   for(let i=0;i<c.index;i++){const prior=pos(c,PLAN[i]);if(!d.isChunkLoaded(prior)||d.getBlock(prior)?.typeId!==PLAN[i].type)return;}
   if(c.index>=PLAN.length){save({...c,phase:'ready',pending:false});return;}
   const q=PLAN[c.index],at=pos(c,q);if(!d.isChunkLoaded(at))return;const block=d.getBlock(at);if(!block)return;
   if(c.pending&&!block.isAir){if(block.typeId===q.type)save({...c,index:c.index+1,pending:false});return;}
   if(!block.isAir||d.getEntities({location:at,maxDistance:1.5}).some(e=>e.isValid)||d.getPlayers({location:at,maxDistance:1.5}).some(e=>e.isValid))return;
   if(q.y===0){const below={x:at.x,y:at.y-1,z:at.z};if(!d.isChunkLoaded(below)||!safeBuilderGround(d.getBlock(below)))return;}
   save({...c,pending:true});block.setType(q.type);save({...c,index:c.index+1,pending:false});
  }catch(err){report('敵拠点進行',err);if(fight)end('interrupted');}
 }
 return {register,load,clear,nearAnchor,start,tick,onDeath,onLoad,isSpawning:()=>spawning,isEnemy:e=>Boolean(fight?.enemies.has(e?.id)),active:()=>Boolean(fight)};
}
