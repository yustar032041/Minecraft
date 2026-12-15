// v10.0.0：絶景の地形帯100種・地形帯ごとの生き物・超大建造物24種と主・配下（静的と模擬）
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {seedFunctions} from './seed_terrain_helpers.mjs';
import {places,biomes,families,wildlife} from '../addons/hakkai/BehaviorPack/scripts/data.js';
import {VISTA_BIOMES,VISTA_RELIEF,vistaGuard,VISTA_START_CLEAR,vistaBiomeAt,vistaRelief,vistaFeature,GRAND_BIOMES,EXTRA_BIOMES} from '../addons/hakkai/BehaviorPack/scripts/extra_biomes.js';
import {biomeSpawnPool,biomeDenizens} from '../addons/hakkai/BehaviorPack/scripts/biome_spawns.js';
import {pickTimedRealmWildlife} from '../addons/hakkai/BehaviorPack/scripts/wildlife_selection.js';
import {TITAN_TYPES,TITAN_CELL,titanBlueprint,titanTypesOf} from '../addons/hakkai/BehaviorPack/scripts/realm_titans.js';
import {paintColumn,AIR} from '../addons/hakkai/BehaviorPack/scripts/realm_blueprint.js';
import {createTitanBosses,TITAN_KEY,TITAN_SKILLS,titanProfile,titanSiteKey,TITAN_LORD,TITAN_GUARD} from '../addons/hakkai/BehaviorPack/scripts/titan_bosses.js';
import {createStructureBosses,EXPLORE_KEY} from '../addons/hakkai/BehaviorPack/scripts/structure_bosses.js';
import {SOURCES} from '../addons/hakkai/BehaviorPack/scripts/discovery_core.js';
import {isMajor,poiseMax} from '../addons/hakkai/BehaviorPack/scripts/combat_poise.js';

const ROOT=new URL('../',import.meta.url).pathname;
const vanilla=new Set(fs.readFileSync(ROOT+'tests/schemas/bedrock/vanilla_block_ids_1.26.60.txt','utf8').split(/\r?\n/));
const custom=new Set();
for(const f of fs.readdirSync(ROOT+'addons/hakkai/BehaviorPack/blocks',{recursive:true}))if(String(f).endsWith('.json'))custom.add(JSON.parse(fs.readFileSync(ROOT+'addons/hakkai/BehaviorPack/blocks/'+f,'utf8'))['minecraft:block']?.description?.identifier);
const validBlock=t=>{t=t.replace(/!p$/,'');return t.startsWith('minecraft:')?vanilla.has(t):custom.has(t);};
const world=seedFunctions('731',places);
for(let r=0;r<8;r++)world.height(r,0,0);

