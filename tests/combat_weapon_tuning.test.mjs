import test from 'node:test';
import assert from 'node:assert/strict';
import {catalog} from '../addons/hakkai/BehaviorPack/scripts/data.js';
import {authoredMove} from '../addons/hakkai/BehaviorPack/scripts/combat_weapon_movesets.js';
import {WEAPON_TUNING,tuneStage,tuneArt,tuneTraits,weaponBaseDamage,actionStageCost,weaponImpact,weaponDetailLines,KIND_DAMAGE} from '../addons/hakkai/BehaviorPack/scripts/combat_weapon_tuning.js';
import {artMove,artCooldown,weaponArtLines,ARTS} from '../addons/hakkai/BehaviorPack/scripts/combat_arts.js';
import {TRAITS} from '../addons/hakkai/BehaviorPack/scripts/combat_traits.js';
import {WARDEN_BLADES} from '../addons/hakkai/BehaviorPack/scripts/warden_blades.js';
import {ULTIMATE_WEAPONS} from '../addons/hakkai/BehaviorPack/scripts/ultimate_weapons.js';

const MELEE=['剣','斧','ハンマー','槍','扇'];
const melee=catalog.filter(g=>MELEE.includes(g.kind)&&authoredMove(g,1));
const byId=new Map(catalog.map(g=>[g.id,g]));
const moves=g=>[1,2,3].map(s=>tuneStage(g,s,authoredMove(g,s)));

test('近接武器77本（v8.0.0 で伝説8本を追加）すべてに個別の調整がある',()=>{
 assert.equal(melee.length,59);
 for(const g of melee)assert.ok(WEAPON_TUNING[g.id],g.id);
 for(let i=0;i<8;i++)assert.ok(WEAPON_TUNING[`warden_blade_${i}`]);
 assert.ok(WEAPON_TUNING.ult_sword&&WEAPON_TUNING.ult_axe);
 assert.equal(Object.keys(WEAPON_TUNING).length,77);
 assert.ok(Array.isArray(WARDEN_BLADES)||typeof WARDEN_BLADES==='object');
 assert.ok(ULTIMATE_WEAPONS);
});

test('調整の値は決めた範囲に収まり、特徴と技の名前が実在する',()=>{
 for(const [id,t] of Object.entries(WEAPON_TUNING)){
  assert.ok(t.impact>=.8&&t.impact<=1.6,id);
  assert.ok(t.stamina>=-1&&t.stamina<=2,id);
  assert.equal(t.s.length,3,id);
  for(const d of t.s){assert.equal(d.w,undefined,`${id} 連撃の構え tick はアニメと共有なので変えない`);assert.ok(!d.r||Math.abs(d.r)<=2,id);}
  assert.ok(TRAITS[t.trait],`${id} ${t.trait}`);
  assert.ok([1,2,3].includes(t.traitStage),id);
  assert.ok(['dash','low','rise'].includes(t.fav),id);
  assert.ok(['dash','low','rise'].includes(t.weak),id);
  assert.notEqual(t.fav,t.weak,id);
  assert.ok(t.note&&t.note.length>=6,id);
 }
});

test('系列の II・III は同じ段で威力・間合いが下がらず、隙が増えない',()=>{
 for(const g of melee){
  if(!g.prev)continue;const p=byId.get(g.prev);
  const a=moves(g),b=moves(p);
  for(let i=0;i<3;i++){
   assert.ok((a[i].power??0)>=(b[i].power??0),`${g.id} ${i+1}段 威力`);
   assert.ok(a[i].recovery<=b[i].recovery,`${g.id} ${i+1}段 隙`);
   assert.ok((a[i].reach??0)>=(b[i].reach??0),`${g.id} ${i+1}段 間合い`);
   assert.equal(a[i].windup,authoredMove(g,i+1).windup,`${g.id} 構えはアニメと一致`);
  }
  for(const slot of ['dash','low','rise']){
   assert.ok(artMove(g,slot).power>=artMove(p,slot).power,`${g.id} ${slot} 威力`);
   assert.ok(artCooldown(g,slot)<=artCooldown(p,slot),`${g.id} ${slot} 再使用`);
  }
  assert.ok(weaponBaseDamage(g)>weaponBaseDamage(p),`${g.id} 基礎ダメージ`);
 }
});

test('隙は構えと当たりの後に必ず残る',()=>{
 for(const g of melee)for(const m of moves(g))assert.ok(m.recovery>=m.windup+Math.max(...(m.pulses??[0]))+1,g.id);
});

