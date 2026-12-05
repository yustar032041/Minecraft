// 天蓋戦争：模擬ワールドで「3日目に物語が始まり、（設定で常設にしたときだけ）空に裏界ができる」流れを通しで試す。
// 空の常設の裏界は初期設定では出さない（裏界は落ちてくるときだけ現れる）。ここでは設定で出したときの動きを確かめる。
// 実行：node --experimental-loader ./tests/tengai_world_loader.mjs --test tests/tengai_mirror_runtime.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { riftAt, CEIL } from '../addons/tengai/BehaviorPack/scripts/core/mirror_core.js';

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

test('読み込まれたチャンクが空に逆さまに写る', () => {
  runUntilIdle();
  assert.equal(T.jobs.length, 0);
  // 地面：草は天井（296）に、土は上へ、石はさらに上、一番上は魂の土
  const g = findArea(-10, -10, 1);
  assert.ok(['minecraft:pale_moss_block', 'minecraft:magma', 'minecraft:shroomlight'].includes(at(g.x, CEIL, g.z)));
  assert.equal(at(g.x, CEIL + 3, g.z), 'minecraft:soul_soil');
  assert.equal(at(g.x, CEIL + 7, g.z), 'minecraft:deepslate');
  assert.equal(at(g.x, CEIL + 9, g.z), 'minecraft:soul_soil');
  // 木は下向きにぶら下がる
  for (let y = 65; y <= 69; y++) assert.equal(at(tree.x, CEIL - (y - 64), tree.z), 'minecraft:basalt');
  assert.equal(at(tree.x, CEIL - 6, tree.z), 'minecraft:pale_oak_leaves');
  assert.equal(T.blocks.get(`${tree.x},${CEIL - 6},${tree.z}`).states.persistent_bit, true);
  // 拠点の形がそのまま逆さまに分かる
  assert.equal(at(house.x + 1, CEIL - 1, house.z + 1), 'minecraft:pale_oak_planks');
  assert.equal(at(house.x + 1, CEIL - 4, house.z + 1), 'minecraft:pale_oak_stairs');
  assert.equal(T.blocks.get(`${house.x + 1},${CEIL - 4},${house.z + 1}`).states.upside_down_bit, true);
  // 海は燃える色のガラスに、砂は魂の砂に
  assert.equal(at(sea.x, CEIL + 2, sea.z), 'minecraft:orange_stained_glass');
  assert.equal(at(sea.x, CEIL + 11, sea.z), 'minecraft:soul_sand');
});

test('裂け目・高い山・読み込まれていない場所には置かない', () => {
  for (let x = -32; x < 48; x++) for (let z = -32; z < 48; z++) {
    if (open(x, z)) continue;
    for (let y = 230; y <= 319; y++) assert.equal(at(x, y, z), undefined, `裂け目 ${x},${y},${z}`);
  }
  for (let y = 230; y <= 263; y++) assert.ok(at(MOUNT.x, y, MOUNT.z) === undefined, `山 ${y}`);
  for (const [k] of T.blocks) {
    const [x, , z] = k.split(',').map(Number);
    assert.ok(Math.abs(Math.floor(x / 16)) <= 2 && Math.abs(Math.floor(z / 16)) <= 2, `読み込み外 ${k}`);
  }
  for (const [k] of T.blocks) assert.ok(Number(k.split(',')[1]) >= 230, `高さ230より下 ${k}`);
});

test('できたチャンクは記録され、同じ場所を二度作らない', () => {
  assert.equal(mirrorStats().saved, 25);
  const size = T.blocks.size;
  T.advance(400, 200000);
  assert.equal(T.blocks.size, size);
  assert.ok(T.sent.some(([id, m]) => id === 'tengai:heavy' && m === '1'));
  assert.deepEqual(T.sent.at(-1), ['tengai:heavy', '0']);
});

test('新しく読み込まれたチャンクにも広がる', () => {
  const old = T.loaded;
  T.loaded = (cx, cz) => old(cx, cz) || (cx === 3 && cz === 0);
  T.advance(200);
  runUntilIdle();
  assert.equal(mirrorStats().saved, 26);
});

test('試作用：近くの裏界を消して止め、再開するとまた作る', () => {
  for (const fn of T.events.script) fn({ id: 'tengai:clear', sourceEntity: player });
  assert.ok(T.fills > 0);
  assert.equal(at(tree.x, CEIL - 1, tree.z), 'minecraft:air');
  T.advance(1400, 200000);
  assert.equal(at(tree.x, CEIL - 1, tree.z), 'minecraft:air', '止めている間は作らない');
  for (const fn of T.events.script) fn({ id: 'tengai:resume', sourceEntity: player });
  T.advance(100);
  runUntilIdle();
  assert.equal(at(tree.x, CEIL - 1, tree.z), 'minecraft:basalt');
});

test('八界風記が入っていれば状況に出る', () => {
  assert.match(statusText(player), /八界風記：入っていない/);
  assert.deepEqual(T.errors, []);
});
}
