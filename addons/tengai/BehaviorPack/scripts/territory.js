// 結界の縄張り図（v1.1.0）：自分の好きな四角を、天蓋の災いとモンスターの爆発から守る。
//   使う 1 回目 … 見ているブロック（なければ足もと）を「角 1」にする
//   使う 2 回目 … 「角 2」にする。縁が光り、名前を付けて決める（一辺 512 まで）
//   しゃがんで使う … 自分の縄張りの一覧（縁を見る・名前を変える・消す）
//   持っている間 … 近くの縄張りの縁が見え、中にいれば画面の下に出る
// 守りは上下無制限（横だけで判定する）。持てる数は戦功の位で増える（core/guards.js の territoryCap）。
import { PlayerPermissionLevel, system, world } from '@minecraft/server';
import { ActionFormData, MessageFormData, ModalFormData } from '@minecraft/server-ui';
import {
  TERRITORY_MAX_SIDE, addTerritoryTo, inTerritory, makeTerritory, territoryCap, territorySize,
} from './core/guards.js';
import { RANK_TAG, rankName, tagRank } from './core/merit.js';
import { saveTerritories, territories } from './destruction.js';
import { dim } from './common.js';

export const MAP_ITEM = 'tengai:territory_map';
const DIM_NAME = Object.freeze({ 'minecraft:overworld': '地上', 'minecraft:nether': 'ネザー', 'minecraft:the_end': 'エンド' });
const corners = new Map(); // player.id -> { a, b }
const showing = []; // { t, until }

function valid(e) { try { return !!e && e.isValid; } catch { return false; } }
function fx(d, id, at) { try { d.spawnParticle(id, at); } catch { /* 読み込まれていない */ } }
function isOp(p) { try { return p.playerPermissionLevel === PlayerPermissionLevel.Operator; } catch { return false; } }
function rankOfPlayer(p) { try { return tagRank(p.getTags(), RANK_TAG); } catch { return -1; } }
export function capOf(p) { return territoryCap(rankOfPlayer(p)); }
export const ownTerritories = p => territories().filter(t => t.owner === p.id);
const sizeText = t => { const { w, l } = territorySize(t); return `${w}×${l}`; };
const placeText = t => `${DIM_NAME[t.d] ?? t.d} (${t.x1}, ${t.z1})〜(${t.x2}, ${t.z2})`;

function pickPoint(player) {
  let b;
  try { b = player.getBlockFromViewDirection({ maxDistance: 96 })?.block; } catch { b = undefined; }
  const l = b?.location ?? player.location;
  return { d: player.dimension.id, x: Math.floor(l.x), y: Math.floor(l.y), z: Math.floor(l.z) };
}

function pillar(d, at, color = 'minecraft:villager_happy') {
  for (let y = 0; y < 12; y += 1.5) fx(d, color, { x: at.x + 0.5, y: at.y + 1 + y, z: at.z + 0.5 });
}

function show(t, secs = 30) {
  for (let i = showing.length - 1; i >= 0; i--) if (showing[i].t === t) showing.splice(i, 1);
  showing.push({ t, until: system.currentTick + secs * 20 });
  if (showing.length > 16) showing.shift();
}

// 縁を光らせる。長い縁でも、近くにいる人の前（48 ブロック以内）だけを描く。上下無制限なので、地面と目の高さの 2 段に描く
function drawEdge(t, viewers, color = 'minecraft:endrod') {
  const d = dim(t.d);
  const near = (x, z) => viewers.some(p => (p.location.x - x) ** 2 + (p.location.z - z) ** 2 < 48 * 48);
  const xs = [t.x1, t.x2 + 1], zs = [t.z1, t.z2 + 1];
  const pts = [];
  for (let x = t.x1; x <= t.x2 + 1; x += 2) for (const z of zs) pts.push([x, z]);
  for (let z = t.z1; z <= t.z2 + 1; z += 2) for (const x of xs) pts.push([x, z]);
  let n = 0;
  for (const [x, z] of pts) {
    if (!near(x, z) || ++n > 160) continue;
    let gy;
    try { gy = d.getTopmostBlock({ x, z })?.location.y; } catch { gy = undefined; }
    const eye = viewers.reduce((best, p) => ((p.location.x - x) ** 2 + (p.location.z - z) ** 2 < best[0] ? [(p.location.x - x) ** 2 + (p.location.z - z) ** 2, p.location.y] : best), [Infinity, 64])[1];
    if (gy !== undefined) fx(d, color, { x, y: gy + 1.2, z });
    if (gy === undefined || Math.abs(eye - gy) > 3) fx(d, color, { x, y: eye + 1.4, z });
  }
}

