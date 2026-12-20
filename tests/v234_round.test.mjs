// v2.3.4 の 8 要件の試験: ①野良樽 ②不思議な生成 ③（天蓋側の試験は
// tengai_shield_guard.test.mjs と tengai 各試験）⑤ネザー・エンドの実生成の証明
// ⑥全アイテムのエンチャント ⑦エンチャントの実効果 ⑧小箱・大型名所の宝入りと
// アメジストの欠片の自然生成の大幅増量。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { rollLoot, barrelSlots, wildBarrelGrade, BARREL_SLOTS } from '../addons/hakkai/BehaviorPack/scripts/realm_loot.js';
import { mysteryPlan, scenicPlan } from '../addons/hakkai/BehaviorPack/scripts/terrain_features.js';
import { buildGeo } from '../addons/hakkai/BehaviorPack/scripts/nether_end_build.js';
import { NETHER_GEO, NETHER_ORDER, END_GEO, END_ORDER, netherCandidates, endCandidates } from '../addons/hakkai/BehaviorPack/scripts/nether_end_geology.js';

const VANILLA = new Set(fs.readFileSync('tests/schemas/bedrock/vanilla_block_ids_1.26.60.txt', 'utf8').split('\n').filter(Boolean));

test('① 野良樽: 12% は大遺構級・33% は名所級の宝が入る（決定論）', () => {
  assert.equal(wildBarrelGrade(0), 'relic');
  assert.equal(wildBarrelGrade(.11), 'relic');
  assert.equal(wildBarrelGrade(.12), 'landmark');
  assert.equal(wildBarrelGrade(.44), 'landmark');
  assert.equal(wildBarrelGrade(.45), 'cache');
  assert.equal(wildBarrelGrade(.99), 'cache');
  assert.equal(wildBarrelGrade(-1), 'cache', '範囲外はいつもの物資');
  assert.equal(wildBarrelGrade(NaN), 'cache');
  // 名所級・大遺構級の中身は構造物級（複数のスタック＋良い物が混ざる）
  // 決定論の PRNG で 640 回引いて、まれな特上の品も確実に見つける
  let sawGear = false, sawEpic = false;
  const prng = seed => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  for (let r = 0; r < 8; r++) for (const grade of ['landmark', 'relic']) for (let t = 0; t < 40; t++) {
    const items = rollLoot(r, grade, prng(1234 + r * 100 + t));
    assert.ok(items.length >= 3, `${grade} ${items.length}`);
    for (const [id] of items) if (id.startsWith('hakkai:gear_')) sawGear = true;
    for (const [id] of items) if (['minecraft:totem_of_undying', 'minecraft:enchanted_golden_apple'].includes(id)) sawEpic = true;
  }
  assert.ok(sawGear, '装備が入る');
  assert.ok(sawEpic, '特上の品が入る');
  // 配線: scenery の樽と浮き小島の樽の両方で野良の等級を引いている
  const sw = fs.readFileSync('addons/hakkai/BehaviorPack/scripts/seeded_worlds.js', 'utf8');
  assert.ok(sw.includes('wildBarrelGrade(hash(cx,cz,realm,7501))'), 'scenery の野良樽');
  assert.ok(sw.includes("wildBarrelGrade(hash(x,z,realm,7503))"), '浮き小島の野良樽');
});

