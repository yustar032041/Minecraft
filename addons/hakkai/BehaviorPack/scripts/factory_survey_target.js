import {gantryState,startGantryTarget} from './factory_gantry.js';
import {surveyGantry} from './ship_survey.js';

// Offer a destination from an on-demand, read-only survey. This is not route
// reservation: later connections, harvesting, permissions, power and world
// changes are still checked by the ordinary gantry while moving.
export function planSurveyedTarget(controller,step,{kineticNetwork,report=()=>{}}){
 if(step!==1&&step!==-1)return {ok:false,reason:'invalid'};
 try{
  const state=gantryState(controller);if(!state||state.mode!==0)return {ok:false,reason:'invalid'};
  const surveyed=surveyGantry(controller,{kineticNetwork,report});if(!surveyed.ok)return surveyed;
  if(surveyed.mode!==0||surveyed.offset!==state.offset)return {ok:false,reason:'changed'};
  if(surveyed.power!=='running')return {ok:false,reason:'power'};
  const path=surveyed.directions[step===1?0:1];
  if(!Number.isInteger(path?.clear)||path.clear<1)return {ok:false,reason:path?.stop?.reason??path?.reason??'blocked'};
  const steps=path.clear,target=state.offset+step*steps;
  if(!Number.isInteger(target)||target<0||target>8)return {ok:false,reason:'invalid'};
  return {ok:true,id:controller.typeId,dimension:controller.dimension.id,p:{x:controller.x,y:controller.y,z:controller.z},offset:state.offset,target,step,steps};
 }catch(err){report('確認済み終点の計画',err);return {ok:false,reason:'unloaded'};}
}

// Shorten only an already surveyed route; never expand it or reverse direction.
// This is a proposal, not a claim that the later resurvey will succeed.
export function shortenSurveyedTarget(plan,steps){
 if(!plan?.ok||![1,-1].includes(plan.step)||!Number.isInteger(plan.offset)||plan.offset<0||plan.offset>8||!Number.isInteger(plan.steps)||plan.steps<1||plan.steps>8||!Number.isInteger(plan.target)||plan.target!==plan.offset+plan.step*plan.steps||plan.target<0||plan.target>8||!Number.isInteger(steps)||steps<1||steps>plan.steps)return {ok:false,reason:'invalid'};
 return {...plan,steps,target:plan.offset+plan.step*steps};
}

// A fresh survey is mandatory after UI confirmation. Start the existing
// target controller only if the entire originally proposed path is still clear.
export function startSurveyedTarget(controller,plan,{kineticNetwork,cycleAt,tick,report=()=>{}}){
 try{
  const s=gantryState(controller),pos=plan?.p;
  if(!plan?.ok||!s||s.mode!==0||s.offset!==plan.offset||controller.typeId!==plan.id||controller.dimension.id!==plan.dimension||!pos||!['x','y','z'].every(k=>controller[k]===pos[k]))return {ok:false,reason:'changed'};
  if(![1,-1].includes(plan.step)||!Number.isInteger(plan.steps)||plan.steps<1||plan.steps>8||!Number.isInteger(plan.target)||plan.target!==plan.offset+plan.step*plan.steps||plan.target<0||plan.target>8)return {ok:false,reason:'invalid'};
  const now=planSurveyedTarget(controller,plan.step,{kineticNetwork,report});if(!now.ok)return now;
  if(now.id!==plan.id||now.dimension!==plan.dimension||now.offset!==plan.offset||now.steps<plan.steps)return {ok:false,reason:'changed'};
  return startGantryTarget(controller,plan.target,{kineticNetwork,cycleAt,tick});
 }catch(err){report('確認済み終点の予約',err);return {ok:false,reason:'unloaded'};}
}
