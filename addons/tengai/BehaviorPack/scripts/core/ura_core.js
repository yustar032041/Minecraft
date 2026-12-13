// 裏の自分（v1.5.0）の決まりごと。プレイヤーの装備から、写す戦い方と強さを決める純粋な関数。
import { enemyDamage, gearOf, gearPoints } from './balance.js';
import { ARM_BY_ITEM } from './arms.js';

// 射撃の武器（バニラの弓・弩・三叉槍と、八界風記の銃・杖など）
const GUN = /^hakkai:war_(pistol|rifle|shotgun|sniper|machine_gun|cannon)$/;
const RANGED = /(^minecraft:(bow|crossbow|trident)$)|(_bow$|_crossbow$|bow_\d|staff|wand|rod_|_rod$|gun|rifle|pistol|cannon|launcher)/;

// 銃ごとの撃ち方（八界風記の銃の手ざわりに寄せる：連射・一発の重さ・弾数・リロード）
export const GUN_STYLE = Object.freeze({
  pistol: { burst: 2, gap: 4, mag: 12, reload: 40, mult: 0.7, spread: 0.05 },
  rifle: { burst: 4, gap: 3, mag: 24, reload: 50, mult: 0.55, spread: 0.07 },
  machine_gun: { burst: 8, gap: 2, mag: 48, reload: 80, mult: 0.4, spread: 0.12 },
  shotgun: { burst: 1, gap: 20, mag: 6, reload: 60, mult: 0.35, spread: 0.18, pellets: 6 },
  sniper: { burst: 1, gap: 40, mag: 5, reload: 70, mult: 2.2, spread: 0.0 },
  cannon: { burst: 1, gap: 50, mag: 3, reload: 90, mult: 2.0, spread: 0.02, blast: 3 },
});

// 天蓋の武具の技を、裏の自分がどう写すか
export const ARM_SKILL = Object.freeze({
  tenkou_blade: 'iai', tenno_tachi: 'heaven', kusabi_hammer: 'slam', houten_greatsword: 'meteor', kame_halberd: 'guard',
  hai_spear: 'lance', uzu_scythe: 'whirl', uro_twinblade: 'shadow', ura_staff: 'bolt',
});

/**
 * 写す戦い方。'gun' / 'ranged' / 'arm' / 'melee'
 */
export function styleOf(mainhand) {
  if (typeof mainhand !== 'string' || !mainhand) return { style: 'melee', skill: 'mirror' };
  const g = mainhand.match(GUN);
  if (g) return { style: 'gun', gun: g[1] };
  const arm = ARM_BY_ITEM[mainhand];
  if (arm) return { style: ARM_SKILL[arm] === 'bolt' ? 'ranged' : 'arm', skill: ARM_SKILL[arm], arm };
  if (RANGED.test(mainhand)) return { style: 'ranged', skill: 'volley' };
  return { style: 'melee', skill: 'mirror' };
}

/**
 * 裏の自分の強さ。items は { mainhand, offhand, head, chest, legs, feet } の typeId。
 * hp：倒すのに必要な体力（実際の体の体力 400 に、受ける傷の倍率で合わせる）
 * dmg：一撃の傷（相手の武器の攻撃力をそのまま写す。最低でも 7）
 * pierce：防具をつらぬく割合（相手の防具が固いほど多く通す。鏡なので、守りの固さも写し返す）
 */
export const URA_BODY_HP = 400;
export function mirrorStats(items = {}, enchant = 0, cycle = 1) {
  const points = gearPoints(items, enchant);
  const weapon = Math.max(gearOf(items.mainhand)[0], 1);
  let armor = 0;
  for (const k of ['head', 'chest', 'legs', 'feet']) armor += gearOf(items[k])[1];
  const cm = 1 + 0.25 * Math.max(0, (cycle ?? 1) - 1);
  const hp = Math.round((320 + points * 16 + armor * 10) * cm);
  // v1.7.0 火力を下げた：写した武器の 6 割（どんなに強い武器でも 24 ぶんまで）＋付与の 1.5 割
  // v2.2.1: さらに全体の 1/10（ENEMY_DAMAGE_SCALE・実機調整）
  const dmg = enemyDamage(Math.max(6, Math.min(weapon, 24) * 0.6 + Math.min(30, enchant) * 0.15) * Math.sqrt(cm));
  const pierce = Math.min(0.4, 0.15 + armor * 0.008);
  return { points, hp, dmg, pierce, scale: URA_BODY_HP / hp, hitCap: 0.09 };
}

// プレイヤーが鏡にどう攻めてきたかで、鏡が次の手を決める（学ぶ）
export function counterPlan({ rangedHits = 0, meleeHits = 0, skillUses = 0 } = {}) {
  if (rangedHits >= meleeHits + 3) return 'close_in';   // 撃ってくる相手には、間を詰める
  if (meleeHits >= rangedHits + 4) return 'parry';      // 斬りかかってくる相手には、構えて弾く
  if (skillUses >= 3) return 'sidestep';                // 技を使ってくる相手には、横へかわす
  return 'press';
}
