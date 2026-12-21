// 天蓋の銘品（§23 追記): 討伐の証を武具・防具に刻む。等級の名前と式は
// 八界の銘（hakkai の content.js）と同じ流儀——青→朱→金→虹。
// 武具は同銘の敵への実ダメージ +8%×等級・防具は同銘の敵からの被ダメージ
// 6%×等級 の軽減。錬磨と継承は八界側の仕組み（§16）で、天蓋側は刻印と等級だけ。
export const BRAND_NAMES=Object.freeze(['楔守','裂空','反骨','灰燼','喰闇','星哭','凍甲','焔骨','月影','虚渡','翠鱗','雷爪','白旗','紅蓮','時縫','黒蝕']);
export const BRAND_GRADES=Object.freeze(['青','朱','金','虹']);
// 天蓋の武具（tengai:arm のカスタム成分を持つ 18 種）と防具（wearable の 4 種）
export const ARM_IDS=Object.freeze(['tengai:gokuen_kote','tengai:hai_spear','tengai:hanki_naginata','tengai:hashira_oobachi','tengai:houten_greatsword','tengai:jabara_ken','tengai:kame_halberd','tengai:kokaku_tessen','tengai:kuiga_kusarigama','tengai:kusabi_hammer','tengai:saiyaku_maken','tengai:seitsui_yumi','tengai:shoheki_tate','tengai:tenkou_blade','tengai:tenno_tachi','tengai:ura_staff','tengai:uro_twinblade','tengai:uzu_scythe']);
export const ARMOR_IDS=Object.freeze(['tengai:shogun_helmet','tengai:shogun_chest','tengai:shogun_leggings','tengai:shogun_boots']);
const MAJOR=/^tengai:(?:b_|ura_tenno|pillar_guardian|kui_|dragon_form|wither_form)/;
export function hash32(str){let h=0;const s=String(str);for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619)>>>0;return h>>>0;}
// 銘は敵の種類と世界の種（dimension の種）で決まる——同じ敵を回せば同じ銘が集まる
export function brandNameFor(typeId,seed){
 const pool=MAJOR.test(String(typeId))?BRAND_NAMES.slice(0,8):BRAND_NAMES;
 let h=(seed|0)>>>0;const s=String(typeId);
 for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619)>>>0;
 h^=h>>>13;h=Math.imul(h,3266489909)>>>0;h^=h>>>16;
 return pool[(h>>>0)%pool.length];
}
export function brandGradeIdx(count){return Math.min(3,Math.max(0,(count|0)-1));}
export function brandGradeName(count){return BRAND_GRADES[brandGradeIdx(count)];}
export function brandDamageBonus(damage,count){return (damage||0)*.08*(brandGradeIdx(count)+1);}
export function brandGuardBonus(damage,count){return (damage||0)*.06*(brandGradeIdx(count)+1);}

// ── v2.3.13 天蓋の銘品（効果付きの一点もの）──
// 災厄・将などの討伐でまれに落ちる。等級・効果の流儀は八界の銘品と同じ。
// 強い武具（攻撃 26 越え・将の防具一式）は「大敵（災厄 rank d・将 rank c）の
// 戦利品」でしか出ない。秘宝も大敵の戦利品だけ。刻印（上の銘）と併用できる。
import { ARMS, ARMOR } from './core/arms.js';

