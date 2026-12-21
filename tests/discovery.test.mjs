// 見つける楽しさ（v7.3.0）：銘品・徘徊する強敵・宝の地図。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
 rollMei,rollRarity,meiName,meiLore,meiData,readMei,LEGENDS,RARITIES,SOURCES,WEAPON_AFFIXES,ARMOR_AFFIXES,
 namedProfile,namedRoll,treasureTarget,treasureHint,readTreasure,direction,MEI_KEY,TREASURE_KEY,NAMED_TAG,TREASURE_MAP,isArmorKind,baseGear,LEGGINGS,APEX_GEAR,APEX_SOURCES
} from '../addons/hakkai/BehaviorPack/scripts/discovery_core.js';
import {createDiscovery} from '../addons/hakkai/BehaviorPack/scripts/discovery.js';
import {catalog,wildlife} from '../addons/hakkai/BehaviorPack/scripts/data.js';

const BP='addons/hakkai/BehaviorPack';
const seq=(...v)=>{let i=0;return ()=>v[i++%v.length];};
function lcg(seed=7){let s=seed;return ()=>{s=(s*16807)%2147483647;return s/2147483647;};}

test('rarity shares add up and every source can give every tier it lists', () => {
 for(const [k,shares] of Object.entries(SOURCES)){
  assert.ok(Math.abs(shares.reduce((a,b)=>a+b,0)-1)<1e-9,k);
  assert.equal(shares.length,RARITIES.length);
 }
 assert.equal(rollRarity('relic',()=>0),1,'大遺構の番人は逸品以上');
 assert.equal(rollRarity('elite',()=>.999),3);
});

test('every rolled 銘品 is a real gear item with matching affix kind and readable data', () => {
 // レギンス（4 部位セットの脚）と最強装備（覚醒鎧・極・守護継承・統合装・戦役銃）も銘品の対象
 const ids=new Set([...catalog.map(g=>g.id),...LEGGINGS.map(l=>l.id),...APEX_GEAR.map(g=>g.id)]),rand=lcg(11);
 for(let i=0;i<800;i++){
  const m=rollMei(i%8,['elite','guardian','treasure','relic','lord'][i%5],rand);
  // v8.0.0 伝説は専用の武器 hakkai:legend_N
  if(m.legend!==undefined){assert.equal(m.gear,`legend_${m.legend}`);assert.ok(fs.existsSync(`${BP}/items/${m.gear}.json`),m.gear);continue;}
  assert.ok(ids.has(m.gear),m.gear);
  assert.ok(fs.existsSync(`${BP}/items/${m.gear}.json`),m.gear);
  const kind=m.gear.startsWith('series_leggings_')?'脛当て':catalog.find(g=>g.id===m.gear)?.kind??APEX_GEAR.find(g=>g.id===m.gear)?.kind,pool=(m.armor?ARMOR_AFFIXES:WEAPON_AFFIXES).map(a=>a.id);
  assert.equal(m.armor,isArmorKind(kind));
  assert.equal(m.affixes.length,RARITIES[m.rarity].affixes);
  assert.equal(new Set(m.affixes.map(a=>a[0])).size,m.affixes.length,'同じ効果は重ならない');
  for(const [id,v] of m.affixes){assert.ok(pool.includes(id),`${m.gear} ${id}`);assert.ok(v>0);}
  const back=readMei(meiData(m));
  assert.deepEqual(back.affixes,m.affixes);assert.equal(back.rarity,m.rarity);
  assert.ok(meiName(m).length<120);
  assert.ok(meiLore(m).length<=8);
 }
});

test('leggings 銘品 roll where armor families exist and always take armor affixes', () => {
 // レギンスの属性・格は元の鎧と同じ。鎧の銘品が出る界（0・1・2・5）ではレギンスも出る。
 const armorIds=new Set(ARMOR_AFFIXES.map(a=>a.id));
 const realmOf=l=>Number(/series_leggings_(\d\d)/.exec(l.id)[1]);
 for(const r of [0,1,2,5]){
  const rank=r<4?1:2;
  let found=false;
  for(let i=0;i<4000&&!found;i++){
   const m=rollMei(r,'elite',lcg(r*7919+i));
   if(!String(m.gear).startsWith('series_leggings_'))continue;
   found=true;
   assert.ok(m.armor,'レギンスは防具');
   assert.equal(LEGGINGS.find(l=>l.id===m.gear).rank,rank,`${m.gear} は界${r}の格に合う`);
   for(const [id] of m.affixes)assert.ok(armorIds.has(id),`レギンスに武器効果 ${id} は付かない`);
   assert.ok(meiName(m).length>0);
  }
  assert.ok(found,`界${r}でもレギンスの銘品が出る`);
 }
});

