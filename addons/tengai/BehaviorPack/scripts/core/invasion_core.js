// 大侵攻（v1.0.0）：物語が進むと、決まった間隔の夜に大きな軍勢が攻めてくる。設定では止められない（いつも厳しい）。
// ゲームの API を使わない純粋な関数だけを置く。ゲームへのつなぎは invasion.js。

/** 次の大侵攻までの日数。序章は来ない。第一章は 4 日ごと、第二章は 3 日ごと、第三章は 2 日ごと */
export function invasionInterval(chapter) {
  if (chapter <= 0) return Infinity;
  return Math.max(2, 5 - chapter);
}

/** この夜に大侵攻が来るか。day は物語の日数、lastDay は前に来た日 */
export function invasionDue({ day, lastDay = -99, chapter = 0, stretch = 1 }) {
  return day - lastDay >= Math.ceil(invasionInterval(chapter) * stretch);
}

/** 軍勢の大きさ（spawnInvaders の size。1 で 4〜5 体）と波の数・将の数 */
export function invasionPlan({ chapter = 1, cycle = 1, players = 1 }) {
  const size = 1.5 + chapter * 0.75 + (cycle - 1) * 0.5 + Math.max(0, players - 1) * 0.4;
  return {
    size: Math.round(size * 100) / 100,
    waves: Math.min(5, 2 + chapter + Math.max(0, cycle - 1)),
    captains: Math.min(3, 1 + Math.floor((chapter + cycle - 1) / 2)),
    gap: 20 * 40,
  };
}
