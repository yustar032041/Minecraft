// A fuller fake of @minecraft/server for edition smoke tests: one player in
// the overworld, every subscriber kept, timers driven tick by tick, and item /
// entity / dimension identifiers checked against the edition's own pack.
// Simulated only: passing it does not prove Bedrock accepts an edition.
export * from './minecraft_server.mjs';
export const WeatherType={Rain:'rain',Thunder:'thunder',Clear:'clear'};
export const LiquidType={Water:'Water'};
export const registry={items:new Set(),blocks:new Set(),entities:new Set(),dimensions:new Set(),structures:new Set(),active:false};
export const problems=[];
export const messages=[];
export const actionbars=[];export const placed=[];
// Scenario helpers: fixed blocks and nearby villagers for menu walks.
export const blockOverrides=new Map();export const villagers=[];
const blockKey=(dim,l)=>`${dim}:${Math.floor(l.x)},${Math.floor(l.y)},${Math.floor(l.z)}`;
const known=id=>!registry.active||!String(id).startsWith('hakkai:')||registry.items.has(id)||registry.blocks.has(id);
export class ItemStack{
 constructor(typeId,amount=1){if(!known(typeId)){problems.push(`ItemStack ${typeId}`);throw Error(`Invalid item identifier '${typeId}'`);}this.typeId=typeId;this.amount=amount;this.maxAmount=64;this.nameTag=undefined;this._lore=[];this._props=new Map();}
 getLore(){return this._lore;}setLore(l){this._lore=l??[];}getComponent(){return undefined;}hasComponent(){return false;}
 getDynamicProperty(k){return this._props.get(k);}setDynamicProperty(k,v){this._props.set(k,v);}clone(){const c=new ItemStack(this.typeId,this.amount);return c;}
 isStackableWith(o){return o?.typeId===this.typeId;}getTags(){return [];}hasTag(){return false;}
}
export const ItemTypes={get:id=>known(id)?{id}:undefined};
export const BlockTypes={get:id=>!registry.active||!String(id).startsWith('hakkai:')||registry.blocks.has(id)?{id}:undefined};
const listeners=new Map();
const events=prefix=>new Proxy({}, {get:(_t,key)=>({subscribe:fn=>{const k=prefix+'.'+String(key);if(!listeners.has(k))listeners.set(k,[]);listeners.get(k).push(fn);return fn;},unsubscribe(){}})});
let ready=false;const worldData=new Map();
const timers=[];let timerId=0;
export const intervals=[];
export const system={beforeEvents:events('system.before'),afterEvents:events('system.after'),currentTick:0,
 runInterval:(fn,n=1)=>{const id=++timerId;intervals.push({id,fn,n:Math.max(1,n)});return id;},
 runTimeout:(fn,n=1)=>{const id=++timerId;timers.push({id,fn,at:system.currentTick+Math.max(1,n)});return id;},
 run:fn=>system.runTimeout(fn,1),runJob:gen=>{const id=++timerId;timers.push({id,fn:()=>{for(const _ of gen);},at:system.currentTick+1});return id;},
 clearRun:id=>{const i=timers.findIndex(t=>t.id===id);if(i>=0)timers.splice(i,1);const j=intervals.findIndex(t=>t.id===id);if(j>=0)intervals.splice(j,1);},
 waitTicks:n=>new Promise(r=>system.runTimeout(r,n))};
