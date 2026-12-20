// 戦役銃の弾種（v2.0.0 §10.4): 5 種の特殊弾＋通常弾。
// 弾種は銃そのものではなく「装填した弾」で決まる。リロード時に持ち物の
// 弾薬から選ばれ、銃に銘として残る（次のリロードまで続く）。
// 数値は掛け率で持たせ、銃ごとの基本値に乗せる（gunStats 参照）。
export const WAR_AMMO_KIND_KEY='hakkai:war_ammo_kind_v1';
export const WAR_AMMO_KINDS=Object.freeze({
 plain:Object.freeze({name:'',item:'hakkai:war_ammo',dmg:1,pellets:0,range:1,kick:1,burn:0,stun:0,root:0,pierce:0}),
 pierce:Object.freeze({name:'貫通',item:'hakkai:war_ammo_pierce',dmg:.9,pellets:0,range:1.1,kick:1.1,burn:0,stun:0,root:0,pierce:1}),
 scatter:Object.freeze({name:'散弾',item:'hakkai:war_ammo_scatter',dmg:.75,pellets:2,range:.55,kick:1.35,burn:0,stun:0,root:0,pierce:0}),
 phosphor:Object.freeze({name:'燐',item:'hakkai:war_ammo_phosphor',dmg:.85,pellets:0,range:.95,kick:1.15,burn:5,stun:0,root:0,pierce:0,antiMutant:1.25}),
 volt:Object.freeze({name:'電撃',item:'hakkai:war_ammo_volt',dmg:.8,pellets:0,range:.9,kick:1.1,burn:0,stun:10,root:0,pierce:0}),
 frost:Object.freeze({name:'凍結',item:'hakkai:war_ammo_frost',dmg:.85,pellets:0,range:.95,kick:1.1,burn:0,stun:0,root:40,pierce:0}),
});
export const AMMO_ITEMS=Object.freeze(Object.values(WAR_AMMO_KINDS).map(k=>k.item));
// 弾薬アイテム ID → 弾種キー。不明な ID は undefined。
export function ammoKindOf(itemId){
 if(typeof itemId!=='string')return undefined;
 for(const [key,k] of Object.entries(WAR_AMMO_KINDS))if(k.item===itemId)return key;
 return undefined;
}
// 銃に残った銘から弾種キーを取り出す（無銘・不正値は通常弾）。
export function gunAmmoKind(item){
 try{const v=item?.getDynamicProperty(WAR_AMMO_KIND_KEY);return v&&WAR_AMMO_KINDS[v]?v:'plain';}catch{return 'plain';}
}
// 弾種と改造を合わせた実効値。pellets は散弾の追加数（射撃のraysに足す）。
export function ammoStats(gun,kindKey,mods={}){
 const k=WAR_AMMO_KINDS[kindKey]??WAR_AMMO_KINDS.plain,rank=mods.rank??0;
 return {
  name:k.name,damage:Math.round(gun.damage*k.dmg*(1+rank*.25)),
  pellets:gun.pellets+k.pellets,range:Math.round(gun.range*k.range*10)/10,kick:gun.kick*k.kick,
  burn:k.burn,stun:k.stun,root:k.root,pierce:k.pierce,antiMutant:k.antiMutant??1,
 };
}
// 発射のraysを作る横のずれ（散弾で本数が増える）。1 発は 0（正確）。
export function pelletOffsets(count){
 const n=Math.max(1,Math.min(9,count|0));
 if(n===1)return [0];
 return Array.from({length:n},(_,i)=>-.055+.11*i/(n-1));
}
// 持ち物から装填できる弾種を選ぶ（通常弾を優先、順に特殊弾）。container は getItem(i) を持つ。
export function heldAmmoKind(container){
 for(const k of Object.keys(WAR_AMMO_KINDS)){
  const item=WAR_AMMO_KINDS[k].item;
  for(let i=0;i<container.size;i++){const x=container.getItem(i);if(x?.typeId===item&&Number.isInteger(x.amount)&&x.amount>0)return k;}
 }
 return undefined;
}
// v2.3.12: リロードで装てんする弾種。銃に残っている銘を最優先し、その弾薬が
// なければ持ち物から（通常弾→特殊弾の順）選ぶ。銘があっても弾薬が無い銘に
// 固執せず、持っている弾で装てんする。
export function hasAmmoKind(container,key){
 const item=WAR_AMMO_KINDS[key]?.item;if(!item)return false;
 for(let i=0;i<container.size;i++){const x=container.getItem(i);if(x?.typeId===item&&Number.isInteger(x.amount)&&x.amount>0)return true;}
 return false;
}
export function pickAmmoKind(container,item){
 if(!container)return undefined;
 const cur=gunAmmoKind(item);
 if(cur&&cur!=='plain'&&hasAmmoKind(container,cur))return cur;
 return heldAmmoKind(container);
}
// 対変異体ボーナス（燐弾）。mutant は変異体の判定（真偽）。
export function mutantMultiplier(kindKey,isMutant){
 const k=WAR_AMMO_KINDS[kindKey]??WAR_AMMO_KINDS.plain;
 return isMutant?(k.antiMutant??1):1;
}
