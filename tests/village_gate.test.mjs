// v7.2.10 風車村の門：どの界の風車工場村にも、次の界へ渡る門がある
import test from 'node:test';
import assert from 'node:assert/strict';
import { GATE_SPOTS, FLOOR_Y, INNER_W, INNER_H, VEIL, gateBlocks, gateCenter, gateKey, spotFree, inVeil, createVillageGates, nextRealmName } from '../addons/hakkai/BehaviorPack/scripts/village_gate.js';
import { claimedRepeatPlan, guaranteedFactoryCell, GUARANTEED_FACTORY_CELLS } from '../addons/hakkai/BehaviorPack/scripts/seeded_repeat_sites.js';
import { places as rawPlaces } from '../addons/hakkai/BehaviorPack/scripts/data.js';
import { isNaturalSite, seededSitePlans } from '../addons/hakkai/BehaviorPack/scripts/natural_sites.js';
// 実際のワールドと同じく、自然の遺構は種で決まる場所へ動かしてから調べる
const plans = seededSitePlans(rawPlaces, 'test-seed');
const places = rawPlaces.map(s => (isNaturalSite(s) && plans.has(s.id) ? { ...s, ...plans.get(s.id) } : s));

const hash = (a, b, c, d) => { let h = (Math.imul(a + 7, 73856093) ^ Math.imul(b + 11, 19349663) ^ Math.imul(c + 3, 83492791) ^ d) >>> 0; h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0; return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };

test('到着地点のまわり 4 区画には、どの界でも風車工場村が建つ', () => {
  for (let r = 0; r < 8; r++) for (const [gx, gz] of GUARANTEED_FACTORY_CELLS) {
    const plan = claimedRepeatPlan(places, r, gx, gz, hash, () => false);
    assert.equal(plan?.templateId, 59, `realm ${r} cell ${gx},${gz}`);
    assert.ok(Math.hypot(plan.x, plan.z) < 260, '到着地点から近い');
  }
  assert.ok(!guaranteedFactoryCell(3, 3));
});

test('すでに別の遺構が建った区画は、そのまま（上書きしない）', () => {
  for (let r = 0; r < 8; r++) for (const [gx, gz] of GUARANTEED_FACTORY_CELLS) {
    const plan = claimedRepeatPlan(places, r, gx, gz, hash, key => !key.endsWith('_f1') && r > 0);
    assert.ok(plan === undefined || plan.templateId === 59 || !plan.repeatKey.endsWith('_f1'));
  }
});

test('門はネザーゲートのような枠（幅4・高さ5の光の幕）', () => {
  const c = gateCenter({ x: 100, z: 200 });
  assert.deepEqual(c, { x: 100 + GATE_SPOTS[0].dx, y: FLOOR_Y, z: 200 + GATE_SPOTS[0].dz });
  const bs = gateBlocks(3, c);
  assert.equal(bs.filter(b => b.id === VEIL).length, INNER_W * INNER_H);
  assert.ok(bs.filter(b => b.part === 'frame').length >= 2 * (INNER_W + INNER_H) + 4);
  assert.ok(bs.every(b => typeof b.id === 'string' && b.id.includes(':') && b.id !== 'minecraft:air'));
  assert.ok(bs.filter(b => b.id === 'minecraft:obsidian').length >= 2 * (INNER_W + INNER_H), 'ネザーゲートのような黒曜石の枠');
  assert.equal(bs.filter(b => b.id === 'minecraft:crying_obsidian').length, 4);
  assert.equal(nextRealmName(7), '風見台');
  assert.equal(nextRealmName(0), '霧の森');
});

function fakeWorld() {
  const blocks = new Map(), props = new Map();
  const k = (x, y, z) => `${x},${y},${z}`;
  const dim = {
    id: 'hakkai:realm_2',
    getBlock: ({ x, y, z }) => ({ get typeId() { return blocks.get(k(x, y, z)) ?? (y <= FLOOR_Y ? 'minecraft:grass_block' : 'minecraft:air'); }, setType(id) { blocks.set(k(x, y, z), id); } }),
    spawnParticle() {},
  };
  return { blocks, props, dim, k, num: (_w, key) => props.get(key), property: (_w, key, v) => props.set(key, v) };
}

test('建った村に近づくと門が置かれ、幕に入ると次の界へ渡る', () => {
  const f = fakeWorld();
  const site = { x: 128, z: 128, repeatKey: 'seed_repeat_2_0_0_f1', templateId: 59 };
  const passed = [];
  const g = createVillageGates({ world: {}, villagesNear: () => [{ site, state: 1 }], pass: (p, r, gate) => passed.push([r, gate.name]), num: f.num, property: f.property });
  const c = gateCenter(site);
  const p = { id: 'p', isValid: true, dimension: f.dim, location: { x: 128, y: FLOOR_Y + 1, z: 140 }, onScreenDisplay: { setActionBar() {} } };
  g.playerTick(p, 40);
  assert.equal(f.props.get(gateKey(site)), 1);
  assert.equal(f.blocks.get(f.k(c.x, c.y + 1, c.z)), VEIL);
  p.location = { x: c.x + 0.5, y: c.y + 1, z: c.z + 0.5 };
  assert.ok(inVeil((x, y, z) => f.dim.getBlock({ x, y, z }).typeId, p.location));
  let res;
  for (let t = 44; t < 80 && !passed.length; t += 4) res = g.playerTick(p, t);
  assert.equal(res, 'passed');
  assert.deepEqual(passed[0], [2, '風車村の門（砂の回廊）']);
});