test('legendary 銘品 are the fixed named weapon of the realm', () => {
 for(let r=0;r<8;r++){
  const m=rollMei(r,'relic',()=>.999);
  assert.equal(m.rarity,3);assert.equal(m.legend,r);
  assert.deepEqual(m.affixes.map(a=>a[0]),LEGENDS[r].affixes);
  assert.ok(!m.armor,'伝説は武器');
  assert.match(meiName(m),new RegExp(`「${LEGENDS[r].name}」`));
 }
 assert.equal(new Set(LEGENDS.map(l=>l.name)).size,8);
});

test('later realms give stronger base gear', () => {
 const rankOf=id=>catalog.find(g=>g.id===id)?.rank??LEGGINGS.find(l=>l.id===id)?.rank;
 const ranks=r=>new Set(Array.from({length:40},(_,i)=>rankOf(baseGear(r,0,()=>i/40).id)));
 assert.deepEqual([...ranks(0)],[1]);
 assert.deepEqual([...ranks(6)],[2]);
});

test('broken or foreign data is ignored, values are clamped', () => {
 for(const raw of [undefined,'',42,'{','{"v":2,"a":[]}','x'.repeat(500)])assert.equal(readMei(raw),undefined);
 const m=readMei(JSON.stringify({v:1,r:9,t:-3,a:[['pursuit',9999],['nope',3],['leech','x']]}));
 assert.deepEqual(m.affixes,[['pursuit',200]]);assert.equal(m.rarity,3);assert.equal(m.realm,0);
 assert.equal(readTreasure('{"r":9,"x":0,"z":0}'),undefined);
 assert.deepEqual(readTreasure('{"r":2,"x":5,"z":-7}'),{r:2,x:5,z:-7});
});

test('named roll: only while walking away from the arrival, with cooldown and no other named nearby', () => {
 const ok={moved:12,fromArrival:200,cooldownLeft:0,nearbyNamed:false,peaceful:false};
 assert.equal(namedRoll(ok,0),true);
 assert.equal(namedRoll(ok,.5),false);
 for(const k of [{moved:2},{fromArrival:50},{cooldownLeft:10},{nearbyNamed:true},{peaceful:true}])assert.equal(namedRoll({...ok,...k},0),false,JSON.stringify(k));
 const prof=namedProfile(4,{id:'foe_4_0',name:'雷刻の岩巨兵'},()=>0);
 assert.match(prof.name,/^§6〈.+〉雷刻の岩巨兵$/);
 assert.ok(prof.boost>=3);
 for(let r=0;r<8;r++)assert.ok(wildlife.filter(w=>w.dim===r&&w.temper==='hostile').length>=5,`界${r}の強敵の候補`);
});

test('treasure: 160-400 blocks away, 8-way direction words, near and dig radius', () => {
 const t=treasureTarget(3,{x:100,z:100},seq(.25,.5));
 const d=Math.hypot(t.x-100,t.z-100);assert.ok(d>=159&&d<=401,String(d));assert.equal(t.r,3);
 assert.equal(direction({x:0,z:0},{x:0,z:-10}),'北');
 assert.equal(direction({x:0,z:0},{x:10,z:0}),'東');
 assert.equal(direction({x:0,z:0},{x:-10,z:10}),'南西');
 const far=treasureHint({r:0,x:0,z:-237},{x:0,z:0});
 assert.equal(far.dig,false);assert.match(far.text,/北 に 約225ブロック|北 に 約250ブロック/);
 assert.equal(treasureHint({r:0,x:30,z:0},{x:0,z:0}).near,true);
 assert.equal(treasureHint({r:0,x:3,z:0},{x:0,z:0}).dig,true);
});

