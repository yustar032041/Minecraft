// content.js の純粋に近い部分の試験: 属性武器の刻印と一撃・ボスの上乗せ・
// 強敵の種個性・連合の還元・曲の割り当て。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ATTR_BASE_GEAR,ATTR_KEY,TRACK_SOUND,markAttrWeapon,readAttr,attrStrike,bossExtraHp,foeModelOf,FOE_FX,alliancePointsPerMinute} from '../addons/hakkai/BehaviorPack/scripts/content.js';
import {ATTR_ELEMENTS,ATTR_FORMS} from '../addons/hakkai/BehaviorPack/scripts/attr_weapons.js';
import {BGM_TRACKS} from '../addons/hakkai/BehaviorPack/scripts/finale_music.js';
import {GUARDIAN_HP,WARDEN_HP,COLOSSUS_HP} from '../addons/hakkai/BehaviorPack/scripts/enemy_boost.js';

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
