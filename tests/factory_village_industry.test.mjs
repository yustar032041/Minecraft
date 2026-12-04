// Reads the actual generated .mcstructure files (little-endian NBT) and runs
// the live kineticNetwork over them. Not a Bedrock simulation: block ticking,
// water flow and rendering are outside this test.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {kineticNetwork,hasAdjacentWater} from '../Hakkai_v7.1.0/BehaviorPack/scripts/factory_network.js';
import {repeatSitePlan,claimedRepeatPlan,factoryRepeatKey,REPEAT_SITE_IDS,FACTORY_REALM_GROUNDS} from '../Hakkai_v7.1.0/BehaviorPack/scripts/seeded_repeat_sites.js';
import {seedFunctions} from './seed_terrain_helpers.mjs';
import {places} from '../Hakkai_v7.1.0/BehaviorPack/scripts/data.js';
import {factoryResidentBonus} from '../Hakkai_v7.1.0/BehaviorPack/scripts/realm_culture.js';

function readNbt(buf){
 let o=0;
 const u8=()=>buf.readUInt8(o++),i16=()=>{const v=buf.readInt16LE(o);o+=2;return v},i32=()=>{const v=buf.readInt32LE(o);o+=4;return v};
 const str=()=>{const n=buf.readUInt16LE(o);o+=2;const s=buf.toString('utf8',o,o+n);o+=n;return s};
 function payload(t){
  switch(t){
   case 1:return buf.readInt8(o++);
   case 2:return i16();
   case 3:return i32();
   case 4:{const v=buf.readBigInt64LE(o);o+=8;return v}
   case 5:{const v=buf.readFloatLE(o);o+=4;return v}
   case 6:{const v=buf.readDoubleLE(o);o+=8;return v}
   case 7:{const n=i32();const v=buf.subarray(o,o+n);o+=n;return v}
   case 8:return str();
   case 9:{const et=u8(),n=i32();if(et===3){const v=new Int32Array(n);for(let i=0;i<n;i++)v[i]=buf.readInt32LE(o+i*4);o+=n*4;return v}const v=[];for(let i=0;i<n;i++)v.push(payload(et));return v}
   case 10:{const v={};for(;;){const tt=u8();if(tt===0)return v;const k=str();v[k]=payload(tt)}}
   case 11:{const n=i32();const v=new Int32Array(n);for(let i=0;i<n;i++)v[i]=buf.readInt32LE(o+i*4);o+=n*4;return v}
   default:throw Error('nbt tag '+t);
  }
 }
 const t=u8();str();return payload(t);
}
const folder='Hakkai_v7.1.0/BehaviorPack/structures/hakkai';
function load(v){
 const n=readNbt(fs.readFileSync(`${folder}/site_59_village_${v}.mcstructure`)),a=n.structure.block_indices[0],pal=n.structure.palette.default.block_palette;
 const at=(x,y,z)=>x<-48||x>48||z<-48||z>48||y<0||y>=46?-1:a[(x+48)*46*97+y*97+z+48];
 const name=(x,y,z)=>{const q=at(x,y,z);return q>=0?pal[q].name:'minecraft:air'};
 return {name,pal,a};
}
// Structure Y 0 is world Y 72 when placed by placeRepeatSite.
function dimensionOf(s){
 const block=p=>{const typeId=s.name(p.x,p.y-72,p.z);return {typeId,x:p.x,y:p.y,z:p.z,location:p,permutation:{getState:k=>k==='liquid_depth'?0:k==='hakkai:engaged'?0:undefined}}};
 return {isChunkLoaded:()=>true,getBlock:block,getBlockFromRay:(from,dir,{maxDistance})=>{for(let i=1;i<=maxDistance;i++){const b=block({x:Math.floor(from.x),y:Math.floor(from.y)+i-1,z:Math.floor(from.z)});if(b.typeId!=='minecraft:air')return {block:b}}return undefined}};
}
const MACHINES=['washer','mill','kiln','press','mixer','compressor','assembler','sorter'];

