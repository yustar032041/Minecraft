// 難易度モード（旅路／練達／終幕）の試験。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DIFFICULTY_MODES,MODE_ORDER,readMode,modeOf,setMode,enemyScale,rewardScale,mutantsAlways,scaleEnemy,scaleReward} from '../addons/hakkai/BehaviorPack/scripts/difficulty.js';

test('難易度は 3 段階・未設定と誤設定は旅路に落ちる',()=>{
 assert.deepEqual(MODE_ORDER,['journey','adept','finale']);
 assert.equal(readMode(undefined),'journey');
 assert.equal(readMode('adept'),'adept');
 assert.equal(readMode('bogus'),'journey');
 assert.ok(DIFFICULTY_MODES.finale.mutantsAlways);
 assert.ok(!DIFFICULTY_MODES.journey.mutantsAlways);
 assert.ok(DIFFICULTY_MODES.adept.enemy>1&&DIFFICULTY_MODES.finale.enemy>=2);
 assert.ok(DIFFICULTY_MODES.adept.reward>1);
});

test('モードの読み書きと倍率',()=>{
 const props=new Map();
 const world={getDynamicProperty:k=>props.get(k),setDynamicProperty:(k,v)=>props.set(k,v)};
 assert.equal(modeOf(world),'journey');
 assert.ok(setMode(world,'finale'));
 assert.equal(modeOf(world),'finale');
 assert.equal(enemyScale(world),2);
 assert.equal(rewardScale(world),2);
 assert.equal(mutantsAlways(world),true);
 assert.equal(setMode(world,'bogus'),false);
 assert.equal(modeOf(world),'finale');
 // 読めない世界でも旅路として動く。
 assert.equal(modeOf({getDynamicProperty(){throw Error('x');}}),'journey');
});

test('敵と報酬の乗算は丸めて落ちない',()=>{
 assert.equal(scaleEnemy('journey',120),120);
 assert.equal(scaleEnemy('adept',120),156);
 assert.equal(scaleEnemy('finale',120),240);
 assert.equal(scaleEnemy('bogus',120),120);
 assert.equal(scaleReward('adept',7),11);
 assert.equal(scaleReward('finale',7),14);
 assert.equal(scaleReward('journey',0),1);
});
