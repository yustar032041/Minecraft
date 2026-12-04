// Explicit profiles for the twelve catalog bows. Native arrows keep their
// original engine damage, speed, ammunition and collision; the trail is only
// visual. The short swing trace and paid skill/ultimate have separate bounds.
const BOWS=Object.freeze({
 gear_002:{a:2,rank:1,trace:{range:3.8,cone:.84},trail:{particle:'hakkai:shot_spark',interval:2,radius:0},
  skill:{name:'火闇の初矢',shape:'fan',range:12,cone:.86,targets:2},
  ultimate:{name:'極式・火闇の初穿矢',shape:'fan',range:14,cone:.94,bonus:'far',push:.4}},
 gear_082:{a:2,rank:2,trace:{range:4,cone:.87},trail:{particle:'hakkai:shot_spark',interval:2,radius:.12},
  skill:{name:'火闇の連閃矢',shape:'cross',range:12.6,cone:.88,angle:.24,targets:3},
  ultimate:{name:'極式・火闇の二閃矢',shape:'cross',range:14.6,cone:.91,angle:.28,bonus:'far',push:.5}},
 gear_162:{a:2,rank:3,trace:{range:4.2,cone:.9},trail:{particle:'hakkai:shot_spark',interval:1,radius:.2},
  skill:{name:'火闇の焔交矢',shape:'cross',range:13.2,cone:.85,angle:.32,targets:4},
  ultimate:{name:'極式・火闇の大交矢',shape:'cross',range:14.9,cone:.88,angle:.35,bonus:'far',push:.65}},
 gear_018:{a:18,rank:1,trace:{range:3.7,cone:.75},trail:{particle:'hakkai:shot_spore',interval:3,radius:.12},
  skill:{name:'港海の潮矢',shape:'fan',range:11.5,cone:.72,targets:3},
  ultimate:{name:'極式・港海の潮穿',shape:'fan',range:13,cone:.78,bonus:'far',push:.45}},
 gear_098:{a:18,rank:2,trace:{range:4,cone:.76},trail:{particle:'hakkai:shot_spore',interval:2,radius:.16},
  skill:{name:'港海の二潮矢',shape:'cross',range:12,cone:.78,angle:.3,targets:4},
  ultimate:{name:'極式・港海の双潮矢',shape:'cross',range:13.6,cone:.8,angle:.32,bonus:'far',push:.6}},
 gear_178:{a:18,rank:3,trace:{range:4.3,cone:.78},trail:{particle:'hakkai:shot_spore',interval:1,radius:.2},
  skill:{name:'港海の大潮矢',shape:'cross',range:12.5,cone:.75,angle:.38,targets:5},
  ultimate:{name:'極式・港海の大潮交矢',shape:'cross',range:13.9,cone:.78,angle:.4,bonus:'far',effect:'slowness',push:.75}},
 gear_034:{a:14,rank:1,trace:{range:3.6,cone:.8},trail:{particle:'hakkai:shot_wind',interval:3,radius:.1},
  skill:{name:'海火の双矢',shape:'cross',range:10.8,cone:.85,angle:.23,targets:3},
  ultimate:{name:'極式・海火の双穿',shape:'cross',range:12,cone:.9,angle:.25,bonus:'far',push:.4}},
 gear_114:{a:14,rank:2,trace:{range:4,cone:.82},trail:{particle:'hakkai:shot_wind',interval:2,radius:.18},
  skill:{name:'海火の交潮矢',shape:'cross',range:11.5,cone:.82,angle:.35,targets:4},
  ultimate:{name:'極式・海火の交潮穿',shape:'cross',range:12.7,cone:.85,angle:.36,bonus:'far',push:.65}},
 gear_050:{a:10,rank:1,trace:{range:3.5,cone:.68},trail:{particle:'hakkai:shot_spore',interval:3,radius:.18},
  skill:{name:'霧霧の散矢',shape:'fan',range:10,cone:.58,targets:4},
  ultimate:{name:'極式・霧霧の散射',shape:'fan',range:11,cone:.68,effect:'weakness',push:.35}},
 gear_130:{a:10,rank:2,trace:{range:3.8,cone:.7},trail:{particle:'hakkai:shot_spore',interval:2,radius:.22},
  skill:{name:'霧霧の幻散矢',shape:'cross',range:10.8,cone:.65,angle:.42,targets:5},
  ultimate:{name:'極式・霧霧の幻散',shape:'cross',range:11.7,cone:.7,angle:.45,effect:'weakness',push:.5}},
 gear_066:{a:6,rank:1,trace:{range:3.6,cone:.86},trail:{particle:'hakkai:shot_shadow',interval:3,radius:0},
  skill:{name:'闇港の影矢',shape:'fan',range:10.8,cone:.9,targets:2},
  ultimate:{name:'極式・闇港の影穿',shape:'fan',range:12,cone:.92,bonus:'behind',effect:'weakness',push:.3}},
 gear_146:{a:6,rank:2,trace:{range:4,cone:.88},trail:{particle:'hakkai:shot_shadow',interval:2,radius:.14},
  skill:{name:'闇港の追影矢',shape:'fan',range:11.6,cone:.92,targets:3},
  ultimate:{name:'極式・闇港の追影穿',shape:'fan',range:12.7,cone:.94,bonus:'behind',effect:'weakness',push:.4}}
});
export const BOW_SIGNATURE_IDS=Object.freeze(Object.keys(BOWS));
export function catalogBowSignature(g){
 const s=BOWS[g?.id];return s&&g.kind==='弓'&&g.rank===s.rank&&g.a===s.a?s:undefined;
}