test('② 不思議な生成: 6 形が決定論で現れ、ブロック名は実在し、chunk の内側に収まる', () => {
  const seen = new Set();
  for (let realm = 0; realm < 8; realm++) for (let cx = 0; cx < 40; cx++) for (let cz = 0; cz < 40; cz++) {
    const y = 40 + (cx * 7 + cz * 13) % 30;
    const plan = mysteryPlan(realm, cx, cz, y, (a, b, c, d) => {
      let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 2147483647) ^ Math.imul(d, 1274126177);
      h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    });
    if (!plan.length) continue;
    const key = plan.map(p => `${p.x - cx * 16},${p.y - y},${p.z - cz * 16},${p.type}`).join('|');
    assert.equal(key, mysteryPlan(realm, cx, cz, y, (a, b, c, d) => {
      let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 2147483647) ^ Math.imul(d, 1274126177);
      h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    }).map(p => `${p.x - cx * 16},${p.y - y},${p.z - cz * 16},${p.type}`).join('|'), '決定論');
    seen.add(plan.length + ':' + plan[0].type);
    const uniq = new Set(plan.map(p => `${p.x},${p.y},${p.z}`));
    assert.equal(uniq.size, plan.length, '同じ場所に二度置かない');
    for (const at of plan) {
      assert.ok(at.x >= cx * 16 && at.x < cx * 16 + 16, `x within chunk ${at.x}`);
      assert.ok(at.z >= cz * 16 && at.z < cz * 16 + 16, `z within chunk ${at.z}`);
      assert.ok(at.y > y && at.y <= y + 24, `y above ground ${at.y}`);
      if (at.type.startsWith('minecraft:')) assert.ok(VANILLA.has(at.type), `vanilla block ${at.type}`);
      else assert.ok(at.type.startsWith('hakkai:'), `hakkai block ${at.type}`);
    }
  }
  assert.ok(seen.size >= 5, `複数の形が出る: ${seen.size}`);
  // 出現率: 塩 7601 が 45% で、scenery と並んで密度が上がっている
  let n = 0;
  for (let realm = 0; realm < 8; realm++) for (let cx = 0; cx < 200; cx++) for (let cz = 0; cz < 200; cz++)
    if (mysteryPlan(realm, cx, cz, 64, (a, b, c, d) => ((Math.imul(a * 3 + b * 5 + c * 7 + d * 11, 2654435761) >>> 0) % 10000) / 10000).length) n++;
  const rate = n / (8 * 200 * 200);
  assert.ok(rate > .3 && rate < .6, `出現率 ${rate.toFixed(2)}`);
  const sw = fs.readFileSync('addons/hakkai/BehaviorPack/scripts/seeded_worlds.js', 'utf8');
  assert.ok(sw.includes('placeMystery(d,realm,cx,cz)'), 'buildSector に配線されている');
  assert.ok(sw.includes("scenicPlan, mysteryPlan"), 'terrain_features から import されている');
});

// ---- ⑤ ネザー・エンドの実生成の証明 ----
function makeRecorder() {
  const cells = new Map();
  const ids = new Set();
  const runCommand = (d, c) => {
    let m = c.match(/^fill (-?\d+) (-?\d+) (-?\d+) (-?\d+) (-?\d+) (-?\d+) ([a-z0-9_:]+)$/);
    if (m) {
      ids.add(m[7]);
      for (let x = Math.min(+m[1], +m[4]); x <= Math.max(+m[1], +m[4]); x++)
        for (let y = Math.min(+m[2], +m[5]); y <= Math.max(+m[2], +m[5]); y++)
          for (let z = Math.min(+m[3], +m[6]); z <= Math.max(+m[3], +m[6]); z++) cells.set(`${x},${y},${z}`, m[7]);
      return;
    }
    m = c.match(/^setblock (-?\d+) (-?\d+) (-?\d+) ([a-z0-9_:]+)$/);
    if (!m) throw Error('bad command: ' + c);
    ids.add(m[4]);
    cells.set(`${m[1]},${m[2]},${m[3]}`, m[4]);
  };
  return { cells, ids, runCommand, dimension: { runCommand } };
}

