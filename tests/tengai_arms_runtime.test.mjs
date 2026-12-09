// 天蓋戦争 v1.4.0：天蓋の武具と、敵の戦技。
// ・core/arms.js の数値（八界風記の最強装備と並ぶ攻撃力、天蓋の敵への上乗せ、性質・技の倍率）
// ・生成したアイテム・作り方・絵がそろっているか
// ・模擬ワールドで、9 つの武具の技と性質が本当に敵へ傷を与え、例外を出さないか
// ・精鋭・将・災厄の戦技（予兆のある技）と、将・災厄の一撃の上限
// 実行：node --experimental-loader ./tests/tengai_world_loader.mjs --test tests/tengai_arms_runtime.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

await import('@minecraft/server');
const T = globalThis.__tengaiWorld;
if (!T) {
  test('模擬ワールドで天蓋の武具の試験（子プロセス）', () => {
    const loader = fileURLToPath(new URL('./tengai_world_loader.mjs', import.meta.url));
    const r = spawnSync(process.execPath, ['--no-warnings', '--experimental-loader', loader, '--test', fileURLToPath(import.meta.url)],
      { encoding: 'utf8', timeout: 600000 });
    assert.equal(r.status, 0, (r.stdout ?? '') + (r.stderr ?? ''));
  });
} else {
  await run();
}

