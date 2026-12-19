// ネザー「炎炉の領域」とエンド「終刻の領域」の大規模地形（§19.2・§19.3・§19.5)。
// vNext 大拡張: 地形帯をネザー 12 種・エンド 13 種に倍増（ふつうのネザー・エンドも残る）。
// region 512 あたり 3〜4 か所（決定論）。季節（炉の季節／星の季節）で資源の露出が動く。
export const NETHER_GEO=Object.freeze({
 canyon:Object.freeze({probe:Object.freeze({dx:-3,y:54,dz:0,b:'minecraft:blackstone'}),name:'溶鉱の峡谷',door:'furnace',resource:'hakkai:flamecrystal',note:'炎炉の扉と火炉の主の舞台'}),
 marsh:Object.freeze({probe:Object.freeze({dx:0,y:32,dz:-2,b:'minecraft:soul_sand'}),name:'硫黄の沼地',door:false,resource:'hakkai:flamecrystal_raw',note:'間欠泉の移動路。泉の底に焔晶の原石'}),
 fault:Object.freeze({probe:Object.freeze({dx:0,y:39,dz:-9,b:'minecraft:obsidian'}),name:'黒曜の断層',door:false,resource:'hakkai:flamecrystal_raw',note:'溶岩の滝と遺跡の橋。銃撃戦の地形'}),
 bones:Object.freeze({probe:Object.freeze({dx:0,y:38,dz:0,b:'minecraft:bone_block'}),name:'巨骨の荒野',door:false,resource:'hakkai:flamecrystal_raw',note:'巨獣の骨架。骨の中がダンジョンと発掘'}),
 ashcap:Object.freeze({probe:Object.freeze({dx:0,y:70,dz:0,b:'minecraft:blackstone'}),name:'灰の天蓋',door:false,resource:'hakkai:flamecrystal',note:'上層の灰雲海と浮遊灰島。焔晶の露出が良い'}),
 forgecity:Object.freeze({probe:Object.freeze({dx:-13,y:38,dz:0,b:'minecraft:cut_copper'}),name:'鋳物の都',door:false,resource:'hakkai:flamecrystal',note:'連合が奪回する前線拠点。錬磨の窓口'}),
 glassgrove:Object.freeze({probe:Object.freeze({dx:0,y:44,dz:-1,b:'minecraft:glass'}),name:'硝子の森',door:false,resource:'hakkai:flamecrystal_raw',note:'歪んだ巨木の森。梢に焔晶の雫が凍る'}),
 basaltgrove:Object.freeze({probe:Object.freeze({dx:-1,y:33,dz:0,b:'minecraft:netherrack'}),name:'玄武岩の柱林',door:false,resource:'hakkai:flamecrystal_raw',note:'幾何学的な柱の列。柱の上に宝'}),
 soulsprings:Object.freeze({probe:Object.freeze({dx:-5,y:31,dz:-3,b:'minecraft:soul_sand'}),name:'魂の泉原',door:false,resource:'hakkai:flamecrystal_raw',note:'青い炎の泉が湧く。魂の砂の縁が資源帯'}),
 goldmine:Object.freeze({probe:Object.freeze({dx:0,y:33,dz:-2,b:'minecraft:netherrack'}),name:'埋れた金脈',door:false,resource:'hakkai:flamecrystal',note:'金塊黒曜石の露出が良い。発掘の現場'}),
 lavaplate:Object.freeze({probe:Object.freeze({dx:-3,y:39,dz:0,b:'minecraft:basalt'}),name:'熔岩の台地',door:false,resource:'hakkai:flamecrystal',note:'熔岩の河が台地を割る。渡り橋の攻防'}),
 fungaldepth:Object.freeze({probe:Object.freeze({dx:1,y:43,dz:-1,b:'minecraft:red_mushroom_block'}),name:'菌糸の大洞',door:false,resource:'hakkai:flamecrystal_raw',note:'巨大なキノコの天井の下に資源の層'}),
 embermarket:Object.freeze({probe:Object.freeze({dx:0,y:36,dz:-6,b:'minecraft:nether_brick'}),name:'焔晶の市場',door:false,resource:'hakkai:flamecrystal',note:'連合の前線市場。焔晶の取引と物資の残り'}),
 obsidianspire:Object.freeze({probe:Object.freeze({dx:0,y:63,dz:0,b:'minecraft:obsidian'}),name:'黒曜の尖塔',door:false,resource:'hakkai:flamecrystal_raw',note:'黒曜の巨塔。登るほど焔晶の原石が濃い'}),
});
export const NETHER_ORDER=Object.freeze(['canyon','marsh','fault','bones','ashcap','forgecity','glassgrove','basaltgrove','soulsprings','goldmine','lavaplate','fungaldepth','embermarket','obsidianspire']);
export const END_GEO=Object.freeze({
 stardesert:Object.freeze({probe:Object.freeze({dx:0,y:60,dz:0,b:'minecraft:sand'}),name:'星降りの砂漠',door:false,resource:'hakkai:voidcore_raw',note:'星屑を掘ると虚核の原石'}),
 starlake:Object.freeze({probe:Object.freeze({dx:-12,y:58,dz:0,b:'minecraft:obsidian'}),name:'星空の湖',door:false,resource:'hakkai:star_shard',note:'星座が映る湖。固有の釣り場'}),
 leviathan:Object.freeze({probe:Object.freeze({dx:-2,y:62,dz:-4,b:'minecraft:bone_block'}),name:'虚のリヴァイアサン',door:false,resource:'hakkai:voidcore',note:'巨獣の骸骨島。最深部で星獣が蘇る'}),
 portalgrave:Object.freeze({probe:Object.freeze({dx:0,y:60,dz:0,b:'minecraft:purpur_block'}),name:'ポータルの墓場',door:false,resource:'hakkai:voidcore',note:'虚核で修理するとエンド内の転送網'}),
 starTemple:Object.freeze({probe:Object.freeze({dx:0,y:60,dz:0,b:'minecraft:purpur_block'}),name:'星図の神殿',door:false,resource:'hakkai:star_shard',note:'星座パズルで星詠みの欠片'}),
 isles:Object.freeze({probe:Object.freeze({dx:0,y:75,dz:0,b:'minecraft:end_stone'}),name:'虚空の列島',door:false,resource:'hakkai:voidcore_raw',note:'5 段の浮島列。上がるほど良い資源'}),
 orchard:Object.freeze({probe:Object.freeze({dx:0,y:60,dz:0,b:'minecraft:end_stone'}),name:'紫晶の果樹園',door:false,resource:'hakkai:star_fruit',note:'連合の果樹園。虚核の肥料で星の果実'}),
 voidwells:Object.freeze({probe:Object.freeze({dx:0,y:60,dz:0,b:'minecraft:obsidian'}),name:'空洞の大穴',door:false,resource:'hakkai:voidcore',note:'深さの分だけ虚核が濃い。縁の橋が危ない'}),
 starpillars:Object.freeze({probe:Object.freeze({dx:7,y:64,dz:0,b:'minecraft:purpur_block'}),name:'星の柱林',door:false,resource:'hakkai:star_shard',note:'星石の柱が並ぶ。柱の先に灯り'}),
 dragongrave:Object.freeze({probe:Object.freeze({dx:0,y:60,dz:0,b:'minecraft:end_stone'}),name:'竜の墓場',door:false,resource:'hakkai:voidcore_raw',note:'竜の骨の列。卵の殻の中に巣'}),
 choruswood:Object.freeze({probe:Object.freeze({dx:1,y:61,dz:0,b:'minecraft:chorus_plant'}),name:'紫の巨木林',door:false,resource:'hakkai:star_fruit',note:'巨木のコーラスの森。梢で星の果実'}),
 frostend:Object.freeze({probe:Object.freeze({dx:0,y:60,dz:0,b:'minecraft:packed_ice'}),name:'凍て星の平原',door:false,resource:'hakkai:star_shard',note:'青氷の原と凍った星屑。滑る橋'}),
 purpurmaze:Object.freeze({probe:Object.freeze({dx:-3,y:61,dz:0,b:'minecraft:purpur_block'}),name:'紫の迷宮',door:false,resource:'hakkai:voidcore_raw',note:'紫原の迷宮。壁の中に隠し部屋'}),
 starharbor:Object.freeze({probe:Object.freeze({dx:-1,y:60,dz:0,b:'minecraft:end_stone'}),name:'星の港',door:false,resource:'hakkai:star_shard',note:'虚の海に面した埠頭。灯台と船の残骸'}),
 moongate:Object.freeze({probe:Object.freeze({dx:0,y:60,dz:-8,b:'minecraft:obsidian'}),name:'月の門',door:false,resource:'hakkai:voidcore',note:'虚の海に立つ巨大な門。くぐると星屑が降る'}),
});
export const END_ORDER=Object.freeze(['stardesert','starlake','leviathan','portalgrave','starTemple','isles','orchard','voidwells','starpillars','dragongrave','choruswood','frostend','purpurmaze','starharbor','moongate']);
// region ごとの候補（ネザー 3〜4・エンド 3〜4）。ふつうのネザー・エンドはそのまま残る。
export function netherCandidates(seed,gx,gz){return candidates(seed,gx,gz,'nether',NETHER_ORDER,3,4);}
export function endCandidates(seed,gx,gz){return candidates(seed,gx,gz,'end',END_ORDER,3,4);}
function candidates(seed,gx,gz,tag,order,lo,hi){
 const at=(t,margin=80)=>({x:gx*512+margin+Math.floor(u(seed,t,'x',gx,gz)*(512-2*margin)),z:gz*512+margin+Math.floor(u(seed,t,'z',gx,gz)*(512-2*margin))});
 const count=lo+Math.floor(u(seed,tag,'N',gx,gz)*(hi-lo+1)),out=[],kinds=[];
 for(let i=0;kinds.length<count&&i<count*9;i++){const k=order[Math.floor(u(seed,tag,'K',i,gx,gz)*order.length)];if(kinds.includes(k))continue;kinds.push(k);}
 for(const k of kinds){const p=at(`${tag}:${k}`);out.push({kind:k,...p,id:`${tag}:${k}:${gx}:${gz}`});}
 return out;
}
// 主の配置（決定): 火炉の主は溶鉱の峡谷・星獣はリヴァイアサンの最深部・炉龍は峡谷の奥。
export function bossAt(kind){
 return {canyon:'火炉の主',leviathan:'星獣',dragon:'炉龍'}[kind];
}
// 焔晶・虚核の経済（欠片と並ぶ新資源。§10.8 と同じ台帳に追加するキー）。
export const NETHER_RESOURCE='flamecrystal',END_RESOURCE='voidcore';
// ---- 季節（vNext）: 八界の季節がネザーとエンドにも及ぶ（stargazing.js の 8 日周期） ----
// 燃炉・焔祭＝炉が盛ん: ネザーの焔晶がよく露出する（採掘率 2 倍）。エンドは凪。
// 星雨・流星祭＝星が降る: エンドの虚核・星屑がよく降る（採掘率 2 倍）。ネザーは凪。
import { netherSeason, endSeason, meteorNight } from './stargazing.js';
export function seasonBoost(dimId,day){
 const n=netherSeason(day),e=endSeason(day);
 if(dimId==='minecraft:the_nether')return (n==='燃炉'||n==='焔祭')?2:1;
 if(dimId==='minecraft:the_end')return (e==='星雨'||e==='流星祭')?2:1;
 return 1;
}
export function seasonNote(dimId,day){
 const n=netherSeason(day),e=endSeason(day);
 if(dimId==='minecraft:the_nether')return (n==='燃炉'||n==='焔祭')?'§c炉が盛ん§7——焔晶の露出が良い。熔ける地面に気をつけて':'§7炉の凪——焔晶は控えめ。敵も少し静か';
 if(dimId==='minecraft:the_end')return (e==='星雨'||e==='流星祭')?'§5星が降る§7——虚核・星屑がよく降る。流星群の夜が狙い目':'§7星の凪——星屑は控えめ。虚の海は静か';
 return '';
}
// ---- 季節の特徴（v2.3.4）: どの季節にも小さな力と獲物がある ----
// 季節の加護: ネザーとエンドにいるあいだ、その界の季節のバフが切れ目なく更新される
export function seasonGift(dimId,day){
 const n=netherSeason(day),e=endSeason(day);
 if(dimId==='minecraft:the_nether')return {静炉:'regeneration',燃炉:'fire_resistance',灰炉:'resistance',焔祭:'strength'}[n];
 if(dimId==='minecraft:the_end')return {星雨:'night_vision',星空:'slow_falling',星凪:'regeneration',流星祭:'haste'}[e];
 return undefined;
}
// 季節の獲物: 盛んの界の魔物は季節の素材を落とす（確率は季節の露出と同じ倍率）。
// 凪の季節の魔物はいつもどおり。
export function seasonPrey(dimId,typeId,day){
 const boost=seasonBoost(dimId,day);
 if(boost===1)return undefined;
 const nether=dimId==='minecraft:the_nether';
 const prey=nether?['minecraft:magma_cube','minecraft:ghast','minecraft:blaze']:['minecraft:enderman','minecraft:endermite','minecraft:shulker'];
 if(!prey.includes(typeId))return undefined;
 return {id:nether?'flamecrystal_raw':'voidcore_raw',odds:(nether?.3:.25)*boost,
  note:nether?'§c季節の獲物——焔の原石がひとつ落ちた':'§5季節の獲物——虚の核がひとつ落ちた'};
}
// 焔祭の大物: 祭の期間のガストとマグマキューブは討伐祭で 2 体分
export function festivalBigGame(typeId){return ['minecraft:ghast','minecraft:magma_cube'].includes(typeId)?2:1;}
// 流星群の贈り物: 流星群の夜で星が盛んのとき、まれに星屑が足もとに降る
export function meteorGiftOdds(day){return meteorNight(day)&&seasonBoost('minecraft:the_end',day)>1?.06:0;}
function u(seed,...parts){let h=seed>>>0;for(const p of parts){const s=String(p);for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619)>>>0;}h^=h>>>13;h=Math.imul(h,3266489909)>>>0;h^=h>>>16;return (h>>>0)/4294967296;}