test('⑤ 全 29 種の地形が本物の生成経路（buildGeo）で建ち、印の石が必ず残る', () => {
  for (const [tag, G, order] of [['nether', NETHER_GEO, NETHER_ORDER], ['end', END_GEO, END_ORDER]]) {
    for (const kind of order) {
      const { cells, ids, dimension, runCommand } = makeRecorder();
      const tpl = buildGeo(dimension, { x: 1000, z: 2000, kind, id: `t:${kind}` }, tag, runCommand);
      assert.ok(tpl, `${tag} ${kind}`);
      assert.ok(tpl.probe, `${tag} ${kind}: probe がある`);
      // 印の座標には、命令を全部適用した後に代表の石が残っている（実機で getBlock で確かめるのと同じ）
      const at = `${1000 + tpl.probe.dx},${tpl.probe.y},${2000 + tpl.probe.dz}`;
      assert.equal(cells.get(at), tpl.probe.b, `${tag} ${kind}: probe ${at}`);
      // 出したブロック名は全て実在（vanilla の id 名簿か hakkai:）
      for (const id of ids) {
        if (id === 'air') continue;
        assert.ok(VANILLA.has(`minecraft:${id.replace(/^minecraft:/, '')}`) || id.startsWith('hakkai:'), `${tag} ${kind}: 不明なブロック ${id}`);
      }
    }
  }
});

test('⑤ 実行時と同じ候補経路（seed・region 0..2）でも全 29 種が建ち、峡谷の熔床は歩ける magma', () => {
  const missing = new Set([...NETHER_ORDER, ...END_ORDER]);
  const all = new Map();
  for (let seed = 0; seed < 60 && missing.size; seed++) {
    for (const g of netherCandidates(seed, 0, 0).concat(netherCandidates(seed, 1, 1), netherCandidates(seed, 2, 2), endCandidates(seed, 0, 0).concat(endCandidates(seed, 1, 1), endCandidates(seed, 2, 2)))) {
      missing.delete(g.kind);
      const { cells, dimension, runCommand } = makeRecorder();
      buildGeo(dimension, { ...g, id: `${g.id}:${seed}` }, NETHER_GEO[g.kind] ? 'nether' : 'end', runCommand);
      for (const [k, v] of cells) all.set(`${g.kind}|${k}`, v);
    }
  }
  assert.equal(missing.size, 0, `未生成の種類: ${[...missing].join(',')}`);
  // 峡谷: 熔床は magma（v2.3.3 までの magma_block は実機で失敗していた）で、中央だけ溶岩の滝壺
  const magma = [...all].filter(([k, v]) => k.startsWith('canyon|') && v === 'minecraft:magma');
  const lava = [...all].filter(([k, v]) => k.startsWith('canyon|') && v === 'minecraft:lava');
  assert.ok(magma.length > 300, `峡谷の熔床 magma ${magma.length}`);
  assert.ok(lava.length > 50 && lava.length < 400, `峡谷の溶岩の滝壺 ${lava.length}`);
  // 峡谷の床を歩ける: y=32（床の上）が air、y=31 の外周が magma
  const sample = [...all.keys()].find(k => k.startsWith('canyon|') && all.get(k) === 'minecraft:magma');
  const sep = sample.indexOf('|');
  const kind = sample.slice(0, sep);
  const [x, y, z] = sample.slice(sep + 1).split(',').map(Number);
  assert.equal(all.get(`${kind}|${x},${y + 1},${z}`), 'air', '床の上は空いている');
});

