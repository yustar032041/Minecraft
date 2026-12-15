// 銃の使用条件の撤廃と無限入手。実機報告: 条件がわかりにくい・弾が足りない。
// - 使用条件（同盟の工業段階）を撤廃: gunTier は常に最大。
// - 弾薬・銃本体は作業台で作れる（工業ラインは強化モジュールのまま）。
// - 店に「弾薬の詰め合わせ」（欠片 8 → ふつうの弾 32 発）。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const RP = 'addons/hakkai/BehaviorPack/recipes';
const read = p => JSON.parse(fs.readFileSync(p, 'utf8'));

test('gun firing no longer waits for the industry tier', () => {
  const src = fs.readFileSync('addons/hakkai/BehaviorPack/scripts/nine_world_war.js', 'utf8');
  assert.match(src, /function gunTier\(\)\{return 4;\}/);
  // firearms 側の「工業段階が必要」の通知は実質出なくなるが、ガード自体は tier を参照するだけなので据え置き
  const fa = fs.readFileSync('addons/hakkai/BehaviorPack/scripts/war_firearms.js', 'utf8');
  assert.match(fa, /tier\(\)<gun\.tier/);
});

test('ammo and every gun are craftable at the crafting table', () => {
  const guns = {
    war_ammo: [['minecraft:iron_ingot', 1], ['minecraft:gunpowder', 1]],
    war_shell: [['minecraft:gold_ingot', 1], ['minecraft:gunpowder', 2], ['minecraft:copper_ingot', 1]],
    war_pistol: [['minecraft:iron_ingot', 5], ['minecraft:copper_ingot', 2], ['minecraft:redstone', 1]],
    war_shotgun: [['minecraft:iron_ingot', 6], ['minecraft:gold_ingot', 2]],
    war_rifle: [['minecraft:iron_ingot', 8], ['minecraft:diamond', 1]],
    war_machine_gun: [['minecraft:iron_ingot', 10], ['minecraft:netherite_scrap', 1]],
    war_cannon: [['minecraft:iron_ingot', 12], ['minecraft:nether_star', 1]],
    war_sniper: [['minecraft:iron_ingot', 10], ['minecraft:spyglass', 1], ['minecraft:emerald', 4]],
  };
  for (const [id, ings] of Object.entries(guns)) {
    const r = read(`${RP}/${id}.json`);
    const rec = r['minecraft:recipe_shapeless'];
    assert.ok(rec, `${id}`);
    assert.equal(rec.tags[0], 'crafting_table', `${id}: 作業台`);
    const got = {};
    for (const x of rec.ingredients) got[x.item] = (got[x.item] ?? 0) + 1;
    const want = {};
    for (const [w, n] of ings) want[w] = (want[w] ?? 0) + n;
    assert.deepEqual(got, want, `${id} の素材`);
    assert.deepEqual(rec.result, { item: `hakkai:${id}`, count: id === 'war_ammo' ? 8 : id === 'war_shell' ? 4 : 1 });
  }
  // 弾薬は鉄 1＋火薬 1 で 8 発——鉄は無限に採れるので弾切れは起きない
  assert.equal(read(`${RP}/war_ammo.json`)['minecraft:recipe_shapeless'].result.count, 8);
});

test('the shop sells an ammo pack and the recipe index carries the guns', () => {
  const shards = fs.readFileSync('addons/hakkai/BehaviorPack/scripts/shards.js', 'utf8');
  assert.match(shards, /'ammo_pack':Object\.freeze\(\{shards:8\}\)/);
  const main = fs.readFileSync('addons/hakkai/BehaviorPack/scripts/main.js', 'utf8');
  assert.match(main, /ammo_pack:'弾薬の詰め合わせ'/);
  assert.match(main, /key==='ammo_pack'\)\{give\(p,'hakkai:war_ammo',32\)/);
  const idx = fs.readFileSync('addons/hakkai/BehaviorPack/scripts/recipe_index.js', 'utf8');
  assert.match(idx, /hakkai:war_pistol/);
  assert.match(idx, /hakkai:war_ammo/);
});
