// 物語全体の状態（M5〜M7・M9）：楔、章の進み方、天喰いの目覚め、ウィザーの首、二柱、結末と周期。
// ゲームの API を使わない純粋な関数だけを置く。
import { hash01 } from './mirror_core.js';

export const WORLD_KEY = 'tengai:world';

export const GIANTS = Object.freeze({
  kame: { id: 'tengai:kui_kame', name: '地鳴りの大亀', disaster: '一歩ごとに地震を起こし、峡谷を残す' },
  houten: { id: 'tengai:kui_houten', name: '崩天竜', disaster: '空を裂いて隕石の雨を降らせる' },
  hai: { id: 'tengai:kui_hai', name: '灰の巨人', disaster: '噴火を呼び、森を灰の荒野にする' },
  uzu: { id: 'tengai:kui_uzu', name: '渦の王', disaster: '大渦で海岸を削り、陸を沈める' },
  uro: { id: 'tengai:kui_uro', name: '虚', disaster: '通った地形を消し、奈落を残す' },
});
export const GIANT_ORDER = Object.freeze(['kame', 'houten', 'hai', 'uzu', 'uro']);

export const ENDINGS = Object.freeze({
  reseal: { name: '再封印', text: '楔は打ち直され、裏界は空の彼方へ退いた。だが、打ち直した楔のひずみが残った。' },
  union: { name: '天地合一', text: '表と裏は混ざり合い、新しい世界になった。三つの首は一つに戻り、白き王として眠った。' },
  inversion: { name: '世界の裏返り', text: '世界は裏返った。次に空へ現れるのは、あなたの世界だ。' },
});

// 前の結末 → 次の周期の始まり
export const THREATS = Object.freeze({
  none: { name: '天が裂ける', from: '空' },
  reseal: { name: '二重の裏界', from: '空（2倍の落下）' },
  union: { name: '底界のせり上がり', from: '地の底' },
  inversion: { name: '攻守の入れ替わり', from: '空（かつての表の世界）' },
});

export const kusabiCount = cycle => (cycle <= 1 ? 7 : cycle === 2 ? 9 : 12);

const KUSABI_NAMES = ['白鷺', '黒鉄', '朱雀', '青嵐', '月影', '鳴神', '霜月', '天狼', '琥珀', '紫苑', '若葉', '暁'];

/**
 * 楔の配置。地上に（全体 − 3）本、ネザーに2本、エンドに1本。
 * 周期が進むほど外側に打ち直されるので、物語のたびに世界が広がる。
 */
export function kusabiLayout(cycle, seed, center = { x: 0, z: 0 }) {
  const n = kusabiCount(cycle);
  const over = n - 3;
  const list = [];
  const base = 420 + (cycle - 1) * 260;
  for (let i = 0; i < over; i++) {
    const a = (i / over) * Math.PI * 2 + hash01(seed, cycle, i, 11) * 0.8;
    const d = base + hash01(seed, cycle, i, 12) * 360;
    list.push({ id: i, dim: 'o', x: Math.round(center.x + Math.cos(a) * d), z: Math.round(center.z + Math.sin(a) * d) });
  }
  for (let i = 0; i < 2; i++) {
    const a = hash01(seed, cycle, i, 21) * Math.PI * 2;
    const d = 90 + hash01(seed, cycle, i, 22) * 110 + (cycle - 1) * 30;
    list.push({ id: over + i, dim: 'n', x: Math.round(center.x / 8 + Math.cos(a) * d), z: Math.round(center.z / 8 + Math.sin(a) * d) });
  }
  list.push({ id: n - 1, dim: 'e', x: 0, z: 36 });
  return list.map((k, i) => ({
    ...k, name: KUSABI_NAMES[(i + cycle * 3) % KUSABI_NAMES.length], hp: 100, state: 'intact', built: false, y: undefined,
  }));
}

export function newWorld(cycle = 1, seed = 0, center = { x: 0, z: 0 }, previousEnding = 'none') {
  return {
    version: 1,
    cycle,
    threat: THREATS[previousEnding] ? previousEnding : 'none',
    kusabi: kusabiLayout(cycle, seed, center),
    skulls: { omote: 0, han: 0, kui: 0 },
    witherForm: null,          // 'blade'（楔の刃）/ 'ura'（裏の枯れ王）/ 'king'（枯れ王）
    giants: [],                // { type, state: 'sleeping'|'awake'|'dead', x, z, elder }
    islands: 0,                // 落ちてきた島の数
    pillarsBroken: 0,
    siegeTarget: -1,           // 今夜狙われている楔
    castle: null,              // { x, y, z, built }
    finalDone: false,
    lastEnding: null,
  };
}

export function normalizeWorld(raw, seed = 0) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.kusabi)) return newWorld(1, seed);
  const w = { ...newWorld(Number(raw.cycle) || 1, seed), ...raw };
  w.skulls = { omote: 0, han: 0, kui: 0, ...(raw.skulls ?? {}) };
  w.giants = Array.isArray(raw.giants) ? raw.giants.filter(g => GIANTS[g?.type]) : [];
  return w;
}

export const intactKusabi = w => w.kusabi.filter(k => k.state === 'intact').length;
export const brokenKusabi = w => w.kusabi.filter(k => k.state === 'broken').length;

/**
 * 章の進み方。章は日数ではなく世界の状態で進む。
 * ctx: { days（物語が始まってからの日数）, totals（worldTotals の結果） }
 */
