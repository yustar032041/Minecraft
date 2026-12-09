// 戦功・位・寝返り・周期の癖・八界風記との相互利用（v1.1.0）。ゲームの API を使わない純粋なデータと計算だけを置く。
//
// ・戦功：天蓋の敵を倒す・楔を守る・天柱を崩すなどでたまる。位が上がるたびに褒美が出る（1 人ずつ）。
// ・位はタグでも持つ（tengai_rank_<番号>）。タグはアドオンをまたいで読めるので、八界風記がこの位を見られる。
//   八界風記の「探検家の位」も、八界風記がタグ（hakkai_explorer_<番号>）で渡してくる。2 つを合わせたものが「総位」。
// ・寝返り：反転軍の手練れ・将を弱らせ（体力 3 割以下か崩れている間）、寝返りの白旗を使うと味方になる。
//   将を寝返らせるには総位が要る。連れて歩ける数も総位で増える。
// ・周期の癖：周期ごとに世界の癖が 1 つ付く（周期の番号から決まるので、保存しなくてよい）。
// ・相互利用：八界風記の銘品は天蓋の敵に、天蓋の武具は八界風記のボスに、それぞれ傷が上乗せされる。

export const MERIT_KEY = 'tengai:merit';
export const MERIT_RANK_KEY = 'tengai:merit_rank';
export const RANK_TAG = 'tengai_rank_';
export const HAKKAI_TAG = 'hakkai_explorer_';

// 位：[要る戦功, 名前, 褒美 [[アイテム, 数]...]]
export const MERIT_RANKS = Object.freeze([
  Object.freeze([20, '足軽頭', [['tengai:tenkou', 8], ['minecraft:golden_apple', 2]]]),
  Object.freeze([60, '物頭', [['tengai:white_flag', 2], ['tengai:tenkou', 12]]]),
  Object.freeze([150, '侍大将', [['tengai:ward', 8], ['tengai:tenkou', 16], ['minecraft:enchanted_golden_apple', 1]]]),
  Object.freeze([300, '天蓋の将', [['tengai:great_ward', 1], ['tengai:white_flag', 3], ['minecraft:diamond', 8]]]),
  Object.freeze([550, '天蓋大将', [['tengai:great_ward', 2], ['minecraft:netherite_ingot', 1], ['minecraft:enchanted_golden_apple', 2]]]),
  Object.freeze([900, '天下の守り手', [['tengai:keystone', 1], ['minecraft:totem_of_undying', 1], ['minecraft:enchanted_golden_apple', 3]]]),
  Object.freeze([1500, '天蓋を討つ者', [['tengai:keystone', 1], ['minecraft:nether_star', 1], ['minecraft:netherite_ingot', 2]]]),
]);

/** 戦功 → 位の番号（-1 はまだ位なし） */
export function meritRank(merit) {
  let r = -1;
  for (let i = 0; i < MERIT_RANKS.length; i++) if ((Number(merit) || 0) >= MERIT_RANKS[i][0]) r = i;
  return r;
}
export function rankName(r) {
  return r >= 0 ? MERIT_RANKS[r][1] : '無位';
}
/** 次の位までの戦功（いちばん上なら 0） */
export function meritToNext(merit) {
  const r = meritRank(merit);
  return r + 1 < MERIT_RANKS.length ? MERIT_RANKS[r + 1][0] - (Number(merit) || 0) : 0;
}

// 倒したときの戦功（敵の格：z 雑兵 / e 手練れ / c 将 / d 災厄）
export const KILL_MERIT = Object.freeze({ z: 1, e: 3, c: 15, d: 50 });
export function killMerit(rank, quirk) {
  const base = KILL_MERIT[rank] ?? 0;
  return quirk === 'iron' && (rank === 'c' || rank === 'd') ? base * 2 : base;
}

// 年代記の褒美：大きな出来事の近く（128 ブロック）にいた人に、戦功と品を配る
// 出来事の文（chronicle.js に渡す what）に合う最初の行を使う
export const CHRONICLE_REWARDS = Object.freeze([
  Object.freeze({ re: /守り抜かれた/, merit: 30, items: [['tengai:tenkou', 6], ['tengai:ward', 2]], label: '楔を守り抜いた' }),
  Object.freeze({ re: /天柱が崩された/, merit: 40, items: [['tengai:pillar_seal', 1], ['tengai:tenkou', 8]], label: '天柱を崩した' }),
  Object.freeze({ re: /天喰い「.+」が倒された/, merit: 60, items: [['tengai:tenkou', 10], ['minecraft:diamond', 3]], label: '天喰いを倒した' }),
  Object.freeze({ re: /裏天王」が倒された/, merit: 120, items: [['tengai:castle_relic', 2], ['minecraft:nether_star', 1]], label: '裏天王を倒した' }),
  Object.freeze({ re: /が倒れた$/, merit: 50, items: [['tengai:tenkou', 8], ['minecraft:netherite_scrap', 2]], label: '二柱を倒した' }),
  Object.freeze({ re: /大侵攻を退けた/, merit: 25, items: [['tengai:han_crest', 1], ['tengai:tenkou', 6]], label: '大侵攻を退けた' }),
  Object.freeze({ re: /寝返った/, merit: 10, items: [], label: '将を寝返らせた' }),
  Object.freeze({ re: /結末「.+」を迎えた/, merit: 100, items: [['minecraft:enchanted_golden_apple', 2], ['tengai:keystone', 1]], label: '周期を終えた' }),
]);
export function chronicleReward(what) {
  const s = String(what ?? '');
  return CHRONICLE_REWARDS.find(r => r.re.test(s));
}

