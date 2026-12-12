// 4 人レイド「残響の巣」（§11.7): 亀裂の最深部に開く定期決戦。
// 3 日周期の異変に合わせて構成が変わり、報酬は欠片の大口＋変異の核＋称号。
// 純粋モジュール: 周期の判定・構成・報酬・参加人数の制約。
export const RAID_PERIOD_DAYS=3,RAID_MAX_PLAYERS=4,RAID_MIN_PLAYERS=1;
export const RAID_TITLES=Object.freeze({1:'巣潜り',3:'巣裂き',5:'残響の終わり'});
// 異変（era）ごとの構成: 敵の数・波の数・ボスの HP 倍率。
export function raidPlan(seed,era){
 const waves=3+Math.floor(unit(seed,'waves',era)*3),foesPerWave=4+Math.floor(unit(seed,'foes',era)*3);
 const bossMul=2+Math.floor(unit(seed,'boss',era)*3);
 return {era,waves,foesPerWave,bossMul,bossName:'巣の主',id:`raid:${era}`};
}
export const raidOpen=day=>Math.floor(Math.max(0,day|0)/RAID_PERIOD_DAYS);
// 報酬（人数で分割しない——全員が同額を受ける）。
export function raidReward(plan,mode='journey'){
 const mul={journey:1,adept:1.5,finale:2}[mode]??1;
 return {shards:Math.round((80+plan.waves*15)*mul),cores:2,seals:plan.bossMul>=4?1:0,title:plan.waves>=5?RAID_TITLES[5]:RAID_TITLES[1]};
}
// 参加の制約。
export function canStartRaid(players){const n=players?.length??0;return n>=RAID_MIN_PLAYERS&&n<=RAID_MAX_PLAYERS;}
function unit(seed,...parts){let h=seed>>>0;for(const p of parts){const s=String(p);for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619)>>>0;}h^=h>>>13;h=Math.imul(h,3266489909)>>>0;h^=h>>>16;return (h>>>0)/4294967296;}
