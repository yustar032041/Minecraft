// 天蓋戦争：模擬ワールドで「3日目に物語が始まる」流れを通しで試す。
// v1.5.1：設定「空の裏界を常に出す」はなくなった。前の版でその設定を保存していたワールドでも、空には何も作らない。
// 前の版で作った空の裏界の残りは /scriptevent tengai:clear で消せる。
// 実行：node --experimental-loader ./tests/tengai_world_loader.mjs --test tests/tengai_mirror_runtime.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { riftAt, CEIL } from '../addons/tengai/BehaviorPack/scripts/core/mirror_core.js';
import { maskSet, regionOfChunk } from '../addons/tengai/BehaviorPack/scripts/core/region_mask.js';

await import('@minecraft/server');
const T = globalThis.__tengaiWorld;
if (!T) {
  // ほかの試験と同じ読み込み方で実行されたときは、模擬ワールドの読み込み方で自分を実行し直す
  test('模擬ワールドで通しの試験（子プロセス）', () => {
    const loader = fileURLToPath(new URL('./tengai_world_loader.mjs', import.meta.url));
    const r = spawnSync(process.execPath, ['--no-warnings', '--experimental-loader', loader, '--test', fileURLToPath(import.meta.url)],
      { encoding: 'utf8', timeout: 300000 });
    assert.equal(r.status, 0, (r.stdout ?? '') + (r.stderr ?? ''));
  });
} else {
  await runSimulation();
}

async function runSimulation() {

const SEED = 4242;
const RATIO = 0.2;
const open = (x, z) => !riftAt(x, z, SEED, RATIO);
function findArea(x0, z0, w, limit = 40) {
  for (let x = x0; x < x0 + limit; x++) for (let z = z0; z < z0 + limit; z++) {
    let ok = true;
    for (let dx = 0; dx < w && ok; dx++) for (let dz = 0; dz < w && ok; dz++) ok = open(x + dx, z + dz);
    if (ok) return { x, z };
  }
  throw new Error('裂け目のない場所が見つからない');
}

const tree = findArea(0, 0, 1);
const house = findArea(14, 14, 4);
const sea = findArea(30, -30, 1, 8);
const MOUNT = { x: -20, z: -20 };
const inSea = (x, z) => x >= 28 && x < 46 && z >= -30 && z < -12;

T.loaded = (cx, cz) => Math.abs(cx) <= 2 && Math.abs(cz) <= 2;
T.terrain = (x, y, z) => {
  if (x === MOUNT.x && z === MOUNT.z) return { id: y <= 260 ? 'minecraft:stone' : 'minecraft:air' };
  if (inSea(x, z)) {
    if (y <= 50) return { id: 'minecraft:stone' };
    if (y <= 55) return { id: 'minecraft:sand' };
    if (y <= 62) return { id: 'minecraft:water' };
    return { id: 'minecraft:air' };
  }
  if (y <= 58) return { id: 'minecraft:stone' };
  if (y <= 63) return { id: 'minecraft:dirt' };
  if (y === 64) return { id: 'minecraft:grass_block' };
  if (x === tree.x && z === tree.z) {
    if (y >= 65 && y <= 69) return { id: 'minecraft:oak_log', states: { pillar_axis: 'y' } };
    if (y === 70) return { id: 'minecraft:oak_leaves', states: { persistent_bit: false, update_bit: false } };
  }
  if (x >= house.x && x < house.x + 4 && z >= house.z && z < house.z + 4) {
    if (y >= 65 && y <= 67) return { id: 'minecraft:oak_planks' };
    if (y === 68) return { id: 'minecraft:oak_stairs', states: { upside_down_bit: false, weirdo_direction: 1 } };
  }
  return { id: 'minecraft:air' };
};

T.props.set('tengai:settings', JSON.stringify({ mirror: true }));
const player = T.makePlayer('テスト', { x: tree.x + 0.5, y: 65, z: tree.z + 0.5 });
T.players.push(player);

await import('../addons/tengai/BehaviorPack/scripts/main.js');
const { statusText } = await import('../addons/tengai/BehaviorPack/scripts/menu.js');
const { mirrorStats } = await import('../addons/tengai/BehaviorPack/scripts/mirror.js');
for (const fn of T.events.startup) fn({ itemComponentRegistry: { registerCustomComponent: () => {} } });
for (const fn of T.events.spawn) fn({ player, initialSpawn: true });

const at = (x, y, z) => T.blocks.get(`${x},${y},${z}`)?.id;
const story = () => JSON.parse(T.props.get('tengai:story') ?? '{}');
function runUntilIdle(maxTicks = 4000) {
  for (let i = 0; i < maxTicks; i += 20) {
    T.advance(20, 200000);
    if (!T.jobs.length && i > 100) break;
  }
}

test('最初に入ると天蓋の書をもらう', () => {
  T.advance(50);
  assert.equal(player.items[0]?.typeId, 'tengai:tengai_book');
  assert.ok(player.messages.some(m => m.includes('3日目')));
});

test('2日目までは何も起きず、3日目に「天が裂ける」', () => {
  T.day = 1;
  T.advance(200);
  assert.notEqual(story().started, true);
  assert.equal([...T.blocks.keys()].length, 0);
  T.day = 2;
  T.advance(100);
  assert.equal(story().started, true);
  assert.equal(story().ref, 64);
  assert.ok(player.titles.some(([t]) => t.includes('天が裂ける')));
});

test('いる地域の勢力の霧がかかる（始まったばかりは表の連合）', () => {
  T.advance(40);
  assert.ok(player.fogSettings.stack.some(f => f.id === 'tengai:fog_omote' && f.tag === 'tengai_fog'));
});

test('前の版の設定（常に出す）が残っていても、空には何も作らない', () => {
  runUntilIdle();
  T.advance(1200, 200000);
  for (const [k] of T.blocks) assert.ok(Number(k.split(',')[1]) < 230, `空に置いた ${k}`);
  assert.ok(!T.sent.some(([id, m]) => id === 'tengai:heavy' && m === '1'), '重い処理の知らせも出さない');
  assert.equal(mirrorStats().saved, 0);
});

test('前の版で作った空の裏界の残りは tengai:clear で消える', () => {
  const { rx, rz, index } = regionOfChunk(0, 0);
  T.props.set(`tengai:mir_${rx}_${rz}`, maskSet('', index, true));
  T.blocks.set(`${tree.x},${CEIL - 1},${tree.z}`, { id: 'minecraft:basalt' });
  assert.equal(mirrorStats().saved, 1);
  for (const fn of T.events.script) fn({ id: 'tengai:clear', sourceEntity: player });
  assert.ok(T.fills > 0);
  assert.equal(at(tree.x, CEIL - 1, tree.z), 'minecraft:air');
  assert.equal(mirrorStats().saved, 0);
  assert.ok(player.messages.some(m => m.includes('1 チャンク消しました')));
});

test('八界風記が入っていれば状況に出る', () => {
  assert.match(statusText(player), /八界風記：入っていない/);
  assert.deepEqual(T.errors, []);
});
}