export function nextChapter(chapter, w, ctx = {}) {
  const days = Number(ctx.days) || 0;
  const t = ctx.totals ?? { omote: 0.34, han: 0.33, kui: 0.33 };
  const broken = brokenKusabi(w);
  if (chapter === 0 && ((w.islands >= 1 && days >= 1) || days >= 2)) return 1;
  if (chapter === 1 && (broken >= 3 || t.kui > 0.36 || days >= 9)) return 2;
  if (chapter === 2 && (broken >= 5 || Math.max(t.omote, t.han, t.kui) > 0.6 || days >= 18)) return 3;
  return chapter;
}

// 結末（勢力のバランスで決まる）。楔が全部砕けたら、勢力に関係なく「世界の裏返り」
export function endingFor(totals, w) {
  if (w && intactKusabi(w) === 0) return 'inversion';
  const { omote, han, kui } = totals;
  if (omote >= Math.max(han, kui) + 0.1) return 'reseal';
  if (han >= Math.max(omote, kui) + 0.1) return 'inversion';
  return 'union';
}

// 二柱がどちらに付くか
export function dragonSide(totals) {
  const top = ['omote', 'han', 'kui'].sort((a, b) => totals[b] - totals[a])[0];
  return top === 'omote' ? 'ally' : top === 'han' ? 'enemy' : 'eaten';
}

// ウィザーの首：最初に3つそろえた勢力で目覚め方が決まる
export function witherAwakening(skulls) {
  for (const [f, form] of [['omote', 'blade'], ['han', 'ura'], ['kui', 'king']]) {
    if ((skulls[f] ?? 0) >= 3) return form;
  }
  return null;
}

export const WITHER_FORMS = Object.freeze({
  blade: { name: '楔の刃', side: 'ally', variant: 0 },
  ura: { name: '裏の枯れ王', side: 'han', variant: 1 },
  king: { name: '枯れ王', side: 'kui', variant: 2 },
});

/**
 * 目覚める天喰いを決める。第二章から。周期1は大亀から1体ずつ、
 * 周期が進むほど同時に目覚める数が増え、古き天喰い（前の周期の生き残り）が先に戻る。
 */
export function giantsToWake(w, chapter, days, oldGiants = []) {
  if (chapter < 2) return [];
  const awakeOrDone = new Set(w.giants.map(g => g.type));
  const limit = Math.min(5, (w.cycle >= 3 ? 2 : 1) + Math.floor(Math.max(0, days - 9) / 3) + (chapter >= 3 ? 1 : 0) + (w.cycle - 1));
  const order = [...oldGiants.map(g => g.type), ...GIANT_ORDER].filter((t, i, a) => a.indexOf(t) === i);
  const alive = w.giants.filter(g => g.state !== 'dead').length;
  const out = [];
  for (const t of order) {
    if (out.length + alive >= limit) break;
    if (!awakeOrDone.has(t)) out.push(t);
  }
  return out;
}

// 周期の強さ（端末の重さの限界を超える分は、数ではなく強さで上げ続ける）
export function cyclePower(cycle) {
  const c = Math.max(1, cycle);
  return { hp: 1 + (c - 1) * 0.35, damage: 1 + (c - 1) * 0.25, extraUnits: Math.min(6, c - 1), elder: Math.min(3, c - 1) };
}

/**
 * 結末のあと、次の周期の世界を作る。倒しきれなかった天喰いは「古き天喰い」として残る。
 */
export function nextCycleWorld(w, ending, seed, center) {
  const next = newWorld(w.cycle + 1, seed, center, ending);
  next.oldGiants = w.giants
    .filter(g => g.state !== 'dead')
    .map(g => ({ type: g.type, elder: Math.min(3, (g.elder ?? 0) + 1) }));
  next.lastEnding = ending;
  return next;
}

// 夜ごとに落ちる島の数（v1.5.0：ひと晩に何度も落ちてくる。反転軍の力・章・周期で増え、再封印のあとは二重の裏界で 1.5 倍）
export const ISLANDS_MAX = 8;
export function islandsTonight(hanShare, chapter, w) {
  let n = 2 + Math.min(3, Math.max(0, chapter));
  n += hanShare > 0.5 ? 2 : hanShare > 0.25 ? 1 : 0;
  n += Math.min(2, Math.max(0, (w?.cycle ?? 1) - 1));
  if (w?.threat === 'reseal') n = Math.ceil(n * 1.5);
  return Math.min(ISLANDS_MAX, n);
}

/**
 * ひと晩の落下の予定（時刻 = world.getTimeOfDay() の値）。夜（13000〜23000）に間をあけて並べる。
 * 最初の 1 つは大きな島、それ以外は大小を混ぜる（重さと見た目の変化のため）。
 */
export function nightPlan(n, rand = Math.random) {
  const from = 13300, to = 22500;
  const step = (to - from) / Math.max(1, n);
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push({ at: Math.round(from + i * step + rand() * step * 0.6), small: i > 0 && rand() < 0.45 });
  }
  return out;
}

// 楔の防衛戦：誰も守っていない楔は、反転軍の力に応じて夜ごとに削られる
export function siegeDamage(hanShare, defended, w) {
  if (defended) return 0;
  return Math.round(18 + hanShare * 40 + (w.cycle - 1) * 6);
}