test('プレイヤーの建物の上には置かない（次の候補へ、どれもだめなら置かない）', () => {
  const f = fakeWorld();
  const site = { x: 0, z: 0, id: 59 };
  for (const s of GATE_SPOTS) { const c = gateCenter(site, s); f.blocks.set(f.k(c.x, c.y + 2, c.z), 'minecraft:oak_planks'); }
  const g = createVillageGates({ world: {}, villagesNear: () => [{ site, state: 1 }], pass() {}, num: f.num, property: f.property });
  assert.equal(g.place(f.dim, 0, site), 'blocked');
  assert.ok(!spotFree((x, y, z) => f.dim.getBlock({ x, y, z }).typeId, 0, gateCenter(site)));
  assert.equal(f.blocks.get(f.k(gateCenter(site).x, FLOOR_Y + 2, gateCenter(site).z)), 'minecraft:oak_planks');
});

test('コンパスは近い村の門を指す', () => {
  const f = fakeWorld();
  const site = { x: 128, z: 128, repeatKey: 'k', templateId: 59 };
  const g = createVillageGates({ world: {}, villagesNear: () => [{ site, state: 0 }], pass() {}, num: f.num, property: f.property });
  const n = g.nearestFor(2, 0, 0);
  assert.ok(n && Math.abs(n.x - 128) < 1 && n.dist < 200);
});

test('前の版のワールドで村を置けなかったとき（地形がもうある）は、村の場所の地面に門が立つ', () => {
  const f = fakeWorld();
  // 地面が高さ 70 の、でこぼこの地形（村は置けずに state 2）
  const ground = (x, z) => 70 + ((x + z) & 1);
  f.dim.getBlock = ({ x, y, z }) => ({ get typeId() { return f.blocks.get(f.k(x, y, z)) ?? (y <= ground(x, z) ? 'minecraft:stone' : 'minecraft:air'); }, setType(id) { f.blocks.set(f.k(x, y, z), id); } });
  const site = { x: 140, z: -120, repeatKey: 'seed_repeat_3_0_-1_f1', templateId: 59, guaranteed: true };
  const passed = [];
  const g = createVillageGates({ world: {}, villagesNear: () => [{ site, state: 2 }], pass: (p, r) => passed.push(r), num: f.num, property: f.property });
  const p = { id: 'q', isValid: true, dimension: f.dim, location: { x: 150, y: 72, z: -110 }, onScreenDisplay: { setActionBar() {} } };
  g.playerTick(p, 40);
  assert.equal(f.props.get(gateKey(site)), 1, '地面に門が立った');
  const c = g.centerOf(site);
  assert.equal(c.y, 71);
  assert.equal(f.blocks.get(f.k(c.x, c.y + 1, c.z)), VEIL);
  // 枠の下に隙間がない（低いところは黒曜石で埋める）
  for (let dx = -INNER_W / 2 - 1; dx <= INNER_W / 2; dx++) {
    for (let y = ground(c.x + dx, c.z) + 1; y <= c.y; y++) assert.match(f.dim.getBlock({ x: c.x + dx, y, z: c.z }).typeId, /obsidian/);
  }
  p.location = { x: c.x + 0.5, y: c.y + 1, z: c.z + 0.5 };
  for (let t = 80; t < 120 && !passed.length; t += 4) g.playerTick(p, t);
  assert.deepEqual(passed, [2]);
  // 案内とコンパスも、この門を指す
  assert.ok(Math.abs(g.nearestFor(2, 0, 0).x - c.x) < 1);
});

test('ふつうの（必ず建つ区画ではない）村が置けなかったときは、門も立てない', () => {
  const f = fakeWorld();
  const site = { x: 900, z: 900, repeatKey: 'seed_repeat_3_3_3_f1', templateId: 59 };
  const g = createVillageGates({ world: {}, villagesNear: () => [{ site, state: 2 }], pass() {}, num: f.num, property: f.property });
  const p = { id: 'r', isValid: true, dimension: f.dim, location: { x: 900, y: 88, z: 900 }, onScreenDisplay: { setActionBar() {} } };
  g.playerTick(p, 40);
  assert.equal(f.props.get(gateKey(site)), undefined);
  assert.equal(g.nearestFor(3, 900, 900), undefined);
});

test('必ず建つ区画の村には guaranteed の印が付く', () => {
  for (let r = 1; r < 8; r++) for (const [gx, gz] of GUARANTEED_FACTORY_CELLS) assert.equal(claimedRepeatPlan(places, r, gx, gz, hash, () => false).guaranteed, true);
  // 広い世界のほかの区画には付かない
  for (let gx = 3; gx < 8; gx++) assert.ok(!claimedRepeatPlan(places, 2, gx, gx, hash, () => false)?.guaranteed);
});
