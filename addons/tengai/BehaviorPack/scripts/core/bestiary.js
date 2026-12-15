// 天蓋戦争の敵図鑑（v1.3）。
// ・体（BODIES）：バニラの体の形を借りた 44 種類の土台。見た目はアドオン専用の高解像度の皮（SKINS）に張り替える
// ・種族（SPECIES）：体 × 皮 × 色 × 大きさ × 能力 × 形態変化で、一体ずつ作り込んだ約 300 種
// ・部位（AFFIXES）：種族に後から付く特性。組み合わせで数十万通りの個体になる
// ・位（RANKS）：雑兵・精鋭・将・災厄。将と災厄には体力のバーが出る
// ・段（TIERS）：プレイヤーの装備の強さ（八界風記の最強装備を含む）で敵が強くなる
// ゲームの外（tools/tengai_gen.py）も、このファイルを node で読んで定義と皮を作る（データの出どころは一つ）。
import { HAN_SPECIES } from './bestiary_han.js';
import { KUI_SPECIES } from './bestiary_kui.js';
import { DEEP_SPECIES } from './bestiary_deep.js';
import { BOSS_SPECIES } from './bestiary_boss.js';
import { ENEMY_DAMAGE_SCALE } from './balance.js';

// ---- 体 ------------------------------------------------------------------
// kind: melee（近接）/ ranged（飛び道具）/ caster（術。台本の技で戦う）/ flyer（空を飛んで突進）/ hover（宙に浮いて撃つ）
// w, h：当たり判定（大きさ 1 のとき）。shoot：飛び道具。role：出現の役割
export const BODIES = Object.freeze({
  zombie: { ce: 'zombie', kind: 'melee', w: 0.6, h: 1.9, role: 'inf', name: '屍' },
  husk: { ce: 'husk', kind: 'melee', w: 0.6, h: 1.9, role: 'inf', name: '乾き屍' },
  drowned: { ce: 'drowned', kind: 'ranged', w: 0.6, h: 1.9, shoot: 'minecraft:thrown_trident', role: 'archer', name: '溺れ屍' },
  zvillager: { ce: 'zombie_villager_v2', kind: 'melee', w: 0.6, h: 1.9, role: 'inf', name: '裏返り村人' },
  zpigman: { ce: 'zombie_pigman', kind: 'melee', w: 0.6, h: 1.9, role: 'inf', name: '屍豚' },
  skeleton: { ce: 'skeleton', kind: 'ranged', w: 0.6, h: 1.9, shoot: 'minecraft:arrow', role: 'archer', name: '骸' },
  stray: { ce: 'stray', kind: 'ranged', w: 0.6, h: 1.9, shoot: 'minecraft:arrow', role: 'archer', name: '凍て骸' },
  bogged: { ce: 'bogged', kind: 'ranged', w: 0.6, h: 1.9, shoot: 'minecraft:arrow', role: 'archer', name: '沼骸' },
  wskeleton: { ce: 'wither_skeleton', kind: 'melee', w: 0.7, h: 2.4, role: 'inf', name: '墓守' },
  vindicator: { ce: 'vindicator', kind: 'melee', w: 0.6, h: 1.9, role: 'inf', name: '斧兵' },
  pillager: { ce: 'pillager', kind: 'ranged', w: 0.6, h: 1.9, shoot: 'minecraft:arrow', role: 'archer', name: '弩兵' },
  evoker: { ce: 'evocation_illager', kind: 'caster', w: 0.6, h: 1.9, role: 'caster', name: '術師' },
  witch: { ce: 'witch', kind: 'caster', w: 0.6, h: 1.9, role: 'caster', name: '呪い女' },
  spider: { ce: 'spider', kind: 'melee', w: 1.4, h: 0.9, role: 'beast', name: '蜘蛛' },
  cspider: { ce: 'cave_spider', kind: 'melee', w: 0.7, h: 0.5, role: 'beast', name: '小蜘蛛' },
  silverfish: { ce: 'silverfish', kind: 'melee', w: 0.4, h: 0.3, role: 'beast', name: '紙魚' },
  endermite: { ce: 'endermite', kind: 'melee', w: 0.4, h: 0.3, role: 'beast', name: '虚虫' },
  bee: { ce: 'bee', kind: 'flyer', w: 0.55, h: 0.5, role: 'sky', name: '羽虫' },
  slime: { ce: 'slime', kind: 'melee', w: 1.0, h: 1.0, role: 'beast', name: '粘体' },
  magma: { ce: 'magma_cube', kind: 'melee', w: 1.0, h: 1.0, role: 'beast', name: '溶体' },
  blaze: { ce: 'blaze', kind: 'hover', w: 0.6, h: 1.8, shoot: 'minecraft:small_fireball', role: 'sky', name: '炎霊' },
  ghast: { ce: 'ghast', kind: 'hover', w: 2.4, h: 2.4, shoot: 'minecraft:fireball', role: 'sky', name: '哭き雲' },
  hoglin: { ce: 'hoglin', kind: 'melee', w: 1.4, h: 1.4, role: 'siege', name: '猪' },
  zoglin: { ce: 'zoglin', kind: 'melee', w: 1.4, h: 1.4, role: 'siege', name: '腐れ猪' },
  brute: { ce: 'piglin_brute', kind: 'melee', w: 0.6, h: 1.9, role: 'inf', name: '豚の荒武者' },
  strider: { ce: 'strider', kind: 'melee', w: 0.9, h: 1.7, role: 'beast', name: '溶岩歩き' },
  wolf: { ce: 'wolf', kind: 'melee', w: 0.6, h: 0.8, role: 'beast', name: '狼' },
  bear: { ce: 'polar_bear', kind: 'melee', w: 1.3, h: 1.4, role: 'siege', name: '熊' },
  goat: { ce: 'goat', kind: 'melee', w: 0.9, h: 1.3, role: 'beast', name: '山羊' },
  fox: { ce: 'fox', kind: 'melee', w: 0.6, h: 0.7, role: 'beast', name: '狐' },
  llama: { ce: 'llama', kind: 'ranged', w: 0.9, h: 1.87, shoot: 'minecraft:llama_spit', role: 'archer', name: '唾吐き' },
  ravager: { ce: 'ravager', kind: 'melee', w: 1.95, h: 2.2, role: 'siege', name: '荒獣' },
  golem: { ce: 'iron_golem', kind: 'melee', w: 1.4, h: 2.9, role: 'siege', name: '鉄巨兵' },
  snowman: { ce: 'snow_golem', kind: 'ranged', w: 0.7, h: 1.9, shoot: 'minecraft:snowball', role: 'archer', name: '雪だるま' },
  creaking: { ce: 'creaking', kind: 'melee', w: 0.9, h: 2.7, role: 'inf', name: '軋み木' },
  phantom: { ce: 'phantom', kind: 'flyer', w: 0.9, h: 0.5, role: 'sky', name: '夜鳥' },
  vex: { ce: 'vex', kind: 'flyer', w: 0.4, h: 0.8, role: 'sky', name: '小鬼' },
  bat: { ce: 'bat', kind: 'flyer', w: 0.5, h: 0.9, role: 'sky', name: '蝙蝠' },
  breeze: { ce: 'breeze', kind: 'hover', w: 0.6, h: 1.77, shoot: 'minecraft:wind_charge_projectile', role: 'sky', name: '風霊' },
  guardian: { ce: 'guardian', kind: 'hover', w: 0.85, h: 0.85, role: 'caster', name: '眼' },
  eguardian: { ce: 'elder_guardian', kind: 'hover', w: 2.0, h: 2.0, role: 'caster', name: '大眼' },
  enderman: { ce: 'enderman', kind: 'melee', w: 0.6, h: 2.9, role: 'minion', name: '虚ろ人' },
  warden: { ce: 'warden', kind: 'melee', w: 0.9, h: 2.9, role: 'siege', name: '看守' },
  creeper: { ce: 'creeper', kind: 'melee', w: 0.6, h: 1.7, role: 'beast', name: '火薬' },
});
export const BODY_KEYS = Object.freeze(Object.keys(BODIES));
export const bodyEntity = key => `tengai:b_${key}`;
export const bodyOfEntity = typeId => (typeof typeId === 'string' && typeId.startsWith('tengai:b_') ? typeId.slice(9) : undefined);

