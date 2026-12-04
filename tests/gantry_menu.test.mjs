import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const source=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');const a=source.indexOf('async function gantryMenu('),z=source.indexOf('function factoryMeter(',a);assert.ok(a>=0&&z>a);
let state={offset:0,mode:0},choice=0,notices=[],steps=[],arms=0,formChange=()=>{};const d={id:'overworld',isChunkLoaded:()=>true,getBlock:()=>b};
const b={typeId:'hakkai:gantry',dimension:d,x:0,y:80,z:0};const player={isValid:true,dimension:d,location:{x:-2,y:80,z:0},getGameMode:()=> 'survival'};
const ctx={ItemStack:class {},factoryTransaction:()=>true,form:async()=>{formChange();return choice},gantryState:()=>({...state}),setGantryMode:(_,m)=>{state.mode=m;return true},kineticNetwork:()=>({status:'running'}),gantryStep:(_,n)=>{steps.push(n);return {ok:true,count:1,offset:1}},armGantry:()=>arms++,disarmGantry:()=>{},notice:(_,m)=>notices.push(m),factoryCycleAt:new Map(),system:{currentTick:0},report:()=>{},GameMode:{Spectator:'spectator',Adventure:'adventure'}};
vm.createContext(ctx);vm.runInContext(source.slice(a,z),ctx);
await ctx.gantryMenu(player,b);assert.deepEqual(steps,[1]);choice=1;await ctx.gantryMenu(player,b);assert.deepEqual(steps,[1,-1]);
choice=2;await ctx.gantryMenu(player,b);assert.equal(state.mode,1);assert.equal(arms,1);
choice=5;formChange=()=>{state.offset=1;};await ctx.gantryMenu(player,b);assert.equal(state.mode,0,'stop works despite movement while form is open');
choice=2;formChange=()=>{state.offset++;};await ctx.gantryMenu(player,b);assert.equal(arms,1,'stale form cannot start movement');
formChange=()=>{};player.location={x:100,y:80,z:0};await ctx.gantryMenu(player,b);assert.equal(arms,1,'distance check');player.location={x:-2,y:80,z:0};player.getGameMode=()=> 'adventure';await ctx.gantryMenu(player,b);assert.equal(arms,1,'adventure cannot operate');
assert.ok(source.includes("safeReg(blockComponentRegistry,ns+'gantry'"));assert.ok(source.includes('onTick:({block})=>gantryAutoTick(block,{kineticNetwork,ItemStack,factoryTransaction'));assert.ok(source.includes('gantryStep(now,choice===0?1:-1,{kineticNetwork,ItemStack,factoryTransaction'));
console.log('Actual gantry UI: step, delayed start, stop, stale forms, reach and game mode OK (mocked)');
// Inspecting is a separate read-only path; stale states do not open a report.
let reports=0;ctx.surveyGantry=(_b,deps)=>{assert.equal(deps.kineticNetwork,ctx.kineticNetwork);reports++;return {ok:true}};ctx.surveyText=()=> 'read only';ctx.simple=async(_p,title,body)=>{assert.match(title,/調査/);assert.equal(body,'read only')};
choice=6;player.location={x:-2,y:80,z:0};player.getGameMode=()=> 'survival';formChange=()=>{};const before=steps.length;await ctx.gantryMenu(player,b);assert.equal(reports,1);assert.equal(steps.length,before);
formChange=()=>{state.offset++};await ctx.gantryMenu(player,b);assert.equal(reports,1);assert.equal(steps.length,before);
// Exercise the real multi-step distance menu, not only its extracted helpers.
{
 const {shortenSurveyedTarget}=await import('../addons/hakkai/BehaviorPack/scripts/factory_survey_target.js');let picks=[11,1,0],started=[],titles=[];
 state={offset:0,mode:0};player.location={x:-2,y:80,z:0};player.getGameMode=()=> 'survival';
 ctx.form=async(_p,title)=>{titles.push(title);return picks.shift()};ctx.planSurveyedTarget=(_b,direction)=>({ok:true,id:b.typeId,dimension:d.id,p:{x:b.x,y:b.y,z:b.z},offset:state.offset,target:direction===1?8:0,step:direction,steps:direction===1?8:state.offset});ctx.shortenSurveyedTarget=shortenSurveyedTarget;ctx.startSurveyedTarget=(_b,plan)=>{started.push(plan);return {ok:true}};
 await ctx.gantryMenu(player,b);assert.equal(started.length,1);assert.equal(started[0].steps,2);assert.equal(started[0].target,2);assert.ok(titles.includes('§6仮終点まで移動？'));
 picks=[11,8];state.offset=0;await ctx.gantryMenu(player,b);assert.equal(started.length,1,'out-of-range reverse cannot be booked');
 picks=[11,1,0];state.offset=0;ctx.form=async(_p,title)=>{if(title==='§6仮調査する距離')state.offset=1;return picks.shift()};await ctx.gantryMenu(player,b);assert.equal(started.length,1,'stale form cannot book');
}
