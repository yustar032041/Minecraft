// v9.0.0 探索の大型アップデート：大地形（火山・山脈・天然橋・大穴・段丘・大地溝・浮岩群・巨樹）、
// 大建造物100種、大地の地形帯32種、大建造物の主10体。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {seedFunctions} from './seed_terrain_helpers.mjs';
import {places,biomes,families,wildlife,attrs} from '../addons/hakkai/BehaviorPack/scripts/data.js';
import {MEGA_KINDS,REALM_MEGAFORMS} from '../addons/hakkai/BehaviorPack/scripts/realm_megaforms.js';
import {STRONG_TYPES,STRONG_ARCHES,STRONG_REALMS,blueprint} from '../addons/hakkai/BehaviorPack/scripts/realm_strongholds.js';
import {paintColumn} from '../addons/hakkai/BehaviorPack/scripts/realm_blueprint.js';
import {GRAND_BIOMES,grandBiomeAt,grandFeature,grandRelief,RELIEF_KINDS} from '../addons/hakkai/BehaviorPack/scripts/extra_biomes.js';
import {createStructureBosses,keeperProfile,KEEPER_ARCHES,KEEPER_NAMES,KEEPER_RESPAWN_MS,siteKey,STRONG_KEY,MEGA_KEY} from '../addons/hakkai/BehaviorPack/scripts/structure_bosses.js';
import {SOURCES} from '../addons/hakkai/BehaviorPack/scripts/discovery_core.js';

const ROOT=new URL('../',import.meta.url).pathname;
const vanilla=new Set(fs.readFileSync(ROOT+'tests/schemas/bedrock/vanilla_block_ids_1.26.60.txt','utf8').split(/\r?\n/));
const custom=new Set();
for(const f of fs.readdirSync(ROOT+'addons/hakkai/BehaviorPack/blocks',{recursive:true}))if(String(f).endsWith('.json'))custom.add(JSON.parse(fs.readFileSync(ROOT+'addons/hakkai/BehaviorPack/blocks/'+f,'utf8'))['minecraft:block']?.description?.identifier);
const validBlock=t=>{t=t.replace(/!p$/,'');return t.startsWith('minecraft:')?vanilla.has(t):custom.has(t);};

const world=seedFunctions('731',places);
const span=2400;
for(const r of [0,1,2,3,4,5,6,7])world.height(r,0,0);

test('megaforms: every ground realm gets many, of its own kinds; none in the sky or underworld',()=>{
 for(const r of [0,1,2,3,4,7]){
  const list=world.shape.megaforms.within(r,-span,-span,span,span);
  assert.ok(list.length>=10,`realm ${r}: ${list.length} megaforms`);
  const kinds=new Set(list.map(c=>c.kind));
  for(const k of kinds)assert.ok(REALM_MEGAFORMS[r].kinds.includes(k),`realm ${r} kind ${k}`);
  assert.ok(kinds.size>=2,`realm ${r} variety`);
  for(const c of list){assert.ok(c.name.endsWith(MEGA_KINDS[c.kind].name));assert.ok(c.hint);}
 }
 for(const r of [5,6])assert.equal(world.shape.megaforms.within(r,-span,-span,span,span).length,0);
});

test('megaforms move the ground a lot and keep a treasure barrel; every block id is real',()=>{
 const seen={};
 for(const r of [0,1,2,3,4,7])for(const c of world.shape.megaforms.within(r,-span,-span,span,span)){
  if(seen[c.kind]>=3)continue;seen[c.kind]=(seen[c.kind]??0)+1;
  const p=world.shape.megaforms.cachePoint(c),h=world.height(r,p.x,p.z);
  if(c.kind==='volcano'||c.kind==='range'||c.kind==='terraces')assert.ok(h>=c.G+15,`${c.kind} rises: ${h} vs ${c.G}`);
  if(c.kind==='sinkhole'||c.kind==='rift')assert.ok(h<=c.G-10,`${c.kind} sinks: ${h} vs ${c.G}`);
  const col=world.shape.megaforms.column(r,p.x,p.z,h);
  assert.ok(col?.barrels?.length,`${c.name} has its barrel`);
  for(let dx=-30;dx<=30;dx+=5)for(let dz=-30;dz<=30;dz+=5){
   const x=c.x+dx,z=c.z+dz,cc=world.shape.megaforms.column(r,x,z,world.height(r,x,z));
   for(const [a,b,t] of cc?.parts??[]){assert.ok(a<=b&&b<=159,`${c.kind} run ${a}..${b}`);assert.ok(validBlock(t),`${c.kind}: ${t}`);}
  }
 }
 assert.ok(Object.keys(seen).length>=7,`kinds seen ${Object.keys(seen)}`);
});