test('116 vista biomes: unique, registered, every realm, with strong relief (v2.2.5 紫晶＋vNext 神話)',()=>{
 const all=VISTA_BIOMES.flat();assert.equal(all.length,116);
 assert.equal(new Set(all.map(p=>p.name)).size,116);assert.equal(new Set(all.map(p=>p.id)).size,116);
 const types=new Set(wildlife.map(w=>w.id));
 for(let r=0;r<8;r++){
  assert.ok(VISTA_BIOMES[r].length>=12,`realm ${r}`);
  for(const p of VISTA_BIOMES[r]){
   assert.equal(p.realm,r);assert.equal(biomes[p.id],p.key);assert.equal(families[p.key],p);assert.ok(p.vista);assert.equal(p.mode,'land');
   assert.ok(types.has(p.species)&&types.has(p.rareSpecies),p.name);assert.ok(Array.isArray(p.life)&&p.life.length>=1,p.name);
   assert.ok(VISTA_RELIEF.includes(p.relief),`${p.name} relief`);
   for(const id of [p.top,p.patch,...(p.accents??[])].filter(Boolean))assert.ok(validBlock(id),`${p.name} ${id}`);
  }
 }
 // 地形帯のある場所はもとの地形より高低差が大きい（代表のシード）
 const {noise}=world;let found=0,spread=0;
 for(let r=0;r<8;r++)for(let x=-1500;x<=1500;x+=50)for(let z=-1500;z<=1500;z+=50){
  const v=vistaBiomeAt(r,x,z,noise);if(!v)continue;found++;
  assert.equal(v.profile.realm,r);assert.ok(v.weight>=0&&v.weight<=1);
  const dy=vistaRelief(v.profile.relief,r,x,z,noise);assert.ok(Number.isFinite(dy));spread=Math.max(spread,Math.abs(dy));
 }
 assert.ok(found>2000,`vista coverage ${found}`);assert.ok(spread>=20,`relief spread ${spread}`);
 // 全体で 100 種のうち 90 種以上が実際に出る
 const seen=new Set();for(let r=0;r<8;r++)for(let x=-4000;x<=4000;x+=60)for(let z=-4000;z<=4000;z+=60){const v=vistaBiomeAt(r,x,z,noise);if(v)seen.add(v.profile.id);}
 assert.ok(seen.size>=90,`${seen.size} vista biomes appear`);
 // 始まりの地と名所の近くには出ない（これまでの地形と配置を動かさない）
 const open=vistaGuard(places);assert.equal(open(0,0,0),false);assert.equal(open(0,VISTA_START_CLEAR+10,0),true);
 for(const p of places.filter(p=>p.dim>=0&&p.dim<8))assert.equal(vistaBiomeAt(p.dim,p.x+5,p.z-5,noise,open),undefined,p.name);
 // 景物は小さく収まる（チャンクの内側に置ける）
 let feats=0;for(const p of all){const f=vistaFeature(p.feature,()=>.5);if(!f?.length)continue;feats++;for(const b of f)assert.ok(Math.abs(b[0])<=4&&Math.abs(b[2])<=4&&b[1]>=1&&b[1]<=16&&validBlock(b[3]),`${p.name} feature ${b}`);}
 assert.ok(feats>=60,`${feats} vista features`);
});

test('every biome layer, old and new, spawns its own set of existing creatures',()=>{
 const byId=new Map(wildlife.map(w=>[w.id,w]));
 const layers=[...EXTRA_BIOMES.flat(),...GRAND_BIOMES.flat(),...VISTA_BIOMES.flat()];
 const pools=new Set();
 for(const p of [...layers,...Object.values(families).filter(f=>Number.isInteger(f.realm))]){
  const pool=biomeSpawnPool(p,p.realm);
  assert.ok(pool.length>=3,`${p.name}: ${pool.length}`);
  for(const id of pool){const w=byId.get(id);assert.ok(w,id);assert.equal(w.dim,p.realm,`${p.name} ${id}`);}
  assert.deepEqual(pool,biomeSpawnPool(p,p.realm),'stable');
  if(p.vista)for(const id of pool.filter(id=>id.startsWith('foe_')))assert.ok(p.life.includes(byId.get(id).model)||id===p.rareSpecies,`${p.name} ${id}`);
  pools.add(pool.join(','));
 }
 assert.ok(pools.size>=150,`${pools.size} distinct biome creature sets`);
 // 選ぶとき：地形帯の一覧が 8 割 5 分を占める
 const p=VISTA_BIOMES[2][3],pool=biomeSpawnPool(p,2);let s=7,inPool=0;const rand=()=>(s=(s*16807)%2147483647)/2147483647;
 for(let i=0;i<2000;i++){const m=pickTimedRealmWildlife(wildlife,2,()=>false,false,i%2===0,pool,rand);if(pool.includes(m.id))inPool++;}
 assert.ok(inPool>1600&&inPool<2000,`biome share ${inPool}/2000`);
 // 平和なら敵は出ない
 for(let i=0;i<300;i++)assert.notEqual(pickTimedRealmWildlife(wildlife,2,()=>false,true,true,pool,rand).temper,'hostile');
 // 絶景の地形帯には、その地形帯の超大建造物の配下がまれに出る
 for(const q of VISTA_BIOMES.flat()){const d=biomeDenizens(q,q.realm);assert.equal(d.length,1);assert.match(d[0],TITAN_GUARD);assert.equal(TITAN_TYPES[Number(d[0].split('_').pop())].r,q.realm);}
 assert.deepEqual(biomeDenizens(GRAND_BIOMES[0][0],0),[]);
});

