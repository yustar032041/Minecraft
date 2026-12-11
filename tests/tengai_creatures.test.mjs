// 天蓋戦争 v1.0.0：異形（専用 MOB）の表・技の決まりごと・広い守り・大侵攻の数を確かめる。
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import {
  COLORS, PASSIVES, SKILLS, chooseSkill, guardResult, hitTest, outline, poiseDamage, scatter, skillIds, staggerTicks, takenMult, windTicks,
} from '../addons/tengai/BehaviorPack/scripts/core/creature_skills.js';
import {
  BODY_PLANS, CREATURES, CREATURE_BY_ID, GROUP_MATERIAL, LEGACY, MATERIALS, attackOf, creatureEntity, creatureOfEntity, exportCreatures, hpStep,
  pickCreature, poiseOf, validateCreatures,
} from '../addons/tengai/BehaviorPack/scripts/core/creatures.js';
import { KUSABI_RADIUS, SANCTUARY_RADIUS, WARD_BASE, WARD_MAX, addSanctuary, guardAt, wardRadius } from '../addons/tengai/BehaviorPack/scripts/core/guards.js';
import { invasionDue, invasionInterval, invasionPlan } from '../addons/tengai/BehaviorPack/scripts/core/invasion_core.js';

const RP = new URL('../addons/tengai/ResourcePack/', import.meta.url);
const BP = new URL('../addons/tengai/BehaviorPack/', import.meta.url);
const ctx = { o: { x: 0, z: 0 }, f: { x: 0, z: 1 }, aim: { x: 0, z: 6 }, points: [{ x: 5, z: 5 }] };

test('異形の表に食い違いがなく、118 体すべて見た目が違う', () => {
  assert.deepEqual(validateCreatures(), []);
  assert.equal(CREATURES.length, 118);
  assert.equal(new Set(CREATURES.map(c => c.id)).size, 118);
  assert.equal(new Set(CREATURES.map(c => `${c.body}|${c.look}|${c.pal}`)).size, 118);
  for (const c of CREATURES) {
    assert.ok(BODY_PLANS[c.body], c.id);
    assert.ok(skillIds(c.skills).length >= 3, c.id);
    assert.ok(GROUP_MATERIAL[c.group] && MATERIALS[GROUP_MATERIAL[c.group]], c.id);
    if (c.rank === 'c' || c.rank === 'd') assert.ok(skillIds(c.rage).length >= 1, `${c.id} は激昂の技を持つ`);
    for (const p of c.passives) assert.ok(PASSIVES[p], p);
  }
  for (const id of Object.keys(SKILLS)) {
    // calamity（天変呼び）は表には書かず、格 c・d・z が自動で覚える（creature_ai.js）
    if (id === 'calamity') continue;
    assert.ok(CREATURES.some(c => skillIds([...c.skills, ...c.rage]).includes(id)), `${id} を誰かが使う`);
  }
});

test('格・体力・攻撃・体幹の目安', () => {
  assert.equal(creatureEntity('sakasa_ashigaru'), 'tengai:c_sakasa_ashigaru');
  assert.equal(creatureOfEntity('tengai:c_sakasa_ashigaru'), CREATURE_BY_ID.sakasa_ashigaru);
  assert.equal(creatureOfEntity('tengai:han_soldier'), LEGACY['tengai:han_soldier']);
  assert.equal(creatureOfEntity('tengai:b_knight'), undefined);
  assert.equal(hpStep(1, 1), 0);
  assert.equal(hpStep(9, 9), 4);
  const z = CREATURES.find(c => c.rank === 'z'), d = CREATURES.find(c => c.rank === 'd');
  assert.ok(poiseOf(d) > poiseOf(z));
  assert.ok(attackOf(z, 3, 2) > attackOf(z, 1, 0));
  assert.ok(staggerTicks('d') < staggerTicks('z'));
});

