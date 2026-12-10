// 天蓋戦争 M2〜M9：模擬ワールドで、物語の始まりから結末・次の周期までを通しで試す。
// 実行：node --experimental-loader ./tests/tengai_world_loader.mjs --test tests/tengai_war_runtime.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

await import('@minecraft/server');
const T = globalThis.__tengaiWorld;
if (!T) {
  test('模擬ワールドで戦争の通しの試験（子プロセス）', () => {
    const loader = fileURLToPath(new URL('./tengai_world_loader.mjs', import.meta.url));
    const r = spawnSync(process.execPath, ['--no-warnings', '--experimental-loader', loader, '--test', fileURLToPath(import.meta.url)],
      { encoding: 'utf8', timeout: 600000 });
    assert.equal(r.status, 0, (r.stdout ?? '') + (r.stderr ?? ''));
  });
} else {
  await run();
}

async function run() {
  const VANILLA = new Set(fs.readFileSync(new URL('./schemas/bedrock/vanilla_block_ids_1.26.60.txt', import.meta.url), 'utf8').split(/\s+/).filter(Boolean));
  const CUSTOM = new Set(fs.readdirSync(new URL('../addons/tengai/BehaviorPack/blocks/', import.meta.url)).map(f => `tengai:${f.replace('.json', '')}`));

  // 平らな世界：草64、土60〜63、石〜59。ネザーは床30、天井120。エンドは島の床60
  T.terrain = (x, y) => (y <= 59 ? { id: 'minecraft:stone' } : y <= 63 ? { id: 'minecraft:dirt' } : y === 64 ? { id: 'minecraft:grass_block' } : { id: 'minecraft:air' });
  T.terrainFor['minecraft:nether'] = (x, y) => ({ id: y <= 30 || y >= 120 ? 'minecraft:netherrack' : 'minecraft:air' });
  T.terrainFor['minecraft:the_end'] = (x, y, z) => ({ id: y <= 60 && Math.hypot(x, z) < 220 ? 'minecraft:end_stone' : 'minecraft:air' });
  T.loaded = () => true;

  const player = T.makePlayer('テスト', { x: 0.5, y: 65, z: 0.5 });
  T.players.push(player);
  const components = {};
  await import('../addons/tengai/BehaviorPack/scripts/main.js');
  for (const fn of T.events.startup) fn({ itemComponentRegistry: { registerCustomComponent: (id, c) => { components[id] = c; } } });
  for (const fn of T.events.spawn) fn({ player, initialSpawn: true });

  const S = '../addons/tengai/BehaviorPack/scripts/';
  const store = await import(`${S}store.js`);
  const { breakKusabi } = await import(`${S}kusabi.js`);
  const { wakeGiant } = await import(`${S}giants.js`);
  const { addSkull } = await import(`${S}pillar_gods.js`);
  const { regionAt, totals, updateRegion } = await import(`${S}world_change.js`);
  const nether = await import(`${S}nether.js`);
  const island = await import(`${S}island.js`);
  const { statusText, openMenu } = await import(`${S}menu.js`);
  const { chronicleList } = await import(`${S}chronicle.js`);
  const ui = await import('./stubs/edition_server_ui.mjs');

  const script = id => { for (const fn of T.events.script) fn({ id, sourceEntity: player }); };
  const ents = (type, dimId = 'minecraft:overworld') => T.entities.filter(e => e.typeId === type && e.dimension.id === dimId);
  const fam = f => T.entities.filter(e => e.families.has(f));
  function idle(max = 6000) {
    for (let i = 0; i < max; i += 20) {
      T.advance(20, 400000);
      if (!T.jobs.length && i > 60) break;
    }
  }
  const at = (x, y, z, pre = '') => T.blocks.get(`${pre}${x},${y},${z}`)?.id;
  const msgs = re => player.messages.some(m => re.test(m));
  const clearMobs = () => { for (const e of [...T.entities]) e.remove(); };

  test('物語が始まると、楔がプレイヤーのまわりに配置し直される', () => {
    T.advance(60);
    script('tengai:start');
    const w = store.getWorld();
    assert.equal(store.getStory().started, true);
    assert.equal(w.kusabi.length, 7);
    assert.deepEqual(w.kusabi.map(k => k.dim), ['o', 'o', 'o', 'o', 'n', 'n', 'e']);
    for (const k of w.kusabi.filter(x => x.dim === 'o')) {
      const d = Math.hypot(k.x, k.z);
      assert.ok(d >= 400 && d <= 800, `楔の距離 ${d}`);
    }
    assert.ok(player.titles.some(([t]) => t.includes('天が裂ける')));
  });

  test('地域に入ると地名が出て、霧は表の連合', () => {
    T.advance(80);
    assert.ok(msgs(/^§8\[.+\]§r §b表の連合/));
    assert.ok(player.fogSettings.stack.some(f => f.id === 'tengai:fog_omote'));
  });

  test('楔に近づくと遺跡が建ち、楔のブロックが置かれる', () => {
    const k = store.getWorld().kusabi[0];
    player.location = { x: k.x + 20.5, y: 65, z: k.z + 0.5 };
    T.advance(120);
    idle();
    const k2 = store.getWorld().kusabi[0];
    assert.equal(k2.built, true);
    assert.equal(k2.y, 66);
    assert.equal(at(k.x, 66, k.z), 'tengai:kusabi');
    assert.ok(msgs(/楔「.+」§rの遺跡/));
  });

  test('島が落ちてくる：予兆 → 見た目のエンティティが落ちる → 着地して地形になり、反転軍が湧く', () => {
    player.location = { x: 0.5, y: 65, z: 0.5 };
    clearMobs();
    const han0 = regionAt('minecraft:overworld', 12, 0).region.h;
    script('tengai:island');
    assert.ok(player.titles.some(([t]) => t.includes('空が落ちてくる')));
    T.particleIds.clear();
    // v1.5.1：予兆は火の柱ではなく、裏界の地面のかけら（小さな隕石）が先に降ってくる
    T.advance(110, 400000);
    const shards = ents('tengai:falling_block');
    assert.ok(shards.length >= 1, `先に降るかけら ${shards.length}`);
    assert.ok(shards.every(e => e.getProperty('tengai:size') <= 2), 'かけらは小さい');
    T.advance(90, 400000);
    const falling = ents('tengai:falling_block');
    assert.ok(falling.length >= 20, `落ちる立方体 ${falling.length}`);
    for (const e of falling) {
      assert.ok(e.getProperty('tengai:look') >= 0 && e.getProperty('tengai:look') <= 63);
      assert.ok(e.getProperty('tengai:size') >= 1);
    }
    const y0 = falling[0].location.y;
    T.advance(30, 400000);
    assert.ok(falling[0].location.y < y0, 'だんだん落ちる');
    T.advance(80, 400000);
    idle();
    assert.equal(ents('tengai:falling_block').length, 0, '着地したら見た目のエンティティは消える');
    // 消えない粒（燃える者に付ける炎など）を空に出さない
    for (const id of ['minecraft:mobflame_emitter', 'minecraft:evoker_spell']) assert.ok(!T.particleIds.has(id), `消えない粒 ${id}`);
    assert.ok(T.particleIds.has('minecraft:campfire_tall_smoke_particle'), '煙の尾');
    let core = 0, soul = 0;
    for (const [k, v] of T.blocks) {
      if (k.includes(':')) continue;
      if (v.id === 'tengai:rift_core') core++;
      if (v.id === 'minecraft:soul_soil' || v.id === 'minecraft:deepslate') soul++;
    }
    assert.equal(core, 1, '裂け目の核');
    assert.ok(soul > 20, `裏の色の地形 ${soul}`);
    assert.ok(fam('tengai_han').length >= 3, `反転軍 ${fam('tengai_han').length}`);
    assert.ok(regionAt('minecraft:overworld', 12, 0).region.h > han0);
    assert.equal(store.getWorld().islands, 1);
  });

  test('倒した反転軍は地域の綱引きに反映される', () => {
    const e = fam('tengai_han')[0];
    const before = regionAt('minecraft:overworld', e.location.x, e.location.z).region.h;
    e.applyDamage(999, { cause: 'entityAttack', damagingEntity: player });
    assert.ok(regionAt('minecraft:overworld', e.location.x, e.location.z).region.h < before);
  });

  test('第一章：夜に狙われる楔が告げられ、近くで守り抜くと表に傾く', () => {
    clearMobs();
    script('tengai:chapter');
    assert.equal(store.getStory().chapter, 1);
    const k = store.getWorld().kusabi[0];
    player.location = { x: k.x + 5.5, y: 67, z: k.z + 0.5 };
    T.time = 13100;
    T.day = 5;
    T.advance(200);
    assert.equal(store.getWorld().siegeTarget, k.id);
    assert.ok(msgs(/今夜、反転軍は楔/));
    T.time = 15000;
    T.advance(1400);
    assert.ok(fam('tengai_han').length > 0, '兵が押し寄せる');
    T.time = 23100;
    T.advance(200);
    assert.equal(store.getWorld().siegeTarget, -1);
    assert.ok(msgs(/を守り抜いた/));
    assert.equal(store.getWorld().kusabi[0].hp, 100);
  });

  test('だれも守らないと削られ、砕けると天柱が生えて、柱核を壊すと崩れる', () => {
    clearMobs();
    player.location = { x: 0.5, y: 65, z: 0.5 }; // どの楔からも遠い
    T.time = 13100;
    T.day = 6;
    T.advance(200);
    const w = store.getWorld();
    const target = w.kusabi.find(k => k.id === w.siegeTarget);
    assert.ok(target);
    T.time = 23100;
    T.advance(200);
    assert.ok(store.getWorld().kusabi.find(k => k.id === target.id).hp < 100);
    const k0 = store.getWorld().kusabi[0];
    player.location = { x: k0.x + 40.5, y: 65, z: k0.z + 30.5 };
    breakKusabi(k0.id);
    assert.equal(store.getWorld().kusabi[0].state, 'broken');
    T.advance(240);
    idle(12000);
    const p = (store.getWorld().pillars ?? []).find(x => x.built && !x.broken);
    assert.ok(p, '天柱');
    assert.equal(at(p.core.x, p.core.y, p.core.z), 'tengai:pillar_core');
    assert.ok(ents('tengai:pillar_guardian').length === 1, '守護者');
    for (const fn of T.events.playerBreakBlock) fn({ block: { location: p.core }, brokenBlockPermutation: { type: { id: 'tengai:pillar_core' } }, dimension: T.dims['minecraft:overworld'], player });
    idle(12000);
    assert.equal((store.getWorld().pillars ?? []).find(x => x.x === p.x && x.z === p.z).broken, true);
    assert.equal(at(p.x, 100, p.z), 'minecraft:air');
    assert.ok(chronicleList().some(l => l.includes('天柱が崩された')));
  });

  test('天喰い：目覚めると歩いて地形を壊し、倒すと記録される', () => {
    clearMobs();
    player.location = { x: 0.5, y: 65, z: 0.5 };
    assert.equal(wakeGiant('kame', player.location), true);
    const g = ents('tengai:kui_kame')[0];
    assert.ok(g);
    const start = { ...g.location };
    T.advance(300, 400000);
    idle();
    assert.ok(Math.hypot(g.location.x - start.x, g.location.z - start.z) > 3, '歩く');
    let craters = 0;
    for (let x = -120; x <= 120; x += 2) for (let z = -120; z <= 120; z += 2) if (at(x, 64, z) === 'minecraft:air') craters++;
    assert.ok(craters > 5, `足あと ${craters}`);
    g.applyDamage(99999, { cause: 'entityAttack', damagingEntity: player });
    assert.equal(store.getWorld().giants.find(x => x.type === 'kame').state, 'dead');
    assert.ok(chronicleList().some(l => l.includes('地鳴りの大亀」が倒された')));
  });

  test('印：アイテムを使うと覚え、攻撃した相手が燃える', () => {
    clearMobs();
    const item = { typeId: 'tengai:sigil_hai', amount: 1 };
    player.items.length = 0;
    player.items.push(item);
    components['tengai:use'].onUse({ source: player, itemStack: item });
    T.advance(2);
    assert.ok(msgs(/灰の巨人の核の印」を覚えた/));
    assert.ok(!player.items.some(i => i?.typeId === 'tengai:sigil_hai'), '使った印は減る（戦功のご褒美が入っていることがあるので、印そのものを見る）');
    const e = T.dims['minecraft:overworld'].spawnEntity('tengai:han_soldier', { x: 3, y: 65, z: 0 });
    e.applyDamage(2, { cause: 'entityAttack', damagingEntity: player });
    assert.ok(e.fire > 0);
  });

  test('ウィザーの首を表の連合が3つそろえると、味方の「楔の刃」が目覚める', () => {
    addSkull('omote'); addSkull('omote'); addSkull('omote', 1, player);
    assert.equal(store.getWorld().witherForm, 'blade');
    const w = ents('tengai:wither_form')[0];
    assert.ok(w);
    assert.ok(w.triggered.includes('tengai:form_0'));
    assert.ok(w.families.has('tengai_omote'));
    // 刃はプレイヤーのそばを飛ぶので、プレイヤーの近くの敵を撃つ
    const foe = T.dims['minecraft:overworld'].spawnEntity('tengai:han_soldier', { x: player.location.x + 4, y: player.location.y, z: player.location.z });
    T.advance(200);
    assert.ok(foe.hp.cur < foe.hp.max || !foe.valid, '刃が敵を撃つ');
  });

  test('第三章：番竜が付き、エンドに逆さ城が建ち、主を倒すと結末と次の周期', () => {
    clearMobs();
    script('tengai:chapter');
    script('tengai:chapter');
    assert.equal(store.getStory().chapter, 3);
    T.advance(20);
    assert.ok(store.getWorld().dragon);
    player.dimension = T.dims['minecraft:the_end'];
    player.location = { x: 0.5, y: 61, z: 30.5 };
    T.advance(120);
    idle(20000);
    const c = store.getWorld().castle;
    assert.equal(c?.built, true);
    player.location = { x: c.throne.x + 3.5, y: c.throne.y, z: c.throne.z };
    T.advance(60);
    const boss = ents('tengai:ura_tenno', 'minecraft:the_end')[0];
    assert.ok(boss, '裏天王');
    const cycle = store.getStory().cycle;
    boss.applyDamage(999999, { cause: 'entityAttack', damagingEntity: player });
    T.advance(100);
    assert.equal(store.getStory().cycle, cycle + 1);
    assert.equal(store.getStory().chapter, 0);
    assert.equal(store.getWorld().kusabi.length, 9, '楔は9本に増える');
    assert.ok(player.titles.some(([t]) => t.includes('結末')));
    assert.ok(store.getWorld().oldGiants !== undefined);
  });

  test('天蓋の書：状況と各ページが開ける', async () => {
    player.dimension = T.dims['minecraft:overworld'];
    player.location = { x: 0.5, y: 65, z: 0.5 };
    const text = statusText(player);
    assert.match(text, /世界の勢力/);
    assert.match(text, /いる地域/);
    for (const sel of [0, 1, 2, 3, 4, 5, 6, 7]) {
      ui.answers.push(sel);
      await openMenu(player);
    }
    assert.ok(ui.shown.some(f => f.title === '楔と災厄' && /白鷺|黒鉄|朱雀|青嵐|月影|鳴神|霜月|天狼|琥珀|紫苑|若葉|暁/.test(f.body)));
    assert.ok(ui.shown.some(f => f.title === '年代記' && f.body.includes('周期')));
    const t = totals();
    assert.ok(Math.abs(t.omote + t.han + t.kui - 1) < 1e-6);
  });

  // Math.random を一時的に固定して、確率で起きることを確実に起こす
  function withRandom(v, fn) {
    const orig = Math.random;
    Math.random = () => v;
    try { return fn(); } finally { Math.random = orig; }
  }
  const N = 'minecraft:nether', O = 'minecraft:overworld';
  const setRegion = (dimId, x, z, patch) => {
    const { key, region } = regionAt(dimId, x, z);
    updateRegion(key, { ...region, ...patch });
  };

  test('ネザーゲートを通ると場所が覚えられ、夜にそのゲートから反転軍が出てくる', () => {
    clearMobs();
    if (store.getStory().chapter < 1) script('tengai:chapter');
    const fire = (from, fl, to, tl) => { for (const fn of T.events.playerDimensionChange ?? []) fn({ player, fromDimension: T.dims[from], fromLocation: fl, toDimension: T.dims[to], toLocation: tl }); };
    fire(O, { x: 30.5, y: 65, z: 10.5 }, N, { x: 4.5, y: 31, z: 1.5 });
    fire(N, { x: 4.5, y: 31, z: 1.5 }, O, { x: 30.5, y: 65, z: 10.5 });
    const ps = nether.portals();
    assert.equal(ps.filter(p => p.d === 'o').length, 1, '地上のゲートは同じ場所なら1つ');
    assert.equal(ps.filter(p => p.d === 'n').length, 1);
    player.dimension = T.dims[O];
    player.location = { x: 0.5, y: 65, z: 0.5 };
    T.time = 14000; T.day += 1;
    withRandom(0.1, () => T.advance(200));
    const han = fam('tengai_han').filter(e => Math.hypot(e.location.x - 30, e.location.z - 10) < 20);
    assert.ok(han.length >= 1, `ゲートから出た反転軍 ${han.length}`);
    assert.ok(msgs(/ネザーゲートから反転軍/));
    T.time = 1000;
  });

  test('ネザー：ピグリンの傭兵が現れ、雇わずにいると反転軍が強い地域では裏に付く。金で雇い直せる', () => {
    clearMobs();
    player.dimension = T.dims[N];
    player.location = { x: 0.5, y: 31, z: 0.5 };
    setRegion(N, 0, 0, { o: 50, h: 900, k: 50 });
    withRandom(0.1, () => T.advance(20 * 45));
    const merc = ents('tengai:piglin_merc', N)[0];
    assert.ok(merc, '傭兵が現れる');
    assert.ok(merc.families.has('tengai_neutral'));
    T.advance(20 * 45 * 3);
    assert.ok(merc.triggered.includes('tengai:turn_han'));
    assert.ok(merc.families.has('tengai_han') && !merc.families.has('tengai_neutral'), [...merc.families].join());
    assert.ok(msgs(/反転軍に付いた/));
    merc.triggerEvent('tengai:hired');
    assert.ok(merc.families.has('tengai_omote') && !merc.families.has('tengai_han'), '雇うと表に戻る');
  });

  test('ネザー：反転軍が強い地域は凍獄に裏返る（溶岩→青氷、ネザーラック→魂の土）', () => {
    T.blocks.set('n:3,30,3', { id: 'minecraft:lava' });
    withRandom(0.1, () => T.advance(20 * 180));
    idle(4000);
    assert.ok(msgs(/凍りつき/));
    let soul = 0;
    for (const [k, v] of T.blocks) if (k.startsWith('n:') && v.id === 'minecraft:soul_soil') soul++;
    assert.ok(soul > 5, `魂の土 ${soul}`);
  });

  test('地上：天喰いが強い地域では、ゲートのまわりからネザー化が広がる', () => {
    player.dimension = T.dims[O];
    player.location = { x: 0.5, y: 65, z: 0.5 };
    setRegion(O, 30, 10, { o: 50, h: 50, k: 900 });
    withRandom(0.9, () => T.advance(20 * 180));
    idle(4000);
    let nr = 0;
    for (const [k, v] of T.blocks) {
      const [x, , z] = k.split(',').map(Number);
      if (!k.includes(':') && ['minecraft:netherrack', 'minecraft:magma', 'minecraft:crimson_nylium'].includes(v.id) && Math.hypot(x - 30, z - 10) < 10) nr++;
    }
    assert.ok(nr > 5, `ネザー化したブロック ${nr}`);
    assert.ok(nether.portals().find(p => p.d === 'o').spread >= 1);
    setRegion(O, 30, 10, { o: 900, h: 50, k: 50 });
  });

  test('天地合一のあとの周期：夜の脅威は空からではなく、地の底から底界がせり上がる', () => {
    clearMobs();
    store.saveWorld({ ...store.getWorld(), threat: 'union' });
    assert.equal(island.nightThreat({ x: -60.5, z: 0.5 }), true);
    assert.ok(player.titles.some(([t]) => t.includes('地の底')));
    assert.equal(ents('tengai:falling_block').length, 0, '島は落ちてこない');
    T.advance(160);
    idle(8000);
    T.advance(40);
    let deep = 0, hill = 0;
    for (const [k, v] of T.blocks) {
      if (k.includes(':')) continue;
      const [x, y] = k.split(',').map(Number);
      if (Math.abs(x + 60) > 30) continue;
      if (/sculk|deepslate/.test(v.id)) deep++;
      if (y > 64 && v.id !== 'minecraft:air') hill++;
    }
    assert.ok(deep > 50, `底界のブロック ${deep}`);
    assert.ok(hill > 50, `盛り上がった丘 ${hill}`);
    assert.ok([...T.blocks.values()].some(v => v.id === 'tengai:rift_core'));
    assert.ok(fam('tengai_han').length >= 1, '底界から反転軍が出る');
    store.saveWorld({ ...store.getWorld(), threat: 'none' });
  });

  test('置いたブロックはすべて正しい名前で、スクリプトのエラーもない', () => {
    const bad = new Set();
    for (const [, v] of T.blocks) if (!VANILLA.has(v.id) && !CUSTOM.has(v.id)) bad.add(v.id);
    assert.deepEqual([...bad], []);
    assert.deepEqual(T.errors.map(e => String(e?.stack ?? e)), []);
  });
}
