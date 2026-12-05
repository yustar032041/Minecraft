// 天蓋戦争（別のアドオン）との連携（v7.2.7）。
// 天蓋戦争は scriptevent で次の知らせを送ってくる：
//   tengai:hello     … 本文は天蓋戦争の版（例 "1.3.0"）。一緒に入っていることがわかる
//   tengai:boss      … {"id":エンティティID,"rank":"c"|"d","name":表示名,"poise":体幹}
//                      将（c）・災厄（d）が現れた / 姿を変えた。図鑑の敵は体（tengai:b_<体>）を
//                      雑魚と共有しているので、種類ではなくエンティティごとに大物として扱う
//   tengai:boss_end  … {"id":エンティティID} 倒れた・消えた
//   tengai:heavy     … 重い処理（巨体・城）の始まりと終わり（今は読むだけ）
// ここで覚えた大物は、体幹（combat_poise.js）と被ダメージの床（hostile_pressure.js）で
// 八界風記のボスと同じ扱いになる。ワールドには何も書かない（読み込み直すと天蓋戦争が知らせ直す）。

// 種類で決まる天蓋戦争の大物（巨体・柱の守り手・裏天皇・巨体の化身）
export const TENGAI_MAJOR_TYPES = /^tengai:(?:ura_tenno|pillar_guardian|kui_(?:hai|houten|kame|uro|uzu)|dragon_form|wither_form)$/;
export const TENGAI_MAJOR_POISE = Object.freeze({
  'tengai:ura_tenno': 260, 'tengai:pillar_guardian': 150, 'tengai:dragon_form': 220, 'tengai:wither_form': 220,
});
export const TENGAI_GIANT_POISE = 220;
const MAX_BOSSES = 64;
const bosses = new Map(); // エンティティID -> {rank, name, poise, at}
let tengaiVersion = '';

export const tengaiPresent = () => tengaiVersion !== '';
export const tengaiVersionText = () => tengaiVersion;
export function tengaiBoss(id) { return id === undefined ? undefined : bosses.get(String(id)); }
export function tengaiBossCount() { return bosses.size; }

// 種類（静的）か、知らせ（動的）で大物か
export function isTengaiMajor(entityOrType) {
  try {
    if (typeof entityOrType === 'string') return TENGAI_MAJOR_TYPES.test(entityOrType);
    if (!entityOrType) return false;
    return TENGAI_MAJOR_TYPES.test(entityOrType.typeId ?? '') || bosses.has(String(entityOrType.id));
  } catch { return false; }
}
// 大物の体幹。大物でなければ undefined
export function tengaiPoise(entity) {
  try {
    const b = bosses.get(String(entity?.id));
    if (b) return b.poise;
    const t = entity?.typeId ?? '';
    if (Object.hasOwn(TENGAI_MAJOR_POISE, t)) return TENGAI_MAJOR_POISE[t];
    if (TENGAI_MAJOR_TYPES.test(t)) return TENGAI_GIANT_POISE;
  } catch { /* 読めない */ }
  return undefined;
}

const clampPoise = v => (Number.isFinite(v) ? Math.max(60, Math.min(400, Math.round(v))) : 150);
// 知らせを 1 つ処理する（試験から直接呼べるように、イベントの形に依らない）
export function handleTengaiEvent(id, message, now = 0) {
  if (typeof id !== 'string' || !id.startsWith('tengai:')) return false;
  if (id === 'tengai:hello') {
    tengaiVersion = String(message ?? '').slice(0, 16) || '?';
    return true;
  }
  if (id !== 'tengai:boss' && id !== 'tengai:boss_end') return false;
  let data;
  try { data = JSON.parse(message ?? ''); } catch { return false; }
  if (!data || data.id === undefined) return false;
  if (!tengaiVersion) tengaiVersion = '?';
  const key = String(data.id);
  if (id === 'tengai:boss_end') return bosses.delete(key);
  if (!bosses.has(key) && bosses.size >= MAX_BOSSES) {
    // 古いものから忘れる（消えた知らせを取りこぼしても増え続けない）
    let oldKey, oldAt = Infinity;
    for (const [k, b] of bosses) if (b.at < oldAt) { oldAt = b.at; oldKey = k; }
    bosses.delete(oldKey);
  }
  bosses.set(key, {
    rank: data.rank === 'd' ? 'd' : 'c',
    name: String(data.name ?? '').slice(0, 48),
    poise: clampPoise(Number(data.poise)),
    at: now,
  });
  return true;
}

export function setupTengaiLink({ system }) {
  try {
    system.afterEvents.scriptEventReceive.subscribe(ev => {
      try { handleTengaiEvent(ev.id, ev.message, system.currentTick); } catch { /* 知らせが読めなくても遊べる */ }
    }, { namespaces: ['tengai'] });
  } catch { /* scriptevent が使えない環境 */ }
}

// 試験用
export function resetTengaiLink() { bosses.clear(); tengaiVersion = ''; }
