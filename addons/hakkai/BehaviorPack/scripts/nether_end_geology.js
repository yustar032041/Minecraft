// ネザー「炎炉の領域」とエンド「終刻の領域」の大規模地形（§19.2・§19.3・§19.5)。
// 両ディメンションに既に住む八界の敵家族（hell/red/warped/basalt/soul/end)の世界を
// 作り替える。region 512 あたり 2〜3 か所（表層と同じ方式・決定論）。
// 新資源: 焔晶（ネザー)・虚核（エンド)。
export const NETHER_GEO=Object.freeze({
 canyon:Object.freeze({name:'溶鉱の峡谷',door:'furnace',resource:'hakkai:flamecrystal',note:'炎炉の扉と火炉の主の舞台'}),
 marsh:Object.freeze({name:'硫黄の沼地',door:false,resource:'hakkai:flamecrystal_raw',note:'間欠泉の移動路。泉の底に焔晶の原石'}),
 fault:Object.freeze({name:'黒曜の断層',door:false,resource:'hakkai:flamecrystal_raw',note:'溶岩の滝と遺跡の橋。銃撃戦の地形'}),
 bones:Object.freeze({name:'巨骨の荒野',door:false,resource:'hakkai:flamecrystal_raw',note:'巨獣の骨架。骨の中がダンジョンと発掘'}),
 ashcap:Object.freeze({name:'灰の天蓋',door:false,resource:'hakkai:flamecrystal',note:'上層の灰雲海と浮遊灰島。焔晶の露出が良い'}),
 forgecity:Object.freeze({name:'鋳物の都',door:false,resource:'hakkai:flamecrystal',note:'連合が奪回する前線拠点。錬磨の窓口'}),
});
export const NETHER_ORDER=Object.freeze(['canyon','marsh','fault','bones','ashcap','forgecity']);
export const END_GEO=Object.freeze({
 stardesert:Object.freeze({name:'星降りの砂漠',door:false,resource:'hakkai:voidcore_raw',note:'星屑を掘ると虚核の原石'}),
 starlake:Object.freeze({name:'星空の湖',door:false,resource:'hakkai:star_shard',note:'星座が映る湖。固有の釣り場'}),
 leviathan:Object.freeze({name:'虚のリヴァイアサン',door:false,resource:'hakkai:voidcore',note:'巨獣の骸骨島。最深部で星獣が蘇る'}),
 portalgrave:Object.freeze({name:'ポータルの墓場',door:false,resource:'hakkai:voidcore',note:'虚核で修理するとエンド内の転送網'}),
 starTemple:Object.freeze({name:'星図の神殿',door:false,resource:'hakkai:star_shard',note:'星座パズルで星詠みの欠片'}),
 isles:Object.freeze({name:'虚空の列島',door:false,resource:'hakkai:voidcore_raw',note:'5 段の浮島列。上がるほど良い資源'}),
 orchard:Object.freeze({name:'紫晶の果樹園',door:false,resource:'hakkai:star_fruit',note:'連合の果樹園。虚核の肥料で星の果実'}),
});
export const END_ORDER=Object.freeze(['stardesert','starlake','leviathan','portalgrave','starTemple','isles','orchard']);
// region ごとの候補（ネザー 2〜3・エンド 2〜3)。
export function netherCandidates(seed,gx,gz){return candidates(seed,gx,gz,'nether',NETHER_ORDER);}
export function endCandidates(seed,gx,gz){return candidates(seed,gx,gz,'end',END_ORDER);}
function candidates(seed,gx,gz,tag,order){
 const at=(t,margin=80)=>({x:gx*512+margin+Math.floor(u(seed,t,'x',gx,gz)*(512-2*margin)),z:gz*512+margin+Math.floor(u(seed,t,'z',gx,gz)*(512-2*margin))});
 const count=2+Math.floor(u(seed,tag,'N',gx,gz)*2),out=[],kinds=[];
 for(let i=0;kinds.length<count&&i<count*8;i++){const k=order[Math.floor(u(seed,tag,'K',i,gx,gz)*order.length)];if(kinds.includes(k))continue;kinds.push(k);}
 for(const k of kinds){const p=at(`${tag}:${k}`);out.push({kind:k,...p,id:`${tag}:${k}:${gx}:${gz}`});}
 return out;
}
// 主の配置（決定): 火炉の主は溶鉱の峡谷・星獣はリヴァイアサンの最深部・炉龍は峡谷の奥。
export function bossAt(kind){
 return {canyon:'火炉の主',leviathan:'星獣',dragon:'炉龍'}[kind];
}
// 焔晶・虚核の経済（欠片と並ぶ新資源。§10.8 と同じ台帳に追加するキー）。
export const NETHER_RESOURCE='flamecrystal',END_RESOURCE='voidcore';
export function resourceLines(day){
 return [`§c焔晶§7 炉の季節:${'焔晶が出やすい'}`,`§5虚核§7 星の季節:${'流星群の夜が狙い目'}`];
}
function u(seed,...parts){let h=seed>>>0;for(const p of parts){const s=String(p);for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619)>>>0;}h^=h>>>13;h=Math.imul(h,3266489909)>>>0;h^=h>>>16;return (h>>>0)/4294967296;}
