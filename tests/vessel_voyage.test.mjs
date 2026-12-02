import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {createVoyageSystem,computePockets,transformPoint,PROFILES,segmentDuration,VESSEL_ENTITY,RESERVE,MODEL_YAW,RECORD_PREFIX} from '../Hakkai_v7.1.0/BehaviorPack/scripts/vessel_voyage.js';
import {blockVisual,cullHiddenFaces,visualProperties} from '../Hakkai_v7.1.0/BehaviorPack/scripts/vessel_visual.js';
import {VESSEL_TEXTURES,VESSEL_VISUALS} from '../Hakkai_v7.1.0/BehaviorPack/scripts/vessel_visual_table.js';
import {HULL,HELM,PROPELLER,BALLOON} from '../Hakkai_v7.1.0/BehaviorPack/scripts/vessel.js';
import {kineticNetwork} from '../Hakkai_v7.1.0/BehaviorPack/scripts/factory_network.js';

const key=p=>`${p.x},${p.y},${p.z}`,P=(x,y,z)=>({x,y,z});
const perm=(typeId,states={})=>({typeId,type:{id:typeId},states,getAllStates:()=>({...states}),getState:k=>states[k],withState:(k,v)=>perm(typeId,{...states,[k]:v})});
const resolve=(id,states)=>perm(id,{...(id==='minecraft:water'?{liquid_depth:0}:{}),...(states??{})});
class Item{constructor(typeId,amount=1,nameTag=''){Object.assign(this,{typeId,amount,nameTag});}clone(){return new Item(this.typeId,this.amount,this.nameTag);}}
class Container{constructor(n=27){this.items=Array(n).fill(undefined);this.size=n;}getItem(i){return this.items[i]?.clone();}setItem(i,v){this.items[i]=v?.clone();}}

