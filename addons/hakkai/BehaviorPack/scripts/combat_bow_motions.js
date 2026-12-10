// Five lightly authored bow series, shared across their existing upgrade tiers.
// This table is presentation only; native shooter, trace and skill profiles
// retain their original independent gameplay data.
const SERIES=Object.freeze([
 {ids:['gear_002','gear_082','gear_162'],a:2,modifier:6,key:'fire_shadow'},
 {ids:['gear_018','gear_098','gear_178'],a:18,modifier:14,key:'harbor_sea'},
 {ids:['gear_034','gear_114'],a:14,modifier:2,key:'sea_fire'},
 {ids:['gear_050','gear_130'],a:10,modifier:10,key:'mist_mist'},
 {ids:['gear_066','gear_146'],a:6,modifier:18,key:'shadow_harbor'}
]);
export function bowMotionProfile(g){
 if(g?.kind!=='弓'||!Number.isInteger(g.rank))return undefined;
 return SERIES.find(s=>s.ids[g.rank-1]===g.id&&g.a===s.a&&g.modifier===s.modifier);
}
export function bowMotionId(g,phase,variant=0){
 const p=bowMotionProfile(g);if(!p)return undefined;
 if(phase==='attack')phase=variant%2?'swing_b':'swing_a';
 if(!['swing_a','swing_b','shot','skill','charged','ultimate','air'].includes(phase))return undefined;
 return `animation.hakkai.bow_${p.key}_${phase}`;
}
