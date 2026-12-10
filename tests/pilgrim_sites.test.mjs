import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pilgrimDesign,pilgrimName,PILGRIM_DESIGN_NAMES} from '../addons/hakkai/BehaviorPack/scripts/pilgrim_designs.js';
import {setupPilgrimSites,pilgrimPlan,planHeight,PILGRIM_HALF,PILGRIM_PALETTES,NATURAL_BLOCKS,OPEN_BLOCKS,PILGRIM_KEY} from '../addons/hakkai/BehaviorPack/scripts/pilgrim_sites.js';

class BlockVolume{constructor(a,b){this.from=a;this.to=b;}*cells(){const a=this.from,b=this.to;for(let x=Math.min(a.x,b.x);x<=Math.max(a.x,b.x);x++)for(let y=Math.min(a.y,b.y);y<=Math.max(a.y,b.y);y++)for(let z=Math.min(a.z,b.z);z<=Math.max(a.z,b.z);z++)yield {x,y,z};}}
function fixture({ground=80,void_=false}={}){
 const blocks=new Map(),key=l=>`${l.x},${l.y},${l.z}`,writes=[];
 const typeAt=l=>blocks.get(key(l))??(void_||l.y>ground?'minecraft:air':l.y===ground?'minecraft:grass_block':'minecraft:dirt');
 const players=[];
 const d={id:'hakkai:realm_0',
  isChunkLoaded:()=>true,
  getBlock:l=>{const t=typeAt(l);return {typeId:t,isAir:t==='minecraft:air'};},
  getPlayers:()=>players,
  containsBlock:(v,{excludeTypes})=>{for(const c of v.cells())if(!excludeTypes.includes(typeAt(c)))return true;return false;},
  fillBlocks:(v,block,{blockFilter})=>{for(const c of v.cells())if(blockFilter.includeTypes.includes(typeAt(c))){blocks.set(key(c),block);writes.push(c);}}};
 const props=new Map(),notices=[],errors=[];
 const world={getDynamicProperty:k=>props.get(k),setDynamicProperty:(k,v)=>v===undefined?props.delete(k):props.set(k,v)};
 const system={currentTick:0,runJob:gen=>{for(const _ of gen);}};
 const opts={world,system,BlockVolume,report:(w,e)=>errors.push([w,e]),notice:(p,m)=>notices.push(m),surfaceHeight:()=>void_?-1:ground,waterLevel:()=>null,landmarksWithin:()=>[],sites:()=>[],generated:()=>true};
 return {d,blocks,typeAt,players,props,notices,errors,opts,writes,player:{isValid:true,dimension:d,location:{x:60,y:ground+1,z:0}}};
}
const point={id:30,realm:0,index:3,name:'古代の境界塔',x:0,z:0};

test('the plan stays inside the 25x25 footprint, uses valid block ids and is tall',()=>{
 const van=new Set(fs.readFileSync('tests/schemas/bedrock/vanilla_block_ids_1.26.60.txt','utf8').split(/\r?\n/));
 const own=new Set(fs.readdirSync('addons/hakkai/BehaviorPack/blocks').map(f=>'hakkai:'+f.replace('.json','')));
 for(const b of new Set([...NATURAL_BLOCKS,...OPEN_BLOCKS,...PILGRIM_PALETTES.flatMap(p=>Object.values(p)),'minecraft:scaffolding']))assert.ok(van.has(b)||own.has(b)||b==='minecraft:air',b);
 for(let r=0;r<8;r++)for(let i=0;i<9;i++){const ops=pilgrimPlan(r,i);assert.ok(planHeight(ops)>=4&&planHeight(ops)<=36);for(const o of ops)if(o.a){for(const v of [o.a[0],o.a[2],o.b[0],o.b[2]])assert.ok(Math.abs(v)<=PILGRIM_HALF);assert.ok(o.a[1]>=0);}}
});

test('approaching a bare point builds the structure once on the ground, clearing only natural blocks',()=>{
 const f=fixture();f.players.push(f.player);f.blocks.set('2,81,2','minecraft:oak_log');f.blocks.set('2,82,2','minecraft:oak_leaves');
 const s=setupPilgrimSites(f.opts);s.tick(f.player,0,[point]);
 const v=JSON.parse(f.props.get(PILGRIM_KEY(30)));assert.equal(v.done,true);assert.deepEqual([v.x,v.y,v.z],[0,80,0]);
 assert.equal(f.typeAt({x:8,y:80,z:0}),PILGRIM_PALETTES[0].brick,'floor replaces the grass');
 assert.equal(f.typeAt({x:0,y:110,z:0}),PILGRIM_PALETTES[0].accent,'spire top');
 assert.notEqual(f.typeAt({x:2,y:81,z:2}),'minecraft:oak_log','the tree inside was cleared');
 assert.ok(f.writes.every(c=>Math.abs(c.x)<=12&&Math.abs(c.z)<=12),'nothing outside the footprint');
 assert.deepEqual(s.center(point),{x:0,z:0,y:80});assert.ok(f.notices.some(m=>m.includes('古代の境界塔')));
 const n=f.writes.length;s.tick(f.player,100,[point]);assert.equal(f.writes.length,n,'never rebuilt');
});