function holding(p) {
  try { return p.getComponent('minecraft:inventory')?.container?.getItem(p.selectedSlotIndex)?.typeId === MAP_ITEM; } catch { return false; }
}

function tick() {
  const now = system.currentTick;
  for (let i = showing.length - 1; i >= 0; i--) if (showing[i].until < now) showing.splice(i, 1);
  const players = world.getAllPlayers();
  const all = territories();
  const draw = new Set(showing.map(s => s.t));
  for (const p of players) {
    if (!holding(p)) continue;
    for (const t of all) {
      if (t.d !== p.dimension.id) continue;
      const cx = Math.max(t.x1, Math.min(t.x2, p.location.x)), cz = Math.max(t.z1, Math.min(t.z2, p.location.z));
      if ((cx - p.location.x) ** 2 + (cz - p.location.z) ** 2 < 64 * 64) draw.add(t);
    }
    const c = corners.get(p.id);
    if (c?.a && c.a.d === p.dimension.id) pillar(p.dimension, c.a);
    if (c?.b && c.b.d === p.dimension.id) pillar(p.dimension, c.b, 'minecraft:totem_particle');
    const inside = all.find(t => inTerritory(t, p.dimension.id, p.location.x, p.location.z));
    try {
      p.onScreenDisplay.setActionBar(inside
        ? `§b縄張りの中§7：${inside.name}（${inside.on || '誰か'}）${sizeText(inside)}・上下無制限`
        : `§7縄張り図：使う＝角を選ぶ／しゃがんで使う＝一覧（${ownTerritories(p).length}／${capOf(p)}）`);
    } catch { /* 表示できない */ }
  }
  for (const t of draw) {
    const viewers = players.filter(p => p.dimension.id === t.d);
    if (viewers.length) drawEdge(t, viewers, t.owner && players.some(p => p.id === t.owner && p.dimension.id === t.d) ? 'minecraft:endrod' : 'minecraft:villager_happy');
  }
}

async function confirmCreate(player, a, b) {
  const made = makeTerritory(player.dimension.id, a, b, player.id, player.name, `${player.name}の縄張り`);
  if (!made.ok) {
    corners.set(player.id, { a });
    const why = made.why === 'big'
      ? `大きすぎる（${made.w}×${made.l}）。一辺は ${TERRITORY_MAX_SIDE} ブロックまで。角 2 を選び直して。`
      : '角 1 と角 2 は同じ世界で選んで。';
    try { player.sendMessage(`§c縄張り図：${why}`); } catch { /* 表示できない */ }
    return;
  }
  const t = made.t;
  show(t, 60);
  const mine = ownTerritories(player).length, cap = capOf(player);
  if (mine >= cap) {
    corners.delete(player.id);
    try { player.sendMessage(`§c縄張り図：持てる縄張りは ${cap} つまで（いまの位：${rankName(rankOfPlayer(player))}）。戦功を上げると増える。しゃがんで使うと古い縄張りを消せる。`); } catch { /* 表示できない */ }
    return;
  }
  const form = new ModalFormData().title('結界の縄張り')
    .textField(`§7${placeText(t)}\n大きさ §f${sizeText(t)}§7（上下は無制限）\nこの中の地形は、天蓋の災いにもモンスターの爆発にも壊されない。\n\n名前`, '縄張りの名前', { defaultValue: t.name });
  const res = await form.show(player);
  if (res.canceled) { try { player.sendMessage('§7縄張り図：取りやめた（角は残してある。もう一度使うと角 2 を選び直せる）'); } catch { /* なし */ } return; }
  const name = String(res.formValues?.[0] ?? '').trim() || t.name;
  const done = addTerritoryTo(territories(), { ...t, name: name.slice(0, 24) }, cap);
  if (!done.ok) {
    try { player.sendMessage(done.why === 'cap' ? `§c縄張り図：持てる縄張りは ${cap} つまで。` : '§c縄張り図：この世界の縄張りがいっぱい（全部で 64 まで）。'); } catch { /* なし */ }
    return;
  }
  saveTerritories(done.list);
  corners.delete(player.id);
  const saved = done.list[done.list.length - 1];
  show(saved, 30);
  try {
    player.dimension.playSound('beacon.activate', player.location, { volume: 0.9, pitch: 1.1 });
    player.sendMessage(`§b縄張り「${saved.name}」を張った§7：${placeText(saved)}（${sizeText(saved)}・上下無制限）。${ownTerritories(player).length}／${cap}`);
  } catch { /* なし */ }
}

