// v1.1.0：守りの計算の試験。結界石・大結界の柱・天守の要石・縄張り図・戦功と癖・寝返り。ゲームは起動しない。
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GREAT_WARD_RADIUS, KEYSTONE_RADIUS, MAX_TERRITORIES_TOTAL, MAX_WARDS, TERRITORY_MAX_SIDE, WARD_BASE, WARD_KINDS,
  addSanctuary, addTerritoryTo, addWardTo, deflectByWards, guardAt, inTerritory, makeTerritory, territoryCap, territorySize, wardRadius,
} from '../addons/tengai/BehaviorPack/scripts/core/guards.js';
import {
  HAKKAI_TAG, allyCap, canYield, chronicleReward, combinedRank, isHakkaiBoss, killMerit, meiRank, meiRankOfItem, meritRank, meritToNext,
  quirkAttack, quirkCaptains, quirkDropBonus, quirkInvasionStretch, quirkOf, quirkPoise, quirkRankShift, quirkSpawn, tagRank,
} from '../addons/tengai/BehaviorPack/scripts/core/merit.js';

const ward = (x, z, t, d = 'o') => ({ d, x, y: 64, z, ...(t ? { t } : {}) });

test('結界石：ひとつで 32、そばに置くと 8 ずつ伸びて最大 64', () => {
  const one = [ward(0, 0)];
  assert.equal(wardRadius(one, one[0]), WARD_BASE);
  const many = [ward(0, 0), ward(4, 0), ward(8, 0), ward(12, 0)];
  assert.equal(wardRadius(many, many[0]), WARD_BASE + 8 * 2, '8 ブロック以内は 3 つ');
  const crowd = Array.from({ length: 5 }, (_, i) => ward(i, 0));
  assert.equal(wardRadius(crowd, crowd[0]), 64, '5 つで最大');
  const far = [ward(0, 0), ward(100, 100)];
  assert.equal(wardRadius(far, far[0]), WARD_BASE);
});

test('大結界の柱と天守の要石：半径は決まっていて、島をそらす', () => {
  assert.equal(WARD_KINDS.great.radius, GREAT_WARD_RADIUS);
  assert.equal(WARD_KINDS.key.radius, KEYSTONE_RADIUS);
  const big = [ward(0, 0, 'great')];
  assert.equal(wardRadius(big, big[0]), GREAT_WARD_RADIUS);
  const out = deflectByWards(big, 'o', { x: 10, z: 0 }, 8);
  assert.ok(out, '守りにかかったらそらす');
  assert.ok(Math.hypot(out.x, out.z) >= GREAT_WARD_RADIUS + 8);
  assert.equal(deflectByWards([ward(500, 500, 'key')], 'o', { x: 10, z: 0 }, 8), undefined);
});

test('守りは高さを見ない（上下無制限）', () => {
  const lists = { wards: [ward(0, 0, 'great')], kusabi: [{ dimId: 'o', x: 500, z: 500, state: 'intact' }], sanctuaries: [addSanctuary([], { d: 'o', x: 900, y: 20, z: 900 })[0]] };
  for (const y of [-64, 0, 64, 320, 1000]) {
    assert.equal(guardAt('o', 10, 0, lists), 'great', `y=${y} でも柱の守りは効く`);
    assert.equal(guardAt('o', 500, 510, lists), 'kusabi');
    assert.equal(guardAt('o', 908, 900, lists), 'sanctuary');
  }
  assert.equal(guardAt('o', 200, 200, lists), undefined);
});

