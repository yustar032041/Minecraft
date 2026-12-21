// 天蓋の銘品（§23 追記)と亀裂の踏破・変異体の純粋式の試験。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {BRAND_NAMES,BRAND_GRADES,ARM_IDS,ARMOR_IDS,MEI_ARMOR_AFFIXES,MEI_WEAPON_AFFIXES,TOP_ARMS,TOP_ARMOR,brandNameFor,brandGradeIdx,brandGradeName,brandDamageBonus,brandGuardBonus,hash32,rollTengaiMei,readTengaiMei,tengaiMeiData,tengaiMeiName,tengaiMeiLore} from '../addons/tengai/BehaviorPack/scripts/brands.js';
import {CRACK_DONE_KEY,CRACK_MAX_DEPTH,crackFloor,readDone,withDone} from '../addons/tengai/BehaviorPack/scripts/crack.js';
import {MUTANT_CHANCE,MUTANT_HP_BOOST_CAP,composeMutant,isTengaiBody,mutantBoostAmp,mutantReward} from '../addons/tengai/BehaviorPack/scripts/mutant.js';

test('天蓋の銘は敵の種類と世界で決まり・等級は重ねで上がる',()=>{
 assert.equal(BRAND_NAMES.length,new Set(BRAND_NAMES).size);
 assert.deepEqual(BRAND_GRADES,['青','朱','金','虹']);
 assert.equal(brandNameFor('tengai:b_kuma',hash32('w')),brandNameFor('tengai:b_kuma',hash32('w')));
 assert.ok(BRAND_NAMES.includes(brandNameFor('tengai:b_kuma',hash32('w'))));
 assert.equal(brandGradeIdx(1),0);assert.equal(brandGradeIdx(4),3);assert.equal(brandGradeIdx(9),3);
 assert.equal(brandGradeName(1),'青');assert.equal(brandGradeName(4),'虹');
});

test('武具は +8%×等級・防具は 6%×等級（八界の銘と同じ流儀）',()=>{
 assert.equal(brandDamageBonus(10,1),0.8);
 assert.equal(brandDamageBonus(10,4),3.2);
 assert.equal(brandGuardBonus(10,1),0.6);
 assert.equal(brandGuardBonus(10,4),2.4);
});

test('武具と防具の ID は実在するアイテム定義と一致する',()=>{
 const items=new Set(fs.readdirSync('addons/tengai/BehaviorPack/items').map(n=>`tengai:${n.replace(/\.json$/,'')}`));
 for(const id of [...ARM_IDS,...ARMOR_IDS])assert.ok(items.has(id),id);
 assert.equal(ARM_IDS.length,18);assert.equal(ARMOR_IDS.length,4);
});

test('亀裂の踏破は初回だけ記録に加わる・壊れた値は空に落ちる',()=>{
 assert.equal(CRACK_DONE_KEY,'tengai:crack_done_v1');
 const d=[0,2];
 assert.deepEqual(withDone(d,4),{first:true,next:[0,2,4]});
 assert.deepEqual(withDone(d,2),{first:false,next:[0,2]});
 assert.deepEqual(readDone('[]'),[]);
 assert.deepEqual(readDone('not json'),[]);
 assert.deepEqual(readDone('[0,"x",99,-1,3]'),[0,3]); // 範囲外と異形は落とす
 assert.equal(crackFloor(12345,8).boss,false); // メニューの最深部は d=8（§23.2 で転送は depth>=8）
 assert.equal(crackFloor(12345,9).boss,true);assert.equal(CRACK_MAX_DEPTH,9);
});

test('天蓋単体の変異体は体の異形だけが対象・HP 段は hpMul-1（上限 7）',()=>{
 assert.equal(isTengaiBody('tengai:b_kuma'),true);
 assert.equal(isTengaiBody('hakkai:foe_0_3'),false);
 assert.equal(MUTANT_CHANCE,0.02);
 assert.equal(mutantBoostAmp(6),5);assert.equal(mutantBoostAmp(8),7);
 assert.equal(mutantBoostAmp(9),MUTANT_HP_BOOST_CAP);assert.equal(mutantBoostAmp(0),0);
 const m=composeMutant(42,'tengai:b_kuma',1);
 assert.ok(m.hpMul>=6&&m.hpMul<=8);assert.ok(m.name.length>0);
 assert.ok(mutantReward(8).shards>=60);
});

test('天蓋の銘品（v2.3.13）: 全武具が対象・上位は大敵の戦利品だけ',()=>{
 const items=new Set(fs.readdirSync('addons/tengai/BehaviorPack/items').map(n=>`tengai:${n.replace(/\.json$/,'')}`));
 const lcg=seed=>{let s=seed;return ()=>{s=(s*16807)%2147483647;return s/2147483647;};};
 const top=new Set([...TOP_ARMS,...TOP_ARMOR]);
 for(let i=0;i<600;i++){
  const m=rollTengaiMei(lcg(i*17+5),{major:false});
  assert.ok(items.has(m.item),m.item);
  assert.ok(m.rarity<2,'秘宝は大敵の戦利品だけ');
  assert.ok(!m.top&&!top.has(m.key),'上位武具は大敵の戦利品だけ');
  assert.ok(m.affixes.length>=1&&m.affixes.length<=3);
  const back=readTengaiMei(tengaiMeiData(m));
  assert.deepEqual(back.affixes,m.affixes);assert.equal(back.rarity,m.rarity);
  assert.ok(tengaiMeiName(m).length<80);assert.ok(tengaiMeiLore(m).length<=8);
  const pool=(m.armor?MEI_ARMOR_AFFIXES:MEI_WEAPON_AFFIXES).map(a=>a.id);
  for(const [id] of m.affixes)assert.ok(pool.includes(id),`${m.item} ${id}`);
 }
 let sawTop=false,sawTreasure=false;
 for(let i=0;i<600;i++){
  const m=rollTengaiMei(lcg(i*23+7),{major:true});
  assert.ok(items.has(m.item),m.item);
  if(top.has(m.key))sawTop=true;
  if(m.rarity===2)sawTreasure=true;
 }
 assert.ok(sawTop,'大敵から上位武具の銘品');assert.ok(sawTreasure,'大敵から秘宝の銘品');
});