test('every variant has a powered processing quarter with input and output barrels',()=>{
 for(let v=0;v<4;v++){
  const s=load(v),d=dimensionOf(s),found={};
  for(let x=-48;x<=48;x++)for(let z=-48;z<=48;z++)for(let y=14;y<22;y++){
   const id=s.name(x,y,z);if(!id.startsWith('hakkai:'))continue;const kind=id.slice(7);
   if(MACHINES.includes(kind)){
    (found[kind]??=[]).push({x,y,z});
    assert.equal(s.name(x-1,y,z),'minecraft:barrel',`${v} ${kind} input`);assert.equal(s.name(x+1,y,z),'minecraft:barrel',`${v} ${kind} output`);
    const n=kineticNetwork(d,{x,y:y+72,z});assert.equal(n.status,'running',`${v} ${kind} ${JSON.stringify(n)}`);assert.ok(n.capacity>=n.demand*2,'generous capacity');
    if(kind==='washer')assert.ok(hasAdjacentWater(d,{x,y:y+72,z}),`${v} washer water`);
   }
   if(kind==='water_wheel')assert.ok(hasAdjacentWater(d,{x,y:y+72,z}),`${v} wheel water`);
   if(kind==='farm_harvester'){assert.equal(s.name(x,y+1,z),'minecraft:barrel');assert.equal(kineticNetwork(d,{x,y:y+72,z}).status,'running');(found.harvester??=[]).push(1);}
   if(kind==='farm_planter'){assert.equal(s.name(x-1,y,z),'minecraft:barrel');assert.equal(kineticNetwork(d,{x,y:y+72,z}).status,'running');(found.planter??=[]).push(1);
    let crops=0;for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++)if(s.name(x+dx,y-1,z+dz)==='minecraft:farmland')crops++;assert.ok(crops>=15,'planter covers a field');}
  }
  for(const kind of MACHINES)assert.equal(found[kind]?.length,1,`${v} ${kind}`);
  assert.equal(found.harvester.length,2);assert.equal(found.planter.length,2);
  // The original central crusher and saw still run.
  for(const z of [4,-4])assert.equal(kineticNetwork(d,{x:4,y:88,z}).status,'running');
  // Guard yard: watch towers and the gunsmith bench.
  let posts=0,bench=0;for(let x=-48;x<=48;x++)for(let z=-48;z<=48;z++)for(let y=16;y<24;y++){const id=s.name(x,y,z);if(id==='hakkai:watch_post')posts++;if(id==='hakkai:gun_workbench')bench++;}
  assert.equal(posts,4);assert.equal(bench,1);
 }
});

test('the factory village appears in all eight realms with the grass realm chance',()=>{
 const {hash}=seedFunctions('731');
 assert.equal(FACTORY_REALM_GROUNDS.length,8);assert.equal(FACTORY_REALM_GROUNDS[0],undefined);
 const share=[];
 for(let r=0;r<8;r++){
  let n=0,all=0;for(let gx=-30;gx<30;gx++)for(let gz=-30;gz<30;gz++){
   const q=repeatSitePlan(places,r,gx,gz,hash);if(!q)continue;all++;
   if(q.templateId===59){n++;assert.equal(q.dim,r);assert.ok(Number.isInteger(q.factoryVariant));if(r)assert.ok(hash(gx,gz,r,3107)<.35||hash(gx,gz,r,3143)<1/8);assert.equal(q.repeatKey,r?factoryRepeatKey(r,gx,gz):`seed_repeat_0_${gx}_${gz}_v1`);}
   else assert.ok(REPEAT_SITE_IDS[r].includes(q.templateId));
  }
  share.push(n/all);
 }
 for(const [r,x] of share.entries())assert.ok(Math.abs(x-share[0])<.05,`realm ${r} share ${share}`);
 assert.ok(share[0]>.35&&share[0]<.5);
});
test('worlds that already claimed an older copy keep it',()=>{
 const {hash}=seedFunctions('731');
 let checked=0;
 for(let r=1;r<8;r++)for(let gx=-12;gx<12;gx++)for(let gz=-12;gz<12;gz++){
  const now=repeatSitePlan(places,r,gx,gz,hash),old=repeatSitePlan(places,r,gx,gz,hash,{legacy:true});
  if(now?.templateId!==59||!old)continue;checked++;
  assert.notEqual(old.repeatKey,now.repeatKey);assert.notEqual(old.templateId,59);
  assert.equal(claimedRepeatPlan(places,r,gx,gz,hash,k=>k===old.repeatKey).templateId,old.templateId);
  assert.equal(claimedRepeatPlan(places,r,gx,gz,hash,()=>false).templateId,59);
 }
 assert.ok(checked>100);
});
test('residents of the factory village also staff the new machines',()=>{
 const villager=(n,x,z)=>({isValid:true,nameTag:`風車村の住人 ${n}`,getComponent:()=>undefined,location:{x,y:88,z}});
 for(const [type,n] of [['hakkai:washer',1],['hakkai:mill',1],['hakkai:press',2],['hakkai:assembler',2]]){
  const block={typeId:type,x:0,y:88,z:0,dimension:{getEntities:()=>[villager(n,1,0)]}};
  assert.equal(factoryResidentBonus({factoryVillage:true},block,1000),1,type);
 }
});
