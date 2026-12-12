// 天蓋の亀裂と変異体のランタイム（§23.1・天蓋戦争 v2.2.0)。
// 単体のときだけ動く——hakkaiPresent() のときは八界風記側（tengai_bridge と
// content.js/main.js）が亀裂と変異の主導を握るので、このモジュールは何もしない
// （項目を出さない・湧かない・鐘で変えない・報酬を払わない＝二重の動きを防ぐ）。
// 純粋計算は crack.js と mutant.js（八界側の tengai_bridge.js と同じ式）。
import { ItemStack, system, world } from '@minecraft/server';
import { ActionFormData } from '@minecraft/server-ui';
import { CRACK_DONE_KEY, CRACK_LAWS, crackFloor, readDone, withDone } from './crack.js';
import { MUTANT_CHANCE, composeMutant, isTengaiBody, mutantBoostAmp, mutantReward } from './mutant.js';
import { hakkaiPresent } from './hakkai_link.js';

const SERIAL_KEY = 'tengai:mutant_serial_v1';
const BELL_AT_KEY = 'tengai:bell_mutate_at';
const JOURNAL_KEY = 'tengai:mutant_journal_v1';
const BELL = 'minecraft:bell';
const COOLDOWN_TICKS = 600; // 鐘の連打防止（30 秒）
const DEPTHS = [0, 2, 4, 6, 8]; // 表示は深さ d+1（1/3/5/7/9）。d=8 が最深部。

function say(player, line) { try { player.onScreenDisplay.setActionBar(line); } catch { try { player.sendMessage(line); } catch { /* 静かに落とす */ } } }
function readJson(player, key, fallback) {
  try { const v = JSON.parse(String(player.getDynamicProperty(key) ?? 'null')); return v ?? fallback; } catch { return fallback; }
}
function writeJson(player, key, value) { try { player.setDynamicProperty(key, JSON.stringify(value)); } catch { /* 記録できなくても遊べる */ } }

// 亀裂の種（八界側の crackMenu と同じ式——次元の名前から決定論的に）
const crackSeed = player => Math.abs(((player.dimension?.id?.length ?? 0) * 229) | 0) >>> 0;

// ── 変異の適用（自然発生・鐘の両方で使う）──
function mutate(player, foe, hint = '') {
  const serial = 1 + Number(world.getDynamicProperty(SERIAL_KEY) ?? 0);
  world.setDynamicProperty(SERIAL_KEY, serial);
  const seed = (Math.abs(foe.id.length * 977 + system.currentTick + serial) | 0) >>> 0;
  const m = composeMutant(seed, foe.typeId, serial);
  try { foe.addTag('tengai_mutant'); } catch { /* タグがなくても見た目は残す */ }
  try { foe.setDynamicProperty('tengai_mutant_hpmul', m.hpMul); } catch { /* なくても報酬は既定値 */ }
  try { foe.nameTag = `§d${m.name}`; } catch { /* 名札だけ失敗は許容 */ }
  try { foe.addEffect('health_boost', 36000, { amplifier: mutantBoostAmp(m.hpMul), showParticles: false }); } catch { /* 重い版では静かに落とす */ }
  if (player) say(player, `§d${m.name} が変異した——性質: ${m.trait}／${m.gimmick}${hint}`);
  return m;
}

// ── 討伐の報酬（単体のときだけ): 裏のかけら＋手帖 ──
function rewardMutant(player, dead) {
  const hpMul = Number(dead.getDynamicProperty?.('tengai_mutant_hpmul') ?? 7);
  const r = mutantReward(hpMul);
  const journal = readJson(player, JOURNAL_KEY, { killed: 0 });
  writeJson(player, JOURNAL_KEY, { ...journal, killed: (journal.killed ?? 0) + 1 });
  try {
    const inv = player.getComponent('minecraft:inventory')?.container;
    const rest = inv?.addItem(new ItemStack('tengai:ura_shard', r.shards));
    if (rest) player.dimension.spawnItem(rest, player.location);
  } catch { /* 持ち物が満杯のときは落ちる */ }
  say(player, `§d変異体を倒した——裏のかけら +${r.shards}（手帖 ${(journal.killed ?? 0) + 1} 体目）`);
}

