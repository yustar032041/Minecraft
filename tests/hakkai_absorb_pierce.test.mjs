// v2.2.4: 固有技・反撃などの「防具を通す傷」が衝撃吸収（黄色いハート）を消費するように。
// 体力を直接減らす方式は吸収を丸ごと無視するため、防具で減らない magic ダメージに置き換えた。
// ここでは置き換えが確実に入ったことをソース検査で守る（実行時は Bedrock の applyDamage）。
import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
const read=f=>fs.readFileSync(f,'utf8');

test('管理者の最終形態の固定ダメージは magic で落とし体力を直接減らさない',()=>{
 const s=read('addons/hakkai/BehaviorPack/scripts/warden_finale.js');
 const strike=s.slice(s.indexOf('function strike('),s.indexOf('function strike(')+1600);
 assert.match(strike,/fixed[\s\S]*?applyDamage\(amount,\{cause:EntityDamageCause\.magic,damagingEntity:e\}\)/,'固定ダメージは magic');
 assert.doesNotMatch(strike,/setCurrentValue\(h\.currentValue-amount\)/,'直接減算は廃止');
});

test('八界の敵性圧の上限処理も magic で落とす',()=>{
 const s=read('addons/hakkai/BehaviorPack/scripts/main.js');
 const wiring=s.slice(s.indexOf('createHostilePressure({'),s.indexOf('createHostilePressure({')+400);
 assert.match(wiring,/trueDamage:\(p,amount\)=>\{if\(isCreative\(p\)\)return;try\{p\.applyDamage\(amount,\{cause:EntityDamageCause\.magic\}\)/,'magic ダメージ');
 assert.doesNotMatch(wiring,/setCurrentValue\(Math\.max\(0,h\.currentValue-amount\)\)/,'直接減算は廃止');
});

test('天蓋の裏天王・巨人・怪物・床の真傷は magic（吸収を消費）',()=>{
 const ura=read('addons/tengai/BehaviorPack/scripts/ura_self.js');
 const pierce=ura.slice(ura.indexOf('function pierceHit('),ura.indexOf('function pierceHit(')+600);
 assert.match(pierce,/applyDamage\(amount, valid\(src\) \? \{ cause: 'magic', damagingEntity: src \} : \{ cause: 'magic' \}\)/);
 const mon=read('addons/tengai/BehaviorPack/scripts/monsters.js');
 const td=mon.slice(mon.indexOf('function trueDamage('),mon.indexOf('function trueDamage(')+600);
 assert.match(td,/applyDamage\(amount, valid\(src\) \? \{ cause: 'magic', damagingEntity: src \} : \{ cause: 'magic' \}\)/,'真傷は magic');
 assert.doesNotMatch(td,/applyDamage\(1000/,'体力 1 にして 1000 で倒す方式は廃止');
 const gia=read('addons/tengai/BehaviorPack/scripts/giants.js');
 assert.match(gia,/applyDamage\(enemyDamage\(3\), \{ cause: 'magic', damagingEntity: e \}\)/,'巨人の踏み傷は magic');
 const floor=read('addons/tengai/BehaviorPack/scripts/damage_floor.js');
 const ftd=floor.slice(floor.indexOf('function trueDamage('),floor.indexOf('function trueDamage(')+700);
 assert.match(ftd,/cause: 'magic'/,'床の真傷は magic');
});

test('プレイヤー自身の技コストと印の反撃は据え置き（自分の力なので）',()=>{
 const arms=read('addons/tengai/BehaviorPack/scripts/arms.js');
 assert.match(arms,/function pay\(player, v\)/,'技のコスト払いは残す');
 const sigils=read('addons/tengai/BehaviorPack/scripts/sigils.js');
 assert.match(sigils,/防具を無視する固定ダメージ/,'印の追撃は残す');
});