test('pickCreature は場所と章を守る', () => {
  for (let i = 0; i < 300; i++) {
    const r = () => (i * 0.6180339) % 1;
    const c = pickCreature({ hab: 'o', chapter: 0 }, r);
    assert.ok(c.hab.includes('o') && c.spawn);
    assert.ok(c.rank !== 'c' && c.rank !== 'd');
    const n = pickCreature({ hab: 'n', chapter: 3, rank: 'z' }, r);
    assert.ok(n.hab.includes('n'));
  }
  assert.ok(CREATURES.filter(c => /^[pki]+$/.test(c.hab)).every(c => !c.spawn));
  const p = pickCreature({ hab: 'p' });
  assert.equal(p, undefined, '天柱の中だけの異形はふつうには出ない');
});

test('技の当たり判定と予兆の印', () => {
  assert.ok(hitTest(SKILLS.slash, ctx, { x: 0, z: 3 }));
  assert.ok(!hitTest(SKILLS.slash, ctx, { x: 0, z: -3 }), '背後には当たらない');
  assert.ok(hitTest(SKILLS.tail_sweep, ctx, { x: 0, z: -3 }), '尾払いは背後');
  assert.ok(hitTest(SKILLS.thrust, ctx, { x: 0.3, z: 5 }));
  assert.ok(!hitTest(SKILLS.thrust, ctx, { x: 2, z: 5 }));
  assert.ok(hitTest(SKILLS.smash, ctx, { x: 0, z: 6 }));
  assert.ok(!hitTest(SKILLS.stomp, ctx, { x: 0, z: 0.5 }), '輪の内側は安全');
  assert.ok(hitTest(SKILLS.stomp, ctx, { x: 0, z: 3 }));
  assert.ok(hitTest(SKILLS.bell, ctx, { x: 0, z: 8.5 }, 2) && !hitTest(SKILLS.bell, ctx, { x: 0, z: 8.5 }, 0), '広がる衝撃波');
  assert.ok(hitTest(SKILLS.cross, ctx, { x: 5, z: 6 }) && !hitTest(SKILLS.cross, ctx, { x: 4, z: 9 }));
  assert.ok(hitTest(SKILLS.artillery, ctx, { x: 5, z: 5.5 }));
  for (const sk of Object.values(SKILLS)) {
    assert.ok(COLORS[sk.color], sk.id);
    assert.ok(sk.wind >= 6 && sk.cd > sk.wind, `${sk.id} は予兆より長い間隔`);
    const pts = outline(sk, ctx, 0, 0.9, 72);
    assert.ok(pts.length <= 72, sk.id);
    if (!['self', 'proj', 'orb', 'calamity'].includes(sk.shape)) assert.ok(pts.length > 0, `${sk.id} の印`);
  }
  const s = scatter(SKILLS.meteor, { x: 0, z: 0 }, () => 0.5);
  assert.equal(s.length, SKILLS.meteor.n);
  assert.deepEqual(s[0], { x: 0, z: 0 });
});

test('技の選び方・盾・弾き・体幹・受ける傷', () => {
  const all = () => true;
  const far = chooseSkill(['slash', 'volley'], { dist: 10, ready: all, rand: () => 0.1 });
  assert.equal(far.id, 'volley');
  assert.equal(chooseSkill(['slash'], { dist: 10, ready: all }), undefined);
  assert.equal(chooseSkill(['slash'], { dist: 2, ready: () => false }), undefined);
  assert.equal(chooseSkill(['heal_allies', 'slash'], { dist: 2, ready: all, hpRatio: 0.3, rand: () => 0.1 }).id, 'heal_allies');
  assert.ok(windTicks(SKILLS.crush, { enraged: true }) < SKILLS.crush.wind);
  assert.ok(windTicks(SKILLS.crush, { enraged: true, berserk: 1 }) >= Math.ceil(SKILLS.crush.wind * 0.55));
  assert.deepEqual(guardResult({ sneak: true, shield: true, facing: 1, since: 3 }), { mult: 0, parry: true, guard: true });
  assert.equal(guardResult({ sneak: true, shield: true, facing: 1, since: 30 }).mult, 0.3);
  assert.equal(guardResult({ sneak: true, shield: true, facing: -1, since: 3 }).guard, false, '背中では受けられない');
  assert.equal(guardResult({ sneak: true, shield: false, facing: 1 }).guard, false);
  assert.equal(poiseDamage(10, { winding: true }), 20);
  assert.ok(takenMult({ staggered: true }) > takenMult({ recovering: true }));
  assert.equal(takenMult({ frontGuard: true }), 0.5);
  assert.ok(takenMult({ frontGuard: true, behind: true }) > 1);
  assert.ok(takenMult({ armored: true, broken: true }) > takenMult({ armored: true }));
});

