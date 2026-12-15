import {test} from 'node:test';import assert from 'node:assert/strict';
import {WORKS,WORKSHOP_STATIONS,worksBlueprint,siteIssue,siteCorner,clearable,createKingdomWorks} from '../addons/hakkai/BehaviorPack/scripts/kingdom_works.js';
import {readKingdomState} from '../addons/hakkai/BehaviorPack/scripts/kingdom_state.js';

const charter={v:1,name:'風見の国',owner:'founder',dimension:'minecraft:overworld',bell:{x:0,y:65,z:0}};
// Flat grass world at y=64 (surface blocks), air above.
function fakeWorld(){
 const blocks=new Map(),k=(x,y,z)=>`${x},${y},${z}`,entities=[];
 const typeAt=(x,y,z)=>blocks.get(k(x,y,z))??(y<=64?'minecraft:grass_block':'minecraft:air');
 const d={id:'minecraft:overworld',isChunkLoaded:()=>true,
  getBlock:p=>({typeId:typeAt(p.x,p.y,p.z),setPermutation(perm){if(perm.fail)throw Error('refused');blocks.set(k(p.x,p.y,p.z),perm.id);}}),
  getEntities:({location,maxDistance})=>entities.filter(e=>Math.hypot(e.location.x-location.x,e.location.y-location.y,e.location.z-location.z)<=maxDistance),
  spawnParticle(){},playSound(){}};
 return {blocks,typeAt,d,entities,set:(x,y,z,id)=>blocks.set(k(x,y,z),id)};
}
function villager(id,x,z){return {id,typeId:'minecraft:villager_v2',isValid:true,location:{x,y:65,z},getComponent:()=>undefined};}
function setup({treasury=200,people}={}){
 const w=fakeWorld(),state=readKingdomState({getDynamicProperty:()=>undefined},charter);state.treasury=treasury;
 const t={key:state.members[0].key,d:w.d,l:{x:0,y:65,z:0}},tick={n:0},told=[],errors=[],saves=[];
 const citizens=people??[villager('v1',-6,0),villager('v2',-7,0)];
 // The walker moves straight one block per call along the route.
 const walk=(e,dx,dz)=>{const n=Math.hypot(dx,dz)||1;e.location={...e.location,x:e.location.x+dx/n*.5,z:e.location.z+dz/n*.5};};
 let claimedOther=new Set();
 const works=createKingdomWorks({now:()=>tick.n,getState:()=>state,saveState:s=>saves.push(s.orders.map(o=>o.i)),townOf:()=>t,citizens:()=>citizens,walk,resolve:(id,states)=>({id,states}),tell:(_t,m)=>told.push(m),report:(...a)=>errors.push(a),claimed:()=>claimedOther,typeAt:(_d,x,y,z)=>w.typeAt(x,y,z)});
 const run=n=>{for(let i=0;i<n;i++){tick.n++;works.tick();}};
 return {w,state,t,works,run,told,errors,saves,citizens,setClaimed:s=>claimedOther=s};
}

test('every building has a sane plan: house beds and lantern, workshop station, tower watch post high enough, farm water and wheat',()=>{
 const house=worksBlueprint('house');
 assert.equal(house.filter(b=>b.type==='minecraft:bed').length,4,'two beds of two halves');
 assert.deepEqual(house.filter(b=>b.type==='minecraft:bed').map(b=>b.states.head_piece_bit),[false,true,false,true]);
 assert.ok(house.some(b=>b.type==='minecraft:lantern'));
 for(const y of [1,2])assert.ok(!house.some(b=>b.x===2&&b.z===0&&b.y===y),'door gap');
 for(const [id] of WORKSHOP_STATIONS)assert.equal(worksBlueprint('workshop',id).filter(b=>b.type===id).length,1);
 assert.throws(()=>worksBlueprint('workshop','minecraft:tnt'));assert.throws(()=>worksBlueprint('castle'));
 const tower=worksBlueprint('tower');assert.equal(tower.find(b=>b.type==='hakkai:watch_post').y,6);
 const farm=worksBlueprint('farm');assert.equal(farm.filter(b=>b.type==='minecraft:wheat').length,8);assert.equal(farm.filter(b=>b.type==='minecraft:water').length,1);
 for(const kind of Object.keys(WORKS)){const plan=worksBlueprint(kind);
  for(const b of plan){assert.ok(b.x>=0&&b.x<5&&b.z>=0&&b.z<5&&b.y>=0&&b.y<WORKS[kind].height,`${kind} ${b.x},${b.y},${b.z}`);}
  assert.equal(new Set(plan.map(b=>`${b.x},${b.y},${b.z}`)).size,plan.length,`${kind} has no duplicate cells`);
  // Every block rests on something already placed (or the ground) when it is placed.
  const placed=new Set();for(const b of plan){if(b.y>0&&!/lantern|wheat|bed|watch_post/.test(b.type)){const below=[[0,-1,0],[1,0,0],[-1,0,0],[0,0,1],[0,0,-1]].some(([dx,dy,dz])=>placed.has(`${b.x+dx},${b.y+dy},${b.z+dz}`));assert.ok(below,`${kind} floating ${b.x},${b.y},${b.z}`);}placed.add(`${b.x},${b.y},${b.z}`);}
  // Costs are paid in treasury goods: a full day's output of a mid village (~8) buys a farm in 3 days.
  assert.ok(WORKS[kind].cost>=20&&WORKS[kind].cost<=40);
 }
});