test('⑤ エンドの地表の観測所跡（survey_end）は本物の遺跡: 鉱石の脈と宝の樽と実在ブロックだけ', () => {
  // little-endian NBT の読み取り（factory_village_industry と同じ方法）
  function readNbt(buf) {
    let o = 0;
    const u8 = () => buf.readUInt8(o++), i32 = () => { const v = buf.readInt32LE(o); o += 4; return v; };
    const str = () => { const n = buf.readUInt16LE(o); o += 2; const s = buf.toString('utf8', o, o + n); o += n; return s; };
    function payload(t) {
      switch (t) {
        case 1: return buf.readInt8(o++);
        case 3: return i32();
        case 5: { o += 4; return 0; }
        case 8: return str();
        case 9: { const et = u8(), n = i32(); const v = []; for (let i = 0; i < n; i++) v.push(payload(et)); return v; }
        case 10: { const v = {}; for (;;) { const tt = u8(); if (tt === 0) return v; const k = str(); v[k] = payload(tt); } }
        default: throw Error('nbt tag ' + t);
      }
    }
    const t = u8(); str(); return payload(t);
  }
  const buf = fs.readFileSync('addons/hakkai/BehaviorPack/structures/hakkai/survey_end.mcstructure');
  const n = readNbt(buf);
  assert.deepEqual([n.size[0], n.size[1], n.size[2]], [17, 14, 17], '旧い 5x5x5 の箱から 17x14x17 へ');
  const pal = n.structure.palette.default.block_palette;
  const names = pal.map(e => String(e.name));
  for (const name of names) {
    assert.ok(VANILLA.has(name) || name.startsWith('hakkai:'), `不明なブロック ${name}`);
    assert.notEqual(name, 'hakkai:field_cache', '中身のない置石（loot が空の field_cache）はもう使わない');
  }
  const counts = {};
  for (const idx of n.structure.block_indices[0]) {
    const i = Number(idx);
    counts[i < 0 ? '(void)' : names[i]] = (counts[i < 0 ? '(void)' : names[i]] ?? 0) + 1;
  }
  assert.ok((counts['hakkai:ore_7'] ?? 0) >= 8, `鉱石の脈: ${counts['hakkai:ore_7']}（旧は 1 個）`);
  assert.ok((counts['minecraft:purpur_pillar'] ?? 0) >= 20 && (counts['minecraft:end_bricks'] ?? 0) >= 150, '観測所の骨組み');
  assert.ok((counts['minecraft:sea_lantern'] ?? 0) >= 2 && (counts['minecraft:end_rod'] ?? 0) >= 3, '灯り');
  assert.equal(counts['minecraft:barrel'], 1, '宝の樽はひとつ');
  // 樽には本物の loot 表（simple_dungeon）が紐づく
  const data = n.structure.palette.default.block_position_data;
  const entities = Object.values(data).map(v => v.block_entity_data);
  assert.ok(entities.some(e => e.id === 'Barrel' && String(e.LootTable) === 'loot_tables/chests/simple_dungeon.json'), 'loot の紐づき');
  // feature/rule は同じ名前のまま（the_end の地表 1/100）で配線が生きている
  const feature = JSON.parse(fs.readFileSync('addons/hakkai/BehaviorPack/features/survey_end_feature.json', 'utf8'))['minecraft:structure_template_feature'];
  assert.equal(feature.structure_name, 'hakkai:survey_end');
  const rule = JSON.parse(fs.readFileSync('addons/hakkai/BehaviorPack/feature_rules/survey_end_rule.json', 'utf8'))['minecraft:feature_rules'];
  assert.equal(rule.conditions.minecraft_biome_filter?.test ?? rule.conditions['minecraft:biome_filter'].test, 'has_biome_tag');
  assert.equal(rule.conditions['minecraft:biome_filter'].value, 'the_end');
  // 全 196 個の mcstructure に無効ブロックがひとつもない（存在しないブロックの再発防止）
  const hakkaiBlocks = fs.readdirSync('addons/hakkai/BehaviorPack/blocks').filter(f => f.endsWith('.json')).map(f => `hakkai:${f.slice(0, -5)}`);
  const ok = new Set([...VANILLA, ...hakkaiBlocks]);
  for (const f of fs.readdirSync('addons/hakkai/BehaviorPack/structures/hakkai')) {
    if (!f.endsWith('.mcstructure')) continue;
    const s = readNbt(fs.readFileSync(`addons/hakkai/BehaviorPack/structures/hakkai/${f}`));
    const pal2 = s.structure.palette.default.block_palette;
    for (const e of pal2) assert.ok(ok.has(String(e.name)), `${f}: 不明なブロック ${e.name}`);
  }
});

