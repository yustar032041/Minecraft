// 層の扉と無限手続き部屋（§10.5): 八界それぞれの地下・上空に置かれる扉から潜る。
// 部屋は 16×16×8 のテンプレ 24 種（§7.2 の 2 倍体制）×4 隅の扉接続で深さ無限。
// 灯はなし（決定）: 制限は層の法則だけ。時代は 3 日ごとに回り、部屋構成・宝が再生成。
// すべて seed 決定論: 同じ（層×時代×深さ）なら誰でも同じ部屋列。
export const ROOM_SIZE=Object.freeze({x:16,z:16,y:8});
export const ROOM_KINDS=Object.freeze(['hall','vault','foes','law','rest','shop','trap','shaft','lake','altar','library','boss',
 'cross','garden','furnace','star','echo','market','well','flood','mirror','forge','nest','endroom']);
export const LAW_KINDS=Object.freeze(['lowgrav','fog','swarm','quick','mirror']);
export const LAWS=Object.freeze({
 lowgrav:Object.freeze({name:'低重力',note:'跳ぶと 2 倍飛ぶ。落ちるのもゆっくり'}),
 fog:Object.freeze({name:'霧',note:'視界が狭まる。音で敵を探す'}),
 swarm:Object.freeze({name:'増援',note:'敵が隊列で現れる'}),
 quick:Object.freeze({name:'早時計',note:'何もかも速い。隙が短い'}),
 mirror:Object.freeze({name:'反転',note:'足場が裏返る。縁に注意'}),
});
export const ERA_DAYS=3;
// 層の扉の設置場所（realm ごと）: 地下と上空の 2 か所＋村の外れの最初の扉。
export const DOOR_SPOTS=Object.freeze(['under','sky','village']);
// era: ゲーム内日 / ERA_DAYS。同じ時代の間は同じ部屋列・宝。
export const eraOf=day=>Math.floor(Math.max(0,day|0)/ERA_DAYS);
// 深さ depth(0..)の部屋列。kind・法則・宝が決まる（4 隅接続の整合は roomLinks で検証）。
export function roomSequence(seed,element,era,depth){
 const n=8+Math.floor(unit(seed,element,era,depth,'n')*5);
 const hasBoss=depth>=5&&(depth+1)%5===0;
 const list=[];
 for(let i=0;i<n-(hasBoss?1:0);i++){
  let k=ROOM_KINDS[Math.floor(unit(seed,element,era,depth,i,'k')*ROOM_KINDS.length)];
  if(i===0)k='hall';
  if(list.length>=3&&(k==='boss'||k==='altar'))k=ROOM_KINDS[Math.floor(unit(seed,'alt',element,era,depth,i)*ROOM_KINDS.length)];
  if(i===n-1-(hasBoss?1:0))k='altar';
  list.push(k);
 }
 if(hasBoss)list.push('boss');
 const law=LAW_KINDS[Math.floor(unit(seed,element,era,depth,'law')*LAW_KINDS.length)];
 const loot=lootFor(seed,element,era,depth,list);
 return {depth,law,rooms:list,loot,boss:hasBoss};
}
function lootFor(seed,element,era,depth,rooms){
 const vaults=rooms.filter(k=>k==='vault'||k==='shop').length;
 const base=3+depth*2+vaults*4,boss=rooms.includes('boss')?12:0;
 const rolls=[];for(let i=0;i<Math.min(6,1+Math.floor(base/6));i++)rolls.push({shards:base+Math.floor(unit(seed,'loot',era,depth,i)*8),element});
 return {shards:base+boss,rolls};
}
// 4 隅接続の整合: 各部屋は東西南北のうち 2 つ以上の扉を持ち、入口と出口がつながる。
export function roomLinks(seq){
 const n=seq.rooms.length,out=[];
 for(let i=0;i<n;i++){
  const links=[];
  if(i>0)links.push('北');
  if(i<n-1)links.push('南');
  const side=unit(seq,i,'side');
  if(side<.5)links.push('東');else links.push('西');
  out.push(links);
 }
 return out;
}
export function lawOf(seq){return LAWS[seq.law]??LAWS.lowgrav;}
// 欠片の収支（§10.8): 深く潜るほど大口。時代が回ると宝も更新。
export function shardReward(seq,mode='journey'){
 const base=seq.loot.shards;
 const mul={journey:1,adept:1.5,finale:2}[mode]??1;
 return Math.max(1,Math.round(base*mul));
}
function unit(seed,...parts){let h=seed>>>0;for(const p of parts){const s=String(p);for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619)>>>0;}h^=h>>>13;h=Math.imul(h,3266489909)>>>0;h^=h>>>16;return (h>>>0)/4294967296;}
// 扉のメニュー行（§10.1-4)。
export function doorLines(seed,element,day,mode){
 const era=eraOf(day),next=(era+1)*ERA_DAYS;
 return [
  `§b${element}の層 §7時代 ${era+1}（あと ${Math.max(1,next-(day|0))} 日で再生成）`,
  `§7潜る深さを選ぶと、その深さの部屋列と法則が決まります`,
  ...[0,1,2,3].map(d=>{const s=roomSequence(seed,element,era,era+d);return `§e深さ ${era+d+1}§7 法則:${lawOf(s).name} 部屋${s.rooms.length}${s.boss?' §c主あり':''} 欠片の目安${shardReward(s,mode)}`;}),
 ];
}