export async function territoryMenu(player) {
  const mine = ownTerritories(player);
  const cap = capOf(player);
  const form = new ActionFormData().title('結界の縄張り')
    .body(`持っている縄張り：${mine.length}／${cap}（位：${rankName(rankOfPlayer(player))}）\n縄張り図で 2 つの角を選ぶと、その四角（一辺 ${TERRITORY_MAX_SIDE} まで・上下無制限）の地形が守られる。`);
  const acts = [];
  for (const t of mine) { form.button(`${t.name}\n§8${DIM_NAME[t.d] ?? ''} ${sizeText(t)}`); acts.push(t); }
  if (corners.get(player.id)) { form.button('§7選んでいる角を消す'); acts.push('clear'); }
  if (isOp(player) && territories().length > mine.length) { form.button('§8ほかの人の縄張り（管理者）'); acts.push('others'); }
  form.button('閉じる'); acts.push('close');
  const res = await form.show(player);
  if (res.canceled || res.selection === undefined) return;
  const a = acts[res.selection];
  if (a === 'close') return;
  if (a === 'clear') { corners.delete(player.id); return territoryMenu(player); }
  if (a === 'others') return othersMenu(player);
  return oneMenu(player, a);
}

async function othersMenu(player) {
  const list = territories().filter(t => t.owner !== player.id);
  const form = new ActionFormData().title('ほかの人の縄張り').body('消すと、その場所は守られなくなる。');
  for (const t of list) form.button(`${t.name}（${t.on || '?'}）\n§8${DIM_NAME[t.d] ?? ''} ${sizeText(t)}`);
  form.button('戻る');
  const res = await form.show(player);
  if (res.canceled || res.selection === undefined || res.selection >= list.length) return territoryMenu(player);
  return oneMenu(player, list[res.selection]);
}

async function oneMenu(player, t) {
  const form = new ActionFormData().title(t.name).body(`${placeText(t)}\n大きさ ${sizeText(t)}（上下は無制限）\n持ち主：${t.on || '?'}`)
    .button('縁を 30 秒光らせる').button('名前を変える').button('§c消す').button('戻る');
  const res = await form.show(player);
  if (res.canceled) return;
  if (res.selection === 0) {
    show(t, 30);
    const cx = (t.x1 + t.x2) / 2, cz = (t.z1 + t.z2) / 2;
    try { player.sendMessage(`§7「${t.name}」の真ん中は (${Math.round(cx)}, ${Math.round(cz)})。近くにいる間、縁が光る。`); } catch { /* なし */ }
    return;
  }
  if (res.selection === 1) {
    const r = await new ModalFormData().title('名前を変える').textField('名前', '縄張りの名前', { defaultValue: t.name }).show(player);
    if (r.canceled) return oneMenu(player, t);
    const name = String(r.formValues?.[0] ?? '').trim().slice(0, 24);
    if (name) saveTerritories(territories().map(o => (o === t ? { ...o, name } : o)));
    return territoryMenu(player);
  }
  if (res.selection === 2) {
    const r = await new MessageFormData().title('縄張りを消す').body(`「${t.name}」を消す？ この場所は守られなくなる。`).button1('消す').button2('やめる').show(player);
    if (!r.canceled && r.selection === 0) {
      saveTerritories(territories().filter(o => o !== t));
      try { player.sendMessage(`§7縄張り「${t.name}」を消した。`); } catch { /* なし */ }
    }
    return territoryMenu(player);
  }
  return territoryMenu(player);
}

export function useTerritoryMap(player) {
  let sneaking = false;
  try { sneaking = player.isSneaking; } catch { sneaking = false; }
  if (sneaking) return territoryMenu(player).catch(() => {});
  const p = pickPoint(player);
  const c = corners.get(player.id);
  if (!c?.a || c.b) {
    corners.set(player.id, { a: p });
    pillar(player.dimension, p);
    try {
      player.dimension.playSound('random.orb', player.location, { pitch: 1.2 });
      player.sendMessage(`§b縄張り図§7：角 1 を (${p.x}, ${p.z}) にした。もう一方の角を見て、もう一度使う（一辺 ${TERRITORY_MAX_SIDE} まで）。`);
    } catch { /* なし */ }
    return undefined;
  }
  corners.set(player.id, { a: c.a, b: p });
  pillar(player.dimension, p, 'minecraft:totem_particle');
  try { player.dimension.playSound('random.orb', player.location, { pitch: 1.6 }); } catch { /* なし */ }
  return confirmCreate(player, c.a, p).catch(() => {});
}

export function initTerritory() {
  system.runInterval(() => { try { tick(); } catch { /* 次の回 */ } }, 10);
  world.afterEvents.playerLeave.subscribe(({ playerId }) => corners.delete(playerId));
}
