// 天鎮めの灯（あましずめのひ）の決まりごと（v1.5.0）。ゲームの中で作って置く「対処法」で、設定ではない。
// ・灯は「鎮めの力」を最大 4 つためられる。天鉱のかけらで 2 つ足せる。
// ・力が 1 つ以上あれば、まわり RADIUS ブロックの地形は落ちてきた裏界・隕石・天喰い・虚ろ人に壊されない。
// ・落ちてくる裏界が灯の守りにかかると、灯は力を 1 つ使って空へ光を放ち、島をそらす（守りの外へ落ちる）。
//   そらした島からも反転軍は降りてくるので、戦いは避けられない。
export const SHIZUME = Object.freeze({ radius: 40, max: 4, start: 2, refill: 2, margin: 6 }); // v1.1.0 守りを 28 → 40 に広げた

const sq = v => v * v;

export function lampAt(lamps, dimId, loc) {
  return lamps.find(l => l.d === dimId && l.x === loc.x && l.y === loc.y && l.z === loc.z);
}

// その場所を守っている（力の残っている）灯
export function guardingLamp(lamps, dimId, x, z, reach = 0) {
  let best, bestD = Infinity;
  for (const l of lamps) {
    if (l.d !== dimId || !(l.c > 0)) continue;
    const d = sq(l.x + 0.5 - x) + sq(l.z + 0.5 - z);
    if (d <= sq(SHIZUME.radius + reach) && d < bestD) { best = l; bestD = d; }
  }
  return best;
}

export function shielded(lamps, dimId, x, z) {
  return Boolean(guardingLamp(lamps, dimId, x, z));
}

/**
 * 落ちてくる島（半径 islandR）が守りにかかるとき、そらしたあとの落ちる場所を返す。かからなければ undefined。
 * 近くの灯すべての守りの外に出るまで、灯から遠ざかる向きへ押し出す。
 */
export function deflect(lamps, dimId, at, islandR) {
  const first = guardingLamp(lamps, dimId, at.x, at.z, islandR);
  if (!first) return undefined;
  let p = { x: at.x, z: at.z };
  for (let step = 0; step < 6; step++) {
    const l = guardingLamp(lamps, dimId, p.x, p.z, islandR);
    if (!l) break;
    let dx = p.x - (l.x + 0.5), dz = p.z - (l.z + 0.5);
    let len = Math.hypot(dx, dz);
    if (len < 0.5) { dx = 1; dz = 0; len = 1; }
    const need = SHIZUME.radius + islandR + SHIZUME.margin;
    p = { x: l.x + 0.5 + (dx / len) * need, z: l.z + 0.5 + (dz / len) * need };
  }
  return { lamp: first, x: Math.floor(p.x) + 0.5, z: Math.floor(p.z) + 0.5 };
}

export function addCharge(c, n) {
  return Math.max(0, Math.min(SHIZUME.max, (c | 0) + n));
}