// ---- 皮（高解像度のテクスチャの系統。tools/tengai_gen.py が体ごとに描く） ----
export const SKINS = Object.freeze([
  { key: 'ura', name: '裏', ramp: ['#120308', '#3a0a14', '#7a1626', '#c0303f', '#ff8a90'], pattern: 'cracks', glow: '#ff3050' },
  { key: 'hai', name: '灰', ramp: ['#1a1a1c', '#3c3b3a', '#6d6a66', '#a39e97', '#e0dbd2'], pattern: 'ash', glow: '#ffb070' },
  { key: 'shin', name: '深', ramp: ['#020c10', '#06303a', '#0d5866', '#1aa0a8', '#9ff8f0'], pattern: 'veins', glow: '#40fff0' },
  { key: 'en', name: '炎', ramp: ['#160402', '#4a1004', '#a02a06', '#f06a10', '#ffe070'], pattern: 'magma', glow: '#ffb020' },
  { key: 'hyo', name: '氷', ramp: ['#08121e', '#1c3a5a', '#3f75a0', '#8cc4e8', '#f2fbff'], pattern: 'frost', glow: '#bff4ff' },
  { key: 'kyo', name: '虚', ramp: ['#05010c', '#1a0636', '#3c1270', '#7a3ac0', '#e0b8ff'], pattern: 'stars', glow: '#d080ff' },
  { key: 'kotsu', name: '骨金', ramp: ['#1e1608', '#5a4626', '#a08a5c', '#dccca0', '#fff6dc'], pattern: 'runes', glow: '#ffd040' },
  { key: 'fu', name: '腐', ramp: ['#060c02', '#1e3008', '#3e6012', '#7aa424', '#d8f070'], pattern: 'mold', glow: '#a0ff30' },
]);
export const SKIN_INDEX = Object.freeze(Object.fromEntries(SKINS.map((s, i) => [s.key, i])));

