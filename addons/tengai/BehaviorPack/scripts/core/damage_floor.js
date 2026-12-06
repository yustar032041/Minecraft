// 最低固定ダメージ（純粋な部分）。
// どんなに強い防具・耐性・エンチャントでも、天蓋の敵の一撃は少なくとも FLOOR だけ体力に届く。
// 本当に減った体力を、当たる前と 1 tick 後の体力の差で測り（当たりの知らせが報告するダメージは、
// 防具で 0.6 のような端数になっても、ゲームはそれを切り捨てて体力が減らない）、足りない分を直接減らす。
// 八界風記が入っているときは、八界風記の hostile_pressure.js が同じ仕事をするので、こちらは何もしない（二重にしない）。

// 雑魚：一撃の 30% か 2（ハート1つ）の大きい方。将・災厄：40% か 4。どちらも一撃そのものは超えない
export const FLOOR_SHARE = 0.3, FLOOR_FIXED = 2;
export const BOSS_FLOOR_SHARE = 0.4, BOSS_FLOOR_FIXED = 4;
// 同じ人に続けて足すのは、ゲームの無敵時間（10 tick）に 1 回まで
export const FLOOR_COOLDOWN = 10;

export function floorFor(hit, boss = false) {
  if (!Number.isFinite(hit) || hit <= 0) return 0;
  const f = boss ? Math.max(BOSS_FLOOR_FIXED, hit * BOSS_FLOOR_SHARE) : Math.max(FLOOR_FIXED, hit * FLOOR_SHARE);
  return Math.round(Math.min(hit, f) * 100) / 100;
}

// ctx: now() -> tick, health(player) -> number|undefined, later(fn, ticks), trueDamage(player, amount, source),
// active() -> bool（八界風記がないときだけ true）
export function createDamageFloor({ now = () => 0, health = () => undefined, later = () => {}, trueDamage = () => {}, active = () => true } = {}) {
  const pending = new Map(), lastTopUp = new Map();
  function settle(id, hit) {
    if (pending.get(id) !== hit) return;
    pending.delete(id);
    const hp1 = health(hit.player);
    if (hp1 === undefined || hp1 <= 0) return; // 測れない・もう倒れた
    const taken = Math.max(0, hit.hp0 - hp1);
    const missing = Math.round(hit.floor - taken);
    if (missing < 1) return;
    const t = now();
    if (t - (lastTopUp.get(id) ?? -Infinity) < FLOOR_COOLDOWN) return;
    lastTopUp.set(id, t);
    try { trueDamage(hit.player, missing, hit.source); } catch { /* 減らせない */ }
  }
  // 当たる前（読むだけ）。damage はそこまでに決まったダメージ
  function before(player, damage, source, boss = false) {
    if (!active() || !(damage > 0) || !player) return false;
    const hp0 = health(player);
    if (hp0 === undefined || hp0 <= 0) return false;
    const t = now(), floor = floorFor(damage, boss), old = pending.get(player.id);
    if (old && old.tick === t) { old.floor = Math.max(old.floor, floor); return true; }
    const hit = { tick: t, hp0, floor, player, source };
    pending.set(player.id, hit);
    later(() => settle(player.id, hit), 1);
    return true;
  }
  // 後の守り（不死のトーテムなど）が当たりを取り消した
  function forget(id) { const hit = pending.get(id); if (hit && hit.tick === now()) pending.delete(id); }
  function clear(id) { pending.delete(id); lastTopUp.delete(id); }
  return { before, forget, clear, pendingCount: () => pending.size };
}