test('the war headquarters plan: lodestone war table, cartography desk, rooftop beacon and a south door',()=>{
 const hq=worksBlueprint('hq');
 assert.equal(hq.filter(b=>b.type==='minecraft:lodestone').length,1,'戦図の台座');
 assert.equal(hq.filter(b=>b.type==='minecraft:cartography_table').length,1,'戦図の机');
 assert.equal(hq.filter(b=>b.type==='minecraft:campfire').length,1,'屋上の狼煙');
 assert.equal(hq.filter(b=>b.type==='minecraft:lantern').length,4,'灯り 4');
 for(const y of [1,2])assert.ok(!hq.some(b=>b.x===2&&b.z===0&&b.y===y),'南の入口は開いている');
 assert.equal(hq.filter(b=>b.x===2&&b.z===2&&b.y===0).length,1,'中央の床は台座（ロードストーン）だけ');
});
test('sites need solid ground, free space or plants only, inside the village, away from the bell and other sites',()=>{
 const w=fakeWorld(),at={x:10,y:65,z:0},c=siteCorner(at),opts={bell:{x:0,y:65,z:0},reach:24};
 assert.equal(siteIssue(w.typeAt,c,'house',opts),undefined);
 assert.equal(siteIssue(w.typeAt,siteCorner({x:1,y:65,z:1}),'house',opts),'bell');
 assert.equal(siteIssue(w.typeAt,siteCorner({x:30,y:65,z:0}),'house',opts),'far');
 assert.equal(siteIssue(w.typeAt,c,'house',{...opts,reach:60}),undefined);
 assert.equal(siteIssue(w.typeAt,c,'house',{...opts,orders:[{at:{x:12,y:65,z:2}}]}),'overlap');
 w.set(c.x+1,66,c.z+1,'minecraft:short_grass');w.set(c.x+2,65,c.z+2,'minecraft:poppy');assert.equal(siteIssue(w.typeAt,c,'house',opts),undefined,'plants are cut');
 w.set(c.x+3,67,c.z+3,'minecraft:chest');assert.equal(siteIssue(w.typeAt,c,'house',opts),'occupied');
 const v=fakeWorld();v.set(c.x,64,c.z,'minecraft:water');assert.equal(siteIssue(v.typeAt,c,'farm',opts),'ground');
 assert.equal(siteIssue(()=>undefined,c,'farm',opts),'unloaded');assert.equal(siteIssue(w.typeAt,c,'castle',opts),'kind');
 assert.ok(clearable('minecraft:air')&&clearable('minecraft:tall_grass')&&!clearable('minecraft:oak_log')&&!clearable(undefined));
});