// ---- 位 ------------------------------------------------------------------
export const RANKS = Object.freeze({
  z: { name: '雑兵', weight: 70, affixes: [0, 1], boss: false, despawn: true, xp: 6 },
  e: { name: '精鋭', weight: 22, affixes: [1, 2], boss: false, despawn: true, xp: 18 },
  c: { name: '将', weight: 6, affixes: [2, 3], boss: true, despawn: false, xp: 80, minChapter: 1 },
  d: { name: '災厄', weight: 1.2, affixes: [3, 3], boss: true, despawn: false, xp: 400, minChapter: 2 },
});

// ---- 段（装備の強さに合わせた強化。balance.js が決める） ---------------------
// 体力・攻撃の倍率と、防具を一部つらぬく割合（攻撃の何割を防具なしで通すか）
// v1.4.0：天蓋の武具（天蓋の敵に 35% 増し）と八界風記の最強装備に合わせて引き上げた
// v1.5.0：八界風記の装備（段 4〜5）だと敵がすぐ倒れていたので、上の段を大きく引き上げた
export const TIER_HP = Object.freeze([1, 1.7, 2.7, 4.2, 6.3, 9.0]);
export const TIER_ATK = Object.freeze([1, 1.35, 1.8, 2.4, 3.1, 4.0]);
// 防具をつらぬく割合。八界風記の防具は傷の 8 割以上を消すので、上の段ほど多く通す
export const TIER_PIERCE = Object.freeze([0.05, 0.15, 0.25, 0.36, 0.48, 0.6]);
// v2.2.6 雑兵でも「化け物がまぎれる」ことがあった（段×特性×周期の積み上げで一撃 25 超え）。
// 格ごとに一撃の上限を置く（1/10 スケール後の値）。将・災厄はやや高く、雑兵は装備が
// そろっていれば 3〜4 打で倒せる十分な値。
export const RANK_HIT_CAP = Object.freeze({ z: 8, e: 12, c: 18, d: 24 });
export const rankHitCap = rank => RANK_HIT_CAP[rank] ?? 12;
// プレイヤーへの一撃は、体力の半分まで（最低 6）。満タンからの一撃死は起こらない。
export const playerHitCeiling = maxHp => Math.max(6, Math.round(Math.max(1, maxHp) * .5));
export const cycleMult = cycle => 1 + 0.25 * Math.max(0, (cycle ?? 1) - 1);

