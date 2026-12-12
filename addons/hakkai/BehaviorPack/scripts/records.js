// 記録の書庫（10 画面目 §9.2)と戦闘帳簿（§17)、終幕画廊（§11.10)の台帳。
// 実績 4 系統（工業・討伐・探索・戦功)・称号・小報酬・銘の収集。
// 純粋モジュール: 実績の判定と称号の計算。
export const RECORD_KINDS=Object.freeze(['industry','hunt','explore','merit']);
export const ACHIEVEMENTS=Object.freeze([
 {id:'first_machine',kind:'industry',name:'最初の歯車',need:{machineRuns:1},reward:5},
 {id:'line_master',kind:'industry',name:'生産の導き',need:{machineRuns:500},reward:30},
 {id:'auto_hub',kind:'industry',name:'中枢の心臓',need:{workshopValue:400},reward:60},
 {id:'first_mutant',kind:'hunt',name:'歪みの刈り手',need:{mutants:1},reward:10},
 {id:'mutant_ten',kind:'hunt',name:'歪みの歩み',need:{mutants:10},reward:40},
 {id:'boss_finale',kind:'hunt',name:'終幕を閉じる者',need:{finale:1},reward:100},
 {id:'depth_five',kind:'explore',name:'層渡り',need:{maxDepth:5},reward:20},
 {id:'depth_ten',kind:'explore',name:'深淵の歩み',need:{maxDepth:10},reward:50},
 {id:'geo_all',kind:'explore',name:'地質の開拓者',need:{geologyKinds:5},reward:40},
 {id:'war_merit',kind:'merit',name:'戦功の星',need:{merit:50},reward:30},
 {id:'war_ally',kind:'merit',name:'連合の柱',need:{donated:1200},reward:60},
 {id:'raid_win',kind:'merit',name:'巣裂き',need:{raids:1},reward:40},
]);
// 達成判定: counters は各系統の累計。新規に達成したものだけ返す（報酬の重複防止）。
export function newlyAchieved(counters,already){
 // already は配列・Set・達成 ID のオブジェクトのどれでも受ける。
 const done=new Set(Array.isArray(already)?already:(already&&typeof already[Symbol.iterator]==='function'?[...already]:Object.keys(already??{}))),out=[];
 for(const a of ACHIEVEMENTS){
  if(done.has(a.id))continue;
  const ok=Object.entries(a.need).every(([k,v])=>(counters?.[k]??0)>=v);
  if(ok)out.push(a);
 }
 return out;
}
// 称号（実績からの自動選択・最も重いものを 1 つ）。
export function titleOf(counters){
 const t=[];
 if((counters?.mutants??0)>=10)t.push('歪みの歩み');
 if((counters?.maxDepth??0)>=10)t.push('深淵の歩み');
 if((counters?.finale??0)>=1)t.push('終幕を閉じる者');
 if((counters?.raids??0)>=1)t.push('巣裂き');
 if((counters?.geologyKinds??0)>=5)t.push('地質の開拓者');
 return t.length?t[t.length-1]:'旅人';
}
// 戦闘帳簿（§17): 与ダメージ・討伐時間の記録と上位 5 件。
export function ledgerAdd(ledger,{name,damage,seconds}){
 const rows=(ledger?.rows??[]).concat([{name,damage:Math.max(0,damage|0),seconds:Math.max(0,seconds|0)}]).slice(-20);
 return {...ledger,rows};
}
export function ledgerTop(ledger){return (ledger?.rows??[]).slice().sort((a,b)=>b.damage-a.damage).slice(0,5);}
export function ledgerLines(ledger){
 const top=ledgerTop(ledger);
 return top.length?top.map((r,i)=>`§7${i+1}. ${r.name} 与${r.damage} ${r.seconds}秒`):['§7まだ記録がありません'];
}
// 終幕画廊（§11.10): 達成ごとに絵が増える（既存テクスチャの流用）。字幕つき。
export function galleryItems(counters,when){
 const items=[];
 if((counters?.finale??0)>=1)items.push({art:'gallery_finale',caption:`終幕の主を倒した（${when?.finale??'?'}）`});
 if((counters?.maxDepth??0)>=10)items.push({art:'gallery_depth',caption:'深さ 10 に届いた'});
 if((counters?.mutants??0)>=10)items.push({art:'gallery_mutant',caption:'変異体を 10 体討伐'});
 if((counters?.raids??0)>=1)items.push({art:'gallery_raid',caption:'残響の巣を制圧'});
 if((counters?.machineRuns??0)>=500)items.push({art:'gallery_industry',caption:'生産 500 を超えた'});
 return items;
}
