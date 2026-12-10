// Presentation-only series assignments. Upgrade tiers share choreography;
// damage, staff rays, shields and skills use their existing gameplay modules.
const SERIES=Object.freeze([
 {kind:'杖',a:3,modifier:9,ids:['gear_003','gear_083','gear_163'],key:'earth_prism'},
 {kind:'杖',a:19,modifier:17,ids:['gear_019','gear_099','gear_179'],key:'lake_sound'},
 {kind:'杖',a:15,modifier:5,ids:['gear_035','gear_115'],key:'sky_light'},
 {kind:'杖',a:11,modifier:13,ids:['gear_051','gear_131'],key:'snow_forest'},
 {kind:'杖',a:7,modifier:1,ids:['gear_067','gear_147'],key:'time_water'},
 {kind:'盾',a:6,modifier:18,ids:['gear_006','gear_086','gear_166'],key:'shadow_harbor'},
 {kind:'盾',a:2,modifier:6,ids:['gear_022','gear_102','gear_182'],key:'fire_shadow'},
 {kind:'盾',a:18,modifier:14,ids:['gear_038','gear_118'],key:'harbor_sea'},
 {kind:'盾',a:14,modifier:2,ids:['gear_054','gear_134'],key:'sea_fire'},
 {kind:'盾',a:10,modifier:10,ids:['gear_070','gear_150'],key:'mist_mist'}
]);
export function staffShieldMotionProfile(g){
 if(!Number.isInteger(g?.rank))return undefined;
 return SERIES.find(s=>s.ids[g.rank-1]===g.id&&g.kind===s.kind&&g.a===s.a&&g.modifier===s.modifier);
}
export function staffShieldMotionId(g,phase,variant=0){
 const p=staffShieldMotionProfile(g);if(!p)return undefined;
 if(phase==='attack')phase=variant%2?'swing_b':'swing_a';
 const phases=['swing_a','swing_b','skill','charged','ultimate','air'];
 if(p.kind==='盾')phases.push('guard_main','guard_off');
 if(!phases.includes(phase))return undefined;
 return `animation.hakkai.${p.kind==='杖'?'staff':'shield'}_${p.key}_${phase}`;
}