test('縄張り図：2 つの角から長方形を作り、大きさと入るかを確かめる', () => {
  const r = makeTerritory('o', { d: 'o', x: 100, z: 200 }, { d: 'o', x: 50, z: 120 }, 'a', 'Aさん', 'わが家');
  assert.ok(r.ok);
  assert.deepEqual(r.t, { d: 'o', x1: 50, z1: 120, x2: 100, z2: 200, owner: 'a', on: 'Aさん', name: 'わが家' });
  assert.deepEqual(territorySize(r.t), { w: 51, l: 81 });
  assert.ok(inTerritory(r.t, 'o', 50, 120) && inTerritory(r.t, 'o', 100, 200) && inTerritory(r.t, 'o', 77, 150));
  assert.ok(!inTerritory(r.t, 'o', 101, 150) && !inTerritory(r.t, 'n', 77, 150));
  assert.equal(makeTerritory('o', { d: 'o', x: 0, z: 0 }, { d: 'o', x: TERRITORY_MAX_SIDE, z: 10 }, 'a', 'A', 'x').why, 'big');
  assert.equal(makeTerritory('o', { d: 'n', x: 0, z: 0 }, { d: 'o', x: 5, z: 5 }, 'a', 'A', 'x').why, 'dim');
  const t = { d: 'o', x1: 0, z1: 0, x2: 9, z2: 9, owner: 'a', on: 'A', name: 'x' };
  const added = addTerritoryTo([], t, 2);
  assert.ok(added.ok);
  assert.equal(addTerritoryTo([t, { ...t, owner: 'a' }], t, 2).why, 'cap');
  const full = Array.from({ length: MAX_TERRITORIES_TOTAL }, (_, i) => ({ ...t, owner: `p${i}` }));
  assert.equal(addTerritoryTo(full, t, 8).why, 'total');
});

test('縄張りも守りとして効く。石の守りのほうを先に見ない（縄張りを最優先）', () => {
  const lists = { territories: [{ d: 'o', x1: -10, z1: -10, x2: 10, z2: 10, owner: 'a', on: 'A', name: 'x' }] };
  assert.equal(guardAt('o', 5, 5, lists), 'territory');
  // 高さは見ない
  for (const y of [-100, 0, 500]) assert.equal(guardAt('o', 0, 0, lists), 'territory');
});

test('縄張りの数：無位でも 1 つ、位が上がるほど増えて 8 つまで', () => {
  assert.equal(territoryCap(undefined), 1);
  assert.equal(territoryCap(-1), 1);
  assert.equal(territoryCap(0), 2);
  assert.equal(territoryCap(3), 5);
  assert.equal(territoryCap(20), 8);
});

test('守りの石：同じ場所は置き換え、多すぎたら古い結界石から消す。柱と要石は消さない', () => {
  let list = addWardTo([], ward(0, 0));
  list = addWardTo(list, ward(0, 0));
  assert.equal(list.length, 1, '同じ場所は 1 つ');
  list = addWardTo(list, ward(1, 0, 'great'));
  assert.equal(list.filter(w => w.t === 'great').length, 1);
  for (let i = 0; i < MAX_WARDS + 8; i++) list = addWardTo(list, ward(10 + i, i));
  assert.equal(list.length, MAX_WARDS);
  assert.ok(list.some(w => w.t === 'great'), '柱は残る');
});

test('戦功の位：20 から 1500 まで 7 段', () => {
  assert.equal(meritRank(0), -1);
  assert.equal(meritRank(19), -1);
  assert.equal(meritRank(20), 0);
  assert.equal(meritRank(60), 1);
  assert.equal(meritRank(150), 2);
  assert.equal(meritRank(300), 3);
  assert.equal(meritRank(550), 4);
  assert.equal(meritRank(900), 5);
  assert.equal(meritRank(1500), 6);
  assert.ok(meritToNext(0) > 0);
  assert.equal(meritToNext(1500), 0, 'いちばん上はもう次がない');
});

test('戦功：雑兵 1・手練れ 3・将 15・災厄 50。鉄の周期は将と災厄が 2 倍', () => {
  assert.equal(killMerit('z'), 1);
  assert.equal(killMerit('e'), 3);
  assert.equal(killMerit('c'), 15);
  assert.equal(killMerit('d'), 50);
  assert.equal(killMerit('c', 'iron'), 30);
  assert.equal(killMerit('d', 'iron'), 100);
  assert.equal(killMerit('z', 'iron'), 1);
});

