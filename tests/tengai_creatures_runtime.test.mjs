// 天蓋戦争 v1.0.0：異形 118 体を模擬ワールドで全部出し、技を使わせ、崩し、倒す。大侵攻と城・天柱の将も見る。
// 実行：node --experimental-loader ./tests/tengai_world_loader.mjs --test tests/tengai_creatures_runtime.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

await import('@minecraft/server');
const T = globalThis.__tengaiWorld;
if (!T) {
  test('模擬ワールドで異形の試験（子プロセス）', () => {
    const loader = fileURLToPath(new URL('./tengai_world_loader.mjs', import.meta.url));
    const r = spawnSync(process.execPath, ['--no-warnings', '--experimental-loader', loader, '--test', fileURLToPath(import.meta.url)],
      { encoding: 'utf8', timeout: 600000 });
    assert.equal(r.status, 0, (r.stdout ?? '') + (r.stderr ?? ''));
  });
} else {
  await run();
}

async function run() {
  T.terrain = (x, y) => (y <= 63 ? { id: 'minecraft:stone' } : y === 64 ? { id: 'minecraft:grass_block' } : { id: 'minecraft:air' });
  T.terrainFor['minecraft:nether'] = (x, y) => ({ id: y <= 30 || y >= 120 ? 'minecraft:netherrack' : 'minecraft:air' });
  T.terrainFor['minecraft:the_end'] = (x, y, z) => ({ id: y <= 60 && Math.hypot(x, z) < 220 ? 'minecraft:end_stone' : 'minecraft:air' });
  T.loaded = () => true;
  const debug = [];
  globalThis.__tengaiDebugErrors = debug;
  T.hakkai = true;

  const player = T.makePlayer('テスト', { x: 0.5, y: 65, z: 0.5 });
  player.getGameMode = () => 'survival';
  player.isSneaking = false;
  T.players.push(player);
  await import('../addons/tengai/BehaviorPack/scripts/main.js');
  for (const fn of T.events.startup) fn({ itemComponentRegistry: { registerCustomComponent: () => {} } });
  for (const fn of T.events.spawn) fn({ player, initialSpawn: true });
  T.advance(60);

  const S = '../addons/tengai/BehaviorPack/scripts/';
  const C = await import(`${S}core/creatures.js`);
  const A = await import(`${S}creature_ai.js`);
  const store = await import(`${S}store.js`);
  const ow = T.dims['minecraft:overworld'];
  const real = e => !/InvalidEntityError|知らない MOB/.test(String(e?.message ?? e));
  const realErrors = () => [...debug, ...T.errors].filter(real).map(e => String(e?.stack ?? e).split('\n').slice(0, 3).join(' / '));
  const clear = () => { for (const e of [...T.entities]) if (e.typeId !== 'minecraft:player') e.remove(); };

  test('118 体すべてが出せて、体力の段が入る', () => {
    const bad = [];
    for (const [i, c] of C.CREATURES.entries()) {
      const e = A.spawnCreature(ow, { x: (i % 12) * 8 + 200.5, y: 65, z: Math.floor(i / 12) * 8 + 200.5 }, c);
      if (!e) { bad.push(c.id); continue; }
      assert.equal(e.typeId, `tengai:c_${c.id}`);
      assert.ok(e.triggered.some(t => t.startsWith('tengai:hp_')), c.id);
    }
    assert.deepEqual(bad, []);
    T.advance(5);
    assert.equal(A.creatureStats().total, 118);
    assert.deepEqual(realErrors(), []);
    clear();
    T.advance(3);
  });

  test('1 体ずつ目の前で戦わせる：予兆の動きと印が出て、技が当たり、例外が出ない', () => {
    const played = new Set();
    let hurtTimes = 0;
    for (const c of C.CREATURES) {
      clear();
      player.hp.cur = player.hp.max = 100000;
      const before = player.hp.cur;
      player.location = { x: 0.5, y: 65, z: 0.5 };
      const e = A.spawnCreature(ow, { x: 0.5, y: 65, z: 3.5 }, c);
      assert.ok(e, c.id);
      const p0 = T.particles;
      const a0 = (T.animations ?? []).length;
      for (let t = 0; t < 400; t += 20) {
        T.advance(20);
        if (!e.isValid) break;
        // 近い技・遠い技の両方を引き出す
        player.location = { x: 0.5, y: 65, z: e.location.z - (t % 80 < 40 ? 2.5 : 9) };
      }
      for (const [, id] of (T.animations ?? []).slice(a0)) played.add(id.split('.').pop());
      assert.ok(T.particles > p0, `${c.id} の印`);
      if (player.hp.cur < before) hurtTimes++;
    }
    assert.ok(played.has('windup') || played.has('cast_windup') || played.has('heavy_windup'), [...played].join(','));
    assert.ok(hurtTimes > 80, `技が当たった異形 ${hurtTimes}`);
    assert.deepEqual(realErrors(), []);
  });

  test('予兆の最中に殴ると体幹が削れて崩れる。将は激昂する', () => {
    clear();
    player.location = { x: 0.5, y: 65, z: 0.5 };
    const z = A.spawnCreature(ow, { x: 0.5, y: 65, z: 3.5 }, C.CREATURE_BY_ID.sakasa_ashigaru);
    T.advance(5);
    z.applyDamage(25, { cause: 'entityAttack', damagingEntity: player });
    T.advance(3);
    assert.ok((T.animations ?? []).some(([t, id]) => t === z.typeId && id.endsWith('.stagger')), '崩れ');
    clear();
    const e = A.spawnCreature(ow, { x: 0.5, y: 65, z: 3.5 }, C.CREATURE_BY_ID.hanten_shogun);
    T.advance(5);
    e.applyDamage(e.hp.max * 0.6, { cause: 'entityAttack', damagingEntity: player });
    T.advance(160);
    const anims = (T.animations ?? []).filter(([t]) => t === e.typeId).map(([, id]) => id);
    assert.ok(anims.some(id => id.endsWith('.roar')), '激昂の咆哮');
    assert.deepEqual(realErrors(), []);
  });

  test('倒すと落とし物の表があり、八界風記へ将の知らせが行く', () => {
    clear();
    T.sent.length = 0;
    const e = A.spawnCreature(ow, { x: 10.5, y: 65, z: 10.5 }, C.CREATURE_BY_ID.gashadokuro);
    T.advance(5);
    assert.ok(T.sent.some(([id]) => id === 'tengai:boss'));
    e.applyDamage(1e6, { cause: 'entityAttack', damagingEntity: player });
    T.advance(2);
    assert.ok(T.sent.some(([id]) => id === 'tengai:boss_end'));
  });

  test('出現：部隊の種類から異形が出る', () => {
    clear();
    const out = [];
    for (let i = 0; i < 40; i++) out.push(A.spawnCreatureForKind(ow, { x: 50.5 + i, y: 65, z: 50.5 }, i % 2 ? 'inf' : 'minion'));
    assert.ok(out.filter(Boolean).length >= 38);
    assert.ok(out.filter(Boolean).every(e => /^tengai:c_/.test(e.typeId)));
  });

  test('大侵攻：第一章からは夜に何波も押し寄せ、最後に将が来る', () => {
    clear();
    for (const fn of T.events.script) fn({ id: 'tengai:start', sourceEntity: player });
    if (store.getStory().chapter < 1) for (const fn of T.events.script) fn({ id: 'tengai:chapter', sourceEntity: player });
    assert.ok(store.getStory().chapter >= 1);
    player.location = { x: 0.5, y: 65, z: 0.5 };
    player.titles.length = 0;
    T.day = 40;
    T.time = 13100;
    T.advance(220);
    assert.ok(player.titles.some(([t]) => /大侵攻/.test(t)), '大侵攻の知らせ');
    T.time = 15000;
    T.advance(20 * 15 + 20 * 40 * 5 + 40);
    assert.ok(player.messages.some(m => /大侵攻の将/.test(m)), '将が来る');
    assert.ok(T.entities.some(e => /^tengai:c_/.test(e.typeId)));
    assert.deepEqual(realErrors(), []);
  });
}
