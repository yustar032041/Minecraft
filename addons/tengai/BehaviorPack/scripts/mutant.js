// 変異体（§10.7): 118 異形＋八界の foe/wild がまれに変異体になる。
// 名前・属性・部位・技をシードで決め、同じ組み合わせは二度と出ない
// （出現番号 serial を組成に混ぜる）。HP 6〜8 倍・手強いギミック・報酬最高級。
// 純粋モジュール: 出現判定・組成・弱点の判明状態・報酬を計算する。
export const MUTANT_PREFIX=Object.freeze(['紅蓮','黒蝕','星哭','凍て甲','雷爪','虚渡','焔骨','月影','翠鱗','灰燼','氷牙','時縫']);
export const MUTANT_SUFFIX=Object.freeze(['の変異体','の残響','の歪み','の狂い','の影']);
export const MUTANT_TRAITS=Object.freeze(['三腕','鉄殻','霧鞘','焔息','時止め','吸命','分身','硬鱗','跳梁','群れ呼び']);
export const MUTANT_GIMMICKS=Object.freeze(['足場を壊す','視界を奪う','傷を癒やす','仲間を呼ぶ','技を写す','守りを砕く']);
export const MUTANT_CHANCE=0.02;
export const MUTANT_HP_MUL=Object.freeze({min:6,max:8});
export const WEAKNESS_TOTAL=3;
// 出現判定: 条件（夜・戦闘中）と難易度の常在フラグを合わせて判定する。
export function shouldMutate({random,night=false,inBattle=false,always=false}){
 if(always)return true;
 if(!night&&!inBattle)return false;
 return random()<MUTANT_CHANCE;
}
// 組成: 同じ serial なら常に同じ。違う serial は名前も含めて別個体。
export function composeMutant(seed,baseId,serial){
 const name=`${MUTANT_PREFIX[Math.floor(unit(seed,baseId,serial,'p')*MUTANT_PREFIX.length)]}${MUTANT_SUFFIX[Math.floor(unit(seed,baseId,serial,'s')*MUTANT_SUFFIX.length)]}`;
 const trait=MUTANT_TRAITS[Math.floor(unit(seed,baseId,serial,'t')*MUTANT_TRAITS.length)];
 const gimmick=MUTANT_GIMMICKS[Math.floor(unit(seed,baseId,serial,'g')*MUTANT_GIMMICKS.length)];
 const hpMul=MUTANT_HP_MUL.min+Math.floor(unit(seed,baseId,serial,'hp')*(MUTANT_HP_MUL.max-MUTANT_HP_MUL.min+1));
 const element=['wind','mist','sand','frost','thunder','dark','sky','time','flame','star','void'][Math.floor(unit(seed,baseId,serial,'e')*11)];
 const weaknesses=[0,1,2].map(i=>['head','body','limbs'][Math.floor(unit(seed,baseId,serial,'w',i)*3)]);
 return {baseId,serial,name,trait,gimmick,hpMul,element,weaknesses,id:`mut:${baseId}:${serial}`};
}
// 弱点の判明: 初回は 0・討伐か回避ごとに 1 つ・全部で 3。
export function nextWeakness(state){
 const found=state?.found??0;
 if(found>=WEAKNESS_TOTAL)return undefined;
 return {found:found+1,part:['頭','体','四肢'][found]};
}
export const weaknessLine=state=>`弱点 ${(state?.found??0)}/${WEAKNESS_TOTAL}`;
// 報酬（最高級・決定）: 欠片の量大＋変異の核。
export function mutantReward(hpMul,mode='journey'){
 const mul={journey:1,adept:1.5,finale:2}[mode]??1;
 return {shards:Math.round((60+hpMul*10)*mul),cores:1+Math.floor(hpMul/8),label:'変異の核'};
}
// 八界側の対象（§15): foe_ と wild_ の ID も変異の母数に入れる。
export function isMutantBase(typeId){return /(^|:)(c_[a-z0-9_]+|foe_\d+_\d+|wild_\d+_\d+)$/.test(String(typeId));}
// 天蓋単体の母数（§23.1): 体の異形 tengai:b_<体> が変異の本体になる。
export const MUTANT_BODY_PATTERN=/^tengai:b_/;
export function isTengaiBody(typeId){return MUTANT_BODY_PATTERN.test(String(typeId));}
// HP の引き上げ（§23.1): health_boost の段は hpMul-1（上限 7）。
export const MUTANT_HP_BOOST_CAP=7;
export function mutantBoostAmp(hpMul){return Math.max(0,Math.min(MUTANT_HP_BOOST_CAP,(hpMul|0)-1));}
function unit(seed,...parts){let h=seed>>>0;for(const p of parts){const s=String(p);for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619)>>>0;}h^=h>>>13;h=Math.imul(h,3266489909)>>>0;h^=h>>>16;return (h>>>0)/4294967296;}
