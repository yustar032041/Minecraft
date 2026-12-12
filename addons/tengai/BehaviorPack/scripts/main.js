// 天蓋戦争：スクリプトの入口。
// 名前はすべて tengai: / tengai_ で始め、八界風記と同時に入れてもぶつからないようにする。
import { ItemStack, system, world } from '@minecraft/server';
import { getStory } from './store.js';
import { clearMirrorAround, mirrorStats } from './mirror.js';
import { advanceChapter, finishCycle, initStory, readNextRecord, startStory } from './story.js';
import { isOperator, openMenu, statusText } from './menu.js';
import { initThrottle } from './common.js';
import { initWorldChange } from './world_change.js';
import { destructionStats, initDestruction } from './destruction.js';
import { initShizume } from './shizume.js';
import { initUraSelf } from './ura_self.js';
import { initIslands, nightThreat } from './island.js';
import { initSpawner } from './spawner.js';
import { initKusabi } from './kusabi.js';
import { initGiants, wakeGiant } from './giants.js';
import { initPillarGods } from './pillar_gods.js';
import { initCastle } from './castle.js';
import { initNether } from './nether.js';
import { initSigils, useSigilItem } from './sigils.js';
import { initArms, useArm } from './arms.js';
import { initMonsters, liveStats, spawnSpecies } from './monsters.js';
import { SPECIES, SPECIES_BY_ID } from './core/bestiary.js';
import { announceHello } from './hakkai_link.js';
import { initDamageFloor } from './damage_floor.js';
import { creatureStats, initCreatures, spawnCreature } from './creature_ai.js';
import { CREATURES, CREATURE_BY_ID } from './core/creatures.js';
import { initInvasion } from './invasion.js';
import { initWards } from './wards.js';
import { initRanks } from './ranks.js';
import { MAP_ITEM, initTerritory, useTerritoryMap } from './territory.js';
import { initCrackGate } from './crack_gate.js';
import { initTengaiBrands } from './tengai_brands.js';

const BOOK = 'tengai:tengai_book';
const BOOK_FLAG = 'tengai:book_given';

function onUseItem(player, itemStack) {
  const id = itemStack?.typeId;
  if (id === BOOK) return openMenu(player).catch(() => {});
  if (id === MAP_ITEM) return useTerritoryMap(player);
  if (id === 'tengai:ura_record') {
    return readNextRecord(player).then(read => {
      if (!read) return;
      try {
        const inv = player.getComponent('minecraft:inventory')?.container;
        const it = inv?.getItem(player.selectedSlotIndex);
        if (it?.typeId !== id) return;
        if (it.amount > 1) { it.amount -= 1; inv.setItem(player.selectedSlotIndex, it); } else inv.setItem(player.selectedSlotIndex, undefined);
      } catch { /* 減らせない */ }
    }).catch(() => {});
  }
  return useSigilItem(player, itemStack);
}

system.beforeEvents.startup.subscribe(({ itemComponentRegistry }) => {
  try {
    itemComponentRegistry.registerCustomComponent('tengai:use', {
      onUse: ({ source, itemStack }) => {
        if (source?.typeId === 'minecraft:player') system.run(() => onUseItem(source, itemStack));
      },
    });
    // 天蓋の武具の技（v1.4.0）
    itemComponentRegistry.registerCustomComponent('tengai:arm', {
      onUse: ({ source, itemStack }) => {
        if (source?.typeId === 'minecraft:player') system.run(() => useArm(source, itemStack));
      },
    });
  } catch (err) {
    console.error(`[天蓋戦争] アイテムの働きを登録できませんでした: ${String(err)}`);
  }
});

function giveBook(player, again = false) {
  try {
    if (!again && player.getDynamicProperty(BOOK_FLAG)) return;
    if (hasBook(player)) return; // 手元にあるなら渡さない（二重に増えないように）
    const inv = player.getComponent('minecraft:inventory')?.container;
    if (!inv) return;
    const rest = inv.addItem(new ItemStack(BOOK, 1));
    if (rest) player.dimension.spawnItem(rest, player.location);
    player.setDynamicProperty(BOOK_FLAG, true);
    player.sendMessage('§6[天蓋戦争]§r 「天蓋の書」を手に入れました。使うと、世界の状況・楔・印・遊び方が見られます。');
    if (!getStory().started) player.sendMessage('§7……3日目の夜明け、空が裂ける。');
  } catch {
    // 次に入ったときにもう一度渡す
  }
}

