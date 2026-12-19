// 遮壁の盾（shoheki_tate）が八界の盾と同じ構え方をする試験（v2.2.7）。
// スニーク＋盾で 5t 後に構え・正面の近接と矢を無効化・斧で構えが崩れる（100t）・
// 防いだ盾はすり減る（後書き）・持ち替えや連続構えで過去の状態を引きずらない。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { setupShieldGuard } from '../addons/tengai/BehaviorPack/scripts/shield_guard.js';
import { EntityDamageCause as Cause, EquipmentSlot as Slot, GameMode } from '@minecraft/server';

const d = { id: 'minecraft:the_nether' }, items = {};
const p = {
  id: 'player', typeId: 'minecraft:player', isValid: true, isSneaking: true, isSwimming: false, selectedSlotIndex: 0,
  dimension: d, location: { x: 0, y: 80, z: 0 }, getViewDirection: () => ({ x: 1, y: 0, z: 0 }),
  getGameMode: () => GameMode.Survival,
  getComponent: id => id === 'minecraft:equippable' ? { getEquipment: s => items[s], setEquipment: (s, i) => (items[s] = i, true) } : undefined,
};
const enemy = { isValid: true, dimension: d, location: { x: 3, y: 80, z: 0 } };
const source = { cause: Cause.entityAttack, damagingEntity: enemy };

// shoheki_tate が盾として登録され、斧系が崩し手として登録されていること。
{
  const file = JSON.parse(fs.readFileSync('addons/tengai/BehaviorPack/items/shoheki_tate.json', 'utf8'))['minecraft:item'];
  assert.equal(file.description.identifier, 'tengai:shoheki_tate');
  assert.ok(file.components['minecraft:durability']?.max_durability >= 4000);
  const arms = fs.readFileSync('addons/tengai/BehaviorPack/scripts/arms.js', 'utf8');
  assert.ok(arms.includes("setupShieldGuard"), 'arms.js が盾の構えを接続している');
  assert.ok(arms.includes("'tengai:shoheki_tate'"), '構えの盾は shoheki_tate');
  assert.ok(arms.includes('盾の構えが崩れた（約5秒）'), '崩れの通知は八界と同じ文言');
}

{
  items[Slot.Offhand] = { typeId: 'tengai:shoheki_tate', getDynamicProperty: () => undefined, setDynamicProperty() {} };
  const ctrl = setupShieldGuard({ itemIds: ['tengai:shoheki_tate'], axes: ['tengai:hashira_oobachi'] });
  ctrl.tick(p, 0);
  assert.equal(ctrl.blocks(p, source, 4), false, '構えは 5t 必要');
  assert.equal(ctrl.blocks(p, source, 5), true, '5t 後に正面を防ぐ');
  const rear = { ...enemy, location: { x: -4, y: 80, z: 0 } };
  assert.equal(ctrl.blocks(p, { ...source, damagingEntity: rear }, 6), false, '後ろは防がない');
  assert.equal(ctrl.blocks(p, { cause: Cause.projectile, damagingProjectile: enemy }, 6), true, '矢は防ぐ');
  assert.equal(ctrl.blocks(p, { cause: Cause.fall, damagingEntity: enemy }, 6), false, '落下は盾の対象外');
  p.isSneaking = false;
  assert.equal(ctrl.blocks(p, source, 6), false, 'スニークを離すと防がない');
  p.isSneaking = true;
  delete items[Slot.Offhand];
  assert.equal(ctrl.blocks(p, source, 6), false, '装備の変化は次の構え判定までに反映');
}
{
  // 構えの初回だけ演出が走り、クールダウン中は走らない。
  items[Slot.Offhand] = { typeId: 'tengai:shoheki_tate', getDynamicProperty: () => undefined, setDynamicProperty() {} };
  let raises = 0;
  const ctrl = setupShieldGuard({ itemIds: ['tengai:shoheki_tate'], axes: ['tengai:hashira_oobachi'], onRaise: () => raises++ });
  ctrl.tick(p, 0); ctrl.tick(p, 1); ctrl.tick(p, 2);
  assert.equal(raises, 1, 'onRaise は構えの開始時のみ');
  const attacker = { ...enemy, getComponent: () => ({ getEquipment: () => ({ typeId: 'tengai:hashira_oobachi' }) }) };
  const strike = { cause: Cause.entityAttack, damagingEntity: attacker };
  assert.equal(ctrl.blocks(p, strike, 5), true);
  assert.equal(ctrl.recordBlock(p, strike, 5), true, '斧での正面攻撃は構えを崩す');
  assert.equal(ctrl.blocks(p, source, 6), false, '崩れた構えは防がない');
  assert.equal(ctrl.cooldown(p, 6), 99, '残り 99t');
  assert.equal(raises, 1, '崩れている間は onRaise が増えない');
  ctrl.tick(p, 11);
  assert.equal(ctrl.blocks(p, source, 104), false, '100t までは崩れたまま');
  assert.equal(ctrl.blocks(p, source, 105), true, '100t 後に再び防ぐ');
  assert.equal(ctrl.recordBlock(p, { cause: Cause.entityAttack, damagingEntity: { ...enemy, getComponent: () => ({ getEquipment: () => ({ typeId: 'minecraft:diamond_sword' }) }) } }, 105), false, '剣では崩れない');
  ctrl.clear(p.id);
  assert.equal(ctrl.cooldown(p, 105), 0, 'clear でクールダウンも消える');
}
{
  // すり減り: 3 以上の傷で 1+傷、3 未満は磨り減らない。耐久の尽きかけでは防げない。
  const dur = { damage: 0, maxDurability: 100, unbreakable: false };
  items[Slot.Offhand] = { typeId: 'tengai:shoheki_tate', getDynamicProperty: () => 'token', setDynamicProperty() {}, getComponent: id => id === 'minecraft:durability' ? dur : undefined };
  const ctrl = setupShieldGuard({ itemIds: ['tengai:shoheki_tate'] });
  ctrl.tick(p, 0);
  const eq = { slot: Slot.Offhand, typeId: 'tengai:shoheki_tate', key: 'k' };
  assert.equal(ctrl.reserve(p, eq, 2), true);
  assert.equal(dur.damage, 0, '軽い傷ではすり減らない');
  assert.equal(ctrl.reserve(p, eq, 7), true);
  assert.equal(dur.damage, 8, '1+傷 ですり減る');
  dur.damage = 95;
  assert.equal(ctrl.reserve(p, eq, 10), true, '耐久が足りない分は後書きで端数まで（八界と同じ）');
  assert.equal(dur.damage, 100, 'すり減りは最大耐久で止まる');
  // クリエイティブはすり減らない。
  p.getGameMode = () => GameMode.Creative;
  assert.equal(ctrl.reserve(p, eq, 10), true);
  p.getGameMode = () => GameMode.Survival;
}
console.log('Shield guard: raise 5t, frontal block, rear fall-through, axe break 100t, wear, per-player state');
