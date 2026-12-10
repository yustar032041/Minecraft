import {at,collectStructure,moveStructure,loaded} from './factory_motion.js';
import {planMobileHarvest} from './factory_mobile_farm.js';
const DIRECTIONS={gantry:[1,0,0],gantry_west:[-1,0,0],gantry_north:[0,0,-1],gantry_south:[0,0,1],gantry_up:[0,1,0],gantry_down:[0,-1,0]};
export function gantryAxis(id){if(!isGantry(id))return;return [...DIRECTIONS[id.slice(7)]];}
export function isGantry(id){return typeof id==='string'&&id.startsWith('hakkai:')&&Object.hasOwn(DIRECTIONS,id.slice(7));}
export function gantryState(b){try{if(!isGantry(b?.typeId))return undefined;const offset=b.permutation.getState('hakkai:offset'),mode=b.permutation.getState('hakkai:motion');if(!Number.isInteger(offset)||offset<0||offset>8||!Number.isInteger(mode)||mode<0||mode>4)return undefined;return {offset,mode};}catch{return undefined;}}
export function setGantryMode(b,mode){if(!gantryState(b)||![0,1,2,3,4].includes(mode))return false;try{b.setPermutation(b.permutation.withState('hakkai:motion',mode));return true;}catch{return false;}}
// No yielding between preflight, writes and best-effort rollback. The engine
// offers no multi-block atomic transaction: never claim crash safety.
export function gantryStep(controller,step,{kineticNetwork,ItemStack,factoryTransaction,report=()=>{},maxBlocks=32}){
 if(step!==1&&step!==-1)return {ok:false,reason:'invalid'};
 try{
  const state=gantryState(controller),controllerId=controller.typeId,oldController=controller.permutation,axis=DIRECTIONS[controllerId.slice(7)],d=controller.dimension,p={x:controller.x,y:controller.y,z:controller.z};
  if(!state||!axis||oldController.getState('hakkai:offset')!==state.offset||oldController.getState('hakkai:motion')!==state.mode)return {ok:false,reason:'invalid'};
  const next=state.offset+step;if(next<0||next>8)return {ok:false,reason:'limit'};
  const power=kineticNetwork(d,p);if(power.status!=='running')return {ok:false,reason:'power'};
  const anchor=at(p,axis,state.offset+1),selection=collectStructure(d,anchor,maxBlocks);
  if(!selection.parts)return {ok:false,reason:selection.reason};
  const farm=planMobileHarvest(controller,selection.parts,axis,step,{ItemStack,factoryTransaction,report});
  if(farm.reason)return {ok:false,reason:farm.reason};
  const dest=selection.parts.map(x=>({p:at(x.p,axis,step),permutation:x.permutation}));
  const result=moveStructure({d,parts:selection.parts,dest,report,control:{p,id:controllerId,old:oldController,next:oldController.withState('hakkai:offset',next)}});
  if(!result.ok)return result;
  try{if(!farm.run())return {ok:false,reason:'farm_after_move',offset:next,moved:true};}
  catch(err){report('移動後の収穫失敗',err);return {ok:false,reason:'farm_after_move',offset:next,moved:true};}
  return {...result,offset:next};
 }catch(err){report('移動構造物の事前確認失敗',err);return {ok:false,reason:'unloaded'};}
}
export function armGantry(controller,cycleAt,tick){
 if(cycleAt.size>=8192)cycleAt.clear();
 cycleAt.set(`gantry:${controller.dimension.id}:${controller.x},${controller.y},${controller.z}`,tick+40);
}
function disarm(cycleAt,key){if(cycleAt.size>=8192&&!cycleAt.has(key))cycleAt.clear();cycleAt.set(key,Infinity);}
export function disarmGantry(controller,cycleAt){disarm(cycleAt,`gantry:${controller.dimension.id}:${controller.x},${controller.y},${controller.z}`);}
function currentGantry(d,p,id,offset,mode){
 try{const live=loaded(d,p),state=gantryState(live);return live.typeId===id&&state?.offset===offset&&state.mode===mode?live:undefined;}catch{return undefined;}
}
// Target runs use the SAME bounded arming map as ordinary continuous motion.
// Do not store a separate target: losing the arming record must stop the run,
// never convert it into an unrestricted run after reload or map eviction.
export function startGantryTarget(controller,target,{kineticNetwork,cycleAt,tick}){
 try{
  const initial=gantryState(controller),id=controller.typeId,d=controller.dimension,p={x:controller.x,y:controller.y,z:controller.z};
  if(!initial||initial.mode!==0||!Number.isFinite(tick)||!Number.isInteger(target)||target<0||target>8||target===initial.offset)return {ok:false,reason:'invalid'};
  if(kineticNetwork(d,p)?.status!=='running')return {ok:false,reason:'power'};
  const live=currentGantry(d,p,id,initial.offset,0);if(!live)return {ok:false,reason:'changed'};
  const k=`gantry:${d.id}:${p.x},${p.y},${p.z}`,mode=target>initial.offset?1:2;
  // Invalidate any previous schedule before trying the native write. A native
  // setter may throw after applying the change; a pending record fails closed.
  disarm(cycleAt,k);
  const pending={pending:true};cycleAt.set(k,pending);
  if(!setGantryMode(live,mode))return {ok:false,reason:'failed'};
  if(cycleAt.get(k)!==pending)return {ok:false,reason:'changed'};
  if(!currentGantry(d,p,id,initial.offset,mode))return {ok:false,reason:'changed'};
  cycleAt.set(k,{at:tick+40,seen:tick,id,mode,offset:initial.offset,target});
  return {ok:true,target};
 }catch{return {ok:false,reason:'unloaded'};}
}
export function gantryAutoTick(controller,{kineticNetwork,ItemStack,factoryTransaction,report,cycleAt,tick}){
 const s=gantryState(controller);if(!s)return;
 const d=controller.dimension,p={x:controller.x,y:controller.y,z:controller.z},controllerId=controller.typeId;
 const k=`gantry:${d.id}:${p.x},${p.y},${p.z}`;
 const schedule=cycleAt.get(k),target=schedule&&typeof schedule==='object'?schedule:undefined;
 if(s.mode===0){if(target)disarm(cycleAt,k);return;}
 if(target&&(target.id!==controllerId||target.mode!==s.mode||target.offset!==s.offset||![1,2].includes(s.mode)||!Number.isInteger(target.target)||target.target<0||target.target>8||(s.mode===1?target.target<=s.offset:target.target>=s.offset))){
  // Do not overwrite a controller modified by another operation.
  disarm(cycleAt,k);return;
 }
 const n=kineticNetwork(d,p);
 // Power discovery may itself trigger synchronous changes to the schedule.
 if(target&&cycleAt.get(k)!==schedule)return;
 if(n.status!=='running'){disarm(cycleAt,k);const live=currentGantry(d,p,controllerId,s.offset,s.mode);if(live)setGantryMode(live,0);return;}
 const delay=Math.max(10,Math.ceil(40*16/Math.abs(n.rpm)));
 // An active state without a live arming record (e.g. after script restart)
 // must not resume unobserved. Require explicit user re-arming.
 if(!cycleAt.has(k)){const live=currentGantry(d,p,controllerId,s.offset,s.mode);if(live)setGantryMode(live,0);return;}
 if(target){
  // A long gap without block ticks may mean the controller was unloaded.
  // Fail closed; a shorter gap cannot prove the chunk stayed loaded.
  if(!Number.isFinite(tick)||!Number.isFinite(target.seen)||tick<target.seen||tick-target.seen>100){
   disarm(cycleAt,k);const live=currentGantry(d,p,controllerId,s.offset,s.mode);if(live)setGantryMode(live,0);return;
  }
  target.seen=tick;
 }
 if(tick-(target?target.at:schedule)<delay)return;
 if(cycleAt.size>=8192)cycleAt.clear();
 const running=target?{...target,at:tick}:tick;cycleAt.set(k,running);
 const direction=s.mode===3?(s.offset===8?-1:1):s.mode===4?(s.offset===0?1:-1):s.mode===1?1:-1;
 const result=gantryStep(controller,direction,{kineticNetwork,ItemStack,factoryTransaction,report});
 // A synchronous callback may have disarmed or re-armed the controller while
 // the step was writing. Never restore or stop a newer schedule.
 if(target&&cycleAt.get(k)!==running)return;
 if(!result.ok){
  // Disarm this in-memory run even when the live block cannot be safely
  // stopped; explicit arming replaces this sentinel on the next start.
  disarm(cycleAt,k);
  // Do not stop a different controller or overwrite externally changed mode.
  const live=currentGantry(d,p,controllerId,result.moved?result.offset:s.offset,s.mode);
  if(live)setGantryMode(live,0);return;
 }
 let live=currentGantry(d,p,controllerId,result.offset,s.mode);if(!live){disarm(cycleAt,k);return;}
 if(target){
  if(result.offset===target.target){
   // Disarm first even if setting the stopped state fails or throws.
   disarm(cycleAt,k);setGantryMode(live,0);return;
  }
  cycleAt.set(k,{...target,at:tick,seen:tick,offset:result.offset});return;
 }
 if(s.mode===3&&direction===-1)setGantryMode(live,4);
 if(s.mode===4&&direction===1)setGantryMode(live,3);
 // Shuttle reverses only at the end stops, with an extra pause for docks.
 if(s.mode===3&&result.offset===8||s.mode===4&&result.offset===0){
  if(!setGantryMode(live,s.mode===3?4:3)){const unchanged=currentGantry(d,p,controllerId,result.offset,s.mode);if(unchanged)setGantryMode(unchanged,0);return;}
  cycleAt.set(k,tick+40);
 }
}
