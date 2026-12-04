// A fake Script API generated from the official type definitions
// (tests/stubs/script_api.json, tools/extract_script_api.py).
//  * Members that do not exist in the pinned module version are undefined,
//    exactly like the game, so calling them throws a TypeError.
//  * During early execution (module evaluation and system.beforeEvents.startup)
//    every native method without the "early-execution-allowed" privilege throws
//    the same error the game throws, and so do constructors (new ItemStack...).
//  * Enum values are the real ones.
// It never simulates gameplay; values are neutral placeholders.
import {readFileSync} from 'node:fs';

const API=JSON.parse(readFileSync(new URL('./script_api.json',import.meta.url),'utf8'));
export const strict={early:true,errors:[],denied:[],calls:new Map(),earlyReads:new Set(),missing:new Set(),listeners:new Map(),intervals:[],timeouts:[],tick:0};

function deny(message){
 const err=new Error(message);strict.denied.push(err);return err;
}
function lookup(module,cls,name){
 const classes=API[module].classes;
 for(let c=cls;c&&classes[c];c=classes[c].base){const m=classes[c].members[name];if(m)return [c,m];}
 return [];
}
const any=new Proxy(function(){},{
 get:(_t,key)=>key===Symbol.iterator?function*(){}:key===Symbol.toPrimitive?()=>0:key==='then'||typeof key==='symbol'?undefined:key==='length'?0:any,
 apply:()=>any,construct:()=>any,has:()=>false
});
function valueOf(module,type){
 type=(type||'').trim();
 if(!type||type==='void'||type==='undefined')return undefined;
 if(type.endsWith('[]')||type.startsWith('Array<')||type.startsWith('ReadonlyArray<'))return [];
 if(type.startsWith('Promise<'))return Promise.resolve(any);
 const first=type.split('|').map(x=>x.trim()).find(x=>x!=='undefined'&&x!=='null')??'';
 if(first==='boolean')return true;
 if(first==='number')return 0;
 if(first==='string')return '';
 if(/^'[^']*'$/.test(first))return first.slice(1,-1);
 const name=first.replace(/<.*$/,'');
 if(API[module].classes[name])return instance(module,name);
 for(const other of Object.keys(API))if(API[other].classes[name])return instance(other,name);
 return any;
}
const signals=new Map();
export function instance(module,cls){
 const own=new Map();
 return new Proxy({},{
  get(_t,key){
   if(typeof key==='symbol')return undefined;
   if(own.has(key))return own.get(key);
   if(key==='then'||key==='toJSON')return undefined;
   const [owner,member]=lookup(module,cls,key);
   if(!member){strict.missing.add(`${cls}.${key}`);return undefined;}
   if(member.kind==='property'){
    if(strict.early&&!member.early&&!strict.lenientProperties){strict.earlyReads.add(`${owner}.${key}`);throw deny(`Native property getter [${owner}::${key}] does not have required privileges.`);}
    if(cls==='System'&&key==='currentTick')return strict.tick;
    const v=valueOf(module,member.returns);own.set(key,v);return v;
   }
   return function(...args){
    strict.calls.set(`${owner}.${key}`,(strict.calls.get(`${owner}.${key}`)??0)+1);
    if(strict.early&&!member.early)throw deny(`Native function [${owner}::${key}] does not have required privileges.`);
    if(key==='subscribe'&&typeof args[0]==='function'){
     const list=strict.listeners.get(cls)??[];list.push(args[0]);strict.listeners.set(cls,list);return args[0];
    }
    if(cls==='System'){
     if(key==='runInterval'){strict.intervals.push({fn:args[0],every:args[1]??1});return strict.intervals.length;}
     if(key==='runTimeout'||key==='run'){strict.timeouts.push({fn:args[0],at:strict.tick+(args[1]??1)});return strict.timeouts.length+10000;}
     if(key==='runJob'){strict.timeouts.push({fn:()=>{const it=args[0];for(let i=0;i<100000&&!it.next().done;i++);},at:strict.tick+1});return 1;}
    }
    if(strict.players&&(key==='getAllPlayers'||key==='getPlayers'))return [...strict.players];
    if(key==='getDynamicProperty'||key==='getDynamicPropertyIds')return key==='getDynamicPropertyIds'?[]:undefined;
    return valueOf(module,member.returns);
   };
  },
  set(_t,key,value){own.set(key,value);return true;},
  has(_t,key){return typeof key==='string'&&(own.has(key)||lookup(module,cls,key).length>0);}
 });
}
export function exportedClass(module,cls){
 const ctor=function(...args){
  const [owner,member]=lookup(module,cls,'constructor');
  if(strict.early&&!member?.early)throw deny(`Native constructor for [${owner??cls}] does not have required privileges.`);
  return instance(module,cls);
 };
 return new Proxy(ctor,{
  get(target,key){
   if(typeof key==='symbol'||key==='prototype'||key==='name'||key==='length')return Reflect.get(target,key);
   const [owner,member]=lookup(module,cls,'static '+key);
   if(!member){strict.missing.add(`${cls}.${key}`);return undefined;}
   if(member.kind==='property')return valueOf(module,member.returns);
   return (...args)=>{
    if(strict.early&&!member.early)throw deny(`Native function [${owner}::${key}] does not have required privileges.`);
    return valueOf(module,member.returns);
   };
  }
 });
}
export function enumOf(module,name){
 return new Proxy(Object.freeze({...API[module].enums[name]}),{get(t,key){if(typeof key==='string'&&!(key in t))strict.missing.add(`${name}.${key}`);return t[key];}});
}
export function constant(module,name){
 const type=API[module].consts[name];
 return typeof type==='number'?type:instance(module,type);
}
export function emit(signalClass,event){
 const errors=[];
 for(const fn of strict.listeners.get(signalClass)??[]){try{fn(event);}catch(err){errors.push(err);}}
 return errors;
}
export function moduleSource(module,core){
 const lines=[`import {exportedClass,enumOf,constant} from ${JSON.stringify(core)};`];
 for(const name of Object.keys(API[module].classes))lines.push(`export const ${name}=exportedClass(${JSON.stringify(module)},${JSON.stringify(name)});`);
 for(const name of Object.keys(API[module].enums))lines.push(`export const ${name}=enumOf(${JSON.stringify(module)},${JSON.stringify(name)});`);
 for(const name of Object.keys(API[module].consts))lines.push(`export const ${name}=constant(${JSON.stringify(module)},${JSON.stringify(name)});`);
 return lines.join('\n');
}
export const MODULES=Object.keys(API);