// ---- 段階の表（体の定義の component_groups と同じ並び。gen が使う） --------------
export const HP_STEPS = Object.freeze([6, 10, 14, 18, 24, 30, 38, 48, 60, 75, 95, 120, 150, 190, 240, 300, 380, 480, 600, 760, 960,
  1200, 1500, 1900, 2400, 3000, 3800, 4800, 6000, 7600, 9600, 12000, 15000, 19000, 24000, 30000]);
export const ATK_STEPS = Object.freeze([2, 3, 4, 5, 6, 7, 8, 10, 12, 14, 17, 20, 24, 28, 33, 39, 46, 54, 64, 76, 90]);
export const SPD_STEPS = Object.freeze([0.16, 0.2, 0.23, 0.26, 0.29, 0.32, 0.36, 0.4, 0.45, 0.52]);
export const SIZE_STEPS = Object.freeze([0.4, 0.6, 0.8, 1, 1.3, 1.7, 2.2, 3, 4, 5.5]);
export function stepIndex(steps, v) {
  let best = 0;
  for (let i = 1; i < steps.length; i++) if (Math.abs(steps[i] - v) < Math.abs(steps[best] - v)) best = i;
  return best;
}
// 体ごとの「ふつうの速さ」（kind ごと）
export const BASE_SPEED = Object.freeze({ melee: 0.27, ranged: 0.26, caster: 0.26, flyer: 0.9, hover: 0.5 });

// ---- 能力（説明は図鑑と天蓋の書に出る。動きは monsters.js） --------------------
export const ABILITIES = Object.freeze({
  // 当てたときに付く
  poison: '毒を与える', wither: '衰弱（ウィザー）を与える', slow: '動きを鈍らせる', weak: '力を奪う', blind: '目をくらませる',
  dark: '闇で覆う', hunger: '空腹にする', fatigue: '採掘を遅くする', levit: '宙に浮かせる', burn: '燃やす', freeze: '凍えさせる',
  drain: '与えた傷で回復する', bleed: '出血させる（しばらく傷が続く）', shatter: '防具を削る（耐久を減らす）', knock: '大きく吹き飛ばす',
  stun: '一瞬動けなくする', pierce: '防具をさらにつらぬく',
  // 自分から使う
  leap: '飛びかかる', dash: '突進する', blink: '近くへ瞬間移動する', behind: '背後に回り込む', burrow: '地中に潜って足元から出る',
  retreat: '近づくと跳び退く', volley: '飛び道具を連射する', lightning: '雷を落とす', meteor: '火の雨を降らせる', quake: '地面を叩いて揺らす',
  roar: '咆哮で吹き飛ばし、闇で包む', beam: '光線を放つ', fangs: '地面から牙を突き上げる', web: '足元に糸を張る', icering: '冷気で周りを凍えさせる',
  flames: '周りに火を放つ', pull: '引き寄せる', gravity: '周りを宙に浮かせて落とす', smoke: '煙幕で目をくらませる', curse: '呪いの気配（近くにいると弱る）',
  summon: '手下を呼ぶ', heal: '仲間を癒やす', shield: '仲間を守りで包む', rally: '仲間を奮い立たせる', clone: '幻の分身を出す', banner: '近くの仲間を強くする',
  eater: '周りのブロックを喰らう', thief: '置いたブロックを盗む', trail: '通った跡に火を残す',
  // 戦技（v1.4.0。精鋭・将・災厄が位と役目で覚える。どれも予兆があり、見て避けられる）
  charge: '力を溜めて前方を薙ぎ払う（赤い予兆のあと。横か後ろへ逃げる）', combo: '踏み込んで連撃を浴びせる',
  parry: '構えて近接を弾き返す（構えている間は離れるか飛び道具で）', mark: '狙いを付け、少し後にその場所を撃ち抜く（動けば避けられる）',
  wave: '地を這う衝撃の輪を広げる（輪が来たら跳ぶ）', command: '仲間に号令し、同じ相手を一斉に狙わせる',
  adapt: '戦い方を読む（遠くから撃ち続けると詰め寄り、殴り続けると跳び退いて身を固める）',
  // ずっと続く
  regen: '少しずつ回復する', enrage: '弱ると怒り狂う', harden: '硬い（傷を減らす）', invis: '近づくまで姿が見えない', reflect: '近接の傷を跳ね返す',
  dodge: '攻撃をかわして飛び退く', shell: '飛び道具がほとんど効かない', undying: '一度だけ倒れても立ち上がる', fireproof: '火と溶岩が効かない',
  // 倒れたとき
  split: '倒すと分かれる', burst: '倒すと爆発する', fuse: '近づくと自爆する',
});

