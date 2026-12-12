// content.js の純粋に近い部分の試験: 属性武器の刻印と一撃・ボスの上乗せ・
// 強敵の種個性・連合の還元・曲の割り当て・銘の刻印（§16)・錬磨・継承・雑魚の火力（§14)。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ATTR_BASE_GEAR,ATTR_KEY,TRACK_SOUND,markAttrWeapon,readAttr,attrStrike,bossExtraHp,foeModelOf,FOE_FX,alliancePointsPerMinute,BRAND_NAMES,BRAND_ELEMENT,brandNameFor,brandGradeIdx,brandGradeName,brandDamageBonus,brandGuardBonus,TRAIT_POOL,traitRollOf,inheritPlan,raiseFoeHitCalc} from '../addons/hakkai/BehaviorPack/scripts/content.js';
import {ATTR_ELEMENTS,ATTR_FORMS} from '../addons/hakkai/BehaviorPack/scripts/attr_weapons.js';
import {BGM_TRACKS} from '../addons/hakkai/BehaviorPack/scripts/finale_music.js';
import {GUARDIAN_HP,WARDEN_HP,COLOSSUS_HP,FOE_DAMAGE_CAP} from '../addons/hakkai/BehaviorPack/scripts/enemy_boost.js';

function fakeItem(){
 const props=new Map();let lore=[],name;
 return {props,setDynamicProperty:(k,v)=>v===undefined?props.delete(k):props.set(k,v),getDynamicProperty:k=>props.get(k),
  setLore:l=>{lore=l;},getLore:()=>lore,set nameTag(v){name=v;},get nameTag(){return name;}};
}

test('属性武器は 6 形とも既存カタログを土台に刻印される',()=>{
 for(const f of ATTR_FORMS)assert.match(ATTR_BASE_GEAR[f],/^hakkai:gear_\d+$/);
 const it=fakeItem(),s=markAttrWeapon(it,'thunder','spear',2);
 assert.equal(s.name,'雷の槍');
 assert.equal(readAttr(it).e,'thunder');
 assert.equal(readAttr(it).f,'spear');
 assert.equal(readAttr(it).r,2);
 assert.ok(it.nameTag.includes('雷の槍'));
 assert.ok(it.getLore().some(l=>l.includes('導雷')));
});

test('一撃の上乗せは属性ごとに決まり・法則相性が乗る',()=>{
 assert.equal(attrStrike('thunder','quick').extra,3.75===0?0:4); // 3×1.25 を四捨五入
 assert.equal(attrStrike('thunder','fog').extra,3); // 相性なし
 assert.equal(attrStrike('dark','fog').heal,1);
 assert.equal(attrStrike('sand','quick',{hitIndex:2}).extra>0,true);
 assert.equal(attrStrike('sand','quick',{hitIndex:1}).extra,0);
 assert.equal(attrStrike('sky','quick',{airborne:true}).extra,2);
 assert.equal(attrStrike('sky','quick',{airborne:false}).extra,0);
 assert.equal(attrStrike('mist','fog').self,'resist');
 assert.equal(attrStrike('wind','lowgrav').force,true);
 assert.equal(attrStrike('bogus','quick'),undefined);
});

test('ボスの上乗せは §14 の新数値−旧数値',()=>{
 assert.equal(bossExtraHp('guardian'),GUARDIAN_HP.new-GUARDIAN_HP.old);
 assert.equal(bossExtraHp('warden'),WARDEN_HP.new-WARDEN_HP.old);
 assert.equal(bossExtraHp('colossus'),COLOSSUS_HP.new-COLOSSUS_HP.old);
 assert.equal(bossExtraHp('other'),0);
});

test('強敵の種個性は ID の数字から決まり・効果が対応する',()=>{
 assert.equal(foeModelOf('hakkai:foe_0_3'),FOE_FX[foeModelOf('hakkai:foe_0_3')]!==undefined?foeModelOf('hakkai:foe_0_3'):undefined);
 assert.equal(FOE_FX[foeModelOf('hakkai:foe_0_3')],'levitation'); // (0*7+3)%6=3→bird
 assert.equal(foeModelOf('minecraft:zombie'),undefined);
 assert.equal(foeModelOf('hakkai:guardian_2'),undefined);
});

test('連合の工房値還元は位ごとの定数',()=>{
 assert.equal(alliancePointsPerMinute('前哨'),0);
 assert.equal(alliancePointsPerMinute('宿営'),2);
 assert.equal(alliancePointsPerMinute('城塞'),3);
 assert.equal(alliancePointsPerMinute('大本営'),5);
 assert.equal(alliancePointsPerMinute('未知'),0);
});

