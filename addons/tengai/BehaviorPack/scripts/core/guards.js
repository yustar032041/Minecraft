// 広い守り（v1.0.0・v1.1.0 で広げた）：設定に関係なく、いつでも働く地形の守り。ゲームの API を使わない純粋な関数だけを置く。
//   結界石（tengai:ward）         … 半径 32。近く（8 ブロック以内）に重ねて置くと 1 つ増えるごとに +8（最大 64）
//   大結界の柱（tengai:great_ward）… 半径 96。落ちてくる裏界・せり上がる底界もそらす
//   天守の要石（tengai:keystone）  … 半径 160。落ちてくる裏界もそらす。拠点や町をまるごと守れる
//   楔（壊れていないもの）         … 半径 48。楔のまわりの村や畑は、楔が立っている限り壊れない
//   崩した天柱の跡（聖域）         … 半径 64。天柱を崩すと、その跡が広い聖域になる
//   結界の縄張り図（v1.1.0）      … 自分で 2 つの角を選んだ四角（一辺 512 まで）。持てる数は戦功の位で増える
// どの守りも上下は無制限：横（x, z）だけで判定するので、空の上でも地の底でも、範囲の中なら守られる。
// 守るのは地形だけ（敵はふつうに来る）。天鎮めの灯（shizume.js の lampGuards）と八界風記の構造物の守りは destruction.js で見る。
export const WARD_BASE = 32;
export const WARD_STEP = 8;
export const WARD_MAX = 64;
export const GREAT_WARD_RADIUS = 96;
export const KEYSTONE_RADIUS = 160;
export const KUSABI_RADIUS = 48;
export const SANCTUARY_RADIUS = 64;
export const MAX_SANCTUARIES = 32;
export const MAX_WARDS = 160;

// 守りの石の種類：t が無いものは前の版の結界石
export const WARD_KINDS = Object.freeze({
  ward: { block: 'tengai:ward', name: '結界石' },
  great: { block: 'tengai:great_ward', name: '大結界の柱', radius: GREAT_WARD_RADIUS, deflect: true },
  key: { block: 'tengai:keystone', name: '天守の要石', radius: KEYSTONE_RADIUS, deflect: true },
});
export const WARD_BLOCKS = Object.freeze(Object.fromEntries(Object.entries(WARD_KINDS).map(([k, v]) => [v.block, k])));
export const kindOf = w => (w && WARD_KINDS[w.t] ? w.t : 'ward');

/** 守りの石の半径。結界石は近く（8 ブロック以内）に置かれた結界石の数で伸びる */
export function wardRadius(list, w) {
  const k = kindOf(w);
  if (k !== 'ward') return WARD_KINDS[k].radius;
  let n = 0;
  for (const o of list) if (kindOf(o) === 'ward' && o.d === w.d && (o.x - w.x) ** 2 + (o.z - w.z) ** 2 <= 64) n++;
  return Math.min(WARD_MAX, WARD_BASE + WARD_STEP * Math.max(0, n - 1));
}

// ---- 結界の縄張り図 --------------------------------------------------------------
export const TERRITORY_MAX_SIDE = 512;
export const TERRITORY_KEY = 'tengai:territories';
export const MAX_TERRITORIES_TOTAL = 64;
/** 1 人が持てる縄張りの数（戦功の位 r：-1 は無位）。無位でも 1 つ、いちばん上で 8 つ */
export function territoryCap(rank) {
  return Math.min(8, Math.max(1, 2 + Math.floor(rank ?? -1)));
}
/** 2 つの角から縄張りを作る。大きすぎ・別の世界ならエラーの理由を返す */
export function makeTerritory(dimId, a, b, owner, ownerName, name) {
  if (!a || !b) return { ok: false, why: 'corner' };
  if (a.d !== dimId || b.d !== dimId) return { ok: false, why: 'dim' };
  const x1 = Math.min(a.x, b.x), x2 = Math.max(a.x, b.x), z1 = Math.min(a.z, b.z), z2 = Math.max(a.z, b.z);
  const w = x2 - x1 + 1, l = z2 - z1 + 1;
  if (w > TERRITORY_MAX_SIDE || l > TERRITORY_MAX_SIDE) return { ok: false, why: 'big', w, l };
  return { ok: true, t: { d: dimId, x1, z1, x2, z2, owner: String(owner), on: String(ownerName ?? ''), name: String(name ?? '縄張り').slice(0, 24) } };
}
export const territorySize = t => ({ w: t.x2 - t.x1 + 1, l: t.z2 - t.z1 + 1 });
export const inTerritory = (t, dimId, x, z) => t.d === dimId && x >= t.x1 && x < t.x2 + 1 && z >= t.z1 && z < t.z2 + 1;
/** 縄張りを足す（持ち主ごとの数と、全体の数を確かめる） */
export function addTerritoryTo(list, t, cap) {
  const all = Array.isArray(list) ? list : [];
  if (all.filter(o => o.owner === t.owner).length >= cap) return { ok: false, why: 'cap', list: all };
  if (all.length >= MAX_TERRITORIES_TOTAL) return { ok: false, why: 'total', list: all };
  return { ok: true, list: [...all, t] };
}