// ---- runtime with a small fake world ---------------------------------------
function fakeItem(typeId){
 const props=new Map();let lore=[];
 return {typeId,amount:1,nameTag:undefined,getLore:()=>lore,setLore:l=>{lore=l;},getDynamicProperty:k=>props.get(k),setDynamicProperty:(k,v)=>props.set(k,v)};
}
function harness(){
 const log=[],damage=[],effects=[],particles=[],spawned=[],drops=[];
 const container=()=>{const slots=new Array(36).fill(undefined);return {size:36,slots,getItem:i=>slots[i],setItem:(i,v)=>{slots[i]=v;},addItem:v=>{const i=slots.findIndex(x=>!x);if(i<0)return v;slots[i]=v;return undefined;}};};
 const dims=new Map();
 const world={players:[],getAllPlayers:()=>world.players,gameRules:{doMobSpawning:true},getDifficulty:()=>'normal',getDimension:id=>dims.get(id)};
 const dimension=id=>{if(dims.has(id))return dims.get(id);const d={id,entities:[],
  getPlayers:({location,maxDistance}={})=>world.players.filter(p=>p.dimension===d&&(!location||Math.hypot(p.location.x-location.x,p.location.z-location.z)<=maxDistance)),
  getEntities:({tags,location,maxDistance,families}={})=>d.entities.filter(e=>e.valid&&(!tags||tags.every(t=>e.tags.has(t)))&&(!families||families.some(f=>e.families?.includes(f)))&&(!location||Math.hypot(e.location.x-location.x,e.location.z-location.z)<=maxDistance)),
  isChunkLoaded:()=>true,getBlock:()=>({isAir:true}),spawnParticle:(id,at)=>particles.push({id,at}),
  spawnItem:(item,at)=>{drops.push({item,at});},
  spawnEntity:(type,at)=>{const e=entity(type,d,at);spawned.push(e);return e;}};dims.set(id,d);return d;};
 const entity=(typeId,d,at,{families=['monster']}={})=>{const e={typeId,id:`e${Math.random()}`,dimension:d,location:{...at},valid:true,tags:new Set(),props:new Map(),families,nameTag:'',
  get isValid(){return this.valid;},hasTag(t){return this.tags.has(t);},addTag(t){this.tags.add(t);},getDynamicProperty(k){return this.props.get(k);},setDynamicProperty(k,v){this.props.set(k,v);},
  addEffect:(id,dur,o)=>effects.push({who:e,id,dur,o}),setOnFire:s=>effects.push({who:e,id:'fire',dur:s}),applyDamage:(v,o)=>{damage.push({who:e,v,o});return true;},
  getHeadLocation(){return {...this.location,y:this.location.y+1.6};},getComponent:()=>({resetToMaxValue(){}}),remove(){this.valid=false;}};d.entities.push(e);return e;};
 const player=(name,d,at)=>{const inv=container(),health={currentValue:10,effectiveMax:20,setCurrentValue(v){this.currentValue=v;}};
  const equip=new Map();
  const p={typeId:'minecraft:player',id:name,name,dimension:d,location:{...at},isValid:true,selectedSlotIndex:0,inv,health,equip,messages:[],sounds:[],
   getGameMode:()=>'survival',getComponent:k=>k==='minecraft:inventory'?{container:inv}:k==='minecraft:health'?health:k==='minecraft:equippable'?{getEquipment:s=>equip.get(s)}:undefined,
   sendMessage:m=>p.messages.push(m),playSound:id=>p.sounds.push(id),addEffect:(id,dur,o)=>effects.push({who:p,id,dur,o}),getEffect:()=>undefined,
   applyDamage:()=>true,onScreenDisplay:{setActionBar:m=>p.messages.push('AB:'+m)}};
  world.players.push(p);return p;};
 const timers=[],intervals=[];
 const system={currentTick:1000,runTimeout:(fn,n)=>timers.push(fn),runInterval:(fn,n)=>intervals.push({fn,n})};
 const subs=[];
 const disc=createDiscovery({world,system,
  ItemStack:class{constructor(id){return fakeItem(id);}},
  EntityDamageCause:{magic:'magic',entityAttack:'entityAttack',projectile:'projectile',thorns:'thorns'},
  EquipmentSlot:{Head:'Head',Chest:'Chest',Legs:'Legs',Feet:'Feet'},Difficulty:{Peaceful:'peaceful'},GameMode:{Spectator:'spectator',Creative:'creative'},
  ns:'hakkai:',notice:(p,m)=>log.push([p.name,m]),report:(l,e)=>{throw e;},safe:()=>true,
  places:[{dim:0,x:0,z:0},{dim:1,x:0,z:0}],wildlife,selected:p=>p.inv.getItem(p.selectedSlotIndex),space:p=>p.inv,
  refreshArmorEffect:(p,id,dur,amp)=>{effects.push({who:p,id,dur,o:{amplifier:amp}});return true;}});
 disc.setup((root,when,name,fn)=>subs.push({root,when,name,fn}));
 return {disc,world,system,dimension,entity,player,log,damage,effects,particles,spawned,drops,subs,intervals};
}

