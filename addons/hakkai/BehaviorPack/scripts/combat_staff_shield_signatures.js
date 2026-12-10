// Weapon-specific attack profiles. These extend the shared trace/skill/ultimate
// systems rather than changing shield blocking, durability or staff ray safety.
const PROFILES=Object.freeze({
 gear_003:{kind:'杖',a:3,rank:1,trace:{range:12,particle:'hakkai:shot_sand'},skill:{name:'土虹の石光',shape:'fan',range:8,cone:.76,targets:3},ultimate:{name:'極式・土虹の石光線',shape:'fan',range:12,cone:.87,bonus:'far',push:.4}},
 gear_083:{kind:'杖',a:3,rank:2,trace:{range:13,particle:'hakkai:shot_sand'},skill:{name:'土虹の双石光',shape:'cross',range:8.5,cone:.8,angle:.25,targets:4},ultimate:{name:'極式・土虹の双石光線',shape:'cross',range:12.6,cone:.86,angle:.25,bonus:'far',push:.5}},
 gear_163:{kind:'杖',a:3,rank:3,trace:{range:14,particle:'hakkai:shot_sand'},skill:{name:'土虹の砕光陣',shape:'cross',range:9,cone:.77,angle:.34,targets:5},ultimate:{name:'極式・土虹の大砕光',shape:'cross',range:13.2,cone:.82,angle:.34,bonus:'far',effect:'slowness',push:.65}},
 gear_019:{kind:'杖',a:19,rank:1,trace:{range:13,particle:'hakkai:shot_frost'},skill:{name:'湖音の水響',shape:'fan',range:8.5,cone:.68,targets:3},ultimate:{name:'極式・湖音の水響波',shape:'fan',range:12.5,cone:.78,bonus:'far',push:.45}},
 gear_099:{kind:'杖',a:19,rank:2,trace:{range:14,particle:'hakkai:shot_frost'},skill:{name:'湖音の二重響',shape:'cross',range:9,cone:.74,angle:.3,targets:4},ultimate:{name:'極式・湖音の二重響波',shape:'cross',range:13.1,cone:.8,angle:.3,bonus:'far',push:.6}},
 gear_179:{kind:'杖',a:19,rank:3,trace:{range:15,particle:'hakkai:shot_frost'},skill:{name:'湖音の共鳴陣',shape:'cross',range:9.5,cone:.71,angle:.38,targets:5},ultimate:{name:'極式・湖音の大共鳴',shape:'cross',range:13.7,cone:.76,angle:.38,bonus:'far',effect:'slowness',push:.75}},
 gear_035:{kind:'杖',a:15,rank:1,trace:{range:14,particle:'hakkai:shot_wind'},skill:{name:'空光の閃条',shape:'fan',range:9,cone:.88,targets:2},ultimate:{name:'極式・空光の天閃',shape:'fan',range:13.5,cone:.93,bonus:'far',push:.35}},
 gear_115:{kind:'杖',a:15,rank:2,trace:{range:15,particle:'hakkai:shot_wind'},skill:{name:'空光の双閃',shape:'cross',range:9.5,cone:.88,angle:.22,targets:3},ultimate:{name:'極式・空光の双天閃',shape:'cross',range:14.1,cone:.9,angle:.24,bonus:'far',push:.45}},
 gear_051:{kind:'杖',a:11,rank:1,trace:{range:12,particle:'hakkai:shot_frost'},skill:{name:'雪森の霜花',shape:'fan',range:7.5,cone:.6,targets:4},ultimate:{name:'極式・雪森の霜花吹雪',shape:'fan',range:11.5,cone:.68,effect:'slowness',push:.3}},
 gear_131:{kind:'杖',a:11,rank:2,trace:{range:13,particle:'hakkai:shot_frost'},skill:{name:'雪森の双霜花',shape:'cross',range:8,cone:.68,angle:.4,targets:5},ultimate:{name:'極式・雪森の双霜吹雪',shape:'cross',range:12.1,cone:.72,angle:.42,effect:'slowness',push:.45}},
 gear_067:{kind:'杖',a:7,rank:1,trace:{range:13.5,particle:'hakkai:shot_time'},skill:{name:'時水の刻滴',shape:'fan',range:8.5,cone:.82,targets:3},ultimate:{name:'極式・時水の刻流',shape:'fan',range:12.5,cone:.86,bonus:'far',effect:'slowness',push:.35}},
 gear_147:{kind:'杖',a:7,rank:2,trace:{range:14.5,particle:'hakkai:shot_time'},skill:{name:'時水の双刻滴',shape:'cross',range:9,cone:.83,angle:.28,targets:4},ultimate:{name:'極式・時水の双刻流',shape:'cross',range:13.1,cone:.85,angle:.3,bonus:'far',effect:'slowness',push:.5}},
 gear_006:{kind:'盾',a:6,rank:1,trace:{range:3.1,cone:.68,particle:'hakkai:shot_shadow'},skill:{name:'闇港の影盾',shape:'fan',range:3.5,cone:.4,targets:3},ultimate:{name:'極式・闇港の影護り',shape:'fan',range:4.4,cone:.35,effect:'weakness',push:.8}},
 gear_086:{kind:'盾',a:6,rank:2,trace:{range:3.3,cone:.65,particle:'hakkai:shot_shadow'},skill:{name:'闇港の双影盾',shape:'cross',range:3.8,cone:.58,angle:.35,targets:4},ultimate:{name:'極式・闇港の双影護り',shape:'cross',range:4.8,cone:.6,angle:.4,effect:'weakness',push:.95}},
 gear_166:{kind:'盾',a:6,rank:3,trace:{range:3.5,cone:.62,particle:'hakkai:shot_shadow'},skill:{name:'闇港の影環盾',shape:'ring',range:4.1,inner:.4,targets:5},ultimate:{name:'極式・闇港の影護環',shape:'ring',range:5.2,inner:.5,effect:'weakness',push:1.1}},
 gear_022:{kind:'盾',a:2,rank:1,trace:{range:3.2,cone:.6,particle:'hakkai:shot_spark'},skill:{name:'火闇の火盾',shape:'fan',range:3.6,cone:.45,targets:3},ultimate:{name:'極式・火闇の火護り',shape:'fan',range:4.5,cone:.4,push:1.05}},
 gear_102:{kind:'盾',a:2,rank:2,trace:{range:3.4,cone:.57,particle:'hakkai:shot_spark'},skill:{name:'火闇の双火盾',shape:'cross',range:3.9,cone:.6,angle:.36,targets:4},ultimate:{name:'極式・火闇の双火護り',shape:'cross',range:4.9,cone:.61,angle:.4,push:1.25}},
 gear_182:{kind:'盾',a:2,rank:3,trace:{range:3.7,cone:.54,particle:'hakkai:shot_spark'},skill:{name:'火闇の火環盾',shape:'ring',range:4.2,inner:.4,targets:5},ultimate:{name:'極式・火闇の焔護環',shape:'ring',range:5.3,inner:.5,push:1.45}},
 gear_038:{kind:'盾',a:18,rank:1,trace:{range:3.3,cone:.55,particle:'hakkai:shot_spore'},skill:{name:'港海の潮盾',shape:'fan',range:3.7,cone:.32,targets:3},ultimate:{name:'極式・港海の潮護り',shape:'fan',range:4.6,cone:.3,push:1}},
 gear_118:{kind:'盾',a:18,rank:2,trace:{range:3.6,cone:.52,particle:'hakkai:shot_spore'},skill:{name:'港海の双潮盾',shape:'cross',range:4,cone:.56,angle:.42,targets:4},ultimate:{name:'極式・港海の双潮護り',shape:'cross',range:5,cone:.58,angle:.44,effect:'slowness',push:1.2}},
 gear_054:{kind:'盾',a:14,rank:1,trace:{range:3.2,cone:.5,particle:'hakkai:shot_wind'},skill:{name:'海火の波盾',shape:'fan',range:3.5,cone:.3,targets:4},ultimate:{name:'極式・海火の波護り',shape:'fan',range:4.4,cone:.25,push:.9}},
 gear_134:{kind:'盾',a:14,rank:2,trace:{range:3.5,cone:.48,particle:'hakkai:shot_wind'},skill:{name:'海火の交波盾',shape:'cross',range:3.9,cone:.55,angle:.45,targets:5},ultimate:{name:'極式・海火の交波護り',shape:'cross',range:4.9,cone:.56,angle:.46,push:1.15}},
 gear_070:{kind:'盾',a:10,rank:1,trace:{range:3,cone:.48,particle:'hakkai:shot_spore'},skill:{name:'霧霧の霞盾',shape:'fan',range:3.4,cone:.2,targets:4},ultimate:{name:'極式・霧霧の霞護り',shape:'fan',range:4.3,cone:.18,effect:'weakness',push:.75}},
 gear_150:{kind:'盾',a:10,rank:2,trace:{range:3.4,cone:.45,particle:'hakkai:shot_spore'},skill:{name:'霧霧の霞環盾',shape:'ring',range:3.8,inner:.3,targets:5},ultimate:{name:'極式・霧霧の霞護環',shape:'ring',range:4.8,inner:.4,effect:'weakness',push:.95}}
});
export const STAFF_SHIELD_SIGNATURE_IDS=Object.freeze(Object.keys(PROFILES));
export function catalogStaffShieldSignature(g){
 const p=PROFILES[g?.id];return p&&g.kind===p.kind&&g.a===p.a&&g.rank===p.rank?p:undefined;
}
