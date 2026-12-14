// 生き物は歩いた先のあちこちに湧く：湧きリングは視界いっぱいに広がり、
// 出現直後にデスポーンしないよう消滅距離も引き上げる。密度の上限は変わらない。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawnWildlife} from '../addons/hakkai/BehaviorPack/scripts/wildlife_spawn.js';

const BP='addons/hakkai/BehaviorPack';

function fixture(){
 const spawned=[],players=[];
 const d={isChunkLoaded:()=>true,
  getPlayers(q){return q?players.filter(p=>Math.hypot(p.location.x-q.location.x,p.location.y-q.location.y,p.location.z-q.location.z)<=q.maxDistance):players;},
  spawnEntity:(id,at)=>spawned.push({id,at})};
 const player={dimension:d,location:{x:100.5,y:80,z:100.5}};
 return {spawned,players,d,player,args:{player,type:'hakkai:wild',tick:0,safe:()=>true,wideRealmSearch:true}};
}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

test('realm spawn rings spread across the visible area, not next to the player',()=>{
 const f=fixture(),seen=[];
 for(let tick=0;tick<100;tick+=20){f.args.tick=tick;assert.equal(spawnWildlife(f.args),true);seen.push(dist(f.player.location,f.spawned.at(-1).at));}
 // 5 つのリングが順に回る：最短でも 14 ブロック、最遠は 44 ブロック。
 assert.ok(seen[0]>=13&&seen[0]<=15,`ring0 ${seen[0]}`);
 assert.ok(seen[1]>=21&&seen[1]<=23,`ring1 ${seen[1]}`);
 assert.ok(seen[2]>=29&&seen[2]<=31,`ring2 ${seen[2]}`);
 assert.ok(seen[3]>=37&&seen[3]<=39,`ring3 ${seen[3]}`);
 assert.ok(seen[4]>=43&&seen[4]<=45,`ring4 ${seen[4]}`);
});

test('legacy search outside add-on dimensions stays close to the player',()=>{
 const f=fixture();f.args.wideRealmSearch=false;
 for(let tick=0;tick<100;tick+=20){f.args.tick=tick;assert.equal(spawnWildlife(f.args),true);assert.ok(dist(f.player.location,f.spawned.at(-1).at)<=9);}
});

test('wild entities survive at the outer ring: despawn distances exceed the widest ring',()=>{
 let files=0;
 for(const f of fs.readdirSync(path.join(BP,'entities'))){
  const raw=fs.readFileSync(path.join(BP,'entities',f),'utf8');
  if(!raw.includes('"despawn_from_distance"'))continue;
  files++;
  const j=JSON.parse(raw);
  const groups=[j['minecraft:entity']?.component_groups??{}].flat();
  for(const g of groups){
   const dd=g?.['hakkai:wild']?.['minecraft:despawn'];
   const v=dd?.despawn_from_distance;
   if(!v)continue;
   assert.ok(v.min_distance>=56,`${f}: min_distance ${v.min_distance} < 湧きリング 44+余裕`);
   assert.ok(v.max_distance>=112,`${f}: max_distance ${v.max_distance}`);
  }
 }
 assert.ok(files>100,`despawn を持つエンティティが少なすぎる: ${files}`);
});

test('the local density census reaches 48 blocks while the caps stay put',()=>{
 const src=fs.readFileSync(`${BP}/scripts/main.js`,'utf8');
 const around=src.match(/const around=d\.getEntities\(\{families:\['hakkai_wildlife'\],location:p\.location,maxDistance:(\d+)/);
 assert.ok(around,'census query');
 assert.equal(Number(around[1]),48);
 const cap=src.match(/capacity:\(dim,pos\)=>dim\.getEntities\(\{families:\['hakkai_wildlife'\],location:pos,maxDistance:(\d+),closest:addonWorld\?28:14\}\)\.length<\(addonWorld\?28:14\)/);
 assert.ok(cap,'capacity recheck');
 assert.equal(Number(cap[1]),48);
});
