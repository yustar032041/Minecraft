// 天喰い v1.5.0：見た目・当たり判定・壊す範囲の大きさがそろっていること、体の真下を掘らないこと
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ROOT = new URL('../addons/tengai/', import.meta.url);
const read = p => JSON.parse(readFileSync(new URL(p, ROOT), 'utf8'));
const src = readFileSync(new URL('BehaviorPack/scripts/giants.js', ROOT), 'utf8');
const GIANT_BODY = Function(`return ${src.match(/GIANT_BODY = Object.freeze\(([\s\S]*?)\);/)[1]}`)();

function extents(geo) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const b of geo.bones) {
    if (b.name.startsWith('tengai_')) continue; // 足した飾りは除く（体の大きさは元の体で測る）
    for (const c of b.cubes ?? []) {
      x0 = Math.min(x0, c.origin[0]); x1 = Math.max(x1, c.origin[0] + c.size[0]);
      y0 = Math.min(y0, c.origin[1]); y1 = Math.max(y1, c.origin[1] + c.size[1]);
    }
  }
  return { w: x1 - x0, h: y1 - y0 };
}

for (const key of ['kame', 'hai', 'uzu', 'uro']) {
  test(`${key}: 当たり判定 = 体の大きさ`, () => {
    const bp = read(`BehaviorPack/entities/kui_${key}.json`)['minecraft:entity'].components;
    const body = GIANT_BODY[key];
    assert.equal(bp['minecraft:collision_box'].width, body.r * 2);
    assert.equal(bp['minecraft:collision_box'].height, body.h);
    assert.equal(bp['minecraft:breathable'].breathes_solids, true, '地面にめり込んでも窒息しない');
    const causes = bp['minecraft:damage_sensor'].triggers.filter(t => t.deals_damage === 'no').map(t => t.cause);
    for (const c of ['suffocation', 'fall', 'fly_into_wall']) assert.ok(causes.includes(c), c);
  });
  test(`${key}: 見た目の幅が当たり判定の 0.7〜2.2 倍`, () => {
    const ce = read(`ResourcePack/entity/kui_${key}.entity.json`)['minecraft:client_entity'].description;
    assert.match(ce.geometry.default, /^geometry\.tengai\.giant_/);
    const geo = read(`ResourcePack/models/entity/tengai_giant_${key}.geo.json`)['minecraft:geometry'][0];
    // scale は "(2.35) * 4.3" や "(query.is_baby ? … : 1.0) * 5.5" の形もある。大人の倍率を取り出す
    const sc = ce.scripts.scale.replace(/query\.is_baby \? \(1 \/ 0\.16\) : 1\.0/, '1.0');
    const scale = Function(`return ${sc}`)();
    const { w, h } = extents(geo);
    const box = GIANT_BODY[key];
    const ratio = (w * scale) / 16 / (box.r * 2);
    assert.ok(ratio > 0.7 && ratio < 2.2, `幅 ${((w * scale) / 16).toFixed(1)} / 判定 ${box.r * 2}`);
    if (key === 'hai' || key === 'uro') assert.ok(Math.abs((h * scale) / 16 - box.h) < box.h * 0.25, `高さ ${((h * scale) / 16).toFixed(1)}`);
  });
}

test('houten: 崩天竜も本物の竜の姿（geometry.dragon・羽ばたき・死の演出つき）', () => {
  const bp = read(`BehaviorPack/entities/kui_houten.json`)['minecraft:entity'].components;
  const box = GIANT_BODY.houten;
  assert.equal(bp['minecraft:collision_box'].width, box.r * 2);
  assert.equal(bp['minecraft:collision_box'].height, box.h);
  const ce = read(`ResourcePack/entity/kui_houten.entity.json`)['minecraft:client_entity'].description;
  assert.equal(ce.geometry.default, 'geometry.dragon');
  assert.equal(ce.scripts.scale, '0.85'); // 翼を含めた竜の幅が当たり判定（幅 10）に収まる大きさ
  for (const a of ['setup', 'jaw_movement', 'neck_head_movement', 'wings_limbs_movement', 'tail_movement']) {
    assert.ok(ce.animations[a], a);
  }
  assert.ok(ce.render_controllers.some(rc => Object.keys(rc)[0].includes('death_pre_pass')), '死の演出');
  assert.ok(ce.textures.default.startsWith('textures/entity/tengai/d_'), '専用の竜の絵');
});

test('天変（v1.3.0）：見えない帯電クリーパーが即時に爆発する。印は出さず、災害級が呼ぶ', () => {
  const cat = read('BehaviorPack/entities/cataclysm.json')['minecraft:entity'];
  assert.equal(cat.description.identifier, 'tengai:cataclysm');
  assert.ok(cat.components['minecraft:is_charged'], '帯電');
  const ex = cat.components['minecraft:explode'];
  assert.equal(ex.power, 9, "威力 9（帯電 6 を上回る。v1.5.0 で下げた）");
  assert.equal(ex.fuse_lit, true);
  assert.ok(ex.fuse_length <= 1, '即時に爆発する');
  assert.equal(cat.components['minecraft:loot'].table, 'loot_tables/entities/empty.json', '落とすものはない');
  const cce = read('ResourcePack/entity/cataclysm.entity.json')['minecraft:client_entity'].description;
  assert.equal(cce.geometry.default, 'geometry.tengai.cataclysm');
  assert.ok(readFileSync(new URL('ResourcePack/textures/entity/tengai/cataclysm.png', ROOT)).length < 200, '姿は見えない（ほぼ透明の絵）');
  const ai = readFileSync(new URL('BehaviorPack/scripts/creature_ai.js', ROOT), 'utf8');
  assert.match(ai, /function cataclysm\(/, '異形の技から呼ぶ');
  assert.match(ai, /createExplosion\(at, 5/, "見えない追撃爆発（v1.5.0 で下げた）");
  assert.match(ai, /'calamity'/, '上級は自動で覚える');
  assert.match(src, /function cataclysmAt\(/, '災害級も呼ぶ');
  assert.match(src, /createExplosion\(at, 5/, "見えない追撃爆発（v1.5.0 で下げた）");
  // 怒ると二波が来る
  assert.match(src, /enraged\) spots\.forEach/, '激昂時は二波');
  // とっておきの災害（帯電クリーパー以外の型）
  for (const fn of ['splitTheEarth', 'meteorBarrage', 'ashSurge', 'theSwallow', 'voidTide']) {
    assert.match(src, new RegExp(`function ${fn}\\(`), fn);
  }
  // 激昂した天喰いの一撃は重い
  assert.match(src, /enraged \? 1\.3 : 1/, '激昂で打撃 1.3 倍');
});

test('災害は体の真下を掘らない（自分で開けた穴で岩盤まで落ちない）', () => {
  const dis = src.slice(src.indexOf('function disaster('), src.indexOf('function titleNear('));
  assert.ok(!/planAbyss\(\s*b\.last/.test(dis), '通った跡に奈落を掘らない');
  assert.ok(!/planSinkhole\(\s*ground/.test(dis), '足もとに陥没を開けない');
  assert.ok(!/planCrater\(\s*ground/.test(dis), '足もとにクレーターを開けない');
  const mv = src.slice(src.indexOf('function moveGiant('), src.indexOf('function strike('));
  assert.match(mv, /b\.level - 1/, '下りは 1 歩 1 ブロックまで');
  assert.match(mv, /footprintGround/, '足あと全体のいちばん高いところに立つ');
});
