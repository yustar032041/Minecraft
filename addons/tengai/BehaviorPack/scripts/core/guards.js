// 広い守り（v1.0.0）：設定に関係なく、いつでも働く地形の守り。ゲームの API を使わない純粋な関数だけを置く。
//   結界石（tengai:ward）      … 半径 16。重ねて置くと 1 つ増えるごとに半径 +4（最大 32）
//   楔（壊れていないもの）      … 半径 24。楔のまわりの村や畑は、楔が立っている限り壊れない
//   崩した天柱の跡（聖域）      … 半径 40。天柱を崩すと、その跡が広い聖域になる
// 天鎮めの灯（shizume.js の lampGuards）と八界風記の構造物の守りは、ここではなく destruction.js で見る。
export const WARD_BASE = 16;
export const WARD_STEP = 4;
export const WARD_MAX = 32;
export const KUSABI_RADIUS = 24;
export const SANCTUARY_RADIUS = 40;
export const MAX_SANCTUARIES = 32;

/** 近く（8 ブロック以内）に置かれた結界石の数で半径が伸びる */
export function wardRadius(list, w) {
  let n = 0;
  for (const o of list) if (o.d === w.d && (o.x - w.x) ** 2 + (o.z - w.z) ** 2 <= 64) n++;
  return Math.min(WARD_MAX, WARD_BASE + WARD_STEP * Math.max(0, n - 1));
}

/** その場所（x, z）が守られていれば、守っているものの名前を返す */
export function guardAt(dimId, x, z, { wards = [], kusabi = [], sanctuaries = [] } = {}) {
  for (const w of wards) {
    if (w.d !== dimId) continue;
    const r = wardRadius(wards, w);
    if ((w.x - x) ** 2 + (w.z - z) ** 2 <= r * r) return 'ward';
  }
  for (const k of kusabi) {
    if (k.state !== 'intact' || k.dimId !== dimId) continue;
    if ((k.x - x) ** 2 + (k.z - z) ** 2 <= KUSABI_RADIUS * KUSABI_RADIUS) return 'kusabi';
  }
  for (const s of sanctuaries) {
    if (s.d !== dimId) continue;
    if ((s.x - x) ** 2 + (s.z - z) ** 2 <= SANCTUARY_RADIUS * SANCTUARY_RADIUS) return 'sanctuary';
  }
  return undefined;
}

/** 聖域を足す（同じ場所は 1 つにまとめ、古いものから消す） */
export function addSanctuary(list, s) {
  const out = (Array.isArray(list) ? list : []).filter(o => !(o.d === s.d && (o.x - s.x) ** 2 + (o.z - s.z) ** 2 < 16 * 16));
  out.push({ d: s.d, x: Math.round(s.x), z: Math.round(s.z) });
  return out.slice(-MAX_SANCTUARIES);
}
