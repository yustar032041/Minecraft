// 属性武器 48 種（§11.5・§14.1): 8 界属性 × 6 形（剣・斧・槍・双刃・大槌・杖)。
// 全部個別: 固有効果（層の法則との相性)＋個別アニメの指定＋レアリティ。
// 既存の tuning/TRAITS/movesets の土台に載せる（連撃構成は movesets 側の実装を参照）。
export const ATTR_FORMS=Object.freeze(['sword','axe','spear','twin','hammer','staff']);
export const ATTR_ELEMENTS=Object.freeze(['wind','mist','sand','frost','thunder','dark','sky','time']);
export const FORM_NAMES=Object.freeze({sword:'剣',axe:'斧',spear:'槍',twin:'双刃',hammer:'大槌',staff:'杖'});
export const ELEMENT_NAMES=Object.freeze({wind:'風',mist:'霧',sand:'砂',frost:'氷',thunder:'雷',dark:'闇',sky:'空',time:'時'});
export const LAYER_LAWS=Object.freeze(['lowgrav','fog','swarm','quick','mirror']);
// 法則との相性（§14.1): 属性ごとに得意な法則を 1 つ持つ。その層では効果が強まる。
export const ELEMENT_LAW=Object.freeze({wind:'lowgrav',mist:'fog',sand:'quick',frost:'mirror',thunder:'quick',dark:'fog',sky:'lowgrav',time:'mirror'});
export const ATTR_RARITY=Object.freeze([{name:'凡鍛',shards:0,mult:1},{name:'名鍛',shards:60,mult:1.15},{name:'極鍛',shards:150,mult:1.3},{name:'虹鍛',shards:400,mult:1.5}]);
// 固有効果（属性ごと・6 形で威力配分が変わる)。
export const ELEMENT_EFFECTS=Object.freeze({
 wind:Object.freeze({name:'風乗り',law:'lowgrav',note:'跳んだ次の一撃が重くなる'}),
 mist:Object.freeze({name:'霧隠れ',law:'fog',note:'霧の中で一撃を避けやすくなる'}),
 sand:Object.freeze({name:'砂穂',law:'quick',note:'連撃の終端が速くなる'}),
 frost:Object.freeze({name:'氷結床',law:'mirror',note:'歩いた床を 2 秒だけ凍らせる'}),
 thunder:Object.freeze({name:'導雷',law:'quick',note:'命中が電気を 1 体へ移す'}),
 dark:Object.freeze({name:'影吸い',law:'fog',note:'止めの一撃で少し回復する'}),
 sky:Object.freeze({name:'雲翼',law:'lowgrav',note:'空中攻撃の落ち方が緩む'}),
 time:Object.freeze({name:'刻遅れ',law:'mirror',note:'敵の技の予備動作を 0.5 秒遅らせる'}),
});
export const RARITY_ANIM=Object.freeze(['simple','ornate','radiant','aurora']); // アニメ生成のグレード
// 武器の定義: id・表示名・威力の配分（既存 tuning の W() に渡す倍率）。
export function weaponId(element,form){return `attr_${element}_${form}`;}
export function weaponName(element,form){return `${ELEMENT_NAMES[element]}の${FORM_NAMES[form]}`;}
export function weaponStats(element,form,rarity=0){
 const eff=ELEMENT_EFFECTS[element],r=ATTR_RARITY[Math.max(0,Math.min(3,rarity|0))];
 // 形による配分: 剣＝標準・斧＝衝撃重視・槍＝間合い・双刃＝速い・大槌＝一撃重・杖＝技重視
 const profile={sword:{impact:1,reach:0,speed:0,art:1},axe:{impact:1.3,reach:-.1,speed:-.1,art:1},
  spear:{impact:.9,reach:.3,speed:0,art:.9},twin:{impact:.8,reach:0,speed:.25,art:.85},
  hammer:{impact:1.5,reach:-.2,speed:-.2,art:1.1},staff:{impact:.7,reach:.15,speed:.1,art:1.2}}[form];
 const mult=r.mult*(profile?profile.impact:1);
 return {id:weaponId(element,form),name:weaponName(element,form),element,form,rarity:r.name,
  impact:Math.round(mult*100)/100,reach:profile.reach,speed:profile.speed,artMul:profile.art,
  effect:eff.name,law:eff.law,lawNote:eff.note,anim:`animation.hakkai.attr_${form}_${RARITY_ANIM[Math.min(3,rarity|0)]}`,
  cost:{shards:r.shards}};
}
// 全 48 種の一覧（鍛冶のカタログ・図鑑）。
export function catalogWeapons(){const out=[];for(const e of ATTR_ELEMENTS)for(const f of ATTR_FORMS)out.push(weaponStats(e,f,0));return out;}
// 法則の中にいるか（呼び出し側が現在の層の法則を渡す）と効果の強まり。
export function lawSynergy(element,currentLaw){return ELEMENT_LAW[element]===currentLaw?1.25:1;}
export function effectStrength(element,currentLaw,rarity=0){const s=weaponStats(element,'sword',rarity);return Math.round(lawSynergy(element,currentLaw)*100)/100;}
