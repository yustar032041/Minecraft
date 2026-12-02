import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {vesselStep,collectVessel,analyzeVessel,helmMotion,createCruiseController,HELM,PROPELLER,BALLOON,VESSEL_ERRORS} from '../Hakkai_v7.1.0/BehaviorPack/scripts/vessel.js';
import {kineticNetwork} from '../Hakkai_v7.1.0/BehaviorPack/scripts/factory_network.js';
import {collectStructure,toggleJointCluster} from '../Hakkai_v7.1.0/BehaviorPack/scripts/factory_motion.js';
const key=p=>`${p.x},${p.y},${p.z}`,P=(x,y,z)=>({x,y,z});
const perm=(typeId,states={})=>({typeId,type:{id:typeId},states,getAllStates:()=>({...states}),getState:k=>states[k],withState:(k,v)=>perm(typeId,{...states,[k]:v})});
class Item{constructor(typeId,amount=1,nameTag=''){Object.assign(this,{typeId,amount,nameTag});}clone(){return new Item(this.typeId,this.amount,this.nameTag);}}
class Container{constructor(n=27){this.items=Array(n).fill(undefined);this.size=n;}getItem(i){return this.items[i]?.clone();}setItem(i,v){this.items[i]=v?.clone();}}
function world(){
 const cells=new Map(),inv=new Map(),entities=[],spawned=[];let writes=0;
 const d={id:'minecraft:overworld',heightRange:{min:-64,max:320},unloaded:new Set(),failAt:0,
  isChunkLoaded:p=>!d.unloaded.has(key(p)),getBlockFromRay:()=>undefined,getEntities:()=>entities.filter(e=>e.isValid),spawnItem:(item,l)=>spawned.push({item,l}),
  getBlock:p=>{const k=key(p);return {...p,location:p,dimension:d,get typeId(){return (cells.get(k)??perm('minecraft:air')).typeId;},get permutation(){return cells.get(k)??perm('minecraft:air');},
   getComponent:n=>n==='minecraft:inventory'&&(cells.get(k)?.typeId==='minecraft:barrel')?{container:inv.get(k)??(inv.set(k,new Container()),inv.get(k))}:undefined,
   setPermutation(v){writes++;if(writes===d.failAt)throw Error('injected');if(v.typeId!=='minecraft:barrel')inv.delete(k);else inv.set(k,new Container());cells.set(k,v);},
   setType(id){writes++;if(writes===d.failAt)throw Error('injected');inv.delete(k);cells.set(k,perm(id));}};}};
 const put=(p,id,states={})=>{cells.set(key(p),perm(id,states));return d.getBlock(p);};
 const entity=(typeId,l,id=typeId+entities.length)=>{const e={id,typeId,isValid:true,location:{...l},rot:{x:0,y:0},getRotation(){return this.rot;},teleport(n,o){this.location={...n};if(o?.rotation)this.rot=o.rotation;}};entities.push(e);return e;};
 return {d,cells,inv,put,get:p=>d.getBlock(p),entity,entities,spawned};
}
const resolve=id=>perm(id,id==='minecraft:water'?{liquid_depth:0}:{});
const deps={kineticNetwork,resolve};
// A 5x3 plank deck at y=63 floating on an ocean, helm in the middle,
// a wind rotor (y>=64, open sky) driving a propeller through a shaft.
function ship({wind=true,extra=()=>{}}={}){
 const w=world();
 for(let x=-6;x<=10;x++)for(let z=-5;z<=5;z++)for(let y=58;y<=63;y++)w.put(P(x,y,z),'minecraft:water',{liquid_depth:0});
 for(let x=0;x<5;x++)for(let z=-1;z<=1;z++)w.put(P(x,63,z),'minecraft:oak_planks');
 const helm=w.put(P(2,64,0),HELM,{'hakkai:facing':0});
 w.put(P(0,64,0),PROPELLER);w.put(P(0,64,1),'hakkai:shaft');if(wind)w.put(P(0,65,1),'hakkai:wind_rotor');
 extra(w);return {...w,helm:()=>w.get(P(...[w.helmAt?.x??2,w.helmAt?.y??64,w.helmAt?.z??0]))};
}
test('a powered water ship sails forward, carrying its rider and re-flooding its wake',()=>{
 const s=ship(),rider=s.entity('minecraft:player',{x:1.5,y:64,z:-.5}),swimmer=s.entity('minecraft:cod',{x:-4.5,y:62,z:3.5});
 const info=analyzeVessel(s.d,collectVessel(s.d,P(2,64,0)).parts,deps);assert.equal(info.mode,'water');assert.equal(info.powered,true);assert.equal(info.waterline,63);assert.equal(info.interval,20);
 const r=vesselStep(s.get(P(2,64,0)),helmMotion(0,'forward'),deps);assert.equal(r.ok,true,r.reason);assert.equal(r.count,19);
 assert.equal(s.get(P(3,64,0)).typeId,HELM);assert.equal(s.get(P(5,63,0)).typeId,'minecraft:oak_planks');assert.equal(s.get(P(0,63,0)).typeId,'minecraft:water','wake refills from outside water');
 assert.deepEqual(rider.location,{x:2.5,y:64,z:-.5});assert.deepEqual(swimmer.location,{x:-4.5,y:62,z:3.5});assert.equal(s.get(P(1,65,1)).typeId,'hakkai:wind_rotor');
});
test('ships do not move without power, onto land, vertically, or into strangers',()=>{
 let s=ship({wind:false});assert.equal(vesselStep(s.get(P(2,64,0)),helmMotion(0,'forward'),deps).reason,'power');
 s=ship();for(let z=-1;z<=1;z++)s.put(P(5,62,z),'minecraft:sand');const before=[...s.cells.entries()].map(([k,v])=>k+v.typeId).sort();
 assert.equal(vesselStep(s.get(P(2,64,0)),helmMotion(0,'forward'),deps).reason,'shallow');assert.deepEqual([...s.cells.entries()].map(([k,v])=>k+v.typeId).sort(),before);
 assert.equal(vesselStep(s.get(P(2,64,0)),helmMotion(0,'up'),deps).reason,'water_vertical');
 s=ship();s.entity('minecraft:drowned',{x:5.5,y:62.2,z:.5});assert.equal(vesselStep(s.get(P(2,64,0)),helmMotion(0,'forward'),deps).reason,'entity');
 s=ship();const item=s.entity('minecraft:item',{x:5.5,y:63.1,z:.5}),bird=s.entity('minecraft:parrot',{x:5.5,y:66,z:2.5});assert.equal(vesselStep(s.get(P(2,64,0)),helmMotion(0,'forward'),deps).ok,true,'items and clear outsiders do not block');assert.deepEqual(bird.location,{x:5.5,y:66,z:2.5});
 s=ship();s.put(P(5,63,0),'minecraft:stone');assert.equal(vesselStep(s.get(P(2,64,0)),helmMotion(0,'forward'),deps).reason,'blocked');
 s=ship();s.d.unloaded.add(key(P(5,63,1)));assert.equal(vesselStep(s.get(P(2,64,0)),helmMotion(0,'forward'),deps).reason,'unloaded');
});
test('cargo barrels keep every item when the ship turns and their facing rotates',()=>{
 const s=ship(),barrel=s.put(P(4,64,0),'minecraft:barrel',{facing_direction:5});const c=barrel.getComponent('minecraft:inventory').container;c.setItem(0,new Item('minecraft:diamond',3,'keep'));c.setItem(5,new Item('minecraft:bread',7));
 const pilot=s.entity('minecraft:player',{x:3.5,y:64,z:.5});pilot.rot={x:0,y:-90};
 const r=vesselStep(s.get(P(2,64,0)),helmMotion(0,'turn_right'),deps);assert.equal(r.ok,true,r.reason);
 const moved=s.get(P(2,64,2));assert.equal(moved.typeId,'minecraft:barrel');assert.equal(moved.permutation.getState('facing_direction'),3);
 const mc=moved.getComponent('minecraft:inventory').container;assert.equal(mc.getItem(0).nameTag,'keep');assert.equal(mc.getItem(0).amount,3);assert.equal(mc.getItem(5).amount,7);
 assert.equal(s.get(P(2,64,0)).permutation.getState('hakkai:facing'),1);assert.deepEqual(pilot.location,{x:2.5,y:64,z:1.5});assert.equal(pilot.rot.y,0);
});
test('a failed write rolls back blocks and returns cargo without duplicating it',()=>{
 for(const failAt of [1,5,12,20,30,38,41,43]){
  const s=ship(),barrel=s.put(P(4,64,0),'minecraft:barrel');barrel.getComponent('minecraft:inventory').container.setItem(0,new Item('minecraft:emerald',9));
  const snap=()=>[...s.cells.entries()].filter(([,v])=>v.typeId!=='minecraft:air').map(([k,v])=>k+v.typeId+JSON.stringify(v.states)).sort(),before=snap();s.d.failAt=failAt;
  const r=vesselStep(s.get(P(2,64,0)),helmMotion(0,'forward'),deps);assert.equal(r.ok,false);
  assert.deepEqual(snap(),before,`failAt ${failAt}`);
  let total=s.spawned.reduce((n,x)=>n+x.item.amount,0);for(const c of s.inv.values())for(const it of c.items)if(it?.typeId==='minecraft:emerald')total+=it.amount;assert.equal(total,9,`failAt ${failAt}`);
 }
});
test('an airship needs enough balloons to climb, may always descend and is powered by its own engine',()=>{
 const w=world();for(let x=0;x<3;x++)w.put(P(x,100,0),'minecraft:oak_planks');w.put(P(1,101,0),HELM,{'hakkai:facing':0});w.put(P(0,101,0),PROPELLER);w.put(P(0,101,1),'hakkai:shaft');w.put(P(0,102,1),'hakkai:wind_rotor');
 assert.equal(vesselStep(w.get(P(1,101,0)),helmMotion(0,'forward'),deps).reason,'not_afloat','no balloons: treated as a ship, not afloat');
 w.put(P(2,101,0),BALLOON);let info=analyzeVessel(w.d,collectVessel(w.d,P(1,101,0)).parts,deps);assert.equal(info.mode,'air');assert.equal(info.airborne,true);assert.equal(info.mass,8);
 const r=vesselStep(w.get(P(1,101,0)),helmMotion(0,'up'),deps);assert.equal(r.ok,true,r.reason);assert.equal(w.get(P(1,102,0)).typeId,HELM);
 for(let x=-3;x<0;x++)w.put(P(x,101,0),'minecraft:white_wool');
 // The wool row is not attached to the hull (y differs), so add mass that is.
 for(let x=3;x<6;x++)w.put(P(x,101,0),'minecraft:white_wool');w.put(P(2,102,1),'minecraft:oak_planks');
 info=analyzeVessel(w.d,collectVessel(w.d,P(1,102,0)).parts,deps);assert.ok(info.mass>info.lift);
 assert.equal(vesselStep(w.get(P(1,102,0)),helmMotion(0,'up'),deps).reason,'lift');
 assert.equal(vesselStep(w.get(P(1,102,0)),helmMotion(0,'down'),deps).ok,true);
});
test('natural terrain is never captured as hull and hull size, helms and cargo are limited',()=>{
 const s=ship();s.put(P(5,63,0),'minecraft:stone');assert.ok(!collectVessel(s.d,P(2,64,0)).parts.some(x=>x.id==='minecraft:stone'));
 s.put(P(2,64,-1),HELM,{'hakkai:facing':0});assert.equal(collectVessel(s.d,P(2,64,0)).reason,'helms');
 const t=ship();for(let x=0;x<100;x++)t.put(P(x,62,-3),'minecraft:oak_planks');for(let z=-3;z<=-2;z++)t.put(P(0,62,z),'minecraft:oak_planks');t.put(P(0,63,-2),'minecraft:oak_planks');assert.equal(collectVessel(t.d,P(2,64,0)).reason,'size');
 const u=ship();for(let i=0;i<9;i++)u.put(P(i%5,64,(i<5?1:-1)),'minecraft:barrel');assert.equal(collectVessel(u.d,P(2,64,0)).reason,'cargo');
});
test('cruise steps once per interval and stops when the pilot leaves the vessel',()=>{
 const s=ship();let t=0;const notes=[];const pilot=s.entity('minecraft:player',{x:1.5,y:64,z:.5});
 const c=createCruiseController({deps,notice:(p,m)=>notes.push(m),now:()=>t});assert.ok(c.start(s.get(P(2,64,0)),pilot,'forward',3));
 c.tick();assert.equal(s.get(P(3,64,0)).typeId,HELM);t+=10;c.tick();assert.equal(s.get(P(3,64,0)).typeId,HELM,'waits 20 ticks at 16 RPM');t+=10;c.tick();assert.equal(s.get(P(4,64,0)).typeId,HELM);
 pilot.location={x:-10,y:70,z:-10};t+=20;c.tick();assert.ok(notes.at(-1).includes('離れました'));t+=20;c.tick();assert.equal(s.get(P(4,64,0)).typeId,HELM,'no further moves');
});
test('opt-in joint clusters move a connected payload but never terrain beyond the limit',()=>{
 const w=world();w.put(P(0,10,0),'hakkai:gantry_frame');const j=w.put(P(1,10,0),'hakkai:gantry_joint',{'hakkai:cluster':0});for(let x=2;x<5;x++)w.put(P(x,10,0),'minecraft:oak_planks');w.put(P(4,11,0),'minecraft:chest');
 assert.equal(collectStructure(w.d,P(0,10,0)).parts.length,3);assert.equal(toggleJointCluster(j),1);assert.equal(collectStructure(w.d,P(0,10,0)).parts.length,5);
 for(let x=5;x<40;x++)w.put(P(x,10,0),'minecraft:oak_planks');assert.equal(collectStructure(w.d,P(0,10,0)).reason,'size');assert.equal(toggleJointCluster(j),0);assert.equal(collectStructure(w.d,P(0,10,0)).parts.length,3);
});
test('assets, wiring and guide are present',()=>{
 const main=fs.readFileSync('Hakkai_v7.1.0/BehaviorPack/scripts/main.js','utf8');for(const s of ["ns+'vessel_helm'","ns+'motion_joint'",'cruise.tick()'])assert.ok(main.includes(s),s);
 for(const n of ['vessel_helm','vessel_propeller','vessel_balloon'])assert.ok(fs.existsSync(`Hakkai_v7.1.0/BehaviorPack/blocks/${n}.json`));
 const helm=JSON.parse(fs.readFileSync('Hakkai_v7.1.0/BehaviorPack/blocks/vessel_helm.json','utf8'))['minecraft:block'];assert.deepEqual(helm.description.states['hakkai:facing'],[0,1,2,3]);assert.ok(helm.components['hakkai:vessel_helm']);
 assert.ok(Object.values(VESSEL_ERRORS).every(x=>typeof x==='string'&&x.length));
 assert.ok(fs.readFileSync('Hakkai_v7.1.0/BehaviorPack/scripts/industry_guide.js','utf8').includes('船の舵輪'));
});
