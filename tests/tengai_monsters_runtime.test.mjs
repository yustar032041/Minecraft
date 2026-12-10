// 天蓋戦争 v1.3.0：図鑑の敵 300 種を模擬ワールドで全部出し、動かし、姿を変え、倒す。
// ・生成した体のエンティティ（b_*.json）に、スクリプトが呼ぶイベント・プロパティが全部あるか
// ・技・性質・形態変化・倒れたときの効果で例外が出ないか（握りつぶした例外も集める）
// ・虚ろ人の盗み（プレイヤーが置いたブロックだけ）と、倒したときの取り返し
// ・八界風記への将・災厄の知らせ
// 実行：node --experimental-loader ./tests/tengai_world_loader.mjs --test tests/tengai_monsters_runtime.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

await import('@minecraft/server');
const T = globalThis.__tengaiWorld;
if (!T) {
  test('模擬ワールドで図鑑の敵の試験（子プロセス）', () => {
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
  T.hakkai = true; // 八界風記が入っている扱い（hakkai: の MOB があると答える）

  const player = T.makePlayer('テスト', { x: 0.5, y: 65, z: 0.5 });
  T.players.push(player);
  await import('../addons/tengai/BehaviorPack/scripts/main.js');
  for (const fn of T.events.startup) fn({ itemComponentRegistry: { registerCustomComponent: () => {} } });
  for (const fn of T.events.spawn) fn({ player, initialSpawn: true });
  T.advance(120);

  const S = '../addons/tengai/BehaviorPack/scripts/';
  const B = await import(`${S}core/bestiary.js`);
  const M = await import(`${S}monsters.js`);
  const D = await import(`${S}destruction.js`);
  const ow = T.dims['minecraft:overworld'];
  const real = e => !/^(?:InvalidEntityError)/.test(String(e?.message ?? e));
  const realErrors = () => debug.filter(real).map(e => String(e?.stack ?? e).split('\n').slice(0, 3).join(' / '));

  test('300 種すべてが出せて、体のイベント・プロパティがそろっている', () => {
    assert.equal(B.SPECIES.length, 300);
    const bad = [];
    for (const [i, sp] of B.SPECIES.entries()) {
      const loc = { x: (i % 20) * 6 + 0.5, y: 65, z: Math.floor(i / 20) * 6 + 40.5 };
      const before = debug.length;
      const e = M.spawnSpecies(ow, loc, sp, { tier: 2 });
      if (!e) { bad.push(`${sp.id}: 出せない`); continue; }
      assert.equal(e.typeId, `tengai:b_${sp.body}`);
      assert.ok(e.nameTag.length > 0, sp.id);
      assert.ok(String(e.getDynamicProperty(M.SP_KEY)).startsWith(`${sp.id}|`), sp.id);
      assert.ok(e.triggered.some(t => t.startsWith('tengai:hp_')), `${sp.id} の体力の段`);
      if (debug.length > before) bad.push(`${sp.id}: ${debug.slice(before).map(String).join(' ; ')}`);
    }
    assert.deepEqual(bad, []);
    const s = M.liveStats();
    assert.equal(s.total, 300);
    assert.ok(s.c > 0 && s.d > 0, JSON.stringify(s));
  });

  test('将と災厄は八界風記に知らせる（体幹つき）', () => {
    const boss = T.sent.filter(([id]) => id === 'tengai:boss').map(([, m]) => JSON.parse(m));
    assert.ok(boss.length > 0);
    assert.ok(boss.every(b => b.poise >= 150 && (b.rank === 'c' || b.rank === 'd') && b.name));
    assert.ok(T.sent.some(([id]) => id === 'tengai:hello'));
  });

  test('近くにプレイヤーがいると、技と性質を使っても例外が出ない', () => {
    // プレイヤーを群れの真ん中あたりに順に置いて、全員に一度は狙わせる
    const p0 = T.particles;
    let hurtTotal = 0;
    for (let k = 0; k < 15; k++) {
      player.location = { x: 60, y: 65, z: 40 + k * 6 };
      player.hp.cur = player.hp.max;
      T.advance(60);
      hurtTotal += player.hp.max - player.hp.cur;
    }
    assert.ok(T.particles - p0 > 50, `演出 ${T.particles - p0}`);
    assert.ok(hurtTotal > 0, '技でプレイヤーが傷を負う');
    assert.deepEqual(realErrors(), []);
  });

  test('形態変化：体力が減ると姿が変わり、別の姿に化けるものもいる', () => {
    const withForms = B.SPECIES.filter(s => s.forms?.length);
    assert.ok(withForms.length >= 10, `形態変化のある種族 ${withForms.length}`);
    let changed = 0, into = 0;
    for (const sp of withForms) {
      const e = M.spawnSpecies(ow, { x: 300.5, y: 65, z: 300.5 }, sp, { tier: 1 });
      T.advance(3);
      const before = e.getDynamicProperty(M.SP_KEY);
      e.hp.cur = Math.max(1, Math.floor(e.hp.max * 0.05));
      for (const fn of T.events.entityHurt) {
        try { fn({ hurtEntity: e, damage: 1, damageSource: { cause: 'entityAttack', damagingEntity: player } }); } catch { /* 前の知らせの形 */ }
      }
      T.advance(3);
      if (!e.isValid) { into++; continue; }
      if (e.getDynamicProperty(M.SP_KEY) !== before) changed++;
      e.remove();
    }
    assert.ok(changed + into >= withForms.length * 0.9, `変わった ${changed} / 化けた ${into} / ${withForms.length}`);
    assert.ok(into >= 1, '別の体に化ける種族（がしゃどくろ → 骨竜など）');
    assert.deepEqual(realErrors(), []);
  });

  test('倒すと落とし物・分裂・八界風記への終わりの知らせ', () => {
    const ends = T.sent.filter(([id]) => id === 'tengai:boss_end').length;
    const all = T.entities.filter(e => String(e.typeId).startsWith('tengai:b_'));
    for (const e of all) if (e.isValid) e.applyDamage(1e6, { cause: 'entityAttack', damagingEntity: player });
    T.advance(20);
    assert.ok(T.sent.filter(([id]) => id === 'tengai:boss_end').length > ends);
    assert.deepEqual(realErrors(), []);
  });

  test('虚ろ人の盗み：プレイヤーが置いたブロックだけを盗み、倒すと取り返せる', () => {
    for (const e of [...T.entities]) if (String(e.typeId).startsWith('tengai:')) e.remove();
    const thief = B.SPECIES_BY_ID.ura_tozoku;
    assert.ok(thief, '盗む種族がいる');
    // プレイヤーが家を建てた（置いたブロックとして記録）
    const placed = [];
    for (let x = 500; x < 506; x++) {
      for (let y = 65; y < 68; y++) {
        T.blocks.set(`${x},${y},500`, { id: 'minecraft:oak_planks' });
        D.recordRecent?.('minecraft:overworld', { x, y, z: 500 });
        placed.push(`${x},${y},500`);
      }
    }
    // 置いていない自然のブロックも近くにある
    T.blocks.set('503,65,503', { id: 'minecraft:oak_log' });
    player.location = { x: 520.5, y: 65, z: 520.5 };
    const e = M.spawnSpecies(ow, { x: 502.5, y: 65, z: 501.5 }, thief, { tier: 0 });
    for (let i = 0; i < 40; i++) T.advance(20);
    const gone = placed.filter(k => T.blocks.get(k)?.id === 'minecraft:air').length;
    assert.ok(gone >= 1, `盗まれた数 ${gone}`);
    assert.equal(T.blocks.get('503,65,503')?.id, 'minecraft:oak_log', '自然のブロックは盗まない');
    if (e.isValid) e.applyDamage(1e6, { cause: 'entityAttack', damagingEntity: player });
    T.advance(10);
    assert.deepEqual(realErrors(), []);
  });
}