test('a player-made block moves the structure to another spot and is never touched',()=>{
 const f=fixture();f.blocks.set('3,81,3','minecraft:oak_planks');f.blocks.set('3,82,3','minecraft:chest');
 const s=setupPilgrimSites(f.opts);s.tick(f.player,0,[point]);
 const v=JSON.parse(f.props.get(PILGRIM_KEY(30)));assert.equal(v.done,true);assert.notDeepEqual([v.x,v.z],[0,0]);
 assert.equal(f.typeAt({x:3,y:81,z:3}),'minecraft:oak_planks');assert.equal(f.typeAt({x:3,y:82,z:3}),'minecraft:chest');
 assert.ok(f.writes.every(c=>Math.abs(c.x-v.x)<=12&&Math.abs(c.z-v.z)<=12));
});

test('players standing in the footprint delay the build; other structures are avoided',()=>{
 const f=fixture();f.players.push({isValid:true,location:{x:1,y:81,z:1}});
 const s=setupPilgrimSites(f.opts);s.tick(f.player,0,[point]);assert.equal(f.writes.length,0);
 const g=fixture();g.opts.landmarksWithin=(r,x0,z0,x1,z1)=>x0<=10&&x1>=-10&&z0<=10&&z1>=-10?[{}]:[];
 setupPilgrimSites(g.opts).tick(g.player,0,[point]);const v=JSON.parse(g.props.get(PILGRIM_KEY(30)));assert.ok(Math.hypot(v.x,v.z)>=16);
});

test('every candidate blocked is remembered and never retried; ungenerated terrain waits',()=>{
 const f=fixture();for(let x=-60;x<=60;x+=4)for(let z=-60;z<=60;z+=4)f.blocks.set(`${x},81,${z}`,'minecraft:torch');
 const s=setupPilgrimSites(f.opts);s.tick(f.player,0,[point]);assert.equal(f.props.get(PILGRIM_KEY(30)),'blocked');assert.equal(f.writes.length,0);
 const g=fixture();g.opts.generated=()=>false;setupPilgrimSites(g.opts).tick(g.player,0,[point]);assert.equal(g.props.has(PILGRIM_KEY(30)),false);
});

test('sky realm points get a floating foundation',()=>{
 const f=fixture({void_:true});const s=setupPilgrimSites(f.opts);s.tick({...f.player,location:{x:40,y:105,z:0}},0,[{...point,realm:6,index:4}]);
 const v=JSON.parse(f.props.get(PILGRIM_KEY(30)));assert.equal(v.y,104);assert.notEqual(f.typeAt({x:0,y:104,z:0}),'minecraft:air');
 assert.equal(f.typeAt({x:0,y:90,z:0}),PILGRIM_PALETTES[6].base,'deep under the centre');assert.equal(f.typeAt({x:12,y:95,z:12}),'minecraft:air','shallow at the rim');
});

test('main and the pilgrimage journal are wired to the builder',()=>{
 const main=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js','utf8'),rec=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/expedition_records.js','utf8');
 assert.match(main,/setupPilgrimSites\(/);assert.match(main,/pilgrim:pilgrimSites/);assert.match(rec,/pilgrim\.tick\(/);assert.match(rec,/pilgrim\?\.center\(s\)/);
});

test('every pilgrimage point gets the building of its own name (30 different designs)',()=>{
 const rec=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/expedition_records.js','utf8'),shapes=new Map();
 for(let r=0;r<8;r++)for(let i=0;i<9;i++){const d=pilgrimDesign(r,i,PILGRIM_PALETTES[r]);assert.ok(d.known,d.name);assert.ok(rec.includes(`'${d.name}'`),d.name);shapes.set(d.name,JSON.stringify(pilgrimDesign(0,0,PILGRIM_PALETTES[0])&&d.ops.map(o=>[o.a,o.b])));}
 assert.equal(PILGRIM_DESIGN_NAMES.length,30);assert.equal(new Set(shapes.values()).size,30,'no two names share a layout');
 assert.equal(pilgrimName(4,7),'銅嶺の嵐見塔');assert.ok(pilgrimDesign(4,7,PILGRIM_PALETTES[4]).ops.some(o=>o.block==='minecraft:lightning_rod'));
 assert.ok(pilgrimDesign(1,7,PILGRIM_PALETTES[1]).ops.some(o=>o.block==='minecraft:bell'),'the belfry has a bell');
 assert.ok(pilgrimDesign(0,1,PILGRIM_PALETTES[0]).ops.some(o=>o.block==='minecraft:campfire'),'the camp has a campfire');
 assert.ok(pilgrimDesign(7,6,PILGRIM_PALETTES[7]).ops.some(o=>o.block==='minecraft:rail'),'the station has rails');
});
