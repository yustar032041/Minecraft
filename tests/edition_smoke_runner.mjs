// Load one staged edition (build/editions/<id>) with a fake player, run its
// timers, open every entry of the guide book and report problems as JSON.
// Usage: node --experimental-loader ./tests/edition_stub_loader.mjs tests/edition_smoke_runner.mjs <stage dir>
// Simulated only: a clean run does not prove Bedrock accepts the edition.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {registry,problems,messages,actionbars,placed,world,makePlayer,makeVillager,setBlock,addPlayer,emit,advance,hasListener,ItemStack} from './stubs/edition_server.mjs';
import {shown,answers} from './stubs/edition_server_ui.mjs';
const stage=path.resolve(process.argv[2]);
const bp=path.join(stage,'BehaviorPack');
function ids(folder){
 const out=new Set();const dir=path.join(bp,folder);if(!fs.existsSync(dir))return out;
 for(const f of fs.readdirSync(dir))if(f.endsWith('.json')){
  const data=JSON.parse(fs.readFileSync(path.join(dir,f),'utf8').replace(/^\uFEFF/,''));
  for(const v of Object.values(data))if(v?.description?.identifier)out.add(v.description.identifier);
 }
 return out;
}
registry.items=ids('items');registry.blocks=ids('blocks');registry.entities=ids('entities');registry.dimensions=ids('dimensions');
for(const f of fs.readdirSync(path.join(bp,'structures'),{recursive:true}))if(String(f).endsWith('.mcstructure'))registry.structures.add(String(f).replace(/\\/g,'/').replace(/\.mcstructure$/,'').replace(/^([^/]+)\//,'$1:'));registry.active=true;
const logs=[];const oldError=console.error,oldWarn=console.warn;
console.error=(...v)=>logs.push(v.map(String).join(' '));console.warn=()=>{};
process.on('unhandledRejection',err=>logs.push('unhandled: '+String(err?.stack??err)));
const result={edition:undefined,errors:logs,problems,guide:[],messages,listeners:{}};
try{
 const edition=await import(pathToFileURL(path.join(bp,'scripts/edition.js')).href);
 result.edition=edition.EDITION;
 await import(pathToFileURL(path.join(bp,'scripts/main.js')).href);
 const items=[],blocks=[];
 emit('system.before.startup',{itemComponentRegistry:{registerCustomComponent:(...x)=>items.push(x)},blockComponentRegistry:{registerCustomComponent:(...x)=>blocks.push(x)}});
 emit('world.after.worldLoad',{});
 await advance(40);
 const plansBeforeSpawn=world.getDynamicPropertyIds().some(k=>k.includes('natural_site_plan_'));
 const p=makePlayer();addPlayer(p);
 emit('world.after.playerSpawn',{player:p,initialSpawn:true});
 await advance(400);
 const plansAfterSpawn=world.getDynamicPropertyIds().some(k=>k.includes('natural_site_plan_'));
 result.realmInitializationDeferred=!plansBeforeSpawn&&plansAfterSpawn;
 if(result.edition?.features?.includes('realms')&&!result.realmInitializationDeferred)logs.push('realm initialization was not deferred until initial player spawn');
 const use=items.find(x=>x[0]==='hakkai:use')?.[1];
 const inventory=p.getComponent('minecraft:inventory').container;
 result.starterItems=[...Array(inventory.size).keys()].map(i=>inventory.getItem(i)?.typeId).filter(Boolean);
 const openGuide=async picks=>{
  const before=shown.length;answers.length=0;answers.push(...picks);
  inventory.setItem(0,new ItemStack('hakkai:guide',1));p.selectedSlotIndex=0;
  use.onUse({source:p,itemStack:inventory.getItem(0)});
  await advance(30);
  return shown.slice(before);
 };
 const first=await openGuide([]);
 const top=first[0];
 result.guide=top?top.buttons.map(b=>b[0]):[];
 // Open each table-of-contents entry once (the following forms are closed).
 for(let i=0;i<result.guide.length;i++){const forms=await openGuide([i]);result.listeners[`guide:${i}`]=forms.slice(1).map(f=>f.title);}
 // Walk the menus a few levels deep. A button that opens nothing and prints
 // nothing is reported as "silent" so gated (INERT) features can be spotted.
 const depth=Number(process.env.EDITION_SMOKE_DEPTH??3);
 const skip=/閉じる|戻る|前のページ|次のページ|キャンセル|やめる/;
 result.silent=[];result.walked=0;const labels=new Set();
 const queue=[[]];
 while(queue.length&&result.walked<1500){
  const path=queue.shift();
  const before=messages.length,beforeBars=actionbars.length;
  const forms=await openGuide(path);result.walked++;
  const form=forms[path.length];
  if(path.length&&!form&&messages.length===before&&actionbars.length===beforeBars){
   const parent=forms[path.length-1];
   result.silent.push(`${forms.slice(0,path.length).map(f=>f.title).join(' > ')} :: ${parent?.buttons?.[path.at(-1)]?.[0]??'?'}`);
  }
  if(form&&form.type==='action')for(const [label] of form.buttons)labels.add(label.replace(/\n/g,' '));
  if(!form||form.type!=='action'||path.length>=depth)continue;
  form.buttons.forEach(([label],i)=>{if(!skip.test(label))queue.push([...path,i]);});
 }
 // Village scenario: a bell with two villagers next to the player. Sneak-use
 // the bell and record the ledger and the village-life screen.
 if(result.edition?.features?.includes('town')){
  const bell={x:10,y:65,z:10};setBlock('minecraft:overworld',bell,'minecraft:bell');
  makeVillager({x:11,y:65,z:9});makeVillager({x:9,y:65,z:11});
  const openBell=async picks=>{
   const before=shown.length;answers.length=0;answers.push(...picks);p.isSneaking=true;
   emit('world.before.playerInteractWithBlock',{player:p,block:p.dimension.getBlock(bell),isFirstEvent:true,itemStack:undefined,cancel:false});
   await advance(30);p.isSneaking=false;return shown.slice(before);
  };
  const ledger=(await openBell([]))[0];
  result.village={ledger:ledger?.buttons?.map(b=>b[0])??[]};
  const lifeIndex=result.village.ledger.findIndex(x=>/村の暮らし/.test(x));
  if(lifeIndex>=0){
   const life=(await openBell([lifeIndex]))[1];
   result.village.life=life?.buttons?.map(b=>b[0])??[];
   result.village.lifePages={};
   for(let i=0;i<result.village.life.length;i++){const forms=await openBell([lifeIndex,i]);result.village.lifePages[result.village.life[i]]=forms[2]?.title??null;}
  }
 }
 await advance(200);
 // The fake world places no structures, so travel cannot find the arrival
 // floor that a real structure would provide. Those reports are expected.
 result.expected=logs.filter(x=>/到着床を確認できない/.test(x));
 result.errors=logs.filter(x=>!/到着床を確認できない/.test(x));
 result.placed=[...new Set(placed)].length;result.buttons=[...labels];result.ok=hasListener('world.after.playerSpawn');
}catch(err){logs.push('fatal: '+String(err?.stack??err));}
finally{console.error=oldError;console.warn=oldWarn;}
process.stdout.write(JSON.stringify(result)+'\n');
process.exit(0);
