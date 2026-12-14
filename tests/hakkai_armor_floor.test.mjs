// 素材より弱い装備は作らない：レシピのある wearable は、素材のバニラ防具以上の守りを持つ。
// v2.2.5: guardian_armor・夜渡り装・統合装の脚・靴と、gear_026/074 の鎧、series_leggings_01/04 を修正。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ITEMS='addons/hakkai/BehaviorPack/items';
const RECIPES='addons/hakkai/BehaviorPack/recipes';
// バニラ防具の守り（minecraft.wiki）。
const BASE={
 chest:{iron_chestplate:6,diamond_chestplate:8,golden_chestplate:5,leather_chestplate:3,netherite_chestplate:8,chainmail_chestplate:5},
 helmet:{iron_helmet:2,diamond_helmet:3,golden_helmet:2,leather_helmet:1,netherite_helmet:3,chainmail_helmet:2,turtle_helmet:2},
 legs:{iron_leggings:5,diamond_leggings:6,golden_leggings:3,leather_leggings:2,netherite_leggings:6,chainmail_leggings:4},
 feet:{iron_boots:2,diamond_boots:3,golden_boots:1,leather_boots:1,netherite_boots:3,chainmail_boots:1}
};
const SLOT={'slot.armor.chest':'chest','slot.armor.head':'helmet','slot.armor.legs':'legs','slot.armor.feet':'feet'};

function materialOf(name){
 const rp=path.join(RECIPES,name+'.json');
 if(!fs.existsSync(rp))return undefined;
 const r=JSON.parse(fs.readFileSync(rp,'utf8'));
 const rec=r['minecraft:recipe_shaped']??r['minecraft:recipe_shapeless'];
 if(!rec)return undefined;
 let ings=rec.ingredients??[].concat(...Object.values(rec.key??{}));
 ings=Array.isArray(ings)?ings:[ings];
 return ings.map(x=>x.item??Object.values(x)[0]).find(i=>/^(minecraft:(iron|diamond|golden|leather|netherite|chainmail)_(helmet|chestplate|leggings|boots)|minecraft:turtle_helmet)$/.test(i));
}

test('every wearable with a recipe is at least as protective as its material armor',()=>{
 let checked=0;
 for(const f of fs.readdirSync(ITEMS)){
  const j=JSON.parse(fs.readFileSync(path.join(ITEMS,f),'utf8'));
  const c=j['minecraft:item']?.components;
  const slot=c?.['minecraft:wearable']?.slot,prot=c?.['minecraft:wearable']?.protection;
  if(!slot||typeof prot!=='number')continue;
  const kind=SLOT[slot];if(!kind)continue;
  const mat=materialOf(f.replace(/\.json$/,''));if(!mat)continue;
  checked++;
  const base=BASE[kind][mat.replace('minecraft:','').replace('turtle_helmet','turtle_helmet')]??BASE[kind][mat.replace('minecraft:','')];
  assert.ok(typeof base==='number',`${f}: 素材 ${mat} の守りが不明`);
  assert.ok(prot>=base,`${f}: 守り ${prot} < 素材 ${mat} の ${base}`);
 }
 assert.ok(checked>40,`wearable の検査数が少なすぎる: ${checked}`);
});

test('the reported weak pieces now meet their floors',()=>{
 const want={'gear_026':6,'gear_074':6,'series_leggings_01':5,'series_leggings_04':5,
  'nightwalker_armor_leggings':6,'nightwalker_armor_boots':3,'united_armor_leggings':6,'united_armor_boots':3};
 for(const [id,prot] of Object.entries(want)){
  const j=JSON.parse(fs.readFileSync(path.join(ITEMS,id+'.json'),'utf8'));
  assert.equal(j['minecraft:item'].components['minecraft:wearable'].protection,prot,id);
 }
 for(let i=0;i<8;i++){
  for(const [part,prot] of [['leggings',6],['boots',3]]){
   const j=JSON.parse(fs.readFileSync(path.join(ITEMS,`guardian_armor_${i}_${part}.json`),'utf8'));
   assert.equal(j['minecraft:item'].components['minecraft:wearable'].protection,prot,`guardian_armor_${i}_${part}`);
  }
 }
});

test('catalog defense mirrors the raised chest protection',()=>{
 const src=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/data.js','utf8');
 for(const id of ['gear_026','gear_074']){
  const i=src.indexOf(`"id":"${id}"`);
  assert.ok(i>=0,id);
  const seg=src.slice(i,src.indexOf('"id":"',i+1));
  assert.match(seg,/"defense":6/);
 }
});

test('every trial-only chest armor has a crafting recipe mirroring the trial cost',()=>{
 // 装備自体は存在するのに作業台レシピが無かった 27 点（gear_187〜213）。
 // 試練と同じ素材で作れる（試練は「条件を満たして確実に 1 個」の別ルートのまま）。
 const cost={
  'gear_187':[['hakkai:gear_186',1],['hakkai:crystal_6',8],['hakkai:shard_18',8],['hakkai:chronicle_fragment',4],['minecraft:emerald',32],['minecraft:netherite_scrap',2]],
 };
 for(let i=0;i<8;i++){
  cost[`gear_${188+i}`]=[[`hakkai:crystal_${i}`,4],[`hakkai:shard_${i}`,8],['minecraft:emerald',16],['minecraft:diamond',1]];
  cost[`gear_${196+i}`]=[[`hakkai:gear_${188+i}`,1],[`hakkai:crystal_${i}`,6],[`hakkai:shard_${i}`,12],['minecraft:emerald',24],['minecraft:diamond',1]];
  cost[`gear_${204+i}`]=[[`hakkai:gear_${196+i}`,1],[`hakkai:guardian_core_${i}`,1],[`hakkai:crystal_${i}`,4],['minecraft:emerald',32],['minecraft:ancient_debris',1]];
 }
 cost['gear_212']=Array.from({length:8},(_,i)=>[`hakkai:gear_${204+i}`,1]);
 cost['gear_213']=[['hakkai:gear_212',1],...Array.from({length:8},(_,i)=>[`hakkai:guardian_core_${i}`,1]),['minecraft:emerald',128],['minecraft:netherite_ingot',1]];
 for(const [id,ings] of Object.entries(cost)){
  const rp=path.join(RECIPES,id+'.json');
  assert.ok(fs.existsSync(rp),`${id} のレシピが無い`);
  const r=JSON.parse(fs.readFileSync(rp,'utf8'));
  const rec=r['minecraft:recipe_shapeless'];
  assert.ok(rec,`${id} は shapeless`);
  const got={};
  for(const x of rec.ingredients)got[x.item]=(got[x.item]??0)+1;
  const want={};
  for(const [w,n] of ings)want[w]=(want[w]??0)+n;
  assert.deepEqual(got,want,`${id} の素材は試練と同じ`);
  assert.deepEqual(rec.result,{item:`hakkai:${id}`,count:1});
 }
 // レシピ図鑑（ゲーム内索引）にも載っている
 const idx=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/recipe_index.js','utf8');
 assert.match(idx,/hakkai:gear_187/);
 assert.match(idx,/hakkai:gear_213/);
});