// ── イベントの取り付け（単体のときだけ働く）──
export function initCrackGate() {
  // 夜の自然発生: 10 秒ごとに、見えているプレイヤーの近くの異形 1 体へ 2%
  system.runInterval(() => {
    if (hakkaiPresent()) return;
    try {
      if (world.getTimeOfDay() < 12000) return; // 昼は湧かない（§10.7)
      for (const p of world.getAllPlayers()) {
        if (!p.isValid) continue;
        const near = p.dimension.getEntities({ location: p.location, maxDistance: 32 })
          .filter(x => x?.isValid && isTengaiBody(x.typeId) && !x.hasTag?.('tengai_mutant'));
        if (near.length && Math.random() < MUTANT_CHANCE) {
          mutate(p, near[Math.floor(Math.random() * near.length)]);
          break; // 1 回の間隔では世界で 1 体まで（重さの上限）
        }
      }
    } catch { /* 変異の湧きだけ */ }
  }, 200);
  // 変異の鐘（単体のときだけ): 近くの異形 1 体を変異する
  world.afterEvents.itemUse.subscribe(({ source, itemStack }) => {
    if (hakkaiPresent()) return;
    try {
      if (source?.typeId !== 'minecraft:player' || itemStack?.typeId !== BELL) return;
      const now = system.currentTick, last = Number(source.getDynamicProperty(BELL_AT_KEY) ?? -1e9);
      if (now - last < COOLDOWN_TICKS) return say(source, '§7鐘の響きがまだ残っている（30 秒待つ）');
      const near = source.dimension.getEntities({ location: source.location, maxDistance: 24 })
        .filter(x => x?.isValid && x !== source && isTengaiBody(x.typeId) && !x.hasTag?.('tengai_mutant'));
      if (!near.length) return say(source, '§c近くに変異できる天蓋の異形がいない');
      source.setDynamicProperty(BELL_AT_KEY, now);
      mutate(source, near[Math.floor(Math.random() * near.length)]);
    } catch { /* 鐘だけ */ }
  });
  // 討伐の報酬
  world.afterEvents.entityDie.subscribe(({ deadEntity, damageSource }) => {
    if (hakkaiPresent()) return;
    try {
      const p = damageSource?.damagingEntity, dead = deadEntity;
      if (!p?.isValid || p.typeId !== 'minecraft:player' || !dead?.isValid) return;
      if (!dead.hasTag?.('tengai_mutant')) return;
      rewardMutant(p, dead);
    } catch { /* 報酬だけ */ }
  });
}

// ── 天蓋の書の「亀裂と変異」ページ（単体のときだけ出る）──
export async function openGateMenu(player) {
  if (hakkaiPresent()) return; // 両入れでは八界側が主導（項目自体を出さない）
  const done = readDone(player.getDynamicProperty(CRACK_DONE_KEY));
  const journal = readJson(player, JOURNAL_KEY, { killed: 0 });
  const seed = crackSeed(player);
  const rows = DEPTHS.map(d => {
    const f = crackFloor(seed, d);
    const first = !done.includes(d);
    return `§e深さ ${d + 1} §7${CRACK_LAWS[f.law].name}｜敵 ${f.foes}${f.boss ? '｜§c最深部（エンドへ）' : ''}${first ? '｜§d初踏破の報酬' : ''}`;
  });
  const form = new ActionFormData().title('§5亀裂と変異')
    .body(`§7亀裂は深さごとに法則が変わる。初めて踏破した深さだけ裏のかけらが進む。\n§d踏破: ${done.length ? done.map(d => `深さ${d + 1}`).join('・') : 'なし'}｜§d変異体の討伐: ${journal.killed ?? 0} 体\n§7変異体は夜にまれに現れる。鐘を鳴らして呼べる（近くの異形 1 体）`);
  rows.forEach(r => form.button(r));
  form.button('§7閉じる');
  const res = await form.show(player);
  if (res.canceled || res.selection === undefined || res.selection >= DEPTHS.length) return;
  const depth = DEPTHS[res.selection], f = crackFloor(seed, depth);
  const { first, next } = withDone(done, depth);
  if (first) {
    writeJson(player, CRACK_DONE_KEY, next);
    try {
      const inv = player.getComponent('minecraft:inventory')?.container;
      const rest = inv?.addItem(new ItemStack('tengai:ura_shard', f.shards));
      if (rest) player.dimension.spawnItem(rest, player.location);
    } catch { /* 持ち物が満杯のときは落ちる */ }
    say(player, `§d亀裂の初踏破——裏のかけら +${f.shards}`);
  }
  if (f.boss || depth >= 8) {
    try { player.teleport({ x: 0, y: 64, z: 0 }, { dimension: world.getDimension('minecraft:the_end') }); }
    catch { say(player, '§7エンドにはつながらなかった——気泡の中で戦う'); }
  }
  say(player, `§5${CRACK_LAWS[f.law].name}——${CRACK_LAWS[f.law].note}`);
}
