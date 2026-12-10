// Exercise actual map, arrival and visit-record code together with mock Bedrock APIs.
// This does not simulate structure placement, chunk loading or real teleportation.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {places} from '../addons/hakkai/BehaviorPack/scripts/data.js';
import {REALM_NAMES} from '../addons/hakkai/BehaviorPack/scripts/realm_monuments.js';
const gateCtx={MONUMENT_REALMS:REALM_NAMES};
const source=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');
const section=(a,b)=>{let i=source.indexOf(a),j=source.indexOf(b,i);assert.ok(i>=0&&j>i);return source.slice(i,j);};

test('all eight realms are reachable from the start through actual map selections and arrivals (v7.2.12)',async()=>{
 const states={},properties=new Map(),teleports=[],prompts=[],notices=[];
 const player={isValid:true,location:{x:0,y:70,z:0},dimension:{id:'minecraft:overworld'},getDynamicProperty:()=>undefined,sendMessage:()=>{},tryTeleport(at,opt){teleports.push({at,dimension:opt.dimension.id});this.dimension=opt.dimension;this.location=at;return true;}};
 let choice=0;const dimensions=new Map(Array.from({length:8},(_,i)=>[`hakkai:realm_${i}`,{id:`hakkai:realm_${i}`} ]));
 const ctx={places,ns:'hakkai:',system:{currentTick:100},world:{getDimension:id=>dimensions.get(id)},state:()=>states,
  form:async(_p,title)=>{prompts.push(title);return title==='風見の地図'?1:choice;},
  simple:(_p,title,body)=>notices.push([title,body]),notice:(_p,text)=>notices.push(text),report:()=>assert.fail('arrival failed'),
  isNaturalSite:()=>false,isCreative:()=>false,overworld:()=>false,point:()=>({}),safe:()=>true,
  build:async()=>{},coords:site=>({x:site.x,y:89,z:site.z}),dimID:dim=>`hakkai:realm_${dim}`,
  loaded:async(_d,_a,_b,fn)=>fn(),safeNear:(_d,l)=>l,timed:async()=>{},updateWeather:()=>{},restore:()=>true,
  mark:(_p,key,i)=>properties.set(`${key}:${i}`,true),marked:(_p,key,i)=>properties.has(`${key}:${i}`),
  property:(_p,key,value)=>properties.set(key,value),total:()=>0,space:()=>({}),realmDiscoveryCount:()=>0,
  itemTexture:()=>'',railOffice:()=>{},trailMap:()=>{},atlasMenu:()=>{},linkedMenu:()=>{},...gateCtx};
 ctx.visited=(p,i)=>ctx.marked(p,'visits',i);
 vm.createContext(ctx);vm.runInContext(section('function checkEightRealmMemory(p){','// 記録は旧IDを維持')+section('async function arrive(p,site){','async function returnNatural(')+section('function unlocked(p,site){','async function quest(p){'),ctx);
 // Any order works: the last realm first, then the others backwards.
 for(let n=0;n<8;n++){
  const i=7-n;choice=i;ctx.system.currentTick+=100;await ctx.map(player);
  assert.equal(teleports.length,n+1,`realm ${i+1} open from the start`);assert.equal(teleports[n].dimension,`hakkai:realm_${i}`);
  assert.equal(ctx.visited(player,i+1),true);assert.equal(properties.get('last_site'),i+1);
 }
 assert.equal(properties.get('eight_realms_memory:0'),true);
 assert.equal(prompts.length,16);
 assert.ok(!notices.some(n=>JSON.stringify(n).includes('大門')),'no great gate messages');
});

test('a blocked arrival records no visit (the realms stay open anyway)',async()=>{
 const marks=new Set(),state={},notices=[];
 const player={isValid:true,sendMessage:()=>{},tryTeleport:()=>{throw Error('should not teleport without safe spot')}};
 const ctx={...gateCtx,isNaturalSite:()=>false,state:()=>state,system:{currentTick:100},overworld:()=>false,build:async()=>{},world:{getDimension:()=>({})},dimID:()=>'',coords:()=>({x:0,y:1,z:0}),loaded:async(_d,_a,_b,fn)=>fn(),safeNear:()=>undefined,notice:(_p,s)=>notices.push(s),report:()=>{},recordEntry:()=>marks.add('visit'),visited:()=>marks.has('visit'),isCreative:()=>false};
 vm.createContext(ctx);vm.runInContext(section('async function arrive(p,site){','async function returnNatural(')+section('function unlocked(p,site){','async function map(p){'),ctx);
 assert.equal(await ctx.arrive(player,{id:1,kind:'realm',name:'first'}),false);
 assert.equal(marks.size,0);assert.equal(ctx.unlocked(player,{id:2,kind:'realm'}),true);assert.equal(state.busy,false);
});
