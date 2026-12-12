// 音楽の全面追加（§11.9)と環境音の割り当て（§9.3)。
// BGM 12 曲以上＋層・地質・キャンペーンごとの環境音。曲名と状況の割り当ては純粋。
export const BGM_TRACKS=Object.freeze([
 {id:'layers_wind',name:'風の塔',place:'層・風'},{id:'layers_mist',name:'霧の回廊',place:'層・霧'},
 {id:'layers_sand',name:'砂の記憶',place:'層・砂'},{id:'layers_frost',name:'氷の尖塔',place:'層・氷'},
 {id:'layers_thunder',name:'雷の炉',place:'層・雷'},{id:'layers_dark',name:'月の墓標',place:'層・闇'},
 {id:'layers_sky',name:'雲の港',place:'層・空'},{id:'layers_time',name:'時計の眠り',place:'層・時'},
 {id:'geology_canyon',name:'峡谷の風鳴り',place:'峡谷'},{id:'geology_crystal',name:'晶柱の共鳴',place:'水晶地帯'},
 {id:'geology_trench',name:'溝の低音',place:'深海溝'},{id:'nether_forge',name:'炎炉の呼び声',place:'炎炉の領域'},
 {id:'end_finale',name:'終刻の星',place:'終刻の領域'},{id:'finale_boss',name:'終幕の主',place:'最終決戦'},
 {id:'campaign_echo',name:'名残の光',place:'キャンペーン'},{id:'gallery_rest',name:'画廊の静けさ',place:'記録の書庫'},
]);
export const AMBIENCE=Object.freeze({
 mutant:Object.freeze({id:'mutant_pulse',note:'属性別の個体音。接近警報と一緒に鳴る'}),
 door:Object.freeze({id:'door_cross',note:'扉をくぐるときの転換音'}),
 workshop:Object.freeze({id:'workshop_draw',note:'工房卓の設計音'}),
 raid:Object.freeze({id:'raid_horn',note:'レイド開戦の角笛'}),
 meteor:Object.freeze({id:'meteor_fall',note:'流星群の夜の落ち音'}),
});
// 状況に合う曲の選択（1 曲のみ・鳴らしすぎない）。
export function trackFor({place,layer,geology,campaign,boss}){
 if(boss)return BGM_TRACKS.find(t=>t.id==='finale_boss');
 if(campaign)return BGM_TRACKS.find(t=>t.id==='campaign_echo');
 if(place==='layer'&&layer)return BGM_TRACKS.find(t=>t.id===`layers_${layer}`)??BGM_TRACKS[0];
 if(place==='geology'&&geology)return BGM_TRACKS.find(t=>t.id===`geology_${geology}`)??BGM_TRACKS[8];
 return undefined;
}
