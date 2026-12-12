// 天蓋の亀裂（§10.5・E3)の試験。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CRACK_LAWS,CRACK_ORDER,CRACK_MAX_DEPTH,crackFloor,crackLines} from '../addons/tengai/BehaviorPack/scripts/crack.js';

test('亀裂は 5 法則・最深部はエンド接続',()=>{
 assert.equal(CRACK_ORDER.length,5);
 assert.equal(CRACK_MAX_DEPTH,9);
 const top=crackFloor(3,9);
 assert.equal(top.boss,true);
 assert.equal(top.endsAtVoid,true);
 const a=crackFloor(3,4),b=crackFloor(3,4);
 assert.deepEqual(a,b);
 assert.ok(CRACK_ORDER.includes(a.law));
 assert.ok(a.foes>=3);
});

test('深いほど欠片が増え・難易度倍率と最深部の表示',()=>{
 assert.ok(crackFloor(1,8).shards>crackFloor(1,0).shards);
 const lines=crackLines(2,'finale');
 assert.ok(lines[0].includes('天蓋の亀裂'));
 assert.ok(lines.some(l=>l.includes('最深部')));
 assert.ok(lines.some(l=>l.includes('エンド')));
});
