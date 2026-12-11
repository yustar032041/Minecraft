// 八界風記との連動：「入っているか」の判定と、重い仕事・将と災厄の合図。
// 保存値はアドオンごとに分かれていて読めないので、MOB の種類があるかどうかで判定し、
// 連絡は scriptevent（アドオンどうしの合図）で行う。八界風記側は v7.2.7 の tengai_bridge.js が受け取る。
import { EntityTypes, system } from '@minecraft/server';

let present;
export function hakkaiPresent() {
  if (present === undefined) {
    try {
      present = Boolean(EntityTypes.get('hakkai:time_warden'));
    } catch {
      present = false;
    }
  }
  return present;
}

let heavy = false;
// 天蓋戦争が重い仕事（裏界づくり・地形破壊）をしている間は '1'、終わったら '0' を送る
export function announceHeavy(on) {
  if (heavy === on) return;
  heavy = on;
  try {
    system.sendScriptEvent('tengai:heavy', on ? '1' : '0');
  } catch {
    // 合図を送れなくても遊びには影響しない
  }
}

// 八界風記に「天蓋戦争が入っている」ことを知らせる（八界風記 v7.2.7 以降が受け取る）。
// 将・災厄の知らせ（tengai:boss / tengai:boss_end）は monsters.js が送る。
export const TENGAI_VERSION = '1.6.0';
export function announceHello() {
  system.runTimeout(() => {
    if (!hakkaiPresent()) return;
    try { system.sendScriptEvent('tengai:hello', TENGAI_VERSION); } catch { /* 送れなくても遊べる */ }
  }, 100);
}
