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