test('生成物：形・絵・行動定義・落とし物・動き・印の粒がそろっている', () => {
  const data = exportCreatures();
  const anims = JSON.parse(readFileSync(new URL('animations/tengai_creatures.animation.json', RP), 'utf8')).animations;
  for (const c of data.creatures) {
    const id = `c_${c.id}`;
    assert.ok(existsSync(new URL(`entities/${id}.json`, BP)), id);
    assert.ok(existsSync(new URL(`loot_tables/tengai/entities/${id}.json`, BP)), id);
    assert.ok(existsSync(new URL(`entity/${id}.entity.json`, RP)), id);
    assert.ok(existsSync(new URL(`models/entity/tengai_c/${id}.geo.json`, RP)), id);
    assert.ok(existsSync(new URL(`textures/entity/tengai/c/${id}.png`, RP)), id);
    const bp = JSON.parse(readFileSync(new URL(`entities/${id}.json`, BP), 'utf8'))['minecraft:entity'];
    assert.equal(bp.description.identifier, `tengai:${id}`);
    for (let i = 0; i < data.hpSteps.length; i++) assert.ok(bp.events[`tengai:hp_${i}`], `${id} hp_${i}`);
    assert.ok(bp.components['minecraft:type_family'].family.includes('tengai_creature'));
    for (const a of ['idle', 'walk', 'windup', 'strike', 'heavy_windup', 'heavy_strike', 'cast_windup', 'cast_strike', 'stagger', 'roar', 'leap', 'charge', 'shoot']) {
      assert.ok(anims[`animation.tengai.cp.${c.body}.${a}`], `${c.body}.${a}`);
    }
    assert.ok(anims[`animation.tengai.cd.${id}`], id);
  }
  for (const key of Object.keys(MATERIALS)) {
    assert.ok(existsSync(new URL(`items/${key}.json`, BP)), key);
    assert.ok(existsSync(new URL(`textures/items/tengai_${key}.png`, RP)), key);
  }
  for (const [type, c] of Object.entries(LEGACY)) {
    assert.equal(creatureOfEntity(type), c);
    for (const s of skillIds([...c.skills, ...c.rage])) assert.ok(SKILLS[s], `${type} の技 ${s}`);
    assert.ok(anims[`animation.tengai.cp.${c.body}.windup`], `${type} の構え`);
    const ce = JSON.parse(readFileSync(new URL(`entity/${type.split(':')[1]}.entity.json`, RP), 'utf8'))['minecraft:client_entity'].description;
    assert.equal(ce.geometry.default, `geometry.tengai.${c.id}`, `${type} は描き直した形`);
    assert.ok(anims[`animation.tengai.cd.${c.id}`]);
  }
  const mark = JSON.parse(readFileSync(new URL('particles/tengai_mark.json', RP), 'utf8'));
  assert.equal(mark.particle_effect.description.identifier, 'tengai:mark');
  const lang = readFileSync(new URL('texts/ja_JP.lang', RP), 'utf8');
  assert.ok(lang.includes('entity.tengai:c_sakasa_ashigaru.name=逆さ足軽'));
});

