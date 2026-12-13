// 8界風記の世界生成（features / feature_rules / structures）の静的試験。
// 実機で「第三層の大構造物・ネザーとエンドの追加地形が生えていない」原因になった
// 3 種の不具合（ルールの places_feature の置き場所・ネザーの heightmap・設置許可リスト）
// を二度と通さないためのガード。バニラタグ一覧は bedrock-samples の biome 定義から
// 抽出した実在タグのスナップショット（2026-11 現在）。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const BP='addons/hakkai/BehaviorPack';
const DIM_RANGE={nether:[0,127],end:[0,256],overworld:[-64,320]};
const NETHER_TAGS=new Set(['nether_wastes','crimson_forest','warped_forest','soulsand_valley','basalt_deltas','nether']);
const END_TAGS=new Set(['the_end']);
// bedrock-samples behavior_pack/biomes/*.biome.json の minecraft:tags.tags に実在する値
const VANILLA_TAGS=new Set(['animal','monster','overworld','caves','mountains','mutated','frozen','cold','lukewarm','desert','mesa','jungle','savanna','taiga','forest','plains','river','beach','ocean','deep','cherry_grove','meadow','mangrove_swamp','mooshroom_island','pale_garden','deep_dark','lush_caves','dripstone_caves','nether','nether_wastes','netherwart_forest','crimson_forest','warped_forest','soulsand_valley','basalt_deltas','the_end','extreme_hills','shore','overworld_generation','mountain','bee_habitat','rare','frozen_peaks','stony_shore','snowy_slopes','jagged_peaks','grove','old_growth_pine_taiga','bamboo_jungle','sunflower_plains','ice_spikes','dripstone']);
// エンジン内蔵で bedrock-samples に定義ファイルが無いレガシー biome のタグ（swamp など）。
// ルール側は any_of の別タグ（beach・river・mangrove_swamp）でも成立しているため許可する。
VANILLA_TAGS.add('swamp');
// ルールが直接置く機能（search 経由の構造物機能は search をはさんで逆引き）
function ruleForFeature(id){
 for(const[,r]of rules)if(r.description.places_feature===id)return r;
 for(const[,f]of features){
  if(f.def.places_feature===id){
   for(const[,r]of rules)if(r.description.places_feature===f.def.description.identifier)return r;
  }
 }
 return null;
}

const features=new Map();
for(const f of fs.readdirSync(`${BP}/features`)){
 if(!f.endsWith('.json'))continue;
 const d=JSON.parse(fs.readFileSync(`${BP}/features/${f}`,'utf8'));
 const k=Object.keys(d).find(x=>x.startsWith('minecraft:'));
 features.set(d[k].description.identifier,{file:f,def:d[k],type:k});
}
const rules=new Map();
for(const f of fs.readdirSync(`${BP}/feature_rules`)){
 if(!f.endsWith('.json'))continue;
 const d=JSON.parse(fs.readFileSync(`${BP}/feature_rules/${f}`,'utf8'));
 rules.set(f.replace(/\.json$/,''),d['minecraft:feature_rules']);
}
const structures=new Set(fs.readdirSync(`${BP}/structures/hakkai`).map(f=>f.replace(/\.mcstructure$/,'')));
const bpBlocks=new Set(fs.readdirSync(`${BP}/blocks`).map(f=>f.replace(/\.json$/,'')));

function tagValues(filter){
 const out=[];
 const walk=o=>{
  if(Array.isArray(o)){for(const v of o)walk(v);return;}
  if(o&&typeof o==='object'){
   if(o.test==='has_biome_tag')out.push(o.value);
   for(const v of Object.values(o))walk(v);
  }
 };
 walk(filter);return out;
}
function dimensionOf(tags){
 if(tags.some(t=>NETHER_TAGS.has(t)))return 'nether';
 if(tags.some(t=>END_TAGS.has(t)))return 'end';
 return 'overworld';
}
function knownBlock(id){
 if(id.startsWith('minecraft:'))return true;
 if(id.startsWith('hakkai:'))return bpBlocks.has(id.slice(7));
 return false;
}

test('feature rule の places_feature は description の中にある（スキーマどおり）',()=>{
 for(const[name,rule]of rules){
  assert.ok(rule.description,'ルールに description がない: '+name);
  assert.ok(rule.description.places_feature,'places_feature が description の外: '+name);
  assert.equal(rule.places_feature,undefined,`places_feature がトップレベルにある（無効・実機で生成されない）: ${name}`);
 }
});

test('ルールと機能の参照・ファイル名・構造物の実在はすべて整合する',()=>{
 for(const[name,rule]of rules){
  assert.ok(features.has(rule.description.places_feature),`ルール ${name} が指す機能が存在しない: ${rule.description.places_feature}`);
  const ident=rule.description.identifier.split(':').pop();
  assert.equal(ident,name,'ルールの identifier とファイル名が不一致: '+name);
 }
 for(const[id,f]of features){
  const stem=f.file.replace(/\.json$/,'');
  assert.equal(id.split(':').pop(),stem,'機能の identifier とファイル名が不一致: '+f.file);
  const target=f.def.places_feature;
  if(target)assert.ok(features.has(target),`機能 ${id} が指す機能が存在しない: ${target}`);
  if(f.def.structure_name)assert.ok(structures.has(f.def.structure_name.split(':').pop()),`機能 ${id} の構造物が存在しない: ${f.def.structure_name}`);
 }
});

