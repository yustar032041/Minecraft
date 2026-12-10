// The deep underground of the realms: solid to the bedrock, caves, many ores,
// and monsters in the dark (deep_underground.js, underground_spawn.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {deepColumn,deepCaves,oreVeins,minusGaps,oresOutside,DEEP_FLOOR,SLATE_Y,DEEP_ORES} from '../addons/hakkai/BehaviorPack/scripts/deep_underground.js';
import {createUndergroundSpawns,pickMonster,MONSTERS,MAX_NEAR} from '../addons/hakkai/BehaviorPack/scripts/underground_spawn.js';

// The same kind of hash the terrain uses: deterministic, in [0,1).
const hash=(x,z,r,salt)=>{let h=(x*374761393+z*668265263+r*2147483647+salt*1274126177)|0;h=Math.imul(h^(h>>>13),1274126177);h^=h>>>16;return (h>>>0)/4294967296;};

test('every ground realm is solid from the bedrock up to the terrain, except the caves',()=>{
 for(let r=0;r<8;r++){
  if(r===6){assert.equal(deepColumn(6,0,0,39,hash),undefined);continue;}
  for(let x=-40;x<40;x+=7)for(let z=-40;z<40;z+=9){
   const c=deepColumn(r,x,z,39,hash);
   const filled=new Set();
   for(const [l,u,id] of c.fills){assert.ok(l<=u);for(let y=l;y<=u;y++){assert.ok(!filled.has(y));filled.add(y);
    if(y<=DEEP_FLOOR+1)assert.equal(id,'minecraft:bedrock');else if(y<SLATE_Y)assert.equal(id,'minecraft:deepslate');}}
   for(let y=DEEP_FLOOR;y<=39;y++){
    const inCave=c.caves.some(g=>y>=g.lower&&y<=g.upper);
    assert.equal(filled.has(y),!inCave,`realm ${r} (${x},${z}) y ${y}`);
   }
   for(const g of c.caves){assert.ok(g.lower>=DEEP_FLOOR+3&&g.upper<=36);}
   for(const [l,u] of c.ores)for(let y=l;y<=u;y++)assert.ok(!c.caves.some(g=>y>=g.lower&&y<=g.upper),'no ore floating in a cave');
  }
 }
});

test('caves: two levels that run on through neighbouring columns',()=>{
 let upper=0,lower=0,cols=0;
 for(let x=-200;x<200;x+=2)for(let z=-200;z<200;z+=2){
  cols++;for(const c of deepCaves(0,x,z,39,hash)){if(c.lower>=0)upper++;else lower++;assert.ok(c.upper-c.lower>=3,'tall enough to walk');}
 }
 assert.ok(upper/cols>.08&&lower/cols>.08,`cave columns ${upper} ${lower} of ${cols}`);
 assert.ok(upper/cols<.6&&lower/cols<.6);
});

test('ores: many veins, vanilla by depth (diamonds deep, deepslate variants under y 0) plus realm ores',()=>{
 const count=new Map();let blocks=0,stone=0;
 for(let x=0;x<128;x++)for(let z=0;z<128;z++){
  stone+=39-(DEEP_FLOOR+2)+1;
  for(const [l,u,id] of oreVeins(3,x,z,DEEP_FLOOR+2,39,hash)){
   blocks+=u-l+1;count.set(id,(count.get(id)??0)+u-l+1);
   for(let y=l;y<=u;y++){
    if(id.startsWith('minecraft:'))assert.equal(id.includes('deepslate_'),y<SLATE_Y,`${id} at ${y}`);
    if(id.includes('diamond'))assert.ok(y<=-5);
   }
  }
 }
 const share=blocks/stone;
 assert.ok(share>.015&&share<.06,`ore share ${share}`);
 for(const id of ['minecraft:deepslate_diamond_ore','minecraft:iron_ore','minecraft:deepslate_iron_ore','minecraft:coal_ore','minecraft:gold_ore','minecraft:deepslate_redstone_ore','minecraft:lapis_ore'])assert.ok(count.get(id)>0,id);
 assert.ok([...count.keys()].some(id=>id.startsWith('hakkai:ore_')),'realm ores too');
 assert.equal(DEEP_ORES.filter(o=>o[0]!=='realm').length,8);
});

test('ores in the realm rock: never a block in the cave gap',()=>{
 const runs=[[5,12,'a'],[20,22,'b']];
 assert.deepEqual(oresOutside(runs,[{lower:8,upper:10}]),[[5,7,'a'],[11,12,'a'],[20,22,'b']]);
 assert.deepEqual(minusGaps(0,10,[{lower:-5,upper:20}]),[]);
});

function fakeWorld({sky=0,light=0,near=0}={}){
 const spawned=[];
 const block=(air,solid=false)=>({isAir:air,isSolid:solid,isLiquid:false});
 const d={id:'hakkai:realm_2',getBlock:at=>at.y===9?block(false,true):block(true),getSkyLightLevel:()=>sky,getLightLevel:()=>light,
  getEntities:()=>Array(near).fill({}),getPlayers:()=>[],isChunkLoaded:()=>true,spawnEntity:(id,at)=>{spawned.push([id,at]);}};
 return {d,spawned,player:{id:'p',isValid:true,dimension:d,location:{x:0,y:10,z:0}}};
}

test('underground monsters: in the dark only, capped, never in peaceful or protected places',()=>{
 let w=fakeWorld();const sp=createUndergroundSpawns({random:()=>.3});
 assert.ok(sp.tick(w.player,0));assert.equal(w.spawned.length,1);assert.equal(w.spawned[0][1].y,10);
 assert.equal(sp.tick(w.player,10),undefined,'waits for the interval');
 w=fakeWorld({sky:15});assert.equal(createUndergroundSpawns({random:()=>.3}).tick(w.player,0),undefined,'not under the open sky');
 w=fakeWorld({light:12});assert.equal(createUndergroundSpawns({random:()=>.3}).tick(w.player,0),undefined,'not in lit places');
 w=fakeWorld({near:MAX_NEAR});assert.equal(createUndergroundSpawns({random:()=>.3}).tick(w.player,0),undefined,'capped');
 w=fakeWorld();assert.equal(createUndergroundSpawns({random:()=>.3,peaceful:()=>true}).tick(w.player,0),undefined);
 w=fakeWorld();assert.equal(createUndergroundSpawns({random:()=>.3,blocked:()=>true}).tick(w.player,0),undefined);
 w=fakeWorld();w.d.id='minecraft:overworld';assert.equal(createUndergroundSpawns({random:()=>.3}).tick(w.player,0),undefined,'vanilla dimensions keep vanilla spawning');
 assert.equal(pickMonster(2,0),'minecraft:husk');assert.equal(MONSTERS.length,8);
 for(const list of MONSTERS)for(const [id] of list)assert.match(id,/^minecraft:/);
});