function makeWorld(){
 const cells=new Map(),inv=new Map(),entities=new Map(),props=new Map(),spawnedItems=[];let nextId=1;const unloaded=new Set();
 const d={id:'minecraft:overworld',heightRange:{min:-64,max:320},unloaded,
  isChunkLoaded:p=>!unloaded.has(key({x:Math.floor(p.x),y:Math.floor(p.y),z:Math.floor(p.z)})),getBlockFromRay:()=>undefined,
  getBlock:p=>{const k=key(p);return {...p,location:p,dimension:d,get typeId(){return (cells.get(k)??perm('minecraft:air')).typeId;},get permutation(){return cells.get(k)??perm('minecraft:air');},
   getComponent:n=>n==='minecraft:inventory'&&cells.get(k)?.typeId==='minecraft:barrel'?{container:inv.get(k)??(inv.set(k,new Container()),inv.get(k))}:undefined,
   setPermutation(v){if(cells.get(k)?.typeId==='minecraft:barrel'&&v.typeId!=='minecraft:barrel')inv.delete(k);cells.set(k,v);},
   setType(id){inv.delete(k);cells.set(k,perm(id));}};},
  getEntities:({location,maxDistance}={})=>[...entities.values()].filter(e=>e.isValid&&(!location||Math.hypot(e.location.x-location.x,e.location.y-location.y,e.location.z-location.z)<=maxDistance)),
  spawnItem:(item,l)=>spawnedItems.push({item,l}),
  spawnEntity:(typeId,loc)=>makeEntity(typeId,loc)};
 function makeEntity(typeId,loc,extra={}){
  const id=String(nextId++),tags=new Set(),dyn=new Map(),eprops=new Map();let riders=[];const container=new Container();
  const e={id,typeId,isValid:true,location:{...loc},rot:{x:0,y:0},dimension:d,path:[],...extra,
   teleport(l,o){this.location={...l};if(o?.rotation)this.rot={...o.rotation};this.path.push({...l,yaw:this.rot.y});for(const r of riders)r.location={x:l.x,y:l.y+1,z:l.z};},
   setRotation(r){this.rot={...r};},getRotation(){return this.rot;},
   setProperty(k,v){eprops.set(k,v);},getProperty(k){return eprops.get(k);},
   addTag(t){tags.add(t);},removeTag(t){tags.delete(t);},hasTag(t){return tags.has(t);},
   setDynamicProperty(k,v){if(v===undefined)dyn.delete(k);else dyn.set(k,v);},getDynamicProperty(k){return dyn.get(k);},
   getComponent(n){
    if(n==='minecraft:rideable'&&typeId===VESSEL_ENTITY)return {addRider:r=>{if(riders.length||r.typeId==='minecraft:item')return false;riders.push(r);r.vehicle=e;return true;},getRiders:()=>riders.filter(r=>r.isValid),ejectRider:r=>{riders=riders.filter(x=>x!==r);r.vehicle=undefined;}};
    if(n==='minecraft:inventory'&&typeId===VESSEL_ENTITY)return {container};
    if(n==='minecraft:riding')return this.vehicle?{entityRidingOn:this.vehicle}:undefined;
    return undefined;},
   remove(){this.isValid=false;entities.delete(id);for(const r of riders)r.vehicle=undefined;riders=[];}};
  entities.set(id,e);return e;
 }
 const world={getDynamicProperty:k=>props.get(k),setDynamicProperty:(k,v)=>{if(v===undefined)props.delete(k);else props.set(k,v);},getDynamicPropertyIds:()=>[...props.keys()],
  getEntity:id=>{const e=entities.get(id);return e?.isValid?e:undefined;},getDimension:()=>d};
 const put=(p,id,states={})=>{cells.set(key(p),perm(id,states));return d.getBlock(p);};
 const get=p=>d.getBlock(p);
 const mob=(typeId,l)=>makeEntity(typeId,l);
 return {d,world,cells,inv,entities,props,put,get,mob,spawnedItems};
}
// 5x3 plank boat at y=63 on an ocean (y 58..63), helm at (2,64,0), wind-driven propeller.
function boat(extra=()=>{}){
 const w=makeWorld();
 for(let x=-8;x<=16;x++)for(let z=-8;z<=8;z++)for(let y=58;y<=63;y++)w.put(P(x,y,z),'minecraft:water',{liquid_depth:0});
 for(let x=0;x<5;x++)for(let z=-1;z<=1;z++)w.put(P(x,63,z),'minecraft:oak_planks');
 w.put(P(2,64,0),HELM,{'hakkai:facing':0});w.put(P(0,64,0),PROPELLER);w.put(P(0,64,1),'hakkai:shaft');w.put(P(0,65,1),'hakkai:wind_rotor');
 extra(w);
 let t=1000;const notes=[];
 const sys=createVoyageSystem({world:w.world,resolve,kineticNetwork,ItemStack:Item,notice:(p,m)=>notes.push(m),now:()=>t,report:(w,e)=>{if(process.env.DBG)console.log("REPORT",w,e?.stack??e);}});
 const run=(n=400)=>{for(let i=0;i<n;i++){t++;sys.tick();if(!sys.voyages.size)return i;}return n;};
 return {...w,sys,notes,run,tick:()=>{t++;sys.tick();},time:()=>t,setTime:v=>{t=v;}};
}
const blocksSnapshot=w=>[...w.cells.entries()].filter(([,v])=>v.typeId!=='minecraft:air'&&v.typeId!=='minecraft:water').map(([k,v])=>`${k} ${v.typeId} ${JSON.stringify(v.states)}`).sort();
const shifted=(snap,dx)=>snap.map(s=>{const [k,...rest]=s.split(' ');const [x,y,z]=k.split(',').map(Number);return `${x+dx},${y},${z} ${rest.join(' ')}`;}).sort();

