// Deliberate upgrade identities for the 40 ordinary weapon families. This is
// a shared design vocabulary, not 95 independently hand-authored ultimates.
// Each family chooses a different tactical profile for its second/third tier;
// the actual catalog has one to three tiers per family.
const upgrades=Object.freeze({
 '剣:16':['cross','veil'], '剣:12':['heavy','guard'], '剣:8':['pierce','cross'], '剣:4':['rush','shock'], '剣:0':['cyclone','rush'],
 '斧:1':['heavy','shock'], '斧:17':['veil','cyclone'], '斧:13':['guard','heavy'], '斧:9':['cyclone','veil'], '斧:5':['rush','cyclone'],
 '槍:5':['pierce','rush'], '槍:1':['shock','heavy'], '槍:17':['pierce','shock'], '槍:13':['guard','veil'], '槍:9':['cross','pierce'],
 'ハンマー:16':['guard','heavy'], 'ハンマー:12':['heavy','shock'], 'ハンマー:8':['pierce','heavy'], 'ハンマー:4':['shock','cyclone'], 'ハンマー:0':['rush','cyclone'],
 '扇:7':['shock','veil'], '扇:3':['guard','heavy'], '扇:19':['cross','veil'], '扇:15':['cyclone','rush'], '扇:11':['shock','guard'],
 '弓:2':['pierce','cross'], '弓:18':['cross','shock'], '弓:14':['cross','pierce'], '弓:10':['veil','guard'], '弓:6':['pierce','veil'],
 '杖:3':['guard','shock'], '杖:19':['cross','veil'], '杖:15':['cyclone','rush'], '杖:11':['pierce','shock'], '杖:7':['shock','veil'],
 '盾:6':['veil','guard'], '盾:2':['rush','heavy'], '盾:18':['guard','cyclone'], '盾:14':['shock','heavy'], '盾:10':['veil','cross']
});
// Values are bounded and use the existing fan/cross/ring collision model.
// All hits still pass the existing line-of-sight, friendly-fire and boss checks.
const forms=Object.freeze({
 pierce:{title:'穿ち',shape:'fan',cone:.9,bonus:'far',push:.45},
 cross:{title:'交叉',shape:'cross',cone:.75,angle:.45,push:.65},
 cyclone:{title:'旋環',shape:'ring',inner:1,cone:0,push:1.0},
 guard:{title:'護り',shape:'fan',cone:.25,effect:'weakness',push:.7},
 shock:{title:'封じ',shape:'fan',cone:.4,effect:'slowness',push:.65},
 heavy:{title:'震撃',shape:'ring',inner:.25,cone:0,push:1.35},
 rush:{title:'疾駆',shape:'fan',cone:.68,bonus:'far',push:1.05},
 veil:{title:'幻影',shape:'cross',cone:.68,angle:.4,effect:'weakness',bonus:'behind',push:.5}
});
export const CATALOG_ULTIMATE_STYLE_COUNT=Object.keys(upgrades).length;
export function specializeCatalogUltimate(g,base){
 if(!base||!g||!/^gear_\d{3}$/.test(g.id??'')||!Number.isInteger(g.rank)||g.rank<1||g.rank>3)return;
 const pair=upgrades[`${g.kind}:${g.a}`];if(!pair)return;
 const form=g.rank===1?undefined:forms[pair[g.rank-2]];
 const name=`${base.name}・${['I','II','III'][g.rank-1]}${form?' '+form.title:''}`;
 if(!form)return {...base,name};
 // Do not leak ring/cross-specific fields into a different shape.
 const {inner,angle,...common}=base;
 return {...common,...form,name,range:Math.min(15,Number((base.range+.35).toFixed(2)))};
}