test('同じ種類でも武器ごとに数値が違う（77本で同じ組み合わせがない）',()=>{
 const seen=new Map();
 for(const g of melee){
  const t=WEAPON_TUNING[g.id];
  const key=JSON.stringify([g.kind,weaponBaseDamage(g),moves(g).map(m=>[m.power,m.recovery,m.reach,m.maxTargets]),t.impact,t.stamina,t.fav,t.trait]);
  assert.ok(!seen.has(key),`${g.id} と ${seen.get(key)} が同じ`);seen.set(key,g.id);
 }
});

test('基礎ダメージは種類・格・★・系列の重さで決まり、旧来の番号循環ではない',()=>{
 const g001=byId.get('gear_001'),g052=byId.get('gear_052'),g048=byId.get('gear_048');
 assert.equal(weaponBaseDamage(g001),KIND_DAMAGE['斧']+2+1);
 assert.ok(weaponBaseDamage(g052)>weaponBaseDamage(g048),'最重の大槌は最速の剣より重い');
 for(const g of melee){const d=weaponBaseDamage(g);assert.ok(d>=10&&d<=30,`${g.id} ${d}`);}
 assert.equal(weaponBaseDamage({id:'warden_blade_0',kind:'剣',damage:27}),undefined,'守護獣の剣は従来値');
});

test('得意技は速く重く、苦手技は再使用が長い',()=>{
 for(const g of melee){
  const t=WEAPON_TUNING[g.id],base=ARTS[g.kind];
  const fav=artMove(g,t.fav),weak=artMove(g,t.weak);
  assert.ok(fav.favored&&fav.power>=base[t.fav].power&&fav.cooldown<base[t.fav].cooldown,g.id);
  assert.ok(fav.windup<=base[t.fav].windup,g.id);
  assert.ok(fav.follow.power>=base[t.fav].follow.power,g.id);
  assert.ok(weak.weak&&weak.cooldown>base[t.weak].cooldown,g.id);
 }
 assert.equal(tuneArt({id:'nothing',kind:'剣'},'dash',ARTS['剣'].dash),ARTS['剣'].dash);
});

test('固有の特徴は決めた段に入り、特徴は3つまで',()=>{
 const g=byId.get('gear_048');
 const tr=tuneTraits(g,1,['heavy','armor','sweep']);
 assert.ok(tr.includes('swift'));assert.equal(tr.length,3);
 assert.deepEqual(tuneTraits(g,2,['heavy']),['heavy']);
 assert.deepEqual(tuneTraits(g,1,['heavy'],true),['heavy'],'武器技は技ごとの特徴のまま');
});

test('連撃のスタミナと衝撃は武器の重さで変わる',()=>{
 assert.equal(actionStageCost(byId.get('gear_048'),1),5);
 assert.equal(actionStageCost(byId.get('gear_052'),3),14);
 assert.equal(actionStageCost({id:'x'},2),8);
 assert.ok(weaponImpact(byId.get('gear_164'))>weaponImpact(byId.get('gear_005')));
 assert.equal(weaponImpact({id:'x'}),1);
});

test('装備の詳細に性能表と武器技が出る',()=>{
 const g=byId.get('gear_161');
 const lines=weaponDetailLines(g).join('\n');
 for(const w of ['基礎ダメージ','攻撃速度','衝撃','得意技','固有 鎧砕き','1段「','3段「'])assert.ok(lines.includes(w),w);
 const arts=weaponArtLines(g).join('\n');
 assert.ok(arts.includes('得意')&&arts.includes('苦手')&&arts.includes('再使用'));
 assert.deepEqual(weaponDetailLines({id:'gear_unknown'}),[]);
});

test('戦闘処理に調整がつながっている',async()=>{
 const fs=await import('node:fs');
 const src=fs.readFileSync(new URL('../addons/hakkai/BehaviorPack/scripts/combat_action.js',import.meta.url),'utf8');
 for(const w of ['tuneStage(g,stage,authoredMove(g,stage))','tuneTraits(g,stage,','actionStageCost(g,stage)','weaponImpact(g)','weaponBaseDamage(g)'])assert.ok(src.includes(w),w);
 const main=fs.readFileSync(new URL('../addons/hakkai/BehaviorPack/scripts/main.js',import.meta.url),'utf8');
 assert.ok(main.includes('weaponDetailLines')&&main.includes('weaponArtLines'));
});

test('武器ごとの個別調整表が最新',async()=>{
 const {execFileSync}=await import('node:child_process');
 const out=execFileSync(process.execPath,['--no-warnings','--experimental-loader','./tests/minecraft_stub_loader.mjs','--experimental-default-type=module','tools/build_weapon_tuning_table.mjs','--check'],{encoding:'utf8'});
 assert.match(out,/77 weapons up to date/);
});