test('16 曲すべてにバニラの演奏 id が割り当てられている',()=>{
 assert.equal(BGM_TRACKS.length,16);
 for(const t of BGM_TRACKS)assert.match(TRACK_SOUND[t.id],/^music\./);
 assert.equal(Object.keys(TRACK_SOUND).length,16);
});

test('48 種の id が一意で刻印が全部書ける',()=>{
 const seen=new Set();
 for(const e of ATTR_ELEMENTS)for(const f of ATTR_FORMS){
  const it=fakeItem();markAttrWeapon(it,e,f,1);
  const a=readAttr(it);
  const key=`${a.e}:${a.f}`;
  assert.equal(seen.has(key),false);seen.add(key);
  assert.ok(it.nameTag.length>0);
 }
 assert.equal(seen.size,48);
});

test('銘の刻印（§16): 銘は敵の種類と種で決まり・等級は重ねで上がる',()=>{
 assert.equal(BRAND_NAMES.length,16);
 for(const b of BRAND_NAMES)assert.ok(BRAND_ELEMENT[b]);
 // 同じ敵と種なら常に同じ銘（周回すれば同じ銘が集まる）
 assert.equal(brandNameFor('hakkai:foe_0_3',12345),brandNameFor('hakkai:foe_0_3',12345));
 assert.ok(BRAND_NAMES.includes(brandNameFor('hakkai:foe_0_3',12345)));
 // 等級: 1=青・2=朱・3=金・4=虹
 assert.equal(brandGradeIdx(1),0);assert.equal(brandGradeIdx(4),3);assert.equal(brandGradeIdx(9),3);
 assert.equal(brandGradeName(1),'青');assert.equal(brandGradeName(2),'朱');assert.equal(brandGradeName(3),'金');assert.equal(brandGradeName(4),'虹');
 // 小効果: 等級ごとに +8% ずつ（青 +8%・虹 +32%）
 assert.equal(brandDamageBonus(10,1),0.8);
 assert.equal(brandDamageBonus(10,4),3.2);
 assert.equal(brandDamageBonus(0,4),0);
});

test('錬磨（§16): trait と数字が再抽選される',()=>{
 assert.equal(TRAIT_POOL.length,10);
 const a=traitRollOf(999,1),b=traitRollOf(999,1);
 assert.deepEqual(a,b); // 同じ種と serial なら同じ結果
 assert.ok(TRAIT_POOL.includes(a.trait));
 assert.ok(a.bonus>=1&&a.bonus<=3);
 assert.ok(a.label.length>0);
 const seen=new Set();
 for(let s=0;s<40;s++)seen.add(traitRollOf(1234,s).trait);
 assert.ok(seen.size>=5); // 複数の trait が出る
});

test('継承（§16): 同型だけ合成・良い数字と銘を残す',()=>{
 const keeper={typeId:'hakkai:gear_016',brand:{name:'鳴神',count:3},refine:{trait:'crit',bonus:2}};
 const donor={typeId:'hakkai:gear_016',brand:{name:'鳴神',count:2},refine:{trait:'bleed',bonus:3}};
 const plan=inheritPlan(keeper,donor);
 assert.equal(plan.brand.count,3); // 多い方の銘
 assert.equal(plan.refine.bonus,3); // 良い数字
 assert.equal(plan.consumed,donor);
 assert.equal(inheritPlan({...keeper,typeId:'hakkai:gear_001'},{...donor,typeId:'hakkai:gear_001'}).brand.count,3);
 assert.equal(inheritPlan(keeper,{...donor,typeId:'hakkai:gear_001'}),undefined);
 assert.equal(inheritPlan(keeper,undefined),undefined);
});

test('雑魚敵の火力（§14): ×1.25 で上限 8・除外はそのまま',()=>{
 assert.equal(raiseFoeHitCalc(4,{isFoe:true}),5);
 assert.equal(raiseFoeHitCalc(12,{isFoe:true}),FOE_DAMAGE_CAP);
 assert.equal(raiseFoeHitCalc(6.4,{isFoe:true}),8);
 assert.equal(raiseFoeHitCalc(12,{isFoe:true,exempt:true}),FOE_DAMAGE_CAP); // rushArena は上げず上限だけ
});


test('防具の銘（§23.2): 被ダメージの軽減は 6%×等級・最良の 1 枚が効く',()=>{
 assert.equal(brandGuardBonus(10,1),0.6);
 assert.equal(brandGuardBonus(10,2),1.2);
 assert.equal(brandGuardBonus(10,3),1.8);
 assert.equal(brandGuardBonus(10,4),2.4); // 虹銘の防具で同銘の敵から -24%
 assert.equal(brandGuardBonus(0,4),0);
});
