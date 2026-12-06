// 天蓋の書：状況・楔・印・遊び方・年代記・裏の記録・設定。管理者だけの操作もここから。
import { PlayerPermissionLevel, world } from '@minecraft/server';
import { ActionFormData, ModalFormData } from '@minecraft/server-ui';
import {
  LINKS, LINK_LABELS, PROTECTS, PROTECT_LABELS, RIFTS, RIFT_LABELS, SCALES, SCALE_LABELS, settingsFromForm,
} from './core/settings.js';
import { chapterLabel, dayLabel, daysUntilStart, newStory } from './core/story_core.js';
import { FACTION_LABELS, UNIT_LABELS, UNITS, dominant, shares, skyHeight } from './core/regions.js';
import { GIANT_ORDER, GIANTS, THREATS, newWorld } from './core/world_state.js';
import { SIGILS, SIGIL_IDS, slotsFor } from './core/skills.js';
import { HOW_TO_PLAY, RECORDS } from './core/texts.js';
import { getSettings, getStory, getWorld, saveSettings, saveStory, saveWorld } from './store.js';
import { hakkaiPresent } from './hakkai_link.js';
import { destructionStats } from './destruction.js';
import { regionAt, regionName, totals } from './world_change.js';
import { kusabiSummary } from './kusabi.js';
import { giantSummary, wakeGiant } from './giants.js';
import { godsSummary } from './pillar_gods.js';
import { castleInfo } from './castle.js';
import { activeIslands, nightThreat } from './island.js';
import { getLoadout, loadoutText, toggle } from './sigils.js';
import { armsText } from './arms.js';
import { chronicleList } from './chronicle.js';
import { advanceChapter, finishCycle, recordsRead, startStory } from './story.js';
import { isStoryDim, seedNum } from './common.js';

const pct = v => `${Math.round(v * 100)}%`;

export function isOperator(player) {
  try {
    const level = player.playerPermissionLevel;
    return level === undefined || level === PlayerPermissionLevel.Operator;
  } catch {
    return false;
  }
}

export function statusText(player) {
  const story = getStory();
  const settings = getSettings();
  let day = 0;
  try { day = world.getDay(); } catch { /* 表示だけ */ }
  const lines = [`§l天蓋戦争§r`, `日にち：${dayLabel(day)}`];
  if (!story.started) {
    lines.push(`物語：まだ始まっていない（${settings.startDay}日目に空が裂ける。あと${daysUntilStart(day, settings.startDay)}日）`);
  } else {
    const t = totals();
    const k = kusabiSummary();
    lines.push(`物語：${chapterLabel(story)}`);
    lines.push(`この周期の始まり：${(THREATS[getWorld().threat] ?? THREATS.none).name}`);
    lines.push(`世界の勢力：§b表 ${pct(t.omote)}§r／§c反転 ${pct(t.han)}§r／§7天喰い ${pct(t.kui)}§r`);
    lines.push(`楔：残り ${k.intact}／${k.total}本（砕けた ${k.broken}）　天柱 ${k.pillars}本`);
    if (player && isStoryDim(player.dimension.id)) {
      const { region } = regionAt(player.dimension.id, player.location.x, player.location.z);
      const s = shares(region);
      lines.push('', `§lいる地域：${regionName(player.dimension.id, player.location)}§r（${FACTION_LABELS[dominant(region)]}）`);
      lines.push(`　表 ${pct(s.omote)}／反転 ${pct(s.han)}／天喰い ${pct(s.kui)}　天の高さ ${skyHeight(region)}／5　荒廃 ${Math.round(region.ruin)}`);
      lines.push(`　反転軍の構成：${UNITS.map((u, i) => `${UNIT_LABELS[u]} ${region.comp[i]}%`).join('、')}`);
    }
  }
  lines.push('', `八界風記：${hakkaiPresent() ? '一緒に入っている（構造物のまわりは壊さない）' : '入っていない'}`);
  return lines.join('\n');
}