// ---- 部位（後から付く特性。名前の前に付く） ------------------------------------
// hp/atk/spd/sc：倍率、ab：足される能力、tint：色の寄せ方、no：一緒に付かない部位
export const AFFIXES = Object.freeze({
  homura: { name: '炎纏い', ab: 'burn:4,trail,fireproof', tint: '#ff6a10' },
  hyoketsu: { name: '氷結', ab: 'freeze,icering', tint: '#9fe8ff', no: ['homura'] },
  raimei: { name: '雷鳴', ab: 'lightning', tint: '#fff070' },
  dokuga: { name: '毒牙', ab: 'poison:2', tint: '#80ff40' },
  kokaku: { name: '鋼殻', hp: 1.6, spd: 0.9, ab: 'harden', tint: '#a0a8b8' },
  shunsoku: { name: '俊足', spd: 1.35, ab: 'leap', tint: '#ffffff' },
  kyoku: { name: '巨躯', hp: 1.8, atk: 1.25, sc: 1.4, spd: 0.9, tint: '#604030', no: ['waiku'] },
  waiku: { name: '矮躯', hp: 0.7, sc: 0.7, spd: 1.2, ab: 'dodge:25', tint: '#ffd0a0' },
  bunretsu: { name: '分裂', ab: 'split:self:2', tint: '#60ff90' },
  kyuketsu: { name: '吸血', ab: 'drain', tint: '#a00020' },
  hansha: { name: '反射', ab: 'reflect', tint: '#e0e0ff' },
  saisei: { name: '再生', ab: 'regen', tint: '#40ff80' },
  toumei: { name: '透明', ab: 'invis', tint: '#202030' },
  bakuretsu: { name: '爆裂', ab: 'burst:2', tint: '#ff3010' },
  juso: { name: '呪詛', ab: 'curse,wither:1', tint: '#300040' },
  juryoku: { name: '重力', ab: 'gravity,pull', tint: '#5030a0' },
  murecho: { name: '群れ長', hp: 1.3, ab: 'summon:self:2,rally', tint: '#ffe080' },
  kyoran: { name: '狂乱', atk: 1.2, ab: 'enrage', tint: '#ff0000' },
  fushi: { name: '不死', ab: 'undying', tint: '#d0ffd0' },
  kagenui: { name: '影縫い', ab: 'behind,blind', tint: '#101010' },
  kagami: { name: '鏡写し', ab: 'clone', tint: '#c0f0ff' },
  tsuranuki: { name: '貫き', ab: 'pierce:20', tint: '#ffd040' },
  kudaki: { name: '砕き', ab: 'shatter:3,knock', tint: '#806040' },
  nusubito: { name: '盗人', ab: 'thief,blink', tint: '#204040' },
  kurai: { name: '喰らい', ab: 'eater', tint: '#401020' },
});
export const AFFIX_KEYS = Object.freeze(Object.keys(AFFIXES));

// ---- 種族 ----------------------------------------------------------------
export const SPECIES = Object.freeze([...HAN_SPECIES, ...KUI_SPECIES, ...DEEP_SPECIES, ...BOSS_SPECIES]
  .map(s => Object.freeze({ role: BODIES[s.body]?.role ?? 'inf', hab: 'o', skin: 'ura', ...s })));
export const SPECIES_BY_ID = Object.freeze(Object.fromEntries(SPECIES.map(s => [s.id, s])));

// 能力の文字列 'leap,poison:2,summon:hai_ko:3' を [{ id, args }] に
export function parseAbilities(text) {
  if (!text) return [];
  return String(text).split(',').map(t => t.trim()).filter(Boolean).map(t => {
    const [id, ...args] = t.split(':');
    return { id, args };
  });
}
export function abilityText(text) {
  return parseAbilities(text).map(a => ABILITIES[a.id] ?? a.id).filter((v, i, arr) => arr.indexOf(v) === i).join('・');
}

