// 天蓋の書：状況の確認と設定。試作用の操作は管理者だけが使える。
import { PlayerPermissionLevel, world } from '@minecraft/server';
import { ActionFormData, ModalFormData } from '@minecraft/server-ui';
import {
  LINKS, LINK_LABELS, PROTECTS, PROTECT_LABELS, RIFTS, RIFT_LABELS, SCALES, SCALE_LABELS, SCALE_RADIUS, settingsFromForm,
} from './core/settings.js';
import { chapterLabel, dayLabel, daysUntilStart, newStory } from './core/story_core.js';
import { getSettings, getStory, saveSettings, saveStory } from './store.js';
import { hakkaiPresent } from './hakkai_link.js';
import { clearMirrorAround, mirrorStats, setMirrorPaused } from './mirror.js';
import { startStory } from './story.js';

export function isOperator(player) {
  try {
    const level = player.playerPermissionLevel;
    return level === undefined || level === PlayerPermissionLevel.Operator;
  } catch {
    return false;
  }
}

export function statusText() {
  const story = getStory();
  const settings = getSettings();
  let day = 0;
  try { day = world.getDay(); } catch { /* 表示だけ */ }
  const m = mirrorStats();
  const lines = [
    `§l天蓋戦争§r §7（試作 M1：空の裏界）`,
    `日にち：${dayLabel(day)}`,
    story.started
      ? `物語：${chapterLabel(story)}`
      : `物語：まだ始まっていない（${settings.startDay}日目に始まる。あと${daysUntilStart(day, settings.startDay)}日）`,
    `裏界：${settings.mirror ? (m.paused ? '止めている' : m.running ? '作っている' : '待機') : '作らない設定'}`
      + `　できたチャンク ${m.saved}　待ち ${m.queue}`,
    `　この回の平均 ${m.avgMs} ミリ秒／チャンク（最後 ${m.lastMs}）`,
    `規模：${SCALE_LABELS[SCALES.indexOf(settings.scale)]}（半径 ${SCALE_RADIUS[settings.scale]} チャンク）`,
    `八界風記：${hakkaiPresent() ? '一緒に入っている' : '入っていない'}`,
  ];
  return lines.join('\n');
}

export async function openMenu(player) {
  const op = isOperator(player);
  const form = new ActionFormData().title('天蓋の書').body(statusText()).button('設定');
  const actions = ['settings'];
  if (op) {
    if (!getStory().started) { form.button('試作：いますぐ物語を始める'); actions.push('start'); }
    const m = mirrorStats();
    if (m.paused) { form.button('試作：裏界づくりを再開する'); actions.push('resume'); }
    else { form.button('試作：近くの裏界を消して止める'); actions.push('clear'); }
    form.button('試作：物語を最初に戻す'); actions.push('reset');
  }
  form.button('閉じる'); actions.push('close');
  const res = await form.show(player);
  if (res.canceled || res.selection === undefined) return;
  const action = actions[res.selection];
  if (action === 'settings') return openSettings(player);
  if (!op) return;
  if (action === 'start') {
    if (!startStory('menu')) player.sendMessage('§7物語はもう始まっています。');
  } else if (action === 'resume') {
    setMirrorPaused(false);
    player.sendMessage('§6[天蓋戦争]§r 裏界づくりを再開しました。');
  } else if (action === 'clear') {
    setMirrorPaused(true);
    const n = clearMirrorAround(player, SCALE_RADIUS[getSettings().scale] + 2);
    player.sendMessage(`§6[天蓋戦争]§r 近くの裏界を ${n} チャンク消して、裏界づくりを止めました（高さ230より上にあったものは消えます）。再開は天蓋の書から。`);
  } else if (action === 'reset') {
    saveStory(newStory());
    player.sendMessage('§6[天蓋戦争]§r 物語を最初に戻しました（できている裏界はそのまま残ります）。');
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
    .dropdown('規模（裏界の広さ・敵の多さ）', [...SCALE_LABELS], { defaultValueIndex: SCALES.indexOf(s.scale) })
    .dropdown('地形破壊の守り', [...PROTECT_LABELS], { defaultValueIndex: PROTECTS.indexOf(s.protect) })
    .dropdown('八界風記との連動の深さ', [...LINK_LABELS], { defaultValueIndex: LINKS.indexOf(s.link) })
    .dropdown('裏界の裂け目（光が差しこむ穴）', [...RIFT_LABELS], { defaultValueIndex: RIFTS.indexOf(s.rifts) })
    .toggle('裏界を作る', { defaultValue: s.mirror })
    .toggle('裏界の霧', { defaultValue: s.fog })
    .submitButton('保存');
  const res = await form.show(player);
  if (res.canceled || !res.formValues) return;
  const values = res.formValues.filter(v => v !== undefined);
  const next = saveSettings(settingsFromForm(values, s));
  player.sendMessage(`§6[天蓋戦争]§r 設定を保存しました（規模：${SCALE_LABELS[SCALES.indexOf(next.scale)]}）。`);
}