export const MEI_KEY='tengai:mei_v1';
export const MEI_RARITIES=Object.freeze([
 Object.freeze({id:'good',name:'良品',color:'§a',affixes:1}),
 Object.freeze({id:'fine',name:'逸品',color:'§9',affixes:2}),
 Object.freeze({id:'treasure',name:'秘宝',color:'§d',affixes:3}),
]);
export const MEI_WEAPON_AFFIXES=Object.freeze([
 Object.freeze({id:'pursuit',name:'追撃',adj:'追い打ちの',value:t=>2+Math.floor(t*.6),text:v=>`当てると35%で ${v} の追加ダメージ`}),
 Object.freeze({id:'leech',name:'吸命',adj:'血吸いの',value:t=>1+Math.floor(t/3),text:v=>`当てると30%で体力を ${v} 回復`}),
 Object.freeze({id:'crit',name:'会心',adj:'必中の',value:t=>50+t*5,text:v=>`15%で一撃の ${v}% を上乗せ`}),
 Object.freeze({id:'frost',name:'凍て',adj:'霜降りの',value:t=>2+Math.floor(t/3),text:v=>`当てると25%で相手を ${v} 秒遅くする`}),
 Object.freeze({id:'blaze',name:'灼熱',adj:'灼けた',value:t=>3+Math.floor(t/3),text:v=>`当てると25%で相手を ${v} 秒燃やす`}),
 Object.freeze({id:'thunder',name:'雷鳴',adj:'雷鳴の',value:t=>3+t,text:v=>`当てると10%でまわりの敵に ${v} の雷`}),
 Object.freeze({id:'hunter',name:'狩人',adj:'狩人の',value:t=>20+t*3,text:v=>`災厄・将・大敵に ${v}% 増しのダメージ`}),
]);
export const MEI_ARMOR_AFFIXES=Object.freeze([
 Object.freeze({id:'swift',name:'俊足',adj:'韋駄天の',value:()=>1,text:()=>'身につけている間、足が速い'}),
 Object.freeze({id:'guard',name:'堅守',adj:'不動の',value:()=>1,text:()=>'身につけている間、受けるダメージが減る'}),
 Object.freeze({id:'leap',name:'跳躍',adj:'天跳びの',value:()=>1,text:()=>'身につけている間、高く跳べる'}),
 Object.freeze({id:'owl',name:'夜目',adj:'梟の',value:()=>1,text:()=>'身につけている間、暗くても見える'}),
 Object.freeze({id:'mend',name:'再生',adj:'癒やしの',value:t=>3+Math.floor(t/3),text:v=>`攻撃を受けると25%で ${v} 秒体力が回復`}),
 Object.freeze({id:'thorns',name:'反撃',adj:'茨の',value:t=>2+Math.floor(t/2),text:v=>`近くの敵に殴られると ${v} のダメージを返す`}),
]);
const MEI_AFFIX=new Map([...MEI_WEAPON_AFFIXES,...MEI_ARMOR_AFFIXES].map(a=>[a.id,a]));
// 大敵の戦利品でしか出ない最上位の武具（攻撃 26 越え）と防具（将の一式）
export const TOP_ARMS=Object.freeze(['saiyaku_maken','tenno_tachi','houten_greatsword','jabara_ken','uzu_scythe']);
export const TOP_ARMOR=Object.freeze(['shogun_helmet','shogun_chest','shogun_leggings','shogun_boots']);
const clamp01=v=>Number.isFinite(v)?Math.min(.999999,Math.max(0,v)):0;
// 銘品を 1 つ抽選する。major（災厄・将などの大敵）だけが逸品以上・上位武具に届く。
// 天蓋の防具はすべて将の一式（最上位）なので、防具の銘品は大敵の戦利品だけ。
export function rollTengaiMei(rand,{major=false}={}){
 const rarity=major?(clamp01(rand())<.5?2:1):(clamp01(rand())<.2?1:0);
 const top=major&&clamp01(rand())<.5;
 const armor=top&&clamp01(rand())<.5;
 const table=armor?ARMOR:ARMS;
 const topKeys=armor?TOP_ARMOR:TOP_ARMS;
 const keys=top?topKeys:Object.keys(table).filter(k=>!topKeys.includes(k));
 const key=keys[Math.floor(clamp01(rand())*keys.length)]??Object.keys(table)[0];
 const t=major?8:5,n=MEI_RARITIES[rarity].affixes,pool=[...(armor?MEI_ARMOR_AFFIXES:MEI_WEAPON_AFFIXES)].slice();
 const affixes=[];
 for(let i=0;i<n&&pool.length;i++){const a=pool.splice(Math.floor(clamp01(rand())*pool.length),1)[0];affixes.push([a.id,a.value(t)]);}
 return {rarity,key,item:`tengai:${key}`,name:table[key].name,armor,affixes,top,major};
}
export const tengaiMeiData=m=>JSON.stringify({v:1,r:m.rarity,a:m.affixes});
export function tengaiMeiName(m){const R=MEI_RARITIES[m.rarity],first=MEI_AFFIX.get(m.affixes[0]?.[0]);return `${R.color}${first?.adj??''}${m.name}・銘品`;}
export function tengaiMeiLore(m){
 const R=MEI_RARITIES[m.rarity],lines=[`${R.color}【天蓋の銘品・${R.name}】`];
 for(const [id,v] of m.affixes){const a=MEI_AFFIX.get(id);if(a)lines.push(`§b${a.name}§7：${a.text(v)}`);}
 lines.push(`§8${m.major?'大敵の討伐で':'天蓋の討伐で'}見つけた一点もの`);
 return lines;
}
// 保存値を読む。壊れていたら undefined（ふつうの武具として扱う）。
export function readTengaiMei(raw){
 try{
  const d=JSON.parse(String(raw));
  if(!d||d.v!==1||!Array.isArray(d.a))return undefined;
  const affixes=d.a.filter(([id,v])=>MEI_AFFIX.has(id)&&Number.isFinite(v)).map(([id,v])=>[id,v]);
  return {rarity:Math.max(0,Math.min(2,d.r|0)),affixes};
 }catch{return undefined;}
}
