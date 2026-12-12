// 終幕キャンペーン「層の名残」（§11.1)と最終決戦「終幕の主」（§11.2)。
// 全 6 章・撮影演出の台本・完結記録。融合ボスは 3 形態・戦闘中に層の法則が入れ替わる。
// 純粋モジュール: 進行条件と形態の移行・報酬を計算する。
export const CHAPTERS=Object.freeze([
 {id:'shards',name:'第一章・欠片の意味',need:{shards:50},note:'欠片を集め、層の扉の意味を読む'},
 {id:'truth',name:'第二章・変異の正体',need:{mutants:3},note:'変異体を 3 体討伐し、歪みの源を知る'},
 {id:'doors',name:'第三章・層の扉の先',need:{depth:5},note:'層の扉の深さ 5 に届く'},
 {id:'echo',name:'第四章・天喰いと管理者の残響',need:{echoes:2},note:'ふたつの残響に触れる'},
 {id:'merge',name:'第五章・両系統の合流',need:{seals:1},note:'両界の印を 1 つ作る'},
 {id:'door',name:'第六章・終幕の扉',need:{voidTower:true},note:'エンドの終刻の塔で扉を開く'},
]);
export const CHAPTER_ORDER=CHAPTERS.map(c=>c.id);
// 進行: 達成した章の数。need は達成記録（counters）と比較する。
export function chapterProgress(counters){
 const done=[];for(const c of CHAPTERS){
  const ok=Object.entries(c.need).every(([k,v])=>(counters?.[k]??0)>=v);
  if(ok)done.push(c.id);else break;
 }
 return {done,next:CHAPTERS[done.length]?.id??undefined,cleared:done.length===CHAPTERS.length};
}
// 終幕の主: 3 形態・戦闘中に法則が入れ替わる（§19.1 のボスバーと接続）。
export const FINALE_STAGES=3;
export const FINALE_LAWS=Object.freeze(['lowgrav','fog','swarm','quick','mirror']);
export function finaleStage(hpFrac){
 const f=Math.max(0,Math.min(1,hpFrac));
 return f>2/3?0:f>1/3?1:2;
}
export function finaleLaw(seed,stage){return FINALE_LAWS[Math.floor(unit(seed,stage,'law')*FINALE_LAWS.length)];}
export function finaleName(stage){return ['終幕の主','終幕の主・第二形態','終幕の主・終焉'][Math.max(0,Math.min(2,stage|0))];}
// 挑戦条件（決定）: 守り 47 級の武具＋欠片の納付。
export const FINALE_OFFERING=200;
export function finaleEligible({armorTotal,shards}){return (armorTotal??0)>=40&&(shards??0)>=FINALE_OFFERING;}
// 報酬: 両界の印＋最終武具の解放（守り 47 上限は守る）。
export function finaleReward(){return {seals:1,unlock:'final_gear',note:'最終武具の製作が解禁される'};}
// エンディング後（決定）: 残響の変異体が常在・転送網の自由建設。
export const POST_FINALE=Object.freeze({echoMutants:true,portalNetwork:true,memorial:true});
// 撮影演出の台本（章ごとの字幕）。
export function chapterScript(chapter){
 const c=CHAPTERS.find(x=>x.id===chapter);if(!c)return [];
 return [`§5—— ${c.name} ——`,`§7${c.note}`,`§r§d（世界が静かに色を変える）`];
}
function unit(seed,...parts){let h=seed>>>0;for(const p of parts){const s=String(p);for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619)>>>0;}h^=h>>>13;h=Math.imul(h,3266489909)>>>0;h^=h>>>16;return (h>>>0)/4294967296;}