test('24 super-large structures: 3 per realm, huge, valid blocks, boss and guards can stand',()=>{
 assert.equal(TITAN_TYPES.length,24);assert.equal(new Set(TITAN_TYPES.map(t=>t.name)).size,24);
 for(let r=0;r<8;r++)assert.equal(titanTypesOf(r).length,3);
 for(let i=0;i<24;i++){
  const t=TITAN_TYPES[i],b=titanBlueprint(i,k=>((Math.sin(i*97.13+k*12.9898)*43758.5453)%1+1)%1);
  assert.equal(t.skills.length,3);for(const s of t.skills)assert.ok(TITAN_SKILLS.includes(s),s);
  assert.ok(Math.max(b.hu,b.hv)*2+1>=70,`${t.name} span ${b.hu}x${b.hv}`);
  assert.ok(b.H>=17&&b.H<=60,`${t.name} height ${b.H}`);
  if(t.r===5)assert.ok(b.H<=30,`${t.name} fits under the cavern roof`);
  for(const o of b.ops)if(o.b!==AIR)assert.ok(o.b&&validBlock(o.b),`${t.name} ${o.k} ${o.b}`);
  assert.ok(b.barrels.length>=4&&b.barrels.some(x=>x.grade==='relic'),t.name);
  assert.ok(b.guards.length>=6,t.name);
  for(const p of [b.boss,...b.guards]){
   const runs=paintColumn(b.ops,p.u,p.v)??[];const at=y=>{for(const [a,c,k] of runs)if(y>=a&&y<=c)return k;return y<=0?'ground':AIR;};
   assert.ok(at(p.y-1)!==AIR&&at(p.y)===AIR&&at(p.y+1)===AIR,`${t.name} stand ${JSON.stringify(p)}`);
  }
 }
});

test('super-large structures are placed on new land in every realm without overlapping other sites',()=>{
 const span=3200;
 for(let r=0;r<8;r++){
  const list=world.shape.titans.within(r,-span,-span,span-1,span-1);
  assert.ok(list.length>=6,`realm ${r}: ${list.length} titans`);
  const kinds=new Set(list.map(c=>c.type));assert.ok(kinds.size>=2,`realm ${r} variety`);
  for(const c of list){
   assert.equal(TITAN_TYPES[c.index].r,r);assert.ok(c.G+c.H<=(r===5?118:150),`${c.name} top`);assert.ok(c.G+c.deep>=46,`${c.name} bottom`);
   for(const o of [...world.shape.strongholds.within(r,c.x-300,c.z-300,c.x+300,c.z+300),...world.shape.outposts.within(r,c.x-300,c.z-300,c.x+300,c.z+300)])
    assert.ok(Math.abs(o.x-c.x)>c.reach+(o.reach??10)||Math.abs(o.z-c.z)>c.reach+(o.reach??10),`${c.name} overlaps ${o.name}`);
   for(const o of world.shape.megaforms.within(r,c.x-400,c.z-400,c.x+400,c.z+400))assert.ok(Math.hypot(o.x-c.x,o.z-c.z)>c.reach+o.reach,`${c.name} overlaps ${o.name}`);
   // 足場はならされ、列が書ける
   if(r!==6){const h=world.height(r,c.x,c.z);assert.equal(h,c.G,`${c.name} level ground`);}
   const col=world.shape.titans.column(r,c.x+Math.round(c.hu/3),c.z);assert.ok(!col||col.site===c);
   const boss=world.shape.titans.bossPoint(c);assert.ok(Math.abs(boss.x-c.x)<=c.reach&&Math.abs(boss.z-c.z)<=c.reach);
   assert.equal(world.shape.titans.near(r,c.x,c.z),c);
  }
 }
 assert.equal(TITAN_CELL,640);
});