test('⑥ 武器のエンチャント効果が独自の攻撃経路でも乗る（火属性・ノックバック・傷の上乗せ）', async () => {
  const { actionEnchantmentBonus, actionEnchantmentImpact } = await import('../addons/hakkai/BehaviorPack/scripts/combat_action_enchantments.js');
  const ench = maps => ({ getEnchantment: id => maps[id] ? { level: maps[id] } : undefined });
  const item = maps => ({ getComponent: id => id === 'minecraft:enchantable' ? ench(maps) : undefined });
  const family = set => ({ getComponent: id => id === 'minecraft:type_family' ? { hasTypeFamily: f => set.has(f) } : undefined });
  const undead = { id: 'zombie', isValid: true, location: { x: 5, y: 64, z: 0 }, setOnFire: () => { burnt++; }, applyKnockback: () => { pushed++; }, getComponent: family(new Set(['undead'])).getComponent };
  let burnt = 0, pushed = 0;
  const holder = { isValid: true, location: { x: 0, y: 64, z: 0 } };
  assert.equal(actionEnchantmentBonus(item({ sharpness: 4 }), undead), 5, '鋭利 IV は +5');
  assert.equal(actionEnchantmentBonus(item({ smite: 4 }), undead), 10, 'アンデッドには切り捨ての倍率の上乗せ');
  assert.equal(actionEnchantmentBonus(item({ smite: 4 }), { getComponent: family(new Set()) }), 0, '属性の合わない敵には乗らない');
  assert.equal(actionEnchantmentBonus(item({}), undead), 0);
  assert.equal(actionEnchantmentBonus(undefined, undead), 0);
  // 火属性 II: 6 秒の炎。ノックバック III: 押し出される
  let text = actionEnchantmentImpact(item({ fire_aspect: 2, knockback: 3 }), undead, holder);
  assert.equal(burnt, 1, '火属性は燃やす');
  assert.equal(pushed, 1, 'ノックバックは押す');
  assert.ok(text.includes('炎') && text.includes('弾き'), text);
  text = actionEnchantmentImpact(item({}), undead, holder);
  assert.equal(burnt, 1); assert.equal(pushed, 1);
  assert.equal(text, '', 'エンチャントなしは何もしない');
  assert.equal(actionEnchantmentImpact(item({ fire_aspect: 5 }), { setOnFire() { throw Error('x'); }, isValid: true, location: undead.location, applyKnockback: () => pushed++ }, holder), '', '燃やせない体でも壊さない');
});