// 持ち物に「天蓋の書」があるか（読めないときは持っている扱いにして二重に渡さない）
function hasBook(player) {
  try {
    const inv = player.getComponent('minecraft:inventory')?.container;
    if (!inv) return true;
    for (let i = 0; i < inv.size; i++) {
      const it = inv.getItem(i);
      if (it?.typeId === BOOK) return true;
    }
  } catch {
    return true;
  }
  return false;
}

world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  // 死んで戻ってきたときも、手元に本がなければ渡し直す（八界風記のガイド本と同じ形）
  system.runTimeout(() => giveBook(player, !initialSpawn), 40);
});

// 確認用の合図（/scriptevent tengai:status など。チートが必要）
const OWN_SIGNALS = new Set(['tengai:heavy', 'tengai:hello', 'tengai:boss', 'tengai:boss_end']);
system.afterEvents.scriptEventReceive.subscribe(({ id, sourceEntity, message }) => {
  if (!id.startsWith('tengai:') || OWN_SIGNALS.has(id)) return;
  const player = sourceEntity?.typeId === 'minecraft:player' ? sourceEntity : undefined;
  const say = text => (player ? player.sendMessage(text) : console.warn(text));
  if (player && !isOperator(player)) return;
  switch (id) {
    case 'tengai:status': say(statusText(player)); break;
    case 'tengai:start': say(startStory('scriptevent') ? '§6[天蓋戦争]§r 物語を始めました。' : '§7物語はもう始まっています。'); break;
    case 'tengai:island':
      if (player) say(nightThreat({ x: player.location.x + 12, z: player.location.z }) ? '§7島を落とします。' : '§7ここには落とせません。');
      break;
    case 'tengai:chapter': say(advanceChapter(true) ? '§7次の章へ進めました。' : '§7進められません。'); break;
    case 'tengai:giant': if (player) wakeGiant('kame', player.location); break;
    case 'tengai:ending': finishCycle('scriptevent'); break;
    case 'tengai:clear':
      // 前の版の設定「空の裏界を常に出す」で空に写した裏界を、近くだけ消す
      if (!player) break;
      say(`§6[天蓋戦争]§r 近くの空の裏界（前の版の常設の空）を ${clearMirrorAround(player, 10)} チャンク消しました。`);
      break;
    case 'tengai:mob': {
      // /scriptevent tengai:mob <種族の id>（省略で無作為）。図鑑の敵を目の前に出す
      if (!player) break;
      const sp = SPECIES_BY_ID[String(message ?? '').trim()] ?? SPECIES[Math.floor(Math.random() * SPECIES.length)];
      const v = player.getViewDirection();
      const at = { x: player.location.x + v.x * 5, y: player.location.y + 0.5, z: player.location.z + v.z * 5 };
      say(spawnSpecies(player.dimension, at, sp) ? `§7${sp.name}（${sp.id}）を出しました。` : '§7出せませんでした。');
      break;
    }
    case 'tengai:creature': {
      // /scriptevent tengai:creature <異形の id>（省略で無作為）。v1.0.0 の専用 MOB を目の前に出す
      if (!player) break;
      const c = CREATURE_BY_ID[String(message ?? '').trim()] ?? CREATURES[Math.floor(Math.random() * CREATURES.length)];
      const v = player.getViewDirection();
      const at = { x: player.location.x + v.x * 6, y: player.location.y + 0.5, z: player.location.z + v.z * 6 };
      say(spawnCreature(player.dimension, at, c) ? `§7${c.name}（${c.id}）を出しました。` : '§7出せませんでした。');
      break;
    }
    case 'tengai:menu': if (player) openMenu(player).catch(() => {}); break;
    case 'tengai:stats': {
      const m = mirrorStats();
      const d = destructionStats();
      const L = liveStats();
      say(`図鑑の敵 ${L.total}体（雑兵${L.z}・精鋭${L.e}・将${L.c}・災厄${L.d}）`);
      const C = creatureStats();
      say(`異形 ${C.total}体（雑兵${C.z}・手練れ${C.e}・将${C.c}・災厄${C.d}）`);
      say(`破壊 ${d.jobs}件・${d.blocks}ブロック（待ち ${d.queue}・守りでよけた ${d.skipped}・後回し ${d.deferred}）${m.saved ? `／前の版の空の裏界の残り ${m.saved}チャンク（tengai:clear で消せます）` : ''}`);
      break;
    }
    default: break;
  }
});

initThrottle();
initWorldChange();
initDestruction();
initIslands();
initShizume();
initUraSelf();
initSpawner();
initMonsters();
initKusabi();
initGiants();
initNether();
initPillarGods();
initCastle();
initSigils();
initArms();
initDamageFloor();
initCreatures();
initInvasion();
initWards();
initTerritory();
initCrackGate();
initTengaiBrands();
initRanks();
initStory();
announceHello();
