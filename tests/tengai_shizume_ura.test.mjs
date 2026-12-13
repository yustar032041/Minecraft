// v1.5.0：天鎮めの灯（落ちてくる裏界への対処法）と、裏の自分（装備と戦い方を写す）の決まりごと
import test from 'node:test';
import assert from 'node:assert/strict';
import { SHIZUME, addCharge, deflect, guardingLamp, lampAt, shielded } from '../addons/tengai/BehaviorPack/scripts/core/shizume_core.js';
import { counterPlan, mirrorStats, styleOf } from '../addons/tengai/BehaviorPack/scripts/core/ura_core.js';

const lamp = (x, z, c = 2, d = 'o') => ({ d, x, y: 64, z, c });

test('灯：力が残っていれば半径の中を守る。尽きた灯や別の次元は守らない', () => {
  const ls = [lamp(0, 0), lamp(200, 0, 0), lamp(0, 200, 3, 'n')];
  assert.ok(shielded(ls, 'o', 10, 10));
  assert.ok(shielded(ls, 'o', 35, 0), '半径は 40 に広がった');
  assert.ok(!shielded(ls, 'o', 41, 0));
  assert.ok(!shielded(ls, 'o', 200, 0), '力 0');
  assert.ok(!shielded(ls, 'o', 0, 200), '別の次元');
  assert.equal(lampAt(ls, 'o', { x: 0, y: 64, z: 0 }), ls[0]);
  assert.equal(guardingLamp(ls, 'o', 30, 0, 10), ls[0], '島の半径ぶん広く見る');
});

test('灯：落ちてくる島は、すべての灯の守りの外へそらされる', () => {
  const ls = [lamp(0, 0), lamp(50, 0)];
  const r = 12;
  const out = deflect(ls, 'o', { x: 5, z: 3 }, r);
  assert.ok(out && out.lamp === ls[0]);
  for (const l of ls) assert.ok(Math.hypot(out.x - l.x - 0.5, out.z - l.z - 0.5) >= SHIZUME.radius + r - 1);
  assert.equal(deflect(ls, 'o', { x: 300, z: 0 }, r), undefined);
});

test('灯：力は 0〜4 におさまる', () => {
  assert.equal(addCharge(3, SHIZUME.refill), 4);
  assert.equal(addCharge(0, -1), 0);
  assert.equal(addCharge(SHIZUME.start, 0), 2);
});

test('裏の自分：持っている武器で戦い方が変わる', () => {
  assert.deepEqual(styleOf('hakkai:war_rifle'), { style: 'gun', gun: 'rifle' });
  assert.equal(styleOf('hakkai:war_sniper').gun, 'sniper');
  assert.equal(styleOf('minecraft:bow').style, 'ranged');
  assert.equal(styleOf('tengai:uzu_scythe').style, 'arm');
  assert.equal(styleOf('tengai:uzu_scythe').skill, 'whirl');
  assert.equal(styleOf('tengai:ura_staff').style, 'ranged');
  assert.equal(styleOf('minecraft:netherite_sword').style, 'melee');
  assert.equal(styleOf(undefined).style, 'melee');
});

test('裏の自分：装備が強いほど固く重くなる（周回でも強くなる）', () => {
  const bare = mirrorStats({}, 0, 1);
  const full = mirrorStats({ mainhand: 'minecraft:netherite_sword', head: 'minecraft:netherite_helmet', chest: 'minecraft:netherite_chestplate',
    legs: 'minecraft:netherite_leggings', feet: 'minecraft:netherite_boots' }, 20, 1);
  assert.ok(full.hp > bare.hp && full.dmg > bare.dmg && full.pierce > bare.pierce);
  assert.ok(bare.dmg >= 0.6, 'v2.2.1：素の手でも一撃 0.6（旧 6 の床が 1/10 スケールで下がる）');
  assert.ok(full.pierce <= 0.4, 'v1.7.0：防具をつらぬく割合は 4 割まで');
  assert.ok(mirrorStats({}, 0, 3).hp > bare.hp);
  const heavy = mirrorStats({ mainhand: 'hakkai:ult_sword' }, 30, 1);
  assert.ok(heavy.dmg < 25, 'どんなに強い武器を写しても一撃 25 未満');
});

test('裏の自分：攻め方から次の手を学ぶ', () => {
  assert.equal(counterPlan({ rangedHits: 5 }), 'close_in');
  assert.equal(counterPlan({ meleeHits: 6 }), 'parry');
  assert.equal(counterPlan({ skillUses: 3 }), 'sidestep');
  assert.equal(counterPlan(), 'press');
});
