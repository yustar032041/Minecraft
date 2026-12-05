// 天蓋戦争：スクリプトの入口。
// 名前はすべて tengai: / tengai_ で始め、八界風記と同時に入れてもぶつからないようにする。
import { ItemStack, system, world } from '@minecraft/server';
import { getStory, saveStory } from './store.js';
import { clearMirrorAround, initMirror, mirrorStats, setMirrorPaused } from './mirror.js';
import { initStory, startStory } from './story.js';
import { isOperator, openMenu, statusText } from './menu.js';
import { newStory } from './core/story_core.js';

const BOOK = 'tengai:tengai_book';
const BOOK_FLAG = 'tengai:book_given';

system.beforeEvents.startup.subscribe(({ itemComponentRegistry }) => {
  try {
    itemComponentRegistry.registerCustomComponent('tengai:use', {
      onUse: ({ source }) => {
        if (source?.typeId === 'minecraft:player') system.run(() => openMenu(source).catch(() => {}));
      },
    });
  } catch (err) {
    console.error(`[天蓋戦争] 天蓋の書を登録できませんでした: ${String(err)}`);
  }
});

function giveBook(player) {
  try {
    if (player.getDynamicProperty(BOOK_FLAG)) return;
    const inv = player.getComponent('minecraft:inventory')?.container;
    if (!inv) return;
    const rest = inv.addItem(new ItemStack(BOOK, 1));
    if (rest) player.dimension.spawnItem(rest, player.location);
    player.setDynamicProperty(BOOK_FLAG, true);
    player.sendMessage('§6[天蓋戦争]§r 「天蓋の書」を手に入れました。使うと、世界の状況と設定が見られます。');
    const story = getStory();
    if (!story.started) player.sendMessage('§7……3日目の夜明け、空が裂ける。');
  } catch {
    // 次に入ったときにもう一度渡す
  }
}

world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  if (initialSpawn) system.runTimeout(() => giveBook(player), 40);
});

// 試作・確認用の合図（/scriptevent tengai:status など。チートが必要）
system.afterEvents.scriptEventReceive.subscribe(({ id, sourceEntity }) => {
  if (!id.startsWith('tengai:') || id === 'tengai:heavy') return;
  const player = sourceEntity?.typeId === 'minecraft:player' ? sourceEntity : undefined;
  const say = text => (player ? player.sendMessage(text) : console.warn(text));
  if (player && !isOperator(player)) return;
  switch (id) {
    case 'tengai:status':
      say(statusText());
      break;
    case 'tengai:start':
      say(startStory('scriptevent') ? '§6[天蓋戦争]§r 物語を始めました。' : '§7物語はもう始まっています。');
      break;
    case 'tengai:pause':
      setMirrorPaused(true);
      say('§6[天蓋戦争]§r 裏界づくりを止めました。');
      break;
    case 'tengai:resume':
      setMirrorPaused(false);
      say('§6[天蓋戦争]§r 裏界づくりを再開しました。');
      break;
    case 'tengai:clear':
      if (!player) break;
      setMirrorPaused(true);
      say(`§6[天蓋戦争]§r 近くの裏界を ${clearMirrorAround(player, 10)} チャンク消して、止めました。`);
      break;
    case 'tengai:reset':
      saveStory(newStory());
      say('§6[天蓋戦争]§r 物語を最初に戻しました。');
      break;
    case 'tengai:menu':
      if (player) openMenu(player).catch(() => {});
      break;
    case 'tengai:stats': {
      const m = mirrorStats();
      say(`裏界 ${m.saved} チャンク／待ち ${m.queue}／平均 ${m.avgMs}ms／置いたブロック ${m.blocks}`);
      break;
    }
    default:
      break;
  }
});

initStory();
initMirror();
