// Start a behavior pack's scripts against the strict, type-definition-based
// fake API, in the game's order: module evaluation (early execution) ->
// system.beforeEvents.startup (early) -> world.afterEvents.worldLoad ->
// first playerSpawn -> a few seconds of ticks.
//   node --no-warnings --experimental-loader ./tests/strict_api_loader.mjs tests/strict_api_runner.mjs [BehaviorPack]
// Prints one JSON line. "fatal" means the entry module stopped while loading,
// which in the game disables every system defined after that point.
import {strict,emit,instance} from './stubs/strict_core.mjs';
import {pathToFileURL} from 'node:url';
import path from 'node:path';

const pack=path.resolve(process.argv[2]??'addons/hakkai/BehaviorPack');
const where=err=>{
 const lines=String(err?.stack??'').split('\n').filter(l=>l.includes(pack)).map(l=>l.trim().replace(pathToFileURL(pack).href+'/','').replace(pack+'/',''));
 return `${err?.message??err}${lines.length?' @ '+lines.slice(0,3).join(' <- '):''}`;
};
const result={fatal:null,startup:[],worldLoad:[],spawn:[],ticks:[],console:[],earlyReads:[],missing:[]};
const keep=(list,errs)=>{for(const e of errs){const w=where(e);if(!list.includes(w))list.push(w);}};
const oldError=console.error,oldWarn=console.warn;
console.error=console.warn=(...v)=>{const t=v.map(String).join(' ');if(!result.console.includes(t))result.console.push(t);};
function runTicks(n,list){
 for(let i=0;i<n;i++){
  strict.tick++;
  const due=strict.timeouts.filter(t=>t.at<=strict.tick);strict.timeouts=strict.timeouts.filter(t=>t.at>strict.tick);
  for(const t of due){try{t.fn();}catch(e){keep(list,[e]);}}
  for(const t of strict.intervals)if(strict.tick%Math.max(1,t.every|0)===0){try{t.fn();}catch(e){keep(list,[e]);}}
 }
}
try{
 const manifest=JSON.parse((await import('node:fs')).readFileSync(path.join(pack,'manifest.json'),'utf8'));
 const entry=manifest.modules.find(m=>m.type==='script').entry;
 try{await import(pathToFileURL(path.join(pack,entry)).href);}
 catch(err){result.fatal=where(err);}
 const startup=instance('@minecraft/server','StartupEvent');
 keep(result.startup,emit('StartupBeforeEventSignal',startup));
 strict.early=false;                    // system.run callbacks run after early execution
 runTicks(1,result.startup);
 keep(result.worldLoad,emit('WorldLoadAfterEventSignal',instance('@minecraft/server','WorldLoadAfterEvent')));
 runTicks(2,result.worldLoad);
 const player=instance('@minecraft/server','Player');
 player.id='-4294967295';player.name='Tester';player.typeId='minecraft:player';player.isValid=true;
 player.location={x:0.5,y:70,z:0.5};player.initialSpawn=true;
 strict.players=[player];
 const spawn=instance('@minecraft/server','PlayerSpawnAfterEvent');
 spawn.player=player;spawn.initialSpawn=true;
 keep(result.spawn,emit('PlayerSpawnAfterEventSignal',spawn));
 runTicks(40,result.spawn);
 runTicks(200,result.ticks);
 // Fire every subscribed event once with a type-correct event object.
 if(process.env.STRICT_ALL_EVENTS){
  result.events=[];
  const api=JSON.parse((await import('node:fs')).readFileSync(new URL('./stubs/script_api.json',import.meta.url),'utf8'))['@minecraft/server'];
  for(const signal of [...strict.listeners.keys()]){
   const type=api.classes[signal]?.members.subscribe?.returns?.match(/\(arg0: (\w+)\)/)?.[1];
   if(!type||signal==='StartupBeforeEventSignal'||signal==='WorldLoadAfterEventSignal')continue;
   const ev=instance('@minecraft/server',type);
   for(const k of ['player','source','damagingEntity','attackingEntity','sourceEntity'])if(k in ev&&/Player|Entity/.test(api.classes[type]?.members[k]?.returns??''))try{ev[k]=player;}catch{}
   keep(result.events,emit(signal,ev).map(e=>Object.assign(e,{message:`[${signal}] ${e.message}`})));
   runTicks(5,result.events);
  }
 }
}finally{console.error=oldError;console.warn=oldWarn;}
result.earlyReads=[...strict.earlyReads].sort();
result.denied=[...new Set(strict.denied.map(where))];
result.missing=[...strict.missing].sort();
result.listeners=Object.fromEntries([...strict.listeners].map(([k,v])=>[k,v.length]));
result.intervals=strict.intervals.length;
result.calls=Object.fromEntries([...strict.calls].sort());
console.log(JSON.stringify(result));