test('a ship glides forward one block and turns back into identical blocks',()=>{
 const s=boat(),before=blocksSnapshot(s);const pilot=s.mob('minecraft:player',{x:1.5,y:64,z:-.5});
 const r=s.sys.start(s.get(P(2,64,0)),pilot,'forward',1);assert.equal(r.ok,true,r.reason);assert.equal(r.count,19);
 assert.deepEqual(blocksSnapshot(s),before,'blocks remain for one tick so the stand-ins can appear first');
 const stand=[...s.entities.values()].filter(e=>e.typeId===VESSEL_ENTITY);assert.equal(stand.length,19);assert.ok(stand.every(e=>e.rot.y===MODEL_YAW));
 s.tick();
 assert.equal(s.get(P(2,63,0)).typeId,RESERVE,'hull cells are reserved while moving');assert.equal(s.get(P(3,64,0)).typeId,RESERVE);assert.equal(s.get(P(0,63,0)).typeId,RESERVE,'the stern stays covered until the hull has left it');
 assert.equal(pilot.vehicle?.typeId,VESSEL_ENTITY,'the pilot sits on the deck block under them');
 assert.equal(s.get(P(2,63,0)).permutation.getState('hakkai:solid'),true,'hull cells can be stood on');
 assert.ok(s.props.has(RECORD_PREFIX+r.voyage.id),'voyage is recoverable');
 const helmEntity=stand.find(e=>e.getDynamicProperty('hakkai:block').includes(HELM));
 s.run();
 assert.deepEqual(blocksSnapshot(s),shifted(before,1),'every block and state arrives one block east');
 assert.equal(s.get(P(0,63,0)).typeId,'minecraft:water','the wake refills with water');
 assert.equal([...s.entities.values()].filter(e=>e.typeId===VESSEL_ENTITY).length,0);assert.ok(!s.props.has(RECORD_PREFIX+r.voyage.id));
 assert.equal(pilot.vehicle,undefined);assert.ok(Math.abs(pilot.location.x-2.5)<1e-9&&Math.abs(pilot.location.z+.5)<1e-9&&pilot.location.y===64,'pilot is put back at the same spot on deck');
 const xs=helmEntity.path.map(p=>p.x);for(let i=1;i<xs.length;i++){assert.ok(xs[i]>=xs[i-1]-1e-9,'monotonic');assert.ok(xs[i]-xs[i-1]<.12,'no jump larger than an eased sub-step');}
 assert.ok(xs.some(x=>x>2.6&&x<3.4),'the helm passed through intermediate positions');assert.ok(Math.abs(xs.at(-1)-3.5)<1e-9);
});

test('stand-ins show the block faces and hide faces between solid neighbours',()=>{
 const plank=blockVisual('minecraft:oak_planks',perm('minecraft:oak_planks'));
 const path=VESSEL_TEXTURES[plank.faces[0]];assert.equal(path,'textures/blocks/planks_oak');assert.equal(plank.mat,0);
 const parts=[{id:'minecraft:oak_planks',cell:P(0,0,0),visual:blockVisual('minecraft:oak_planks')},{id:'minecraft:oak_planks',cell:P(1,0,0),visual:blockVisual('minecraft:oak_planks')},{id:'minecraft:glass',cell:P(0,1,0),visual:blockVisual('minecraft:glass')},{id:'minecraft:glass',cell:P(1,1,0),visual:blockVisual('minecraft:glass')}];
 cullHiddenFaces(parts);assert.equal(parts[0].visual.faces[4],0,'east face behind a plank is hidden');assert.notEqual(parts[0].visual.faces[0],0,'the plank top under see-through glass stays visible');assert.equal(parts[2].visual.faces[4],0,'faces between identical glass blocks are hidden');assert.notEqual(parts[2].visual.faces[0],0);assert.equal(parts[2].visual.mat,1);
});

test('a three-block cruise accelerates, holds speed and decelerates without jolts',()=>{
 const s=boat(),pilot=s.mob('minecraft:player',{x:1.5,y:64,z:.5});
 const r=s.sys.start(s.get(P(2,64,0)),pilot,'forward',3);assert.equal(r.ok,true,r.reason);
 const helm=[...s.entities.values()].find(e=>e.typeId===VESSEL_ENTITY&&e.getDynamicProperty('hakkai:block').includes(HELM));
 s.run();assert.equal(s.get(P(5,64,0)).typeId,HELM);
 const xs=helm.path.map(p=>p.x),dv=[];for(let i=1;i<xs.length;i++)dv.push(xs[i]-xs[i-1]);
 const peak=Math.max(...dv);assert.ok(Math.abs(peak-1/20)<.006,`cruise speed 1 block per 20 ticks at 16 RPM, got ${peak}`);
 for(let i=1;i<dv.length;i++)assert.ok(Math.abs(dv[i]-dv[i-1])<.01,'speed changes gradually between segments');
});