test('setup subscribes the hurt, death and test events, and the timers', () => {
 const h=harness();
 assert.deepEqual(h.subs.map(s=>s.name).sort(),['entityDie','entityHurt','scriptEventReceive']);
 assert.ok(h.intervals.length>=4);
});

test('weapon affixes fire on a melee hit and never on their own magic damage', () => {
 const h=harness(),d=h.dimension('hakkai:realm_2'),p=h.player('A',d,{x:300,y:70,z:0}),foe=h.entity('hakkai:foe_2_0',d,{x:302,y:70,z:0});
 const item=fakeItem('hakkai:gear_002');item.setDynamicProperty(MEI_KEY,JSON.stringify({v:1,r:2,t:2,a:[['pursuit',5],['blaze',4],['leech',3]]}));
 p.inv.setItem(0,item);
 const orig=Math.random;Math.random=()=>0;
 try{
  h.disc._test.onHurt({hurtEntity:foe,damageSource:{cause:'entityAttack',damagingEntity:p},damage:6});
  assert.deepEqual(h.damage.map(x=>[x.v,x.o.cause]),[[5,'magic']]);
  assert.ok(h.effects.some(e=>e.who===foe&&e.id==='fire'&&e.dur===4));
  assert.equal(p.health.currentValue,13);
  h.system.currentTick+=10;
  h.disc._test.onHurt({hurtEntity:foe,damageSource:{cause:'magic',damagingEntity:p},damage:5});
  assert.equal(h.damage.length,1,'追加ダメージから連鎖しない');
 }finally{Math.random=orig;}
});

test('armor affixes: passive effects while worn, thorns on a melee hit', () => {
 const h=harness(),d=h.dimension('hakkai:realm_0'),p=h.player('A',d,{x:0,y:70,z:0}),foe=h.entity('hakkai:foe_0_0',d,{x:1,y:70,z:0});
 const chest=fakeItem('hakkai:gear_010');chest.setDynamicProperty(MEI_KEY,JSON.stringify({v:1,r:0,t:0,a:[['swift',1],['owl',1],['thorns',3]]}));
 p.equip.set('Chest',chest);
 h.disc._test.armorTick();
 assert.deepEqual(h.effects.filter(e=>e.who===p).map(e=>e.id).sort(),['night_vision','speed']);
 h.disc._test.onHurt({hurtEntity:p,damageSource:{cause:'entityAttack',damagingEntity:foe},damage:4});
 assert.deepEqual(h.damage.map(x=>[x.who===foe,x.v]),[[true,3]]);
});

test('a named elite appears while walking in a realm, and pays every attacker', () => {
 const h=harness(),d=h.dimension('hakkai:realm_1'),a=h.player('A',d,{x:400,y:70,z:0}),b=h.player('B',d,{x:405,y:70,z:0});
 const orig=Math.random;Math.random=()=>0;
 try{
  h.disc._test.namedTick();                       // first sight: remembers the place and a 1 minute grace
  h.system.currentTick+=1300;a.location.x+=20;b.location.x+=20;
  h.disc._test.namedTick();
 }finally{Math.random=orig;}
 const foe=h.spawned[0];
 assert.ok(foe,'強敵が現れる');
 assert.ok(foe.tags.has(NAMED_TAG));assert.match(foe.nameTag,/^§6〈.+〉/);
 assert.ok(h.effects.some(e=>e.who===foe&&e.id==='health_boost'));
 assert.ok(h.log.some(([n,m])=>n==='A'&&/強い気配/.test(m)));
 assert.equal(h.spawned.length,1,'2人いても1体');
 h.disc._test.onHurt({hurtEntity:foe,damageSource:{cause:'entityAttack',damagingEntity:a},damage:3});
 h.disc._test.onHurt({hurtEntity:foe,damageSource:{cause:'projectile',damagingEntity:b},damage:3});
 h.disc._test.onDie({deadEntity:foe,damageSource:{damagingEntity:a}});
 for(const p of [a,b]){
  const got=p.inv.slots.filter(Boolean).filter(i=>i.getDynamicProperty(MEI_KEY));
  assert.equal(got.length,1,`${p.name} に銘品`);
  assert.ok(got[0].nameTag&&got[0].getLore().length>=2);
 }
});

