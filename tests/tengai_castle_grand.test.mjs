// 逆さ城「最大」の試験。実機報告: ただの橋にしか見えない・足場が 1 面にない。
// 床全面・二重城壁・壁上回廊・玉座大ホール・宝物庫・兵舎・地下牢・塔の屋根と旗・隠し室。
import test from 'node:test';
import assert from 'node:assert/strict';
import { castlePlan } from '../addons/tengai/BehaviorPack/scripts/core/structures_core.js';

const plan = castlePlan({ x: 0, y: 92, z: 170 }, 34, 7, { x: 0, z: 40 });
// box の形は {k:'box',from:{x,y,z},to:{x,y,z},b}
const isBox = op => op.k === 'box';
const setOps = plan.ops.filter(op => op.k === 'set');
const colOps = plan.ops.filter(op => op.k === 'col');
const box = op => [op.from, op.to];

test('the deck is floored wall to wall: every row of the disc gets a floor slab', () => {
  const floorRows = plan.ops.filter(op => isBox(op) && op.from.y === 93 && op.to.y === 93 && op.b !== 'air');
  assert.ok(floorRows.length >= 60, `floor rows: ${floorRows.length}`);
  assert.ok(floorRows.some(op => op.b === 'crying_obsidian'), '継ぎ目の涙の黒曜石');
  // 玉座の足元も床がある（実機で落ちていた中心部）
  assert.ok(floorRows.some(op => op.from.x <= 0 && op.to.x >= 0 && op.from.z <= 172 && op.to.z >= 172));
});

test('the castle is a castle: double walls, wall-walk gallery and gate towers with roofs', () => {
  // 内壁（R-3 前後の高さ 3 の列）
  const innerWall = colOps.filter(op => op.y0 === 94 && op.y1 === 96 && op.b === 'polished_blackstone_bricks');
  assert.ok(innerWall.length >= 40, `inner wall columns: ${innerWall.length}`);
  // 回廊の床（y+5 の一本の石）と胸壁
  const walk = setOps.filter(op => op.y === 97 && op.b === 'polished_blackstone_bricks');
  assert.ok(walk.length >= 80, `gallery slabs: ${walk.length}`);
  const parapet = setOps.filter(op => op.y === 98 && op.b === 'blackstone_wall');
  assert.ok(parapet.length >= 30, `parapet: ${parapet.length}`);
  // 塔の屋根と旗（rift_core）
  const flags = setOps.filter(op => op.b === 'tengai:rift_core');
  assert.ok(flags.length >= 10, `tower flags + spire: ${flags.length}`);
});

test('interior rooms exist: throne hall, treasury, barracks, dungeon, hidden room', () => {
  // 玉座大ホールの屋根（9×9 と 5×5 の二重）と尖塔
  const roofs = plan.ops.filter(op => isBox(op) && op.from.y === 99 && op.to.y === 99 && op.b === 'polished_blackstone_bricks');
  assert.ok(roofs.length >= 1, 'great hall roof');
  const vault = plan.ops.filter(op => isBox(op) && op.from.y === 100 && op.to.y === 100);
  assert.ok(vault.length >= 1, 'second roof');
  // 宝物庫・兵舎・隠し室の中空（air の box）
  const hollows = plan.ops.filter(op => isBox(op) && op.b === 'air');
  assert.ok(hollows.length >= 8, `hollow rooms: ${hollows.length}`);
  // 地下牢（y-7 あたりの箱と鉄条）
  const dungeon = plan.ops.filter(op => isBox(op) && op.from.y === 85 && op.to.y === 90 && op.b === 'polished_blackstone_bricks');
  assert.ok(dungeon.length >= 1, 'dungeon shell');
  assert.ok(setOps.some(op => op.b === 'iron_bars'), '牢の鉄条');
  // 宝物庫の金の山
  assert.ok(setOps.filter(op => op.b === 'gold_block').length >= 3);
});

test('the bridge and throne survive the expansion unchanged', () => {
  assert.equal(plan.throne.y, 94);
  // 既定の橋（祠 {0,40} から城 {0,170}）は途中の z をまたぐ床の箱を持つ
  const mid = plan.ops.filter(op => isBox(op) && op.b === 'blackstone' && op.from.z <= 100 && op.to.z >= 100);
  assert.ok(mid.length >= 1, '橋の床（既定の祠から）');
  // 実機の橋はエンドの祠（常に {0,36}＋6）から城へ伸ぶ。通路の両端も床がある
  const real = castlePlan({ x: 0, y: 92, z: 170 }, 34, 7, { x: 0, z: 42 });
  const near = real.ops.filter(op => isBox(op) && op.b === 'blackstone' && op.from.z <= 48 && op.to.z >= 48);
  const gate = real.ops.filter(op => isBox(op) && op.b === 'blackstone' && op.from.z <= 168 && op.to.z >= 168);
  assert.ok(near.length >= 1, '橋の床（祠の側）');
  assert.ok(gate.length >= 1, '橋の床（城の門の側）');
});
