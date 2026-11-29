import {handcraftedCombat} from './combat_handcrafted.js';
// One paid landing strike per airtime; tiers share their series style. The
// animation still strikes at tick 4, recovers at tick 15. These are bounded
// area tests, not new projectiles or movement, and use action-combat safety.
const AIR=Object.freeze({
 hand_tideaxe_air:{name:'潮土・落潮割り',shape:'cleave',reach:3.8,angle:-.25,power:4,push:.55},
 hand_thunderhammer_air:{name:'雷砂・落雷砕き',shape:'spin',reach:3.4,power:5,effect:'slowness',push:.65,maxTargets:4},
 hand_skyspear_air:{name:'光空・天穿ち',shape:'thrust',reach:5.4,power:2},
 hand_timefan_air:{name:'時水・落刻環',shape:'ring',inner:1.05,reach:4.4,power:1,effect:'slowness',maxTargets:4},
 hand_dreamstar_air:{name:'夢星・落星交叉',shape:'cross',reach:4.0,power:1,backBonus:3},
 hand_echoaxe_air:{name:'雪音・凍響割り',shape:'cleave',reach:3.9,angle:.38,power:3,effect:'slowness'},
 hand_galemallet_air:{name:'風風・風圧落とし',shape:'spin',reach:3.8,power:3,push:.9,maxTargets:4},
 hand_tidespear_air:{name:'水土・水脈落突',shape:'thrust',reach:5.2,power:3,push:.4},
 hand_prismfan_air:{name:'土虹・虹落ち風',shape:'cleave',reach:4.6,angle:.42,power:1,push:.65},
 hand_sandsword_air:{name:'砂夢・砂影落とし',shape:'cleave',reach:3.7,angle:-.3,power:2,backBonus:3},
 hand_groveaxe_air:{name:'森湖・枝落とし',shape:'cross',reach:3.8,power:4},
 hand_dreamhammer_air:{name:'夢星・星落ち砕',shape:'ring',inner:.65,reach:3.9,power:5,effect:'weakness',maxTargets:4},
 hand_echospear_air:{name:'雪音・霜穿ち',shape:'thrust',reach:5.5,power:1,effect:'slowness'},
 hand_lakefan_air:{name:'湖音・波落とし',shape:'ring',inner:1.15,reach:4.5,power:1,effect:'weakness',maxTargets:4},
 hand_starsword_air:{name:'星雷・流星穿ち',shape:'thrust',reach:4.4,power:2,backBonus:2},
 hand_rainbowaxe_air:{name:'虹時・落刻交叉',shape:'cross',reach:3.9,power:3,effect:'slowness'},
 hand_dunehammer_air:{name:'砂夢・落砂重震',shape:'spin',reach:3.7,power:6,effect:'slowness',push:.55,maxTargets:4},
 hand_grovespear_air:{name:'森湖・落枝穿ち',shape:'thrust',reach:5.3,power:2,effect:'weakness'},
 hand_skyfan_air:{name:'空光・翼落とし',shape:'cleave',reach:4.8,angle:-.4,power:1,push:.45},
 hand_stormsword_air:{name:'雷砂・落閃',shape:'thrust',reach:4.3,power:3},
 hand_wingaxe_air:{name:'光空・翼落とし',shape:'cleave',reach:4.0,angle:-.45,power:2,push:.6},
 hand_starhammer_air:{name:'星雷・星震',shape:'spin',reach:3.9,power:4,push:.75,maxTargets:4},
 hand_rainbowspear_air:{name:'虹時・落刻穿ち',shape:'thrust',reach:5.6,power:2,effect:'slowness'},
 hand_snowfan_air:{name:'雪森・霜花環',shape:'ring',inner:1.25,reach:4.5,power:0,effect:'slowness',maxTargets:4},
 hand_windsword_air:{name:'風風・落風旋',shape:'spin',reach:4.0,power:1,maxTargets:4},
 hand_special_gale_air:{name:'風裂・空駆け',shape:'thrust',reach:4.7,power:3},
 hand_special_mist_air:{name:'霧縫い・霞落叉',shape:'cross',reach:4.1,power:1,effect:'weakness'},
 hand_special_burial_air:{name:'砂葬・墜砂震',shape:'spin',reach:3.8,power:6,effect:'slowness',push:1,maxTargets:4},
 hand_special_mirror_air:{name:'氷鏡・氷穿',shape:'thrust',reach:5.0,power:2,effect:'slowness'},
 hand_special_lightning_air:{name:'雷迅・落閃',shape:'thrust',reach:4.8,power:4},
 hand_special_shadow_air:{name:'深影・落影刺し',shape:'thrust',reach:4.3,power:1,backBonus:6,effect:'weakness'},
 hand_special_cloud_air:{name:'雲翼・雲落環',shape:'ring',inner:1.15,reach:4.6,power:2,push:.6,maxTargets:4},
 hand_special_time_air:{name:'時環・落刻輪',shape:'ring',inner:.95,reach:4.3,power:2,effect:'slowness',maxTargets:4},
 hand_special_endsword_air:{name:'終刻剣・刻落交叉',shape:'cross',reach:4.4,power:3,effect:'weakness'},
 hand_special_endaxe_air:{name:'終刻斧・断落環',shape:'ring',inner:.65,reach:4.4,power:7,push:1.1,maxTargets:4}
});
export function meleeAirStyle(g){
 const id=handcraftedCombat(g)?.airAnimation,p=id?AIR[id]:undefined;
 return p?{...p,windup:4,recovery:15}:undefined;
}