test('no named elite at the arrival point, in peaceful, or outside the realms', () => {
 const h=harness(),d=h.dimension('hakkai:realm_0'),o=h.dimension('minecraft:overworld');
 const a=h.player('A',d,{x:10,y:70,z:0}),b=h.player('B',o,{x:900,y:70,z:0});
 const orig=Math.random;Math.random=()=>0;
 try{for(let i=0;i<5;i++){h.system.currentTick+=1300;a.location.z+=10;b.location.z+=10;h.disc._test.namedTick();}}finally{Math.random=orig;}
 assert.equal(h.spawned.length,0);
});

test('treasure map: direction first, then digging shares 銘品 with friends nearby', () => {
 const h=harness(),d=h.dimension('hakkai:realm_3'),a=h.player('A',d,{x:0,y:70,z:0}),b=h.player('B',d,{x:5,y:70,z:0}),c=h.player('C',d,{x:80,y:70,z:0});
 const map=fakeItem(TREASURE_MAP);map.setDynamicProperty(TREASURE_KEY,JSON.stringify({r:3,x:200,z:0}));a.inv.setItem(0,map);
 h.disc.useMap(a);
 assert.ok(h.log.some(([n,m])=>n==='A'&&/東 に 約200ブロック/.test(m)));
 assert.equal(a.inv.getItem(0),map,'遠いうちは地図は残る');
 a.location.x=198;b.location.x=203;
 h.disc.useMap(a);
 assert.ok(!a.inv.slots.some(i=>i?.typeId===TREASURE_MAP),'掘り当てると地図はなくなる');
 for(const p of [a,b])assert.equal(p.inv.slots.filter(i=>i?.getDynamicProperty(MEI_KEY)).length,1,p.name);
 assert.equal(c.inv.slots.filter(Boolean).length,0,'遠くの人には配らない');
 assert.ok(h.drops.length>0,'物資がその場に落ちる');
});

test('a fresh treasure map (no target yet) picks one in the realm where it is used', () => {
 const h=harness(),d=h.dimension('hakkai:realm_5'),a=h.player('A',d,{x:50,y:70,z:50});
 const map=fakeItem(TREASURE_MAP);a.inv.setItem(0,map);
 h.disc.useMap(a);
 const t=readTreasure(map.getDynamicProperty(TREASURE_KEY));
 assert.equal(t.r,5);
 const other=h.dimension('hakkai:realm_1');a.dimension=other;
 h.disc.useMap(a);
 assert.ok(h.log.some(([,m])=>/闇の地下庭園」のもの/.test(m)));
});

test('relic winners get a 銘品 and a map from the altar guardian', () => {
 const h=harness(),d=h.dimension('hakkai:realm_6'),a=h.player('A',d,{x:0,y:70,z:0});
 h.disc.relicBonus(a,6,'final');
 const items=a.inv.slots.filter(Boolean);
 assert.ok(items.some(i=>i.getDynamicProperty(MEI_KEY)));
 assert.ok(items.some(i=>i.typeId===TREASURE_MAP));
 const m=readMei(items.find(i=>i.getDynamicProperty(MEI_KEY)).getDynamicProperty(MEI_KEY));
 assert.ok(m.rarity>=1,'逸品以上');
});