async function pages(player, title, list) {
  const form = new ActionFormData().title(title);
  for (const [t] of list) form.button(t);
  form.button('戻る');
  const res = await form.show(player);
  if (res.canceled || res.selection === undefined || res.selection >= list.length) return openMenu(player);
  const [t, body] = list[res.selection];
  await new ActionFormData().title(t).body(body).button('戻る').show(player);
  return pages(player, title, list);
}

function kusabiText() {
  const w = getWorld();
  const lines = w.kusabi.map(k => {
    const where = k.dim === 'n' ? 'ネザー' : k.dim === 'e' ? 'エンド' : '地上';
    const state = k.state === 'broken' ? '§4砕けた§r' : `力 ${k.hp}/100${k.built ? '' : '（遺跡はまだ見つかっていない）'}`;
    const target = w.siegeTarget === k.id ? ' §c← 今夜狙われている§r' : '';
    return `§l${k.name}§r　${where} (${k.x}, ${k.y ?? '?'}, ${k.z})　${state}${target}`;
  });
  const gods = godsSummary();
  lines.push('', `天喰い：${giantSummary().join('／') || 'まだ目覚めていない'}`);
  lines.push(`刃：${gods.wither}`, `番竜：${gods.dragon}`, `逆さ城：${castleInfo()}`);
  return lines.join('\n');
}

async function sigilMenu(player) {
  const l = getLoadout(player);
  const owned = SIGIL_IDS.filter(id => l.owned[id]);
  const form = new ActionFormData().title('印').body(`付けられる数：${l.equipped.length}／${slotsFor(getStory().cycle)}\n\n${loadoutText(player)}`);
  for (const id of owned) form.button(`${l.equipped.includes(id) ? '外す' : '付ける'}：${SIGILS[id].name}`);
  form.button('印の一覧');
  form.button('戻る');
  const res = await form.show(player);
  if (res.canceled || res.selection === undefined) return undefined;
  if (res.selection < owned.length) {
    toggle(player, owned[res.selection]);
    return sigilMenu(player);
  }
  if (res.selection === owned.length) {
    await new ActionFormData().title('印の一覧').body(SIGIL_IDS.map(id => `§l${SIGILS[id].name}§r\n${SIGILS[id].text}`).join('\n\n')).button('戻る').show(player);
    return sigilMenu(player);
  }
  return openMenu(player);
}

async function recordMenu(player) {
  const n = recordsRead(player);
  if (!n) {
    await new ActionFormData().title('裏の記録').body('まだ記録を読んでいない。落ちてきた島の「裂け目の核」を壊すと、裏の記録が手に入る。').button('戻る').show(player);
    return openMenu(player);
  }
  return pages(player, `裏の記録（${n}／${RECORDS.length}）`, RECORDS.slice(0, n).map(r => [r.title, r.text]));
}

export async function openMenu(player) {
  const op = isOperator(player);
  const started = getStory().started;
  const form = new ActionFormData().title('天蓋の書').body(statusText(player));
  const actions = [];
  const add = (label, id) => { form.button(label); actions.push(id); };
  if (started) add('楔と災厄', 'kusabi');
  add('印（スキル）', 'sigil');
  add('天蓋の武具', 'arms');
  add('遊び方', 'help');
  if (started) add('年代記', 'chronicle');
  add('裏の記録', 'records');
  add('設定', 'settings');
  if (op) add('§8管理者の操作', 'admin');
  add('閉じる', 'close');
  const res = await form.show(player);
  if (res.canceled || res.selection === undefined) return;
  switch (actions[res.selection]) {
    case 'kusabi':
      await new ActionFormData().title('楔と災厄').body(kusabiText()).button('戻る').show(player);
      return openMenu(player);
    case 'sigil': return sigilMenu(player);
    case 'arms':
      await new ActionFormData().title('天蓋の武具').body(`天蓋の敵への傷が 35% 大きい。使う（右クリック）と技が出る。\n\n${armsText()}`).button('戻る').show(player);
      return openMenu(player);
    case 'help': return pages(player, '遊び方', HOW_TO_PLAY);
    case 'chronicle': {
      const list = chronicleList();
      await new ActionFormData().title('年代記').body(list.length ? list.slice(-30).reverse().join('\n') : 'まだ何も起きていない。').button('戻る').show(player);
      return openMenu(player);
    }
    case 'records': return recordMenu(player);
    case 'settings': return openSettings(player);
    case 'admin': return adminMenu(player);
    default: return undefined;
  }
}