test('⑥ 全装備（1スタックで耐久か手持ち）は enchantable と repairable を持ち、槽は種類どおり', () => {
  // 装備（1スタックで耐久か手持ち）は全部 enchantable を持つ
  const SLOT = { 剣: 'sword', 斧: 'axe', 弓: 'bow', 鎧: 'armor_torso', 兜: 'armor_head', 靴: 'armor_feet', 槍: 'sword', 杖: 'sword', 扇: 'sword', 本: 'sword', 石: 'sword', 指輪: 'sword', 首飾り: 'sword', ハンマー: 'axe', 盾: 'axe', 双刃: 'sword' };
  const data = fs.readFileSync('addons/hakkai/BehaviorPack/scripts/data.js', 'utf8');
  const catalog = JSON.parse(data.match(/export const catalog=(\[.*?\]);\n/s)[1]);
  const kindOf = id => catalog.find(g => `hakkai:${g.id}` === id)?.kind;
  const GUNS = new Set(['hakkai:war_cannon', 'hakkai:war_machine_gun', 'hakkai:war_pistol', 'hakkai:war_rifle', 'hakkai:war_shotgun', 'hakkai:war_sniper']);
  let equip = 0, gun = 0;
  for (const addon of ['hakkai', 'tengai']) {
    for (const f of fs.readdirSync(`addons/${addon}/BehaviorPack/items`)) {
      if (!f.endsWith('.json')) continue;
      const d = JSON.parse(fs.readFileSync(`addons/${addon}/BehaviorPack/items/${f}`, 'utf8'))['minecraft:item'];
      const c = d.components, ident = d.description.identifier;
      if (c['minecraft:max_stack_size'] !== 1) continue;
      if (!('minecraft:durability' in c) && !c['minecraft:hand_equipped']) continue;
      const e = c['minecraft:enchantable'];
      assert.ok(e, `${ident} に enchantable がない`);
      assert.ok(['sword', 'axe', 'bow', 'pickaxe', 'armor_head', 'armor_torso', 'armor_legs', 'armor_feet'].includes(e.slot), `${ident} slot ${e.slot}`);
      assert.ok(e.value >= 1, `${ident} value ${e.value}`);
      const k = kindOf(ident);
      if (k) { assert.equal(e.slot, SLOT[k], `${ident} kind ${k} → slot ${e.slot}`); equip++; }
      else if (GUNS.has(ident)) { assert.equal(e.slot, 'bow', `${ident} 銃は bow 槽`); gun++; }
      // 耐久のある物は直す手段（repairable）も持つ
      if ('minecraft:durability' in c) assert.ok(c['minecraft:repairable'], `${ident} に repairable がない`);
    }
  }
  assert.equal(equip, 175, `gear の数 ${equip}`); // 八界の装備 175（全 kind に槽がある）
  assert.equal(gun, 6, '銃器 6 種');
  assert.equal(JSON.parse(fs.readFileSync('addons/tengai/BehaviorPack/items/seitsui_yumi.json', 'utf8'))['minecraft:item'].components['minecraft:enchantable'].slot, 'bow');
  assert.equal(JSON.parse(fs.readFileSync('addons/tengai/BehaviorPack/items/ura_staff.json', 'utf8'))['minecraft:item'].components['minecraft:enchantable'].slot, 'sword');
  assert.equal(JSON.parse(fs.readFileSync('addons/tengai/BehaviorPack/items/shoheki_tate.json', 'utf8'))['minecraft:item'].components['minecraft:enchantable'].slot, 'axe');
  // 修繕の本（旅商人の珍本）が実在する
  const mend = JSON.parse(fs.readFileSync('addons/hakkai/BehaviorPack/loot_tables/hakkai/merchant/mending.json', 'utf8'));
  assert.deepEqual(mend.pools[0].entries[0].functions[0].enchants, [{ id: 'mending', level: 1 }]);
});

// ---- ⑧ 小箱・大型名所の宝入り（v2.3.4） ----
const STRUCT_DIR = 'addons/hakkai/BehaviorPack/structures/hakkai';
// little-endian NBT の読み取り（⑤の readNbt と同じ方法）
function readStructure(path) {
  const buf = fs.readFileSync(path);
  let o = 0;
  const u8 = () => buf.readUInt8(o++), i32 = () => { const v = buf.readInt32LE(o); o += 4; return v; };
  const str = () => { const n = buf.readUInt16LE(o); o += 2; const s = buf.toString('utf8', o, o + n); o += n; return s; };
  function payload(t) {
    switch (t) {
      case 1: return buf.readInt8(o++);
      case 3: return i32();
      case 5: { o += 4; return 0; }
      case 8: return str();
      case 9: { const et = u8(), n = i32(); const v = []; for (let i = 0; i < n; i++) v.push(payload(et)); return v; }
      case 10: { const v = {}; for (;;) { const tt = u8(); if (tt === 0) return v; const k = str(); v[k] = payload(tt); } }
      default: throw Error('nbt tag ' + t);
    }
  }
  const t = u8(); str(); return payload(t);
}
function cellCounts(n) {
  const [W, H, D] = n.size.map(Number);
  const names = n.structure.palette.default.block_palette.map(e => String(e.name));
  const counts = {}, at = {};
  n.structure.block_indices[0].forEach((i, linear) => {
    const j = Number(i);
    if (j < 0) return;
    const name = names[j];
    counts[name] = (counts[name] ?? 0) + 1;
    (at[name] ??= []).push([Math.floor(linear / (H * D)), Math.floor((linear % (H * D)) / D), linear % D]);
  });
  return { counts, at };
}
const barrelLoot = n => Object.values(n.structure.palette.default.block_position_data)
  .map(v => v.block_entity_data).filter(e => e?.id === 'Barrel');

