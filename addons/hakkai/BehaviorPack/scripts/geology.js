// オーバーワールドの地質（§10.6): 巨大峡谷・超大洞窟系・水晶地帯・浮島大群・深海溝の
// 5 種を region 512 あたり 2〜3 か所に置く。配置は純粋（seed 決定論）で、
// site/road/村の保護判定は ctx.blocked に任せる（ランタイムが実際のブロックを先に調べる）。
// 扉・亀裂との連動: 水晶地帯と超大洞窟系には層の扉が、峡谷の底と浮島の洞には天蓋の亀裂が混ざる。
export const GEO_REGION=512,GEO_PER_REGION_MAX=3;
export const GEOLOGY_KINDS=Object.freeze({
 canyon:Object.freeze({name:'巨大峡谷',layer:'表層',door:false,crack:true,resource:'hakkai:shard_raw_0',note:'地表を走る大峡谷。底に亀裂が開くことがある'}),
 cavern:Object.freeze({name:'超大洞窟系',layer:'地下',door:true,crack:false,resource:'hakkai:shard_raw_3',note:'巨大チャンバーが連なる空洞。奥に層の扉'}),
 crystal:Object.freeze({name:'水晶地帯',layer:'表層',door:true,crack:false,resource:'hakkai:shard_raw',note:'晶柱と結晶湖。層の欠片の原石の唯一の地表源。奥に層の扉'}),
 skyisle:Object.freeze({name:'浮島大群',layer:'空',door:false,crack:true,resource:'hakkai:shard_raw_0',note:'巨大浮島の連なり。洞に亀裂'}),
 trench:Object.freeze({name:'深海溝',layer:'海',door:false,crack:true,resource:'hakkai:shard_raw_1',note:'海底から沈む溝。溝底に亀裂'}),
});
export const GEO_ORDER=Object.freeze(['canyon','cavern','crystal','skyisle','trench']);
// region ごとの候補（順番が安定・重複なし・相性の悪い組を避ける: 峡谷と水晶は離す）。
export function geologyCandidates(seed,gx,gz){
 const at=(tag,margin=96)=>({x:gx*GEO_REGION+margin+Math.floor(unit(seed,tag,'x',gx,gz)*(GEO_REGION-2*margin)),z:gz*GEO_REGION+margin+Math.floor(unit(seed,tag,'z',gx,gz)*(GEO_REGION-2*margin))});
 const count=2+Math.floor(unit(seed,'geoN',gx,gz)*(GEO_PER_REGION_MAX-1));
 const kinds=[];
 for(let i=0;kinds.length<count&&i<count*6;i++){
  const k=GEO_ORDER[Math.floor(unit(seed,'geoK',i,gx,gz)*GEO_ORDER.length)];
  if(kinds.includes(k))continue;
  kinds.push(k);
 }
 const out=[];
 for(const k of kinds){const at2=at(`geo:${k}`);out.push({kind:k,...at2,id:`geo:${k}:${gx}:${gz}`});}
 // 峡谷と水晶が 96 ブロック以内なら水晶を動かす（両方の穴が同時に塞がらないように）。
 const canyon=out.find(o=>o.kind==='canyon'),crystal=out.find(o=>o.kind==='crystal');
 if(canyon&&crystal&&Math.hypot(canyon.x-crystal.x,canyon.z-crystal.z)<96){crystal.x=gx*GEO_REGION+((canyon.x-gx*GEO_REGION)<GEO_REGION/2?GEO_REGION-96:96);}
 return out;
}
function unit(seed,...parts){let h=seed>>>0;for(const p of parts){const s=String(p);for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619)>>>0;}h^=h>>>13;h=Math.imul(h,3266489909)>>>0;h^=h>>>16;return (h>>>0)/4294967296;}
// 扉・亀裂の有無を含む表示行（図鑑の地質図で使う）。
export function geologySummary(kind){const k=GEOLOGY_KINDS[kind];if(!k)return '';const marks=[k.door?'§b層の扉':undefined,k.crack?'§d亀裂':undefined].filter(Boolean).join('・');return `§e${k.name}§r §7${k.layer}${marks?` ${marks}`:''} §f${k.resource}`;}
// 地質内ボーナス（§10.3): 機械が地質の範囲内にあると加工速度・工房値 ×1.25。
export const GEO_BONUS=1.25;
export function inGeologyBonus(site,p,radius=64){return !!site&&!!p&&Math.hypot((p.x??p.location?.x)-site.x,(p.z??p.location?.z)-site.z)<=radius?GEO_BONUS:1;}