test('biome フィルタのタグはすべてバニラに実在する（死んだタグを作らない）',()=>{
 for(const[name,rule]of rules){
  const bf=rule.conditions['minecraft:biome_filter'];
  assert.ok(bf,'biome_filter がない: '+name);
  for(const t of tagValues(bf))assert.ok(VANILLA_TAGS.has(t),`実在しない biome タグ "${t}"（フィルタが永遠に通らず生成されない）: ${name}`);
 }
});

test('散布の Y 範囲はその次元の内側にある（ネザー 0–127・エンド 0–256）',()=>{
 for(const[name,rule]of rules){
  const tags=tagValues(rule.conditions['minecraft:biome_filter']);
  const dim=dimensionOf(tags);
  const y=rule.distribution?.y;
  if(!y||typeof y==='string')continue; // heightmap 式は範囲を持たない
  const[lo,hi]=y.extent,[min,max]=DIM_RANGE[dim];
  assert.ok(lo>=min&&hi<=max,`${dim} の Y 範囲外（${lo}–${hi}）: ${name}`);
 }
});

test('ネザーの表面配置に heightmap 式を使わない（岩盤の屋根を指す）',()=>{
 for(const[name,rule]of rules){
  const tags=tagValues(rule.conditions['minecraft:biome_filter']);
  const dim=dimensionOf(tags);
  // エンドには岩盤の屋根が無いので heightmap は正常・ネザーだけ禁止
  if(dim==='nether'&&typeof rule.distribution?.y==='string'){
   assert.fail(`heightmap 式は ${dim} では岩盤基準になる: ${name}`);
  }
 }
});

test('構造物機能の設置許可リストは実在するブロックだけ・次元の地形ブロックを含む',()=>{
 const NETHER_GROUND=['minecraft:lava','minecraft:flowing_lava','minecraft:netherrack','minecraft:basalt','minecraft:blackstone','minecraft:soul_sand','minecraft:soul_soil'];
 const END_GROUND=['minecraft:end_stone'];
 for(const[id,f]of features){
  if(f.type!=='minecraft:structure_template_feature')continue;
  const al=f.def.constraints?.block_intersection?.block_allowlist||[];
  assert.ok(al.length>0,'block_allowlist が空: '+id);
  for(const b of al)assert.ok(knownBlock(b),`許可リストに未登録のブロック "${b}": ${id}`);
  const rule=ruleForFeature(id);
  const tags=rule?tagValues(rule.conditions['minecraft:biome_filter']):[];
  const dim=dimensionOf(tags);
  if(dim==='nether')assert.ok(NETHER_GROUND.some(b=>al.includes(b)),`ネザーの地形ブロックが許可されていない（埋まって失敗する）: ${id}`);
  if(dim==='end')assert.ok(END_GROUND.some(b=>al.includes(b)),`エンドの地形ブロックが許可されていない: ${id}`);
 }
});

test('オア機能の置換対象と出力ブロックは実在する',()=>{
 for(const[id,f]of features){
  if(f.type!=='minecraft:ore_feature')continue;
  assert.ok(knownBlock(f.def.places_block),`出力ブロックが未登録: ${id} ${f.def.places_block}`);
  for(const b of f.def.may_replace||[])assert.ok(knownBlock(b),`置換対象に未登録のブロック "${b}": ${id}`);
 }
});

test('特定の修正が戻っていない（第三層・ネザー・エンドの大構造物）',()=>{
 // ネザーとエンドの大構造物のルールは有効なスキーマで・ネザーの Y は岩盤内
 for(const n of ['field_hell_crossing','field_ember_library','field_soul_beacon','field_warp_lantern','field_basalt_anvil']){
  const r=rules.get(`${n}_search_rule`);
  assert.ok(r?.description.places_feature,`${n} のルールが無効`);
  assert.equal(r.conditions.placement_pass,'underground_pass');
  assert.ok(r.distribution.y.extent[0]>=0,`${n} の Y 下限がネザーの岩盤より下`);
 }
 // 海の守護者の散布は海底の高さ帯（y 0 未満は液面より下すぎる）
 const sea=rules.get('field_sea_guardian_search_rule');
 assert.deepEqual(sea.distribution.y.extent,[8,55]);
 // 冥界の祭壇は search 方式で・高さは屋根に頼らない
 const altar=rules.get('survey_underworld_altar_rule');
 assert.equal(altar.description.places_feature,'hakkai:survey_underworld_altar_search');
 assert.equal(altar.conditions.placement_pass,'underground_pass');
 assert.ok(features.has('hakkai:survey_underworld_altar_search'));
 assert.equal(typeof altar.distribution.y,'object');
});
