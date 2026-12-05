// 八界風記との連動（M0 では「入っているか」の判定と、重い仕事の合図だけ）。
// 保存値はアドオンごとに分かれていて読めないので、MOB の種類があるかどうかで判定し、
// 連絡は scriptevent（アドオンどうしの合図）で行う。八界風記側の受け取りは M9 で足す。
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
