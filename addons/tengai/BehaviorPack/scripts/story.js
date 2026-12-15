// 物語の進行（M9）：始まり（3日目）・章の進み方・結末・次の周期・裏の記録。
// 章は日数だけではなく、世界の状態（砕けた楔の数・勢力のバランス）で進む。
import { system, world } from '@minecraft/server';
import { ActionFormData } from '@minecraft/server-ui';
import { CHAPTERS, referenceY, shouldStart } from './core/story_core.js';
import { ENDINGS, THREATS, endingFor, intactKusabi, newWorld, nextChapter, nextCycleWorld } from './core/world_state.js';
import { planTransform } from './core/destruction_core.js';
import { RECORDS } from './core/texts.js';
import { getSettings, getStory, getWorld, saveStory, saveWorld } from './store.js';
import { enqueue } from './destruction.js';
import { NETHER, OVERWORLD, THE_END, currentDay, dim, seedNum, soundAll, storyPlayers, surfaceY, tellAll, titleAll } from './common.js';
import { totals } from './world_change.js';
import { chronicle } from './chronicle.js';
import { setFinalHandler } from './castle.js';

const RECORD_KEY = 'tengai:records';

function centerOf() {
  const p = storyPlayers(OVERWORLD)[0];
  return p ? { x: Math.round(p.location.x), z: Math.round(p.location.z) } : { x: 0, z: 0 };
}

export function startStory(reason = 'day') {
  const story = getStory();
  if (story.started) return false;
  const anchor = storyPlayers(OVERWORLD)[0];
  let ref = 64;
  try { if (anchor) ref = surfaceY(anchor.dimension, Math.floor(anchor.location.x), Math.floor(anchor.location.z)) ?? 64; } catch { /* 64 */ }
  saveStory({ ...story, started: true, startedDay: currentDay(), chapter: 0, ref: referenceY(ref) });
  const w = getWorld();
  // 最初の周期は、楔をプレイヤーのまわりに配置し直す（まだ1本も建っていなければ）
  if (!w.kusabi?.length || (!w.lastEnding && !w.kusabi.some(k => k.built))) saveWorld(newWorld(story.cycle, seedNum(), centerOf(), w.lastEnding ?? 'none'));
  const threat = THREATS[getWorld().threat] ?? THREATS.none;
  titleAll(`§c${threat.name}`, `§7第${story.cycle}周期が始まる`);
  soundAll('ambient.weather.thunder', undefined, undefined, 99999, { volume: 1 });
  soundAll('mob.enderdragon.growl', undefined, undefined, 99999, { volume: 0.6, pitch: 0.6 });
  tellAll('§6[天蓋戦争]§r 空が裂けた。夜になると、空の向こうの「裏界」のかけらが落ちてくる。');
  tellAll('§7天蓋の書の「遊び方」と「楔」を見ておこう。世界には楔があり、夜ごとに反転軍が狙ってくる。');
  chronicle(`${threat.name}（第${story.cycle}周期の始まり）`, OVERWORLD, anchor?.location);
  console.warn(`[天蓋戦争] 物語開始（${reason}）`);
  return true;
}

function checkStart() {
  const story = getStory();
  if (story.started || !world.getAllPlayers().length) return;
  if (shouldStart({ day: currentDay(), startDay: getSettings().startDay, started: story.started })) startStory('day');
}

export function advanceChapter(force = false) {
  const story = getStory();
  if (!story.started) return false;
  const w = getWorld();
  const days = Math.max(0, currentDay() - story.startedDay);
  const next = force ? Math.min(3, story.chapter + 1) : nextChapter(story.chapter, w, { days, totals: totals() });
  if (next === story.chapter) return false;
  saveStory({ ...story, chapter: next });
  const c = CHAPTERS[next];
  titleAll(`§6${c.name}`, `§f「${c.title}」`);
  soundAll('raid.horn', undefined, undefined, 99999, { volume: 0.6, pitch: 0.8 });
  const hints = [
    '',
    '§7反転軍が楔を狙い始めた。夜ごとに狙われる楔が告げられる。楔打ちの槌で打ち直すこともできる。',
    '§7天喰いが目覚め始めた。巨獣は表も裏も区別なく喰らう。部位は印の材料になる。',
    '§7エンドに逆さ城が現れる。番竜も、強い勢力の側に付いた。玉座の主を倒すと結末が決まる。',
  ];
  if (hints[next]) tellAll(hints[next]);
  chronicle(`${c.name}「${c.title}」が始まった`, OVERWORLD, storyPlayers(OVERWORLD)[0]?.location);
  return true;
}