// ---- 総位（天蓋戦争の位＋八界風記の探検家の位） ----------------------------
/** タグの一覧から、その接頭辞の番号を読む（なければ -1） */
export function tagRank(tags, prefix) {
  let best = -1;
  for (const t of tags ?? []) {
    if (typeof t !== 'string' || !t.startsWith(prefix)) continue;
    const n = Number(t.slice(prefix.length));
    if (Number.isInteger(n) && n > best) best = n;
  }
  return best;
}
/** 総位：位の数（位なしは 0）を足したもの。八界風記の探検家の位は 1 段を 0.5 として数える */
export function combinedRank(tengaiRank, hakkaiRank) {
  return Math.max(0, (tengaiRank ?? -1) + 1) + Math.floor(Math.max(0, (hakkaiRank ?? -1) + 1) / 2);
}
/** 連れて歩ける寝返った味方の数 */
export function allyCap(combined, armorFour = false) {
  return Math.min(8, 1 + Math.floor(Math.max(0, combined) / 2)) + (armorFour ? 2 : 0);
}
/** 寝返らせるのに要る総位（手練れ e は 1、将 c は 3。雑兵・災厄は寝返らない） */
export const YIELD_NEED = Object.freeze({ e: 1, c: 3 });
/**
 * 寝返らせられるか。理由つきで返す。
 * c：異形の定義（faction, rank）/ hpRatio：体力の割合 / staggered：崩れているか / turned：もう寝返っているか
 */
export function canYield({ c, hpRatio = 1, staggered = false, turned = false, combined = 0, allies = 0, cap = 1, quirk } = {}) {
  if (!c || turned) return { ok: false, why: 'none' };
  if (c.faction !== 'han' || !(c.rank in YIELD_NEED) || c.quiet) return { ok: false, why: 'never' };
  const low = quirk === 'lords' ? 0.4 : 0.3;
  if (!(hpRatio <= low || staggered)) return { ok: false, why: 'strong' };
  if (combined < YIELD_NEED[c.rank]) return { ok: false, why: 'rank', need: YIELD_NEED[c.rank] };
  if (allies >= cap) return { ok: false, why: 'full' };
  return { ok: true };
}

// ---- 周期の癖 -------------------------------------------------------------------
export const QUIRKS = Object.freeze({
  blood_moon: { name: '紅い月', text: '異形の攻撃が 2 割強いかわりに、倒すと素材を落としやすい' },
  swarm: { name: '群れの周期', text: '夜の部隊が 1.5 倍に増える。ほとんどが雑兵' },
  lords: { name: '将の周期', text: '手練れと将が出やすい。体力 4 割で寝返らせられる' },
  calm: { name: '凪の周期', text: '大侵攻の間がのびるが、来るときは将が 2 体' },
  starfall: { name: '星降り', text: '夜、ときどき空から星のかけらが降ってくる' },
  iron: { name: '鉄の周期', text: '異形の体幹が 3 割固い。将・災厄を倒した戦功が 2 倍' },
});
export const QUIRK_IDS = Object.freeze(Object.keys(QUIRKS));
/** 周期の番号から癖を決める（第 1 周期は癖なし） */
export function quirkOf(cycle) {
  const c = Math.floor(Number(cycle) || 1);
  if (c <= 1) return undefined;
  let h = (c * 2654435761) >>> 0;
  h ^= h >>> 15;
  return QUIRK_IDS[h % QUIRK_IDS.length];
}
export const quirkAttack = q => (q === 'blood_moon' ? 1.2 : 1);
export const quirkPoise = q => (q === 'iron' ? 1.3 : 1);
export const quirkSpawn = q => (q === 'swarm' ? 1.5 : 1);
export const quirkDropBonus = q => (q === 'blood_moon' ? 0.5 : 0);
export const quirkInvasionStretch = q => (q === 'calm' ? 1.5 : 1);
export const quirkCaptains = q => (q === 'calm' ? 2 : 1);
/** 格の抽選を寄せる：lords なら手練れ・将が出やすい、swarm なら雑兵ばかり */
export function quirkRankShift(q, r) {
  if (q === 'lords') return r === 'z' ? 'e' : r;
  if (q === 'swarm') return r === 'e' ? 'z' : r;
  return r;
}

// ---- 八界風記との相互利用 --------------------------------------------------------
// 八界風記の銘品：説明文の 1 行目が「【銘品・良品】」などになっている（八界風記 discovery_core.js の meiLore）
export const MEI_RANKS = Object.freeze(['良品', '逸品', '秘宝', '伝説']);
export const MEI_FOE_BONUS = Object.freeze([0.08, 0.14, 0.22, 0.32]);
/** 説明文から銘品の格（0〜3）を読む。銘品でなければ -1 */
export function meiRank(lore) {
  for (const line of lore ?? []) {
    const m = /【銘品・(良品|逸品|秘宝|伝説)】/.exec(String(line));
    if (m) return MEI_RANKS.indexOf(m[1]);
  }
  return -1;
}
/** 八界風記の伝説の銘品（専用の武器 hakkai:legend_N）は、説明文がなくても伝説として扱う */
export function meiRankOfItem(typeId, lore) {
  const r = meiRank(lore);
  if (r >= 0) return r;
  return /^hakkai:legend_[0-7]$/.test(String(typeId ?? '')) ? 3 : -1;
}
// 八界風記のボス（守護者・建造物の主・超大建造物の主・時の番人など）
export const HAKKAI_BOSS = /^hakkai:(?:time_warden|eclipse_colossus|fushi_chief|keeper_[0-9]|titan_lord_(?:[0-9]|1[0-9]|2[0-3])|warden_.+|(?:king_)?guardian_[0-7].*)$/;
export const ARM_HAKKAI_BONUS = 0.2;
export const isHakkaiBoss = typeId => HAKKAI_BOSS.test(String(typeId ?? ''));
