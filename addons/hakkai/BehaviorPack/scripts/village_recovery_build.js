import {GameMode} from '@minecraft/server';
import {readRecoveryProject} from './village_recovery_project.js';

// A small, deterministic, one-time project build. The deposited items have
// already been consumed: this is a project benefit, not a material refund.
const ground=new Set(['minecraft:grass_block','minecraft:dirt','minecraft:coarse_dirt','minecraft:stone','minecraft:cobblestone','minecraft:oak_planks']);
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const solid=b=>Boolean(b&&ground.has(b.typeId)&&!b.isLiquid&&!b.isWaterlogged);
const coord=a=>a&&['x','y','z'].every(k=>Number.isSafeInteger(a[k])&&Math.abs(a[k])<30000000);
export function recoveryBlueprint(kind,version=2){
 if(![1,2].includes(version))throw Error('invalid blueprint version');
 if(!['shelter','farm','lighting'].includes(kind))throw Error('invalid recovery kind');
 const blocks=[];
 for(let x=0;x<5;x++)for(let z=0;z<5;z++)blocks.push({x,y:1,z,type:kind==='shelter'?'minecraft:oak_planks':'minecraft:cobblestone'});
 if(kind==='shelter'){
  for(let y=2;y<=3;y++)for(let x=0;x<5;x++)for(let z=0;z<5;z++)if((x===0||x===4||z===0||z===4)&&!(z===0&&x===2))blocks.push({x,y,z,type:y===3&&((x===0||x===4)&&z===2)?'minecraft:glass':'minecraft:oak_planks'});
  for(let x=0;x<5;x++)for(let z=0;z<5;z++)blocks.push({x,y:4,z,type:version===2&&x===2&&z===2?'minecraft:glowstone':'minecraft:oak_planks'});
 }else if(kind==='farm'){
  // Raised empty beds, not farmland/crops: no fluid or block states to overwrite.
  for(let x=1;x<4;x++)for(let z=1;z<4;z++)blocks.push({x,y:2,z,type:'minecraft:dirt'});
  if(version===2)for(const [x,z] of [[0,0],[0,4],[4,0],[4,4]])for(let y=2;y<=3;y++)blocks.push({x,y,z,type:y===3?'minecraft:glowstone':'minecraft:cobblestone'});
 }else{
  for(const [x,z] of [[0,0],[0,4],[4,0],[4,4]])for(let y=2;y<=4;y++)blocks.push({x,y,z,type:y===4?'minecraft:glass':'minecraft:cobblestone'});
  for(let y=2;y<=4;y++)blocks.push({x:2,y,z:2,type:y===4?(version===2?'minecraft:glowstone':'minecraft:glass'):'minecraft:cobblestone'});
 }
 return blocks;
}
// Only actual village-war casualties count. The last ten battle results are
// retained by village_war; reject conflicting/corrupt copies rather than
// guessing, and never infer deaths from the present population.
export function recoveryResidentLimit(data,project){
 if(!project||project.state!=='complete'||!Number.isSafeInteger(project.battleId)||project.battleId<1)return 0;
 const h=data.warHistory;if(h!==undefined&&(!Array.isArray(h)||h.length>10))return 0;
 const matches=[data.warLast,...(h??[])].filter(x=>x?.id===project.battleId);
 if(!matches.length||matches.some(x=>x.outcome!==project.outcome||!Number.isSafeInteger(x.losses)||x.losses<0||x.losses!==matches[0].losses))return 0;
 return Math.min(2,matches[0].losses);
}
export function setupRecoveryBuild({world,read,save,busy=()=>false,report=()=>{}}){
 const raw=t=>world.getDynamicProperty('hakkai:'+t.key);
 const live=t=>!busy()&&read(t).warBattle===undefined&&t.d.isChunkLoaded(t.l)&&['minecraft:bell','hakkai:town_bell'].includes(t.d.getBlock(t.l)?.typeId);
 const allowed=(p,t)=>p?.isValid&&p.typeId==='minecraft:player'&&[GameMode.Survival,GameMode.Adventure].includes(p.getGameMode())&&p.dimension.id===t.d.id&&dist(p.location,t.l)<24;
 function state(data,t){
  const s=data.lifeRecoveryBuild;if(s===undefined)return;
  if(!s||![1,2].includes(s.v)||!Number.isSafeInteger(s.battleId)||s.battleId<1||!coord(s.at)||dist(s.at,t.l)>20||!['shelter','farm','lighting'].includes(s.kind)||!Number.isInteger(s.index)||s.index<0||s.index>recoveryBlueprint(s.kind,s.v).length||!Number.isInteger(s.residentLimit)||s.residentLimit<0||s.residentLimit>2||!Number.isInteger(s.residentUsed)||s.residentUsed<0||s.residentUsed>s.residentLimit||typeof s.enabled!=='boolean')throw Error('invalid recovery construction');
  if(s.abandoned!==undefined&&typeof s.abandoned!=='boolean'||s.abandoned&&(s.enabled||s.pending!==undefined))throw Error('invalid construction abandonment');
  if(s.pending!==undefined&&(!Number.isInteger(s.pending)||s.pending!==s.index||s.pending>=recoveryBlueprint(s.kind,s.v).length||s.enabled))throw Error('invalid construction intent');
  if(s.repair!==undefined&&(!s.repair||!Number.isInteger(s.repair.index)||s.repair.index<0||s.repair.index>=recoveryBlueprint(s.kind,s.v).length||s.index!==recoveryBlueprint(s.kind,s.v).length||s.pending!==undefined||s.abandoned))throw Error('invalid repair intent');
  return s;
 }
 const write=(t,old,expected,next)=>{
  if(raw(t)!==expected||JSON.stringify(read(t))!==JSON.stringify(old)||!live(t))throw Error('construction context changed');
  const json=JSON.stringify(next);save(t,next);
  if(raw(t)!==json||JSON.stringify(read(t))!==json||!live(t))throw Error('construction save uncertain');
 };
 // Return only the first obstruction, without loading chunks or modifying them.
 // Completed gardens may be tilled and planted by players; growth and moisture
 // states are deliberately not part of the durable structure snapshot.
 function areaIssue(d,at,blue,index,garden=false){
  const built=new Map(blue.slice(0,index).map(b=>[`${b.x},${b.y},${b.z}`,b.type]));
  for(let x=0;x<5;x++)for(let z=0;z<5;z++){
   const floor={x:at.x+x,y:at.y,z:at.z+z};
   if(!d.isChunkLoaded(floor))return {code:'unloaded',at:floor};
   if(!solid(d.getBlock(floor)))return {code:'floor',at:floor};
   for(let y=1;y<=4;y++){
    const pos={x:floor.x,y:at.y+y,z:floor.z};if(!d.isChunkLoaded(pos))return {code:'unloaded',at:pos};
    const b=d.getBlock(pos),expected=built.get(`${x},${y},${z}`);
    if(!b)return {code:'unloaded',at:pos};
    const bed=garden&&x>=1&&x<=3&&z>=1&&z<=3;
    if(bed&&y===2&&expected==='minecraft:dirt'&&b.typeId==='minecraft:farmland')continue;
    if(bed&&y===3&&!expected&&(b.isAir||['minecraft:wheat','minecraft:carrots','minecraft:potatoes','minecraft:beetroot'].includes(b.typeId)))continue;
    if(expected?b.typeId!==expected:!b.isAir)return {code:expected?'modified':'occupied_block',at:pos,expected:expected??'minecraft:air',actual:b.typeId};
   }
  }
 }
 const clearArea=(d,at,blue,index,garden=false)=>!areaIssue(d,at,blue,index,garden);
 function safe(t,at){
  const center={x:at.x+2.5,y:at.y+2,z:at.z+2.5};
  return !t.d.getEntities({families:['monster'],location:t.l,maxDistance:28}).some(e=>e.isValid)&&!t.d.getEntities({families:['monster'],location:center,maxDistance:28}).some(e=>e.isValid)&&!t.d.getEntities({location:center,maxDistance:5}).some(e=>e.isValid)&&!t.d.getPlayers({location:center,maxDistance:5}).some(e=>e.isValid);
 }
 function inspect(t){
  try{
   const data=read(t),s=state(data,t);if(!s)return {state:'missing'};
   const blue=recoveryBlueprint(s.kind,s.v),result={state:s.abandoned?'abandoned':s.pending!==undefined?'pending':s.index===blue.length?'complete':s.enabled?'building':'paused',index:s.index,total:blue.length,at:{...s.at},kind:s.kind,version:s.v,battleId:s.battleId,residentUsed:s.residentUsed,residentLimit:s.residentLimit,repairPending:s.repair?.index,issues:[]};
   // A bounded view of loaded nearby villagers, not a population census.
   result.nearbyVillagers=t.d.getEntities({families:['villager'],location:t.l,maxDistance:23,closest:65}).filter(e=>e.isValid&&['minecraft:villager','minecraft:villager_v2'].includes(e.typeId)).length;
   if(s.index<blue.length){const b=blue[s.index];result.next={x:s.at.x+b.x,y:s.at.y+b.y,z:s.at.z+b.z,type:b.type};}
   if(busy()||data.warBattle!==undefined)result.issues.push({code:'battle'});
   if(!t.d.isChunkLoaded(t.l))result.issues.push({code:'bell_unloaded'});
   else if(!['minecraft:bell','hakkai:town_bell'].includes(t.d.getBlock(t.l)?.typeId))result.issues.push({code:'bell_missing'});
   if(!t.d.getPlayers({location:t.l,maxDistance:32}).some(p=>p.isValid))result.issues.push({code:'unattended'});
   const center={x:s.at.x+2.5,y:s.at.y+2,z:s.at.z+2.5};
   if(t.d.getEntities({families:['monster'],location:t.l,maxDistance:28}).some(e=>e.isValid)||t.d.getEntities({families:['monster'],location:center,maxDistance:28}).some(e=>e.isValid))result.issues.push({code:'monster'});
   if(t.d.getEntities({location:center,maxDistance:5}).some(e=>e.isValid)||t.d.getPlayers({location:center,maxDistance:5}).some(e=>e.isValid))result.issues.push({code:'entities'});
   let index=s.index;
   if(s.pending!==undefined){const b=blue[s.index],pos={x:s.at.x+b.x,y:s.at.y+b.y,z:s.at.z+b.z};if(t.d.isChunkLoaded(pos)&&t.d.getBlock(pos)?.typeId===b.type)index++;}
   const issue=areaIssue(t.d,s.at,blue,index,s.kind==='farm'&&s.index===blue.length);if(issue)result.issues.push(issue);
   return result;
  }catch(e){report('復興建設点検',e);return {state:'error',issues:[{code:'error'}]};}
 }
 function register(p,t,at,expected){
  try{
   if(!coord(at)||dist(at,t.l)>20||!allowed(p,t)||dist(p.location,at)>7||!live(t)||raw(t)!==expected)return 'changed';
   const data=read(t),project=readRecoveryProject(data),old=state(data,t);
   if(!project||project.state!=='complete'||old?.battleId===project.battleId||old?.repair!==undefined||old&&!old.abandoned&&old.index<recoveryBlueprint(old.kind,old.v).length)return 'project';
   const blue=recoveryBlueprint(project.kind);if(!clearArea(t.d,at,blue,0)||!safe(t,at))return 'blocked';
   const limit=recoveryResidentLimit(data,project);
   const next={...data,lifeRecoveryBuild:{v:2,battleId:project.battleId,kind:project.kind,at:{...at},index:0,enabled:true,residentLimit:limit,residentUsed:0}};
   write(t,data,expected,next);return 'ok';
  }catch(e){report('復興建設登録',e);return 'error';}
 }
 function tick(t){
  try{
   if(!live(t))return 'busy';const data=read(t),s=state(data,t);if(!s?.enabled)return 'disabled';
   const blue=recoveryBlueprint(s.kind,s.v);if(s.index>=blue.length)return 'complete';
   if(!t.d.getPlayers({location:t.l,maxDistance:32}).some(p=>p.isValid)||!safe(t,s.at)||!clearArea(t.d,s.at,blue,s.index))return 'blocked';
   const b=blue[s.index],pos={x:s.at.x+b.x,y:s.at.y+b.y,z:s.at.z+b.z},expected=raw(t);
   // Persist the next index first. An interrupted write is resolved only if the
   // pending cell is still air or the exact expected block; never overwrite.
   const next={...data,lifeRecoveryBuild:{...s,enabled:false,pending:s.index}};write(t,data,expected,next);
   if(!live(t)||!safe(t,s.at)||!clearArea(t.d,s.at,blue,s.index)||raw(t)!==JSON.stringify(next))return 'pending';
   t.d.getBlock(pos).setType(b.type);
   if(!live(t)||raw(t)!==JSON.stringify(next)||t.d.getBlock(pos)?.typeId!==b.type)return 'pending';
   const done={...next,lifeRecoveryBuild:{...next.lifeRecoveryBuild,index:s.index+1,pending:undefined,enabled:true}};
   write(t,next,JSON.stringify(next),done);return 'placed';
  }catch(e){report('復興建設',e);return 'error';}
 }
 function resume(p,t,expected){
  try{
   if(!allowed(p,t)||!live(t)||raw(t)!==expected)return 'blocked';const data=read(t),s=state(data,t);if(!s)return 'missing';if(s.abandoned)return 'blocked';const blue=recoveryBlueprint(s.kind,s.v),i=s.pending;
   if(i!==undefined){
    if(i!==s.index||i>=blue.length)throw Error('invalid pending construction');
    const b=blue[i],pos={x:s.at.x+b.x,y:s.at.y+b.y,z:s.at.z+b.z};if(!t.d.isChunkLoaded(pos))return 'blocked';
    const cell=t.d.getBlock(pos);if(!cell?.isAir&&cell?.typeId!==b.type)return 'blocked';
    // If already placed, validate the whole structure with this cell included.
    const index=cell.isAir?i:i+1;if(!clearArea(t.d,s.at,blue,index)||!safe(t,s.at))return 'blocked';
    const next={...data,lifeRecoveryBuild:{...s,index,pending:undefined,enabled:true}};write(t,data,raw(t),next);return 'ok';
   }
   write(t,data,raw(t),{...data,lifeRecoveryBuild:{...s,enabled:true}});return 'ok';
  }catch(e){report('復興建設再開',e);return 'error';}
 }
 function pause(p,t,expected){try{if(!allowed(p,t)||!live(t)||raw(t)!==expected)return false;const data=read(t),s=state(data,t);if(!s)return false;write(t,data,raw(t),{...data,lifeRecoveryBuild:{...s,enabled:false}});return true;}catch(e){report('復興建設停止',e);return false;}}
 function abandon(p,t,expected){
  try{if(!allowed(p,t)||!live(t)||raw(t)!==expected)return false;const data=read(t),s=state(data,t);if(!s||s.abandoned)return false;write(t,data,expected,{...data,lifeRecoveryBuild:{...s,enabled:false,pending:undefined,repair:undefined,abandoned:true}});return true;}catch(e){report('復興建設中止',e);return false;}
 }
 // Completed-facility upkeep is never automatic. Only explicit, individually
 // confirmed air cells from the saved blueprint may be restored. A durable
 // reservation spends one abstract supply before the world write. Interrupted
 // reservations can be resumed or forfeited, never silently refunded.
 function repairSurvey(t){
  try{
   const data=read(t),s=state(data,t);if(!s||s.abandoned)return {state:'missing'};
   const blue=recoveryBlueprint(s.kind,s.v);if(s.index!==blue.length)return {state:'unfinished'};
   const candidates=[],modified=[],unloaded=[];
   for(let i=0;i<blue.length;i++){
    const b=blue[i],pos={x:s.at.x+b.x,y:s.at.y+b.y,z:s.at.z+b.z};
    if(!t.d.isChunkLoaded(pos)){unloaded.push(pos);continue;}
    const block=t.d.getBlock(pos);if(!block){unloaded.push(pos);continue;}
    if(block.isAir)candidates.push({index:i,...pos,type:b.type});
    else if(block.typeId!==b.type&&!(s.kind==='farm'&&b.type==='minecraft:dirt'&&block.typeId==='minecraft:farmland'))modified.push(pos);
   }
   const target=s.repair?repairTarget(t,s,s.repair.index):undefined;
   return {state:s.repair?'pending':'ready',pending:s.repair?.index,target:target?{...target.at,type:target.b.type}:undefined,candidates,modified:modified.length,unloaded:unloaded.length,goods:data.goods};
  }catch(e){report('復興施設修復点検',e);return {state:'error'};}
 }
 function repairTarget(t,s,i){
  const b=recoveryBlueprint(s.kind,s.v)[i];if(!b)throw Error('invalid repair index');
  const at={x:s.at.x+b.x,y:s.at.y+b.y,z:s.at.z+b.z};return {b,at,center:{x:at.x+.5,y:at.y+.5,z:at.z+.5}};
 }
 function repairSafe(t,s,target){
  const {at,center,b}=target,d=t.d,floor={x:at.x,y:s.at.y,z:at.z};
  if(!live(t)||!d.isChunkLoaded(floor)||!solid(d.getBlock(floor))||!d.isChunkLoaded(at)||!d.getBlock(at)?.isAir)return false;
  if(d.getEntities({families:['monster'],location:t.l,maxDistance:28}).some(e=>e.isValid)||d.getEntities({families:['monster'],location:center,maxDistance:28}).some(e=>e.isValid))return false;
  if(d.getEntities({location:center,maxDistance:1.5}).some(e=>e.isValid)||d.getPlayers({location:center,maxDistance:1.5}).some(e=>e.isValid))return false;
  // Filling a missing garden soil cell beneath an existing crop can trigger a
  // block update and destroy the crop, so require air above that cell too.
  if(s.kind==='farm'&&b.type==='minecraft:dirt'){
   const above={x:at.x,y:at.y+1,z:at.z};if(!d.isChunkLoaded(above)||!d.getBlock(above)?.isAir)return false;
  }
  return true;
 }
 function finishRepair(p,t,expected){
  try{
   if(!allowed(p,t)||!live(t)||raw(t)!==expected)return 'changed';
   const data=read(t),s=state(data,t);if(!s?.repair)return 'missing';
   const target=repairTarget(t,s,s.repair.index),d=t.d;if(!d.isChunkLoaded(target.at))return 'blocked';
   let block=d.getBlock(target.at);if(!block)return 'blocked';
   // A matching block may be our interrupted placement or another player's;
   // acknowledge it without edits or refunds. Never replace a different block.
   if(block.isAir){
    if(!repairSafe(t,s,target)||raw(t)!==expected||!allowed(p,t))return 'blocked';
    block=d.getBlock(target.at);if(!block?.isAir||!repairSafe(t,s,target)||raw(t)!==expected)return 'blocked';
    block.setType(target.b.type);
    if(!allowed(p,t)||!live(t)||raw(t)!==expected||!d.isChunkLoaded(target.at)||d.getBlock(target.at)?.typeId!==target.b.type)return 'pending';
   }else if(block.typeId!==target.b.type)return 'blocked';
   const next={...data,lifeRecoveryBuild:{...s,repair:undefined}};write(t,data,expected,next);return 'repaired';
  }catch(e){report('復興施設修復',e);return 'uncertain';}
 }
 function startRepair(p,t,i,expected){
  try{
   if(!allowed(p,t)||!live(t)||raw(t)!==expected)return 'changed';const data=read(t),s=state(data,t);
   if(!s||s.abandoned||s.repair!==undefined||s.index!==recoveryBlueprint(s.kind,s.v).length||!Number.isInteger(i)||i<0||i>=s.index)return 'unavailable';
   if(!Number.isSafeInteger(data.goods)||data.goods<1||data.goods>200)return 'supplies';
   const target=repairTarget(t,s,i);if(!repairSafe(t,s,target)||raw(t)!==expected||!allowed(p,t))return 'blocked';
   const next={...data,goods:data.goods-1,lifeRecoveryBuild:{...s,repair:{index:i}}};write(t,data,expected,next);
   return finishRepair(p,t,JSON.stringify(next));
  }catch(e){report('復興施設修復予約',e);return 'uncertain';}
 }
 function abandonRepair(p,t,expected){
  try{
   if(!allowed(p,t)||!live(t)||raw(t)!==expected)return false;const data=read(t),s=state(data,t);if(!s?.repair)return false;
   write(t,data,expected,{...data,lifeRecoveryBuild:{...s,repair:undefined}});return true;
  }catch(e){report('復興施設修復中止',e);return false;}
 }
 function spawn(p,t,at,expected){
  try{
   if(!coord(at)||dist(at,t.l)>20||!allowed(p,t)||dist(p.location,at)>7||!live(t)||raw(t)!==expected)return 'changed';
   const data=read(t),s=state(data,t);if(!s||s.abandoned||s.repair!==undefined||s.index!==recoveryBlueprint(s.kind,s.v).length||s.residentUsed>=s.residentLimit)return 'limit';
   if(!clearArea(t.d,s.at,recoveryBlueprint(s.kind,s.v),s.index,s.kind==='farm'))return 'blocked';
   const d=t.d,center={x:at.x+.5,y:at.y+1,z:at.z+.5};
   const clear=()=>{
    if(!live(t)||d.getEntities({families:['monster'],location:t.l,maxDistance:28}).some(e=>e.isValid)||d.getEntities({families:['monster'],location:center,maxDistance:28}).some(e=>e.isValid)||d.getEntities({location:center,maxDistance:2.5}).some(e=>e.isValid)||d.getPlayers({location:center,maxDistance:2.5}).some(e=>e.isValid))return false;
    for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++){const floor={x:at.x+x,y:at.y,z:at.z+z};if(!d.isChunkLoaded(floor)||!solid(d.getBlock(floor)))return false;for(let y=1;y<=3;y++){const pos={...floor,y:floor.y+y};if(!d.isChunkLoaded(pos)||!d.getBlock(pos)?.isAir)return false;}}
    return true;
   };
   if(!clear())return 'blocked';
   // At-most-once: consume the allowance before spawn. If a native write or
   // spawn fails ambiguously, no automatic retry/refund can duplicate people.
   const next={...data,lifeRecoveryBuild:{...s,residentUsed:s.residentUsed+1}};write(t,data,expected,next);
   if(raw(t)!==JSON.stringify(next)||!allowed(p,t)||!clear()||!clearArea(t.d,s.at,recoveryBlueprint(s.kind,s.v),s.index,s.kind==='farm'))return 'spent';
   d.spawnEntity('minecraft:villager_v2',center);return 'ok';
  }catch(e){report('復興住人受入',e);return 'uncertain';}
 }
 return {register,tick,resume,pause,abandon,spawn,inspect,repairSurvey,startRepair,finishRepair,abandonRepair,status:t=>state(read(t),t)};
}
