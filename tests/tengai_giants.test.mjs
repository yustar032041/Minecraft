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

for (const key of ['kame', 'houten', 'hai', 'uzu', 'uro']) {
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

test('災害は体の真下を掘らない（自分で開けた穴で岩盤まで落ちない）', () => {
  const dis = src.slice(src.indexOf('function disaster('), src.indexOf('function titleNear('));
  assert.ok(!/planAbyss\(\s*b\.last/.test(dis), '通った跡に奈落を掘らない');
  assert.ok(!/planSinkhole\(\s*ground/.test(dis), '足もとに陥没を開けない');
  assert.ok(!/planCrater\(\s*ground/.test(dis), '足もとにクレーターを開けない');
  const mv = src.slice(src.indexOf('function moveGiant('), src.indexOf('function strike('));
  assert.match(mv, /b\.level - 1/, '下りは 1 歩 1 ブロックまで');
  assert.match(mv, /footprintGround/, '足あと全体のいちばん高いところに立つ');
});
