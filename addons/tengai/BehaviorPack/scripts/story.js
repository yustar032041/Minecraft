// 物語の始まり（3日目）と、裏界の霧。
import { system, world } from '@minecraft/server';
import { referenceY, shouldStart } from './core/story_core.js';
import { isGround } from './core/mirror_core.js';
import { getSettings, getStory, saveStory } from './store.js';

const OVERWORLD = 'minecraft:overworld';
const FOG_ID = 'tengai:rikai_fog';
const FOG_TAG = 'tengai_rikai';

function currentDay() {
  try {
    return world.getDay();
  } catch {
    return 0;
  }
}

// プレイヤーの足元の「地面」の高さ（木の葉や建物の屋根ではなく、草・土・石・砂など）
function surfaceUnder(player) {
  try {
    let b = player.dimension.getTopmostBlock({ x: player.location.x, z: player.location.z });
    for (let i = 0; b && i < 64; i++) {
      if (isGround(b.typeId) || b.typeId === 'minecraft:water') return b.y;
      b = b.below();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function startStory(reason = 'day') {
  const story = getStory();
  if (story.started) return false;
  const players = world.getAllPlayers();
  const anchor = players.find(p => p.dimension.id === OVERWORLD);
  const next = saveStory({
    ...story,
    started: true,
    startedDay: currentDay(),
    chapter: 0,
    ref: referenceY(anchor ? surfaceUnder(anchor) : 64),
  });
  for (const p of players) {
    try {
      p.onScreenDisplay.setTitle('§c天が裂ける', {
        subtitle: '§7空に、もう一つの世界が現れた', fadeInDuration: 10, stayDuration: 70, fadeOutDuration: 20,
      });
      p.playSound('ambient.weather.thunder', { volume: 1 });
      p.playSound('mob.enderdragon.growl', { volume: 0.6, pitch: 0.6 });
      p.sendMessage('§6[天蓋戦争]§r 空に「裏界」が現れました。山も森も拠点も、さかさまになって頭上に浮かんでいます。');
      p.sendMessage('§7（試作版：裏界は近くから少しずつできていきます。重いときは天蓋の書の設定で止められます）');
    } catch {
      // 表示できなくても物語は進める
    }
  }
  console.warn(`[天蓋戦争] 物語開始（${reason}） 基準の高さ ${next.ref}`);
  return true;
}

function checkStart() {
  const story = getStory();
  if (story.started) return;
  if (!world.getAllPlayers().length) return;
  if (shouldStart({ day: currentDay(), startDay: getSettings().startDay, started: story.started })) startStory('day');
}

function updateFog() {
  const started = getStory().started;
  const enabled = getSettings().fog;
  for (const p of world.getAllPlayers()) {
    try {
      const fog = p.fogSettings;
      const want = started && enabled && p.dimension.id === OVERWORLD;
      const has = fog.getTags().includes(FOG_TAG);
      if (want && !has) fog.push(FOG_ID, FOG_TAG);
      else if (!want && has) fog.remove(FOG_TAG);
    } catch {
      // 霧が使えない環境でも遊べるようにする
    }
  }
}

export function initStory() {
  system.runInterval(checkStart, 100);
  system.runInterval(updateFog, 40);
}
