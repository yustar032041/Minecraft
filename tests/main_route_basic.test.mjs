// A lightweight check of the real early-game map gates and recovery helper.
// These mocks do not demonstrate world generation or Bedrock gameplay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {withEditionDefaults} from './edition_ctx.mjs';
const source=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');
const slice=(start,end)=>{const a=source.indexOf(start),b=source.indexOf(end,a);assert.ok(a>=0&&b>a);return source.slice(a,b);};

test('the real map gate: the first realm is open, each next realm opens through the previous great gate',async()=>{
 const gates=await import('../addons/hakkai/BehaviorPack/scripts/realm_gates.js');
 const props=new Map(),player={getDynamicProperty:k=>props.get(k)};let creative=false;
 const ctx={isCreative:()=>creative,visited:()=>true,total:()=>0,space:()=>({}),ns:'hakkai:',readGates:gates.readGates,realmOpen:gates.realmOpen,GATE_KEY:gates.GATE_KEY};
 vm.createContext(withEditionDefaults(ctx));vm.runInContext(slice('function unlocked(p,site){','async function map(p){')+';this.unlocked=unlocked;',ctx);
 // Visiting alone no longer opens anything; the gates do.
 for(let id=1;id<=8;id++)assert.equal(ctx.unlocked(player,{id,dim:id-1,kind:'realm'}),id===1,`realm ${id} before any gate`);
 assert.equal(ctx.unlocked(player,{id:0,dim:0,kind:'hub'}),true);
 let bits=0;
 for(let r=0;r<7;r++){
  bits|=1<<r;props.set(gates.GATE_KEY,JSON.stringify({p:bits,f:bits}));
  assert.equal(ctx.unlocked(player,{id:r+2,dim:r+1,kind:'realm'}),true,`realm ${r+2} after gate ${r}`);
  if(r<6)assert.equal(ctx.unlocked(player,{id:r+3,dim:r+2,kind:'realm'}),false,`realm ${r+3} still closed`);
 }
 // Frontier sites follow their realm; creative mode opens everything.
 props.clear();assert.equal(ctx.unlocked(player,{id:40,dim:3,kind:'frontier'}),false);
 creative=true;assert.equal(ctx.unlocked(player,{id:8,dim:7,kind:'realm'}),true);
});

test('the recovery helper reissues missing guide and return stone without duplicating owned ones',()=>{
 const items=new Set(),ctx={ns:'hakkai:',space:()=>items,getItem:(c,id)=>c.has(id)?0:-1,give:(_p,id)=>{items.add(id);return true;}};
 vm.createContext(withEditionDefaults(ctx));vm.runInContext(slice('function restore(p){','function parsePoint(p,k){')+';this.restore=restore;',ctx);
 assert.equal(ctx.restore({}),true);assert.deepEqual([...items].sort(),['hakkai:guide','hakkai:return_stone']);
 assert.equal(ctx.restore({}),true);assert.equal(items.size,2);
 items.delete('hakkai:return_stone');ctx.give=()=>false;
 assert.equal(ctx.restore({}),false);assert.equal(items.has('hakkai:guide'),true);assert.equal(items.has('hakkai:return_stone'),false);
});