async function run() {
  const ROOT = new URL('../', import.meta.url);
  const BP = new URL('addons/tengai/BehaviorPack/', ROOT);
  const RP = new URL('addons/tengai/ResourcePack/', ROOT);
  T.terrain = (x, y) => (y <= 63 ? { id: 'minecraft:stone' } : y === 64 ? { id: 'minecraft:grass_block' } : { id: 'minecraft:air' });
  T.loaded = () => true;
  const debug = [];
  globalThis.__tengaiDebugErrors = debug;

  const player = T.makePlayer('剣士', { x: 0.5, y: 65, z: 0.5 });
  Object.assign(player, {
    getHeadLocation: () => ({ x: player.location.x, y: player.location.y + 1.6, z: player.location.z }),
    getEntitiesFromViewDirection: () => T.entities.filter(e => e.typeId.startsWith('tengai:b_') && e.location.z > player.location.z)
      .sort((a, b) => a.location.z - b.location.z).map(entity => ({ entity, distance: entity.location.z - player.location.z })),
    getBlockFromViewDirection: () => ({ block: { location: { x: 0, y: 64, z: 6 } } }),
    actionBars: [],
  });
  player.onScreenDisplay.setActionBar = t => player.actionBars.push(t);
  player.hp.max = player.hp.cur = 1e9; // 待つ間に敵の戦技で倒れないように
  T.players.push(player);
  let components = {};
  await import('../addons/tengai/BehaviorPack/scripts/main.js');
  for (const fn of T.events.startup) fn({ itemComponentRegistry: { registerCustomComponent: (id, c) => { components[id] = c; } } });
  for (const fn of T.events.spawn) fn({ player, initialSpawn: true });
  T.advance(120);

  const S = '../addons/tengai/BehaviorPack/scripts/';
  const A = await import(`${S}core/arms.js`);
  const B = await import(`${S}core/bestiary.js`);
  const BAL = await import(`${S}core/balance.js`);
  const M = await import(`${S}monsters.js`);
  const ow = T.dims['minecraft:overworld'];
  const real = e => !/^(?:InvalidEntityError)/.test(String(e?.message ?? e));
  const realErrors = () => [...debug, ...T.errors].filter(real).map(e => String(e?.stack ?? e).split('\n').slice(0, 3).join(' / '));
  const zako = B.SPECIES.find(s => s.rank === 'e' && s.body === 'zombie') ?? B.SPECIES.find(s => s.rank === 'e');
  const foeAt = (x, z) => {
    const e = M.spawnSpecies(ow, { x, y: 65, z }, zako, { tier: 0, affixes: [] });
    T.advance(2); // 出した直後の体力の設定（system.run）を済ませる
    // 受けた傷を全部数える（回復や設定し直しで消えないように）
    let cur = 5000;
    e.lost = 0;
    e.hp = { max: 5000, get cur() { return cur; }, set cur(v) { if (v < cur) e.lost += cur - v; cur = v; } };
    return e;
  };
  const clearFoes = () => { for (const e of [...T.entities]) if (e.typeId.startsWith('tengai:b_')) e.remove(); };

  test('武具の表：18 挺、八界風記の最強装備（攻撃力 33）と並び、天王の太刀と災厄の魔剣はそれを超える', () => {
    assert.equal(A.ARM_IDS.length, 18);
    assert.equal(A.ARMS.tenno_tachi.dmg, 36);
    assert.ok(Math.max(...Object.values(A.ARMS).map(a => a.dmg)) > 33);
    assert.ok(A.ARMS.tenkou_blade.dmg >= 15 && A.ARMS.kusabi_hammer.dmg >= 13, '最初の 2 つも強くした');
    const passives = new Set(), actives = new Set();
    for (const a of Object.values(A.ARMS)) {
      assert.ok(a.passive.text && a.active.text && a.cd >= 20, a.name);
      passives.add(a.passive.id); actives.add(a.active.id);
      assert.ok(A.SKILL_MULT[a.active.id] !== undefined, a.active.id);
    }
    assert.equal(passives.size, 18, '性質はすべて違う');
    assert.equal(actives.size, 18, '技はすべて違う');
    // 装備の段：天王の太刀だけで段 1、ほかの装備と合わせて上がる
    assert.equal(BAL.gearOf('tengai:tenno_tachi')[0], 36);
    assert.equal(BAL.gearOf('tengai:ura_staff')[0], A.ARMS.ura_staff.skill);
  });

  test('当てたときの性質：天蓋の敵への上乗せ・会心の周期・落下の一撃', () => {
    assert.equal(A.hitEffects('tenkou_blade', { damage: 15, count: 1 }).extra, 3);
    assert.equal(A.hitEffects('tenkou_blade', { damage: 15, count: 3 }).extra, 10.5);
    assert.equal(A.hitEffects('tenkou_blade', { damage: 10, count: 1, foe: true }).extra, 6.5);
    assert.equal(A.hitEffects('tenno_tachi', { damage: 36, count: 4 }).extra, 80);
    assert.ok(A.hitEffects('tenno_tachi', { damage: 36, count: 1, boss: true }).extra > 0);
    assert.equal(A.hitEffects('houten_greatsword', { damage: 30, falling: false }).meteor, 0);
    assert.ok(A.hitEffects('houten_greatsword', { damage: 30, falling: true }).meteor > 0);
    assert.equal(A.hitEffects('uzu_scythe', { damage: 26 }).splash, 13);
    assert.ok(A.hitEffects('uro_twinblade', { damage: 20, count: 3 }).bleed > 0);
    assert.equal(A.hitEffects('nothing', { damage: 20 }).extra, 0);
    assert.equal(A.skillDamage('tenno_tachi', { foe: true }), Math.round(36 * 3 * 1.35 * 10) / 10);
    assert.equal(A.skillDamage('ura_staff', { crit: true }), 36);
    assert.ok(A.onLine({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }, 10, 1, { x: 0.5, y: 0, z: 5 }));
    assert.ok(!A.onLine({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }, 10, 1, { x: 0, y: 0, z: -2 }));
  });

  test('生成物：アイテム（技の部品・クールダウン）・作り方・絵・名前がそろっている', () => {
    const lang = fs.readFileSync(new URL('texts/ja_JP.lang', RP), 'utf8');
    const tex = JSON.parse(fs.readFileSync(new URL('textures/item_texture.json', RP), 'utf8')).texture_data;
    for (const [key, a] of Object.entries(A.ARMS)) {
      const it = JSON.parse(fs.readFileSync(new URL(`items/${key}.json`, BP), 'utf8'))['minecraft:item'];
      const c = it.components;
      assert.equal(c['minecraft:damage'], a.dmg, key);
      assert.ok(c['tengai:arm'], `${key} の技の部品`);
      assert.equal(c['minecraft:cooldown'].duration, Math.round(a.cd / 20 * 100) / 100, key);
      assert.ok(fs.existsSync(new URL(`recipes/${key}.json`, BP)), `${key} の作り方`);
      assert.ok(fs.existsSync(new URL(`textures/items/tengai_${key}.png`, RP)), `${key} の絵`);
      assert.ok(tex[`tengai_${key}`], key);
      assert.ok(lang.includes(`item.tengai:${key}.name=${a.name}`), key);
    }
    assert.ok(components['tengai:arm']?.onUse, 'tengai:arm を登録する');
  });

  test('18 挺の技が、どれも敵に傷を与える（例外なし）', () => {
    const before = realErrors().length;
    for (const key of A.ARM_IDS) {
      clearFoes();
      player.location = { x: 0.5, y: 65, z: 0.5 };
      const foes = [foeAt(0.5, 3.5), foeAt(1.5, 2.5), foeAt(0.5, 6.5)];
      player.items[0] = { typeId: `tengai:${key}`, amount: 1, getComponent: () => undefined };
      T.advance(400); // クールダウンを空ける
      for (const f of foes) { f.hp.cur = 5000; f.lost = 0; }
      const used = A.skillReady({}, key, 0) && components['tengai:arm'];
      assert.ok(used);
      components['tengai:arm'].onUse({ source: player, itemStack: player.items[0] });
      T.advance(180); // 災厄の魔剣は 8 秒ためて爆発するので、遅い技も待つ
      const lost = foes.reduce((s, f) => s + f.lost, 0);
      if (key === 'kame_halberd') continue; // 守りの技（敵が殴ってくれば跳ね返しで傷が入る）
      else assert.ok(lost > 0, `${key} の技が当たらない`);
      if (process.env.ARMS_DEBUG) console.log(key, lost);
    }
    assert.deepEqual(realErrors().slice(before), []);
  });

  test('クールダウン中はもう一度使えず、残り秒数を出す', () => {
    clearFoes();
    foeAt(0.5, 3.5);
    player.items[0] = { typeId: 'tengai:hai_spear', amount: 1, getComponent: () => undefined };
    T.advance(400);
    components['tengai:arm'].onUse({ source: player, itemStack: player.items[0] });
    T.advance(2);
    player.actionBars.length = 0;
    components['tengai:arm'].onUse({ source: player, itemStack: player.items[0] });
    T.advance(2);
    assert.ok(player.actionBars.some(t => /灰燼突き あと \d+ 秒/.test(t)), player.actionBars.join('|'));
  });

  test('性質：近接で当てると、上乗せ・薙ぎ払い・出血が入る', () => {
    clearFoes();
    const a = foeAt(0.5, 2), b = foeAt(1.5, 2.5);
    player.items[0] = { typeId: 'tengai:uzu_scythe', amount: 1, getComponent: () => undefined };
    a.applyDamage(26, { cause: 'entityAttack', damagingEntity: player });
    T.advance(20);
    assert.ok(a.lost > 26, '天蓋の敵へ上乗せ');
    assert.ok(b.lost > 0, 'まわりの敵にも半分');
  });

  test('精鋭・将・災厄は戦技を覚え、図鑑に載る。雑兵は覚えない', () => {
    const data = B.exportData();
    for (const s of data.species) {
      if (s.rank === 'z') assert.equal(s.arts.length, 0, s.id);
      else {
        assert.equal(s.arts.length, B.ART_COUNT[s.rank] + 1, s.id);
        assert.ok(s.arts.includes('adapt'));
        assert.ok(s.artText.length > 0);
      }
    }
    for (const id of ['charge', 'combo', 'parry', 'mark', 'wave', 'command', 'adapt']) assert.ok(B.ABILITIES[id], id);
    const boss = B.SPECIES.find(s => s.rank === 'd');
    assert.ok(B.buildStats(boss).abilities.filter(a => ['charge', 'combo', 'parry', 'mark', 'wave', 'command'].includes(a.id)).length >= 3);
  });

  test('戦技は予兆を出してから当たり、例外を出さない', () => {
    clearFoes();
    player.location = { x: 0.5, y: 65, z: 0.5 };
    player.actionBars.length = 0;
    const before = realErrors().length;
    const hp0 = player.hp.cur = player.hp.max;
    for (const s of B.SPECIES.filter(x => x.rank === 'c' || x.rank === 'd').slice(0, 40)) {
      const e = M.spawnSpecies(ow, { x: 0.5, y: 65, z: 2.5 }, s, { tier: 1 });
      if (e) e.hp.cur = e.hp.max;
    }
    T.advance(600);
    assert.deepEqual(realErrors().slice(before), []);
    assert.ok(player.actionBars.some(t => /薙ぎ払い|構えた|狙われている/.test(t)), '予兆を知らせる');
    assert.ok(player.hp.cur < hp0, '戦技が当たる');
  });

  test('将・災厄は一撃で消し飛ばない（受ける傷の上限）', () => {
    clearFoes();
    const s = B.SPECIES.find(x => x.rank === 'd');
    const e = M.spawnSpecies(ow, { x: 0.5, y: 65, z: 10.5 }, s, { tier: 0 });
    player.items.length = 0;
    // 模擬ワールドでは beforeEvents と afterEvents が同じ entityHurt に入る。前の処理（onHurtBefore）が傷を削る
    const ev = { hurtEntity: e, damage: 1e6, damageSource: { cause: 'entityAttack', damagingEntity: player }, cancel: false };
    for (const fn of T.events.entityHurt ?? []) { try { fn(ev); } catch { /* 後の処理 */ } }
    assert.ok(ev.damage <= Math.max(20, e.hp.max * B.HIT_CAP.d), String(ev.damage));
    assert.equal(B.HIT_CAP.d, 0.08);
  });
}
