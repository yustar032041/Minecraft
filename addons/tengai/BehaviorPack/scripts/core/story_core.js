// 物語の進み方の計算（ゲームの API を使わない純粋な関数）。

export const STORY_KEY = 'tengai:story';

export const CHAPTERS = Object.freeze([
  { id: 0, name: '序章', title: '天が裂ける' },
  { id: 1, name: '第一章', title: '楔をめぐる戦い' },
  { id: 2, name: '第二章', title: '災厄の目覚め' },
  { id: 3, name: '第三章', title: '天地の決戦' },
]);

export function newStory() {
  return { started: false, startedDay: -1, chapter: 0, cycle: 1, ref: 64 };
}

export function normalizeStory(raw) {
  const base = newStory();
  const s = raw && typeof raw === 'object' ? raw : {};
  const int = (v, d) => (Number.isInteger(v) ? v : d);
  return {
    started: s.started === true,
    startedDay: int(s.startedDay, base.startedDay),
    chapter: Math.min(CHAPTERS.length - 1, Math.max(0, int(s.chapter, base.chapter))),
    cycle: Math.max(1, int(s.cycle, base.cycle)),
    ref: referenceY(s.ref),
  };
}

// world.getDay() は 0 から数えるので、「3日目」は getDay() が 2 になったとき
export function shouldStart({ day, startDay, started }) {
  return !started && Number.isFinite(day) && day + 1 >= startDay;
}

export function daysUntilStart(day, startDay) {
  return Math.max(0, startDay - (day + 1));
}

export function dayLabel(day) {
  return `${Math.max(0, Math.floor(day)) + 1}日目`;
}

// 裏界の写し方の基準になる高さ（物語が始まったときのプレイヤーの足元の地表）
export function referenceY(surfaceY) {
  const y = Math.round(Number(surfaceY));
  if (!Number.isFinite(y)) return 64;
  return Math.min(120, Math.max(48, y));
}

export function chapterLabel(story) {
  const s = normalizeStory(story);
  if (!s.started) return 'まだ始まっていない';
  const c = CHAPTERS[s.chapter];
  return `第${s.cycle}周期　${c.name}「${c.title}」`;
}