async function adminMenu(player) {
  const story = getStory();
  const form = new ActionFormData().title('管理者の操作').body(`破壊の仕事：待ち ${destructionStats().queue}／落下中の島 ${activeIslands()}`);
  const actions = [];
  const add = (label, id) => { form.button(label); actions.push(id); };
  if (!story.started) add('いますぐ物語を始める', 'start');
  if (story.started) {
    add('ここに島を落とす', 'island');
    if (story.chapter < 3) add('次の章へ進める', 'chapter');
    add('天喰いを1体目覚めさせる', 'giant');
    add('いますぐ結末を迎える', 'ending');
  }
  add('物語を最初に戻す', 'reset');
  add('戻る', 'back');
  const res = await form.show(player);
  if (res.canceled || res.selection === undefined) return undefined;
  switch (actions[res.selection]) {
    case 'start':
      if (!startStory('menu')) player.sendMessage('§7物語はもう始まっています。');
      return undefined;
    case 'island': {
      const l = player.location;
      if (player.dimension.id !== 'minecraft:overworld' || !nightThreat({ x: l.x + 12, z: l.z })) player.sendMessage('§7ここには落とせません（地上の、読み込まれている場所で使ってください）。');
      return undefined;
    }
    case 'chapter': advanceChapter(true); return undefined;
    case 'giant': {
      const w = getWorld();
      const t = GIANT_ORDER.find(g => !w.giants.some(x => x.type === g && x.state !== 'dead'));
      if (!t || !wakeGiant(t, player.location)) player.sendMessage('§7目覚めさせられる天喰いがいないか、場所が見つかりません。');
      else player.sendMessage(`§7${GIANTS[t].name}を目覚めさせました。`);
      return undefined;
    }
    case 'ending': finishCycle('admin'); return undefined;
    case 'reset':
      saveStory(newStory());
      saveWorld(newWorld(1, seedNum()));
      player.sendMessage('§6[天蓋戦争]§r 物語を最初に戻しました（壊れた地形はそのまま残ります）。');
      return undefined;
    default: return openMenu(player);
  }
}

export async function openSettings(player) {
  const s = getSettings();
  if (!isOperator(player)) {
    player.sendMessage('§7設定を変えられるのは管理者だけです。');
    return;
  }
  const form = new ModalFormData()
    .title('天蓋戦争の設定')
    .slider('物語が始まる日', 1, 30, { defaultValue: s.startDay, valueStep: 1 })
    .dropdown('規模（島の大きさ・敵の多さ・逆さ城の広さ）', [...SCALE_LABELS], { defaultValueIndex: SCALES.indexOf(s.scale) })
    .dropdown('地形破壊の守り', [...PROTECT_LABELS], { defaultValueIndex: PROTECTS.indexOf(s.protect) })
    .dropdown('八界風記との連動の深さ', [...LINK_LABELS], { defaultValueIndex: LINKS.indexOf(s.link) })
    .dropdown('空の裏界の裂け目（常設の空を出すときだけ）', [...RIFT_LABELS], { defaultValueIndex: RIFTS.indexOf(s.rifts) })
    .toggle('空の裏界を常に出す（重い・地上が暗くなる）', { defaultValue: s.mirror })
    .toggle('勢力の霧', { defaultValue: s.fog })
    .submitButton('保存');
  const res = await form.show(player);
  if (res.canceled || !res.formValues) return;
  const values = res.formValues.filter(v => v !== undefined);
  const next = saveSettings(settingsFromForm(values, s));
  player.sendMessage(`§6[天蓋戦争]§r 設定を保存しました（規模：${SCALE_LABELS[SCALES.indexOf(next.scale)]}）。`);
}
