// 装備の強さ（段）を決める純粋な関数。
// 武器の攻撃力 + 防具の守り + エンチャントで「装備の点」を出し、0〜5 の段にする。
// 八界風記の装備（gear_183/184 の攻撃力 32〜33、ult の防具など）は gear_table.js（tools/tengai_gen.py が
// 八界風記のアイテム定義から作る）で点を引く。八界風記の最強装備でようやく段 5 になる。
import { GEAR } from './gear_table.js';
import { ARMS } from './arms.js';

// バニラ（攻撃力・守り）
export const VANILLA_GEAR = Object.freeze({
  'minecraft:wooden_sword': [4, 0], 'minecraft:stone_sword': [5, 0], 'minecraft:golden_sword': [4, 0], 'minecraft:copper_sword': [5, 0],
  'minecraft:iron_sword': [6, 0], 'minecraft:diamond_sword': [7, 0], 'minecraft:netherite_sword': [8, 0],
  'minecraft:wooden_axe': [3, 0], 'minecraft:stone_axe': [4, 0], 'minecraft:iron_axe': [5, 0], 'minecraft:diamond_axe': [6, 0],
  'minecraft:netherite_axe': [7, 0], 'minecraft:mace': [7, 0], 'minecraft:trident': [9, 0], 'minecraft:bow': [6, 0], 'minecraft:crossbow': [7, 0],
  'minecraft:leather_helmet': [0, 1], 'minecraft:leather_chestplate': [0, 3], 'minecraft:leather_leggings': [0, 2], 'minecraft:leather_boots': [0, 1],
  'minecraft:chainmail_helmet': [0, 2], 'minecraft:chainmail_chestplate': [0, 5], 'minecraft:chainmail_leggings': [0, 4], 'minecraft:chainmail_boots': [0, 1],
  'minecraft:golden_helmet': [0, 2], 'minecraft:golden_chestplate': [0, 5], 'minecraft:golden_leggings': [0, 3], 'minecraft:golden_boots': [0, 1],
  'minecraft:iron_helmet': [0, 2], 'minecraft:iron_chestplate': [0, 6], 'minecraft:iron_leggings': [0, 5], 'minecraft:iron_boots': [0, 2],
  'minecraft:diamond_helmet': [0, 3], 'minecraft:diamond_chestplate': [0, 8], 'minecraft:diamond_leggings': [0, 6], 'minecraft:diamond_boots': [0, 3],
  'minecraft:netherite_helmet': [0, 4], 'minecraft:netherite_chestplate': [0, 9], 'minecraft:netherite_leggings': [0, 7], 'minecraft:netherite_boots': [0, 4],
  'minecraft:turtle_helmet': [0, 2], 'minecraft:shield': [0, 2],
});

// 段の境目（装備の点）。バニラのネザライト一式＋エンチャントで 2、八界風記の最強装備で 5
export const TIER_POINTS = Object.freeze([0, 18, 30, 45, 62, 80]);
export const TIER_NAMES = Object.freeze(['素', '鉄', '金剛', '風記', '八界', '極']);

// 天蓋の武具（core/arms.js）。杖は技の威力で数える
export const ARM_GEAR = Object.freeze(Object.fromEntries(Object.entries(ARMS).map(([k, a]) => [`tengai:${k}`, [Math.max(a.dmg, a.skill), 0]])));

export function gearOf(typeId) {
  return GEAR[typeId] ?? ARM_GEAR[typeId] ?? VANILLA_GEAR[typeId] ?? [0, 0];
}

/**
 * 装備の点。items: { mainhand, offhand, head, chest, legs, feet } に typeId、enchant: エンチャントのレベルの合計
 */
export function gearPoints(items = {}, enchant = 0) {
  const weapon = Math.max(gearOf(items.mainhand)[0], gearOf(items.offhand)[0] * 0.5);
  let armor = 0;
  for (const k of ['head', 'chest', 'legs', 'feet', 'offhand']) armor += gearOf(items[k])[1];
  return Math.round((weapon + armor + Math.min(30, enchant) * 0.6) * 10) / 10;
}

export function tierFromPoints(points) {
  let t = 0;
  for (let i = 0; i < TIER_POINTS.length; i++) if (points >= TIER_POINTS[i]) t = i;
  return t;
}

// 八界風記の装備で上がりすぎないよう、物語の章でも底上げする（章 3 からは最低でも段 1）
export function spawnTier(playerTiers = [], chapter = 0) {
  const best = playerTiers.length ? Math.max(...playerTiers) : 0;
  return Math.min(5, Math.max(best, chapter >= 3 ? 1 : 0));
}

// 防具をつらぬく追加の傷の上限（位ごと）。八界風記が入っているときは、八界風記の固定ダメージと重ならないよう減らす
// v1.5.0：上限を上げ、八界風記が入っているときの差し引きも小さくした（敵の火力が足りなかった）
export const PIERCE_CAP = Object.freeze({ z: 4, e: 8, c: 12, d: 18 });

// v2.2.1: 敵の火力の一括調整。実機で強すぎてまともに遊べなかったため、敵から受ける傷は全部 1/10 にする。
// 体力は変えない（敵の固さはそのまま・受け流す傷だけが軽くなる）。細かい傷は 0.01 単位で残す
export const ENEMY_DAMAGE_SCALE = 0.1;
export function enemyDamage(amount) { return Math.round(amount * ENEMY_DAMAGE_SCALE * 100) / 100; }
export function pierceExtra(atk, pierce, rank, hakkai = false) {
  const p = Math.max(0, pierce - (hakkai ? 0.05 : 0));
  return Math.round(Math.min(PIERCE_CAP[rank] ?? 3, atk * p) * 10) / 10;
}