test('⑧ 大型名所 25 構造物: 記録石の位置は変えず、そばに風蔵の宝箱と宝の樽が加わる', () => {
  const stems = [...[0, 2, 3, 4, 5, 6, 7].map(i => `site_${i}`),
    ...[513, 514, 515, 516, 517, 518].map(i => `linked_${i}`),
    ...[327, 328, 329, 330, 332, 334, 335, 336, 337, 338, 339].map(i => `atlas_${i}`)];
  for (const stem of stems) {
    const n = readStructure(`${STRUCT_DIR}/${stem}.mcstructure`);
    const { counts, at } = cellCounts(n);
    assert.equal(counts['hakkai:chronicle'] ?? 0, 1, `${stem}: 記録石はひとつ`);
    assert.equal(counts['hakkai:field_cache'] ?? 0, 1, `${stem}: 風蔵の宝箱はひとつ`);
    assert.equal(counts['minecraft:barrel'] ?? 0, 1, `${stem}: 宝の樽はひとつ`);
    assert.equal(counts['hakkai:relic_statue'] ?? 0, 0, `${stem}: 像は置かない`);
    const [cx, cy, cz] = at['hakkai:chronicle'][0];
    for (const k of ['hakkai:field_cache', 'minecraft:barrel']) {
      const [x, y, z] = at[k][0];
      assert.ok(Math.abs(x - cx) <= 2 && Math.abs(y - cy) === 0 && Math.abs(z - cz) <= 2, `${stem}: ${k} は記録石のそば`);
    }
    const loot = barrelLoot(n);
    assert.equal(loot.length, 1, `${stem}: 樽の loot はひとつ`);
    assert.equal(String(loot[0].LootTable), 'loot_tables/chests/simple_dungeon.json', `${stem}: loot 表`);
  }
  // 雷雲の観測遺跡（site_60）は記録石が無かったので、読み取り先の cell に足して
  // 守護者の像と 2 本目の樽（展望台）も置く
  const n = readStructure(`${STRUCT_DIR}/site_60.mcstructure`);
  const { counts, at } = cellCounts(n);
  assert.deepEqual(at['hakkai:chronicle'][0], [24, 16, 33], 'site_60: 記録石は read 先の cell');
  assert.equal(counts['hakkai:field_cache'] ?? 0, 1, 'site_60: 風蔵の宝箱');
  assert.equal(counts['hakkai:relic_statue'] ?? 0, 1, 'site_60: 古い守護者の像');
  assert.equal(counts['minecraft:barrel'] ?? 0, 2, 'site_60: 樽は 2 本（台地と展望台）');
  assert.equal(barrelLoot(n).length, 2, 'site_60: 両方の樽に loot 表');
  const [bx, by, bz] = at['hakkai:relic_statue'][0];
  assert.ok(by === 16 && Math.abs(bx - 24) <= 2 && Math.abs(bz - 33) <= 2, 'site_60: 像は台地の記録石のそば');
});

test('⑧ 小箱 13 構造物: 鉱石の脈と宝の樽と対話要素が残っている', () => {
  const shrines = ['forest_waystone', 'grass_waystone', 'sand_waystone', 'survey_underworld_altar',
    'field_hell_crossing', 'field_ember_library', 'field_soul_beacon', 'field_warp_lantern',
    'field_basalt_anvil', 'field_deep_echo', 'field_moss_library', 'field_dripstone_watch', 'field_sea_guardian'];
  const RELIC = new Set(['hakkai:field_cache', 'hakkai:relic_statue', 'hakkai:relic_gate_time', 'hakkai:relic_gate_fire']);
  for (const stem of shrines) {
    const n = readStructure(`${STRUCT_DIR}/${stem}.mcstructure`);
    const { counts } = cellCounts(n);
    const ore = Object.entries(counts).filter(([k]) => k.startsWith('hakkai:ore_')).reduce((s, [, v]) => s + v, 0);
    assert.ok(ore >= 4, `${stem}: 鉱石の脈 ${ore}`);
    const relic = Object.entries(counts).filter(([k]) => RELIC.has(k)).reduce((s, [, v]) => s + v, 0);
    assert.ok(relic >= 1, `${stem}: 対話要素 ${relic}`);
    assert.equal(counts['minecraft:barrel'] ?? 0, 1, `${stem}: 宝の樽`);
    const loot = barrelLoot(n);
    assert.equal(String(loot[0]?.LootTable), 'loot_tables/chests/simple_dungeon.json', `${stem}: loot 表`);
  }
});

