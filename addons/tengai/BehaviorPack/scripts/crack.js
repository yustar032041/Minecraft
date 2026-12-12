// 天蓋の亀裂（§10.5・E3): 天蓋戦争側の潜入。地質・ネザー・エンドに開き、
// 深さごとに法則が変わり、最深部はエンドに接続する（§19.3）。
// 報酬は層の欠片（共通通貨 §10.8)。討伐記録は亀裂ごとに保存される。
export const CRACK_LAWS=Object.freeze({
 ember:Object.freeze({name:'焔の層',note:'地面が熔ける。足場が減っていく'}),
 ash:Object.freeze({name:'灰の層',note:'灰の煙で視界が消える'}),
 star:Object.freeze({name:'星の層',note:'星屑が降る。光るもので読む'}),
 void:Object.freeze({name:'虚の層',note:'重力が薄い。落ちると表層へ'}),
 echo:Object.freeze({name:'残響の層',note:'敵の技が 0.5 秒遅れて再来する'}),
});
export const CRACK_ORDER=Object.freeze(['ember','ash','star','void','echo']);
export const CRACK_MAX_DEPTH=9;
// 深さごとの構成（法則・敵の数・報酬）。最深部はエンド接続の印を持つ。
export function crackFloor(seed,depth){
 const d=Math.max(0,Math.min(CRACK_MAX_DEPTH,depth|0));
 const law=CRACK_ORDER[d%CRACK_ORDER.length];
 const foes=3+Math.floor(unit(seed,'foes',d)*4)+d;
 const shards=6+d*5+Math.floor(unit(seed,'shard',d)*6);
 const boss=d>=CRACK_MAX_DEPTH;
 return {depth:d,law,foes,shards,boss,endsAtVoid:boss};
}
function unit(seed,...parts){let h=seed>>>0;for(const p of parts){const s=String(p);for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619)>>>0;}h^=h>>>13;h=Math.imul(h,3266489909)>>>0;h^=h>>>16;return (h>>>0)/4294967296;}
// 亀裂のメニュー行（§10.1-7)。
export function crackLines(seed,mode='journey'){
 const mul={journey:1,adept:1.5,finale:2}[mode]??1;
 return [
  `§d=== 天蓋の亀裂 ===`,
  ...[0,2,4,6,8].map(d=>{const f=crackFloor(seed,d);return `§e深さ ${d+1}§7 ${CRACK_LAWS[f.law].name} 敵${f.foes} 欠片の目安${Math.round(f.shards*mul)}${f.boss?' §c最深部':''}`;}),
  `§7最深部はエンドの虚につながる`,
 ];
}
// 踏破の記録（§23.1): 深さごとに最初の 1 回だけ報酬。リストは壊れても空に落ちる。
export const CRACK_DONE_KEY='tengai:crack_done_v1';
export function readDone(raw){
 try{
  const v=JSON.parse(String(raw??'[]'));
  return Array.isArray(v)?v.filter(d=>Number.isInteger(d)&&d>=0&&d<CRACK_MAX_DEPTH).slice(-40):[];
 }catch{return [];}
}
export function withDone(done,depth){
 const first=!done.includes(depth);
 return {first,next:first?[...done,depth].slice(-40):done};
}
