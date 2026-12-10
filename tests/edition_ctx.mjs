// Defaults for tests that run slices of main.js inside a vm context: the
// complete pack has every feature, so edition checks behave as in the full pack.
export const EDITION_DEFAULTS={
 hasFeature:()=>true,
 gate:(_feature,setup)=>setup(),
 lifeDimension:id=>/^hakkai:realm_[0-7]$/.test(String(id)),
 EDITION:{id:'full',name:'8界風記 完成版',features:['combat','gear','realms','town','war']}
};
export function withEditionDefaults(ctx){
 for(const [key,value] of Object.entries(EDITION_DEFAULTS))if(!(key in ctx))ctx[key]=value;
 return ctx;
}