/** その場所（x, z）が守られていれば、守っているものの名前を返す（高さは見ない） */
export function guardAt(dimId, x, z, { wards = [], kusabi = [], sanctuaries = [], territories = [] } = {}) {
  for (const t of territories) if (inTerritory(t, dimId, x, z)) return 'territory';
  for (const w of wards) {
    if (w.d !== dimId) continue;
    const r = wardRadius(wards, w);
    if ((w.x - x) ** 2 + (w.z - z) ** 2 <= r * r) return kindOf(w) === 'ward' ? 'ward' : kindOf(w);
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

/**
 * 落ちてくる島（半径 islandR）が、大結界の柱・天守の要石の守りにかかるか。かかるなら、そらしたあとの落ちる場所を返す。
 * 力の数はなく、何度でもそらす（天鎮めの灯との違い）。
 */
export function deflectByWards(wards, dimId, at, islandR, margin = 6) {
  const big = wards.filter(w => w.d === dimId && WARD_KINDS[kindOf(w)].deflect);
  const hit = p => big.find(w => (w.x + 0.5 - p.x) ** 2 + (w.z + 0.5 - p.z) ** 2 <= (wardRadius(wards, w) + islandR) ** 2);
  const first = hit(at);
  if (!first) return undefined;
  let p = { x: at.x, z: at.z };
  for (let step = 0; step < 8; step++) {
    const w = hit(p);
    if (!w) break;
    let dx = p.x - (w.x + 0.5), dz = p.z - (w.z + 0.5);
    let len = Math.hypot(dx, dz);
    if (len < 0.5) { dx = 1; dz = 0; len = 1; }
    const need = wardRadius(wards, w) + islandR + margin;
    p = { x: w.x + 0.5 + (dx / len) * need, z: w.z + 0.5 + (dz / len) * need };
  }
  return { ward: first, x: Math.floor(p.x) + 0.5, z: Math.floor(p.z) + 0.5 };
}

/** 守りの石を足す（同じ場所は置き換え、多すぎたら古い結界石から消す。大結界の柱・天守の要石は消さない） */
export function addWardTo(list, w) {
  const out = (Array.isArray(list) ? list : []).filter(o => !(o.d === w.d && o.x === w.x && o.y === w.y && o.z === w.z));
  out.push(w.t && w.t !== 'ward' ? { d: w.d, x: w.x, y: w.y, z: w.z, t: w.t } : { d: w.d, x: w.x, y: w.y, z: w.z });
  while (out.length > MAX_WARDS) {
    const i = out.findIndex(o => kindOf(o) === 'ward');
    out.splice(i >= 0 ? i : 0, 1);
  }
  return out;
}

/** 聖域を足す（同じ場所は 1 つにまとめ、古いものから消す） */
export function addSanctuary(list, s) {
  const out = (Array.isArray(list) ? list : []).filter(o => !(o.d === s.d && (o.x - s.x) ** 2 + (o.z - s.z) ** 2 < 16 * 16));
  out.push({ d: s.d, x: Math.round(s.x), z: Math.round(s.z) });
  return out.slice(-MAX_SANCTUARIES);
}