function block(dim,location,typeId='minecraft:air'){
 return {typeId,dimension:dim,location:{...location},x:location.x,y:location.y,z:location.z,isAir:typeId==='minecraft:air',isLiquid:false,isWaterlogged:false,isLiquidBlocking:()=>typeId!=='minecraft:air',isValid:true,permutation:{type:{id:typeId},getState:()=>undefined,getAllStates:()=>({}),withState(){return this;}},
  setPermutation(){},setType(){},getComponent:()=>undefined,above(){return block(dim,{...location,y:location.y+1});},below(){return block(dim,{...location,y:location.y-1},location.y<=64?'minecraft:stone':'minecraft:air');},
  north(){return block(dim,{...location,z:location.z-1});},south(){return block(dim,{...location,z:location.z+1});},east(){return block(dim,{...location,x:location.x+1});},west(){return block(dim,{...location,x:location.x-1});},
  hasTag:()=>false,getTags:()=>[],getItemStack:()=>undefined,center(){return {x:location.x+.5,y:location.y+.5,z:location.z+.5};},bottomCenter(){return {x:location.x+.5,y:location.y,z:location.z+.5};}};
}
const dimensions=new Map();
function dimension(id){
 if(!dimensions.has(id))dimensions.set(id,{id,heightRange:{min:-64,max:320},
  getEntities:(q={})=>villagers.filter(v=>v.dimension.id===id&&(!q.type||q.type===v.typeId)&&(!q.families||q.families.includes('villager'))).slice(0,q.closest??Infinity),getPlayers:()=>world.getAllPlayers().filter(p=>p.dimension.id===id),getEntitiesAtBlockLocation:()=>[],
  getBlock:l=>block(dimensions.get(id),l,blockOverrides.get(blockKey(id,l))??(l.y<=64?'minecraft:stone':'minecraft:air')),getTopmostBlock:l=>block(dimensions.get(id),{x:l.x,y:64,z:l.z},'minecraft:grass_block'),
  isChunkLoaded:()=>true,spawnParticle(){},playSound(){},runCommand:()=>({successCount:1}),setWeather(){},getWeather:()=>'clear',
  spawnEntity(type){if(registry.active&&String(type).startsWith('hakkai:')&&!registry.entities.has(type)){problems.push(`spawnEntity ${type}`);throw Error(`Invalid entity '${type}'`);}return {typeId:type,id:'spawned',isValid:true,dimension:dimensions.get(id),location:{x:0,y:64,z:0},nameTag:'',addTag(){},hasTag:()=>false,getTags:()=>[],setDynamicProperty(){},getDynamicProperty(){},triggerEvent(){},remove(){},kill(){},teleport(){},getComponent:()=>undefined,addEffect(){},applyDamage(){},getHealth(){}};},
  spawnItem(stack){return {typeId:'minecraft:item',itemStack:stack,isValid:true};},
  fillBlocks:()=>({getCapacity:()=>0}),containsBlock:()=>false,getBlocks:()=>({getBlockLocationIterator:function*(){}}),
  createExplosion(){},getBlockFromRay:()=>undefined,getEntitiesFromRay:()=>[],getBlockAbove:()=>undefined,getBlockBelow:()=>undefined,getLightLevel:()=>15,getSkyLightLevel:()=>15,getBiome:()=>({id:'minecraft:plains'})});
 return dimensions.get(id);
}
function container(size=36){
 const slots=new Array(size).fill(undefined);
 return {size,get emptySlotsCount(){return slots.filter(x=>!x).length;},isValid:true,
  getItem:i=>slots[i],setItem:(i,v)=>{slots[i]=v;},getSlot:i=>({getItem:()=>slots[i],setItem:v=>{slots[i]=v;},hasItem:()=>Boolean(slots[i]),get typeId(){return slots[i]?.typeId;},get amount(){return slots[i]?.amount??0;},set amount(n){if(slots[i])slots[i].amount=n;},isValid:true}),
  addItem:v=>{const i=slots.findIndex(x=>!x);if(i<0)return v;slots[i]=v;return undefined;},
  transferItem(){},swapItems(){},moveItem(){},clearAll(){slots.fill(undefined);},contains:()=>false,find:()=>undefined,firstEmptySlot:()=>slots.findIndex(x=>!x),firstItem:()=>slots.findIndex(Boolean)};
}
export function makeVillager(location,dim='minecraft:overworld'){
 const props=new Map(),tags=new Set();
 const v={typeId:'minecraft:villager_v2',id:`v${villagers.length+1}`,isValid:true,location:{...location},dimension:dimension(dim),nameTag:'',
  getDynamicProperty:k=>props.get(k),setDynamicProperty:(k,x)=>{props.set(k,x);},getDynamicPropertyIds:()=>[...props.keys()],
  hasTag:t=>tags.has(t),addTag:t=>{tags.add(t);return true;},removeTag:t=>tags.delete(t),getTags:()=>[...tags],
  getComponent:()=>undefined,hasComponent:()=>false,getProperty:()=>undefined,setProperty(){},triggerEvent(){},teleport(){},addEffect(){},getEffect:()=>undefined,getEffects:()=>[],
  getHeadLocation(){return {...this.location,y:this.location.y+1.6};},getViewDirection:()=>({x:0,y:0,z:1}),getVelocity:()=>({x:0,y:0,z:0}),applyImpulse(){},clearVelocity(){},kill(){},remove(){},
  matches:()=>true,isSneaking:false};
 villagers.push(v);return v;
}
export function setBlock(dim,location,typeId){blockOverrides.set(blockKey(dim,location),typeId);}
export function makePlayer(name='Tester'){
 const props=new Map(),inv=container(36),tags=new Set();
 const base={id:'-100',typeId:'minecraft:player',name,nameTag:name,isValid:true,location:{x:8.5,y:65,z:8.5},dimension:dimension('minecraft:overworld'),
  isSneaking:false,isSwimming:false,isSprinting:false,isOnGround:true,isFalling:false,isGliding:false,isInWater:false,isClimbing:false,isJumping:false,isSleeping:false,isEmoting:false,isFlying:false,
  selectedSlotIndex:0,level:0,totalXpNeededForNextLevel:7,xpEarnedAtCurrentLevel:0,scoreboardIdentity:undefined,
  onScreenDisplay:{setActionBar(t){t=typeof t==='string'?t:JSON.stringify(t);if(actionbars.at(-1)!==t)actionbars.push(t);},setTitle(){},updateSubtitle(){},clearTitle(){},isValid:true,setHudVisibility(){},resetHudElementsVisibility(){}},
  camera:{fade(){},setCamera(){},clear(){},isValid:true},inputPermissions:{setPermissionCategory(){},isPermissionCategoryEnabled:()=>true},
  getDynamicProperty:k=>props.get(k),setDynamicProperty:(k,v)=>{if(v===undefined)props.delete(k);else props.set(k,v);},getDynamicPropertyIds:()=>[...props.keys()],clearDynamicProperties:()=>props.clear(),
  getComponent:n=>({'minecraft:inventory':{container:inv},'inventory':{container:inv},
   'minecraft:equippable':{getEquipment:()=>undefined,setEquipment(){},getEquipmentSlot:()=>({getItem:()=>undefined,setItem(){},hasItem:()=>false})},
   'minecraft:health':{currentValue:20,effectiveMax:20,defaultValue:20,setCurrentValue(){return true;},resetToMaxValue(){}},
   'minecraft:movement':{currentValue:.1,defaultValue:.1,setCurrentValue(){},resetToDefaultValue(){}}})[n],
  hasComponent:n=>['minecraft:inventory','minecraft:equippable','minecraft:health'].includes(n),
  getGameMode:()=>'survival',setGameMode(){},getVelocity:()=>({x:0,y:0,z:0}),getRotation:()=>({x:0,y:0}),setRotation(){},getViewDirection:()=>({x:0,y:0,z:1}),getHeadLocation(){return {x:this.location.x,y:this.location.y+1.6,z:this.location.z};},
  getEffects:()=>[],getEffect:()=>undefined,addEffect(){return true;},removeEffect(){return true;},sendMessage:m=>messages.push(typeof m==='string'?m:JSON.stringify(m)),playSound(){},playAnimation(){},stopMusic(){},playMusic(){},queueMusic(){},
  runCommand:()=>({successCount:1}),getTags:()=>[...tags],hasTag:t=>tags.has(t),addTag:t=>{tags.add(t);return true;},removeTag:t=>tags.delete(t),
  applyDamage(){return true;},applyKnockback(){},applyImpulse(){},clearVelocity(){},teleport(){},tryTeleport:()=>true,kill(){},triggerEvent(){},extinguishFire(){},setOnFire(){},
  getBlockFromViewDirection:()=>undefined,getEntitiesFromViewDirection:()=>[],getSpawnPoint:()=>undefined,setSpawnPoint(){},addExperience(){},addLevels(){},resetLevel(){},
  isOp:()=>false,matches:()=>false,lookAt(){},startItemCooldown(){},getItemCooldown:()=>0,setPropertyOverrideForEntity(){},spawnParticle(){},
  inventory:inv};
 return base;
}
const players=[];
export function addPlayer(p){players.push(p);}
export const world={
 beforeEvents:events('world.before'),afterEvents:events('world.after'),
 get seed(){if(!ready)throw Error('seed unavailable before world load');return '123456';},
 getDynamicProperty(k){if(!ready)throw Error('properties unavailable before world load');return worldData.get(k);},
 setDynamicProperty(k,v){if(!ready)throw Error('properties unavailable before world load');if(v===undefined)worldData.delete(k);else worldData.set(k,v);},
 getDynamicPropertyIds:()=>[...worldData.keys()],getDynamicPropertyTotalByteCount:()=>0,
 getAllPlayers:()=>players.filter(p=>p.isValid),getPlayers:()=>players.filter(p=>p.isValid),getEntity:()=>undefined,
 getAbsoluteTime:()=>system.currentTick+1000,getTimeOfDay:()=>6000,getDay:()=>0,getMoonPhase:()=>0,setTimeOfDay(){},
 gameRules:{doMobSpawning:true,showCoordinates:true},getDifficulty:()=> 'normal',sendMessage:m=>messages.push(String(m)),playMusic(){},stopMusic(){},queueMusic(){},playSound(){},
 getDimension(id){
  const full=id.includes(':')?id:'minecraft:'+id;
  if(full.startsWith('hakkai:')&&registry.active&&!registry.dimensions.has(full)){problems.push(`getDimension ${full}`);throw Error(`Invalid dimension '${full}'`);}
  return dimension(full);
 },
 tickingAreaManager:{hasTickingArea:()=>false,removeTickingArea(){},createTickingArea:()=>Promise.resolve(),addTickingArea:()=>Promise.resolve()},
 structureManager:{place(id){id=typeof id==='string'?id:id?.id;if(registry.active&&String(id).startsWith('hakkai:')&&!registry.structures.has(id))problems.push(`structure ${id}`);placed.push(id);},get:()=>undefined,getWorldStructureIds:()=>[]},
 scoreboard:{getObjective:()=>undefined,addObjective:()=>({setScore(){},getScore:()=>0,addScore(){}}),getObjectives:()=>[]}
};
export function emit(name,value){if(name==='world.after.worldLoad')ready=true;const fns=listeners.get(name);if(!fns?.length)throw Error('missing listener: '+name);let last;for(const fn of fns)last=fn(value);return last;}
export function hasListener(name){return Boolean(listeners.get(name)?.length);}
export function listenerCount(name){return listeners.get(name)?.length??0;}
export async function advance(ticks){
 for(let i=0;i<ticks;i++){
  system.currentTick++;const t=system.currentTick;
  for(const timer of [...intervals])if(t%timer.n===0)timer.fn();
  for(const timer of timers.filter(x=>x.at<=t)){timers.splice(timers.indexOf(timer),1);timer.fn();}
  await Promise.resolve();
 }
}