test('turning moves blocks along an arc, rotates the hull and keeps barrel cargo',()=>{
 const s=boat(w=>{w.put(P(4,64,0),'minecraft:barrel',{facing_direction:5});w.get(P(4,64,0)).getComponent('minecraft:inventory').container.setItem(3,new Item('minecraft:diamond',5,'keep'));});
 const r=s.sys.start(s.get(P(2,64,0)),undefined,'turn_right',1);assert.equal(r.ok,true,r.reason);
 const barrelEntity=[...s.entities.values()].find(e=>e.typeId===VESSEL_ENTITY&&e.getDynamicProperty('hakkai:block').includes('barrel'));
 s.tick();assert.equal(barrelEntity.getComponent('minecraft:inventory').container.getItem(3).nameTag,'keep','cargo rides in the stand-in');
 s.run();
 const b=s.get(P(2,64,2));assert.equal(b.typeId,'minecraft:barrel');assert.equal(b.permutation.getState('facing_direction'),3);
 assert.equal(b.getComponent('minecraft:inventory').container.getItem(3).amount,5);
 assert.equal(s.get(P(2,64,0)).permutation.getState('hakkai:facing'),1);
 const mid=barrelEntity.path[Math.floor(barrelEntity.path.length/2)];const radius=Math.hypot(mid.x-2.5,mid.z-.5);assert.ok(Math.abs(radius-2)<1e-6,'stays on the arc');
 assert.ok(mid.yaw>MODEL_YAW&&mid.yaw<MODEL_YAW+90);assert.equal(barrelEntity.path.at(-1).yaw,MODEL_YAW+90);
});

test('the inside of an open boat stays dry while it sails',()=>{
 const s=boat(w=>{for(let x=0;x<5;x++)for(let z=-1;z<=1;z++)w.put(P(x,62,z),'minecraft:oak_planks');
  for(let x=0;x<5;x++)for(let z=-1;z<=1;z++){const edge=x===0||x===4||z===-1||z===1;w.put(P(x,63,z),edge?'minecraft:oak_planks':'minecraft:air');}
  w.put(P(2,64,0),'minecraft:air');w.put(P(2,64,-1),HELM,{'hakkai:facing':0});});
 const pockets=computePockets(s.d,[...s.cells.entries()].filter(([,v])=>v.typeId==='minecraft:oak_planks'||v.typeId===HELM||v.typeId===PROPELLER||v.typeId==='hakkai:shaft'||v.typeId==='hakkai:wind_rotor').map(([k])=>{const [x,y,z]=k.split(',').map(Number);return {x,y,z};}),63).pockets;
 assert.deepEqual(pockets.map(key).sort(),['1,63,0','2,63,0','3,63,0']);
 const r=s.sys.start(s.get(P(2,64,-1)),undefined,'forward',2);assert.equal(r.ok,true,r.reason);s.run();
 for(const x of [3,4,5])assert.equal(s.get(P(x,63,0)).typeId,'minecraft:air','dry interior moved with the boat');
 assert.equal(s.get(P(1,63,0)).typeId,'minecraft:water');assert.equal(s.get(P(6,63,0)).typeId,'minecraft:oak_planks');
});

test('obstacles, strangers and missing power stop a ship before anything changes',()=>{
 let s=boat(w=>w.put(P(0,65,1),'minecraft:air'));assert.equal(s.sys.start(s.get(P(2,64,0)),undefined,'forward',1).reason,'power');
 s=boat(w=>w.put(P(5,63,0),'minecraft:stone'));let r=s.sys.start(s.get(P(2,64,0)),undefined,'forward',1);assert.equal(r.reason,'blocked');assert.equal(r.block,'minecraft:stone');
 s=boat();s.mob('minecraft:drowned',{x:5.5,y:62.3,z:.5});assert.equal(s.sys.start(s.get(P(2,64,0)),undefined,'forward',1).reason,'entity');
 s=boat(w=>{for(let z=-1;z<=1;z++)w.put(P(5,62,z),'minecraft:sand');});assert.equal(s.sys.start(s.get(P(2,64,0)),undefined,'forward',1).reason,'shallow');
 s=boat(w=>w.put(P(0,65,-1),'minecraft:stone'));assert.equal(s.sys.start(s.get(P(2,64,0)),undefined,'turn_right',1).reason,'sweep','a turn checks the whole swept area');
 assert.equal([...s.entities.values()].filter(e=>e.typeId===VESSEL_ENTITY).length,0);
});

