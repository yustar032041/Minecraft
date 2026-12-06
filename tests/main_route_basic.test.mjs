// A lightweight check of the real early-game map unlocks and recovery helper.
// These mocks do not demonstrate world generation or Bedrock gameplay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {withEditionDefaults} from './edition_ctx.mjs';
const source=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8');
const slice=(start,end)=>{const a=source.indexOf(start),b=source.indexOf(end,a);assert.ok(a>=0&&b>a);return source.slice(a,b);};

test('the real map gate: every realm is open from the start (v7.2.12: no great gates)',()=>{
 const player={getDynamicProperty:()=>undefined};let creative=false,pass=0;
 const ctx={isCreative:()=>creative,visited:()=>false,total:()=>pass,space:()=>({}),ns:'hakkai:'};
 vm.createContext(withEditionDefaults(ctx));vm.runInContext(slice('function unlocked(p,site){','async function map(p){')+';this.unlocked=unlocked;',ctx);
 for(let id=1;id<=8;id++)assert.equal(ctx.unlocked(player,{id,dim:id-1,kind:'realm'}),true,`realm ${id} open from the start`);
 assert.equal(ctx.unlocked(player,{id:0,dim:0,kind:'hub'}),true);
 // Frontier sites are open too; other far places still need a travel pass or a visit.
 assert.equal(ctx.unlocked(player,{id:40,dim:3,kind:'frontier'}),true);
 assert.equal(ctx.unlocked(player,{id:30,dim:5,kind:'natural'}),false);
 pass=1;assert.equal(ctx.unlocked(player,{id:30,dim:5,kind:'natural'}),true);
 assert.equal(ctx.unlocked(player,{id:9,dim:0,kind:'era'}),false,'era sites are never on the map');
 assert.doesNotMatch(source,/realm_gates\.js'/,'the great gate module is gone');
});

test('the recovery helper reissues missing guide and return stone without duplicating owned ones',()=>{
 const items=new Set(),ctx={ns:'hakkai:',space:()=>items,getItem:(c,id)=>c.has(id)?0:-1,give:(_p,id)=>{items.add(id);return true;}};
 vm.createContext(withEditionDefaults(ctx));vm.runInContext(slice('function restore(p){','function parsePoint(p,k){')+';this.restore=restore;',ctx);
 assert.equal(ctx.restore({}),true);assert.deepEqual([...items].sort(),['hakkai:guide','hakkai:return_stone']);
 assert.equal(ctx.restore({}),true);assert.equal(items.size,2);
 items.delete('hakkai:return_stone');ctx.give=()=>false;
 assert.equal(ctx.restore({}),false);assert.equal(items.has('hakkai:guide'),true);assert.equal(items.has('hakkai:return_stone'),false);
});
