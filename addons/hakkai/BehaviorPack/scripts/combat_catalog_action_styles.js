// Hand-selected tier-two/three first- and second-stage styles per melee family. These
// are shared building blocks, not 59 completely bespoke movesets.
const tiers=Object.freeze({
 '剣:16':['cross','veil'],'剣:12':['force','bind'],'剣:8':['dual','reach'],'剣:4':['reach','force'],'剣:0':['dual','cross'],
 '斧:1':['force','bind'],'斧:17':['cross','bind'],'斧:13':['veil','force'],'斧:9':['dual','cross'],'斧:5':['reach','force'],
 '槍:5':['reach','dual'],'槍:1':['force','bind'],'槍:17':['dual','bind'],'槍:13':['veil','force'],'槍:9':['cross','reach'],
 'ハンマー:16':['veil','force'],'ハンマー:12':['force','bind'],'ハンマー:8':['reach','force'],'ハンマー:4':['dual','bind'],'ハンマー:0':['force','cross'],
 '扇:7':['bind','dual'],'扇:3':['force','cross'],'扇:19':['cross','veil'],'扇:15':['reach','dual'],'扇:11':['bind','reach']
});
export const CATALOG_ACTION_STYLE_COUNT=Object.keys(tiers).length;
export function specializeCatalogMove(g,stage,move){
 if(!move||!Number.isInteger(g?.rank)||g.rank<1||g.rank>3)return;
 const styles=tiers[`${g.kind}:${g.a}`];if(!styles)return;
 const result={...move,individualAnimation:`action_weapon_${g.id}_${stage}`};
 if(g.rank===1||stage===3)return result;
 const style=styles[g.rank-2];result.name+=g.rank===2?'・二式':'・三式';
 if(style==='dual'){result.pulses=[0,7];result.power=(result.power??0)-2;}
 else if(style==='cross'){result.shape='cross';result.pulses=[0,7];result.power=(result.power??0)-2;}
 else if(style==='reach'){result.reach=Math.min(7,(result.reach??4)+.4);}
 else if(style==='bind'){result.effect='slowness';}
 else if(style==='veil'){result.effect='weakness';result.backBonus=3;}
 else if(style==='force'){result.push=.8;result.power=(result.power??0)+1;}
 return result;
}