test('広い守り：結界石・楔・聖域はいつでも効く', () => {
  const w = { d: 'o', x: 0, z: 0 };
  assert.equal(wardRadius([w], w), WARD_BASE);
  const stack = [w, { d: 'o', x: 2, z: 0 }, { d: 'o', x: 0, z: 2 }, { d: 'o', x: 1, z: 1 }, { d: 'o', x: 2, z: 2 }, { d: 'o', x: 3, z: 3 }];
  assert.equal(wardRadius(stack, w), WARD_MAX, '重ねると広がる（上限あり）');
  assert.equal(wardRadius(stack.slice(0, 2), w), WARD_BASE + 8);
  assert.equal(guardAt('o', 10, 10, { wards: [w] }), 'ward');
  assert.equal(guardAt('o', 33, 0, { wards: [w] }), undefined, '結界石 1 つは半径 32');
  assert.equal(guardAt('n', 0, 0, { wards: [w] }), undefined, '別の次元');
  const k = { state: 'intact', dimId: 'o', x: 100, z: 0 };
  assert.equal(guardAt('o', 100 + KUSABI_RADIUS - 1, 0, { kusabi: [k] }), 'kusabi');
  assert.equal(guardAt('o', 100, 0, { kusabi: [{ ...k, state: 'broken' }] }), undefined, '砕けた楔は守らない');
  assert.equal(guardAt('o', 0, SANCTUARY_RADIUS - 1, { sanctuaries: [{ d: 'o', x: 0, z: 0 }] }), 'sanctuary');
  let list = [];
  for (let i = 0; i < 40; i++) list = addSanctuary(list, { d: 'o', x: i * 100, z: 0 });
  assert.equal(list.length, 32);
  assert.equal(addSanctuary(list, { d: 'o', x: 3900, z: 5 }).length, 32, '同じ場所はまとめる');
});

test('大侵攻：章が進むほど間隔が短く、軍勢が大きい', () => {
  assert.equal(invasionInterval(0), Infinity);
  assert.ok(invasionInterval(3) < invasionInterval(1));
  assert.equal(invasionDue({ day: 10, lastDay: 9, chapter: 1 }), false);
  assert.equal(invasionDue({ day: 13, lastDay: 9, chapter: 1 }), true);
  assert.equal(invasionDue({ day: 10, chapter: 0 }), false);
  const a = invasionPlan({ chapter: 1 }), b = invasionPlan({ chapter: 3, cycle: 2, players: 3 });
  assert.ok(b.size > a.size && b.waves > a.waves && b.captains >= a.captains);
  assert.ok(b.waves <= 5 && b.captains <= 3);
});

test('火力は大きく下げられ、ボスはさらに弱い。分け身と召喚には上限がある（v1.7.0）', () => {
  const z = CREATURES.find(c => c.rank === 'z');
  assert.ok(attackOf(z, 1, 0) <= z.atk * 0.4, '雑兵は基本の 4 割以下');
  assert.ok(attackOf(z, 5, 3) < z.atk * 1.2, '周期・章が進んでもばけものにならない');
  const fake = rank => attackOf({ atk: 10, rank }, 1, 0);
  assert.ok(fake('c') < fake('z') && fake('d') < fake('c'), 'ボス（将・災厄）は雑兵より大きく下げた');
  assert.ok(fake('d') <= 10 * 0.25, '災厄は基本の 2.5 割以下');
  const ai = readFileSync(new URL('../addons/tengai/BehaviorPack/scripts/creature_ai.js', import.meta.url), 'utf8');
  assert.match(ai, /!isClone && own \+ i < 2/, '分け身はまわりに 2 体まで');
  assert.match(ai, /e\.hasTag\('tengai_clone'\)\) return/, '分け身は召喚しない');
  assert.match(ai, /near >= 4/, '呼ぶのは 4 体まで');
  assert.match(ai, /!owner && !clone \? \['calamity'\]/, '分け身は天変を覚えない');
  const main = readFileSync(new URL('../addons/tengai/BehaviorPack/scripts/main.js', import.meta.url), 'utf8');
  assert.match(main, /giveBook\(player, !initialSpawn\)/, 'リスポーンでも本を渡し直す');
});