// 結末：その時の三勢力のバランスで決まる
export function finishCycle(reason = 'castle') {
  const story = getStory();
  if (!story.started) return undefined;
  const w = getWorld();
  const ending = endingFor(totals(), w);
  const e = ENDINGS[ending];
  titleAll(`§f結末「${e.name}」`, `§7第${story.cycle}周期の終わり`);
  tellAll(`§6[天蓋戦争]§r ${e.text}`);
  chronicle(`結末「${e.name}」を迎えた`, OVERWORLD, storyPlayers(OVERWORLD)[0]?.location);
  // 結末の景色：地上のプレイヤーの周りを書き換える
  for (const p of storyPlayers(OVERWORLD)) {
    const mode = ending === 'reseal' ? 'restore' : ending === 'inversion' ? 'invert' : undefined;
    if (mode) enqueue(OVERWORLD, planTransform({ x: p.location.x, z: p.location.z }, 24, mode, story.cycle, { depth: 3, chance: 0.8 }), { label: '結末' });
  }
  // v2.2.6 周期の終わりに、前の周期の巨大な存在（番竜・裏竜・裏の姿）をぜんぶ片付ける。
  // 残っていると次の周期でまた呼ばれ、体が増え続けていた（実機報告）。
  let cleaned = 0;
  for (const type of ['tengai:dragon_form', 'tengai:wither_form']) {
    for (const d of [dim(OVERWORLD), dim(THE_END), dim(NETHER)]) {
      try { for (const e of d.getEntities({ type })) { e.remove(); cleaned++; } } catch { /* ない */ }
    }
  }
  if (cleaned) chronicle(`周期の終わりに、前の周期の巨大な存在 ${cleaned} 体を片付けた`, OVERWORLD);
  const next = nextCycleWorld(w, ending, seedNum() + story.cycle * 7919, centerOf());
  saveWorld(next);
  saveStory({ ...story, chapter: 0, cycle: story.cycle + 1, startedDay: currentDay() });
  system.runTimeout(() => {
    const t = THREATS[ending] ?? THREATS.none;
    titleAll(`§c第${story.cycle + 1}周期`, `§7${t.name}`);
    tellAll(`§7楔は外側へ打ち直され、${next.kusabi.length}本になった。敵は前より強い。`);
  }, 200);
  console.warn(`[天蓋戦争] 結末 ${ending}（${reason}）`);
  return ending;
}

function tick() {
  const story = getStory();
  if (!story.started) return;
  advanceChapter();
  // 楔が全部砕けたら、逆さ城を待たずに世界は裏返る
  const w = getWorld();
  if (w.kusabi.length && intactKusabi(w) === 0 && !w.finalDone) {
    saveWorld({ ...w, finalDone: true });
    finishCycle('all_kusabi');
  }
}

// ---- 裏の記録 ----------------------------------------------------------

export function recordsRead(player) {
  const n = Number(player.getDynamicProperty(RECORD_KEY));
  return Number.isFinite(n) ? Math.max(0, Math.min(RECORDS.length, n)) : 0;
}

export async function readNextRecord(player) {
  const n = recordsRead(player);
  if (n >= RECORDS.length) {
    player.sendMessage('§7裏の記録はすべて読んだ。天蓋の書の「記録」で読み返せる。');
    return false;
  }
  player.setDynamicProperty(RECORD_KEY, n + 1);
  const r = RECORDS[n];
  await new ActionFormData().title(r.title).body(r.text).button('閉じる').show(player);
  return true;
}

export function initStory() {
  system.runInterval(checkStart, 100);
  system.runInterval(tick, 600);
  setFinalHandler(finishCycle);
}