test('strongholds: 100 named types in 10 archetypes; boss and barrels on the pad; valid blocks',()=>{
 assert.equal(STRONG_TYPES.length,100);
 assert.equal(new Set(STRONG_TYPES.map(t=>t.id)).size,100);
 assert.equal(new Set(STRONG_TYPES.map(t=>t.name)).size,100);
 assert.deepEqual(Object.keys(STRONG_ARCHES),KEEPER_ARCHES);
 for(const a of KEEPER_ARCHES)assert.equal(STRONG_TYPES.filter(t=>t.arch===a).length,10,a);
 const rand=i=>{const x=Math.sin((i+1)*12.9898)*43758.5453;return x-Math.floor(x);};
 for(const t of STRONG_TYPES)for(const r of [0,4]){
  const bp=blueprint(t,r,rand);
  assert.ok(Math.abs(bp.boss.u)<=bp.hu&&Math.abs(bp.boss.v)<=bp.hv,`${t.id} boss on pad`);
  for(const b of bp.barrels)assert.ok(Math.abs(b.u)<=bp.hu&&Math.abs(b.v)<=bp.hv,`${t.id} barrel on pad`);
  for(const [a,,blk] of paintColumn(bp.ops,0,0,bp.ruin)??[]){assert.ok(a>=-40);assert.ok(validBlock(blk),`${t.id}: ${blk}`);}
  for(const m of JSON.stringify(bp.ops).matchAll(/"((?:minecraft|hakkai):[a-z0-9_]+)(?:!p)?"/g))assert.ok(validBlock(m[1]),`${t.id}: ${m[1]}`);
 }
});

test('strongholds are common in every structure realm and never overlap wonders or megaforms',()=>{
 for(const r of STRONG_REALMS){
  const list=world.shape.strongholds.within(r,-span,-span,span,span);
  assert.ok(list.length>=12,`realm ${r}: ${list.length}`);
  assert.ok(new Set(list.map(c=>c.type)).size>=10,`realm ${r} variety`);
  for(const c of list){
   for(const w of world.shape.wonders.within(r,c.x-200,c.z-200,c.x+200,c.z+200))assert.ok(Math.hypot(w.x-c.x,w.z-c.z)>=w.reach,`${c.name} vs ${w.name}`);
   for(const m of world.shape.megaforms.within(r,c.x-300,c.z-300,c.x+300,c.z+300))assert.ok(Math.hypot(m.x-c.x,m.z-c.z)>=m.reach,`${c.name} vs ${m.name}`);
   const b=world.shape.strongholds.bossPoint(c);
   const h=world.height(r,b.x,b.z),col=world.shape.strongholds.column(r,b.x,b.z);
   const at=y=>{for(const [a2,b2,k] of col?.parts??[])if(y>=a2&&y<=b2)return k;return y<=h?'ground':'minecraft:air';};
   assert.notEqual(at(b.y-1),'minecraft:air',`${c.name} boss has a floor`);
   assert.equal(at(b.y),'minecraft:air',`${c.name} boss feet free`);assert.equal(at(b.y+1),'minecraft:air',`${c.name} boss head free`);
  }
 }
 assert.equal(world.shape.strongholds.within(6,-span,-span,span,span).length,0);
});

test('grand biomes: 48 registered profiles (32 grand + 16 wild in v9.1.0) with their own surface, relief and feature',()=>{
 assert.equal(GRAND_BIOMES.flat().length,48);
 for(const row of GRAND_BIOMES)for(const p of row){
  assert.equal(biomes[p.id],p.key);assert.equal(families[p.key],p);
  assert.ok(p.terrainStyle>=17&&p.terrainStyle<=22);
  assert.ok(RELIEF_KINDS.includes(p.relief),p.name);
  assert.ok(wildlife.some(w=>w.id===p.species),p.species);assert.ok(wildlife.some(w=>w.id===p.rareSpecies),p.rareSpecies);assert.ok(attrs[p.ore],p.name);
  for(const t of [p.top,p.patch,...p.accents])assert.ok(validBlock(t),`${p.name}: ${t}`);
  for(let s=0;s<6;s++)for(const [dx,dy,dz,b] of grandFeature(p.feature,i=>((i*9301+s*49297)%233280)/233280)){
   assert.ok(Math.abs(dx)<=3&&Math.abs(dz)<=3&&dy>=1&&dy<=16,`${p.name} feature fits the chunk`);
   assert.ok(validBlock(b),`${p.name}: ${b}`);
  }
  for(let x=0;x<200;x+=37)assert.ok(Number.isFinite(grandRelief(p.relief,p.realm,x,x*2,world.noise,8)));
 }
 for(let r=0;r<8;r++){
  const seen=new Set();
  for(let x=-3000;x<=3000;x+=60)for(let z=-3000;z<=3000;z+=60){const g=grandBiomeAt(r,x,z,world.noise);if(g)seen.add(g.profile.id);}
  assert.equal(seen.size,4,`realm ${r} shows all four grand biomes`);
 }
});