test('lords and guards: art, animations, behaviour, loot, lang and boss integration',()=>{
 const rp=ROOT+'addons/hakkai/ResourcePack/',bp=ROOT+'addons/hakkai/BehaviorPack/';
 const anims=JSON.parse(fs.readFileSync(rp+'animations/titans.animation.json','utf8')).animations;
 const ja=fs.readFileSync(rp+'texts/ja_JP.lang','utf8'),en=fs.readFileSync(rp+'texts/en_US.lang','utf8');
 for(const kind of ['titan_lord','titan_guard'])for(let i=0;i<24;i++){
  const id=`${kind}_${i}`,client=JSON.parse(fs.readFileSync(rp+`entity/${id}.entity.json`,'utf8'))['minecraft:client_entity'].description;
  const ent=JSON.parse(fs.readFileSync(bp+`entities/${id}.json`,'utf8'))['minecraft:entity'];
  assert.equal(client.identifier,`hakkai:${id}`);assert.equal(ent.description.identifier,`hakkai:${id}`);
  for(const a of Object.values(client.animations))assert.ok(anims[a],a);
  assert.ok(fs.existsSync(rp+`models/entity/${id}.geo.json`)&&fs.existsSync(rp+`textures/entity/${id}.png`));
  assert.ok(fs.existsSync(bp+`loot_tables/hakkai/entities/${id}.json`));
  const fam=ent.components['minecraft:type_family'].family;
  if(kind==='titan_lord'){assert.ok(fam.includes('hakkai_titan')&&ent.components['minecraft:boss']);assert.match(`hakkai:${id}`,TITAN_LORD);assert.ok(isMajor(`hakkai:${id}`));assert.equal(poiseMax(`hakkai:${id}`,3000),240);}
  else{assert.ok(fam.includes('hakkai_titan_guard'));assert.match(`hakkai:${id}`,TITAN_GUARD);}
  const name=kind==='titan_lord'?TITAN_TYPES[i].lord:TITAN_TYPES[i].guard;
  assert.ok(ja.includes(`entity.hakkai:${id}.name=${name}\n`),`${id} ja`);assert.ok(en.includes(`entity.hakkai:${id}.name=`));
  assert.ok(ja.includes(`item.spawn_egg.entity.hakkai:${id}.name=`));
 }
 assert.ok(SOURCES.titan&&Math.abs(SOURCES.titan.reduce((a,b)=>a+b,0)-1)<1e-9);
 for(const f of ['combat_action.js','combat_link_finish.js','combat_magic.js','combat_ranged_air_styles.js','combat_resonance.js','combat_ultimate.js','warden_blades.js','hostile_pressure.js','legend_weapons.js','main.js'])
  assert.ok(fs.readFileSync(bp+'scripts/'+f,'utf8').includes('titan_lord_(?:[0-9]|1[0-9]|2[0-3])'),f);
});

function fakeWorld(){
 const props=new Map(),spawned=[],notes=[],particles=[],dimRef={};
 const mkEntity=(type,loc)=>{const e={id:`e${spawned.length}`,typeId:type,location:{...loc},isValid:true,props:new Map(),effects:[],nameTag:'',health:{currentValue:100,effectiveMax:100,resetToMaxValue(){}},
  setDynamicProperty(k,v){this.props.set(k,v);},getDynamicProperty(k){return this.props.get(k);},addEffect(n){this.effects.push(n);},getComponent(){return this.health;},playAnimation(){},teleport(l){this.location={...l};},applyImpulse(){}};e.dimension=dimRef.d;spawned.push(e);return e;};
 const player={id:'p',typeId:'minecraft:player',location:{x:0,y:80,z:0},props:new Map(),hurt:0,
  setDynamicProperty(k,v){this.props.set(k,v);},getDynamicProperty(k){return this.props.get(k);},applyDamage(n){this.hurt+=n;},applyKnockback(){},playSound(){},addExperience(){},getGameMode:()=>'survival',getComponent:()=>({container:{addItem:()=>undefined}}),getViewDirection:()=>({x:0,y:0,z:1})};
 const dim={id:'hakkai:realm_0',getPlayers:()=>[player],spawnEntity:(t,l)=>mkEntity(t,l),spawnParticle:(id)=>particles.push(id),spawnItem(){},
  getBlock:({y})=>({isAir:y>=80,isSolid:y<80}),getEntities:({families})=>spawned.filter(e=>e.isValid&&(families?.includes('hakkai_titan_guard')?TITAN_GUARD.test(e.typeId):families?.includes('hakkai_titan')?TITAN_LORD.test(e.typeId):true))};
 player.dimension=dim;dimRef.d=dim;
 const w={getDynamicProperty:k=>props.get(k),setDynamicProperty:(k,v)=>props.set(k,v)};
 return {props,spawned,notes,particles,player,dim,w,mkEntity};
}