const hexToRgb = hex => {
  const n = parseInt(String(hex).replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// 体ごとに使う皮（種族と形態から集める）。v1.3.0 までの色の系統。図鑑と色の組の元として残す
export function usedSkins(bodyKey) {
  const set = new Set([0]);
  for (const s of SPECIES) {
    if (s.body !== bodyKey) continue;
    set.add(SKIN_INDEX[s.skin] ?? 0);
    for (const f of s.forms ?? []) if (f.skin) set.add(SKIN_INDEX[f.skin] ?? 0);
  }
  return [...set].sort((a, b) => a - b);
}

// ---- 専用の見た目（v1.4.0） --------------------------------------------------
// 種族ごと・形態ごとに専用のテクスチャを 1 枚ずつ描く（tools/tengai_designs.py）。
// 見た目の名前は「種族の id」と、形態変化のあとは「<id>_f<番号>」。別の体に化ける形態から先は化けた先の種族の見た目を使う
export function looksOfSpecies(s) {
  const out = [s.id];
  for (const [i, f] of (s.forms ?? []).entries()) {
    if (f.into) break;
    out.push(`${s.id}_f${i + 1}`);
  }
  return out;
}
const lookCache = new Map();
/** 体ごとの見た目の並び（tengai:skin の値 = この並びの番号） */
export function looks(bodyKey) {
  if (!lookCache.has(bodyKey)) lookCache.set(bodyKey, SPECIES.filter(s => s.body === bodyKey).flatMap(looksOfSpecies));
  return lookCache.get(bodyKey);
}
/** 種族と形態から tengai:skin の値 */
export function lookSlot(species, form = 0) {
  const list = looksOfSpecies(species);
  const id = list[Math.max(0, Math.min(list.length - 1, form | 0))];
  return Math.max(0, looks(species.body).indexOf(id));
}
// 互換：v1.3.0 の skinSlot(body, skinKey) は、その皮を使う最初の種族の見た目を返す
export function skinSlot(bodyKey, skinKey) {
  const s = SPECIES.find(x => x.body === bodyKey && (x.skin ?? 'ura') === skinKey);
  return s ? lookSlot(s, 0) : 0;
}

// ---- 選び方 --------------------------------------------------------------
export function rollRank(chapter = 0, rand = Math.random, { allowBoss = true } = {}) {
  const pool = Object.entries(RANKS).filter(([k, r]) => (r.minChapter ?? 0) <= chapter && (allowBoss || !r.boss));
  const total = pool.reduce((s, [, r]) => s + r.weight * (r.boss ? 1 + chapter * 0.3 : 1), 0);
  let x = rand() * total;
  for (const [k, r] of pool) {
    x -= r.weight * (r.boss ? 1 + chapter * 0.3 : 1);
    if (x <= 0) return k;
  }
  return 'z';
}

/**
 * 出す種族を選ぶ。faction: 'han' | 'kui'、role: inf/archer/sky/siege/caster/beast/minion（省略可）、
 * hab: 'o' 地上 / 'n' ネザー / 'e' エンド / 'd' 底界、chapter、rank（省略で抽選）
 */
export function pickSpecies({ faction, role, hab = 'o', chapter = 0, rank, rand = Math.random, allowBoss = true } = {}) {
  const r = rank ?? rollRank(chapter, rand, { allowBoss });
  const fit = s => s.spawn !== false && (!faction || s.faction === faction) && s.hab.includes(hab) && (s.ch ?? 0) <= chapter;
  let pool = SPECIES.filter(s => fit(s) && s.rank === r && (!role || s.role === role));
  if (!pool.length) pool = SPECIES.filter(s => fit(s) && s.rank === r);
  if (!pool.length) pool = SPECIES.filter(s => fit(s) && s.rank === 'z');
  if (!pool.length) return undefined;
  return pool[Math.floor(rand() * pool.length) % pool.length];
}

export function rollAffixes(species, chapter = 0, cycle = 1, rand = Math.random) {
  const [lo, hi] = RANKS[species.rank]?.affixes ?? [0, 1];
  const bonus = Math.min(2, Math.floor((chapter + (cycle - 1) * 2) / 3));
  const n = Math.min(3, lo + Math.floor(rand() * (hi - lo + 1)) + (rand() < 0.25 * bonus ? 1 : 0));
  const out = [];
  const pool = AFFIX_KEYS.filter(k => !(species.noAffix ?? []).includes(k));
  for (let tries = 0; out.length < n && tries < 40; tries++) {
    const k = pool[Math.floor(rand() * pool.length) % pool.length];
    if (out.includes(k)) continue;
    if (out.some(o => (AFFIXES[o].no ?? []).includes(k) || (AFFIXES[k].no ?? []).includes(o))) continue;
    out.push(k);
  }
  return out;
}

export function displayName(species, affixes = [], form = 0) {
  const pre = affixes.map(k => AFFIXES[k]?.name).filter(Boolean).join('・');
  const f = form > 0 ? species.forms?.[form - 1] : undefined;
  const base = f?.name ?? species.name;
  return pre ? `${pre}の${base}` : base;
}

/**
 * 実際の強さと見た目を決める。tier：0〜5（装備の強さ）、form：0 はふつう、1 以降は形態変化のあと
 */
export function buildStats(species, affixes = [], { tier = 0, cycle = 1, form = 0 } = {}) {
  const body = BODIES[species.body];
  let hp = species.hp, atk = species.atk, spd = species.sp ?? 1, sc = species.sc ?? 1;
  let skin = species.skin ?? 'ura';
  let tint = hexToRgb(species.tint ?? '#000000');
  let ta = species.ta ?? 0.18;
  let ab = parseAbilities(species.ab).concat(artsFor(species).map(id => ({ id, args: [] })));
  for (let i = 0; i < form; i++) {
    const f = species.forms?.[i];
    if (!f) break;
    if (f.hp) hp *= f.hp;
    if (f.atk) atk *= f.atk;
    if (f.sp) spd *= f.sp;
    if (f.sc) sc *= f.sc;
    if (f.skin) skin = f.skin;
    if (f.tint) tint = hexToRgb(f.tint);
    if (f.ta !== undefined) ta = f.ta;
    if (f.ab) ab = ab.concat(parseAbilities(f.ab));
  }
  // 将と災厄は、部位で体力が膨らみすぎないようにする（将 2 倍・災厄 1.5 倍まで）
  const hpCap = species.rank === 'd' ? 1.5 : species.rank === 'c' ? 2 : 3;
  let affHp = 1;
  for (const k of affixes) {
    const a = AFFIXES[k];
    if (!a) continue;
    affHp *= a.hp ?? 1; atk *= a.atk ?? 1; spd *= a.spd ?? 1; sc *= a.sc ?? 1;
    if (a.tint) tint = mix(tint, hexToRgb(a.tint), 0.35);
    ab = ab.concat(parseAbilities(a.ab));
  }
  hp *= Math.min(hpCap, affHp);
  sc = Math.min(6, sc);
  const cm = cycleMult(cycle);
  const t = Math.max(0, Math.min(5, tier | 0));
  const finalHp = hp * TIER_HP[t] * cm;
  // v2.2.1: 攻撃は全体の 1/10（ENEMY_DAMAGE_SCALE）。体力・速さはそのまま
  // v2.2.6: 格ごとの一撃上限（雑兵が「化け物」になるのを防ぐ）
  const finalAtk = Math.min(rankHitCap(species.rank), atk * TIER_ATK[t] * Math.sqrt(cm) * ENEMY_DAMAGE_SCALE);
  const speed = (BASE_SPEED[body.kind] ?? 0.27) * spd;
  // 同じ能力が重なったら、強いほう（数字の大きいほう）を残す
  const merged = new Map();
  for (const a of ab) {
    const key = a.id === 'summon' || a.id === 'volley' || a.id === 'split' ? `${a.id}:${a.args[0]}` : a.id;
    const prev = merged.get(key);
    if (!prev || Number(a.args.at(-1) ?? 0) > Number(prev.args.at(-1) ?? 0)) merged.set(key, a);
  }
  return {
    hp: Math.round(finalHp), atk: Math.round(finalAtk * 10) / 10, baseAtk: atk,
    hpStep: stepIndex(HP_STEPS, finalHp), atkStep: stepIndex(ATK_STEPS, finalAtk),
    spdStep: body.kind === 'flyer' || body.kind === 'hover' ? -1 : stepIndex(SPD_STEPS, speed),
    sizeStep: stepIndex(SIZE_STEPS, sc), scale: Math.round(sc * 100) / 100,
    skin, skinSlot: lookSlot(species, form), look: looksOfSpecies(species)[Math.min(form, looksOfSpecies(species).length - 1)], tint: tint.map(v => Math.round(v * 1000) / 1000), ta,
    abilities: [...merged.values()], pierce: TIER_PIERCE[t],
    fireproof: merged.has('fireproof'),
    heavy: sc >= 1.6 || species.rank === 'c' || species.rank === 'd',
  };
}

// ---- 戦技（v1.4.0） ---------------------------------------------------------
// 役目ごとの戦技の候補。精鋭 1・将 2・災厄 3 つを、種族の名前から決まった順で選ぶ（いつ出ても同じ）
export const ART_POOLS = Object.freeze({
  inf: ['charge', 'combo', 'parry', 'command'], archer: ['mark', 'wave', 'command', 'parry'], sky: ['mark', 'combo', 'charge', 'wave'],
  siege: ['charge', 'wave', 'parry', 'combo'], caster: ['mark', 'wave', 'command', 'parry'], beast: ['combo', 'charge', 'mark', 'parry'],
  minion: ['combo', 'parry', 'mark', 'charge'],
});
export const ART_COUNT = Object.freeze({ z: 0, e: 1, c: 2, d: 3 });
function hashText(text) {
  let h = 2166136261;
  for (const ch of String(text)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h;
}
export function artsFor(species) {
  const pool = ART_POOLS[species.role] ?? ART_POOLS.inf;
  const n = Math.min(pool.length, ART_COUNT[species.rank] ?? 0);
  const start = hashText(species.id) % pool.length;
  const out = [];
  for (let i = 0; i < n; i++) out.push(pool[(start + i) % pool.length]);
  if (species.rank !== 'z') out.push('adapt');
  return out;
}
// 将・災厄が 1 回で受ける傷の上限（最大体力の割合）。一撃で消し飛ばされず、戦いになるように
// 一撃で減る体力の上限（最大体力に対する割合）。v1.5.0：精鋭にも付け、将・災厄は小さくした
export const HIT_CAP = Object.freeze({ e: 0.34, c: 0.14, d: 0.08 });

// HP の割合から、今いるべき形態（0 = ふつう）
export function formFor(species, hpRatio, current = 0) {
  const forms = species.forms ?? [];
  let f = current;
  while (f < forms.length && hpRatio <= (forms[f].at ?? 0)) f++;
  return f;
}

// 保存用（エンティティの動的プロパティに入れる短い文字列）
export function encodeIdentity({ id, affixes = [], tier = 0, form = 0 }) {
  return `${id}|${affixes.join(',')}|${tier}|${form}`;
}
export function decodeIdentity(text) {
  if (typeof text !== 'string') return undefined;
  const [id, aff, tier, form] = text.split('|');
  if (!SPECIES_BY_ID[id]) return undefined;
  return { id, affixes: (aff ?? '').split(',').filter(k => AFFIXES[k]), tier: Number(tier) || 0, form: Number(form) || 0 };
}

// 組み合わせの数（図鑑と報告用）：種族 ×（部位 0〜3 個の組み合わせ）
export function combinationCount() {
  const n = AFFIX_KEYS.length;
  const c = (a, b) => { let r = 1; for (let i = 0; i < b; i++) r = r * (a - i) / (i + 1); return r; };
  return SPECIES.length * (1 + n + c(n, 2) + c(n, 3));
}

// gen 用のまとめ
export function exportData() {
  return {
    bodies: BODIES, skins: SKINS, hpSteps: HP_STEPS, atkSteps: ATK_STEPS, spdSteps: SPD_STEPS, sizeSteps: SIZE_STEPS,
    usedSkins: Object.fromEntries(BODY_KEYS.map(k => [k, usedSkins(k)])),
    looks: Object.fromEntries(BODY_KEYS.map(k => [k, looks(k)])),
    species: SPECIES.map(s => ({ ...s, arts: artsFor(s), artText: artsFor(s).map(a => ABILITIES[a]).join('・'), abText: abilityText(s.ab), formText: (s.forms ?? []).map(f => ({ ...f, abText: abilityText(f.ab) })) })),
    affixes: AFFIXES, ranks: RANKS, abilities: ABILITIES, combinations: combinationCount(),
  };
}
