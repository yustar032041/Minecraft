// v2.2.4: 八界の装備の「素の攻撃力」（minecraft:damage コンポーネント）は
// 格ごとの下限（I:9・II:11・III:13＝ダイヤの斧 9 以上）を下回らない。
// 実戦の連撃・技ダメージは combat_weapon_tuning の KIND_DAMAGE（剣 12〜16）で既にダイヤ剣 8 を上回る。
import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';
import {catalog} from '../addons/hakkai/BehaviorPack/scripts/data.js';

const HAND=new Set(['剣','斧','ハンマー','槍','扇','杖']);
test('手に持つ装備の素の攻撃力は格の下限以上（ダイヤの斧 9 以上）',()=>{
 const checked=[];
 for(const g of catalog){
  if(!HAND.has(g.kind))continue;
  const f=path.join('addons/hakkai/BehaviorPack/items',`${g.id}.json`);
  if(!fs.existsSync(f))continue;
  const j=JSON.parse(fs.readFileSync(f,'utf8'));
  const d=j['minecraft:item']?.components?.['minecraft:damage'];
  if(typeof d!=='number')continue;
  const floor=7+(g.rank??1)*2;
  assert.ok(d>=floor,`${g.id}（${g.name}・${g.kind}）の素の攻撃力 ${d} は下限 ${floor} 未満`);
  checked.push(g.id);
 }
 assert.ok(checked.length>60,`手装備を ${checked.length} 点検査`);
});
test('実戦の基礎ダメージ（連撃 1 段目）もダイヤの剣 8 を上回る',()=>{
 // KIND_DAMAGE は combat_weapon_tuning の定数（剣 12・斧 14・ハンマー 16・槍 12・扇 10）＋格＋★。
 const s=fs.readFileSync('addons/hakkai/BehaviorPack/scripts/combat_weapon_tuning.js','utf8');
 const m=/export const KIND_DAMAGE=F\(\{([^}]*)\}\)/.exec(s);
 assert.ok(m,'KIND_DAMAGE がある');
 const kinds=Object.fromEntries(m[1].split(',').map(x=>{const [k,v]=x.split(':');return [k.trim(),Number(v)];}));
 for(const k of ['剣','斧','ハンマー','槍','扇'])assert.ok(kinds[k]-2>=8,`${k} の最低値（${kinds[k]}-2）がダイヤの剣 8 以上`);
});
