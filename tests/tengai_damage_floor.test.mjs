// v1.5.2 最低固定ダメージ：天蓋の敵の一撃は、どれだけ強い防具（八界風記の最強装備など）でも少しは届く。
// 報告されるダメージではなく、当たる前と 1 tick 後の体力の差で本当に減った分を測る。
// 八界風記が入っているときは八界風記の hostile_pressure.js が受け持つ（二重にしない）。
// 実行：node --experimental-loader ./tests/tengai_world_loader.mjs --test tests/tengai_damage_floor.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createDamageFloor, floorFor, FLOOR_FIXED, FLOOR_SHARE, BOSS_FLOOR_FIXED, BOSS_FLOOR_SHARE, FLOOR_COOLDOWN }
  from '../addons/tengai/BehaviorPack/scripts/core/damage_floor.js';

function rig({ active = true } = {}) {
  let t = 0;
  const hp = new Map(), queue = [], dealt = [];
  const floor = createDamageFloor({
    now: () => t, health: p => hp.get(p.id), later: (fn, n) => queue.push([t + n, fn]), active: () => active,
    trueDamage: (p, n) => { dealt.push(n); hp.set(p.id, hp.get(p.id) - n); },
  });
  const player = (id, h = 20) => { hp.set(id, h); return { id }; };
  const step = (n = 1) => { for (let i = 0; i < n; i++) { t++; for (const q of queue.filter(x => x[0] <= t)) { queue.splice(queue.indexOf(q), 1); q[1](); } } };
  return { floor, hp, dealt, player, step };
}

test('床の大きさ：雑魚は 30% か 2、将・災厄は 40% か 4。一撃そのものは超えない', () => {
  assert.equal(floorFor(5), FLOOR_FIXED);
  assert.equal(floorFor(20), 20 * FLOOR_SHARE);
  assert.equal(floorFor(1), 1);
  assert.equal(floorFor(6, true), BOSS_FLOOR_FIXED);
  assert.equal(floorFor(30, true), 30 * BOSS_FLOOR_SHARE);
  assert.equal(floorFor(0), 0);
});

test('防具で体力が減らなかった一撃にも、床の分だけ体力が減る', () => {
  const { floor, hp, dealt, player, step } = rig();
  const p = player('p');
  floor.before(p, 12, 'foe');
  step();
  assert.deepEqual(dealt, [Math.round(12 * FLOOR_SHARE)]);
  assert.equal(hp.get('p'), 20 - Math.round(12 * FLOOR_SHARE));
});

test('十分に通った一撃には足さない・足りない分だけ足す', () => {
  const { floor, hp, dealt, player, step } = rig();
  const p = player('p');
  floor.before(p, 10, 'foe'); hp.set('p', 12); step();
  assert.deepEqual(dealt, []);
  step(FLOOR_COOLDOWN);
  floor.before(p, 20, 'foe'); hp.set('p', 11); step();
  assert.deepEqual(dealt, [Math.round(20 * FLOOR_SHARE - 1)]);
});

test('同じ tick の当たりは 1 回、無敵時間の間は重ねない、倒れた・取り消した当たりは数えない', () => {
  const { floor, hp, dealt, player, step } = rig();
  const p = player('p');
  floor.before(p, 4, 'a'); floor.before(p, 10, 'b'); step();
  assert.deepEqual(dealt, [3]);
  floor.before(p, 10, 'c'); step();
  assert.deepEqual(dealt, [3], '無敵時間の間');
  step(FLOOR_COOLDOWN);
  floor.before(p, 10, 'd'); floor.forget('p'); step();
  assert.deepEqual(dealt, [3], 'トーテムなどで取り消された');
  floor.before(p, 10, 'e'); hp.set('p', 0); step();
  assert.deepEqual(dealt, [3], '倒れた');
});

test('八界風記が入っているときは何もしない（八界風記の床に任せる）', () => {
  const { floor, dealt, player, step } = rig({ active: false });
  assert.equal(floor.before(player('p'), 20, 'foe'), false);
  step(3);
  assert.deepEqual(dealt, []);
});

test('つなぎ：起動時に購読し、天蓋の敵だけ・トーテムは突き抜けない', () => {
  const main = fs.readFileSync('addons/tengai/BehaviorPack/scripts/main.js', 'utf8');
  assert.match(main, /import \{ initDamageFloor \} from '\.\/damage_floor\.js';/);
  assert.match(main, /\ninitDamageFloor\(\);\n/);
  const src = fs.readFileSync('addons/tengai/BehaviorPack/scripts/damage_floor.js', 'utf8');
  assert.match(src, /active: \(\) => !hakkaiPresent\(\)/);
  assert.match(src, /if \(hp !== undefined && ev\.damage >= hp && holdsTotem\(p\)\) return;/);
});

// 模擬ワールドで、本物のつなぎ（damage_floor.js）を通す
await import('@minecraft/server').catch(() => undefined);
const T = globalThis.__tengaiWorld;
if (!T) {
  test('模擬ワールドで床を通す（子プロセス）', () => {
    const loader = fileURLToPath(new URL('./tengai_world_loader.mjs', import.meta.url));
    const r = spawnSync(process.execPath, ['--no-warnings', '--experimental-loader', loader, '--test', fileURLToPath(import.meta.url)],
      { encoding: 'utf8', timeout: 120000 });
    assert.equal(r.status, 0, (r.stdout ?? '') + (r.stderr ?? ''));
  });
} else {
  const { makePlayer, advance, world } = await import('@minecraft/server');
  const { onPlayerHurtBefore, tengaiFoe } = await import('../addons/tengai/BehaviorPack/scripts/damage_floor.js');
  test('模擬ワールド：天蓋の雑魚・将の当たりに床が働き、味方・創造モードでは働かない', () => {
    const p = makePlayer('Steve', { x: 0, y: 64, z: 0 });
    p.getGameMode = () => 'Survival';
    const dim = world.getDimension('minecraft:overworld');
    const foe = dim.spawnEntity('tengai:b_zombie', { x: 2, y: 64, z: 0 });
    advance(2);
    assert.equal(tengaiFoe(foe), 'foe');
    const boss = dim.spawnEntity('tengai:ura_tenno', { x: 4, y: 64, z: 0 });
    advance(2);
    assert.equal(tengaiFoe(boss), 'boss');
    assert.equal(tengaiFoe(dim.spawnEntity('tengai:piglin_merc', { x: 6, y: 64, z: 0 })), undefined, '雇えるピグリンは数えない');
    assert.equal(tengaiFoe(p), undefined);
    const before = p.getComponent('minecraft:health').currentValue;
    onPlayerHurtBefore({ hurtEntity: p, damage: 14, damageSource: { cause: 'entityAttack', damagingEntity: foe } });
    advance(2);
    assert.equal(p.getComponent('minecraft:health').currentValue, before - Math.round(14 * FLOOR_SHARE));
    // 創造モードは減らさない
    p.getGameMode = () => 'Creative';
    const h2 = p.getComponent('minecraft:health').currentValue;
    advance(FLOOR_COOLDOWN);
    onPlayerHurtBefore({ hurtEntity: p, damage: 14, damageSource: { cause: 'entityAttack', damagingEntity: boss } });
    advance(2);
    assert.equal(p.getComponent('minecraft:health').currentValue, h2);
  });
}