test('a change between spawning and conversion aborts cleanly',()=>{
 const s=boat(),before=blocksSnapshot(s);const r=s.sys.start(s.get(P(2,64,0)),undefined,'forward',1);assert.ok(r.ok);
 s.put(P(4,63,0),'minecraft:spruce_planks');s.run();
 assert.equal([...s.entities.values()].filter(e=>e.typeId===VESSEL_ENTITY).length,0);assert.ok(!s.props.size);
 assert.deepEqual(blocksSnapshot(s),[...before.filter(x=>!x.startsWith('4,63,0 ')),'4,63,0 minecraft:spruce_planks {}'].sort());
});

test('a cruise stops at an obstacle that appears ahead, and on request decelerates',()=>{
 let s=boat();s.sys.start(s.get(P(2,64,0)),s.mob('minecraft:player',{x:1.5,y:64,z:.5}),'forward',8);s.tick();
 s.put(P(7,63,0),'minecraft:stone');s.run();assert.equal(s.get(P(4,64,0)).typeId,HELM,'stopped with the bow just before the stone');assert.equal(s.get(P(6,63,0)).typeId,'minecraft:oak_planks');
 assert.ok(s.notes.some(n=>n.includes('ふさがって')));
 s=boat();const pilot=s.mob('minecraft:player',{x:1.5,y:64,z:.5});const r=s.sys.start(s.get(P(2,64,0)),pilot,'forward',32);for(let i=0;i<25;i++)s.tick();
 assert.ok(s.sys.requestStop(r.voyage));s.run();const helmX=[...s.cells.entries()].find(([,v])=>v.typeId===HELM)[0].split(',')[0];assert.ok(Number(helmX)<=5,`decelerated quickly, stopped at x=${helmX}`);
});

test('an airship climbs only with enough balloon lift and may always descend',()=>{
 const w=makeWorld();for(let x=0;x<3;x++)w.put(P(x,100,0),'minecraft:oak_planks');w.put(P(1,101,0),HELM,{'hakkai:facing':0});w.put(P(0,101,0),PROPELLER);w.put(P(0,101,1),'hakkai:shaft');w.put(P(0,102,1),'hakkai:wind_rotor');w.put(P(2,101,0),BALLOON);
 let t=0;const sys=createVoyageSystem({world:w.world,resolve,kineticNetwork,ItemStack:Item,now:()=>t});const run=()=>{for(let i=0;i<300&&(i===0||sys.voyages.size);i++){t++;sys.tick();}};
 assert.ok(sys.start(w.get(P(1,101,0)),undefined,'up',1).ok);run();assert.equal(w.get(P(1,102,0)).typeId,HELM);
 for(let x=3;x<9;x++)w.put(P(x,101,0),'minecraft:white_wool');
 assert.equal(sys.start(w.get(P(1,102,0)),undefined,'up',1).reason,'lift');
 assert.ok(sys.start(w.get(P(1,102,0)),undefined,'down',1).ok);run();assert.equal(w.get(P(1,101,0)).typeId,HELM);
});

test('an interrupted voyage is restored from its saved record after a restart',()=>{
 const s=boat(),before=blocksSnapshot(s);const r=s.sys.start(s.get(P(2,64,0)),undefined,'forward',1);assert.ok(r.ok);for(let i=0;i<10;i++)s.tick();
 assert.equal(s.get(P(2,64,0)).typeId,RESERVE);
 let t=s.time();if(t%20===0)t++;
 const fresh=createVoyageSystem({world:s.world,resolve,kineticNetwork,ItemStack:Item,now:()=>t});
 s.put(P(9,70,9),RESERVE);fresh.reserveTick(s.get(P(9,70,9)));assert.equal(s.get(P(9,70,9)).typeId,RESERVE,'nothing is removed before records load');
 fresh.tick();fresh.reserveTick(s.get(P(9,70,9)));assert.equal(s.get(P(9,70,9)).typeId,'minecraft:air','an unclaimed leftover reserve is removed');
 fresh.reserveTick(s.get(P(3,64,0)));assert.equal(s.get(P(3,64,0)).typeId,RESERVE,'claimed reserves stay');
 while(t%20)t++;fresh.tick();
 assert.deepEqual(blocksSnapshot(s),shifted(before,1),'blocks are placed at the segment target');
 assert.equal(s.get(P(0,63,0)).typeId,'minecraft:water','the wake under the waterline is refilled');
 assert.equal([...s.entities.values()].filter(e=>e.typeId===VESSEL_ENTITY).length,0);assert.ok(!s.props.size);
});