// ---- 主（hakkai:keeper_N） ---------------------------------------------------
function fixture(){
 const props=new Map(),notices=[],spawned=[],effects=[],tick={t:100};let clock=1000;
 const blocks=new Map();
 const dim={id:'hakkai:realm_2',players:[],
  getPlayers(){return this.players;},
  getEntities(){return spawned.filter(e=>e.isValid);},
  getBlock(p){const b=blocks.get(`${Math.floor(p.x)},${Math.floor(p.y)},${Math.floor(p.z)}`);return b?{isAir:false,isSolid:true}:{isAir:true,isSolid:false};},
  spawnEntity(type,at){const dp=new Map();const e={id:'e'+spawned.length,typeId:type,location:{...at},isValid:true,dimension:dim,tags:new Set(),
   setDynamicProperty:(k,v)=>dp.set(k,v),getDynamicProperty:k=>dp.get(k),addEffect:(id,d,o)=>effects.push([id,o.amplifier]),playAnimation(){},teleport(l){e.location={...l};},applyImpulse(){},
   getComponent:()=>({currentValue:e.hp??100,effectiveMax:100,resetToMaxValue(){}})};spawned.push(e);return e;},
  spawnParticle(){},spawnItem(){}};
 const player=(name,at)=>{const dp=new Map();return {name,dimension:dim,location:{...at},isValid:true,typeId:'minecraft:player',getDynamicProperty:k=>dp.get(k),setDynamicProperty:(k,v)=>dp.set(k,v),applyDamage(n){this.hurt=(this.hurt??0)+n;},applyKnockback(){},playSound(){},getGameMode:()=>'survival'};};
 const site={r:2,gx:3,gz:4,x:1000,z:2000,G:80,arch:'maze',name:'砂上の牛鬼の迷宮',hu:20,hv:20};
 const boss={x:1004,y:81,z:2002};
 blocks.set('1004,80,2002',1);
 const mega={r:2,x:1300,z:2000,kind:'volcano',name:'赤砂の火山',hint:'火口の底に樽',reach:90};
 const meis=[],maps=[];
 const w={getDynamicProperty:k=>props.get(k),setDynamicProperty:(k,v)=>props.set(k,v)};
 const api=createStructureBosses({world:w,system:{get currentTick(){return tick.t;},runTimeout(fn){fn();}},
  strongholdNear:(r,x,z)=>Math.hypot(x-site.x,z-site.z)<300?site:undefined,strongholdBoss:()=>boss,
  megaformNear:(r,x,z)=>Math.hypot(x-mega.x,z-mega.z)<300?mega:undefined,
  giveMei:(p,r,src,label)=>meis.push([p.name,r,src,label]),giveMap:(p,r)=>maps.push([p.name,r]),hostiles:()=>[{id:'foe_2_0'}],
  notice:(p,m)=>notices.push([p.name,m]),report:(where,err)=>{throw err;},now:()=>clock,materials:r=>[[`hakkai:crystal_${r}`,1,2]],ItemStack:class{constructor(id,n){this.id=id;this.n=n;}}});
 return {api,dim,player,site,boss,mega,props,notices,spawned,effects,meis,maps,tick,advance:ms=>{clock+=ms;}};
}