test('総位：天蓋の位と八界の位（タグ）を合わせる。八界は 2 段で 1 つぶん', () => {
  assert.equal(tagRank(['hakkai_explorer_3', 'hakkai_explorer_1'], HAKKAI_TAG), 3);
  assert.equal(tagRank([], HAKKAI_TAG), -1);
  assert.equal(combinedRank(-1, -1), 0);
  assert.equal(combinedRank(0, -1), 1);
  assert.equal(combinedRank(0, 1), 2);
  assert.equal(combinedRank(0, 3), 3);
  assert.equal(combinedRank(2, 5), 6);
  assert.equal(allyCap(0), 1);
  assert.equal(allyCap(6), 4);
  assert.equal(allyCap(99), 8);
  assert.equal(allyCap(2, true), 4, '大鎧 4 つで 2 人増える');
});

test('寝返り：手練れは総位 1・将は総位 3。体力 3 割か崩れているときだけ。将の周期は 4 割', () => {
  const han_e = { faction: 'han', rank: 'e' }, han_c = { faction: 'han', rank: 'c' }, han_z = { faction: 'han', rank: 'z' };
  assert.equal(canYield({ c: han_e, hpRatio: 0.2, combined: 1 }).ok, true);
  assert.equal(canYield({ c: han_e, hpRatio: 0.5, combined: 1 }).why, 'strong');
  assert.equal(canYield({ c: han_e, hpRatio: 0.2, combined: 0 }).why, 'rank');
  assert.equal(canYield({ c: han_c, hpRatio: 0.2, combined: 2 }).why, 'rank');
  assert.equal(canYield({ c: han_c, hpRatio: 0.2, combined: 3, allies: 0, cap: 1 }).ok, true);
  assert.equal(canYield({ c: han_c, hpRatio: 0.2, combined: 3, allies: 1, cap: 1 }).why, 'full');
  assert.equal(canYield({ c: han_z, hpRatio: 0.1, combined: 9 }).why, 'never', '雑兵は寝返らない');
  assert.equal(canYield({ c: han_c, hpRatio: 0.4, combined: 3, quirk: 'lords' }).ok, true, '将の周期は 4 割で寝返る');
  assert.equal(canYield({ c: han_c, hpRatio: 0.35, combined: 3 }).ok, false);
  assert.equal(canYield({ c: han_c, hpRatio: 0.2, combined: 3, staggered: true }).ok, true, '崩れていれば体力に関係なく');
  assert.equal(canYield({ c: han_e, hpRatio: 0.2, combined: 1, turned: true }).why, 'none');
});

test('周期の癖：第 1 周期はなし。癖はみな決まった強さ', () => {
  assert.equal(quirkOf(1), undefined);
  assert.ok(quirkOf(2) !== undefined && quirkOf(99) !== undefined);
  assert.equal(quirkAttack('blood_moon'), 1.2);
  assert.equal(quirkAttack('calm'), 1);
  assert.equal(quirkPoise('iron'), 1.3);
  assert.equal(quirkSpawn('swarm'), 1.5);
  assert.equal(quirkDropBonus('blood_moon'), 0.5);
  assert.equal(quirkInvasionStretch('calm'), 1.5);
  assert.equal(quirkCaptains('calm'), 2, '凪の周期は大侵攻が遅い代わりに将が 2 体');
  assert.equal(quirkRankShift('lords', 'z'), 'e', '将の周期は手練れが出やすい');
  assert.equal(quirkRankShift('swarm', 'e'), 'z', '群れの周期は雑兵ばかり');
});

test('八界風記との相互利用：銘品の位と、八界のボス', () => {
  assert.equal(meiRank(['【銘品・伝説】なにか']), 3);
  assert.equal(meiRank(['二行目', '【銘品・逸品】なにか']), 1);
  assert.equal(meiRank(['ただの刀']), -1);
  assert.equal(meiRankOfItem('hakkai:legend_3', []), 3, '伝説の銘品は説明文なしで伝説');
  assert.ok(isHakkaiBoss('hakkai:titan_lord_5'));
  assert.ok(!isHakkaiBoss('hakkai:war_rifle'));
  assert.ok(isHakkaiBoss('hakkai:keeper_3'));
});

test('年代記のご褒美：章の名前から褒美の表を引ける', () => {
  assert.ok(chronicleReward('楔を守り抜かれた'));
  assert.ok(chronicleReward('大侵攻を退けた'));
  assert.ok(chronicleReward('将「なにか」が寝返った'));
  assert.ok(!chronicleReward('関係のない出来事'));
});