test('eased profiles and durations',()=>{
 for(const f of Object.values(PROFILES)){assert.equal(f(0),0);assert.equal(f(1),1);}
 assert.equal(segmentDuration('linear',20,false),20);assert.equal(segmentDuration('accel',20,false),40);assert.equal(segmentDuration('single',20,false),30);assert.equal(segmentDuration('single',5,true),20);assert.equal(segmentDuration('single',Infinity,false),30);
 const q=transformPoint({x:3.5,y:0,z:.5},{kind:'turn',step:1},{x:2.5,z:.5},1);assert.ok(Math.abs(q.x-2.5)<1e-9&&Math.abs(q.z-1.5)<1e-9);
});

test('every hull block has a stand-in appearance and the client assets match the table',()=>{
 for(const id of HULL)assert.ok(VESSEL_VISUALS[id],id);
 const client=JSON.parse(fs.readFileSync('Hakkai_v7.1.0/ResourcePack/entity/vessel_block.entity.json','utf8'))['minecraft:client_entity'].description;
 assert.equal(Object.keys(client.textures).length,VESSEL_TEXTURES.length);VESSEL_TEXTURES.forEach((t,i)=>assert.equal(client.textures[`t${i}`],t));
 for(const t of VESSEL_TEXTURES)if(!t.startsWith('textures/blocks/')||t.includes('hakkai_'))assert.ok(fs.existsSync(`Hakkai_v7.1.0/ResourcePack/${t}.png`),t);
 const vanilla=JSON.parse(fs.readFileSync('tools/data/vanilla_vessel_textures.json','utf8'));
 for(const t of VESSEL_TEXTURES)if(t.startsWith('textures/blocks/')&&!t.includes('hakkai_'))assert.ok(Object.values(vanilla).some(f=>typeof f==='object'&&Object.values(f).includes(t)),t);
 const be=JSON.parse(fs.readFileSync('Hakkai_v7.1.0/BehaviorPack/entities/vessel_block.json','utf8'))['minecraft:entity'];
 assert.ok(Object.keys(be.description.properties).length<=32);assert.ok(!be.components['minecraft:transient'],'stand-ins persist so voyages can be recovered');
 assert.equal(be.components['minecraft:physics'].has_collision,false);
 const rc=JSON.parse(fs.readFileSync('Hakkai_v7.1.0/ResourcePack/render_controllers/vessel_block.render_controllers.json','utf8')).render_controllers;
 for(const c of Object.values(rc))assert.equal(c.arrays.textures['Array.tex'].length,VESSEL_TEXTURES.length);
 const reserve=JSON.parse(fs.readFileSync('Hakkai_v7.1.0/BehaviorPack/blocks/vessel_reserve.json','utf8'))['minecraft:block'];
 assert.equal(reserve.components['minecraft:collision_box'],false);assert.equal(reserve.components['minecraft:selection_box'],false);assert.equal(reserve.permutations.length,16);assert.deepEqual(reserve.description.states['hakkai:solid'],[false,true]);
 const props=visualProperties(blockVisual('hakkai:shaft',perm('hakkai:shaft')));assert.equal(props['hakkai:shape'],1);assert.ok(props['hakkai:tex_n']>0);
 const lantern=blockVisual('minecraft:sea_lantern');assert.equal(lantern.strip,1);assert.equal(lantern.light,15);
 const main=fs.readFileSync('Hakkai_v7.1.0/BehaviorPack/scripts/main.js','utf8');for(const s of ["ns+'vessel_reserve'",'voyage.onEntityLoad','playerInteractWithEntity','voyage.tick()'])assert.ok(main.includes(s),s);
});
