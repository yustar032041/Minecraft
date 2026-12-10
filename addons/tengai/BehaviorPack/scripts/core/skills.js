// 装備とスキル（M8）：天喰いの部位・裏の自分・天鉱から「印（しるし）」を作り、
// 天蓋の書で組み合わせて付ける。同じ印を重ねると段階が上がる（最大3）。
// 周期が進むと付けられる数が増える。ゲームの API を使わない純粋な関数だけを置く。

export const SIGILS = Object.freeze({
  kame: { name: '大亀の甲羅の印', item: 'tengai:sigil_kame', text: '高い所から着地すると地割れが走り、周りの敵を打ち上げる' },
  houten: { name: '崩天竜の角の印', item: 'tengai:sigil_houten', text: '落下中の会心の一撃で、相手に小さな隕石が落ちる' },
  hai: { name: '灰の巨人の核の印', item: 'tengai:sigil_hai', text: '攻撃した相手を燃やす' },
  uzu: { name: '渦の王の鱗の印', item: 'tengai:sigil_uzu', text: '攻撃すると、周りの敵を相手のほうへ引き寄せる' },
  uro: { name: '虚のかけらの印', item: 'tengai:sigil_uro', text: '攻撃を受けたとき、ときどき相手の背後へ跳ぶ' },
  tenkou: { name: '天鉱の印', item: 'tengai:sigil_tenkou', text: 'すべての攻撃に、防具を無視する固定ダメージが加わる' },
  ura: { name: '裏写しの印', item: 'tengai:sigil_ura', text: '反転軍と裏の自分に与えるダメージが大きくなる' },
});
export const SIGIL_IDS = Object.freeze(Object.keys(SIGILS));
export const MAX_LEVEL = 3;
export const LOADOUT_KEY = 'tengai:loadout';

export function slotsFor(cycle) {
  return Math.min(5, 2 + Math.max(0, (Number(cycle) || 1) - 1));
}

// { owned: { kame: 2, ... }（段階）, equipped: ['kame', ...] }
export function normalizeLoadout(raw, cycle = 1) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const owned = {};
  for (const id of SIGIL_IDS) {
    const v = Math.round(Number(r.owned?.[id]) || 0);
    if (v > 0) owned[id] = Math.min(MAX_LEVEL, v);
  }
  const equipped = (Array.isArray(r.equipped) ? r.equipped : [])
    .filter((id, i, a) => owned[id] && a.indexOf(id) === i)
    .slice(0, slotsFor(cycle));
  return { owned, equipped };
}

// 印のアイテムを使ったとき：持っていなければ覚え、持っていれば段階を上げる
export function learnSigil(loadout, id, cycle = 1) {
  const l = normalizeLoadout(loadout, cycle);
  if (!SIGILS[id]) return { loadout: l, changed: false };
  const before = l.owned[id] ?? 0;
  if (before >= MAX_LEVEL) return { loadout: l, changed: false };
  l.owned[id] = before + 1;
  if (!l.equipped.includes(id) && l.equipped.length < slotsFor(cycle)) l.equipped.push(id);
  return { loadout: normalizeLoadout(l, cycle), changed: true, level: before + 1 };
}

export function toggleSigil(loadout, id, cycle = 1) {
  const l = normalizeLoadout(loadout, cycle);
  if (!l.owned[id]) return l;
  if (l.equipped.includes(id)) l.equipped = l.equipped.filter(x => x !== id);
  else if (l.equipped.length < slotsFor(cycle)) l.equipped.push(id);
  return normalizeLoadout(l, cycle);
}

export function levelOf(loadout, id) {
  return loadout?.equipped?.includes(id) ? (loadout.owned?.[id] ?? 0) : 0;
}

/**
 * 攻撃したときの効果の強さ。戻り値：{ fixed, mult, burn, pull, meteor }
 * target：{ family: 'han'|'ura'|'kui'|'other' }, falling：プレイヤーが落下中か
 */
export function attackEffects(loadout, { family = 'other', falling = false } = {}) {
  const tenkou = levelOf(loadout, 'tenkou');
  const ura = levelOf(loadout, 'ura');
  const hai = levelOf(loadout, 'hai');
  const uzu = levelOf(loadout, 'uzu');
  const houten = levelOf(loadout, 'houten');
  return {
    fixed: tenkou ? 1 + tenkou : 0,
    mult: ura && (family === 'han' || family === 'ura') ? 1 + 0.15 * ura + (family === 'ura' ? 0.25 : 0) : 1,
    burn: hai ? 2 + hai * 2 : 0,
    pull: uzu ? 3 + uzu * 1.5 : 0,
    meteor: houten && falling ? 3 + houten * 2 : 0,
  };
}

// 攻撃を受けたときに跳ぶ確率（虚の印）
export const dodgeChance = loadout => [0, 0.12, 0.2, 0.3][levelOf(loadout, 'uro')];
// 着地の地割れ（大亀の印）：必要な落下の高さと、威力
export function quakeOnLanding(loadout, fallDistance) {
  const lv = levelOf(loadout, 'kame');
  if (!lv || fallDistance < 4) return undefined;
  return { radius: 3 + lv, damage: 3 + lv * 2 + Math.min(8, Math.floor(fallDistance / 3)) };
}