test('keepers: one profile per archetype, stronger in later realms, own reward table',()=>{
 assert.equal(KEEPER_ARCHES.length,10);assert.equal(new Set(KEEPER_NAMES).size,10);
 for(const a of KEEPER_ARCHES){const p0=keeperProfile(a,0),p7=keeperProfile(a,7);assert.ok(p7.boost>p0.boost&&p7.strength>p0.strength);assert.equal(p0.skills.length,2);}
 assert.ok(Math.abs(SOURCES.keeper.reduce((a,b)=>a+b,0)-1)<1e-9);
 for(let i=0;i<10;i++){
  const bp=JSON.parse(fs.readFileSync(ROOT+`addons/hakkai/BehaviorPack/entities/keeper_${i}.json`,'utf8'))['minecraft:entity'];
  assert.ok(bp.components['minecraft:type_family'].family.includes('hakkai_keeper'));
  assert.ok(bp.components['minecraft:boss']&&bp.components['minecraft:persistent']);
  const cl=JSON.parse(fs.readFileSync(ROOT+`addons/hakkai/ResourcePack/entity/keeper_${i}.entity.json`,'utf8'))['minecraft:client_entity'].description;
  for(const k of ['idle','walk','creature_windup','creature_strike','keeper_cast_windup','keeper_cast_strike','native_contact'])assert.ok(cl.animations[k],`keeper_${i} ${k}`);
 }
 const anims=JSON.parse(fs.readFileSync(ROOT+'addons/hakkai/ResourcePack/animations/keepers.animation.json','utf8')).animations;
 for(let i=0;i<10;i++)for(const s of ['_windup','_strike','_contact','_cast_windup','_cast_strike','.idle','.walk','.detail'])assert.ok(anims[`animation.hakkai.keeper_${i}${s}`],`keeper_${i}${s}`);
});

test('keepers: found once, wake near the boss point, respawn only after the cooldown',()=>{
 const f=fixture();const p=f.player('A',{x:1010,y:81,z:2005});f.dim.players=[p];
 const first=f.api.playerTick(p);
 assert.ok(first.found&&first.keeper,'found and woke');
 assert.equal(f.spawned[0].typeId,'hakkai:keeper_4');
 assert.match(f.spawned[0].nameTag,/迷宮の牛鬼/);
 assert.ok(f.notices.some(([,m])=>m.includes('大建造物「砂上の牛鬼の迷宮」を見つけた（1件目）')));
 assert.equal(JSON.parse(p.getDynamicProperty(STRONG_KEY)).length,1);
 // 生きている間は2体目が出ない
 f.advance(KEEPER_RESPAWN_MS*2);assert.equal(f.api.playerTick(p)?.keeper,undefined);assert.equal(f.spawned.length,1);
 // 倒す→報酬と待ち時間
 const e=f.spawned[0];e.isValid=false;
 const died=f.api.onDie({deadEntity:e,damageSource:{damagingEntity:p}});
 assert.equal(died.key,siteKey(f.site));
 assert.deepEqual(f.meis[0].slice(0,3),['A',2,'keeper']);
 f.advance(KEEPER_RESPAWN_MS-1000);assert.equal(f.api.playerTick(p)?.keeper,undefined,'still on cooldown');
 f.advance(2000);assert.ok(f.api.playerTick(p)?.keeper,'back after the cooldown');
 assert.equal(f.spawned.length,2);
});

test('keepers: warn first, then strike; enrage under half health; volcano discovery notice',()=>{
 const f=fixture();const p=f.player('A',{x:1006,y:81,z:2003});f.dim.players=[p];
 f.api.playerTick(p);const e=f.spawned[0];
 const s=f.api._test.live.get(e.id);s.next=0;
 f.api.tick();assert.ok(s.pending,'a skill is wound up');
 const warned=f.notices.length;assert.ok(f.notices.at(-1)[1].includes(s.name));
 f.tick.t+=30;f.api.tick();assert.equal(s.pending,undefined,'released');
 assert.ok(warned>0);
 e.hp=40;f.api.tick();assert.ok(s.angry);assert.ok(f.notices.some(([,m])=>m.includes('怒り狂った')));
 // 大地形
 const q=f.player('B',{x:1300,y:90,z:2010});q.dimension=f.dim;
 const out=f.api.playerTick(q);assert.ok(out.mega);assert.equal(JSON.parse(q.getDynamicProperty(MEGA_KEY)).length,1);
 assert.equal(f.api.playerTick(q)?.mega,undefined,'only once');
});

test('keepers are bosses for every combat rule',()=>{
 const S=ROOT+'addons/hakkai/BehaviorPack/scripts/';
 for(const f of ['hostile_pressure.js','combat_action.js','combat_link_finish.js','combat_magic.js','combat_ranged_air_styles.js','combat_resonance.js','combat_ultimate.js','legend_weapons.js','warden_blades.js','main.js','combat_poise.js','mob_attack_visuals.js'])
  assert.ok(fs.readFileSync(S+f,'utf8').includes('keeper_[0-9]'),f);
});