test('⑧ アメジストの欠片の自然生成の大幅増量: 地表・深層の洞窟・地下の晶洞・心臓の褒賞', () => {
  const sw = fs.readFileSync('addons/hakkai/BehaviorPack/scripts/seeded_worlds.js', 'utf8');
  assert.ok(sw.includes('hash(cx,cz,realm,9111)>.75'), '地下の晶洞は chunk の 75% で建つ');
  assert.ok(sw.includes('roll>.99') && sw.includes('roll>.975'), '地表の尖りは従来の約 3 倍');
  assert.ok(sw.includes("hash(x,z,realm,9131)"), '深層の洞窟の床にも尖りが生える');
  assert.ok(sw.includes("'minecraft:budding_amethyst','under'"), '深層の心臓は台帳に登録される');
  const content = fs.readFileSync('addons/hakkai/BehaviorPack/scripts/content.js', 'utf8');
  assert.ok(content.includes("else try{give(p,'minecraft:amethyst_shard',1+Math.floor(Math.random()*2));}catch{}"), '表面・吊りの心臓からも欠片 1〜2 個');
});

test('⑤ 修正: ネザー・エンドの地形はその界にいる人の近くでだけ刻む（ロード阻害の再発防止）', () => {
  const content = fs.readFileSync('addons/hakkai/BehaviorPack/scripts/content.js', 'utf8');
  // v2.3.4 ではロード直後に両界の未生成の場所へ fill を撃ち、チャンク強制生成で
  // 実機のロードが阻害された。v2.3.12 はその界にいる人を確かめ、64 内の地形だけ、
  // チャンクを読めることを確認してから造る（遠くの fill は実機で静かに失敗する）。
  assert.ok(content.includes('here=dimension.getPlayers?.().filter(p=>p?.isValid)??[]'), 'その界のプレイヤーを確かめてから造る');
  assert.ok(content.includes('Math.abs(p.location.x-g.x)<64&&Math.abs(p.location.z-g.z)<64'), '近く（64 内＝実機のシミュレーション距離内）の地形だけ');
  assert.ok(content.includes('isChunkLoaded?.({x:g.x,y:40,z:g.z})'), '造る前にチャンクを読めることを確かめる');
  assert.ok(!content.includes('for(const g of fn(seed,0,0).concat(fn(seed,1,1),fn(seed,2,2)))'), '旧経路（一気に全部造る）は廃止');
  assert.ok(content.includes('startConfirm()'), '確認の間隔は造った後に動く');
  // buildGeo 自体は変更しておらず、全地形は試験用の cmd 差し替えで証明済み
  assert.ok(content.includes("buildGeo(dimension,g,tag,cmd)"), '地形の実体は nether_end_build.js 経由のまま');
});

test('⑤ 修正2: 地形の掃引は最初のプレイヤー出現のあとで始まる（ロード時間帯は完全に静か）', () => {
  const content = fs.readFileSync('addons/hakkai/BehaviorPack/scripts/content.js',   'utf8'  );
  assert.ok(content.includes('let geoSweepStarted=false;'), '掃引の開始フラグ');
  assert.ok(content.includes("safeSub('world','after','playerSpawn',()=>{"), 'playerSpawn まで掃引を登録しない');
  assert.ok(content.indexOf('geoSweepStarted=true;') < content.indexOf("if(geoBuilt||!hasFeature('realms'))return;"), '掃引本体は playerSpawn の内側');
});