test('pack wiring: item, icon, names, edition group, main.js and relic hook', () => {
 const item=JSON.parse(fs.readFileSync(`${BP}/items/treasure_map.json`,'utf8'));
 assert.equal(item['minecraft:item'].components['minecraft:max_stack_size'],1,'保存値を持つので重ならない');
 assert.ok(fs.existsSync('addons/hakkai/ResourcePack/textures/items/hakkai_treasure_map.png'));
 const tex=JSON.parse(fs.readFileSync('addons/hakkai/ResourcePack/textures/item_texture.json','utf8').replace(/^\uFEFF/,''));
 assert.ok(tex.texture_data.hakkai_treasure_map);
 for(const lang of ['ja_JP','en_US'])assert.match(fs.readFileSync(`addons/hakkai/ResourcePack/texts/${lang}.lang`,'utf8'),/item\.hakkai:treasure_map\.name=/);
 const ed=JSON.parse(fs.readFileSync('addons/hakkai/editions.json','utf8'));
 assert.ok(ed.groups.realms.includes('items/treasure_map.json'));
 const main=fs.readFileSync(`${BP}/scripts/main.js`,'utf8');
 assert.match(main,/import \{ createDiscovery \} from '\.\/discovery\.js';/);
 assert.match(main,/if\(id===ns\+'treasure_map'\)return void discovery\.useMap\(p\);/);
 assert.match(main,/bonus:\(p,r,role\)=>discovery\.relicBonus\(p,r,role\)/);
 assert.match(main,/'銘品・強敵・宝の地図'/);
 assert.match(fs.readFileSync(`${BP}/scripts/realm_relics.js`,'utf8'),/extraFinds\(p,r,'final'\)/);
 // 銘品は作業台では作れない
 for(const f of fs.readdirSync(`${BP}/recipes`))assert.doesNotMatch(fs.readFileSync(`${BP}/recipes/${f}`,'utf8'),/treasure_map/,f);
});

test('lore lines stay within the game limits (20 lines, 50 characters each)', () => {
 const lines=[];
 for(let r=0;r<8;r++){
  lines.push(...meiLore(rollMei(r,'relic',()=>.999)));
  for(const a of [...WEAPON_AFFIXES,...ARMOR_AFFIXES])lines.push(`§b${a.name}§7：${a.text(a.value(9))}`);
 }
 lines.push('§7時の終着駅のどこかに宝が眠っている','§8使うと方角と距離が分かる','§8近くで使うと掘り当てる（仲間にも分け前）');
 for(const l of lines)assert.ok([...l].length<=50,`${[...l].length}: ${l}`);
 const rand=lcg(5);for(let i=0;i<300;i++)assert.ok(meiLore(rollMei(i%8,'treasure',rand)).length<=20);
});

test('v2.3.13: 最強装備の銘品は入手源の門でだけ出る（全武器・防具の銘品化）', () => {
 const apexIds=new Set(APEX_GEAR.map(g=>g.id));
 assert.equal(APEX_GEAR.length,33);
 for(const g of APEX_GEAR)assert.ok(fs.existsSync(`${BP}/items/${g.id}.json`),g.id);
 for(const src of ['elite','relic','guardian','treasure','keeper','explorer'])
  for(let i=0;i<600;i++)assert.ok(!apexIds.has(rollMei(7,src,lcg(i*31+src.length)).gear),`${src} で最強装備の銘品が出た`);
 // 逸品以下の戦利品からも出ない（秘宝以上限定）
 const never=rollMei(7,'lord',()=>.2);
 assert.ok(!apexIds.has(never.gear),'逸品以下では最強装備の銘品は出ない');
 // 覇者（lord）は覚醒鎧（tier1）まで・超大主（titan）は最上位（tier2）も
 let tier1=false,tier2=false,gun=false;
 const weaponIds=new Set(WEAPON_AFFIXES.map(a=>a.id));
 for(let i=0;i<4000;i++){
  const m=rollMei(7,'lord',lcg(i*7919+3));
  if(apexIds.has(m.gear)){assert.equal(APEX_GEAR.find(g=>g.id===m.gear).tier,1,'覇者は tier2 を落とせない');tier1=true;}
 }
 for(let i=0;i<4000;i++){
  const m=rollMei(7,'titan',lcg(i*104729+7));
  if(apexIds.has(m.gear)){
   const t=APEX_GEAR.find(g=>g.id===m.gear).tier;
   if(t===1)tier1=true;else tier2=true;
   if(m.gear.startsWith('war_')){gun=true;assert.ok(!m.armor,'銃は武器の銘品');for(const [id] of m.affixes)assert.ok(weaponIds.has(id),'銃には武器の効果');}
  }
 }
 assert.ok(tier1,'覇者から覚醒鎧の銘品');
 assert.ok(tier2,'超大主から最上位の銘品');
 assert.ok(gun,'銃の銘品');
});
