// 新しいアドオンのスクリプトの入口。名前空間（例：myaddon:）を決めて使ってください。
import { world } from '@minecraft/server';

world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  if (initialSpawn) player.sendMessage('§a新しいアドオンが読み込まれました');
});