test('titan bosses: discovery counts, garrison, lord wakes, three phases, skills, rewards and respawn',()=>{
 const f=fakeWorld(),system={currentTick:0,runTimeout:fn=>fn()};let clock=1000;
 const site={r:0,gx:3,gz:4,x:0,z:0,G:80,hu:40,hv:40,reach:40,index:1,name:'風車の巨塔群',lord:TITAN_TYPES[1].lord,guard:TITAN_TYPES[1].guard};
 const keepers=createStructureBosses({world:f.w,system,notice:(p,m)=>f.notes.push(m)});
 const mei=[];
 const tb=createTitanBosses({world:f.w,system,now:()=>clock,titanNear:()=>site,titanBoss:()=>({x:2,y:80,z:2}),titanGuards:()=>Array.from({length:7},(_,k)=>({x:10+k,y:80,z:-10})),
  giveMei:(p,r,src)=>mei.push(src),giveMap:()=>true,notice:(p,m)=>f.notes.push(m),remember:(p,k,v)=>keepers.remember(p,k,v),countFind:(p,r)=>keepers.countFind(p,r),ItemStack:class{constructor(id,n){this.id=id;this.n=n;}}});
 const out=tb.playerTick(f.player);
 assert.ok(out.found&&out.guards===7&&out.lord,'found + garrison + lord');
 assert.equal(JSON.parse(f.player.props.get(TITAN_KEY)).length,1);assert.equal(f.player.props.get(EXPLORE_KEY),1);
 assert.ok(f.notes.some(m=>m.includes('超大建造物「風車の巨塔群」')));
 const guide=fs.readFileSync(ROOT+'addons/hakkai/BehaviorPack/scripts/main.js','utf8');for(const t of TITAN_TYPES)assert.ok(guide.includes(t.name),`guide names ${t.name}`);
 const lord=out.lord;assert.equal(lord.typeId,'hakkai:titan_lord_1');assert.ok(lord.effects.includes('health_boost'));
 assert.equal(f.spawned.filter(e=>TITAN_GUARD.test(e.typeId)).length,7);
 // もう一度来ても、主も配下も増えない
 tb.playerTick(f.player);assert.equal(f.spawned.length,8);
 // 段階：怒り → 最後の力（配下が駆けつける）
 const s=tb._test.live.get(lord.id);
 lord.health.currentValue=40;tb._test.lordTick(s,1000);assert.ok(s.angry);
 lord.health.currentValue=20;s.pending=undefined;tb._test.lordTick(s,2000);assert.ok(s.last);assert.ok(f.spawned.length>8,'last stand summons guards');
 // どの特技も予兆から一撃まで通る
 for(const skill of TITAN_SKILLS){s.pending=undefined;tb._test.begin(s,skill,f.player);assert.ok(s.pending);tb._test.release(s);assert.equal(s.pending,undefined);}
 assert.ok(f.player.hurt>0);
 // 倒すと褒美と待ち時間
 const res=tb.onDie({deadEntity:lord,damageSource:{damagingEntity:f.player}});
 assert.deepEqual(mei,['titan']);assert.equal(res.key,titanSiteKey(site));
 assert.ok(f.props.get(res.key)>clock);lord.isValid=false;
 const before=f.spawned.length;tb.playerTick(f.player);assert.equal(f.spawned.length,before,'waits before returning');
 clock+=26*60*1000;for(const e of f.spawned)e.isValid=false;
 const again=tb.playerTick(f.player);assert.ok(again.lord&&again.guards,'lord and guards return after the wait');
 // 界ごとに強く
 assert.ok(titanProfile(0,7).boost>titanProfile(0,0).boost);
 // 平和なら現れない
 const g=fakeWorld();const quiet=createTitanBosses({world:g.w,system,peaceful:()=>true,titanNear:()=>site,titanBoss:()=>({x:2,y:80,z:2}),titanGuards:()=>[{x:9,y:80,z:9}]});
 quiet.playerTick(g.player);assert.equal(g.spawned.length,0);
 // 野の配下：絶景の地形帯でだけ
 const h=fakeWorld();const wild=createTitanBosses({world:h.w,system});
 assert.equal(wild.wildTick(h.player,{chance:1,biomeAt:()=>({profile:GRAND_BIOMES[0][0]}),surfaceHeight:()=>79}),undefined);
 const e=wild.wildTick(h.player,{chance:1,biomeAt:()=>({profile:VISTA_BIOMES[0][4]}),surfaceHeight:()=>79});
 assert.equal(e?.typeId,biomeDenizens(VISTA_BIOMES[0][4],0)[0]);
});