test('orders are paid from the treasury, limited per village and in total, and cancelled with a refund of the unbuilt share',()=>{
 const f=setup({treasury:50});const m=f.state.members[0];
 assert.equal(f.works.order(f.state,m,f.t,{x:10,y:65,z:0},'house').result,'ok');assert.equal(f.state.treasury,10);
 assert.equal(f.works.order(f.state,m,f.t,{x:-10,y:65,z:0},'farm').result,'busy');
 assert.equal(f.works.order(f.state,{key:'nope'},f.t,{x:-10,y:65,z:0},'farm').result,'member');
 const o=f.state.orders[0];o.i=Math.floor(o.total/2);
 const r=f.works.cancel(f.state,o.id);assert.equal(r.result,'ok');assert.equal(r.refund,Math.floor(40*(o.total-o.i)/o.total));assert.equal(f.state.orders.length,0);
 assert.equal(f.works.cancel(f.state,o.id).result,'missing');
 assert.deepEqual(f.works.order(f.state,m,f.t,{x:10,y:65,z:0},'house'),{result:'treasury',cost:40});
 const g=setup({treasury:500});for(let i=0;i<4;i++){g.state.members.push({key:`k${i}`,name:`村${i}`});g.works.order(g.state,g.state.members.at(-1),g.t,{x:-16+i*8,y:65,z:12},'farm');}
 assert.equal(g.state.orders.length,4);assert.equal(g.works.order(g.state,g.state.members[0],g.t,{x:10,y:65,z:-12},'farm').result,'total');
 assert.equal(g.works.order(g.state,g.state.members[0],g.t,{x:0,y:65,z:-12},'castle').result,'kind');
});

test('a villager walks to the site and builds the farm block by block, then the order completes and is reported',()=>{
 const f=setup();const m=f.state.members[0],corner=siteCorner({x:10,y:65,z:0});
 assert.equal(f.works.order(f.state,m,f.t,{x:10,y:65,z:0},'farm').result,'ok');
 f.run(8);assert.ok(f.works.claimed().has('v1'),'the nearest adult is chosen');assert.match(f.told[0],/建設が始まりました/);
 f.run(8*200);
 assert.equal(f.state.orders.length,0,`orders left: ${JSON.stringify(f.state.orders)} errors ${JSON.stringify(f.errors)}`);
 for(const b of worksBlueprint('farm'))assert.equal(f.w.typeAt(corner.x+b.x,corner.y+b.y,corner.z+b.z),b.type);
 assert.match(f.told.at(-1),/共同畑が完成/);assert.match(f.state.history.at(-1),/共同畑が完成/);
 assert.equal(f.works.claimed().size,0);
 const v=f.citizens[0];assert.ok(Math.hypot(v.location.x-(corner.x+2.5),v.location.z-(corner.z+2.5))<=6.5,'built from within reach');
});

test('foreign blocks pause construction without being overwritten; villagers busy rebuilding are not taken',()=>{
 const f=setup();const m=f.state.members[0],corner=siteCorner({x:10,y:65,z:0});
 f.setClaimed(new Set(['v1']));
 f.works.order(f.state,m,f.t,{x:10,y:65,z:0},'house');f.run(8);assert.ok(f.works.claimed().has('v2'));assert.ok(!f.works.claimed().has('v1'));
 // Someone puts a chest on the third floor block before it is built.
 f.w.set(corner.x,65,corner.z+2,'minecraft:chest');
 f.run(8*120);
 const o=f.state.orders[0];assert.equal(o.state,'blocked');assert.equal(f.w.typeAt(corner.x,65,corner.z+2),'minecraft:chest');assert.equal(f.told.filter(s=>/中断/.test(s)).length,1,'told once');
 f.w.blocks.delete(`${corner.x},65,${corner.z+2}`);f.run(8*400);
 assert.equal(f.state.orders.length,0);assert.equal(f.w.typeAt(corner.x+1,66,corner.z+2),'minecraft:bed');
});

test('no villager nearby: waits and tells once; a refused placement is retried, not skipped',()=>{
 const f=setup({people:[]});f.works.order(f.state,f.state.members[0],f.t,{x:10,y:65,z:0},'farm');f.run(8*5);
 assert.equal(f.told.filter(s=>/いません/.test(s)).length,1);assert.equal(f.state.orders[0].i,0);
 const g=setup();let fail=true;const orig=g.w.d.getBlock;g.w.d.getBlock=p=>{const b=orig(p);const set=b.setPermutation;b.setPermutation=perm=>fail?(()=>{throw Error('refused')})():set(perm);return b;};
 g.works.order(g.state,g.state.members[0],g.t,{x:10,y:65,z:0},'farm');g.run(8*60);
 assert.equal(g.state.orders[0].i,0);assert.ok(g.errors.length>0);
 fail=false;g.run(8*200);assert.equal(g.state.orders.length,0);
});
